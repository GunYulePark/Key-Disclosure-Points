"""Recheck selected public AGM precedents without storing the original filings."""
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import quote, urlsplit

from check_public_citation_targets import locator_state, source_blocks
from collector import ROOT, decode, fetch
from disclosure_revision_review import parse_html, words
from scan_kind_review_candidates import HOST, VIEWER


def verify(filing):
    receipt = filing["receipt"]
    published = date.fromisoformat(filing["publishedOn"])
    url = filing["url"]
    path = urlsplit(url).path
    match = re.fullmatch(rf"/external/{published:%Y/%m/%d}/{receipt[-6:]}/(\d{{14}})/\d{{5}}\.htm", path)
    if not match or receipt[:8] != published.strftime("%Y%m%d"):
        raise ValueError(f"KIND receipt and body path disagree: {receipt}")
    document = match[1]
    viewer = parse_html(fetch(f"{VIEWER}?method=search&acptno={receipt}&docno=", allowed=HOST))
    selected = viewer.xpath('//select[@id="mainDoc"]/option[@selected]')
    if len(selected) != 1 or selected[0].get("value", "").split("|", 1)[0] != document:
        raise ValueError(f"KIND viewer selected a different document: {receipt}")
    if filing["company"] not in words(viewer):
        raise ValueError(f"KIND viewer issuer mismatch: {receipt}")
    contents = fetch(f"{VIEWER}?method=searchContents&docNo={document}", allowed=HOST)
    if url not in decode(contents):
        raise ValueError(f"KIND viewer does not link the registered body: {receipt}")
    raw = fetch(url, allowed=HOST)
    if sha256(raw).hexdigest() != filing["sha256"]:
        raise ValueError(f"KIND body changed: {receipt}")
    root = parse_html(raw)
    blocks = source_blocks(root)
    for row in filing["rows"]:
        fragment = ":~:text=" + quote(row["anchor"], safe="").replace("-", "%2D")
        state = locator_state(root, blocks, (row["xpath"],), fragment)["state"]
        if state != "matched":
            raise ValueError(f"KIND {receipt}/{row['field']}: {state}")
        if filing["role"] == "meeting_result":
            original, = root.xpath(row["xpath"])
            cells = [words(cell) for cell in original.xpath("td")]
            if cells[0] != row["agenda"] or cells[3] != "가결":
                raise ValueError(f"KIND result or agenda changed: {receipt}/{row['agenda']}")


if __name__ == "__main__":
    path = ROOT / "research/agm-commercial-act-precedents.json"
    filings = json.loads(path.read_text(encoding="utf-8"))["filings"]
    for filing in filings:
        verify(filing)
        print(f"{filing['receipt']} · {len(filing['rows'])} KIND locations verified")
