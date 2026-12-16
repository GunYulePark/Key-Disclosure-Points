import json
from datetime import date
from importlib.util import find_spec
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from collector import CollectionError
from public_filing_candidates import category
from scan_dart_review_candidates import scan as scan_dart
from scan_kind_review_candidates import HOST, KindRedirect, result_page, save_candidates


class KindCandidateTests(unittest.TestCase):
    def test_periodic_consolidated_notice_keeps_periodic_or_correction_category(self):
        self.assertEqual(category('[연결포함]사업보고서(일반법인)(2024.12)'), 'periodic')
        self.assertEqual(category('[정정][연결포함]사업보고서(일반법인)(2024.12)'), 'correction')

    def test_recognizes_the_exchange_notice_without_following_that_redirect(self):
        redirect = KindRedirect(HOST)
        arguments = (None, None, 302, "", {})
        with self.assertRaisesRegex(CollectionError, "kind_service_notice"):
            redirect.redirect_request(*arguments, "https://upgrade-notice.krx.co.kr/failover/index.html")
        with self.assertRaisesRegex(CollectionError, "official_url_rejected"):
            redirect.redirect_request(*arguments, "https://upgrade-notice.krx.co.kr/another-path")
        with self.assertRaisesRegex(CollectionError, "official_url_rejected"):
            redirect.redirect_request(*arguments, "https://upgrade-notice.krx.co.kr.example/failover/index.html")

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

    @unittest.skipUnless(find_spec("lxml"), "requires lxml for exact list-row parsing")
    def test_archived_annual_report_uses_the_verified_publication_day_and_minute(self):
        raw = """<section class="scrarea type-00"><table><tbody><tr>
        <td>1</td><td>2023-03-14 07:30</td>
        <td><a onclick="companysummary_open('21439')">경보제약</a></td>
        <td><a onclick="openDisclsViewer('20230313001432','')">사업보고서(일반법인)(2022.12)</a></td>
        </tr></tbody></table></section>
        <section class="paging-group"><div class="info type-00">전체 <em>1</em>건</div></section>"""
        day = date(2023, 3, 14)
        _, rows = result_page(raw.encode(), "kb", day, day)
        self.assertEqual((rows[0]["publishedOn"], rows[0]["publishedAt"]), ("2023-03-14", "07:30"))
        for alteration in (raw.replace("07:30", "07:29"), raw.replace("20230313001432", "20230313001433")):
            with self.assertRaisesRegex(CollectionError, "publication_mismatch"):
                result_page(alteration.encode(), "kb", day, day)

        def collect(company, start, through):
            return [{"receipt_no": "20230313000946", "received_date": "2023-03-14", "title": "사업보고서 (2022.12)"}], {
                "total": 1, "response_hashes": ["d" * 64]}

        dart = scan_dart(day, day, ("kb",), collect)
        self.assertFalse(dart["failures"])
        self.assertEqual(dart["candidates"][0]["publishedOn"], "2023-03-14")
        different_issuer = scan_dart(day, day, ("hold",), collect)
        self.assertEqual(different_issuer["failures"][0]["error"], "filing_receipt_day_mismatch")

    def test_failed_candidate_collection_preserves_complete_results_and_other_data(self):
        complete = {"kind": "kind-review-candidates", "start": "2026-12-09", "through": "2026-12-12",
                    "checkedAt": "2026-12-12T08:00:00+09:00", "candidates": ["previous"],
                    "stats": [{"company": "ckd"}, {"company": "hold"}], "failures": []}
        incomplete = {**complete, "start": "2026-12-06", "checkedAt": "2026-12-12T09:00:00+09:00",
                      "candidates": [], "stats": [{"company": "hold"}],
                      "failures": [{"company": "ckd", "error": "kind_service_notice"}]}
        failure = {key: incomplete[key] for key in ("start", "through", "checkedAt")}
        failure["companies"] = ["ckd"]
        failure["serviceNoticeCompanies"] = ["ckd"]
        with TemporaryDirectory() as folder:
            path = Path(folder) / "snapshot.json"
            self.assertTrue(save_candidates(path, complete))
            self.assertFalse(save_candidates(path, incomplete))
            retained = {**complete, "refreshFailure": failure, "companySnapshots": {
                "hold": {**{key: failure[key] for key in ("start", "through", "checkedAt")},
                         "stats": {"company": "hold"}, "candidates": []}}}
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), retained)
            for probe in ({**incomplete, "start": "2026-10-22", "through": "2026-10-22"},
                          {**incomplete, "stats": []}, {**incomplete, "start": "2026-12-12"},
                          {**incomplete, "checkedAt": "2026-12-12T08:50:00+09:00"}):
                self.assertFalse(save_candidates(path, probe))
                self.assertEqual(json.loads(path.read_text(encoding="utf-8")), retained)
            recovered = {**complete, "checkedAt": "2026-12-12T09:15:00+09:00", "candidates": []}
            self.assertTrue(save_candidates(path, recovered))
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), recovered)
            path.write_text('{"schemaVersion":1,"release":"existing"}', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "contains_other_data"):
                save_candidates(path, complete)
            self.assertEqual(json.loads(path.read_text(encoding="utf-8"))["release"], "existing")

    def test_incomplete_first_collection_does_not_claim_a_previous_checked_range(self):
        partial = {"kind": "kind-review-candidates", "start": "2026-12-12", "through": "2026-12-12",
                   "checkedAt": "2026-12-12T09:00:00+09:00", "candidates": [], "stats": [],
                   "failures": [{"company": "kb", "error": "kind_source_unavailable"}]}
        with TemporaryDirectory() as folder:
            path = Path(folder) / "snapshot.json"
            self.assertTrue(save_candidates(path, partial))
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), partial)

    def test_partial_runs_keep_the_last_success_for_each_company(self):
        baseline = {"kind": "kind-review-candidates", "start": "2026-12-04", "through": "2026-12-10",
                    "checkedAt": "2026-12-10T19:00:00+09:00", "candidates": [], "failures": [],
                    "stats": [{"company": company} for company in ("ckd", "hold", "kb")]}
        new_row = {"company": "ckd", "kindReceipt": "20261211001260", "publishedOn": "2026-12-11",
                   "publishedAt": "17:24", "title": "기타 경영사항(자율공시)", "category": "notice"}
        first_partial = {**baseline, "start": "2026-12-05", "through": "2026-12-11", "checkedAt": "2026-12-11T18:15:00+09:00",
                         "stats": [{"company": "ckd"}, {"company": "kb"}], "candidates": [new_row],
                         "failures": [{"company": "hold", "error": "kind_source_unavailable"}]}
        second_partial = {**first_partial, "start": "2026-12-06", "through": "2026-12-12", "checkedAt": "2026-12-12T10:00:00+09:00",
                          "stats": [{"company": "hold"}, {"company": "kb"}], "candidates": [],
                          "failures": [{"company": "ckd", "error": "kind_source_unavailable"}]}
        with TemporaryDirectory() as folder:
            path = Path(folder) / "snapshot.json"
            self.assertTrue(save_candidates(path, baseline))
            self.assertFalse(save_candidates(path, first_partial))
            self.assertFalse(save_candidates(path, second_partial))
            stored = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual({key: stored[key] for key in baseline}, baseline)
            self.assertEqual(stored["refreshFailure"]["companies"], ["ckd"])
            self.assertEqual(stored["companySnapshots"]["ckd"]["through"], "2026-12-11")
            self.assertEqual(stored["companySnapshots"]["ckd"]["candidates"], [new_row])
            self.assertEqual(stored["companySnapshots"]["hold"]["through"], "2026-12-12")
            self.assertEqual(stored["companySnapshots"]["hold"]["candidates"], [])
            self.assertFalse(save_candidates(path, {**first_partial, "checkedAt": "2026-12-12T10:10:00+09:00"}))
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), stored)

            recovered = {**second_partial,"stats":baseline["stats"],"failures":[],"candidates":[new_row]}
            self.assertTrue(save_candidates(path, recovered))
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), recovered)

    def test_successful_historical_or_company_probe_cannot_replace_recent_company_lists(self):
        current = {"start": "2026-12-07", "through": "2026-12-13", "checkedAt": "2026-12-13T11:00:00+09:00",
                   "stats": [{"company": "ckd"}, {"company": "hold"}, {"company": "kb"}], "failures": [],
                   "candidates": ["latest_filing"]}
        for source in ("dart", "kind"):
            with self.subTest(source=source), TemporaryDirectory() as folder:
                path = Path(folder) / "snapshot.json"
                initial = {**current, "kind": f"{source}-review-candidates"}
                self.assertTrue(save_candidates(path, initial))
                original = path.read_bytes()
                attempt = {**initial, "checkedAt": "2026-12-14T08:00:00+09:00", "candidates": []}
                probes = ({**attempt, "start": "2026-12-04", "through": "2026-12-10"},
                          {**attempt, "start": "2026-12-13"}, {**attempt, "stats": [{"company": "ckd"}]},
                          {**attempt, "through": "2026-12-14", "checkedAt": "2026-12-13T10:00:00+09:00"})
                for probe in probes:
                    self.assertFalse(save_candidates(path, probe))
                    self.assertEqual(path.read_bytes(), original)
                next_day = {**attempt, "start": "2026-12-08", "through": "2026-12-14", "candidates": ["next_filing"]}
                self.assertTrue(save_candidates(path, next_day))
                self.assertEqual(json.loads(path.read_text(encoding="utf-8")), next_day)

    def test_narrower_collection_cannot_discard_companies_added_by_partial_collection(self):
        first = {"kind": "kind-review-candidates", "start": "2026-12-05", "through": "2026-12-11",
                 "checkedAt": "2026-12-11T17:00:00+09:00", "candidates": [],
                 "stats": [{"company": "ckd"}], "failures": []}
        partial = {**first, "checkedAt": "2026-12-11T18:00:00+09:00", "stats": [{"company": "ckd"}, {"company": "hold"}],
                   "failures": [{"company": "kb", "error": "kind_source_unavailable"}]}
        narrower = {**first, "checkedAt": "2026-12-11T19:00:00+09:00"}
        with TemporaryDirectory() as folder:
            path = Path(folder) / "snapshot.json"
            self.assertTrue(save_candidates(path, first))
            self.assertFalse(save_candidates(path, partial))
            saved = path.read_bytes()
            self.assertFalse(save_candidates(path, narrower))
            self.assertEqual(path.read_bytes(), saved)

    def test_dart_list_keeps_receipt_days_and_independent_company_failures(self):
        day = date(2026, 12, 11)
        def collect(company, start, through):
            if company == "hold":
                return [], {"total": 0, "response_hashes": ["c" * 64]}
            candidates = [{"receipt_no": "20261211801260", "received_date": "2026-12-11", "title": "기타경영사항(자율공시)"},
                          {"receipt_no": "20261211801261", "received_date": "2026-12-11", "title": "대량보유보고서"}]
            if company == "kb":
                candidates[0]["receipt_no"] = "20261212801260"
            return candidates, {"total": 2, "response_hashes": ["d" * 64]}
        result = scan_dart(day, day, ("ckd", "hold", "kb"), collect)
        self.assertEqual(result["kind"], "dart-review-candidates")
        self.assertEqual([row["company"] for row in result["stats"]], ["ckd", "hold"])
        self.assertEqual(result["failures"], [{"company": "kb", "error": "filing_receipt_day_mismatch"}])
        self.assertEqual(result["candidates"], [{"company": "ckd", "dartReceipt": "20261211801260", "publishedOn": "2026-12-11",
                                                "title": "기타경영사항(자율공시)", "category": "notice"}])
