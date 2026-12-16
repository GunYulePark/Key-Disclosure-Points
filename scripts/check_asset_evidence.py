"""Verify asset evidence from fixed official filing sections and write their checked cells."""
from __future__ import annotations

import argparse
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from hashlib import sha256
import json
import re
from urllib.parse import parse_qs, urlsplit

from case_followup import asset_rows, reported_threshold
from case_pack import compact
from check_rag_parsing import local_path
from collector import COMPANIES, decode, fetch, validate_url


SECTION_SCOPE = {
    ('balance_sheet', '4-1.재무상태표'): 'separate',
    ('balance_sheet', '2-1.연결재무상태표'): 'consolidated',
    ('summary', '나.요약재무정보'): 'separate',
    ('summary', '가.요약연결재무정보'): 'consolidated',
}
ASSET_HOSTS = {'dart.fss.or.kr', 'kind.krx.co.kr'}


def text(node):
    return ' '.join(node.text_content().split())


def node_at(root, path):
    found = root.xpath(path)
    if len(found) != 1:
        raise ValueError('ambiguous_asset_location')
    return found[0]


def asset_table_passage(table, row, unit):
    headers = [text(cell) for cell in table.xpath("./thead/tr/th|./thead/tr/td")]
    values = [text(cell) for cell in row.xpath("./th|./td")]
    if len(headers) != len(values) or len(values) < 2 or any(not heading for heading in headers[1:]):
        raise ValueError("asset_retrieval_columns_unverified")
    return "\n".join((f"(단위 : {unit})", " | ".join(headers), " | ".join(values)))


def asset_prior_column(table, row, context, current_period):
    headers = [text(cell) for cell in table.xpath("./thead/tr/th|./thead/tr/td")]
    values = [text(cell) for cell in row.xpath("./th|./td")]
    if len(headers) != len(values) or len(values) < 3:
        return None
    prior = headers[2]
    if not re.fullmatch(r"제\s*\d+\s*기(?:\s*말)?", prior) or not re.fullmatch(r"(?:\d{1,3}(?:,\d{3})+|\d+)", values[2]):
        return None
    dates = re.findall(rf"(?<!\w){re.escape(prior)}\s+(20\d{{2}}\.\d{{2}}\.\d{{2}})\s*현재", text(context))
    if len(dates) != 1:
        return None
    period_end = date.fromisoformat(dates[0].replace(".", "-")).isoformat()
    if period_end >= current_period:
        return None
    return {"header": prior, "periodEnd": period_end, "display": values[2]}


def source_receipt(url):
    validate_url(url, ASSET_HOSTS)
    location = urlsplit(url)
    if location.hostname == 'kind.krx.co.kr':
        match = re.fullmatch(r'/external/(\d{4})/(\d{2})/(\d{2})/(\d{6})/\d{14}/1101[123]\.htm', location.path)
        if not location.query and match:
            return ''.join(match.groups())
    else:
        ids = parse_qs(location.query).get('rcpNo', [])
        if location.path == '/report/viewer.do' and len(ids) == 1 and re.fullmatch(r'\d{14}', ids[0]):
            return ids[0]
    raise ValueError('invalid_asset_receipt')


def verify_source(source, raw):
    from lxml import html

    if sha256(raw).hexdigest() != source['sha256']:
        raise ValueError('asset_source_version_changed')
    receipt = source_receipt(source['url'])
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
    location = urlsplit(source['url'])
    kind = location.hostname == 'kind.krx.co.kr'
    if kind and (section.xpath('preceding-sibling::h3[@id][1]/@id') != [location.fragment] or
                 table.xpath('preceding-sibling::h3[@id][1]/@id') != [location.fragment]):
        raise ValueError('kind_asset_section_anchor_mismatch')
    rows = asset_rows(html.tostring(table, encoding='utf-8') if kind else raw)
    legacy_index = 0 if kind else source['tableIndex']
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
        legacy = [cell['display'] for item in rows if item['table_index'] == legacy_index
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
    parser.add_argument('--cache', type=local_path, help='Read pinned HTML bytes from a SHA-256-named cache')
    args = parser.parse_args()
    sources = json.loads(args.manifest.read_text(encoding='utf-8'))
    facts = []
    for source in sources:
        digest = source['sha256']
        if not re.fullmatch(r'[0-9a-f]{64}', digest):
            raise ValueError('invalid_asset_source_digest')
        source_receipt(source['url'])
        raw = (args.cache / f'{digest}.html').read_bytes() if args.cache else fetch(source['url'], allowed=ASSET_HOSTS)
        facts.extend(verify_source(source, raw))
    verify_period_links(facts)
    args.out.write_text(json.dumps({'facts': facts}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(facts)} verified cells from {len(sources)} official filing sections')


if __name__ == '__main__':
    main()
