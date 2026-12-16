from importlib.util import find_spec
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from check_form_revisions import clause_lines, document_lines


@unittest.skipUnless(find_spec("pymupdf"), "requires PDF geometry")
class FormClauseLayoutTests(unittest.TestCase):
    def test_continuation_follows_visual_order_without_reassigning_source_line(self):
        import pymupdf

        with pymupdf.open() as document:
            first = document.new_page()
            first.insert_text((60, 90), "제8-1-2조(최대주주 변동현황) 인수자금", fontname="korea")
            second = document.new_page()
            second.insert_text((60, 100), "제8-1-3조(주식의 분포) 다음 조문", fontname="korea")
            second.insert_text((60, 120), "공시서류 작성기준일의 보유현황을 기재한다.", fontname="korea")
            second.insert_text((60, 60), "조달방법을 공시할 수 없는 경우에는 그 사실을 기재한다.", fontname="korea")
            raw = document.tobytes()

        sections = clause_lines(raw, {"8-1-2", "8-1-3"}, lines=document_lines(raw))
        previous, following = sections["8-1-2"][1], sections["8-1-3"][1]
        self.assertEqual(previous[-1][:2], (2, 3))
        self.assertIn("조달방법", previous[-1][2])
        self.assertFalse(any("조달방법" in line for _, _, line in following))

    def test_deleted_article_ends_the_preceding_active_article(self):
        lines = [(193, 2, "제8-1-3조(주식의분포) 제목"), (193, 44, "소액주주의 정의를 기재한다."),
                 (194, 2, "제8-1-4조삭제<2021.7.13>"), (194, 3, "제8-1-5조(주가및주식거래실적) 제목")]
        self.assertEqual(clause_lines(None, {"8-1-3"}, lines=lines)["8-1-3"][1], lines[:2])

    def test_same_page_guide_follows_its_article_in_visual_order(self):
        import pymupdf

        with pymupdf.open() as document:
            page = document.new_page()
            page.insert_text((60, 60), "제8-1-5조(주가및주식거래실적) 최근 6개월", fontname="korea")
            page.insert_text((60, 180), "제8-1-6조(추가기재사항) 다음 조문", fontname="korea")
            page.insert_text((60, 200), "그 회사의 기재사항을 밝힌다.", fontname="korea")
            page.insert_text((60, 106), "【 작성지침 】", fontname="korea")
            page.insert_text((60, 130), "일자의 종가를 기준으로 한다.", fontname="korea")
            raw = document.tobytes()

        sections = clause_lines(raw, {"8-1-5", "8-1-6"}, lines=document_lines(raw))
        self.assertIn("종가를 기준", sections["8-1-5"][1][-1][2])
        self.assertFalse(any("종가" in line for _, _, line in sections["8-1-6"][1]))
