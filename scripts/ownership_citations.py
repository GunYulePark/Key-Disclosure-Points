"""Resolve registered ownership case citations without sending the transaction question outside."""
from datetime import datetime
from functools import partial
from hashlib import sha256
import json
from threading import BoundedSemaphore
from urllib.parse import urlsplit

from central_rag import active_batch, iso_date
from check_public_citation_targets import locator_state, source_blocks
from collector import CollectionError, KST, ROOT, decode, fetch
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html
from evidence_cloud import reader_rows
from official_filing_review import DART_MAIN, PUBLIC_HOSTS, kind_body
from scan_kind_review_candidates import VIEWER


PRECEDENTS = {'planExample', 'saleExample', 'acquisitionExample'}
MAX_SOURCES = 15
PUBLIC_WORKERS = BoundedSemaphore(2)


def registered_sources():
    source = json.loads((ROOT / 'src/ownership-review-sources.json').read_bytes())
    return {f'{"precedent" if key in PRECEDENTS else "filing"}:{row[receipt]}:ownership:{key}': (
                authority, row[receipt], row['publishedOn'], row[proof])
            for key, row in source['rows'].items()
            for authority, receipt, proof in (('KIND', 'receipt', 'source'), ('DART', 'dartReceipt', 'alternative'))
            if receipt in row and proof in row}


SOURCES = registered_sources()


def match_central(row, proof):
    return (row and row['source_url'] == proof['url'] and row['source_sha256'] == proof['sha256'] and
            row['location'].get('role') == 'ownership_review' and row['location'].get('xpath') == proof['xpath'])


def read_official(authority, receipt, proof, read):
    parsed = urlsplit(proof['url'])
    url = parsed._replace(fragment='').geturl()
    request = partial(read, authority)
    if authority == 'KIND':
        wrapper = request(VIEWER + '?method=search&acptno=' + receipt + '&docno=')
        if url not in kind_body(receipt, wrapper, request):
            return False
    else:
        wrapper = decode(request(DART_MAIN + receipt))
        if url not in {viewer_url(node) for node in nodes(wrapper) if node['rcpNo'] == receipt}:
            return False
    raw = request(url)
    if sha256(raw).hexdigest() != proof['sha256']:
        return False
    root = parse_html(raw)
    return locator_state(root, source_blocks(root), (proof['xpath'],), parsed.fragment)['state'] == 'matched'


def ownership_citations(client, payload, *, request=fetch):
    if not isinstance(payload, dict) or set(payload) != {'as_of', 'ids'}:
        raise ValueError('invalid_rag_query')
    day = iso_date(payload['as_of'])
    ids = payload['ids']
    if (day > datetime.now(KST).date() or not isinstance(ids, list) or not 1 <= len(ids) <= MAX_SOURCES or
            any(not isinstance(key, str) or key not in SOURCES for key in ids) or len(set(ids)) != len(ids)):
        raise ValueError('invalid_rag_query')
    batch = active_batch(client)
    accepted = [key for key in ids if SOURCES[key][2] <= day.isoformat()]
    central = {}
    if batch and accepted:
        rows = reader_rows(client, 'kdp_rag_passages', 'passage_id,source_url,source_sha256,location',
                           batch_id='eq.' + batch['batch_id'], passage_id='in.(' + ','.join(accepted) + ')')
        central = {row['passage_id']: row for row in rows if row['passage_id'] in accepted}
    if batch != active_batch(client):
        return {'state': 'batch_changed', 'references': []}

    downloaded = {}

    def source_bytes(authority, url):
        key = authority, url
        if key not in downloaded:
            path = urlsplit(url).path
            original = path.startswith('/external/') or path == '/report/viewer.do'
            downloaded[key] = request(url, 6 * 1024 * 1024, allowed=PUBLIC_HOSTS[authority], exact_url=original)
        return downloaded[key]

    references = []
    for key in ids:
        authority, receipt, published, proof = SOURCES[key]
        result = {'id': key, 'status': 'unverified'}
        if key in accepted:
            if match_central(central.get(key), proof):
                result = {'id': key, 'status': 'central', 'authority': authority,
                          'preview': f"/api/rag/{authority.lower()}/{key}?sha256={proof['sha256']}", **proof}
            elif PUBLIC_WORKERS.acquire(timeout=8):
                try:
                    if read_official(authority, receipt, proof, source_bytes):
                        result = {'id': key, 'status': 'official', 'authority': authority, **proof}
                except (CollectionError, ValueError):
                    pass
                finally:
                    PUBLIC_WORKERS.release()
        references.append(result)
    if downloaded and batch != active_batch(client):
        return {'state': 'batch_changed', 'references': []}
    return {'state': 'ready', 'batch_id': batch['batch_id'] if batch else None, 'references': references}
