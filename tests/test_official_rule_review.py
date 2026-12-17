import sys
import unittest
from hashlib import sha256
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

from collector import CollectionError
from official_form_review import treasury_guidance_lines, verify_form_clause
from official_rule_review import currently_effective, review_rule, verify_article
from prepare_statutory_rules import source_body


FAMILY = {'id': 'capital-act', 'format': 'law', 'title': '자본시장과 금융투자업에 관한 법률',
          'currentUrl': 'https://www.law.go.kr/법령/자본시장과금융투자업에관한법률', 'editions': []}
EDITION = {'id': 'a-12345', 'sequence': '289411', 'number': '12345',
           'publishedOn': '2026-09-08', 'effectiveOn': '2026-12-09'}
DAY = '2026-12-12'
HEAD = '''<button data-id="history">자본시장과 금융투자업에 관한 법률 [시행 2026. 12. 9.]
[법률 제12345호, 2026. 9. 8., 일부개정]</button>'''
HTML = (f'''<html><body>{HEAD}<div class="lawcon">
<p><label>제174조(원문 검증용 예시)</label> ① 첫째 항의 고유한 예시 문구를 원문 행에 표시합니다.</p>
<p>1. 첫째 호의 고유한 예시 문구입니다.</p>
<p>가. 첫째 목의 고유한 예시 문구입니다.</p>
<p>② 두 번째 항의 본문을 원문 행에 표시합니다.</p>
<p>1. 둘째 항의 첫째 호 문구입니다.</p>
</div></body></html>''').encode()
BATCH = {'batch_id': 'f' * 64, 'checked_on': '2026-12-17'}


class OfficialRuleTests(unittest.TestCase):
    def test_current_wrapper_requires_same_effective_date_and_version(self):
        good = HEAD + '<input name="lsiSeq" value="289411"><input name="efYd" value="20261209">'
        self.assertEqual(currently_effective(FAMILY, DAY, Mock(return_value=good.encode()))['sequence'], '289411')
        with self.assertRaisesRegex(ValueError, 'identity_unverified'):
            currently_effective(FAMILY, '2026-12-08', Mock(return_value=good.encode()))
        with self.assertRaisesRegex(ValueError, 'version_unverified'):
            currently_effective(FAMILY, DAY, Mock(return_value=good.replace('20261209', '20261210').encode()))

    def test_exact_statutory_item_uses_its_own_paragraph_and_original_anchor(self):
        request = Mock(return_value=HTML)
        clause = {'paragraph': '1', 'item': '1', 'subitem': '가'}
        result = verify_article(FAMILY, EDITION, '174', clause, request)
        row, = result['rows']
        self.assertEqual(row['excerpt'], '가. 첫째 목의 고유한 예시 문구입니다.')
        self.assertEqual(row['xpath'], '/html/body/div/p[3]')
        self.assertTrue(row['url'].startswith(source_body(FAMILY, EDITION) + '#:~:text='))
        self.assertEqual(result['effective_on'], '2026-12-09')
        self.assertEqual(result['unverified_rows'], 0)
        self.assertIsNone(verify_article(FAMILY, EDITION, '174', {'paragraph': '3'}, request))

    def test_wrong_official_edition_is_never_used(self):
        with self.assertRaisesRegex(ValueError, 'identity_unverified'):
            verify_article(FAMILY, {**EDITION, 'number': '99999'}, '174', {}, Mock(return_value=HTML))
        with self.assertRaisesRegex(ValueError, 'digest_changed'):
            verify_article(FAMILY, {**EDITION, 'articleDigests': {'174': 'a' * 64}}, '174', {}, Mock(return_value=HTML))

    def test_registered_central_text_never_calls_official_source(self):
        request = Mock()
        central = {'state': 'matched', 'rows': [{'content_kind': 'excerpt', 'source_sha256': 'a' * 64}]}
        with patch('official_rule_review.search', return_value=central):
            self.assertIs(review_rule(object(), {'kind': 'regulation', 'series': 'capital-act',
                         'article': '174', 'as_of': DAY}, request=request), central)
        request.assert_not_called()

    def test_missing_central_article_adds_exact_official_text_for_issued_edition(self):
        central = {'state': 'no_evidence', 'rows': [], 'batch_id': BATCH['batch_id'], 'checked_on': '2026-12-17'}
        with (patch('official_rule_review.search', return_value=central),
              patch('official_rule_review.indexed_edition', return_value=EDITION),
              patch('official_rule_review.active_batch', return_value=BATCH)):
            task = {'kind': 'regulation', 'series': 'capital-act', 'article': '174', 'as_of': DAY, 'paragraph': '2'}
            result = review_rule(object(), task, request=Mock(return_value=HTML))
            self.assertEqual(result['official_state'], 'verified')
            self.assertEqual({row['paragraph'] for row in result['official_rule']['rows']}, {'2'})
            unavailable = review_rule(object(), task, request=Mock(side_effect=CollectionError('offline')))
            self.assertEqual(unavailable['official_state'], 'unavailable')
            self.assertNotIn('official_rule', unavailable)

    def test_fss_location_only_requires_matching_notice_attachment_and_heading(self):
        pdf = b'%PDF-checked-form-test'
        digest = sha256(pdf).hexdigest()
        notice = 'https://dart.fss.or.kr/info/selectGuide.do?seqno=453'
        file = 'https://www.fss.or.kr/fss/cmmn/file/fileDown.do?atchFileId=' + 'a' * 32 + '&fileSn=4'
        html = ('''<html><body><table>
            <tr><th class="bg_head">기업공시서식 작성기준 (2026.12.9. 시행)</th></tr>
            <tr><th>등록일</th><td>2026.12.09</td></tr></table>'''
                f'''<a onclick="getFSSFileUrl('{'a' * 32}', '4')">정문</a></body></html>''').encode()
        edition = {'version_id': 'fss-form:general-453', 'published_on': '2026-12-09', 'effective_on': '2026-12-09',
                   'source_url': file, 'source_sha256': digest,
                   'details': {'notice_url': notice, 'headings': {'8-1-6': {'title': '검증용 제목', 'page': 194, 'line': 6}}}}
        passage = {'passage_id': edition['version_id'] + ':heading:8-1-6', 'version_id': edition['version_id'],
                   'article': '8-1-6', 'content_kind': 'location_only', 'source_sha256': digest,
                   'source_url': file + '#page=194', 'location': {'page': 194, 'line': 6, 'format': 'PDF'}}
        spec = {'notice': 'general-453', 'publishedOn': '2026-12-09', 'effectiveOn': '2026-12-09',
                'attachments': [{'number': 4, 'sha256': digest}]}
        request = Mock(side_effect={notice: html, file: pdf}.__getitem__)
        lines = [(194, 6, '제8-1-6조(검증용 제목) 첫 줄'), (194, 7, '같은 조문 둘째 줄'),
                 (194, 8, '제8-1-7조(옆 조문 제목) 포함되면 안 되는 줄')]
        central = {'state': 'matched', 'rows': [passage], 'batch_id': BATCH['batch_id'], 'checked_on': '2026-12-17'}
        task = {'kind': 'regulation', 'series': 'fss-form', 'article': '8-1-6', 'as_of': DAY}
        with (patch('official_form_review.SPECS', {'general-453': spec}),
              patch('official_form_review.document_lines', return_value=lines),
              patch('official_form_review.page_evidence', return_value=[{'page': 194, 'url': file + '#page=194'}]) as page,
              patch('official_rule_review.search', return_value=central),
              patch('official_rule_review.indexed_form_edition', return_value=edition),
              patch('official_rule_review.active_batch', return_value=BATCH)):
            result = review_rule(object(), task, form_request=request)
            self.assertEqual(result['official_state'], 'verified')
            self.assertEqual(result['official_rule']['notice_url'], notice)
            self.assertEqual(result['official_rule']['passage_id'], passage['passage_id'])
            page.assert_called_once_with(pdf, file, lines[:2])
            with self.assertRaisesRegex(ValueError, 'attachment_unverified'):
                verify_form_clause(edition, '8-1-6', passage, Mock(side_effect=[html, b'%PDF-other-attachment']))
            with self.assertRaisesRegex(ValueError, 'location_unverified'):
                verify_form_clause(edition, '8-1-6', {**passage, 'location': {'page': 194, 'line': 8}}, request)
            different_notice = html.replace(b'2026.12.09', b'2026.12.10')
            altered = Mock(return_value=different_notice)
            with self.assertRaisesRegex(ValueError, 'notice_or_attachment_changed'):
                verify_form_clause(edition, '8-1-6', passage, altered)
            altered.assert_called_once_with(notice)
            request.reset_mock()
            outside = review_rule(object(), {**task, 'as_of': '2026-12-17', 'paragraph': '2'}, form_request=request)
            self.assertEqual(outside['official_state'], 'no_verified_row')
            request.assert_not_called()

    def test_fss_focus_does_not_use_a_truncated_or_unrelated_central_excerpt(self):
        target = {'kind':'regulation','series':'fss-form','article':'3-4-2','as_of':DAY,
                  'review_focus':'treasury-unexchanged-row'}
        central = {'state':'matched','rows':[{'content_kind':'excerpt','source_sha256':'a'*64,
                   'body':'자기주식 취득 및 처분 현황','article':'3-4-2','version_id':'fss-form:x',
                   'location':{'format':'PDF'}}],**BATCH}
        with (patch('official_rule_review.search', return_value=central),
              patch('official_rule_review.indexed_form_edition', return_value={'version_id':'fss-form:x'}),
              patch('official_rule_review.verify_form_clause', return_value={'title':'공식 원문'}) as verified,
              patch('official_rule_review.active_batch', return_value=BATCH)):
            result = review_rule(object(),target)
            self.assertEqual(result['rows'], [])
            self.assertEqual(result['official_rule']['title'], '공식 원문')
            self.assertEqual(verified.call_args.args[-1], target['review_focus'])
            with self.assertRaisesRegex(ValueError, 'invalid_rag_query'):
                review_rule(object(), {**target,'article':'8-1-7'})

    def test_treasury_quote_preserves_the_condition_over_pdf_line_breaks(self):
        raw = [(94,9,'앞 문단'), (94,10,'2026.3.6. 상법 개정 이전에'),
               (94,11,'자기주식을 교환대상으로 하는 교환사채를 발행하고 작성기준일까지 교환 청구되'),
               (94,12,'지 않은 자기주식이 있는 경우 보유현황에 포함하되 별도의 행으로 기재하고, ‘비'),
               (94,13,'고’에 권리행사 가능기간을 추가 기재한다.'), (94,14,'다음 문단')]
        self.assertEqual(treasury_guidance_lines(raw),raw[1:5])
        self.assertEqual(treasury_guidance_lines(raw[2:]),[])


if __name__ == '__main__':
    unittest.main()
