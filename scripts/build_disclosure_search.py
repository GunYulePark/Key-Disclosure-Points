"""Prepare local search texts and independently fixed evidence groups."""
from __future__ import annotations

import argparse
from datetime import date
import json

from check_disclosure_chunks import build_source
from check_rag_parsing import local_path
from disclosure_chunks import chunk_id, covers, origin_id, required_span, structure_chunks


def date_key(value):
    if date.fromisoformat(value).isoformat() != value:
        raise ValueError('invalid_search_date')
    return value


def prepare_source(source, metadata, *, cache=None):
    groups, parts = build_source(source, cache=cache)
    chunks = list(structure_chunks(groups, 512))
    ids = [chunk_id(source['id'], source['sha256'], 'structure-v1', chunk) for chunk in chunks]
    documents = [
        {'id': ident, 'source': source['id'], 'url': source['url'], 'sha256': source['sha256'],
         'title': metadata['title'], 'publishedOn': date_key(metadata['publishedOn']),
         **{key: metadata[key] for key in ('company', 'stockCode', 'receipt') if metadata.get(key)},
         **({'periodEnd': date_key(metadata['periodEnd'])} if metadata.get('periodEnd') else {}),
         'text': '\n'.join(parts[f.part].text[f.start:f.end] for f in chunk),
         'locations': [{'partId': f.part, 'spanId': origin_id(source['id'], source['sha256'], f),
                        **parts[f.part].location} for f in chunk]}
        for chunk, ident in zip(chunks, ids, strict=True)
    ]
    evidence = {}
    for check in source['checks']:
        required = [check['target'] + check.get('context', [])]
        required.extend([item] for item in check.get('linked', []))
        roles = []
        for items in required:
            spans = [required_span(parts, item) for item in items]
            matches = [ident for chunk, ident in zip(chunks, ids, strict=True) if covers(chunk, spans)]
            if not matches:
                raise ValueError(f'missing_verified_chunk:{source["id"]}:{check["id"]}')
            roles.append(matches)
        evidence[(source['id'], check['id'])] = roles
    return documents, evidence


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('manifest', type=local_path)
    cli.add_argument('questions', type=local_path)
    cli.add_argument('--cache', type=local_path, help='Read pinned HTML bytes from a SHA-256-named cache')
    args = cli.parse_args()
    sources = json.loads(args.manifest.read_text(encoding='utf-8'))
    plan = json.loads(args.questions.read_text(encoding='utf-8'))
    docs, labels = [], {}
    for source in sources:
        prepared, evidence = prepare_source(source, plan['sources'][source['id']], cache=args.cache)
        docs.extend(prepared)
        labels.update(evidence)
    if len({doc['id'] for doc in docs}) != len(docs):
        raise ValueError('duplicate_search_chunk')
    cases = []
    seen = set()
    for question in plan['questions']:
        groups = [group for ref in question.get('expected', []) for group in labels[tuple(ref)]]
        cutoff = date_key(question['asOf'])
        eligible = {doc['id'] for doc in docs if doc['publishedOn'] <= cutoff}
        if any(not set(group).issubset(eligible) for group in groups):
            raise ValueError(f'gold_after_cutoff:{question["id"]}')
        if question['id'] in seen or not question['text'].strip():
            raise ValueError('invalid_search_question')
        seen.add(question['id'])
        cases.append({'id': question['id'], 'text': question['text'], 'asOf': cutoff, 'groups': groups,
                      'cohort': question.get('cohort', 'development' if groups else 'cutoff'),
                      'forbiddenSources': question.get('forbiddenSources', []),
                      **({'outOfScopeSources': question['outOfScopeSources']} if 'outOfScopeSources' in question else {})})
    print(json.dumps({'chunks': docs, 'questions': cases}, ensure_ascii=False))


if __name__ == '__main__':
    main()
