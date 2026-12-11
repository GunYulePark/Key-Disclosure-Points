"""Enrich the public filing queue with verified regular-report correction evidence."""
from __future__ import annotations

import argparse
from calendar import monthrange
from contextlib import contextmanager
from datetime import date, datetime
from hashlib import sha256
import json
import os
import re
from urllib.parse import quote

from check_rag_parsing import local_path
from collector import COMPANIES, KST, CollectionError, collect_filings, decode, fetch, merge_filings, write_json
from dart_sections import nodes, viewer_url
from dividend_review_rows import unique
from treasury_attachment_review import FilingMenus, REGULAR_REPORT, option_values, read_listing, report_url
from treasury_holdings import DATE, compact, dates

CORRECTION_COLUMNS = ("항목", "정정요구ㆍ명령관련여부", "정정사유", "정정전", "정정후")
SEPARATE_NOTE = re.compile(r"^5\.재무제표주석[‐‑–—-](\d+)\.(.+)$")
NOTE_TITLES = {"종속기업투자": "종속기업및관계기업투자"}


def parse_html(raw):
    from lxml import etree, html

    try:
        return html.document_fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
    except etree.LxmlError as error:
        raise ValueError("official_html_unavailable") from error


def words(node):
    return " ".join(node.text_content().split())


def row_cells(row):
    return tuple(words(cell) for cell in row.xpath("./th|./td"))


def proof(url, raw, node, excerpt, *, anchor=None):
    fragment = "#:~:text=" + quote(anchor, safe="").replace("-", "%2D") if anchor else ""
    return {"url": url + fragment, "sha256": sha256(raw).hexdigest(), "xpath": node.getroottree().getpath(node),
            "excerpt": excerpt}


def read_revision_table(raw, url, report, initial_date, revised_date):
    root = parse_html(raw)
    blocks = [words(node) for node in root.xpath("./body/p | ./body/table") if words(node)]
    if len(blocks) < 2 or not compact(blocks[0]).startswith("정정신고"):
        raise ValueError("correction_heading_missing")
    if dates(DATE, blocks[1]) != [revised_date.isoformat()]:
        raise ValueError("correction_date_mismatch")
    rows = [(row, row_cells(row)) for row in root.xpath("//tr[not(.//tr)]")]
    target = unique(cells for _, cells in rows if cells and compact(cells[0]).startswith("1.정정대상공시서류:"))
    first = unique(cells for _, cells in rows if cells and compact(cells[0]).startswith("2.정정대상공시서류의최초제출일:"))
    if not target or target[-1] != report or not first or dates(DATE, first[-1]) != [initial_date.isoformat()]:
        raise ValueError("correction_original_mismatch")
    headings = tuple(compact(value) for value in CORRECTION_COLUMNS)
    header = unique(row for row, cells in rows if tuple(map(compact, cells)) == headings)
    if header is None:
        raise ValueError("correction_comparison_table_unverified")
    table = header.xpath("ancestor::table[1]")[0]
    return [
        {"field": cells[0], "order": cells[1], "reason": cells[2], "before": cells[3], "after": cells[4],
         "table": proof(url, raw, row, " | ".join(cells),
                        anchor=cells[0] if sum(cells[0] in " ".join(other) for _, other in rows) == 1 else None)}
        for row, cells in rows if row is not header and len(cells) == len(headings) and
        row.xpath("ancestor::table[1]")[0] is table and all(cells)
    ]


def read_source(main, raw, receipt, report, period_end, request):
    sections = [node for node in nodes(decode(raw)) if node["rcpNo"] == receipt]
    cover = unique(node for node in sections if compact(node["text"]) == report)
    if cover is None:
        raise ValueError("report_cover_unavailable")
    url = viewer_url(cover)
    cover_raw = request(url)
    root = parse_html(cover_raw)
    end = unique(row for row in root.xpath("//tr[not(.//tr)]")
                 if len(cells := row_cells(row)) == 2 and cells[-1] == "까지" and
                 dates(DATE, cells[0]) == [period_end.isoformat()])
    if end is None:
        raise ValueError("report_period_mismatch")
    return {"url": main, "sha256": sha256(raw).hexdigest(),
            "cover": proof(url, cover_raw, end, " | ".join(row_cells(end)))}, sections


def find_separate_note(sections, number, title):
    heading = unique(node for node in sections if compact(node["text"]) == "5.재무제표주석")
    if heading is None:
        return None
    wanted = f"{number}.{NOTE_TITLES.get(title, title)}"
    start, length = int(heading["offset"]), int(heading["length"])
    return unique(node for node in sections if compact(node["text"]) == wanted and
                  node["dcmNo"] == heading["dcmNo"] and start < int(node["offset"]) and
                  int(node["offset"]) + int(node["length"]) <= start + length)


def note_signal(section, request):
    url = viewer_url(section)
    raw = request(url)
    root = parse_html(raw)
    heading = unique(node for node in root.xpath("./body/p")
                     if compact(words(node)) == compact(section["text"]))
    if heading is None:
        raise ValueError("note_heading_mismatch")
    tables = [row_cells(row) for row in root.xpath("//tr[not(.//tr)]")]
    content_rows = [cells for cells in tables if len([cell for cell in cells if cell]) >= 2]
    paragraph = next((node for node in root.xpath(".//p") if re.match(r"^\(\d+\)\s*\S", words(node))), None)
    after = paragraph if paragraph is not None else heading
    excerpt = words(after)
    has_body = bool(content_rows or paragraph is not None)
    if not has_body and any(words(node) for node in root.xpath("./body/*") if node is not heading):
        return None
    return {"hasBody": has_body, "tableRows": len(content_rows),
            **proof(url, raw, after, excerpt, anchor=excerpt if len(excerpt) <= 140 else None)}


def enrich_rows(rows, initial_sections, corrected_sections, request):
    for item in rows:
        match = SEPARATE_NOTE.fullmatch(compact(item["field"]))
        if not match:
            yield {**item, "state": "unconfirmed"}
            continue
        number, title = match.groups()
        first = find_separate_note(initial_sections, number, title)
        updated = find_separate_note(corrected_sections, number, title)
        previous = note_signal(first, request) if first else None
        current = note_signal(updated, request) if updated else None
        insertion = (compact(item["before"]) == "내용미기재" and compact(item["after"]) == "내용기재" and
                     previous is not None and current is not None and
                     not previous["hasBody"] and current["hasBody"])
        yield {**item, "state": "verified_addition" if insertion else "unconfirmed",
               "scope": "separate_financial_notes", "initialBody": previous, "correctedBody": current}


def enrich_candidate(candidate, through, request):
    receipt = candidate["receipt_no"]
    match = REGULAR_REPORT.fullmatch(candidate["title"])
    if not match or match[1] != "기재정정" or "철" in candidate.get("after", {}).get("remarks", ""):
        raise ValueError("not_a_supported_regular_correction")
    if not re.fullmatch(r"\d{14}", receipt):
        raise ValueError("invalid_receipt")
    report, year, month = match[2], int(match[3]), int(match[4])
    period_end = date(year, month, monthrange(year, month)[1])
    issuer = COMPANIES[candidate["company_id"]][0]
    current_url = report_url(receipt)
    current_raw = request(current_url)
    versions, _, _ = read_listing(current_raw, receipt, issuer, report)
    if versions[receipt].isoformat() != candidate["date"] or not period_end <= versions[receipt] <= through:
        raise ValueError("unexpected_correction_publication_date")
    menu = FilingMenus(decode(current_raw)).menus["family"]
    visible = [option_values(attrs, label) for attrs, label in menu]
    first = unique(params["rcpNo"][0] for params, posted, marker, _ in visible
                   if marker is None and posted <= versions[receipt])
    if not first or first == receipt:
        raise ValueError("filing_original_unconfirmed")
    initial_url = report_url(first)
    initial_raw = request(initial_url)
    paired_versions, _, _ = read_listing(initial_raw, first, issuer, report)
    if paired_versions != versions:
        raise ValueError("filing_families_disagree")
    initial, initial_sections = read_source(initial_url, initial_raw, first, report, period_end, request)
    updated, updated_sections = read_source(current_url, current_raw, receipt, report, period_end, request)
    correction = unique(node for node in updated_sections if compact(node["text"]) == "정정신고(보고)")
    if not correction:
        raise ValueError("correction_statement_unavailable")
    url = viewer_url(correction)
    raw = request(url)
    rows = read_revision_table(raw, url, report, versions[first], versions[receipt])
    if not rows:
        raise ValueError("correction_rows_unavailable")
    changes = list(enrich_rows(rows, initial_sections, updated_sections, request))
    evidence = {"initialReceipt": first, "initial": initial, "updated": updated, "changes": changes}
    fingerprint_material = {"initial": first, "corrected": receipt, "changes": changes}
    fingerprint = sha256(json.dumps(fingerprint_material, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    return {"candidateId": candidate["id"], "receipt": receipt, "company": candidate["company_id"],
            "title": candidate["title"], "publishedOn": candidate["date"], "periodEnd": period_end.isoformat(),
            "evidence": evidence, "fingerprint": fingerprint,
            "state": "ready" if all(row["state"] == "verified_addition" for row in changes) else "unconfirmed"}


def scan(start, through, *, previous, now, request=fetch, companies=COMPANIES):
    pending = {item["receipt"]: item for item in (*previous.get("retainedItems", []), *previous.get("items", []))}
    problems = []
    listed = 0
    for company in companies:
        try:
            rows, _ = collect_filings(company, start.isoformat(), through.isoformat(), request=request)
        except CollectionError as error:
            problems.append({"company": company, "stage": "list", "code": str(error)})
            continue
        relevant = [row for row in rows if (match := REGULAR_REPORT.fullmatch(row["title"])) and match[1] == "기재정정"]
        _, events = merge_filings([], relevant, now)
        listed += len(events)
        for candidate in events:
            try:
                item = enrich_candidate(candidate, through, request)
            except (CollectionError, ValueError) as error:
                problems.append({"company": company, "receipt": candidate["receipt_no"], "stage": "evidence",
                                 "code": str(error)})
                continue
            receipt = item["receipt"]
            pending[receipt] = {**item, "firstSeenAt": pending.get(receipt, {}).get("firstSeenAt", now)}
    items = sorted((item for item in pending.values() if item["publishedOn"] <= through.isoformat() and
                    item["company"] in companies), key=lambda item: item["receipt"], reverse=True)
    earlier_items = [item for item in pending.values() if item not in items]
    return {"schemaVersion": 1, "start": start.isoformat(), "through": through.isoformat(),
            "lastAttemptAt": now, "listedCorrections": listed, "failures": problems,
            "lastCompleteAt": previous.get("lastCompleteAt") if problems else now, "items": items,
            **({"retainedItems": earlier_items} if earlier_items else {})}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--from", dest="start", type=date.fromisoformat, required=True)
    parser.add_argument("--through", type=date.fromisoformat, default=datetime.now(KST).date())
    parser.add_argument("--out", type=local_path, required=True)
    args = parser.parse_args()
    if args.start > args.through:
        parser.error("the start date must precede the end date")
    with snapshot_lock(args.out):
        previous = json.loads(args.out.read_text(encoding="utf-8")) if args.out.is_file() else {}
        if previous.get("schemaVersion", 1) != 1:
            parser.error("unsupported existing revision review snapshot")
        snapshot = scan(args.start, args.through, previous=previous, now=datetime.now(KST).isoformat(timespec="seconds"))
        write_json(args.out, snapshot)
    print(f"{snapshot['listedCorrections']} detected, "
          f"{sum(item['state'] == 'ready' for item in snapshot['items'])} verified, "
          f"{len(snapshot['failures'])} source failures")


@contextmanager
def snapshot_lock(output):
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.with_suffix(output.suffix + ".lock").open("a+b") as lock:
        lock.seek(0)
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        yield


if __name__ == "__main__":
    main()
