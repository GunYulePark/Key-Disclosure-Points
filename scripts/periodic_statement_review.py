"""Read labelled balance-sheet values with their filing section, period and reported unit."""
from calendar import monthrange
from datetime import date
import json
import re

from audited_financial_rows import field_spec
from check_asset_evidence import asset_prior_column, asset_table_passage
from collector import ROOT
from disclosure_revision_review import row_cells, words
from filing_review_fields import BALANCE_FIELDS, FISCAL_REPORTS, compact, title_key


SECTION_NAMES = {'consolidated': '2-1.연결재무상태표', 'separate': '4-1.재무상태표'}
SECTION_TREE = {'consolidated': {SECTION_NAMES['consolidated'], '2.연결재무제표'},
                'separate': {SECTION_NAMES['separate']}}
UNITS = re.compile(r'\(단위:(원|천원|백만원)\)')
AMOUNT = re.compile(r'(?:[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)|\((?:\d{1,3}(?:,\d{3})+|\d+)\))')
KOREAN_DATE = re.compile(r'(20\d{2})년\s*(\d{1,2})월\s*(\d{1,2})일')


def report_type(period):
    return 'annual' if period.endswith('-12-31') else 'half' if period.endswith('-06-30') else 'quarter'


def listing_period(title):
    match = re.search(r'\((20\d{2})\.(03|06|09|12)\)$', title_key(title))
    if match:
        year, month = map(int, match.groups())
        return date(year, month, monthrange(year, month)[1]).isoformat()


def registered_report_titles():
    dart = json.loads((ROOT / 'src/group-asset-rows.json').read_bytes())['assets']
    kind = json.loads((ROOT / 'src/group-asset-kind-rows.json').read_bytes())['editions']
    return {(authority, row['companyId'], row[key], row['publishedOn']): (
                ('[정정]' if row.get('edition') == 'amended' else '') + FISCAL_REPORTS[report_type(row['periodEnd'])], row['periodEnd'])
            for authority, key, rows in (('DART', 'receipt', dart), ('KIND', 'kindReceipt', kind)) for row in rows}


REGISTERED_PERIODIC = registered_report_titles()


def balance_context(root, signifier, section, period_end):
    headings = [p for p in root.xpath('/html/body/p') if compact(words(p)) == section]
    if len(headings) != 1:
        return None
    heading, = headings
    tables = heading.xpath('following-sibling::table[position() <= 2]')
    if len(tables) != 2:
        return None
    context, table = tables
    caption = compact(words(context))
    unit = UNITS.findall(caption)
    headers = table.xpath('./thead/tr')
    if len(unit) != 1 or len(headers) != 1 or table.getprevious() is not context:
        return None
    labels = row_cells(headers[0])
    if (len(labels) < 3 or not re.fullmatch(r'제\d+기(?:(?:[1-3]?분기|반기)?말)?', compact(labels[1])) or
            ('연결재무상태표' in caption) != (signifier == 'consolidated') or '재무상태표' not in caption):
        return None
    needle = re.escape(compact(labels[1]))
    current = re.findall(rf'{needle}(20\d{{2}}\.\d{{2}}\.\d{{2}})현재', caption)
    if len(current) != 1:
        return None
    actual = date.fromisoformat(current[0].replace('.', '-')).isoformat()
    if period_end and period_end != actual:
        return None
    return table, context, unit[0], labels, actual


def cover_rows(root, expected, fields):
    if not fields:
        return {}
    found = []
    for table in root.xpath('/html/body/table[position() <= 90]'):
        rows = table.xpath('./tbody/tr[position() <= 2]')
        if len(rows) != 2:
            continue
        first, last = map(row_cells, rows)
        if len(first) != 3 or len(last) != 2 or first[0] != '사업연도' or first[-1] != '부터' or last[-1] != '까지':
            continue
        start, end = KOREAN_DATE.fullmatch(first[1]), KOREAN_DATE.fullmatch(last[0])
        if not start or not end:
            continue
        start_on, end_on = (date(*map(int, match.groups())).isoformat() for match in (start, end))
        if start_on <= end_on and expected in (None, end_on):
            found.append(((rows[0], first, 1), (rows[1], last, 0)))
    if len(found) != 1:
        return {}
    first, last = found[0]
    result = {}
    for field, (node, cells, column) in (('periodStart', first), ('periodEnd', last)):
        if field not in fields:
            continue
        anchors = [cells[0], cells[column]] if field == 'periodStart' else list(cells)
        preceding = ' '.join(first[1]) if field == 'periodEnd' else None
        proof = field_spec(node.getroottree(), node, field, anchors, [column], [cells[column]], prefix=preceding)
        result[field] = [(node, cells, {'spec': proof})]
    return result


def consolidated_absence(root, fields, expected):
    if not fields or not expected:
        return {}
    headings = [p for p in root.xpath('/html/body/p') if compact(words(p)) == '2.연결재무제표']
    if len(headings) != 1:
        return {}
    heading, = headings
    node = heading.getnext()
    if node is None or node.tag != 'p' or words(node) != '해당사항 없습니다.':
        return {}
    excerpt = words(node)
    proof = field_spec(root.getroottree(), node, 'noConsolidated', [excerpt], quotes=[excerpt], prefix=words(heading))
    return {key: [(node, (excerpt,), {'spec': proof, 'context': '2. 연결재무제표', 'not_reported': True})] for key in fields}


def balance_rows(root, record, missing, period_end):
    expected = period_end or record.get('period_end') or listing_period(record['title'])
    results = cover_rows(root, expected, missing & {'periodStart', 'periodEnd'})
    consolidated = {key for key in missing if key.startswith(('consolidated', 'priorConsolidated')) or key == 'noncontrollingInterest'}
    results.update(consolidated_absence(root, consolidated, expected))
    for signifier, section in SECTION_NAMES.items():
        fields = {key: name for key, (name, _) in BALANCE_FIELDS.items() if signifier + key in missing}
        prior_key = 'prior' + signifier.title() + 'Assets'
        if prior_key in missing:
            fields.setdefault('Assets', '자산총계')
        if signifier == 'consolidated' and 'noncontrollingInterest' in missing:
            fields['noncontrollingInterest'] = '비지배지분'
        if not fields:
            continue
        source = balance_context(root, signifier, section, expected)
        if not source:
            continue
        table, context_node, unit, headers, actual = source
        if actual > record['published_on'] or report_type(actual) not in {
                key for key, stem in FISCAL_REPORTS.items() if title_key(record['title']).startswith(stem)}:
            continue
        tr = [(node, row_cells(node)) for node in table.xpath('./tbody/tr')]
        for field, label in fields.items():
            matches = [(node, cells) for node, cells in tr if len(cells) == len(headers) and compact(cells[0]) == label
                       and AMOUNT.fullmatch(cells[1])]
            if len(matches) != 1:
                continue
            node, cells = matches[0]
            # The same alignment used for the indexed asset rows verifies the complete table header.
            asset_table_passage(table, node, unit)
            current = cells[1]
            spec = field_spec(root.getroottree(), node, label, [label, current], [1], [current])
            spec['alternates'] = [{'anchor': [label, ' '.join(cells[1:])]}]
            preceding = node.getprevious()
            if preceding is not None and preceding.tag == 'tr':
                marker = ' '.join(row_cells(preceding))
                if 6 <= len(marker) <= 200:
                    spec['alternates'].append({'anchor': [label, current], 'prefix': marker})
            context = f'{headers[1]} ({actual}) | {label} | 단위 {unit}'
            key = field if field == 'noncontrollingInterest' else signifier + field
            if key in missing:
                results.setdefault(key, []).append((node, cells, {'spec': spec, 'context': context}))
            if field == 'Assets' and prior_key in missing:
                prior = asset_prior_column(table, node, context_node, actual)
                if prior and prior['periodEnd'] == (record.get('prior_period') or f'{int(actual[:4])-1}-12-31'):
                    before = prior['display']
                    link = field_spec(root.getroottree(), node, label, [label, before], [2], [before])
                    context = f"{prior['header']} ({prior['periodEnd']}) | {label} | 단위 {unit}"
                    results.setdefault(prior_key, []).append((node, cells, {'spec': link, 'context': context}))
    return results
