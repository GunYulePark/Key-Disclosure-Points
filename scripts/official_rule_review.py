"""Verify missing statutory text against its published and effective official edition."""
from __future__ import annotations

from datetime import datetime
from hashlib import sha256
import json
import re
from threading import BoundedSemaphore
from time import perf_counter
import unicodedata

from central_rag import SHA, XPATH, active_batch, filters_for, search
from check_public_citation_targets import locator_state, source_blocks
from collector import CollectionError, KST, fetch
from disclosure_revision_review import parse_html, words
from evidence_cloud import reader_rows
from official_form_review import (FORM_ARTICLE, TREASURY_FOCUS, indexed_form_edition, matches_treasury_guidance,
                                  request_form, verify_form_clause)
from prepare_public_event_evidence import text_fragment
from prepare_statutory_rules import (HOSTS, ITEM, SOURCE, SUBITEM, UPPER_ITEM, article_digest, article_nodes,
                                     heading_dates, source_body)


SOURCES = {family['id']: family for family in json.loads(SOURCE.read_bytes())['families'] if family['format'] != 'amendment'}
PUBLIC_WORKERS = BoundedSemaphore(3)
MAX_CLAUSES = 30
ARTICLE = re.compile(r'[0-9]{1,4}(?:-[0-9]{1,4}){0,2}(?:의[0-9]{1,4})?')


def indexed_edition(client, batch_id, family, task):
    if not batch_id or not SHA.fullmatch(batch_id):
        return None
    filters = {'version_id': 'eq.' + task['version']} if task.get('version') else {}
    as_of = task['as_of']
    rows = reader_rows(client, 'kdp_rag_versions', 'version_id,title,published_on,effective_on,source_url,details',
                       batch_id='eq.' + batch_id, kind='eq.regulation', series='eq.' + family['id'],
                       available_on='lte.' + as_of, effective_on='lte.' + as_of,
                       order='effective_on.desc,available_on.desc,version_id.desc', limit='1', **filters)
    if len(rows) != 1:
        return None
    row, = rows
    edition = next((item for item in family['editions'] if item['id'] == row['version_id']), None)
    if (edition and source_body(family, edition) == row['source_url'] and
            (row['title'], row['details'].get('number'), row['published_on'], row['effective_on']) ==
            (family['title'], edition['number'], edition['publishedOn'], edition['effectiveOn'])):
        return edition


def currently_effective(family, as_of, request):
    wrapper = request(family['currentUrl'])
    title, number, published, effective = heading_dates(wrapper)
    if title != family.get('originTitle', family['title']) or max(published, effective) > as_of:
        raise ValueError('official_rule_identity_unverified')
    root = parse_html(wrapper)
    seq_name = 'admRulSeq' if family['format'] == 'administrative' else 'lsiSeq'
    sequence = {node.get('value', '') for node in root.xpath('//input[@name=$seq]', seq=seq_name)}
    effective_dates = {node.get('value', '') for node in root.xpath('//input[@name="efYd"]')}
    if (len(sequence) != 1 or not re.fullmatch(r'[0-9]{5,15}', token := sequence.pop()) or
            effective_dates != {effective.replace('-', '')}):
        raise ValueError('official_rule_version_unverified')
    registered = next((item for item in family['editions'] if
                       (str(item['sequence']), item['number'], item['publishedOn'], item['effectiveOn']) ==
                       (token, number, published, effective)), None)
    return registered or {'sequence': token, 'number': number, 'publishedOn': published, 'effectiveOn': effective}


def split_clauses(title, nodes):
    paragraph = item = subitem = None
    for index, node in enumerate(nodes):
        excerpt = words(node)
        body = excerpt[len(title):].lstrip() if index == 0 and excerpt.startswith(title) else excerpt
        if marker := UPPER_ITEM.match(body):
            paragraph, item, subitem = str(int(unicodedata.numeric(marker[1]))), None, None
        elif marker := ITEM.match(body):
            item, subitem = marker[1], None
        elif marker := SUBITEM.match(body):
            subitem = marker[1]
        yield node, excerpt, {'paragraph': paragraph, 'item': item, 'subitem': subitem}


def exact_clause_rows(root, title, nodes, clause, source):
    selected = [(node, text, labels) for node, text, labels in split_clauses(title, nodes) if
                all(labels[key] == value for key, value in clause.items()) and
                not ('item' in clause and 'paragraph' not in clause and labels['paragraph'])]
    if not selected or len(selected) > MAX_CLAUSES:
        return [], len(selected)
    tree = root.getroottree()
    blocks = source_blocks(root)
    proofs = []
    for node, excerpt, labels in selected:
        path = tree.getpath(node)
        if not XPATH.fullmatch(path) or not 1 <= len(excerpt) <= 1800:
            continue
        starts = [excerpt] if len(excerpt) <= 160 else [excerpt[:end].rsplit(' ', 1)[0] for end in (155, 110, 70)]
        anchors = [{'anchor': [start]} for start in starts]
        preceding = node.getprevious()
        if preceding is not None and preceding.tag == 'p':
            tail = ' '.join(words(preceding).split()[-9:])
            if tail:
                anchors.extend({'anchor': [start], 'prefix': tail} for start in starts)
        for anchor in anchors:
            fragment = text_fragment(anchor)
            if locator_state(root, blocks, (path,), fragment)['state'] == 'matched':
                proofs.append({'url': source + fragment, 'xpath': path, 'excerpt': excerpt, **labels})
                break
    return proofs, len(selected) - len(proofs)


def verify_article(family, edition, article, clause, request):
    source = source_body(family, edition)
    raw = request(source)
    if heading_dates(raw) != (family.get('originTitle', family['title']), edition['number'],
                              edition['publishedOn'], edition['effectiveOn']):
        raise ValueError('official_rule_identity_unverified')
    root = parse_html(raw)
    result = article_nodes(root).get(article)
    if not result:
        return None
    title, nodes = result
    if expected := edition.get('articleDigests', {}).get(article):
        if article_digest(nodes) != expected:
            raise ValueError('official_rule_digest_changed')
    rows, missing = exact_clause_rows(root, title, nodes, clause, source)
    if rows:
        return {'authority': '국가법령정보센터', 'title': family['title'] + ' · ' + title, 'number': edition['number'],
                'published_on': edition['publishedOn'], 'effective_on': edition['effectiveOn'],
                'article_sha256': article_digest(nodes), 'version_id': edition.get('id'),
                'sha256': sha256(raw).hexdigest(), 'url': source, 'rows': rows, 'unverified_rows': missing}


def request_law(url):
    return fetch(url, 8 * 1024 * 1024, allowed=HOSTS)


def fill_form_clause(client, task, central, article, clause, request, focus):
    batch_id = central.get('batch_id')
    if not batch_id or not central.get('checked_on') or task['as_of'] > central['checked_on']:
        return 'edition_unverified', None
    if clause or not FORM_ARTICLE.fullmatch(article):
        return 'no_verified_row', None
    sources = [row for row in central['rows'] if row['article'] == article and row.get('location', {}).get('format') == 'PDF'
               and (focus or row['content_kind'] == 'location_only')]
    if not sources or len({row['version_id'] for row in sources}) != 1 or (not focus and len(sources) != 1):
        return 'no_verified_row', None
    edition = indexed_form_edition(client, batch_id, task)
    if not edition or edition['version_id'] != sources[0]['version_id']:
        return 'edition_unverified', None
    verified = verify_form_clause(edition, article, sources[0], request, focus)
    return ('verified' if verified else 'no_verified_row'), verified


def review_rule(client, task, *, request=request_law, form_request=request_form):
    focus = task.get('review_focus') if isinstance(task, dict) else None
    if focus is not None:
        if focus != TREASURY_FOCUS:
            raise ValueError('invalid_rag_query')
        task = {key: value for key, value in task.items() if key != 'review_focus'}
    params = filters_for(task)
    if params['p_kind'] != 'regulation' or not params['p_article'] or not params['p_series']:
        raise ValueError('invalid_rag_query')
    if focus and (params['p_series'], params['p_article']) != ('fss-form', '3-4-2'):
        raise ValueError('invalid_rag_query')
    central = search(client, task)
    usable = [row for row in central['rows'] if row['content_kind'] in {'official_text', 'excerpt', 'table_fields'}
              and row.get('source_sha256') and (not focus or matches_treasury_guidance(row['body']))]
    if central['state'] == 'batch_changed' or task.get('planned') or usable:
        if focus:
            return {**central, 'rows': usable}
        return central
    family = SOURCES.get(params['p_series'])
    article, as_of = params['p_article'], params['p_as_of']
    today = datetime.now(KST).date().isoformat()
    is_form = params['p_series'] == 'fss-form'
    if (not is_form and (not family or not ARTICLE.fullmatch(article))) or as_of > today:
        return central

    if not PUBLIC_WORKERS.acquire(timeout=8):
        return {**central, 'official_state': 'busy'}
    started = perf_counter()
    try:
        batch_id = central.get('batch_id')
        if is_form:
            state, verified = fill_form_clause(client, task, central, article, params.get('clause', {}), form_request, focus)
        else:
            edition = None
            if as_of == today and not task.get('version'):
                edition = currently_effective(family, as_of, request)
            elif central.get('checked_on') and as_of <= central['checked_on']:
                edition = indexed_edition(client, batch_id, family, task)
            if not edition:
                return {**central, 'official_state': 'edition_unverified'}
            verified = verify_article(family, edition, article, params.get('clause', {}), request)
            state = 'verified' if verified else 'no_verified_row'
        current = active_batch(client)
        if batch_id != (current['batch_id'] if current else None):
            return {'state': 'batch_changed', 'rows': []}
        return {**central, **({'rows': usable} if focus else {}), 'official_state': state,
                **({'official_rule': verified} if verified else {}), 'official_ms': round((perf_counter() - started) * 1000)}
    except (CollectionError, ValueError, OverflowError):
        return {**central, 'official_state': 'unavailable', 'official_ms': round((perf_counter() - started) * 1000)}
    finally:
        PUBLIC_WORKERS.release()
