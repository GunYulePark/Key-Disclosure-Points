"""Reopen pinned public correction rows for the local search index."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import parse_qs, urldefrag, urlsplit

from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import BUSINESS_PURPOSE_FIELD, PAY_TOTAL_FIELD, parse_html, row_cells, words
from treasury_attachment_review import report_url
from treasury_holdings import compact

STOCK_CODES = {"ckd": "185750", "hold": "001630", "kb": "214390"}
FIELDS = {
    ("business_suspension", "5.향후대책"): "response",
    ("business_suspension", "6.영업정지영향"): "impact",
    ("facility_investment", "2.투자내역-투자금액(원)"): "investment_amount",
    ("facility_investment", "2.투자내역-자기자본대비(%)"): "equity_ratio",
    ("facility_investment", "7.기타투자판단에참고할사항"): "investment_note",
    ("treasury_attachment", "[첨부]자기주식보고서"): "treasury_attachment",
    ("treasury_body", "I.회사의개요-4.주식의총수등"): "treasury_body",
    ("executive_pay_total", PAY_TOTAL_FIELD): "pay_total",
    ("business_purpose", BUSINESS_PURPOSE_FIELD): "business_purpose",
    ("inquiry_reference", "2.내용"): "inquiry_reference",
    ("xbrl_metadata", "XBRL"): "xbrl_metadata",
}
ROLES = {"previous_body": "직전 공시 본문", "corrected_body": "정정 공시 본문", "correction_table": "정정사항",
         "related_date": "정정 관련 공시 제출일", "planned_end": "투자 종료 예정일", "initial_date_notation": "최초제출일 원문 표기",
         "correction_note": "정정신고 설명", "follow_up": "별도 후속 공시", "periodic_status": "후속 분기보고서 제재 현황"}
INQUIRY_FOLLOWUP_FIELDS = {"stage": "inquiry_followup", "confirmation": "inquiry_followup_link",
                           "amount": "inquiry_followup_amount", "amountNote": "inquiry_followup_amount_limit"}
SUSPENSION_FIELDS = {"order": "suspension_order", "groupThirteen": "suspension_group_13", "groupTen": "suspension_group_10"}
SUSPENSION_SOURCE = ROOT / "src/kyongbo-suspension-status.json"


def field_key(change):
    if change.get("scope") == "separate_financial_notes":
        return "separate_note"
    if change.get("scope") == "agm_vote_hours":
        return "agm_vote_hours"
    return FIELDS.get((change.get("scope"), compact(change["field"])))


def receipt_date(receipt):
    if len(receipt) != 14 or not receipt.isascii() or not receipt.isdigit():
        raise ValueError("revision_search_bad_receipt")
    return date(int(receipt[:4]), int(receipt[4:6]), int(receipt[6:8])).isoformat()


def verify_source(source, expected_receipt, cache, documents, refresh):
    url, fragment = urldefrag(source["url"])
    parsed = urlsplit(url)
    ids = parse_qs(parsed.query)
    if (parsed.scheme != "https" or parsed.netloc != "dart.fss.or.kr" or parsed.path != "/report/viewer.do"
            or ids.get("rcpNo") != [expected_receipt] or len(ids.get("dcmNo", [])) != 1
            or len(source["sha256"]) != 64 or any(char not in "0123456789abcdef" for char in source["sha256"])
            or not source["xpath"].startswith("/html/body/")):
        raise ValueError("revision_search_unapproved_source")
    key = url, source["sha256"]
    if key not in documents:
        local = cache / (source["sha256"] + ".html")
        raw = fetch(url, allowed={"dart.fss.or.kr"}) if refresh else local.read_bytes()
        if sha256(raw).hexdigest() != source["sha256"]:
            raise ValueError("revision_search_original_changed")
        if refresh:
            local.write_bytes(raw)
        documents[key] = parse_html(raw)
    rows = documents[key].xpath(source["xpath"])
    if len(rows) != 1 or not words(rows[0]):
        raise ValueError("revision_search_original_location_missing")
    return rows[0], url, fragment


def load_suspension_status():
    filing = json.loads(SUSPENSION_SOURCE.read_text(encoding="utf-8"))
    if (filing["company"] != "kb" or filing["publishedOn"] != receipt_date(filing["receipt"]) or
            receipt_date(filing["anchorReceipt"]) >= filing["publishedOn"] or filing["periodEnd"] != "2026-09-30" or
            not re.fullmatch(r"[a-f0-9]{64}", filing["sha256"]) or set(filing["rows"]) != SUSPENSION_FIELDS.keys() or
            len({urldefrag(row["url"])[0] for row in filing["rows"].values()}) != 1):
        raise ValueError("invalid_suspension_status_source")
    return filing


def verify_suspension_correction(chunks, suspension, items):
    correction = suspension["correction"]
    for issuer, filing in correction["filings"].items():
        receipt = filing["receipt"]
        if not any(item["receipt"] == receipt and item["company"] == issuer for item in items):
            continue
        if receipt_date(receipt) != correction["publishedOn"]:
            raise ValueError("invalid_suspension_correction_date")
        for role, source, excerpt in (
            ("corrected_body", filing, correction["excerpt"]),
            ("correction_table", filing["prior"], correction["priorExcerpt"]),
        ):
            matches = [row for row in chunks if row["receipt"] == receipt and row["revision"] == receipt and
                       row["field"] == "response" and row["role"] == role]
            if (len(matches) != 1 or matches[0]["xpath"] != source["xpath"] or matches[0]["sha256"] != source["sha256"] or
                    matches[0]["rowUrl"] != source["url"] or any(
                    compact(part) not in compact(matches[0]["text"]) for part in excerpt.split(" | "))):
                raise ValueError("suspension_correction_row_unverified: " + receipt)


def restore_suspension_status(snapshot, request, cache):
    filing = load_suspension_status()
    if snapshot["through"] < filing["publishedOn"] or not any(
            item["receipt"] == filing["anchorReceipt"] and item["company"] == filing["company"] for item in snapshot["items"]):
        return
    cached = cache / (filing["sha256"] + ".html")
    if cached.is_file() and sha256(cached.read_bytes()).hexdigest() == filing["sha256"]:
        return
    main = request(report_url(filing["receipt"]))
    title = parse_html(main).xpath("//title")
    expected = f"{COMPANIES[filing['company']][0]}/분기보고서/{filing['publishedOn'].replace('-', '.')}"
    official = [viewer_url(node) for node in nodes(decode(main)) if node["text"] == "3. 제재 등과 관련된 사항"]
    target = urldefrag(filing["rows"]["order"]["url"])[0]
    if len(title) != 1 or words(title[0]) != expected or official != [target]:
        raise ValueError("suspension_status_section_unverified")
    if sha256(request(target)).hexdigest() != filing["sha256"]:
        raise ValueError("suspension_status_original_changed")


def table_parts(node, change):
    cells = row_cells(node)
    if (len(cells) < 3 or compact(cells[0]) != compact(change["field"]) or
            compact(cells[-2]) != compact(change["before"]) or compact(cells[-1]) != compact(change["after"])):
        raise ValueError("revision_search_comparison_columns_changed")
    return (cells[0], "정정 전 " + cells[-2], "정정 후 " + cells[-1])


def chunk(item, field, role, source, receipt, node, url, fragment, change=None):
    if role == "correction_table" and node.tag == "tr":
        lines = table_parts(node, change)
    elif field == "inquiry_reference":
        if compact(source["excerpt"]) not in compact(words(node)):
            raise ValueError("revision_search_inquiry_excerpt_mismatch")
        lines = (source["excerpt"],)
    elif role in {"follow_up", "periodic_status"}:
        actual = compact(words(node))
        if any(compact(part) not in actual for part in source["excerpt"].split(" | ")):
            raise ValueError("revision_search_followup_excerpt_mismatch")
        lines = (source["excerpt"],)
    elif source.get("hasBody") and node.tag == "p" and field == "separate_note":
        lines = (words(node), source["excerpt"])
    else:
        cells = row_cells(node) if node.tag == "tr" else ()
        lines = (" | ".join(cells) if cells else words(node),)
        if not cells and compact(source["excerpt"]) not in compact(words(node)):
            raise ValueError("revision_search_paragraph_excerpt_mismatch")
    body = "\n".join(lines)
    company, corporation_code = COMPANIES[item["company"]]
    parts = [item["receipt"], field, role, url, source["sha256"], source["xpath"]]
    ident = sha256("\0".join(parts).encode()).hexdigest()[:24]
    xpath = source["xpath"]
    return {
        "id": ident, "company": company, "stockCode": STOCK_CODES[item["company"]], "corporationCode": corporation_code,
        "revision": item["receipt"], "revisionOn": item["publishedOn"], "family": item["evidence"]["initialReceipt"],
        "receipt": receipt, "publishedOn": receipt_date(receipt), "periodEnd": item["periodEnd"],
        **({"fiscalCycle": item["fiscalCycle"]} if item.get("fiscalCycle") else {}),
        "title": company + " " + item["title"] + " · " + ROLES[role],
        "field": field, "role": role, "url": url, "sha256": source["sha256"],
        "text": body, "xpath": xpath,
        "rowUrl": url + "#" + fragment if ":~:text=" in fragment else None,
        "confirmedChange": change["state"] != "unconfirmed" if change else False,
    }


def build_corpus(snapshot, cache, refresh):
    if snapshot.get("schemaVersion") != 1 or snapshot.get("failures"):
        raise ValueError("revision_search_requires_complete_collection")
    if refresh:
        cache.mkdir(parents=True, exist_ok=True)
    documents, result = {}, []
    through = date.fromisoformat(snapshot["through"]).isoformat()
    suspension = load_suspension_status()
    for item in snapshot["items"]:
        revision = item["receipt"]
        if item["publishedOn"] != receipt_date(revision) or item["publishedOn"] > through:
            raise ValueError("revision_search_receipt_outside_coverage")
        initial = item["evidence"]["initialReceipt"]
        prior = item["evidence"].get("prior", {}).get("receipt", initial)
        if receipt_date(initial) > receipt_date(prior) or receipt_date(prior) > receipt_date(revision):
            raise ValueError("revision_search_unordered_family")
        for change in item["evidence"]["changes"]:
            field = field_key(change)
            if not field:
                continue
            for role, proof, receipt in (
                ("correction_table", change["table"], revision),
                ("previous_body", change.get("initialBody"), prior),
                ("corrected_body", change.get("correctedBody"), revision),
            ):
                if proof:
                    node, url, fragment = verify_source(proof, receipt, cache, documents, refresh)
                    result.append(chunk(item, field, role, proof, receipt, node, url, fragment, change))
            for support in change.get("supportingRows", []):
                for key, role, receipt in (
                    ("correction", "correction_table", revision),
                    ("initialBody", "previous_body", prior),
                    ("correctedBody", "corrected_body", revision),
                ):
                    if source := support.get(key):
                        node, url, fragment = verify_source(source, receipt, cache, documents, refresh)
                        result.append(chunk(item, support["field"], role, source, receipt, node, url, fragment, change))
            if source := change.get("statementNote"):
                node, url, fragment = verify_source(source, revision, cache, documents, refresh)
                result.append(chunk(item, field, "correction_note", source, revision, node, url, fragment, change))
        for slot, role in (("referenceDateMismatch", "related_date"), ("investmentDeadline", "planned_end")):
            if evidence := item["evidence"].get(slot):
                source = evidence["source"]
                node, url, fragment = verify_source(source, revision, cache, documents, refresh)
                if evidence["date"] not in words(node):
                    raise ValueError("revision_search_date_not_in_original")
                result.append(chunk(item, role, role, source, revision, node, url, fragment))
        if notation := item["evidence"].get("initialDateNotation"):
            source = notation["source"]
            node, url, fragment = verify_source(source, revision, cache, documents, refresh)
            if notation["reported"] not in words(node):
                raise ValueError("revision_search_date_not_in_original")
            result.append(chunk(item, "initial_date_notation", "initial_date_notation",
                                source, revision, node, url, fragment))
        for report in item["evidence"].get("inquiryFollowUp", {}).get("reports", []):
            receipt = report["receipt"]
            if not item["publishedOn"] < receipt_date(receipt) == report["publishedOn"] <= through:
                raise ValueError("revision_search_followup_outside_coverage")
            for key, field in INQUIRY_FOLLOWUP_FIELDS.items():
                source = report[key]
                node, url, fragment = verify_source(source, receipt, cache, documents, refresh)
                result.append(chunk({**item, "company": report["company"], "title": report["title"]}, field, "follow_up", source, receipt,
                                    node, url, fragment))
        if item["receipt"] == suspension["anchorReceipt"] and item["company"] == suspension["company"] and suspension["publishedOn"] <= through:
            if not any(change.get("scope") == "business_suspension" for change in item["evidence"]["changes"]):
                raise ValueError("suspension_status_anchor_unverified")
            receipt = suspension["receipt"]
            for key, field in SUSPENSION_FIELDS.items():
                source = {**suspension["rows"][key], "sha256": suspension["sha256"]}
                node, url, fragment = verify_source(source, receipt, cache, documents, refresh)
                result.append(chunk({**item, "title": "2026년 3분기보고서", "periodEnd": suspension["periodEnd"]},
                                    field, "periodic_status", source, receipt, node, url, fragment))
    verify_suspension_correction(result,suspension,snapshot["items"])
    if len({row["id"] for row in result}) != len(result):
        raise ValueError("duplicate_revision_search_chunk")
    return {"schemaVersion": 1, "kind": "public-revision-rows", "checkedThrough": through, "chunks": result}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=local_path)
    parser.add_argument("--cache", type=local_path, required=True)
    parser.add_argument("--output", type=local_path, required=True)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    snapshot = json.loads(args.snapshot.read_text(encoding="utf-8"))
    corpus = build_corpus(snapshot, args.cache, args.refresh)
    write_json(args.output, corpus)
    print(f"Verified {len(corpus['chunks'])} chunks from {len(snapshot['items'])} correction receipts")


if __name__ == "__main__":
    main()
