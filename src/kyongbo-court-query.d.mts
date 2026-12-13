import status from './kyongbo-suspension-status.json';
import notices from './kyongbo-court-notices.json';
import coverage from './kyongbo-coverage-attachments.json';
import type {ChatSource,ChatDetail} from './disclosure-library';

type Notice = typeof notices.notices[number];
type VerifiedSource = ChatSource & {excerpt:string;xpath:string;sha256:string};
type DisplayNotice = Omit<Notice,'rows'> & {rows: (ChatDetail & {key:string;passageSha256:string;source:VerifiedSource})[]};
type Attachment = typeof coverage.attachments[number];
type AttachmentRow = ChatDetail & {key:string;passageSha256:string;
  source:ChatSource & {excerpt:string;sha256:string;sheet:string;range:string}};
export const kyongboCourtStatus: typeof status.courtComparison;
export const kyongboInstitutionNotices: DisplayNotice[];
export const kyongboCoverageAttachments: (Omit<Attachment,'rows'> & {rows: AttachmentRow[]})[];
export const kyongboGazetteRule: ChatDetail & {source:VerifiedSource;alternative:ChatSource};
export const kyongboGazetteProduct: ChatDetail & {source:AttachmentRow['source'];alternative:ChatSource};
export const kyongboServiceEvidence: VerifiedSource & {receipt:string};
export const kyongboPermitCountEvidence: VerifiedSource;
export function asksForKyongboInstitutions(text:string,receipts:string[]): boolean;
export function asksForKyongboCoverage(text:string): boolean;
export function asksForKyongboGazette(text:string): boolean;
export function kyongboGazetteScope(text:string,companies:string[],asOf:string): {
  rule:boolean;product:boolean;unavailable:'court_company'|'coverage_gazette_unpublished'|'coverage_gazette_product_unpublished'|undefined;
  comparison?:ReturnType<typeof kyongboCoverageScope>;
};
export function kyongboCoverageScope(text:string,companies:string[],asOf:string): {
  rows:AttachmentRow[]; unavailable:'court_company'|'coverage_requested_attachment'|undefined;
};
export function kyongboCoverageMerits(text:string,asOf:string): {condition?:DisplayNotice['rows'][number]}|undefined;
export function kyongboInstitutionCanCompare(text:string): boolean;
export function kyongboInstitutionScope(text:string, companies:string[], asOf:string, canCompareReports:boolean): {
  state:'issuer_unverified'|'notice_unverified'|'evidence'; notices:DisplayNotice[]; reports:boolean;service:boolean;permit:boolean;finalUnconfirmed:boolean;
};
