"""Keep issue explanations tied to the evidence they summarize."""
import json
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


class FindingContextTests(unittest.TestCase):
    def test_all_findings_have_one_observation_per_source(self):
        snapshot = load("src/snapshot.json")
        earlier = load("src/additional-findings.json")
        findings = snapshot["findings"] + snapshot["historicalFindings"] + earlier
        context = load("src/finding-context.json")
        ids = {finding["id"] for finding in findings}
        self.assertEqual(len(ids), len(findings))
        self.assertEqual(set(context), ids)
        for finding in findings:
            with self.subTest(id=finding["id"]):
                detail = context[finding["id"]]
                self.assertTrue(detail["criterion"].strip())
                expected = [f'{e.get("source_key", e["receipt_no"])} · {e["excerpt"][:40]}' for e in finding["evidence"]]
                self.assertEqual(len(set(expected)), len(expected))
                self.assertCountEqual([e["source"] for e in detail["observations"]], expected)
                self.assertTrue(all(e["value"].strip() for e in detail["observations"]))
                self.assertTrue(set(detail.get("related", [])) <= ids - {finding["id"]})

    def test_new_historical_cases_have_dart_provenance_and_are_not_candidates(self):
        cases = load("src/additional-findings.json")
        self.assertLess(min(finding["date"] for finding in cases), "2026-01-01")
        for finding in cases:
            with self.subTest(id=finding["id"]):
                self.assertFalse(finding["candidate"])
                self.assertFalse(finding["mandatory_edit_confirmed"])
                for evidence in finding["evidence"]:
                    url = urlsplit(evidence["url"])
                    self.assertEqual((url.scheme, url.hostname), ("https", "dart.fss.or.kr"))
                    self.assertEqual(parse_qs(url.query)["rcpNo"], [evidence["receipt_no"]])
                    self.assertRegex(evidence["sha256"], r"^[0-9a-f]{64}$")
