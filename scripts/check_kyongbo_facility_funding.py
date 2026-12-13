"""Recheck the official public sources for Kyongbo's funding review."""
from argparse import ArgumentParser
from datetime import date
from decimal import Decimal
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit

from pypdf import PdfReader

from check_public_citation_targets import canonical, locator_state, source_blocks
from check_rag_parsing import local_path
from collector import ROOT, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, words
from dividend_candidates import content_sources
from public_kind_mirrors import verified_kind_body, verify_mirrored_row


def read_source(cache, filename, url, host, refresh):
    file = cache / filename
    if refresh or not file.exists():
        file.write_bytes(fetch(url, allowed={host}))
    return file


def verify_row(proof, root, blocks):
    location = proof["xpath"]
    node, = root.xpath(location)
    if canonical(proof["excerpt"]) not in canonical(words(node)) or locator_state(
            root, blocks, (location,), urlsplit(proof["url"]).fragment)["state"] != "matched":
        raise ValueError(f"facility_funding_original_unverified: {proof['label']}")


def verify_report_period(header, expected):
    year_label, = header.xpath("/html/body/table[1]/tbody/tr[1]/td[1]")
    period_end, = header.xpath("/html/body/table[1]/tbody/tr[2]/td[1]")
    observed = re.fullmatch(r"(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일", words(period_end))
    if words(year_label) != "사업연도" or not observed or date(*map(int, observed.groups())).isoformat() != expected:
        raise ValueError("facility_funding_report_period_unverified")


def dart_cover(plan, filing_nodes, cache, refresh):
    cover_label = "반기보고서" if plan["title"] == "반기보고서" else "분기보고서"
    cover, = [node for node in filing_nodes if "".join(node["text"].split()) == cover_label]
    return read_source(cache, plan["receipt"] + "-cover.html", viewer_url(cover), "dart.fss.or.kr", refresh)


def verify_kind_plan(plan, dart, cache, listings, refresh):
    mirror = {**plan["kind"], "company": "kb", "stockCode": "214390", "publishedOn": plan["publishedOn"]}
    receipt = mirror["kindReceipt"]
    required = [f"{receipt}-{part}.html" for part in ("viewer", "contents", "body")]
    required.append(f"kb-{plan['publishedOn']}-listing.html")
    fetch_missing = not all((cache / filename).is_file() for filename in required)
    kind_file = verified_kind_body(mirror, cache, listings, refresh or fetch_missing, verify_listing=True)
    raw = kind_file.read_bytes()
    if sha256(raw).hexdigest() != mirror["kindSha256"]:
        raise ValueError("facility_funding_kind_changed")
    kind = parse_html(raw)
    verify_report_period(kind, plan["periodEnd"])
    source = plan["source"]
    verify_mirrored_row(dart, kind, source_blocks(kind), source["xpath"], mirror["xpath"],
                        urlsplit(source["url"]).fragment, "facilityPlan")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", type=local_path, help="Write the verified funding input for the local event index.")
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    spec = json.loads((ROOT / "src/kyongbo-facility-funding.json").read_text(encoding="utf-8"))
    if spec["schemaVersion"] != 1 or spec["company"] != "kb":
        raise ValueError("facility_funding_scope_invalid")
    agency = spec["agency"]
    url = agency["proofs"]["request"]["url"].split("#")[0]
    raw = read_source(args.cache, "fsc-87609.html", url, "www.fsc.go.kr", args.refresh)
    root = parse_html(raw.read_bytes())
    published_label, = root.xpath('/html/body/div/main/div/div[3]/div/div[1]/div[2]/span[1]')
    if words(published_label) != agency["publishedOn"] or any(not row["url"].startswith(url + "#") for row in agency["proofs"].values()):
        raise ValueError("facility_funding_agency_date_unverified")
    institution_blocks = source_blocks(root)
    paragraph_hashes = agency["htmlParagraphSha256"]
    if set(paragraph_hashes) != {row["xpath"] for row in agency["proofs"].values()}:
        raise ValueError("facility_funding_agency_paragraph_scope_invalid")
    for location, digest in paragraph_hashes.items():
        node, = root.xpath(location)
        if sha256(canonical(words(node)).encode("utf-8")).hexdigest() != digest:
            raise ValueError("facility_funding_agency_paragraph_changed")
    for row in agency["proofs"].values():
        verify_row(row, root, institution_blocks)
    pdf = agency["pdf"]
    notice_pdf = read_source(args.cache, "fsc-87609.pdf", pdf["url"], "www.fsc.go.kr", args.refresh)
    if sha256(notice_pdf.read_bytes()).hexdigest() != pdf["sha256"]:
        raise ValueError("facility_funding_pdf_changed")
    pages = PdfReader(notice_pdf).pages
    content = lambda number: "".join(pages[number - 1].extract_text().split())
    if not all(term in content(pdf["distributionPage"]) for term in ("2026.8.27.", "배포")) or not all(
            term in content(pdf["companyPage"]) for term in ("경보제약", "200억원의대출", "406억원")):
        raise ValueError("facility_funding_pdf_location_unverified")
    kind_listings = {}
    for plan in [*spec["decisions"], *spec["plans"]]:
        receipt, proof = plan["receipt"], plan["source"]
        filed_on = date.fromisoformat(plan["publishedOn"])
        if not re.fullmatch(r"\d{14}", receipt) or not receipt.startswith(filed_on.strftime("%Y%m%d")):
            raise ValueError("facility_funding_publication_date_unverified")
        main = read_source(args.cache, receipt + "-main.html", "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt,
                           "dart.fss.or.kr", args.refresh).read_bytes()
        body = proof["url"].split("#")[0]
        main_title = parse_html(main).xpath("normalize-space(//title)")
        filing_nodes = [node for node in nodes(decode(main)) if node["rcpNo"] == receipt]
        if "periodEnd" in plan:
            viewer_urls = {viewer_url(node) for node in filing_nodes if node["text"] == "3. 원재료 및 생산설비"}
            amount_matches = plan["amount"] in proof["excerpt"]
        else:
            viewer_urls = set(content_sources(decode(main), receipt, "")) if "신규시설투자등" in main_title else set()
            won = Decimal(plan["amount"].removesuffix("억원")) * 100_000_000
            amount_matches = format(won, ",.0f") in proof["excerpt"]
        if (not main_title.startswith("경보제약/") or not main_title.endswith("/" + filed_on.strftime("%Y.%m.%d")) or
                body not in viewer_urls or not amount_matches):
            raise ValueError("facility_funding_filing_unverified")
        if "periodEnd" in plan:
            cover = dart_cover(plan, filing_nodes, args.cache, args.refresh)
            verify_report_period(parse_html(cover.read_bytes()), plan["periodEnd"])
        original = read_source(args.cache, proof["sha256"] + ".html", body, "dart.fss.or.kr", args.refresh).read_bytes()
        if sha256(original).hexdigest() != proof["sha256"]:
            raise ValueError("facility_funding_filing_changed")
        filing = parse_html(original)
        verify_row(proof, filing, source_blocks(filing))
        if "periodEnd" in plan:
            verify_kind_plan(plan, filing, args.cache, kind_listings, args.refresh)
    if args.output:
        write_json(args.output, spec)
    print("Verified FSC notice and PDF, four DART investment passages, and two KIND mirrors with matching reporting periods")


if __name__ == "__main__":
    main()
