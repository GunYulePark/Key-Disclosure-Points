import type {ChatCompany,ChatSource} from './disclosure-library';
import snapshot from './kind-english-agm.json';
import korean from './treasury-approval-meetings.json';

type EnglishCompany = keyof typeof snapshot.filings;
type Source = ChatSource & {xpath:string;excerpt:string;sha256:string};
type Edition = (typeof snapshot.filings)[EnglishCompany] & {
  company:EnglishCompany;meetingOn:string;periodEnd:string;title:string;koreanReceipt:string;koreanAt:string;
  koreanAgenda:typeof korean.companies[EnglishCompany]['KIND']['finance'] & {label:string};
  meetingSource:Source;agendaSource:Source;
};
export const englishAgmMeetingPath:string;
export const englishAgmAgendaPath:string;
export const englishAgmMeetingTitle:string;
export const englishAgmMeetingExcerpt:string;
export const englishAgmEditions:Partial<Record<ChatCompany,Edition>>;
export function englishAgmQuestion(text:string,receipts:string[]):boolean;
export function englishAgmScope(text:string,companies:ChatCompany[],receipts:string[],asOf:string): {
  state:'outside'|'receipt'|'company'|'period'|'scoped';
  selections:{edition:Edition;english:boolean;korean:boolean;showVote:boolean}[];
  missing:string[];
  unsupportedAgenda?:boolean;
};
