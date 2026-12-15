"""Check the current KIND guide listing and index reviewed page regions."""
from __future__ import annotations

import argparse
from datetime import date, datetime
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import unquote, urljoin

from check_form_revisions import publish
from check_rag_parsing import local_path
from collector import CollectionError, KST, ROOT, decode, fetch
from disclosure_revision_review import parse_html, words


def json_at(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def materials(data, base):
    entries = {}
    for row in parse_html(data).xpath("//tr[td]"):
        links = row.xpath(".//a[@onclick]")
        if not links:
            continue
        link = links[0]
        title = words(link)
        topic = re.sub(r"[^가-힣]", "", title)
        if not all(term in topic for term in ("유가증권시장", "제약", "바이오", "포괄공시", "가이드라인")):
            continue
        piece = re.fullmatch(r"fnDetail\('(\d+)'\);\s*return false;?", link.attrib["onclick"])
        dates = row.xpath(".//td")
        pdfs = row.xpath(".//a[contains(@href,'.pdf')]/@href")
        if not piece or not dates or len(pdfs) != 1:
            raise ValueError("kind_bio_listing_identity")
        identity = piece[1]
        absolute = urljoin(base, pdfs[0])
        if not absolute.startswith(f"https://kind.krx.co.kr/external/dst/reference/{identity}/"):
            raise ValueError("kind_bio_listing_attachment")
        published = date.fromisoformat(words(dates[-1])).isoformat()
        if identity in entries:
            raise ValueError("kind_bio_duplicate_notice")
        entries[identity] = {"id": identity, "title": title, "publishedOn": published, "pdfUrl": absolute}
    return entries


def build_corpus(cache: Path, through):
    import pymupdf

    source = json_at("research/bio-guide-rag-sources.json")
    guide = json_at("src/bio-december-guide.json")
    catalogue = next(item for item in json_at("src/reference-catalog.json") if item["id"] == source["sourceId"])
    expected = catalogue["sha256"]
    notice_id = source["id"]
    published = guide["postedOn"].replace(".", "-")
    if published > through:
        raise ValueError("kind_bio_before_source")
    official = {"kind.krx.co.kr"}
    raw_list = fetch(source["listUrl"], allowed=official)
    entries = materials(raw_list, source["listUrl"])
    pending = [item for item in entries.values() if item["id"] != notice_id and
               published <= item["publishedOn"] <= through and int(item["id"]) > int(notice_id)]
    entry = entries.get(notice_id)
    if not entry or entry["publishedOn"] != published or unquote(entry["pdfUrl"]) != unquote(guide["pdfUrl"]):
        raise ValueError("kind_bio_reviewed_notice_missing")
    notice = fetch(guide["noticeUrl"], allowed=official)
    body = decode(notice)
    document_links = parse_html(notice).xpath("//a[contains(@href,'.pdf')]/@href")
    if published not in body or [unquote(urljoin(guide["noticeUrl"], url)) for url in document_links] != [unquote(guide["pdfUrl"])]:
        raise ValueError("kind_bio_notice_unverified")
    raw = fetch(guide["pdfUrl"], allowed=official)
    if sha256(raw).hexdigest() != expected:
        raise ValueError("kind_bio_original_changed")

    checks = {row["id"]: row for row in guide["checks"]}
    chunks = []
    with pymupdf.open(stream=raw, filetype="pdf") as document:
        if len(document) != source["pageCount"]:
            raise ValueError("kind_bio_page_count_changed")
        for position in source["positions"]:
            topic, page = position["topic"], position["page"]
            check = checks[topic]
            if page not in check["pages"]:
                raise ValueError("kind_bio_unreviewed_page")
            view = document[page - 1].cropbox
            scale = (view.width, view.height, view.width, view.height)
            rectangles = []
            for rectangle in position["rectangles"]:
                if not (0 <= rectangle[0] < rectangle[2] <= 1 and 0 <= rectangle[1] < rectangle[3] <= 1):
                    raise ValueError("kind_bio_unverified_region")
                rectangles.append([round(value * scale[index], 3) for index, value in enumerate(rectangle)])
            identity = sha256(f"{expected}:{topic}:{page}".encode()).hexdigest()[:24]
            chunks.append({
                "id": identity, "topic": topic, "page": page, "publishedOn": published,
                "title": check["title"], "text": check["change"], "draftChecklist": check["action"],
                "pdf": {"pageCount": len(document), "width": view.width, "height": view.height, "boxes": rectangles},
            })
    if set(checks) != {item["topic"] for item in chunks} or len({item["id"] for item in chunks}) != len(chunks):
        raise ValueError("kind_bio_incomplete_review")
    cache.mkdir(parents=True, exist_ok=True)
    for name, data in (("materials.html", raw_list), (f"notice-{notice_id}.html", notice), (f"guide-{notice_id}.pdf", raw)):
        (cache / name).write_bytes(data)
    return {"schemaVersion": 1, "kind": "krx-bio-guide-reviewed", "checkedThrough": through, "pending": pending,
            "edition": {"id": notice_id, "publishedOn": published, "effectiveOn": None, "noticeUrl": guide["noticeUrl"],
                        "pdfUrl": guide["pdfUrl"], "sha256": expected}, "chunks": chunks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", required=True, type=local_path)
    parser.add_argument("--output", required=True, type=local_path)
    parser.add_argument("--through", type=date.fromisoformat, default=datetime.now(KST).date())
    args = parser.parse_args()
    if args.through > datetime.now(KST).date():
        parser.error("--through must be a past or current date in Korea")
    through = args.through.isoformat()
    status_file = args.output.parent / "source-status.json"
    attempted_at = datetime.now(KST).isoformat(timespec="seconds")
    try:
        result = build_corpus(args.cache, through)
    except (CollectionError, OSError, ValueError, RuntimeError) as error:
        publish({"requestedThrough": through, "attemptedAt": attempted_at, "state": "failed"}, status_file)
        parser.exit(1, f"KIND guide source check did not complete: {error}\n")
    publish(result, args.output)
    publish({"checkedThrough": through, "checkedAt": datetime.now(KST).isoformat(timespec="seconds"),
             "state": "verified", "pending": result["pending"]},
            status_file)
    print(f"Verified {len(result['chunks'])} KRX page regions; {len(result['pending'])} new notices pending")


if __name__ == "__main__":
    main()
