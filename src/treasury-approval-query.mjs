import meetings from './treasury-approval-meetings.json' with {type:'json'};
import {calendarDate,dateToken} from './disclosure-cutoff-base.mjs';
import {disclosureIssuerMentions,explicitDisclosureCompany,genericDisclosureSubject,hasOutsideCorpusIssuer,meetingSubjectCompany} from './disclosure-query-base.mjs';
import {asksForActualTreasuryApproval} from './treasury-procedure-query.mjs';

const meetingYear = Number(meetings.meetingDate.slice(0,4));
const plannedHolding = /보유\s*(?:[·ㆍ/]\s*|및\s*)?처분\s*계획/u;
const meeting = /(?:주총|주주총회)/u;
const group = /세\s*회사|3\s*개?\s*사|모니터링\s*회사/u;

export function treasuryApprovalQuestion(text) {
  if (!/자기\s*주식|자사주/u.test(text) || !plannedHolding.test(text) || !meeting.test(text) ||
      /가정|경우라면|(?:했|됐|되었|받았)을\s*(?:경우|때)/u.test(text)) return false;
  return asksForActualTreasuryApproval(text) || /가결\s*(?:됐|되었)|(?:승인|가결|부결|표결)\s*결과|(?:의안|안건).{0,12}(?:있었|상정)/u.test(text);
}

export function treasuryApprovalOutsideScope(text) {
  if (hasOutsideCorpusIssuer(text)) return true;
  const candidate = (explicitDisclosureCompany.exec(text) ?? meetingSubjectCompany.exec(text))?.[1];
  return Boolean(candidate && !genericDisclosureSubject.test(candidate) && !disclosureIssuerMentions(candidate).companies.length);
}

export function registeredAnnualMeetingMatches(text, asOf) {
  if (/임시\s*(?:주총|주주총회)/u.test(text)) return false;
  const nearMeeting = match => meeting.test(text.slice(Math.max(0,match.index - 12),match.index + match[0].length + 16));
  const dates = [...text.matchAll(dateToken)];
  const days = dates.filter(nearMeeting);
  if (days.some(day => calendarDate(day) !== meetings.meetingDate)) return false;
  const monthDays = [...text.matchAll(/(?<!\d)(\d{1,2})\s*월\s*(\d{1,2})\s*일/gu)].filter(match =>
    nearMeeting(match) && !dates.some(date => date.index <= match.index && date.index + date[0].length >= match.index + match[0].length));
  if (monthDays.some(([,month,day]) => `${month.padStart(2,'0')}-${day.padStart(2,'0')}` !== meetings.meetingDate.slice(5))) return false;
  const fiscalYears = [...text.matchAll(/(20\d{2})\s*년(?:도)?\s*(?:사업\s*연도\s*)?결산/gu)];
  if (fiscalYears.some(([,year]) => year !== meetings.fiscalYear)) return false;
  const namedMeetingYears = [...text.matchAll(/(20\d{2})\s*년\s*(?:정기\s*)?(?:주총|주주총회)/gu)];
  if (namedMeetingYears.some(([,year]) => Number(year) !== meetingYear)) return false;
  const relativeYear = Number(asOf.slice(0,4));
  const relativeMeetings = [[/(?:올해|금년)\s*(?:정기\s*)?(?:주총|주주총회)/u,0],
    [/(?:작년|전년|지난해)\s*(?:정기\s*)?(?:주총|주주총회)/u,-1],
    [/(?:내년|다음\s*해)\s*(?:정기\s*)?(?:주총|주주총회)/u,1]];
  return !relativeMeetings.some(([relative,offset]) => relative.test(text) && relativeYear + offset !== meetingYear);
}

export function treasuryApprovalCompanies(text, companies, receipts) {
  if (companies.length) return companies;
  const monitored = Object.keys(meetings.companies);
  if (receipts.length === 1) return monitored.filter(company => {
    const {DART,KIND} = meetings.companies[company];
    return receipts[0] === DART.receipt || receipts[0] === KIND.receipt;
  });
  return !receipts.length && group.test(text) ? monitored : [];
}

export function treasuryApprovalScope(text, companies, asOf, receipts) {
  const meetingMatches = receipts.length <= 1 && asOf >= meetings.meetingDate && registeredAnnualMeetingMatches(text,asOf);
  const cycles = [...text.matchAll(/제\s*(\d+)\s*기/gu)].map(([,cycle]) => cycle);
  return companies.map(company => {
    const record = meetings.companies[company];
    const exact = receipts[0];
    const authority = exact === record.KIND.receipt ? 'KIND' : 'DART';
    const edition = record[authority];
    return {company,authority,edition,record,visible:meetingMatches && cycles.every(cycle => cycle === record.cycle) && (!exact || exact === edition.receipt)};
  });
}
