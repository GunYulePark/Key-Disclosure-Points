import rules from './krx-english-rules.json';

export type KrxEnglishField = keyof typeof rules.sections;
export function krxEnglishQuestion(text:string,receipts:string[]): boolean;
export function krxEnglishOutsideScope(text:string): boolean;
export function krxEnglishThirdStage(text:string): boolean;
export function krxEnglishStage(asOf:string): 'prior'|'agm'|'expanded';
export function krxEnglishFields(text:string,asOf:string): KrxEnglishField[];
export function krxEnglishDocument(field:KrxEnglishField): {
  section:(typeof rules.sections)[KrxEnglishField];
  document:(typeof rules.documents)[keyof typeof rules.documents];
  root:string;
  url:string;
};
