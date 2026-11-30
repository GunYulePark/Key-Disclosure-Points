import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import treasury_attachment_review as review

INITIAL = '20260814003547'
LATEST = '20261022000500'
INTERMEDIATE = '20261022000303'
HISTORY = [
    (INITIAL, '2026.08.14', ''),
    (LATEST, '2026.10.22', '[정정]'),
    (INTERMEDIATE, '2026.10.22', '[정정]'),
]
ATTACHMENT = (INITIAL, '11623928', '2026.10.22 [추가] 자기주식보고서')
SPEC = {
    'company': 'ckd', 'kind': 'half', 'periodEnd': '2026-06-30',
    'initialReceipt': INITIAL, 'heldAtPeriodEnd': True,
}


def page(selected, history, attachments, name='반기보고서'):
    family = ''.join(
        f'<option value="rcpNo={receipt}" {"selected" if selected == receipt else ""}>'
        f'{posted} {marker} {name}</option>'
        for receipt, posted, marker in history
    )
    menu = '<option value="null">첨부서류 선택</option>'
    if attachments is not None:
        menu += ''.join(
            f'<option value="rcpNo={receipt}&amp;dcmNo={document}">{label}</option>'
            for receipt, document, label in attachments
        )
        menu = f'<select id="att">{menu}</select>'
    else:
        menu = ''
    return (f'<title>종근당/{name}/2026.08.14</title>'
            f'<select id="family">{family}</select>{menu}').encode()


class TreasuryAttachmentReviewTests(unittest.TestCase):
    def test_cumulative_menu_separates_initial_omission_from_latest_reflection(self):
        pages = {
            review.report_url(number): page(number, HISTORY, [ATTACHMENT])
            for number in (INITIAL, LATEST)
        }
        result = review.review_case(SPEC, pages.__getitem__)
        self.assertEqual(result['initial']['state'], 'correction_candidate')
        self.assertIsNone(result['initial']['attachment'])
        self.assertEqual(result['latest']['receipt'], LATEST)
        self.assertEqual(result['latest']['state'], 'reflected')
        self.assertEqual(result['latest']['attachment']['url'], review.report_url(INITIAL, '11623928'))
        self.assertEqual([version['receipt'] for version in result['versions']], [INITIAL, INTERMEDIATE, LATEST])

    def test_only_the_treasury_report_satisfies_the_attachment_check(self):
        plan = (INITIAL, '11530000', '2026.08.14 자기주식보유처분계획서')
        result = review.review_case(SPEC, lambda _: page(INITIAL, HISTORY[:1], [plan]))
        self.assertEqual(result['latest']['state'], 'correction_candidate')

    def test_quarterly_exception_does_not_depend_on_holding_or_missing_menu(self):
        number = '20261116001990'
        spec = {**SPEC, 'kind': 'quarter', 'periodEnd': '2026-09-30', 'initialReceipt': number}
        raw = page(number, [(number, '2026.11.16', '')], None, name='분기보고서')
        result = review.review_case(spec, lambda _: raw)
        self.assertEqual(result['latest']['state'], 'quarter_exempt')

    def test_missing_half_year_attachment_menu_and_unknown_holdings_need_evidence(self):
        self.assertEqual(review.review_case(SPEC, lambda _: page(INITIAL, HISTORY[:1], None))
                         ['latest']['state'], 'needs_evidence')
        unknown = {**SPEC, 'heldAtPeriodEnd': None}
        self.assertEqual(review.review_case(unknown, lambda _: page(INITIAL, HISTORY[:1], []))
                         ['latest']['state'], 'needs_evidence')

    def test_same_day_correction_does_not_prove_original_omission(self):
        revised = '20260814005555'
        history = [HISTORY[0], (revised, '2026.08.14', '[정정]')]
        attached = [(INITIAL, '11623928', '2026.08.14 [추가] 자기주식보고서')]
        pages = {review.report_url(number): page(number, history, attached) for number in (INITIAL, revised)}
        result = review.review_case(SPEC, pages.__getitem__)
        self.assertEqual(result['initial']['state'], 'needs_evidence')
        self.assertEqual(result['latest']['state'], 'attached')

    def test_attachment_added_after_latest_receipt_does_not_trigger_omission(self):
        result = review.review_case(SPEC, lambda _: page(INITIAL, HISTORY[:1], [ATTACHMENT]))
        self.assertEqual(result['latest']['state'], 'needs_evidence')

    def test_uncertain_or_pre_rule_cases_do_not_trigger_a_correction(self):
        first_day = review.EFFECTIVE
        later = date(2026, 8, 14)
        duplicates = [{'postedOn': later.isoformat()}, {'postedOn': later.isoformat()}]
        self.assertEqual(review.assess('half', first_day, later, True, duplicates)[0], 'needs_evidence')
        self.assertEqual(review.assess('annual', date(2025, 12, 31), later, True, [])[0], 'needs_evidence')

    def test_disagreement_between_live_menus_halts_the_comparison(self):
        pages = {
            review.report_url(INITIAL): page(INITIAL, HISTORY, []),
            review.report_url(LATEST): page(LATEST, HISTORY, [ATTACHMENT]),
        }
        with self.assertRaisesRegex(ValueError, 'filing_history_changed_during_read'):
            review.review_case(SPEC, pages.__getitem__)

    def test_unrecognized_attachment_change_is_not_treated_as_omission(self):
        removed = (INITIAL, '11623928', '2026.10.22 [삭제] 자기주식보고서')
        with self.assertRaisesRegex(ValueError, 'unknown_treasury_attachment'):
            review.review_case(SPEC, lambda _: page(INITIAL, HISTORY[:1], [removed]))
