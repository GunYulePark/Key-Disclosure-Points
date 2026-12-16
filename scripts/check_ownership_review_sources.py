"""Check the published receipts, pinned HTML and anchors used by the ownership review."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from functools import cache
from hashlib import sha256
import json
import re
from urllib.parse import parse_qs, urlsplit

from check_public_citation_targets import locator_state, source_blocks
from check_form_revisions import publish
from check_rag_parsing import local_path
from collector import ROOT, decode, fetch
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html
from scan_kind_review_candidates import HOST, VIEWER


@cache
def kind_cover(receipt):
    return parse_html(fetch(f"{VIEWER}?method=search&acptno={receipt}&docno=", allowed=HOST))


@cache
def kind_matches(receipt, url):
    target = urlsplit(url)
    document = target.path.split("/")[-2]
    if target.path.split("/")[-3] != receipt[-6:]:
        return False
    viewer = kind_cover(receipt)
    selected = viewer.xpath('//select[@id="mainDoc"]/option[@selected]/@value')
    return (len(selected) == 1 and selected[0].split("|")[0] == document and
            url in decode(fetch(f"{VIEWER}?method=searchContents&docNo={document}", allowed=HOST)))


@cache
def dart_cover(receipt):
    return fetch(f"https://dart.fss.or.kr/dsaf001/main.do?rcpNo={receipt}", allowed={"dart.fss.or.kr"})


@cache
def dart_matches(receipt, url):
    landing = decode(dart_cover(receipt))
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


def indexed_rows(rows):
    selected_precedents = {"planExample", "saleExample", "acquisitionExample"}
    passages = []
    for key, row in rows.items():
        receipt = row["receipt"]
        cover = kind_cover(receipt).xpath('normalize-space(//title)')
        match = re.fullmatch(r'\[([^\]]+)\]\s+(.+)', cover)
        precedent = key in selected_precedents
        if not match or (match[1] == '종근당') == precedent or receipt[:8] != row['publishedOn'].replace('-', ''):
            raise ValueError(f'ownership_filing_identity_unverified: {key} {receipt}')
        issuer, report = match.groups()
        for name, source_key, authority in [('receipt', 'source', 'KIND'), ('dartReceipt', 'alternative', 'DART')]:
            if name not in row or source_key not in row:
                continue
            identity = row[name]
            title = report
            if authority == 'DART':
                title = parse_html(dart_cover(identity)).xpath('normalize-space(//title)')
                date_label = row['publishedOn'].replace('-', '.')
                if not title.startswith(issuer + '/') or not title.endswith('/' + date_label):
                    raise ValueError(f'ownership_dart_cover_mismatch: {key} {identity}')
                title = title[len(issuer)+1:-len(date_label)-1]
            proof = row[source_key]
            passages.append({'key': key, 'kind': 'precedent' if precedent else 'filing',
                             'issuer': issuer, 'title': title, 'authority': authority,
                             'receipt': identity, 'published_on': row['publishedOn'], 'proof': proof})
    return passages


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--passages-output', type=local_path, help='Write the verified review rows for central indexing.')
    args = parser.parse_args()
    source = ROOT / "src" / "ownership-review-sources.json"
    rows = json.loads(source.read_text(encoding="utf-8"))["rows"]
    checks = [(key, (row["receipt"], row["source"], kind_matches)) for key, row in rows.items()]
    checks.extend((key, (row["dartReceipt"], row["alternative"], dart_matches))
                  for key, row in rows.items() if "alternative" in row)
    with ThreadPoolExecutor(max_workers=4) as pool:
        for result in pool.map(check, checks):
            print(result)
    if args.passages_output:
        publish({'schemaVersion': 1, 'passages': indexed_rows(rows)}, args.passages_output)
    print(f"{len(checks)} official source rows verified")


if __name__ == '__main__':
    main()
