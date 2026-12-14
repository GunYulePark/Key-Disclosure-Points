"""Verify the receipt, document and source row of the registered Jongkundang CP filings."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import json
import re
from urllib.parse import parse_qs, unquote, urldefrag, urlsplit

from check_rag_parsing import local_path
from collector import ROOT, collect_filings, decode, digest, fetch, write_json
from dart_sections import FIELDS, nodes, viewer_url
from disclosure_revision_review import parse_html, snapshot_lock, words
from public_kind_mirrors import verified_kind_body
from scan_kind_review_candidates import STOCK_CODES, kind_page, result_page

MANIFEST = ROOT / "src/ckd-cp-filings.json"
COMPANY = "ckd"


def has_source_row(raw, proof):
    root = parse_html(raw)
    matches = root.xpath(proof["xpath"])
    fragment = urlsplit(proof["url"]).fragment.removeprefix(":~:text=")
    if len(matches) != 1 or digest(raw) != proof["sha256"] or not fragment:
        raise ValueError("cp_original_row_or_edition_changed")
    original = words(matches[0])
    if proof["excerpt"] not in original or unquote(fragment) not in original:
        raise ValueError("cp_original_excerpt_missing")


def dart_body(record):
    filing = record["dart"]
    posted = record["publishedOn"]
    rows, _ = collect_filings(COMPANY, posted, posted)
    selected = next((row for row in rows if row["receipt_no"] == filing["receipt"]), None)
    if not selected or record["filingTitle"] not in selected["title"]:
        raise ValueError("cp_dart_receipt_not_verified")
    main = decode(fetch(selected["url"]))
    parent = parse_html(main.encode("utf-8"))
    if not parent.xpath("string(//title)").startswith("종근당/"):
        raise ValueError("cp_dart_company_mismatch")
    target = urldefrag(filing["source"]["url"]).url
    query = parse_qs(urlsplit(target).query)
    if query.get("rcpNo") != [filing["receipt"]]:
        raise ValueError("cp_dart_viewer_receipt_mismatch")
    if record["periodEnd"]:
        if not any(node["text"] == "2. 감사제도에 관한 사항" and viewer_url(node) == target for node in nodes(main)):
            raise ValueError("cp_dart_section_unverified")
    else:
        parameters = [query.get(key, []) for key in FIELDS]
        if any(len(value) != 1 for value in parameters):
            raise ValueError("cp_dart_viewer_parameters_invalid")
        arguments = r"\s*,\s*".join(re.escape(json.dumps(value[0])) for value in parameters)
        if not re.search(r"\bviewDoc\(\s*" + arguments + r"\s*,\s*\"\"\s*\)", main):
            raise ValueError("cp_dart_document_not_selected")
    return fetch(target)


def kind_body(record, cache):
    day = date.fromisoformat(record["publishedOn"])
    listing = result_page(kind_page(COMPANY, day, day, 1), COMPANY, day, day)[1]
    filing = record["kind"]
    proof = filing["source"]
    selected = next((row for row in listing if row["kindReceipt"] == filing["receipt"]), None)
    if (not selected or selected["publishedAt"] != filing["publishedAt"]
            or record["filingTitle"] not in re.sub(r"\s+", "", selected["title"])):
        raise ValueError("cp_kind_receipt_not_verified")
    mirror = {"company": COMPANY, "stockCode": STOCK_CODES[COMPANY], "kindReceipt": filing["receipt"],
              "publishedOn": record["publishedOn"], "kindUrl": urldefrag(proof["url"]).url,
              "kindSha256": proof["sha256"], "kindPublishedAt": filing["publishedAt"], "kindTitle": selected["title"]}
    return verified_kind_body(mirror, cache, {(COMPANY, day): listing}, True).read_bytes()


def verified_filing(record, cache):
    variants = {"dart": dart_body(record), "kind": kind_body(record, cache)}
    for source, raw in variants.items():
        has_source_row(raw, record[source]["source"])
    if record["dart"]["source"]["excerpt"] != record["kind"]["source"]["excerpt"]:
        raise ValueError("cp_mirrored_excerpt_mismatch")
    return record


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--cache", type=local_path, default=ROOT / ".local/cp-followup/search-official")
    cli.add_argument("--out", type=local_path, default=ROOT / ".local/event-search/ckd-cp-verified.json")
    args = cli.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    if (manifest["schemaVersion"], manifest["issuer"], manifest["stockCode"]) != (1, COMPANY, STOCK_CODES[COMPANY]):
        raise ValueError("cp_filing_registry_mismatch")
    with ThreadPoolExecutor(max_workers=4) as pool:
        records = dict(zip(manifest["filings"], pool.map(lambda row: verified_filing(row, args.cache),
                                                         manifest["filings"].values()), strict=True))
    with snapshot_lock(args.out):
        write_json(args.out, {**manifest, "filings": records})
    print(f"Verified {len(records)} CP filing editions in DART and KIND.")


if __name__ == "__main__":
    main()
