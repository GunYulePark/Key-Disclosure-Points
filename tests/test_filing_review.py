import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

from filing_review import add_threshold_items, matches_scope, review, review_scope
from filing_review_fields import requested_fields, title_family
from official_filing_review import OfficialRead, dart_bodies, kind_body, parse_evidence, public_record
from ownership_citations import SOURCES, ownership_citations
from collector import CollectionError


RECEIPT = '20240226000665'
DAY = '2024-02-26'
TITLE = '주주총회소집결의'
VERSION = 'filing:' + RECEIPT
URL = 'https://kind.krx.co.kr/external/2024/02/26/000665/20240215000266/91471.htm'
PATH = '/html/body/table/tbody/tr[2]'
BATCH = {'batch_id': 'a' * 64, 'checked_on': '2026-12-17'}
DATE_ANCHOR = '#:~:text=2024%2D03%2D26'
HTML = '''<html><body><table><tbody>
<tr><td>1. 구분</td><td>정기주주총회</td></tr>
<tr><td>2. 일시</td><td>2024-03-26</td><td>09:00</td></tr>
<tr><td>3. 장소</td><td>충청남도 아산시 실옥로 174</td></tr>
<tr><td>4. 의안 주요내용</td><td>제1호 의안 재무제표 승인의 건 (현금배당 1주당 50원)</td></tr>
<tr><td>5. 이사회결의일(결정일)</td><td>2024-02-26</td></tr>
</tbody></table></body></html>'''.encode()


def version(**changes):
    data = {'authority': 'KIND', 'stock_code': '214390', 'published_at': '16:09', 'period_end': '2023-12-31'}
    return {'version_id': VERSION, 'company_id': 'kb', 'company_name': '경보제약', 'publisher': 'KIND', 'receipt': RECEIPT,
            'published_on': DAY, 'available_on': DAY, 'title': TITLE, 'details': data, **changes}


def passage(**changes):
    return {'passage_id': VERSION + ':meetingDate', 'version_id': VERSION, 'source_url': URL + DATE_ANCHOR,
            'source_sha256': 'a' * 64, 'body': '2. 일시 | 2024-03-26 | 09:00', 'content_kind': 'excerpt',
            'location': {'xpath': PATH, 'role': 'agm_convocation', 'field': 'meetingDate', 'rows': [
                {'xpath': PATH, 'field': 'meetingDate', 'url': URL + DATE_ANCHOR}]}, **changes}


def scope(**changes):
    return {'company': 'kb', 'receipt': RECEIPT, 'as_of': DAY, 'authority': 'KIND', 'family': 'agm_convocation',
            'question': '주주총회 예정 일시는?', **changes}


class CentralFirstTests(unittest.TestCase):
    def setUp(self):
        self.versions = [version()]
        self.passages = [passage()]
        self.portal = Mock(return_value=[public_record('KIND', 'kb', RECEIPT, TITLE, DAY, '16:09')])
        self.source = Mock(side_effect=lambda record, family, missing, period: OfficialRead(parse_evidence(
            HTML, URL, record, family, missing, period)))
        batch_patch = patch('filing_review.active_batch', return_value=BATCH)
        self.active = batch_patch.start()
        self.addCleanup(batch_patch.stop)
        rows_patch = patch('filing_review.reader_rows', side_effect=self.rows)
        self.reader = rows_patch.start()
        self.addCleanup(rows_patch.stop)

    def rows(self, client, table, columns, **filters):
        if table == 'kdp_rag_versions':
            return self.versions
        self.assertEqual(table, 'kdp_rag_passages')
        return self.passages

    def review(self, **changes):
        return review(object(), scope(**changes), list_source=self.portal, read_source=self.source)

    def test_central_exact_row_completes_without_outbound(self):
        result = self.review()
        self.assertEqual(result['state'], 'complete')
        self.assertEqual(result['items'][0]['status'], 'central')
        proof, = result['items'][0]['evidence']
        self.assertEqual(proof['url'], URL + DATE_ANCHOR)
        self.assertTrue(proof['preview'].startswith('/api/rag/kind/filing:' + RECEIPT))
        self.assertEqual(self.reader.call_args.kwargs['location->>role'], 'in.(agm_convocation)')
        self.portal.assert_not_called()

    def test_only_missing_fields_fetch_public_edition(self):
        result = self.review(question='주주총회 예정 일시와 장소, 가결 여부')
        items = {item['id']: item for item in result['items']}
        self.assertEqual({key: item['status'] for key, item in items.items()},
                         {'meetingDate': 'central', 'meetingPlace': 'official', 'voteOutcome': 'unverified'})
        public, = items['meetingPlace']['evidence']
        self.assertEqual(public['xpath'], '/html/body/table/tbody/tr[3]')
        self.assertTrue(public['url'].startswith(URL + '#:~:text='))
        self.assertEqual(items['voteOutcome']['evidence'], [])
        self.portal.assert_called_once_with('KIND', 'kb', DAY)
        self.assertEqual(self.source.call_args.args[2], {'meetingPlace', 'voteOutcome'})

    def test_new_receipt_without_central_result_uses_verified_list(self):
        self.versions = []
        result = self.review(receipt='', published_on=DAY)
        self.assertEqual(result['items'][0]['status'], 'official')
        self.assertEqual(result['selected']['receipt'], RECEIPT)
        self.portal.assert_called_once_with('KIND', 'kb', DAY)

    def test_out_of_scope_publication_never_becomes_evidence(self):
        for changes in ({'as_of': '2024-02-25'}, {'kind_clock': '16:08'}, {'published_on': '2024-02-28'},
                        {'period_end': '2022-12-31'}, {'edition': 'amended'}):
            with self.subTest(changes=changes):
                result = self.review(**changes)
                self.assertEqual(result['state'], 'unverified')
                self.assertFalse(result['items'][0]['evidence'])

    def test_central_ambiguous_same_day_preserves_choices(self):
        second = '20240226000777'
        self.versions.append(version(receipt=second, version_id='filing:' + second, title='[정정]' + TITLE))
        result = self.review(receipt='', published_on=DAY)
        self.assertEqual(result['state'], 'choose')
        self.assertEqual({candidate['receipt'] for candidate in result['choices']}, {RECEIPT, second})
        self.portal.assert_not_called()
        self.source.assert_not_called()

    def test_official_failure_does_not_hide_valid_central_fact(self):
        self.portal.side_effect = CollectionError('official_source_unavailable')
        result = self.review(question='주주총회 예정 일시와 장소')
        self.assertEqual(result['official'], 'unavailable')
        self.assertEqual([item['status'] for item in result['items']], ['central', 'unverified'])

    def test_official_partial_failure_keeps_the_document_that_opened(self):
        self.versions = []
        self.source.side_effect = lambda record, family, missing, period: OfficialRead(
            parse_evidence(HTML, URL, record, family, missing, period), failed_documents=1)
        result = self.review(question='주주총회 예정 일시와 가결 여부')
        self.assertEqual(result['official'], 'verified_with_gaps')
        self.assertEqual([item['status'] for item in result['items']], ['official', 'unverified'])

    def test_wrong_receipt_link_is_never_given_credit(self):
        other_url = URL.replace('/000665/', '/000666/') + DATE_ANCHOR
        self.passages = [passage(source_url=other_url, location={'role': 'agm_convocation', 'field': 'meetingDate', 'xpath': PATH})]
        result = self.review()
        self.assertEqual(result['items'][0]['status'], 'official')
        self.assertFalse(result['items'][0]['evidence'][0]['url'].startswith(other_url))

    def test_conflicting_anchored_rows_keep_the_answer_unverified(self):
        self.passages.append(passage(passage_id=VERSION + ':second', body='2. 일시 | 2024-03-27 | 09:00'))
        result = self.review()
        self.assertEqual(result['items'][0]['status'], 'unverified')
        self.assertEqual(result['items'][0]['reason'], 'conflicting_rows')
        self.assertEqual(len(result['items'][0]['evidence']), 2)

    def test_active_batch_change_never_returns_interleaved_evidence(self):
        self.active.side_effect = [BATCH, {**BATCH, 'batch_id': 'b' * 64}]
        result = self.review(question='주주총회 예정 장소')
        self.assertEqual(result, {'state': 'batch_changed', 'items': []})
        self.portal.assert_not_called()

    def test_structured_review_rejects_arbitrary_urls_and_outside_issuers(self):
        for changes in ({'url': 'https://example.org/private'}, {'company': 'jw'}, {'kind_clock': '25:00'},
                        {'as_of': '2024-02-30'}, {'receipt': '..202402260066'}):
            with self.subTest(changes=changes), self.assertRaisesRegex(ValueError, 'invalid_rag_query'):
                review_scope(scope(**changes))


class OfficialOriginalTests(unittest.TestCase):
    def test_public_title_classification_keeps_result_distinct(self):
        self.assertEqual(title_family('현금ㆍ현물 배당 결정'), 'cash_dividend')
        self.assertEqual(title_family('매출액또는손익구조30%(대규모법인은15%)이상변경'), 'annual_result_change')
        self.assertEqual(title_family('[정정]주주총회소집결의'), 'agm_convocation')
        self.assertEqual(title_family('정기주주총회결과'), 'agm_result')
        self.assertEqual(title_family('[정정][연결포함]반기보고서(일반법인)(2026.06)'), 'periodic_statement')
        self.assertIsNone(title_family('주주총회소집공고'))

    def test_periodic_scope_is_taken_from_each_requested_amount(self):
        requested = requested_fields('periodic_statement', '연결 부채총계와 별도 자본총계, 연결·별도 자산총계를 확인해줘.')
        self.assertEqual({key for key, _ in requested}, {'consolidatedLiabilities', 'separateEquity',
                                                        'consolidatedAssets', 'separateAssets'})

    def test_periodic_previous_asset_keeps_its_own_scope(self):
        requested = requested_fields('periodic_statement', '당기와 전기의 별도 자산총계, 당기 연결 자산총계는?')
        self.assertEqual({key for key, _ in requested}, {'consolidatedAssets', 'separateAssets', 'priorSeparateAssets'})
        requested = requested_fields('periodic_statement', '연결 재무제표의 당기와 전기 자산총계는?')
        self.assertEqual({key for key, _ in requested}, {'consolidatedAssets', 'priorConsolidatedAssets'})

    def test_listing_period_must_match_an_explicit_reporting_period(self):
        record = public_record('KIND', 'kb', '20240318000905', '사업보고서(일반법인)(2023.12)', '2024-03-18', '16:59')
        task = review_scope(scope(receipt='', published_on='2024-03-18', as_of='2024-03-18',
                                  family='periodic_statement', variant='annual', period_end='2023-12-31'))
        self.assertTrue(matches_scope(record, task))
        self.assertFalse(matches_scope(record, {**task, 'period_end': '2022-12-31'}))

    def test_asset_threshold_has_period_source_and_separate_future_uncertainty(self):
        question = '연결 자산총계가 2조 원을 넘었는지와 연말 도달 여부'
        task = {'family': 'periodic_statement', 'question': question, 'period_end': '2026-06-30'}
        proof = {'excerpt': '1,920,100,000', 'context': '반기말 | 자산총계 | 단위 천원', 'url': URL}
        items = {'consolidatedAssets': {'status': 'official', 'evidence': [proof]}}
        add_threshold_items(items, task, None)
        self.assertEqual(items['assetThreshold']['finding'], '2026-06-30 기준 · 2조 원 미만')
        self.assertEqual(items['assetThreshold']['evidence'], [proof])
        self.assertEqual(items['assetThreshold']['status'], 'official')
        self.assertEqual(items['laterThreshold']['reason'], 'outside_report_period')
        self.assertEqual(items['laterThreshold']['evidence'], [])
        proof.pop('context')
        add_threshold_items(items, task, None)
        self.assertEqual(items['assetThreshold']['status'], 'unverified')

    def test_disposal_period_start_remains_its_own_item(self):
        fields = dict(requested_fields('treasury_disposal_decision', '처분 기간 시작일과 실제 처분 결과는?'))
        self.assertIn('plannedDay', fields)
        self.assertNotIn('plannedEnd', fields)
        self.assertIn('actualExchange', fields)
        period = dict(requested_fields('treasury_disposal_decision', '자기주식 처분예정기간은?'))
        self.assertEqual(set(period), {'plannedDay', 'plannedEnd'})

    def test_product_name_and_future_launch_words_do_not_verify_a_launch(self):
        raw = '''<html><body><table><tbody><tr><td>1. 제목</td><td>테스트정(CKD-00) 국내 품목허가 승인</td></tr>
        <tr><td>2. 주요내용</td><td>신청일: 2025년 4월 23일 - 허가일: 2025년 12월 19일 - 향후 계획: 2026년 국내 시장 진출</td></tr>
        </tbody></table></body></html>'''.encode()
        record = {'title': '투자판단 관련 주요경영사항', 'edition': 'original', 'product': '테스트정'}
        fields = {'applicationDate', 'approvalDate', 'plan', 'launchDate'}
        checked = parse_evidence(raw, URL, record, 'marketing_approval', fields)
        self.assertEqual(set(checked), {'applicationDate', 'approvalDate', 'plan'})
        self.assertEqual(parse_evidence(raw, URL, {**record, 'product': '다른제품정'}, 'marketing_approval', fields), {})

    def test_marketing_amendment_reads_reason_and_keeps_detail_row_distinct(self):
        raw = '''<html><body><table><tbody>
        <tr><td>3. 정정사유</td><td>원문 기재 내용 추가</td></tr>
        <tr><td>2. 주요내용</td><td>정정 전</td><td>정정 후</td></tr>
        <tr><td>1. 제목</td><td>테스트정 식품의약품안전처 국내 품목허가 승인</td></tr>
        <tr><td>2. 주요내용</td><td>신청일: 2025년 4월 23일 - 허가일: 2025년 12월 19일</td></tr>
        <tr><td>식품의약품안전처의 품목허가 승인을 확인한 일자입니다.</td></tr>
        </tbody></table></body></html>'''.encode()
        record = {'title': '[정정]투자판단 관련 주요경영사항', 'edition': 'amended', 'product': '테스트정'}
        fields = {'correctionReason', 'confirmationWording', 'applicationDate', 'approvalDate'}
        checked = parse_evidence(raw, URL, record, 'marketing_approval', fields)
        self.assertEqual(set(checked), fields)
        self.assertEqual(checked['correctionReason'][0]['xpath'], '/html/body/table/tbody/tr[1]')
        self.assertEqual(checked['approvalDate'][0]['xpath'], '/html/body/table/tbody/tr[4]')

    def test_kind_document_requires_selected_body_for_requested_receipt(self):
        wrapper = b'<select id="mainDoc"><option value="20240215000266|a" selected>x</option></select>'
        request = Mock(return_value=f"parent.setPath('','{URL}','a','b','c');".encode())
        self.assertEqual(kind_body(RECEIPT, wrapper, request), [URL])
        wrong_number = URL.replace('/000665/', '/000666/')
        request.return_value = f"parent.setPath('','{wrong_number}','a','b','c');".encode()
        with self.assertRaises(CollectionError):
            kind_body(RECEIPT, wrapper, request)

    def test_dart_subsidiary_marker_is_bound_to_the_public_body(self):
        receipt = '20260410800731'
        day = '2026-04-10'
        record = public_record('DART', 'hold', receipt, '단일판매ㆍ공급계약해지 (자회사의 주요경영사항)', day)
        wrapper = (f'<title>종근당홀딩스/단일판매ㆍ공급계약해지/2026.04.10</title>'
                   f'<script>viewDoc("{receipt}", "11308491", "0", "0", "0", "HTML");</script>').encode()
        url, = dart_bodies(record, wrapper, 'contract_termination', {'amount'})
        row = '<tr><td>2. 해지내역</td><td>해지금액(원)</td><td>100,000</td></tr>'
        own = f'<html><body><table><tbody>{row}</tbody></table></body></html>'.encode()
        self.assertEqual(parse_evidence(own, url, record, 'contract_termination', {'amount'}), {})
        subsidiary = '<tr><td>자회사인</td><td>(주)경보제약</td><td>의 주요경영사항신고</td></tr>'
        source = own.replace(row.encode(), (subsidiary + row).encode())
        parsed = parse_evidence(source, url, record, 'contract_termination', {'amount','reporter'})
        self.assertEqual(set(parsed), {'amount', 'reporter'})
        outside = source.decode().replace('(주)경보제약', '(주)종근당바이오').encode()
        self.assertEqual(parse_evidence(outside, url, record, 'contract_termination', {'reporter','amount'}), {})

    def test_subsidiary_dividend_cites_the_company_heading(self):
        record = public_record('KIND', 'hold', '20230216000677', '현금ㆍ현물 배당 결정(자회사의 주요경영사항)', '2023-02-16')
        source = 'https://kind.krx.co.kr/external/2023/02/16/000677/20230216001754/61500.htm'
        raw = '''<html><body><table><tbody>
        <tr><td>자회사인</td><td>(주)종근당</td><td>의 주요경영사항신고</td></tr>
        <tr><td>3. 1주당 배당금(원)</td><td>보통주식</td><td>1,000</td></tr>
        </tbody></table></body></html>'''.encode()
        fields = {'reporter','dividendPerShare','actualPayment'}
        parsed = parse_evidence(raw, source, record, 'cash_dividend', fields)
        self.assertEqual(set(parsed), {'reporter', 'dividendPerShare'})
        self.assertIn('(주)종근당', parsed['reporter'][0]['excerpt'])
        self.assertTrue(parsed['reporter'][0]['url'].startswith(source + '#:~:text='))

    def test_ambiguous_text_fragment_never_binds_wrong_location(self):
        record = public_record('KIND', 'kb', RECEIPT, TITLE, DAY, '16:09')
        dup = '<tr><td>3. 장소</td><td>충청남도 아산시 실옥로 174</td></tr>'.encode()
        raw = HTML.replace(b'</tbody>', dup + b'</tbody>')
        proofs = parse_evidence(raw, URL, record, 'agm_convocation', {'meetingPlace'})
        self.assertFalse(proofs['meetingPlace'])

    def test_periodic_amount_needs_matching_linked_scope_period_and_unit(self):
        raw = '''<html><body><p>2-1. 연결 재무상태표</p>
        <table><tbody><tr><td>연결 재무상태표 제 72 기 반기말 2026.06.30 현재
        제 71 기말 2025.12.31 현재 (단위 : 원)</td></tr></tbody></table>
        <table><thead><tr><td></td><td>제 72 기 반기말</td><td>제 71 기말</td></tr></thead><tbody>
        <tr><td>자산총계</td><td>1,880,000</td><td>1,630,000</td></tr>
        <tr><td>부채총계</td><td>860,000</td><td>770,000</td></tr></tbody></table></body></html>'''.encode()
        record = public_record('KIND', 'hold', '20260814003437', '반기보고서(일반법인)(2026.06)', '2026-08-14', '17:16')
        source = 'https://kind.krx.co.kr/external/2026/08/14/003437/20260814010000/11012.htm'
        fields = {'consolidatedLiabilities', 'separateAssets'}
        result = parse_evidence(raw, source, record, 'periodic_statement', fields, '2026-06-30')
        proof, = result['consolidatedLiabilities']
        self.assertEqual(proof['excerpt'], '860,000')
        self.assertIn('2026-06-30', proof['context'])
        self.assertIn('단위 원', proof['context'])
        self.assertNotIn('separateAssets', result)
        self.assertEqual(parse_evidence(raw, source, record, 'periodic_statement', fields, '2025-12-31'), {})
        earlier = parse_evidence(raw, source, record, 'periodic_statement', {'priorConsolidatedAssets'}, '2026-06-30')
        prior, = earlier['priorConsolidatedAssets']
        self.assertEqual(prior['excerpt'], '1,630,000')
        self.assertIn('2025-12-31', prior['context'])
        wrong = parse_evidence(raw, source, {**record, 'prior_period': '2026-03-31'}, 'periodic_statement',
                               {'priorConsolidatedAssets'}, '2026-06-30')
        self.assertEqual(wrong, {})


class OwnershipCitationTests(unittest.TestCase):
    def test_pinned_central_row_first_and_official_only_for_absent_reference(self):
        confirmed = 'filing:20260828000885:ownership:priorSellerPlan'
        absent = 'filing:20261008000694:ownership:priorSeller'
        proof = SOURCES[confirmed][3]
        row = {'passage_id': confirmed, 'source_sha256': proof['sha256'], 'source_url': proof['url'],
               'location': {'role': 'ownership_review', 'xpath': proof['xpath']}}
        request = Mock()
        with (patch('ownership_citations.active_batch', return_value=BATCH),
              patch('ownership_citations.reader_rows', return_value=[row]),
              patch('ownership_citations.read_official', return_value=True) as external):
            result = ownership_citations(object(), {'as_of': '2026-12-09', 'ids': [confirmed, absent]}, request=request)
        first, second = result['references']
        self.assertEqual(first['status'], 'central')
        self.assertEqual(second['status'], 'official')
        self.assertEqual(first['url'], proof['url'])
        self.assertTrue(first['preview'].startswith('/api/rag/kind/filing:'))
        self.assertEqual(external.call_args.args[:3], ('DART', '20261008000694', SOURCES[absent][3]))
        request.assert_not_called()

    def test_ownership_review_rejects_question_payload_and_withholds_later_filing(self):
        case = {'as_of': '2026-08-27', 'ids': ['filing:20260828000885:ownership:priorSellerPlan']}
        with self.assertRaisesRegex(ValueError, 'invalid_rag_query'):
            ownership_citations(object(), {**case, 'question': '이번 거래 가정값'})
        with (patch('ownership_citations.active_batch', return_value=BATCH),
              patch('ownership_citations.read_official') as external):
            result = ownership_citations(object(), case)
        self.assertEqual(result['references'], [{'id': case['ids'][0], 'status': 'unverified'}])
        external.assert_not_called()


if __name__ == '__main__':
    unittest.main()
