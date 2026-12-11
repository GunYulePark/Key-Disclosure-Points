import json
from datetime import date
from importlib.util import find_spec
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from collector import CollectionError
from scan_kind_review_candidates import result_page, save_candidates


class KindCandidateTests(unittest.TestCase):
    @unittest.skipUnless(find_spec("lxml"), "requires lxml for exact list-row parsing")
    def test_list_row_requires_issuer_code_and_the_receipt_publication_day(self):
        raw = """<section class="scrarea type-00"><table><tbody><tr>
        <td>1</td><td>2026-12-11 16:25</td>
        <td><a onclick="companysummary_open('18575')">종근당</a></td>
        <td><a onclick="openDisclsViewer('20261211000885','')">주주명부폐쇄기간 또는 기준일 설정</a></td>
        </tr></tbody></table></section>
        <section class="paging-group"><div class="info type-00">전체 <em>1</em>건</div></section>"""
        day = date(2026, 12, 11)
        count, rows = result_page(raw.encode(), "ckd", day, day)
        self.assertEqual(count, 1)
        self.assertEqual(rows[0]["kindReceipt"], "20261211000885")
        with self.assertRaisesRegex(CollectionError, "company_or_link_mismatch"):
            result_page(raw.replace("'18575'", "'00163'").encode(), "ckd", day, day)
        with self.assertRaisesRegex(CollectionError, "publication_mismatch"):
            result_page(raw.replace("20261211000885", "20261212000885").encode(), "ckd", day, day)

    def test_failed_candidate_collection_preserves_complete_results_and_other_data(self):
        complete = {"kind": "kind-review-candidates", "candidates": ["previous"], "failures": []}
        incomplete = {**complete, "candidates": [], "failures": [{"company": "ckd"}]}
        with TemporaryDirectory() as folder:
            path = Path(folder) / "snapshot.json"
            self.assertTrue(save_candidates(path, complete))
            self.assertFalse(save_candidates(path, incomplete))
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), complete)
            path.write_text('{"schemaVersion":1,"release":"existing"}', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "contains_other_data"):
                save_candidates(path, complete)
            self.assertEqual(json.loads(path.read_text(encoding="utf-8"))["release"], "existing")
