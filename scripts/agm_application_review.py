"""Resolve historical KIND evidence for an applied Commercial Act question."""

from datetime import date, datetime
from hashlib import sha256
from math import ceil
import re
from time import perf_counter

from agm_rag_trace import RULES, from_central, rule_target, verify_original
from central_rag import COMPANIES, KEY, SHA, XPATH, active_batch, iso_date, search
from central_sync import SyncError
from check_public_citation_targets import locator_state, source_blocks
from collector import CollectionError, KST, fetch
from disclosure_revision_review import parse_html
from evidence_cloud import reader_rows
from filing_review import valid_row_url
from official_filing_review import KIND, MAX_BODY_BYTES, kind_body, public_record
from official_rule_review import PUBLIC_WORKERS
from prepare_public_event_evidence import text_fragment
from scan_kind_review_candidates import PAGE_SIZE, STOCK_CODES, kind_page, result_page


TITLES = {'governance': '기업지배구조보고서 공시', 'notice': '주주총회소집공고', 'result': '정기주주총회결과'}
FIELDS = {
    ('independent-director', 'governance'): ('이사회 구성', re.compile(
        r'(?:공시서류제출일\s*현재\s*)?이사회는\s*(\d+)\s*(?:인|명)의?\s*사내이사[,，]\s*'
        r'(\d+)\s*(?:인|명)의?\s*(?:사외|독립)이사로\s*구성')),
    ('independent-director', 'notice'): ('소집공고 이사 후보 기재 위치', re.compile(
        r'후보자의\s*성명[ㆍ·]\s*생년월일[^\n]{0,75}?(?:사외|독립)이사후보자\s*등\s*여부')),
    ('cumulative-voting', 'governance'): ('종전 정관의 집중투표 기재', re.compile(
        r'당사는\s*정관\s*제\s*\d+\s*조(?:\s*제\s*\d+\s*항)?에\s*(?:의거|따라)[^.!?]{0,45}?'
        r'집중투표제는\s*채택하고\s*있지\s*않습니다')),
    ('electronic-agm', 'notice'): ('소집공고 사전 전자투표 안내', re.compile(r'나\.\s*전자투표에\s*관한\s*사항')),
    ('audit-separate-election', 'governance'): ('종전 감사기구와 감사위원회 설치 여부', re.compile(
        r'별도재무제표\s*기준\s*자산총액\s*2조\s*원\s*미만으로\s*감사위원회에\s*대한\s*설치\s*의무가\s*없습니다')),
    ('audit-voting-cap', 'result'): ('주총 결과의 선임 후 상근감사 수', re.compile(
        r'다\.\s*선임\s*후\s*감사\s*수\s*\(명\)(?=\s*상근감사\s*\d+)')),
}
ADDITIONAL_RULES = {
    'audit-separate-election': [
        ('commercial-act', 'com-21044-20260910', '542의11', '1', '감사위원회를 설치하여야 한다'),
        ('commercial-addendum', 'amend-21044-20260910', '1', '', '공포 후 1년이 경과한 날부터'),
    ],
    'audit-voting-cap': [
        ('commercial-act', 'com-21448-20260306', '542의12', '4', '사외이사가 아닌 감사위원회위원'),
        ('commercial-addendum', 'amend-20991-20260723', '1', '', '공포 후 1년이 경과한 날부터'),
    ],
    'electronic-agm': [
        ('commercial-act', 'com-21448-20270101', '542의14', '5', '출석방법'),
        ('commercial-addendum', 'amend-21448-20260306', '1', '', '2027년 1월 1일부터 시행한다.', '2027-01-01'),
    ],
}
MAX_LISTING_PAGES = 8


def compact(text):
    return re.sub(r'\s+', '', text)


def scopes_for(task):
    if not isinstance(task, dict) or task.keys() != {'company', 'topic', 'as_of', 'filings'}:
        raise ValueError('invalid_rag_query')
    company, topic = task['company'], task['topic']
    as_of = iso_date(task['as_of'])
    filings = task['filings']
    if (not isinstance(company, str) or company not in COMPANIES or not isinstance(topic, str) or topic not in RULES
            or as_of > datetime.now(KST).date() or not isinstance(filings, list) or not 1 <= len(filings) <= 2):
        raise ValueError('invalid_rag_query')
    seen = set()
    for item in filings:
        if not isinstance(item, dict) or item.keys() - {'type', 'year', 'meeting'}:
            raise ValueError('invalid_rag_query')
        family, year, meeting = (item.get(key) for key in ('type', 'year', 'meeting'))
        if (not isinstance(family, str) or (topic, family) not in FIELDS or family in seen
                or type(year) is not int or not 2000 <= year <= as_of.year
                or meeting is not None and (family != 'notice' or type(meeting) is not int or not 1 <= meeting <= 200)):
            raise ValueError('invalid_rag_query')
        seen.add(family)
        filing_year = year + (family == 'governance')
        first, last = date(filing_year, 1, 1), min(date(filing_year, 12, 31), as_of)
        label, pattern = FIELDS[topic, family]
        yield {'company': company, 'type': family, 'year': year, 'meeting': meeting,
               'start': first, 'end': last, 'label': label, 'pattern': pattern}


def title_matches(scope, title):
    title = compact(title)
    title = re.sub(r'^\[(?:기재|첨부)?정정\]', '', title)
    expected = compact(TITLES[scope['type']])
    if scope['type'] == 'governance':
        return title == f"{expected}({scope['year']}.12)"
    return title == expected


def kind_candidates(scope, list_page):
    company, first, last = (scope[key] for key in ('company', 'start', 'end'))
    def page(index):
        return result_page(list_page(company, first, last, index), company, first, last)

    total, rows = page(1)
    pages = ceil(total / PAGE_SIZE)
    if pages > MAX_LISTING_PAGES:
        raise CollectionError('kind_listing_limit')
    for index in range(2, pages + 1):
        count, more = page(index)
        if count != total:
            raise CollectionError('kind_listing_changed')
        rows.extend(more)
    if len(rows) != total or len({r['kindReceipt'] for r in rows}) != total:
        raise CollectionError('kind_listing_incomplete')
    return [public_record('KIND', company, row['kindReceipt'], row['title'], row['publishedOn'], row['publishedAt'])
            for row in rows if title_matches(scope, row['title'])]


def filing_proof(scope, record, request):
    wrapper = request(record['url'])
    body_url, = kind_body(record['receipt'], wrapper, request)
    raw = request(body_url)
    root = parse_html(raw)
    blocks = source_blocks(root)
    # A meeting notice is often titled generically on KIND. Check the document's heading.
    if scope['type'] == 'notice':
        intro = compact(' '.join(value for _, value in blocks[:48]))
        if ('정기주주총회' not in intro or scope['meeting'] and f"제{scope['meeting']}기" not in intro):
            return None
    hits = [(path, value, match) for path, value in blocks if (match := scope['pattern'].search(value))]
    for path, value, match in sorted(hits, key=lambda item: item[0].count('/'), reverse=True):
        if not XPATH.fullmatch(path) or len(value) > 1800:
            continue
        # Only link to a unique matching block inside the selected official body.
        fragment = text_fragment({'anchor': [match[0]]})
        if locator_state(root, blocks, (path,), fragment[1:])['state'] == 'matched':
            return {'state': 'official', 'excerpt': value, 'url': body_url + fragment,
                    'xpath': path, 'sha256': sha256(raw).hexdigest()}
    return {'state': 'row_unverified'}


def central_candidates(client, batch, scope):
    if not batch:
        return []
    rows = reader_rows(client, 'kdp_rag_versions', 'version_id,title,receipt,published_on,source_url,details',
                       batch_id='eq.' + batch['batch_id'], kind='eq.filing', company_id='eq.' + scope['company'],
                       published_on='gte.' + scope['start'].isoformat(), available_on='lte.' + scope['end'].isoformat(),
                       **{'details->>authority': 'eq.KIND', 'order': 'published_on,receipt', 'limit': '151'})
    if len(rows) > 150:
        return []
    suitable = []
    for row in rows:
        details = row['details']
        raw_title = details.get('official_title') or row['title']
        if (not title_matches(scope, raw_title) or details.get('stock_code') != STOCK_CODES[scope['company']]
                or row['published_on'] > scope['end'].isoformat() or not KEY.fullmatch(row['version_id'])):
            continue
        # Without indexed meeting metadata, the official notice heading still needs to be checked.
        if scope['type'] == 'notice' and (details.get('meeting_type') != 'regular' or
                scope['meeting'] and details.get('meeting_number') != scope['meeting']):
            continue
        suitable.append((public_record('KIND', scope['company'], row['receipt'], raw_title, row['published_on'],
                                       details.get('published_at')), row))
    return suitable


def central_filing_proof(client, batch, scope, record, version):
    result = search(client, {'kind': 'filing', 'company': scope['company'], 'receipt': record['receipt'],
                             'version': version['version_id'], 'as_of': min(scope['end'].isoformat(), batch['checked_on'])})
    if result['state'] == 'batch_changed' or result.get('batch_id') != batch['batch_id']:
        raise SyncError('agm_batch_changed')
    matches = []
    for row in result['rows']:
        path, url, digest = row['location'].get('xpath', ''), row['source_url'], row.get('source_sha256') or ''
        if (row['content_kind'] in {'official_text', 'table_fields', 'excerpt'} and SHA.fullmatch(digest)
                and XPATH.fullmatch(path) and valid_row_url(url, record) and scope['pattern'].search(row['body'])):
            matches.append({'state': 'central', 'excerpt': row['body'], 'url': url, 'xpath': path, 'sha256': digest})
    unique = {(row['sha256'], row['xpath']): row for row in matches}
    return next(iter(unique.values())) if len(unique) == 1 else None


def filing_result(client, batch, scope, list_page, request):
    item = {'title': TITLES[scope['type']], 'year': scope['year'], 'label': scope['label'], 'type': scope['type']}
    if scope['start'] > scope['end']:
        return {**item, 'state': 'unpublished'}
    selected = central_candidates(client, batch, scope)
    covered = batch and batch['checked_on'] >= scope['end'].isoformat()
    if covered and len(selected) == 1:
        record, version = selected[0]
        if proof := central_filing_proof(client, batch, scope, record, version):
            return {**item, **proof, 'receipt': record['receipt'], 'published_on': record['published_on']}

    if not PUBLIC_WORKERS.acquire(timeout=8):
        return {**item, 'state': 'unavailable'}
    try:
        candidates = kind_candidates(scope, list_page)
        if len(candidates) > 8:
            return {**item, 'state': 'ambiguous'}
        proofs = [(record, proof) for record in candidates if (proof := filing_proof(scope, record, request))]
    except (CollectionError, ValueError, OverflowError, TimeoutError):
        return {**item, 'state': 'unavailable'}
    finally:
        PUBLIC_WORKERS.release()
    if len(proofs) != 1:
        return {**item, 'state': 'ambiguous' if proofs else 'filing_unverified'}
    record, proof = proofs[0]
    return {**item, **proof, 'receipt': record['receipt'], 'published_on': record['published_on']}


def request_kind(url):
    return fetch(url, MAX_BODY_BYTES, allowed=KIND, exact_url=True)


def law_result(client, batch, as_of, spec):
    series, edition, article, paragraph, anchor, *specific_effective_date = spec
    target = rule_target(series, edition, article, paragraph, anchor)
    result = {key: target[key] for key in ('label', 'effective_on', 'published_on')}
    if specific_effective_date:
        result['effective_on'], = specific_effective_date
    if target['published_on'] > as_of:
        return {**result, 'state': 'unpublished'}
    if batch and (proof := from_central(client, batch, target, as_of)):
        return {**result, **proof, 'state': 'central'}
    if PUBLIC_WORKERS.acquire(timeout=8):
        try:
            if proof := verify_original(target):
                return {**result, **proof, 'state': 'official'}
        except (CollectionError, ValueError, OverflowError, TimeoutError):
            pass
        finally:
            PUBLIC_WORKERS.release()
    return {**result, 'state': 'row_unverified'}


def review(client, task, *, list_page=kind_page, request=request_kind):
    scopes = list(scopes_for(task))
    membership = client.check_workspace()
    if membership.get('intake_company_id') not in (None, task['company']):
        raise SyncError('approved_workspace_membership_required')
    topic, as_of = task['topic'], task['as_of']
    started = perf_counter()
    batch = active_batch(client)
    try:
        filings = [filing_result(client, batch, scope, list_page, request) for scope in scopes]
        rules = [law_result(client, batch, as_of, spec) for spec in (*RULES[topic], *ADDITIONAL_RULES.get(topic, ()))]
    except SyncError as error:
        if str(error) != 'agm_batch_changed':
            raise
        return {'state': 'batch_changed'}
    if active_batch(client) != batch:
        return {'state': 'batch_changed'}
    return {'state': 'ready', 'as_of': as_of, 'topic': topic, 'company': COMPANIES[task['company']],
            'batch_checked_on': batch['checked_on'] if batch else None, 'filings': filings, 'rules': rules,
            'elapsed_ms': round((perf_counter() - started) * 1000)}
