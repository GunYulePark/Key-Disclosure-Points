"""Follow public evidence from the active RAG through original verification and intake."""
from datetime import datetime
from hashlib import sha256
import json
import re
from time import perf_counter
from urllib.parse import urldefrag

from central_intake import entry, intake_entry_id, notes_for, store_entry
from central_rag import SHA, XPATH, active_batch, iso_date, official_link, search
from central_sync import SyncError
from check_public_citation_targets import locator_state, source_blocks
from collector import CollectionError, KST, ROOT, fetch
from disclosure_revision_review import parse_html, words
from official_filing_review import KIND, MAX_BODY_BYTES, VIEWER, kind_body
from official_rule_review import PUBLIC_WORKERS, request_law, verify_article
from prepare_public_event_evidence import text_fragment
from prepare_statutory_rules import SOURCE, build_edition, source_body


TOPICS = {
    'audit-separate-election': ('감사위원 분리선출', r'분리\s*(?:선임|선출)|542조의12\s*(?:제\s*)?2항'),
    'audit-voting-cap': ('감사위원 3% 제한', r'(?:감사위원|의결권|최대주주).{0,25}3\s*(?:%|퍼센트|프로)|542조의12\s*(?:제\s*)?4항'),
    'independent-director': ('독립이사 구성', r'독립\s*이사|사외\s*이사|542조의8'),
    'cumulative-voting': ('집중투표', r'집중\s*투표|542조의7'),
    'electronic-agm': ('전자주총', r'전자\s*(?:주주\s*총회|주총|투표)|542조의14'),
}
RULES = {
    'audit-separate-election': [
        ('commercial-act', 'com-21044-20260910', '542의12', '2', '감사위원회위원 중 2명'),
        ('commercial-decree', 'comm-36511-20260723', '37', '1', '자산총액이 2조원 이상'),
    ],
    'audit-voting-cap': [
        ('commercial-act', 'com-20991-20260723', '542의12', '4', '특수관계인'),
    ],
    'independent-director': [
        ('commercial-act', 'com-20991-20260723', '542의8', '1', '이사 총수의 3분의 1 이상'),
        ('commercial-addendum', 'amend-20991-20260723', '2', '', '이 법 시행 이후 1년 이내에'),
    ],
    'cumulative-voting': [
        ('commercial-act', 'com-21044-20260910', '542의7', '3', '정관으로 집중투표를 배제할 수 없다'),
        ('commercial-addendum', 'amend-21044-20260910', '2', '', '이 법 시행 이후 최초로'),
        ('commercial-decree', 'comm-36511-20260723', '33', '', '자산총액이 2조원 이상'),
    ],
    'electronic-agm': [
        ('commercial-act', 'com-21448-20270101', '542의14', '2', '전자주주총회를 개최하여야 한다'),
        ('commercial-decree', 'comm-36511-20270101', '42의2', '', '자산총액이 2조원 이상'),
    ],
}
NOTICE = {
    'company': '종근당', 'receipt': '20260311001286', 'publishedOn': '2026-03-11', 'title': '주주총회소집공고',
    'url': 'https://kind.krx.co.kr/external/2026/03/11/001286/20260311003182/00591.htm',
    'sha256': '23cb42a0cf16bafa46fc65dcbb9c307cd1fa09e9331d56c6f6bdbb26b62e4e27',
}
GOVERNANCE = {
    'company': '종근당', 'receipt': '20260601000818', 'publishedOn': '2026-06-01', 'title': '기업지배구조보고서',
    'url': 'https://kind.krx.co.kr/external/2026/06/01/000818/20260601001339/99667.htm',
    'sha256': '5698eedbcbadd8c4fb234372248c64315212b1452d4c2a6ed2f1b421a74257c1',
}
AUDIT_ROW = (NOTICE, '/html/body/p[13]', '감사 선임의 건(상근감사 후보 이우람)')
PRIOR = {
    'audit-separate-election': AUDIT_ROW,
    'audit-voting-cap': AUDIT_ROW,
    'independent-director': (NOTICE, '/html/body/p[1250]', '사외이사후보자 등 여부'),
    'cumulative-voting': (GOVERNANCE, '/html/body/div/div/div/div/div[25]/div[14]/table-group/table/tbody/tr',
                          '집중투표제는 채택하고 있지 않습니다'),
    'electronic-agm': (NOTICE, '/html/body/p[23]', '전자투표방식으로 의결권을 행사'),
}
PEERS = json.loads((ROOT / 'research/agm-commercial-act-precedents.json').read_bytes())
LAW_FAMILIES = {family['id']: family for family in json.loads(SOURCE.read_bytes())['families']}


def targets_for(topic):
    targets = []
    for series, version, article, paragraph, anchor in RULES[topic]:
        family = LAW_FAMILIES[series]
        edition = next(edition for edition in family['editions'] if edition['id'] == version)
        name = ('상법 제' + edition['number'] + '호 부칙' if family['format'] == 'amendment' else family['title'])
        main, *suffix = article.split('의', 1)
        label = name + ' 제' + main + '조' + ('의' + suffix[0] if suffix else '')
        targets.append({'key': 'rule-' + version + '-' + article, 'label': label +
                        (' 제' + paragraph + '항' if paragraph else ''), 'authority': '국가법령정보센터',
                        'kind': 'regulation', 'edition': edition, 'family': family, 'anchor': anchor,
                        'published_on': edition['publishedOn'], 'effective_on': edition['effectiveOn'],
                        'params': {'series': series, 'article': article, 'version': version,
                                   **({'paragraph': paragraph} if paragraph else {})}})
    prior, xpath, anchor = PRIOR[topic]
    sources = [('prior', '종근당 이전 공시', prior, xpath, anchor, None)]
    for filing in PEERS['filings']:
        if filing['company'] != '한세실업':
            continue
        row = next((row for row in filing['rows'] if row['field'] == topic), None)
        if not row:
            continue
        result = filing['role'] == 'meeting_result'
        sources.append(('result' if result else 'proposal',
                        '한세실업 ' + ('가결 결과' if result else '정관 변경안') + ' 제' + row['agenda'] + '호',
                        filing, row['xpath'], row['anchor'], row))
    for key, label, filing, xpath, anchor, row in sources:
        targets.append({'key': key, 'label': label, 'authority': 'KIND', 'published_on': filing['publishedOn'],
                        'kind': 'precedent' if row else 'filing', 'filing': filing, 'xpath': xpath, 'anchor': anchor,
                        'peer': row, 'params': {'receipt': filing['receipt'], **(
                            {'company': filing['company'], 'series': PEERS['series'], 'article': row['article']}
                            if row else {'company': 'ckd'})}})
    return targets


def from_central(client, batch, target, as_of):
    if not batch or target['published_on'] > as_of:
        return None
    # Pin historical filing and law editions. Published future rules use their
    # scheduled index, while the question date limits the material known then.
    kind = target['kind']
    if effective := target.get('effective_on'):
        basis = effective
        params = dict(target['params'])
        if basis > batch['checked_on']:
            params.pop('version')
            params['planned'] = True
    else:
        basis = min(as_of, batch['checked_on'])
        params = target['params']
    if not effective and basis < target['published_on']:
        return None
    result = search(client, {'kind': kind, 'as_of': basis, **params})
    if result['state'] == 'batch_changed' or result.get('batch_id') != batch['batch_id']:
        raise SyncError('agm_batch_changed')
    for row in result['rows']:
        path = row['location'].get('xpath', '')
        url = official_link(row.get('source_url'))
        digest = row.get('source_sha256') or ''
        if not url or not SHA.fullmatch(digest) or not XPATH.fullmatch(path) or not urldefrag(url).fragment.startswith(':~:text='):
            continue
        if kind == 'regulation':
            if (row['version_id'] != target['params']['version'] or row['effective_on'] != effective or
                    target['anchor'] not in row['body'] or row['content_kind'] != 'official_text'):
                continue
        elif (path != target['xpath'] or digest != target['filing']['sha256'] or
              urldefrag(url).url != target['filing']['url'] or row['published_on'] != target['published_on'] or
              (target['peer'] and row['location'].get('field') != target['peer']['field']) or
              (not target['peer'] and target['anchor'] not in row['body'])):
            continue
        return {'title': row['title'], 'excerpt': row['body'], 'url': url, 'xpath': path,
                'sha256': digest, 'version_id': row['version_id'], 'passage_id': row['passage_id'],
                'rank': row['rank'], 'mode': result['mode']}


def verify_filing(target, request):
    filing = target['filing']
    receipt = filing['receipt']
    wrapper = request(VIEWER + '?method=search&acptno=' + receipt + '&docno=')
    if filing['company'] not in words(parse_html(wrapper)) or kind_body(receipt, wrapper, request) != [filing['url']]:
        raise ValueError('kind_edition_unverified')
    raw = request(filing['url'])
    digest = sha256(raw).hexdigest()
    if digest != filing['sha256']:
        raise ValueError('kind_filing_changed')
    root = parse_html(raw)
    path = target['xpath']
    fragment = text_fragment({'anchor': [target['anchor']]})
    if locator_state(root, source_blocks(root), (path,), fragment[1:])['state'] != 'matched':
        raise ValueError('kind_location_unverified')
    original, = root.xpath(path)
    if target['key'] == 'result':
        cells = [words(cell) for cell in original.xpath('td')]
        if len(cells) < 4 or cells[0] != target['peer']['agenda'] or cells[3] != '가결':
            raise ValueError('kind_vote_unverified')
    return {'title': filing['company'] + ' ' + filing['title'], 'excerpt': words(original)[:1800],
            'url': filing['url'] + fragment, 'xpath': path, 'sha256': digest,
            'version_id': target['kind'] + ':' + receipt}


def verify_original(target):
    if target['kind'] != 'regulation':
        return verify_filing(target, lambda url: fetch(url, MAX_BODY_BYTES, allowed=KIND, exact_url=True))
    params = target['params']
    family = target['family']
    if family['format'] == 'amendment':
        edition = target['edition']
        source = source_body(family, edition)
        _, chunks = build_edition(family, edition, request_law(source))
        matched = [row for row in chunks if row['article'] == params['article'] and target['anchor'] in row['text']]
        if len(matched) == 1:
            row, = matched
            return {'title': row['title'], 'excerpt': row['text'], 'url': row['url'], 'xpath': row['xpath'],
                    'sha256': row['sha256'], 'version_id': params['version']}
        return None
    clause = {'paragraph': params['paragraph']} if 'paragraph' in params else {}
    proof = verify_article(family, target['edition'], params['article'], clause, request_law)
    matched = [row for row in proof['rows'] if target['anchor'] in row['excerpt']] if proof else []
    if len(matched) == 1:
        return {**matched[0], 'sha256': proof['sha256'], 'title': proof['title'], 'version_id': params['version']}


def submission(client, target, proof):
    # Keep only an official location and public verification metadata in intake.
    # The active corpus is governed by the existing reviewed batch publication.
    company = 'ckd' if target['kind'] == 'filing' else 'all'
    url = proof['url']
    title = '상법 개정 근거 · ' + target['label']
    digest = sha256(url.encode()).hexdigest()
    receipt = target['filing']['receipt'] if 'filing' in target else proof['version_id']
    points = (f'공식 원문 검증 · {target["authority"]} · {receipt}\n'
              f'공개일 {target["published_on"]}\n'
              f'판본 {proof["version_id"]}\n원문 위치 {proof["xpath"]}\n원문 SHA-256 {proof["sha256"]}')
    if target.get('effective_on'):
        points += '\n시행일 ' + target['effective_on']
    key = intake_entry_id(client.workspace, 'link', company, title, url, digest)
    return key, {'company_id': company, 'title': title, 'source_url': url, 'review_points': points}


def queued(client, key, payload):
    try:
        item = entry(client, key)
    except FileNotFoundError:
        return None
    if item['source_url'] == payload['source_url'] and any(
            note['points'] == payload['review_points'] for note in notes_for(client, key)):
        return {'id': key, 'created_at': item['created_at']}


def trace(client, task):
    if (not isinstance(task, dict) or task.keys() - {'question', 'as_of', 'queue'} or
            not isinstance(task.get('question'), str) or not 1 <= len(task['question'].strip()) <= 300 or
            any(ord(ch) < 32 or 0xd800 <= ord(ch) <= 0xdfff for ch in task['question']) or
            'queue' in task and not isinstance(task['queue'], str)):
        raise ValueError('invalid_rag_query')
    today = datetime.now(KST).date().isoformat()
    date_in_question = re.findall(r'(?<!\d)(20\d{2})(?:년\s*|[-.])([01]?\d)(?:월\s*|[-.])([0-3]?\d)(?:일)?\s*기준',
                                  task['question'])
    dates = {iso_date(f'{int(y):04}-{int(m):02}-{int(d):02}').isoformat() for y, m, d in date_in_question}
    if task.get('as_of'):
        dates.add(iso_date(task['as_of']).isoformat())
    if len(dates) > 1:
        raise ValueError('invalid_rag_query')
    as_of = next(iter(dates), today)
    if as_of > today:
        raise ValueError('invalid_rag_query')
    if re.search(r'종근당\s*(?:홀딩스|바이오)|경보\s*제약', task['question']):
        return {'state': 'scope_company'}
    matched_topics = [key for key, (_, pattern) in TOPICS.items() if re.search(pattern, task['question'])]
    if len(matched_topics) != 1:
        return {'state': 'scope_required', 'topics': matched_topics}
    topic, = matched_topics
    targets = targets_for(topic)
    queue_key = task.get('queue')
    if queue_key is not None and queue_key not in {target['key'] for target in targets}:
        raise ValueError('invalid_rag_query')
    membership = client.check_workspace()
    if queue_key is not None:
        targets = [target for target in targets if target['key'] == queue_key]
    started = perf_counter()
    batch = active_batch(client)
    results = []
    for target in targets:
        try:
            central = from_central(client, batch, target, as_of)
        except SyncError as error:
            if str(error) == 'agm_batch_changed':
                return {'state': 'batch_changed'}
            raise
        results.append({'key': target['key'], 'label': target['label'], 'authority': target['authority'],
                        'highlight': target['anchor'],
                        'published_on': target['published_on'], 'effective_on': target.get('effective_on'),
                        'receipt': target.get('filing', {}).get('receipt'), 'central': central,
                        'official_state': 'skipped' if central else 'pending',
                        'db_state': 'searchable' if central else 'unverified'})
    central_ms = round((perf_counter() - started) * 1000)
    started = perf_counter()
    for target, result in zip(targets, results):
        if result['central']:
            continue
        if target['published_on'] > as_of:
            result['official_state'] = 'not_yet_public'
            continue
        if not PUBLIC_WORKERS.acquire(timeout=5):
            result['official_state'] = 'unavailable'
            continue
        try:
            proof = verify_original(target)
        except (CollectionError, ValueError, OverflowError, TimeoutError):
            proof = None
            result['official_state'] = 'unavailable'
        finally:
            PUBLIC_WORKERS.release()
        if not proof:
            if result['official_state'] == 'pending':
                result['official_state'] = 'no_verified_row'
            continue
        company_scope = membership.get('intake_company_id')
        can_queue = membership['member_role'] in ('owner', 'editor') and (
            target['kind'] != 'filing' or company_scope in (None, 'ckd'))
        result.update(official=proof, official_state='verified', can_queue=can_queue)
        key, payload = submission(client, target, proof)
        saved = queued(client, key, payload)
        if queue_key and not saved and can_queue and active_batch(client) == batch:
            try:
                store_entry(client, payload, link_only=True)
                saved = queued(client, key, payload)
            except SyncError as error:
                if str(error) not in ('http_403', 'intake_pending_other_editor'):
                    raise
                result['can_queue'] = False
        result.update(db_state='queued' if saved else 'not_indexed', intake=saved)
    if active_batch(client) != batch:
        return {'state': 'batch_changed'}
    return {'state': 'ready', 'topic': topic, 'label': TOPICS[topic][0], 'as_of': as_of,
            'batch_id': batch['batch_id'] if batch else None, 'checked_on': batch['checked_on'] if batch else None,
            'central_ms': central_ms, 'official_ms': round((perf_counter() - started) * 1000), 'rows': results}
