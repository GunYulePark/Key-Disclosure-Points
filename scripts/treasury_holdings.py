"""Extract dated treasury share totals and corroborate own-share EB notes."""
import re
from datetime import date

from collector import CollectionError, decode, digest, plain
from dart_sections import nodes, viewer_url

TABLE = re.compile(r'<table\b[^>]*>.*?</table\s*>', re.I | re.S)
ROW = re.compile(r'<tr\b[^>]*>(.*?)</tr\s*>', re.I | re.S)
CELL = re.compile(r'<t[dh]\b[^>]*>(.*?)</t[dh]\s*>', re.I | re.S)
DATE = r'(\d{4})\s*(?:년|[.-])\s*(\d{1,2})\s*(?:월|[.-])\s*(\d{1,2})\s*일?'
DASHES = ('-', '–', '—')
OWN_EB = r'자기주식\s*(?:총\s*)?([\d,]+)\s*주를?\s*교환\s*대상'
EB_COUNT = r'교환대상(?:,\s*교환사채)?\s*\|\s*\n[^\n]*자기주식[^\n]*\n주식수(?:,\s*교환사채)?\s*\|\s*\n\s*([\d,]+)(?:주(?:\(\*\d+\))?)?\s*\|'
STOCK_EB_END = r'권리행사\s*가능기간(?:은[\s\S]{0,50}?부터\s*|\s*종료일\s*\(?\s*)' + DATE
NOTE_EB_END = (r'(?:교환권\s*행사\s*종료일\s*\|\s*|교환청구기간[^\n]{0,120}?종료일\s*:\s*'
               r'|교환청구기간\s*\|\s*시작일\s*\|[^\n]*\n[^\n]*\n종료일\s*\|\s*)') + DATE


def compact(text):
    return re.sub(r'\s+', '', text)


def table_rows(raw):
    return [[' '.join(plain(cell).split()) for cell in CELL.findall(row)] for row in ROW.findall(raw)]


def share_count(text):
    if text in DASHES:
        return 0
    if re.fullmatch(r'\d+|\d{1,3}(?:,\d{3})+', text):
        return int(text.replace(',', ''))
    raise ValueError('unrecognized_share_count')


def dates(pattern, text):
    return sorted({date(*(int(part) for part in match)).isoformat() for match in re.findall(pattern, text)})


def movement_classes(rows):
    header = next((row for row in rows if '기말수량' in row), None)
    if not header or header[-2:] != ['기말수량', '비고']:
        return None
    index = next((i for i, row in enumerate(rows) if row and compact(row[0]) == '총계(a+b+c)'), None)
    if index is None:
        return None
    result = {}
    for row in [rows[index][1:], *rows[index + 1:]]:
        if len(row) != 7 or not re.fullmatch(r'\S+주', row[0]):
            break
        if row[0] in result:
            return None
        result[row[0]] = share_count(row[-2])
    return {share_class: count for share_class, count in result.items() if count} if result else None


def stock_count(document, period_end):
    date_rows = []
    shares_unit = False
    matching = []
    movements = []
    for table in TABLE.findall(document):
        rows = table_rows(table)
        labels = {compact(row[0]): row for row in rows if row}
        for row in rows:
            text = ' '.join(row)
            if '기준일' in text:
                date_rows = dates(DATE, text)
                shares_unit = bool(re.search(r'단위\s*:\s*주(?:\s|[,%) ]|$)', text))
        if date_rows != [period_end.isoformat()] or not shares_unit:
            continue
        own_rows = [row for row in rows if row and re.fullmatch(r'(?:Ⅴ\.|V\.)?자기주식수', compact(row[0]))]
        try:
            if not own_rows:
                movement = movement_classes(rows)
                if movement is not None:
                    movements.append(movement)
                continue
            own, = own_rows
            headers, = [row[:-1] for row in rows if row and compact(row[-1]) == '합계']
            issued, = [row for key, row in labels.items() if re.match(r'^(?:Ⅳ\.|IV\.)?발행주식의총수', key)]
            circulating, = [row for key, row in labels.items() if re.match(r'^(?:Ⅵ\.|VI\.)?유통주식수', key)]
            if len({len(own), len(issued), len(circulating)}) != 1:
                continue
            shares = share_count(own[-2])
            classes = [share_count(value) for value in own[1:-2]]
            if sum(classes) != shares or share_count(issued[-2]) - share_count(circulating[-2]) != shares:
                return None, None, 'stock_table_conflict'
            class_counts = {label: count for label, count in zip(headers, classes, strict=True) if count}
            matching.append((shares, class_counts))
        except ValueError:
            continue
    if len(matching) != 1:
        return None, None, 'dated_stock_total_unavailable'
    shares, class_counts = matching[0]
    movement = movements[0] if len(movements) == 1 else None
    mismatch = {'totalClasses': class_counts, 'movementClasses': movement} if movement is not None and movement != class_counts else None
    return shares, mismatch, None


def section(tree, title, receipt, request):
    candidates = {
        viewer_url(node)
        for node in tree
        if node['rcpNo'] == receipt and re.fullmatch(title, compact(node['text']))
    }
    if len(candidates) != 1:
        return '', None
    url = candidates.pop()
    try:
        raw = request(url)
    except CollectionError:
        return '', {'url': url}
    html = decode(raw)
    first_line = plain(html).splitlines()[:1]
    if not first_line or not re.fullmatch(title, compact(first_line[0])):
        return '', {'url': url}
    return html, {'url': url, 'sha256': digest(raw)}


def review_holdings(raw, receipt, period_end, request):
    tree = nodes(decode(raw))
    stock, stock_source = section(tree, r'\d+\.\s*주식의총수(?:등)?', receipt, request)
    if not stock:
        return {'status': 'unknown', 'reason': 'stock_section_unavailable', 'shares': None,
                'stockSource': stock_source, 'noteSource': None, 'eb': None, 'classMismatch': None}
    shares, mismatch, issue = stock_count(stock, period_end)
    if issue:
        return {'status': 'conflict' if issue == 'stock_table_conflict' else 'unknown',
                'reason': issue, 'shares': None, 'stockSource': stock_source, 'noteSource': None,
                'eb': None, 'classMismatch': None}

    stock_text = plain(stock)
    notes, note_source = section(tree, r'\d+\.\s*재무제표주석', receipt, request)
    # A compact HTML response may place adjacent table cells on one line.
    note_text = plain(re.sub(r'</t[dh]\s*>', r'\g<0>\n', notes, flags=re.I))
    stock_quantities = sorted({share_count(value) for value in re.findall(OWN_EB, stock_text)})
    own_note = bool(re.search(r'자기주식\s*(?:\)|으로\s*계상)|자기주식\s*교환대상', note_text))
    has_eb = bool(stock_quantities or (own_note and '교환사채' in note_text)
                  or ('교환사채' in stock_text and '예탁' in stock_text))
    eb = None
    if has_eb:
        note_quantities = sorted({share_count(value) for value in re.findall(EB_COUNT, note_text)}) if own_note else []
        stock_ends = dates(STOCK_EB_END, stock_text)
        note_ends = dates(NOTE_EB_END, note_text)
        eb = {'stockTargetShares': stock_quantities, 'noteTargetShares': note_quantities,
              'stockExerciseEnds': stock_ends, 'noteExerciseEnds': note_ends}

    result = {'shares': shares, 'stockSource': stock_source, 'noteSource': note_source, 'eb': eb,
              'classMismatch': mismatch}
    if not notes:
        return {**result, 'status': 'unknown', 'reason': 'financial_notes_unavailable'}
    if eb:
        totals = set(stock_quantities + note_quantities)
        # An old issue amount smaller than total treasury holdings may represent
        # only a portion of the holding. A larger amount requires a residual check.
        if len(totals) > 1 or any(value > shares for value in totals):
            return {**result, 'status': 'conflict', 'reason': 'eb_quantity_conflict'}
        if stock_ends and note_ends and len(set(stock_ends + note_ends)) > 1:
            return {**result, 'status': 'conflict', 'reason': 'eb_end_date_conflict'}
        if not stock_quantities or not stock_ends or not note_ends or not shares:
            return {**result, 'status': 'unknown', 'reason': 'eb_residual_unverified'}
    if mismatch:
        return {**result, 'status': 'conflict', 'reason': 'stock_movement_conflict'}
    if shares > 0:
        return {**result, 'status': 'held', 'reason': 'dated_stock_total'}
    if re.search(r'(?m)^[가-힣]\.\s*자기주식(?:\s+보유\s*현황)?\s*\n해당\s*사항\s*없', stock_text):
        return {**result, 'status': 'none', 'reason': 'dated_zero_with_explicit_note'}
    return {**result, 'status': 'unknown', 'reason': 'zero_without_explicit_note'}
