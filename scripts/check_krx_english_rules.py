"""Verify the dated KRX English-disclosure notice and its pinned PDF attachments."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from urllib.parse import parse_qs, quote, urlsplit

from pypdf import PdfReader

from check_rag_parsing import local_path
from check_treasury_procedure_sources import compact, read_original
from collector import ROOT, write_json
from disclosure_revision_review import parse_html, words


HOST = "kind.krx.co.kr"


def verify_notice(source, cache, refresh):
    notice = source["notice"]
    origin = urlsplit(notice["url"])
    params = parse_qs(origin.query)
    if (origin.scheme != "https" or origin.netloc != HOST or origin.path != "/disclosureinfo/notice.do"
            or params != {"method": ["searchNoticeSubDetail"], "forward": ["searchnotice_detail"],
                          "contnId": [notice["number"]]}):
        raise ValueError("krx_english_notice_identity_unverified")
    html = read_original(cache, "notice.html", notice["url"], {HOST}, refresh)
    root = parse_html(html.read_bytes())
    table, = root.xpath("//article[@class='bbs detail']//table")
    title, = table.xpath("./thead/tr/th")
    date, = table.xpath(".//th[normalize-space(.)='등록일']/following-sibling::td[1]")
    body, = table.xpath(".//th[normalize-space(.)='내용']/following-sibling::td[1]")
    if (words(title) != notice["title"] or words(date) != source["publishedOn"] or notice["excerpt"] not in words(body)):
        raise ValueError("krx_english_notice_publication_unverified")
    return table


def check_rules(source, cache, refresh):
    table = verify_notice(source, cache, refresh)
    texts = {}
    for key, document in source["documents"].items():
        title = document["title"]
        path = f"/external/dst/notice/{source['notice']['number']}/{title}"
        if len(table.xpath(".//a[@href=$path and normalize-space(.)=$title]", path=path, title=title)) != 1:
            raise ValueError("krx_english_notice_attachment_unverified: " + key)
        url = f"https://{HOST}" + quote(path)
        pdf = read_original(cache, key + ".pdf", url, {HOST}, refresh)
        if sha256(pdf.read_bytes()).hexdigest() != document["sha256"]:
            raise ValueError("krx_english_pdf_changed: " + key)
        pages = PdfReader(pdf).pages
        if len(pages) != document["pageCount"]:
            raise ValueError("krx_english_page_count_changed: " + key)
        texts[key] = [compact(page.extract_text()) for page in pages]

    passages = {}
    for key, section in source["sections"].items():
        document, page, excerpt = section["document"], section["page"], section["quote"]
        if page < 1 or page > len(texts[document]) or f"-{page}-" not in texts[document][page - 1]:
            raise ValueError("krx_english_page_unverified: " + key)
        if document == "rule" and compact(excerpt) not in texts[document][page - 1]:
            raise ValueError("krx_english_excerpt_unverified: " + key)
        # The bylaw page body is vector artwork. Its checked page excerpts come from
        # the official rendering, with the entire attachment pinned by its digest.
        passages[key] = excerpt
    return {"schemaVersion": source["schemaVersion"], "publishedOn": source["publishedOn"],
            "documents": {key: document["sha256"] for key, document in source["documents"].items()}, "passages": passages}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", type=local_path)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    source = json.loads((ROOT / "src/krx-english-rules.json").read_text(encoding="utf-8"))
    checked = check_rules(source, args.cache, args.refresh)
    if args.output:
        write_json(args.output, checked)
    print(f"Verified KRX notice publication, 2 pinned attachments and {len(checked['passages'])} page references")


if __name__ == "__main__":
    main()
