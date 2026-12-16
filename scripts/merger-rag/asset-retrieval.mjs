import assets from '../../src/group-asset-rows.json' with {type:'json'};
import kindAssets from '../../src/group-asset-kind-rows.json' with {type:'json'};
import approvals from '../../src/treasury-approval-meetings.json' with {type:'json'};
import {disclosureCompanyNames,disclosureIssuerMentions,disclosureStockCodes,explicitDisclosureCompany,
  genericDisclosureSubject,hasOutsideCorpusIssuer,reportTitlePeriods} from '../../src/disclosure-query-base.mjs';
import {assetEditionSelection,assetFilingChoices,assetPriorMatches,assetStatementIssuer,assetStatementLookup,financialEquityLabels,kindByDart} from '../../src/group-asset-query.mjs';

const fieldNames = {separate:'별도 자산총계',consolidated:'연결 자산총계',noConsolidated:'연결재무제표 해당사항 없음',...financialEquityLabels};
const dateLabels = {'03-31':'1분기','06-30':'반기','09-30':'3분기','12-31':'결산'};
const referenceByFiling = new Map(assets.assets.flatMap(record => [record.scope,...Object.keys(record.equity)].map(field => [`${record.receipt}:${field}`,record])));
const textFragment = (url,phrase) => `${url}#:~:text=${encodeURIComponent(phrase)}`;

function position(record, source, authority, field) {
  const {receipt,companyId,periodEnd,publishedOn,publishedAt,header,unit} = record;
  const url = source.url.split('#',1)[0];
  const company = disclosureCompanyNames[companyId];
  const report = `${header ? `${header} · ` : ''}${fieldNames[field]}`;
  const title = `${periodEnd.slice(0,4)}년 ${dateLabels[periodEnd.slice(5)]} 재무상태표`;
  const verifiedRows = [{field,label:fieldNames[field],url:source.url,xpath:source.xpath,excerpt:source.excerpt}];
  if (source.prior) {
    const prior = source.prior;
    verifiedRows.push({field:`prior_${field}`,label:`직전 ${fieldNames[field]}`,url:prior.url,xpath:source.xpath,
      periodEnd:prior.periodEnd,excerpt:`자산총계 | ${prior.header} (${prior.periodEnd}) | ${prior.display}${unit}`});
  }
  return {id:`${receipt}:asset:${field}`,receipt,authority,company,stockCode:disclosureStockCodes[companyId],
    title,report,field,filingRole:'asset_statement',periodEnd,publishedOn,...(publishedAt && {publishedAt}),url,
    sha256:source.sha256,passageSha256:source.passageSha256,
    retrievalContext:`${company} · ${title} · ${periodEnd} · ${report}${unit ? ` · 단위 ${unit}` : ''} · ${publishedOn} 공개`,
    locations:[{xpath:source.xpath}],verifiedRows};
}

export const assetPositions = [
  ...assets.assets.map(row => position(row,{...row,xpath:row.rowPath,
    excerpt:`자산총계 | ${row.header} | ${row.display}${row.unit}`,url:row.rowUrl ?? textFragment(row.url,'자산총계')},'DART',row.scope)),
  ...assets.assets.flatMap(row => Object.entries(row.equity).map(([field,source]) => position(row,source,'DART',field))),
  ...assets.consolidatedNotApplicable.map(row => position(row,{...row,xpath:row.path,url:textFragment(row.url,'해당사항 없습니다.')},'DART','noConsolidated')),
  ...kindAssets.editions.flatMap(edition => Object.entries(edition.sources).map(([field,source]) => position({
    ...referenceByFiling.get(`${edition.dartReceipt}:${field}`),...edition,receipt:edition.kindReceipt,
  },source,'KIND',field))),
];

export function assetQuery(text, scope, explicitCompanies) {
  const periods = reportTitlePeriods(text);
  const lookup = assetStatementLookup(text,periods.flatMap(row => row.periodEnd ?? []),scope.receipts);
  if (!lookup || periods.some(row => !row.periodEnd)) return;
  const explicit = explicitDisclosureCompany.exec(text)?.[1];
  if (hasOutsideCorpusIssuer(text) || explicit && !genericDisclosureSubject.test(explicit) && !disclosureIssuerMentions(explicit).companies.length) {
    return {lookup,companies:[],outside:true};
  }
  const issuer = assetStatementIssuer(scope.receipts);
  const companies = explicitCompanies.length ? explicitCompanies : issuer ? [issuer] :
    /세\s*회사|3\s*개?\s*사|모니터링\s*회사/u.test(text) && !scope.receipts.length ? Object.keys(disclosureCompanyNames) : [];
  return {lookup,companies,outside:!companies.length};
}

export function assetSearchScope({lookup,companies},{asOf,scope},corpus) {
  const ids = new Map();
  const unavailable = new Set();
  const ambiguous = [];
  if (lookup.separateNci) unavailable.add('separate_noncontrolling_interest');
  const includeAssets = receipt => {
    if (lookup.includeSeparate) ids.set(`${receipt}:asset:separate`,'separate');
    if (lookup.includeConsolidated) {
      ids.set(`${receipt}:asset:consolidated`,'consolidated');
      ids.set(`${receipt}:asset:noConsolidated`,'noConsolidated');
    }
    if (lookup.equityFields?.some(field => field !== 'separateEquity')) ids.set(`${receipt}:asset:noConsolidated`,'noConsolidated');
    for (const field of lookup.equityFields ?? []) ids.set(`${receipt}:asset:${field}`,field);
  };
  for (const company of companies) {
    if (lookup.edition === 'compare') {
      const {authority,before,amendments} = assetEditionSelection(company,lookup,asOf,scope.receipts);
      if (!before) {
        unavailable.add('asset_edition');
        continue;
      }
      const receiptOf = row => authority === 'KIND' ? kindByDart.get(row.receipt).kindReceipt : row.receipt;
      if (amendments.length > 1) {
        ambiguous.push(...amendments.map(row => ({receipt:receiptOf(row),publishedOn:row.publishedOn,
          publishedAt:authority === 'KIND' ? kindByDart.get(row.receipt).publishedAt : undefined,
          company:disclosureCompanyNames[company],compareTo:receiptOf(before)})));
        continue;
      }
      includeAssets(receiptOf(before));
      if (amendments.length) includeAssets(receiptOf(amendments[0]));
      else unavailable.add('asset_amendment');
      continue;
    }
    const {authority,periods,exact} = assetFilingChoices(company,lookup,asOf,scope.receipts);
    if (!periods.length) unavailable.add('asset_edition');
    for (const {periodEnd,choices} of periods) {
      const selected = choices.length === 1 ? choices[0] : undefined;
      if (!selected) {
        unavailable.add('asset_edition');
        if (choices.length > 1) ambiguous.push(...choices.map(row => {
          const kind = authority === 'KIND' ? kindByDart.get(row.receipt) : undefined;
          return {receipt:kind?.kindReceipt ?? row.receipt,publishedOn:row.publishedOn,company:disclosureCompanyNames[company]};
        }));
        continue;
      }
      const receipt = authority === 'KIND' ? kindByDart.get(selected.receipt).kindReceipt : selected.receipt;
      includeAssets(receipt);
      if (lookup.asksApproval && periodEnd === `${approvals.fiscalYear}-12-31`) {
        if (exact || asOf < approvals.meetingDate) unavailable.add('asset_meeting_approval');
        else ids.set(`${approvals.companies[company][authority].receipt}:agenda`,'finance');
      }
    }
  }
  const eligible = corpus.chunks.filter(row => ids.has(row.id));
  const available = new Set(eligible.map(row => row.id));
  for (const [id,field] of ids) if (field in financialEquityLabels && !available.has(id)) unavailable.add(field);
  const priorFor = row => row.verifiedRows.find(proof => proof.field === `prior_${ids.get(row.id)}` &&
    assetPriorMatches(lookup,proof.periodEnd));
  if (lookup.asksPriorAssets && lookup.periodEnds.length === 1) {
    for (const [wanted,field] of [[lookup.includeSeparate,'separate'],[lookup.includeConsolidated,'consolidated']]) {
      if (wanted && companies.some(company => !eligible.some(row => row.company === disclosureCompanyNames[company] &&
        ids.get(row.id) === field && priorFor(row)))) unavailable.add(`prior_${field}`);
    }
  }
  return {eligible,unavailable:[...unavailable],ambiguous,fieldFor:row => ids.get(row.id),priorFor};
}
