import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

from disclosure_chunks import Fragment, Group, Part, chunk_id, compare_cases, fixed_chunks, fragment_length, structure_chunks
from check_disclosure_chunks import html_cell_group, html_paragraph_group

try:
    from lxml import html
except ImportError:
    html = None


class DisclosureChunkTests(unittest.TestCase):
    @unittest.skipUnless(html, 'lxml is required to validate source coordinates')
    def test_correction_cell_chunks_keep_the_original_column_label_and_cell_xpath(self):
        root = html.fromstring('''<table id="change"><thead><tr><th>항목</th><th>정정 전</th><th>정정 후</th></tr></thead>
        <tbody><tr><td>5. 향후대책</td><td>항소 예정.</td><td>항소를 제기했습니다. 결정문을 송달받았습니다.</td></tr></tbody></table>''')
        spec = {'id': 'after', 'table': '//table[@id="change"]', 'headerRow': 0, 'cell': [1, 2]}
        group = html_cell_group(root, spec)
        chunks = list(structure_chunks([group], 35))
        self.assertEqual([part.text for part in group.context], ['5. 향후대책', '정정 후'])
        self.assertEqual(group.body[0].location['xpath'], '/html/body/table/tbody/tr/td[3]')
        self.assertEqual(group.body[0].location['column'], 2)
        self.assertEqual(len(chunks), 2)
        self.assertTrue(all(parts[:2] == tuple(p.whole() for p in group.context) for parts in chunks))
        with self.assertRaisesRegex(ValueError, 'invalid_html_cell_column'):
            html_cell_group(root, {**spec, 'cell': [1, 0]})

    @unittest.skipUnless(html, 'lxml is required to validate source coordinates')
    def test_paragraph_group_preserves_line_break_and_rejects_another_scope(self):
        root = html.fromstring('<main><h3>4. 주식의 총수 등</h3><p>나. 자기주식<br>해당사항 없습니다.</p><aside><p>다른 절</p></aside></main>')
        spec = {'id': 'note', 'before': ['//h3'], 'paragraphs': ['//main/p']}
        group = html_paragraph_group(root, spec)
        self.assertEqual(group.body[0].text, '나. 자기주식 해당사항 없습니다.')
        self.assertEqual(group.body[0].location['xpath'], '/html/body/main/p')
        with self.assertRaisesRegex(ValueError, 'html_context_outside_paragraph_scope'):
            html_paragraph_group(root, {**spec, 'paragraphs': ['//aside/p']})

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
