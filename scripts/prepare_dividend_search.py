"""Prepare a local retrieval experiment from pinned public dividend and AGM HTML."""
from __future__ import annotations

import argparse
from collections import defaultdict
import json
from pathlib import Path

from collector import COMPANIES, decode, write_json
from check_disclosure_chunks import html_group
from check_dividend_kind_rows import verified_editions
from check_rag_parsing import local_path
from disclosure_chunks import chunk_id, covers, fixed_chunks, origin_id, structure_chunks
from dividend_review_rows import VOTE_MONTH_DAY_HEADERS, build_snapshot

HEADERS = ("번호", "결의구분", "가결여부")
STOCK_CODES = {"ckd": "185750", "hold": "001630", "kb": "214390"}
FILING_TITLES = {
    "record": "배당기준일 결정",
    "decision": "현금배당 이사회 결정",
    "result": "정기주주총회 결과",
    "vote": "정기주주총회 의결권 기준일 설정",
    "notice": "결산배당 기준일 사전 안내",
}


def table_groups(root):
    tree = root.getroottree()
    for table_index, table in enumerate(root.xpath("//table")):
        rows = table.xpath("./thead/tr | ./tbody/tr | ./tr")
        if not rows:
            continue
        header_text = "".join(rows[0].text_content().split())
        cells = tuple("".join(cell.text_content().split()) for cell in rows[0].xpath("./th|./td"))
        header_count = 0
        if len(rows) > 2 and all(word in header_text for word in HEADERS):
            header_count = 2
        elif len(rows) >= 2 and cells == VOTE_MONTH_DAY_HEADERS:
            header_count = 1
        yield html_group(root, {"id": f"table-{table_index}", "table": tree.getpath(table),
                               "headers": header_count, "before": []})


def readings(version, original, method, size):
    from lxml import html

    raw = original.read_bytes()
    root = html.fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
    groups = list(table_groups(root))
    parts = {part.id: part for group in groups for part in (*group.context, *group.body)}
    at_path = {part.location["xpath"]: part for part in parts.values()}
    whole_fields = {}
    for field, row in version["fields"].items():
        part = at_path[row["xpath"]]
        context = next(group.context for group in groups if part in group.body)
        support = {item.id: item for item in (*context, *(at_path[path] for path in row.get("supportingRows", [])))}
        supporting = tuple(item.whole() for item in support.values())
        if version["role"] == "vote" and field == "voteDate":
            supporting += (at_path[version["fields"]["votePurpose"]["xpath"]].whole(),)
        whole_fields[field] = (part.whole(), *supporting)
    if method == "structure-v1":
        chunks = structure_chunks(groups, size)
    else:
        chunks = fixed_chunks(list(parts.values()), size, size * 15 // 100)
    issuer = COMPANIES[version["companyId"]]
    receipt, digest = version["receipt"], version["sha256"]
    fiscal_year, date = version["fiscalYear"], version["publishedOn"]
    title = f"{issuer[0]} {fiscal_year}년 결산 {FILING_TITLES[version['role']]} · {date} · 접수번호 {receipt}"
    authority = {"kindPublishedAt": version["kindPublishedAt"]} if "kindPublishedAt" in version else {}
    if authority:
        title += f" · KIND {version['kindPublishedAt']}"
    for spans in chunks:
        supported = {key: version["fields"][key] for key, required in whole_fields.items() if covers(spans, required)}
        if authority and not supported:
            continue
        yield {
            "id": chunk_id(receipt, digest, method, spans), "source": receipt,
            "url": version["url"], "sha256": digest, "title": title, "company": issuer[0],
            "stockCode": STOCK_CODES[version["companyId"]], "corporationCode": issuer[1],
            "receipt": receipt, "publishedOn": date, **authority,
            "periodEnd": fiscal_year + "-12-31", "fiscalCycle": version["fiscalCycle"], "filingRole": version["role"],
            "annualValues": {key: row["value"] for key, row in supported.items()},
            "verifiedRows": {key: {"xpath": row.get("supportingRows", [row["xpath"]])[0], "anchor": row["anchor"]}
                             for key, row in supported.items() if row.get("anchor")},
            "text": "\n".join(parts[span.part].text[span.start:span.end] for span in spans),
            "locations": [{"partId": span.part, "spanId": origin_id(receipt, digest, span),
                           **parts[span.part].location} for span in spans],
        }


def bind_questions(questions, versions, chunks):
    editions = {version["receipt"]: version for version in versions}
    candidate_ids = defaultdict(list)
    for chunk in chunks:
        for field in chunk["annualValues"]:
            candidate_ids[(chunk["receipt"], field)].append(chunk["id"])
    for question in questions:
        groups = []
        for index, alternatives in enumerate(question["alternatives"]):
            identifiers = []
            if not alternatives:
                raise ValueError("empty_expected_evidence_group")
            for receipt, field in alternatives:
                edition = editions[receipt]
                if edition["publishedOn"] > question["asOf"] or field not in edition["fields"]:
                    raise ValueError("expected_evidence_not_available")
                identifiers.extend(candidate_ids[(receipt, field)])
            groups.append(list(dict.fromkeys(identifiers)) or [f"unpreserved-{question['id']}-{index}"])
        yield {"id": question["id"], "text": question["question"], "asOf": question["asOf"], "groups": groups,
               "forbiddenSources": [receipt for receipt, version in editions.items()
                                    if version["publishedOn"] > question["asOf"]]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--kind-cache", type=local_path, help="Include the verified KIND versions in the same local index")
    parser.add_argument("--refresh-kind", action="store_true", help="Recheck the official KIND listing and selected HTML")
    parser.add_argument("--questions", type=local_path, help="Optional separate QA input for a local retrieval experiment")
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--size", type=int, default=512)
    parser.add_argument("--method", choices=["structure-v1", "fixed-v1"], default="structure-v1")
    args = parser.parse_args()
    if args.size < 1:
        parser.error("--size must be positive")
    if args.refresh_kind and not args.kind_cache:
        parser.error("--refresh-kind requires --kind-cache")
    sources = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    snapshot = build_snapshot(sources, cache=args.cache)
    originals = [(version, args.cache / (version["receipt"] + ".html")) for version in snapshot["versions"]]
    if args.kind_cache:
        originals.extend(verified_editions(args.kind_cache, args.cache, args.refresh_kind, snapshot["versions"]))
    chunks = [chunk for version, original in originals for chunk in readings(version, original, args.method, args.size)]
    if not args.questions:
        write_json(args.output, {"schemaVersion": 1, "kind": "public-annual-dividend",
                                 "checkedThrough": snapshot["checkedThrough"], "chunks": chunks})
        print(f"Prepared {len(chunks)} public chunks for the local search index")
        return
    questions = json.loads(args.questions.read_text(encoding="utf-8"))
    examples = list(bind_questions(questions, (version for version, _ in originals), chunks))
    write_json(args.output, {"chunks": chunks, "questions": examples})
    lost = sum(group[0].startswith("unpreserved-") for example in examples for group in example["groups"])
    print(f"Prepared {len(chunks)} chunks, {len(examples)} questions, {lost} unpreserved evidence groups")


if __name__ == "__main__":
    main()
