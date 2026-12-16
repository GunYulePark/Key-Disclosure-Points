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
    ('정기주총 현금배당안', r'배당\s*(?:안|예정|제안)|(?:계획|상정).{0,10}배당', 'dividendProposal'),
    ('현금배당 승인 여부', r'배당.{0,10}(?:확정|가결|승인\s*여부)|실제\s*배당', 'dividendApproved'),
)
REGULATORY_MILESTONE_FIELDS = (
    ('공시의 단계', r'승인|신청|어떤\s*단계', 'milestone'),
    ('신청 사실확인일', r'신청|사실\s*확인\s*일', 'confirmDate'),
    ('신청 사실확인일의 원문 설명', r'신청.{0,12}(?:일|날짜)|사실\s*확인\s*일', 'confirmationWording'),
    ('승인일', r'승인\s*(?:일|날짜)|언제\s*승인|승인\s*(?:됐|받았|되었)|승인\s*여부', 'approvalDate'),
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
ANNUAL_REPORT_FIELDS = (
    ('사업연도 시작일', r'결산\s*기|사업\s*연도|시작\s*일', 'periodStart'),
    ('사업연도 종료일', r'결산\s*기|사업\s*연도|종료\s*일', 'periodEnd'),
    ('별도 자산총계', r'자산', 'separateAssets'),
    ('표에서 확인한 기준연도', r'자산|기준\s*연도', 'statementYear'),
    ('표에서 확인한 표시 단위', r'자산|단위', 'statementUnit'),
    ('연결 자산총계', r'연결.{0,8}자산|자산.{0,7}연결', 'consolidatedAssets'),
)


def director_fields(query):
    before = re.search(r'전후|전\s*[·/→-]\s*후|(?:변경|선임|퇴임)\s*전', query)
    after = re.search(r'전후|전\s*[·/→-]\s*후|(?:변경|선임|퇴임)\s*후', query)
    editions = [('변경 전','Before'),('변경 후','After')] if bool(before) == bool(after) else (
        [('변경 전','Before')] if before else [('변경 후','After')])
    return [(f'{edition} {label}', pattern, field + suffix)
            for label, pattern, field in DIRECTOR_FIELDS for edition, suffix in editions]


def filing_evidence_focus(query, rows):
    if not query:
        return []
    by_role = {}
    for row in rows:
        if not row.get('source_sha256') or not row.get('location', {}).get('xpath') or row.get('content_kind') == 'location_only':
            continue
        loc = row['location']
        by_role.setdefault(loc.get('role'), {}).setdefault(loc.get('field'), row['passage_id'])
    scopes = [('marketing_approval', APPROVAL_FIELDS), ('director_change', director_fields(query)),
              ('contract_termination', TERMINATION_FIELDS), ('cp_operations', CP_OPERATIONS_FIELDS),
              ('agm_convocation', CONVOCATION_FIELDS), ('regulatory_milestone', REGULATORY_MILESTONE_FIELDS),
              ('subsidiary_dividend', SUBSIDIARY_DIVIDEND_FIELDS), ('archived_annual_report', ANNUAL_REPORT_FIELDS)]
    return [{'label': label, 'passage_id': locations.get(field)}
            for role, candidates in scopes if (locations := by_role.get(role))
            for label, pattern, field in candidates if re.search(pattern, query)]
