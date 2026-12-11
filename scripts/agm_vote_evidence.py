"""Verify vote ratios from DART results and vote counts from KIND governance reports."""
from __future__ import annotations

import argparse
from decimal import Decimal, ROUND_HALF_UP
from hashlib import sha256
import json
import re

from agm_charter_evidence import agenda_results, filing_row, statements, RESULT_HEADER
from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, fetch, write_json
from disclosure_revision_review import parse_html, row_cells, words
from dividend_candidates import normalized
from dividend_review_rows import build_version, unique, won
from krx_threshold_evidence import official_bytes


DIVIDEND_SOURCES = ROOT / "research" / "dividend-review-sources.json"
GOVERNANCE_SOURCES = ROOT / "research" / "krx-threshold-sources.json"
FISCAL_YEARS = {"2024", "2025"}
COUNT_HEADERS = ("", "결의구분", "회의목적사항", "가결여부", "의결권있는발행주식총수(1)",
                 "(1)중의결권행사주식수", "찬성주식수", "찬성주식비율(%)", "반대기권등주식수", "반대기권등주식비율(%)")
SECTION = "DetailedPrinciple_1-2"


def one_place(tree, values):
    whole = words(tree)
    return next((value for value in values if value and whole.count(value) == 1), None)


def votes_from_result(spec, raw):
    version = build_version(spec, raw)
    url, receipt, cycle = (version[k] for k in ("url", "receipt", "fiscalCycle"))
    meeting_date = version["fields"]["meetingDate"]["value"]
    root = parse_html(raw)
    result = {"receipt": receipt, "publishedOn": version["publishedOn"], "meetingDate": meeting_date,
              "fiscalYear": spec["fiscalYear"], "cycle": cycle, "rows": {}}
    if result["fiscalYear"] == "2024":
        match = unique((node, cells) for node in root.xpath("//tr") if len(cells := row_cells(node)) == 2 and
                       normalized(cells[0]) == "4.기타결의내용")
        if not match:
            raise ValueError("vote_legacy_outcome_missing")
        node, (heading, outcome) = match
        if f"제{cycle}기" not in normalized(outcome) or not any("승인" in phrase for phrase in outcome.split()):
            raise ValueError("vote_legacy_wrong_meeting")
        result["legacy"] = filing_row(url, raw, root, node, outcome, heading, receipt)
        return result
    agendas = agenda_results((url, receipt, raw, root), meeting_date, cycle)
    for _, cells in statements(root, RESULT_HEADER):
        if len(cells) != 8 or cells[0] not in agendas:
            continue
        number = cells[0]
        if number in result["rows"] or any(not re.fullmatch(r"\d{1,3}(?:\.\d+)?", value) for value in cells[4:7]):
            raise ValueError("vote_result_ambiguous_or_invalid_ratios")
        result["rows"][number] = {**agendas[number], "forOfEligible": cells[4], "forOfExercised": cells[5],
                                  "otherOfExercised": cells[6], "excerpt": " | ".join(cells[:7])}
    if set(result["rows"]) != set(agendas):
        raise ValueError("vote_result_incomplete")
    return result


def percent(numerator, denominator):
    return (Decimal(numerator) * 100 / Decimal(denominator)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)


def votes_from_governance(spec, raw, cycles):
    root = parse_html(raw)
    tables = root.xpath(f'//*[@id="{SECTION}"]//table[thead]')
    table = unique(table for table in tables if
                   [tuple(normalized(col) for col in row_cells(head)) for head in table.xpath("./thead/tr")] == [COUNT_HEADERS])
    if table is None:
        raise ValueError("vote_counts_missing_or_wrong_headers")
    expected_name = COMPANIES[spec["companyId"]][0]
    overview = words(root.xpath('//*[@id="Overview_1"]')[0])
    if not re.search(r"기업명\s+(?:\(주\)|주식회사)\s*" + re.escape(expected_name) + r"\s+2\.", overview):
        raise ValueError("vote_governance_wrong_issuer")
    receipts = {cycle: {} for cycle in cycles}
    source_url = spec["url"].split("#", 1)[0] + "#" + SECTION
    for node in table.xpath("./tbody/tr"):
        cells = row_cells(node)
        cycle = re.match(r"제\s*(\d+)\s*기", cells[0]) if cells else None
        if not cycle or cycle[1] not in receipts:
            continue
        number = re.fullmatch(r"제\s*(\d+(?:-\d+)?)\s*호(?:\s*의안)?", cells[1])
        if len(cells) != 11 or not number or number[1] in receipts[cycle[1]]:
            raise ValueError("vote_counts_ambiguous")
        vote_values = [won(cells[idx]) for idx in (5, 6, 7, 9)]
        if any(value is None for value in vote_values) or any(not re.fullmatch(r"\d{1,3}(?:\.\d+)?", cells[i]) for i in (8, 10)):
            raise ValueError("vote_counts_invalid")
        eligible, exercised, approve, other = vote_values
        if not 0 < exercised <= eligible or not 0 <= approve <= exercised or not 0 <= other <= exercised:
            raise ValueError("vote_counts_invalid_range")
        anchor = one_place(root, (cells[3], cells[7], cells[9]))
        receipts[cycle[1]][number[1]] = {
            "title": cells[3], "state": cells[4], "eligible": cells[5], "exercised": cells[6],
            "approved": cells[7], "other": cells[9], "forOfExercised": cells[8], "otherOfExercised": cells[10],
            "computedForOfEligible": str(percent(approve, eligible)), "computedForOfExercised": str(percent(approve, exercised)),
            "computedOtherOfExercised": str(percent(other, exercised)), "sharesReconciled": approve + other == exercised,
            "receipt": spec["dartReceipt"], "url": source_url, "xpath": root.getroottree().getpath(node),
            "sha256": spec["sha256"], "anchor": anchor, "publishedOn": spec["publishedOn"], "excerpt": " | ".join(cells),
        }
    return receipts


def build_snapshot(daily_cache, governance_cache, refresh=False):
    annual = json.loads(DIVIDEND_SOURCES.read_text(encoding="utf-8"))["versions"]
    governance = json.loads(GOVERNANCE_SOURCES.read_text(encoding="utf-8"))
    daily_cache.mkdir(parents=True, exist_ok=True)
    governance_cache.mkdir(parents=True, exist_ok=True)
    result = {company: {} for company in COMPANIES}
    for spec in annual:
        if spec["role"] != "result" or spec["fiscalYear"] not in FISCAL_YEARS:
            continue
        path = daily_cache / (spec["receipt"] + ".html")
        raw = fetch(spec["url"], allowed={"dart.fss.or.kr"}) if refresh else path.read_bytes()
        if sha256(raw).hexdigest() != spec["sha256"]:
            raise ValueError("vote_original_version_changed")
        meeting = votes_from_result(spec, raw)
        family = result[spec["companyId"]]
        if meeting["fiscalYear"] in family:
            raise ValueError("vote_results_duplicate_meeting")
        family[meeting["fiscalYear"]] = meeting
        if refresh:
            path.write_bytes(raw)
    for spec in governance["englishReported"]:
        meetings = result[spec["companyId"]]
        if set(meetings) != FISCAL_YEARS:
            raise ValueError("vote_missing_fiscal_period")
        raw = official_bytes(spec, governance_cache, "-governance-2026", refresh)
        counts = votes_from_governance(spec, raw, {meeting["cycle"] for meeting in meetings.values()})
        for meeting in meetings.values():
            meeting["counts"] = counts[meeting["cycle"]]
            if not meeting["counts"] or meeting["rows"] and set(meeting["rows"]) != set(meeting["counts"]):
                raise ValueError("vote_counts_do_not_match_agenda_set")
    return {"checkedThrough": governance["checkedThrough"], "companies": result}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--daily-cache", required=True, type=local_path)
    parser.add_argument("--governance-cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--refresh", action="store_true")
    arguments = parser.parse_args()
    snapshot = build_snapshot(arguments.daily_cache, arguments.governance_cache, arguments.refresh)
    write_json(arguments.output, snapshot)
    meetings = [m for company in snapshot["companies"].values() for m in company.values()]
    print(f"Verified {len(meetings)} meeting results, {sum(len(m['rows']) for m in meetings)} ratio rows "
          f"and {sum(len(m['counts']) for m in meetings)} vote-count rows")


if __name__ == "__main__":
    main()
