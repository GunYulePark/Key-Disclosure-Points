"""Verify dated treasury totals in the filed body of a pinned KIND edition."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import quote, urlsplit

from lxml import html

from check_form_revisions import publish
from check_rag_parsing import local_path
from check_public_citation_targets import canonical,locator_state,source_blocks
from collector import ROOT, decode, plain, validate_url
from disclosure_revision_review import row_cells, words
from public_kind_mirrors import verified_kind_body
from treasury_holdings import compact, stock_count


def stock_body(root, anchor):
    headings = root.xpath('/html/body/h3[@id=$anchor]', anchor=anchor)
    if len(headings) != 1:
        raise ValueError('stock_heading_unconfirmed')
    section = []
    for node in headings[0].itersiblings():
        if node.tag in {'h1', 'h2', 'h3'}:
            break
        if isinstance(node.tag, str):
            section.append(node)
    if not section or compact(section[0].text_content()) != '4.주식의총수등':
        raise ValueError('stock_heading_unconfirmed')
    return section


def verify_issue(spec, cache):
    url = spec['url']
    validate_url(url, {'kind.krx.co.kr'})
    url_parts = urlsplit(url)
    if not re.fullmatch(r'/external/\d{4}/\d{2}/\d{2}/\d{6}/\d{14}/1101[23]\.htm', url_parts.path) or url_parts.query:
        raise ValueError('invalid_kind_report_url')
    if not re.fullmatch(r'toc_\d+', url_parts.fragment):
        raise ValueError('invalid_kind_report_section')
    digest = spec['sha256']
    if not re.fullmatch(r'[0-9a-f]{64}', digest):
        raise ValueError('invalid_source_digest')
    raw = (cache / f'{digest}.html').read_bytes()
    if sha256(raw).hexdigest() != digest:
        raise ValueError('source_digest_changed')
    root = html.fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
    section = stock_body(root, url_parts.fragment)
    content = ''.join(html.tostring(node, encoding='unicode') for node in section)
    period = date.fromisoformat(spec['periodEnd'])
    shares, mismatch, issue = stock_count(content, period)
    tree = root.getroottree()
    row_paths = [tree.getpath(row) for node in section for row in node.xpath('.//tr')
                 if row.xpath('./td[1][starts-with(normalize-space(.), "Ⅴ. 자기주식수")]')]
    certificate = next((node for node in section if node.tag == 'p' and
                        re.search(r'^나\.\s*자기주식\s*\n해당\s*사항\s*없', plain(html.tostring(node, encoding='unicode')))), None)
    has_zero_proof = certificate is not None
    if shares == 0 and not has_zero_proof:
        shares, issue = None, 'zero_without_explicit_note'
    if len(row_paths) != 1:
        shares, issue = None, 'stock_row_unconfirmed'
    return {'id': spec['id'], 'url': url, 'sha256': digest, 'periodEnd': period.isoformat(),
            'shares': shares, 'row': row_paths[0] if len(row_paths) == 1 else None,
            'noHoldingNote': tree.getpath(certificate) if has_zero_proof else None,
            'classMismatch': mismatch, 'issue': issue}


def verify_corrections(cache, refresh, output=None):
    spec = json.loads((ROOT / 'src/treasury-kind-correction-body.json').read_text(encoding='utf-8'))
    registry = json.loads((ROOT / 'src/revision-kind-rows.json').read_text(encoding='utf-8'))
    day = '2026-10-22'
    rows = [row for row in registry if row['kindReceipt'].startswith(day.replace('-', '')) and
            '/11012.htm#' in row['kindUrl'] and row['kindPublishedAt']]
    sources = json.loads((ROOT / 'research/group-asset-kind-sources.json').read_text(encoding='utf-8'))
    mirrors = {row['kindReceipt']: row for row in sources if row['company'] == 'ckd' and row['publishedOn'] == day}
    if len(mirrors) != 3 or set(mirrors) != {row['kindReceipt'] for row in rows}:
        raise ValueError('kind_treasury_correction_set_unverified')
    cache.mkdir(parents=True, exist_ok=True)
    listing = {}
    verified = []
    for receipt, mirror in mirrors.items():
        edition = [row for row in rows if row['kindReceipt'] == receipt]
        if len(edition) != 2 or any(row['kindSha256'] != mirror['kindSha256'] or row['kindPublishedAt'] != mirror['kindPublishedAt'] or
                                    row['kindUrl'].split('#')[0] != mirror['kindUrl'] or row['dartReceipt'] != mirror['dartReceipt']
                                    for row in edition):
            raise ValueError('kind_treasury_correction_pair_mismatch')
        file = verified_kind_body(mirror, cache, listing, refresh, verify_listing=True)
        raw = file.read_bytes()
        if sha256(raw).hexdigest() != mirror['kindSha256']:
            raise ValueError('source_digest_changed')
        root = html.fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
        blocks = source_blocks(root)
        passages = []
        for proof in edition:
            result = locator_state(root, blocks, (proof['kindXPath'],), urlsplit(proof['kindUrl']).fragment)
            if result['state'] != 'matched':
                raise ValueError('kind_treasury_correction_row_unverified')
            node, = root.xpath(proof['kindXPath'])
            cells = row_cells(node)
            if not cells or not cells[0]:
                raise ValueError('kind_treasury_correction_empty')
            passages.append({'id': f'correction-{len(passages) + 1}', 'label': cells[0],
                             'format': 'table_fields', 'text': ' | '.join(cells),
                             'url': proof['kindUrl'], 'xpath': proof['kindXPath']})
        section = set(stock_body(root, spec['section']))
        basis, header = (root.xpath(spec['basis'][key])[0] for key in ('dateXPath','headerXPath'))
        period = date.fromisoformat(spec['basis']['periodEnd'])
        if compact(words(basis)) != f'(기준일:{period:%Y년%m월%d일})(단위:주,%)' or '발행주식총수대비비중' not in compact(words(header)):
            raise ValueError('kind_treasury_correction_basis_unverified')
        for key, proof in spec['rows'].items():
            node, = root.xpath(proof['xpath'])
            if (not any(ancestor in section for ancestor in (node,*node.iterancestors())) or
                    canonical(proof['excerpt']) not in canonical(words(node))):
                raise ValueError('kind_treasury_correction_body_unverified')
            table = key == 'stock'
            paragraphs = ' | '.join(row_cells(node)) if table else proof['excerpt']
            passages.append({'id': key, 'label': '자기주식 상세 보유현황 합계' if table else '교환사채 권리행사 가능기간',
                             'format': 'table_fields' if table else 'excerpt', 'text': paragraphs,
                             'url': mirror['kindUrl'] + '#:~:text=' + quote(proof['excerpt'], safe='').replace('-', '%2D'),
                             'xpath': proof['xpath'], **({'unit': '주, %'} if table else {})})
        verified.append({'receipt': receipt, 'dart_receipt': mirror['dartReceipt'], 'published_on': day,
                         'kind_clock': mirror['kindPublishedAt'], 'title': mirror['kindTitle'],
                         'period_end': period.isoformat(), 'source_url': mirror['kindUrl'], 'sha256': mirror['kindSha256'],
                         'passages': passages})
    if output:
        publish({'schemaVersion': 1, 'editions': verified}, output)
    return len(mirrors)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=local_path, nargs='?')
    parser.add_argument('--cache', required=True, type=local_path)
    parser.add_argument('--corrections', action='store_true')
    parser.add_argument('--passages-output', type=local_path, help='Write only verified correction passages to the local index.')
    parser.add_argument('--refresh', action='store_true')
    args = parser.parse_args()
    if args.corrections:
        print(f'Verified the correction table and exact I.4 body rows for {verify_corrections(args.cache,args.refresh,args.passages_output)} KIND editions')
        return
    if not args.manifest:
        parser.error('provide a manifest or choose --corrections')
    manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
    print(json.dumps([verify_issue(spec, args.cache) for spec in manifest], ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
