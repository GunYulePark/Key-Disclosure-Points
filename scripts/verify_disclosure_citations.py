"""Render local dividend and correction answers from verified DART rows."""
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
VERSION_TITLE = re.compile(r'^20\d{2}년 결산 (?:기재정정 )?(현금·현물배당 결정|정기주주총회 결과)$')
TR_PATH = re.compile(r'/html/body(?:/[a-z][a-z0-9]*(?:\[[1-9][0-9]*\])?)+/tr(?:\[[1-9][0-9]*\])?')
TABLE_PATH = re.compile(r'/html/body(?:/[a-z][a-z0-9]*(?:\[[1-9][0-9]*\])?)*/table(?:\[[1-9][0-9]*\])?')
CORRECTION_HEADER = ['정정항목', '정정전', '정정후']
CORRECTION_FIELDS = {
    'record-date-change': ('배당기준일 정정', r'배당\s*기준일', 'date'),
    'common-amount-change': ('보통주 주당 배당금 정정', r'1주당\s*배당금.*보통주', 'amount'),
    'total-amount-change': ('배당금 총액 정정', r'배당금\s*총액', 'amount'),
    'board-date-change': ('이사회 결정일 정정', r'이사회\s*(?:결의일|결정일)', 'date'),
    'director-status-change': ('사외이사 선임 구분 정정', r'사외이사.*선임\s*여부', 'text'),
}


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


def row_link(url, cells, table_id, *, correction=False):
    def encode(text):
        return quote(text, safe='').replace('-', '%2D')

    # Numeric corrections need the row label to distinguish repeated amounts.
    # Text corrections can start at the value when their label spans blocks.
    start = cells[0] if correction and re.search(r'[0-9]', cells[-2]) else cells[-2]
    return f'{url}#{encode(table_id)}:~:text={encode(start)},{encode(cells[-1])}'


def verify_original_title(chunk, company, filing, root):
    receipt = receipt_number(chunk['url'])
    original_title = root.xpath('string(//title)').split('/')
    if original_title[:1] != [company] or len(original_title) < 3 or re.sub(r'[\sㆍ·]', '', original_title[1]) != FILING_TYPES[filing]:
        raise ValueError(f'original_title_mismatch:{receipt}')
    published = date.fromisoformat(chunk['publishedOn'])
    if published.strftime('%Y%m%d') != receipt[:8] or f'({published:%Y.%m.%d})' not in original_title[2]:
        raise ValueError(f'original_publication_date_mismatch:{receipt}')
    return receipt


def aligned_rows(chunk):
    lines = chunk['text'].split('\n')
    if len(lines) != len(chunk['locations']):
        raise ValueError('row_alignment_mismatch')
    return zip(lines, chunk['locations'], strict=True)


def cells_from(row):
    return [' '.join(cell.text_content().split()) for cell in row.xpath('./td|./th')]


def verified_row(chunk, root, line, location, receipt, *, correction=False):
    xpath = location.get('xpath')
    if location['kind'] != 'html-row':
        raise ValueError('invalid_row_kind')
    if xpath and TR_PATH.fullmatch(xpath):
        row, = root.xpath(xpath)
    elif not xpath and TABLE_PATH.fullmatch(location.get('table', '')) and type(location.get('rowNumber')) is int:
        table, = root.xpath(location['table'])
        rows = table.xpath('./thead/tr|./tbody/tr|./tfoot/tr|./tr')
        number = location['rowNumber']
        if not 1 <= number <= len(rows):
            raise ValueError('invalid_original_row_number')
        row = rows[number - 1]
        xpath = root.getroottree().getpath(row)
    else:
        raise ValueError('invalid_row_path')
    cells = cells_from(row)
    if ' | '.join(cells) != line:
        raise ValueError(f'original_row_mismatch:{receipt}')
    fragment = Fragment(location['partId'], 0, len(line))
    if origin_id(chunk['source'], chunk['sha256'], fragment) != location['spanId']:
        raise ValueError('row_span_id_mismatch')
    table, = row.xpath('ancestor::table[1]')
    table_id = table.get('id', '')
    if not table_id or len(root.xpath('//*[@id=$id]', id=table_id)) != 1:
        raise ValueError('original_table_anchor_unavailable')
    if correction and not any(cells_from(item) == CORRECTION_HEADER for item in table.xpath('.//tr')):
        raise ValueError('original_correction_header_mismatch')
    return {'source': chunk['source'], 'receipt': receipt, 'originalUrl': chunk['url'],
            'rowUrl': row_link(chunk['url'], cells, table_id, correction=correction),
            'rowXPath': xpath, 'spanId': location['spanId'], 'partId': location['partId'],
            'sha256': chunk['sha256'], 'quote': line, 'cells': cells, 'chunkId': chunk['id']}


def formatted_value(value, kind):
    if kind == 'date':
        return date.fromisoformat(value).isoformat()
    if kind == 'amount':
        if not re.fullmatch(r'[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+', value):
            raise ValueError('invalid_original_amount')
        return f'{int(value.replace(",", "")):,}원'
    return value


def cited_rows(chunk, company, periods, root):
    title = chunk['title'].removeprefix(company + ' ')
    match = REPORT_TITLE.fullmatch(title)
    if not match or not chunk['title'].startswith(company + ' ') or int(match[1]) not in periods:
        return []
    filing = 'meeting' if match[2] == '정기주주총회 결과' else 'dividend'
    receipt = verify_original_title(chunk, company, filing, root)
    result = []
    for line, location in aligned_rows(chunk):
        kind = role(line.split(' | '), filing)
        if not kind:
            continue
        evidence = verified_row(chunk, root, line, location, receipt)
        value = formatted_value(evidence['cells'][-1], 'date' if kind.endswith('-date') else 'amount')
        result.append({**evidence, 'period': int(match[1]), 'field': kind, 'value': value})
    return result


def cited_version_rows(chunk, company, root):
    match = VERSION_TITLE.fullmatch(chunk['title'].removeprefix(company + ' '))
    if not match or not chunk['title'].startswith(company + ' '):
        return []
    filing = 'meeting' if match[1] == '정기주주총회 결과' else 'dividend'
    receipt = verify_original_title(chunk, company, filing, root)
    lines = list(aligned_rows(chunk))
    has_header = any(line.split(' | ') == CORRECTION_HEADER for line, _ in lines)
    result = []
    for line, location in lines:
        cells = line.split(' | ')
        field = role(cells, filing)
        if filing == 'dividend' and len(cells) == 2 and re.fullmatch(r'(?:\d+\.\s*)?배당기준일', cells[0]):
            field = 'dividend-record-date'
        if field:
            evidence = verified_row(chunk, root, line, location, receipt)
            value = formatted_value(evidence['cells'][-1], 'date' if field.endswith('-date') else 'amount')
            result.append({**evidence, 'field': field, 'value': value})
        if not has_header or not (len(cells) == 3 and cells[1] and cells[2] and cells[1] != cells[2]):
            continue
        correction = next(((key, kind) for key, (_, pattern, kind) in CORRECTION_FIELDS.items() if re.search(pattern, cells[0])), None)
        if correction:
            key, kind = correction
            evidence = verified_row(chunk, root, line, location, receipt, correction=True)
            before, after = (formatted_value(cell, kind) for cell in evidence['cells'][1:])
            result.append({**evidence, 'field': key, 'before': before, 'after': after, 'value': f'{before} → {after}'})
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
    return answer_summary(results)


def answer_summary(results):
    count = sum(item['citation'] is not None for item in results)
    status = 'complete' if count == len(results) else 'partial' if count else 'unverified'
    return {'status': status, 'citedCount': count, 'expectedCount': len(results), 'items': results}


def compose_versions(required, evidence):
    labels = {**FIELDS, **{key: data[0] for key, data in CORRECTION_FIELDS.items()}}
    grouped = {}
    for item in evidence:
        grouped.setdefault((item['receipt'], item['field']), {})[item['spanId']] = item
    if not required or len(set(required)) != len(required):
        raise ValueError('invalid_required_version_slots')
    results = []
    for slot in required:
        receipt, field = slot.split(':')
        if not re.fullmatch(r'[0-9]{14}', receipt) or field not in labels:
            raise ValueError('unsupported_version_slot')
        options = list(grouped.get((receipt, field), {}).values())
        citation = options[0] if len(options) == 1 else None
        results.append({'receipt': receipt, 'field': field, 'label': labels[field],
                        'value': citation['value'] if citation else None, 'citation': citation})
    return answer_summary(results)


def render(company, scenarios, *, versioned=False):
    sections = []
    for name, caption, answer in scenarios:
        rows = []
        for item in answer['items']:
            label = escape(item['label'])
            support = item['citation']
            value = escape(item['value']) if support else '미확인'
            if support:
                href = escape(support['rowUrl'], quote=True)
                label_text = escape(support.get('linkLabel', 'DART 원문 행'))
                row_link_markup = f'<a href="{href}" data-row="{escape(support["rowXPath"])}">{label_text}</a>'
                original = f'<a href="{escape(support["originalUrl"], quote=True)}">공시 전체</a>'
                links = [row_link_markup, original]
                if attachment := support.get('attachmentUrl'):
                    links.append(f'<a href="{escape(attachment, quote=True)}">첨부 원본</a>')
                evidence = ' · '.join(links) + f'<br><small>{escape(support["quote"])}</small>'
            else:
                evidence = '선택한 원문에서 해당 행을 확인하지 못했습니다.'
            identifier = escape(str(item['receipt'] if versioned else item['period']))
            rows.append(f'<tr><td>{identifier}</td><th scope="row">{label}</th><td>{value}</td><td>{evidence}</td></tr>')
        summary = f'필수 근거 {answer["citedCount"]}/{answer["expectedCount"]}개 확인'
        column = '접수번호' if versioned else '결산연도'
        sections.append(f'<section id="{name}"><h2>{escape(caption)}</h2><p>{summary}</p><table>'
                        f'<thead><tr><th>{column}</th><th>항목</th><th>확인 결과</th><th>원문 근거</th></tr></thead>'
                        f'<tbody>{"".join(rows)}</tbody></table></section>')
    title = escape(f'{company} {"공시 판본" if versioned else "결산배당"} 근거 확인')
    return ('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            f'<title>{title}</title><style>body{{font:16px/1.5 system-ui;margin:2rem auto;padding:0 1rem;max-width:64rem;color:#132435}}'
            'section{margin:2rem 0;overflow-x:auto}h2{margin-bottom:.2rem}table{border-collapse:collapse;width:100%}'
            'th,td{border-bottom:1px solid #c8d4e0;text-align:left;padding:.55em;vertical-align:top}thead{background:#eef4f9}'
            'a{color:#145996}small{color:#4c5f71}</style>'
            f'<h1>{title}</h1><p>원문 행 링크로 공시 본문의 해당 표 행을 확인할 수 있습니다.</p>{"".join(sections)}</html>\n')


def selected_evidence(ranked, query, chunks, originals, args):
    evidence = []
    for trace in ranked:
        chunk = chunks[trace['id']]
        if (chunk['publishedOn'] > query['asOf'] or chunk['source'] in query['forbiddenSources'] or
                any(chunk[key] != trace[key] for key in ('source', 'url', 'sha256', 'publishedOn', 'locations'))):
            raise ValueError('selected_chunk_mismatch')
        if not chunk['title'].startswith(args.company + ' '):
            continue
        source_key = (chunk['url'], chunk['sha256'])
        if source_key not in originals:
            originals[source_key] = original_document(chunk, args.cache, args.refresh)
        root = originals[source_key]
        rows = cited_version_rows(chunk, args.company, root) if args.versioned else cited_rows(chunk, args.company, args.periods, root)
        evidence.extend(rows)
    return evidence


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ('prepared', 'report', 'cache', 'out'):
        parser.add_argument('--' + option, type=local_path, required=True)
    parser.add_argument('--question', required=True)
    parser.add_argument('--company', required=True)
    parser.add_argument('--periods', nargs='+', type=int, default=[])
    parser.add_argument('--versioned', action='store_true')
    parser.add_argument('--withhold-receipt')
    parser.add_argument('--alternate-receipt')
    parser.add_argument('--refresh', action='store_true')
    args = parser.parse_args()
    challenge = args.withhold_receipt or args.alternate_receipt
    if args.versioned == bool(args.periods) or challenge and (not args.versioned or not args.withhold_receipt or
            not args.alternate_receipt or args.withhold_receipt == args.alternate_receipt):
        parser.error('choose --periods or --versioned, and pair distinct challenge receipts in versioned mode')
    prepared = read_json(args.prepared)
    report = read_json(args.report)
    query, = (row for row in prepared['questions'] if row['id'] == args.question)
    result, = (row for row in report['results'] if row['id'] == args.question)
    args.periods = sorted(set(args.periods))
    if (args.company not in query['text'] or any(f'{period}년' not in query['text'] for period in args.periods)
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
        by_method[method] = selected_evidence(ranked, query, chunks, originals, args)

    extra = {}
    scenario = None
    if args.versioned:
        plans = [tuple(result['selection']['versionRows'][method].get('required', ())) for method in ('denseAdaptive', 'hybridAdaptive')]
        required, alternate_plan = plans
        if not required or required != alternate_plan:
            raise ValueError('unresolved_required_version_slots')
        answers = {method: compose_versions(required, rows) for method, rows in by_method.items()}
        empty = compose_versions(required, [])
        if challenge:
            if (not any(slot.startswith(args.withhold_receipt + ':') for slot in required) or
                    not any(item['receipt'] == args.withhold_receipt and item['citation'] for item in answers['denseAdaptive']['items'])):
                raise ValueError('requested_challenge_receipt_unavailable')
            ranked = [row for row in result['trace']['denseAdaptive'] if row['version'] == args.alternate_receipt]
            alternate = selected_evidence(ranked, query, chunks, originals, args)
            if not alternate:
                raise ValueError('alternate_receipt_unavailable')
            kept = [row for row in by_method['denseAdaptive'] if row['receipt'] != args.withhold_receipt]
            partial = compose_versions(required, [*kept, *alternate])
            extra['receiptWithheld'] = {'receipt': args.withhold_receipt, 'alternateReceipt': args.alternate_receipt,
                                        'alternateRows': alternate, 'answer': partial}
            scenario = ('receipt-withheld', f'{args.withhold_receipt} 판본을 제외한 답변', partial)
    else:
        answers = {method: compose(args.periods, rows) for method, rows in by_method.items()}
        empty = compose(args.periods, [])
        available = [item['citation'] for item in answers['denseAdaptive']['items'] if item['citation']]
        target = next((item for item in available if item['period'] == args.periods[0] and item['field'] == 'meeting-amount'),
                      available[0] if available else None)
        partial = compose(args.periods, by_method['denseAdaptive'], excluded=(target['spanId'],) if target else ())
        extra['oneRowRemoved'] = partial
        if target:
            scenario = ('one-row-removed', f'{target["period"]}년 {FIELDS[target["field"]]} 행을 제외한 답변', partial)
    payload = {'question': query['text'], 'snapshot': report['snapshot'], 'originalsVerified': len(originals),
               'answers': answers, 'noEvidence': empty, **extra}
    (args.out / 'citation-verification.json').write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    scenarios = [('complete', '선택된 근거 전체 답변', answers['denseAdaptive']),
                 ('fixed-five', '고정 5개 근거 답변', answers['denseVersions'])]
    if scenario:
        scenarios.append(scenario)
    (args.out / 'citation-verification.html').write_text(render(args.company, scenarios, versioned=args.versioned), encoding='utf-8')
    summary = {'originals': len(originals), 'cited': {key: row['citedCount'] for key, row in answers.items()}, 'noEvidence': empty['citedCount']}
    if scenario:
        summary['receiptWithheld' if args.versioned else 'oneRowRemoved'] = scenario[2]['citedCount']
    print(json.dumps(summary))


if __name__ == '__main__':
    main()
