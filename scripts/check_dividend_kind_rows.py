"""Verify paired DART and KIND rows, including the exchange publication time."""
from __future__ import annotations

import argparse
import json
from urllib.parse import quote

from check_public_citation_targets import source_tree
from check_rag_parsing import local_path
from collector import ROOT, fetch
from public_kind_mirrors import verified_kind_body, verify_mirrored_row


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
        if (dart['companyId'] != mirror['company'] or dart['publishedOn'] != mirror['publishedOn'] or
                dart['sha256'] != mirror['dartSha256']):
            raise ValueError('dividend_mirror_wrong_filing')
        dart_file = dart_cache / (dart['receipt'] + '.html')
        if refresh and not dart_file.is_file():
            dart_file.write_bytes(fetch(dart['url'], allowed={'dart.fss.or.kr'}))
        body_file = verified_kind_body(mirror, cache, listing, refresh)
        original, _ = source_tree(dart_file, mirror['dartSha256'], loaded)
        kind, blocks = source_tree(body_file, mirror['kindSha256'], loaded)
        for field, xpath in mirror['fields'].items():
            proof = dart['fields'][field]
            anchor = quote(proof['anchor'], safe='').replace('-', '%2D')
            verify_mirrored_row(original, kind, blocks, proof['xpath'], xpath, ':~:text=' + anchor, field)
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
