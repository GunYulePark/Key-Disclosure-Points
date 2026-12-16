"""Verify KIND reception, selected document and original row mirrors."""
from datetime import date
from hashlib import sha256
import re
from urllib.parse import urlsplit

from check_public_citation_targets import canonical, locator_state
from collector import decode, fetch, validate_url
from disclosure_revision_review import parse_html, words
from public_filing_candidates import matches_receipt_publication
from scan_kind_review_candidates import HOST, VIEWER, kind_page, result_page


def verified_kind_body(mirror, cache, listing, refresh, *, verify_listing=False):
    receipt = mirror["kindReceipt"]
    published = date.fromisoformat(mirror["publishedOn"])
    if not re.fullmatch(r"\d{14}", receipt) or not matches_receipt_publication(
            "KIND",mirror["company"],receipt,published.isoformat(),mirror["kindPublishedAt"]):
        raise ValueError("kind_mirror_receipt_invalid")
    target = urlsplit(mirror["kindUrl"])
    validate_url(mirror["kindUrl"], HOST)
    receipt_day = date(int(receipt[:4]), int(receipt[4:6]), int(receipt[6:8]))
    expected_path = f"/external/{receipt_day:%Y/%m/%d}/{receipt[-6:]}/"
    document = re.fullmatch(re.escape(expected_path) + r"(\d{14})/\d{5}\.htm", target.path)
    if not document or target.query or target.fragment:
        raise ValueError("kind_mirror_body_path_invalid")

    viewer_file = cache / (receipt + "-viewer.html")
    body_file = cache / (receipt + "-body.html")
    contents_file = cache / (receipt + "-contents.html")
    if refresh or verify_listing:
        group = mirror["company"], published
        listing_file = cache / f"{mirror['company']}-{published}-listing.html"
        new_listing = None
        if group not in listing:
            new_listing = kind_page(group[0], published, published, 1) if refresh else listing_file.read_bytes()
            _, listing[group] = result_page(new_listing, group[0], published, published)
        selected_rows = [row for row in listing[group] if row["kindReceipt"] == receipt]
        expected = {"stockCode": mirror["stockCode"], "publishedAt": mirror["kindPublishedAt"], "title": mirror["kindTitle"]}
        if len(selected_rows) != 1 or any(selected_rows[0][key] != value for key, value in expected.items()):
            raise ValueError("kind_mirror_publication_not_verified")
        if refresh and verify_listing and new_listing is not None:
            listing_file.write_bytes(new_listing)
    if refresh:
        viewer = fetch(VIEWER + "?method=search&acptno=" + receipt + "&docno=", allowed=HOST)
        contents = fetch(VIEWER + "?method=searchContents&docNo=" + document[1], allowed=HOST)
        body = fetch(mirror["kindUrl"], allowed=HOST)
        if sha256(body).hexdigest() != mirror["kindSha256"]:
            raise ValueError("kind_mirror_body_changed")
    else:
        viewer = viewer_file.read_bytes()
        contents = contents_file.read_bytes() if verify_listing else None
    if (refresh or verify_listing) and mirror["kindUrl"] not in decode(contents):
        raise ValueError("kind_mirror_body_not_linked")
    root = parse_html(viewer)
    selected = root.xpath('//select[@id="mainDoc"]/option[@selected]')
    if len(selected) != 1 or selected[0].get("value", "").split("|", 1)[0] != document[1]:
        raise ValueError("kind_mirror_body_not_selected")
    if family := mirror.get("kindFamilyDocuments"):
        observed = {option.get("value").split("|", 1)[0] for option in root.xpath('//select[@id="mainDoc"]/option[@value!=""]')}
        if not set(family).issubset(observed):
            raise ValueError("kind_document_family_unverified")
    if refresh:
        viewer_file.write_bytes(viewer)
        body_file.write_bytes(body)
        if verify_listing:
            contents_file.write_bytes(contents)
    return body_file


def verifies_kind_location(root, blocks, xpath, fragment, navigation_xpath=None):
    if navigation_xpath is not None:
        positions = {position: index for index, (position, _) in enumerate(blocks)}
        if xpath not in positions or navigation_xpath not in positions:
            return False
        distance = positions[xpath] - positions[navigation_xpath]
        if abs(distance) > 8:
            heading, = root.xpath(navigation_xpath)
            row, = root.xpath(xpath)
            following = heading.getnext()
            if not (8 < distance <= 16 and heading.tag == "p" and following is not None and following.tag == "table" and
                    following in row.iterancestors()):
                return False
    target = navigation_xpath or xpath
    return locator_state(root, blocks, (target,), fragment)["state"] == "matched"


def verify_mirrored_row(original, kind, blocks, dart_path, kind_path, fragment, field, navigation_xpath=None):
    before, alternate = original.xpath(dart_path), kind.xpath(kind_path)
    if (len(before) != 1 or len(alternate) != 1 or canonical(words(before[0])) != canonical(words(alternate[0])) or
            not verifies_kind_location(kind, blocks, kind_path, fragment, navigation_xpath)):
        raise ValueError("kind_mirror_row_not_verified: " + field)
