"""Compare treasury evidence in pinned DART correction and body sections."""
from __future__ import annotations

import argparse
from datetime import date
from hashlib import sha256
import json
import re
from urllib.parse import parse_qs, urlsplit

from check_rag_parsing import local_path
from collector import CollectionError, decode, fetch
from treasury_holdings import DATE, STOCK_EB_END, compact, dates, movement_classes, share_count
from verify_disclosure_citations import cells_from, receipt_number


AFTER = re.compile(r'\(주\d+\)\s*정정\s*후')
STOCK_SECTION = re.compile(r'\d+\.주식의총수(?:등)?')
NEXT_SUBSECTION = re.compile(r'^\s*[가-힣]\.\s+')
OWN_BOND = re.compile(r'제\s*(\d+)\s*회[^\n「」]{0,55}?교환\s*사채')
MISSING = {'state': 'unconfirmed'}


def unique(items):
    items = list(items)
    return items[0] if len(items) == 1 else None


def direct_rows(table):
    return table.xpath('./thead/tr|./tbody/tr|./tr')


def read_source(spec, receipt, *, refresh):
    from lxml import html

    url = spec['url']
    if receipt_number(url) != receipt:
        raise ValueError('different_receipt')
    query = parse_qs(urlsplit(url).query)
    document, = query.get('dcmNo', [])
    section, = query.get('eleId', [])
    if not document.isdigit() or not section.isdigit() or int(section) < 1:
        raise ValueError('invalid_dart_section')
    path = local_path(spec['file'])
    raw = fetch(url, allowed={'dart.fss.or.kr'}) if refresh else path.read_bytes()
    digest = sha256(raw).hexdigest()
    if digest != spec['sha256']:
        raise ValueError('source_sha256_mismatch')
    root = html.fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
    return query, root, {'url': url, 'sha256': digest, 'mode': 'DART' if refresh else 'verified-cache'}


def correction_blocks(root, published_on):
    body = root.find('body')
    if body is None:
        return []
    blocks = [node for node in body if node.tag in {'p', 'table'}]
    first = next((node for node in blocks if compact(node.text_content())), None)
    if first is None or not compact(first.text_content()).startswith('정정신고'):
        return []
    header = first.getnext()
    if header is None or dates(DATE, header.text_content()) != [published_on.isoformat()]:
        return []
    marker = unique(index for index, node in enumerate(blocks)
                    if node.tag == 'p' and AFTER.search(node.text_content()))
    return blocks[marker + 1:] if marker is not None else []


def body_blocks(root):
    body = root.find('body')
    if body is None:
        return []
    blocks = [node for node in body if node.tag in {'p', 'table'} and compact(node.text_content())]
    if not blocks or not STOCK_SECTION.fullmatch(compact(blocks[0].text_content())):
        return []
    return blocks


def dated_table(blocks, period_end, headers):
    matches = []
    for previous, node in zip(blocks, blocks[1:]):
        if previous.tag != 'table' or node.tag != 'table':
            continue
        context = previous.text_content()
        if ('기준일' not in context or dates(DATE, context) != [period_end.isoformat()] or
                not re.search(r'단위\s*:\s*주(?:\s|[,%) ]|$)', context)):
            continue
        if any(headers <= set(map(compact, cells_from(row))) for row in direct_rows(node)):
            matches.append(node)
    return unique(matches)


def origin(node, text, source):
    return {**source, 'xpath': node.getroottree().getpath(node), 'original': text}


def movement_totals(table, source):
    rows = direct_rows(table)
    cells = list(map(cells_from, rows))
    quantities = movement_classes(cells)
    if not quantities:
        return []
    first = next(i for i, row in enumerate(cells) if row and compact(row[0]) == '총계(a+b+c)')
    result = []
    for index, row in enumerate(cells[first:], start=first):
        values = row[1:] if index == first else row
        if len(values) != 7 or not re.fullmatch(r'\S+주', values[0]):
            break
        name = values[0]
        if name in quantities and share_count(values[-2]) == quantities[name]:
            result.append({'class': name, 'shares': quantities[name], **origin(rows[index], cells[index], source)})
    return result


def holding_totals(table, source):
    rows = direct_rows(table)
    cells = list(map(cells_from, rows))
    first = unique(index for index, row in enumerate(cells) if row and compact(row[0]) == '총계')
    if first is None:
        return []
    result = []
    for index, row in enumerate(cells[first:], start=first):
        values = row[1:] if index == first else row
        if len(values) < 2 or not re.fullmatch(r'\S+주', values[0]):
            break
        shares = share_count(values[1])
        if shares:
            result.append({'class': values[0], 'shares': shares, **origin(rows[index], row, source)})
    return result if len({row['class'] for row in result}) == len(result) else []


def exercise_deadline(blocks, table, source, *, require_bond):
    locators = []
    for node in blocks[blocks.index(table) + 1:]:
        if node.tag == 'table' or NEXT_SUBSECTION.match(node.text_content()):
            break
        text = ' '.join(node.text_content().split())
        matches = dates(STOCK_EB_END, text)
        bonds = set(OWN_BOND.findall(text))
        if len(matches) == 1 and len(bonds) <= 1 and (bonds or not require_bond):
            locators.append({'value': matches[0], 'bond': next(iter(bonds), None), **origin(node, text, source)})
    return unique(locators)


def plans_covering_period(blocks, period_end):
    for previous, table in zip(blocks, blocks[1:]):
        context = previous.text_content()
        if (table.tag != 'table' or previous.tag != 'table' or '대상기간' not in context or
                not any({'주식종류', '수량', '결정사유'} <= set(map(compact, cells_from(row))) for row in direct_rows(table))):
            continue
        bounds = dates(DATE, context)
        if len(bounds) == 2 and bounds[0] <= period_end.isoformat() <= bounds[1]:
            yield table


def compare_field(correction, body, value):
    if not correction or not body:
        return {'state': 'unconfirmed', 'correction': correction, 'body': body}
    return {'state': 'match' if value(correction) == value(body) else 'conflict', 'correction': correction, 'body': body}


def compare_share_class(corrected, holdings, period_end, correction_source, body_source):
    movement = dated_table(corrected, period_end, {'취득방법', '주식의종류', '기말수량'})
    if movement is None or holdings is None:
        return {**MISSING, 'reason': 'dated_movement_or_holdings_table_unconfirmed'}
    movement_rows = movement_totals(movement, correction_source)
    holdings_rows = holding_totals(holdings, body_source)
    if sum(row['shares'] for row in movement_rows) != sum(row['shares'] for row in holdings_rows):
        return {**MISSING, 'reason': 'different_share_totals', 'correction': movement_rows, 'body': holdings_rows}
    return compare_field(movement_rows, holdings_rows, lambda rows: {row['class']: row['shares'] for row in rows})


def compare_exchange_end(corrected, filed, holdings, period_end, correction_source, body_source):
    corrected_holdings = dated_table(corrected, period_end, {'주식종류', '보유수량'})
    if corrected_holdings is None or holdings is None:
        return {**MISSING, 'reason': 'dated_holdings_table_unconfirmed'}
    plan = unique(plans_covering_period(filed, period_end))
    marked = exercise_deadline(corrected, corrected_holdings, correction_source, require_bond=True)
    anchor = exercise_deadline(filed, holdings, body_source, require_bond=True)
    planned = exercise_deadline(filed, plan, body_source, require_bond=False) if plan is not None else None
    if not (marked and anchor and planned and marked['bond'] == anchor['bond'] and
            planned['bond'] in {None, anchor['bond']} and marked['value'] == anchor['value']):
        return {**MISSING, 'reason': 'matching_exchange_notes_unconfirmed'}
    return compare_field(marked, planned, lambda evidence: evidence['value'])


def compare_sections(correction, body, period_end, published_on, correction_source, body_source):
    corrected = correction_blocks(correction, published_on)
    filed = body_blocks(body)
    if not corrected or not filed:
        reason = 'correction_after_scope_unconfirmed' if not corrected else 'body_stock_scope_unconfirmed'
        return {field: {**MISSING, 'reason': reason} for field in ('shareClass', 'exchangeEnd')}
    holdings = dated_table(filed, period_end, {'주식종류', '보유수량'})
    return {'shareClass': compare_share_class(corrected, holdings, period_end, correction_source, body_source),
            'exchangeEnd': compare_exchange_end(corrected, filed, holdings, period_end, correction_source, body_source)}


def check_case(spec, *, refresh):
    receipt = spec['receipt']
    published_on = date.fromisoformat(f'{receipt[:4]}-{receipt[4:6]}-{receipt[6:8]}')
    period_end = date.fromisoformat(spec['periodEnd'])
    if period_end > published_on:
        raise ValueError('period_after_publication')
    correction_ref, correction, correction_source = read_source(spec['correction'], receipt, refresh=refresh)
    body_ref, body, body_source = read_source(spec['body'], receipt, refresh=refresh)
    if correction_ref['dcmNo'] != body_ref['dcmNo'] or correction_ref['eleId'] == body_ref['eleId']:
        raise ValueError('section_pair_mismatch')
    return compare_sections(correction, body, period_end, published_on, correction_source, body_source)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=local_path, help='Ignored JSON array of pinned section pairs')
    parser.add_argument('--refresh', action='store_true', help='Re-fetch and verify recorded SHA-256 values')
    args = parser.parse_args()
    try:
        import lxml.html
    except ModuleNotFoundError:
        parser.error('run with the RAG parsing environment that has lxml installed')
    report = []
    for spec in json.loads(args.manifest.read_text(encoding='utf-8')):
        summary = {key: spec[key] for key in ('receipt', 'periodEnd')}
        try:
            result = check_case(spec, refresh=args.refresh)
        except (OSError, ValueError, CollectionError) as error:
            result = {'shareClass': MISSING, 'exchangeEnd': MISSING, 'error': str(error)}
        report.append({**summary, **result})
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
