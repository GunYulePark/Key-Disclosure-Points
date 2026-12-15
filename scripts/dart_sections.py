"""Read DART viewer section references from its public contents tree."""
from datetime import date
import re
from urllib.parse import urlencode

FIELDS = ('rcpNo', 'dcmNo', 'eleId', 'offset', 'length', 'dtd')


def nodes(main):
    result = []
    for block in re.split(r'(?:var )?node\d+\s*=\s*\{\};', main)[1:]:
        values = dict(re.findall(r"""node\d+\['([^']+)'\]\s*=\s*"([^"]*)""", block))
        if 'text' in values and all(key in values for key in FIELDS):
            result.append(values)
    return result


def viewer_url(node):
    return 'https://dart.fss.or.kr/report/viewer.do?' + urlencode({key: node[key] for key in FIELDS})


def cover_period_end(header):
    year_label = header.xpath("normalize-space(/html/body/table[1]/tbody/tr[1]/td[1])")
    period_end = header.xpath("normalize-space(/html/body/table[1]/tbody/tr[2]/td[1])")
    observed = re.fullmatch(r"(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일", period_end)
    if year_label == "사업연도" and observed:
        return date(*map(int, observed.groups())).isoformat()
