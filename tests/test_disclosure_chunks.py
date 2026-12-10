import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

from disclosure_chunks import Fragment, Group, Part, chunk_id, compare_cases, fixed_chunks, fragment_length, structure_chunks


class DisclosureChunkTests(unittest.TestCase):
    def test_fixed_windows_map_cross_block_slices_with_overlap(self):
        first = Part('first', 'abcdefgh', {'kind': 'html'})
        second = Part('second', 'ijklmnop', {'kind': 'html'})
        chunks = list(fixed_chunks([first, second], 8, 2))
        self.assertEqual(chunks[1], (Fragment('first', 6, 8), Fragment('second', 0, 5)))
        self.assertEqual(chunks[2], (Fragment('second', 3, 8),))
        self.assertTrue(all(0 < fragment_length(c) <= 8 for c in chunks))

    def test_table_parts_keep_whole_rows_and_repeat_header(self):
        head = Part('head', 'unit, period', {'kind': 'html-row'})
        a = Part('assets', 'assets | 100', {'kind': 'html-row'})
        b = Part('other', 'other | 300', {'kind': 'html-row'})
        chunks = list(structure_chunks([Group((head,), (a, b))], 26))
        self.assertEqual(chunks, [(head.whole(), a.whole()), (head.whole(), b.whole())])
        with self.assertRaisesRegex(ValueError, 'table_row_exceeds_chunk_budget'):
            list(structure_chunks([Group((head,), (a,))], 20))

    def test_position_aware_checks_require_right_row_and_follow_explicit_link(self):
        target = Part('target', '기준 금액 100', {'kind': 'pdf-row'})
        decoy = Part('decoy', target.text, {'kind': 'pdf-row'})
        footnote = Part('note', '각주 원문', {'kind': 'pdf'})
        parts = {part.id: part for part in (target, decoy, footnote)}
        checks = [{'id': 'case', 'target': [{'part': 'target', 'text': '기준금액 100'}], 'linked': ['note']}]
        self.assertFalse(compare_cases(parts, [(decoy.whole(),)], checks)[0]['targetIntact'])
        chunks = [(target.whole(),), (footnote.whole(),)]
        self.assertFalse(compare_cases(parts, chunks, checks)[0]['contextWithLinks'])
        result = compare_cases(parts, chunks, checks, {'target': ['note']})[0]
        self.assertTrue(result['contextWithLinks'])
        self.assertFalse(result['contextInChunk'])
        self.assertFalse(compare_cases(parts, chunks[:1], checks, {'target': ['note']})[0]['contextWithLinks'])

    def test_chunk_identity_changes_with_method_and_source_version(self):
        spans = (Fragment('row', 0, 4),)
        original = chunk_id('source', 'sha1', 'fixed-v1', spans)
        self.assertEqual(original, chunk_id('source', 'sha1', 'fixed-v1', spans))
        self.assertNotEqual(original, chunk_id('source', 'sha2', 'fixed-v1', spans))
        self.assertNotEqual(original, chunk_id('source', 'sha1', 'structure-v1', spans))
