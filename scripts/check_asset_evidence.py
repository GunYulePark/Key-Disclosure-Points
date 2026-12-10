"""Verify asset evidence from fixed DART sections and write only the checked cells."""
from __future__ import annotations

import argparse
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from hashlib import sha256
import json
from urllib.parse import parse_qs, urlsplit

from case_followup import asset_rows, reported_threshold
from case_pack import compact
from check_rag_parsing import local_path
from collector import COMPANIES, decode, fetch


SECTION_SCOPE = {
    ('balance_sheet', '4-1.재무상태표'): 'separate',
    ('balance_sheet', '2-1.연결재무상태표'): 'consolidated',
    ('summary', '나.요약재무정보'): 'separate',
    ('summary', '가.요약연결재무정보'): 'consolidated',
}


def text(node):
    return ' '.join(node.text_content().split())


def node_at(root, path):
    found = root.xpath(path)
    if len(found) != 1:
        raise ValueError('ambiguous_asset_location')
    return found[0]


def verify_source(source, raw):
    from lxml import html

    if sha256(raw).hexdigest() != source['sha256']:
        raise ValueError('asset_source_version_changed')
    receipt = parse_qs(urlsplit(source['url']).query)['rcpNo'][0]
    root = html.fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
    section = node_at(root, source['sectionPath'])
    context = node_at(root, source['contextPath'])
    table = node_at(root, source['tablePath'])
    preceding = table.xpath('preceding-sibling::*')
    if compact(text(section)) != compact(source['section']) or section not in context.xpath('preceding-sibling::*'):
        raise ValueError('asset_section_mismatch')
    if SECTION_SCOPE.get((source['statement'], compact(text(section)))) != source['scope']:
        raise ValueError('asset_scope_mismatch')
    if not preceding or context is not preceding[-1] or compact(f"(단위 : {source['unit']})") not in compact(text(context)):
        raise ValueError('asset_unit_mismatch')
    table_cells = table.xpath('./thead/tr/th|./thead/tr/td')
    rows = asset_rows(raw)
    tree = root.getroottree()
    results = []
    for check in source['checks']:
        selected = node_at(root, check['path'])
        index = check['cell']
        header = table_cells[index]
        row = selected.getparent()
        if row.getparent().getparent() is not table or row.xpath('./th|./td')[index] is not selected:
            raise ValueError('asset_cell_mismatch')
        if compact(text(row.xpath('./th|./td')[0])) != '자산총계' or compact(text(header)) != compact(check['header']):
            raise ValueError('asset_header_mismatch')
        display = text(selected)
        legacy = [cell['display'] for item in rows if item['table_index'] == source['tableIndex']
                  and item['row_index'] == check['row']
                  for cell in item['values'] if cell['cell_index'] == index]
        if display != check['display'] or legacy != [display]:
            raise ValueError('asset_value_mismatch')
        period = date.fromisoformat(check['periodEnd'])
        period_source = check.get('periodSource')
        if not period_source and compact(f'{text(header)} {period:%Y.%m.%d} 현재') not in compact(text(context)):
            raise ValueError('asset_period_mismatch')
        decimal = str(Decimal(display.replace(',', '')))
        arithmetic = reported_threshold(decimal, source['unit'])
        results.append({'id': check['id'], 'companyId': source['companyId'], 'companyName': COMPANIES[source['companyId']][0],
                        'scope': source['scope'], 'statement': source['statement'], 'periodEnd': period.isoformat(),
                        'periodSource': period_source, 'receipt': receipt, 'sha256': source['sha256'], 'url': source['url'],
                        'section': text(section), 'header': text(header), 'unit': source['unit'], 'display': display,
                        'decimal': decimal, 'scaledWon': arithmetic['display_scaled_won'], 'cellPath': check['path'],
                        'rowPath': tree.getpath(row), 'tablePath': source['tablePath'], 'headerPath': tree.getpath(header),
                        'sectionPath': source['sectionPath'], 'contextPath': source['contextPath']})
    return results


def verify_period_links(facts):
    by_id = {row['id']: row for row in facts}
    if len(facts) != len(by_id):
        raise ValueError('duplicate_asset_id')
    for fact in facts:
        if not fact['periodSource']:
            continue
        other = by_id[fact['periodSource']]
        keys = ('companyId', 'scope', 'receipt', 'periodEnd')
        if other['unit'] != '원' or other['periodSource'] or any(fact[key] != other[key] for key in keys):
            raise ValueError('asset_period_link_mismatch')
        if compact(fact['header']) != compact(other['header']).removesuffix('말') or fact['unit'] != '백만원':
            raise ValueError('asset_summary_header_mismatch')
        rounded_won = Decimal(other['scaledWon']).quantize(Decimal('1E+6'), rounding=ROUND_HALF_UP)
        if Decimal(fact['scaledWon']) != rounded_won:
            raise ValueError('asset_summary_rounding_mismatch')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=local_path)
    parser.add_argument('--out', required=True, type=local_path)
    args = parser.parse_args()
    sources = json.loads(args.manifest.read_text(encoding='utf-8'))
    facts = [fact for source in sources for fact in verify_source(source, fetch(source['url']))]
    verify_period_links(facts)
    args.out.write_text(json.dumps({'facts': facts}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(facts)} verified cells from {len(sources)} DART sections')


if __name__ == '__main__':
    main()
