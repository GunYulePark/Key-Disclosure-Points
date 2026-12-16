"""Evaluate a private local question set through the development viewer's actual search route."""
from __future__ import annotations

import argparse
import getpass
import json
import math
import os
import statistics
from http.cookiejar import CookieJar
from time import perf_counter
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener

from central_rag import KEY, SHA, filters_for, official_link
from central_sync import NoRedirect
from check_form_revisions import publish
from check_rag_parsing import local_path


def validate(suite):
    if not isinstance(suite, dict) or suite.get('schemaVersion') != 1 or not isinstance(suite.get('cases'), list):
        raise ValueError('Use a version 1 evaluation case list')
    cases = suite['cases']
    ids = set()
    for case in cases:
        if not isinstance(case, dict) or not KEY.fullmatch(case.get('id', '')) or case['id'] in ids:
            raise ValueError('Each evaluation case needs a unique ID')
        ids.add(case['id'])
        filters_for(case.get('task'))
        required = case.get('required')
        if case.get('state') not in ('matched', 'no_evidence', 'outside_snapshot', 'no_scheduled_version') or not isinstance(required, list):
            raise ValueError(f'Invalid expectations for {case["id"]}')
        if (case['state'] == 'matched') != bool(required):
            raise ValueError(f'Set the expected evidence count for {case["id"]}')
        keys = set()
        for target in required:
            if (not isinstance(target, dict) or not KEY.fullmatch(target.get('passage_id', '')) or target['passage_id'] in keys
                    or not official_link(target.get('url')) or not SHA.fullmatch(target.get('sha256', ''))
                    or not (target.get('xpath') or type(target.get('page')) is int and target['page'] > 0)):
                raise ValueError(f'Each target needs a unique passage, official URL, source hash and exact location: {case["id"]}')
            keys.add(target['passage_id'])
    if not cases or len(cases) > 100:
        raise ValueError('Use between 1 and 100 evaluation cases')
    return cases


def score(case, result, elapsed):
    rows = result['rows']
    by_id = {row['passage_id']: (i, row) for i, row in enumerate(rows, 1)}
    if len(rows) != len(by_id) or len(rows) > 20:
        raise ValueError('Invalid returned candidate list')
    evidence = []
    for target in case['required']:
        match = by_id.get(target['passage_id'])
        if not match:
            evidence.append({'rank': None, 'citation': False, 'text': False})
            continue
        rank, row = match
        loc = row['location']
        citation = (row['source_url'] == target['url'] and row['source_sha256'] == target['sha256']
                    and all(loc.get(field) == target[field] for field in ('xpath', 'page') if field in target))
        evidence.append({'rank': rank, 'citation': citation,
                         'text': target.get('body_contains', '') in row['body']})
    task = case['task']
    allowed_versions = case.get('allowed_versions')
    scope = all(row['available_on'] <= task['as_of'] and (not task.get('receipt') or row['receipt'] == task['receipt'])
                and (allowed_versions is None or row['version_id'] in allowed_versions) for row in rows)
    passed = (result['state'] == case['state'] and scope and (bool(rows) if evidence else not rows)
              and all(item['citation'] and item['text'] for item in evidence))
    return {'id': case['id'], 'passed': passed, 'state': result['state'], 'mode': result.get('mode'),
            'elapsed_ms': round(elapsed * 1000), 'batch_id': result.get('batch_id'), 'scope': scope, 'evidence': evidence}


def summary(rows):
    positive = [row for row in rows if row['evidence']]
    negative = [row for row in rows if not row['evidence']]
    targets = [hit for row in positive for hit in row['evidence']]
    ranks = [[hit['rank'] or math.inf for hit in row['evidence']] for row in positive]
    times = sorted(row['elapsed_ms'] for row in rows)
    return {'case_pass': sum(row['passed'] for row in rows), 'cases': len(rows),
            'hit_at5': sum(min(rank) <= 5 for rank in ranks), 'all_required_at5': sum(max(rank) <= 5 for rank in ranks),
            'positive_cases': len(positive), 'recall_at20': sum(hit['rank'] is not None for hit in targets),
            'verified_citations': sum(hit['citation'] for hit in targets), 'expected_evidence': len(targets),
            'mrr_at20': round(sum(1 / min(rank) for rank in ranks) / len(ranks), 4) if ranks else None,
            'expected_empty_pass': sum(row['passed'] for row in negative), 'expected_empty_cases': len(negative),
            'median_ms': statistics.median(times), 'p95_ms': times[math.ceil(len(times) * 0.95) - 1],
            'generation_calls': 0}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('suite', type=local_path)
    parser.add_argument('--output', type=local_path, required=True)
    parser.add_argument('--port', type=int, default=8770)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error('Choose a valid loopback port')
    try:
        cases = validate(json.loads(args.suite.read_text(encoding='utf-8-sig')))
    except (ValueError, TypeError, OSError) as error:
        parser.error(str(error))
    if args.suite == args.output:
        parser.error('Use a separate file for the evaluation results')
    origin = f'http://127.0.0.1:{args.port}'
    opener = build_opener(NoRedirect(), HTTPCookieProcessor(CookieJar()))
    headers = {}

    def request(path, body=None):
        data = json.dumps(body).encode('utf8') if body is not None else None
        try:
            with opener.open(Request(origin + path, data=data, headers=headers), timeout=90) as response:
                return json.load(response)
        except HTTPError as error:
            raise SystemExit(f'Viewer request failed with HTTP {error.code} at {path}') from None

    state = request('/api/session')
    if state.get('mode') != 'supabase' or not state.get('csrf'):
        parser.error('Start the authenticated development viewer using the Intake action')
    headers.update({'Content-Type': 'application/json', 'Origin': origin, 'X-KDP-CSRF': state['csrf']})
    identifier = os.getenv('KDP_EVAL_LOGIN') or input('개발 검토실 아이디 또는 이메일: ').strip()
    password = os.getenv('KDP_EVAL_PASSWORD') or getpass.getpass('개발 검토실 비밀번호: ')
    signed_in = request('/api/session', {'identifier': identifier, 'password': password})
    del password
    if signed_in.get('signed_in') is not True:
        raise SystemExit('Development viewer authentication failed')
    by_mode = {}
    try:
        for mode in ('keyword', 'hybrid'):
            results = []
            for case in cases:
                started = perf_counter()
                result = request('/api/rag/search', {**case['task'], 'keyword_only': mode == 'keyword'})
                results.append(score(case, result, perf_counter() - started))
            by_mode[mode] = {'metrics': summary(results), 'cases': results}
    finally:
        request('/api/session/logout', {})
    batches = sorted({row['batch_id'] for data in by_mode.values() for row in data['cases'] if row['batch_id']})
    actual_modes = {row['mode'] for row in by_mode['hybrid']['cases'] if row['mode'] not in (None, 'filter')}
    report = {'batches': batches, 'stable_batch': len(batches) == 1, 'hybrid_modes': sorted(actual_modes), 'modes': by_mode}
    publish(report, args.output)
    print(json.dumps({'stable_batch': report['stable_batch'], 'hybrid_modes': report['hybrid_modes'],
                      **{mode: result['metrics'] for mode, result in by_mode.items()}}, ensure_ascii=False))
    if not report['stable_batch'] or actual_modes != {'hybrid'} or any(not item['passed'] for item in by_mode['hybrid']['cases']):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
