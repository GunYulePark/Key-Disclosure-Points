import evidence from './governance-preparation-evidence.json' with {type:'json'};
import editions from './governance-verified-editions.json' with {type:'json'};
import {minuteDisclosureCutoff} from './disclosure-cutoff-base.mjs';
import {disclosureQueryScope,hasOutsideCorpusIssuer} from './disclosure-query-base.mjs';

export const governanceFields = Object.freeze({
  board:{topic:'board',label:'이사회 구성'},
  nomination:{topic:'board',label:'후보추천위원회'},
  executives:{topic:'gender',label:'이사회 성별'},
  voting:{topic:'voting',label:'투표제도'},
  audit:{topic:'audit',label:'감사기구'},
});

const kindName = /\bkind\b|거래소.{0,10}원문/iu;
const dartName = /\bdart\b|전자\s*공시\s*시스템/iu;
export const governanceEditions = editions.editions;
const byReceipt = new Map(governanceEditions.flatMap(row => [[row.dartReceipt,row],[row.kindReceipt,row]]));

function requestAuthority(text,receipts) {
  const kind = kindName.test(text);
  const dart = dartName.test(text);
  if (kind && dart) return 'mixed';
  if (kind || dart) return kind ? 'KIND' : 'DART';
  const named = new Set(receipts.flatMap(receipt => byReceipt.has(receipt)
    ? [receipt === byReceipt.get(receipt).kindReceipt ? 'KIND' : 'DART'] : []));
  return named.size > 1 ? 'mixed' : [...named][0] ?? 'DART';
}

export function governancePreparationQuestion(text) {
  const plan = /2\s*조\s*(?:원|이|에|되|넘|면|도달|\s|$)|대규모법인/u.test(text);
  const topics = new Set();
  if (/이사회\s*구성|독립\s*이사|사외\s*이사|후보추천위원회/u.test(text)) topics.add('board');
  if (/성별|여성\s*이사|남성\s*이사/u.test(text)) topics.add('gender');
  if (/집중\s*투표/u.test(text)) topics.add('voting');
  if (/감사위원회|감사위원.{0,8}분리\s*선임|상근\s*감사/u.test(text)) topics.add('audit');
  const completePlan = plan && !topics.size && !/전자\s*(?:주총|주주총회)/u.test(text) &&
    /해야|할\s*일|준비|뭘|뭐가\s*달라|어떻게\s*달라/u.test(text);
  if (completePlan) Object.values(governanceFields).forEach(field => topics.add(field.topic));
  if (!topics.size || !plan && !/이사회\s*(?:구성|성별)|(?:2026년\s*)?3분기|독립\s*이사.{0,10}(?:몇|비율|시행|경과)|감사위원회.{0,9}(?:설치|분리)|집중\s*투표.{0,8}(?:배제|도입)/u.test(text)) return;
  const {periodEnds,invalidReportTitlePeriod,fiscalCycles,receipts} = disclosureQueryScope(text);
  const yearEnd = /(?<!\d)20\d{2}\s*년(?:도)?\s*말(?:의|\s*현재)?\s*(?:공시|보고서|이사회|감사기구)/u.test(text);
  const releasedPeriod = !invalidReportTitlePeriod && !fiscalCycles && !yearEnd &&
    (!periodEnds.length || periodEnds.length === 1 && periodEnds[0] === evidence.periodEnd);
  const initial = /최초\s*본|최초\s*(?:제출|접수|공시)|최초.{0,12}정정/u.test(text);
  const amended = /정정\s*(?:본|판|공시|접수)|최초.{0,12}정정/u.test(text);
  const compare = initial && amended && /비교|대조|같은|달라|차이/u.test(text);
  return {topics,plan,completePlan,releasedPeriod,transition:/경과|시행일|바뀐\s*시행/u.test(text),
    electronic:completePlan || /전자\s*(?:주총|주주총회)/u.test(text),authority:requestAuthority(text,receipts),
    history:/판본\s*이력|정정\s*이력|정정\s*목록/u.test(text),compare,
    preferred:initial === amended ? undefined : initial ? 'initial' : 'amended'};
}

export function governanceFiling(company, cutoff, receipts = []) {
  const filing = evidence.companies[company];
  if (filing && cutoff >= evidence.publishedOn && (!receipts.length || receipts.length === 1 && receipts[0] === filing.receipt)) return filing;
}

export function governanceCompanyForReceipt(receipts) {
  if (receipts.length === 1) return byReceipt.get(receipts[0])?.company;
}

export function governanceKindCutoff(text,standard) {
  if (standard.state !== 'invalid' || standard.reason !== 'intraday') return;
  const timed = minuteDisclosureCutoff(text);
  if (!timed || hasOutsideCorpusIssuer(timed.cutoff.text)) return;
  const request = governancePreparationQuestion(timed.cutoff.text);
  if (request?.authority === 'KIND' && !request.completePlan && !/배당|합병|자기\s*주식/u.test(timed.cutoff.text)) return timed;
}

export function governanceEditionForReceipt(receipt) {
  const row = byReceipt.get(receipt);
  if (!row) return;
  const kind = receipt === row.kindReceipt;
  const authority = kind ? 'KIND' : 'DART';
  const original = evidence.companies[row.company];
  const fields = Object.fromEntries(Object.keys(governanceFields).map(field => {
    const current = original[field];
    return [field,kind ? {...current,...row.sources[field],sha256:row.kindSha256} : {...current,url:row.dartSources?.[field] ?? current.url}];
  }));
  return {receipt,company:row.company,edition:row.edition,authority,publishedOn:row.publishedOn,
    publishedAt:kind ? row.kindPublishedAt : undefined,periodEnd:editions.periodEnd,filing:{...original,...fields,receipt,authority}};
}

export function governanceSelection(request,companies,receipts,asOf,minute,external) {
  const company = companies[0] ?? governanceCompanyForReceipt(receipts);
  if (external || companies.length > 1 || !company && !receipts.length) return {state:'out_of_scope',editions:[]};
  if (!company || !request.releasedPeriod || request.authority === 'mixed') return {state:'no_evidence',editions:[]};
  const eligible = governanceEditions.filter(row => row.company === company && row.publishedOn <= asOf &&
    (!minute || row.publishedOn < asOf || row.kindPublishedAt <= minute)).sort((a,b) => a.kindPublishedAt.localeCompare(b.kindPublishedAt))
    .map(row => request.authority === 'KIND' ? row.kindReceipt : row.dartReceipt)
    .filter(receipt => !receipts.length || receipts.includes(receipt)).map(governanceEditionForReceipt);
  if (!eligible.length) return {state:'no_evidence',editions:[]};
  if (request.compare) {
    const correctScope = receipts.every(receipt => {
      const edition = governanceEditionForReceipt(receipt);
      return edition?.company === company && edition.authority === request.authority;
    });
    return correctScope ? {state:'evidence',editions:eligible} : {state:'no_evidence',editions:[]};
  }
  if (receipts.length && eligible.length !== receipts.length) return {state:'no_evidence',editions:[]};
  if (eligible.length > 1 && (request.history || receipts.length > 1)) return {state:'choose_revision',editions:eligible};
  const selected = request.preferred ? eligible.find(row => row.edition === request.preferred) : eligible.at(-1);
  return selected ? {state:'evidence',editions:[selected]} : {state:'no_evidence',editions:[]};
}
