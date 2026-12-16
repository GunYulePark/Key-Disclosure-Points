"""Trace the monitored issuers' prior electronic voting guidance to the original notice."""
from __future__ import annotations

import argparse
from datetime import datetime
import json
from pathlib import Path
import re

from agm_charter_evidence import MANIFEST, filing_row, notice_agendas
from check_rag_parsing import local_path
from collector import COMPANIES, decode, digest, fetch, write_json
from disclosure_revision_review import parse_html, words
from dividend_candidates import content_sources
from dividend_review_rows import unique
from treasury_attachment_review import report_url


DAY = r"\d{4}년 \d{1,2}월 \d{1,2}일"
VOTE_PERIOD = re.compile(rf"({DAY}) (오전|오후) (\d{{1,2}})시\s*[~～]\s*({DAY}) (오전|오후) (\d{{1,2}})시")
VOTE_PURPOSE = "주주총회에 참석하지 아니하고 전자투표방식으로 의결권을 행사하시거나, 전자위임장을 수여하실 수 있습니다."
VOTE_HEADING = re.compile(r"나\. 전자투표(?: 및 전자위임장)?에 관한 사항\Z")


def date_hour(day, half, hour):
    hour_value = int(hour)
    if not 1 <= hour_value <= 12:
        raise ValueError("notice_invalid_vote_hour")
    return datetime.strptime(day, "%Y년 %m월 %d일").replace(hour=hour_value % 12 + (12 if half == "오후" else 0))


def notice_voting_document(company, case, meeting_on, fiscal_year, cache, refresh, restore=False):
    receipt = case["notice"]["receipt"]
    if not re.fullmatch(r"\d{14}", receipt):
        raise ValueError("notice_invalid_receipt")
    published_on = datetime.strptime(receipt[:8], "%Y%m%d").date().isoformat()
    original = case["notice"]["agenda"]

    def read(name, url):
        cached = cache / f"{receipt}-{name}.html"
        if refresh or restore and not cached.is_file():
            raw = fetch(url, allowed={"dart.fss.or.kr"})
            cached.write_bytes(raw)
            return raw
        return cached.read_bytes()

    main = read("main", report_url(receipt))
    title = parse_html(main).xpath("normalize-space(//title)")
    if title != f"{COMPANIES[company][0]}/주주총회소집공고/{published_on.replace('-', '.')}" or published_on >= meeting_on:
        raise ValueError("notice_wrong_issuer_or_date")
    sources = content_sources(decode(main), receipt, "meeting_notice")
    if not sources or sources[0] != original["url"]:
        raise ValueError("notice_wrong_agenda_section")
    raw = read("0", original["url"])
    if digest(raw) != original["sha256"]:
        raise ValueError("notice_original_changed")
    root = parse_html(raw)
    notice_agendas((original["url"], receipt, raw, root), meeting_on, case["cycle"], fiscal_year)
    paragraphs = [(node, words(node)) for node in root.xpath("/html/body/p")]
    purpose = unique(node for node, text in paragraphs if VOTE_PURPOSE in text)
    window = unique((node, match) for node, text in paragraphs if (match := VOTE_PERIOD.search(text)))
    heading = unique((node, line) for node, _ in paragraphs for item in node.itertext()
                     if VOTE_HEADING.fullmatch(line := " ".join(item.split())))
    if purpose is None or window is None or heading is None or purpose not in heading[0].itersiblings("p"):
        raise ValueError("notice_vote_evidence_missing")
    heading_node, heading_text = heading
    following_lines = [" ".join(item.split()) for node in heading_node.itersiblings("p") for item in node.itertext()]
    next_section = next((i for i, line in enumerate(following_lines) if line.startswith("6. ")), None)
    if next_section is None or any(line.startswith("다. ") for line in following_lines[:next_section]):
        raise ValueError("notice_vote_insertion_unverified")
    node, match = window
    start, end = date_hour(*match.groups()[:3]), date_hour(*match.groups()[3:])
    if not published_on <= start.date().isoformat() < end.date().isoformat() < meeting_on:
        raise ValueError("notice_vote_period_order")
    return {"receipt": receipt, "publishedOn": published_on, "cycle": case["cycle"],
            "heading": filing_row(original["url"], raw, root, heading_node, heading_text, heading_text, receipt),
            "purpose": filing_row(original["url"], raw, root, purpose, VOTE_PURPOSE, VOTE_PURPOSE, receipt),
            "window": {**filing_row(original["url"], raw, root, node, words(node), match[0], receipt),
                       "start": start.isoformat(timespec="minutes"), "end": end.isoformat(timespec="minutes")}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--refresh", action="store_true")
    mode.add_argument("--restore", action="store_true", help="Fetch missing DART originals only.")
    options = parser.parse_args()
    spec = json.loads(MANIFEST.read_text(encoding="utf-8"))
    if set(spec["companies"]) != set(COMPANIES):
        raise ValueError("notice_issuer_scope")
    if options.refresh or options.restore:
        options.cache.mkdir(parents=True, exist_ok=True)
    companies = {company: notice_voting_document(company, case, spec["meetingDate"], spec["fiscalYear"],
                                                options.cache, options.refresh, options.restore)
                 for company, case in spec["companies"].items()}
    write_json(options.output, {"meetingOn": spec["meetingDate"], "fiscalYear": spec["fiscalYear"], "companies": companies})


if __name__ == "__main__":
    main()
