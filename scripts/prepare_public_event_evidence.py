"""Reproduce selected event disclosure rows from official DART and KIND originals."""
from __future__ import annotations

import argparse
from datetime import date
from functools import partial
from hashlib import sha256
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from time import monotonic, sleep
from urllib.parse import parse_qs, quote, urlsplit

from audited_financial_rows import audited_notice_fields, business_equity_fields, business_income_fields, business_note_fields, field_spec
from check_public_citation_targets import audit, canonical, locator_state, source_blocks, source_tree
from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, CollectionError, decode, fetch, write_json
from dart_sections import cover_period_end, nodes, viewer_url
from disclosure_revision_review import parse_html, related_filing_statement, row_cells, words
from dividend_candidates import content_sources
from public_filing_candidates import matches_receipt_publication
from public_kind_mirrors import verified_kind_body, verifies_kind_location
from treasury_attachment_review import FilingMenus, option_values, read_listing
from treasury_holdings import compact


MANIFEST = ROOT / "research" / "public-event-sources.json"
CENTRAL_PRIORITY_MANIFEST = ROOT / "research" / "central-priority-filing-sources.json"
DART = "https://dart.fss.or.kr"
TOPICS = {"investment_rumor", "facility_investment", "asset_acquisition", "regulatory_milestone", "contract_termination", "debt_offering",
          "value_plan", "director_change", "provisional_results", "annual_result_change", "marketing_approval", "land_progress", "contract_signing",
          "treasury_trust", "bonus_issue", "separate_investment_note", "cp_operations", "agm_convocation",
          "subsidiary_dividend", "archived_annual_report", "dividend_record_date", "suspension_correction", "agm_notice",
          "treasury_disposal_decision", "treasury_disposal_result"}
APPROVAL_REPORT = "투자판단관련주요경영사항"
MFDS_HOST = "nedrug.mfds.go.kr"


def locate_row(root, field):
    xpath = field["xpath"]
    if not xpath.startswith("/html/body/"):
        raise ValueError("event_row_path_invalid")
    originals = root.xpath(xpath)
    if len(originals) != 1:
        raise ValueError("event_row_path_not_unique")
    node = originals[0]
    if header := field.get("tableHeader"):
        table, = node.xpath("ancestor::table[1]")
        headers = table.xpath("./thead/tr")
        if len(headers) != 1 or list(row_cells(headers[0])) != header:
            raise ValueError("event_table_header_changed")
        if context := field.get("tableContext"):
            previous = table.getprevious()
            facts = [canonical(words(row)) for row in previous.xpath("./tbody/tr")] if previous is not None else []
            if previous is None or previous.tag != "table" or not all(canonical(value) in facts for value in (
                    context["statement"], context["period"], f"(단위 : {context['unit']})")):
                raise ValueError("event_table_context_changed")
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


def verify_trust_amounts(root, section, fields):
    def text(path):
        return canonical(" ".join(words(node) for node in root.xpath(path))).replace(" ", "")

    checks = {
        "trustProgress": ("3. 신탁계약을 통한 해당법인 발행주식 취득내용", "table[2]", ("취득수량", "총가액"), "(단위:원,주)", [2, 5]),
        "trustResult": ("4. 신탁계약을 통한 해당법인 발행주식 취득ㆍ처분 현황", "table[2]", ("취득", "금액(a)", "비율(a/b)"),
                        "(단위:원,주,%)", [2, 3, 4]),
        "trustAmounts": ("5. 신탁계약을 통한 취득 예정 내용과 실제 취득 내용의 일치 여부", "table", ("취득예정금액(원)", "취득가액총액(원)", "취득예정금액미달여부"),
                         None, [0, 2, 4]),
        "trustHolding": ("6. 신탁계약등 해지후 자기주식등 보유현황", "table[2]", ("법제165조의3의규정에의한보유상황(a)", "수량"),
                         "(단위:백만원,주,%)", [1]),
    }
    for key in fields.keys() & checks.keys():
        expected, table, headers, unit, columns = checks[key]
        field = fields[key]
        if (section != expected or not field["xpath"].startswith(f"/html/body/{table}/tbody/") or
                field.get("columns") != columns or not all(header in text(f"/html/body/{table}/thead") for header in headers) or
                unit and unit not in text("/html/body/table[1]")):
            raise ValueError(f"event_trust_amount_columns_unverified: {key}")


def verify_trust_limit(root, section, fields):
    limit_fields = {
        "trustLimitBasis": "소계(가-나-다-라)",
        "trustLimitAcquired": "2. 직전 사업연도말 이후 자기주식 취득금액",
        "trustLimitDividend": "3. 직전 사업연도말 이후 정기주주총회에서",
        "trustLimitInterim": "4. 직전 사업연도말 이후 이사회에서 결의된",
        "trustLimitContract": "5. 신탁계약의 계약금액",
        "trustLimitDisposal": "6. 직전 사업연도말 이후 자기주식 처분시",
        "trustLimit": "자기주식 취득금액 한도(1-2-3-4-5+6)",
    }
    compact_text = lambda text: canonical(text).replace(" ", "")
    for key in fields.keys() & limit_fields.keys():
        field = fields[key]
        row, = root.xpath(field["xpath"])
        table = row.getparent().getparent()
        title, = table.xpath("preceding-sibling::table[1]")
        note, = table.xpath("following-sibling::p[1]")
        cols, = table.xpath("thead/tr")
        cells = row_cells(row)
        if (section != "자기주식취득 신탁계약 체결 결정" or "자기주식취득금액한도" not in compact_text(words(title))
                or tuple(map(compact_text, row_cells(cols))) != ("항목", "금액")
                or "'원'단위" not in compact_text(words(note))
                or field.get("columns") != [1] or len(cells) != 2
                or not compact_text(cells[0]).startswith(compact_text(limit_fields[key]))
                or not re.fullmatch(r"(?:-|\d{1,3}(?:,\d{3})*|\d+)", cells[1])):
            raise ValueError(f"event_trust_limit_unverified: {key}")


def verify_director_fields(root, fields):
    for key in fields.keys() & {"directorTotalTenure", "directorFormerRole", "directorCurrentRole"}:
        field = fields[key]
        row, = root.xpath(field["xpath"])
        header, = row.getparent().getparent().xpath("thead/tr")
        columns = tuple(canonical(cell).replace(" ", "") for cell in row_cells(header))
        if columns[5:8] != ("임기", "사외이사총재직기간(현임기포함)", "주요경력및현직"):
            raise ValueError("event_director_columns_unverified")
        if key == "directorTotalTenure":
            if field.get("columns") != [6]:
                raise ValueError("event_director_tenure_column_unverified")
        else:
            prefix = "前)" if key == "directorFormerRole" else "現)"
            career = canonical(row_cells(row)[7])
            if not all(quote.startswith(prefix) and canonical(quote) in career for quote in field.get("quotes", [])) or not field.get("quotes"):
                raise ValueError("event_director_role_unverified")


def verify_director_resolution_fields(root, fields):
    for key, field in fields.items():
        name = field["director"]["name"]
        status = field["director"]["status"]
        row, = root.xpath(field["xpath"])
        cells = row_cells(row)
        agenda, candidate, outcome = field["quotes"]
        if status == "가결":
            confirmed = cells[:4] == (agenda, "보통결의", candidate, outcome)
        else:
            confirmed = status == "원안대로 승인" and canonical(f"{agenda} : {candidate} ▶ {outcome}") in canonical(words(row))
        if not key.startswith("directorResolution:") or outcome != status or "사외이사" not in candidate or name not in candidate or not confirmed:
            raise ValueError("event_director_resolution_unverified")


def verify_director_pairs(filings):
    by_receipt = {filing["receipt"]: filing for filing in filings}
    for result in (item for item in filings if item.get("role") == "director_agm_result"):
        notice = by_receipt[result["directorNotice"]]
        appointments = {row["director"]["name"] if "director" in row else row["value"].split(" · ")[0]
                        for row in notice["rows"] if row["key"] == "appointment" or row["key"].startswith("directorAppointment:")}
        if (notice["topic"] != "director_change" or notice["issuer"] != result["issuer"] or notice["subject"] != result["subject"] or
                notice["publishedOn"] != result["publishedOn"] or not {row["director"]["name"] for row in result["rows"]} <= appointments):
            raise ValueError("event_director_notice_pair_unverified")


def director_appointment_fields(root):
    def compact_cells(row):
        return tuple(canonical(cell).replace(" ", "") for cell in row_cells(row))

    expected = ("성명", "출생년월", "성별", "선임구분", "임기시작일", "임기", "사외이사총재직기간(현임기포함)", "주요경력및현직")
    table, = [heading.getparent().getparent() for heading in root.xpath("//table/thead/tr") if compact_cells(heading) == expected]
    title, = table.xpath("preceding-sibling::table[1]")
    if "사외이사신규선임ㆍ재선임" not in canonical(words(title)).replace(" ", ""):
        raise ValueError("event_director_appointment_table_unverified")

    tree = root.getroottree()
    fields = {}
    for index, row in enumerate(table.xpath("tbody/tr"), 1):
        name, _, _, status, start, term, tenure, _ = row_cells(row)
        if not name or status not in {"신규", "재선임"} or not term or not tenure:
            raise ValueError("event_director_appointment_row_unverified")
        base = {"xpath": tree.getpath(row), "director": {"name": name, "status": status}}
        identity = {"anchor": [name, start]}
        fields[f"directorAppointment:{index}"] = {**base, **identity, "label": "선임 구분과 임기 시작일",
                                                  "columns": [3, 4], "quotes": [name, status, start]}
        fields[f"directorTerm:{index}"] = {**base, **identity, "label": "임기", "columns": [5], "quotes": [term]}
        fields[f"directorTotalTenure:{index}"] = {**base, **identity, "label": "사외이사 총 재직기간(현 임기 포함)",
                                                  "columns": [6], "quotes": [tenure]}
        career_cell, = row.xpath("./td[8]")
        entries = director_career_lines(career_cell)
        for key, label, marker in (("directorFormerRole", "공시 기재 전직", r"前\)|\(전\)"),
                                   ("directorCurrentRole", "공시 기재 현직", r"現\)|\(현\)")):
            quotes = [entry for entry in entries if re.match(rf"^(?:-\s*)?(?:{marker})\s*\S", entry)]
            if quotes:
                anchor = re.sub(rf"^(?:-\s*)?(?:{marker})\s*", "", quotes[0])
                fields[f"{key}:{index}"] = {**base, "label": label, "anchor": [anchor], "quotes": quotes}
    return fields


SUBSIDIARY_NOTE = "11. 종속기업 및 관계기업투자"


def subsidiary_note_fields(root, method):
    heading, = root.xpath("/html/body/p[2]")
    if words(heading) != SUBSIDIARY_NOTE:
        raise ValueError("subsidiary_note_heading_unverified")
    tree = root.getroottree()
    if method == "omitted":
        if canonical(words(root.find("body"))) != canonical(SUBSIDIARY_NOTE):
            raise ValueError("subsidiary_notes_contain_rows")
        return {"initialNoteHeading":{"label":"별도 재무제표 주석 11 제목", "xpath":tree.getpath(heading), "anchor":[SUBSIDIARY_NOTE]}}

    tables = root.xpath("/html/body/table[1]/tbody/tr/td/table[1]")
    table, = tables
    headings = tuple(row_cells(row) for row in table.xpath("./thead/tr"))
    if headings != (("(단위: 천원)",), ("회사명", "소재지", "당분기말", "전기말"),
                    ("지분율(%)", "취득원가", "장부금액", "지분율(%)", "취득원가", "장부금액")):
        raise ValueError("subsidiary_note_table_columns_unverified")
    fields = {}
    for row in table.xpath("./tbody/tr"):
        name, location, ownership, cost, book, prior_ownership, prior_cost, prior_book = row_cells(row)
        if canonical(name).replace(" ", "") == "합계":
            continue
        if not name or not location or not all(re.fullmatch(r"\d+(?:\.\d+)?|-", value) for value in (ownership, prior_ownership)) or not all(
                re.fullmatch(r"\d{1,3}(?:,\d{3})*|-", value) for value in (cost, book, prior_cost, prior_book)):
            raise ValueError("subsidiary_note_amount_unverified")
        alias = re.sub(r"^㈜|\(\*\d+\)$", "", name)
        fields[f"subsidiaryPosition:{len(fields) + 1}"] = {"label":"별도 주석 11 · 종속기업 지분과 장부금액",
            "xpath":tree.getpath(row), "anchor":[f"{name} {location} {ownership}", book],
            "investment":{"name":alias, "location":location, "unit":"천원",
                "current":{"ownership":ownership, "cost":cost, "book":book},
                "prior":{"ownership":prior_ownership, "cost":prior_cost, "book":prior_book}}}
    return fields


def director_career_lines(node):
    def pieces(element):
        if element.text:
            yield element.text
        for child in element:
            if child.tag == "br":
                yield "\n"
            elif isinstance(child.tag, str):
                yield from pieces(child)
            if child.tail:
                yield child.tail

    return [" ".join(line.split()) for line in "".join(pieces(node)).splitlines()]


def verify_debt_fund_use(root, period_end, fields):
    def cells(path):
        row, = root.xpath(path)
        return tuple(canonical(cell).replace(" ", "") for cell in row_cells(row))

    usage = root.xpath(fields["useDebt41"]["xpath"])[0].getparent().getparent()
    unused = root.xpath(fields["useBalance"]["xpath"])[0].getparent().getparent()
    for table in (usage, unused):
        basis, = table.xpath("preceding-sibling::table[1]/tbody/tr")
        period = date.fromisoformat(period_end).strftime("%Y년%m월%d일")
        if period not in "".join(row_cells(basis)).replace(" ", "") or "단위:백만원" not in "".join(row_cells(basis)).replace(" ", ""):
            raise ValueError("event_debt_use_basis_unverified")
    top, sub = usage.xpath("./thead/tr")
    if row_cells(top)[3:5] != ("증권신고서 등의 자금사용 계획", "실제 자금사용 내역") or row_cells(sub) != ("사용용도", "조달금액", "사용내용", "사용금액"):
        raise ValueError("event_debt_use_columns_unverified")
    for key, expected in (("useDebt41", "제4-1회"), ("useOperations42", "제4-2회"), ("useAcquisition42", "제4-2회")):
        if cells(fields[key]["xpath"])[1] != expected or fields[key]["columns"] != [4, 6]:
            raise ValueError("event_debt_use_tranche_unverified")
    balance, = unused.xpath("./thead/tr[2]")
    if row_cells(balance) != ("원금", "평가금액") or fields["useBalance"]["columns"] != [1, 2]:
        raise ValueError("event_debt_use_balance_unverified")
    for key, instrument in (("useMMF", "MMF"), ("useOcio", "OCIO"), ("useKodex", "KODEX"), ("useRP", "RP")):
        field = fields[key]
        product, = root.xpath(field["xpath"])
        if (product.getparent().getparent() is not unused or field["columns"] != [2, 3]
                or not row_cells(product)[1].startswith(instrument)):
            raise ValueError(f"event_debt_instrument_unverified: {key}")


def verify_bonus_periods(root, filing, section, fields):
    year = int(filing["bonusYear"])
    if totals := fields.get("bonusTotals"):
        header, = root.xpath("/html/body/table[2]/thead/tr")
        totals_row, = root.xpath(totals["xpath"])
        if (section != "3. 자본금 변동사항" or filing.get("periodEnd") != f"{year}-03-31" or totals["columns"] != [3, 2]
                or row_cells(header)[2:4] != (f"제13기({year}년 1분기)", f"제12기({year - 1}년말)")
                or row_cells(totals_row)[:2] != ("보통주", "발행주식총수")):
            raise ValueError("event_bonus_share_count_basis_unverified")
    if fields.keys() & {"bonusPriorTotal", "bonusFractions"}:
        expected = f"{year}년 03월 31일" if "bonusFractions" in fields else f"{year - 1}년 12월 31일"
        period, = root.xpath("/html/body/table[1]/tbody/tr")
        if (section != "4. 주식의 총수 등" or row_cells(period)[1:] != (expected, ")", "(단위 : 주, %)")):
            raise ValueError("event_bonus_period_unverified")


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


def annual_result_fields(root, filing, period_reference=None):
    """Read annual amounts under the original won unit and fiscal-year columns."""
    all_rows = [(node, row_cells(node)) for node in root.xpath("//tr[not(.//tr)]")]
    field = partial(field_spec, root.getroottree())
    current = "3. 매출액 또는 손익구조 변동내용(단위:천원)"
    earlier = "2. 매출액 또는 손익구조 변동내용(단위:천원)"
    columns = ("당해사업연도", "직전사업연도", "증감금액", "증감비율(%)")
    headers = {(current, *columns, "흑자적자전환여부"), (earlier, *columns)}
    tables = [(node, cells) for node, cells in all_rows if cells in headers]
    if len(tables) != 1:
        raise ValueError("annual_result_columns_unverified")
    header_node, header = tables[0]
    headline, legacy = header[0], header[0] == earlier
    table = header_node.xpath("ancestor::table[1]")[0]
    rows = [(node, row_cells(node)) for node in table.xpath(".//tr[not(.//tr)]")]

    def unique(label, size):
        candidates = [(node, cells) for node, cells in rows if len(cells) == size and cells[0] == label]
        if len(candidates) != 1:
            raise ValueError("annual_result_row_unverified: " + label)
        return candidates[0]

    end = date.fromisoformat(filing["periodEnd"])
    if (end.month, end.day) != (12, 31):
        raise ValueError("annual_result_period_unverified")
    if legacy != bool(period_reference):
        raise ValueError("annual_result_period_source_unverified")
    basis, basis_cells = unique("1. 재무제표의 종류", 2)
    if basis_cells[1] not in {"연결", "별도", "개별"}:
        raise ValueError("annual_result_basis_unverified")
    warnings = [(node, cells[0]) for node, cells in rows if len(cells) == 1 and
                "외부감사인의 감사결과 수치가 변경" in cells[0] and "감사보고서 제출" in cells[0]]
    if len(warnings) != 1:
        raise ValueError("annual_result_audit_status_unverified")
    fields = {"statementBasis": field(basis, "재무제표의 종류", list(basis_cells), [1])}
    if not legacy:
        start, start_cells = unique("- 시작일", 3)
        finish, finish_cells = unique("- 종료일", 3)
        if (start_cells[1:] != (f"{end.year}-01-01", f"{end.year - 1}-01-01") or
                finish_cells[1:] != (end.isoformat(), f"{end.year - 1}-12-31")):
            raise ValueError("annual_result_report_year_conflict")
        fields["annualStart"] = field(start, "당해·직전 사업연도 시작일", list(start_cells[:2]), [1, 2])
        fields["annualEnd"] = field(finish, "당해·직전 사업연도 종료일", list(finish_cells[:2]), [1, 2])
    fields["unit"] = field(header_node, "손익구조 표의 단위와 열", [headline], [0])
    fields["warning"] = field(warnings[0][0], "외부감사 후 변경 가능성", ["외부감사인의 감사결과 수치가 변경"])
    money = re.compile(r"-?(?:\d{1,3}(?:,\d{3})+|\d+)$")
    rate = re.compile(r"(?:-|[+-]?\d+(?:\.\d+)?)$")
    flags = {"-", "흑자전환", "적자전환", "흑자지속", "적자지속"}
    financials = {}
    for key, metric in (("sales", "매출액"), ("profit", "영업이익"), ("pretax", "법인세비용차감전계속사업이익"),
                        ("netIncome", "당기순이익")):
        node, cells = unique("- " + metric, len(header))
        if not all(money.fullmatch(value) for value in cells[1:4]) or not rate.fullmatch(cells[4]) or not legacy and cells[5] not in flags:
            raise ValueError("annual_result_amount_unverified: " + metric)
        fields[key] = field(node, metric + " 당해·직전과 공시상 증감", list(cells[:2]), list(range(1, len(header))))
        financials[key] = cells[1:3]
    if legacy:
        verify_annual_period_reference(filing, period_reference, financials, basis_cells[1])
    cause, board = (4, 5) if legacy else (5, 6)
    for key, label, size in (("cause", f"{cause}. 매출액 또는 손익구조 변동 주요원인", 2),
                             ("boardDate", f"{board}. 이사회결의일(결정일)", 2), ("totalAssets", "- 자산총계", 3),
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


def verify_annual_period_reference(filing, audit, financials, basis):
    if (audit["role"] != "audit" or audit["issuer"] != filing["subject"] or audit["subject"] != filing["subject"] or
            audit["periodEnd"] != filing["periodEnd"] or audit["receipt"] <= filing["receipt"]):
        raise ValueError("annual_result_period_reference_mismatch")
    scope = "consolidated" if basis == "연결" else "separate"
    def integer(value):
        return int(value.replace(",", ""))

    for name in ("sales", "profit"):
        proven, = (row["value"] for row in audit["rows"] if row["key"] == scope + name.capitalize())
        values = [integer(value) for value in proven.split(" · ")]
        reported = [integer(value) for value in financials[name]]
        rounded = [((abs(amount) + 500) // 1000) * (-1 if amount < 0 else 1) for amount in values]
        if rounded != reported:
            raise ValueError("annual_result_period_values_mismatch: " + name)


def event_reporter_field(root, rows, filing):
    subject = COMPANIES[filing["subject"]][0]
    matches = [(node, cells) for node, cells in rows if cells[:1] == ("자회사인",)]
    if filing["issuer"] == filing["subject"]:
        if matches:
            raise ValueError("event_unexpected_subsidiary")
        return {}
    if len(matches) != 1:
        raise ValueError("event_reporter_unverified")
    node, cells = matches[0]
    if len(cells) != 3 or cells[2] != "의 주요경영사항신고" or canonical(cells[1]).removeprefix("(주)") != canonical(subject):
        raise ValueError("event_subject_unverified")
    return {"reporter": field_spec(root.getroottree(), node, "자회사 신고의 실제 대상", list(cells[:2]))}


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

    fields.update(event_reporter_field(root, rows, filing))
    return fields


def marketing_approval_fields(root, filing, main, url, raw, family_bodies):
    field = partial(field_spec, root.getroottree())
    rows = [(node, row_cells(node)) for node in root.xpath("//tr[not(.//tr)]")]
    receipt = filing["receipt"]
    company = COMPANIES[filing["issuer"]][0]
    family, _, _ = read_listing(main, receipt, company, APPROVAL_REPORT)
    menu = [option_values(attrs, label) for attrs, label in FilingMenus(decode(main)).menus["family"]]
    original = [params["rcpNo"][0] for params, _, marker, _ in menu if marker is None]
    if len(original) != 1 or (filing.get("edition") == "original") != (original[0] == receipt):
        raise ValueError("marketing_approval_edition_unverified")

    def row(label):
        matches = [(node, cells) for node, cells in rows if len(cells) == 2 and cells[0] == label]
        if len(matches) != 1:
            raise ValueError("marketing_approval_row_unverified: " + label)
        return matches[0]

    title, heading = row("1. 제목")
    if not re.fullmatch(r"엠파맥스에스정\(CKD-?371\) 식품의약품안전처 국내 품목허가 승인", heading[1]):
        raise ValueError("marketing_approval_title_unverified")
    body, content = row("2. 주요내용")
    timing = re.search(r"신청일\s*:\s*(20\d{2}년 \d{2}월 \d{2}일)\s*-\s*허가일\s*:\s*(20\d{2}년 \d{2}월 \d{2}일)", content[1])
    plan = re.search(r"향후 계획\s*:\s*-\s*(\d{2}년 \d{2}월 국내 시장 진출)", content[1])
    confirmation, confirmed = row("3. 이사회결의일(결정일) 또는 사실확인일")
    explanation = "식품의약품안전처의 품목허가 승인을 확인한 일자입니다."
    notes = [(node, cells[0]) for node, cells in rows if len(cells) == 1 and cells[0].startswith("- 상기 3.") and explanation in cells[0]]
    if (not timing or not plan or len(notes) != 1 or
            date.fromisoformat(confirmed[1]) != family[original[0]]):
        raise ValueError("marketing_approval_dates_unverified")
    application, approval = (date.fromisoformat(re.sub(r"[년월]\s*", "-", match).removesuffix("일")) for match in timing.groups())
    if not application <= approval < family[original[0]]:
        raise ValueError("marketing_approval_date_order_unverified")

    def body_field(label, text):
        return field(body, label, [content[0], text], quotes=[text], prefix=heading[1])

    fields = {"milestone": field(title, "국내 품목허가 공시 제목", list(heading), [1]),
              "applicationDate": body_field("품목허가 신청일", timing[1]),
              "approvalDate": body_field("품목허가일", timing[2]),
              "confirmDate": field(confirmation, "품목허가 사실확인일", list(confirmed), [1]),
              "confirmationWording": field(notes[0][0], "사실확인일의 의미", [explanation], quotes=[explanation]),
              "plan": body_field("국내 시장 진출 계획", plan[1])}
    fields.update(event_reporter_field(root, rows, filing))
    if filing["edition"] == "original":
        if "임상3상시험결과" in compact(content[1]) or any(cells[0:1] == ("정정일자",) for _, cells in rows):
            raise ValueError("marketing_approval_original_contains_correction")
        quotes = ["품목허가 신청일 및 허가기관", "기대효과", "향후 계획"]
        fields["initialScope"] = field(body, "최초본 주요내용의 기재 범위", ["4) 기대효과"], quotes=quotes)
        family_bodies[receipt] = (filing["issuer"], heading[1], family, content[1])
        return fields

    changes, reference = related_filing_statement((url, raw), APPROVAL_REPORT + "(" + compact(heading[1]) + ")", family[receipt])
    original_info = family_bodies.get(original[0])
    if (len(changes) != 1 or changes[0]["field"] != "2. 주요내용" or reference["date"] != confirmed[1] or
            original_info != (filing["issuer"], heading[1], family, changes[0]["before"]) or changes[0]["after"] != content[1]):
        raise ValueError("marketing_approval_comparison_unverified")
    reason, reason_cells = row("3. 정정사유")
    comparison, = root.xpath(changes[0]["table"]["xpath"])
    trial = "임상 3상 시험 결과:"
    replacement = re.search(r"본 정정공시로 상기 품목\(CKD-?371\)의 식품의약품안전처 국내 품목허가 신청\((20\d{2}\.\d{2}\.\d{2})\) 공시를 갈음합니다\.", notes[0][1])
    if (not replacement or replacement[1].replace(".", "-") != application.isoformat() or trial not in content[1] or
            reason_cells[1] != "임상3상 결과 관련 내용 추가"):
        raise ValueError("marketing_approval_amendment_text_unverified")
    fields.update({"correctionReason": field(reason, "공시 정정 사유", list(reason_cells), [1]),
                   "amendmentScope": field(comparison, "정정표의 항목", ["2. 주요내용"], quotes=["2. 주요내용"], prefix="정정후"),
                   "trialResults": body_field("정정 본문의 임상 3상 결과 기재", trial),
                   "replacesApplication": field(notes[0][0], "정정 본문이 가리키는 신청 공시", [replacement[0]], quotes=[replacement[0]])})
    return fields


def verify_related_event_receipts(root, filing, known_receipts):
    declared = filing["relatedReceipts"]
    if (filing["topic"] != "investment_rumor" or not declared or len(declared) != len(set(declared)) or
            any(number not in known_receipts or number == filing["receipt"] or number[:8] > filing["receipt"][:8] for number in declared)):
        raise ValueError("event_related_receipt_scope_invalid")
    rows = [node for node in root.xpath("//tr[not(.//tr)]") if row_cells(node)[:1] == ("※ 관련공시",)]
    if len(rows) != 1:
        raise ValueError("event_related_filing_row_unverified")
    verified = []
    for anchor in rows[0].xpath(".//a[@href]"):
        url = urlsplit(anchor.get("href"))
        if url.scheme or url.netloc or url.path != "/dsaf001/main.do":
            raise ValueError("event_related_source_invalid")
        number, = parse_qs(url.query).get("rcpNo", ())
        verified.append(number)
    if verified != declared:
        raise ValueError("event_related_receipts_changed")


def save_original(path, raw):
    with NamedTemporaryFile(dir=path.parent, prefix=".event-", suffix=".tmp", delete=False) as output:
        temporary = Path(output.name)
        output.write(raw)
    try:
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def verify_event_subject(rows, issuer, subject, receipt):
    name = COMPANIES[subject][0]
    if issuer != subject and not any(row["key"] == "reporter" and "자회사" in row["value"] and name in row["value"] for row in rows):
        raise ValueError(f"event_subsidiary_identity_unverified: {receipt}")


def verify_clinical_approval(spec, filing, cache, refresh, restore, checked):
    parsed = urlsplit(spec["url"])
    if (filing["topic"] != "regulatory_milestone" or filing["subject"] != "ckd" or parsed.scheme != "https" or
            parsed.netloc != MFDS_HOST or parsed.path != "/searchClinic" or parsed.fragment or
            not re.fullmatch(r"[A-Z0-9-]{1,20}", spec["product"]) or not re.fullmatch(r"\d{9}", spec["entry"]) or
            parse_qs(parsed.query).get("searchKeyword") != [spec["product"]] or
            not spec["approvedOn"] <= spec["observedOn"] <= checked):
        raise ValueError("event_clinical_approval_scope_invalid")
    path = cache / f"mfds-{spec['entry']}.html"
    raw = fetch(spec["url"], allowed={MFDS_HOST}) if refresh or restore and not path.is_file() else path.read_bytes()
    root = parse_html(raw)
    matching = root.xpath(spec["xpath"])
    if len(matching) != 1:
        raise ValueError("event_clinical_approval_row_missing")
    cells = row_cells(matching[0])
    sponsor = COMPANIES[filing["subject"]][0]
    if (len(cells) < 8 or tuple(cells[1:4]) != ("진행현황승인완료", "의뢰자(주)" + sponsor, "제품명" + spec["product"]) or
            cells[-1] != "승인일" + spec["approvedOn"]):
        raise ValueError("event_clinical_approval_cell_mismatch")
    links = matching[0].xpath('.//a[contains(@href,"nexacroPageOpen")]/@href')
    if len(links) != 1 or parse_qs(urlsplit(links[0]).query).get("clinicExamSeq") != [spec["entry"]]:
        raise ValueError("event_clinical_approval_entry_mismatch")
    if refresh or restore:
        save_original(path, raw)
    return {"url":spec["url"],"xpath":spec["xpath"],"sha256":sha256(raw).hexdigest(),"approved_on":spec["approvedOn"],
            "observed_on":spec["observedOn"],"product":spec["product"],"sponsor":sponsor,"entry":spec["entry"]}


def verify_contract_reference(root, filing):
    reference = filing["contractReference"]
    related = filing["linkedDartReceipt"]
    if (filing["topic"] != "contract_termination" or not re.fullmatch(r"\d{14}", reference) or
            not re.fullmatch(r"\d{14}", related) or reference[:8] != related[:8]):
        raise ValueError("event_contract_reference_invalid")
    links = [a for a in root.xpath("//tr[td//a]//a[@href]") if a.get("href") == f"/dsaf001/main.do?rcpNo={related}"]
    if len(links) != 1 or canonical("공급계약체결") not in canonical(words(links[0])).replace(" ", ""):
        raise ValueError("event_contract_reference_unverified")


def verify_dart_pair(pair, filing, kind_root, read_original):
    receipt = pair["receipt"]
    if not re.fullmatch(r"[0-9]{14}", receipt) or receipt[:8] != filing["receipt"][:8]:
        raise ValueError("event_dart_pair_receipt_invalid")
    company = COMPANIES[filing["issuer"]][0]
    main, _ = read_original(receipt + "-main.html", DART + "/dsaf001/main.do?rcpNo=" + receipt, receipt)
    title = parse_html(main).xpath("normalize-space(//title)")
    if (not title.startswith(company + "/") or not pair["titleIncludes"] or
            not all(canonical(term) in canonical(title) for term in pair["titleIncludes"])):
        raise ValueError("event_dart_pair_title_invalid")
    if (published := filing.get("publishedOn")) and (
            not matches_receipt_publication("DART", filing["issuer"], receipt, published) or
            not title.endswith("/" + published.replace("-", "."))):
        raise ValueError("event_dart_pair_publication_unverified")
    hierarchy = [item for item in nodes(decode(main)) if item["rcpNo"] == receipt]
    expected = filing.get("edition")
    if expected and filing["topic"] != "agm_convocation":
        correction = [item for item in hierarchy if re.sub(r"\s+", "", item["text"]) == "정정신고(보고)"]
        known = expected == "amended"
        if expected not in {"original", "amended"} or len(correction) != int(known) or filing["title"].startswith("[정정]") != known:
            raise ValueError("event_dart_pair_correction_edition_unverified")
        if known and not any(section["url"] == viewer_url(correction[0]) for section in pair["documents"]):
            raise ValueError("event_dart_pair_correction_original_missing")
    if original := filing.get("corrects"):
        originals = parse_html(main).xpath('//select[@id="family"]/option[@value=$reference]',
                                             reference="rcpNo=" + original["dart"])
        title_type = "주주총회소집결의" if filing["topic"] == "agm_convocation" else "사업보고서"
        if len(originals) != 1 or "[정정]" in words(originals[0]) or title_type not in compact(words(originals[0])):
            raise ValueError("event_dart_pair_original_not_in_family")
    if expected and filing["topic"] == "agm_convocation":
        own = parse_html(main).xpath('//select[@id="family"]/option[@value=$reference]',reference="rcpNo=" + receipt)
        if (expected not in {"original", "amended"} or len(own) != 1 or "주주총회소집결의" not in compact(words(own[0])) or
                ("[정정]" in words(own[0])) != (expected == "amended") or filing["title"].startswith("[정정]") != (expected == "amended")):
            raise ValueError("event_dart_convocation_edition_unverified")
    lineage = {viewer_url(item) for item in hierarchy}
    lineage.update(content_sources(decode(main), receipt, ""))
    references = {}
    for section in pair["documents"]:
        url, digest = section["url"], section["sha256"]
        if url not in lineage or not re.fullmatch(r"[a-f0-9]{64}", digest):
            raise ValueError("event_dart_pair_section_invalid")
        raw, _ = read_original(digest + ".html",url,receipt)
        if sha256(raw).hexdigest() != digest:
            raise ValueError("event_dart_pair_original_changed")
        root = parse_html(raw)
        blocks = source_blocks(root)
        for key, locator in section["fields"].items():
            if key in references:
                raise ValueError("event_dart_pair_duplicate_field")
            field = filing["kind"]["fields"][key]
            original = kind_root.xpath(field["xpath"])
            xpath = locator["xpath"]
            compared = root.xpath(xpath)
            if len(original) != 1 or len(compared) != 1 or canonical(words(original[0])) != canonical(words(compared[0])):
                raise ValueError(f"event_dart_pair_row_changed: {receipt}:{key}")
            dart_field = {**field, **locator}
            _, excerpt = locate_row(root, dart_field)
            fragment = text_fragment(dart_field)
            if locator_state(root, blocks, (xpath,), fragment[1:])["state"] != "matched":
                raise ValueError(f"event_dart_pair_anchor_unverified: {receipt}:{key}")
            references[key] = {"label":f"DART {company} · {field['label']}", "url":url + fragment,
                               "sha256":digest, "xpath":xpath, "excerpt":excerpt}
    if references.keys() != filing["kind"]["fields"].keys():
        raise ValueError("event_dart_pair_fields_missing")
    return references


def verify_convocation_amendment(root, fields, original_filing, cache):
    prior_kind = original_filing["kind"]
    prior_raw = (cache / (original_filing["receipt"] + "-body.html")).read_bytes()
    if sha256(prior_raw).hexdigest() != prior_kind["kindSha256"]:
        raise ValueError("event_convocation_original_changed")
    before_field, after_field = fields["agendaCorrectionBefore"], fields["agendaCorrectionAfter"]
    rows = root.xpath(before_field["xpath"])
    header = rows[0].getprevious() if len(rows) == 1 else None
    if (header is None or before_field["xpath"] != after_field["xpath"] or
            row_cells(header) != ("정정항목", "정정전", "정정후") or
            row_cells(rows[0])[0] != "4. 의안 주요내용" or before_field.get("columns") != [1] or after_field.get("columns") != [2]):
        raise ValueError("event_convocation_amendment_columns_unverified")
    before, _ = locate_row(root,before_field)
    after, _ = locate_row(root,after_field)
    stated_before, _ = locate_row(parse_html(prior_raw),prior_kind["fields"]["compensationAgenda"])
    stated_after, _ = locate_row(root,fields["compensationAgenda"])
    if (canonical(before) == canonical(after) or canonical(before) != canonical(stated_before.replace(" · ", " ")) or
            canonical(after) != canonical(stated_after.replace(" · ", " "))):
        raise ValueError("event_convocation_amendment_disagrees_with_body")


def kind_event_filing(filing, cache, published, listing, refresh, restore, read_original, *, original_filing=None):
    receipt, issuer, subject = (filing[key] for key in ("receipt", "issuer", "subject"))
    company = COMPANIES[issuer][0]
    kind = filing["kind"]
    fields = kind["fields"]
    allowed = filing["topic"] in {"land_progress", "contract_signing"} or (
        filing["topic"] == "bonus_issue" and issuer == subject == "ckd" and filing.get("role") in {"bonus_ex", "bonus_listing", "bonus_record"}) or (
        filing["topic"] == "debt_offering" and filing.get("role") in {"offer", "offer_revision", "spread_terms"}) or (
        filing["topic"] in {"marketing_approval", "cp_operations", "agm_convocation", "regulatory_milestone",
                            "subsidiary_dividend", "archived_annual_report", "provisional_results", "annual_result_change",
                            "dividend_record_date", "facility_investment", "suspension_correction", "agm_notice",
                            "treasury_disposal_decision", "treasury_disposal_result"} and kind.get("dartPair"))
    if not allowed or not fields or filing.get("documents"):
        raise ValueError("event_kind_scope_invalid")
    proof = {**kind, "kindReceipt": receipt, "company": issuer, "publishedOn": published,
             "kindTitle": filing["title"]}
    if original_filing:
        proof["kindFamilyDocuments"] = [urlsplit(original_filing["kind"]["kindUrl"]).path.split("/")[-2]]
    paths = [f"{issuer}-{published}-listing.html", *(f"{receipt}-{name}.html" for name in ("viewer", "contents", "body"))]
    recheck = refresh or restore and not all((cache / path).is_file() for path in paths)
    original = verified_kind_body(proof, cache, listing, recheck, verify_listing=True)
    digest = kind["kindSha256"]
    root, blocks = source_tree(original, digest, {})
    if original_filing and filing["topic"] == "agm_convocation":
        verify_convocation_amendment(root,fields,original_filing,cache)
    pair = kind.get("dartPair")
    dart_rows = verify_dart_pair(pair, filing, root, read_original) if pair else {}
    rows = []
    for key, field in fields.items():
        value, excerpt = locate_row(root, field)
        fragment = text_fragment(field)
        navigation = field.get("navigationXPath")
        if not verifies_kind_location(root, blocks, field["xpath"], fragment[1:], navigation):
            raise ValueError(f"event_kind_anchor_unverified: {receipt}:{key}")
        source = {"label": f"KIND {company} · {field['label']}", "url": kind["kindUrl"] + fragment,
                  "excerpt": excerpt, "sha256": digest, "xpath": field["xpath"]}
        if navigation:
            source["navigationXPath"] = navigation
        rows.append({"key": key, "label": field["label"], "value": value, "source": source,
                     **({"dartSource": dart_rows[key]} if pair else {})})
    verify_event_subject(rows, issuer, subject, receipt)
    return {key: value for key, value in filing.items() if key != "kind"} | {
        "primaryAuthority": "KIND", "publishedAt": kind["kindPublishedAt"], "publishedOn": published, "rows": rows,
        **({"dartReceipt": pair["receipt"]} if pair else {})}


def audit_replacement_fields(root, filing, prior):
    reference = filing["replacesNotice"]
    if (prior is None or prior.get("role") or prior["issuer"] != filing["issuer"] or prior["subject"] != filing["subject"] or
            prior["topic"] != filing["topic"] or prior["periodEnd"] != filing["periodEnd"] or reference >= filing["receipt"]):
        raise ValueError("audit_replacement_original_scope_invalid")
    if not re.fullmatch(r"\d{14}", reference):
        raise ValueError("audit_replacement_receipt_invalid")
    issued = date(int(reference[:4]), int(reference[4:6]), int(reference[6:8]))
    spelled = f"{issued.year}년 {issued.month}월 {issued.day}일"
    statement = f"동 공시로 {spelled} '{prior['title']}' 공시의 정정을 갈음합니다."
    notes = [node for node in root.xpath("//tr[not(.//tr)]") if canonical(statement) in canonical(words(node))]
    links = [a for a in root.xpath("//tr[td//a]//a[@href]") if a.get("href") == f"/dsaf001/main.do?rcpNo={reference}"]
    related = f"{issued.isoformat()} {prior['title']}"
    if len(notes) != 1 or len(links) != 1 or canonical(words(links[0])) != canonical(related):
        raise ValueError("audit_replacement_original_unverified")
    tree = root.getroottree()
    return {"replacementNotice": field_spec(tree, notes[0], "앞선 공시 정정에 관한 기재", [statement], quotes=[statement]),
            "replacementLink": field_spec(tree, links[0].xpath("ancestor::tr[1]")[0], "감사보고서에 연결된 관련공시",
                                          [related], columns=[1])}


def verify_contract_pairs(filings):
    original_by_number = {filing["receipt"]: filing for filing in filings if filing["topic"] == "contract_signing"}
    def values(filing):
        return {row["key"]: row["value"] for row in filing["rows"]}
    for filing in (row for row in filings if row.get("contractReference")):
        original = original_by_number.get(filing["contractReference"])
        if not original or original["issuer"] != filing["subject"] or original["publishedOn"] > filing["publishedOn"]:
            raise ValueError("event_contract_original_unverified")
        start, compared = values(original), values(filing)
        if filing["topic"] == "contract_signing":
            same_agreement = all(start[key] == compared[key] for key in (
                "signedAmount", "party", "signedOn", "initialFx", "termStart", "termEnd"))
        else:
            original_currency = start["initialFx"].split(" · ", 1)[0].replace("USD ", "")
            same_agreement = (filing["topic"] == "contract_termination" and start["party"] == compared["party"] and
                              f"${original_currency}" in compared["calculation"])
        if not same_agreement:
            raise ValueError("event_contract_original_values_changed")


def build_snapshot(spec, cache, refresh=False, restore=False):
    checked = date.fromisoformat(spec["checkedThrough"]).isoformat()
    if spec["schemaVersion"] != 1:
        raise ValueError("event_manifest_version")
    cache.mkdir(parents=True, exist_ok=True)
    results = []
    seen_receipts = set()
    known_receipts = {filing["receipt"]: filing for filing in spec["filings"]}
    paired_receipts = [filing["kind"]["dartPair"]["receipt"] for filing in spec["filings"] if filing.get("kind", {}).get("dartPair")]
    if len(set(paired_receipts)) != len(paired_receipts) or set(paired_receipts).intersection(known_receipts):
        raise ValueError("event_dart_pair_receipt_collision")
    source_specs = []
    latest_sources = {}
    approval_bodies = {}
    kind_listing = {}
    next_request = 0.0

    def read_original(name, url, receipt):
        nonlocal next_request
        path = cache / name
        if path in latest_sources:
            return latest_sources[path], path
        if not refresh and (not restore or path.is_file()):
            return path.read_bytes(), path
        for retry_delay in (0, 3, 10):
            wait = max(next_request - monotonic(), retry_delay)
            if wait > 0:
                sleep(wait)
            try:
                latest_sources[path] = fetch(url, allowed={"dart.fss.or.kr"})
                return latest_sources[path], path
            except CollectionError as error:
                if str(error) != "official_source_unavailable" or retry_delay == 10:
                    raise CollectionError(f"event_original_unavailable: {receipt} {name}") from error
            finally:
                next_request = monotonic() + 0.65

    for filing in spec["filings"]:
        receipt = filing["receipt"]
        if not re.fullmatch(r"[0-9]{14}", receipt) or receipt in seen_receipts or filing["topic"] not in TOPICS:
            raise ValueError("event_manifest_filing_invalid")
        seen_receipts.add(receipt)
        receipt_day = date(int(receipt[:4]), int(receipt[4:6]), int(receipt[6:8])).isoformat()
        published = date.fromisoformat(filing.get("publishedOn", receipt_day)).isoformat()
        if published != receipt_day and not (filing.get("kind", {}).get("dartPair") and
                matches_receipt_publication("KIND", filing["issuer"], receipt, published, filing["kind"]["kindPublishedAt"])):
            raise ValueError("event_filing_publication_unverified")
        issuer, subject = filing["issuer"], filing["subject"]
        company = COMPANIES[issuer][0]
        if published > checked or filing.get("periodEnd") and date.fromisoformat(filing["periodEnd"]).isoformat() > published:
            raise ValueError("event_filing_scope_invalid")
        if filing.get("bonusYear") and (issuer != subject or issuer != "ckd" or
                not re.fullmatch(r"20[0-9]{2}", filing["bonusYear"])):
            raise ValueError("event_bonus_issue_scope_invalid")
        if "kind" in filing:
            original_filing = None
            if reference := filing.get("corrects"):
                original_filing = known_receipts.get(reference["kind"])
                if (not original_filing or filing.get("edition") != "amended" or original_filing.get("edition") != "original" or
                        any(original_filing.get(key) != filing.get(key) for key in ("issuer", "topic", "periodEnd")) or
                        original_filing["kind"]["dartPair"]["receipt"] != reference["dart"] or reference["kind"] >= receipt):
                    raise ValueError("event_pair_original_scope_invalid")
            result = kind_event_filing(filing, cache, published, kind_listing, refresh, restore, read_original,
                                       original_filing=original_filing)
            if approval := filing.get("clinicalApproval"):
                evidence = {row["key"]:row["value"] for row in result["rows"]}
                if (approval["approvedOn"] != published or "완료일" not in evidence.get("completionDate", "") or
                        "신청을 확인한 날짜" not in evidence.get("confirmationWording", "") or
                        not evidence.get("milestone", "").endswith("계획 승인")):
                    raise ValueError("event_clinical_approval_filing_not_linked")
                result.pop("clinicalApproval")
                result["clinicalRegistry"] = verify_clinical_approval(approval, filing, cache, refresh, restore, checked)
            results.append(result)
            if restore:
                for path, raw in latest_sources.items():
                    save_original(path, raw)
                latest_sources.clear()
            continue
        main_url = DART + "/dsaf001/main.do?rcpNo=" + receipt
        main, main_path = read_original(receipt + "-main.html", main_url, receipt)
        title = parse_html(main).xpath("normalize-space(//title)")
        if (not title.startswith(company + "/") or not filing["titleIncludes"] or
                not all(canonical(term) in canonical(title) for term in filing["titleIncludes"])):
            raise ValueError(f"event_filing_title_mismatch: {receipt}")
        if family := filing.get("dartDebtFamily"):
            observed = set(parse_html(main).xpath('//select[@id="family"]/option/@value'))
            if filing["topic"] != "debt_offering" or not all(f"rcpNo={number}" in observed for number in family):
                raise ValueError("event_debt_family_unverified")
        if initial := filing.get("subsidiaryNoteOriginal"):
            original = known_receipts[initial]
            if (filing["topic"] != "separate_investment_note" or filing.get("edition") != "amended" or original.get("edition") != "original" or
                    original["issuer"] != issuer or original.get("periodEnd") != filing.get("periodEnd") or
                    f"rcpNo={initial}" not in parse_html(main).xpath('//select[@id="family"]/option/@value')):
                raise ValueError("subsidiary_note_revision_unverified")
        filing_nodes = [node for node in nodes(decode(main)) if node["rcpNo"] == receipt]
        if filing["topic"] == "separate_investment_note":
            cover, = [node for node in filing_nodes if compact(node["text"]) == "분기보고서"]
            raw_cover, _ = read_original(receipt + "-cover.html", viewer_url(cover), receipt)
            if cover_period_end(parse_html(raw_cover)) != filing["periodEnd"]:
                raise ValueError("subsidiary_note_report_period_unverified")
        if filing.get("edition") and filing["topic"] != "marketing_approval":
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
            raw, path = read_original(digest + ".html", url, receipt)
            if sha256(raw).hexdigest() != digest:
                raise ValueError(f"event_original_changed: {receipt}")
            if restore and path in latest_sources:
                save_original(path, latest_sources.pop(path))
            root = parse_html(raw)
            if filing.get("relatedReceipts") is not None:
                verify_related_event_receipts(root, filing, known_receipts)
            if filing.get("linkedDartReceipt"):
                verify_contract_reference(root, filing)
            declared = section.get("fields", {})
            if filing["topic"] == "treasury_trust":
                verify_trust_amounts(root, lineage[url], declared)
                verify_trust_limit(root, lineage[url], declared)
            if filing["topic"] == "director_change":
                verify_director_fields(root, declared)
            if filing.get("role") == "director_agm_result":
                if filing["topic"] != "director_change" or issuer != subject or "정기주주총회결과" not in title:
                    raise ValueError("event_director_resolution_scope_invalid")
                verify_director_resolution_fields(root, declared)
            if section.get("directorAppointmentTable"):
                if filing["topic"] != "director_change" or issuer != subject or not canonical(lineage[url]).startswith("사외이사의 선임"):
                    raise ValueError("event_director_appointment_scope_invalid")
                declared = {**declared, **director_appointment_fields(root)}
            if method := section.get("subsidiaryNoteTable"):
                if (filing["topic"] != "separate_investment_note" or issuer != subject or lineage[url] != SUBSIDIARY_NOTE or declared or
                        method != {"original":"omitted", "amended":"filled"}.get(filing.get("edition"))):
                    raise ValueError("subsidiary_note_scope_invalid")
                declared = subsidiary_note_fields(root, method)
            if filing.get("bonusYear"):
                verify_bonus_periods(root, filing, lineage[url], declared)
            if filing["topic"] == "debt_offering" and filing.get("role") == "funds_usage":
                if issuer != subject or lineage[url] != "7. 증권의 발행을 통한 자금조달에 관한 사항":
                    raise ValueError("event_debt_use_section_unverified")
                verify_debt_fund_use(root, filing["periodEnd"], declared)
            if section.get("provisionalTable"):
                if filing["topic"] != "provisional_results" or declared:
                    raise ValueError("provisional_auto_extract_scope_invalid")
                declared = provisional_fields(root, filing["periodEnd"])
            if section.get("annualResultTable"):
                if filing["topic"] != "annual_result_change" or declared:
                    raise ValueError("annual_result_auto_extract_scope_invalid")
                reference = filing.get("periodReference")
                period_reference = next((item for item in results if item["receipt"] == reference), None) if reference else None
                if reference and period_reference is None:
                    raise ValueError("annual_result_period_reference_unavailable")
                declared = annual_result_fields(root, filing, period_reference)
            if section.get("landAcquisitionTable"):
                if filing["topic"] != "asset_acquisition" or declared or canonical("유형자산취득결정") not in canonical(title):
                    raise ValueError("land_acquisition_auto_extract_scope_invalid")
                declared = land_acquisition_fields(root, filing)
            if section.get("marketingApprovalTable"):
                if filing["topic"] != "marketing_approval" or declared or filing.get("edition") not in {"original", "amended"}:
                    raise ValueError("marketing_approval_extract_scope_invalid")
                declared = marketing_approval_fields(root, filing, main, url, raw, approval_bodies)
            if method := section.get("auditedFinancialTable"):
                if filing["topic"] != "annual_result_change" or declared or issuer != subject:
                    raise ValueError("audited_financial_auto_extract_scope_invalid")
                if method == "notice" and filing.get("role") == "audit":
                    declared = audited_notice_fields(root, filing["periodEnd"])
                    if reference := filing.get("replacesNotice"):
                        declared.update(audit_replacement_fields(root, filing, known_receipts.get(reference)))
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
                title = f"{field['director']['name']} · {field['label']}" if field.get("director") else field["label"]
                source = {"label": f"DART {company} · {title}", "url": url + text_fragment(field), "excerpt": excerpt,
                          "sha256": digest, "xpath": field["xpath"]}
                rows.append({"key": key, "label": field["label"], "value": value, "source": source,
                             **{metadata: field[metadata] for metadata in ("table", "note", "director", "investment") if metadata in field}})
                source_specs.append(("public_event", receipt, key, source["url"], field["xpath"], (), digest, path))
        if not rows:
            raise ValueError(f"event_filing_rows_missing: {receipt}")
        verify_event_subject(rows, issuer, subject, receipt)
        if restore and main_path in latest_sources:
            save_original(main_path, latest_sources.pop(main_path))
        results.append({key: value for key, value in filing.items() if key not in ("documents", "titleIncludes")} | {"publishedOn": published, "rows": rows})
    for path, raw in latest_sources.items():
        save_original(path, raw)
    failures = [row for row in audit(source_specs) if row["state"] != "matched"]
    if failures:
        raise ValueError("event_row_anchor_unverified: " + ", ".join(f"{row['receipt']}:{row['field']}:{row['state']}" for row in failures))
    verify_contract_pairs(results)
    verify_director_pairs(results)
    return {"schemaVersion": 1, "checkedThrough": checked, "filings": results}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--expected", type=Path, help="Verify the reproduced rows against the committed snapshot.")
    parser.add_argument("--central-priority", action="store_true", help="Verify the central-only dual-portal list.")
    cache_mode = parser.add_mutually_exclusive_group()
    cache_mode.add_argument("--refresh", action="store_true", help="Fetch every registered original from DART.")
    cache_mode.add_argument("--restore", action="store_true", help="Fetch only originals missing from the local cache.")
    options = parser.parse_args()
    spec = json.loads((CENTRAL_PRIORITY_MANIFEST if options.central_priority else MANIFEST).read_text(encoding="utf-8"))
    public_priority = spec.get("verifiedPriorityReceipts", [])
    if public_priority:
        priority = json.loads(CENTRAL_PRIORITY_MANIFEST.read_text(encoding="utf-8"))
        filings = {row["receipt"]: row for row in priority["filings"]}
        if len(set(public_priority)) != len(public_priority) or not set(public_priority) <= filings.keys():
            raise ValueError("event_public_priority_receipt_invalid")
        spec["filings"].extend(filings[receipt] for receipt in public_priority)
    snapshot = build_snapshot(spec, options.cache, refresh=options.refresh, restore=options.restore)
    if options.expected and snapshot != json.loads(options.expected.read_text(encoding="utf-8")):
        raise ValueError("public_event_snapshot_mismatch")
    write_json(options.output, snapshot)
    print(f"Verified {len(snapshot['filings'])} filings and {sum(len(row['rows']) for row in snapshot['filings'])} exact event rows")


if __name__ == "__main__":
    main()
