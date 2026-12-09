"""Compare the DART filing histories in the public treasury attachment pilot."""
from __future__ import annotations

import argparse
import json
import re
from calendar import monthrange
from datetime import date, datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, urlencode

from collector import COMPANIES, KST, ROOT, CollectionError, collect_filings, decode, digest, fetch, write_json
from dart_sections import nodes, viewer_url
from treasury_holdings import compact, review_holdings, section, stock_count

EFFECTIVE = date(2026, 6, 30)
MAIN = 'https://dart.fss.or.kr/dsaf001/main.do?'
REPORT_NAMES = {'half': '반기보고서', 'annual': '사업보고서', 'quarter': '분기보고서'}
ATTACHMENT = '자기주식보고서'
REGULAR_PREFIX = r'(?:\[([^\]]+)\]\s*)?(반기보고서|사업보고서|분기보고서)\s*\('
REGULAR_REPORT = re.compile(REGULAR_PREFIX + r'(\d{4})\.(\d{2})\)')
SOURCES = [
    {'label': '자본시장법 시행령 제176조의2 제6항', 'url': 'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=287509&efYd=20260630&ancYnChk=0&joNo=017602&urlMode=lsInfoP'},
    {'label': '금감원 설명회 PDF 17쪽 · 보고서별 첨부', 'url': 'https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=dafd3c349b224fa6813346e772240a62&fileSn=1#page=17'},
]


def report_url(receipt, document=None):
    params = {'rcpNo': receipt}
    if document:
        params['dcmNo'] = document
    return MAIN + urlencode(params)


class FilingMenus(HTMLParser):
    def __init__(self, document):
        super().__init__()
        self.menus = {}
        self.menu = None
        self.option = None
        self.feed(document)
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'select':
            self.menu = attrs.get('id')
            if self.menu in ('family', 'att'):
                if self.menu in self.menus:
                    raise ValueError('duplicate_filing_menu')
                self.menus[self.menu] = []
        elif tag == 'option' and self.menu in self.menus:
            self.option = (attrs, [])

    def handle_data(self, text):
        if self.option is not None:
            self.option[1].append(text)

    def handle_endtag(self, tag):
        if tag == 'option' and self.option is not None:
            attrs, parts = self.option
            if attrs.get('value') != 'null':
                self.menus[self.menu].append((attrs, ' '.join(''.join(parts).split())))
            self.option = None
        elif tag == 'select':
            if self.option is not None:
                raise ValueError('unclosed_filing_option')
            self.menu = None


def option_values(attrs, label):
    params = parse_qs(attrs.get('value', ''), strict_parsing=True)
    receipts = params.get('rcpNo', [])
    if len(receipts) != 1 or not re.fullmatch(r'\d{14}', receipts[0]):
        raise ValueError('invalid_filing_receipt')
    match = re.fullmatch(r'(\d{4}\.\d{2}\.\d{2})\s*(?:\[([^\]]+)\]\s*)?(.+)', label)
    if not match:
        raise ValueError('unknown_filing_option_label')
    return params, date.fromisoformat(match[1].replace('.', '-')), match[2], match[3]


def read_listing(raw, receipt, company, name):
    document = decode(raw)
    title = re.search(r'<title>\s*([^<]+?)\s*</title>', document, re.I)
    if not title or not title[1].startswith(f'{company}/{name}/'):
        raise ValueError('unexpected_filing_page')
    menus = FilingMenus(document).menus
    if 'family' not in menus:
        raise ValueError('missing_filing_history')

    versions = {}
    selected = []
    for attrs, label in menus['family']:
        params, posted, marker, title = option_values(attrs, label)
        number = params['rcpNo'][0]
        if (set(params) != {'rcpNo'} or number in versions or title != name
                or marker not in (None, '정정') or number[:8] != posted.strftime('%Y%m%d')):
            raise ValueError('unknown_filing_history')
        versions[number] = posted
        if 'selected' in attrs:
            selected.append(number)
    if selected != [receipt]:
        raise ValueError('selected_receipt_mismatch')

    # DART shows a cumulative attachment menu even on previous receipts.
    # A missing or unfamiliar half-year menu must never imply an omitted file.
    attachments = [] if 'att' in menus else None
    for attrs, label in menus.get('att', []):
        params, posted, marker, title = option_values(attrs, label)
        normalized = re.sub(r'\s+', '', title)
        if normalized != ATTACHMENT:
            if ATTACHMENT in normalized:
                raise ValueError('unfamiliar_treasury_attachment_title')
            continue
        documents = params.get('dcmNo', [])
        if (set(params) != {'rcpNo', 'dcmNo'} or params['rcpNo'][0] not in versions
                or len(documents) != 1 or not re.fullmatch(r'\d+', documents[0])
                or marker not in (None, '추가', '정정')):
            raise ValueError('unknown_treasury_attachment')
        attachments.append({'postedOn': posted.isoformat(), 'marker': marker,
                            'url': report_url(params['rcpNo'][0], documents[0])})
    return versions, attachments, digest(raw)


def assess(kind, period_end, receipt_date, held, attachments, *, is_latest=False, same_day_corrections=False):
    if period_end < EFFECTIVE or receipt_date < period_end:
        return 'needs_evidence', None
    if kind == 'quarter':
        return 'quarter_exempt', None
    if held is False:
        return 'no_holding', None
    if held is not True or attachments is None:
        return 'needs_evidence', None
    cutoff = receipt_date.isoformat()
    visible = [item for item in attachments if item['postedOn'] <= cutoff]
    if is_latest and len(visible) != len(attachments):
        return 'needs_evidence', None
    if same_day_corrections and any(item['postedOn'] == cutoff for item in visible):
        return 'needs_evidence', None
    if visible:
        newest_date = max(item['postedOn'] for item in visible)
        newest = [item for item in visible if item['postedOn'] == newest_date]
        if len(newest) == 1:
            return 'attached', newest[0]
        return 'needs_evidence', None
    return 'correction_candidate', None


def discovered_cases(rows):
    report_kinds = {label: kind for kind, label in REPORT_NAMES.items()}
    groups = {}
    for row in rows:
        match = REGULAR_REPORT.fullmatch(row['title'])
        if not match:
            if re.match(REGULAR_PREFIX, row['title']):
                raise CollectionError('unrecognized_regular_report_period')
            continue
        marker, report, year, month = match.groups()
        year, month = int(year), int(month)
        period_end = date(year, month, monthrange(year, month)[1])
        if period_end < EFFECTIVE:
            continue
        if (marker not in (None, '기재정정', '첨부정정', '첨부추가') or '철' in row.get('remarks', '')):
            raise CollectionError('regular_report_validity_unconfirmed')
        key = (row['company_id'], period_end.isoformat(), report_kinds[report])
        group = groups.setdefault(key, {'initials': [], 'receipts': set()})
        group['receipts'].add(row['receipt_no'])
        if marker is None:
            group['initials'].append(row['receipt_no'])

    result = []
    for (company, period_end, kind), group in groups.items():
        if len(set(group['initials'])) != 1:
            raise CollectionError('regular_report_original_unconfirmed')
        result.append({'company': company, 'periodEnd': period_end, 'kind': kind,
                       'initialReceipt': group['initials'][0], 'discoveredReceipts': sorted(group['receipts'])})
    return sorted(result, key=lambda case: (case['periodEnd'], list(COMPANIES).index(case['company']), case['kind']))


def review_case(spec, request=fetch):
    initial = spec['initialReceipt']
    if not re.fullmatch(r'\d{14}', initial):
        raise ValueError('invalid_initial_receipt')
    company = COMPANIES[spec['company']][0]
    kind = spec['kind']
    label = REPORT_NAMES[kind]
    period_end = date.fromisoformat(spec['periodEnd'])
    initial_raw = current_raw = request(report_url(initial))
    versions, attachments, initial_hash = read_listing(current_raw, initial, company, label)
    if initial != min(versions):
        raise ValueError('initial_receipt_mismatch')
    discovered = spec.get('discoveredReceipts')
    if discovered is not None and set(discovered) != versions.keys():
        raise ValueError('collector_history_mismatch')
    latest = max(versions)
    current_hash = initial_hash
    latest_attachments = attachments
    if latest != initial:
        current_raw = request(report_url(latest))
        latest_history, latest_attachments, current_hash = read_listing(current_raw, latest, company, label)
        if latest_history != versions or latest_attachments != attachments:
            raise ValueError('filing_history_changed_during_read')

    held = spec.get('heldAtPeriodEnd')
    holdings = None
    if discovered is not None:
        holdings = review_holdings(current_raw, latest, period_end, request)
        held = {'held': True, 'none': False}.get(holdings['status'])
    same_day_correction = any(number != initial and posted == versions[initial] for number, posted in versions.items())
    initial_state, initial_attachment = assess(
        kind, period_end, versions[initial], held, attachments, same_day_corrections=same_day_correction,
    )
    latest_state, latest_attachment = assess(
        kind, period_end, versions[latest], held, latest_attachments, is_latest=True,
    )
    if latest_state == 'attached' and initial_state == 'correction_candidate':
        latest_state = 'reflected'
    if (holdings and kind != 'quarter' and held is not True and attachments is not None
            and latest_state in ('needs_evidence', 'no_holding')):
        # The dated attachment is an observable fact even if holding or an
        # EB term needs review. Never use it to resolve that separate issue.
        observed, document = assess(kind, period_end, versions[latest], True, latest_attachments, is_latest=True)
        if observed == 'attached':
            latest_state, latest_attachment = observed, document
            if (document['marker'] == '추가' and document['postedOn'] > versions[initial].isoformat()
                    and all(item['postedOn'] > versions[initial].isoformat() for item in attachments)):
                initial_state, latest_state = 'historical_missing', 'reflected'

    historical_evidence = {}
    if discovered is not None and latest != initial:
        initial_stock, initial_source = section(nodes(decode(initial_raw)), r'\d+\.\s*주식의총수(?:등)?', initial, request)
        initial_shares, _, stock_issue = stock_count(initial_stock, period_end)
        if not stock_issue and initial_shares is not None:
            initial_held = True if initial_shares > 0 else None
            as_of_state, as_of_attachment = assess(
                kind, period_end, versions[initial], initial_held, attachments,
                same_day_corrections=same_day_correction,
            )
            historical_evidence['initialAsOf'] = {
                'state': as_of_state, 'shares': initial_shares, 'stockSource': initial_source,
                'attachment': as_of_attachment,
            }
        correction_urls = {
            viewer_url(node) for node in nodes(decode(current_raw))
            if node['rcpNo'] == latest and compact(node['text']) == '정정신고(보고)'
        }
        if len(correction_urls) == 1:
            historical_evidence['latestCorrectionUrl'] = correction_urls.pop()

    def evidence(receipt, state, attachment, source_hash):
        return {'receipt': receipt, 'date': versions[receipt].isoformat(), 'state': state,
                'url': report_url(receipt), 'attachment': attachment, 'listingSha256': source_hash}

    return {'id': spec['company'] + '-' + spec['periodEnd'], 'company': company, 'periodEnd': spec['periodEnd'],
            'report': label, 'holdingSource': spec.get('holdingSource'), 'holdings': holdings,
            'initial': evidence(initial, initial_state, initial_attachment, initial_hash),
            'latest': evidence(latest, latest_state, latest_attachment, current_hash),
            'versions': [{'receipt': number, 'date': versions[number].isoformat(), 'url': report_url(number)}
                         for number in sorted(versions)], **historical_evidence}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--discover', action='store_true', help='Read public DART lists and derive holding evidence from the latest report.')
    parser.add_argument('--output', type=Path, help='Write a reviewed development snapshot instead of printing it.')
    args = parser.parse_args()
    today = datetime.now(KST).date().isoformat()
    pilot = json.loads((ROOT / 'research/treasury-attachment-pilot.json').read_text(encoding='utf-8'))
    if args.discover:
        rows = [row for company in COMPANIES for row in collect_filings(company, EFFECTIVE.isoformat(), today)[0]]
        specs = discovered_cases(rows)
        expected_originals = {case['initialReceipt'] for case in pilot}
        if args.output and args.output.is_file():
            previous = json.loads(args.output.read_text(encoding='utf-8'))
            expected_originals.update(case['initial']['receipt'] for case in previous['cases'])
        if not expected_originals <= {case['initialReceipt'] for case in specs}:
            raise CollectionError('regular_report_coverage_lost')
    else:
        specs = pilot
    result = {'checkedOn': today, 'ruleEffective': EFFECTIVE.isoformat(),
              'ruleSources': SOURCES, 'cases': [review_case(spec) for spec in specs]}
    if args.output:
        write_json(args.output, result)
        print(f"Wrote treasury attachment checks for {len(result['cases'])} report histories.")
    else:
        print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    try:
        main()
    except (CollectionError, ValueError) as error:
        raise SystemExit(f'treasury_review_failed: {error}') from None
