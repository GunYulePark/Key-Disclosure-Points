"""Restore the public monitored-company evidence files into an ignored local cache."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory

from check_rag_parsing import local_path
from collector import CollectionError, fetch, validate_url


ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / 'research' / 'monitored-disclosure-sources.json'
HOSTS = {'kind.krx.co.kr', 'www.immigration.go.kr'}


def validate_catalog(catalog):
    if catalog['schemaVersion'] != 1:
        raise ValueError('unknown_source_catalog_version')
    used = set()
    for source in catalog['sources']:
        identity = source['id']
        if not re.fullmatch(r'[a-z0-9-]+', identity) or identity in used:
            raise ValueError('invalid_source_catalog_id')
        used.add(identity)
        if source['issuer'] not in {'ckd', 'hold', 'kb', 'moj'} or source['format'] not in {'html', 'pdf'}:
            raise ValueError('unknown_monitored_source_type')
        if not re.fullmatch(r'[0-9a-f]{64}', source['sha256']):
            raise ValueError('invalid_source_catalog_digest')
        if date.fromisoformat(source['publishedOn']).isoformat() != source['publishedOn']:
            raise ValueError('invalid_source_catalog_date')
        validate_url(source['url'], HOSTS)
    return catalog['sources']


def restore_source(source, cache, *, check_only=False):
    digest = source['sha256']
    target = cache / f'{digest}.{source["format"]}'
    if target.exists():
        if not target.resolve().is_relative_to(cache) or sha256(target.read_bytes()).hexdigest() != digest:
            return 'cached_digest_mismatch'
        return 'cached'
    if check_only:
        return 'missing'
    raw = fetch(source['url'], allowed=HOSTS)
    if sha256(raw).hexdigest() != digest:
        return 'published_digest_mismatch'
    with TemporaryDirectory(dir=cache) as staging:
        staged = Path(staging) / target.name
        staged.write_bytes(raw)
        staged.replace(target)
    return 'downloaded'


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--cache', type=local_path, default='.local/monitored-sources')
    cli.add_argument('--check-only', action='store_true')
    cli.add_argument('--source', action='append', help='Restore one or more catalog IDs')
    options = cli.parse_args()
    sources = validate_catalog(json.loads(CATALOG.read_text(encoding='utf-8')))
    if options.source:
        requested = set(options.source)
        if requested - {item['id'] for item in sources}:
            cli.error('Unknown catalog source ID')
        sources = [item for item in sources if item['id'] in requested]
    if not options.check_only:
        options.cache.mkdir(parents=True, exist_ok=True)
    records = {}
    for source in sources:
        try:
            records[source['id']] = restore_source(source, options.cache, check_only=options.check_only)
        except (CollectionError, OSError) as error:
            records[source['id']] = str(error) if isinstance(error, CollectionError) else type(error).__name__
    bad = {key: status for key, status in records.items() if status not in {'downloaded', 'cached'}}
    print(json.dumps({'requested': len(records), 'cached': list(records.values()).count('cached'),
                      'downloaded': list(records.values()).count('downloaded'), 'issues': bad}, indent=2))
    return int(bool(bad))


if __name__ == '__main__':
    raise SystemExit(main())
