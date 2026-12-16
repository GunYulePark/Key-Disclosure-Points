import type {disclosureCutoff} from './disclosure-cutoff-base.mjs';

type SourceRow = {field:string;label:string;text:string;excerpt:string;xpath:string;url:string;role:string;section?:string};
type Edition = {receipt:string;dartReceipt:string;publishedOn:string;publishedAt:string;title:string;url:string;sha256:string;table:SourceRow[]};
type Review = {cutoff:ReturnType<typeof disclosureCutoff>;minute?:string;asOf?:string;company:string;selected?:Edition;choices:Edition[];rows:SourceRow[]};
export function kindTreasuryCorrectionSource(receipt:string): Edition | undefined;
export function kindTreasuryCorrectionRows(receipt:string): SourceRow[];
export function kindTreasuryCorrectionReview(text:string,dateLimit?:string,issuer?:string): Review | undefined;
