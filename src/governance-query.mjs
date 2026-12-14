import evidence from './governance-preparation-evidence.json' with {type:'json'};
import {disclosureQueryScope} from './disclosure-query-base.mjs';

export const governanceFields = Object.freeze({
  board:{topic:'board',label:'이사회 구성'},
  nomination:{topic:'board',label:'후보추천위원회'},
  executives:{topic:'gender',label:'이사회 성별'},
  voting:{topic:'voting',label:'투표제도'},
  audit:{topic:'audit',label:'감사기구'},
});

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
  const {periodEnds,invalidReportTitlePeriod,fiscalCycles} = disclosureQueryScope(text);
  const yearEnd = /(?<!\d)20\d{2}\s*년(?:도)?\s*말(?:의|\s*현재)?\s*(?:공시|보고서|이사회|감사기구)/u.test(text);
  const releasedPeriod = !invalidReportTitlePeriod && !fiscalCycles && !yearEnd &&
    (!periodEnds.length || periodEnds.length === 1 && periodEnds[0] === evidence.periodEnd);
  return {topics,plan,completePlan,releasedPeriod,transition:/경과|시행일|바뀐\s*시행/u.test(text),
    electronic:completePlan || /전자\s*(?:주총|주주총회)/u.test(text), dartOriginal:!/\bkind\b|거래소.{0,10}원문/iu.test(text)};
}

export function governanceFiling(company, cutoff, receipts = []) {
  const filing = evidence.companies[company];
  if (filing && cutoff >= evidence.publishedOn && (!receipts.length || receipts.length === 1 && receipts[0] === filing.receipt)) return filing;
}

export function governanceCompanyForReceipt(receipts) {
  if (receipts.length === 1) return Object.keys(evidence.companies).find(company => evidence.companies[company].receipt === receipts[0]);
}
