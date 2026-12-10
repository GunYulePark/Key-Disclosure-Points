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
from collector import ALLOWED, ROOT, CollectionError, decode, fetch, plain
from evidence_view import Element, InertHTML, html_view, pdf_view


PILOT_HOSTS = ALLOWED | {'law.go.kr', 'www.law.go.kr', 'kind.krx.co.kr', 'www.ckdpharm.com',
                         'www.moj.go.kr', 'www.immigration.go.kr'}
TEXT_BLOCKS = ('p', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6')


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
        if node.tag in TEXT_BLOCKS:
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
    for node in root.xpath('|'.join(f'//{tag}' for tag in TEXT_BLOCKS)):
        yield {'location': tree.getpath(node), 'text': node.text_content()}
    for table in root.xpath('//table'):
        headers = [lxml_row(row) for row in table.xpath('./thead/tr')]
        for row in table.xpath('./tr|./thead/tr|./tbody/tr|./tfoot/tr'):
            yield {'location': tree.getpath(row), 'cells': lxml_row(row), 'headers': headers}


def lxml_row(row):
    return [cell.text_content() for cell in row.xpath('./th|./td')]


def html_checks(flat, blocks, checks):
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
            found = [b['location'] for b in blocks if expected in compact(b.get('text', ''.join(b.get('cells', []))))]
        results.append({'id': check['id'], 'textFound': expected in flat.replace('|', ''),
                        'structuredMatches': found, 'passed': len(found) == 1})
    return results


def compare_html(raw, checks):
    source = decode(raw)
    flat = compact(plain(source))
    results = []
    for name, parser in (('existing-inert-html', inert_blocks), ('lxml', lxml_blocks)):
        start = perf_counter()
        blocks = list(parser(source))
        elapsed = perf_counter() - start
        checked = html_checks(flat, blocks, checks)
        if name == 'existing-inert-html':
            for check, outcome in zip(checks, checked, strict=True):
                start = exact_offset(flat, check)
                if start is None or 'start' not in check:
                    continue
                end = start + len(compact(check['text']))
                try:
                    view = html_view(raw, flat, start, end)
                except ValueError as error:
                    outcome['locationError'] = str(error)
                    continue
                outcome['registeredLocation'] = {k: view[k] for k in ('section_id', 'table_id', 'row_id', 'cell_id')}
                outcome['passed'] = True
        results.append({'parser': name, 'parseMs': round(elapsed * 1_000, 2), 'checks': checked})
    return results


def exact_offset(text, check):
    if 'text' not in check:
        return None
    needle = compact(check['text'])
    if not needle:
        return None
    if 'start' in check:
        start = check['start']
        return start if text[start:start + len(needle)] == needle else None
    return text.index(needle) if text.count(needle) == 1 else None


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
        normalized = compact(raw_text)
        start = exact_offset(normalized, check)
        location_error = None
        if start is not None:
            try:
                boxes = pdf_view(raw, normalized, page_no - 1, start, start + len(needle))['boxes']
            except ValueError as error:
                location_error = str(error)
        if header:
            boxes = [box for box in boxes if box[1] < height * .2]
        outcome = {'id': check['id'], 'textFound': bool(boxes) if header else needle in normalized,
                   'page': page_no, 'located': boxes_match(boxes, width, check), 'boxes': boxes}
        if location_error is not None:
            outcome['locationError'] = location_error
        mupdf_checks.append(outcome)
    return [{'parser': 'pypdf', 'parseMs': pypdf_ms, 'checks': pypdf_checks},
            {'parser': 'pymupdf-plus-existing-viewer', 'parseMs': mupdf_ms, 'checks': mupdf_checks}]


def boxes_match(boxes, width, check):
    if 'side' not in check:
        return bool(boxes)
    edge = 2 if check.get('side') == 'left' else 0
    return bool(boxes) and all((b[edge] < width / 2 if edge == 2 else b[edge] > width / 2) for b in boxes)


def plumber_pdf(raw, page_no, checks):
    import pdfplumber

    start = perf_counter()
    with pdfplumber.open(BytesIO(raw)) as document:
        page = document.pages[page_no - 1]
        width, height = page.width, page.height
        page_text = compact(page.extract_text() or '')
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
        results.append({'id': check['id'], 'page': page_no,
                        'textFound': bool(locations) or (check.get('role') != 'header' and needle in page_text),
                        'located': boxes_match(locations, width, check), 'cells': locations})
    return {'parser': 'pdfplumber', 'parseMs': elapsed, 'tables': len(tables), 'checks': results}


def compare_hwp(raw, checks):
    from ai_analyzer import hwp_text

    start = perf_counter()
    text = compact(hwp_text(raw))
    elapsed = round((perf_counter() - start) * 1_000, 2)
    return [{'parser': 'existing-hwp-text', 'parseMs': elapsed, 'checks': [
        {'id': check['id'], 'textFound': compact(check['text']) in text,
         'normalizedOffset': exact_offset(text, check), 'page': None} for check in checks
    ]}]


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
        try:
            raw = fetch(source['url'], allowed=PILOT_HOSTS)
        except (CollectionError, ValueError) as error:
            report.append({'id': source['id'], 'status': 'source_unavailable', 'reason': str(error)})
            continue
        digest = sha256(raw).hexdigest()
        if digest != source['sha256']:
            report.append({'id': source['id'], 'url': source['url'], 'status': 'source_digest_changed',
                           'sha256': digest, 'registeredSha256': source['sha256']})
            continue
        checks = source['checks']
        source_format = source.get('format', 'pdf' if 'page' in source else 'html')
        if source_format == 'jpg':
            report.append({'id': source['id'], 'url': source['url'], 'sha256': digest,
                           'status': 'visual_review_required' if raw.startswith(b'\xff\xd8\xff') else 'format_mismatch'})
            continue
        try:
            results = []
            if source_format == 'pdf':
                pages = {}
                for check in checks:
                    pages.setdefault(check.get('page', source.get('page')), []).append(check)
                for page, page_checks in pages.items():
                    results.extend(native_pdf(raw, page, page_checks))
                    if options.pdfplumber:
                        results.append(plumber_pdf(raw, page, page_checks))
            elif source_format == 'hwp':
                results = compare_hwp(raw, checks)
            elif source_format == 'html':
                results = compare_html(raw, checks)
            else:
                raise ValueError('unsupported_format')
        except (ImportError, OSError, ValueError) as error:
            report.append({'id': source['id'], 'status': 'parse_failed', 'reason': type(error).__name__})
            continue
        report.append({'id': source['id'], 'url': source['url'], 'sha256': digest, 'results': results})
    packages = ['lxml', 'pypdf', 'pymupdf'] + (['pdfplumber'] if options.pdfplumber else [])
    output = {'versions': {package: version(package) for package in packages}, 'sources': report}
    options.out.write_text(json.dumps(output, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return int(any(row.get('status') not in (None, 'visual_review_required') for row in report))


if __name__ == '__main__':
    raise SystemExit(main())
