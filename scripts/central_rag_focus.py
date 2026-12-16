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
              ('agm_convocation', CONVOCATION_FIELDS)]
    return [{'label': label, 'passage_id': locations.get(field)}
            for role, candidates in scopes if (locations := by_role.get(role))
            for label, pattern, field in candidates if re.search(pattern, query)]
