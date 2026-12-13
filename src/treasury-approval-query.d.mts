import meetings from './treasury-approval-meetings.json';

type Company = keyof typeof meetings.companies;
type RegisteredMeeting = typeof meetings.companies[Company];
type Authority = 'DART' | 'KIND';
export function treasuryApprovalQuestion(text:string): boolean;
export function treasuryApprovalOutsideScope(text:string): boolean;
export function registeredAnnualMeetingMatches(text:string, asOf:string):boolean;
export function treasuryApprovalCompanies(text:string, companies:Company[], receipts:string[]): Company[];
export function treasuryApprovalScope(text:string, companies:Company[], asOf:string, receipts:string[]): {
  company: Company; authority: Authority; edition: RegisteredMeeting[Authority]; record: RegisteredMeeting; visible: boolean;
}[];
