"""Verify a related-disclosure date correction in an unconfirmed inquiry reply."""
from __future__ import annotations

import re

from disclosure_revision_review import (
    INQUIRY_REPORT, event_content, event_evidence, parse_html, proof, related_filing_statement, row_cells, words,
)
from dividend_review_rows import unique
from treasury_holdings import DATE, compact, dates

REFERENCE = re.compile(r"-?(20\d{2}\.\d{2}\.\d{2}) 조회공시 요구에 대한 답변\(미확정\)")


def reply_rows(body, reference):
    url, raw = body
    rows = [(row, row_cells(row)) for row in parse_html(raw).xpath("//tr[not(.//tr)]")]
    related = unique((row, cells[1]) for row, cells in rows if len(cells) == 2 and compact(cells[0]) == "2.내용"
                     and "□관련공시일" in compact(cells[1]))
    schedule = unique((row, cells) for row, cells in rows if len(cells) == 2 and compact(cells[0]) == "3.재공시예정일")
    if related is None or schedule is None:
        raise ValueError("inquiry_reply_rows_unconfirmed")
    node, text = related
    related_text = re.split(r"□\s*관련\s*공시일", text, maxsplit=1)[1]
    matches = list(REFERENCE.finditer(related_text))
    expected = compact(reference)
    found = unique(i for i, match in enumerate(matches) if compact(match[0]) == expected)
    if found is None or found == 0 or len(due := dates(DATE, schedule[1][1])) != 1:
        raise ValueError("inquiry_reply_reference_or_schedule_unconfirmed")
    reference_proof = proof(url, raw, node, matches[found][0], anchor=matches[found][0], prefix=matches[found - 1][0])
    schedule_proof = proof(url, raw, schedule[0], " | ".join(schedule[1]), anchor=schedule[1][0])
    return reference_proof, schedule_proof, due[0]


def inquiry_reply_evidence(pair, request):
    initial, revised = pair["initial"], pair["current"]
    versions = pair["versions"]
    before_body, _ = event_content(initial, INQUIRY_REPORT, request)
    after_body, statement = event_content(revised, INQUIRY_REPORT, request)
    if statement is None:
        raise ValueError("inquiry_reply_correction_statement_unavailable")
    rows, declared = related_filing_statement(statement, INQUIRY_REPORT, versions[revised["receipt"]])
    change = unique(row for row in rows if compact(row["field"]) == "2.내용" and
                    compact(row["reason"]) == "관련공시일자변경")
    if change is None:
        return None
    if len(versions) != 2 or declared["date"] != versions[initial["receipt"]].isoformat():
        raise ValueError("inquiry_reply_pair_unconfirmed")
    references = [tuple(REFERENCE.finditer(change[key])) for key in ("before", "after")]
    if any(len(group) != 1 for group in references):
        raise ValueError("inquiry_reply_correction_columns_unconfirmed")
    previous, current = (group[0] for group in references)
    if previous[1] == current[1]:
        raise ValueError("inquiry_reply_reference_unchanged")
    original, old_schedule, previous_due = reply_rows(before_body, previous[0])
    updated, revised_schedule, current_due = reply_rows(after_body, current[0])
    url, raw = statement
    node = unique(parse_html(raw).xpath(change["table"]["xpath"]))
    if node is None:
        raise ValueError("inquiry_reply_correction_row_unconfirmed")
    table = proof(url, raw, node, "2. 내용 | " + previous[0] + " | " + current[0], anchor=previous[0])
    evidence = {**change, "scope": "inquiry_reference", "table": table, "state": "verified_update",
                "initialBody": {**original, "hasBody": True, "tableRows": 1},
                "correctedBody": {**updated, "hasBody": True, "tableRows": 1},
                "displayBefore": "관련 공시일 " + previous[1], "displayAfter": "관련 공시일 " + current[1],
                "supportingRows": [{"field": "inquiry_schedule",
                                    "label": "재공시 예정일" + ("(전후 동일)" if previous_due == current_due else ""),
                                    "initialBody": old_schedule, "correctedBody": revised_schedule}]}
    return event_evidence(pair, None, [evidence], "own")
