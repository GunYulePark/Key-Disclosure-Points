"""Verify the separately posted treasury attachment in DART and KIND."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit

from check_rag_parsing import local_path
from collector import COMPANIES, ROOT, decode, fetch, validate_url
from disclosure_revision_review import parse_html, words
from scan_kind_review_candidates import HOST, VIEWER, kind_page, result_page
from treasury_attachment_review import read_listing, report_url


def viewer_url(receipt):
    return VIEWER + "?" + urlencode({"method": "search", "acptno": receipt, "docno": ""})


def verify(cache, refresh):
    spec = json.loads((ROOT / "src/treasury-kind-attachment.json").read_text(encoding="utf-8"))
    checked_day = date.fromisoformat(spec["postedOn"])
    company = COMPANIES[spec["company"]][0]
    receipt, document = spec["kindReceipt"], spec["kindDocument"]
    if (spec["schemaVersion"] != 1 or not all(re.fullmatch(r"[0-9]{14}", number) for number in (receipt, document)) or
            receipt[:8] != checked_day.strftime("%Y%m%d")):
        raise ValueError("attachment_mirror_scope_not_verified")
    scope_path = f"/external/{checked_day:%Y/%m/%d}/{receipt[-6:]}/{document}/"
    kind_source, dart_source = spec["kindBodyUrl"], spec["dartBodyUrl"]
    dart_host = {"dart.fss.or.kr"}
    validate_url(kind_source, HOST)
    validate_url(dart_source, dart_host)
    parsed_kind, parsed_dart = urlsplit(kind_source), urlsplit(dart_source)
    parameters = parse_qs(parsed_dart.query)
    if (not re.fullmatch(re.escape(scope_path) + r"[0-9]{5}\.htm", parsed_kind.path) or
            parsed_kind.query or parsed_kind.fragment or parsed_dart.path != "/report/viewer.do" or parsed_dart.fragment or
            parameters.get("rcpNo") != [spec["dartReceipt"]] or parameters.get("dcmNo") != [spec["dartDocument"]]):
        raise ValueError("attachment_mirror_source_wrong_receipt")

    cache.mkdir(parents=True, exist_ok=True)

    def original(filename, url, allowed):
        file = cache / filename
        if refresh:
            file.write_bytes(fetch(url, allowed=allowed))
        return file.read_bytes()

    listing = cache / "kind-list.html"
    if refresh:
        listing.write_bytes(kind_page(spec["company"], checked_day, checked_day, 1))
    count, entries = result_page(listing.read_bytes(), spec["company"], checked_day, checked_day)
    if count != len(entries) or not entries or receipt in {row["kindReceipt"] for row in entries}:
        raise ValueError("attachment_mirror_public_listing_unverified")
    verified = json.loads((ROOT / "src/revision-kind-rows.json").read_text(encoding="utf-8"))
    expected = {row["kindReceipt"]: row for row in verified if row["kindReceipt"][:8] == receipt[:8] and
                "11012.htm" in row["kindUrl"]}
    if set(expected) != {row["kindReceipt"] for row in entries}:
        raise ValueError("attachment_mirror_parent_list_changed")
    for listed in entries:
        parent_receipt = listed["kindReceipt"]
        parent = expected[parent_receipt]
        if listed["publishedAt"] != parent["kindPublishedAt"]:
            raise ValueError("attachment_mirror_parent_time_unverified")
        viewer = original(parent_receipt + "-viewer.html", viewer_url(parent_receipt), HOST)
        attachments = parse_html(viewer).xpath("//select[@id='attachedDoc']/option[@value=$document]", document=document)
        if len(attachments) != 1 or words(attachments[0]) != f"자기주식 보고서 ({checked_day:%Y.%m.%d})":
            raise ValueError("attachment_mirror_kind_menu_unverified")
        dart_receipt = parent["dartReceipt"]
        dart_listing = original(dart_receipt + "-dart-main.html", report_url(dart_receipt), dart_host)
        _, attachment, _ = read_listing(dart_listing, dart_receipt, company, "반기보고서")
        if attachment != [{"postedOn": spec["postedOn"], "marker": "추가",
                           "url": report_url(spec["dartReceipt"], spec["dartDocument"])}]:
            raise ValueError("attachment_mirror_dart_menu_unverified")

    viewer = original("kind-attachment-viewer.html", viewer_url(receipt), HOST)
    viewer_root = parse_html(viewer)
    receipts = viewer_root.xpath("//input[@name='acptNo']/@value")
    if set(receipts) != {receipt} or not viewer_root.xpath("normalize-space(//title)").startswith(f"[{company}]"):
        raise ValueError("attachment_mirror_kind_receipt_unverified")
    contents_url = VIEWER + "?" + urlencode({"method": "searchContents", "docNo": document})
    if kind_source not in decode(original("kind-attachment-contents.html", contents_url, HOST)):
        raise ValueError("attachment_mirror_kind_body_not_linked")

    for side, url, allowed in [("dart", dart_source, dart_host), ("kind", kind_source, HOST)]:
        body = parse_html(original(side + "-attachment.html", url, allowed))
        caption = spec["caption"]
        images = body.xpath("//img[@alt=$caption and @src]", caption="이미지: " + caption)
        if len(images) != 1 or caption not in words(body.xpath("/html/body")[0]):
            raise ValueError("attachment_mirror_image_unverified")
        image = original(side + "-signed-original.jpg", urljoin(url, images[0].get("src")), allowed)
        if not image.startswith(b"\xff\xd8\xff") or sha256(image).hexdigest() != spec["imageSha256"]:
            raise ValueError("attachment_mirror_image_changed")
    return len(entries)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=local_path, required=True)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    print(f"Verified signed image, separate KIND receipt, and {verify(args.cache, args.refresh)} cumulative menu pairs.")


if __name__ == "__main__":
    main()
