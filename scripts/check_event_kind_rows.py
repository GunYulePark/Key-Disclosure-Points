"""Verify the exchange copies of registered public event rows."""
import argparse
import json
from urllib.parse import parse_qs, urlsplit

from check_public_citation_targets import source_tree
from check_rag_parsing import local_path
from collector import ROOT, write_json
from public_kind_mirrors import verify_mirrored_row, verified_kind_body


def verify(cache, dart_cache, refresh, restore=False, passages=None):
    manifest = json.loads((ROOT / 'src/public-event-kind-rows.json').read_text(encoding='utf-8'))
    snapshot = json.loads((ROOT / 'src/public-disclosure-events.json').read_text(encoding='utf-8'))
    filings = {filing['receipt']: filing for filing in snapshot['filings']}
    mirror_by_kind = {mirror['kindReceipt']: mirror for mirror in manifest['filings']}
    mirror_by_dart = {mirror['dartReceipt']: mirror for mirror in manifest['filings']}
    if manifest['schemaVersion'] != 1:
        raise ValueError('event_mirror_schema_invalid')
    if any(len({row[key] for row in manifest['filings']}) != len(manifest['filings']) for key in ('dartReceipt', 'kindReceipt')):
        raise ValueError('event_mirror_receipt_not_unique')
    cache.mkdir(parents=True, exist_ok=True)
    loaded, listing, total = {}, {}, 0
    for mirror in manifest['filings']:
        filing = filings[mirror['dartReceipt']]
        if filing['issuer'] != mirror['company'] or filing['publishedOn'] != mirror['publishedOn']:
            raise ValueError('event_mirror_wrong_filing')
        if filing.get('role') == 'director_agm_result':
            notice = mirror_by_dart[filing['directorNotice']]
            if (notice['company'] != mirror['company'] or notice['publishedOn'] != mirror['publishedOn'] or
                    notice['kindPublishedAt'] < mirror['kindPublishedAt']):
                raise ValueError('event_director_kind_publication_order_unverified')
        dart = {row['key']: row['source'] for row in filing['rows']}
        receipt = mirror["kindReceipt"]
        requires = [f"{receipt}-{part}.html" for part in ("viewer", "contents", "body")]
        requires.append(f"{mirror['company']}-{mirror['publishedOn']}-listing.html")
        missing = restore and not all((cache / name).is_file() for name in requires)
        body = verified_kind_body(mirror, cache, listing, refresh or missing, verify_listing=restore)
        kind, blocks = source_tree(body, mirror['kindSha256'], loaded)
        if reference := mirror.get('relatedKindReceipt'):
            related = filings.get(mirror_by_kind.get(reference, {}).get('dartReceipt', reference))
            links = [urlsplit(a.get('href')) for a in kind.xpath('//tr[td//a]//a[@href]')]
            matches = [link for link in links if link.netloc == 'kind.krx.co.kr' and link.path == '/common/disclsviewer.do'
                       and all(parse_qs(link.query).get(key) == [reference] for key in ('acptno', 'rcpno'))]
            expected = filing.get('contractReference') or filing.get('replacesNotice')
            if (not related or related['issuer'] != filing['subject'] or related['receipt'] != expected or
                    related['publishedOn'] >= filing['publishedOn'] or len(matches) != 1):
                raise ValueError('event_mirror_related_original_unverified')
        for field, link in mirror['fields'].items():
            proof = dart[field]
            if isinstance(link,str):
                link = {'xpath':link, 'dartSha256':mirror['dartSha256']}
            digest = link['dartSha256']
            if proof['sha256'] != digest:
                raise ValueError('event_mirror_dart_document_changed')
            original, _ = source_tree(dart_cache / (digest + '.html'), digest, loaded)
            fragment = link.get('kindFragment', urlsplit(proof['url']).fragment)
            verify_mirrored_row(original, kind, blocks, proof['xpath'], link['xpath'], fragment, field, link.get('navigationXPath'))
            if passages is not None:
                passages.append({'company': filing['issuer'], 'receipt': receipt, 'dart_receipt': filing['receipt'],
                                 'published_on': filing['publishedOn'], 'kind_clock': mirror['kindPublishedAt'],
                                 'field': field, 'text': proof['excerpt'],
                                 'sha256': mirror['kindSha256'], 'xpath': link['xpath'], 'url': mirror['kindUrl'] + '#' + fragment.lstrip('#')})
            total += 1
    return total


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=local_path, required=True)
    parser.add_argument('--dart-cache', type=local_path, default=ROOT / '.local/event-search/official')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--refresh', action='store_true', help='Fetch the registered KIND documents again.')
    mode.add_argument('--restore', action='store_true', help='Restore missing KIND originals and verify the dated filing lists.')
    parser.add_argument('--passages-output', type=local_path, help='Write verified central RAG passages to an ignored file.')
    args = parser.parse_args()
    passages = [] if args.passages_output else None
    checked = verify(args.cache, args.dart_cache, args.refresh, args.restore or passages is not None, passages)
    if args.passages_output:
        write_json(args.passages_output, {'schemaVersion': 1, 'passages': passages})
    print(f"Verified {checked} DART and KIND event row locations")


if __name__ == '__main__':
    main()
