"""Distinguish verified DART filing links from unreviewed legal outcomes."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from legal_followup import DART, collect_followups, parse_family

CASES = json.loads((ROOT / "src/legal-cases.json").read_text(encoding="utf-8"))
CASE = CASES[0]
KB, HOLD = CASE["tracks"]
STAMP = "2026-12-01T08:00:00+09:00"


def family(track, *receipts):
    first, anchor = track["familyOriginal"], track["reviewedNotice"]
    options = []
    for receipt in (first, anchor, *receipts):
        date = f"{receipt[:4]}.{receipt[4:6]}.{receipt[6:8]}"
        selected = " selected" if receipt == anchor else ""
        revision = "[정정]" if receipt != first else ""
        options.append(
            f'<option value="rcpNo={receipt}"{selected}>{date} {revision} 주요사항보고서(영업정지)</option>'
        )
    return (
        f'<title>{track["company"]}/주요사항보고서(영업정지)/2026.09.30</title>'
        '<select id="family"><option value="null">본문 선택</option>'
        + "".join(options) + "</select>"
    )


def filing(receipt, title, company="kb", remarks=""):
    return {"receipt_no": receipt, "company_id": company, "title": title,
            "received_date": f"{receipt[:4]}-{receipt[4:6]}-{receipt[6:8]}", "remarks": remarks}


def collect(rows, pages, prior=None):
    sources = {f"filings-{t['companyId']}": {"status": "ok", "lastSuccessAt": STAMP} for t in CASE["tracks"]}
    return collect_followups(CASES, rows, sources, prior or {}, STAMP, lambda url: pages[url])[CASE["id"]]


class LegalFollowupTests(unittest.TestCase):
    def setUp(self):
        self.pages = {
            DART + KB["reviewedNotice"]: family(KB, "20261201000011"),
            DART + HOLD["reviewedNotice"]: family(HOLD),
        }

    def test_family_link_can_precede_the_listing_and_never_labels_a_verdict(self):
        result = collect([], self.pages)
        self.assertEqual(
            [(f["receipt_no"], f["kind"]) for f in result["candidates"]],
            [("20261201000011", "family_revision")],
        )
        self.assertNotIn("latestStage", result)
        self.assertEqual(result["sources"]["kb"]["familyStatus"], "ok")

    def test_new_periods_and_legal_candidates_are_kept_separate(self):
        rows = [
            filing("20261201000011", "[기재정정]주요사항보고서(영업정지)", remarks="정"),
            filing("20261201000010", "[기재정정]분기보고서 (2026.09)"),
            filing("20261201000009", "사업보고서 (2026.12)", "hold"),
            filing("20261201000008", "소송 등의 판결ㆍ결정", "hold"),
            filing("20261201000007", "투자판단관련주요경영사항 (의약품 품목허가 승인)"),
            filing("20261201000006", "[기재정정]분기보고서 (2026.03)"),
            filing("20261201000005", "주요사항보고서(영업정지)", remarks="철"),
            filing("20261201000004", "소송 등의 판결ㆍ결정", "ckd"),
            filing("20260930000336", "[기재정정]주요사항보고서(영업정지)"),
        ]
        self.assertEqual(
            [(f["receipt_no"], f["kind"]) for f in collect(rows, self.pages)["candidates"]],
            [("20261201000011", "family_revision"), ("20261201000010", "period_report"),
             ("20261201000009", "period_report"), ("20261201000008", "legal_notice")],
        )

    def test_failed_or_shrunken_history_keeps_last_confirmed_link(self):
        last = collect([], self.pages)
        for html in (family(KB), "<html>temporary error</html>"):
            self.pages[DART + KB["reviewedNotice"]] = html
            result = collect([], self.pages, {CASE["id"]: last})
            self.assertEqual(result["candidates"], last["candidates"])
            self.assertEqual(result["sources"]["kb"]["familyStatus"], "unavailable")
            self.assertEqual(result["sources"]["kb"]["familyCheckedAt"], STAMP)

    def test_same_title_from_different_family_is_not_confirmed(self):
        forged = family(KB).replace(KB["familyOriginal"], "20250612000000")
        with self.assertRaises(ValueError):
            parse_family(forged, KB)
        self.pages[DART + KB["reviewedNotice"]] = forged
        results = collect([filing("20261201000001", "주요사항보고서(영업정지)")], self.pages)
        self.assertEqual(results["candidates"][0]["kind"], "legal_notice")

    def test_timeline_points_to_reviewed_evidence(self):
        snapshot = json.loads((ROOT / "src/snapshot.json").read_text(encoding="utf-8"))
        additional = json.loads((ROOT / "src/additional-findings.json").read_text(encoding="utf-8"))
        findings = {f["id"]: f for f in snapshot["findings"] + snapshot["historicalFindings"] + additional}
        for case in CASES:
            dates = [event["date"] for event in case["events"]]
            self.assertEqual(dates, sorted(set(dates)))
            self.assertEqual(dates[-1], case["lastReviewedOn"])
            for event in case["events"]:
                for item in event["sources"]:
                    self.assertIn(item["receipt"], {e["receipt_no"] for e in findings[item["findingId"]]["evidence"]})
