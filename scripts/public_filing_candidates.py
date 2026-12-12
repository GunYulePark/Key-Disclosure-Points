"""Shared coverage and candidate persistence for the recent public filing lists."""
from __future__ import annotations

import json
import re

from collector import write_json
from disclosure_revision_review import snapshot_lock


def category(title):
    if re.match(r"^\[(?:기재|첨부)?정정\]", title):
        return "correction"
    plain = re.sub(r"\s+", "", title)
    if plain in {"무상증자결정", "주요사항보고서(무상증자결정)", "권배락기준가격안내", "추가상장(무상증자)"}:
        return "event"
    if "배당" in plain:
        return "dividend"
    if plain.startswith(("주주명부폐쇄", "주주총회소집공고", "주주총회소집결의", "정기주주총회결과", "임시주주총회결과")):
        return "shareholders"
    if plain.startswith("기타경영사항(자율공시)"):
        return "notice"
    if "자기주식" in plain or plain.startswith(("신탁계약에의한취득상황보고서", "신탁계약해지결과보고서")):
        return "treasury"
    if re.match(r"^(?:사업|반기|분기)보고서(?:\(|$)", plain):
        return "periodic"
    if "조회공시" in plain or re.match(r"^횡령[ㆍ·･]?배임혐의발생", plain):
        return "inquiry"
    if plain.startswith(("유형자산취득결정", "유형자산처분결정", "신규시설투자", "풍문또는보도에대한해명", "투자판단관련주요경영사항",
                         "단일판매", "매출액또는손익구조", "영업(잠정)실적", "연결재무제표기준영업(잠정)실적",
                         "증권신고서(채무증권)", "증권발행실적보고서")):
        return "event"


def save_candidates(path, snapshot):
    with snapshot_lock(path):
        if path.is_file():
            current = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(current, dict) or current.get("kind") != snapshot["kind"]:
                raise ValueError("candidate_output_contains_other_data")
            if snapshot["failures"] and not current.get("failures"):
                checked = {row["company"] for row in current["stats"]}
                attempted = {row["company"] for row in snapshot["stats"] + snapshot["failures"]}
                last_failure = current.get("refreshFailure", {}).get("checkedAt", "")
                # Keep the last complete list when a broader refresh fails; a test probe for an older interval does not affect it.
                if (checked <= attempted and snapshot["checkedAt"] >= max(current["checkedAt"], last_failure)
                        and (snapshot["through"] > current["through"] or
                             snapshot["through"] == current["through"] and snapshot["start"] <= current["start"])):
                    failure = {key: snapshot[key] for key in ("start", "through", "checkedAt")}
                    failure["companies"] = [row["company"] for row in snapshot["failures"]]
                    notices = [row["company"] for row in snapshot["failures"] if row.get("error") == "kind_service_notice"]
                    if snapshot["kind"] == "kind-review-candidates" and notices:
                        failure["serviceNoticeCompanies"] = notices
                    write_json(path, {**current, "refreshFailure": failure})
                return False
        write_json(path, snapshot)
        return True
