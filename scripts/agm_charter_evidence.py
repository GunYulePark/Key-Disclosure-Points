"""Verify the monitored issuers' charter proposals, AGM results and reported history."""
from __future__ import annotations

import argparse
from datetime import date
import json
from pathlib import Path
import re

from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, decode, digest, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, proof, row_cells, words
from dividend_candidates import content_sources, normalized
from dividend_review_rows import unique, when
from treasury_attachment_review import report_url
from treasury_holdings import DATE

MANIFEST = ROOT / "research" / "agm-charter-sources.json"
AGENDA = re.compile(r"제\s*(\d+(?:-\d+)?)\s*호\s*의안\s*[:：]")
RESULT_HEADER = ("번호", "결의구분", "회의목적사항", "가결여부")
ARTICLE_HEADER = ("변경전내용", "변경후내용", "변경의목적")
HISTORY_HEADER = ("정관변경일", "해당주총명", "주요변경사항", "변경이유")


def statements(root, header):
    tables = [table for table in root.xpath("//table") if any(
        tuple(map(normalized, row_cells(row)))[:len(header)] == header
        for row in table.xpath("./thead/tr | ./tbody/tr | ./tr")
    )]
    return [(row, row_cells(row)) for table in tables for row in table.xpath("./tbody/tr | ./tr")]


def filing_row(url, raw, root, node, excerpt, anchor, receipt):
    if not anchor or words(root).count(anchor) != 1:
        raise ValueError("agm_anchor_not_unique")
    return {"receipt": receipt, **proof(url, raw, node, excerpt, anchor=anchor)}


def notice_agendas(document, meeting_date, cycle, fiscal_year):
    url, receipt, raw, root = document
    paragraphs = [node for node in root.xpath("/html/body/p") if words(node)]
    meeting = unique(match[1] for node in paragraphs if
                     (match := re.match(r"1\.\s*일\s*시\s*[:：]\s*(" + DATE + ")", words(node))))
    if not meeting or when(meeting) != meeting_date:
        raise ValueError("agm_notice_meeting_date")
    result = {}
    contents = " ".join(words(node) for node in paragraphs)
    if f"제{cycle}기정기주주총회" not in normalized(contents):
        raise ValueError("agm_notice_cycle")
    for node in paragraphs:
        text = words(node)
        matches = list(AGENDA.finditer(text))
        for index, item in enumerate(matches):
            end = matches[index + 1].start() if index + 1 < len(matches) else len(text)
            title = text[item.end():end].strip().removesuffix("-").rstrip()
            if not title or item[1] in result:
                raise ValueError("duplicate_or_empty_notice_agenda")
            # Anchor to both the agenda number and title. A number alone occurs elsewhere in the notice.
            snippet = text[item.start():end].strip().removesuffix("-").rstrip()
            result[item[1]] = {"title": title, **filing_row(url, raw, root, node, snippet, snippet, receipt)}
    first = normalized(result["1"]["title"])
    if not first.startswith(f"제{cycle}기({fiscal_year}.") or "재무제표" not in first:
        raise ValueError("agm_notice_fiscal_year")
    return result


def charter_proposal(document):
    url, receipt, raw, root = document
    row = unique((node, cells) for node, cells in statements(root, ARTICLE_HEADER) if
                 len(cells) == 3 and all(normalized(cell).startswith("제28조(") for cell in cells[:2]))
    if not row:
        raise ValueError("agm_charter_proposal_missing")
    node, (previous, proposed, _) = row
    before = re.search(r"이사의 임기는 3년으로 한다\.", previous)
    after = re.search(r"이사의 임기는 3년을 초과하지 않는 범위\s*내에서 주주총회에서 결정한다\.", proposed)
    if not before or not after:
        raise ValueError("unexpected_director_term_wording")
    return {"before": before[0], "after": after[0], **filing_row(
        url, raw, root, node, f"{before[0]} → {after[0]}", after[0], receipt)}


def agenda_results(document, meeting_date, cycle):
    url, receipt, raw, root = document
    dates = [cells[1] for row in root.xpath("//tr") if len(cells := row_cells(row)) == 2
             and normalized(cells[0]) == "5.주주총회일자"]
    if dates != [meeting_date]:
        raise ValueError("agm_reported_meeting_date")
    result = {}
    for node, cells in statements(root, RESULT_HEADER):
        if len(cells) != 8 or not re.fullmatch(r"\d+(?:-\d+)?", cells[0]):
            continue
        number, method, title, state, *_ = cells
        if number in result or method not in {"보통결의", "특별결의"} or state not in {"가결", "부결"}:
            raise ValueError("agm_result_ambiguous")
        result[number] = {"title": title, "method": method, "state": state, **filing_row(
            url, raw, root, node, " | ".join(cells[:4]), title, receipt)}
    if not normalized(result["1"]["title"]).startswith(f"제{cycle}기"):
        raise ValueError("agm_result_wrong_cycle")
    return result


def reported_history(document, meeting_date, cycle):
    url, receipt, raw, root = document
    row = unique((node, cells) for node, cells in statements(root, HISTORY_HEADER)
                 if len(cells) == 4 and when(cells[0]) == meeting_date
                 and normalized(cells[1]) == f"제{cycle}기정기주주총회"
                 and re.search(r"이사(?:의)?임기", normalized(cells[2])))
    if not row:
        raise ValueError("agm_reported_history_missing")
    node, cells = row
    return filing_row(url, raw, root, node, " | ".join(cells), cells[3], receipt)


def build_snapshot(spec, cache, refresh):
    checked = date.fromisoformat(spec["checkedThrough"]).isoformat()
    meeting_date = date.fromisoformat(spec["meetingDate"]).isoformat()
    fiscal_year = spec["fiscalYear"]
    if set(spec["companies"]) != set(COMPANIES) or str(int(fiscal_year) + 1) != meeting_date[:4]:
        raise ValueError("agm_invalid_scope")
    documents = {}

    def read(filename, url):
        path = cache / filename
        if filename not in documents:
            documents[filename] = fetch(url, allowed={"dart.fss.or.kr"}) if refresh else path.read_bytes()
        return documents[filename]

    def load(company, receipt, region, role):
        if not re.fullmatch(r"\d{14}", receipt) or not re.fullmatch(r"[a-f0-9]{64}", region["sha256"]):
            raise ValueError("agm_invalid_source_identity")
        published = date(int(receipt[:4]), int(receipt[4:6]), int(receipt[6:8])).isoformat()
        if published > checked or (role.startswith("notice") and published > meeting_date) or (
                not role.startswith("notice") and published < meeting_date):
            raise ValueError("agm_invalid_publication_order")
        raw_main = read(receipt + "-main.html", report_url(receipt))
        identity = parse_html(raw_main).xpath("normalize-space(//title)").split("/")
        if len(identity) != 3 or identity[0] != COMPANIES[company][0] or identity[-1] != published.replace("-", "."):
            raise ValueError("agm_wrong_issuer_or_receipt")
        main = decode(raw_main)
        if role == "history":
            urls = [viewer_url(node) for node in nodes(main) if node["rcpNo"] == receipt
                    and normalized(node["text"]) == "5.정관에관한사항"]
            verified = identity[1] == "분기보고서" and urls == [region["url"]]
        else:
            expected = "주주총회소집공고" if role.startswith("notice") else "정기주주총회결과"
            sources = content_sources(main, receipt, "meeting_notice" if role.startswith("notice") else "meeting_result")
            index = 1 if role == "notice_articles" else 0
            verified = identity[1] == expected and len(sources) > index and sources[index] == region["url"]
        if not verified:
            raise ValueError("agm_wrong_report_or_section")
        raw = read(region["sha256"] + ".html", region["url"])
        if digest(raw) != region["sha256"]:
            raise ValueError("agm_original_changed")
        return region["url"], receipt, raw, parse_html(raw)

    companies = {}
    for company, record in spec["companies"].items():
        cycle = record["cycle"]
        notice = record["notice"]
        result = record["result"]
        proposals = notice_agendas(load(company, notice["receipt"], notice["agenda"], "notice_agenda"),
                                   meeting_date, cycle, fiscal_year)
        charter = charter_proposal(load(company, notice["receipt"], notice["articles"], "notice_articles"))
        outcomes = agenda_results(load(company, result["receipt"], result, "result"), meeting_date, cycle)
        history = [reported_history(load(company, region["receipt"], region, "history"), meeting_date, cycle)
                   for region in record["history"]]
        charter_agenda = unique(number for number, title in proposals.items() if re.match(r"2(?:-\d+)?$", number)
                                and "임기변경" in normalized(title["title"]))
        if not charter_agenda or charter_agenda not in outcomes or outcomes[charter_agenda]["method"] != "특별결의":
            raise ValueError("agm_term_vote_not_matched")
        mixed = [number for number, data in outcomes.items() if
                 any(other[1] != number and other[1] in proposals for other in AGENDA.finditer(data["title"]))]
        companies[company] = {"cycle": cycle, "charterAgenda": charter_agenda, "proposals": proposals,
                              "charter": charter, "results": outcomes, "history": history, "mixedAgendaRows": mixed}
    if refresh:
        cache.mkdir(parents=True, exist_ok=True)
        for name, raw in documents.items():
            (cache / name).write_bytes(raw)
    return {"checkedThrough": checked, "meetingDate": meeting_date, "fiscalYear": fiscal_year, "companies": companies}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--refresh", action="store_true")
    options = parser.parse_args()
    spec = json.loads(MANIFEST.read_text(encoding="utf-8"))
    snapshot = build_snapshot(spec, options.cache, options.refresh)
    write_json(options.output, snapshot)
    print(f"Verified charter proposals and announcements, AGM results and two histories per company")


if __name__ == "__main__":
    main()
