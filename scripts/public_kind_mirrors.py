"""Verify KIND reception, selected document and original row mirrors."""
from datetime import date
from hashlib import sha256
import re
from urllib.parse import urlsplit

from check_public_citation_targets import canonical, locator_state
from collector import decode, fetch, validate_url
from disclosure_revision_review import parse_html, words
from scan_kind_review_candidates import HOST, VIEWER, kind_page, result_page


def verified_kind_body(mirror, cache, listing, refresh):
    receipt = mirror["kindReceipt"]
    published = date.fromisoformat(mirror["publishedOn"])
    if not re.fullmatch(r"\d{14}", receipt) or receipt[:8] != published.strftime("%Y%m%d"):
        raise ValueError("kind_mirror_receipt_invalid")
    target = urlsplit(mirror["kindUrl"])
    validate_url(mirror["kindUrl"], HOST)
    expected_path = f"/external/{published:%Y/%m/%d}/{receipt[-6:]}/"
    document = re.fullmatch(re.escape(expected_path) + r"(\d{14})/\d{5}\.htm", target.path)
    if not document or target.query or target.fragment:
        raise ValueError("kind_mirror_body_path_invalid")

    viewer_file = cache / (receipt + "-viewer.html")
    body_file = cache / (receipt + "-body.html")
    if refresh:
        group = mirror["company"], published
        if group not in listing:
            _, listing[group] = result_page(kind_page(group[0], published, published, 1), group[0], published, published)
        selected_rows = [row for row in listing[group] if row["kindReceipt"] == receipt]
        expected = {"stockCode": mirror["stockCode"], "publishedAt": mirror["kindPublishedAt"], "title": mirror["kindTitle"]}
        if len(selected_rows) != 1 or any(selected_rows[0][key] != value for key, value in expected.items()):
            raise ValueError("kind_mirror_publication_not_verified")
        viewer = fetch(VIEWER + "?method=search&acptno=" + receipt + "&docno=", allowed=HOST)
        contents = decode(fetch(VIEWER + "?method=searchContents&docNo=" + document[1], allowed=HOST))
        if mirror["kindUrl"] not in contents:
            raise ValueError("kind_mirror_body_not_linked")
        body = fetch(mirror["kindUrl"], allowed=HOST)
        if sha256(body).hexdigest() != mirror["kindSha256"]:
            raise ValueError("kind_mirror_body_changed")
    else:
        viewer = viewer_file.read_bytes()
    selected = parse_html(viewer).xpath('//select[@id="mainDoc"]/option[@selected]')
    if len(selected) != 1 or selected[0].get("value", "").split("|", 1)[0] != document[1]:
        raise ValueError("kind_mirror_body_not_selected")
    if refresh:
        viewer_file.write_bytes(viewer)
        body_file.write_bytes(body)
    return body_file


def verify_mirrored_row(original, kind, blocks, dart_path, kind_path, fragment, field):
    before, alternate = original.xpath(dart_path), kind.xpath(kind_path)
    if (len(before) != 1 or len(alternate) != 1 or canonical(words(before[0])) != canonical(words(alternate[0])) or
            locator_state(kind, blocks, (kind_path,), fragment)["state"] != "matched"):
        raise ValueError("kind_mirror_row_not_verified: " + field)
