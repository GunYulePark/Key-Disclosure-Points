"""Verify old issue, payment and disposal documents and later treasury rows."""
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
from dividend_candidates import content_sources
from governance_preparation_evidence import only
from prepare_treasury_search import MANIFEST as STOCK_MANIFEST, build_corpus
from treasury_attachment_review import report_url
from treasury_holdings import DATE, dates, share_count, stock_count

MANIFEST = ROOT / "research" / "treasury-transition-sources.json"


def historic_original(path, url, expected, refresh):
    raw = fetch(url, allowed={"dart.fss.or.kr"}) if refresh else path.read_bytes()
    if sha256(raw).hexdigest() != expected:
        raise ValueError(f"treasury_transition_source_changed: {path.name}")
    if refresh:
        path.write_bytes(raw)
    return raw


def official_row(raw, url, node, anchor):
    return proof(url, raw, node, " | ".join(row_cells(node)), anchor=anchor)


def historical_filing(spec, cache, refresh):
    receipt, role = spec["receipt"], spec["role"]
    day = date(int(receipt[:4]), int(receipt[4:6]), int(receipt[6:8]))
    main = historic_original(cache / f"{receipt}-main.html", report_url(receipt), spec["mainSha256"], refresh)
    title = parse_html(main).xpath("normalize-space(//title)")
    if title != spec["title"] or title.split("/")[0] != COMPANIES[spec["companyId"]][0]:
        raise ValueError("treasury_transition_wrong_issuer")
    if spec["section"]:
        urls = [viewer_url(node) for node in nodes(decode(main)) if node["rcpNo"] == receipt and node["text"] == spec["section"]]
    else:
        urls = content_sources(decode(main), receipt, "other")
    if urls != [spec["url"]]:
        raise ValueError("treasury_transition_wrong_section")
    url = urls[0]
    raw = historic_original(cache / f"{receipt}-body.html", url, spec["sha256"], refresh)
    root = parse_html(raw)
    rows = [(node, row_cells(node)) for node in root.xpath("//tr[not(.//tr)]")]
    result = {key: spec[key] for key in ("receipt", "companyId", "role")}
    result["publishedOn"] = day.isoformat()
    if role == "issuance":
        node, values = only(((node, values) for node, values in rows if values[0:1] == ("납입일",)), "treasury_payment_date_missing")
        (paid,) = dates(DATE, values[1])
        if date.fromisoformat(paid) > day or not re.search(r"납입\s*완료", words(root)):
            raise ValueError("treasury_payment_not_confirmed")
        return {**result, "paidOn": paid, "source": official_row(raw, url, node, values[0])}
    if role == "decision":
        node, values = only(((node, values) for node, values in rows if values[0:1] == ("종료일",)), "treasury_exchange_end_missing")
        (end,) = dates(DATE, values[1])
        share_node, share_values = only(((node, values) for node, values in rows if values[0:1] == ("주식수",)), "treasury_issue_quantity_missing")
        return {**result, "shares": share_count(share_values[1]), "endOn": end, "source": official_row(raw, url, node, values[1]),
                "quantity": official_row(raw, url, share_node, share_values[1])}
    disposed, cells = only(((node, values) for node, values in rows if len(values) == 9 and values[1] == "보통주식" and dates(DATE, values[0])),
                           "treasury_disposal_quantity_missing")
    (disposal_label,) = dates(DATE, cells[0])
    notes = [(node, values) for node, values in rows if len(values) == 2 and "교환청구 시점에 확정" in values[1]]
    note = official_row(raw, url, notes[0][0], "실제 본 자기주식 처분내용은 교환사채의 교환청구 시점에 확정되며") if len(notes) == 1 else None
    return {**result, "shares": share_count(cells[3]), "disposalLabel": disposal_label,
            "source": proof(url, raw, disposed, " | ".join(cells), anchor=cells[0], suffix=cells[1]),
            **({"note": note} if note else {})}


def periodic_records(manifest, corpus, cache):
    by_receipt = {}
    by_name = {name: company for company, (name, _) in COMPANIES.items()}
    for chunk in corpus["chunks"]:
        found = by_receipt.setdefault(chunk["receipt"], {})
        for verified in chunk["verifiedRows"]:
            if verified["field"] in {"stock_direct", "stock_other", "stock_absent", "stock_omitted"}:
                found[verified["field"]] = verified
    for spec in manifest["sources"]:
        receipt = spec["receipt"]
        raw = (cache / f"{receipt}-stock.html").read_bytes()
        root = parse_html(raw)
        count, _, issue = stock_count(decode(raw), date.fromisoformat(spec["periodEnd"]))
        if issue or count is None:
            raise ValueError("treasury_transition_unverified_stock_total")
        record = {key: spec[key] for key in ("receipt", "publishedOn", "periodEnd", "version", "sha256")}
        record.update(companyId=by_name[spec["company"]], shares=count, holdings=[])
        for field, evidence in by_receipt[receipt].items():
            node = only(root.xpath(evidence["xpath"]), "treasury_transition_row_missing")
            source = {**evidence, "sha256": spec["sha256"]}
            if field in ("stock_absent", "stock_omitted"):
                record["statement"] = {**source, "excerpt": words(node)}
            else:
                cells = row_cells(node)
                index = cells.index("보통주")
                label, _, amount, _, _, acquired, limit = cells[index - 1:index + 6]
                if label not in {"직접보유", "기타 취득"} or not re.fullmatch(r"\d{4}년", limit):
                    raise ValueError("treasury_transition_year_column_changed")
                excerpt = "구분 | 주식종류 | 보유수량(주) | 취득연도 | 소각기한\n" + " | ".join((label, "보통주", amount, acquired, limit))
                record["holdings"].append({"class": label, "shares": share_count(amount), "limit": limit, **source, "excerpt": excerpt})
        if record["holdings"] and sum(row["shares"] for row in record["holdings"]) != count:
            raise ValueError("treasury_transition_table_total_mismatch")
        yield record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--stock-cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    old = json.loads(MANIFEST.read_text(encoding="utf-8"))
    historical = [historical_filing(spec, args.cache, args.refresh) for spec in old["filings"]]
    for company in ("ckd", "hold"):
        decision, issuance, disposition = (entry for entry in historical if entry["companyId"] == company)
        if decision["publishedOn"] >= issuance["paidOn"] or issuance["paidOn"] != disposition["disposalLabel"] or decision["shares"] != disposition["shares"]:
            raise ValueError("treasury_transition_event_chain_mismatch")
    stock = json.loads(STOCK_MANIFEST.read_text(encoding="utf-8"))
    corpus = build_corpus(stock, args.stock_cache, args.refresh)
    periodic = list(periodic_records(stock, corpus, args.stock_cache))
    write_json(args.output, {"checkedThrough": stock["checkedThrough"], "historical": historical, "periodic": periodic})
    print(f"Verified {len(historical)} historical filings and {len(periodic)} periodic treasury sections")


if __name__ == "__main__":
    main()
