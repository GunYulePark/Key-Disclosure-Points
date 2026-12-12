"""Check separately filed material that explicitly answers a reviewed DART inquiry."""
from __future__ import annotations

from datetime import date
from hashlib import sha256
import json
import re

from collector import COMPANIES, ROOT, decode
from dart_sections import viewer_url
from disclosure_revision_review import parse_html, proof, row_cells, words
from dividend_candidates import content_sources
from dividend_review_rows import unique
from treasury_attachment_review import report_url
from treasury_holdings import compact

MANIFEST = ROOT / "research/inquiry-followup-sources.json"
TITLE = "횡령ㆍ배임혐의발생"
RECEIPT = re.compile(r"[0-9]{14}")
DIGEST = re.compile(r"[a-f0-9]{64}")


def published(receipt):
    if not RECEIPT.fullmatch(receipt):
        raise ValueError("invalid_inquiry_followup_receipt")
    return date.fromisoformat(f"{receipt[:4]}-{receipt[4:6]}-{receipt[6:8]}").isoformat()


def followup_report(spec, inquiry, correction, initial, reviewed_company, request, cache):
    company, receipt, document, digest = (spec[key] for key in ("company", "receipt", "document", "sha256"))
    published_on = published(receipt)
    if (company not in COMPANIES or not re.fullmatch(r"[0-9]+", document) or not DIGEST.fullmatch(digest)
            or published_on <= published(correction)):
        raise ValueError("invalid_inquiry_followup_source")
    url = viewer_url(dict(rcpNo=receipt, dcmNo=document, eleId="0", offset="0", length="0", dtd="HTML"))
    original = cache / (digest + ".html")
    raw = original.read_bytes() if original.is_file() else None
    if raw is None or sha256(raw).hexdigest() != digest:
        main = request(report_url(receipt))
        title = unique(node for node in parse_html(main).xpath("//title"))
        if (title is None or words(title) != f"{COMPANIES[company][0]}/{TITLE}/{published_on.replace('-', '.')}"
                or content_sources(decode(main), receipt, "revision") != [url]):
            raise ValueError("inquiry_followup_source_identity_unverified")
        raw = request(url)
    if sha256(raw).hexdigest() != digest:
        raise ValueError("inquiry_followup_original_changed")

    rows = [(node, row_cells(node)) for node in parse_html(raw).xpath("//tr[not(.//tr)]")]
    def by_label(label):
        return unique((node, cells) for node, cells in rows if cells and compact(cells[0]) == label)

    stage = by_label("1.사고발생내용")
    amount = by_label("2.횡령등금액")
    important = by_label("6.기타투자판단과관련한중요사항")
    related = by_label("※관련공시")
    parent = unique((node, cells) for node, cells in rows if cells and cells[0] == "자회사인")
    if (company == reviewed_company and parent is not None or company != reviewed_company and
            (parent is None or len(parent[1]) != 3 or compact(parent[1][1]) != "(주)" + COMPANIES[reviewed_company][0])):
        raise ValueError("inquiry_followup_reported_company_mismatch")
    if not all((stage, amount, important, related)):
        raise ValueError("inquiry_followup_rows_unverified")
    stage_value = stage[1][-1]
    amount_value = amount[1][-1]
    amount_note = "추후 법원의 판결에 의해 변동될 수 있습니다."
    date_value = date.fromisoformat(published(inquiry))
    confirmation_start = f"본 공시는 {date_value.year}년 {date_value.month}월 {date_value.day}일 한국거래소의 조회공시 요구"
    confirmation_end = "에 대한 확정 내용입니다."
    official_related = {link.get("href") for link in related[0].xpath(".//a[@href]")}
    if ("공소제기사실확인" not in compact(stage_value) or len(amount[1]) != 3 or amount[1][1] != "혐의발생금액(원)"
            or not re.fullmatch(r"[1-9][0-9]{0,2}(?:,[0-9]{3})+", amount_value)
            or not all(piece in important[1][-1] for piece in ("공소장에 기재된 금액", amount_note, confirmation_start, confirmation_end))
            or not all(f"/dsaf001/main.do?rcpNo={linked}" in official_related for linked in (inquiry, correction, initial))):
        raise ValueError("inquiry_followup_relation_unverified")
    linked_text = unique(words(link) for link in related[0].xpath(".//a[@href=$href]", href=f"/dsaf001/main.do?rcpNo={inquiry}"))
    if not linked_text:
        raise ValueError("inquiry_followup_request_link_unverified")
    remarks = important[1][-1]
    start = remarks.index(confirmation_start)
    end = remarks.index(confirmation_end, start) + len(confirmation_end)

    return {"company": company, "receipt": receipt, "publishedOn": published_on, "title": TITLE,
            "amountWon": int(amount_value.replace(",", "")),
            "stage": proof(url, raw, stage[0], stage_value, anchor=stage_value),
            "amount": proof(url, raw, amount[0], " | ".join(amount[1]), anchor=amount_value),
            "amountNote": proof(url, raw, important[0], amount_note, anchor=amount_note),
            "confirmation": proof(url, raw, important[0], remarks[start:end],
                                  anchor=confirmation_start, end=confirmation_end),
            "related": proof(url, raw, related[0], linked_text, anchor=linked_text)}


def attach_inquiry_followups(snapshot, request, cache, manifest=MANIFEST):
    data = json.loads(manifest.read_text(encoding="utf-8"))
    if data.get("schemaVersion") != 1 or not isinstance(data.get("cases"), list):
        raise ValueError("invalid_inquiry_followup_manifest")
    cases = {item["revision"]: item for item in data["cases"]}
    if len(cases) != len(data["cases"]):
        raise ValueError("duplicate_inquiry_followup_case")
    for item in snapshot["items"]:
        if (case := cases.get(item["receipt"])) is None:
            continue
        evidence = item["evidence"]
        if not any(change.get("scope") == "inquiry_reference" and change["state"] == "verified_update"
                   for change in evidence["changes"]):
            raise ValueError("inquiry_followup_anchor_unverified")
        inquiry = case["request"]
        if not published(inquiry) < item["publishedOn"]:
            raise ValueError("inquiry_followup_request_date_unverified")
        reports = [followup_report(spec, inquiry, item["receipt"], evidence["initialReceipt"], item["company"], request, cache)
                   for spec in case["reports"] if published(spec["receipt"]) <= snapshot["through"]]
        if reports:
            if sum(report["company"] == item["company"] for report in reports) != 1 or len({r["receipt"] for r in reports}) != len(reports):
                raise ValueError("inquiry_followup_direct_report_unverified")
            evidence["inquiryFollowUp"] = {"request": inquiry, "reports": reports}
        else:
            evidence.pop("inquiryFollowUp", None)
