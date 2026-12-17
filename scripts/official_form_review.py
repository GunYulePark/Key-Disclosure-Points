"""Read an indexed FSS form heading from the verified official attachment."""
from __future__ import annotations

from hashlib import sha256
from itertools import groupby
import json
import re
from urllib.parse import parse_qs, urlsplit

from check_form_revisions import (MANIFEST, clause_lines, document_lines, form_notice_url, official_notice,
                                  parse_archived_notice, pdf_page_geometry)
from collector import fetch
from evidence_cloud import reader_rows


FORM_ID = re.compile(r'fss-form:(general-[0-9]{1,8})')
FORM_ARTICLE = re.compile(r'[0-9]{1,2}(?:-[0-9]{1,2}){1,2}')
SPECS = {version['notice']: version for version in json.loads(MANIFEST.read_bytes())['versions']}
TREASURY_FOCUS = 'treasury-unexchanged-row'
TREASURY_GUIDANCE = re.compile(
    r'2026\.3\.6\.상법개정이전에자기주식을교환대상으로하는교환사채를발행하고'
    r'작성기준일까지교환청구되지않은자기주식이있는경우보유현황에포함하되'
    r'별도의행으로기재하고.{0,12}권리행사가능기간을추가기재한다')


def matches_treasury_guidance(text):
    return TREASURY_GUIDANCE.search(''.join(text.split())) is not None


def treasury_guidance_lines(body):
    candidates = []
    for start in range(len(body)):
        for count in range(1, min(7, len(body) - start + 1)):
            lines = body[start:start + count]
            if matches_treasury_guidance(''.join(text for _, _, text in lines)):
                candidates.append(lines)
                break
    if candidates:
        shortest = min(map(len, candidates))
        selected = [lines for lines in candidates if len(lines) == shortest]
        if len(selected) == 1:
            return selected[0]
    return []


def indexed_form_edition(client, batch_id, task):
    filters = {'version_id': 'eq.' + task['version']} if task.get('version') else {}
    rows = reader_rows(client, 'kdp_rag_versions',
                       'version_id,published_on,effective_on,source_url,source_sha256,details',
                       batch_id='eq.' + batch_id, kind='eq.regulation', series='eq.fss-form',
                       available_on='lte.' + task['as_of'], effective_on='lte.' + task['as_of'],
                       order='effective_on.desc,available_on.desc,version_id.desc', limit='1', **filters)
    return rows[0] if len(rows) == 1 else None


def request_form(url):
    host = urlsplit(url).hostname
    limit = 24 * 1024 * 1024 if host == 'www.fss.or.kr' else 2 * 1024 * 1024
    return fetch(url, limit, allowed={'dart.fss.or.kr', 'www.fss.or.kr'}, exact_url=True)


def page_tables(page, boxes):
    """Expose table cells only when the grid can be read without changing merged headings."""
    top, bottom = min(box[1] for box in boxes), max(box[3] for box in boxes)
    found = []
    for table in page.find_tables().tables:
        left, start, right, end = table.bbox
        if table.row_count < 2 or table.col_count < 2 or start < top or end > bottom + 24:
            continue
        # Coordinates are shared across cells, including those merged under a heading.
        x = sorted({round(edge, 2) for cell in table.cells for edge in (cell[0], cell[2])})
        y = sorted({round(edge, 2) for cell in table.cells for edge in (cell[1], cell[3])})
        if len(x) != table.col_count + 1 or len(y) != table.row_count + 1:
            continue
        grid, covered = [], set()
        for row_index, (row, texts) in enumerate(zip(table.rows, table.extract(), strict=True)):
            cells = []
            for col_index, (cell, text) in enumerate(zip(row.cells, texts, strict=True)):
                if cell is None:
                    if (row_index, col_index) not in covered:
                        cells.append({'text': '', 'rows': 1, 'cols': 1})
                    continue
                before, above, after, below = (round(edge, 2) for edge in cell)
                first_col, first_row, next_col, next_row = x.index(before), y.index(above), x.index(after), y.index(below)
                if (first_row, first_col) != (row_index, col_index) or (row_index, col_index) in covered:
                    break
                cells.append({'text': text or '', 'rows': next_row - row_index, 'cols': next_col - col_index})
                covered.update((r, c) for r in range(row_index, next_row) for c in range(col_index, next_col))
            else:
                grid.append(cells)
                continue
            break
        if len(grid) == table.row_count:
            found.append(((left, start, right, end), grid))
    return found


def page_evidence(raw, url, article_lines):
    import pymupdf

    rows = []
    with pymupdf.open(stream=raw, filetype='pdf') as doc:
        for page, lines in groupby(article_lines, key=lambda line: line[0]):
            pdf_page = doc[page - 1]
            dimensions, positions = pdf_page_geometry(pdf_page, len(doc))
            lines = list(lines)
            if any(not positions.get(number) for _, number, _ in lines):
                raise ValueError('form_clause_geometry_unverified')
            boxes = list(dict.fromkeys(tuple(box) for _, number, _ in lines for box in positions[number]))
            tables = page_tables(pdf_page, boxes)
            table_boxes = [bbox for bbox, _ in tables]
            prose = [text for _, number, text in lines if not any(
                left <= (box[0] + box[2]) / 2 <= right and top <= (box[1] + box[3]) / 2 <= bottom
                for left, top, right, bottom in table_boxes for box in positions[number])]
            rows.append({'url': url + '#page=' + str(page), 'page': page,
                         'excerpt': '\n'.join(prose), 'tables': [grid for _, grid in tables],
                         'coordinates': {**dimensions, 'boxes': [*boxes, *table_boxes]}})
    return rows


def verify_form_clause(edition, article, passage, request, focus=None):
    identifier = FORM_ID.fullmatch(edition['version_id'])
    spec = SPECS.get(identifier[1]) if identifier else None
    if not spec or (edition['published_on'], edition['effective_on']) != (spec['publishedOn'], spec['effectiveOn']):
        raise ValueError('form_edition_unverified')
    identifier = spec['notice']
    details = edition['details']
    heading = details.get('headings', {}).get(article)
    passage_id = passage['passage_id']
    file_url = edition['source_url']
    digest = edition['source_sha256']
    if (not heading or passage.get('source_sha256') != digest or
            passage['source_url'] != file_url + '#page=' + str(passage['location']['page']) or
            not passage_id.startswith(edition['version_id'] + ':')):
        raise ValueError('form_clause_location_unverified')
    if not focus and (passage_id != edition['version_id'] + ':heading:' + article or
            (passage['location'].get('page'), passage['location'].get('line')) != (heading['page'], heading['line'])):
        raise ValueError('form_clause_location_unverified')

    notice_url = form_notice_url(identifier)
    expected_hashes = {attachment['sha256'] for attachment in spec['attachments'] if attachment['number'] == 4}
    if details.get('notice_url') != notice_url or expected_hashes != {digest}:
        raise ValueError('form_edition_unverified')
    notice_row = parse_archived_notice(identifier, request(notice_url))
    notice = official_notice(notice_row)
    attachments = {item['url'] for item in notice_row['attachments']
                   if parse_qs(urlsplit(item['url']).query).get('fileSn') == ['4']}
    if (not notice or (notice['publishedOn'], notice['effectiveOn']) !=
            (edition['published_on'], edition['effective_on']) or attachments != {file_url}):
        raise ValueError('form_notice_or_attachment_changed')
    raw = request(file_url)
    if not raw.startswith(b'%PDF-') or sha256(raw).hexdigest() != digest:
        raise ValueError('form_attachment_unverified')

    lines = document_lines(raw)
    title, body = clause_lines(raw, {article}, lines=lines)[article]
    if (title, *body[0][:2]) != (heading['title'], heading['page'], heading['line']):
        raise ValueError('form_clause_location_unverified')
    if focus:
        body = treasury_guidance_lines(body)
        if not body:
            return None
    if body[-1][0] - body[0][0] >= 8 or sum(len(text) for _, _, text in body) > 18_000:
        raise ValueError('form_clause_preview_limit')
    return {'authority': '금융감독원', 'title': f'기업공시서식 작성기준 제{article}조 · {title}',
            'number': identifier.removeprefix('general-'), 'published_on': edition['published_on'],
            'effective_on': edition['effective_on'], 'sha256': digest, 'notice_url': notice_url,
            'url': file_url, 'passage_id': passage_id, 'rows': page_evidence(raw, file_url, body), 'unverified_rows': 0}
