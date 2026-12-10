"""Verify the original attachment menu and body citations for a DART correction."""
from __future__ import annotations

import argparse
import json
import re
from hashlib import sha256
from urllib.parse import parse_qs, quote, urlsplit

from check_rag_parsing import local_path
from collector import decode, fetch
from dart_sections import nodes, viewer_url
from treasury_attachment_review import ATTACHMENT, read_listing, report_url
from verify_disclosure_citations import answer_summary, cells_from, original_document, read_json, receipt_number, render, row_link


ORIGINAL_FIELDS = {'original-attachment': '최초 접수 당시 자기주식보고서 첨부',
                   'holdings-omission': '최초본의 자기주식 보유현황 기재'}
CORRECTION_FIELDS = {'corrected-attachment': '정정본의 자기주식보고서 첨부',
                     'attachment-before-after': '정정표의 첨부 전후',
                     'body-before-after': '정정표의 본문 변경',
                     'exercise-window': '정정 후 본문에 기재된 권리행사 가능기간'}
MENU_FIELDS = {'original-attachment', 'corrected-attachment'}
BODY_FIELDS = (set(ORIGINAL_FIELDS) | set(CORRECTION_FIELDS)) - MENU_FIELDS
HOSTS = {'dart.fss.or.kr'}


def normalized(text):
    return ' '.join(text.split())


def listing_evidence(raw, receipt, company, filed_as):
    from lxml import html

    history, attachments, digest = read_listing(raw, receipt, company, '반기보고서')
    if attachments is None:
        return history, None
    doc = html.fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
    menu, = doc.xpath('//select[@id="att"]')
    options = [normalized(item.text_content()) for item in menu.xpath('./option[@value!="null"]')]
    if not options:
        return history, None
    cutoff = history[receipt].isoformat()
    visible = [item for item in attachments if item['postedOn'] <= cutoff]
    if filed_as == 'original-attachment':
        if receipt != min(history) or any(other != receipt and day == history[receipt] for other, day in history.items()):
            return history, None
        value = f'{cutoff} 최초 접수 당시 자기주식보고서 첨부 ' + ('확인' if visible else '없음')
        attached = visible[0] if len(visible) == 1 else None
    else:
        if len(visible) != 1 or visible[0]['postedOn'] != cutoff or visible[0]['marker'] != '추가':
            return history, None
        attached = visible[0]
        value = f'{cutoff} [추가] 자기주식보고서 확인'
    url = report_url(receipt)
    return history, {'receipt': receipt, 'field': filed_as, 'type': 'attachment-menu', 'value': value,
                     'originalUrl': url, 'rowUrl': url + '#att', 'rowXPath': doc.getroottree().getpath(menu),
                     'linkLabel': 'DART 첨부선택 메뉴', 'sha256': digest, 'quote': ' · '.join(options),
                     'options': options, 'attachmentUrl': attached['url'] if attached else None}


def verify_attachment(url, request=fetch):
    from lxml import html

    query = parse_qs(urlsplit(url).query)
    receipt, = query['rcpNo']
    document, = query['dcmNo']
    main = decode(request(url, allowed=HOSTS))
    root = html.fromstring(main, parser=html.HTMLParser(no_network=True))
    option, = root.xpath('//select[@id="att"]/option[@selected]')
    if (parse_qs(option.get('value', '')) != query or ATTACHMENT not in re.sub(r'\s+', '', option.text_content())):
        raise ValueError('selected_attachment_mismatch')
    section, = (node for node in nodes(main) if node['rcpNo'] == receipt and node['dcmNo'] == document
                and re.sub(r'\s+', '', node['text']) == ATTACHMENT)
    target = viewer_url(section)
    raw = request(target, allowed=HOSTS)
    attachment = html.fromstring(decode(raw), parser=html.HTMLParser(no_network=True))
    if ATTACHMENT not in re.sub(r'\s+', '', attachment.text_content()):
        raise ValueError('attachment_heading_missing')
    return {'viewerUrl': target, 'sha256': sha256(raw).hexdigest(), 'selectedOption': normalized(option.text_content())}


def body_evidence(source, check, doc):
    receipt = receipt_number(source['url'])
    rule = check['id']
    if 'cells' in check:
        row, = (candidate for candidate in doc.xpath('//tr') if cells_from(candidate) == check['cells'])
        table, = row.xpath('ancestor::table[1]')
        if not any(cells_from(candidate) == check['headers'] for candidate in table.xpath('.//tr')):
            raise ValueError('correction_columns_unverified')
        quote_text = ' | '.join(check['cells'])
        target = row_link(source['url'], check['cells'], table.get('id', ''), correction=True)
        value = ('미첨부 → 첨부로 기재' if rule == 'attachment-before-after' else
                 f'{check["cells"][0]} · {check["cells"][2]}')
        detail = {'cells': check['cells']}
    else:
        excerpt = check['text']
        row, = (candidate for candidate in doc.xpath('//p|//div|//span|//td')
                if excerpt in normalized(candidate.text_content()) and
                all(excerpt not in normalized(child.text_content()) for child in candidate))
        quote_text = excerpt
        target = f'{source["url"]}#:~:text={quote(excerpt, safe="")}'
        value = '자기주식 보유현황 상세 기재 생략' if rule == 'holdings-omission' else excerpt
        detail = {'excerpt': excerpt, 'linkLabel': 'DART 원문 문단'}
    return {'receipt': receipt, 'field': rule, 'type': 'body', 'value': value, 'originalUrl': source['url'],
            'rowUrl': target, 'rowXPath': doc.getroottree().getpath(row), 'sha256': source['sha256'], 'quote': quote_text, **detail}


def compose_treasury(initial, corrected, evidence):
    results = []
    for receipt, fields in ((initial, ORIGINAL_FIELDS), (corrected, CORRECTION_FIELDS)):
        for field, label in fields.items():
            evidence_type = 'attachment-menu' if field in MENU_FIELDS else 'body'
            matches = [row for row in evidence if (row['receipt'], row['field'], row['type']) == (receipt, field, evidence_type)]
            citation = matches[0] if len(matches) == 1 else None
            results.append({'receipt': receipt, 'field': field, 'label': label,
                            'value': citation['value'] if citation else None, 'citation': citation})
    return answer_summary(results)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('manifest', 'cache', 'out'):
        parser.add_argument('--' + name, required=True, type=local_path)
    for name in ('company', 'initial', 'corrected', 'alternate'):
        parser.add_argument('--' + name, required=True)
    args = parser.parse_args()
    receipts = (args.initial, args.corrected, args.alternate)
    if len(set(receipts)) != 3 or not all(re.fullmatch(r'[0-9]{14}', receipt) for receipt in receipts):
        parser.error('provide three distinct DART receipts')
    args.out.mkdir(parents=True, exist_ok=True)
    args.cache.mkdir(parents=True, exist_ok=True)
    histories, menus = zip(*(listing_evidence(fetch(report_url(receipt), allowed=HOSTS), receipt, args.company, field)
                             for receipt, field in zip(receipts, ('original-attachment', 'corrected-attachment', 'corrected-attachment'), strict=True)),
                           strict=True)
    if (histories[0] != histories[1] or histories[1] != histories[2] or
            histories[1][args.corrected] != histories[2][args.alternate]):
        raise ValueError('filing_family_or_same_day_mismatch')
    initial_menu, corrected_menu, alternate_menu = menus
    if any(menu is None for menu in menus) or not corrected_menu['attachmentUrl']:
        raise ValueError('attachment_menus_unverified')
    attachment = verify_attachment(corrected_menu['attachmentUrl'])
    body = []
    for source in read_json(args.manifest):
        checks = [check for check in source['checks'] if check['id'] in BODY_FIELDS]
        if not checks:
            continue
        for check in checks:
            expected = args.initial if check['id'] in ORIGINAL_FIELDS else args.corrected
            if receipt_number(source['url']) != expected:
                raise ValueError('body_receipt_mismatch')
        raw = original_document(source, args.cache, refresh=True)
        body.extend(body_evidence(source, check, raw) for check in checks)
    complete = compose_treasury(args.initial, args.corrected, [*body, initial_menu, corrected_menu])
    no_menus = compose_treasury(args.initial, args.corrected, body)
    wrong_version = compose_treasury(args.initial, args.corrected, [*body, initial_menu, alternate_menu])
    results = {'full': complete, 'bodyOnly': no_menus, 'wrongSameDayMenu': wrong_version,
               'alternateMenu': alternate_menu, 'verifiedAttachment': attachment}
    (args.out / 'treasury-citation-verification.json').write_text(json.dumps(results, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    scenarios = [('complete', '첨부 메뉴와 본문 근거 확인', complete), ('body-only', '본문 근거만 확인', no_menus),
                 ('wrong-menu', '정정본 대신 같은 날의 다른 첨부 메뉴를 제공', wrong_version)]
    (args.out / 'treasury-citation-verification.html').write_text(render(args.company, scenarios, versioned=True), encoding='utf-8')
    print(json.dumps({key: results[key]['citedCount'] for key in ('full', 'bodyOnly', 'wrongSameDayMenu')}))


if __name__ == '__main__':
    main()
