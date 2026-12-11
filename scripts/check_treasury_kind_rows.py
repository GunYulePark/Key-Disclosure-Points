"""Verify dated treasury totals in the filed body of a pinned KIND edition."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit

from lxml import html

from check_rag_parsing import local_path
from collector import decode, plain, validate_url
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=local_path)
    parser.add_argument('--cache', required=True, type=local_path)
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
    print(json.dumps([verify_issue(spec, args.cache) for spec in manifest], ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
