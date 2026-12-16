"""Select requested evidence fields from ranked rows of one verified filing."""
import re


APPROVAL_FIELDS = (
    ('품목허가 신청일', r'신청\s*(?:일|날짜)', 'applicationDate'),
    ('품목허가 승인일', r'(?:허가|승인)\s*(?:일|날짜)', 'approvalDate'),
    ('공시의 사실확인일', r'사실\s*확인\s*일', 'confirmDate'),
    ('사실확인일의 원문 설명', r'사실\s*확인\s*일.{0,8}(?:의미|뜻|설명|문구)', 'confirmationWording'),
    ('정정 사유', r'정정\s*(?:사유|이유)|추가\s*(?:사유|이유)', 'correctionReason'),
)
DIRECTOR_FIELDS = (
    ('등기이사 수', r'등기\s*이사.{0,8}(?:수|몇\s*명|인원)|이사\s*(?:총원|전체\s*인원)', 'total'),
    ('사외이사 수', r'(?:사외|독립)\s*이사.{0,6}(?:수|몇\s*명|인원)', 'outside'),
    ('사외이사 비율', r'비율|비중', 'ratio'),
)
TERMINATION_FIELDS = (
    ('해지 주요 사유', r'해지.{0,6}(?:사유|이유|원인)', 'reason'),
    ('공시상 해지일', r'해지\s*일|공문\s*접수\s*일', 'noticeDate'),
    ('공문 접수일의 의미', r'해지\s*일.{0,10}(?:뜻|의미|구분)|공문\s*접수|접수.*발송', 'noticeMeaning'),
    ('상대방 공문 발송일', r'발송\s*(?:일|날짜|시점)', 'noticeDispatch'),
)
CP_OPERATIONS_FIELDS = (
    ('CP 등급평가 신청 계획', r'등급\s*평가.{0,12}신청|신청\s*계획', 'evaluationPlan'),
    ('공식 CP 평가 결과', r'등급\s*평가.{0,12}결과|평가\s*결과|평가\s*등급', 'evaluationResult'),
    ('CP 지정 유효기간', r'유효\s*기간|지정\s*(?:기한|기간)', 'validity'),
)
CONVOCATION_FIELDS = (
    ('주주총회 예정 일시', r'(?:주총|주주\s*총회).{0,12}(?:일시|언제|예정\s*일)', 'meetingDate'),
    ('소집 이사회 결의일', r'이사회.{0,8}(?:결의|결정)\s*일', 'boardDate'),
    ('주주총회 의결권행사기준일', r'의결권.{0,6}기준\s*일', 'voteRecordDate'),
    ('정기주총 현금배당안', r'배당\s*(?:안|예정|제안)|(?:계획|상정|부의|주당).{0,10}배당', 'dividendProposal'),
    ('주주총회 정관 변경안', r'정관', 'charterAgenda'),
    ('주주총회 이사 선임안', r'이사\s*선임|이사\s*후보', 'directorAgenda'),
    ('현금배당 승인 여부', r'배당.{0,10}(?:확정|가결|승인\s*여부)|실제\s*배당', 'dividendApproved'),
)
REGULATORY_MILESTONE_FIELDS = (
    ('공시의 단계', r'승인|신청|어떤\s*단계', 'milestone'),
    ('본문에 기재된 신청일', r'신청\s*(?:일|날짜)|언제\s*신청', 'applicationDate'),
    ('본문에 기재된 완료일', r'완료\s*(?:일|날짜)|(?:승인|충돌|불일치)', 'completionDate'),
    ('공시에 적힌 사실확인일', r'신청|사실\s*확인\s*일', 'confirmDate'),
    ('사실확인일의 원문 설명', r'신청.{0,12}(?:일|날짜)|사실\s*확인\s*일|충돌|불일치|문구', 'confirmationWording'),
    ('식약처 공식 승인일', r'승인\s*(?:일|날짜)|언제\s*승인|승인\s*(?:됐|받았|되었)|승인\s*여부|충돌|불일치', 'approvalDate'),
    ('회사 내부의 승인 통지 수령 시점', r'통지|수령\s*(?:일|시각|시점)', 'internalNoticeDate'),
)
SUBSIDIARY_DIVIDEND_FIELDS = (
    ('실제 배당 대상 회사', r'어느\s*회사|어느\s*법인|자회사|실제\s*대상|홀딩스\s*자체', 'reporter'),
    ('보통주 1주당 배당금', r'주당|1\s*주\s*당', 'dividendPerShare'),
    ('총 배당금', r'총액|총\s*배당|배당금\s*총', 'dividendTotal'),
    ('배당 기준일', r'기준\s*일', 'dividendRecordDate'),
    ('주주총회 예정일', r'(?:주총|주주\s*총회).{0,7}(?:예정|일시|날짜|언제)', 'dividendMeetingPlan'),
    ('이사회 결의일', r'이사회.{0,8}(?:결의|결정)\s*일', 'dividendBoardDate'),
    ('주주총회의 실제 배당 승인 여부', r'확정|가결|배당.{0,10}(?:승인|실제\s*지급)|(?:실제|최종).{0,6}배당', 'dividendApproved'),
)
DIVIDEND_RECORD_FIELDS = (
    ('배당을 위한 주주명부 기준일', r'기준\s*일|권리\s*주주', 'dividendRecordDate'),
    ('주주명부 기준일 설정 목적', r'목적|권리\s*주주', 'recordPurpose'),
    ('기준일 설정 공시의 범위', r'배당|확정|지급', 'recordOnly'),
    ('해당 접수의 배당금 액수', r'배당금|액수|금액|주당', 'dividendAmount'),
    ('해당 접수의 지급 여부', r'지급|확정', 'dividendPayment'),
)
SUSPENSION_FIELDS = (
    ('제1심 판결문 송달일', r'제\s*1\s*심|8월|판결문\s*송달', 'firstInstanceReceived'),
    ('이번 집행정지 결정문 송달일', r'결정문|송달|집행\s*정지|정정', 'courtUpdate'),
    ('효력정지 기간과 종료 조건', r'기간|종료|30\s*일|효력', 'injunctionPeriod'),
    ('본안 사건 결과의 최종 확정 여부', r'본안|최종|확정', 'finalMerits'),
)
DISPOSAL_DECISION_FIELDS = (
    ('자회사 공시에서 실제 처분을 결정한 회사', r'어느\s*회사|주체|자회사', 'reporter'),
    ('처분하기로 한 보통주 수량', r'수량|몇\s*주|주식\s*수', 'plannedShares'),
    ('예정된 주당 처분 가격', r'주당|처분\s*가격', 'plannedPrice'),
    ('처분예정금액', r'금액|가액|총액', 'plannedAmount'),
    ('처분예정일', r'예정\s*(?:일|기한|기간)|언제', 'plannedDay'),
    ('자기주식 처분 목적', r'목적|이유|교환\s*사채', 'purpose'),
    ('처분결정일', r'결의\s*일|결정\s*일', 'decisionDate'),
    ('실제 처분이 확정되는 조건', r'실제|확정|교환권\s*행사', 'actualTiming'),
    ('실제 교환권 행사 여부', r'실제|확정|교환권\s*행사', 'actualExchange'),
)
DISPOSAL_RESULT_FIELDS = (
    ('결과보고서의 수량·주당가액·총액', r'수량|금액|가액|가격|얼마|몇\s*주|보고\s*일|처분\s*일', 'reportedResult'),
    ('교환청구된 것으로 간주한 근거', r'간주|교환|실제|확정|보유\s*량|수량|금액|가액|처분', 'assumption'),
    ('실제 처분 내용을 확정하는 조건', r'교환|실제|조건|확정|수량|금액|가액|처분', 'actualTiming'),
    ('실제 교환권 행사 또는 처분 확정 여부', r'실제|확정|교환권\s*행사', 'actualExchange'),
)
TRUST_RESULT_FIELDS = (
    ('신탁계약 해지일', r'해지\s*(?:일|날짜)|언제\s*해지', 'trustTerminated'),
    ('해지 뒤 보통주 보유상황 A', r'보유\s*상황|해지\s*(?:후|뒤).{0,14}보유', 'trustHolding'),
    ('기존 보유 수량과 해지 후 계좌 입고 수량', r'기존\s*보유|입고|합산|보유\s*상황.{0,6}[Aa]', 'trustHoldingNote'),
)
ANNUAL_RESULT_VALUES = (
    ('당해·직전 사업연도의 매출액과 증감', r'매출\s*액|매출.{0,5}증감', 'sales'),
    ('당해·직전 사업연도의 영업이익과 증감', r'영업\s*이익', 'profit'),
    ('당해·직전 사업연도의 법인세비용차감전계속사업이익과 증감', r'법인세.{0,8}(?:이익|차감)|계속\s*사업\s*이익', 'pretax'),
    ('당해·직전 사업연도의 당기순이익과 증감', r'당기\s*순\s*이익|순\s*이익', 'netIncome'),
)
PROVISIONAL_METRICS = (
    ('매출액', r'매출', 'sales'),
    ('영업이익', r'영업\s*이익', 'profit'),
    ('당기순이익', r'순\s*(?:이익|손익|익)|당기\s*손익', 'netIncome'),
)
RESULT_FIELD_ALIASES = {
    'provisional_results': (
        ('period', 'currentPeriod'), ('unit', 'financialUnit'),
        ('profit', 'operatingProfit'), ('warning', 'preliminaryStatus'),
    ),
    'annual_result_change': (
        ('statementBasis', 'statement'), ('unit', 'financialHeaders'),
        ('profit', 'operatingProfit'), ('warning', 'preliminaryStatus'),
    ),
}
ANNUAL_REPORT_FIELDS = (
    ('사업연도 시작일', r'결산\s*기|사업\s*연도|시작\s*일', 'periodStart'),
    ('사업연도 종료일', r'결산\s*기|사업\s*연도|종료\s*일', 'periodEnd'),
    ('표에서 확인한 기준연도', r'기준\s*연도', 'statementYear'),
    ('표에서 확인한 표시 단위', r'단위', 'statementUnit'),
    ('사업보고서 정정 항목', r'정정\s*(?:내용|사항|항목|범위)|바뀐|달라진', 'correctionScope'),
    ('별도 재무제표 정정 항목', r'정정\s*(?:내용|사항|항목|범위)|바뀐|달라진', 'correctionSeparate'),
)


def director_fields(query):
    before = re.search(r'전후|전\s*[·/→-]\s*후|(?:변경|선임|퇴임)\s*전', query)
    after = re.search(r'전후|전\s*[·/→-]\s*후|(?:변경|선임|퇴임)\s*후', query)
    editions = [('변경 전','Before'),('변경 후','After')] if bool(before) == bool(after) else (
        [('변경 전','Before')] if before else [('변경 후','After')])
    return [(f'{edition} {label}', pattern, field + suffix)
            for label, pattern, field in DIRECTOR_FIELDS for edition, suffix in editions]


def annual_fields(query, locations):
    separate = bool(re.search(r'별도|개별', query))
    connected = '연결' in query
    assets = []
    if separate or not connected:
        assets.append(('별도 자산총계', r'자산', 'separateAssets'))
    if connected or not separate:
        assets.append(('연결 자산총계', r'자산', 'consolidatedAssets'))
    return assets + [field for field in ANNUAL_REPORT_FIELDS if field[2] != 'correctionSeparate' or field[2] in locations]


def annual_result_fields(query):
    values = '|'.join(pattern for _, pattern, _ in ANNUAL_RESULT_VALUES)
    return [
        ('재무제표의 종류', rf'개별|별도|연결|재무제표의?\s*종류|{values}', 'statementBasis'),
        ('표의 단위와 당해·직전 열', rf'단위|열\s*제목|{values}', 'unit'),
        *ANNUAL_RESULT_VALUES,
        ('외부감사 후 변동 가능성', r'감사|잠정|확정', 'warning'),
        ('외부감사 후 최종 수치', r'(?:감사.{0,14}(?:최종|확정)|(?:최종|확정).{0,9}(?:금액|값|수치))', 'auditedResult'),
    ]


def provisional_fields(query):
    metric_patterns = '|'.join(pattern for _, pattern, _ in PROVISIONAL_METRICS)
    cumulative = re.search(r'누계|누적', query)
    previous = r'전기|직전\s*분기|전환'
    current = not cumulative or re.search(rf'당기|당해|각각|나란히|{previous}', query)
    fields = [
        ('표의 표시 단위', rf'단위|{metric_patterns}', 'unit'),
        ('공시의 재무제표 범위', r'연결|별도|개별|재무\s*제표', 'statementBasis'),
    ]
    if current:
        fields.append(('당기실적 기간', rf'기간|{metric_patterns}', 'period'))
        fields.extend((f'당기 {name} 및 공시상의 전기·전년 열', pattern, key)
                      for name, pattern, key in PROVISIONAL_METRICS)
    if cumulative:
        fields.append(('당기누계실적 기간', r'누계|누적', 'cumulativePeriod'))
        fields.extend((f'누계 {name}', pattern, key + 'Cumulative')
                      for name, pattern, key in PROVISIONAL_METRICS)
    fields.extend([
        ('잠정실적과 감사 확인 범위', r'잠정|감사|확정|최종', 'warning'),
        ('감사 후 확정 실적', r'감사|확정|최종', 'auditedResult'),
    ])
    return fields


def filing_evidence_focus(query, rows):
    if not query:
        return []
    by_role = {}
    for row in rows:
        if not row.get('source_sha256') or not row.get('location', {}).get('xpath') or row.get('content_kind') == 'location_only':
            continue
        loc = row['location']
        locations = by_role.setdefault(loc.get('role'), {})
        locations.setdefault(loc.get('field'), row['passage_id'])
        if loc.get('role') == 'regulatory_milestone' and loc.get('clinical_registry'):
            locations.setdefault('approvalDate', row['passage_id'])
        if loc.get('role') == 'archived_annual_report' and loc.get('field') == 'separateAssets':
            if loc.get('statement_period'):
                locations.setdefault('statementYear', row['passage_id'])
            if loc.get('unit'):
                locations.setdefault('statementUnit', row['passage_id'])
    annual = by_role.get('archived_annual_report', {})
    if no_consolidated := annual.get('noConsolidated'):
        annual.setdefault('consolidatedAssets', no_consolidated)
    for role, aliases in RESULT_FIELD_ALIASES.items():
        locations = by_role.get(role, {})
        for field, alias in aliases:
            if passage := locations.get(alias):
                locations.setdefault(field, passage)
    scopes = [('marketing_approval', APPROVAL_FIELDS), ('director_change', director_fields(query)),
              ('contract_termination', TERMINATION_FIELDS), ('cp_operations', CP_OPERATIONS_FIELDS),
              ('agm_convocation', CONVOCATION_FIELDS), ('regulatory_milestone', [field for field in REGULATORY_MILESTONE_FIELDS
                if field[2] not in {'completionDate','applicationDate'} or field[2] in by_role.get('regulatory_milestone', {})]),
              ('subsidiary_dividend', SUBSIDIARY_DIVIDEND_FIELDS), ('dividend_record_date', DIVIDEND_RECORD_FIELDS),
              ('suspension_correction', SUSPENSION_FIELDS), ('archived_annual_report', annual_fields(query, annual)),
              ('treasury_disposal_decision', [field for field in DISPOSAL_DECISION_FIELDS
                if field[2] not in {'reporter','actualTiming'} or field[2] in by_role.get('treasury_disposal_decision', {})]),
              ('treasury_disposal_result', DISPOSAL_RESULT_FIELDS), ('trust_result', TRUST_RESULT_FIELDS),
              ('annual_result_change', annual_result_fields(query)), ('provisional_results', provisional_fields(query))]
    return [{'label': label, 'passage_id': locations.get(field)}
            for role, candidates in scopes if (locations := by_role.get(role))
            for label, pattern, field in candidates if re.search(pattern, query)]
