import hashlib
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from central_rag import filters_for, original_dart, original_pdf, search, status
from central_rag_focus import filing_evidence_focus
from central_sync import SyncError


class CentralRagViewerTests(unittest.TestCase):
    def setUp(self):
        self.task = {'kind': 'filing', 'company': 'hold', 'as_of': '2026-12-16', 'receipt': '20261012000414'}
        self.batch = {'batch_id': 'a' * 64, 'checked_on': '2026-12-16', 'embedding_model': 'test-model'}
        self.client = Mock(workspace='test-workspace')
        self.url = 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261012000414'
        self.row = {'version_id': 'filing:20261012000414', 'published_on': '2026-10-12', 'available_on': '2026-10-12',
                    'effective_on': None, 'source_url': self.url, 'receipt': self.task['receipt']}
        self.version = {**self.row, 'company_id': 'hold', 'title': '반기보고서', 'series': 'filing:hold', 'kind': 'filing',
                        'details': {'authority': 'DART', 'period_end': '2026-06-30'}}

    def test_rejects_implied_company_scope_and_bad_date_selectors(self):
        for change in ({'company': '툴젠'}, {'kind': 'regulation'}, {'as_of': '20261216'},
                       {'as_of': '2026-02-30'}, {'receipt': '１２３４５６７８９０１２３４'}, {'query': '\ud800'},
                       {'company': ''}, {'receipt': '', 'query': ''}, {'keyword_only': 'true'}, {'workspace': 'other'},
                       {'period_end': '2026-06-31'}, {'kind_clock': '24:00'}, {'kind': 'precedent', 'kind_clock': '17:26'}):
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, 'invalid_rag_query'):
                filters_for({**self.task, **change})

    def test_pins_receipt_and_attaches_verified_snapshot_metadata(self):
        self.client.json.return_value = [dict(self.row)]
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [self.version], [self.batch]]), \
             patch('central_rag.embed') as embed:
            result = search(self.client, self.task)
        embed.assert_not_called()
        self.assertEqual((result['state'], result['mode']), ('matched', 'filter'))
        self.assertEqual(result['rows'][0]['document']['period_end'], '2026-06-30')
        params = self.client.json.call_args.kwargs['body']
        self.assertEqual((params['p_receipt'], params['p_company'], params['p_limit']), (self.task['receipt'], 'hold', 20))

    def test_discards_rows_during_active_batch_change_or_invalid_receipt_scope(self):
        self.client.json.return_value = [dict(self.row)]
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [], [{**self.batch, 'batch_id': 'b' * 64}]]):
            self.assertEqual(search(self.client, self.task), {'state': 'batch_changed', 'rows': []})
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [{**self.version, 'company_id': 'ckd'}], [self.batch]]):
            with self.assertRaisesRegex(SyncError, 'cloud_response_invalid'):
                search(self.client, self.task)

    def test_independent_approval_confirmation_obeys_the_lookup_cutoff(self):
        proof = {'url': 'https://nedrug.mfds.go.kr/searchClinic?searchKeyword=CKD-339',
                 'approved_on': '2026-10-12', 'observed_on': '2026-12-16'}
        position = {'field': 'completionDate', 'role': 'regulatory_milestone', 'xpath': '/html/body/div/tr',
                    'clinical_registry': proof, 'clinical_wording_conflict': True}
        for day, available in [('2026-12-15',False), ('2026-12-16',True)]:
            row = {**self.row, 'location': position, 'source_sha256': 'a' * 64, 'passage_id': 'completion'}
            self.client.json.return_value = [row]
            with patch('central_rag.reader_rows', side_effect=[[self.batch], [self.version], [self.batch]]):
                result = search(self.client, {**self.task, 'as_of': day, 'focus_query': '식약처 승인일과 통지 수령일'})
            self.assertEqual('clinical_registry' in result['rows'][0]['location'], available)
            self.assertTrue(result['rows'][0]['location']['clinical_wording_conflict'])
            focus = {field['label']:field['passage_id'] for field in result['focus']}
            self.assertEqual(focus['식약처 공식 승인일'], 'completion' if available else None)
            self.assertIsNone(focus['회사 내부의 승인 통지 수령 시점'])

    def test_period_and_same_day_kind_clock_reject_incompatible_rpc_result(self):
        self.client.json.return_value = [{**self.row, 'location': {'period_end': '2026-06-30'}}]
        task = {**self.task, 'as_of': '2026-10-12', 'period_end': '2026-06-30', 'kind_clock': '17:26'}
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [self.version], [self.batch]]):
            with self.assertRaisesRegex(SyncError, 'cloud_response_invalid'):
                search(self.client, task)
        self.assertEqual(self.client.json.call_args.args[0], '/rest/v1/rpc/kdp_search_disclosure_rag_scoped')
        self.assertEqual(self.client.json.call_args.kwargs['body']['p_kind_clock'], '17:26')
        version = {**self.version, 'details': {**self.version['details'], 'authority': 'KIND', 'published_at': '17:26'}}
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [version], [self.batch]]):
            self.assertEqual(search(self.client, task)['state'], 'matched')
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [version], [self.batch]]):
            self.assertEqual(search(self.client, {**task, 'period_end': ''})['state'], 'matched')
        self.assertIsNone(self.client.json.call_args.kwargs['body']['p_period_end'])

    def test_clause_finds_the_exact_paragraph_and_item_after_resolving_the_edition(self):
        task = {'kind': 'regulation', 'query': '규모', 'series': 'capital-decree', 'article': '200의3',
                'as_of': '2026-12-16', 'paragraph': '5', 'item': '2'}
        version = {'version_id': 'cd-version', 'kind': 'regulation', 'series': 'capital-decree',
                   'company_name': None, 'receipt': None, 'published_on': '2026-12-08', 'available_on': '2026-12-08',
                   'effective_on': '2026-12-09', 'checked_through': '2026-12-16', 'title': '자본시장법 시행령',
                   'source_url': 'https://www.law.go.kr/example', 'details': {}}
        origin = {'version_id': 'cd-version', 'source_url': version['source_url'], 'article': '200의3',
                  'location': {'paragraph': 5, 'item': '2', 'xpath': '/html/body/div/p[9]'}}
        self.client.json.return_value = [{**origin, 'location': {'paragraph': 1}}]
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [], [version], [origin], [self.batch]]) as reader, \
             patch('central_rag.embed') as embed:
            result = search(self.client, task)
        embed.assert_not_called()
        self.assertEqual(self.client.json.call_args.kwargs['body']['p_query'], '')
        self.assertEqual(reader.call_args_list[3].kwargs['location->>paragraph'], 'eq.5')
        self.assertEqual(reader.call_args_list[3].kwargs['location->>item'], 'eq.2')
        self.assertEqual(result['rows'][0]['location'], origin['location'])
        with self.assertRaisesRegex(ValueError, 'invalid_rag_query'):
            filters_for({**task, 'item': '', 'subitem': '가'})

    def test_refuses_past_coverage_and_marks_missing_vector_as_keyword(self):
        with patch('central_rag.reader_rows', return_value=[self.batch]), patch('central_rag.embed') as embed:
            self.assertEqual(search(self.client, {**self.task, 'as_of': '2026-12-17'})['state'], 'outside_snapshot')
        embed.assert_not_called()
        self.client.json.assert_not_called()
        self.client.json.return_value = []
        with patch('central_rag.reader_rows', return_value=[self.batch]), patch('central_rag.embed', return_value=None) as embed:
            result = search(self.client, {**self.task, 'query': '자기주식'})
        embed.assert_called_once_with('자기주식', 'test-model')
        self.assertEqual((result['state'], result['mode']), ('no_evidence', 'keyword'))
        self.assertIsNone(self.client.json.call_args.kwargs['body']['p_embedding'])

    def test_planned_lookup_requires_published_series_and_pins_the_scheduled_edition(self):
        task = {'kind': 'regulation', 'series': 'commercial-decree', 'article': '42조의8',
                'as_of': '2027-01-01', 'planned': True}
        scheduled = {'version_id': 'comm-36511-20270101', 'effective_on': '2027-01-01', 'available_on': '2026-07-21'}
        self.client.json.return_value = []
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [], [scheduled], [self.batch]]) as reader:
            result = search(self.client, task)
        self.assertTrue(result['planned'])
        self.assertIn('effective_on.lte.2027-01-01', reader.call_args_list[2].kwargs['and'])
        self.assertEqual(reader.call_args_list[2].kwargs['available_on'], 'lte.2026-12-16')
        self.assertEqual(self.client.json.call_args.kwargs['body']['p_version'], scheduled['version_id'])
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [], [], [self.batch]]):
            self.assertEqual(search(self.client, task)['state'], 'no_scheduled_version')
        with self.assertRaisesRegex(ValueError, 'invalid_rag_query'):
            filters_for({**task, 'series': ''})
        with self.assertRaisesRegex(ValueError, 'invalid_rag_query'):
            filters_for({**self.task, 'planned': True})

    def test_later_rule_verification_does_not_extend_company_filing_coverage(self):
        task = {'kind': 'regulation', 'series': 'ftc-cp', 'article': '17', 'as_of': '2026-12-17'}
        self.client.json.return_value = []
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [{'checked_on': '2026-12-17'}], [self.batch]]):
            self.assertEqual(search(self.client, task)['checked_on'], '2026-12-17')
        self.assertEqual(self.client.json.call_args.kwargs['body']['p_as_of'], '2026-12-17')
        with patch('central_rag.reader_rows', return_value=[self.batch]) as reader:
            self.assertEqual(search(self.client, {**self.task, 'as_of': '2026-12-17'})['state'], 'outside_snapshot')
        self.assertEqual(reader.call_count, 1)

    def test_coverage_matches_the_active_batch_and_counts_portal_editions_separately(self):
        batch = {**self.batch, 'version_count': 2, 'passage_count': 9}
        coverage = [{'scope': 'ckd', 'version_count': 2, 'passage_count': 9, 'dart_count': 1, 'kind_count': 1,
                     'first_published': '2026-10-22', 'last_published': '2026-10-22'}]
        self.client.json.return_value = coverage
        groups = [{'authority': portal, 'company': company, 'listed': 4, 'candidates': 2, 'excluded': 1, 'indexed': 1}
                  for portal in ('DART', 'KIND') for company in ('ckd', 'hold', 'kb')]
        audit = {'start_on': '2026-01-01', 'through_on': '2026-12-16', 'observed_at': '2026-12-16T11:30:00+09:00',
                 'portal_groups': groups}
        with patch('central_rag.reader_rows', side_effect=[[batch], [], [audit]]):
            result = status(self.client)
            self.assertEqual(result['coverage'], coverage)
            self.assertEqual(result['filing_audits'], [audit])
        self.assertEqual(self.client.json.call_args.kwargs['body'],
                         {'p_workspace': self.client.workspace, 'p_batch': batch['batch_id']})
        self.client.json.return_value = []
        with patch('central_rag.reader_rows', side_effect=[[batch], [], [{**batch, 'batch_id': 'b' * 64}]]):
            self.assertEqual(status(self.client), {'state': 'batch_changed'})

    def test_exact_filing_focus_keeps_requested_fields_separate_from_missing_evidence(self):
        def row(role, field, passage):
            return {'location': {'role': role, 'field': field, 'xpath': '/html/body/p'},
                    'passage_id': passage, 'source_sha256': 'a' * 64, 'content_kind': 'excerpt'}

        rows = [row('marketing_approval', 'confirmDate', 'confirm'),
                row('marketing_approval', 'applicationDate', 'apply'),
                row('marketing_approval', 'approvalDate', 'approval'),
                row('marketing_approval', 'correctionReason', 'why')]
        fields = filing_evidence_focus('품목허가 신청일과 승인일, 사실확인일, 정정 사유', rows)
        self.assertEqual([field['passage_id'] for field in fields], ['apply', 'approval', 'confirm', 'why'])
        termination = [row('contract_termination', 'noticeMeaning', 'received'),
                       row('contract_termination', 'noticeDate', 'date')]
        fields = filing_evidence_focus('해지일과 해지 공문 접수일, 상대방 발송일', termination)
        self.assertEqual([field['passage_id'] for field in fields], ['date','received',None])
        director = [row('director_change', 'totalBefore', 'before'),
                    row('director_change', 'totalAfter', 'after'), row('director_change', 'ratioAfter', 'ratio')]
        fields = filing_evidence_focus('선임 후 등기이사 수와 사외이사 비율', director)
        self.assertEqual([field['passage_id'] for field in fields], ['after','ratio'])

        milestone = [row('regulatory_milestone', 'milestone', 'stage'),
                     row('regulatory_milestone', 'confirmDate', 'confirmed'),
                     row('regulatory_milestone', 'confirmationWording', 'scope')]
        fields = filing_evidence_focus('승인 신청 사실확인일과 승인일을 확인해줘', milestone)
        self.assertEqual([field['passage_id'] for field in fields], ['stage', 'confirmed', 'scope', None])

        dividend = [row('subsidiary_dividend', 'reporter', 'subject'),
                    row('subsidiary_dividend', 'dividendPerShare', 'per_share'),
                    row('subsidiary_dividend', 'dividendTotal', 'amount'),
                    row('subsidiary_dividend', 'dividendRecordDate', 'record')]
        fields = filing_evidence_focus('어느 회사 주당 배당금과 총액, 기준일이고 배당이 확정됐나', dividend)
        self.assertEqual([field['passage_id'] for field in fields], ['subject', 'per_share', 'amount', 'record', None])

        record_date = [row('dividend_record_date', 'dividendRecordDate', 'record'),
                       row('dividend_record_date', 'recordPurpose', 'purpose'),
                       row('dividend_record_date', 'recordOnly', 'scope')]
        fields = filing_evidence_focus('배당 기준일 설정 목적, 주당 배당금 액수와 최종 지급이 확정됐나', record_date)
        self.assertEqual([field['passage_id'] for field in fields], ['record', 'purpose', 'scope', None, None])

        suspension = [row('suspension_correction', 'firstInstanceReceived', 'judgment'),
                      row('suspension_correction', 'courtUpdate', 'order'),
                      row('suspension_correction', 'injunctionPeriod', 'condition')]
        fields = filing_evidence_focus('제1심 판결문 송달과 결정문 송달, 효력정지 기간, 본안 결과 확정 여부', suspension)
        self.assertEqual([field['passage_id'] for field in fields], ['judgment', 'order', 'condition', None])

        report = [row('treasury_disposal_result', 'reportedResult', 'amount'),
                  row('treasury_disposal_result', 'assumption', 'deemed'),
                  row('treasury_disposal_result', 'actualTiming', 'condition')]
        fields = filing_evidence_focus('얼마로 처분한 걸로 쓰였고 실제 교환 확정됐나요?', report)
        self.assertEqual([field['passage_id'] for field in fields], ['amount', 'deemed', 'condition', None])
        planned = [row('treasury_disposal_decision', 'plannedAmount', 'planned'),
                   row('treasury_disposal_decision', 'actualTiming', 'condition')]
        fields = filing_evidence_focus('처분예정금액이 얼마며 교환권 행사도 확정됐나요?', planned)
        self.assertEqual([field['passage_id'] for field in fields], ['planned', 'condition', None])

        trust = [row('trust_result', 'trustHolding', 'balance'), row('trust_result', 'trustHoldingNote', 'note'),
                 row('trust_result', 'trustResult', 'total')]
        fields = filing_evidence_focus('신탁 해지 후 보통주 보유상황 A와 기존 보유·계좌 입고 수량', trust)
        self.assertEqual([field['passage_id'] for field in fields], ['balance', 'note'])

        annual = [row('annual_result_change', 'profit', 'profit'), row('annual_result_change', 'statementBasis', 'basis'),
                  row('annual_result_change', 'unit', 'unit'), row('annual_result_change', 'warning', 'caveat')]
        fields = filing_evidence_focus('영업이익이 얼마고 외부감사 후 확정 수치까지 알 수 있나요?', annual)
        self.assertEqual([field['passage_id'] for field in fields], ['basis', 'unit', 'profit', 'caveat', None])
        annual_with_alternate_labels = [
            row('annual_result_change', 'operatingProfit', 'profit'),
            row('annual_result_change', 'statement', 'basis'),
            row('annual_result_change', 'financialHeaders', 'unit'),
            row('annual_result_change', 'preliminaryStatus', 'caveat'),
        ]
        fields = filing_evidence_focus('영업 이익의 단위와 외부감사 후 확정 수치', annual_with_alternate_labels)
        self.assertEqual([field['passage_id'] for field in fields], ['basis', 'unit', 'profit', 'caveat', None])
        provisional = [row('provisional_results', 'operatingProfit', 'profit'),
                       row('provisional_results', 'profitCumulative', 'cumulative'),
                       row('provisional_results', 'currentPeriod', 'quarter'),
                       row('provisional_results', 'cumulativePeriod', 'half'),
                       row('provisional_results', 'financialUnit', 'unit'),
                       row('provisional_results', 'preliminaryStatus', 'warning')]
        fields = filing_evidence_focus('당기 영업 이익과 누계 영업 이익, 감사 후 확정 실적을 알려줘', provisional)
        self.assertEqual([field['passage_id'] for field in fields],
                         ['unit', 'quarter', 'profit', 'half', 'cumulative', 'warning', None])

    def test_full_question_used_for_filing_focus_stays_inside_the_local_server(self):
        row = {**self.row, 'passage_id': 'filing:20261012000414:after', 'source_sha256': 'a' * 64,
               'location': {'role': 'director_change', 'field': 'totalAfter', 'xpath': '/html/body/p'}}
        self.client.json.return_value = [row]
        task = {**self.task, 'focus_query': '선임 후 등기이사 수'}
        with patch('central_rag.reader_rows', side_effect=[[self.batch], [self.version], [self.batch]]):
            response = search(self.client, task)
        self.assertEqual(response['focus'], [{'label': '변경 후 등기이사 수', 'passage_id': row['passage_id']}])
        self.assertNotIn('focus_query', self.client.json.call_args.kwargs['body'])
        self.assertEqual(self.client.json.call_args.kwargs['body']['p_query'], '')
        with self.assertRaisesRegex(ValueError, 'invalid_rag_query'):
            filters_for({**task, 'receipt': '', 'query': '등기이사'})

    def test_opens_only_bound_official_pdf_with_matching_bytes(self):
        body = b'%PDF-fixture'
        sha = hashlib.sha256(body).hexdigest()
        file = 'https://www.fss.or.kr/fss/cmmn/file/fileDown.do?a=1'
        row = {'source_url': file + '#page=11', 'source_sha256': sha, 'location': {'format': 'PDF'}}
        with patch('central_rag.reader_rows', return_value=[row]) as lookup, patch('central_rag.fetch', return_value=body) as fetch:
            self.assertEqual(original_pdf(self.client, 'fss-form:general-453:p11', sha), body)
            self.assertEqual(lookup.call_args.kwargs['source_sha256'], 'eq.' + sha)
            self.assertEqual(fetch.call_args.args[0], file)
        with patch('central_rag.reader_rows', return_value=[row]), patch('central_rag.fetch', return_value=body + b'wrong'):
            with self.assertRaisesRegex(SyncError, 'original_hash_or_size_mismatch'):
                original_pdf(self.client, 'fss-form:general-453:p11', sha)
        with patch('central_rag.reader_rows', return_value=[{**row, 'source_url': self.url}]), patch('central_rag.fetch') as fetch:
            with self.assertRaises(FileNotFoundError):
                original_pdf(self.client, 'fss-form:general-453:p11', sha)
            fetch.assert_not_called()

    def test_dart_highlight_uses_exact_xpath_and_preserves_table_headers_and_units(self):
        body = b'''<html><body><p>Unit label</p><table><thead><tr><th>Field</th><th>Amount</th></tr></thead>
                 <tbody><tr><td>Other item</td><td>8</td></tr><tr><td onclick="alert('x')">Selected</td>
                 <td><a href="https://example.test">10</a><script>DO_NOT_RENDER</script></td></tr></tbody></table></body></html>'''
        sha = hashlib.sha256(body).hexdigest()
        url = 'https://dart.fss.or.kr/report/viewer.do?rcpNo=' + self.task['receipt']
        row = {'source_url': url, 'source_sha256': sha, 'location': {'xpath': '/html/body/table/tbody/tr[2]',
               'rows': [{'url': url + '#:~:text=Other', 'xpath': '/html/body/table/tbody/tr[1]', 'anchor': 'Other item'},
                        {'url': url, 'xpath': '/html/body/table/tbody/tr[1]', 'anchor': 'Wrong item'}]}}
        passage = 'filing:20261012000414:test'
        with patch('central_rag.reader_rows', return_value=[row]), patch('central_rag.fetch', return_value=body):
            preview = original_dart(self.client, passage, sha)
        nodes = preview['nodes'][0]['children']
        head = next(node for node in nodes if node.get('tag') == 'thead')
        self.assertEqual(head['children'][0]['children'][1]['children'], [{'text': 'Amount', 'marked': False}])
        selections = [node for node in nodes if node.get('tag') == 'tbody'][0]['children']
        first, selected = [node for node in selections if node.get('tag') == 'tr']
        self.assertEqual(first['children'][0]['children'][0], {'text': 'Other item', 'marked': False})
        self.assertEqual(selected['children'][1]['children'], [{'text': '10', 'marked': True}])
        self.assertNotIn('onclick', str(preview))
        self.assertNotIn('DO_NOT_RENDER', str(preview))
        with patch('central_rag.reader_rows', return_value=[row]), patch('central_rag.fetch', return_value=body):
            selected_row = original_dart(self.client, passage, sha, 0)
            self.assertIn("'text': 'Other item', 'marked': True", str(selected_row))
            with self.assertRaises(FileNotFoundError):
                original_dart(self.client, passage, sha, 1)
        for source, locator in [(url.replace(self.task['receipt'], '20261012000415'), row['location']),
                                (url, {'xpath': '/html/body/table//tr'}), (url, {'xpath': '/html/body/table/tbody/tr'})]:
            with patch('central_rag.reader_rows', return_value=[{**row, 'source_url': source, 'location': locator}]), \
                 patch('central_rag.fetch', return_value=body):
                with self.assertRaises(FileNotFoundError):
                    original_dart(self.client, passage, sha)
