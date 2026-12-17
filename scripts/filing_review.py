"""Resolve authenticated central evidence first, then verify missing items on public originals."""
from __future__ import annotations

from datetime import datetime
import json
import re
from threading import BoundedSemaphore
from time import perf_counter
from urllib.parse import parse_qs, urlsplit

from central_rag import COMPANIES, KEY, KIND_CLOCK, RECEIPT, SHA, XPATH, active_batch, iso_date, official_link
from central_sync import SyncError
from collector import CollectionError, KST, ROOT
from evidence_cloud import reader_rows
from filing_review_fields import (FINANCIAL_FAMILIES, FINANCIAL_FIELDS, FISCAL_REPORTS, LATER_THRESHOLD, TITLES,
                                 compact, evidence_keys, matches_product, requested_fields, statement_basis,
                                 threshold_question, title_family, title_key, report_edition)
from official_filing_review import is_kind_path, official_evidence, official_list, public_record
from periodic_statement_review import REGISTERED_PERIODIC, listing_period
from public_filing_candidates import PUBLICATION_DATES
from scan_kind_review_candidates import STOCK_CODES


PUBLIC_WORKERS = BoundedSemaphore(2)
VERSION_LIMIT = 80
PASSAGE_LIMIT = 250
VERSION_COLUMNS = 'version_id,title,receipt,company_id,company_name,published_on,available_on,details,source_url'
PASSAGE_COLUMNS = 'passage_id,version_id,title,body,content_kind,source_url,source_sha256,location'


def registered_filing_titles():
    events = json.loads((ROOT / 'src/public-disclosure-events.json').read_bytes())['filings']
    kinds = json.loads((ROOT / 'src/public-event-kind-rows.json').read_bytes())['filings']
    by_receipt = {row['receipt']: row for row in events}
    titles = {}
    for row in kinds:
        event = by_receipt.get(row['dartReceipt'])
        company, day, title = row['company'], row['publishedOn'], row.get('kindTitle', '')
        if not event or title_family(title) != event['topic'] or (company, day) != (event['issuer'], event['publishedOn']):
            continue
        if (event.get('edition') == 'amended') != (report_edition(title) == 'amended'):
            continue
        titles[('KIND', company, row['kindReceipt'], day)] = title
        titles[('DART', company, row['dartReceipt'], day)] = title
    return titles


REGISTERED_TITLES = registered_filing_titles()


def receipt_day(receipt):
    return f'{receipt[:4]}-{receipt[4:6]}-{receipt[6:8]}'


def review_scope(payload):
    bounds = {'company': 4, 'receipt': 14, 'as_of': 10, 'published_on': 10, 'period_end': 10, 'kind_clock': 5,
              'authority': 4, 'family': 40, 'question': 480, 'edition': 8, 'variant': 12, 'statement_basis': 2, 'product': 40,
              'subject': 4, 'prior_period': 10}
    if not isinstance(payload, dict) or payload.keys() - bounds.keys():
        raise ValueError('invalid_rag_query')
    scope = {key: payload.get(key, '') for key in bounds}
    if any(not isinstance(value, str) or len(value) > bounds[key] or
           any(ord(char) < 32 or 0xD800 <= ord(char) <= 0xDFFF for char in value) for key, value in scope.items()):
        raise ValueError('invalid_rag_query')
    if (scope['company'] not in COMPANIES or scope['family'] not in TITLES or not scope['question'].strip()
            or scope['authority'] not in {'', 'DART', 'KIND'} or scope['edition'] not in {'', 'original', 'amended'}
            or scope['variant'] not in {'', 'own', 'subsidiary', 'regular', 'extraordinary', *FISCAL_REPORTS}
            or scope['statement_basis'] not in {'', '별도', '연결'}
            or scope['statement_basis'] and scope['family'] not in FINANCIAL_FAMILIES
            or scope['product'] and (scope['family'] != 'marketing_approval' or
                                     not re.fullmatch(r'[\da-zA-Z가-힣-]{3,40}', scope['product']))
            or scope['family'] == 'marketing_approval' and not (scope['receipt'] or scope['product'])
            or scope['subject'] and (scope['company'] != 'hold' or scope['subject'] not in {'ckd', 'kb'} or
                                     scope['family'] != 'annual_result_change' or scope['variant'] != 'subsidiary')
            or scope['prior_period'] and (scope['family'] != 'periodic_statement' or
                                         scope['period_end'] and scope['prior_period'] >= scope['period_end'])
            or scope['variant'] in {'regular', 'extraordinary'} and scope['family'] not in {'agm_result', 'agm_convocation'}
            or (scope['variant'] in FISCAL_REPORTS) != (scope['family'] == 'periodic_statement')
            or scope['receipt'] and not RECEIPT.fullmatch(scope['receipt'])
            or not (scope['receipt'] or scope['published_on'] or scope['period_end'] and scope['family'] in FINANCIAL_FAMILIES)
            or scope['kind_clock'] and (not KIND_CLOCK.fullmatch(scope['kind_clock']) or scope['authority'] == 'DART')):
        raise ValueError('invalid_rag_query')
    for key in ('as_of', 'published_on', 'period_end', 'prior_period'):
        if scope[key] or key == 'as_of':
            iso_date(scope[key])
    if scope['receipt']:
        iso_date(receipt_day(scope['receipt']))
    if iso_date(scope['as_of']) > datetime.now(KST).date():
        raise ValueError('invalid_rag_query')
    return scope


def matches_scope(record, scope):
    day = record['published_on']
    title = compact(record['title'])
    time = record.get('published_at') or ''
    variant = scope['variant']
    if variant in {'own', 'subsidiary'} and ('자회사의주요경영사항' in title) != (variant == 'subsidiary'):
        return False
    if variant in {'regular', 'extraordinary'} and scope['family'] == 'agm_result':
        if ('임시주주총회결과' in title) != (variant == 'extraordinary'):
            return False
    if scope['family'] == 'periodic_statement':
        if not title_key(record['title']).startswith(FISCAL_REPORTS[variant]):
            return False
        if scope['period_end'] and listing_period(record['title']) not in (None, scope['period_end']):
            return False
    if (scope['family'] == 'marketing_approval' and scope['product'] and '(' in title and
            not matches_product(record['title'], scope['product'])):
        return False
    return (record['company'] == scope['company'] and day <= scope['as_of'] and
            (not scope['receipt'] or record['receipt'] == scope['receipt']) and
            (not scope['published_on'] or day == scope['published_on']) and
            (not scope['authority'] or record['authority'] == scope['authority']) and
            (not scope['edition'] or record['edition'] == scope['edition']) and
            title_family(record['title']) == scope['family'] and
            (not scope['kind_clock'] or day != scope['as_of'] or
             record['authority'] == 'KIND' and KIND_CLOCK.fullmatch(time) and time <= scope['kind_clock']))


def central_versions(client, batch, scope):
    company = scope['company']
    if scope['receipt']:
        filters = {'receipt': 'eq.' + scope['receipt']}
    elif scope['published_on']:
        filters = {'published_on': 'eq.' + scope['published_on']}
    else:
        filters = {'details->>period_end': 'eq.' + scope['period_end'], 'published_on': 'lte.' + scope['as_of']}
    rows = reader_rows(client, 'kdp_rag_versions', VERSION_COLUMNS, batch_id='eq.' + batch['batch_id'],
                       kind='eq.filing', company_id='eq.' + company, order='published_on,receipt',
                       limit=str(VERSION_LIMIT + 1), **filters)
    if len(rows) > VERSION_LIMIT:
        raise SyncError('central_filing_candidate_limit')
    selected = []
    for row in rows:
        details = row['details']
        authority = details.get('authority')
        if authority not in {'DART', 'KIND'}:
            continue
        if (row['company_id'] != company or row['company_name'] != COMPANIES[company] or
                not KEY.fullmatch(row['version_id']) or details.get('stock_code') != STOCK_CODES[company]):
            raise SyncError('cloud_response_invalid')
        title = row['title']
        metadata_period = details.get('period_end')
        registered_key = (authority, company, row['receipt'], row['published_on'])
        if scope['family'] == 'periodic_statement' and title_family(title) != 'periodic_statement':
            matched = REGISTERED_PERIODIC.get(registered_key)
            if matched and matched[1] == metadata_period:
                title = matched[0]
        elif registered_title := REGISTERED_TITLES.get(registered_key):
            if title_family(registered_title) == scope['family'] and (
                    title_family(title) != scope['family'] or scope['family'] == 'marketing_approval' and
                    scope['product'] and not matches_product(title, scope['product'])):
                title = registered_title
        record = public_record(authority, company, row['receipt'], title, row['published_on'], details.get('published_at'))
        if details.get('edition') == 'amended':
            record['edition'] = 'amended'
        if scope['family'] == 'marketing_approval' and scope['product'] and not matches_product(title, scope['product']):
            continue
        if (row['available_on'] <= scope['as_of'] and matches_scope(record, scope) and
                not (scope['period_end'] and metadata_period and scope['period_end'] != metadata_period)):
            record['period_end'] = metadata_period
            selected.append((record, row))
    if selected and scope['subject']:
        subject_name = COMPANIES[scope['subject']]
        subject_rows = reader_rows(client, 'kdp_rag_passages', 'version_id', batch_id='eq.' + batch['batch_id'],
                                   version_id='in.(' + ','.join(row['version_id'] for _, row in selected) + ')',
                                   **{'location->>role': 'eq.annual_result_change', 'location->>field': 'eq.reporter',
                                      'location->>subject': 'eq.' + subject_name})
        allowed = {row['version_id'] for row in subject_rows}
        selected = [({**record, 'subject': scope['subject']}, row) for record, row in selected if row['version_id'] in allowed]
    return selected


def valid_row_url(url, record):
    if not official_link(url):
        return False
    parsed = urlsplit(url)
    receipt, authority = record['receipt'], record['authority']
    fragment = parsed.fragment.split(':~:text=', 1)
    if (len(fragment) != 2 or not fragment[1] or
            fragment[0] and not (record['authority'] == 'KIND' and re.fullmatch(r'toc_[0-9]+', fragment[0]))):
        return False
    if authority == 'DART':
        return (parsed.hostname == 'dart.fss.or.kr' and parsed.path == '/report/viewer.do' and
                parse_qs(parsed.query, max_num_fields=20).get('rcpNo') == [receipt])
    return parsed.hostname == 'kind.krx.co.kr' and not parsed.query and is_kind_path(parsed.path, receipt)


def central_proof(row, record, keys, period_end, prior_period=None):
    location = row['location']
    sha = row.get('source_sha256') or ''
    raw_url = row.get('source_url')
    if (row['content_kind'] not in {'official_text', 'table_fields', 'excerpt'} or not SHA.fullmatch(sha)
            or not official_link(raw_url) or not KEY.fullmatch(row['passage_id'])):
        return []
    if period_end and (location.get('period_end') or record.get('period_end')) != period_end:
        return []
    role, field = location.get('role'), location.get('field')
    entries = []
    for index, pointer in enumerate(location.get('rows', [])):
        active_field = pointer.get('field', field)
        if (role, active_field) not in keys:
            continue
        if prior_period and active_field.startswith('prior_') and pointer.get('period_end') != prior_period:
            continue
        xpath, url = pointer.get('xpath') or '', pointer.get('url') or raw_url
        if not XPATH.fullmatch(xpath) or not valid_row_url(url, record):
            continue
        if urlsplit(url)._replace(fragment='') != urlsplit(raw_url)._replace(fragment=''):
            continue
        excerpt = pointer.get('excerpt') or (row['body'] if active_field == field and xpath == location.get('xpath') else None)
        if not isinstance(excerpt, str) or not excerpt.strip():
            continue
        if active_field in {'agendaCorrectionBefore', 'agendaCorrectionAfter'}:
            correction = excerpt.split(' | ')
            if len(correction) == 3 and compact(correction[0]).endswith('의안주요내용'):
                excerpt = correction[1 if active_field == 'agendaCorrectionBefore' else 2]
        entries.append({'excerpt': excerpt, 'url': url, 'xpath': xpath, 'sha256': sha, 'label': pointer.get('label'),
                        **({'not_reported': True} if active_field == 'noConsolidated' else {}),
                        'preview': f"/api/rag/{record['authority'].lower()}/{row['passage_id']}?sha256={sha}&row={index}"})
    if not entries and (role, field) in keys and not location.get('rows'):
        xpath = location.get('xpath') or ''
        if XPATH.fullmatch(xpath) and valid_row_url(raw_url, record) and row['body'].strip():
            entries.append({'excerpt': row['body'], 'url': raw_url, 'xpath': xpath, 'sha256': sha,
                            **({'not_reported': True} if field == 'noConsolidated' else {}),
                            'preview': f"/api/rag/{record['authority'].lower()}/{row['passage_id']}?sha256={sha}"})
    return entries


def by_value(proofs):
    values = {}
    for proof in proofs:
        values.setdefault(compact(proof['excerpt']), proof)
    return list(values.values())


def read_central_items(client, batch, record, version, fields, scope):
    keys = {key: evidence_keys(scope['family'], key) for key, _ in fields}
    roles = sorted({role for values in keys.values() for role, _ in values})
    rows = reader_rows(client, 'kdp_rag_passages', PASSAGE_COLUMNS, batch_id='eq.' + batch['batch_id'],
                       version_id='eq.' + version['version_id'], order='passage_id', limit=str(PASSAGE_LIMIT + 1),
                       **{'location->>role': 'in.(' + ','.join(roles) + ')'})
    if len(rows) > PASSAGE_LIMIT or any(row['version_id'] != version['version_id'] for row in rows):
        raise SyncError('cloud_response_invalid')
    if scope['subject']:
        rows = [row for row in rows if row['location'].get('subject') == COMPANIES[scope['subject']]]
    return {key: by_value(proof for row in rows for proof in central_proof(row, record, candidates, scope['period_end'], scope['prior_period']))
            for key, candidates in keys.items()}


def discover_official(scope, central, list_source):
    known = PUBLICATION_DATES.get(scope['receipt'], {})
    known_day = ((central or {}).get('published_on') or known.get('publishedOn') or
                 (receipt_day(scope['receipt']) if scope['receipt'] else ''))
    if (known_day and scope['published_on'] and known_day != scope['published_on'] or
            known.get('company', scope['company']) != scope['company'] or
            scope['authority'] and known.get('authority', scope['authority']) != scope['authority']):
        return None
    day = scope['published_on'] or known_day
    if not day:
        return None
    if day > scope['as_of'] or scope['period_end'] and day < scope['period_end']:
        return None
    authority = (central or {}).get('authority') or scope['authority'] or known.get('authority')
    criteria = {**scope, 'receipt': central['receipt'], 'authority': central['authority']} if central else scope
    return [record for portal in ([authority] if authority else ['DART', 'KIND'])
            for record in list_source(portal, scope['company'], day) if matches_scope(record, criteria)]


def apply_item_proofs(items, matches, eligible, basis, status):
    observed_basis = {statement_basis(proof['excerpt']) for proof in matches.get('statementBasis', ())}
    for key, proofs in matches.items():
        if key not in eligible:
            continue
        item = items[key]
        if basis and key in FINANCIAL_FIELDS and observed_basis != {basis}:
            item.setdefault('reason', 'statement_scope_unverified')
        elif item.get('reason') == 'conflicting_rows':
            item['evidence'] = by_value([*item['evidence'], *proofs])
        elif len(proofs) == 1:
            item.pop('reason', None)
            item.update(status=status, evidence=proofs)
        elif len(proofs) > 1:
            item.update(reason='conflicting_rows', evidence=proofs)


def fill_official_items(scope, selected, items, missing, list_source, read_source):
    if not selected and not scope['receipt'] and not scope['published_on']:
        return None, [], 'publication_unverified'
    try:
        found = discover_official(scope, selected, list_source)
        if found is None:
            return selected, [], 'scope_conflict'
        if not found:
            return selected, [], 'not_found'
        if len(found) > 1:
            return selected, found, 'ambiguous'
        record, = found
        if scope['product']:
            record['product'] = scope['product']
        if scope['subject']:
            record['subject'] = scope['subject']
        if scope['prior_period']:
            record['prior_period'] = scope['prior_period']
        if selected:
            record['period_end'] = selected.get('period_end')
        else:
            selected = record
        basis = scope['statement_basis']
        required = missing | {'statementBasis'} if basis and missing & FINANCIAL_FIELDS else missing
        official_read = read_source(record, scope['family'], required, scope['period_end'] or None)
        checked = {key: by_value(proof for proof in proofs if valid_row_url(proof['url'], record))
                   for key, proofs in official_read.proofs.items()}
        apply_item_proofs(items, checked, missing, basis, 'official')
        confirmed = any(items[key]['status'] == 'official' for key in missing)
        if official_read.failed_documents:
            return selected, [], 'verified_with_gaps' if confirmed else 'unavailable'
        return selected, [], 'verified' if confirmed else 'no_verified_row'
    except (CollectionError, ValueError, OverflowError):
        return selected, [], 'unavailable'


def amount_in_won(proof):
    unit_scale = {'원': 1, '천원': 1_000, '백만원': 1_000_000}
    excerpt = proof['excerpt']
    amount = re.search(r'(?<![\d,])([0-9]+(?:,[0-9]{3})*)(?:\s*(백만원|천원|원))?\s*$', excerpt)
    if not amount:
        return None
    context = proof.get('context') or ''
    label = proof.get('label') or ''
    printed_unit = re.search(r'단위\s*[:：]?\s*(백만원|천원|원)', context) or re.search(r'\((백만원|천원|원)\)$', label)
    unit = amount[2] or (printed_unit[1] if printed_unit else None)
    if unit and (not printed_unit or printed_unit[1] == unit):
        return int(amount[1].replace(',', '')) * unit_scale[unit]


def add_threshold_items(items, scope, selected):
    if scope['family'] != 'periodic_statement' or not threshold_question(scope['question']):
        return
    assets = items['consolidatedAssets']
    proof = assets['evidence']
    item = {'id': 'assetThreshold', 'label': '보고기간 말 연결 자산과 2조 원 대조', 'status': 'unverified', 'evidence': []}
    period = scope['period_end'] or (selected and (selected.get('period_end') or listing_period(selected['title'])))
    amount = amount_in_won(proof[0]) if assets['status'] != 'unverified' and len(proof) == 1 else None
    if period and amount is not None:
        limit = 2_000_000_000_000
        relation = '미만' if amount < limit else '초과' if amount > limit else '같음'
        item.update(status=assets['status'], evidence=proof, finding=f'{period} 기준 · 2조 원 {relation}')
    items[item['id']] = item
    if LATER_THRESHOLD.search(scope['question']):
        items['laterThreshold'] = {'id': 'laterThreshold', 'label': '보고기간 이후 2조 원 도달 여부', 'status': 'unverified',
                                   'evidence': [], 'reason': 'outside_report_period'}


def review(client, payload, *, list_source=official_list, read_source=official_evidence):
    started = perf_counter()
    scope = review_scope(payload)
    fields = requested_fields(scope['family'], scope['question'])
    basis = scope['statement_basis']
    if basis and not any(key == 'statementBasis' for key, _ in fields):
        fields.insert(0, ('statementBasis', '공시에 기재된 재무제표 범위'))
    if scope['subject'] and not any(key == 'reporter' for key, _ in fields):
        fields.insert(0, ('reporter', '홀딩스 제출 공시의 실제 실적 대상 회사'))
    items = {key: {'id': key, 'label': label, 'status': 'unverified', 'evidence': []} for key, label in fields}
    selected, choices = None, []
    official = 'not_needed'
    official_ms = 0
    batch = active_batch(client)
    central = central_versions(client, batch, scope) if batch else []
    if len(central) == 1:
        selected, version = central[0]
        matched = read_central_items(client, batch, selected, version, fields, scope)
        apply_item_proofs(items, matched, items.keys(), basis, 'central')
    if batch != active_batch(client):
        return {'state': 'batch_changed', 'items': []}
    central_ms = round((perf_counter() - started) * 1000)
    if len(central) > 1:
        choices = [record for record, _ in central]
    elif missing := {key for key, item in items.items() if item['status'] == 'unverified'}:
        web_started = perf_counter()
        if not PUBLIC_WORKERS.acquire(timeout=8):
            official = 'busy'
        else:
            try:
                selected, choices, official = fill_official_items(scope, selected, items, missing, list_source, read_source)
            finally:
                PUBLIC_WORKERS.release()
        official_ms = round((perf_counter() - web_started) * 1000)
        if batch != active_batch(client):
            return {'state': 'batch_changed', 'items': []}
    add_threshold_items(items, scope, selected)
    complete = sum(item['status'] != 'unverified' for item in items.values())
    return {'state': 'choose' if choices else 'complete' if complete == len(items) else 'partial' if complete else 'unverified',
            'items': list(items.values()), 'selected': selected, 'choices': choices, 'official': official,
            'central_checked_on': batch['checked_on'] if batch else None, 'as_of': scope['as_of'],
            'batch_id': batch['batch_id'] if batch else None,
            'period_end': scope['period_end'] or None,
            'central_ms': central_ms, 'official_ms': official_ms, 'elapsed_ms': round((perf_counter() - started) * 1000)}
