from pathlib import Path
import sys
from unittest import TestCase
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import agm_application_review as agm


class AgmApplicationReviewTests(TestCase):
    def setUp(self):
        self.plan = {'company': 'hold', 'topic': 'cumulative-voting', 'as_of': '2026-12-22',
                     'filings': [{'type': 'governance', 'year': 2024}]}
        self.scope, = agm.scopes_for(self.plan)
        self.record = {'receipt': '20250602000401', 'published_on': '2025-06-02', 'url': 'https://kind.krx.co.kr/viewer'}
        self.body_url = 'https://kind.krx.co.kr/external/2025/06/02/000401/20250602002222/99667.htm'
        self.text = '당사는 정관 제19조 제2항에 의거하여 집중투표제는 채택하고 있지 않습니다.'

    def test_company_and_calendar_period_keep_title_families_separate(self):
        self.assertEqual(self.scope['start'].isoformat(), '2025-01-01')
        self.assertEqual(self.scope['end'].isoformat(), '2025-12-31')
        self.assertTrue(agm.title_matches(self.scope, '기업지배구조 보고서 공시(2024.12)'))
        self.assertFalse(agm.title_matches(self.scope, '기업지배구조 보고서 공시(2025.12)'))
        self.assertFalse(agm.title_matches(self.scope, '정기주주총회결과'))
        with self.assertRaises(ValueError):
            list(agm.scopes_for({**self.plan, 'company': 'outside'}))

    def test_exact_location_is_linked_and_duplicate_is_unverified(self):
        rendered = f'<html><body><table><tr><td><p>{self.text}</p></td></tr></table></body></html>'
        def read(url):
            return rendered.encode()
        with patch.object(agm, 'kind_body', return_value=[self.body_url]):
            proof = agm.filing_proof(self.scope, self.record, read)
            self.assertEqual(proof['state'], 'official')
            self.assertTrue(proof['xpath'].endswith('/td/p'))
            self.assertTrue(proof['url'].startswith(self.body_url + '#:~:text='))
            repeated = f'<html><body><p>{self.text}</p><p>{self.text}</p></body></html>'
            proof = agm.filing_proof(self.scope, self.record, lambda _: repeated.encode())
            self.assertEqual(proof, {'state': 'row_unverified'})

    def test_verified_active_row_avoids_official_lookup(self):
        batch = {'checked_on': '2026-12-20'}
        with patch.object(agm, 'central_candidates', return_value=[(self.record, {})]), patch.object(
                agm, 'central_filing_proof', return_value={'state': 'central'}):
            listing = Mock()
            result = agm.filing_result(None, batch, self.scope, listing, Mock())
        self.assertEqual(result['state'], 'central')
        listing.assert_not_called()

    def test_indistinguishable_filings_are_not_silently_chosen(self):
        with patch.object(agm, 'central_candidates', return_value=[]), patch.object(
                agm, 'kind_candidates', return_value=[self.record, {**self.record, 'receipt': '20250602000402'}]), patch.object(
                agm, 'filing_proof', return_value={'state': 'official'}):
            result = agm.filing_result(None, None, self.scope, Mock(), Mock())
        self.assertEqual(result['state'], 'ambiguous')
        self.assertNotIn('url', result)
