"""Verify English KIND annual-meeting editions against the listed receipt and Korean result."""
from argparse import ArgumentParser
from datetime import datetime
from hashlib import sha256
import json
import re
from urllib.parse import urlencode, urlsplit

from check_rag_parsing import local_path
from check_treasury_procedure_sources import read_original
from collector import ROOT, write_json
from disclosure_revision_review import parse_html, words
from scan_kind_review_candidates import STOCK_CODES


ENGLISH_HOST = 'engkind.krx.co.kr'
KOREAN_HOST = 'kind.krx.co.kr'
SEARCH = f'https://{ENGLISH_HOST}/disclosure/searchdisclosurebycorp.do'
MEETING_PATH = '/html/body/div/div/table[1]/tbody/tr[40]'
AGENDA_PATH = '/html/body/div/div/table[2]/tbody/tr[3]'
MEETING_TITLE = "5. Date of shareholders' meeting"


def cells(row):
    return [words(cell) for cell in row.xpath('./td|./th')]


def verify_listing(cache, refresh, source, company, title):
    day = source['publishedOn']
    request = {'method': 'searchDisclosureByCorpSub', 'forward': 'searchdisclosurebycorp_sub',
               'currentPageSize': '100', 'pageIndex': '1', 'searchCorpName': '',
               'fromDate': day, 'toDate': day, 'langTpCd': '1'}
    result = read_original(cache, f'english-{day}-list.html', SEARCH + '?' + urlencode(request),
                           {ENGLISH_HOST}, refresh)
    doc = parse_html(result.read_bytes())
    viewer = f"javascript:openDisclsViewer('{source['englishReceipt']}', '', '070')"
    filing, = doc.xpath("//tbody/tr[td//a[@href=$viewer]]", viewer=viewer)
    date, issuer, subject = filing.xpath('./td')[1:4]
    company_link, = issuer.xpath('.//a[@onclick]')
    document_link, = subject.xpath('.//a[@href=$viewer]', viewer=viewer)
    stamp = datetime.strptime(words(date), '%Y.%m.%d %H:%M')
    if (company_link.get('onclick') != f"companysummary_open('{STOCK_CODES[company][:5]}')"
            or words(company_link) != source['englishName'] or words(document_link) != title
            or len(subject.xpath("./img[@alt='english']")) != 1 or stamp.date().isoformat() != day
            or stamp.strftime('%H:%M') != source['publishedAt']):
        raise ValueError('english_agm_listing_changed: ' + company)


def verify_agenda(cache, refresh, source, company, meeting_on, korea):
    url = urlsplit(source['url'])
    day = source['publishedOn'].replace('-', '')
    if (url.scheme != 'https' or url.netloc != ENGLISH_HOST or url.query or url.fragment
            or not re.fullmatch(rf"/external/{day[:4]}/{day[4:6]}/{day[6:]}/{source['englishReceipt'][8:]}/\d{{14}}/91482\.htm", url.path)
            or not source['englishReceipt'].startswith(day)):
        raise ValueError('english_agm_identity_changed: ' + company)
    local = read_original(cache, company + '-english.html', source['url'], {ENGLISH_HOST}, refresh)
    raw = local.read_bytes()
    if sha256(raw).hexdigest() != source['sha256']:
        raise ValueError('english_agm_document_changed: ' + company)
    document = parse_html(raw)
    meeting, = document.xpath(MEETING_PATH)
    agenda, = document.xpath(AGENDA_PATH)
    heading, = document.xpath('/html/body/div/div/table[2]/tbody/tr[1]')
    if ('Voting result' not in cells(heading) or 'Based on the total number of issued shares with voting rights (1)' not in cells(heading)
            or cells(meeting) != [MEETING_TITLE, meeting_on]):
        raise ValueError('english_agm_structure_changed: ' + company)
    result = cells(agenda)
    if (result != ['1', 'Ordinary resolution', source['financeName'], 'Approved', *source['votes'], '-']
            or source['financeAnchor'] not in result[2]):
        raise ValueError('english_agm_finance_row_changed: ' + company)
    korean = korea['finance']
    original = read_original(cache, company + '-korean.html', korean['url'].split('#', 1)[0], {KOREAN_HOST}, refresh)
    korean_raw = original.read_bytes()
    if sha256(korean_raw).hexdigest() != korean['sha256'] or str(korea['receipt'])[:8] != meeting_on.replace('-', ''):
        raise ValueError('english_agm_korean_edition_changed: ' + company)
    korean_document = parse_html(korean_raw)
    row, = korean_document.xpath(korean['xpath'])
    korean_heading, korean_units = korean_document.xpath('/html/body/div/div/table[2]/tbody/tr[position()<=2]')
    observed = cells(row)
    if (cells(korean_heading)[4:6] != ['의결권 있는 발행주식 총수 기준(1)', '(1)중 의결권 행사 주식수 기준']
            or cells(korean_units) != ['찬성률(%)', '찬성률(%)', '반대, 기권 등 비율(%)']
            or ' | '.join(observed) != ' | '.join([korean['excerpt'], *source['votes'], '-'])):
        raise ValueError('english_agm_translation_comparison_changed: ' + company)
    return {'meeting': ' | '.join(cells(meeting)), 'agenda': ' | '.join(result), 'finance': ' | '.join(observed)}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--cache', required=True, type=local_path)
    parser.add_argument('--output', type=local_path)
    parser.add_argument('--refresh', action='store_true')
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    snapshot = json.loads((ROOT / 'src/kind-english-agm.json').read_text(encoding='utf-8'))
    korean = json.loads((ROOT / 'src/treasury-approval-meetings.json').read_text(encoding='utf-8'))
    if snapshot['schemaVersion'] != 1 or snapshot['meetingOn'] != korean['meetingDate'] or snapshot['periodEnd'] != str(korean['fiscalYear']) + '-12-31':
        raise ValueError('english_agm_meeting_identity_changed')
    passages = {}
    for company, source in snapshot['filings'].items():
        verify_listing(args.cache, args.refresh, source, company, snapshot['title'])
        korea = korean['companies'][company]['KIND']
        for name, excerpt in verify_agenda(args.cache, args.refresh, source, company, snapshot['meetingOn'], korea).items():
            receipt = korea['receipt'] if name == 'finance' else source['englishReceipt']
            passages[f'{receipt}:{name}'] = excerpt
    if args.output:
        write_json(args.output, {'schemaVersion': 1, 'passages': passages})
    print(f'Verified {len(snapshot["filings"])} official English receipts and their Korean approval rows')


if __name__ == '__main__':
    main()
