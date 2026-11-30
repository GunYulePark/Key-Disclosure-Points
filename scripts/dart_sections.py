"""Read DART viewer section references from its public contents tree."""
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
