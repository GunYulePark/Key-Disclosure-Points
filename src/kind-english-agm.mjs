import snapshot from './kind-english-agm.json' with {type:'json'};
import korean from './treasury-approval-meetings.json' with {type:'json'};
import {disclosureCompanyNames} from './disclosure-query-base.mjs';
import {krxEnglishOutsideScope} from './krx-english-query.mjs';
import {registeredAnnualMeetingMatches} from './treasury-approval-query.mjs';

const {meetingOn,periodEnd,title,filings} = snapshot;
export const englishAgmMeetingPath = '/html/body/div/div/table[1]/tbody/tr[40]';
export const englishAgmAgendaPath = '/html/body/div/div/table[2]/tbody/tr[3]';
export const englishAgmMeetingTitle = "5. Date of shareholders' meeting";
export const englishAgmMeetingExcerpt = `${englishAgmMeetingTitle} | ${meetingOn}`;
const anchor = value => encodeURIComponent(value).replaceAll('-', '%2D');

export const englishAgmEditions = Object.fromEntries(Object.entries(filings).map(([company,filing]) => {
  const {finance,receipt,publishedAt} = korean.companies[company].KIND;
  const englishAgenda = ['1','Ordinary resolution',filing.financeName,'Approved',...filing.votes,'-'].join(' | ');
  return [company,{...filing,company,meetingOn,periodEnd,title,koreanReceipt:receipt,koreanAt:publishedAt,
    koreanAgenda:{...finance,label:`KIND 국문 1호 안건 · ${receipt}`,excerpt:[finance.excerpt,...filing.votes,'-'].join(' | ')},
    meetingSource:{label:`KIND 영문 주총일 행 · ${filing.englishReceipt}`,url:`${filing.url}#:~:text=${anchor(englishAgmMeetingTitle)},${anchor(meetingOn)}`,
      xpath:englishAgmMeetingPath,excerpt:englishAgmMeetingExcerpt,sha256:filing.sha256},
    agendaSource:{label:`KIND 영문 1호 안건 · ${filing.englishReceipt}`,url:`${filing.url}#:~:text=${anchor(filing.financeAnchor)}`,
      xpath:englishAgmAgendaPath,excerpt:englishAgenda,sha256:filing.sha256},
  }];
}));

export function englishAgmQuestion(text,receipts) {
  if (receipts.some(receipt => Object.values(englishAgmEditions).some(edition => edition.englishReceipt === receipt))) return true;
  return /영문\s*(?:공시|판|결과|정기|주총|주주총회)/u.test(text) && /주총|주주총회/u.test(text) &&
    (/실제|접수|국문|한글|원문|공개\s*시각|제출\s*(?:일|시각)|표결|두\s*판본|번역/u.test(text) || receipts.length > 0);
}

export function englishAgmScope(text,companies,receipts,asOf) {
  if (krxEnglishOutsideScope(text)) return {state:'outside',selections:[],missing:[]};
  const pinned = receipts.length ? Object.values(englishAgmEditions).filter(edition =>
    receipts.every(receipt => edition.englishReceipt === receipt || edition.koreanReceipt === receipt)) : [];
  const selected = receipts.length ? pinned.map(edition => edition.company).filter(company => !companies.length || companies.includes(company)) : companies;
  if (!selected.length) return {state:receipts.length ? 'receipt' : 'company',selections:[],missing:[]};
  if (!registeredAnnualMeetingMatches(text,asOf)) return {state:'period',selections:[],missing:[]};
  const cycles = [...text.matchAll(/제\s*(\d+)\s*기/gu)].map(([,cycle]) => cycle);
  const registered = selected.filter(company => englishAgmEditions[company]);
  if (cycles.length && registered.length && registered.some(company => cycles.some(cycle => cycle !== korean.companies[company].cycle))) {
    return {state:'period',selections:[],missing:[]};
  }
  const compare = /대조|비교|나란히|국문|한글|번역|두\s*판본/u.test(text) || receipts.length === 2;
  const requested = [...text.matchAll(/(?:제\s*([1-9]\d?(?:-\d+)?)\s*호|안건\s*([1-9]\d?(?:-\d+)?))(?!\d)/gu)].map(match => match[1] ?? match[2]);
  const unsupportedAgenda = requested.some(agenda => agenda !== '1');
  const showVote = !unsupportedAgenda && (compare || /표결|의안|안건|가결|찬성|승인/u.test(text));
  const selections = selected.flatMap(company => {
    const edition = englishAgmEditions[company];
    return edition ? [{edition,english:edition.publishedOn <= asOf,korean:compare && !unsupportedAgenda && edition.meetingOn <= asOf,showVote}] : [];
  });
  return {state:'scoped',selections,unsupportedAgenda,missing:selected.filter(company => !englishAgmEditions[company]).map(company => disclosureCompanyNames[company])};
}
