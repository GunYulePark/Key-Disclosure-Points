import status from './kyongbo-suspension-status.json';
import notices from './kyongbo-court-notices.json';
import type {ChatSource,ChatDetail} from './disclosure-library';

type Notice = typeof notices.notices[number];
type VerifiedSource = ChatSource & {excerpt:string;xpath:string;sha256:string};
type DisplayNotice = Omit<Notice,'rows'> & {rows: (ChatDetail & {key:string;passageSha256:string;source:VerifiedSource})[]};
export const kyongboCourtStatus: typeof status.courtComparison;
export const kyongboInstitutionNotices: DisplayNotice[];
export const kyongboServiceEvidence: VerifiedSource & {receipt:string};
export const kyongboPermitCountEvidence: VerifiedSource;
export function asksForKyongboInstitutions(text:string,receipts:string[]): boolean;
export function kyongboInstitutionCanCompare(text:string): boolean;
export function kyongboInstitutionScope(text:string, companies:string[], asOf:string, canCompareReports:boolean): {
  state:'issuer_unverified'|'notice_unverified'|'evidence'; notices:DisplayNotice[]; reports:boolean;service:boolean;permit:boolean;finalUnconfirmed:boolean;
};
