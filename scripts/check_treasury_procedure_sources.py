"""Check the Korea Ministry of Justice's dated treasury-stock Q&A and statutory references."""
from argparse import ArgumentParser
from datetime import date
from hashlib import sha256
import json
import re
from unicodedata import normalize
from urllib.parse import urlsplit

from pypdf import PdfReader

from check_rag_parsing import local_path
from collector import ROOT, fetch, write_json
from disclosure_revision_review import parse_html, words


def read_original(cache, name, url, hosts, refresh):
    path = cache / name
    if refresh or not path.exists():
        path.write_bytes(fetch(url, allowed=hosts))
    return path


def compact(text):
    return "".join(normalize("NFKC", text).split())


def check_notice(source, cache, refresh):
    announcement = source["announcement"]
    html = read_original(cache, "moj-notice.html", announcement["url"], {"www.moj.go.kr"}, refresh)
    parsed = parse_html(html.read_bytes())
    title, = parsed.xpath(announcement["titleXPath"])
    notice_date, = parsed.xpath(announcement["dateXPath"])
    observed_date = date.fromisoformat(words(notice_date).replace(".", "-"))
    path = urlsplit(source["guide"]["url"]).path
    links = parsed.xpath("//a[@href=$path]", path=path)
    if words(title) != announcement["title"] or observed_date.isoformat() != source["announcedOn"] or len(links) != 1:
        raise ValueError("treasury_guide_post_unverified")


def check_guide(source, cache, refresh):
    guide = source["guide"]
    pdf = read_original(cache, "treasury-guide.pdf", guide["url"], {"www.immigration.go.kr"}, refresh)
    if sha256(pdf.read_bytes()).hexdigest() != guide["sha256"]:
        raise ValueError("treasury_guide_pdf_changed")
    pages = PdfReader(pdf).pages
    if len(pages) != guide["pageCount"]:
        raise ValueError("treasury_guide_page_count_changed")
    statute = read_original(cache, "commercial-act.html", source["statuteUrl"], {"www.law.go.kr"}, refresh)
    law = compact(words(parse_html(statute.read_bytes())))
    if compact("법률 제21448호, 2026. 3. 6.") not in law:
        raise ValueError("treasury_procedure_amendment_unverified")
    passages = {}
    for field, question in source["questions"].items():
        page = pages[question["page"] - 1].extract_text()
        lines = page.splitlines()
        law_section = next((i for i, line in enumerate(lines) if re.fullmatch(r"\s*상\s*법\s*", line)), 0)
        if law_section < 3:
            raise ValueError(f"treasury_guide_question_boundary_unverified: Q{question['number']}")
        body = "\n".join(line.rstrip() for line in lines[1:law_section]).strip()
        if (lines[0].strip() != str(question["printedPage"]) or
                not re.match(rf"\s*{question['number']}\.\s", lines[1]) or compact(question["quote"]) not in compact(body) or
                sha256(body.encode("utf-8")).hexdigest() != question["passageSha256"] or
                compact(question["statuteAnchor"]) not in law):
            raise ValueError(f"treasury_guide_reference_unverified: Q{question['number']}")
        passages[field] = body
    return passages


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", type=local_path)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    source = json.loads((ROOT / "src/treasury-procedure-sources.json").read_text(encoding="utf-8"))
    if source["schemaVersion"] != 1 or not source["effectiveOn"] < source["announcedOn"]:
        raise ValueError("treasury_guide_manifest_invalid")
    args.cache.mkdir(parents=True, exist_ok=True)
    check_notice(source, args.cache, args.refresh)
    passages = check_guide(source, args.cache, args.refresh)
    if args.output:
        write_json(args.output, {"schemaVersion": 1, "sha256": source["guide"]["sha256"], "passages": passages})
    print(f"Verified the Ministry announcement and {len(source['questions'])} PDF questions with official statutory references")


if __name__ == "__main__":
    main()
