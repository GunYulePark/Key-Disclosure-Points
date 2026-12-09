"""Find dated merger filing candidates in the public DART search results."""
import argparse
import json
import re
from datetime import date, datetime
from urllib.parse import urlencode

from collector import KST, CollectionError, decode, fetch, plain
from treasury_attachment_review import report_url


def search_day(day):
    day_key = day.strftime('%Y%m%d')
    params = dict(maxResults=100, maxLinks=10, sort='date', series='desc', textCrpCik='', textCrpNm='',
                  startDate=day_key, endDate=day_key, finalReport='', businessCode='all',
                  publicType=['B001', 'C004', 'C009'])
    filings = {}
    total = None
    for page in range(1, 31):
        url = 'https://dart.fss.or.kr/dsab001/search.ax?' + urlencode(dict(params, currentPage=page), doseq=True)
        html = decode(fetch(url))
        count = re.search(r'총\s*([\d,]+)\s*건', html)
        if not count and page == 1 and '조회 결과가 없습니다.' in html:
            return 0, []
        if not count:
            raise CollectionError('filing_count_missing')
        new_total = int(count[1].replace(',', ''))
        if total is not None and new_total != total:
            raise CollectionError('filing_count_changed_during_pagination')
        total = new_total
        for block in re.findall(r'<tr[^>]*>(.*?)</tr>', html, re.S):
            receipt = re.search(r'id="r_(\d{14})"', block)
            if not receipt:
                continue
            cells = [plain(cell) for cell in re.findall(r'<td[^>]*>(.*?)</td>', block, re.S)]
            number = receipt[1]
            if len(cells) < 6 or number in filings or cells[4] != day.strftime('%Y.%m.%d'):
                raise CollectionError('unexpected_filing_row')
            filings[number] = dict(receipt=number, company=cells[1].splitlines(), title=cells[2], url=report_url(number))
        if len(filings) == total:
            return total, [item for item in filings.values() if '합병' in item['title']]
    raise CollectionError('filing_pages_incomplete')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--date', required=True, type=date.fromisoformat, help='DART reception date (YYYY-MM-DD)')
    args = parser.parse_args()
    count, matches = search_day(args.date)
    print(json.dumps({'searchedAt': datetime.now(KST).isoformat(timespec='seconds'),
                      'receptionDate': args.date.isoformat(), 'listedCount': count,
                      'mergerCandidates': matches}, ensure_ascii=False, indent=2))
