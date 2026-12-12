"""Verify KSD listing records against the issuer and the issued bond tranches."""
from __future__ import annotations

import argparse
from datetime import datetime
from pathlib import Path
from urllib.parse import urlencode
import json

from check_rag_parsing import local_path
from collector import ROOT, digest, fetch, write_json
from disclosure_revision_review import parse_html, proof, row_cells
from dividend_review_rows import unique


KSD = "m.seibro.or.kr"
ISSUER = "종근당홀딩스"
ISSUED_RECEIPT = "20260701000582"
BONDS = {"4-1": "KR6001631G77", "4-2": "KR6001632G76"}


def verify_tranche(series, isin, filed, cache, refresh):
    query = urlencode({"InOrdSel": "all", "txt_code": isin, "txt_sch": ISSUER + series})
    url = f"https://{KSD}/cnts/bond/selectDetailSearch.do?{query}"
    original = cache / f"{isin}.html"
    if refresh:
        raw = fetch(url, allowed={KSD})
        original.write_bytes(raw)
    else:
        raw = original.read_bytes()
    document = parse_html(raw)
    rows = [(node, cells) for node in document.xpath("//section//table/tbody/tr") if len(cells := row_cells(node)) == 2]

    def read(field):
        entry = unique((node, cells[1]) for node, cells in rows if cells[0] == field)
        if entry is None or not entry[1]:
            raise ValueError("bond_registry_field_missing")
        return entry

    tranche = series.replace("-", "")
    actual_amount = filed["issued" + tranche]
    maturity = datetime.strptime(actual_amount["source"]["excerpt"].split(" | ")[-1], "%Y년 %m월 %d일")
    payment = datetime.strptime(filed["payment" + tranche]["value"], "%Y년 %m월 %d일")
    expected = {"종목명": ISSUER + series, "종목코드": isin, "발행자": ISSUER,
                "발행금액": actual_amount["value"] + "원", "만기일": maturity.strftime("%Y/%m/%d"),
                "발행일": payment.strftime("%Y/%m/%d")}
    if any(read(field)[1] != value for field, value in expected.items()):
        raise ValueError("bond_registry_issuer_or_terms_mismatch")
    node, display = read("상장일")
    listed = datetime.strptime(display, "%Y/%m/%d")
    if not payment <= listed < maturity:
        raise ValueError("bond_registry_listing_date_order")
    listing = proof(url, raw, node, "상장일 | " + display, anchor="상장일", end=display)
    identity = {"name": expected["종목명"], "issuer": ISSUER, "issuedOn": payment.date().isoformat(),
                "maturityOn": maturity.date().isoformat(), "issueAmountWon": actual_amount["value"].replace(",", "")}
    fingerprint = digest([isin, identity, listing["url"], listing["xpath"], listing["excerpt"]])
    return {"isin": isin, "series": series, "listedOn": listed.date().isoformat(),
            "listing": listing, "identification": identity, "evidenceSha256": fingerprint}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--refresh", action="store_true")
    options = parser.parse_args()
    if options.refresh:
        options.cache.mkdir(parents=True, exist_ok=True)
    filings = json.loads((ROOT / "src/public-disclosure-events.json").read_text(encoding="utf-8"))["filings"]
    filing = unique(row for row in filings if row["receipt"] == ISSUED_RECEIPT and row["issuer"] == "hold" and row["role"] == "issued")
    if filing is None:
        raise ValueError("bond_issued_report_missing")
    rows = {row["key"]: row for row in filing["rows"]}
    bonds = [verify_tranche(series, isin, rows, options.cache, options.refresh) for series, isin in BONDS.items()]
    write_json(options.output, {"issuer": "hold", "issuedReceipt": ISSUED_RECEIPT, "bonds": bonds})


if __name__ == "__main__":
    main()
