import sys
import unittest
from pathlib import Path
from urllib.parse import unquote, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from check_public_citation_targets import source_blocks
from disclosure_revision_review import parse_html
from group_asset_kind_evidence import checked_equity_link
from verify_disclosure_citations import compose, compose_versions, receipt_number, role, row_link


class DisclosureCitationsTest(unittest.TestCase):
    def test_amount_does_not_cross_period_or_filing_role(self):
        rows = [
            {'period': 2024, 'field': 'dividend-amount', 'value': '1,000원', 'spanId': 'a'},
            {'period': 2024, 'field': 'meeting-amount', 'value': '1,000원', 'spanId': 'b'},
            {'period': 2025, 'field': 'meeting-amount', 'value': '2,000원', 'spanId': 'c'},
        ]
        result = compose([2024, 2025], rows, excluded=('b',))
        index = {(row['period'], row['field']): row for row in result['items']}
        self.assertEqual(result['citedCount'], 2)
        self.assertEqual(result['status'], 'partial')
        self.assertIsNone(index[2024, 'meeting-amount']['citation'])
        self.assertIsNone(index[2025, 'dividend-amount']['value'])
        self.assertEqual(index[2024, 'dividend-amount']['citation']['spanId'], 'a')
        self.assertEqual(index[2025, 'meeting-amount']['citation']['spanId'], 'c')

    def test_ambiguous_row_and_empty_evidence_do_not_emit_a_claim(self):
        a = {'period': 2024, 'field': 'meeting-date', 'value': '2025-03-26', 'spanId': 'a'}
        b = {**a, 'value': '2025-03-27', 'spanId': 'b'}
        self.assertEqual(compose([2024], [a, a])['citedCount'], 1)
        self.assertEqual(compose([2024], [a, b])['citedCount'], 0)
        self.assertEqual(compose([2024], [])['status'], 'unverified')

    def test_row_roles_require_the_committed_date_and_common_share_categories(self):
        self.assertIsNone(role(['8. 주주총회 예정일자', '2025-03-26'], 'dividend'))
        self.assertIsNone(role(['1주당 배당금(원)', '종류주식', '기말배당금', '1,000'], 'meeting'))
        self.assertEqual(role(['1주당 배당금(원)', '보통주식', '기말배당금', '1,000'], 'meeting'), 'meeting-amount')
        self.assertEqual(role(['3. 1주당 배당금(원)', '보통주식', '1,000'], 'dividend'), 'dividend-amount')

    def test_direct_link_preserves_the_original_and_encodes_text_fragment_delimiters(self):
        url = 'https://dart.fss.or.kr/report/viewer.do?rcpNo=20250326802394&dcmNo=10463452'
        self.assertEqual(receipt_number(url), '20250326802394')
        link = urlsplit(row_link(url, ['1주당 배당금(원)', '보통주식', '기말배당금', '1,000'], 'XFormD1_Form0_Table0'))
        self.assertEqual(link.query, urlsplit(url).query)
        table, fragments = link.fragment.split(':~:text=')
        self.assertEqual(table, 'XFormD1_Form0_Table0')
        self.assertEqual([unquote(term) for term in fragments.split(',')], ['기말배당금', '1,000'])
        with self.assertRaises(ValueError):
            receipt_number(url.replace('dart.fss.or.kr', 'example.com'))

    def test_kind_equity_opens_the_first_amount_only_if_it_is_in_the_verified_row(self):
        url = 'https://kind.krx.co.kr/external/2026/11/16/002430/20261116005774/11013.htm'
        hit = {'url': url + '#:~:text=자본총계,1%2C234', 'display': '1,234', 'xpath': '/html/body/table/tbody/tr[1]'}
        table = '<table><tbody><tr><td>자본총계</td><td>1,234</td></tr><tr><td>기말자본</td><td>1,234</td></tr></tbody></table>'
        valid = parse_html(('<html><body>' + table + '</body></html>').encode('utf-8'))
        self.assertEqual(checked_equity_link(hit,valid,source_blocks(valid))['url'],url + '#:~:text=1%2C234')
        invalid = parse_html(('<html><body><p>요약표 1,234</p>' + table + '</body></html>').encode('utf-8'))
        with self.assertRaisesRegex(ValueError,'kind_equity_first_amount_outside_row'):
            checked_equity_link(hit,invalid,source_blocks(invalid))

    def test_same_value_in_an_amendment_does_not_replace_the_requested_receipt(self):
        amended = {'receipt': '20260331804256', 'field': 'meeting-date', 'value': '2026-03-26', 'spanId': 'date'}
        correct_change = {'receipt': '20260331804256', 'field': 'director-status-change', 'value': '신규선임 → 재선임', 'spanId': 'change'}
        requested = ['20260326802285:meeting-date', '20260331804256:director-status-change']
        answer = compose_versions(requested, [amended, correct_change])
        self.assertEqual(answer['status'], 'partial')
        self.assertIsNone(answer['items'][0]['value'])
        self.assertIsNone(answer['items'][0]['citation'])
        self.assertEqual(answer['items'][1]['citation'], correct_change)

    def test_a_same_day_original_does_not_supply_a_correction(self):
        requested = ['20260205801275:record-date-change', '20260311802453:common-amount-change']
        original = {'receipt': '20260205801177', 'field': 'dividend-record-date', 'value': '2025-04-01', 'spanId': 'original'}
        later = {'receipt': '20260311802453', 'field': 'common-amount-change', 'value': '500원 → 650원', 'spanId': 'later'}
        answer = compose_versions(requested, [original, later])
        self.assertEqual(answer['citedCount'], 1)
        self.assertIsNone(answer['items'][0]['citation'])
        self.assertEqual(answer['items'][1]['value'], '500원 → 650원')
        link = row_link('https://dart.fss.or.kr/report/viewer.do?rcpNo=20260311802453',
                        ['3. 1주당 배당금(원) - 보통주식', '500', '650'], 'corrections', correction=True)
        terms = urlsplit(link).fragment.split(':~:text=')[1].split(',')
        self.assertEqual([unquote(term) for term in terms], ['3. 1주당 배당금(원) - 보통주식', '650'])
        link = row_link('https://dart.fss.or.kr/report/viewer.do?rcpNo=20260331804256',
                        ['사외이사 선임 구분', '신규선임', '재선임'], 'corrections', correction=True)
        terms = urlsplit(link).fragment.split(':~:text=')[1].split(',')
        self.assertEqual([unquote(term) for term in terms], ['신규선임', '재선임'])
