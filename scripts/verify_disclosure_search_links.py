"""Derive local retrieval links from DART filing references and correction menus."""
from __future__ import annotations

import argparse
from hashlib import sha256
import json
import re
from urllib.parse import parse_qs, urlsplit

from lxml import html

from check_rag_parsing import local_path
from collector import decode, fetch
from dividend_candidates import RELATED, source_values
from treasury_attachment_review import FilingMenus, option_values, report_url
from treasury_holdings import table_rows

DART = {'dart.fss.or.kr'}
KINDS = {'현금·현물배당 결정': 'dividend', '정기주주총회 결과': 'meeting',
         '회사합병 결정 최초 공시': 'merger', '회사합병 결정 첨부정정': 'attachment'}


def receipt(url):
    parts = urlsplit(url)
    numbers = parse_qs(parts.query).get('rcpNo', [])
    if parts.scheme != 'https' or parts.netloc not in DART or len(numbers) != 1 or not re.fullmatch(r'\d{14}', numbers[0]):
        raise ValueError('invalid_dart_filing_url')
    return numbers[0]


def verified_section(source):
    raw = fetch(source['url'], allowed=DART)
    if sha256(raw).hexdigest() != source['sha256']:
        raise ValueError('source_digest_changed')
    return decode(raw)


def links(manifest, metadata):
    indexed = {}
    for source in manifest:
        title = metadata[source['id']]['title']
        for suffix, kind in KINDS.items():
            if title.endswith(' ' + suffix):
                number = receipt(source['url'])
                if number in indexed:
                    raise ValueError('duplicate_relation_filing')
                indexed[number] = (kind, title.split()[0], source)
                break

    result = []
    for number, (kind, company, source) in indexed.items():
        if kind not in ('meeting', 'attachment'):
            continue
        section = verified_section(source)
        if kind == 'meeting':
            root = html.fromstring(section, parser=html.HTMLParser(no_network=True))
            held = source_values('meeting_result', [section])['meetingDate']
            for anchor in root.xpath('//a[@href]'):
                cited = RELATED.search('href="' + anchor.get('href') + '"')
                if not cited or cited[1] not in indexed:
                    continue
                origin = cited[1]
                other_kind, other_company, other = indexed[origin]
                if other_kind != 'dividend' or other_company != company:
                    continue
                planned = source_values('dividend', [verified_section(other)])
                if held and planned['dividendType'] == '결산' and planned['meetingDate'] == held:
                    result.append({'from': origin, 'to': number, 'kind': 'dividend_meeting',
                                   'proof': {'url': source['url'], 'sha256': source['sha256'],
                                             'location': root.getroottree().getpath(anchor)}})
        else:
            url = report_url(number)
            raw = fetch(url, allowed=DART)
            document = decode(raw)
            rows = table_rows(section)
            if not any('날인본' in ''.join(row) and '계약서' in ''.join(row) for row in rows):
                continue
            for attrs, label in FilingMenus(document).menus.get('family', []):
                params, posted, marker, title = option_values(attrs, label)
                origin = params['rcpNo'][0]
                if origin not in indexed or indexed[origin][:2] != ('merger', company):
                    continue
                if (marker or set(params) != {'rcpNo'} or title != '주요사항보고서(회사합병결정)'
                        or posted.strftime('%Y%m%d') != origin[:8] or origin >= number):
                    continue
                original_dates = [tuple(map(int, re.findall(r'\d+', row[-1]))) for row in rows
                                  if len(row) == 2 and '최초제출일' in re.sub(r'\s+', '', row[0])]
                if original_dates != [(posted.year, posted.month, posted.day)]:
                    continue
                verified_section(indexed[origin][2])
                result.append({'from': origin, 'to': number, 'kind': 'merger_attachment',
                               'proof': {'url': url, 'sha256': sha256(raw).hexdigest(),
                                         'location': f'//select[@id="family"]/option[@value="rcpNo={origin}"]'}})
    return result


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('manifest', type=local_path)
    cli.add_argument('metadata', type=local_path)
    cli.add_argument('--out', required=True, type=local_path)
    args = cli.parse_args()
    manifest = json.loads(args.manifest.read_text(encoding='utf-8'))
    metadata = json.loads(args.metadata.read_text(encoding='utf-8'))['sources']
    verified = links(manifest, metadata)
    args.out.write_text(json.dumps(verified, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Verified {len(verified)} filing links.')


if __name__ == '__main__':
    main()
