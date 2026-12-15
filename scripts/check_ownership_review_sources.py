"""Check the published receipts, pinned HTML and anchors used by the ownership review."""
from concurrent.futures import ThreadPoolExecutor
from functools import cache
from hashlib import sha256
import json
from urllib.parse import parse_qs, urlsplit

from check_public_citation_targets import locator_state, source_blocks
from collector import ROOT, decode, fetch
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html
from scan_kind_review_candidates import HOST, VIEWER


@cache
def kind_matches(receipt, url):
    target = urlsplit(url)
    document = target.path.split("/")[-2]
    if target.path.split("/")[-3] != receipt[-6:]:
        return False
    viewer = parse_html(fetch(f"{VIEWER}?method=search&acptno={receipt}&docno=", allowed=HOST))
    selected = viewer.xpath('//select[@id="mainDoc"]/option[@selected]/@value')
    return (len(selected) == 1 and selected[0].split("|")[0] == document and
            url in decode(fetch(f"{VIEWER}?method=searchContents&docNo={document}", allowed=HOST)))


@cache
def dart_matches(receipt, url):
    host = {"dart.fss.or.kr"}
    landing = decode(fetch(f"https://dart.fss.or.kr/dsaf001/main.do?rcpNo={receipt}", allowed=host))
    return (parse_qs(urlsplit(url).query).get("rcpNo") == [receipt] and
            url in {viewer_url(node) for node in nodes(landing)})


@cache
def original(url):
    raw = fetch(url, allowed={urlsplit(url).netloc})
    root = parse_html(raw)
    return sha256(raw).hexdigest(), root, source_blocks(root)


def check(item):
    key, (receipt, proof, check_receipt) = item
    target = urlsplit(proof["url"])
    url = target._replace(fragment="").geturl()
    if not check_receipt(receipt, url):
        raise ValueError(f"receipt_not_verified: {key} {receipt}")
    digest, root, blocks = original(url)
    state = locator_state(root, blocks, (proof["xpath"],), target.fragment)["state"]
    if digest != proof["sha256"] or state != "matched":
        raise ValueError(f"original_or_row_changed: {key} {receipt} {state}")
    return f"{key} {receipt} matched"


if __name__ == "__main__":
    source = ROOT / "src" / "ownership-review-sources.json"
    rows = json.loads(source.read_text(encoding="utf-8"))["rows"]
    checks = [(key, (row["receipt"], row["source"], kind_matches)) for key, row in rows.items()]
    checks.extend((key, (row["dartReceipt"], row["alternative"], dart_matches))
                  for key, row in rows.items() if "alternative" in row)
    with ThreadPoolExecutor(max_workers=4) as pool:
        for result in pool.map(check, checks):
            print(result)
    print(f"{len(checks)} official source rows verified")
