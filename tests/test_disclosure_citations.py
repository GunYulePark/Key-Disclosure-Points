import sys
import unittest
from pathlib import Path
from urllib.parse import unquote, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from verify_disclosure_citations import compose, receipt_number, role, row_link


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
