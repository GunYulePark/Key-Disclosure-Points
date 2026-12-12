"""Verify annual audited amounts, including dates and the original statement scope."""
from datetime import date
from functools import partial
import re

from disclosure_revision_review import row_cells, words


METRICS = {
    "Sales": ("매출액", r"(?:매출액|수익\(매출액\)|영업수익)"),
    "Profit": ("영업이익", r"영업이익(?:\(손실\))?"),
    "Pretax": ("법인세차감전순이익", r"법인세비용차감전(?:계속사업이익|순이익)(?:\(손실\))?"),
    "NetIncome": ("당기순이익", r"당기순이익(?:\(손실\))?"),
}
EXPENSES = {
    "CostOfSales": "매출원가",
    "SellingAndAdmin": "판매비와관리비",
    "ResearchExpenses": "경상연구개발비",
    "IncomeTax": "법인세비용",
}
WON = re.compile(r"(?:-?(?:\d{1,3}(?:,\d{3})+|\d+)|\((?:\d{1,3}(?:,\d{3})+|\d+)\))$")
EQUITY_COLUMNS = {"자본금", "주식발행초과금", "자기주식", "자기주식처분손익", "기타불입자본 합계",
                  "기타자본", "이익잉여금", "자본 합계"}
CONSOLIDATED_EQUITY_COLUMNS = {"지배기업의 소유주에게 귀속되는 지분 합계", "비지배지분"}


def field_spec(tree, node, label, anchor, columns=None, quotes=None, prefix=None):
    return {"label": label, "xpath": tree.getpath(node), "anchor": anchor,
            **({"columns": columns} if columns is not None else {}),
            **({"quotes": quotes} if quotes is not None else {}),
            **({"prefix": prefix} if prefix is not None else {})}


def table_rows(scope, query=".//tr[not(.//tr)]"):
    return [(node, row_cells(node)) for node in scope.xpath(query)]


def one(rows, condition, error):
    matches = [(node, cells) for node, cells in rows if condition(cells)]
    if len(matches) != 1:
        raise ValueError(error)
    return matches[0]


def business_note_fields(root, period_end, scope, tables):
    end = date.fromisoformat(period_end)
    if (end.month, end.day) != (12, 31) or scope not in {"consolidated", "separate"}:
        raise ValueError("business_note_scope_invalid")
    section = "연결" if scope == "consolidated" else "별도"
    field = partial(field_spec, root.getroottree())
    fields = {}
    for spec in tables:
        index = spec["table"]
        period = spec["period"]
        if type(index) is not int or index < 1 or period not in {"당기", "전기", "결산 주석"}:
            raise ValueError("business_note_period_invalid")
        matching = root.xpath(f"/html/body/table[{index}]")
        if len(matching) != 1:
            raise ValueError("business_note_table_not_found")
        table = matching[0]
        titles = table.xpath("preceding-sibling::p[normalize-space(.)][1]")
        header = table_rows(table, "./thead/tr")
        caption = spec["caption"]
        context = table.getprevious()
        if (len(titles) != 1 or words(titles[0]) != spec["heading"] or context is None or
                words(context) != caption or not caption.endswith("(단위 : 천원)") or
                period in {"당기", "전기"} and not caption.endswith(period + " (단위 : 천원)") or
                len(header) != 1 or header[0][1] != ("", spec["column"])):
            raise ValueError("business_note_table_context_unverified")
        year = end.year - int(period == "전기")
        rows = table_rows(table, "./tbody/tr")
        if "guarantor" in spec:
            one(rows, lambda cells: cells == ("보증처", spec["guarantor"]), "business_note_guarantor_invalid")
        for key, item in spec["items"].items():
            row, cells = one(rows, lambda cells: len(cells) == 2 and cells[0] == item["row"],
                             "business_note_row_unverified: " + key)
            if cells[1] and not WON.fullmatch(cells[1]) or not cells[1] and not item.get("anchor"):
                raise ValueError("business_note_value_unverified: " + key)
            anchor = item.get("anchor") or list(cells)
            label = f"{section} 주석 · {spec['topic']} · {item.get('label', cells[0])}"
            fields[scope + "Note" + key] = {
                **field(row, label, anchor, [1], prefix=item.get("prefix")),
                "note": {"year": year, "period": period, "unit": "천원"},
            }
    return fields


def audited_notice_fields(root, period_end):
    end = date.fromisoformat(period_end)
    if (end.month, end.day) != (12, 31):
        raise ValueError("audit_report_year_invalid")
    field = partial(field_spec, root.getroottree())
    all_rows = table_rows(root)
    head, _ = one(all_rows, lambda cells: cells == ("1. 감사의견 및 재무내용", "당해사업연도", "직전사업연도"),
                  "audit_year_header_unverified")
    main = table_rows(head.xpath("ancestor::table[1]")[0])
    start, start_cells = one(main, lambda cells: cells == ("가. 결산기간", "시작일", f"{end.year}-01-01", f"{end.year - 1}-01-01"),
                             "audit_year_start_unverified")
    finish, end_cells = one(main, lambda cells: cells == ("종료일", period_end, f"{end.year - 1}-12-31"), "audit_year_end_unverified")
    target, target_cells = one(main, lambda cells: len(cells) == 2 and cells[0] == "4. 연결재무제표 제출대상 해당여부" and
                               cells[1] in {"해당", "미해당"}, "audit_consolidation_scope_unverified")
    received, received_cells = one(main, lambda cells: len(cells) == 2 and cells[0] == "3. 감사보고서 수령일자" and
                                   re.fullmatch(r"\d{4}-\d{2}-\d{2}", cells[1]), "audit_received_date_unverified")
    fields = {
        "annualStart": field(start, "당해·직전 사업연도 시작일", list(start_cells[1:3]), [2, 3]),
        "annualEnd": field(finish, "당해·직전 사업연도 종료일", list(end_cells[:2]), [1, 2]),
        "auditConsolidation": field(target, "연결재무제표 제출대상 여부", [target_cells[0]], [1]),
        "auditReceived": field(received, "감사보고서 수령일", list(received_cells), [1]),
    }
    scopes = [("separate", "별도", "라. 손익내용(원)", "- 감사의견", "나. 감사의견 등", main)]
    if target_cells[1] == "해당":
        header, _ = one(all_rows, lambda cells: cells == ("3. 연결 손익내용(원)",), "audit_consolidated_unit_unverified")
        scopes.append(("consolidated", "연결", "3. 연결 손익내용(원)", "가. 감사의견", "1. 감사의견 등",
                       table_rows(header.xpath("ancestor::table[1]")[0])))
    for key, label, unit_title, opinion_title, opinion_heading, rows in scopes:
        unit, _ = one(rows, lambda cells: cells == (unit_title,), "audit_income_unit_unverified")
        opinion, opinion_cells = one(rows, lambda cells: len(cells) == 3 and cells[0] == opinion_title and
                                     all(cells[1:]), "audit_opinion_unverified")
        fields[key + "Unit"] = field(unit, label + " 손익 단위", [unit_title])
        fields[key + "Opinion"] = field(opinion, label + " 감사의견 당해·직전", [opinion_heading, opinion_cells[1]], [1, 2])
        for suffix, (metric, pattern) in METRICS.items():
            def metric_row(cells):
                return len(cells) == 3 and re.fullmatch(r"-\s*" + pattern, cells[0]) and all(
                    WON.fullmatch(value) for value in cells[1:])
            node, values = one(rows, metric_row, "audit_income_row_unverified: " + key + suffix)
            fields[key + suffix] = field(node, f"{label} {metric} 당해·직전", list(values[:2]), [1, 2])
    disclosure = [(node, cells[0]) for node, cells in main if len(cells) == 1 and "주주총회의 승인 절차" in cells[0]]
    if len(disclosure) == 1:
        fields["approvalNotice"] = field(disclosure[0][0], "주주총회 승인 절차 안내", ["주주총회의 승인 절차"])
    return fields


def business_income_fields(root, period_end, scope, with_costs=False, with_income_tax=False):
    end = date.fromisoformat(period_end)
    if (end.month, end.day) != (12, 31) or scope not in {"separate", "consolidated"}:
        raise ValueError("business_income_scope_invalid")
    label, prefix = ("연결", r"연결\s*") if scope == "consolidated" else ("별도", "")
    field = partial(field_spec, root.getroottree())
    all_rows = table_rows(root)
    heading = prefix + ("손익계산서" if any(len(cells) == 1 and re.fullmatch(prefix + "손익계산서", cells[0])
                                          for _, cells in all_rows) else "포괄손익계산서")
    title, _ = one(all_rows, lambda cells: len(cells) == 1 and re.fullmatch(heading, cells[0]),
                   "business_income_table_title_unverified")
    cover = title.xpath("ancestor::table[1]")[0]
    dates = table_rows(cover)[1:4]
    if len(dates) != 3:
        raise ValueError("business_income_periods_unverified")
    periods = []
    for offset, (_, cells) in enumerate(dates):
        year = end.year - offset
        pattern = rf"(제\s*\d+\s*기)\s+{year}\.01\.01\s+부터\s+{year}\.12\.31\s+까지"
        match = re.fullmatch(pattern, cells[0]) if len(cells) == 1 else None
        if not match:
            raise ValueError("business_income_fiscal_column_unverified")
        periods.append(match[1])
    one(table_rows(cover), lambda cells: cells == ("(단위 : 원)",), "business_income_unit_unverified")
    statements = cover.xpath("following-sibling::table[1]")
    if len(statements) != 1:
        raise ValueError("business_income_table_missing")
    one(table_rows(statements[0], ".//thead/tr"), lambda cells: cells == ("", *periods), "business_income_columns_unverified")
    rows = table_rows(statements[0], ".//tbody/tr")
    fields = {}
    for key, (metric, pattern) in METRICS.items():
        def metric_row(cells):
            return len(cells) == 4 and re.fullmatch(pattern + r"(?:\s*\(주[\d,\s]+\))?", cells[0]) and all(
                WON.fullmatch(value) for value in cells[1:])
        node, cells = one(rows, metric_row, "business_income_row_unverified: " + scope + key)
        anchor = list(cells[:2])
        if key == "NetIncome":
            previous = node.getprevious()
            previous_cells = row_cells(previous) if previous is not None else ()
            if not previous_cells or not previous_cells[0].startswith("법인세비용"):
                raise ValueError("business_net_income_preceding_row_unverified")
            anchor[0] = previous_cells[0]
            if with_income_tax:
                if (with_costs or len(previous_cells) != 4 or
                        not re.fullmatch(r"법인세비용(?:\(수익\))?(?:\s*\(주[\d,\s]+\))?", previous_cells[0]) or
                        not all(WON.fullmatch(value) for value in previous_cells[1:])):
                    raise ValueError("business_income_tax_row_unverified")
                fields[scope + "IncomeTax"] = field(previous,f"{label} 법인세비용 당기·전기",
                                                     list(previous_cells[:2]),[1, 2])
        fields[scope + key] = field(node, f"{label} {metric} 당기·전기", anchor, [1, 2])
    if with_costs:
        if scope != "consolidated":
            raise ValueError("business_expense_scope_invalid")
        for key, metric in EXPENSES.items():
            node, cells = one(rows, lambda values: len(values) == 4 and values[0] == metric and all(
                WON.fullmatch(value) for value in values[1:]), "business_expense_row_unverified: " + key)
            fields[scope + key] = field(node, f"{label} {metric} 당기·전기", list(cells[:2]), [1, 2])
    return fields


def equity_column_labels(table, expected):
    rows = table.xpath("./thead/tr")
    width = len(expected) + 1
    grid = [[None] * width for _ in rows]
    if not 2 <= len(rows) <= 4:
        raise ValueError("business_equity_header_missing")
    for row_index, row in enumerate(rows):
        position = 0
        for cell in row.xpath("./th|./td"):
            while position < width and grid[row_index][position] is not None:
                position += 1
            columns, lines = (int(cell.get(attr, "1")) for attr in ("colspan", "rowspan"))
            if not 0 < columns <= width - position or not 0 < lines <= len(rows) - row_index:
                raise ValueError("business_equity_header_invalid_span")
            for line in grid[row_index:row_index + lines]:
                section = slice(position, position + columns)
                if any(part is not None for part in line[section]):
                    raise ValueError("business_equity_header_overlap")
                line[section] = [" ".join(cell.text_content().split())] * columns
            position += columns
        if None in grid[row_index]:
            raise ValueError("business_equity_header_incomplete")
    label, *headings = grid[-1]
    if label or set(headings) != expected:
        raise ValueError("business_equity_columns_unverified")
    return headings


def business_equity_fields(root, period_end, scope):
    end = date.fromisoformat(period_end)
    if (end.month, end.day) != (12, 31) or scope not in {"separate", "consolidated"}:
        raise ValueError("business_equity_scope_invalid")
    connected = scope == "consolidated"
    field = partial(field_spec, root.getroottree())
    heading = "연결 자본변동표" if connected else "자본변동표"
    title, _ = one(table_rows(root), lambda cells: cells == (heading,), "business_equity_table_title_unverified")
    cover = title.xpath("ancestor::table[1]")[0]
    cover_rows = table_rows(cover)
    if len(cover_rows) != 5 or cover_rows[-1][1] != ("(단위 : 원)",):
        raise ValueError("business_equity_cover_invalid")
    for index, (_, cells) in enumerate(cover_rows[1:4]):
        year = end.year - index
        if len(cells) != 1 or not re.fullmatch(rf"제\s*\d+\s*기\s+{year}\.01\.01\s+부터\s+{year}\.12\.31\s+까지", cells[0]):
            raise ValueError("business_equity_year_unverified")
    table, = cover.xpath("following-sibling::table[1]")
    headings = equity_column_labels(table, EQUITY_COLUMNS | (CONSOLIDATED_EQUITY_COLUMNS if connected else set()))
    all_rows = table_rows(table, "./tbody/tr")
    opening = f"{end.year}.01.01 (기초자본)"
    closing = f"{end.year}.12.31 (기말자본)"
    start = all_rows.index(one(all_rows, lambda cells: bool(cells) and cells[0] == opening, "business_equity_opening_unverified"))
    finish = all_rows.index(one(all_rows, lambda cells: bool(cells) and cells[0] == closing, "business_equity_closing_unverified"))
    if not start < finish:
        raise ValueError("business_equity_year_rows_unordered")
    year_rows = all_rows[start:finish + 1]
    scope_label = "연결" if connected else "별도"
    specs = {
        "Opening": (opening, ["자기주식", "비지배지분", "자본 합계"]),
        "BonusIssue": ("무상증자", ["자본금", "주식발행초과금", "자본 합계"]),
        "TreasuryAcquisition": ("자기주식의 취득", ["자기주식", "자기주식처분손익", "기타불입자본 합계", "자본 합계"]),
        "Closing": (closing, ["자기주식", "자본 합계"]),
    }
    fields = {}
    for key, (label, selected) in specs.items():
        node, cells = one(year_rows, lambda values: bool(values) and values[0] == label, "business_equity_row_unverified: " + key)
        if len(cells) != len(headings) + 1 or any(cell.get("colspan", "1") != "1" or cell.get("rowspan", "1") != "1" for cell in node.xpath("./th|./td")) or any(
                value and not WON.fullmatch(value) for value in cells[1:]):
            raise ValueError("business_equity_cells_unverified: " + key)
        values = dict(zip(headings, cells[1:]))
        anchor = [label, values["자본금"]]
        placement = {}
        if key == "BonusIssue":
            anchor = [values["자본금"]]
            placement["prefix"] = label
        elif key == "TreasuryAcquisition":
            # The transaction wording and amount also appear in the cash flow statement.
            bonus = node.getprevious()
            bonus_cells = row_cells(bonus)
            if bonus_cells[0] != "무상증자":
                raise ValueError("business_equity_treasury_anchor_unverified")
            span_end = next(value for value in cells[1:] if value and value != "0")
            anchor = [bonus_cells[headings.index("자본금") + 1], span_end]
        table_metadata = {"unit": "원", "year": end.year, "columns": values,
                          "summaryColumns": [name for name in selected if name in values]}
        fields[scope + "Equity" + key] = {
            **field(node, f"{scope_label} 자본변동표 · {label}", anchor, **placement), "table": table_metadata,
        }
    return fields
