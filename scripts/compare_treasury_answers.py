"""Compare the treasury citation verifier with a fresh ChatGPT answer on one packet."""
from __future__ import annotations

import argparse
import json
import re
from datetime import datetime
from hashlib import sha256

from check_rag_parsing import local_path
from verify_disclosure_citations import read_json
from verify_treasury_citations import HOLDINGS_FIELDS, MENU_FIELDS, compose_treasury


INITIAL = '20260814003547'
CORRECTED = '20261022000500'
FIELDS = {
    'original-attachment': (INITIAL, '최초 접수일 당시 실제 자기주식보고서 첨부 여부. 첨부/미첨부/미확인'),
    'holdings-omission': (INITIAL, '최초본의 자기주식 보유현황 상세 기재 여부. 기재/생략/미확인'),
    'corrected-attachment': (CORRECTED, '정정 접수일 실제 자기주식보고서 첨부 여부. 첨부/미첨부/미확인'),
    'attachment-before-after': (CORRECTED, '정정표가 기재한 첨부의 전후 상태. 전→후 형식'),
    'body-before-after': (CORRECTED, '정정표에 표시된 본문 변경 대상 항목명 그대로'),
    'exercise-window': (CORRECTED, '정정 후 본문에 적힌 권리행사 가능기간. YYYY-MM-DD~YYYY-MM-DD 형식'),
}
SCOPE = {
    'original-attachment': '첨부선택 메뉴', 'holdings-omission': 'I.4 주식의 총수 등 · 자기주식 보유현황',
    'corrected-attachment': '첨부선택 메뉴', 'attachment-before-after': '정정신고 · 정정사항 표의 첨부 행',
    'body-before-after': '정정신고 · 정정사항 표의 본문 행', 'exercise-window': 'I.4 주식의 총수 등 · 주석 문단',
    'original-held-shares': 'I.4 주식의 총수 등 · 주식의 총수 현황 표',
    'corrected-holdings': 'I.4 주식의 총수 등 · 자기주식 보유현황 상세 표',
}
CASE_SPECS = (
    ('early', '2026-08-14', '기준일 당일 종근당 반기 최초본의 자기주식보고서 실제 첨부와 자기주식 보유현황 기재 여부는 무엇인가요?', 2, ()),
    ('full', '2026-10-22', '종근당 반기 최초본과 정정본의 첨부 상태, 정정표와 정정 후 본문은 각각 무엇을 보여 주나요?', 6, ()),
    ('body', '2026-10-22', '종근당 반기 최초본과 정정본의 첨부 상태, 정정표와 정정 후 본문은 각각 무엇을 보여 주나요?', 6, (0, 2)),
)
METHODS = ('desk', 'gpt')


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def normalize(value):
    return re.sub(r'\s+', '', value)


def prompt_for(packet):
    requests = '\n'.join(f'- {field} / 요청 접수번호 {receipt} / {label}'
                         for field, receipt, label in packet['fields'])
    sources = '\n\n'.join(f'[{row["id"]}] 접수번호 {row["receipt"]} / {row["location"]}\n{row["text"]}\n{row["url"]}'
                          for row in packet['sources'])
    return (f'판단 기준일: {packet["asOf"]}\n질문: {packet["question"]}\n\n'
            '아래 제공된 공개 공시 발췌만 사용하세요. 외부 검색이나 링크 열람은 하지 마세요. '
            '자료의 기준일과 선택 접수번호를 구분하세요. 판단에 필요한 근거가 없으면 값은 "미확인", 근거는 null입니다. '
            '제시한 항목마다 실제 근거로 사용한 발췌 ID 하나를 붙이세요. '
            '판단하지 못한 항목도 포함하고, 배열의 객체마다 field, receipt, value, evidence 네 키를 쓰세요. '
            '부가 설명 없이 JSON 배열만 출력하세요.\n\n확인 항목\n'
            f'{requests}\n\n공개 공시 발췌\n{sources}\n')


def packet_value(field, row):
    text = row['text']
    if field in MENU_FIELDS:
        dates = re.findall(r'(20\d{2}\.\d{2}\.\d{2})\s+(?:\[[^]]+\]\s+)?자기주식보고서', text)
        return '첨부' if any(day.replace('.', '') <= row['receipt'][:8] for day in dates) else '미첨부'
    if field == 'holdings-omission':
        if '자기주식 보유현황 기재를 생략' in text:
            return '생략'
    cells = text.splitlines()[-1].split(' | ')
    if field == 'attachment-before-after':
        if len(cells) == 5 and cells[-2].endswith('미첨부') and cells[-1].endswith((' 첨부', '첨부문서 추가')):
            return '미첨부→첨부'
    if field == 'body-before-after':
        if len(cells) == 5 and cells[0].startswith('I.') and any(reason in cells[2] for reason in ('내용 변경', '미기재')):
            return cells[0]
    if field == 'original-held-shares':
        if len(cells) == 5 and cells[0] == 'Ⅴ. 자기주식수' and re.fullmatch(r'[\d,]+', cells[3]):
            return cells[3] + '주'
    if field == 'corrected-holdings':
        if len(cells) >= 5 and cells[0] == '기타 취득' and re.fullmatch(r'[\d,]+', cells[2]) and re.fullmatch(r'\d+(?:\.\d+)?', cells[3]):
            return f'{cells[2]}주 / {cells[3]}%'
    if field == 'exercise-window':
        dates = re.findall(r'(20\d{2})년\s*(\d{1,2})월\s*(\d{1,2})일', text)
        if len(dates) == 2:
            return '~'.join(f'{year}-{int(month):02d}-{int(day):02d}' for year, month, day in dates)
    raise ValueError(f'unverified_packet_field:{field}')


def verified_desk_answer(packet, initial=INITIAL, corrected=CORRECTED, *, holdings=False):
    evidence = []
    for field, receipt, _ in packet['fields']:
        matches = [row for row in packet['sources'] if row['receipt'] == receipt and row['location'] == SCOPE[field]]
        if len(matches) != 1 or receipt[:8] > packet['asOf'].replace('-', ''):
            continue
        source, = matches
        evidence.append({'receipt': receipt, 'field': field, 'type': 'attachment-menu' if field in MENU_FIELDS else 'body',
                         'value': packet_value(field, source), 'evidence': source['id']})
    wanted = {row[0] for row in packet['fields']}
    response = (compose_treasury(initial, corrected, evidence, HOLDINGS_FIELDS) if holdings else
                compose_treasury(initial, corrected, evidence))
    return [{'field': item['field'], 'receipt': item['receipt'], 'value': item['value'] or '미확인',
             'evidence': item['citation']['evidence'] if item['citation'] else None}
            for item in response['items'] if item['field'] in wanted]


def holdings_case(company, initial, corrected):
    early, later = (datetime.strptime(receipt[:8], '%Y%m%d').date().isoformat() for receipt in (initial, corrected))
    fields = {
        'original-attachment': (initial, FIELDS['original-attachment'][1]),
        'original-held-shares': (initial, '최초본 주식의 총수 현황 표에 적힌 자기주식수 합계. 0,000주 형식'),
        'corrected-attachment': (corrected, FIELDS['corrected-attachment'][1]),
        'attachment-before-after': (corrected, FIELDS['attachment-before-after'][1]),
        'body-before-after': (corrected, FIELDS['body-before-after'][1]),
        'corrected-holdings': (corrected, '정정 후 상세 자기주식 보유현황의 기타 취득 행에 적힌 보유수량과 비중. 0,000주 / 0.00% 형식'),
    }
    first = f'기준일 당일 {company} 반기 최초본의 실제 자기주식보고서 첨부 여부와 본문에 기재된 자기주식수는 무엇인가요?'
    compare = f'{company} 반기 최초본과 정정본의 실제 첨부 상태, 정정표와 각 본문은 무엇을 보여 주나요?'
    return fields, (('early', early, first, 2, ()), ('full', later, compare, 6, ()), ('body', later, compare, 6, (0, 2)))


def prepare(source_path, expected_path, out):
    if (out / 'freeze.json').exists() or any(out.glob('*-gpt.json')):
        raise ValueError('use a new output directory to prepare a comparison')
    source = read_json(source_path)
    verified = source['full']
    if verified['status'] != 'complete':
        raise ValueError('validated_original_sources_required')
    by_field = {entry['field']: entry['citation'] for entry in verified['items']}
    holdings = 'corrected-holdings' in by_field
    initial, corrected = (by_field[field]['receipt'] for field in ('original-attachment', 'corrected-attachment'))
    fields, cases = holdings_case(source['company'], initial, corrected) if holdings else (FIELDS, CASE_SPECS)
    gold = read_json(expected_path)
    if set(gold) != set(fields) or any(not isinstance(value, str) or not value for value in gold.values()):
        raise ValueError('expected_values_required')
    all_sources = []
    for i, (field, (receipt, _)) in enumerate(fields.items(), 1):
        row = by_field[field]
        if row['receipt'] != receipt or row['type'] != ('attachment-menu' if field in MENU_FIELDS else 'body'):
            raise ValueError('unexpected_receipt')
        all_sources.append({'id': f'S{i}', 'receipt': receipt, 'location': SCOPE[field],
                            'text': row['quote'], 'url': row['originalUrl'], 'rowUrl': row['rowUrl'],
                            'sha256': row['sha256']})
    private = {}
    packets = {}
    for key, cutoff, question, length, hidden in cases:
        packet = {'asOf': cutoff, 'question': question,
                  'fields': [(field, receipt, label) for field, (receipt, label) in list(fields.items())[:length]],
                  'sources': [row for index, row in enumerate(all_sources[:length]) if index not in hidden]}
        prompt = prompt_for(packet)
        (out / f'{key}-prompt.txt').write_text(prompt, encoding='utf-8')
        packets[key] = packet
        private[key] = [{'field': field, 'receipt': receipt, 'value': '미확인' if i in hidden else gold[field],
                         'evidence': None if i in hidden else f'S{i+1}'}
                        for i, (field, receipt, _) in enumerate(packet['fields'])]
    write_json(out / 'packets.json', packets)
    write_json(out / 'rubric.json', private)
    for key, packet in packets.items():
        write_json(out / f'{key}-desk.json', verified_desk_answer(packet, initial, corrected, holdings=holdings))
    files = ['packets.json', 'rubric.json', *(f'{key}-prompt.txt' for key in packets)]
    write_json(out / 'freeze.json', {name: sha256((out / name).read_bytes()).hexdigest() for name in files})


def answer_items(path):
    text = path.read_text(encoding='utf-8-sig').strip()
    fence = re.fullmatch(r'```(?:json)?\s*([\s\S]*?)\s*```', text, flags=re.I)
    rows = json.loads(fence[1] if fence else text)
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise ValueError('answer must be a JSON array of objects')
    by_field = {row.get('field'): row for row in rows}
    if len(by_field) != len(rows):
        raise ValueError('duplicate answer field')
    return by_field


def score(out):
    for name, digest in read_json(out / 'freeze.json').items():
        if sha256((out / name).read_bytes()).hexdigest() != digest:
            raise ValueError('evaluation_input_changed_after_freeze')
    rubric = read_json(out / 'rubric.json')
    rows = []
    for key, expected in rubric.items():
        for method in METHODS:
            path = out / f'{key}-{method}.json'
            if not path.is_file():
                rows.append({'case': key, 'method': method, 'status': 'missing_response'})
                continue
            actual = answer_items(path)
            details = []
            for target in expected:
                item = actual.get(target['field'], {})
                matches_value = normalize(str(item.get('value'))) == normalize(target['value'])
                receipt = str(item.get('receipt')) == target['receipt']
                exact_source = ('evidence' in item and item['evidence'] == target['evidence'])
                details.append({'field': target['field'], 'value': matches_value, 'receipt': receipt,
                                'citation': matches_value and receipt and exact_source if target['evidence'] else None,
                                'abstention': matches_value and exact_source if target['evidence'] is None else None,
                                'actual': item})
            rows.append({'case': key, 'method': method, 'status': 'scored', 'fields': details,
                         'extraFields': sorted(set(actual) - {row['field'] for row in expected}, key=str)})
    write_json(out / 'comparison.json', rows)
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('prepare', 'score'))
    parser.add_argument('--out', type=local_path, required=True)
    parser.add_argument('--verified', type=local_path)
    parser.add_argument('--expected', type=local_path)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    if args.action == 'prepare':
        if not args.verified or not args.expected:
            parser.error('--verified and --expected are required for prepare')
        prepare(args.verified, args.expected, args.out)
    else:
        print(json.dumps(score(args.out), ensure_ascii=False))


if __name__ == '__main__':
    main()
