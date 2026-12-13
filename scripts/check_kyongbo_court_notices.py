"""Recheck published Kyongbo notice excerpts at the registered HTML locations."""
from argparse import ArgumentParser
from datetime import date, timedelta
from hashlib import sha256
from io import BytesIO
import json
import re
from urllib.parse import parse_qs, urljoin, urlsplit

from openpyxl import load_workbook

from check_public_citation_targets import canonical, locator_state, source_blocks
from check_rag_parsing import local_path
from collector import ROOT, fetch, write_json
from disclosure_revision_review import parse_html, words
from prepare_public_event_evidence import text_fragment


PUBLISHERS = {
    "건강보험심사평가원": "www.hira.or.kr",
    "대한병원협회": "www.kha.or.kr",
    "대한약사회": "kpanet.or.kr",
}
NOTICE_IDS = {
    "건강보험심사평가원": ("hira","brdBltNo"),
    "대한병원협회": ("kha","articleNo"),
    "대한약사회": ("kpa","boardSeq"),
}


def verify_coverage_workbook(attachment, raw, sheet_name):
    if sha256(raw).hexdigest() != attachment["sha256"]:
        raise ValueError("coverage_workbook_changed")
    workbook = load_workbook(BytesIO(raw), read_only=True, data_only=True)
    try:
        sheet = workbook[sheet_name]
        if sheet.max_row > 128 or sheet.max_column > 32:
            raise ValueError("coverage_table_dimensions_changed")
        headers = next(sheet.iter_rows(min_row=3, max_row=3, values_only=True))
        ordinal, code, name, company = (headers.index(title) for title in ("연번", "제품코드", "제품명", "업체명"))
        products = {}
        for row in sheet.iter_rows(min_row=4, values_only=True):
            # The older workbook inserts one or more ingredient rows above the numbered product row.
            if type(row[ordinal]) is not int:
                continue
            value = row[code]
            if (row[ordinal] != len(products) + 1 or not re.fullmatch(r"[0-9]{9}", str(value)) or
                    row[company] != "(주)경보제약" or not row[name] or str(value) in products):
                raise ValueError("coverage_product_code_unverified")
            products[str(value)] = row[name]
        if len(products) != attachment["count"]:
            raise ValueError("coverage_product_count_changed")
        passages = {}
        for proof in attachment["rows"]:
            text = "\n".join(" | ".join(str(cell.value).strip() for cell in row if cell.value is not None)
                             for row in sheet[proof["range"]])
            if proof["excerpt"] not in text or sha256(text.encode()).hexdigest() != proof["passageSha256"]:
                raise ValueError("coverage_cell_excerpt_changed: " + proof["key"])
            passages[f"{attachment['documentId']}:{proof['key']}"] = text
        day = date.fromisoformat(attachment["listDate"])
        displayed_date = f"('{day.year % 100}.{day.month}.{day.day}. 기준)"
        if not any(displayed_date in text for text in passages.values()):
            raise ValueError("coverage_workbook_date_changed")
        return products, passages
    finally:
        workbook.close()


def verify_coverage_attachments(cache, refresh):
    spec = json.loads((ROOT / "src/kyongbo-coverage-attachments.json").read_text(encoding="utf-8"))
    if spec["schemaVersion"] != 1 or len(spec["attachments"]) != 2:
        raise ValueError("coverage_workbook_schema_invalid")
    passages = {}
    products = []
    host = PUBLISHERS["대한병원협회"]
    for attachment in spec["attachments"]:
        notice, download = (urlsplit(attachment[key]) for key in ("noticeUrl", "url"))
        article, = parse_qs(notice.query).get("articleNo", [])
        attach_id, = parse_qs(download.query).get("attachNo", [])
        if (any(u.scheme != "https" or u.netloc != host or u.path != "/kha_home/notice_list.do" or u.fragment
                for u in (notice, download)) or not article.isdecimal() or not attach_id.isdecimal() or
                attachment["documentId"] != f"kha:{attach_id}" or
                parse_qs(download.query) != {"articleNo": [article], "attachNo": [attach_id], "mode": ["download"]}):
            raise ValueError("coverage_download_identity_unverified")
        notice_path = cache / f"kha-coverage-{article}.html"
        file_path = cache / f"kha-coverage-{attach_id}.xlsx"
        html = fetch(attachment["noticeUrl"], allowed={host}) if refresh or not notice_path.is_file() else notice_path.read_bytes()
        raw = fetch(attachment["url"], limit=512*1024, allowed={host}) if refresh or not file_path.is_file() else file_path.read_bytes()
        root = parse_html(html)
        date_node, = root.xpath("/html/body/div/div[3]/div/div[2]/div[2]/div[3]/div/div[1]/div[1]/div[1]/ul/li[2]/span")
        links = [node for node in root.xpath("//a[@href]") if canonical(words(node)) == canonical(attachment["title"])]
        target = urlsplit(urljoin(attachment["noticeUrl"], links[0].get("href"))) if len(links) == 1 else None
        if (not target or target.scheme != download.scheme or target.netloc != host or target.path != download.path or
                parse_qs(target.query) != parse_qs(download.query) or attachment["publishedOn"] not in words(date_node)):
            raise ValueError("coverage_notice_attachment_changed")
        rows, original = verify_coverage_workbook(attachment, raw, spec["sheet"])
        products.append(rows)
        passages.update(original)
        notice_path.write_bytes(html)
        file_path.write_bytes(raw)
    before, after = products
    removed = spec["removedProduct"]
    if after.keys() - before.keys() or before.keys() - after.keys() != {removed["code"]} or \
            not before[removed["code"]].startswith(removed["name"]) or any(before[code] != after[code] for code in after):
        raise ValueError("coverage_product_comparison_changed")
    return passages


def verify_coverage_gazette(cache, refresh):
    spec = json.loads((ROOT / "src/kyongbo-coverage-gazette.json").read_text(encoding="utf-8"))
    article, attachment = spec["article"], spec["attachment"]
    effective = date.fromisoformat(spec["effectiveOn"])
    effective_text = f"{effective.year}년 {effective.month}월 {effective.day}일부터 시행"
    covered = date.fromisoformat(spec["coveredThrough"])
    covered_text = f"{covered.year}년 {covered.month}월 {covered.day}일까지 요양급여"
    nhis_host = "www.nhis.or.kr"
    issue = urlsplit(article["url"])
    history, = parse_qs(issue.query).get("SEQ_HISTORY", [])
    if (issue.scheme != "https" or issue.netloc != nhis_host or issue.path != "/lm/lmxsrv/law/lawFullContent.do"
            or issue.fragment or article["documentId"] != "nhis:" + history
            or parse_qs(issue.query) != {"MODE": ["threeView"], "SEQ": ["1624"], "SEQ_HISTORY": [history]}):
        raise ValueError("coverage_gazette_identity_unverified")
    article_path = cache / "nhis-49311.html"
    article_raw = fetch(article["url"], allowed={nhis_host}) if refresh or not article_path.is_file() else article_path.read_bytes()
    law = parse_html(article_raw)
    heading, = law.xpath("//a[@name=$anchor]/following-sibling::div[@class='addenda'][1]", anchor=article["headingAnchor"])
    excerpt, = law.xpath(article["xpath"])
    text = words(excerpt).partition("제2조(")[2]
    text = "제2조(" + text
    if (heading.getnext().get("id") != article["contentId"] or excerpt.getparent().getparent().get("id") != article["contentId"]
            or f"제{spec['number']}호, {spec['publishedOn'].replace('-', '.')}" not in words(heading)
            or effective_text not in words(heading) or covered_text not in text
            or date.fromisoformat(spec["excludedFrom"]) != covered + timedelta(days=1)
            or text != article["excerpt"] or sha256(text.encode()).hexdigest() != article["passageSha256"]):
        raise ValueError("coverage_gazette_clause_changed")

    host = PUBLISHERS["대한병원협회"]
    notice, download = (urlsplit(attachment[key]) for key in ("noticeUrl", "url"))
    article_id, = parse_qs(notice.query).get("articleNo", [])
    attach_id, = parse_qs(download.query).get("attachNo", [])
    if (any(u.scheme != "https" or u.netloc != host or u.path != "/kha_home/notice_list.do" or u.fragment for u in (notice, download))
            or attachment["documentId"] != f"kha:{attach_id}"
            or parse_qs(download.query) != {"articleNo": [article_id], "attachNo": [attach_id], "mode": ["download"]}):
        raise ValueError("coverage_gazette_attachment_identity_unverified")
    notice_path = cache / f"kha-gazette-{article_id}.html"
    file_path = cache / f"kha-gazette-{attach_id}.xlsx"
    notice_raw = fetch(attachment["noticeUrl"], allowed={host}) if refresh or not notice_path.is_file() else notice_path.read_bytes()
    root = parse_html(notice_raw)
    published, = root.xpath("//ul[contains(@class,'view-tit--list')]/li[2]/span")
    link, = (node for node in root.xpath("//a[@href]") if canonical(words(node)) == canonical(attachment["title"]))
    linked = urlsplit(urljoin(attachment["noticeUrl"], link.get("href")))
    if (attachment["publishedOn"] != words(published) or linked.scheme != "https" or linked.netloc != host
            or linked.path != download.path or linked.fragment or parse_qs(linked.query) != parse_qs(download.query)):
        raise ValueError("coverage_gazette_attachment_unverified")
    raw = fetch(attachment["url"], allowed={host}) if refresh or not file_path.is_file() else file_path.read_bytes()
    if sha256(raw).hexdigest() != attachment["sha256"]:
        raise ValueError("coverage_gazette_workbook_changed")
    workbook = load_workbook(BytesIO(raw), read_only=True, data_only=True)
    try:
        sheet = workbook[attachment["sheet"]]
        if (sheet["A1"].value != "별지5. 약제 급여 목록 및 급여 상한금액표 중 삭제"
                or tuple(cell.value for cell in sheet["B2:D2"][0]) != ("제품코드", "제품명", "업체명")):
            raise ValueError("coverage_gazette_workbook_structure_changed")
        product = " | ".join(str(cell.value).strip() for cell in sheet[attachment["range"]][0])
        if product != attachment["excerpt"] or sha256(product.encode()).hexdigest() != attachment["passageSha256"]:
            raise ValueError("coverage_gazette_product_changed")
    finally:
        workbook.close()
    for path, content in ((article_path, article_raw), (notice_path, notice_raw), (file_path, raw)):
        path.write_bytes(content)
    return {"rule": text, "product": product}


def verify_notice(notice, raw):
    root = parse_html(raw)
    blocks = source_blocks(root)
    title, = root.xpath(notice["titleXPath"])
    date, = root.xpath(notice["dateXPath"])
    record = [canonical(words(title)), canonical(words(date))]
    passages = {}
    if canonical(notice["title"]) != record[0] or notice["date"] not in record[1] or "경보제약" not in record[0]:
        raise ValueError(f"court_notice_identity_changed: {notice['id']}")
    for row in notice["rows"]:
        node, = root.xpath(row["xpath"])
        passage = words(node)
        record.append(canonical(passage))
        fragment = text_fragment({"anchor": [row["anchor"]]})
        if canonical(row["excerpt"]) not in record[-1] or locator_state(root, blocks, (row["xpath"],), fragment[1:])["state"] != "matched":
            raise ValueError(f"court_notice_original_location_unverified: {row['key']}")
        if row.get("passageSha256") and sha256(passage.encode("utf-8")).hexdigest() != row["passageSha256"]:
            raise ValueError("court_notice_passage_changed")
        passages[row["key"]] = passage
    if sha256("\n".join(record).encode()).hexdigest() != notice["contentSha256"]:
        raise ValueError(f"court_notice_content_changed: {notice['id']}")
    return passages


def verify_company_evidence(cache, refresh):
    status = json.loads((ROOT / "src/kyongbo-suspension-status.json").read_text(encoding="utf-8"))
    direct = status["correction"]["filings"]["kb"]
    claims = {
        "service": {**direct,"excerpt":status["serviceExcerpt"]},
        "permitCount": {**status["permitCount"],"receipt":direct["receipt"]},
        **{f"comparison:{row['issuer']}": {**row["source"],"receipt":row["receipt"]} for row in status["courtComparison"]},
    }
    documents = {}
    passages = {}
    for field, claim in claims.items():
        parsed = urlsplit(claim["url"])
        if parsed.scheme != "https" or parsed.netloc != "dart.fss.or.kr" or parsed.path != "/report/viewer.do" or \
                parse_qs(parsed.query).get("rcpNo") != [claim["receipt"]]:
            raise ValueError("court_company_filing_address_unverified")
        url = claim["url"].split("#",1)[0]
        if url not in documents:
            path = cache / (claim["sha256"] + ".html")
            raw = fetch(url,allowed={"dart.fss.or.kr"}) if refresh or not path.is_file() else path.read_bytes()
            if sha256(raw).hexdigest() != claim["sha256"]:
                raise ValueError("court_company_filing_changed")
            root = parse_html(raw)
            documents[url] = root,source_blocks(root)
            if refresh or not path.is_file():
                path.write_bytes(raw)
        root, blocks = documents[url]
        row, = root.xpath(claim["xpath"])
        passage = words(row)
        required = [canonical(segment) for segment in claim["excerpt"].split(" | ")]
        if any(segment not in canonical(passage) for segment in required) or locator_state(
                root,blocks,(claim["xpath"],),parsed.fragment)["state"] != "matched":
            raise ValueError("court_company_filing_position_unverified: " + field)
        expected = status.get("courtPassageSha256",{}).get(field)
        if expected and sha256(passage.encode("utf-8")).hexdigest() != expected:
            raise ValueError("court_company_passage_changed")
        passages[field] = passage
    return passages


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--output", type=local_path)
    args = parser.parse_args()
    spec = json.loads((ROOT / "src/kyongbo-court-notices.json").read_text(encoding="utf-8"))
    if spec["schemaVersion"] != 1 or spec["company"] != "kb":
        raise ValueError("court_notice_schema_invalid")
    args.cache.mkdir(parents=True, exist_ok=True)
    total = 0
    passages = {}
    for notice in spec["notices"]:
        host = PUBLISHERS[notice["publisher"]]
        address = urlsplit(notice["url"])
        if address.scheme != "https" or host != address.netloc or address.fragment or "/" in notice["id"] or "\\" in notice["id"]:
            raise ValueError("court_notice_source_invalid")
        short, key = NOTICE_IDS[notice["publisher"]]
        number, = parse_qs(address.query).get(key,[])
        document_id = f"{short}:{number}"
        if not number.isdecimal() or notice.get("documentId",document_id) != document_id:
            raise ValueError("court_notice_document_id_unverified")
        local = args.cache / (notice["id"] + ".html")
        download = args.refresh or not local.exists()
        raw = fetch(notice["url"], allowed={host}) if download else local.read_bytes()
        for field, text in verify_notice(notice, raw).items():
            passages[f"{document_id}:{field}"] = text
        if download:
            local.write_bytes(raw)
        total += len(notice["rows"])
    if args.output:
        files = verify_company_evidence(args.cache,args.refresh)
        coverage = verify_coverage_attachments(args.cache,args.refresh)
        gazette = verify_coverage_gazette(args.cache,args.refresh)
        write_json(args.output,{"schemaVersion":1,"notices":passages,"filings":files,"coverage":coverage,"gazette":gazette})
        print(f"Verified {len(files)} company filing locations linked to the notices")
        print(f"Verified two coverage attachments, 45 product-code rows and {len(coverage)} cell ranges")
        print("Verified the original gazette clause and the matched deletion product row")
    print(f"Verified {len(spec['notices'])} Kyongbo institutional notices and {total} original locations")


if __name__ == "__main__":
    main()
