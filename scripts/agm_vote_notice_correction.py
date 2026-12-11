"""Verify changes to electronic voting hours against both AGM notice bodies."""
from __future__ import annotations

from datetime import date
from hashlib import sha256
import re

from collector import decode
from dart_sections import nodes, viewer_url
from disclosure_revision_review import AGM_NOTICE, parse_html, proof, read_revision_statement, words
from dividend_review_rows import unique
from treasury_holdings import DATE, compact, dates

def vote_hours(text):
    window = dates(DATE, text)
    opening = re.search(r"오전\s*9\s*시|(?<!\d)09\s*시", text)
    closing = re.search(r"오후\s*5\s*시|(?<!\d)17\s*시", text)
    extended = bool(re.search(r"24\s*시간", text))
    daily = bool(re.search(r"오전\s*9\s*시부터\s*오후\s*10\s*시까지", text))
    if len(window) != 2 or window[0] >= window[1] or not opening or not closing or extended == daily:
        raise ValueError("agm_voting_hours_unconfirmed")
    return {"dates": window, "opens": "09시", "closes": "17시", "extended": extended,
            "holidays": "공휴일도행사가능" in compact(text)}


def meeting_body(filing, request):
    verified = []
    for section in nodes(decode(filing["raw"])):
        if section["rcpNo"] != filing["receipt"] or compact(section["text"]) != AGM_NOTICE:
            continue
        url = viewer_url(section)
        raw = request(url)
        root = parse_html(raw)
        paragraphs = [node for node in root.xpath("./body/p") if words(node)]
        start = unique(node for node in paragraphs if compact(words(node)).startswith("2)전자투표행사") and
                       "전자위임장수여기간" in compact(words(node)))
        if start is not None:
            verified.append((url, raw, paragraphs, start))
    result = unique(verified)
    if result is None:
        raise ValueError("agm_notice_body_unconfirmed")
    url, raw, paragraphs, start = result
    tail = paragraphs[paragraphs.index(start):]
    stop = next((i for i, node in enumerate(tail) if compact(words(node)).startswith("3)")), None)
    if stop is None:
        raise ValueError("agm_voting_notice_end_unconfirmed")
    vote = tail[:stop]
    terms = vote_hours(" ".join(map(words, vote)))
    dates_row = unique(node for node in vote if dates(DATE, words(node)) == terms["dates"])
    hours_word = r"24\s*시간" if terms["extended"] else r"오후\s*10\s*시까지"
    hours_row = unique(node for node in vote if re.search(hours_word, words(node)))
    provider_row = unique(node for node in paragraphs if "관리업무를" in words(node) and "에 위탁하였습니다" in words(node))
    agenda = unique(node for node in paragraphs if re.search(r"제\s*1\s*호\s*의안", words(node)) and "재무제표" in words(node))
    if hours_row is None or dates_row is None or provider_row is None or agenda is None:
        raise ValueError("agm_voting_evidence_rows_unconfirmed")
    provider = re.search(r"관리업무를\s*([^.!?]+?)에\s*위탁하였습니다", words(provider_row))
    cycle = re.search(r"제\s*(\d{1,4})\s*기\s*\(", words(agenda))
    fiscal = dates(DATE, words(agenda))
    if not provider or not cycle or len(fiscal) != 2 or fiscal[0] >= fiscal[1]:
        raise ValueError("agm_fiscal_period_or_provider_unconfirmed")
    span = re.search(DATE, words(dates_row))[0]
    if terms["extended"]:
        anchor = re.search(r"24\s*시간[^.()]*?(?:접속|시스템\s*접속)\s*가능", words(hours_row))
    else:
        anchor = re.search(r"기간\s*중\s*오전\s*9\s*시부터\s*오후\s*10\s*시까지", words(hours_row))
    if not anchor:
        raise ValueError("agm_voting_anchor_unconfirmed")
    return {"url": filing["url"], "sha256": sha256(filing["raw"]).hexdigest()}, {
        "cycle": cycle[1], "periodEnd": fiscal[1], "provider": provider[1], "terms": terms,
        "hours": paragraph_proof(url, raw, hours_row, anchor[0]),
        "dates": paragraph_proof(url, raw, dates_row, span),
        "providerProof": paragraph_proof(url, raw, provider_row, provider[0], excerpt=provider[0]),
    }


def paragraph_proof(url, raw, node, anchor, *, excerpt=None):
    return {**proof(url, raw, node, excerpt or words(node), anchor=anchor), "hasBody": True, "tableRows": 0}


def agm_notice_evidence(pair, request):
    initial, revised = pair["initial"], pair["current"]
    statement = unique(section for section in nodes(decode(revised["raw"]))
                       if section["rcpNo"] == revised["receipt"] and compact(section["text"]) == "정정신고(보고)")
    if statement is None:
        raise ValueError("agm_correction_statement_unavailable")
    url = viewer_url(statement)
    raw = request(url)
    versions = pair["versions"]
    rows, _ = read_revision_statement(raw, url, AGM_NOTICE, versions[initial["receipt"]], versions[revised["receipt"]])
    schedule = unique(item for item in rows if any("전자투표" in item[key] and "수여기간" in compact(item[key])
                                                   for key in ("field", "before", "after")))
    if schedule is None:
        return None
    initial_source, before = meeting_body(initial, request)
    revised_source, after = meeting_body(revised, request)
    left, right = before["terms"], after["terms"]
    if vote_hours(schedule["before"]) != left or vote_hours(schedule["after"]) != right or left == right:
        raise ValueError("agm_voting_statement_body_mismatch")
    if any(before[key] != after[key] for key in ("cycle", "periodEnd", "provider")) or (
            date.fromisoformat(after["periodEnd"]) >= versions[initial["receipt"]]):
        raise ValueError("agm_fiscal_period_or_provider_mismatch")
    if left["dates"] != right["dates"] or left["extended"] or not right["extended"]:
        raise ValueError("agm_voting_revision_shape_unconfirmed")
    anchor = schedule["reason"]
    reason = unique(row for row in parse_html(raw).xpath(schedule["table"]["xpath"]) if anchor in words(row))
    if reason is None:
        raise ValueError("agm_voting_statement_row_unavailable")
    table = proof(url, raw, reason, schedule["table"]["excerpt"], anchor=anchor)
    change = {**schedule, "table": table, "scope": "agm_vote_hours", "state": "verified_update",
              "initialBody": before["hours"], "correctedBody": after["hours"],
              "displayBefore": "기간 중 09시~22시, 마지막 날 17시까지",
              "displayAfter": "첫날 09시 개시, 기간 중 24시간, 마지막 날 17시까지" +
                              (" · 공휴일 행사 가능 명시" if right["holidays"] else ""),
              "supportingRows": [
                  {"field": "agm_vote_dates", "label": "전자투표 행사 기간", "initialBody": before["dates"],
                   "correctedBody": after["dates"], "correction": table},
                  {"field": "agm_voting_provider", "label": "전자투표 관리기관", "initialBody": before["providerProof"],
                   "correctedBody": after["providerProof"]},
              ]}
    return date.fromisoformat(after["periodEnd"]), after["cycle"], {
        "initialReceipt": initial["receipt"], "initial": initial_source, "updated": revised_source, "changes": [change]}
