"""Verify the Ministry of Justice electronic-meeting announcement and cited PDF sections."""
from argparse import ArgumentParser
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit

from pypdf import PdfReader

from check_rag_parsing import local_path
from check_treasury_procedure_sources import compact, read_original
from collector import ROOT, write_json
from disclosure_revision_review import parse_html, words


def check_guide(source, cache, refresh):
    announcement, guide = source["announcement"], source["guide"]
    html = read_original(cache, "electronic-agm-notice.html", announcement["url"], {"www.moj.go.kr"}, refresh)
    root = parse_html(html.read_bytes())
    titles = [node for node in root.xpath("//div[@class='titleWrap']") if words(node) == announcement["title"]]
    dates = root.xpath("//div[@class='infor']/dl/dt[normalize-space(.)='작성일']/following-sibling::dd[1]")
    links = root.xpath("//a[@href=$path]", path=announcement["attachmentPath"])
    if len(titles) != 1 or len(dates) != 1 or words(dates[0]).replace('.', '-') != source["announcedOn"] or len(links) != 1:
        raise ValueError("electronic_agm_guide_publication_unverified")

    parsed = urlsplit(guide["url"])
    match = re.fullmatch(r"/bbs/moj/182/(\d+)/download\.do", parsed.path)
    if not match or parsed.query or parsed.fragment or guide["documentId"] != "moj:" + match[1]:
        raise ValueError("electronic_agm_guide_identity_unverified")
    pdf = read_original(cache, "electronic-agm-guide.pdf", guide["url"], {"www.immigration.go.kr"}, refresh)
    if sha256(pdf.read_bytes()).hexdigest() != guide["sha256"]:
        raise ValueError("electronic_agm_guide_pdf_changed")
    pages = PdfReader(pdf).pages
    if len(pages) != guide["pageCount"]:
        raise ValueError("electronic_agm_guide_page_count_changed")

    passages = {}
    for key, section in source["sections"].items():
        lines = pages[section["page"] - 1].extract_text(extraction_mode="layout").splitlines()
        heading = compact(lines[0])
        printed = str(section["printedPage"])
        if not (heading.startswith(printed + "전자주주총회") or heading.endswith("가이드라인" + printed)):
            raise ValueError("electronic_agm_guide_printed_page_unverified: " + key)
        start, = (i for i, line in enumerate(lines) if compact(line).startswith(compact(section["start"])))
        end, = (i for i, line in enumerate(lines) if i > start and compact(line).startswith(compact(section["end"])))
        passage = "\n".join(line.rstrip() for line in lines[start:end]).strip()
        if compact(section["quote"]) not in compact(passage) or sha256(passage.encode()).hexdigest() != section["passageSha256"]:
            raise ValueError("electronic_agm_guide_section_unverified: " + key)
        passages[key] = passage
    return passages


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", type=local_path)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    source = json.loads((ROOT / "src/electronic-agm-guide.json").read_text(encoding="utf-8"))
    if source["schemaVersion"] != 1 or not source["decreePublishedOn"] < source["announcedOn"] < source["effectiveOn"]:
        raise ValueError("electronic_agm_guide_manifest_invalid")
    args.cache.mkdir(parents=True, exist_ok=True)
    passages = check_guide(source, args.cache, args.refresh)
    if args.output:
        write_json(args.output, {"schemaVersion": 1, "sha256": source["guide"]["sha256"], "passages": passages})
    print(f"Verified the Ministry announcement and {len(passages)} electronic-meeting PDF sections")


if __name__ == "__main__":
    main()
