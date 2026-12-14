import mirrors from './dividend-kind-rows.json' with {type:'json'};
import {disclosureCutoff,minuteDisclosureCutoff} from './disclosure-cutoff-base.mjs';
import {annualDividendTopic,disclosureCompanyNames,disclosureQueryScope,hasOutsideCorpusIssuer} from './disclosure-query-base.mjs';

export function dividendKindCutoff(text, standard = disclosureCutoff(text)) {
  if (standard.state !== 'invalid' || standard.reason !== 'intraday' || !annualDividendTopic(text,true)) return {cutoff:standard};
  const timed = minuteDisclosureCutoff(text);
  if (!timed || hasOutsideCorpusIssuer(timed.cutoff.text) || /\bdart\b|전자\s*공시\s*시스템/iu.test(timed.cutoff.text)) return {cutoff:standard};
  const {cutoff,minute} = timed;
  const {issuers,receipts} = disclosureQueryScope(cutoff.text);
  if (receipts.length) {
    const edition = receipts.length === 1 && mirrors.filings.find(row => row.kindReceipt === receipts[0]);
    return edition ? {cutoff,minute,company:edition.company} : {cutoff:standard};
  }
  return issuers.length === 1 && mirrors.filings.some(row => disclosureCompanyNames[row.company] === issuers[0])
    ? {cutoff,minute} : {cutoff:standard};
}
