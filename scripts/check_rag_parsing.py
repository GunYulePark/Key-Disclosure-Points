"""Compare local parsers on the same public bytes and an ignored reference set."""
from __future__ import annotations

import argparse
from hashlib import sha256
from importlib.metadata import version
from io import BytesIO
import json
from pathlib import Path
from time import perf_counter

from case_pack import compact
from collector import ROOT, decode, fetch, plain
from evidence_view import Element, InertHTML, pdf_view


def inert_elements(node):
    yield node
    for child in node.children:
        if isinstance(child, Element):
            yield from inert_elements(child)


def inert_text(node):
    if isinstance(node, Element):
        return ''.join(map(inert_text, node.children))
    return node.text


def inert_blocks(source):
    parser = InertHTML()
    parser.feed(source)
    parser.close()
    for node in inert_elements(parser.root):
        if node.tag == 'p':
            yield {'location': node.id, 'text': inert_text(node)}
        if node.tag != 'table':
            continue
        rows = [row for group in node.children if isinstance(group, Element)
                for row in (group.children if group.tag in ('thead', 'tbody', 'tfoot') else [group])
                if isinstance(row, Element) and row.tag == 'tr']
        headers = [inert_row(row) for row in rows if row.parent.tag == 'thead']
        for row in rows:
            yield {'location': f'{node.id}/{row.id}', 'cells': inert_row(row), 'headers': headers}


def inert_row(row):
    return [inert_text(cell) for cell in row.children if isinstance(cell, Element) and cell.tag in ('th', 'td')]


def lxml_blocks(source):
    from lxml import html

    root = html.fromstring(source, parser=html.HTMLParser(no_network=True))
    tree = root.getroottree()
    for node in root.xpath('//p'):
        yield {'location': tree.getpath(node), 'text': node.text_content()}
    for table in root.xpath('//table'):
        headers = [lxml_row(row) for row in table.xpath('./thead/tr')]
        for row in table.xpath('./tr|./thead/tr|./tbody/tr|./tfoot/tr'):
            yield {'location': tree.getpath(row), 'cells': lxml_row(row), 'headers': headers}


def lxml_row(row):
    return [cell.text_content() for cell in row.xpath('./th|./td')]


def html_checks(source, blocks, checks):
    flat = compact(plain(source)).replace('|', '')
    results = []
    for check in checks:
        if 'cells' in check:
            cells = list(map(compact, check['cells']))
            expected = ''.join(cells)
            header = list(map(compact, check.get('headers', [])))
            found = [b['location'] for b in blocks if list(map(compact, b.get('cells', []))) == cells
                     and (not header or header in [list(map(compact, h)) for h in b['headers']])]
        else:
            expected = compact(check['text'])
            found = [b['location'] for b in blocks if expected in compact(b.get('text', ''))]
        results.append({'id': check['id'], 'textFound': expected in flat,
                        'structuredMatches': found, 'passed': len(found) == 1})
    return results


def compare_html(raw, checks):
    source = decode(raw)
    results = []
    for name, parser in (('existing-inert-html', inert_blocks), ('lxml', lxml_blocks)):
        start = perf_counter()
        blocks = list(parser(source))
        elapsed = perf_counter() - start
        results.append({'parser': name, 'parseMs': round(elapsed * 1_000, 2),
                        'checks': html_checks(source, blocks, checks)})
    return results


def native_pdf(raw, page_no, checks):
    import pymupdf
    from pypdf import PdfReader

    start = perf_counter()
    pypdf_text = PdfReader(BytesIO(raw)).pages[page_no - 1].extract_text()
    pypdf_ms = round((perf_counter() - start) * 1_000, 2)
    start = perf_counter()
    with pymupdf.open(stream=raw, filetype='pdf') as doc:
        page = doc[page_no - 1]
        raw_text = page.get_text()
        width, height = page.rect.width, page.rect.height
    mupdf_ms = round((perf_counter() - start) * 1_000, 2)
    pypdf_checks, mupdf_checks = [], []
    for check in checks:
        needle = compact(check['text'])
        header = check.get('role') == 'header'
        pypdf_match = needle in (list(map(compact, pypdf_text.splitlines())) if header else compact(pypdf_text))
        pypdf_checks.append({'id': check['id'], 'textFound': pypdf_match, 'located': None, 'page': page_no})
        boxes = []
        text = compact(raw_text)
        if text.count(needle) == 1:
            start = text.index(needle)
            boxes = pdf_view(raw, text, page_no - 1, start, start + len(needle))['boxes']
        if header:
            boxes = [box for box in boxes if box[1] < height * .2]
        mupdf_checks.append({'id': check['id'],
                             'textFound': bool(boxes) if header else needle in text, 'page': page_no,
                             'located': boxes_match(boxes, width, check), 'boxes': boxes})
    return [{'parser': 'pypdf', 'parseMs': pypdf_ms, 'checks': pypdf_checks},
            {'parser': 'pymupdf-plus-existing-viewer', 'parseMs': mupdf_ms, 'checks': mupdf_checks}]


def boxes_match(boxes, width, check):
    edge = 2 if check.get('side') == 'left' else 0
    return bool(boxes) and all((b[edge] < width / 2 if edge == 2 else b[edge] > width / 2) for b in boxes)


def plumber_pdf(raw, page_no, checks):
    import pdfplumber

    start = perf_counter()
    with pdfplumber.open(BytesIO(raw)) as document:
        page = document.pages[page_no - 1]
        width, height = page.width, page.height
        tables = page.find_tables()
        cells = [(compact(text or ''), cell)
                 for table in tables
                 for row, texts in zip(table.rows, table.extract(), strict=True)
                 for cell, text in zip(row.cells, texts, strict=True) if cell]
    elapsed = round((perf_counter() - start) * 1_000, 2)
    results = []
    for check in checks:
        needle = compact(check['text'])
        if check.get('role') == 'header':
            locations = [box for passage, box in cells if passage == needle and box[3] < height * .2]
        else:
            locations = [box for passage, box in cells if needle in passage]
        results.append({'id': check['id'], 'page': page_no, 'textFound': bool(locations),
                        'located': boxes_match(locations, width, check), 'cells': locations})
    return {'parser': 'pdfplumber', 'parseMs': elapsed, 'tables': len(tables), 'checks': results}


def local_path(path):
    resolved = Path(path).resolve()
    if not resolved.is_relative_to((ROOT / '.local').resolve()):
        raise ValueError('use_repository_local_directory')
    return resolved


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('manifest', type=local_path)
    cli.add_argument('--out', required=True, type=local_path)
    cli.add_argument('--pdfplumber', action='store_true', help='Compare extracted PDF table cells')
    options = cli.parse_args()
    manifest = json.loads(options.manifest.read_text(encoding='utf-8'))
    report = []
    for source in manifest:
        raw = fetch(source['url'])
        digest = sha256(raw).hexdigest()
        if digest != source['sha256']:
            report.append({'id': source['id'], 'status': 'source_digest_changed', 'sha256': digest})
            continue
        checks = source['checks']
        if 'page' in source:
            results = native_pdf(raw, source['page'], checks)
            if options.pdfplumber:
                results.append(plumber_pdf(raw, source['page'], checks))
        else:
            results = compare_html(raw, checks)
        report.append({'id': source['id'], 'url': source['url'], 'sha256': digest, 'results': results})
    packages = ['lxml', 'pypdf', 'pymupdf'] + (['pdfplumber'] if options.pdfplumber else [])
    output = {'versions': {package: version(package) for package in packages}, 'sources': report}
    options.out.write_text(json.dumps(output, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return int(any(row.get('status') == 'source_digest_changed' for row in report))


if __name__ == '__main__':
    raise SystemExit(main())
