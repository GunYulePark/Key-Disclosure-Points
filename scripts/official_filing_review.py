"""Read and cite one disclosed edition from the official public portals."""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from functools import partial
from hashlib import sha256
from math import ceil
import re
from urllib.parse import parse_qs, urlencode, urlsplit

from audited_financial_rows import field_spec
from check_public_citation_targets import locator_state, source_blocks
from collector import COMPANIES, CollectionError, collect_filings, decode, fetch
from dart_sections import nodes, viewer_url
from disclosure_revision_review import parse_html, row_cells, words
from dividend_candidates import content_sources
from filing_review_fields import compact, matches_product, report_edition, title_family, title_key
from periodic_statement_review import SECTION_TREE, balance_rows
from prepare_public_event_evidence import annual_result_fields, locate_row, provisional_fields, text_fragment
from public_filing_candidates import matches_receipt_publication
from scan_kind_review_candidates import HOST as KIND, PAGE_SIZE, STOCK_CODES, VIEWER, kind_page, result_page


DART = {'dart.fss.or.kr'}
DART_MAIN = 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo='
PUBLIC_HOSTS = {'DART': DART, 'KIND': KIND}
AMOUNT = re.compile(r'[-+−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?')
DAY = re.compile(r'(?:20\d{2}-\d{2}-\d{2}|20\d{2}년\s*\d{1,2}월\s*\d{1,2}일)')
MAX_LISTING_PAGES = 3
MAX_BODY_BYTES = 4 * 1024 * 1024


@dataclass
class OfficialRead:
    proofs: dict = field(default_factory=dict)
    failed_documents: int = 0


def public_record(authority, company, receipt, title, published_on, published_at=None):
    day = date.fromisoformat(published_on)
    if (not re.fullmatch(r'[0-9]{14}', receipt) or not matches_receipt_publication(
            authority, company, receipt, published_on, published_at)):
        raise ValueError('official_publication_mismatch')
    url = (DART_MAIN + receipt if authority == 'DART' else
           VIEWER + '?' + urlencode({'method': 'search', 'acptno': receipt, 'docno': ''}))
    return {'authority': authority, 'company': company, 'receipt': receipt, 'title': title,
            'published_on': day.isoformat(), 'published_at': published_at, 'url': url,
            'edition': report_edition(title)}


def official_list(authority, company, day):
    if authority == 'DART':
        def request(url):
            page, = parse_qs(urlsplit(url).query)['currentPage']
            if int(page) > MAX_LISTING_PAGES:
                raise CollectionError('official_listing_limit')
            return fetch(url, 2 * 1024 * 1024, allowed=DART)

        rows, _ = collect_filings(company, day, day, request=request)
        return [public_record(authority, company, row['receipt_no'], row['title'], row['received_date']) for row in rows]

    calendar_day = date.fromisoformat(day)
    total, rows = result_page(kind_page(company, calendar_day, calendar_day, 1), company, calendar_day, calendar_day)
    last_page = ceil(total / PAGE_SIZE)
    if last_page > MAX_LISTING_PAGES:
        raise CollectionError('official_listing_limit')
    for page in range(2, last_page + 1):
        count, more = result_page(kind_page(company, calendar_day, calendar_day, page), company, calendar_day, calendar_day)
        if count != total:
            raise CollectionError('official_listing_changed')
        rows.extend(more)
    if len(rows) != total or len({row['kindReceipt'] for row in rows}) != total:
        raise CollectionError('official_listing_incomplete')
    return [public_record(authority, company, row['kindReceipt'], row['title'], row['publishedOn'], row['publishedAt'])
            for row in rows]


def is_kind_path(path, receipt, doc=None):
    folder = f'{receipt[:4]}/{receipt[4:6]}/{receipt[6:8]}/{receipt[-6:]}'
    return bool(re.fullmatch(rf'/external/{folder}/{doc or "[0-9]{14}"}/[0-9]{{5}}\.htm', path))


def kind_body(receipt, wrapper, request):
    selected = parse_html(wrapper).xpath('//select[@id="mainDoc"]/option[@selected]')
    if len(selected) != 1 or not re.fullmatch(r'[0-9]{14}', doc := selected[0].get('value', '').split('|', 1)[0]):
        raise CollectionError('kind_selected_document_unverified')
    contents = decode(request(VIEWER + '?method=searchContents&docNo=' + doc))
    # setPath's second argument is the selected report, distinct from the navigation tree and attachments.
    urls = set(re.findall(r"parent\.setPath\('[^']*','(https://kind\.krx\.co\.kr/[^']+)'", contents))
    if len(urls) != 1 or not is_kind_path(urlsplit(url := urls.pop()).path, receipt, doc):
        raise CollectionError('kind_original_not_linked')
    parsed = urlsplit(url)
    if parsed.query or parsed.fragment:
        raise CollectionError('kind_original_not_linked')
    return [url]


def dart_bodies(record, wrapper, family, missing):
    receipt = record['receipt']
    main = decode(wrapper)
    title = parse_html(wrapper).xpath('//title')
    segments = words(title[0]).split('/') if len(title) == 1 else []
    issuer = compact(COMPANIES[record['company']][0])
    def report_type(title):
        key = title_key(title).removesuffix('(자회사의주요경영사항)')
        return key.split('(', 1)[0] if family in {'periodic_statement', 'marketing_approval'} else key

    if (len(segments) < 3 or compact(segments[0]) != issuer or report_type(segments[1]) != report_type(record['title'])
            or segments[-1].strip().replace('.', '-') != record['published_on']):
        raise CollectionError('dart_document_identity_unverified')
    legacy = content_sources(main, receipt, '')
    if legacy:
        return legacy

    tree = [node for node in nodes(main) if node['rcpNo'] == receipt]
    primary = [node for node in tree if title_family(node['text']) == family]
    if not primary or len({node['dcmNo'] for node in primary}) != 1 or (family != 'periodic_statement' and len(primary) != 1):
        raise CollectionError('dart_selected_document_unverified')
    root = primary[0]
    selected = [root]
    if family == 'periodic_statement':
        sections = set()
        if any(key.startswith(('consolidated', 'priorConsolidated')) or key == 'noncontrollingInterest' for key in missing):
            sections |= SECTION_TREE['consolidated']
        if any(key.startswith(('separate', 'priorSeparate')) for key in missing):
            sections |= SECTION_TREE['separate']
        selected = [node for node in tree if compact(node['text']) in sections]
        if any(compact(node['text']) == '2-1.연결재무상태표' for node in selected):
            selected = [node for node in selected if compact(node['text']) != '2.연결재무제표']
        if {'periodStart', 'periodEnd'} & missing:
            selected.append(root)
        if not selected:
            raise CollectionError('dart_financial_section_unverified')
    if family == 'treasury_disposal_result':
        if 'reportedResult' in missing:
            selected.extend(node for node in tree if re.fullmatch(r'[0-9]+\.처분내용', compact(node['text'])))
        if {'assumption', 'actualTiming', 'actualExchange'} & missing:
            selected.extend(node for node in tree if re.fullmatch(
                r'[0-9]+\.처분보고에관한내용과실제처분내용일치여부', compact(node['text'])))
    if len(selected) > 4 or any(node['dcmNo'] != root['dcmNo'] or
                               not all(re.fullmatch(r'[0-9]{1,12}', node[key]) for key in ('dcmNo', 'eleId', 'offset', 'length'))
                               or not re.fullmatch(r'(?:dart[0-9]*\.xsd|HTML)', node['dtd']) for node in selected):
        raise CollectionError('dart_selected_document_unverified')
    return list(dict.fromkeys(map(viewer_url, selected)))


def anchor_candidates(cells):
    useful = [value for value in cells if 4 <= len(value) <= 180 and value not in {'해당사항 없음', '해당사항없음'}]
    if useful:
        label = cells[0]
        first, last = useful[0], useful[-1]
        if label and label != last and len(label) <= 100:
            yield [label, last]
        yield [last]
        if first != last:
            yield [first]


def row_evidence(root, blocks, node, cells, base, digest, *, spec=None, context=None, not_reported=False):
    path = root.getroottree().getpath(node)
    if not spec and (not cells or not any(value.strip(' -–—') for value in cells[1:]) and len(cells) > 1):
        return None
    if spec:
        try:
            value, excerpt = locate_row(root, spec)
        except ValueError:
            return None
        anchors = [spec, *spec.get('alternates', [])]
        if 'columns' in spec and 'quotes' in spec:
            excerpt = value
        elif 'columns' in spec:
            excerpt = ' | '.join(cells).strip()
    else:
        if not 0 < len(excerpt := ' | '.join(cells).strip()) <= 1800:
            return None
        anchors = [{'anchor': terms} for terms in anchor_candidates(cells)]
    for anchor in anchors:
        fragment = text_fragment(anchor)
        if locator_state(root, blocks, (path,), fragment)['state'] == 'matched':
            return {'excerpt': excerpt, 'xpath': path, 'url': base + fragment, 'sha256': digest,
                    **({'context': context} if context else {}), **({'not_reported': True} if not_reported else {})}
    return None


def table_label(cell):
    return re.sub(r'^(?:\d+[.-]|-)+', '', compact(cell))


def labeled_rows(rows, labels):
    return [(node, cells) for node, cells in rows if len(cells) >= 2 and table_label(cells[0]) in labels]


def subsidiary_reporters(rows):
    headings = [(node, cells) for node, cells in rows if len(cells) == 3 and compact(cells[0]) == '자회사인'
                and compact(cells[-1]) == '의주요경영사항신고']
    return headings or labeled_rows(rows, {'자회사명', '자회사의명칭'})


def verified_subsidiary(rows):
    names = {re.sub(r'^(?:\(주\)|주식회사)|(?:\(주\)|주식회사)$', '', compact(cells[1]))
             for _, cells in subsidiary_reporters(rows)}
    return names in ({'종근당'}, {'경보제약'})


def general_agm(rows):
    return {
        'meetingDate': labeled_rows(rows, {'일시', '주주총회일자', '주주총회개최일자', '주주총회일시', '주주총회예정일자'}),
        'meetingPlace': labeled_rows(rows, {'장소', '개최장소', '주주총회장소'}),
        'boardDate': labeled_rows(rows, {'이사회결의일(결정일)', '이사회결의일', '결의일'}),
    }


def agenda_excerpt(agenda, key, match):
    if key == 'dividendProposal':
        excerpt = match[0]
    else:
        markers = list(re.finditer(r'제\s*\d+(?:-\d+)?\s*호\s*의안', agenda))
        start = next((marker.start() for marker in reversed(markers) if marker.start() <= match.start()), match.start())
        end = next((marker.start() for marker in markers if marker.start() > match.end()), len(agenda))
        excerpt = re.sub(r'\s+(?:[·-]|\d+\.)\s*$', '', agenda[start:end]).strip()
    return excerpt if len(excerpt) <= 240 else None


def convocation_rows(rows):
    result = general_agm(rows)
    main = [(node, cells) for node, cells in labeled_rows(rows, {'의안주요내용', '부의안건'}) if len(cells) == 2]
    if len(main) == 1:
        node, cells = main[0]
        # Agenda terms identify proposals in the convening notice. They never provide a vote result.
        for key, pattern in (('charterAgenda', r'정관\s*(?:일부\s*)?변경'), ('directorAgenda', r'이사\s*선임'),
                             ('auditorAgenda', r'감사\s*선임'), ('compensationAgenda', r'보수\s*한도'),
                             ('dividendProposal', r'현금\s*배당\s*[:：]?\s*(?:1\s*주\s*당|주당)\s*[\d,]+\s*원'),
                             ('charterArticles', r'정관.{0,20}제\s*\d+\s*조')):
            excerpts = list(dict.fromkeys(target for match in re.finditer(pattern, cells[-1])
                                          if (target := agenda_excerpt(cells[-1], key, match))))
            if excerpts:
                anchor = [excerpts[0], excerpts[-1]] if len(excerpts) > 1 else excerpts
                spec = field_spec(node.getroottree(), node, key, anchor, quotes=excerpts)
                result[key] = [(node, cells, {'spec': spec})]
    detail = [(node, cells) for node, cells in rows if len(cells) == 3 and cells[0].isdecimal() and
              re.match(r'^제\s*\d+\s*호\s*의안\s*[:：]\s*정관\s*(?:일부\s*)?변경', cells[1]) and
              re.search(r'제\s*\d+\s*조', cells[2]) and 1 <= len(cells[2]) <= 550]
    if len(detail) == 1:
        node, cells = detail[0]
        spec = field_spec(node.getroottree(), node, 'charterArticles', [cells[2]], quotes=[cells[2]])
        result['charterArticles'] = [(node, cells, {'spec': spec})]
    for index, (_, cells) in enumerate(rows[:-1]):
        if tuple(map(compact, cells)) == ('정정항목', '정정전', '정정후'):
            node, values = rows[index + 1]
            if len(values) == 3 and table_label(values[0]) == '의안주요내용':
                for key, col in (('agendaCorrectionBefore', 1), ('agendaCorrectionAfter', 2)):
                    proof = field_spec(node.getroottree(), node, key, [values[0]], [col], [values[col]],
                                       prefix=' '.join(cells))
                    result.setdefault(key, []).append((node, values, {'spec': proof}))
        if len(cells) != 2 or '권리주주확정기준일' not in compact(cells[0]):
            continue
        node, values = rows[index + 1]
        if (len(values) == 2 and DAY.fullmatch(values[0]) and
                (values[1] in {'-', '미정'} or DAY.fullmatch(values[1]))):
            result.setdefault('voteRecordDate', []).append((node, values))
    return result


def result_rows(rows):
    result = general_agm(rows)
    result['voteOutcome'] = [(node, cells) for node, cells in rows if len(cells) == 2 and
                             table_label(cells[0]) in {'의결사항', '의결결과', '의안주요내용', '기타결의내용'}
                             and re.search(r'원안대로\s*승인|원안(?:가결|승인)|\b가결\b|\b부결\b', cells[1])]
    result['dividendApproved'] = labeled_rows(rows, {'배당금', '1주당배당금(원)', '보통주배당금(원)'})
    return result


def dividend_rows(rows):
    result = {key: labeled_rows(rows, labels) for key, labels in {
        'dividendPerShare': {'1주당배당금(원)', '주당배당금(원)'},
        'dividendTotal': {'배당금총액(원)', '배당총액(원)'},
        'dividendRecordDate': {'배당기준일'},
        'dividendMeetingPlan': {'주주총회예정일자', '주주총회예정일'},
        'dividendBoardDate': {'이사회결의일(결정일)', '이사회결의일'},
        'dividendPaymentDay': {'배당금지급예정일자', '배당금지급예정일', '배당금지급예정일자(예정)'},
    }.items()}
    result['reporter'] = subsidiary_reporters(rows)
    return result


def decision_rows(rows):
    result = {key: labeled_rows(rows, labels) for key, labels in {
        'plannedShares': {'처분예정주식(주)', '처분예정주식수(주)'},
        'plannedPrice': {'처분대상주식가격(원)', '처분대상주식가격(원/주)', '처분대상주식가격'},
        'plannedAmount': {'처분예정금액(원)'},
        'plannedDay': {'처분예정기간', '처분예정일자', '처분예정일'},
        'purpose': {'처분목적'}, 'decisionDate': {'이사회결의일(결정일)', '이사회결의일', '처분결정일'},
    }.items()}
    result['reporter'] = subsidiary_reporters(rows)
    result['actualTiming'] = [(node, cells) for node, cells in rows if len(cells) <= 2 and
                              re.search(r'교환(?:청구|권.{0,7}행사).{0,16}확정', cells[-1])]
    for index, (_, cells) in enumerate(rows[:-1]):
        if len(cells) == 3 and table_label(cells[0]) == '처분예정기간' and compact(cells[1]) == '시작일':
            node, end = rows[index + 1]
            if len(end) == 2 and compact(end[0]) == '종료일' and DAY.fullmatch(end[1]):
                result.setdefault('plannedEnd', []).append((node, end, {'context': '처분예정기간 종료일'}))
    return result


def disposal_result_rows(rows):
    values = defaultdict(list)
    for node, cells in rows:
        table = node.xpath('ancestor::table[1]')[0]
        header = [tuple(map(compact, row_cells(head))) for head in table.xpath('./thead/tr')]
        if (header == [('일자', '종류', '수량', '1주당처분가액', '처분가액총액', '처분대상', '매도위탁증권회사'),
                       ('주문수량', '처분수량', '금융투자업자', '고유번호')] and len(cells) == 9
                and DAY.fullmatch(cells[0]) and all(AMOUNT.fullmatch(cells[i]) for i in (2, 3, 4, 5))):
            context = '일자 | 종류 | 주문수량(주) | 처분수량(주) | 1주당처분가액(원) | 처분가액총액(원) | 처분대상 | 금융투자업자 | 고유번호'
            values['reportedResult'].append((node, cells, {'context': context}))
        if len(cells) in {1, 2}:
            for key, pattern in (('assumption', r'교환청구된\s*것으로\s*간주'),
                                 ('actualTiming', r'교환청구\s*시점에\s*확정')):
                if re.search(pattern, cells[-1]):
                    values[key].append((node, cells))
    return values


def termination_rows(rows):
    results = {key: labeled_rows(rows, labels) for key, labels in {
        'party': {'계약상대', '계약상대방'}, 'reason': {'해지주요사유', '해지사유'},
        'noticeDate': {'해지일자', '해지일'}, 'noticeDispatch': {'계약해지공문발송일', '공문발송일', '공문발송일자'},
    }.items()}
    results['amount'] = [(node, cells) for node, cells in rows if len(cells) == 3 and
                         table_label(cells[0]) == '해지내역' and compact(cells[1]) == '해지금액(원)' and
                         AMOUNT.fullmatch(cells[2])]
    results['reporter'] = subsidiary_reporters(rows)
    for node, cells in rows:
        if len(cells) != 1 and (len(cells) != 2 or table_label(cells[0]) != '기타투자판단과관련한중요사항'):
            continue
        for field, pattern in (
            ('noticeMeaning', r'상기\s*[\'“”"]?\s*\d*\.?\s*해지\s*일자[^.!?]{0,75}(?:접\s*수\s*일)(?:임|입니다)'),
            ('calculation', r'[\'“”"]?해지\s*금액[\'”"]?은[^!?]{0,190}(?:잔여분|환율|기준율)[^!?]{0,130}금액임'),
            ('backgroundReason', r'본\s*건은[^.!?]{0,180}(?:정책\s*변화|가격\s*하락)[^.!?]{0,100}사항\s*임'),
        ):
            if match := re.search(pattern, cells[-1]):
                value = match[0]
                spec = field_spec(node.getroottree(), node, field, [value], quotes=[value])
                results.setdefault(field, []).append((node, cells, {'spec': spec}))
    return results


def approval_rows(rows, product, edition):
    heading = labeled_rows(rows, {'제목'})
    content = [(node, cells) for node, cells in labeled_rows(rows, {'주요내용'}) if len(cells) == 2]
    if len(heading) != 1 or len(content) != 1:
        return {}
    title = heading[0][1][1]
    if '품목허가' not in compact(title) or product and not matches_product(title, product):
        return {}
    node, cells = content[0]
    results = {'milestone': heading, 'confirmDate': labeled_rows(rows, {'이사회결의일(결정일)또는사실확인일', '사실확인일'})}
    if edition == 'amended':
        results['correctionReason'] = [(node, values) for node, values in labeled_rows(rows, {'정정사유'}) if len(values) == 2]
    for note, values in rows:
        if finding := re.search(r'(?:식품의약품안전처|식약처)의?\s*품목허가\s*(?:승인|신청)을\s*확인한\s*일자(?:입니다|임)\.?', values[-1]):
            value = finding[0]
            spec = field_spec(note.getroottree(), note, 'confirmationWording', [value], quotes=[value])
            results.setdefault('confirmationWording', []).append((note, values, {'spec': spec}))
    korean_day = r'(?:20\d{2}년\s*\d{1,2}월\s*\d{1,2}일|20\d{2}[-.]\d{2}[-.]\d{2})'
    for field, pattern in (('applicationDate', rf'신청\s*일\s*[:：]\s*{korean_day}'),
                           ('approvalDate', rf'(?<!신청\s)허가\s*일\s*[:：]\s*{korean_day}'),
                           ('plan', r'(?:20)?\d{2}년\s*(?:\d{1,2}월\s*)?(?:국내\s*)?시장\s*진출')):
        original = cells[1]
        if field == 'plan':
            plan = re.split(r'향후\s*계획\s*[:：]', original)
            original = plan[1] if len(plan) == 2 else ''
        if field == 'approvalDate' and not re.search(r'품목\s*허가\s*(?:승인|획득|완료)', title):
            continue
        matches = re.findall(pattern, original)
        if len(matches) == 1:
            value, = matches
            spec = field_spec(node.getroottree(), node, field, [value], quotes=[value])
            results[field] = [(node, cells, {'spec': spec})]
    return results


ROW_READERS = {'agm_convocation': convocation_rows, 'agm_result': result_rows, 'cash_dividend': dividend_rows,
               'treasury_disposal_decision': decision_rows, 'treasury_disposal_result': disposal_result_rows,
               'contract_termination': termination_rows}


def financial_specs(root, record, family, period_end):
    dates = {value for node in root.xpath('//tr[not(.//tr)]') for value in row_cells(node)
             if re.fullmatch(r'20\d{2}-(?:03-31|06-30|09-30|12-31)', value)}
    if not period_end:
        dates = {value for value in dates if value < record['published_on']}
        if not dates:
            return {}
        period_end = max(dates)
    if family == 'provisional_results':
        return provisional_fields(root, period_end)
    subject = record.get('subject')
    if '자회사의주요경영사항' in compact(record['title']) and not subject:
        # The issuer and operating company can differ. A single-company review cannot infer the subject.
        return {}
    return annual_result_fields(root, {'periodEnd': period_end, 'issuer': record['company'], 'subject': subject or record['company']})


def parse_evidence(raw, source, record, family, missing, period_end=None):
    root = parse_html(raw)
    blocks = source_blocks(root)
    digest = sha256(raw).hexdigest()
    citation = partial(row_evidence, root, blocks, base=source, digest=digest)
    if family in ROW_READERS or family in {'periodic_statement', 'marketing_approval'}:
        if family == 'periodic_statement':
            candidates = balance_rows(root, record, missing, period_end)
        else:
            rows = [(node, row_cells(node)) for node in root.xpath('//tr[not(.//tr)]') if row_cells(node)]
            if '자회사의주요경영사항' in compact(record['title']) and not verified_subsidiary(rows):
                return {}
            candidates = (approval_rows(rows, record.get('product'), record.get('edition'))
                          if family == 'marketing_approval' else ROW_READERS[family](rows))
        if family != 'periodic_statement' and period_end and record.get('period_end') != period_end:
            # A record date or a meeting date alone cannot establish the fiscal period.
            fiscal = re.compile(r'(20\d{2}[.-]\d{2}[.-]\d{2})\s*~\s*(20\d{2}[.-]\d{2}[.-]\d{2})\s*\)\s*재무제표')
            periods = {match[2].replace('.', '-') for _, cells in rows for cell in cells for match in fiscal.finditer(cell)}
            if periods != {period_end}:
                return {}
        return {key: [proof for node, cells, *options in matches
                      if (proof := citation(node, cells, **(options[0] if options else {})))]
                for key, matches in candidates.items() if key in missing and matches}
    specs = financial_specs(root, record, family, period_end)
    results = {}
    for key in missing & specs.keys():
        spec = specs[key]
        found = root.xpath(spec['xpath'])
        if len(found) == 1 and (proof := citation(found[0], row_cells(found[0]), spec=spec)):
            results[key] = [proof]
    return results


def official_evidence(record, family, missing, period_end=None):
    request = partial(fetch, limit=MAX_BODY_BYTES, allowed=PUBLIC_HOSTS[record['authority']])
    wrapper = request(record['url'])
    urls = (kind_body(record['receipt'], wrapper, request) if record['authority'] == 'KIND' else
            dart_bodies(record, wrapper, family, missing))
    by_field = defaultdict(list)
    failed = 0
    for url in urls:
        try:
            raw = request(url, exact_url=True)
            parsed = parse_evidence(raw, url, record, family, missing, period_end)
        except (CollectionError, ValueError, OverflowError):
            failed += 1
            continue
        for key, proofs in parsed.items():
            by_field[key].extend(proofs)
    return OfficialRead(dict(by_field), failed)
