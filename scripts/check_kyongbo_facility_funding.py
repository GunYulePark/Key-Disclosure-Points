"""Recheck the official public sources for Kyongbo's funding review."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from urllib.parse import urlsplit

from pypdf import PdfReader

from check_public_citation_targets import canonical, locator_state, source_blocks
from check_rag_parsing import local_path
from collector import ROOT, decode, fetch
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, words
from dividend_candidates import content_sources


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


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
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
    date, = root.xpath('/html/body/div/main/div/div[3]/div/div[1]/div[2]/span[1]')
    if words(date) != agency["publishedOn"] or any(not row["url"].startswith(url + "#") for row in agency["proofs"].values()):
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
    for plan in [*spec["decisions"], *spec["plans"]]:
        receipt, proof = plan["receipt"], plan["source"]
        main = read_source(args.cache, receipt + "-main.html", "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + receipt,
                           "dart.fss.or.kr", args.refresh).read_bytes()
        body = proof["url"].split("#")[0]
        main_title = parse_html(main).xpath("normalize-space(//title)")
        viewer_urls = {viewer_url(node) for node in nodes(decode(main)) if node["rcpNo"] == receipt and node["text"] == "3. 원재료 및 생산설비"}
        if "periodEnd" not in plan and "신규시설투자등" in main_title:
            viewer_urls.update(content_sources(decode(main),receipt,""))
        if not main_title.startswith("경보제약/") or body not in viewer_urls:
            raise ValueError("facility_funding_filing_unverified")
        original = read_source(args.cache, proof["sha256"] + ".html", body, "dart.fss.or.kr", args.refresh).read_bytes()
        if sha256(original).hexdigest() != proof["sha256"]:
            raise ValueError("facility_funding_filing_changed")
        filing = parse_html(original)
        verify_row(proof, filing, source_blocks(filing))
    print("Verified FSC notice, PDF distribution and company pages, and four DART facility investment sources")


if __name__ == "__main__":
    main()
