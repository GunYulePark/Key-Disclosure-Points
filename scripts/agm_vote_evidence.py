"""Verify vote ratios from DART results and vote counts from KIND governance reports."""
from __future__ import annotations

import argparse
from decimal import Decimal, ROUND_HALF_UP
from hashlib import sha256
import json
import re

from agm_charter_evidence import agenda_results, filing_row, statements, RESULT_HEADER
from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, proof, row_cells, words
from dividend_candidates import normalized
from dividend_review_rows import build_version, unique, won
from krx_threshold_evidence import official_bytes


DIVIDEND_SOURCES = ROOT / "research" / "dividend-review-sources.json"
GOVERNANCE_SOURCES = ROOT / "research" / "krx-threshold-sources.json"
QUARTER_SOURCES = ROOT / "research" / "agm-vote-quarter-sources.json"
FISCAL_YEARS = {"2024", "2025"}
COUNT_HEADERS = ("", "결의구분", "회의목적사항", "가결여부", "의결권있는발행주식총수(1)",
                 "(1)중의결권행사주식수", "찬성주식수", "찬성주식비율(%)", "반대기권등주식수", "반대기권등주식비율(%)")
SECTION = "DetailedPrinciple_1-2"
QUARTER_HEADERS = {
    ("주총정보", "안건", "결의구분", "가결여부", "의결권있는발행주식총수(A)", "(A)중의결권행사주식수",
     "찬성주식수", "찬성주식비율(%)", "반대기권등주식수", "반대기권등주식비율(%)"),
    ("일자", "안건", "결의내용", "주요논의내용", "결의구분", "가결여부", "의결권있는발행주식총수", "의결권행사주식수",
     "찬성주식수", "찬성주식비율(%)", "반대기권등주식수", "반대기권등주식비율(%)"),
}


def dart_original(url, path, digest, refresh):
    raw = fetch(url, allowed={"dart.fss.or.kr"}) if refresh else path.read_bytes()
    if sha256(raw).hexdigest() != digest:
        raise ValueError("vote_original_version_changed")
    if refresh:
        path.write_bytes(raw)
    return raw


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


def percent(numerator, denominator, digits=1):
    return (Decimal(numerator) * 100 / Decimal(denominator)).quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP)


def count_columns(values, *, quarter=False):
    eligible, exercised, approve, rate_for, other, rate_other = values
    approved_display = approve
    if quarter:
        approve = approve.removesuffix(",")
    votes = [won(value) for value in (eligible, exercised, approve, other)]
    rates = [value.removesuffix("%") for value in (rate_for, rate_other)]
    if any(value is None for value in votes) or any(not re.fullmatch(r"\d{1,3}(?:\.\d{1,2})?", value) for value in rates):
        raise ValueError("vote_counts_invalid")
    a, b, yes, no = votes
    if not 0 < b <= a or not 0 <= yes <= b or not 0 <= no <= b:
        raise ValueError("vote_counts_invalid_range")
    precision = [len(value.partition(".")[2]) for value in rates]
    printed = [Decimal(value) for value in rates]
    return {"eligible": eligible, "exercised": exercised, "approved": approve, "approvedDisplay": approved_display, "other": other,
            "forOfExercised": rates[0], "otherOfExercised": rates[1],
            "computedForOfEligible": str(percent(yes, a)), "computedForOfExercised": str(percent(yes, b)),
            "computedOtherOfExercised": str(percent(no, b)), "sharesReconciled": yes + no == b,
            "ratesReconciled": printed == [percent(yes, b, precision[0]), percent(no, b, precision[1])]}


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
        anchor = one_place(root, (cells[3], cells[7], cells[9]))
        receipts[cycle[1]][number[1]] = {
            "title": cells[3], "state": cells[4], "kind": "governance", **count_columns(cells[-6:]),
            "receipt": spec["dartReceipt"], "url": source_url, "xpath": root.getroottree().getpath(node),
            "sha256": spec["sha256"], "anchor": anchor, "publishedOn": spec["publishedOn"], "excerpt": " | ".join(cells),
        }
    return receipts


def quarterly_votes(spec, cache, meetings, refresh):
    receipt, url = spec["receipt"], spec["url"]
    main_url = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt
    main = dart_original(main_url, cache / (receipt + "-main.html"), spec["mainSha256"], refresh)
    document = parse_html(main)
    name = COMPANIES[spec["companyId"]][0]
    title = document.xpath("normalize-space(//title)")
    matching_nodes = [viewer_url(node) for node in nodes(decode(main)) if node["rcpNo"] == receipt
                      and node["text"] == "3. 주주총회 등에 관한 사항"]
    if not title.startswith(name + "/분기보고서/2026.05.15") or matching_nodes != [url]:
        raise ValueError("vote_quarter_wrong_issuer_period_or_section")
    raw = dart_original(url, cache / (receipt + "-meeting-results.html"), spec["sha256"], refresh)
    root = parse_html(raw)
    table = unique(table for table in root.xpath("//table") if any(
        tuple(map(normalized, row_cells(head))) in QUARTER_HEADERS for head in table.xpath("./thead/tr[1] | ./tbody/tr[1]")))
    if table is None:
        raise ValueError("vote_quarter_headers_changed")
    by_cycle = {meeting["cycle"]: meeting for meeting in meetings.values()}
    result = {year: {} for year in meetings}
    meeting = None
    for node in table.xpath("./tbody/tr"):
        cells = row_cells(node)
        if not cells:
            continue
        date_cell = re.match(r"제\s*(\d+)\s*기\s*정기\s*주주총회\s*\(((?:20)?\d{2})\.(\d{2})\.(\d{2})\)", cells[0])
        if date_cell:
            meeting = by_cycle.get(date_cell[1])
            year = date_cell[2] if len(date_cell[2]) == 4 else "20" + date_cell[2]
            if meeting and f"{year}-{date_cell[3]}-{date_cell[4]}" != meeting["meetingDate"]:
                raise ValueError("vote_quarter_meeting_date_changed")
            cells = cells[1:]
        if not meeting:
            continue
        agenda = re.match(r"제\s*(\d+(?:-\d+)?)\s*호", cells[0])
        current = result[meeting["fiscalYear"]]
        if not agenda or agenda[1] in current or len(cells) < 9:
            raise ValueError("vote_quarter_ambiguous_agenda")
        title_only = re.sub(r"^제\s*\d+(?:-\d+)?\s*호\s*(?:의안)?\s*[:;]?\s*", "", cells[0])
        anchor = one_place(root, (title_only, cells[0], cells[-4], cells[-2]))
        current[agenda[1]] = {"title": cells[0], "state": cells[-7], "kind": "quarter", "receipt": receipt,
                              "publishedOn": "2026-05-15", "anchor": anchor, **count_columns(cells[-6:], quarter=True),
                              **proof(url, raw, node, " | ".join(row_cells(node)), anchor=anchor)}
    return result


def build_snapshot(daily_cache, governance_cache, quarter_cache, refresh=False):
    annual = json.loads(DIVIDEND_SOURCES.read_text(encoding="utf-8"))["versions"]
    governance = json.loads(GOVERNANCE_SOURCES.read_text(encoding="utf-8"))
    quarters = json.loads(QUARTER_SOURCES.read_text(encoding="utf-8"))
    daily_cache.mkdir(parents=True, exist_ok=True)
    governance_cache.mkdir(parents=True, exist_ok=True)
    quarter_cache.mkdir(parents=True, exist_ok=True)
    result = {company: {} for company in COMPANIES}
    for spec in annual:
        if spec["role"] != "result" or spec["fiscalYear"] not in FISCAL_YEARS:
            continue
        path = daily_cache / (spec["receipt"] + ".html")
        raw = dart_original(spec["url"], path, spec["sha256"], refresh)
        meeting = votes_from_result(spec, raw)
        family = result[spec["companyId"]]
        if meeting["fiscalYear"] in family:
            raise ValueError("vote_results_duplicate_meeting")
        family[meeting["fiscalYear"]] = meeting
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
    for spec in quarters:
        meetings = result[spec["companyId"]]
        rows = quarterly_votes(spec, quarter_cache, meetings, refresh)
        for fiscal_year, meeting in meetings.items():
            if set(rows[fiscal_year]) != set(meeting["counts"]):
                raise ValueError("vote_quarter_counts_do_not_match_agenda_set")
            meeting["quarterCounts"] = rows[fiscal_year]
    return {"checkedThrough": governance["checkedThrough"], "companies": result}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--daily-cache", required=True, type=local_path)
    parser.add_argument("--governance-cache", required=True, type=local_path)
    parser.add_argument("--quarter-cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--refresh", action="store_true")
    arguments = parser.parse_args()
    snapshot = build_snapshot(arguments.daily_cache, arguments.governance_cache, arguments.quarter_cache, arguments.refresh)
    write_json(arguments.output, snapshot)
    meetings = [m for company in snapshot["companies"].values() for m in company.values()]
    print(f"Verified {len(meetings)} meeting results, {sum(len(m['rows']) for m in meetings)} ratio rows "
          f"and {sum(len(m['counts']) + len(m['quarterCounts']) for m in meetings)} reported vote-count rows")


if __name__ == "__main__":
    main()
