"""Reopen the monitored issuers' official aggregate compensation rows."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
import re

from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, proof, row_cells, words
from governance_preparation_evidence import only


MANIFEST = ROOT / "research" / "compensation-review-sources.json"
ROLE_TITLES = {"annual": "사업보고서", "half": "반기보고서", "half-correction": "반기보고서", "quarter": "분기보고서"}
SLOT_INDEX = {"당기": 0, "전기": 1, "전전기": 2}
AGGREGATE = "2-1. 이사ㆍ감사 전체"
PERFORMANCE = "3-2. 이사ㆍ감사 보수 및 성과 간 연동"
PRIOR_PRICE = re.compile(r"2025년 12월 30일 ([\d,]+)원, 2024년 12월 30일 ([\d,]+)원")


def read_original(url, path, digest, refresh):
    raw = fetch(url, allowed={"dart.fss.or.kr"}) if refresh else path.read_bytes()
    if sha256(raw).hexdigest() != digest:
        raise ValueError(f"compensation_source_changed: {path.name}")
    if refresh:
        path.write_bytes(raw)
    return raw


def table_near(root, caption, units):
    heading = only((node for node in root.xpath('./body/p | ./p') if words(node) == caption), "compensation_wrong_caption")
    unit, table = heading.xpath('following-sibling::*[position() <= 2]')
    if unit.tag != "table" or table.tag != "table" or "".join(words(unit).split()) != "(단위:" + units + ")":
        raise ValueError("compensation_wrong_table_or_units")
    return table


def amount(value):
    if not re.fullmatch(r"(?:\d+|\d{1,3}(?:,\d{3})+)", value):
        raise ValueError("compensation_wrong_reported_number")
    return value


def row_proof(root, url, raw, node, label, period_label, columns, values, *anchors):
    whole = words(root)
    anchor = next((value for value in anchors if whole.count(value) == 1), None)
    if not anchor:
        raise ValueError("compensation_row_anchor_ambiguous")
    excerpt = f"{label} · {period_label}\n" + " | ".join(columns) + "\n" + " | ".join(values)
    return proof(url, raw, node, excerpt, anchor=anchor)


def aggregate_rows(root, url, raw, period_end, legacy):
    table = table_near(root, AGGREGATE, "백만원" if legacy else "백만원,주")
    head = list(map(row_cells, table.xpath('./thead/tr')))
    expected_prefix = ("인원수", "보수총액", "1인당 평균보수액") if legacy else ("사업연도", "인원수", "보수총액", "1인당평균보수액")
    if head[0][:len(expected_prefix)] != expected_prefix or not legacy and head[0][4] != "보수총액 중주식기준보상지급액":
        raise ValueError("compensation_aggregate_headers_changed")
    rows = table.xpath('./tbody/tr')
    if len(rows) != (1 if legacy else 3):
        raise ValueError("compensation_aggregate_period_count_changed")
    result = {}
    for node in rows:
        columns = row_cells(node)
        label, values = ("당기", columns) if legacy else (columns[0], columns[1:])
        period = str(int(period_end[:4]) - SLOT_INDEX[label])
        count, total, average = map(amount, values[:3])
        if len(values) != (4 if legacy else 10) or period in result:
            raise ValueError("compensation_invalid_aggregate_row")
        row = {"period": period, "label": label, "count": count, "total": total, "average": average,
               **row_proof(root, url, raw, node, AGGREGATE, label + " · 백만원", expected_prefix[-3:], values[:3], total, average)}
        if not legacy:
            payment, exercisable, not_exercisable, balance, unpaid, value = values[3:9]
            for item in values[3:9]:
                if item != "-":
                    amount(item)
            row["equity"] = {"payment": payment, "exercisable": exercisable, "notExercisable": not_exercisable,
                             "balance": balance, "unpaid": unpaid, "marketValue": value}
        result[period] = row
    return result


def performance_rows(root, url, raw, period_end):
    table = table_near(root, PERFORMANCE, "백만원")
    header, = list(map(row_cells, table.xpath('./thead/tr')))
    if header != ("사업연도", "이사의보수 총액*", "이사의 1인당 평균보수액", "감사의보수총액**",
                  "감사의 1인당 평균보수액", "영업이익", "총 주주 수익률 (TSR)***", "기타 지표"):
        raise ValueError("compensation_performance_headers_changed")
    result = {}
    for node in table.xpath('./tbody/tr'):
        values = row_cells(node)
        label, director, average, auditor, average_audit, profit, tsr, other = values
        period = str(int(period_end[:4]) - SLOT_INDEX[label])
        if period in result or not re.fullmatch(r"-?\d+(?:\.\d+)?%", tsr):
            raise ValueError("compensation_invalid_performance_row")
        result[period] = {"period": period, "label": label, "directorTotal": amount(director), "directorAverage": amount(average),
                          "auditorTotal": amount(auditor), "auditorAverage": amount(average_audit),
                          "operatingProfit": ("-" if profit.startswith("-") else "") + amount(profit.removeprefix("-")), "tsr": tsr, "other": other,
                          **row_proof(root, url, raw, node, PERFORMANCE, label + " · 금액 백만원, TSR %", header, values, tsr, director, profit)}
    if len(result) != 3:
        raise ValueError("compensation_performance_period_count_changed")
    return result


def prior_year_prices(root, url, raw):
    notes = [(node, PRIOR_PRICE.search(text)) for node in root.xpath("/html/body/p")
             if "각 사업연도말 종가" in (text := words(node))]
    matches = [(node, match) for node, match in notes if match]
    if not matches or len({match.groups() for _, match in matches}) != 1:
        raise ValueError("compensation_price_footnotes_missing_or_conflicting")
    node, match = matches[0]
    anchor = "이사ㆍ감사 전체를 대상으로 재무상태표상"
    if words(root).count(anchor) != 1:
        raise ValueError("compensation_aggregate_note_ambiguous")
    end, start = (int(amount(value).replace(",", "")) for value in match.groups())
    return {"endWon": end, "startWon": start, **proof(url, raw, node, words(node), anchor=anchor, end=match[0])}


def annual_cash_dividend(main, receipt, spec, cache, refresh):
    candidates = [viewer_url(n) for n in nodes(decode(main)) if n["rcpNo"] == receipt and n["text"].endswith("배당에 관한 사항")]
    if candidates != [spec["url"]]:
        raise ValueError("compensation_wrong_annual_dividend_section")
    raw = read_original(spec["url"], cache / f"{receipt}-dividend.html", spec["sha256"], refresh)
    root = parse_html(raw)
    label = "주당 현금배당금(원)"
    node = only((node for node in root.xpath("/html/body/table/tbody/tr") if row_cells(node)[:2] == (label, "보통주")), "compensation_wrong_dividend_row")
    header = node.xpath("../preceding-sibling::thead/tr[2]")
    values = row_cells(node)
    if len(header) != 1 or row_cells(header[0])[0] != spec["cycle"] or len(values) != 5 or words(root).count(label) != 1:
        raise ValueError("compensation_wrong_dividend_period")
    excerpt = f"당기 · {spec['cycle']} · 2025년 결산\n" + " | ".join(values[:3])
    return {"won": int(amount(values[2]).replace(",", "")), **proof(spec["url"], raw, node, excerpt, anchor=label)}


def read_filing(spec, cache, refresh):
    receipt, role, company = (spec[key] for key in ("receipt", "role", "companyId"))
    published_on = date(int(receipt[:4]), int(receipt[4:6]), int(receipt[6:8]))
    title = COMPANIES[company][0] + "/" + ROLE_TITLES[role] + "/" + published_on.strftime("%Y.%m.%d")
    main = read_original("https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt, cache / f"{receipt}-main.html", spec["mainSha256"], refresh)
    matches = [viewer_url(n) for n in nodes(decode(main)) if n["rcpNo"] == receipt and n["text"] == "2. 임원의 보수 등"]
    if matches != [spec["url"]] or parse_html(main).xpath("normalize-space(//title)") != title or spec["title"] != title:
        raise ValueError("compensation_wrong_filing_or_section")
    url = matches[0]
    raw = read_original(url, cache / f"{receipt}-pay.html", spec["sha256"], refresh)
    body = parse_html(raw)
    result = {"publishedOn": published_on.isoformat(), **{key: spec[key] for key in ("companyId", "receipt", "periodEnd", "role", "sha256")}}
    omitted = [p for p in body.xpath('/html/body/p') if "임원의 보수 등은 기업공시서식 작성기준에 따라 분기보고서에는 기재를 생략" in words(p)]
    if omitted:
        if role != "quarter" or len(omitted) != 1 or body.xpath("//table"):
            raise ValueError("compensation_omission_scope_unverified")
        text = words(omitted[0])
        return {**result, "omission": proof(url, raw, omitted[0], text, anchor=text)}
    annual = role == "annual"
    if annual:
        result["priorCashDividend"] = annual_cash_dividend(main, receipt, spec["dividend"], cache, refresh)
    if role in {"half", "quarter"}:
        result["priorPrices"] = prior_year_prices(body, url, raw)
    return {**result, "aggregate": aggregate_rows(body, url, raw, spec["periodEnd"], annual),
            "performance": {} if annual else performance_rows(body, url, raw, spec["periodEnd"])}


def build_snapshot(manifest, cache, refresh):
    checked = date.fromisoformat(manifest["checkedThrough"]).isoformat()
    cache.mkdir(parents=True, exist_ok=True)
    result = [read_filing(spec, cache, refresh) for spec in manifest["filings"]]
    if len({filing["receipt"] for filing in result}) != len(result) or any(not filing["periodEnd"] < filing["publishedOn"] <= checked for filing in result):
        raise ValueError("compensation_filing_chronology_invalid")
    for company in COMPANIES:
        selected = [filing for filing in result if filing["companyId"] == company]
        if {filing["role"] for filing in selected if filing["role"] != "half-correction"} != {"annual", "half", "quarter"}:
            raise ValueError("compensation_issuer_period_coverage_incomplete")
    return {"checkedThrough": checked, "filings": result}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--refresh", action="store_true")
    options = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    result = build_snapshot(manifest, options.cache, options.refresh)
    write_json(options.output, result)
    print(f"Verified compensation in {len(result['filings'])} public receipts")


if __name__ == "__main__":
    main()
