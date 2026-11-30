import sys
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from collector import COMPANIES, CollectionError
from dividend_candidates import build_snapshot, filing_type, markdown_summary

DECISION = '20260225800635'
CORRECTION = '20260301800001'
RESULT = '20260326803185'
NOTICE = '20260225003126'
RECORD = '20260225800628'
SUBSIDIARY = '20260224801324'
OTHER_COMPANY = '20260311800880'
TITLE = '현금ㆍ현물배당결정'
RECORD_TITLE = '현금ㆍ현물배당을 위한 주주명부폐쇄(기준일) 결정'
DETAIL = '<table><tr><td>배당구분</td><td>결산배당</td></tr><tr><td>배당기준일</td><td>2026-03-31</td></tr></table>'


def filing(receipt, title=TITLE, company='hold', remarks='유'):
    return {'receipt_no': receipt, 'title': title, 'company_id': company,
            'received_date': f'{receipt[:4]}-{receipt[4:6]}-{receipt[6:8]}', 'remarks': remarks}


def page(row, family):
    selected = row['receipt_no']
    company = COMPANIES[row['company_id']][0]
    options = []
    for member in family:
        number = member['receipt_no']
        date = member['received_date'].replace('-', '.')
        options.append(f'<option value="rcpNo={number}" {"selected" if number == selected else ""}>'
                       f'{date} {member["title"]}</option>')
    return (f'<title>{company}/{row["title"]}/2026.02.25</title>'
            f'<select id="family">{"".join(options)}</select>'
            f'<script>viewDoc("{selected}", "773", "0", "0", "0", "HTML", "");</script>')


def request_for(rows, *, documents=None, families=None):
    index = {row['receipt_no']: row for row in rows}
    documents = documents or {}
    families = families or {}

    def fetch(url):
        parts = urlsplit(url)
        receipt = parse_qs(parts.query)['rcpNo'][0]
        row = index[receipt]
        if parts.path == '/report/viewer.do':
            return documents.get(receipt, '<p>배당 및 주총 정보</p>').encode()
        return page(row, families.get(receipt, [row])).encode()
    return fetch


def related(receipt):
    return f'<a href="/dsaf001/main.do?rcpNo={receipt}">관련공시</a>'


class DividendCandidateTests(unittest.TestCase):
    def test_title_classifies_subsidiary_and_ignores_other_record_dates(self):
        title = '[기재정정] 현금 · 현물 배당 결정 (자회사의 주요경영사항)'
        self.assertEqual(filing_type(title), ('dividend', 'subsidiary', '기재정정'))
        self.assertIsNone(filing_type('주주명부폐쇄기간또는기준일설정')[0])
        self.assertIsNone(filing_type('주주총회소집결의')[0])

    def test_result_connects_to_official_notice_and_latest_corrected_decision(self):
        original = filing(DECISION, remarks='유 정')
        correction = filing(CORRECTION, '[기재정정]' + TITLE)
        result = filing(RESULT, '정기주주총회결과')
        notice = filing(NOTICE, '주주총회소집공고')
        subsidiary = filing(SUBSIDIARY, TITLE + ' (자회사의 주요경영사항)')
        other = filing(OTHER_COMPANY, company='ckd')
        rows = [original, correction, result, notice, subsidiary, other]
        agenda = '<tr><td>2</td><td>정관 변경의 건(제28조)</td><td>가결</td></tr>'
        proof = '<table>' + agenda + '</table>' + ''.join(map(related, [DECISION, NOTICE, SUBSIDIARY, OTHER_COMPANY]))
        family = [original, correction]
        request = request_for(rows, documents={RESULT: proof}, families={DECISION: family, CORRECTION: family})
        snapshot = build_snapshot(rows, '2026-11-30', request=request)
        by_receipt = {item['receipt']: item for item in snapshot['filings']}
        self.assertEqual(by_receipt[DECISION]['version'], 'historical')
        self.assertEqual(by_receipt[CORRECTION]['version'], 'current')
        self.assertEqual(by_receipt[RESULT]['charter'], 'passed')
        self.assertEqual(by_receipt[RESULT]['charterArticles'], ['제28조'])
        links = {row['receipt']: row['citedReceipt'] for row in by_receipt[RESULT]['links']}
        self.assertEqual(links, {NOTICE: NOTICE, CORRECTION: DECISION})

    def test_unproven_and_withdrawn_versions_are_not_used_as_current(self):
        original = filing(DECISION, remarks='유 정')
        orphan = filing(CORRECTION, '[기재정정]' + TITLE)
        withdrawn = filing(OTHER_COMPANY, remarks='유 철')
        rows = [original, orphan, withdrawn]
        request = request_for(rows, families={DECISION: [original, orphan]})
        snapshot = build_snapshot(rows, '2026-11-30', request=request)
        self.assertEqual({item['receipt']: item['version'] for item in snapshot['filings']},
                         {DECISION: 'unverified', CORRECTION: 'unverified', OTHER_COMPANY: 'withdrawn'})

    def test_record_notice_matches_only_a_unique_direct_decision(self):
        rows = [filing(RECORD, RECORD_TITLE), filing(DECISION), filing(SUBSIDIARY, TITLE + ' (자회사의 주요경영사항)')]
        notice = '<table><tr><td>배당구분</td><td>결산</td></tr><tr><td>기준일</td><td>2026-03-31</td></tr></table>'
        documents = {RECORD: notice, DECISION: DETAIL, SUBSIDIARY: DETAIL, CORRECTION: DETAIL}
        initial = build_snapshot(rows, '2026-11-30', request=request_for(rows, documents=documents))
        record = next(item for item in initial['filings'] if item['kind'] == 'record')
        self.assertEqual(record['links'], [{'receipt': DECISION, 'relation': 'matching_record', 'citedReceipt': None}])
        rows.append(filing(CORRECTION))
        ambiguous = build_snapshot(rows, '2026-12-01', previous=initial, request=request_for(rows, documents=documents))
        self.assertEqual(ambiguous['newReceipts'], [CORRECTION])
        self.assertFalse(any(item['links'] for item in ambiguous['filings']))
        self.assertIn('본사 3건 · 별도 자회사 공시 1건', markdown_summary(ambiguous))

    def test_previous_coverage_is_not_dropped_on_an_incomplete_response(self):
        rows = [filing(DECISION)]
        old = build_snapshot(rows, '2026-11-30', request=request_for(rows))
        with self.assertRaisesRegex(CollectionError, 'dividend_listing_coverage_lost'):
            build_snapshot([], '2026-12-01', previous=old)
