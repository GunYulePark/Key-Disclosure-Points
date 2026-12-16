"""Shared coverage and candidate persistence for the recent public filing lists."""
from __future__ import annotations

import json
import re

from collector import ROOT, write_json
from disclosure_revision_review import snapshot_lock


PUBLICATION_DATES = json.loads((ROOT / 'research' / 'disclosure-publication-dates.json').read_text(encoding='utf-8'))


def matches_receipt_publication(authority, company, receipt, published_on, published_at=None):
    known = PUBLICATION_DATES.get(receipt)
    if known:
        return (known['authority'] == authority and known['company'] == company and known['publishedOn'] == published_on
                and known.get('publishedAt') == published_at)
    return receipt[:8] == published_on.replace('-', '')


def category(title):
    if re.match(r"^\[(?:기재|첨부)?정정\]", title):
        return "correction"
    plain = re.sub(r"\s+", "", title)
    plain = plain.removeprefix("[연결포함]")
    if plain in {"무상증자결정", "주요사항보고서(무상증자결정)", "권배락기준가격안내", "추가상장(무상증자)"}:
        return "event"
    if "배당" in plain:
        return "dividend"
    if plain.startswith(("주주명부폐쇄", "주주총회소집공고", "주주총회소집결의", "정기주주총회결과", "임시주주총회결과")):
        return "shareholders"
    if plain.startswith(("기타경영사항(자율공시)", "공정거래자율준수프로그램운영현황")):
        return "notice"
    if "자기주식" in plain or plain.startswith(("신탁계약에의한취득상황보고서", "신탁계약해지결과보고서")):
        return "treasury"
    if re.match(r"^(?:사업|반기|분기)보고서(?:\(|$)", plain):
        return "periodic"
    if "조회공시" in plain or re.match(r"^횡령[ㆍ·･]?배임혐의발생", plain):
        return "inquiry"
    if re.match(r"^(?:독립|사외)이사(?:의)?선임[ㆍ·･]해임또는중도퇴임에관한신고", plain):
        return "event"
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
            checked_companies = {row["company"] for row in current["stats"]}
            last_attempt = current.get("refreshFailure", current)
            current_scope = (checked_companies | {row["company"] for row in current["failures"]}
                             | set(current.get("companySnapshots", {})) | set(last_attempt.get("companies", ())))
            attempted = {row["company"] for row in snapshot["stats"] + snapshot["failures"]}
            last_checked = max(current["checkedAt"], last_attempt["checkedAt"])
            if (not current_scope <= attempted or snapshot["checkedAt"] < last_checked
                    or snapshot["through"] < last_attempt["through"]
                    or snapshot["through"] == current["through"] and snapshot["start"] > current["start"]):
                return False
            if snapshot["failures"]:
                coverage = {key: snapshot[key] for key in ("start", "through", "checkedAt")}
                failure = {**coverage, "companies": [row["company"] for row in snapshot["failures"]]}
                notices = [row["company"] for row in snapshot["failures"] if row.get("error") == "kind_service_notice"]
                if snapshot["kind"] == "kind-review-candidates" and notices:
                    failure["serviceNoticeCompanies"] = notices
                saved = dict(current.get("companySnapshots", {}))
                for stats in snapshot["stats"]:
                    company = stats["company"]
                    previous = saved.get(company, current if company in checked_companies else None)
                    if previous and snapshot["through"] == previous["through"] and snapshot["start"] > previous["start"]:
                        continue
                    saved[company] = {**coverage, "stats": stats,
                                      "candidates": [row for row in snapshot["candidates"] if row["company"] == company]}
                write_json(path, {**current, "refreshFailure": failure, "companySnapshots": saved})
                return False
        write_json(path, snapshot)
        return True
