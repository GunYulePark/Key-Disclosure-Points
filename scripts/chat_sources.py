"""Read bounded search matches using the signed-in workspace's existing grants and RLS."""
from __future__ import annotations

import re
import uuid
from urllib.parse import quote

from central_intake import ENTRY_COLUMNS, source_url
from evidence_cloud import reader_rows


def allowed_terms(value):
    if not isinstance(value, list) or len(value) > 12 or any(not isinstance(term, str) for term in value):
        raise ValueError('invalid_chat_query')
    return tuple(dict.fromkeys(term for term in value if re.fullmatch(r'[가-힣a-z0-9 -]{2,32}', term)))


def or_match(fields, terms):
    return '(' + ','.join(f'{field}.ilike.*{term}*' for term in terms for field in fields) + ')'


def in_ids(ids):
    return 'in.(' + ','.join(str(uuid.UUID(value)) for value in sorted(set(ids))) + ')'


def excerpt(value, terms):
    text = ' '.join((value or '').split())
    if not text:
        return ''
    positions = [i for term in terms if (i := text.lower().find(term)) >= 0]
    start = max(0, min(positions) - 95) if positions else 0
    end = min(len(text), start + 460)
    return ('…' if start else '') + text[start:end] + ('…' if end < len(text) else '')


def linked_source(label, url):
    if not url:
        return []
    try:
        return [dict(label=label, url=source_url(url))]
    except ValueError:
        return []


def library_anchors(client, terms):
    spans = reader_rows(client, 'kdp_evidence_spans',
                        'id,document_version_id,legacy_evidence_id,exact_text,location_note',
                        verification_status='eq.text_verified', limit='10', order='id.asc',
                        **{'or': or_match(('exact_text', 'location_note'), terms)})
    if not spans:
        return []
    versions = {row['id']: row for row in reader_rows(
        client, 'kdp_document_versions', 'id,document_id,version_label,published_on,effective_from,effective_to',
        id=in_ids(row['document_version_id'] for row in spans), processing_status='eq.ready')}
    if not versions:
        return []
    docs = {row['id']: row for row in reader_rows(
        client, 'kdp_documents', 'id,title,source_id', id=in_ids(row['document_id'] for row in versions.values()))}
    if not docs:
        return []
    approvals = {row['id']: row for row in reader_rows(
        client, 'kdp_sources', 'id,source_url', id=in_ids(row['source_id'] for row in docs.values()),
        transfer_approved='eq.true', rights_status='eq.permitted')}
    matches = []
    for span in spans:
        version = versions.get(span['document_version_id'])
        document = docs.get(version['document_id']) if version else None
        approval = approvals.get(document['source_id']) if document else None
        if not approval:
            continue
        detail = ' · '.join(filter(None, (
            version['version_label'], span['location_note'],
            '시행 ' + version['effective_from'] if version['effective_from'] else None,
            '적용 종료 ' + version['effective_to'] if version['effective_to'] else None,
        )))
        matches.append(dict(id=span['id'], title=document['title'], kind='central', text=excerpt(span['exact_text'], terms),
                            action=detail, location=detail, date=version['published_on'],
                            links=[dict(label='저장 원문 인용 위치', url='#viewer/' +
                                        quote(version['id'], safe='') + '/' + quote(span['legacy_evidence_id'], safe=''))]
                                  + linked_source('공식 원문', approval['source_url'])))
    return matches


def find_chat_sources(client, payload):
    if not isinstance(payload, dict) or payload.get('company') not in ('all', 'ckd', 'hold', 'kb'):
        raise ValueError('invalid_chat_query')
    terms = allowed_terms(payload.get('terms'))
    membership = client.check_workspace()
    if not terms:
        return []
    terms = terms[:6]
    selected = payload['company']
    assigned = membership.get('intake_company_id')
    company_filter = 'in.(all,ckd,hold,kb)'
    if assigned and selected not in ('all', assigned):
        company_filter = 'eq.all'
    elif company := assigned or (selected if selected != 'all' else None):
        company_filter = 'in.(all,' + company + ')'
    eligible = {'company_id': company_filter, 'and': '(or(kind.eq.text,stored_at.not.is.null))'}
    notes = reader_rows(client, 'kdp_intake_notes', 'id,intake_id,points,created_at', limit='12', order='created_at.desc,id.desc',
                        **{'or': or_match(('points',), terms)})
    entries = reader_rows(client, 'kdp_intake_entries', ENTRY_COLUMNS + ',body_text',
                          limit='14', order='created_at.desc,id.desc', **eligible,
                          **{'or': or_match(('title', 'body_text'), terms)})
    parents = ({row['id']: row for row in reader_rows(
        client, 'kdp_intake_entries', ENTRY_COLUMNS, id=in_ids(row['intake_id'] for row in notes), **eligible)} if notes else {})

    def material(item, evidence_id, text, label):
        basis = ' · '.join(filter(None, (label, item.get('rights_basis'))))
        item_id = str(uuid.UUID(item['id']))
        return dict(id=evidence_id, title=item['title'], kind='intake', text=text, action=basis,
                    company={'ckd': '종근당', 'hold': '종근당홀딩스', 'kb': '경보제약'}.get(item['company_id']),
                    links=[dict(label='중앙 접수 원문', url='#intake/' + item_id)]
                          + linked_source('접수 시 등록한 출처', item['source_url']),
                    intakePdfUrl='/api/intake/' + item_id + '/pdf' if item['kind'] == 'pdf' and item['stored_at'] else None)

    matches = [] if assigned else library_anchors(client, terms)
    for note in notes:
        if note['intake_id'] in parents and note['points']:
            matches.append(material(parents[note['intake_id']], note['id'], excerpt(note['points'], terms), '접수자가 작성한 검토 메모'))
    for item in entries:
        text = (excerpt(item.get('body_text'), terms) if item['kind'] == 'text' and item['origin_format'] == 'document' else
                '접수 제목과 등록 출처를 확인했습니다. 문서 내용은 원문을 열어 확인할 수 있습니다.')
        matches.append(material(item, item['id'], text, '접수 자료 · 적용 여부 확인 필요'))
    sites = reader_rows(client, 'kdp_reference_sites', 'url,title,note', limit='6',
                        **{'or': or_match(('title', 'note'), terms)})
    for site in sites:
        url = linked_source('등록된 참고 사이트', site['url'])
        if url:
            matches.append(dict(id=site['url'], title=site['title'], kind='intake',
                                text=excerpt(site['note'], terms) or '등록된 참고 사이트 주소입니다.', links=url))
    return matches[:12]
