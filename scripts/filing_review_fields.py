"""Requested disclosure fields and exact report-title families shared by both readers."""
import re
import unicodedata

from central_rag_focus import (APPROVAL_FIELDS, CONVOCATION_FIELDS, DISPOSAL_DECISION_FIELDS,
                              DISPOSAL_RESULT_FIELDS, RESULT_FIELD_ALIASES, SUBSIDIARY_DIVIDEND_FIELDS,
                              TERMINATION_FIELDS, annual_result_fields, provisional_fields)


TITLES = {
    'agm_convocation': r'주주총회소집결의(?:\(.*\))?',
    'agm_result': r'(?:정기|임시)주주총회결과(?:\(.*\))?',
    'treasury_disposal_decision': r'(?:주요사항보고서\(자기주식처분결정\)|자기주식처분결정)(?:\(.*\))?',
    'treasury_disposal_result': r'자기주식처분결과보고서(?:\(.*\))?',
    'cash_dividend': r'현금(?:[ㆍᆞ·･.]?현물)?배당결정(?:\(.*\))?',
    'annual_result_change': r'매출액또는손익구조30%\(대규모법인은15%\)이상(?:변경|변동)(?:\(.*\))?',
    'provisional_results': r'(?:(?:연결|별도|개별)재무제표기준)?영업\(잠정\)실적\(공정공시\)(?:\(.*\))?',
    'periodic_statement': r'(?:사업|반기|분기)보고서(?:\(일반법인\))?(?:\(20\d{2}\.(?:03|06|09|12)\))?',
    'contract_termination': r'단일판매[ㆍᆞ·･.]?공급계약해지(?:\(.*\))?',
    'marketing_approval': r'투자판단관련주요경영사항(?:\(.*품목허가.*\))?',
}
FINANCIAL_FAMILIES = {'annual_result_change', 'provisional_results'}
FINANCIAL_FIELDS = {'sales', 'profit', 'pretax', 'netIncome', 'salesCumulative', 'profitCumulative', 'netIncomeCumulative'}

AMENDMENT = re.compile(r'^\[(?:기재|첨부)?정정\]')
FISCAL_REPORTS = {'annual': '사업보고서', 'half': '반기보고서', 'quarter': '분기보고서'}
CONVOCATION_EXTRA = (
    ('주주총회 예정 장소', r'장소|주소|어디(?:에서|서)', 'meetingPlace'),
    ('정관 변경 대상 조문', r'정관.{0,15}(?:조문|어느\s*조|몇\s*조)', 'charterArticles'),
    ('이사·감사 보수 한도 안건', r'보수\s*한도|안건\s*번호', 'compensationAgenda'),
    ('감사 선임안', r'감사\s*(?:선임|후보)', 'auditorAgenda'),
    ('해당 공시에서 확인되는 의결 결과', r'가결|부결|의결\s*결과|실제.{0,12}(?:승인|선임|결과)|승인\s*여부', 'voteOutcome'),
    ('정정표의 정정 전 안건', r'정정표|정정\s*(?:전후|전\s*[·/→-]\s*후|내용|항목)', 'agendaCorrectionBefore'),
    ('정정표의 정정 후 안건', r'정정표|정정\s*(?:전후|전\s*[·/→-]\s*후|내용|항목)', 'agendaCorrectionAfter'),
)
RESULT_FIELDS = (
    ('주주총회 개최일', r'일시|날짜|개최\s*일|언제', 'meetingDate'),
    ('공시에 기재된 안건별 의결 결과', r'안건|의안|의결|가결|부결|승인\s*여부|어떻게', 'voteOutcome'),
    ('정기주총에서 승인한 현금배당 내역', r'배당', 'dividendApproved'),
)
DIVIDEND_EXTRA = (
    ('배당금 지급 예정일', r'지급\s*(?:일|예정|기한|날짜)|언제.{0,6}지급', 'dividendPaymentDay'),
    ('배당금 실제 지급 여부', r'실제\s*지급|지급\s*(?:됐|되었|완료|여부)', 'actualPayment'),
)
DEFAULTS = {
    'agm_convocation': {'meetingDate', 'meetingPlace', 'boardDate'},
    'agm_result': {'meetingDate', 'voteOutcome'},
    'cash_dividend': {'dividendPerShare', 'dividendTotal', 'dividendRecordDate'},
    'treasury_disposal_decision': {'plannedShares', 'plannedPrice', 'plannedAmount', 'plannedDay', 'purpose'},
    'treasury_disposal_result': {'reportedResult', 'assumption', 'actualTiming'},
    'annual_result_change': {'statementBasis', 'unit', 'sales', 'profit', 'netIncome', 'warning'},
    'provisional_results': {'unit', 'period', 'sales', 'profit', 'netIncome', 'warning'},
    'contract_termination': {'party', 'amount', 'reason', 'noticeDate', 'noticeMeaning'},
    'marketing_approval': {'milestone', 'applicationDate', 'approvalDate', 'plan'},
}

BALANCE_FIELDS = {'Assets': ('자산총계', r'자산\s*(?:총계|총액|합계)'),
                  'Liabilities': ('부채총계', r'부채\s*(?:총계|총액|합계)'),
                  'Equity': ('자본총계', r'자본\s*(?:총계|총액|합계)')}
ASSET_THRESHOLD = re.compile(r'(?<!\d)2\s*조(?:\s*원)?')
LATER_THRESHOLD = re.compile(r'(?:연말|이후|향후|다음\s*결산).{0,22}(?:도달|넘|초과|돌파|이상)')


def compact(value):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', value))


def title_key(title):
    return AMENDMENT.sub('', compact(title).removeprefix('[연결포함]')).removeprefix('[연결포함]')


def report_edition(title):
    return 'amended' if AMENDMENT.match(compact(title).removeprefix('[연결포함]')) else 'original'


def title_family(title):
    plain = title_key(title)
    return next((family for family, pattern in TITLES.items() if re.fullmatch(pattern, plain)), None)


def matches_product(value, product):
    normalized = unicodedata.normalize('NFKC', value).replace('-', '').casefold()
    token = compact(product).replace('-', '').casefold()
    return bool(re.search(rf'(?<![\da-z가-힣]){re.escape(token)}(?![\da-z가-힣])', normalized))


def requested_balance_fields(question):
    labels = {'consolidated': '연결', 'separate': '별도'}
    basis = {'연결': 'consolidated', '별도': 'separate', '개별': 'separate'}
    global_scopes = {key for word, key in basis.items() if word in question}
    select = []
    span = re.search(r'사업\s*연도.{0,10}(?:시작|종료|기간)|결산\s*기\s*간', question)
    if span:
        if '기간' in span[0] or re.search(r'시작\s*일|개시\s*일', question):
            select.append(('periodStart', '사업연도 시작일'))
        if '기간' in span[0] or re.search(r'종료\s*일|마감\s*일', question):
            select.append(('periodEnd', '사업연도 종료일'))
    prior_period = (r'직전\s*(?:사업\s*)?(?:연도|년도|연말|기말)|전년(?:도)?\s*말|'
                    r'(?<![가-힣])전기(?!\s*분기)(?=(?:의|와|과|는|도)?(?:[^가-힣]|$))')
    previous = tuple(re.finditer(prior_period, question))
    for key, (name, pattern) in BALANCE_FIELDS.items():
        if not re.search(pattern, question):
            continue
        explicit = re.findall(rf'(연결|별도|개별)\s*(?:(?:[ㆍᆞ·/,]|및|와|과)\s*(연결|별도|개별)\s*)?'
                              rf'(?:(?:재무\s*상태표|재무\s*제표)\s*(?:의|기준)?\s*)?{pattern}', question)
        scopes = {basis[word] for pair in explicit for word in pair if word} or global_scopes or set(labels)
        select.extend((scope + key, f'{label} {name}') for scope, label in labels.items() if scope in scopes)
        if previous and key == 'Assets':
            prior_scopes = {basis[near[1]] for match in previous
                            if (near := re.match(r'(?:의|와|과|는|도)?\s*(연결|별도|개별)', question[match.end():]))}
            select.extend(('prior' + scope.title() + 'Assets', f'같은 공시의 비교 열 · {label} 자산총계')
                          for scope, label in labels.items() if scope in (prior_scopes or scopes))
    if re.search(r'비지배\s*지분', question):
        local = re.search(r'(별도|개별)\s*(?:재무\s*상태표(?:의)?\s*)?비지배\s*지분', question)
        select.append(('separateNoncontrollingInterest' if local or global_scopes == {'separate'} else 'noncontrollingInterest',
                       '비지배지분'))
    if threshold_question(question) and not any(key == 'consolidatedAssets' for key, _ in select):
        select.insert(0, ('consolidatedAssets', '연결 자산총계'))
    return select or [('consolidatedAssets', '연결 자산총계'), ('separateAssets', '별도 자산총계')]


def threshold_question(question):
    return bool(ASSET_THRESHOLD.search(question) and re.search(r'연결.{0,12}자산', question))


def requested_fields(family, question):
    if family == 'periodic_statement':
        return requested_balance_fields(question)
    if family == 'agm_convocation':
        fields = (CONVOCATION_FIELDS[0], CONVOCATION_EXTRA[0], *CONVOCATION_FIELDS[1:], *CONVOCATION_EXTRA[1:])
    elif family == 'agm_result':
        fields = RESULT_FIELDS
    elif family == 'cash_dividend':
        fields = (*(field for field in SUBSIDIARY_DIVIDEND_FIELDS if field[2] != 'dividendApproved'),
                  ('주주총회의 실제 배당 승인 여부', r'가결|배당.{0,10}(?:승인|확정)|(?:실제|최종).{0,6}배당', 'dividendApproved'),
                  *DIVIDEND_EXTRA)
    elif family == 'treasury_disposal_decision':
        period = r'처분\s*(?:예정\s*)?기간'
        start = r'시작\s*일|개시\s*일'
        end = r'종료\s*일|기한'
        both = bool(re.search(period, question) and not re.search(start + '|' + end, question))
        fields = (*(field for field in DISPOSAL_DECISION_FIELDS if field[2] != 'plannedDay'),
                  ('처분예정기간 시작일', period if both else start + r'|예정\s*일|언제', 'plannedDay'),
                  ('처분예정기간 종료일', period if both else end, 'plannedEnd'))
    elif family == 'treasury_disposal_result':
        fields = DISPOSAL_RESULT_FIELDS
    elif family == 'annual_result_change':
        fields = (*annual_result_fields(question),
                  ('홀딩스 제출 공시의 실제 실적 대상 회사', r'자회사|종속회사|어느\s*회사|대상\s*회사', 'reporter'),
                  ('사업연도 종료일', r'결산\s*기|사업\s*연도\s*(?:말|종료)|기준\s*기간', 'periodEnd'),
                  ('변동 주요 원인', r'원인|사유|왜', 'cause'),
                  ('실적 관련 이사회 결의일', r'이사회|결의\s*일', 'boardDate'))
    elif family == 'contract_termination':
        fields = (
            ('계약을 해지 공시한 실제 회사', r'어느\s*회사|주체|자회사', 'reporter'),
            ('계약 상대방', r'상대\s*(?:방|방명)|거래처', 'party'),
            ('공시에 기재한 해지금액', r'해지\s*(?:금액|가액|액)|잔여\s*(?:금액|분)', 'amount'),
            *TERMINATION_FIELDS,
            ('해지금액 산정 근거', r'산정|계산|환율|기준율|잔여\s*분', 'calculation'),
            ('공시 본문에 적힌 해지 배경', r'배경|경위|정책\s*변화|가격\s*하락', 'backgroundReason'),
        )
    elif family == 'marketing_approval':
        fields = (
            ('품목허가 공시의 제목과 진행 단계', r'어떤\s*단계|승인\s*(?:여부|됐는지)|품목\s*명', 'milestone'),
            *APPROVAL_FIELDS,
            ('공시의 국내 시장 진출 계획', r'시장\s*진출|출시\s*(?:계획|예정|일정)|(?:예정|계획).{0,8}연도', 'plan'),
            ('국내 실제 출시일', r'실제\s*출시|출시\s*(?:일|일자|됐|되었)|시판\s*(?:일|일자)', 'launchDate'),
            ('허가기관에서 직접 확인한 공식 승인일', r'식약처\s*(?:공식|원문|등록)|기관\s*(?:공식|원문)|허가\s*데이터베이스', 'registryDate'),
        )
    else:
        fields = provisional_fields(question)
    matches = {key for _, pattern, key in fields if re.search(pattern, question)}
    if family == 'agm_convocation' and 'dividendApproved' in matches:
        matches.discard('voteOutcome')
    return [(key, label) for label, _, key in fields if key in (matches or DEFAULTS[family])]


def evidence_keys(family, field):
    if family == 'periodic_statement':
        asset_alias = {'consolidatedAssets': 'consolidated', 'separateAssets': 'separate',
                       'priorConsolidatedAssets': 'prior_consolidated', 'priorSeparateAssets': 'prior_separate'}.get(field, field)
        keys = {('asset_statement', asset_alias), ('archived_annual_report', field)}
        if field.startswith(('consolidated', 'priorConsolidated')) or field == 'noncontrollingInterest':
            keys |= {('asset_statement', 'noConsolidated'), ('archived_annual_report', 'noConsolidated')}
        return keys
    roles = (family, 'subsidiary_dividend') if family == 'cash_dividend' else (family,)
    alias = dict(RESULT_FIELD_ALIASES.get(family, ())).get(field, field)
    return {(role, key) for role in roles for key in (field, alias)}


def statement_basis(excerpt):
    match = re.search(r'(?:잠정\s*(연결|별도|개별)\s*영업실적|\|\s*(연결|별도|개별)\s*$)', excerpt)
    if match:
        basis = match[1] or match[2]
        return '별도' if basis == '개별' else basis
