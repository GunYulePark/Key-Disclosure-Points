from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from chat_sources import allowed_terms, find_chat_sources, or_match


ENTRY = '11111111-1111-4111-8111-111111111111'
OTHER = '22222222-2222-4222-8222-222222222222'


class Member:
    def check_workspace(self):
        return {'intake_company_id': 'ckd', 'member_role': 'viewer'}


class SearchSourcesTests(unittest.TestCase):
    def test_query_tokens_cannot_change_the_postgrest_expression(self):
        terms = allowed_terms(['자기주식', 'ckd-510', '%,company_id.eq.hold', 'a*', '자기주식'])
        self.assertEqual(terms, ('자기주식', 'ckd-510'))
        self.assertEqual(or_match(('title',), terms), '(title.ilike.*자기주식*,title.ilike.*ckd-510*)')
        with self.assertRaises(ValueError):
            allowed_terms([None])

    def test_returns_permitted_parent_and_omits_other_company_notes(self):
        entry = {'id': ENTRY, 'title': '자기주식 검토표', 'company_id': 'ckd', 'source_url': None,
                 'rights_basis': '업무 검토', 'kind': 'text', 'body_text': '자기주식 근거',
                 'origin_format': 'document'}
        notes = [{'id': 'own-note', 'intake_id': ENTRY, 'points': '자기주식 검토 메모'},
                 {'id': 'hidden-note', 'intake_id': OTHER, 'points': '다른 회사 전용'}]

        def reader(_, table, columns, **filters):
            if table == 'kdp_intake_notes':
                return notes
            if table == 'kdp_intake_entries':
                self.assertEqual(filters['company_id'], 'in.(all,ckd)')
                self.assertIn('stored_at.not.is.null', filters['and'])
                return [entry]
            self.assertEqual(table, 'kdp_reference_sites')
            return []

        with patch('chat_sources.reader_rows', side_effect=reader):
            rows = find_chat_sources(Member(), {'company': 'all', 'terms': ['자기주식']})
        self.assertEqual([row['id'] for row in rows], ['own-note', ENTRY])
        self.assertTrue(all(row['links'][0]['url'] == '#intake/' + ENTRY for row in rows))
        self.assertTrue(all(row['kind'] == 'intake' for row in rows))

    def test_other_company_question_can_only_look_at_shared_rows(self):
        with patch('chat_sources.reader_rows', return_value=[]) as reader:
            self.assertEqual(find_chat_sources(Member(), {'company': 'hold', 'terms': ['기업지배구조']}), [])
        entry_query = next(call for call in reader.call_args_list if call.args[1] == 'kdp_intake_entries')
        self.assertEqual(entry_query.kwargs['company_id'], 'eq.all')
        self.assertFalse(any(call.args[1] == 'kdp_evidence_spans' for call in reader.call_args_list))

    def test_pdf_preview_path_only_for_a_stored_visible_pdf(self):
        rows = [
            {'id': ENTRY, 'title': '저장 PDF', 'company_id': 'ckd', 'source_url': None,
             'rights_basis': '업무 검토', 'kind': 'pdf', 'origin_format': 'document', 'stored_at': '2026-12-09'},
            {'id': OTHER, 'title': '미저장 PDF', 'company_id': 'all', 'source_url': None,
             'rights_basis': '업무 검토', 'kind': 'pdf', 'origin_format': 'document', 'stored_at': None},
        ]
        with patch('chat_sources.reader_rows', side_effect=[[], rows, []]):
            matches = find_chat_sources(Member(), {'company': 'all', 'terms': ['합병']})
        self.assertEqual(matches[0]['intakePdfUrl'], '/api/intake/' + ENTRY + '/pdf')
        self.assertIsNone(matches[1]['intakePdfUrl'])
