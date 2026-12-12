"""Reproduce selected event disclosure rows from their official DART originals."""
from __future__ import annotations

import argparse
from datetime import date
from functools import partial
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import parse_qs, quote, urlsplit

from audited_financial_rows import audited_notice_fields, business_equity_fields, business_income_fields, business_note_fields, field_spec
from check_public_citation_targets import audit, canonical
from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, row_cells, words
from dividend_candidates import content_sources


MANIFEST = ROOT / "research" / "public-event-sources.json"
DART = "https://dart.fss.or.kr"
TOPICS = {"investment_rumor", "facility_investment", "asset_acquisition", "regulatory_milestone", "contract_termination", "debt_offering",
          "value_plan", "director_change", "provisional_results", "annual_result_change"}


def locate_row(root, field):
    xpath = field["xpath"]
    if not xpath.startswith("/html/body/"):
        raise ValueError("event_row_path_invalid")
    originals = root.xpath(xpath)
    if len(originals) != 1:
        raise ValueError("event_row_path_not_unique")
    node = originals[0]
    cells = row_cells(node) if node.tag == "tr" else [words(node)]
    full = " | ".join(cells).strip()
    if not full:
        raise ValueError("event_row_empty")
    quotes = field.get("quotes")
    excerpt = " · ".join(quotes) if quotes else full
    if len(excerpt) > 550 or quotes and not all(canonical(part) in canonical(full) for part in quotes):
        raise ValueError("event_quote_not_proven")
    chosen = field.get("columns")
    if chosen is not None and (not chosen or any(type(n) is not int or n < 0 or n >= len(cells) for n in chosen)):
        raise ValueError("event_column_outside_row")
    value = " · ".join(cells[i] for i in chosen) if chosen is not None else excerpt
    return value, excerpt


def text_fragment(field):
    encode = lambda value: quote(value, safe="").replace("-", "%2D")
    terms = field["anchor"]
    if not 1 <= len(terms) <= 2 or any(not isinstance(value, str) or not value.strip() for value in terms):
        raise ValueError("event_anchor_invalid")
    parts = [encode(value) for value in terms]
    if prefix := field.get("prefix"):
        parts.insert(0, encode(prefix) + "-")
    if suffix := field.get("suffix"):
        parts.append("-" + encode(suffix))
    return "#:~:text=" + ",".join(parts)


def provisional_fields(root, period_end):
    """Pair each metric's current and cumulative rows under the verified table headings."""
    rows = [(node, row_cells(node)) for node in root.xpath("//tr[not(.//tr)]")]
    field = partial(field_spec, root.getroottree())
    fields = {}

    end = date.fromisoformat(period_end)
    if (end.month, end.day) not in {(3, 31), (6, 30), (9, 30), (12, 31)}:
        raise ValueError("provisional_period_end_invalid")
    units = [node for node, cells in rows if cells == ("1. 실적내용", "단위 : 백만원, %")]
    if len(units) != 1:
        raise ValueError("provisional_unit_not_verified")
    table = units[0].xpath("ancestor::table[1]")[0]
    performance = [(node, row_cells(node)) for node in table.xpath(".//tr[not(.//tr)]")]
    expected_header = ("구분", "당기실적", "전기실적", "전기대비", "전년동기실적", "전년동기대비")
    earlier_header = ("구분", "당기실적", "전기실적", "전기대비증감율(%)", "전년동기실적", "전년동기대비증감율(%)")
    headings = [i for i, (_, cells) in enumerate(performance) if cells in {expected_header, earlier_header}]
    if len(headings) != 1:
        raise ValueError("provisional_header_not_verified")
    header = headings[0]
    earlier = performance[header][1] == earlier_header
    if earlier:
        if header + 1 == len(performance):
            raise ValueError("provisional_earlier_quarter_label_missing")
        quarter = end.month // 3
        period_row, columns = performance[header + 1]
        period_labels = ((end.year, quarter), (end.year - (quarter == 1), quarter - 1 or 4), (end.year - 1, quarter))
        if len(columns) != len(period_labels) or any(
                not re.fullmatch(rf"\(\s*(?:20)?{year % 100:02d}\s*년\s*{number}\s*분기\s*\)", label)
                for label, (year, number) in zip(columns, period_labels)):
            raise ValueError("provisional_earlier_quarter_label_invalid")
        fields["period"] = field(period_row, "실적표의 당기 분기", [columns[0]], [0])
    else:
        for key, heading, month in (("period", "당기실적", end.month - 2), ("cumulativePeriod", "당기누계실적", 1)):
            start = date(end.year, month, 1).isoformat()
            matches = [node for node, cells in rows if cells == (heading, start, "~", period_end)]
            if len(matches) != 1:
                raise ValueError("provisional_period_row_invalid")
            fields[key] = field(matches[0], heading + " 기간", [heading, period_end], [1, 3])

    fields["unit"] = field(units[0], "실적 단위", ["단위 : 백만원, %"], quotes=["단위 : 백만원, %"])
    amount = re.compile(r"-?(?:\d{1,3}(?:,\d{3})+|\d+)$")
    rate = re.compile(r"(?:-|[+-]?\d+(?:\.\d+)?)$")
    flags = {"-", "흑자전환", "적자전환", "흑자지속", "적자지속"}
    current_length, cumulative_length = (7, 6) if earlier else (9, 8)
    actual_columns, cumulative_columns = ([2, 6], [1, 5]) if earlier else ([2, 7, 8], [1, 6, 7])
    prior_column = -2 if earlier else -3
    for key, metric in (("sales", "매출액"), ("profit", "영업이익"), ("netIncome", "당기순이익")):
        matches = [i for i, (_, cells) in enumerate(performance) if cells[:2] == (metric, "당해실적")]
        if len(matches) != 1 or matches[0] == len(performance) - 1:
            raise ValueError("provisional_metric_missing: " + metric)
        index = matches[0]
        current, actual = performance[index]
        cumulative, totaled = performance[index + 1]
        if (len(actual) != current_length or len(totaled) != cumulative_length or totaled[0] != "누계실적" or
                not all(amount.fullmatch(value) for value in (actual[2], actual[prior_column], totaled[1], totaled[prior_column])) or
                not all(rate.fullmatch(value) or earlier and value in flags for value in
                        (actual[actual_columns[1]], totaled[cumulative_columns[1]])) or
                not earlier and (actual[-1] not in flags or totaled[-1] not in flags)):
            raise ValueError("provisional_metric_columns_changed: " + metric)
        fields[key] = field(current, "당해 " + metric + "과 전년 동기 대비", [metric, actual[2]], actual_columns)
        fields[key + "Cumulative"] = field(cumulative, "누계 " + metric + "과 전년 동기 대비",
                                             [metric, "누계실적"], cumulative_columns)
    qualifiers = [(node, cell) for node, cells in performance for cell in cells
                  if "외부감사인의 검토를 받지 않은 자료" in cell and "잠정" in cell]
    if len(qualifiers) != 1:
        raise ValueError("provisional_review_status_unverified")
    qualifier, disclaimer = qualifiers[0]
    scope = re.search(r"잠정\s*(?:(별도|연결|개별)\s*)?영업실적입니다\.", disclaimer)
    if not scope:
        raise ValueError("provisional_statement_type_unverified")
    fields["statementBasis"] = field(qualifier, "잠정실적의 재무제표 범위", [scope[0]], quotes=[scope[0]])
    fields["warning"] = field(qualifier, "잠정실적·외부감사인 검토 여부", ["외부감사인의 검토를 받지 않은 자료"])
    return fields


def annual_result_fields(root, filing):
    """Read annual amounts under the original won unit and fiscal-year columns."""
    all_rows = [(node, row_cells(node)) for node in root.xpath("//tr[not(.//tr)]")]
    field = partial(field_spec, root.getroottree())
    headline = "3. 매출액 또는 손익구조 변동내용(단위:천원)"
    header = (headline, "당해사업연도", "직전사업연도", "증감금액", "증감비율(%)", "흑자적자전환여부")
    tables = [node for node, cells in all_rows if cells == header]
    if len(tables) != 1:
        raise ValueError("annual_result_columns_unverified")
    table = tables[0].xpath("ancestor::table[1]")[0]
    rows = [(node, row_cells(node)) for node in table.xpath(".//tr[not(.//tr)]")]

    def unique(label, size):
        candidates = [(node, cells) for node, cells in rows if len(cells) == size and cells[0] == label]
        if len(candidates) != 1:
            raise ValueError("annual_result_row_unverified: " + label)
        return candidates[0]

    end = date.fromisoformat(filing["periodEnd"])
    if (end.month, end.day) != (12, 31):
        raise ValueError("annual_result_period_unverified")
    start, start_cells = unique("- 시작일", 3)
    finish, finish_cells = unique("- 종료일", 3)
    if (start_cells[1:] != (f"{end.year}-01-01", f"{end.year - 1}-01-01") or
            finish_cells[1:] != (end.isoformat(), f"{end.year - 1}-12-31")):
        raise ValueError("annual_result_report_year_conflict")
    basis, basis_cells = unique("1. 재무제표의 종류", 2)
    if basis_cells[1] not in {"연결", "별도", "개별"}:
        raise ValueError("annual_result_basis_unverified")
    warnings = [(node, cells[0]) for node, cells in rows if len(cells) == 1 and
                "외부감사인의 감사결과 수치가 변경" in cells[0] and "감사보고서 제출" in cells[0]]
    if len(warnings) != 1:
        raise ValueError("annual_result_audit_status_unverified")
    fields = {
        "statementBasis": field(basis, "재무제표의 종류", list(basis_cells), [1]),
        "annualStart": field(start, "당해·직전 사업연도 시작일", list(start_cells[:2]), [1, 2]),
        "annualEnd": field(finish, "당해·직전 사업연도 종료일", list(finish_cells[:2]), [1, 2]),
        "unit": field(tables[0], "손익구조 표의 단위와 열", [headline], [0]),
        "warning": field(warnings[0][0], "외부감사 후 변경 가능성", ["외부감사인의 감사결과 수치가 변경"]),
    }
    money = re.compile(r"-?(?:\d{1,3}(?:,\d{3})+|\d+)$")
    rate = re.compile(r"(?:-|[+-]?\d+(?:\.\d+)?)$")
    flags = {"-", "흑자전환", "적자전환", "흑자지속", "적자지속"}
    for key, metric in (("sales", "매출액"), ("profit", "영업이익"), ("pretax", "법인세비용차감전계속사업이익"),
                        ("netIncome", "당기순이익")):
        node, cells = unique("- " + metric, 6)
        if not all(money.fullmatch(value) for value in cells[1:4]) or not rate.fullmatch(cells[4]) or cells[5] not in flags:
            raise ValueError("annual_result_amount_unverified: " + metric)
        fields[key] = field(node, metric + " 당해·직전과 공시상 증감", list(cells[:2]), [1, 2, 3, 4, 5])
    for key, label, size in (("cause", "5. 매출액 또는 손익구조 변동 주요원인", 2),
                             ("boardDate", "6. 이사회결의일(결정일)", 2), ("totalAssets", "- 자산총계", 3),
                             ("largeIssuer", "- 대규모법인여부", 2)):
        node, cells = unique(label, size)
        fields[key] = field(node, label.strip("- "), list(cells[:2]), list(range(1, size)))
    supplementary = [(node, cells) for node, cells in all_rows if len(cells) == 4 and cells[:2] == ("매출액(단위:천원)", "별도")]
    if supplementary:
        if len(supplementary) != 1 or not all(money.fullmatch(value) for value in supplementary[0][1][2:]):
            raise ValueError("annual_separate_sales_row_invalid")
        node, cells = supplementary[0]
        supplement_table = node.xpath("ancestor::table[1]")[0]
        if not any(row_cells(row) == ("구분", "재무제표", "당해 사업연도", "직전 사업연도")
                   for row in supplement_table.xpath(".//tr[not(.//tr)]")):
            raise ValueError("annual_separate_sales_columns_unverified")
        fields["separateSales"] = field(node, "별도 매출액 당해·직전", [cells[0], cells[2]], [2, 3])
    if filing["issuer"] != filing["subject"]:
        company = COMPANIES[filing["subject"]][0]
        identity = [(node, cells) for node, cells in all_rows if len(cells) == 3 and cells[0] == "자회사인" and
                    canonical(cells[1]).endswith(canonical(company)) and cells[2] == "의 주요경영사항신고"]
        if len(identity) != 1:
            raise ValueError("annual_result_subject_unverified")
        node, cells = identity[0]
        fields["reporter"] = field(node, "종속회사 신고의 대상 법인", [cells[0], cells[1]])
    return fields


def land_acquisition_fields(root, filing):
    field = partial(field_spec, root.getroottree())
    rows = [(node, row_cells(node)) for node in root.xpath("//tr[not(.//tr)]")]

    def exact(header):
        matches = [(node, cells) for node, cells in rows if cells[:-1] == header]
        if len(matches) != 1 or not matches[0][1][-1]:
            raise ValueError("land_acquisition_row_unverified: " + header[-1])
        return matches[0]

    def amount(cells):
        return re.fullmatch(r"[1-9]\d{0,2}(?:,\d{3})+", cells[-1])

    descriptors = {
        "property": ("취득물건", ("- 취득물건명",)),
        "amount": ("유형자산 취득가액(원)", ("2. 취득내역", "취득가액(원)")),
        "assets": ("자산총액(원)", ("자산총액(원)",)),
        "assetRatio": ("자산총액 대비(%)", ("자산총액대비(%)",)),
        "largeIssuer": ("대규모법인 여부", ("대규모법인여부",)),
        "counterparty": ("거래상대", ("3. 거래상대",)),
        "purpose": ("취득목적", ("4. 취득목적",)),
        "scheduled": ("취득예정일자", ("5. 취득예정일자",)),
        "decision": ("이사회결의일(결정일)", ("6. 이사회결의일(결정일)",)),
    }
    fields = {}
    for key, (label, header) in descriptors.items():
        node, cells = exact(header)
        if key in {"amount", "assets"} and not amount(cells) or key == "assetRatio" and not re.fullmatch(r"\d+\.\d{2}", cells[-1]):
            raise ValueError("land_acquisition_amount_unverified: " + key)
        if key in {"decision", "scheduled"}:
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", cells[-1]):
                raise ValueError("land_acquisition_date_unverified")
            date.fromisoformat(cells[-1])
        fields[key] = field(node, label, list(cells[-2:]), [len(cells) - 1])

    notes = {
        "basis": ("분모의 결산일·연결 범위", r"상기 자산총액은 최근 사업연도말\(20\d{2}년 12월 31일\) 현재 한국채택국제회계기준\(K-IFRS\)에 따라 작성한 연결재무제표 기준입니다\."),
        "costs": ("계약금액에 포함하는 범위", r"상기 취득금액은 제세공과금 및 부대비용을 제외한 매매계약서상의 계약금액입니다\."),
        "expected": ("취득예정일의 의미", r"상기 취득 예정일자는 잔금 지급 예정일입니다\."),
    }
    for key, (label, pattern) in notes.items():
        matches = [(node, match) for node, cells in rows for cell in cells if (match := re.search(pattern, cell))]
        if len(matches) != 1:
            raise ValueError("land_acquisition_note_unverified: " + key)
        node, match = matches[0]
        fields[key] = field(node, label, [match[0]], quotes=[match[0]])

    subject = COMPANIES[filing["subject"]][0]
    company_rows = [(node, cells) for node, cells in rows if cells[:1] == ("자회사인",)]
    if filing["issuer"] != filing["subject"]:
        if len(company_rows) != 1:
            raise ValueError("land_acquisition_reporter_unverified")
        node, cells = company_rows[0]
        if len(cells) != 3 or cells[2] != "의 주요경영사항신고" or canonical(cells[1]).removeprefix("(주)") != canonical(subject):
            raise ValueError("land_acquisition_subject_unverified")
        fields["reporter"] = field(node, "자회사 신고의 실제 대상", list(cells[:2]))
    elif company_rows:
        raise ValueError("land_acquisition_unexpected_subsidiary")
    return fields


def build_snapshot(spec, cache, refresh=False, restore=False):
    checked = date.fromisoformat(spec["checkedThrough"]).isoformat()
    if spec["schemaVersion"] != 1:
        raise ValueError("event_manifest_version")
    cache.mkdir(parents=True, exist_ok=True)
    results = []
    seen_receipts = set()
    source_specs = []
    latest_sources = {}

    def read_original(name, url):
        path = cache / name
        if refresh or restore and not path.is_file():
            if path not in latest_sources:
                latest_sources[path] = fetch(url, allowed={"dart.fss.or.kr"})
            return latest_sources[path], path
        return path.read_bytes(), path

    for filing in spec["filings"]:
        receipt = filing["receipt"]
        if not re.fullmatch(r"[0-9]{14}", receipt) or receipt in seen_receipts or filing["topic"] not in TOPICS:
            raise ValueError("event_manifest_filing_invalid")
        seen_receipts.add(receipt)
        published = date(int(receipt[:4]), int(receipt[4:6]), int(receipt[6:8])).isoformat()
        issuer, subject = filing["issuer"], filing["subject"]
        company = COMPANIES[issuer][0]
        parent_name = COMPANIES[subject][0]
        if published > checked or filing.get("periodEnd") and date.fromisoformat(filing["periodEnd"]).isoformat() > published:
            raise ValueError("event_filing_scope_invalid")
        main_url = DART + "/dsaf001/main.do?rcpNo=" + receipt
        main, _ = read_original(receipt + "-main.html", main_url)
        title = parse_html(main).xpath("normalize-space(//title)")
        if (not title.startswith(company + "/") or not filing["titleIncludes"] or
                not all(canonical(term) in canonical(title) for term in filing["titleIncludes"])):
            raise ValueError(f"event_filing_title_mismatch: {receipt}")
        filing_nodes = [node for node in nodes(decode(main)) if node["rcpNo"] == receipt]
        if filing.get("edition"):
            amended = any(re.sub(r"\s+", "", node.get("text", "")) == "정정신고(보고)" for node in filing_nodes)
            if filing["edition"] != ("amended" if amended else "original"):
                raise ValueError(f"event_filing_edition_mismatch: {receipt}")
        lineage = {viewer_url(node): node.get("text", "") for node in filing_nodes}
        lineage.update((url, lineage.get(url, "")) for url in content_sources(decode(main), receipt, ""))
        rows = []
        seen_fields = set()
        for section in filing["documents"]:
            url, digest = section["url"], section["sha256"]
            parsed = urlsplit(url)
            if ((parsed.scheme, parsed.netloc, parsed.path) != ("https", "dart.fss.or.kr", "/report/viewer.do") or url not in lineage
                    or parsed.fragment or parse_qs(parsed.query).get("rcpNo") != [receipt] or not re.fullmatch(r"[a-f0-9]{64}", digest)):
                raise ValueError(f"event_section_wrong_filing: {receipt}")
            raw, path = read_original(digest + ".html", url)
            if sha256(raw).hexdigest() != digest:
                raise ValueError(f"event_original_changed: {receipt}")
            root = parse_html(raw)
            declared = section.get("fields", {})
            if section.get("provisionalTable"):
                if filing["topic"] != "provisional_results" or declared:
                    raise ValueError("provisional_auto_extract_scope_invalid")
                declared = provisional_fields(root, filing["periodEnd"])
            if section.get("annualResultTable"):
                if filing["topic"] != "annual_result_change" or declared:
                    raise ValueError("annual_result_auto_extract_scope_invalid")
                declared = annual_result_fields(root, filing)
            if section.get("landAcquisitionTable"):
                if filing["topic"] != "asset_acquisition" or declared or canonical("유형자산취득결정") not in canonical(title):
                    raise ValueError("land_acquisition_auto_extract_scope_invalid")
                declared = land_acquisition_fields(root, filing)
            if method := section.get("auditedFinancialTable"):
                if filing["topic"] != "annual_result_change" or declared or issuer != subject:
                    raise ValueError("audited_financial_auto_extract_scope_invalid")
                if method == "notice" and filing.get("role") == "audit":
                    declared = audited_notice_fields(root, filing["periodEnd"])
                elif filing.get("role") == "business" and {"separate": "4. 재무제표", "consolidated": "2. 연결재무제표"}.get(method) == lineage[url]:
                    declared = business_income_fields(root, filing["periodEnd"], method,
                        with_costs=section.get("businessExpenseRows", False), with_income_tax=section.get("businessIncomeTaxRow", False))
                    if section.get("businessEquityRows"):
                        declared.update(business_equity_fields(root, filing["periodEnd"], method))
                else:
                    raise ValueError("audited_financial_division_unverified: " + receipt)
            if note_scope := section.get("businessNoteScope"):
                filing_note = {"consolidated": "3. 연결재무제표 주석", "separate": "5. 재무제표 주석"}
                if filing["topic"] != "annual_result_change" or filing.get("role") != "business" or declared or (
                        issuer != subject or filing_note.get(note_scope) != lineage[url]):
                    raise ValueError("business_note_division_unverified: " + receipt)
                declared = business_note_fields(root, filing["periodEnd"], note_scope, section["businessNoteTables"])
            for key, field in declared.items():
                if key in seen_fields:
                    raise ValueError(f"event_duplicate_field: {receipt} {key}")
                seen_fields.add(key)
                value, excerpt = locate_row(root, field)
                source = {"label": f"DART {company} · {field['label']}", "url": url + text_fragment(field), "excerpt": excerpt,
                          "sha256": digest, "xpath": field["xpath"]}
                rows.append({"key": key, "label": field["label"], "value": value, "source": source,
                             **{metadata: field[metadata] for metadata in ("table", "note") if metadata in field}})
                source_specs.append(("public_event", receipt, key, source["url"], field["xpath"], (), digest, path))
        if not rows:
            raise ValueError(f"event_filing_rows_missing: {receipt}")
        if issuer != subject and not any(row["key"] == "reporter" and "자회사" in row["value"] and parent_name in row["value"] for row in rows):
            raise ValueError(f"event_subsidiary_identity_unverified: {receipt}")
        results.append({key: value for key, value in filing.items() if key not in ("documents", "titleIncludes")} | {"publishedOn": published, "rows": rows})
    for path, raw in latest_sources.items():
        path.write_bytes(raw)
    failures = [row for row in audit(source_specs) if row["state"] != "matched"]
    if failures:
        raise ValueError("event_row_anchor_unverified: " + ", ".join(f"{row['receipt']}:{row['field']}:{row['state']}" for row in failures))
    return {"schemaVersion": 1, "checkedThrough": checked, "filings": results}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--expected", type=Path, help="Verify the reproduced rows against the committed snapshot.")
    cache_mode = parser.add_mutually_exclusive_group()
    cache_mode.add_argument("--refresh", action="store_true", help="Fetch every registered original from DART.")
    cache_mode.add_argument("--restore", action="store_true", help="Fetch only originals missing from the local cache.")
    options = parser.parse_args()
    spec = json.loads(MANIFEST.read_text(encoding="utf-8"))
    snapshot = build_snapshot(spec, options.cache, refresh=options.refresh, restore=options.restore)
    if options.expected and snapshot != json.loads(options.expected.read_text(encoding="utf-8")):
        raise ValueError("public_event_snapshot_mismatch")
    write_json(options.output, snapshot)
    print(f"Verified {len(snapshot['filings'])} filings and {sum(len(row['rows']) for row in snapshot['filings'])} exact event rows")


if __name__ == "__main__":
    main()
