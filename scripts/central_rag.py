"""Read the active development RAG through the viewer's Supabase session."""
from __future__ import annotations

import hashlib
import json
import math
import re
import subprocess
from datetime import date
from threading import BoundedSemaphore
from time import perf_counter
from urllib.parse import parse_qs, urlsplit

from central_sync import SyncError
from central_rag_focus import filing_evidence_focus
from collector import CollectionError, ROOT, fetch, validate_url
from disclosure_revision_review import parse_html, words
from evidence_cloud import reader_rows
from evidence_view import SPANS, TAGS

KINDS = {'regulation', 'filing', 'precedent'}
COMPANIES = {'ckd': '종근당', 'hold': '종근당홀딩스', 'kb': '경보제약'}
HOSTS = {'www.law.go.kr', 'law.go.kr', 'www.fss.or.kr', 'dart.fss.or.kr', 'kind.krx.co.kr',
         'engkind.krx.co.kr', 'rule.krx.co.kr', 'www.fsc.go.kr', 'www.ftc.go.kr', 'www.moj.go.kr', 'www.immigration.go.kr',
         'eiec.kdi.re.kr', 'nedrug.mfds.go.kr'}
PDF_HOSTS = {'www.fss.or.kr', 'kind.krx.co.kr', 'www.moj.go.kr', 'www.immigration.go.kr'}
KEY = re.compile(r'[a-zA-Z0-9:_-]{1,400}')
RECEIPT = re.compile(r'[0-9]{14}')
SHA = re.compile(r'[a-f0-9]{64}')
XPATH = re.compile(r'(?:/[a-z][a-z0-9-]*(?:\[[1-9][0-9]{0,5}\])?){2,30}')
KIND_CLOCK = re.compile(r'(?:[01][0-9]|2[0-3]):[0-5][0-9]')
KIND_BODY = re.compile(r'/external/([0-9]{4})/([0-9]{2})/([0-9]{2})/([0-9]{6})/[0-9]{14}/[A-Za-z0-9_-]+\.htm')
EMBED_WORKER = BoundedSemaphore(1)


def iso_date(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', value):
        raise ValueError('invalid_rag_query')
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ValueError('invalid_rag_query') from None


def filters_for(task):
    fields = {'query', 'as_of', 'kind', 'company', 'receipt', 'series', 'article', 'version', 'keyword_only', 'planned',
              'period_end', 'kind_clock', 'paragraph', 'item', 'subitem', 'focus_query'}
    if not isinstance(task, dict) or task.keys() - fields:
        raise ValueError('invalid_rag_query')
    texts = {}
    for field, limit in (('query', 480), ('company', 64), ('receipt', 14), ('series', 120),
                         ('article', 120), ('version', 250), ('kind', 20), ('period_end', 10), ('kind_clock', 5),
                         ('paragraph', 3), ('item', 12), ('subitem', 1), ('focus_query', 480)):
        value = task.get(field, '')
        if (not isinstance(value, str) or len(value) > limit
                or any(ord(ch) < 32 or 0xD800 <= ord(ch) <= 0xDFFF for ch in value)):
            raise ValueError('invalid_rag_query')
        texts[field] = value.strip()
    kind, company, receipt = (texts[key] for key in ('kind', 'company', 'receipt'))
    period = texts.pop('period_end')
    clock = texts.pop('kind_clock')
    focus_query = texts.pop('focus_query')
    clause = {key: texts.pop(key) for key in ('paragraph', 'item', 'subitem')}
    clause = {key: value for key, value in clause.items() if value}
    if (kind not in KINDS or kind == 'filing' and company not in COMPANIES
            or kind == 'regulation' and (company or receipt) or receipt and not RECEIPT.fullmatch(receipt)
            or (period or clock) and kind != 'filing' or clock and not KIND_CLOCK.fullmatch(clock)
            or focus_query and (kind != 'filing' or not receipt)
            or clause and (kind != 'regulation' or not texts['series'] or not texts['article'])
            or 'paragraph' in clause and not re.fullmatch(r'[1-9][0-9]{0,2}', clause['paragraph'])
            or 'item' in clause and not re.fullmatch(r'[1-9][0-9]*(?:의[1-9][0-9]*)?', clause['item'])
            or 'subitem' in clause and ('item' not in clause or not re.fullmatch(r'[가-하]', clause['subitem']))
            or not (texts['query'] or receipt or texts['article'])
            or any(texts[key] and not KEY.fullmatch(texts[key]) for key in ('series', 'version'))
            or not all(isinstance(task.get(key, False), bool) for key in ('keyword_only', 'planned'))
            or task.get('planned') and (kind != 'regulation' or not texts['series'] or texts['version'])):
        raise ValueError('invalid_rag_query')
    return {'p_as_of': iso_date(task.get('as_of')).isoformat(),
            **({'clause': clause} if clause else {}),
            **({'focus_query': focus_query} if focus_query else {}),
            **({'p_period_end': iso_date(period).isoformat() if period else None,
                'p_kind_clock': clock or None} if period or clock else {}),
            **{f'p_{key}': value or None for key, value in texts.items()}}


def embed(query, model):
    if not EMBED_WORKER.acquire(timeout=2):
        return None
    try:
        done = subprocess.run(['node', 'scripts/merger-rag/embed-central-query.mjs'], cwd=ROOT,
                              input=query.encode('utf8'), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                              check=True, timeout=25)
        response = json.loads(done.stdout)
        vector = json.loads(response['vector'])
        if (response['model'] == model and len(vector) == 384
                and all(type(value) in (int, float) and math.isfinite(value) for value in vector)):
            return response['vector']
    except (OSError, subprocess.SubprocessError, KeyError, ValueError, TypeError, OverflowError):
        pass
    finally:
        EMBED_WORKER.release()
    return None


def official_link(url):
    try:
        return validate_url(url, HOSTS) if isinstance(url, str) else None
    except (ValueError, CollectionError):
        return None


def active_batch(client):
    rows = reader_rows(client, 'kdp_rag_batches', 'batch_id,checked_on,embedding_model,version_count,passage_count', active='eq.true')
    if not rows:
        client.check_workspace()
        return None
    if len(rows) != 1 or not SHA.fullmatch(rows[0]['batch_id']):
        raise SyncError('cloud_response_invalid')
    return rows[0]


def scheduled_version(client, batch, series, date_to_apply):
    checked = batch['verified_on']
    rows = reader_rows(client, 'kdp_rag_versions', 'version_id,effective_on,available_on',
                       batch_id='eq.' + batch['batch_id'], kind='eq.regulation', series='eq.' + series,
                       available_on='lte.' + checked, **{'and': f'(effective_on.gt.{checked},effective_on.lte.{date_to_apply})'},
                       order='effective_on.desc,available_on.desc,version_id.desc', limit='1')
    if not rows:
        return None
    version = rows[0]
    if not KEY.fullmatch(version['version_id']) or not (version['available_on'] <= checked < version['effective_on'] <= date_to_apply):
        raise SyncError('cloud_response_invalid')
    return version['version_id']


def source_through(client, batch, kind):
    checked = batch['checked_on']
    if kind != 'regulation':
        return checked, None
    checks = reader_rows(client, 'kdp_rag_rule_checks', 'checked_on,observed_at', batch_id='eq.' + batch['batch_id'],
                        order='checked_on.desc', limit='1')
    if not checks:
        return checked, None
    if len(checks) != 1 or iso_date(checks[0]['checked_on']).isoformat() < checked:
        raise SyncError('cloud_response_invalid')
    return checks[0]['checked_on'], checks[0].get('observed_at')


def filing_audits(client, batch):
    try:
        rows = reader_rows(client, 'kdp_rag_filing_audits', 'start_on,through_on,observed_at,portal_groups',
                           batch_id='eq.' + batch['batch_id'], order='through_on.desc,start_on.asc', limit='5')
    except SyncError as error:
        if str(error) == 'http_404':
            return []
        raise
    expected = {(authority, company) for authority in ('DART','KIND') for company in COMPANIES}
    for row in rows:
        groups = row['portal_groups']
        if (not isinstance(groups,list) or len(groups) != len(expected) or
                {(group['authority'], group['company']) for group in groups} != expected or
                not iso_date(row['start_on']) <= iso_date(row['through_on']) <= iso_date(batch['checked_on'])):
            raise SyncError('cloud_response_invalid')
        for group in groups:
            listed, candidates, indexed, excluded = (group[key] for key in ('listed','candidates','indexed','excluded'))
            if any(type(n) is not int or n < 0 for n in (listed,candidates,indexed,excluded)) or indexed + excluded > candidates or candidates > listed:
                raise SyncError('cloud_response_invalid')
    return rows


def status(client):
    batch = active_batch(client)
    if not batch:
        return {'state': 'no_batch'}
    verified_on, observed_at = source_through(client, batch, 'regulation')
    coverage = client.json('/rest/v1/rpc/kdp_rag_coverage_summary', method='POST', timeout=15,
                           body={'p_workspace': client.workspace, 'p_batch': batch['batch_id']})
    if not isinstance(coverage, list) or len(coverage) > 5:
        raise SyncError('cloud_response_invalid')
    if not coverage and active_batch(client) != batch:
        return {'state': 'batch_changed'}
    scopes = set()
    for row in coverage:
        scope = row['scope']
        counts = [row[key] for key in ('version_count', 'passage_count', 'dart_count', 'kind_count')]
        if (scope not in {*COMPANIES, 'regulation', 'precedent'} or scope in scopes
                or any(type(count) is not int or count < 0 for count in counts)
                or counts[0] == 0 or counts[2] + counts[3] > counts[0]
                or iso_date(row['first_published']) > iso_date(row['last_published'])):
            raise SyncError('cloud_response_invalid')
        scopes.add(scope)
    if any(sum(row[key] for row in coverage) != batch[key] for key in ('version_count', 'passage_count')):
        raise SyncError('cloud_response_invalid')
    return {key: batch[key] for key in ('checked_on', 'version_count', 'passage_count')} | {
        'state': 'ready', 'rules_checked_on': verified_on, 'rules_observed_at': observed_at, 'coverage': coverage,
        'filing_audits': filing_audits(client, batch)}


def exact_clause_rows(client, batch, version, article, clause):
    if version['kind'] != 'regulation' or not KEY.fullmatch(version['version_id']):
        raise SyncError('cloud_response_invalid')
    filters = {'location->>' + key: 'eq.' + value for key, value in clause.items()}
    if 'item' in clause and 'paragraph' not in clause:
        filters['location->>paragraph'] = 'is.null'
    rows = reader_rows(client, 'kdp_rag_passages',
                       'passage_id,version_id,title,body,content_kind,article,source_url,source_sha256,location',
                       batch_id='eq.' + batch, version_id='eq.' + version['version_id'],
                       article='eq.' + article, order='passage_id', limit='20', **filters)
    for row in rows:
        if any(str(row['location'].get(key)) != value for key, value in clause.items()):
            raise SyncError('cloud_response_invalid')
    rows.sort(key=lambda row: [int(value) if value.isdecimal() else value
                              for value in re.split(r'([0-9]+)', row['location'].get('xpath', ''))])
    fields = {key: version[key] for key in ('company_name','receipt','published_on','available_on','effective_on','checked_through')}
    return [{**row, **fields, 'rank': rank, 'score': 0.0} for rank, row in enumerate(rows, 1)]


def search(client, task):
    started = perf_counter()
    params = filters_for(task)
    clause = params.pop('clause', None)
    focus_query = params.pop('focus_query', None)
    batch = active_batch(client)
    if batch is None:
        return {'state': 'no_batch', 'rows': []}
    iso_date(batch['checked_on'])
    verified_on, observed_at = source_through(client, batch, params['p_kind'])
    result = {'checked_on': verified_on, 'observed_at': observed_at, 'batch_id': batch['batch_id']}
    planned = task.get('planned', False)
    if params['p_as_of'] > verified_on and not planned:
        return {**result, 'state': 'outside_snapshot', 'rows': []}
    if planned:
        if params['p_as_of'] <= verified_on:
            return {**result, 'state': 'planned_before_snapshot', 'rows': []}
        version = scheduled_version(client, {**batch, 'verified_on': verified_on}, params['p_series'], params['p_as_of'])
        if not version:
            state = 'no_scheduled_version' if batch == active_batch(client) else 'batch_changed'
            return {**result, 'state': state, 'rows': []}
        params['p_version'] = version
        result['planned'] = True
    query = '' if clause else params['p_query'] or ''
    vector = embed(query, batch['embedding_model']) if query and not task.get('keyword_only') else None
    mode = 'hybrid' if vector else 'keyword' if query else 'filter'
    scoped = 'p_period_end' in params
    path = '/rest/v1/rpc/kdp_search_disclosure_rag' + ('_scoped' if scoped else '')
    rows = client.json(path, method='POST', timeout=25,
                       body={**params, 'p_query': query, 'p_workspace': client.workspace,
                             'p_embedding': vector, 'p_limit': 20})
    if not isinstance(rows, list) or len(rows) > 20:
        raise SyncError('cloud_response_invalid')
    versions = {}
    if rows:
        ids = list(dict.fromkeys(row['version_id'] for row in rows))
        if any(not KEY.fullmatch(key) for key in ids):
            raise SyncError('cloud_response_invalid')
        versions = {row['version_id']: row for row in reader_rows(client, 'kdp_rag_versions',
                    'version_id,title,series,kind,company_id,company_name,receipt,details,source_url,published_on,available_on,effective_on,checked_through',
                    batch_id='eq.' + batch['batch_id'], version_id='in.(' + ','.join(ids) + ')')}
        if clause and versions:
            if len(ids) != 1 or len(versions) != 1 or versions[ids[0]]['series'] != params['p_series']:
                raise SyncError('cloud_response_invalid')
            version = versions[ids[0]]
            version = {**version, 'checked_through': max(version['checked_through'], verified_on)}
            rows = exact_clause_rows(client, batch['batch_id'], version, params['p_article'], clause)
    if batch != active_batch(client):
        return {'state': 'batch_changed', 'rows': []}
    for row in rows:
        version = versions.get(row['version_id'])
        if (not version or version['kind'] != params['p_kind'] or not official_link(row['source_url'])
                or version['receipt'] != row['receipt']
                or params['p_receipt'] and row['receipt'] != params['p_receipt']
                or params['p_version'] and row['version_id'] != params['p_version']
                or params['p_article'] and row['article'] != params['p_article']
                or params['p_series'] and version['series'] != params['p_series']
                or params['p_kind'] == 'filing' and version['company_id'] != params['p_company']
                or any(row[field] != version[field] for field in ('published_on', 'available_on', 'effective_on'))):
            raise SyncError('cloud_response_invalid')
        details = version['details']
        if scoped:
            period = params.get('p_period_end')
            clock = params.get('p_kind_clock')
            metadata_period = details.get('period_end')
            published_at = details.get('published_at') or ''
            if (period and ((row['location'].get('period_end') or metadata_period) != period
                            or metadata_period not in (None, period))
                    or clock and version['available_on'] == params['p_as_of'] and
                    (details.get('authority') != 'KIND' or not KIND_CLOCK.fullmatch(published_at) or published_at > clock)):
                raise SyncError('cloud_response_invalid')
        row['document'] = {'title': version['title'], 'series': version['series'], 'number': details.get('number'),
                           'notice_url': official_link(details.get('notice_url')),
                           'original_url': official_link(version['source_url']), 'authority': details.get('authority'),
                           'stock_code': details.get('stock_code'), 'period_end': details.get('period_end'),
                           'published_at': details.get('published_at'), 'edition': details.get('edition'),
                           'corrects_receipt': details.get('corrects_receipt')}
        location = row.get('location', {})
        if (registry := location.get('clinical_registry')) and (registry['observed_on'] > params['p_as_of'] or
                not official_link(registry['url']) or urlsplit(registry['url']).hostname != 'nedrug.mfds.go.kr'):
            row['location'] = {key:value for key,value in location.items() if key != 'clinical_registry'}
    focus = filing_evidence_focus(focus_query or query, rows) if params['p_kind'] == 'filing' and params['p_receipt'] else []
    return {**result, 'state': 'matched' if rows else 'no_evidence', 'rows': rows, **({'focus': focus} if focus else {}),
            'mode': mode, 'elapsed_ms': round((perf_counter() - started) * 1000)}


def source_row(client, passage_id, sha):
    if not KEY.fullmatch(passage_id) or not SHA.fullmatch(sha):
        raise FileNotFoundError('original_unavailable')
    rows = reader_rows(client, 'kdp_rag_passages', 'source_url,source_sha256,location',
                       passage_id='eq.' + passage_id, source_sha256='eq.' + sha)
    if len(rows) != 1 or rows[0]['source_sha256'] != sha or not official_link(rows[0]['source_url']):
        raise FileNotFoundError('original_unavailable')
    return rows[0]


def checked_bytes(source, sha, allowed, *, limit=24 * 1024 * 1024):
    try:
        raw = fetch(source._replace(fragment='').geturl(), limit, allowed=allowed)
    except CollectionError:
        raise SyncError('official_source_unavailable') from None
    if hashlib.sha256(raw).hexdigest() != sha:
        raise SyncError('original_hash_or_size_mismatch')
    return raw


def original_pdf(client, passage_id, sha):
    row = source_row(client, passage_id, sha)
    source = urlsplit(row['source_url'])
    allowed_path = (source.hostname == 'www.fss.or.kr' and source.path == '/fss/cmmn/file/fileDown.do'
                    or source.hostname in {'www.moj.go.kr', 'www.immigration.go.kr'}
                    and re.fullmatch(r'/bbs/moj/[0-9]+/[0-9]+/download\.do', source.path)
                    or source.hostname == 'kind.krx.co.kr' and source.path.startswith('/external/')
                    and source.path.lower().endswith('.pdf'))
    if row['location'].get('format') != 'PDF' or not allowed_path:
        raise FileNotFoundError('original_unavailable')
    raw = checked_bytes(source, sha, PDF_HOSTS)
    if not raw.startswith(b'%PDF-'):
        raise SyncError('original_hash_or_size_mismatch')
    return raw


def inert_nodes(node, selected, marked=False):
    if not isinstance(node.tag, str) or node.tag in ('script', 'style', 'iframe', 'object', 'template'):
        return []
    marked = marked or node is selected
    children = []
    if node.text:
        children.append({'text': node.text, 'marked': marked})
    for child in node:
        children.extend(inert_nodes(child, selected, marked))
        if child.tail:
            children.append({'text': child.tail, 'marked': marked})
    if node.tag not in TAGS:
        return children
    if node.tag in ('table', 'thead', 'tbody', 'tfoot', 'tr'):
        children = [child for child in children if 'tag' in child or child['text'].strip()]
    spans = {key: int(node.attrib[key]) for key in SPANS if node.tag in ('td', 'th')
             and re.fullmatch(r'[1-9][0-9]?|100', node.get(key, ''))}
    return [{'tag': node.tag, 'children': children, **spans}]


def original_dart(client, passage_id, sha, row_index=None):
    return original_filing(client, passage_id, sha, 'dart', row_index)


def original_filing(client, passage_id, sha, authority, row_index=None):
    row = source_row(client, passage_id, sha)
    source = urlsplit(row['source_url'])
    receipt = re.match(r'(?:filing|precedent):([0-9]{14}):', passage_id)
    location = row['location']
    xpath = location.get('xpath')
    anchor = None
    if row_index is not None:
        registered = location.get('rows', [])
        if not 0 <= row_index < len(registered):
            raise FileNotFoundError('original_unavailable')
        pointer = registered[row_index]
        if pointer.get('url') and (not official_link(pointer['url']) or
                                  urlsplit(pointer['url'])._replace(fragment='') != source._replace(fragment='')):
            raise FileNotFoundError('original_unavailable')
        xpath, anchor = pointer.get('xpath'), pointer.get('anchor')
    if not receipt or not isinstance(xpath, str) or not XPATH.fullmatch(xpath):
        raise FileNotFoundError('original_unavailable')
    if authority == 'dart':
        matches = (source.hostname == 'dart.fss.or.kr' and source.path == '/report/viewer.do'
                   and parse_qs(source.query, max_num_fields=20).get('rcpNo') == [receipt[1]])
    else:
        identity = KIND_BODY.fullmatch(source.path)
        matches = (authority == 'kind' and source.hostname == 'kind.krx.co.kr' and identity
                   and ''.join(identity.groups()) == receipt[1] and not source.query)
    if not matches:
        raise FileNotFoundError('original_unavailable')
    raw = checked_bytes(source, sha, {source.hostname}, limit=8 * 1024 * 1024)
    matched = parse_html(raw).xpath(xpath)
    if len(matched) != 1 or matched[0].tag not in {'tr', 'td', 'th', 'p', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'div'}:
        raise FileNotFoundError('original_unavailable')
    selected = matched[0]
    if anchor and ''.join(anchor.split()) not in ''.join(words(selected).split()):
        raise FileNotFoundError('original_unavailable')
    tables = selected.xpath('ancestor::table[1]')
    context = tables[0] if tables else selected
    if len(list(context.iter())) > 10000:
        raise FileNotFoundError('original_unavailable')
    before = context.getprevious()
    units = []
    if tables and before is not None and before.tag in {'p', 'table', 'div'}:
        label = ' '.join(before.text_content().split())
        if len(label) <= 200 and re.search(r'단위\s*[:：]', label):
            units.append({'tag': 'p', 'children': [{'text': label}]})
    return {'kind': 'html', 'xpath': xpath, 'nodes': units + inert_nodes(context, selected)}
