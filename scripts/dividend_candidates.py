"""Link public dividend, record-date and AGM filings through DART evidence."""
from __future__ import annotations

import argparse
import json
import re
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from collector import COMPANIES, KST, ROOT, CollectionError, collect_filings, decode, fetch, plain, write_json
from dart_sections import nodes, viewer_url
from treasury_attachment_review import FilingMenus, option_values, report_url
from treasury_holdings import DATE, table_rows

COVERAGE_START = '2025-12-01'
KINDS = {
    '현금현물배당결정': 'dividend',
    '현금현물배당을위한주주명부폐쇄(기준일)결정': 'record',
    '정기주주총회결과': 'meeting_result',
    '임시주주총회결과': 'meeting_result',
    '주주총회소집공고': 'meeting_notice',
    '기업지배구조보고서공시': 'governance',
}
KIND_LABELS = {
    'dividend': '배당결정', 'record': '배당기준일 결정', 'meeting_result': '주총 결과',
    'meeting_notice': '주총 소집공고', 'governance': '기업지배구조보고서',
}
VERSION_LABELS = {
    'current': '최신 확인 판본', 'historical': '종전 판본', 'unverified': '판본 확인 필요', 'withdrawn': '철회 표시',
}
CHARTER_AGENDA = re.compile(r'정관(?:일부)?변경(?:의)?(?:건|안)')
RELATED = re.compile(r'''href\s*=\s*["'](?:https://dart\.fss\.or\.kr)?/dsaf001/main\.do\?rcpNo=(\d{14})(?=[&"'])''', re.I)


def normalized(text):
    return re.sub(r'[\sᆞㆍ·∙・]', '', unicodedata.normalize('NFKC', text))


def filing_type(title):
    text = normalized(title)
    prefix = re.match(r'^\[([^\]]+)\]', text)
    if prefix:
        text = text[prefix.end():]
    subsidiary = text.endswith('(자회사의주요경영사항)')
    if subsidiary:
        text = text.removesuffix('(자회사의주요경영사항)')
    return KINDS.get(text), 'subsidiary' if subsidiary else 'own', prefix[1] if prefix else None


def read_family(main, receipt, indexed, current):
    if current['withdrawn']:
        return 'withdrawn', [receipt]
    try:
        options = FilingMenus(main).menus.get('family', [])
        history = []
        selected = []
        for attrs, label in options:
            params, posted, _, title = option_values(attrs, label)
            number = params['rcpNo'][0]
            other = indexed.get(number)
            if (set(params) != {'rcpNo'} or number[:8] != posted.strftime('%Y%m%d') or not other
                    or any(other[key] != current[key] for key in ('companyId', 'scope', 'kind'))
                    or filing_type(title)[0] != current['kind']):
                return 'unverified', [receipt]
            history.append(number)
            if 'selected' in attrs:
                selected.append(number)
    except ValueError:
        return 'unverified', [receipt]
    if (selected != [receipt] or len(set(history)) != len(history)
            or indexed[min(history)]['marker'] is not None
            or (('정' in current['remarks'] or current['marker']) and len(history) == 1)):
        return 'unverified', [receipt]
    latest = max(history)
    if indexed[latest]['withdrawn']:
        return 'unverified', sorted(history)
    return ('current' if latest == receipt else 'historical'), sorted(history)


def content_sources(main, receipt, kind):
    legacy = re.search(r'viewDoc\(\s*"' + receipt + r'"\s*,\s*"(\d+)"\s*,\s*"0"\s*,\s*"0"\s*,\s*"0"\s*,\s*"HTML"', main)
    if legacy:
        return [viewer_url({'rcpNo': receipt, 'dcmNo': legacy[1], 'eleId': '0',
                            'offset': '0', 'length': '0', 'dtd': 'HTML'})]
    if kind != 'meeting_notice':
        return []
    tree = [node for node in nodes(main) if node['rcpNo'] == receipt]
    sections = []
    for topic in ('주주총회소집공고', '주주총회목적사항별기재사항'):
        candidates = [node for node in tree if normalized(node['text']).endswith(topic)]
        if candidates:
            sections.append(viewer_url(candidates[-1]))
    return sections


def source_date(cells, labels):
    values = set()
    for row in cells:
        if len(row) < 2:
            continue
        labels_in_row = {re.sub(r'^\d+\.', '', normalized(cell)) for cell in row[:-1]}
        match = re.fullmatch(DATE, row[-1].strip())
        if labels_in_row.intersection(labels) and match:
            try:
                values.add(date(*(int(value) for value in match.groups())).isoformat())
            except ValueError:
                return None
    return values.pop() if len(values) == 1 else None


def source_values(kind, documents):
    cells = [row for document in documents for row in table_rows(document)]
    text = normalized('\n'.join(plain(document) for document in documents))
    charter = None
    charter_articles = []
    if kind in ('meeting_notice', 'meeting_result') and CHARTER_AGENDA.search(text):
        charter = 'proposal' if kind == 'meeting_notice' else 'mentioned'
        agenda_title = re.compile(r'^(?:제\d+호의안[:.]?)?' + CHARTER_AGENDA.pattern)
        for row in cells:
            titles = [normalized(cell) for cell in row if agenda_title.match(normalized(cell))]
            if titles:
                charter_articles.extend(re.findall(r'제\d+조(?:의\d+)?', ' '.join(titles)))
                if kind == 'meeting_result' and any(normalized(cell) == '가결' for cell in row):
                    charter = 'passed'
    dividend_types = {
        normalized(row[-1]).removesuffix('배당') for row in cells
        if len(row) == 2 and re.sub(r'^\d+\.', '', normalized(row[0])) == '배당구분'
    }
    recognized_types = dividend_types.intersection({'결산', '중간', '분기'})
    record_labels = {'배당기준일'} if kind == 'dividend' else {'기준일'} if kind == 'record' else set()
    return {
        'charter': charter,
        'charterArticles': list(dict.fromkeys(charter_articles)),
        'dividendType': recognized_types.pop() if len(recognized_types) == 1 else None,
        'recordDate': source_date(cells, record_labels) if record_labels else None,
        'meetingDate': source_date(cells, {'주주총회일자', '주주총회예정일자'}),
    }


def inspect_filing(candidate, indexed, request):
    receipt, company, kind = (candidate[key] for key in ('receipt', 'company', 'kind'))
    main = decode(request(candidate['url']))
    if not re.search(r'<title>\s*' + re.escape(company) + r'/', main, flags=re.I):
        raise CollectionError('dividend_filing_identity_mismatch')
    version, family = read_family(main, receipt, indexed, candidate)
    urls = content_sources(main, receipt, kind) if candidate['scope'] == 'own' else []
    documents = [decode(request(url)) for url in urls]
    if any('자회사인' in normalized(plain(doc))[:600] for doc in documents):
        raise CollectionError('dividend_filing_scope_mismatch')
    values = source_values(kind, documents)
    related = sorted({number for doc in documents for number in RELATED.findall(doc)
                      if number != receipt and number in indexed})
    return {**candidate, **values, 'version': version, 'family': family, 'sources': urls,
            'relatedReceipts': related, 'links': []}


def connect_filings(filings):
    current = [item for item in filings if item['version'] == 'current' and item['scope'] == 'own']
    available = {item['receipt']: item for item in current}
    original_receipts = {
        item['receipt']: max(item['family'])
        for item in filings if item['version'] == 'historical' and item['scope'] == 'own'
    }
    for row in current:
        links = {}
        for receipt in row['relatedReceipts']:
            target = available.get(original_receipts.get(receipt, receipt))
            if target and target['companyId'] == row['companyId']:
                number = target['receipt']
                if number not in links or number == receipt:
                    links[number] = {'receipt': number, 'relation': 'dart_related', 'citedReceipt': receipt}
        row['links'] = list(links.values())
    by_record = {}
    for row in current:
        if row['kind'] in ('dividend', 'record') and row['recordDate'] and row['dividendType']:
            key = (row['companyId'], row['recordDate'], row['dividendType'])
            pair = by_record.setdefault(key, {'dividend': [], 'record': []})
            pair[row['kind']].append(row)
    for pair in by_record.values():
        if len(pair['dividend']) == len(pair['record']) == 1:
            decision, notice = pair['dividend'][0], pair['record'][0]
            for row, target in ((decision, notice), (notice, decision)):
                if target['receipt'] not in {link['receipt'] for link in row['links']}:
                    row['links'].append({'receipt': target['receipt'], 'relation': 'matching_record', 'citedReceipt': None})


def confirm_families(filings):
    by_receipt = {item['receipt']: item for item in filings}
    uncertain = {
        number
        for item in filings
        if any(by_receipt[member]['family'] != item['family'] or by_receipt[member]['version'] == 'unverified'
               for member in item['family'])
        for number in item['family']
    }
    for number in uncertain:
        if by_receipt[number]['version'] != 'withdrawn':
            by_receipt[number]['version'] = 'unverified'


def reviewed_receipts():
    evidence = json.loads((ROOT / 'src/dividend-evidence.json').read_text(encoding='utf-8'))
    urls = [url for item in evidence for url in (
        item['governance']['url'], item['dividend']['decisionUrl'], item['dividend']['meetingUrl'],
        item['dividend'].get('recordNoticeUrl'),
    ) if url]
    return {parse_qs(urlsplit(url).query)['rcpNo'][0] for url in urls}


def build_snapshot(rows, today, *, previous=None, expected=(), request=fetch):
    indexed = {}
    for row in rows:
        kind, scope, marker = filing_type(row['title'])
        if not kind:
            continue
        receipt = row['receipt_no']
        if receipt in indexed:
            raise CollectionError('duplicate_dividend_receipt')
        indexed[receipt] = {
            'receipt': receipt, 'companyId': row['company_id'], 'company': COMPANIES[row['company_id']][0],
            'title': row['title'], 'kind': kind, 'scope': scope, 'filedOn': row['received_date'],
            'url': report_url(receipt), 'marker': marker, 'remarks': row.get('remarks', ''),
            'withdrawn': '철' in row.get('remarks', '') or marker == '철회',
        }
    old = {item['receipt']: item for item in previous['filings']} if previous else {}
    if not set(indexed) >= (set(old) | set(expected)):
        raise CollectionError('dividend_listing_coverage_lost')
    with ThreadPoolExecutor(max_workers=3) as workers:
        filings = list(workers.map(lambda item: inspect_filing(item, indexed, request), indexed.values()))
    confirm_families(filings)
    connect_filings(filings)
    return {
        'checkedOn': today, 'coverageStart': COVERAGE_START,
        'newReceipts': sorted(indexed.keys() - old.keys(), reverse=True) if previous else [],
        'changedReceipts': sorted((item['receipt'] for item in filings if item['receipt'] in old
                                  and item != old[item['receipt']]), reverse=True),
        'filings': sorted(filings, key=lambda item: item['receipt'], reverse=True),
    }


def markdown_summary(snapshot):
    filings = snapshot['filings']
    own = [item for item in filings if item['scope'] == 'own']
    subsidiary_count = len(filings) - len(own)
    changes = set(snapshot['newReceipts']) | set(snapshot['changedReceipts'])
    visible = [item for item in own if item['receipt'] in changes]
    visible.extend(item for item in own if item['receipt'] not in changes and item['version'] != 'historical')
    lines = [
        '## 배당·주총 공개 공시', '',
        f"조회 {snapshot['checkedOn']} · 본사 {len(own)}건 · 별도 자회사 공시 {subsidiary_count}건",
        f"새 접수 {len(snapshot['newReceipts'])}건 · 변경 {len(snapshot['changedReceipts'])}건", '',
        '| 회사 | 공시 | 접수 | 판본 | 근거 |', '|---|---|---|---|---|',
    ]
    for item in visible[:15]:
        key = item['receipt']
        revision = VERSION_LABELS[item['version']] + (' · 신규·변경' if key in changes else '')
        evidence = [f"[{link['receipt']}]({report_url(link['receipt'])})" for link in item['links']]
        if item['charter']:
            evidence.insert(0, {'proposal': '정관 변경 안건', 'mentioned': '정관 안건 결과 확인',
                                'passed': '정관 변경 가결 표시'}[item['charter']])
        lines.append(f"| {item['company']} | {KIND_LABELS[item['kind']]} | [{key}]({item['url']}) | {revision} | {' · '.join(evidence)} |")
    new_subsidiaries = [item for item in filings if item['scope'] == 'subsidiary' and item['receipt'] in changes]
    if new_subsidiaries:
        lines.extend(['', '### 새로 발견되거나 바뀐 자회사 관련 공시', ''])
        lines.extend(f"- {item['company']} {KIND_LABELS[item['kind']]} [{item['receipt']}]({item['url']})"
                     for item in new_subsidiaries[:15])
    return '\n'.join(lines) + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, help='Refresh a public candidate snapshot.')
    parser.add_argument('--summary', type=Path, help='Append a public Markdown run summary.')
    args = parser.parse_args()
    today = datetime.now(KST).date().isoformat()
    previous = json.loads(args.output.read_text(encoding='utf-8')) if args.output and args.output.is_file() else None
    rows = [row for company in COMPANIES for row in collect_filings(company, COVERAGE_START, today)[0]]
    snapshot = build_snapshot(rows, today, previous=previous, expected=reviewed_receipts())
    if args.output:
        write_json(args.output, snapshot)
        print(f"Wrote a public snapshot for {len(snapshot['filings'])} dividend and AGM filings.")
    else:
        print(json.dumps(snapshot, ensure_ascii=False, indent=2))
    if args.summary:
        with args.summary.open('a', encoding='utf-8') as output:
            output.write(markdown_summary(snapshot))


if __name__ == '__main__':
    try:
        main()
    except (CollectionError, ValueError) as error:
        raise SystemExit(f'dividend_review_failed: {error}') from None
