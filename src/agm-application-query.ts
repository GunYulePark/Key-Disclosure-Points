import {hasOutsideCorpusIssuer} from './disclosure-query-base.mjs';
import type {AgmReviewTopic} from './agm-commercial-act-review';
import type {chatQuery, ChatCompany} from './disclosure-library';

type FilingTarget = {type: 'governance' | 'notice' | 'result'; year: number; meeting?: number};
export type AgmApplicationPlan = {
  company: ChatCompany; topic: AgmReviewTopic; as_of: string; filings: FilingTarget[];
};

const governanceTitle = /\b(20\d{2})\s*년\s*(?:말\s*)?결산\s*기업\s*지배\s*구조\s*보고서/u;
const regularAgm = /(?:정기\s*)?(?:주주\s*총회|주총)/u.source;
const noticeTitle = new RegExp(`(?:(20\\d{2})\\s*년\\s*|제\\s*(\\d{1,3})\\s*기\\s*)${regularAgm}\\s*소집\\s*공고`, 'u');
const resultTitle = new RegExp(`(20\\d{2})\\s*년\\s*${regularAgm}\\s*결과`, 'u');
const seoulDate = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'});

export function agmApplicationQuery(scope: ReturnType<typeof chatQuery>): AgmApplicationPlan | undefined {
  const {cutoff, companies, externalCompanies, receipts} = scope;
  const {text} = cutoff;
  if (cutoff.state === 'ambiguous' || companies.length !== 1 || externalCompanies.length || receipts.length || hasOutsideCorpusIssuer(text) ||
      !/상법|개정|가정|적용|초안|개최\s*의무/u.test(text) || /\d\s*시\s*\d{1,2}\s*분/u.test(text)) return;

  const governance = governanceTitle.exec(text);
  const notice = noticeTitle.exec(text);
  const result = resultTitle.exec(text);
  let topic: AgmReviewTopic;
  const filings: FilingTarget[] = [];
  const governanceYear = governance && Number(governance[1]);
  const noticeYear = notice && (notice[1] ? Number(notice[1]) : governanceYear && governanceYear + 1);
  if (result && /감사위원|감사위원회/u.test(text) && /3\s*(?:%|퍼센트|프로)/u.test(text)) {
    topic = 'audit-voting-cap';
    filings.push({type: 'result', year: Number(result[1])});
  } else if (noticeYear && /전자\s*(?:주주\s*총회|주총|출석)/u.test(text)) {
    topic = 'electronic-agm';
    filings.push({type: 'notice', year: noticeYear});
  } else if (governanceYear && /감사위원(?:회)?/u.test(text) && /분리|처음\s*감사위원회\s*설치/u.test(text)) {
    topic = 'audit-separate-election';
    filings.push({type: 'governance', year: governanceYear});
  } else if (governanceYear && /집중\s*투표/u.test(text)) {
    topic = 'cumulative-voting';
    filings.push({type: 'governance', year: governanceYear});
  } else if ((governanceYear || noticeYear) && /(?:독립|사외)\s*이사/u.test(text)) {
    topic = 'independent-director';
    if (governanceYear) filings.push({type: 'governance', year: governanceYear});
    if (noticeYear) filings.push({type: 'notice', year: noticeYear, ...(notice?.[2] ? {meeting: Number(notice[2])} : {})});
  } else return;

  return {topic, company: companies[0], as_of: cutoff.state === 'dated' ? cutoff.date : seoulDate.format(), filings};
}
