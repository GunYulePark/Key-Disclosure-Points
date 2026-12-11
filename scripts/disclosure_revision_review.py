"""Enrich the public filing queue with verified regular-report correction evidence."""
from __future__ import annotations

import argparse
from calendar import monthrange
from contextlib import contextmanager
from datetime import date, datetime
from functools import lru_cache
from hashlib import sha256
import json
import os
import re
from urllib.parse import parse_qs, quote, urldefrag, urljoin, urlsplit
from tempfile import NamedTemporaryFile

from check_rag_parsing import local_path
from collector import COMPANIES, KST, CollectionError, collect_filings, decode, fetch, merge_filings, write_json
from dart_sections import nodes, viewer_url
from dividend_candidates import content_sources
from dividend_review_rows import unique
from treasury_attachment_review import FilingMenus, REGULAR_REPORT, option_values, read_listing, report_url
from treasury_holdings import DATE, compact, dates

CORRECTION_COLUMNS = {
    ("항목", "정정요구ㆍ명령관련여부", "정정사유", "정정전", "정정후"): ("field", "order", "reason", "before", "after"),
    ("항목", "정정사유", "정정전", "정정후"): ("field", "reason", "before", "after"),
}
SEPARATE_NOTE = re.compile(r"^5\.재무제표주석[‐‑–—-](\d+)\.(.+)$")
NOTE_TITLES = {"종속기업투자": "종속기업및관계기업투자"}
SUSPENSION_REPORT = "주요사항보고서(영업정지)"
SUSPENSION_TITLES = {
    "[기재정정]" + SUSPENSION_REPORT: "own",
    "[기재정정]" + SUSPENSION_REPORT + "(자회사의주요경영사항)": "subsidiary",
}
SUSPENSION_FIELDS = {"5.향후대책", "6.영업정지영향"}
INVESTMENT_REPORT = "신규시설투자등"
INVESTMENT_TITLES = {"[기재정정]" + INVESTMENT_REPORT: "own",
                     "[기재정정]" + INVESTMENT_REPORT + "(자회사의주요경영사항)": "subsidiary"}
INVESTMENT_FIELDS = {"2.투자내역-투자금액(원)": "투자금액(원)", "2.투자내역-자기자본대비(%)": "자기자본대비(%)",
                     "7.기타투자판단에참고할사항": "7.기타투자판단과관련한중요사항"}
ATTACHMENT_FIELD = "[첨부]자기주식보고서"
TREASURY_FIELD = "I.회사의개요-4.주식의총수등"
PAY_TOTAL_FIELD = "VIII.임원및직원등에관한사항2.임원의보수등<이사ㆍ감사전체의보수현황>"
BUSINESS_PURPOSE_FIELD = "I.회사의개요5.정관에관한사항다.정관상사업목적추가현황표"
BUSINESS_PURPOSE_HEADING = "다.정관상사업목적추가현황표"
AGM_NOTICE = "주주총회소집공고"
INQUIRY_REPORT = "조회공시요구(풍문또는보도)에대한답변(미확정)"
BUSINESS_PURPOSE_DETAILS = {
    "business_funding": ("투자와 자금소요액", "해당 사항은 영업비밀 사항으로 공시기준에 따라 기재를 생략합니다."),
    "business_relation": ("기존 사업과의 연관성", "추후 연속생산 도입까지 고려한 QbD 원천기술을 부분 확보할 수 있습니다."),
    "business_risk": ("주요 위험", "위약금(지체상금, 하자보수보증금) 및 계약해지의 위험이 있습니다."),
    "business_outlook": ("향후 추진계획", "보고서 작성 기준일 현재, 1년 이내 추진 예정사항은 없으며"),
    "business_staff": ("조직 및 인력 확보 계획", "추가확보 계획 미정"),
}
LEGACY_MONTH_NOTATION = re.compile(r"(20\d{2})년\s*(\d{1,2})년\s*(\d{1,2})일")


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


def proof(url, raw, node, excerpt, *, anchor=None, prefix=None, end=None, suffix=None):
    fragment = ""
    if anchor:
        def encoded(text):
            return quote(text, safe="").replace("-", "%2D")

        parts = [encoded(anchor)]
        if prefix:
            parts.insert(0, encoded(prefix) + "-")
        if end:
            parts.append(encoded(end))
        if suffix:
            parts.append("-" + encoded(suffix))
        fragment = "#:~:text=" + ",".join(parts)
    return {"url": url + fragment, "sha256": sha256(raw).hexdigest(), "xpath": node.getroottree().getpath(node),
            "excerpt": excerpt}


def row_anchor(cells, rows):
    label = cells[0]
    if sum(label in " ".join(other) for _, other in rows) == 1:
        return {"anchor": label}
    if len(cells) < 2:
        return {}
    beginning = " ".join(cells[1].split()[:5])
    if beginning and sum(len(other) > 1 and other[0] == label and other[1].startswith(beginning)
                         for _, other in rows) == 1:
        return {"anchor": label, "suffix": beginning}
    return {}


def correction_row_anchor(cells, rows):
    if compact(cells[0]) == PAY_TOTAL_FIELD:
        caption = "이사ㆍ감사 전체의 보수현황"
        if sum(caption in " ".join(other) for _, other in rows) == 1:
            return {"anchor": caption}
    return row_anchor(cells, rows)


def read_revision_statement(raw, url, report, initial_date, revised_date):
    root = parse_html(raw)
    blocks = [words(node) for node in root.xpath("./body/p | ./body/table") if words(node)]
    if len(blocks) < 2 or not compact(blocks[0]).startswith("정정신고"):
        raise ValueError("correction_heading_missing")
    if dates(DATE, blocks[1]) != [revised_date.isoformat()]:
        raise ValueError("correction_date_mismatch")
    rows = [(row, row_cells(row)) for row in root.xpath("//tr")]
    paragraphs = [(node, (words(node),)) for node in root.xpath("./body/p")]

    def labelled_value(prefix):
        found = unique((node, cells) for node, cells in (*rows, *paragraphs)
                       if cells and compact(cells[0]).startswith(prefix))
        if found:
            node, cells = found
            return node, cells[-1].split(":", 1)[-1].strip()

    target = labelled_value("1.정정대상공시서류:")
    first = labelled_value("2.정정대상공시서류의최초제출일:")
    report_names = {report, "주요사항보고(영업정지)"} if report == SUSPENSION_REPORT else {report}
    if not target or compact(target[1]) not in report_names or not first:
        raise ValueError("correction_original_mismatch")
    date_notation = None
    if dates(DATE, first[1]) != [initial_date.isoformat()]:
        legacy = LEGACY_MONTH_NOTATION.fullmatch(first[1])
        if first[0].tag != "p" or not legacy or tuple(map(int, legacy.groups())) != (
                initial_date.year, initial_date.month, initial_date.day):
            raise ValueError("correction_original_mismatch")
        date_notation = {"reported": first[1], "source": proof(url, raw, first[0], words(first[0]), anchor=first[1])}
    layout = unique((row, CORRECTION_COLUMNS[headings]) for row, cells in rows
                    if (headings := tuple(map(compact, cells))) in CORRECTION_COLUMNS)
    if layout is None:
        raise ValueError("correction_comparison_table_unverified")
    header, columns = layout
    table = header.xpath("ancestor::table[1]")[0]
    changes = [
        {**dict(zip(columns, cells, strict=True)), "table": proof(url, raw, row, " | ".join(cells),
                        **correction_row_anchor(cells, rows))}
        for row, cells in rows if row is not header and len(cells) == len(columns) and
        row.xpath("ancestor::table[1]")[0] is table and all(cells)
    ]
    return changes, date_notation


def read_revision_table(raw, url, report, initial_date, revised_date):
    return read_revision_statement(raw, url, report, initial_date, revised_date)[0]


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


def attachment_menu(filing, excerpt):
    root = parse_html(filing["raw"])
    menu = unique(root.xpath("//select[@id='att']"))
    return proof(filing["url"], filing["raw"], menu, excerpt) if menu is not None else None


def attached_document(entry, expected_original, request):
    link = urlsplit(entry["url"])
    query = parse_qs(link.query)
    [document] = query.get("dcmNo", [])
    if query.get("rcpNo") != [expected_original]:
        return None
    main = request(entry["url"])
    compatible = unique(node for node in nodes(decode(main)) if node["rcpNo"] == expected_original and
                        node["dcmNo"] == document and compact(node["text"]) == "자기주식보고서")
    if not compatible:
        return None
    url = viewer_url(compatible)
    raw = request(url)
    root = parse_html(raw)
    image = unique(node for node in root.xpath("//img[@src]") if "자기주식보고서" in compact(node.get("alt", "")))
    if image is None:
        return None
    asset = urljoin(url, image.get("src"))
    parsed = urlsplit(asset)
    if (parsed.scheme != "https" or parsed.netloc != "dart.fss.or.kr" or parsed.path != "/report/download.do" or
            parse_qs(parsed.query).get("dcmNo") != [document]):
        return None
    data = request(asset)
    if not data.startswith(b"\xff\xd8\xff") or not data.endswith(b"\xff\xd9"):
        return None
    return {"viewer": proof(url, raw, image, image.get("alt")), "assetUrl": asset,
            "assetSha256": sha256(data).hexdigest()}


def verify_attachment(item, pair, request):
    first, now, versions = pair["initial"], pair["current"], pair["versions"]
    first_day = versions[first["receipt"]].isoformat()
    current_day = versions[now["receipt"]].isoformat()
    backup = {"state": "unconfirmed", "scope": "treasury_attachment", **item}
    if first["files"] is None or now["files"] is None:
        return backup
    before_visible = [file for file in first["files"] if file["postedOn"] <= first_day]
    before_count = len(before_visible)
    initial = attachment_menu(first, f"{first_day}까지 공개된 자기주식보고서 첨부 항목 {before_count}개")
    available = [file for file in now["files"] if file["postedOn"] <= current_day]
    current = attachment_menu(now, f"{current_day}까지 공개된 자기주식보고서 첨부 항목 {len(available)}개")
    if not initial or not current:
        return backup
    attachments = {"initialMenu": initial, "currentMenu": current, "initialCount": before_count, "currentCount": len(available)}
    if not available:
        return {**backup, "attachment": attachments}
    newest = max(file["postedOn"] for file in available)
    entry = unique(file for file in available if file["postedOn"] == newest)
    if not entry:
        return {**backup, "attachment": attachments}
    try:
        document = attached_document(entry, first["receipt"], request)
    except (CollectionError, ValueError):
        document = None
    same_day = sum(day.isoformat() == newest for day in versions.values()) > 1
    attachment_confirmed = (not before_count and len(available) == 1 and newest > first_day and newest == current_day and
                            not same_day and compact(item["after"]).endswith("첨부") and
                            not compact(item["after"]).endswith("미첨부") and document is not None)
    return {**backup, "state": "verified_attachment" if attachment_confirmed else "unconfirmed",
            "attachment": {**attachments, "postedOn": newest, "sameDayAmbiguous": same_day, **(document or {})}}


def company_stock_section(sections):
    chapter = unique(node for node in sections if compact(node["text"]) == "I.회사의개요")
    if chapter is None:
        return None
    start, length = int(chapter["offset"]), int(chapter["length"])
    return unique(node for node in sections if compact(node["text"]) == "4.주식의총수등" and
                  node["dcmNo"] == chapter["dcmNo"] and start < int(node["offset"]) and
                  int(node["offset"]) + int(node["length"]) <= start + length)


def stock_section_proof(sections, request):
    section = company_stock_section(sections)
    if not section:
        return None
    url = viewer_url(section)
    raw = request(url)
    root = parse_html(raw)
    title = unique(node for node in root.xpath("./body/p") if compact(words(node)) == "4.주식의총수등")
    if title is None:
        return None
    return {**proof(url, raw, title, words(title), anchor=words(title)), "hasBody": True, "tableRows": 0}


def reachable(read):
    try:
        return read()
    except (CollectionError, ValueError):
        return None


def pay_total_comparison(item, correction_raw, initial_sections, corrected_sections, period_end, request):
    from compensation_review_evidence import aggregate_rows, table_near

    statement = parse_html(correction_raw)
    row, = statement.xpath(item["table"]["xpath"])
    old_cell, new_cell = row.xpath("./td[position() > last() - 2]")
    year = period_end.isoformat()
    def pay_tables(root, url, raw):
        aggregate = aggregate_rows(root, url, raw, year, legacy=True)[year[:4]]
        by_type = table_near(root, "2-2. 유형별", "백만원")
        body = tuple(map(row_cells, by_type.xpath("./thead/tr | ./tbody/tr")))
        if not body or tuple(map(compact, body[0][:3])) != ("구분", "인원수", "보수총액"):
            raise ValueError("report_pay_type_table_unavailable")
        return aggregate, body

    old_table, old_types = pay_tables(old_cell, item["table"]["url"], correction_raw)
    new_table, new_types = pay_tables(new_cell, item["table"]["url"], correction_raw)

    def pay_source(sections):
        section = unique(node for node in sections if compact(node["text"]) == "2.임원의보수등")
        if not section:
            raise ValueError("report_pay_section_unavailable")
        url = viewer_url(section)
        raw = request(url)
        aggregate, types = pay_tables(parse_html(raw), url, raw)
        return {**aggregate, "hasBody": True, "tableRows": 1}, types

    def values(row):
        return row["count"], row["total"], row["average"]

    def display(row):
        return f'{row["count"]}명 · 보수총액 {row["total"]}백만원 · 1인당 평균 {row["average"]}백만원'

    before, before_types = reachable(lambda: pay_source(initial_sections)) or (None, ())
    after, after_types = reachable(lambda: pay_source(corrected_sections)) or (None, ())
    verified = (before is not None and after is not None and values(before) == values(old_table)
                and values(after) == values(new_table) and values(before) != values(after)
                and before_types == old_types and after_types == new_types)
    return {**item, "state": "verified_update" if verified else "unconfirmed", "scope": "executive_pay_total",
            "initialBody": before, "correctedBody": after,
            "displayBefore": display(old_table), "displayAfter": display(new_table)}


def business_purpose_comparison(item, correction_raw, initial_sections, corrected_sections, request):
    def blocks(raw):
        return [node for node in parse_html(raw).xpath("./body/p | ./body/table") if words(node)]

    def purpose(nodes):
        heading = unique(node for node in nodes if compact(words(node)) == BUSINESS_PURPOSE_HEADING)
        if heading is None:
            raise ValueError("business_purpose_section_unavailable")
        return nodes[nodes.index(heading):]

    def signature(nodes):
        return tuple(compact(words(node)) for node in nodes)

    def original(sections):
        section = unique(node for node in sections if compact(node["text"]) == "5.정관에관한사항")
        if section is None:
            raise ValueError("report_business_purpose_unavailable")
        url = viewer_url(section)
        raw = request(url)
        return url, raw, purpose(blocks(raw))

    def locate(nodes, url, raw, snippet):
        match = unique(node for node in nodes if node.tag == "p" and snippet in words(node))
        if match is None:
            raise ValueError("business_purpose_evidence_unavailable")
        return {**proof(url, raw, match, snippet, anchor=snippet), "hasBody": True, "tableRows": 0}

    statement = blocks(correction_raw)
    before = unique(node for node in statement if node.tag == "p" and compact(words(node)).endswith("정정전"))
    after = unique(node for node in statement if node.tag == "p" and compact(words(node)).endswith("정정후"))
    if before is None or after is None or statement.index(before) >= statement.index(after):
        raise ValueError("business_purpose_correction_parts_unavailable")
    old_statement = purpose(statement[statement.index(before) + 1:statement.index(after)])
    new_statement = purpose(statement[statement.index(after) + 1:])
    first_url, first_raw, old_body = original(initial_sections)
    current_url, current_raw, new_body = original(corrected_sections)
    if signature(old_statement) != signature(old_body) or signature(new_statement) != signature(new_body):
        raise ValueError("business_purpose_statement_body_mismatch")
    introduced = ("신규사업과관련된투자및예상자금소요액", "기존사업과의연관성", "주요위험")
    old_text, new_text = "".join(signature(old_body)), "".join(signature(new_body))
    if not all(heading not in old_text and heading in new_text for heading in introduced):
        raise ValueError("business_purpose_additions_unconfirmed")
    old_plan = locate(old_body, first_url, first_raw, "기존 수행 완료한 용역과제 이외에")
    new_plan = locate(new_body, current_url, current_raw, BUSINESS_PURPOSE_DETAILS["business_outlook"][1])
    supporting = []
    statement_url = urldefrag(item["table"]["url"])[0]
    for field, (label, snippet) in BUSINESS_PURPOSE_DETAILS.items():
        supporting.append({"field": field, "label": label,
                           "correctedBody": locate(new_body, current_url, current_raw, snippet),
                           "correction": locate(new_statement, statement_url, correction_raw, snippet),
                           **({"initialBody": old_plan} if field == "business_outlook" else {})})
    return {**item, "state": "verified_update", "scope": "business_purpose",
            "initialBody": old_plan, "correctedBody": new_plan, "supportingRows": supporting,
            "displayBefore": "사업목적과 추가일, 추진현황, 향후 과제 참여 검토 기재",
            "displayAfter": "투자와 자금소요액 항목(영업비밀 사유로 금액 생략), 기존 사업 연관성, 주요 위험과 구체화한 추진계획 기재"}


def xbrl_metadata_statement(item, raw):
    if compact(item["reason"]) != "영문기본정보등단순정정" or (item["before"], item["after"]) != ("-", "-"):
        return None
    document = parse_html(raw)
    row = unique(document.xpath(item["table"]["xpath"]))
    note = unique(node for node in document.xpath("./body/p") if
                  "xbrl영문기본정보등에대한단순정정" in compact(words(node)).lower() and
                  "정오표는미기재" in compact(words(node)))
    if row is None or note is None:
        return None
    url = urldefrag(item["table"]["url"])[0]
    return {**item, "scope": "xbrl_metadata", "state": "unconfirmed",
            "table": proof(url, raw, row, item["table"]["excerpt"], anchor=item["reason"]),
            "statementNote": proof(url, raw, note, words(note), anchor="정오표는 미기재")}


def enrich_rows(rows, initial_sections, corrected_sections, pair, request, correction_raw, period_end):
    for item in rows:
        field = compact(item["field"])
        if field == ATTACHMENT_FIELD:
            yield verify_attachment(item, pair, request)
            continue
        if field == TREASURY_FIELD:
            yield {**item, "state": "unconfirmed", "scope": "treasury_body",
                   "initialBody": reachable(lambda: stock_section_proof(initial_sections, request)),
                   "correctedBody": reachable(lambda: stock_section_proof(corrected_sections, request))}
            continue
        if field == PAY_TOTAL_FIELD:
            pay = reachable(lambda: pay_total_comparison(item, correction_raw, initial_sections, corrected_sections,
                                                         period_end, request))
            yield pay if pay else {**item, "state": "unconfirmed", "scope": "executive_pay_total"}
            continue
        if field == BUSINESS_PURPOSE_FIELD:
            purpose = reachable(lambda: business_purpose_comparison(item, correction_raw, initial_sections,
                                                                   corrected_sections, request))
            yield purpose if purpose else {**item, "state": "unconfirmed", "scope": "business_purpose"}
            continue
        if field.upper() == "XBRL":
            statement = xbrl_metadata_statement(item, correction_raw)
            yield statement if statement else {**item, "state": "unconfirmed"}
            continue
        match = SEPARATE_NOTE.fullmatch(field)
        if not match:
            yield {**item, "state": "unconfirmed"}
            continue
        number, title = match.groups()
        first = find_separate_note(initial_sections, number, title)
        updated = find_separate_note(corrected_sections, number, title)
        previous = reachable(lambda: note_signal(first, request)) if first else None
        current = reachable(lambda: note_signal(updated, request)) if updated else None
        insertion = (compact(item["before"]) == "내용미기재" and compact(item["after"]) == "내용기재" and
                     previous is not None and current is not None and
                     not previous["hasBody"] and current["hasBody"])
        yield {**item, "state": "verified_addition" if insertion else "unconfirmed",
               "scope": "separate_financial_notes", "initialBody": previous, "correctedBody": current}


def candidate_kind(title, company):
    report = REGULAR_REPORT.fullmatch(title)
    if report and report[1] == "기재정정":
        return "regular"
    if compact(title) == "[기재정정]" + AGM_NOTICE:
        return AGM_NOTICE, "own"
    if company == "kb" and compact(title) == "[기재정정]" + INQUIRY_REPORT:
        return INQUIRY_REPORT, "own"
    for report, titles in ((SUSPENSION_REPORT, SUSPENSION_TITLES), (INVESTMENT_REPORT, INVESTMENT_TITLES)):
        ownership = titles.get(compact(title))
        if (ownership == "own" and company == "kb") or (ownership == "subsidiary" and company == "hold"):
            return report, ownership
    return None


def filing_pair(candidate, report, through, request):
    receipt = candidate["receipt_no"]
    if not re.fullmatch(r"\d{14}", receipt) or "철" in candidate.get("after", {}).get("remarks", ""):
        raise ValueError("invalid_receipt")
    issuer = COMPANIES[candidate["company_id"]][0]
    current_url = report_url(receipt)
    current_raw = request(current_url)
    versions, current_files, _ = read_listing(current_raw, receipt, issuer, report)
    if versions[receipt].isoformat() != candidate["date"] or versions[receipt] > through:
        raise ValueError("unexpected_correction_publication_date")
    menu = FilingMenus(decode(current_raw)).menus["family"]
    visible = [option_values(attrs, label) for attrs, label in menu]
    first = unique(params["rcpNo"][0] for params, posted, marker, _ in visible
                   if marker is None and posted <= versions[receipt])
    if not first or first == receipt:
        raise ValueError("filing_original_unconfirmed")
    initial_url = report_url(first)
    initial_raw = request(initial_url)
    paired_versions, initial_files, _ = read_listing(initial_raw, first, issuer, report)
    if paired_versions != versions:
        raise ValueError("filing_families_disagree")
    return {"initial": {"receipt": first, "url": initial_url, "raw": initial_raw, "files": initial_files},
            "current": {"receipt": receipt, "url": current_url, "raw": current_raw, "files": current_files},
            "versions": versions}


def regular_evidence(pair, report, period_end, request):
    first, now = pair["initial"], pair["current"]
    versions = pair["versions"]
    if period_end > versions[first["receipt"]]:
        raise ValueError("unexpected_original_publication_date")
    initial, initial_sections = read_source(first["url"], first["raw"], first["receipt"], report, period_end, request)
    updated, updated_sections = read_source(now["url"], now["raw"], now["receipt"], report, period_end, request)
    correction = unique(node for node in updated_sections if compact(node["text"]) == "정정신고(보고)")
    if not correction:
        raise ValueError("correction_statement_unavailable")
    url = viewer_url(correction)
    raw = request(url)
    rows, date_notation = read_revision_statement(raw, url, report, versions[first["receipt"]], versions[now["receipt"]])
    if not rows:
        raise ValueError("correction_rows_unavailable")
    changes = list(enrich_rows(rows, initial_sections, updated_sections, pair, request, raw, period_end))
    return {"initialReceipt": first["receipt"], "initial": initial, "updated": updated, "changes": changes,
            **({"initialDateNotation": date_notation} if date_notation else {})}


def event_content(filing, section, request):
    receipt = filing["receipt"]
    page = decode(filing["raw"])
    legacy = content_sources(page, receipt, "revision")
    if legacy:
        if len(legacy) != 1:
            raise ValueError("ambiguous_event_sections")
        body = request(legacy[0])
        return (legacy[0], body), (legacy[0], body)
    sections = [node for node in nodes(page) if node["rcpNo"] == receipt]
    body = unique(node for node in sections if compact(node["text"]) == section)
    correction = unique(node for node in sections if compact(node["text"]) == "정정신고(보고)")
    if not body:
        raise ValueError("event_body_unavailable")
    body_url = viewer_url(body)
    correction_url = viewer_url(correction) if correction else None
    return (body_url, request(body_url)), ((correction_url, request(correction_url)) if correction_url else None)


def suspension_rows(body):
    url, raw = body
    root = parse_html(raw)
    rows = [(row, row_cells(row)) for row in root.xpath("//tr[not(.//tr)]")]
    result = {}
    for field in SUSPENSION_FIELDS:
        row = unique((node, cells) for node, cells in rows if len(cells) == 2 and compact(cells[0]) == field)
        if not row:
            continue
        node, cells = row
        result[field] = (cells[1], {**proof(url, raw, node, cells[1][:150], **row_anchor(cells, rows)),
                                   "hasBody": True, "tableRows": 1})
    return result


def preceding_event(pair, candidate, report, request):
    first, now = pair["initial"], pair["current"]
    versions = pair["versions"]
    today = versions[now["receipt"]]
    prior_dates = [day for day in versions.values() if day < today]
    # A day with multiple possible preceding editions needs an independently verified time.
    same_day_has_other = sum(day == today for day in versions.values()) > 1
    prior_receipt = unique(receipt for receipt, day in versions.items() if day == max(prior_dates)) if prior_dates else None
    if prior_receipt and not same_day_has_other:
        if prior_receipt == first["receipt"]:
            return first
        prior_url = report_url(prior_receipt)
        prior_raw = request(prior_url)
        issuer = COMPANIES[candidate["company_id"]][0]
        earlier_versions, _, _ = read_listing(prior_raw, prior_receipt, issuer, report)
        if earlier_versions == versions:
            return {"receipt": prior_receipt, "url": prior_url, "raw": prior_raw}
    return None


def event_evidence(pair, prior, changes, ownership, **specific):
    first, now = pair["initial"], pair["current"]
    if not changes:
        raise ValueError("event_correction_rows_unavailable")
    return {"initialReceipt": first["receipt"], "initial": {"url": first["url"]}, "updated": {"url": now["url"]},
            **({"subsidiary": "kb"} if ownership == "subsidiary" else {}),
            "changes": changes, **({"prior": {key: prior[key] for key in ("receipt", "url")}} if prior else {}),
            **specific}


def suspension_evidence(pair, candidate, ownership, request):
    first, now = pair["initial"], pair["current"]
    versions = pair["versions"]
    prior = preceding_event(pair, candidate, SUSPENSION_REPORT, request)
    preceding = suspension_rows(event_content(prior, "영업정지", request)[0]) if prior else {}
    body, statement = event_content(now, "영업정지", request)
    if statement is None:
        raise ValueError("event_correction_statement_unavailable")
    document = parse_html(body[1])
    is_subsidiary = any("자회사인" in words(node) or "자회사의주요경영사항" in compact(words(node))
                        for node in document.xpath("//p|//tr[not(.//tr)]"))
    if (ownership == "subsidiary") != is_subsidiary:
        raise ValueError("event_issuer_scope_mismatch")
    published = suspension_rows(body)
    rows = read_revision_table(statement[1], statement[0], SUSPENSION_REPORT, versions[first["receipt"]],
                               versions[now["receipt"]])
    changes = []
    for row in rows:
        field = compact(row["field"])
        previous, current = preceding.get(field), published.get(field)
        verified = (previous and current and
                    compact(previous[0]).rstrip(".") == compact(row["before"]).rstrip(".") and
                    compact(current[0]).rstrip(".") == compact(row["after"]).rstrip("."))
        changes.append({**row, "scope": "business_suspension", "state": "verified_update" if verified else "unconfirmed",
                        "initialBody": previous[1] if previous else None,
                        "correctedBody": current[1] if current else None})
    return event_evidence(pair, prior, changes, ownership)


def investment_rows(body, ownership):
    url, raw = body
    root = parse_html(raw)
    rows = [(node, row_cells(node)) for node in root.xpath("//table//tr[not(.//tr)]")]
    subsidiary = [cells for _, cells in rows if cells and compact(cells[0]) == "자회사인"]
    if ownership == "subsidiary":
        if len(subsidiary) != 1 or len(subsidiary[0]) != 3 or normalized_subsidiary(subsidiary[0][1]) != "경보제약":
            raise ValueError("investment_wrong_subsidiary")
    elif subsidiary:
        raise ValueError("investment_wrong_issuer_scope")
    target = unique((node, cells[-1]) for node, cells in rows if len(cells) == 2 and compact(cells[0]) == "-투자대상")
    if not target:
        raise ValueError("investment_subject_unconfirmed")
    table = target[0].xpath("ancestor::table[1]")[0]
    selected = [(node, cells) for node, cells in rows if node.xpath("ancestor::table[1]")[0] is table]
    result = {}
    for field in (*INVESTMENT_FIELDS.values(), "종료일"):
        found = unique((index, node, cells) for index, (node, cells) in enumerate(selected) if
                       len(cells) >= 2 and compact(cells[-2]) == field)
        if not found:
            continue
        index, node, cells = found
        source = proof(url, raw, node, " | ".join(cells) if field == "종료일" else cells[-1][:1000],
                       anchor=cells[-2] if len(cells[-1]) > 150 else None)
        if len(cells[-1]) <= 150:
            prefix = cells[-3] if len(cells) > 2 else selected[index - 1][1][-1] if index else ""
            start, end = [quote(value, safe="").replace("-", "%2D") for value in cells[-2:]]
            prefix = quote(prefix, safe="").replace("-", "%2D")
            anchor = table.get("id") or ""
            source["url"] = url + "#" + quote(anchor, safe="") + ":~:text=" + (prefix + "-," if prefix else "") + start + "," + end
        result[field] = (cells[-1], {**source, "hasBody": True, "tableRows": 1})
    return target[1], result


def normalized_subsidiary(name):
    return compact(name).replace("㈜", "").replace("(주)", "").replace("주식회사", "")


def related_filing_statement(statement, report, revised_date):
    url, raw = statement
    root = parse_html(raw)
    heading = unique(node for node in root.xpath("//span | //p") if compact(words(node)) == "정정신고(보고)")
    if heading is None:
        raise ValueError("related_filing_correction_heading_missing")
    rows = [(node, row_cells(node)) for node in root.xpath("//table//tr[not(.//tr)]")]
    values = {}
    for label in ("정정일자", "1.정정관련공시서류", "2.정정관련공시서류제출일", "3.정정사유"):
        found = unique((node, cells) for node, cells in rows if len(cells) == 2 and compact(cells[0]) == label)
        if not found:
            raise ValueError("related_filing_correction_header_unverified")
        values[label] = found
    if (dates(DATE, values["정정일자"][1][1]) != [revised_date.isoformat()] or
            compact(values["1.정정관련공시서류"][1][1]) != report):
        raise ValueError("related_filing_wrong_correction_identity")
    header = unique(node for node, cells in rows if tuple(map(compact, cells)) == ("정정항목", "정정전", "정정후"))
    if header is None:
        raise ValueError("related_filing_correction_comparison_unverified")
    table = header.xpath("ancestor::table[1]")[0]
    node, reference = values["2.정정관련공시서류제출일"]
    declared_dates = dates(DATE, reference[1])
    if len(declared_dates) != 1:
        raise ValueError("related_filing_reference_date_unverified")
    declared = {"date": declared_dates[0], "source": proof(url, raw, node, " | ".join(reference), anchor=reference[0])}
    reason = values["3.정정사유"][1][1]
    changes = [{"field": cells[0], "before": cells[1], "after": cells[2], "reason": reason,
                "table": proof(url, raw, row, " | ".join(cells), anchor=cells[0])}
               for row, cells in rows if row is not header and len(cells) == 3 and all(cells)
               and row.xpath("ancestor::table[1]")[0] is table]
    return changes, declared


def investment_evidence(pair, candidate, ownership, request):
    prior = preceding_event(pair, candidate, INVESTMENT_REPORT, request)
    previous_target, preceding = investment_rows(event_content(prior, INVESTMENT_REPORT, request)[0], ownership) if prior else (None, {})
    body, statement = event_content(pair["current"], INVESTMENT_REPORT, request)
    if statement is None:
        raise ValueError("investment_correction_statement_unavailable")
    target, published = investment_rows(body, ownership)
    if prior and compact(target) != compact(previous_target):
        raise ValueError("investment_subject_mismatch")
    versions = pair["versions"]
    rows, declared = related_filing_statement(statement, INVESTMENT_REPORT, versions[pair["current"]["receipt"]])
    changes = []
    for row in rows:
        field = INVESTMENT_FIELDS.get(compact(row["field"]))
        previous, current = preceding.get(field), published.get(field)
        verified = (previous and current and compact(previous[0]) == compact(row["before"]) and
                    compact(current[0]) == compact(row["after"]))
        changes.append({**row, "scope": "facility_investment", "state": "verified_update" if verified else "unconfirmed",
                        "initialBody": previous[1] if previous else None, "correctedBody": current[1] if current else None})
    matches_earlier = any(declared["date"] == versions[version["receipt"]].isoformat()
                          for version in (pair["initial"], prior) if version is not None)
    deadline = published.get("종료일")
    notice = published.get("7.기타투자판단과관련한중요사항")
    return event_evidence(pair, prior, changes, ownership,
                          **({"referenceDateMismatch": declared} if not matches_earlier else {}),
                          **({"investmentDeadline": {"date": deadline[0], "source": deadline[1]}}
                             if deadline and dates(DATE, deadline[0]) == [deadline[0]]
                             and notice and "종료일은투자완료예상일" in compact(notice[0]) else {}))


def revision_fingerprint(receipt, evidence):
    comparable = []
    for change in evidence["changes"]:
        if attachment := change.get("attachment"):
            # The DART list can accumulate entries published after this review's cutoff.
            comparable.append({**change, "attachment": {key: value for key, value in attachment.items()
                                                        if key not in {"initialMenu", "currentMenu"}}})
        else:
            comparable.append(change)
    material = {"initial": evidence["initialReceipt"], "corrected": receipt, "changes": comparable,
                **{key: evidence[key] for key in ("referenceDateMismatch", "investmentDeadline", "initialDateNotation")
                   if key in evidence}}
    return sha256(json.dumps(material, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def enrich_candidate(candidate, through, request):
    kind = candidate_kind(candidate["title"], candidate["company_id"])
    cycle = None
    if kind == "regular":
        match = REGULAR_REPORT.fullmatch(candidate["title"])
        report, year, month = match[2], int(match[3]), int(match[4])
        period_end = date(year, month, monthrange(year, month)[1])
        pair = filing_pair(candidate, report, through, request)
        evidence = regular_evidence(pair, report, period_end, request)
    elif kind:
        period_end = None
        report, ownership = kind
        pair = filing_pair(candidate, report, through, request)
        if report == AGM_NOTICE:
            from agm_vote_notice_correction import agm_notice_evidence
            agm = agm_notice_evidence(pair, request)
            if agm is None:
                return None
            period_end, cycle, evidence = agm
        elif report == INQUIRY_REPORT:
            from inquiry_reply_correction import inquiry_reply_evidence
            evidence = inquiry_reply_evidence(pair, request)
        else:
            enrich = suspension_evidence if report == SUSPENSION_REPORT else investment_evidence
            evidence = enrich(pair, candidate, ownership, request)
    else:
        raise ValueError("not_a_supported_correction")
    receipt = candidate["receipt_no"]
    changes = evidence["changes"]
    return {"candidateId": candidate["id"], "receipt": receipt, "company": candidate["company_id"],
            "title": candidate["title"], "publishedOn": candidate["date"], "periodEnd": period_end.isoformat() if period_end else None,
            **({"fiscalCycle": cycle} if cycle else {}),
            "evidence": evidence, "fingerprint": revision_fingerprint(receipt, evidence),
            "state": "ready" if "referenceDateMismatch" not in evidence and all(row["state"] in {"verified_addition", "verified_update", "verified_attachment"}
                                    for row in changes) else "unconfirmed"}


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
        relevant = [row for row in rows if candidate_kind(row["title"], company)]
        _, events = merge_filings([], relevant, now)
        listed += len(events)
        for candidate in events:
            try:
                item = enrich_candidate(candidate, through, request)
            except (CollectionError, ValueError) as error:
                problems.append({"company": company, "receipt": candidate["receipt_no"], "stage": "evidence",
                                 "code": str(error)})
                continue
            if item is not None:
                receipt = item["receipt"]
                pending[receipt] = {**item, "firstSeenAt": pending.get(receipt, {}).get("firstSeenAt", now)}
    items = sorted((item for item in pending.values() if item["publishedOn"] <= through.isoformat() and
                    item["company"] in companies), key=lambda item: item["receipt"], reverse=True)
    earlier_items = [item for item in pending.values() if item not in items]
    return {"schemaVersion": 1, "start": start.isoformat(), "through": through.isoformat(),
            "lastAttemptAt": now, "listedCorrections": listed, "failures": problems,
            "lastCompleteAt": previous.get("lastCompleteAt") if problems else now, "items": items,
            **({"retainedItems": earlier_items} if earlier_items else {})}


def archived_viewer(request, cache):
    cache.mkdir(parents=True, exist_ok=True)
    cached_request = lru_cache(maxsize=48)(request)

    def read(url):
        raw = cached_request(url)
        parsed = urlsplit(url)
        if parsed.scheme == "https" and parsed.netloc == "dart.fss.or.kr" and parsed.path == "/report/viewer.do":
            digest = sha256(raw).hexdigest()
            destination = cache / (digest + ".html")
            if not destination.is_file() or sha256(destination.read_bytes()).hexdigest() != digest:
                with NamedTemporaryFile(dir=cache, prefix=".viewer-", suffix=".tmp", delete=False) as output:
                    temporary = output.name
                    output.write(raw)
                os.replace(temporary, destination)
        return raw
    return read


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--from", dest="start", type=date.fromisoformat, required=True)
    parser.add_argument("--through", type=date.fromisoformat, default=datetime.now(KST).date())
    parser.add_argument("--out", type=local_path, required=True)
    parser.add_argument("--raw-cache", type=local_path, help="Keep the verified DART viewer responses from this run")
    args = parser.parse_args()
    if args.start > args.through:
        parser.error("the start date must precede the end date")
    with snapshot_lock(args.out):
        previous = json.loads(args.out.read_text(encoding="utf-8")) if args.out.is_file() else {}
        if previous.get("schemaVersion", 1) != 1:
            parser.error("unsupported existing revision review snapshot")
        request = archived_viewer(fetch, args.raw_cache) if args.raw_cache else fetch
        snapshot = scan(args.start, args.through, previous=previous, now=datetime.now(KST).isoformat(timespec="seconds"),
                        request=request)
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
