from datetime import date
from hashlib import sha256
from importlib.util import find_spec
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from collector import CollectionError, parse_filings
from disclosure_revision_review import (
    archived_viewer, find_separate_note, investment_rows, note_signal, read_revision_statement, read_revision_table, scan, suspension_rows,
)
from inquiry_followup import followup_report
from publish_revision_review import restore_known_receipts, restore_manifest, reusable_snapshot, revision_requests


@unittest.skipUnless(find_spec("lxml"), "requires lxml for HTML position verification")
class RevisionEvidenceTests(unittest.TestCase):
    def test_inquiry_followup_requires_links_to_exact_request_and_both_reply_receipts(self):
        inquiry, initial, correction, receipt = ("20240101000001", "20240102000001", "20240102000002", "20240103000001")
        html = """<body><table>
        <tr><td>1. 사고발생내용</td><td>공소 제기 사실 확인</td></tr>
        <tr><td>2. 횡령 등 금액</td><td>혐의발생금액(원)</td><td>1,000</td></tr>
        <tr><td>6. 기타 투자판단과 관련한 중요사항</td><td>공소장에 기재된 금액으로 추후 법원의 판결에 의해 변동될 수 있습니다.
        본 공시는 2024년 1월 1일 한국거래소의 조회공시 요구(사건 조회)에 대한 확정 내용입니다.</td></tr>
        <tr><td>※ 관련공시</td><td>
        <a href="/dsaf001/main.do?rcpNo=20240101000001">거래소 조회 요구</a>
        <a href="/dsaf001/main.do?rcpNo=20240102000001">1월 2일 최초 답변</a>
        <a href="/dsaf001/main.do?rcpNo=20240102000002">1월 2일 정정 답변</a>
        </td></tr></table></body>"""
        with TemporaryDirectory() as temporary:
            cache = Path(temporary)
            def verify(raw):
                digest = sha256(raw).hexdigest()
                (cache / (digest + ".html")).write_bytes(raw)
                spec = {"company":"kb", "receipt":receipt, "document":"123", "sha256":digest}
                return followup_report(spec,inquiry,correction,initial,"kb",None,cache)

            confirmed = verify(html.encode())
            self.assertEqual((confirmed["amountWon"],confirmed["publishedOn"]), (1000,"2024-01-03"))
            with self.assertRaisesRegex(ValueError,"inquiry_followup_relation_unverified"):
                verify(html.replace(correction,"20240102000003").encode())

    def test_note_heading_can_exist_before_the_required_content(self):
        node = dict(rcpNo="20261116000001", dcmNo="1", eleId="7", offset="310", length="50",
                    dtd="dart4.xsd", text="11. 종속기업 및 관계기업투자")
        first = "<body><p>11. 종속기업 및 관계기업투자</p><table><tr><td>&nbsp;</td></tr></table></body>".encode()
        current = "<body><p>11. 종속기업 및 관계기업투자</p><p>(1) 종속기업 내역</p><table><tr><td>회사</td><td>장부금액</td></tr></table></body>".encode()
        self.assertFalse(note_signal(node, lambda _: first)["hasBody"])
        self.assertEqual(note_signal(node, lambda _: current)["tableRows"], 1)

    def test_same_heading_inside_consolidated_notes_cannot_supply_separate_notes(self):
        section = {"text": "5. 재무제표 주석", "offset": "250", "length": "200", "dcmNo": "1"}
        outside = {"text": "11. 종속기업 및 관계기업투자", "offset": "100", "length": "50", "dcmNo": "1"}
        inside = {**outside, "offset": "310"}
        self.assertEqual(find_separate_note([outside, section, inside], "11", "종속기업투자"), inside)
        self.assertIsNone(find_separate_note([outside, section], "11", "종속기업투자"))

    def test_the_date_and_original_report_need_their_own_roles_in_the_correction(self):
        raw = """<body><p>정 정 신 고 (보고)</p><table><tr><td>2026년 11월 20일</td></tr></table>
        <table><tr><td>1. 정정대상 공시서류 :</td><td>분기보고서</td></tr></table>
        <table><tr><td>2. 정정대상 공시서류의 최초제출일 :</td><td>2026년 11월 16일</td></tr></table>
        <table><tr><th>항 목</th><th>정정요구ㆍ명령관련 여부</th><th>정정사유</th><th>정 정 전</th><th>정 정 후</th></tr>
        <tr><td>주석 이름</td><td>부</td><td>내용 누락</td><td>내용 미기재</td><td>내용 기재</td></tr></table></body>""".encode()
        sections = read_revision_table(raw, "https://dart.fss.or.kr/report/viewer.do?rcpNo=20261120000001",
                                       "분기보고서", date(2026, 11, 16), date(2026, 11, 20))
        self.assertEqual(sections[0]["after"], "내용 기재")
        with self.assertRaisesRegex(ValueError, "correction_original_mismatch"):
            read_revision_table(raw, "https://dart.fss.or.kr/report/viewer.do?rcpNo=20261120000001",
                                "분기보고서", date(2026, 11, 15), date(2026, 11, 20))

    def test_legacy_correction_preserves_nested_cells_and_the_reported_date_notation(self):
        raw = """<body><p>정 정 신 고 (보고)</p><table><tr><td>2023년 03월 16일</td></tr></table>
        <p>1. 정정대상 공시서류 : 사업보고서</p><p>2. 정정대상 공시서류의 최초제출일 : 2023년 03년 14일</p>
        <table><tr><th>항목</th><th>정정사유</th><th>정정전</th><th>정정후</th></tr>
          <tr><td>보수총액</td><td>단순오기</td><td><table><tr><td>1,291</td></tr></table></td>
            <td><table><tr><td>1,719</td></tr></table></td></tr></table></body>""".encode()
        url = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20230316000001"
        changes, notation = read_revision_statement(raw, url, "사업보고서", date(2023, 3, 14), date(2023, 3, 16))
        self.assertEqual([(row["before"], row["after"]) for row in changes], [("1,291", "1,719")])
        self.assertEqual(notation["reported"], "2023년 03년 14일")
        with self.assertRaisesRegex(ValueError, "correction_original_mismatch"):
            read_revision_statement(raw, url, "사업보고서", date(2023, 2, 14), date(2023, 3, 16))

    def test_suspension_body_excludes_the_text_repeated_in_the_correction_table(self):
        raw = """<body><table><tr><td>5. 향후대책</td><td>진행</td><td>전</td><td>후</td></tr></table>
        <table><tr><td>5. 향후대책</td><td>후</td></tr><tr><td>6. 영업정지영향</td><td>영향</td></tr></table></body>""".encode()
        rows = suspension_rows(("https://dart.fss.or.kr/report/viewer.do?rcpNo=20260930000001", raw))
        self.assertEqual(rows["5.향후대책"][0], "후")
        self.assertIn("table[2]", rows["5.향후대책"][1]["xpath"])
        self.assertIn(",-%ED%9B%84", rows["5.향후대책"][1]["url"])
        self.assertEqual(rows["6.영업정지영향"][0], "영향")
        self.assertIn("table[2]", rows["6.영업정지영향"][1]["xpath"])

    def test_legacy_investment_body_comes_from_its_subject_table_and_verified_subsidiary(self):
        body = """<body><table><tr><td>투자금액(원)</td><td>1,000</td></tr></table>
          <table><tr><td>자회사인</td><td>(주)경보제약</td><td>의 주요경영사항신고</td></tr></table>
          <table id="XFormD1_Form0_Table0"><tr><td>- 투자대상</td><td>ADC공장 신설</td></tr>
          <tr><td>2. 투자내역</td><td>투자금액(원)</td><td>2,000</td></tr></table></body>"""
        url = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20260202800001"
        target, result = investment_rows((url, body.encode()), "subsidiary")
        self.assertEqual(target, "ADC공장 신설")
        self.assertEqual(result["투자금액(원)"][0], "2,000")
        self.assertIn("table[3]", result["투자금액(원)"][1]["xpath"])
        with self.assertRaisesRegex(ValueError, "investment_wrong_subsidiary"):
            investment_rows((url, body.replace("경보제약", "종근당").encode()), "subsidiary")


class SnapshotRetentionTests(unittest.TestCase):
    def test_only_official_viewer_responses_are_archived_under_their_digest(self):
        raw = b"official viewer body"
        viewer = "https://dart.fss.or.kr/report/viewer.do?rcpNo=20261116000002"
        start = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261116000002"
        with TemporaryDirectory() as temporary:
            cache = Path(temporary)
            requests = []

            def request(url):
                requests.append(url)
                return raw if url == viewer else b"report overview"

            read = archived_viewer(request, cache)
            self.assertEqual(read(start), b"report overview")
            self.assertEqual(list(cache.iterdir()), [])
            self.assertEqual(read(viewer), raw)
            path = cache / (sha256(raw).hexdigest() + ".html")
            self.assertEqual(path.read_bytes(), raw)
            path.write_bytes(b"incomplete copy")
            self.assertEqual(read(viewer), raw)
            self.assertEqual(path.read_bytes(), raw)
            self.assertEqual(requests, [start, viewer])

    def test_revision_collection_retries_unavailable_sources_and_paces_successive_requests(self):
        url = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261116000002"
        with patch("publish_revision_review.fetch",
                   side_effect=[CollectionError("official_source_unavailable"), b"viewer", b"overview"]) as fetch, \
                patch("publish_revision_review.monotonic", return_value=5), patch("publish_revision_review.sleep") as wait:
            request = revision_requests()
            self.assertEqual(request(url), b"viewer")
            self.assertEqual(request(url), b"overview")
        self.assertEqual(fetch.call_count, 3)
        fetch.assert_called_with(url, allowed={"dart.fss.or.kr"})
        self.assertEqual(wait.call_args_list[0].args, (3,))
        self.assertAlmostEqual(wait.call_args_list[1].args[0], 0.4)

    def test_revision_collection_stops_retrying_rejected_and_persistently_unavailable_sources(self):
        for code, attempts in (("official_url_rejected", 1), ("official_source_unavailable", 3)):
            with self.subTest(code=code), patch("publish_revision_review.fetch", side_effect=CollectionError(code)) as fetch, \
                    patch("publish_revision_review.sleep"):
                with self.assertRaisesRegex(CollectionError, code):
                    revision_requests()("https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261116000002")
                self.assertEqual(fetch.call_count, attempts)

    def test_restore_requires_the_pinned_receipts_and_original_row_digests(self):
        manifest = restore_manifest()
        one = {"receipt": "20261116002243", "fingerprint": "0" * 64, "firstSeenAt": "old",
               "evidence": {"changes": [{"table": {"sha256": sha256(b"original row").hexdigest()}}]}}
        pinned = {**manifest, "receipts": [one]}
        snapshot = {**manifest, "failures": [], "items": [one]}
        with TemporaryDirectory() as temporary:
            cache = Path(temporary)
            raw = cache / (one["evidence"]["changes"][0]["table"]["sha256"] + ".html")
            raw.write_bytes(b"original row")
            self.assertFalse(reusable_snapshot(snapshot, cache, manifest))
            self.assertTrue(reusable_snapshot(snapshot, cache, pinned))
            raw.write_bytes(b"truncated")
            self.assertFalse(reusable_snapshot(snapshot, cache, pinned))

    def test_restore_rejects_changed_receipt_evidence_instead_of_promoting_it(self):
        manifest = restore_manifest()
        spec = manifest["receipts"][0]
        pinned = {**manifest, "receipts": [spec]}
        official = {"receipt": spec["receipt"], "fingerprint": spec["fingerprint"]}
        with patch("publish_revision_review.enrich_candidate", return_value=official) as enrich:
            restored = restore_known_receipts(pinned, {}, manifest["lastCompleteAt"], None)
            self.assertEqual(restored["items"][0]["firstSeenAt"], manifest["lastCompleteAt"])
            self.assertEqual(enrich.call_args.args[0]["receipt_no"], spec["receipt"])
        with patch("publish_revision_review.enrich_candidate", return_value={**official, "fingerprint": "0" * 64}):
            with self.assertRaisesRegex(ValueError, "revision_restore_evidence_changed"):
                restore_known_receipts(pinned, {}, manifest["lastCompleteAt"], None)

    def test_dart_empty_table_is_a_successful_zero_result_and_not_a_failed_page(self):
        table = """<table><caption>공시서류검색 목록</caption><tbody id="tbody"><tr>
          <td class="no_data end" colspan="6" align="center">조회 결과가 없습니다.</td>
        </tr></tbody></table>"""
        self.assertEqual(parse_filings(table, "ckd", "00992871", "2026-11-01", "2026-11-15"), ([], 0))
        with self.assertRaisesRegex(CollectionError, "filing_count_missing"):
            parse_filings("조회 결과가 없습니다.", "ckd", "00992871", "2026-11-01", "2026-11-15")

    def test_a_failed_rescan_retains_the_last_verified_change(self):
        item = {"receipt": "20261116000002", "publishedOn": "2026-11-16", "company": "ckd",
                "state": "ready", "firstSeenAt": "2026-11-20T00:00:00Z", "fingerprint": "original"}
        previous = {"lastCompleteAt": "2026-11-20T00:00:00Z", "items": [item]}
        with patch("disclosure_revision_review.collect_filings", side_effect=CollectionError("fixture_source_unavailable")):
            result = scan(date(2026, 11, 1), date(2026, 12, 11), previous=previous,
                          now="2026-12-11T12:00:00Z", companies={"ckd": ("종근당", "fixture")})
        self.assertEqual(result["items"], [item])
        self.assertEqual(result["lastCompleteAt"], previous["lastCompleteAt"])
        self.assertEqual(result["failures"][0]["stage"], "list")
