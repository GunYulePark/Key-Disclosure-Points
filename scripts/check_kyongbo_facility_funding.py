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
from collector import ROOT, CollectionError, decode, fetch, write_json
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, row_cells, words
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


def verify_notice_rows(root, proofs, paragraphs):
    blocks = source_blocks(root)
    if set(paragraphs) != {row['xpath'] for row in proofs.values()}:
        raise ValueError('facility_funding_agency_paragraph_scope_invalid')
    for location, digest in paragraphs.items():
        node, = root.xpath(location)
        if sha256(canonical(words(node)).encode('utf-8')).hexdigest() != digest:
            raise ValueError('facility_funding_agency_paragraph_changed')
    for proof in proofs.values():
        verify_row(proof, root, blocks)


def verify_republication(cache, name, edition, agency, refresh):
    url = edition['url']
    source = read_source(cache, name + '.html', url, urlsplit(url).hostname, refresh)
    root = parse_html(source.read_bytes())
    published, = root.xpath(edition['publicationXPath'])
    if words(published).replace('.', '-') != edition['publishedOn']:
        raise ValueError('facility_funding_republication_date_unverified')
    if 'publisherXPath' in edition:
        publisher, = root.xpath(edition['publisherXPath'])
        if words(publisher) != '금융위원회' or edition['publishedOn'] != agency['publishedOn']:
            raise ValueError('facility_funding_republication_publisher_unverified')
    paragraphs = edition['paragraphs']
    proofs = {field: {**proof, 'xpath': paragraphs['meeting' if field == 'meeting' else 'company']['xpath'],
                      'url': url + '#' + urlsplit(proof['url']).fragment} for field, proof in agency['proofs'].items()}
    verify_notice_rows(root, proofs, {row['xpath']: row['sha256'] for row in paragraphs.values()})


def verify_notice_pdf(path, pdf):
    if sha256(path.read_bytes()).hexdigest() != pdf['sha256']:
        raise ValueError('facility_funding_pdf_changed')
    pages = PdfReader(path).pages
    company = ''.join(pages[pdf['companyPage']-1].extract_text().split())
    if not all(term in company for term in ('경보제약', '200억원의대출', '406억원')):
        raise ValueError('facility_funding_pdf_location_unverified')
    if 'distributionPage' in pdf:
        distribution = ''.join(pages[pdf['distributionPage']-1].extract_text().split())
        if '2026.8.27.' not in distribution or '배포' not in distribution:
            raise ValueError('facility_funding_pdf_distribution_unverified')


def verify_agency(cache, agency, refresh):
    reference = agency['industryReference']
    verify_republication(cache, 'motir-172135', reference, agency, refresh)
    industry_pdf = reference['pdf']
    verify_notice_pdf(read_source(cache, 'motir-172135.pdf', industry_pdf['url'], 'www.motir.go.kr', refresh), industry_pdf)

    republication = agency['fscRepublication']
    url = agency['proofs']['request']['url'].split('#')[0]
    direct = True
    try:
        original = read_source(cache, 'fsc-87609.html', url, 'www.fsc.go.kr', refresh)
    except CollectionError as error:
        if str(error) != 'official_source_unavailable':
            raise
        direct = False
    if direct:
        root = parse_html(original.read_bytes())
        published, = root.xpath('/html/body/div/main/div/div[3]/div/div[1]/div[2]/span[1]')
        if words(published) != agency['publishedOn'] or any(not row['url'].startswith(url + '#') for row in agency['proofs'].values()):
            raise ValueError('facility_funding_agency_date_unverified')
        verify_notice_rows(root, agency['proofs'], agency['htmlParagraphSha256'])
    else:
        verify_republication(cache, 'korea-156775847', republication, agency, refresh)

    pdf = agency['pdf']
    downloaded = None
    if direct:
        try:
            downloaded = read_source(cache, 'fsc-87609.pdf', pdf['url'], 'www.fsc.go.kr', refresh)
        except CollectionError as error:
            if str(error) != 'official_source_unavailable':
                raise
    if downloaded is None:
        downloaded = read_source(cache, 'korea-156775847.pdf', republication['pdfUrl'], 'www.korea.kr', refresh)
    verify_notice_pdf(downloaded, pdf)
    return 'fsc' if direct else 'korea'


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


def verify_board_resolution(raw, proof, board):
    if sha256(raw).hexdigest() != proof["sha256"]:
        raise ValueError("facility_funding_board_document_changed")
    root = parse_html(raw)
    verify_row(proof, root, source_blocks(root))
    row, = root.xpath(proof["xpath"])
    cells = [words(cell) for cell in row.xpath("./td")]
    if (len(cells) < 4 or cells[1] != date.fromisoformat(board["decidedOn"]).strftime("'%y.%m.%d")
            or proof["excerpt"] not in cells[2] or cells[3] != board["outcome"] or board["outcome"] != "가결"):
        raise ValueError("facility_funding_board_vote_unverified")


def verify_kind_plan(plan, dart, cache, listings, refresh, board):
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
    if board:
        proof = board["proofs"][receipt]
        if proof["url"].split("#")[0] != mirror["kindUrl"]:
            raise ValueError("facility_funding_kind_board_wrong_edition")
        verify_board_resolution(raw, proof, board)
    return kind


def verify_construction_rows(plan, facts, filing_nodes, kind, cache, refresh):
    kind_blocks = source_blocks(kind)
    for field, fact in facts.items():
        source = fact["source"]
        url = source["url"].split("#", 1)[0]
        section = "3. 원재료 및 생산설비" if field == "facilityPlanTable" else "10. 유형자산"
        if fact["section"] != section or url not in {viewer_url(node) for node in filing_nodes if node["text"] == section}:
            raise ValueError("facility_construction_section_unverified")
        raw = read_source(cache, source["sha256"] + ".html", url, "dart.fss.or.kr", refresh).read_bytes()
        if sha256(raw).hexdigest() != source["sha256"]:
            raise ValueError("facility_construction_document_changed")
        root = parse_html(raw)
        verify_row(source, root, source_blocks(root))
        verify_mirrored_row(root, kind, kind_blocks, source["xpath"], fact["kindXPath"], urlsplit(source["url"]).fragment, field)
        row, = root.xpath(source["xpath"])
        if field == "completionForecast":
            if f'{fact["value"]} 완공될 것으로 예상됩니다.' not in words(row) or "ADC공장 신설" not in words(row):
                raise ValueError("facility_completion_forecast_unverified")
            continue
        table = row.getparent().getparent()
        context = "".join(words(table.getprevious()).split())
        header = words(table.xpath("./thead/tr | ./tbody/tr[1]")[0])
        cells = row_cells(row)
        if field == "facilityPlanTable":
            plan_display = Decimal(plan["amount"].removesuffix("억원")) * 100
            valid = (cells[:2] == ("ADC", "GMP 생산시설 구축 등") and "투자액" in header and "단위:백만원" in context and
                     fact["value"] == cells[-1] + "백만원" and Decimal(cells[-1].replace(",", "")) == plan_display)
        elif field == "constructionBalance":
            period = "당반기말" if plan["title"] == "반기보고서" else "당분기말"
            valid = (cells[0] == "건설중인자산" and "장부금액" in header and "단위:천원" in context and period in context and
                     fact["value"] == cells[-1] + "천원")
        else:
            valid = False
        if not valid:
            raise ValueError("facility_construction_table_scope_unverified")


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
    board = spec["boardResolution"]
    quarter, = [plan for plan in spec["plans"] if plan["periodEnd"] == board["periodEnd"]]
    if (quarter["publishedOn"] != board["publishedOn"] or not board["decidedOn"] < board["periodEnd"] < board["publishedOn"]
            or set(board["proofs"]) != {quarter["receipt"], quarter["kind"]["kindReceipt"]}):
        raise ValueError("facility_funding_board_scope_invalid")
    finance_source = verify_agency(args.cache, spec['agency'], args.refresh)
    kind_listings = {}
    construction = spec.get("constructionEvidence", {})
    if not construction.keys() <= {plan["receipt"] for plan in spec["plans"]}:
        raise ValueError("facility_construction_receipt_unverified")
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
            kind = verify_kind_plan(plan, filing, args.cache, kind_listings, args.refresh, board if plan is quarter else None)
            if receipt in construction:
                verify_construction_rows(plan, construction[receipt], filing_nodes, kind, args.cache, args.refresh)
        if plan is quarter:
            resolution = board["proofs"][receipt]
            board_url = resolution["url"].split("#")[0]
            if board_url not in {viewer_url(node) for node in filing_nodes if node["text"] == "1. 이사회에 관한 사항"}:
                raise ValueError("facility_funding_board_section_unverified")
            raw = read_source(args.cache, resolution["sha256"] + ".html", board_url, "dart.fss.or.kr", args.refresh).read_bytes()
            verify_board_resolution(raw, resolution, board)
    if args.output:
        write_json(args.output, {'spec': spec, 'financeSource': finance_source})
    print(f"Verified finance notice ({finance_source}), four DART investment passages, two KIND mirrors and the board resolution in both editions")
    print(f"Verified {sum(map(len, construction.values()))} construction rows in DART and KIND")


if __name__ == "__main__":
    main()
