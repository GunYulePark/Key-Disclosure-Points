"""Verify the scope of three published 2026 AGM agenda tables in DART and KIND."""
from __future__ import annotations

import argparse
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit

from agm_charter_evidence import RESULT_HEADER, agenda_results, statements
from check_public_citation_targets import locator_state, source_blocks
from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, decode, fetch, write_json
from disclosure_revision_review import parse_html, proof, row_cells
from dividend_candidates import content_sources, normalized
from public_kind_mirrors import verified_kind_body
from scan_kind_review_candidates import STOCK_CODES


def read_json(filename):
    return json.loads((ROOT / filename).read_text(encoding="utf-8"))


def dart_body(cache, company, day, expected, refresh):
    name = COMPANIES[company][0]
    receipt = expected["receipt"]
    original = expected["url"].split("#", 1)[0]
    host = {"dart.fss.or.kr"}
    main = cache / (receipt + "-main.html")
    body = cache / (receipt + "-body.html")
    if refresh or not main.exists():
        main.write_bytes(fetch("https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt, allowed=host))
    wrapper = main.read_bytes()
    title = parse_html(wrapper).xpath("normalize-space(//title)")
    if title != f"{name}/정기주주총회결과/{day.replace('-', '.')}" or content_sources(decode(wrapper), receipt, "meeting_result") != [original]:
        raise ValueError("treasury_approval_dart_selection_changed")
    if refresh or not body.exists():
        body.write_bytes(fetch(original, allowed=host))
    raw = body.read_bytes()
    if sha256(raw).hexdigest() != expected["sha256"]:
        raise ValueError("treasury_approval_dart_body_changed")
    return receipt, original, raw


def meeting_proofs(receipt, url, raw, registration, day):
    root = parse_html(raw)
    rows = agenda_results((url, receipt, raw, root), day, registration["cycle"])
    counts = [(node, cells) for node, cells in statements(root, RESULT_HEADER) if cells]
    headers = [(node, cells) for node, cells in counts if tuple(map(normalized, cells[:4])) == RESULT_HEADER]
    if len(headers) != 1:
        raise ValueError("treasury_approval_agenda_header_unverified")
    header, names = headers[0]
    table_rows = [(node, row_cells(node)) for node in header.getparent().xpath("./tr")]
    agenda_cells = table_rows[2:]
    if (len(table_rows) < 3 or table_rows[0][0] != header or not table_rows[1][1][0].startswith("찬성률") or
            any(len(cells) != 8 for _, cells in agenda_cells) or
            [cells[0] for _, cells in agenda_cells] != list(rows) or
            any(re.search(r"(?:자기주식|자사주).{0,24}(?:보유|처분).{0,10}(?:계획|승인)", normalized(cells[2]))
                for _, cells in agenda_cells)):
        raise ValueError("treasury_approval_agenda_coverage_or_plan_changed")
    originals = {"agenda": proof(url, raw, header, " | ".join(names[:4]), anchor=names[2]),
                 "charter": rows[registration["charterAgenda"]],"finance": rows["1"]}
    blocks = source_blocks(root)
    for claim in originals.values():
        if locator_state(root, blocks, (claim["xpath"],), urlsplit(claim["url"]).fragment)["state"] != "matched":
            raise ValueError("treasury_approval_location_unverified")
    agenda_text = "\n".join(" | ".join(cells) for _, cells in table_rows)
    return {"receipt": receipt, "count": len(rows), **originals,
            "agendaSha256": sha256(agenda_text.encode("utf-8")).hexdigest()}, agenda_text


def prepare(cache, refresh):
    charter = read_json("src/agm-charter-rows.json")
    mirrors = read_json("research/treasury-approval-kind-sources.json")
    day = charter["meetingDate"]
    listed = {}
    companies = {}
    passages = {}
    for company, registration in charter["companies"].items():
        expected = registration["results"]["1"]
        dart = dart_body(cache, company, day, expected, refresh)
        mirror = {**mirrors[company], "company": company, "stockCode": STOCK_CODES[company],
                  "publishedOn": day, "kindTitle": "정기주주총회결과"}
        complete = all((cache / filename).exists() for filename in (
            mirror["kindReceipt"] + "-viewer.html", mirror["kindReceipt"] + "-body.html",
            mirror["kindReceipt"] + "-contents.html", f"{company}-{day}-listing.html"))
        kind_path = verified_kind_body(mirror, cache, listed, refresh or not complete, verify_listing=True)
        dart_proofs, dart_rows = meeting_proofs(*dart, registration, day)
        kind_proofs, kind_rows = meeting_proofs(mirror["kindReceipt"], mirror["kindUrl"], kind_path.read_bytes(), registration, day)
        if dart_rows != kind_rows or dart_proofs["charter"] != registration["results"][registration["charterAgenda"]]:
            raise ValueError("treasury_approval_agenda_mirror_changed")
        passages.update({dart_proofs["receipt"]: dart_rows, kind_proofs["receipt"]: kind_rows})
        companies[company] = {"cycle": registration["cycle"], "charterAgenda": registration["charterAgenda"],
                              "DART": dart_proofs, "KIND": {**kind_proofs, "publishedAt": mirror["kindPublishedAt"]}}
    return {"schemaVersion": 1, "meetingDate": day, "fiscalYear": charter["fiscalYear"], "companies": companies}, passages


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=local_path, default=ROOT / ".local/treasury-approval/official")
    parser.add_argument("--output", type=local_path)
    parser.add_argument("--passages-output", type=local_path)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    data, passages = prepare(args.cache, args.refresh)
    if args.output:
        write_json(args.output, data)
    if (ROOT / "src/treasury-approval-meetings.json").exists() and data != read_json("src/treasury-approval-meetings.json"):
        raise ValueError("treasury_approval_snapshot_changed")
    if args.passages_output:
        write_json(args.passages_output, {"schemaVersion": 1,"passages": passages})
    print(f"Verified {len(data['companies']) * 2} official AGM result documents and "
          f"{sum(company['DART']['count'] for company in data['companies'].values())} mirrored agenda rows")


if __name__ == "__main__":
    main()
