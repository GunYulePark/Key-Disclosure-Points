"""Verify the KRX governance guide and extract reviewed PDF regions by edition."""
from __future__ import annotations

import argparse
from datetime import date, datetime
from hashlib import sha256
import json
import re
from urllib.parse import unquote, urljoin

from check_form_revisions import publish
from check_rag_parsing import local_path
from collector import CollectionError, KST, fetch
from disclosure_revision_review import parse_html, words
from prepare_bio_rule_search import json_at

LIST_URL = "https://kind.krx.co.kr/disclosureinfo/searchmaterials.do?method=searchMaterialsSub"
HOSTS = {"kind.krx.co.kr"}
TITLE = "기업지배구조보고서가이드라인"


def guide_notices(listing):
    notices = {}
    for row in parse_html(listing).xpath("//tr[td]"):
        links = row.xpath(".//a[@onclick]")
        if not links or TITLE not in re.sub(r"[^가-힣]", "", words(links[0])):
            continue
        identity = re.fullmatch(r"fnDetail\('(\d+)'\);\s*return false;?", links[0].get("onclick"))
        if not identity or identity[1] in notices:
            raise ValueError("governance_krx_listing_identity")
        published = date.fromisoformat(words(row.xpath("./td")[-1])).isoformat()
        attachments = {unquote(urljoin(LIST_URL, link)) for link in row.xpath(".//a[contains(@href,'.pdf')]/@href")}
        notices[identity[1]] = {"id":identity[1], "publishedOn":published, "attachments":attachments}
    return notices


def checked_guide(cache, through):
    import pymupdf

    spec = json_at("research/governance-guide-search-sources.json")
    guide = json_at("src/governance-krx.json")
    listing = fetch(LIST_URL, allowed=HOSTS)
    days = spec["publishedOn"],spec["effectiveOn"]
    identity = spec["id"]
    approved_urls = {unquote(guide["guide"]),unquote(guide["changes"])}
    entries = guide_notices(listing)
    entry = entries.get(identity)
    if not entry or entry["publishedOn"] != days[0] or entry["attachments"] != approved_urls or days[0] > through:
        raise ValueError("governance_latest_notice_unverified")
    notice = fetch(guide["kindNotice"], allowed=HOSTS)
    body = parse_html(notice)
    detail = words(body)
    effective = re.search(r"시행일\s*:\s*'(\d{2})\.(\d{1,2})\.(\d{1,2})", detail)
    attached = {unquote(urljoin(guide["kindNotice"],a)) for a in body.xpath("//a[contains(@href,'.pdf')]/@href")}
    if days[0] not in detail or not effective or date(2000 + int(effective[1]),int(effective[2]),int(effective[3])).isoformat() != days[1] or (
            "시행일 이후 제출되는 기업지배구조보고서" not in detail or attached != approved_urls):
        raise ValueError("governance_applicable_date_unverified")
    raw = fetch(guide["guide"], allowed=HOSTS)
    redline = fetch(guide["changes"], allowed=HOSTS)
    if sha256(raw).hexdigest() != spec["sha256"] or sha256(redline).hexdigest() != spec["redlineSha256"]:
        raise ValueError("governance_original_changed")
    checks = {row["id"]:row for row in guide["checks"]}
    labels = {"period":"보고서의 대상 기간과 제출 기한", "7-2":"이사회 의사록 또는 녹취록"}
    chunks = []
    with pymupdf.open(stream=raw, filetype="pdf") as document:
        if len(document) != spec["pageCount"]:
            raise ValueError("governance_page_count_changed")
        for region in spec["regions"]:
            topic, number, box = region["topic"],region["page"],region["box"]
            page = document[number - 1]
            clip = pymupdf.Rect(box)
            if not page.rect.contains(clip) or clip.is_empty:
                raise ValueError(f"governance_unknown_region: {number}")
            text = "\n".join(line.strip() for line in page.get_text("text", clip=clip, sort=True).splitlines() if line.strip())
            proof = sha256(text.encode()).hexdigest()
            if proof != region["textSha256"]:
                raise ValueError(f"governance_region_content_changed: {topic} {number}")
            context = checks.get(topic,{})
            key = f"{spec['sha256']}:{topic}:{number}:{':'.join(map(str,box))}"
            table = ({"kind":"pdf-table", "tableLabel":region["tableLabel"], "tableHeaders":region["tableHeaders"]}
                     if "tableLabel" in region else {})
            chunks.append({"id":sha256(key.encode()).hexdigest()[:24], "topic":topic, "documentId":identity,
                           "publishedOn":days[0], "effectiveOn":days[1], "page":number,
                           "title":context.get("label",labels.get(topic)), "text":text,
                           "retrievalContext":" ".join([context.get("text", ""),table.get("tableLabel", "")]).strip(),
                           "sourceUrl":guide["guide"], "sha256":spec["sha256"], **table,
                           "pdf":{"pageCount":len(document), "width":page.rect.width,"height":page.rect.height,"boxes":[box]}})
    pending = [{"id":item["id"],"publishedOn":item["publishedOn"]} for item in entries.values()
               if int(item["id"]) > int(identity) and days[0] <= item["publishedOn"] <= through]
    cache.mkdir(parents=True, exist_ok=True)
    for filename,content in (("listing.html",listing),("notice.html",notice),(f"guide-{identity}.pdf",raw),("changes.pdf",redline)):
        (cache / filename).write_bytes(content)
    edition = {"id":identity,"title":spec["title"],"publishedOn":days[0],"effectiveOn":days[1],"noticeUrl":guide["kindNotice"],
               "pdfUrl":guide["guide"],"sha256":spec["sha256"],"revisionUrl":guide["changes"]}
    return {"schemaVersion":1,"kind":"krx-governance-guide-reviewed","checkedThrough":through,
            "edition":edition,"chunks":chunks,"pending":pending}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",required=True,type=local_path)
    parser.add_argument("--output",required=True,type=local_path)
    parser.add_argument("--through",type=date.fromisoformat,default=datetime.now(KST).date())
    args = parser.parse_args()
    if args.through > datetime.now(KST).date():
        parser.error("--through must be a past or current date in Korea")
    through = args.through.isoformat()
    status_path = args.output.parent / "source-status.json"
    stamp = datetime.now(KST).isoformat(timespec="seconds")
    try:
        corpus = checked_guide(args.cache,through)
    except (CollectionError, OSError, ValueError, RuntimeError) as error:
        publish({"state":"failed","requestedThrough":through,"attemptedAt":stamp},status_path)
        parser.exit(1,f"KIND governance guide check did not complete: {error}\n")
    publish(corpus,args.output)
    publish({"state":"verified","checkedThrough":through,"checkedAt":datetime.now(KST).isoformat(timespec="seconds"),
             "pending":corpus["pending"]},status_path)
    print(f"Verified {len(corpus['chunks'])} KRX governance PDF regions, {len(corpus['pending'])} pending notices")


if __name__ == "__main__":
    main()
