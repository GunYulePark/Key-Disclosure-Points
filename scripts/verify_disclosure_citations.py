"""Render a local dividend comparison from selected and verified DART rows."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
from html import escape
import json
import re
from urllib.parse import parse_qs, quote, urlsplit

from check_rag_parsing import local_path
from collector import decode, fetch
from disclosure_chunks import Fragment, origin_id


FIELDS = {
    'dividend-date': '이사회 결정일',
    'dividend-amount': '이사회 결정 보통주 배당금',
    'meeting-date': '정기주총 개최일',
    'meeting-amount': '주총 결과 보통주 기말배당금',
}
FILING_TYPES = {'dividend': '현금현물배당결정', 'meeting': '정기주주총회결과'}
REPORT_TITLE = re.compile(r'^(20\d{2})년 결산 (현금·현물배당 결정|정기주주총회 결과)$')
TR_PATH = re.compile(r'/html/body(?:/[a-z][a-z0-9]*(?:\[[1-9][0-9]*\])?)+/tr(?:\[[1-9][0-9]*\])?')


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def receipt_number(url):
    parts = urlsplit(url)
    values = parse_qs(parts.query).get('rcpNo', [])
    if ((parts.scheme, parts.netloc, parts.path) != ('https', 'dart.fss.or.kr', '/report/viewer.do')
            or parts.fragment or len(values) != 1 or not re.fullmatch(r'[0-9]{14}', values[0])):
        raise ValueError('invalid_dart_viewer_url')
    return values[0]


def original_document(chunk, cache, refresh):
    from lxml import html

    rcp_no = receipt_number(chunk['url'])
    digest = chunk['sha256']
    if not re.fullmatch(r'[0-9a-f]{64}', digest):
        raise ValueError('invalid_original_digest')
    path = cache / f'{digest}.html'
    from_dart = refresh or not path.is_file()
    raw = fetch(chunk['url'], allowed={'dart.fss.or.kr'}) if from_dart else path.read_bytes()
    if sha256(raw).hexdigest() != digest:
        raise ValueError(f'original_digest_mismatch:{rcp_no}')
    if from_dart:
        path.write_bytes(raw)
    root = html.fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
    return root


def role(cells, filing):
    label = re.sub(r'^\d+\.\s*', '', cells[0]) if cells else ''
    if len(cells) == 2 and filing == 'dividend' and label == '이사회결의일(결정일)':
        return 'dividend-date'
    if len(cells) == 2 and filing == 'meeting' and label == '주주총회일자':
        return 'meeting-date'
    if label != '1주당 배당금(원)' or len(cells) < 3 or cells[1] != '보통주식':
        return None
    if filing == 'dividend' and len(cells) == 3:
        return 'dividend-amount'
    if filing == 'meeting' and len(cells) == 4 and cells[2] == '기말배당금':
        return 'meeting-amount'
    return None


def row_link(url, cells, table_id):
    def encode(text):
        return quote(text, safe='').replace('-', '%2D')

    # The last two cells avoid starting inside a header shared by several rows.
    return f'{url}#{encode(table_id)}:~:text={encode(cells[-2])},{encode(cells[-1])}'


def cited_rows(chunk, company, periods, root):
    title = chunk['title'].removeprefix(company + ' ')
    match = REPORT_TITLE.fullmatch(title)
    if not match or not chunk['title'].startswith(company + ' ') or int(match[1]) not in periods:
        return []
    filing = 'meeting' if match[2] == '정기주주총회 결과' else 'dividend'
    receipt = receipt_number(chunk['url'])
    original_title = root.xpath('string(//title)').split('/')
    if original_title[:1] != [company] or len(original_title) < 3 or re.sub(r'[\sㆍ·]', '', original_title[1]) != FILING_TYPES[filing]:
        raise ValueError(f'original_title_mismatch:{receipt}')
    published = date.fromisoformat(chunk['publishedOn'])
    if published.strftime('%Y%m%d') != receipt[:8] or f'({published:%Y.%m.%d})' not in original_title[2]:
        raise ValueError(f'original_publication_date_mismatch:{receipt}')

    lines = chunk['text'].split('\n')
    if len(lines) != len(chunk['locations']):
        raise ValueError('row_alignment_mismatch')
    result = []
    for line, location in zip(lines, chunk['locations'], strict=True):
        kind = role(line.split(' | '), filing)
        if not kind:
            continue
        xpath = location.get('xpath', '')
        if location['kind'] != 'html-row' or not TR_PATH.fullmatch(xpath):
            raise ValueError('invalid_row_path')
        row, = root.xpath(xpath)
        original_cells = [' '.join(cell.text_content().split()) for cell in row.xpath('./td|./th')]
        if ' | '.join(original_cells) != line or kind != role(original_cells, filing):
            raise ValueError(f'original_row_mismatch:{receipt}')
        fragment = Fragment(location['partId'], 0, len(line))
        if origin_id(chunk['source'], chunk['sha256'], fragment) != location['spanId']:
            raise ValueError('row_span_id_mismatch')
        if kind.endswith('-date'):
            value = date.fromisoformat(original_cells[-1]).isoformat()
        else:
            amount = original_cells[-1]
            if not re.fullmatch(r'[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+', amount):
                raise ValueError('invalid_original_amount')
            value = f'{int(amount.replace(",", "")):,}원'
        table, = row.xpath('ancestor::table[1]')
        table_id = table.get('id', '')
        if not table_id or len(root.xpath('//*[@id=$id]', id=table_id)) != 1:
            raise ValueError('original_table_anchor_unavailable')
        result.append({'period': int(match[1]), 'field': kind, 'value': value, 'source': chunk['source'], 'receipt': receipt,
                       'originalUrl': chunk['url'], 'rowUrl': row_link(chunk['url'], original_cells, table_id),
                       'rowXPath': xpath, 'spanId': location['spanId'], 'partId': location['partId'],
                       'sha256': chunk['sha256'], 'quote': line, 'cells': original_cells, 'chunkId': chunk['id']})
    return result


def compose(periods, evidence, excluded=()):
    grouped = {}
    for item in evidence:
        if item['spanId'] not in excluded:
            key = (item['period'], item['field'])
            grouped.setdefault(key, {})[item['spanId']] = item
    results = []
    for period in periods:
        for field, label in FIELDS.items():
            options = list(grouped.get((period, field), {}).values())
            citation = options[0] if len(options) == 1 else None
            results.append({'period': period, 'field': field, 'label': label,
                            'value': citation['value'] if citation else None, 'citation': citation})
    count = sum(item['citation'] is not None for item in results)
    status = 'complete' if count == len(results) else 'partial' if count else 'unverified'
    return {'status': status, 'citedCount': count, 'expectedCount': len(results), 'items': results}


def render(company, scenarios):
    sections = []
    for name, caption, answer in scenarios:
        rows = []
        for item in answer['items']:
            label = escape(item['label'])
            support = item['citation']
            value = escape(item['value']) if support else '미확인'
            if support:
                href = escape(support['rowUrl'], quote=True)
                row_link_markup = f'<a href="{href}" data-row="{escape(support["rowXPath"])}">DART 원문 행</a>'
                original = f'<a href="{escape(support["originalUrl"], quote=True)}">공시 전체</a>'
                evidence = f'{row_link_markup} · {original}<br><small>{escape(support["quote"])}</small>'
            else:
                evidence = '선택한 원문에서 해당 행을 확인하지 못했습니다.'
            rows.append(f'<tr><td>{item["period"]}</td><th scope="row">{label}</th><td>{value}</td><td>{evidence}</td></tr>')
        summary = f'필수 근거 {answer["citedCount"]}/{answer["expectedCount"]}개 확인'
        sections.append(f'<section id="{name}"><h2>{escape(caption)}</h2><p>{summary}</p><table>'
                        '<thead><tr><th>결산연도</th><th>항목</th><th>확인 결과</th><th>원문 근거</th></tr></thead>'
                        f'<tbody>{"".join(rows)}</tbody></table></section>')
    title = escape(f'{company} 결산배당 근거 확인')
    return ('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            f'<title>{title}</title><style>body{{font:16px/1.5 system-ui;margin:2rem auto;padding:0 1rem;max-width:64rem;color:#132435}}'
            'section{margin:2rem 0;overflow-x:auto}h2{margin-bottom:.2rem}table{border-collapse:collapse;width:100%}'
            'th,td{border-bottom:1px solid #c8d4e0;text-align:left;padding:.55em;vertical-align:top}thead{background:#eef4f9}'
            'a{color:#145996}small{color:#4c5f71}</style>'
            f'<h1>{title}</h1><p>원문 행 링크로 공시 본문의 해당 표 행을 확인할 수 있습니다.</p>{"".join(sections)}</html>\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ('prepared', 'report', 'cache', 'out'):
        parser.add_argument('--' + option, type=local_path, required=True)
    parser.add_argument('--question', required=True)
    parser.add_argument('--company', required=True)
    parser.add_argument('--periods', nargs='+', type=int, required=True)
    parser.add_argument('--refresh', action='store_true')
    args = parser.parse_args()
    prepared = read_json(args.prepared)
    report = read_json(args.report)
    query, = (row for row in prepared['questions'] if row['id'] == args.question)
    result, = (row for row in report['results'] if row['id'] == args.question)
    periods = sorted(set(args.periods))
    if (args.company not in query['text'] or any(f'{period}년' not in query['text'] for period in periods)
            or query['text'] != result['question'] or query['asOf'] != result['asOf']):
        raise ValueError('question_context_mismatch')
    chunks = {chunk['id']: chunk for chunk in prepared['chunks']}
    args.cache.mkdir(parents=True, exist_ok=True)
    args.out.mkdir(parents=True, exist_ok=True)
    originals = {}
    by_method = {}
    for method in ('denseAdaptive', 'denseVersions', 'hybridAdaptive', 'hybridVersions'):
        delivered = result['delivery'][method]
        ids = delivered['chunkIds']
        if len(ids) != len(set(ids)):
            raise ValueError('duplicate_delivered_chunk')
        ranked = result['trace'][method][:delivered['limit']]
        if ids != [row['id'] for row in ranked]:
            raise ValueError('delivery_trace_mismatch')
        evidence = []
        for trace in ranked:
            chunk = chunks[trace['id']]
            if (chunk['publishedOn'] > query['asOf'] or
                    any(chunk[key] != trace[key] for key in ('source', 'url', 'sha256', 'publishedOn', 'locations'))):
                raise ValueError('selected_chunk_mismatch')
            if not chunk['title'].startswith(args.company + ' '):
                continue
            source_key = (chunk['url'], chunk['sha256'])
            if source_key not in originals:
                originals[source_key] = original_document(chunk, args.cache, args.refresh)
            evidence.extend(cited_rows(chunk, args.company, periods, originals[source_key]))
        by_method[method] = evidence
    answers = {method: compose(periods, rows) for method, rows in by_method.items()}
    full = answers['denseAdaptive']
    available = [item['citation'] for item in full['items'] if item['citation']]
    target = next((item for item in available if item['period'] == periods[0] and item['field'] == 'meeting-amount'),
                  available[0] if available else None)
    partial = compose(periods, by_method['denseAdaptive'], excluded=(target['spanId'],) if target else ())
    empty = compose(periods, [])
    payload = {'question': query['text'], 'snapshot': report['snapshot'], 'originalsVerified': len(originals),
               'answers': answers, 'oneRowRemoved': partial, 'noEvidence': empty}
    (args.out / 'citation-verification.json').write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    scenarios = [('complete', '선택된 근거 전체 답변', full), ('fixed-five', '고정 5개 근거 답변', answers['denseVersions'])]
    if target:
        caption = f'{target["period"]}년 {FIELDS[target["field"]]} 행을 제외한 답변'
        scenarios.append(('one-row-removed', caption, partial))
    (args.out / 'citation-verification.html').write_text(render(args.company, scenarios), encoding='utf-8')
    print(json.dumps({'originals': len(originals), 'cited': {key: row['citedCount'] for key, row in answers.items()},
                      'oneRowRemoved': partial['citedCount'], 'noEvidence': empty['citedCount']}))


if __name__ == '__main__':
    main()
