"""Verify paired DART and KIND rows, including the exchange publication time."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import quote, urlsplit

from check_public_citation_targets import canonical, locator_state, source_tree
from check_rag_parsing import local_path
from collector import ROOT, decode, fetch, validate_url
from disclosure_revision_review import parse_html, words
from scan_kind_review_candidates import HOST, VIEWER, kind_page, result_page


def verify(cache, dart_cache, refresh):
    manifest = json.loads((ROOT / 'src/dividend-kind-rows.json').read_text(encoding='utf-8'))
    dividend = json.loads((ROOT / 'src/dividend-review-rows.json').read_text(encoding='utf-8'))
    filings = {filing['receipt']: filing for filing in dividend['versions']}
    if manifest['schemaVersion'] != 1:
        raise ValueError('dividend_mirror_schema_invalid')
    cache.mkdir(parents=True, exist_ok=True)
    dart_cache.mkdir(parents=True, exist_ok=True)
    loaded, listing, total = {}, {}, 0
    for mirror in manifest['filings']:
        dart = filings[mirror['dartReceipt']]
        receipt = mirror['kindReceipt']
        published = date.fromisoformat(mirror['publishedOn'])
        if (dart['companyId'] != mirror['company'] or dart['publishedOn'] != published.isoformat() or
                dart['sha256'] != mirror['dartSha256'] or not re.fullmatch(r'\d{14}', receipt) or
                receipt[:8] != published.strftime('%Y%m%d')):
            raise ValueError('dividend_mirror_wrong_filing')
        target = urlsplit(mirror['kindUrl'])
        validate_url(mirror['kindUrl'], HOST)
        expected_path = f"/external/{published:%Y/%m/%d}/{receipt[-6:]}/"
        match = re.fullmatch(re.escape(expected_path) + r'(\d{14})/\d{5}\.htm', target.path)
        if not match or target.query or target.fragment:
            raise ValueError('dividend_mirror_body_path_invalid')
        viewer_file = cache / (receipt + '-viewer.html')
        body_file = cache / (receipt + '-body.html')
        dart_file = dart_cache / (dart['receipt'] + '.html')
        if refresh:
            group = mirror['company'], published
            if group not in listing:
                _, listing[group] = result_page(kind_page(group[0], published, published, 1), group[0], published, published)
            published_rows = [row for row in listing[group] if row['kindReceipt'] == receipt]
            expected = {'stockCode':mirror['stockCode'], 'publishedAt':mirror['kindPublishedAt'], 'title':mirror['kindTitle']}
            if len(published_rows) != 1 or any(published_rows[0][key] != value for key,value in expected.items()):
                raise ValueError('dividend_mirror_publication_not_verified')
            viewer_file.write_bytes(fetch(VIEWER + '?method=search&acptno=' + receipt + '&docno=', allowed=HOST))
            contents = decode(fetch(VIEWER + '?method=searchContents&docNo=' + match[1], allowed=HOST))
            if mirror['kindUrl'] not in contents:
                raise ValueError('dividend_mirror_body_not_linked')
            body = fetch(mirror['kindUrl'], allowed=HOST)
            if sha256(body).hexdigest() != mirror['kindSha256']:
                raise ValueError('dividend_mirror_body_changed')
            body_file.write_bytes(body)
            if not dart_file.is_file():
                dart_file.write_bytes(fetch(dart['url'], allowed={'dart.fss.or.kr'}))
        viewer = parse_html(viewer_file.read_bytes())
        selected = viewer.xpath('//select[@id="mainDoc"]/option[@selected]')
        if len(selected) != 1 or selected[0].get('value', '').split('|',1)[0] != match[1]:
            raise ValueError('dividend_mirror_body_not_selected')
        original, _ = source_tree(dart_file, mirror['dartSha256'], loaded)
        kind, blocks = source_tree(body_file, mirror['kindSha256'], loaded)
        for field, xpath in mirror['fields'].items():
            proof = dart['fields'][field]
            before, alternate = original.xpath(proof['xpath']), kind.xpath(xpath)
            anchor = quote(proof['anchor'], safe='').replace('-', '%2D')
            if (len(before) != 1 or len(alternate) != 1 or canonical(words(before[0])) != canonical(words(alternate[0])) or
                    locator_state(kind,blocks,(xpath,),':~:text=' + anchor)['state'] != 'matched'):
                raise ValueError('dividend_mirror_row_not_verified: ' + field)
            total += 1
    return total


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=local_path, required=True)
    parser.add_argument('--dart-cache', type=local_path, required=True)
    parser.add_argument('--refresh', action='store_true')
    options = parser.parse_args()
    print(f"Verified {verify(options.cache,options.dart_cache,options.refresh)} DART and KIND source rows")


if __name__ == '__main__':
    main()
