from datetime import date
from importlib.util import find_spec
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from collector import CollectionError, parse_filings
from disclosure_revision_review import find_separate_note, note_signal, read_revision_table, scan


@unittest.skipUnless(find_spec("lxml"), "requires lxml for HTML position verification")
class RevisionEvidenceTests(unittest.TestCase):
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


class SnapshotRetentionTests(unittest.TestCase):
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
