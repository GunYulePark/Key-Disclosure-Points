import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from verify_treasury_citations import compose_treasury


class TreasuryCitationTests(unittest.TestCase):
    def setUp(self):
        self.initial = '20260814000001'
        self.corrected = '20261022000002'
        self.alternate = '20261022000001'
        self.body = [{'receipt': self.initial, 'field': 'holdings-omission', 'type': 'body', 'value': '상세 기재 생략'},
                     *[{'receipt': self.corrected, 'field': field, 'type': 'body', 'value': value} for field, value in [
                         ('attachment-before-after', '미첨부 → 첨부로 기재'),
                         ('body-before-after', '주식의 총수 등 변경'),
                         ('exercise-window', '권리행사 가능기간 문구'),
                     ]]]
        self.original_menu = {'receipt': self.initial, 'field': 'original-attachment',
                              'type': 'attachment-menu', 'value': '최초 시점 미첨부'}
        self.corrected_menu = {'receipt': self.corrected, 'field': 'corrected-attachment',
                               'type': 'attachment-menu', 'value': '정정일 추가'}

    def answer(self, evidence):
        return compose_treasury(self.initial, self.corrected, evidence)

    def test_correction_table_does_not_substitute_for_the_attachment_menu(self):
        misplaced = {**self.corrected_menu, 'type': 'body'}
        answer = self.answer([*self.body, misplaced])
        self.assertEqual(answer['citedCount'], 4)
        unset = {item['field'] for item in answer['items'] if item['citation'] is None}
        self.assertEqual(unset, {'original-attachment', 'corrected-attachment'})
        self.assertIn('미첨부 → 첨부로 기재', [item['value'] for item in answer['items']])

    def test_same_day_menu_requires_the_requested_receipt(self):
        full = self.answer([*self.body, self.original_menu, self.corrected_menu])
        self.assertEqual(full['citedCount'], 6)
        alternate_menu = {**self.corrected_menu, 'receipt': self.alternate}
        partial = self.answer([*self.body, self.original_menu, alternate_menu])
        self.assertEqual(partial['citedCount'], 5)
        missing, = (item for item in partial['items'] if item['citation'] is None)
        self.assertEqual((missing['receipt'], missing['field'], missing['value']),
                         (self.corrected, 'corrected-attachment', None))
