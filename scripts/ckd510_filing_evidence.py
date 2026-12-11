"""Verify the financial and timing rows of the published CKD-510 disclosures."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import quote

from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, proof, row_cells, words
from dividend_candidates import content_sources
from governance_preparation_evidence import only
from treasury_attachment_review import report_url

MANIFEST = ROOT / "research" / "ckd510-filing-sources.json"
USD = r"USD\s*([\d,]+)"


def read_exact(path, url, digest, refresh):
    raw = fetch(url, allowed={"dart.fss.or.kr"}) if refresh else path.read_bytes()
    if sha256(raw).hexdigest() != digest:
        raise ValueError(f"ckd510_original_changed: {path.name}")
    if refresh:
        path.write_bytes(raw)
    return raw


def amounts(text):
    return [int(amount.replace(",", "")) for amount in re.findall(USD, text)]


def original(root, url, raw):
    node = only((row for row in root.xpath("//tr[not(.//tr)]") if row_cells(row)[:1] == ("2. 주요내용",)), "ckd510_initial_terms_missing")
    text = row_cells(node)[1]
    counterparty = re.search(r"계약상대방\s*:\s*(Novartis Pharma AG)\s*\(", text)
    signed = re.search(r"계약체결일\s*:\s*-\s*(\d{4})년\s*(\d{2})월\s*(\d{2})일", text)
    terms = re.search(r"총액\s*:\s*USD.+?경상기술료\s*:\s*순매출액에 따른 경상기술료 별도 수령", text)
    if not counterparty or not signed or not terms or "동 계약은 조건부 계약" not in text:
        raise ValueError("ckd510_initial_terms_unverified")
    total, upfront, milestones = amounts(terms[0])
    return {"signedOn": date(*(int(item) for item in signed.groups())).isoformat(), "counterparty": counterparty[1],
            "totalUsd": total, "upfrontUsd": upfront, "conditionalUsd": milestones,
            "terms": proof(url, raw, node, terms[0], anchor="총액 : USD " + f"{total:,}")}


def invoice(root, url, raw):
    rows = [(node, row_cells(node)) for node in root.xpath("//tr[not(.//tr)]")]
    body, (_, text) = only(((node, cells) for node, cells in rows if cells[:1] == ("2. 주요내용",)), "ckd510_invoice_body_missing")
    decision, (label, day) = only(((node, cells) for node, cells in rows if cells[:1] == ("3. 결정(확인)일자",)), "ckd510_invoice_date_missing")
    note = only((node for node, cells in rows if any("당사 Invoice 발행일임" in cell for cell in cells)), "ckd510_invoice_note_missing")
    subject = re.search(USD + r"\s*수령 예정", text)
    if not subject or "CKD-510" not in text:
        raise ValueError("ckd510_invoice_state_unverified")
    (amount,) = amounts(subject[0])
    return {"amountUsd": amount, "invoiceOn": date.fromisoformat(day).isoformat(),
            "expected": proof(url, raw, body, subject[0], anchor=subject[0]),
            "dateRow": proof(url, raw, decision, label + " | " + day, anchor=label, suffix=day),
            "invoiceNote": proof(url, raw, note, "당사 Invoice 발행일임.", anchor="당사 Invoice 발행일임.")}


def periodic(root, url, raw, company):
    table = only((table for table in root.xpath("/html/body/table")
                  if "CKD-510의 연구" in words(table) and "Novartis Pharma AG" in words(table) and "⑥수취금액" in "".join(words(table).split())),
                 "ckd510_periodic_contract_table_missing")
    only((node for node in table.xpath("preceding-sibling::p[position()<=2]") if "품목 : CKD-510" in words(node)),
         "ckd510_periodic_contract_caption_missing")
    details = [(node, cells) for node in table.xpath("./tbody/tr") if (cells := row_cells(node))]
    received, (heading, value) = only(((node, cells) for node, cells in details if "".join(cells[0].split()) == "⑥수취금액"),
                                      "ckd510_periodic_received_row_missing")
    listed = amounts(value)
    if not 1 <= len(listed) <= 2:
        raise ValueError("ckd510_periodic_unexpected_received_columns")
    upfront = listed[0]
    milestone = listed[-1] if len(listed) == 2 else None
    # Numeric values recur in the summary table. The verified heading scopes the text directive to the detailed row.
    start = re.search(r"계약금\s*:\s*" + USD, value)
    if not start:
        raise ValueError("ckd510_periodic_upfront_missing")
    received_source = proof(url, raw, received, heading + " | " + value)
    anchor = quote(heading, safe="") + "-," + quote(start[0], safe="")
    if milestone:
        anchor += "," + quote(f"USD {milestone:,}", safe="")
    received_source["url"] += "#:~:text=" + anchor
    adjacent, = table.xpath("following-sibling::*[1][self::p]")
    note = words(adjacent)
    basis = re.search(r"마일스톤 수취일\(\d{4}\.\d{2}\.\d{2}\)", note)
    source = proof(url, raw, adjacent, basis[0], anchor=start[0], prefix=heading, end=basis[0]) if basis else None
    if company == "hold" and "종근당" not in words(root):
        raise ValueError("ckd510_consolidated_subsidiary_identity_missing")
    return {"upfrontUsd": upfront, "milestoneUsd": milestone, "received": received_source, "reportedDate": source}


def filing(spec, cache, refresh):
    receipt, role, company = (spec[key] for key in ("receipt", "role", "companyId"))
    published = date.fromisoformat(f"{receipt[:4]}-{receipt[4:6]}-{receipt[6:8]}")
    main = read_exact(cache / f"{receipt}-main.html", report_url(receipt), spec["mainSha256"], refresh)
    title = parse_html(main).xpath("normalize-space(//title)")
    if title != spec["title"] or title.split("/")[0] != COMPANIES[company][0]:
        raise ValueError("ckd510_filing_issuer_mismatch")
    decoded = decode(main)
    if role == "periodic":
        urls = [viewer_url(node) for node in nodes(decoded)
                if node["rcpNo"] == receipt and "주요계약" in node["text"] and "연구개발" in node["text"]]
    else:
        urls = content_sources(decoded, receipt, "other")
    if urls != [spec["url"]]:
        raise ValueError("ckd510_filing_section_mismatch")
    url = urls[0]
    raw = read_exact(cache / f"{receipt}-contract.html", url, spec["sha256"], refresh)
    root = parse_html(raw)
    result = {key: spec[key] for key in ("receipt", "companyId", "role", "periodEnd", "sha256")}
    fields = original(root, url, raw) if role == "contract" else invoice(root, url, raw) if role == "invoice" else periodic(root, url, raw, company)
    return {**result, "publishedOn": published.isoformat(), **fields}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--refresh", action="store_true")
    options = parser.parse_args()
    options.cache.mkdir(parents=True, exist_ok=True)
    specs = json.loads(MANIFEST.read_text(encoding="utf-8"))
    filings = [filing(spec, options.cache, options.refresh) for spec in specs["filings"]]
    first = only((row for row in filings if row["role"] == "contract"), "ckd510_initial_missing")
    expected = only((row for row in filings if row["role"] == "invoice"), "ckd510_invoice_missing")
    if first["totalUsd"] != first["upfrontUsd"] + first["conditionalUsd"] or expected["invoiceOn"] != expected["publishedOn"]:
        raise ValueError("ckd510_filing_contract_terms_unverified")
    if any(row["publishedOn"] > specs["checkedThrough"] or row.get("periodEnd") and row["periodEnd"] >= row["publishedOn"] for row in filings):
        raise ValueError("ckd510_filing_chronology_unverified")
    write_json(options.output, {"checkedThrough": specs["checkedThrough"], "filings": filings})
    print(f"Verified {len(filings)} public CKD-510 disclosure versions")


if __name__ == "__main__":
    main()
