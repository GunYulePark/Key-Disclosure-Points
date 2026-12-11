import sys
import unittest
from datetime import date
from importlib.util import find_spec
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from check_treasury_conflict_rows import check_case, compare_sections


PERIOD = date(2026, 6, 30)
PUBLISHED = date(2026, 10, 12)
RECEIPT = '20261012000001'
DATE_TABLE = '<table><tr><td>기준일: 2026년 06월 30일</td><td>단위: 주</td></tr></table>'
MOVEMENT = DATE_TABLE + """<table>
<tr><th>취득방법</th><th>주식의 종류</th><th>기초수량</th><th>취득</th><th>처분</th><th>소각</th><th>기말수량</th><th>비고</th></tr>
<tr><td rowspan="2">총 계(a+b+c)</td><td>보통주</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td></tr>
<tr><td>우선주</td><td>100</td><td>-</td><td>-</td><td>-</td><td>100</td><td>-</td></tr></table>"""
HOLDINGS = DATE_TABLE + """<table>
<tr><th>구분</th><th>주식종류</th><th>보유수량</th></tr>
<tr><td>총계</td><td>보통주</td><td>100</td></tr></table>
<p>당사가 발행한 제3회 무보증 사모 교환사채의 권리행사 가능기간은 2025년 10월 24일부터 2030년 09월 23일입니다.</p>"""
PLAN = """<p>사. 단기 자기주식 계획</p>
<table><tr><td>대상기간: 2026년 01월 01일 ~ 2026년 12월 31일</td></tr></table>
<table><tr><th>주식종류</th><th>수량</th><th>결정사유</th></tr></table>
<p>교환사채 권리행사 가능기간 종료일(2030. 09. 30) 미도래</p>"""
CORRECTION = '<p>정정신고 (보고)</p><table><tr><td>2026년 10월 12일</td></tr></table>'
BODY = '<p>4. 주식의 총수 등</p>'


class TreasuryConflictRowTests(unittest.TestCase):
    def compare(self, correction, body, period=PERIOD):
        from lxml import html

        return compare_sections(html.fromstring('<html><body>' + correction + '</body></html>'),
                                html.fromstring('<html><body>' + body + '</body></html>'), period, PUBLISHED, {}, {})

    @unittest.skipUnless(find_spec('lxml'), 'requires RAG parsing environment')
    def test_scope_starts_at_after_marker_and_retains_both_coordinates(self):
        before = MOVEMENT.replace('우선주', '종류주')
        correction = CORRECTION + before + '<p>(주1) 정정 후</p>' + MOVEMENT + HOLDINGS
        result = self.compare(correction, BODY + HOLDINGS + PLAN)
        self.assertEqual(result['shareClass']['state'], 'conflict')
        self.assertEqual(result['shareClass']['correction'][0]['class'], '우선주')
        self.assertIn('/tr', result['shareClass']['body'][0]['xpath'])
        self.assertEqual(result['exchangeEnd']['correction']['value'], '2030-09-23')
        self.assertEqual(result['exchangeEnd']['body']['value'], '2030-09-30')
        self.assertIn('/p', result['exchangeEnd']['body']['xpath'])

    @unittest.skipUnless(find_spec('lxml'), 'requires RAG parsing environment')
    def test_wrong_period_and_planning_note_for_another_bond_stay_unconfirmed(self):
        correction = CORRECTION + '<p>(주2) 정정 후</p>' + MOVEMENT + HOLDINGS
        wrong_period = self.compare(correction, BODY + HOLDINGS + PLAN, date(2025, 6, 30))
        self.assertEqual(wrong_period['shareClass']['state'], 'unconfirmed')
        other_bond = PLAN.replace('교환사채 권리행사', '제4회 무보증 교환사채 권리행사')
        other = self.compare(correction, BODY + HOLDINGS + other_bond)
        self.assertEqual(other['exchangeEnd']['state'], 'unconfirmed')

    @unittest.skipUnless(find_spec('lxml'), 'requires RAG parsing environment')
    def test_missing_class_table_does_not_drop_the_verified_date_pair(self):
        result = self.compare(CORRECTION + '<p>(주2) 정정 후</p>' + HOLDINGS, BODY + HOLDINGS + PLAN)
        self.assertEqual(result['shareClass']['state'], 'unconfirmed')
        self.assertEqual(result['exchangeEnd']['state'], 'conflict')

    def test_dart_sections_from_distinct_document_versions_fail_closed(self):
        spec = {'receipt': RECEIPT, 'periodEnd': '2026-06-30', 'correction': {}, 'body': {}}
        with patch('check_treasury_conflict_rows.read_source', side_effect=[
            ({'dcmNo': ['101'], 'eleId': ['1']}, None, None),
            ({'dcmNo': ['102'], 'eleId': ['9']}, None, None),
        ]):
            with self.assertRaisesRegex(ValueError, 'section_pair_mismatch'):
                check_case(spec, refresh=False)
