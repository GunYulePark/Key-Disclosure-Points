import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from collector import CollectionError
from dart_sections import viewer_url
from treasury_attachment_review import discovered_cases, report_url, review_case
from treasury_holdings import review_holdings

PERIOD = date(2026, 12, 31)
RECEIPT = '20270319000100'
STOCK = {'text': '4. 주식의 총수 등', 'rcpNo': RECEIPT, 'dcmNo': '101',
         'eleId': '7', 'offset': '300', 'length': '120', 'dtd': 'dart4.xsd'}
NOTES = {**STOCK, 'text': '5. 재무제표 주석', 'eleId': '14'}


def toc(node):
    return 'var node1 = {};' + ''.join(f"""node1['{key}'] = "{value}";""" for key, value in node.items())


def stock_page(quantity='100', circulating='900', period='2026년 12월 31일', note='', movement=''):
    return f"""<p>4. 주식의 총수 등</p>
        <table><tr><td>기준일</td><td>{period}</td><td>단위 : 주</td></tr></table>
        <table><tr><th>보통주</th><th>우선주</th><th>합계</th></tr>
        <tr><td>Ⅳ. 발행주식의 총수</td><td>1,000</td><td>-</td><td>1,000</td><td>-</td></tr>
        <tr><td>Ⅴ. 자기주식수</td><td>{quantity}</td><td>-</td><td>{quantity}</td><td>-</td></tr>
        <tr><td>Ⅵ. 유통주식수</td><td>{circulating}</td><td>-</td><td>{circulating}</td><td>-</td></tr>
        </table>{note}{movement}"""


def notes_page(eb_count=None, end='2030년 09월 23일'):
    base = '<p>5. 재무제표 주석</p>'
    if eb_count is None:
        return base + '<p>일반사항</p>'
    return base + f"""<table>
        <tr><td>교환대상</td><td>당사 보통주(자기주식)</td></tr>
        <tr><td>주식수</td><td>{eb_count}주(*1)</td></tr>
        <tr><td>교환청구기간</td><td>시작일</td><td>2025년 10월 24일</td></tr>
        <tr><td>종료일</td><td>{end}</td></tr>
        </table><p>당사가 발행한 교환사채입니다.</p>"""


def pages(stock, notes):
    main = ('<title>종근당/사업보고서/2027.03.19</title>'
            f'<select id="family"><option value="rcpNo={RECEIPT}" selected>2027.03.19 사업보고서</option></select>'
            '<select id="att"><option value="null">첨부서류 선택</option></select>'
            + toc(STOCK) + toc(NOTES))
    return {report_url(RECEIPT): main.encode(), viewer_url(STOCK): stock.encode(), viewer_url(NOTES): notes.encode()}


def listed(receipt=RECEIPT, title='사업보고서 (2026.12)', company='ckd', remarks=''):
    return {'company_id': company, 'receipt_no': receipt, 'title': title, 'remarks': remarks}


class TreasuryHoldingsTests(unittest.TestCase):
    def analyze(self, stock, notes):
        source = pages(stock, notes)
        return review_holdings(source[report_url(RECEIPT)], RECEIPT, PERIOD, source.__getitem__)

    def test_unconfigured_annual_report_runs_from_collector_list_to_p1(self):
        old = listed(title='분기보고서 (2026.03)')
        unrelated = listed(title='어음 변경 (2026.12)')
        spec, = discovered_cases([old, unrelated, listed()])
        source = pages(stock_page(), notes_page())
        result = review_case(spec, source.__getitem__)
        self.assertEqual(result['periodEnd'], '2026-12-31')
        self.assertEqual(result['latest']['state'], 'correction_candidate')
        self.assertEqual(result['holdings']['stockSource']['url'], viewer_url(STOCK))

    def test_discovery_keeps_corrections_with_the_original_and_fails_closed(self):
        corrected = listed('20270401000900', '[기재정정]사업보고서 (2026.12)')
        spec, = discovered_cases([corrected, listed()])
        self.assertEqual(spec['initialReceipt'], RECEIPT)
        with self.assertRaisesRegex(ValueError, 'collector_history_mismatch'):
            review_case(spec, pages(stock_page(), notes_page()).__getitem__)
        with self.assertRaisesRegex(CollectionError, 'regular_report_original_unconfirmed'):
            discovered_cases([corrected])
        with self.assertRaisesRegex(CollectionError, 'regular_report_validity_unconfirmed'):
            discovered_cases([listed(remarks='철')])

    def test_initial_stock_and_attachment_are_checked_at_the_original_receipt_date(self):
        revised = '20270401000900'
        spec, = discovered_cases([listed(), listed(revised, '[기재정정]사업보고서 (2026.12)')])
        source = pages(stock_page(), notes_page())
        dates = [(RECEIPT, '2027.03.19', ''), (revised, '2027.04.01', '[정정]')]
        attachment = ('<select id="att"><option value="null">첨부문서 선택</option>'
                      f'<option value="rcpNo={RECEIPT}&amp;dcmNo=103">2027.04.01 [추가] 자기주식보고서</option></select>')
        revised_stock = {**STOCK, 'rcpNo': revised, 'dcmNo': '102'}
        revised_notes = {**NOTES, 'rcpNo': revised, 'dcmNo': '102'}
        correction = {**revised_stock, 'text': '정 정 신 고 (보고)', 'eleId': '1'}
        for number in [RECEIPT, revised]:
            family = ''.join(f'<option value="rcpNo={receipt}" {"selected" if receipt == number else ""}>'
                             f'{posted} {marker} 사업보고서</option>' for receipt, posted, marker in dates)
            sections = toc(STOCK) if number == RECEIPT else toc(revised_stock) + toc(revised_notes) + toc(correction)
            source[report_url(number)] = (f'<title>종근당/사업보고서/2027.03.19</title>'
                                          f'<select id="family">{family}</select>' + attachment + sections).encode()
        source[viewer_url(revised_stock)] = stock_page('120', '880').encode()
        source[viewer_url(revised_notes)] = notes_page().encode()

        result = review_case(spec, source.__getitem__)
        self.assertEqual(result['initialAsOf']['shares'], 100)
        self.assertEqual(result['initialAsOf']['stockSource']['url'], viewer_url(STOCK))
        self.assertEqual(result['initialAsOf']['state'], 'correction_candidate')
        self.assertIsNone(result['initialAsOf']['attachment'])
        self.assertEqual(result['holdings']['shares'], 120)
        self.assertEqual(result['latest']['attachment']['postedOn'], '2027-04-01')
        self.assertEqual(result['latestCorrectionUrl'], viewer_url(correction))

    def test_validated_zero_requires_explicit_no_applicable_note(self):
        stock = stock_page('-', '1,000', note='<p>나. 자기주식</p><p>해당사항 없습니다.</p>')
        self.assertEqual(self.analyze(stock, notes_page())['status'], 'none')
        self.assertEqual(self.analyze(stock_page('-', '1,000'), notes_page())['status'], 'unknown')

    def test_dated_and_arithmetic_context_is_required(self):
        wrong_date = stock_page(period='2026년 06월 30일')
        self.assertEqual(self.analyze(wrong_date, notes_page())['reason'], 'dated_stock_total_unavailable')
        wrong_unit = stock_page().replace('단위 : 주', '단위 : 천주')
        self.assertEqual(self.analyze(wrong_unit, notes_page())['reason'], 'dated_stock_total_unavailable')
        self.assertEqual(self.analyze(stock_page(circulating='999'), notes_page())['reason'], 'stock_table_conflict')

    def test_eb_quantity_and_end_date_disagreement_prevent_correction_candidate(self):
        stock = stock_page(note='<p>당사는 자기주식 100주를 교환대상으로 교환사채를 발행했습니다.</p>'
                                '<p>권리행사 가능기간 종료일(2030. 09. 30)</p>')
        spec, = discovered_cases([listed()])
        source = pages(stock, notes_page(100))
        result = review_case(spec, source.__getitem__)
        self.assertEqual(result['latest']['state'], 'needs_evidence')
        self.assertEqual(result['holdings']['reason'], 'eb_end_date_conflict')
        self.assertEqual(result['holdings']['eb']['noteExerciseEnds'], ['2030-09-23'])
        self.assertEqual(self.analyze(stock, notes_page(120))['reason'], 'eb_quantity_conflict')

    def test_known_movements_separate_common_and_preferred_shares(self):
        movement = """<table><tr><th>취득방법</th><th>기말수량</th><th>비고</th></tr>
            <tr><td rowspan="2">총 계(a+b+c)</td><td>보통주</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td></tr>
            <tr><td>우선주</td><td>100</td><td>-</td><td>-</td><td>-</td><td>100</td><td>-</td></tr>
            </table>"""
        result = self.analyze(stock_page(movement=movement), notes_page())
        self.assertEqual(result['reason'], 'stock_movement_conflict')
        self.assertEqual(result['classMismatch'], {'totalClasses': {'보통주': 100}, 'movementClasses': {'우선주': 100}})

    def test_missing_notes_do_not_produce_an_asserted_holding(self):
        self.assertEqual(self.analyze(stock_page(), '<p>열람할 수 없습니다.</p>')['reason'],
                         'financial_notes_unavailable')
