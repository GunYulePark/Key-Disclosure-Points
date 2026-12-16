import matched from './revision-kind-rows.json' with {type:'json'};
import originals from './treasury-kind-correction-body.json' with {type:'json'};
import {disclosureCutoff,minuteDisclosureCutoff} from './disclosure-cutoff-base.mjs';
import {disclosureQueryScope,hasOutsideCorpusIssuer} from './disclosure-query-base.mjs';
import {asksForLatestRevision} from './revision-query-base.mjs';

const publishedOn = '2026-10-22';
const company = '종근당';
const title = '종근당 2026년 반기보고서 정정';
const tableFields = {
  '/html/body/table[5]/tbody/tr[1]': {
    field:'treasury_attachment',label:'정정표의 자기주식보고서 첨부 행',text:'미첨부 → 첨부로 기재했습니다.',
    excerpt:'[첨부] 자기주식보고서 여 자기주식보고서 미첨부 (주1) 미첨부 (주2) 첨부',
  },
  '/html/body/table[5]/tbody/tr[2]': {
    field:'treasury_body',label:'정정표의 본문 변경 항목',text:'I. 회사의 개요 - 4. 주식의 총수 등의 내용을 변경한다고 기재했습니다.',
    excerpt:'I. 회사의 개요 - 4. 주식의 총수 등 여 내용 변경(추가, 수정, 삭제) (주1) 정정 전 (주2) 정정 후',
  },
};
const sections = [
  {key:'stock',field:'treasury_stock_total',label:'I.4 상세 보유현황 합계 행'},
  {key:'exercise',field:'treasury_exercise_period',label:'I.4 교환사채 권리행사 가능기간'},
];

const editions = new Map();
for (const row of matched.filter(row => row.kindReceipt.startsWith('20261022') && row.kindPublishedAt &&
  row.kindUrl.includes('/11012.htm') && Object.hasOwn(tableFields,row.kindXPath))) {
  const edition = editions.get(row.kindReceipt) ?? {receipt:row.kindReceipt,dartReceipt:row.dartReceipt,publishedOn,publishedAt:row.kindPublishedAt,title,
    url:row.kindUrl.split('#')[0],sha256:row.kindSha256,table:[]};
  edition.table.push({...tableFields[row.kindXPath],xpath:row.kindXPath,url:row.kindUrl,role:'correction_table'});
  editions.set(row.kindReceipt,edition);
}

export function kindTreasuryCorrectionSource(receipt) {
  return editions.get(receipt);
}

export function kindTreasuryCorrectionRows(receipt) {
  const edition = kindTreasuryCorrectionSource(receipt);
  if (!edition) return [];
  return [...edition.table,...sections.map(({key,field,label}) => ({field,label,text:originals.rows[key].value,
    excerpt:originals.rows[key].excerpt,xpath:originals.rows[key].xpath,url:`${edition.url}#${originals.section}`,role:'corrected_body',
    section:originals.section}))];
}

export function kindTreasuryCorrectionReview(text, dateLimit, issuer) {
  const {receipts} = disclosureQueryScope(text);
  const treasurySubject = /자기\s*주식|주식의\s*총수|교환\s*(?:권|사채)|첨부|보유\s*(?:현황|수량)/u.test(text);
  if (!treasurySubject && /\bxbrl\b|재무제표|자산|실적|감사|임원|정관|소집\s*공고|배당/iu.test(text)) return;
  const standard = disclosureCutoff(text);
  if (standard.state === 'invalid' && /\bdart\b|전자\s*공시\s*시스템/iu.test(text)) return;
  const timed = standard.state === 'invalid' && standard.reason === 'intraday' ? minuteDisclosureCutoff(text) : undefined;
  const halfYear = /반기\s*보고서/u.test(text);
  const hasKindScope = /\bkind\b|거래소/iu.test(text) || Boolean(timed && treasurySubject && halfYear);
  const named = hasKindScope && /정정/u.test(text) && (treasurySubject || halfYear);
  if (receipts.length ? !receipts.every(receipt => editions.has(receipt)) : !named) return;
  const cutoff = timed?.cutoff ?? standard;
  if (cutoff.state !== 'dated' && cutoff.state !== 'none') return;
  const asOf = cutoff.state === 'dated' ? cutoff.date : dateLimit;
  const {issuers,periodEnds,invalidReportTitlePeriod} = disclosureQueryScope(cutoff.text);
  if (!receipts.length && !issuers.length && !issuer) return;
  const eligible = !hasOutsideCorpusIssuer(cutoff.text) && !invalidReportTitlePeriod &&
    (issuers.length ? issuers.length === 1 && issuers[0] === company : !issuer || issuer === company) &&
    (!periodEnds.length || periodEnds.length === 1 && periodEnds[0] === originals.basis.periodEnd);
  const available = eligible ? [...editions.values()].filter(row =>
    (!asOf || row.publishedOn <= asOf) && (!timed || row.publishedOn < asOf || row.publishedAt <= timed.minute) &&
    (!receipts.length || receipts.includes(row.receipt))).sort((a,b) => a.publishedAt.localeCompare(b.publishedAt)) : [];
  const selected = available.length === 1 ? available[0] : !receipts.length && asksForLatestRevision(cutoff.text) ? available.at(-1) : undefined;
  const tableOnly = /정정\s*(?:표|사항).{0,10}만/u.test(cutoff.text) && !/본문/u.test(cutoff.text);
  const bodyOnly = /본문.{0,8}만/u.test(cutoff.text) && !/정정\s*(?:표|사항)/u.test(cutoff.text);
  return {cutoff,minute:timed?.minute,asOf,company,selected,choices:selected ? [] : available,
    rows:selected ? kindTreasuryCorrectionRows(selected.receipt).filter(row => !bodyOnly && !tableOnly ||
      (bodyOnly ? row.role === 'corrected_body' : row.role === 'correction_table')) : []};
}
