import rules from './krx-english-rules.json' with {type:'json'};
import {disclosureIssuerMentions,explicitDisclosureCompany,genericDisclosureSubject,hasOutsideCorpusIssuer} from './disclosure-query-base.mjs';

export function krxEnglishQuestion(text, receipts) {
  return !receipts.length && /영문\s*공시/u.test(text) && !/정정표|정정\s*(?:본|공시|내역|항목|이력)/u.test(text);
}

export function krxEnglishOutsideScope(text) {
  const explicit = explicitDisclosureCompany.exec(text)?.[1];
  return hasOutsideCorpusIssuer(text) || Boolean(explicit && !genericDisclosureSubject.test(explicit) &&
    !disclosureIssuerMentions(explicit).companies.length);
}

export function krxEnglishThirdStage(text) {
  return /3\s*단계|(?:2027\s*년|내년)\s*3\s*월/u.test(text);
}

export function krxEnglishStage(asOf) {
  return asOf >= '2026-05-01' ? 'expanded' : asOf >= '2026-03-01' ? 'agm' : 'prior';
}

export function krxEnglishFields(text, asOf) {
  const stage = krxEnglishStage(asOf);
  const transition = stage === 'agm' || /경과\s*규정|특례|종전/u.test(text);
  const deadline = (stage === 'expanded' || /5\s*월\s*(?:이후|1\s*일)/u.test(text)) &&
    /기한|언제까지|며칠|당일|거래일|외국인\s*지분/u.test(text);
  return ['implementation','threshold','scope',...(transition ? ['transitionEligibility','transition'] : []),...(deadline ? ['deadline'] : [])];
}

export function krxEnglishDocument(field) {
  const section = rules.sections[field];
  const document = rules.documents[section.document];
  const root = `https://kind.krx.co.kr/external/dst/notice/${rules.notice.number}/${encodeURIComponent(document.title)}`;
  return {section,document,root,url:`${root}#page=${section.page}`};
}
