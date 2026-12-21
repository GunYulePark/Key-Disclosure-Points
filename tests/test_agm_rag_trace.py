from pathlib import Path
import sys
from unittest import TestCase
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

import agm_rag_trace as agm
from test_central_intake import FixtureClient


class IntakeClient(FixtureClient):
    def check_workspace(self):
        return {'member_role': self.role, 'intake_company_id': None}

    def request(self, path, method='GET', body=None, content_type=None):
        result = super().request(path, method, body, content_type)
        if self.row:
            self.row.setdefault('created_at', '2026-12-21')
        return result


class AgmRagTraceTests(TestCase):
    def setUp(self):
        self.client = IntakeClient()
        self.client.role = 'editor'
        self.task = {'question': '집중투표 관련 종근당 이전 공시', 'as_of': '2026-09-10'}
        target = next(row for row in agm.targets_for('cumulative-voting') if row['key'] == 'prior')
        self.proof = {'title': '종근당 기업지배구조보고서', 'excerpt': target['anchor'],
                      'url': target['filing']['url'] + agm.text_fragment({'anchor': [target['anchor']]}),
                      'xpath': target['xpath'], 'sha256': target['filing']['sha256'],
                      'version_id': 'filing:' + target['filing']['receipt']}
        self.batch = patch.object(agm, 'active_batch', return_value={'batch_id': 'a' * 64, 'checked_on': '2026-12-20'})
        self.addCleanup(self.batch.stop)
        self.batch.start()

    def test_verified_gap_is_intake_only_until_actual_central_match(self):
        def central(client, batch, target, as_of):
            if target['key'] != 'prior':
                return {'passage_id': target['key']}

        with patch.object(agm, 'from_central', side_effect=central), patch.object(
                agm, 'verify_original', return_value=self.proof) as official:
            result = agm.trace(self.client, self.task)
            self.assertEqual(sum(bool(row['central']) for row in result['rows']), 5)
            self.assertEqual(official.call_count, 1)
            self.assertEqual(result['rows'][3]['db_state'], 'not_indexed')
            self.assertIsNone(self.client.row)
            first, = agm.trace(self.client, dict(self.task, queue='prior'))['rows']
            second, = agm.trace(self.client, dict(self.task, queue='prior'))['rows']
            self.assertEqual(first['db_state'], 'queued')
            self.assertEqual(first['intake'], second['intake'])
            self.assertEqual(self.client.row['body_text'], self.proof['url'])
            self.assertIn(self.proof['sha256'], next(iter(self.client.notes.values()))['points'])
            self.assertNotIn(self.task['question'], str(self.client.notes))
        with patch.object(agm, 'from_central', return_value={'passage_id': 'registered'}), patch.object(
                agm, 'verify_original') as official:
            row, = agm.trace(self.client, dict(self.task, queue='prior'))['rows']
            self.assertEqual(row['db_state'], 'searchable')
            official.assert_not_called()

    def test_viewer_cannot_queue_or_read_filing_before_publication(self):
        self.client.role = 'viewer'
        with patch.object(agm, 'from_central', return_value=None), patch.object(
                agm, 'verify_original', return_value=self.proof) as official:
            row, = agm.trace(self.client, dict(self.task, queue='prior'))['rows']
            self.assertEqual(row['db_state'], 'not_indexed')
            self.assertFalse(row['can_queue'])
            self.assertIsNone(self.client.row)
            row, = agm.trace(self.client, dict(self.task, queue='prior', as_of='2026-05-31'))['rows']
            self.assertEqual(row['official_state'], 'not_yet_public')
            self.assertEqual(row['db_state'], 'unverified')
            self.assertEqual(official.call_count, 1)

    def test_question_with_conflicting_dates_or_topics_does_not_read_sources(self):
        with self.assertRaisesRegex(ValueError, 'invalid_rag_query'):
            agm.trace(self.client, dict(self.task, question='2026년 5월 31일 기준 집중투표'))
        result = agm.trace(self.client, {'question': '전자주총과 집중투표', 'as_of': '2026-09-10'})
        self.assertEqual(result['state'], 'scope_required')
