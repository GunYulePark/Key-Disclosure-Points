import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {candidateLimit} from './disclosure-hybrid.mjs';
import {disclosureQueryScope} from './disclosure-query-scope.mjs';
import {allocateEvidence} from './disclosure-version-rows.mjs';
import {localCorpusPath, localPublicIndex} from './local-public-index.mjs';
import {disclosureCutoff} from '../../src/disclosure-cutoff-base.mjs';
import {disclosureCompanyNames, hasOutsideCorpusIssuer, kyongboReportingIssuer} from '../../src/disclosure-query-base.mjs';
import {acceptsInquiryFollowUpTopic, asksForLatestRevision, inquiryFollowUpIntent, inquiryFollowUpIssuer,
  kyongboSuspensionLookup, matchesRevisionPublication, revisionFilingTopic, revisionPublicationScope, unsupportedRevisionClaims} from '../../src/revision-query-base.mjs';
import suspensionReport from '../../src/kyongbo-suspension-status.json' with {type:'json'};
import {kindTreasuryCorrectionReview} from '../../src/treasury-kind-corrections.mjs';

const issuers = {'종근당':['185750','00992871'], '종근당홀딩스':['001630','00149354'], '경보제약':['214390','00101664']};
const followUpFields = new Set(['inquiry_followup','inquiry_followup_link','inquiry_followup_amount','inquiry_followup_amount_limit']);
const suspensionFields = {suspension_order:'order', suspension_group_13:'groupThirteen', suspension_group_10:'groupTen'};
const fields = new Set(['response','impact','investment_amount','equity_ratio','investment_note','treasury_attachment',
  'treasury_body','separate_note','related_date','planned_end','pay_total','initial_date_notation',
  'business_purpose','business_funding','business_relation','business_risk','business_outlook','business_staff',
  'agm_vote_hours','agm_vote_dates','agm_voting_provider','inquiry_reference','inquiry_schedule','xbrl_metadata',...followUpFields,
  ...Object.keys(suspensionFields)]);
const roles = {
  correction_table:'정정사항', previous_body:'직전 공시 본문', corrected_body:'정정 공시 본문',
  related_date:'관련 공시 제출일', planned_end:'투자 종료 예정일',
  initial_date_notation:'최초제출일 원문 표기', correction_note:'정정신고 설명', follow_up:'별도 후속 공시', periodic_status:'후속 분기보고서 제재 현황',
};
const keys = new Set(['id','company','stockCode','corporationCode','revision','revisionOn','family','receipt','publishedOn',
  'periodEnd','fiscalCycle','title','field','role','url','sha256','text','xpath','rowUrl','confirmedChange']);
const errors = ['invalid_public_revision_corpus','invalid_public_revision_chunk','conflicting_public_revision_receipt'];
const object = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const text = (value, limit) => typeof value === 'string' && value.length > 0 && value.length <= limit;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const receipt = value => typeof value === 'string' && /^\d{14}$/.test(value);
const day = value => value.slice(0,8).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');
const familyKey = row => [row.family,row.revisionOn,row.periodEnd,row.fiscalCycle].join('\0');

function officialViewer(link, number) {
  try {
    const url = new URL(link);
    const allowed = ['rcpNo','dcmNo','eleId','offset','length','dtd'];
    return url.origin === 'https://dart.fss.or.kr' && url.pathname === '/report/viewer.do' &&
      !url.username && !url.password && !url.hash && [...url.searchParams].length === allowed.length &&
      allowed.every(key => url.searchParams.getAll(key).length === 1) &&
      url.searchParams.get('rcpNo') === number && /^\d+$/.test(url.searchParams.get('dcmNo') ?? '') &&
      ['HTML','dart3.xsd','dart4.xsd'].includes(url.searchParams.get('dtd'));
  } catch {
    return false;
  }
}

export function validateRevisionCorpus(corpus) {
  if (!object(corpus) || Object.keys(corpus).some(key => !['schemaVersion','kind','checkedThrough','chunks'].includes(key)) ||
      corpus.schemaVersion !== 1 || corpus.kind !== 'public-revision-rows' || !date(corpus.checkedThrough) ||
      !Array.isArray(corpus.chunks) || !corpus.chunks.length || corpus.chunks.length > 1500) throw new Error(errors[0]);
  const ids = new Set();
  const lineage = new Map();
  const replies = new Map();
  const periodic = [];
  for (const row of corpus.chunks) {
    const issuer = object(row) && Object.hasOwn(issuers,row.company) && issuers[row.company];
    const later = row?.role === 'follow_up' || row?.role === 'periodic_status';
    if (!issuer || Object.keys(row).some(key => !keys.has(key)) || !/^[a-f\d]{24}$/.test(row.id) || ids.has(row.id) ||
        row.stockCode !== issuer[0] || row.corporationCode !== issuer[1] ||
        ![row.revision,row.family,row.receipt].every(receipt) || row.family === row.revision ||
        !date(row.revisionOn) || row.revisionOn !== day(row.revision) || row.revisionOn > corpus.checkedThrough ||
        !date(row.publishedOn) || row.publishedOn !== day(row.receipt) || row.publishedOn > corpus.checkedThrough ||
        (later ? row.publishedOn <= row.revisionOn : row.publishedOn > row.revisionOn) ||
        day(row.family) > row.publishedOn || (row.periodEnd !== null && (!date(row.periodEnd) || row.periodEnd >= row.publishedOn)) ||
        (row.fiscalCycle !== undefined && (typeof row.fiscalCycle !== 'string' || !/^\d{1,4}$/.test(row.fiscalCycle))) ||
        !fields.has(row.field) || !Object.hasOwn(roles,row.role) || !officialViewer(row.url,row.receipt) ||
        (followUpFields.has(row.field) !== (row.role === 'follow_up')) ||
        (Object.hasOwn(suspensionFields,row.field) !== (row.role === 'periodic_status')) ||
        (row.role === 'previous_body' || later ? row.receipt === row.revision : row.receipt !== row.revision) ||
        !/^[a-f\d]{64}$/.test(row.sha256) || !text(row.xpath,300) || !row.xpath.startsWith('/html/body/') ||
        !text(row.title,230) || !text(row.text,1800) || typeof row.confirmedChange !== 'boolean' ||
        (row.rowUrl !== null && (!text(row.rowUrl,1300) || !row.rowUrl.startsWith(row.url + '#') ||
          !row.rowUrl.includes(':~:text=')))) throw new Error(errors[1]);
    ids.add(row.id);
    if (row.role === 'follow_up') {
      if (disclosureCompanyNames[inquiryFollowUpIssuer(row.receipt)] !== row.company) throw new Error(errors[1]);
      const previous = replies.get(row.receipt);
      if (previous && (previous.revision !== row.revision || previous.company !== row.company ||
          previous.url !== row.url || previous.sha256 !== row.sha256 || familyKey(previous) !== familyKey(row))) throw new Error(errors[2]);
      replies.set(row.receipt,row);
    } else if (row.role === 'periodic_status') {
      const source = suspensionReport.rows[suspensionFields[row.field]];
      if (row.receipt !== suspensionReport.receipt || row.revision !== suspensionReport.anchorReceipt ||
          row.company !== disclosureCompanyNames[suspensionReport.company] || row.periodEnd !== suspensionReport.periodEnd ||
          row.sha256 !== suspensionReport.sha256 || row.rowUrl !== source.url || row.xpath !== source.xpath || row.text !== source.excerpt) {
        throw new Error(errors[1]);
      }
      periodic.push(row);
    } else {
      const previous = lineage.get(row.revision);
      if (previous && (previous.company !== row.company || familyKey(previous) !== familyKey(row))) throw new Error(errors[2]);
      lineage.set(row.revision,row);
    }
  }
  for (const row of replies.values()) {
    const anchor = lineage.get(row.revision);
    if (!anchor || familyKey(anchor) !== familyKey(row) || row.company !== anchor.company &&
        (row.company !== '종근당홀딩스' || anchor.company !== '경보제약')) throw new Error(errors[2]);
  }
  for (const row of periodic) {
    const anchor = lineage.get(row.revision);
    if (!anchor || anchor.company !== row.company || anchor.family !== row.family || anchor.revisionOn !== row.revisionOn) {
      throw new Error(errors[2]);
    }
  }
  if (periodic.length && (periodic.length !== Object.keys(suspensionFields).length || new Set(periodic.map(row => row.field)).size !== periodic.length)) {
    throw new Error(errors[2]);
  }
  return corpus;
}

const store = localPublicIndex('revision',validateRevisionCorpus,errors);
export const revisionIndexFile = store.path;
export const inspectRevisionIndex = store.inspect;

function requestFields(question, missingClaims, inquiryReceipt) {
  const topic = revisionFilingTopic(question);
  if (topic === 'xbrl_metadata') return ['xbrl_metadata'];
  if (inquiryReceipt || topic === 'inquiry_reference') {
    const details = [];
    if (!inquiryReceipt) {
      if (/관련\s*공시(?:\s*(?:일자?|날짜|기재))?/u.test(question)) details.push('inquiry_reference');
      if (/재\s*공시\s*예정일|예정된\s*재\s*공시일/u.test(question)) details.push('inquiry_schedule');
    }
    const followUp = inquiryFollowUpIntent(question,Boolean(inquiryReceipt));
    if (followUp.report || inquiryReceipt && !followUp.final) details.push('inquiry_followup','inquiry_followup_link');
    if (followUp.amount) details.push('inquiry_followup_amount','inquiry_followup_amount_limit');
    return details.length || missingClaims.length ? details : ['inquiry_reference'];
  }
  if (topic === 'agm_vote_hours') {
    const details = [];
    if (/운영\s*기관|관리\s*기관|위탁\s*(?:사|기관)|수탁\s*기관|어느\s*시스템/u.test(question)) details.push('agm_voting_provider');
    if (/행사\s*기간|(?:시작|종료|마감)\s*(?:일|날짜)|기간\s*날짜/u.test(question)) details.push('agm_vote_dates');
    if (!details.length || /접속\s*시간|공휴일|휴일|마감\s*시간|시작\s*시간/u.test(question)) details.push('agm_vote_hours');
    return details;
  }
  if (topic === 'business_purpose') {
    const details = [
      ['business_funding', /영업\s*비밀|투자\s*(?:금액|규모|소요액)|자금\s*(?:조달|소요액)|투자\s*회수/u],
      ['business_relation', /기존\s*사업.{0,12}(?:연관|관련)/u],
      ['business_risk', /위험|위약금|계약\s*해지/u],
      ['business_outlook', /추진\s*(?:계획|예정)|1\s*년\s*이내/u],
      ['business_staff', /인력|조직\s*(?:구성|확보)/u],
    ].filter(([, pattern]) => pattern.test(question)).map(([field]) => field);
    return details.length ? details : ['business_purpose'];
  }
  const found = [];
  if (/향후\s*대책|대응|(?:일시|본)\s*집행정지|(?<!\d)5\s*(?:번|\.(?!\d))/u.test(question)) found.push('response');
  if (/영업\s*정지\s*영향|(?<!\d)6\s*(?:번|\.(?!\d))/u.test(question)) found.push('impact');
  if (/투자\s*금액|투자금/u.test(question)) found.push('investment_amount');
  if (/자기자본\s*대비|대비.{0,8}비율/u.test(question)) found.push('equity_ratio');
  if (/증액\s*사유|설비\s*증가|기타\s*투자\s*판단/u.test(question)) found.push('investment_note');
  if (/자기\s*주식\s*보고서.{0,8}첨부|\[첨부\]\s*자기주식/u.test(question) &&
      (!missingClaims.includes('actual_treasury_attachment') || /정정\s*(?:표|사항)/u.test(question))) found.push('treasury_attachment');
  if (/자기\s*주식\s*보유현황|주식의\s*총수\s*등/u.test(question)) found.push('treasury_body');
  if (/주석.{0,8}11|종속기업\s*투자|종속기업.{0,16}관계기업\s*투자/u.test(question)) found.push('separate_note');
  if (/관련\s*공시.{0,10}제출일/u.test(question)) found.push('related_date');
  if (/투자.{0,12}종료\s*예정일|투자\s*종료일/u.test(question)) found.push('planned_end');
  if (/보수\s*총액|임원(?:의)?\s*보수|1\s*인당\s*평균\s*보수/u.test(question)) found.push('pay_total');
  if (/최초\s*제출일.{0,10}(?:표기|오기)|(?:표기|오기).{0,10}최초\s*제출일/u.test(question)) found.push('initial_date_notation');
  return found;
}

function requestRoles(question, field, suspension) {
  if (followUpFields.has(field)) return ['follow_up'];
  if (Object.hasOwn(suspensionFields,field)) return ['periodic_status'];
  if (suspension?.service && field === 'response') return ['corrected_body', ...(suspension.firstInstance ? ['correction_table'] : [])];
  if (field === 'related_date' || field === 'planned_end' || field === 'initial_date_notation') return [field];
  const correction = /정정\s*(?:표|사항)/u.test(question);
  if (field === 'xbrl_metadata') {
    const note = /정오표/u.test(question);
    const values = unsupportedRevisionClaims(question).includes('xbrl_metadata_values');
    return [...(!note || correction || values ? ['correction_table'] : []),
      ...(note || values ? ['correction_note'] : [])];
  }
  const body = /본문/u.test(question);
  const both = /앞뒤|전\s*[·/→-]?\s*후/u.test(question);
  const previous = both || /직전|최초|이전|앞선|정정\s*전\s*본문/u.test(question);
  const corrected = both || !previous || /[·와과]\s*정정|정정\s*(?:후|본문)|수정\s*본문/u.test(question);
  if (field === 'agm_voting_provider' && !body) return [previous ? 'previous_body' : 'corrected_body'];
  if (field === 'inquiry_schedule' && !body) return previous ? ['previous_body'] : ['corrected_body'];
  if (!body) return ['correction_table'];
  return [...(correction ? ['correction_table'] : []),...(previous ? ['previous_body'] : []),
    ...(corrected ? ['corrected_body'] : [])];
}

function restrictRevisions(chunks, scope, question, asOf, requested, directIssuer, inquiryReceipt, suspension) {
  if (scope.invalidReportTitlePeriod) return [];
  const publication = revisionPublicationScope(question);
  if (suspension?.correction) {
    const {publishedOn,filings} = suspensionReport.correction;
    if (asOf < publishedOn || scope.periodEnds.length || !matchesRevisionPublication(publishedOn,publication)) return [];
    const targets = Object.entries(filings).filter(([issuer, filing]) =>
      (!scope.issuers.length || scope.issuers.includes(disclosureCompanyNames[issuer])) &&
      (!scope.receipts.length || scope.receipts.includes(filing.receipt))).map(([,filing]) => filing.receipt);
    return chunks.filter(row => targets.includes(row.receipt) && row.revision === row.receipt && row.field === 'response' &&
      (row.role === 'corrected_body' || suspension.firstInstance && row.role === 'correction_table'));
  }
  if (suspension) {
    const issuer = disclosureCompanyNames[suspensionReport.company];
    if (asOf < suspensionReport.publishedOn || scope.issuers.some(name => name !== issuer) ||
        scope.receipts.length > 1 || scope.receipts.length && scope.receipts[0] !== suspensionReport.receipt ||
        scope.periodEnds.some(period => period !== suspensionReport.periodEnd) ||
        !matchesRevisionPublication(suspensionReport.publishedOn,suspension.publicationDates)) return [];
    return chunks.filter(row => row.revision === suspensionReport.anchorReceipt && row.company === issuer &&
      (row.role === 'periodic_status' || suspension.service && !scope.receipts.length &&
        row.receipt === suspensionReport.anchorReceipt && row.role === 'corrected_body' && row.field === 'response'));
  }
  if (inquiryReceipt) {
    if (scope.periodEnds.length || !acceptsInquiryFollowUpTopic(question)) return [];
    return chunks.filter(row => row.role === 'follow_up' && row.receipt === inquiryReceipt && row.publishedOn <= asOf &&
      (!scope.issuers.length || scope.issuers.includes(row.company)) && matchesRevisionPublication(row.publishedOn,publication));
  }
  const topic = revisionFilingTopic(question);
  const followUp = requested.some(field => followUpFields.has(field));
  const eligible = chunks.filter(row => row.role !== 'periodic_status' && row.revisionOn <= asOf && row.publishedOn <= asOf &&
    (row.role !== 'follow_up' || followUp && directIssuer.get(row.revision) === row.company) &&
    (!scope.receipts.length || scope.receipts.includes(row.revision)) &&
    (!scope.issuers.length || scope.issuers.includes(row.company)) &&
    (!scope.periodEnds.length || row.periodEnd !== null &&
      (scope.issuerPeriods ? row.periodEnd === scope.issuerPeriods[row.company] : scope.periodEnds.includes(row.periodEnd))) &&
    matchesRevisionPublication(row.revisionOn, publication) &&
    (topic !== 'agm_vote_hours' || !scope.fiscalCycles?.length || scope.fiscalCycles.includes(row.fiscalCycle)) &&
    (topic !== 'suspension' || /영업\s*정지/u.test(row.title)) &&
    (topic !== 'investment' || /신규\s*시설\s*투자/u.test(row.title)));
  if (topic === 'pay_total' || topic === 'business_purpose' || topic === 'agm_vote_hours' || topic === 'inquiry_reference' ||
      topic === 'xbrl_metadata') {
    const relevant = new Set(eligible.filter(row => row.field === topic).map(row => row.revision));
    return eligible.filter(row => relevant.has(row.revision));
  }
  if (scope.receipts.length || !requested.length) return eligible;
  const available = eligible.filter(row => requested.includes(row.field));
  if (!available.length) return eligible;
  const families = new Set(available.map(row => row.family));
  return eligible.filter(row => families.has(row.family));
}

function chooseRows(ranking, rows, question, requested, byId, suspension) {
  const targets = [...new Set(rows.map(row => row.revision))].flatMap(revision =>
    requested.flatMap(field => requestRoles(question,field,suspension).map(role => [revision,field,role].join(':'))));
  if (!targets.length || targets.length > 12) return {ranking, selected:new Set(), unavailable:targets};
  const targetSet = new Set(targets);
  const found = new Set();
  const hits = new Map(ranking.map(({id}) => {
    const row = byId.get(id);
    const slot = [row.revision,row.field,row.role].join(':');
    if (!targetSet.has(slot)) return [id,[]];
    found.add(slot);
    return [id,[{slot}]];
  }));
  const supported = targets.filter(slot => found.has(slot));
  const plan = supported.length ? allocateEvidence(ranking,supported,hits,true) : null;
  const selected = new Set(plan?.ids);
  return {ranking:[...ranking.filter(row => selected.has(row.id)),...ranking.filter(row => !selected.has(row.id))],
    selected, unavailable:plan ? targets.filter(slot => !found.has(slot)) : targets};
}

export async function loadRevisionSearch(filename = revisionIndexFile) {
  const {corpus,fingerprint,close,forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(chunk => [chunk.id,chunk]));
  const directIssuer = new Map(corpus.chunks.filter(row => row.role !== 'follow_up' && row.role !== 'periodic_status').map(row => [row.revision,row.company]));
  return {close, fingerprint, async search(payload, {diagnostics = false} = {}) {
    if (!object(payload) || Object.keys(payload).some(key => !['question','asOf','issuer','snapshotFingerprint'].includes(key)) ||
        typeof payload.question !== 'string' || !text(payload.question.trim(),450) ||
        (payload.asOf !== undefined && !date(payload.asOf)) ||
        (payload.snapshotFingerprint !== undefined && (typeof payload.snapshotFingerprint !== 'string' ||
          !/^[a-f0-9]{64}$/.test(payload.snapshotFingerprint))) ||
        (payload.issuer !== undefined && !Object.hasOwn(issuers,payload.issuer))) throw new Error('invalid_revision_query');
    const query = payload.question.normalize('NFKC').trim();
    const kindTreasury = kindTreasuryCorrectionReview(query,payload.asOf ?? corpus.checkedThrough,payload.issuer);
    const cutoff = kindTreasury?.cutoff ?? disclosureCutoff(query);
    if (cutoff.state === 'invalid' || cutoff.state === 'ambiguous' ||
        (cutoff.state === 'dated' && payload.asOf && cutoff.date !== payload.asOf)) throw new Error('invalid_revision_query');
    const asOf = cutoff.state === 'dated' ? cutoff.date : payload.asOf ?? corpus.checkedThrough;
    const question = cutoff.text;
    const scope = disclosureQueryScope(question);
    if (!scope.issuers.length && payload.issuer) scope.issuers = [payload.issuer];
    const company = kyongboReportingIssuer(question);
    if (company) scope.issuers = [disclosureCompanyNames[company]];
    const summary = {asOf,...(kindTreasury?.minute && {asOfMinute:kindTreasury.minute}),checkedThrough:corpus.checkedThrough,fingerprint,scope};
    const empty = {contextLimit:0, passages:[]};
    if (payload.snapshotFingerprint && payload.snapshotFingerprint !== fingerprint) {
      return {...summary,...empty,state:'stale_snapshot'};
    }
    if (kindTreasury) {
      const {choices,selected,rows} = kindTreasury;
      if (choices.length) return {...summary,...empty,state:'choose_revision',
        choices:choices.map(({receipt,publishedOn,publishedAt}) => ({receipt,publishedOn,publishedAt,company:kindTreasury.company}))};
      if (!selected) return {...summary,...empty,state:'no_evidence'};
      const {receipt,publishedOn,publishedAt,sha256,title,url} = selected;
      const passages = rows.map((row,index) => ({id:createHash('sha256').update(`${receipt}:${sha256}:${row.xpath}`).digest('hex').slice(0,24),
        receipt,publishedOn,publishedAt,sha256,title,url,company:kindTreasury.company,periodEnd:'2026-06-30',authority:'KIND',role:row.role,
        field:row.field,report:row.label,text:row.excerpt,rank:index+1,selected:true,locations:[{xpath:row.xpath,section:row.section}],
        verifiedRows:[{field:row.field,label:row.label,xpath:row.xpath,url:row.url,section:row.section}]}));
      return {...summary,state:'evidence',contextLimit:passages.length,passages,unavailable:['actual_treasury_attachment']};
    }
    if ((!scope.issuers.length && !scope.receipts.length) || hasOutsideCorpusIssuer(question)) {
      return {...summary,...empty,state:'out_of_scope'};
    }
    const inquiryReceipt = scope.receipts.length === 1 && inquiryFollowUpIssuer(scope.receipts[0]) ? scope.receipts[0] : undefined;
    const suspension = scope.issuers.length <= 1 ? kyongboSuspensionLookup(question) : undefined;
    const missingClaims = [...new Set([...unsupportedRevisionClaims(question,Boolean(inquiryReceipt)), ...(suspension ? ['merits_ruling'] : []),
      ...(suspension?.correction ? ['suspension_decision_date'] : [])])];
    let requested = suspension ? [...(suspension.order ? ['suspension_order'] : []),
      ...(suspension.progress ? ['suspension_group_13','suspension_group_10'] : []),
      ...(suspension.service && (!scope.receipts.length || suspension.correction) ? ['response'] : [])] : requestFields(question,missingClaims,inquiryReceipt);
    let matched = restrictRevisions(corpus.chunks,scope,question,asOf,requested,directIssuer,inquiryReceipt,suspension);
    const versions = [...new Map(matched.map(row => [row.revision,
      {receipt:row.revision, publishedOn:row.revisionOn, company:row.company}])).values()];
    if (versions.length > 1) {
      versions.sort((a,b) => b.receipt.localeCompare(a.receipt));
      if (!scope.receipts.length && asksForLatestRevision(question) && new Set(matched.map(row => row.family)).size === 1) {
        matched = matched.filter(row => row.revision === versions[0].receipt);
      } else {
        return {...summary,...empty,state:'choose_revision',choices:versions.slice(0,20)};
      }
    }
    if (!requested.length && !missingClaims.length &&
        /정정\s*(?:표|사항|내용|내역|항목)|변경\s*(?:내용|내역|항목)|(?:무엇|어떤\s*항목).{0,8}바뀌/u.test(question)) {
      requested = [...new Set(matched.filter(row => row.role === 'correction_table').map(row => row.field))];
    }
    const eligible = !inquiryReceipt && !suspension && /정정\s*(?:표|사항).{0,12}만/u.test(question) && !/본문/u.test(question)
      ? matched.filter(row => row.role === 'correction_table' && (!requested.length || requested.includes(row.field))) : matched;
    if (!eligible.length) return {...summary,...empty,state:'no_evidence'};
    const rank = await forQuery(question,asOf);
    const methods = await rank(eligible.map(row => row.id));
    const {ranking,selected,unavailable} = chooseRows(methods.hybrid,eligible,question,requested,byId,suspension);
    const passages = ranking.slice(0,candidateLimit).map(({id,score},i) => {
      const row = byId.get(id);
      return {...row, score, rank:i+1, selected:selected.has(id), report:roles[row.role],
        locations:[{xpath:row.xpath}], verifiedRows:row.rowUrl ? [{field:row.field, xpath:row.xpath, url:row.rowUrl}] : []};
    });
    const unresolvedClaims = missingClaims.filter(claim => {
      if (claim === 'inquiry_actual_followup') return !eligible.some(row => row.field === 'inquiry_followup');
      if (claim === 'agm_explicit_holidays') return !matched.some(row => row.field === 'agm_vote_hours' &&
        row.role === 'corrected_body' && row.confirmedChange && /공휴일도\s*행사\s*가능/u.test(row.text));
      return true;
    });
    return {...summary, state:selected.size ? 'evidence' : 'no_verified_fact', contextLimit:selected.size,
      eligibleCount:eligible.length, unavailable:[...unavailable,...unresolvedClaims], passages, ...(diagnostics && {methods})};
  }};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length < 3 || process.argv.length > 4) throw new Error('Usage: node scripts/merger-rag/revision-index.mjs .local/<public-corpus>.json [release]');
  const release = process.argv[3];
  if (release !== undefined && !/^[a-f0-9]{32}$/.test(release)) throw new Error('invalid_revision_release_id');
  const destination = release && fileURLToPath(new URL(`../../.local/revision-review/releases/${release}/index.json`, import.meta.url));
  console.log(JSON.stringify(await store.write(await localCorpusPath(process.argv[2]), destination)));
}
