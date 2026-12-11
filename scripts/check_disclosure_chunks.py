"""Measure fixed-length and structure-aware chunking on a frozen local manifest."""
from __future__ import annotations

import argparse
from dataclasses import asdict
from hashlib import sha256
from io import BytesIO
import json
from time import perf_counter

from case_pack import compact
from check_rag_parsing import PILOT_HOSTS, local_path
from collector import decode, fetch, plain, validate_url
from disclosure_chunks import Group, Part, chunk_id, compare_cases, fixed_chunks, fragment_length, origin_id, structure_chunks


def normalized(text):
    return ' '.join(text.split())


def html_group(root, spec):
    tree = root.getroottree()
    table, = root.xpath(spec['table'])
    rows = table.xpath('./thead/tr|./tbody/tr|./tfoot/tr|./tr')
    context = []
    for index, path in enumerate(spec['before']):
        node, = root.xpath(path)
        if node not in table.xpath('preceding-sibling::*'):
            raise ValueError('html_context_outside_table_scope')
        context.append(Part(f'{spec["id"]}:before:{index}', normalized(node.text_content()),
                            {'kind': 'html', 'xpath': tree.getpath(node)}))
    parts = []
    for index, row in enumerate(rows):
        cells = row.xpath('./th|./td')
        parts.append(Part(f'{spec["id"]}:row:{index}', ' | '.join(normalized(cell.text_content()) for cell in cells),
                          {'kind': 'html-row', 'xpath': tree.getpath(row), 'table': tree.getpath(table),
                           'cells': [tree.getpath(cell) for cell in cells]}))
    header = spec['headers']
    if not 0 <= header < len(parts):
        raise ValueError('invalid_html_header_count')
    selected = spec.get('rows', range(header, len(parts)))
    if len(set(selected)) != len(selected) or any(not header <= index < len(parts) for index in selected):
        raise ValueError('invalid_selected_html_rows')
    return Group(tuple(context + parts[:header]), tuple(parts[index] for index in selected))


def html_paragraph_group(root, spec):
    from lxml import html

    tree = root.getroottree()
    selected = {}
    for role in ('before', 'paragraphs'):
        nodes = []
        for path in spec[role]:
            node, = root.xpath(path)
            if node.tag not in {'p', 'h1', 'h2', 'h3', 'h4'}:
                raise ValueError('invalid_html_paragraph')
            nodes.append(node)
        selected[role] = nodes
    context, paragraphs = selected.values()
    nodes = context + paragraphs
    if not paragraphs or len(set(nodes)) != len(nodes) or any(node.getparent() is not paragraphs[0].getparent() for node in nodes):
        raise ValueError('html_context_outside_paragraph_scope')
    sibling_order = {node: i for i, node in enumerate(paragraphs[0].getparent())}
    if nodes != sorted(nodes, key=sibling_order.__getitem__):
        raise ValueError('invalid_html_paragraph_order')
    parts = [tuple(Part(f'{spec["id"]}:{role}:{index}', normalized(plain(html.tostring(node, encoding='unicode'))),
                        {'kind': 'html', 'xpath': tree.getpath(node)}) for index, node in enumerate(items))
             for role, items in selected.items()]
    return Group(*parts)


def html_cell_group(root, spec):
    from lxml import html

    tree = root.getroottree()
    table, = root.xpath(spec['table'])
    rows = table.xpath('./thead/tr|./tbody/tr|./tfoot/tr|./tr')
    row, column = spec['cell']
    header = spec['headerRow']
    if not 0 <= header < row < len(rows):
        raise ValueError('invalid_html_cell_header_row')
    headers = rows[header].xpath('./th|./td')
    cells = rows[row].xpath('./th|./td')
    if len(headers) != len(cells) or not 0 < column < len(cells) or any(cell.get('colspan', '1') != '1' for cell in (*cells, *headers)):
        raise ValueError('invalid_html_cell_column')
    role = normalized(headers[column].text_content())
    if compact(role) not in {'정정전', '정정후'}:
        raise ValueError('invalid_html_correction_column')

    def as_part(name, node):
        location = {'kind': 'html-cell', 'xpath': tree.getpath(node), 'table': tree.getpath(table),
                    'row': tree.getpath(node.getparent()), 'column': node.getparent().index(node)}
        value = normalized(plain(html.tostring(node, encoding='unicode'))).removesuffix(' |')
        return Part(f'{spec["id"]}:{name}', value, location)

    return Group((as_part('label', cells[0]), as_part('header', headers[column])), (as_part('cell', cells[column]),))


def html_groups(root, specs):
    for spec in specs:
        if 'paragraphs' in spec:
            yield html_paragraph_group(root, spec)
        elif 'cell' in spec:
            yield html_cell_group(root, spec)
        else:
            yield html_group(root, spec)


def pdf_text_part(key, page, blocks, indices):
    selected = [blocks[index] for index in indices]
    return Part(key, normalized(' '.join(block[4] for block in selected)),
                {'kind': 'pdf', 'page': page, 'boxes': [block[:4] for block in selected],
                 'coordinateSystem': 'cropbox-top-left-points'})


def pdf_groups(raw, specs):
    import pdfplumber
    import pymupdf

    with pymupdf.open(stream=raw, filetype='pdf') as native, pdfplumber.open(BytesIO(raw)) as tables:
        for spec in specs:
            page = spec['page']
            blocks = [b for b in native[page - 1].get_text('blocks') if b[6] == 0]
            key = spec['id']
            context = [pdf_text_part(f'{key}:before:{i}', page, blocks, block)
                       for i, block in enumerate(spec['before'])]
            if 'table' not in spec:
                body = [pdf_text_part(f'{key}:paragraph:{i}', page, blocks, block)
                        for i, block in enumerate(spec['paragraphs'])]
            else:
                table = tables.pages[page - 1].find_tables()[spec['table']]
                body = [
                    Part(f'{key}:row:{i}', ' | '.join(normalized(value or '') for value in values),
                         {'kind': 'pdf-row', 'page': page, 'table': table.bbox, 'box': row.bbox,
                          'cells': row.cells, 'coordinateSystem': 'page-top-left-points'})
                    for i, (row, values) in enumerate(zip(table.rows, table.extract(), strict=True))
                    if any(normalized(value or '') for value in values)
                ]
                header = spec['headers']
                context.extend(body[:header])
                body = body[header:]
            yield Group(tuple(context), tuple(body))


def build_source(source, *, cache=None):
    digest = source['sha256']
    if not isinstance(digest, str) or len(digest) != 64 or any(c not in '0123456789abcdef' for c in digest):
        raise ValueError('invalid_source_digest')
    validate_url(source['url'], PILOT_HOSTS)
    raw = (cache / f'{digest}.html').read_bytes() if cache is not None and source['format'] == 'html' else fetch(
        source['url'], allowed=PILOT_HOSTS)
    if sha256(raw).hexdigest() != digest:
        raise ValueError('source_digest_changed')
    if source['format'] == 'html':
        from lxml import html

        root = html.fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
        groups = list(html_groups(root, source['groups']))
    elif source['format'] == 'pdf':
        groups = list(pdf_groups(raw, source['groups']))
    else:
        raise ValueError('unsupported_chunk_source')
    ordered = [part for group in groups for part in (*group.context, *group.body)]
    parts = {part.id: part for part in ordered}
    if len(parts) != len(ordered) or any(not p.text for p in ordered):
        raise ValueError('invalid_parsed_parts')
    for part, expected in source['expected'].items():
        quotes = [expected] if isinstance(expected, str) else expected
        if any(compact(quote) not in compact(parts[part].text) for quote in quotes):
            raise ValueError(f'parsed_location_mismatch:{part}')
    for part, targets in source.get('links', {}).items():
        if part not in parts or any(target not in parts for target in targets):
            raise ValueError('missing_source_link')
    return groups, parts


def report(source, parts, chunks, method, elapsed, links=None):
    cases = compare_cases(parts, chunks, source['checks'], links)
    return {
        'count': len(chunks), 'chars': sum(fragment_length(chunk) for chunk in chunks),
        'maxChars': max(map(fragment_length, chunks), default=0), 'splitMs': round(elapsed * 1_000, 3),
        'checks': cases,
        'chunks': [
            {'id': chunk_id(source['id'], source['sha256'], method, chunk),
             'spans': [{**asdict(span), 'id': origin_id(source['id'], source['sha256'], span)} for span in chunk]}
            for chunk in chunks
        ],
        'links': links or {},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=local_path)
    parser.add_argument('--out', required=True, type=local_path)
    parser.add_argument('--size', type=int, default=512, help='Maximum normalized text characters')
    parser.add_argument('--cache', type=local_path, help='Read pinned HTML bytes from a SHA-256-named cache')
    opts = parser.parse_args()
    if opts.size < 1:
        parser.error('--size must be positive')
    sources = json.loads(opts.manifest.read_text(encoding='utf-8'))
    overlap = opts.size * 15 // 100
    results = []
    for source in sources:
        groups, parts = build_source(source, cache=opts.cache)
        start = perf_counter()
        fixed = list(fixed_chunks(list(parts.values()), opts.size, overlap))
        fixed_elapsed = perf_counter() - start
        start = perf_counter()
        structured = list(structure_chunks(groups, opts.size))
        structured_elapsed = perf_counter() - start
        results.append({'id': source['id'], 'url': source['url'], 'sha256': source['sha256'],
                        'parts': {key: {'chars': len(p.text), 'location': p.location} for key, p in parts.items()},
                        'fixed': report(source, parts, fixed, 'fixed-v1', fixed_elapsed),
                        'structured': report(source, parts, structured, 'structure-v1', structured_elapsed, source.get('links'))})
    opts.out.write_text(json.dumps({'maxChars': opts.size, 'fixedOverlapChars': overlap, 'sources': results},
                                   ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
