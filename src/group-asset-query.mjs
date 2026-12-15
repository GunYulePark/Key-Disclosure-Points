import snapshot from './group-asset-rows.json' with {type:'json'};
import kindSnapshot from './group-asset-kind-rows.json' with {type:'json'};
import {disclosureCompanyNames,disclosureQueryScope} from './disclosure-query-base.mjs';

export const kindByDart = new Map(kindSnapshot.editions.map(edition => [edition.dartReceipt,edition]));
export const kindByReceipt = new Map(kindSnapshot.editions.map(edition => [edition.kindReceipt,edition]));
export const financialEquityLabels = {noncontrollingInterest:'연결 비지배지분',consolidatedEquity:'연결 자본총계',separateEquity:'별도 자본총계'};

export function visibleAssetFilings(company, asOf, periodEnd) {
  return snapshot.assets.filter(row => row.companyId === company && row.scope === "separate" &&
    row.periodEnd === periodEnd && row.publishedOn <= asOf);
}

function assetReceiptIdentity(receipt) {
  const kind = kindByReceipt.get(receipt);
  const filing = snapshot.assets.find(row => row.receipt === (kind?.dartReceipt ?? receipt));
  return filing && {companyId:filing.companyId,periodEnd:filing.periodEnd,dartReceipt:filing.receipt,authority:kind ? "KIND" : "DART"};
}

export function assetStatementIssuer(receipts) {
  if (!receipts.length || receipts.length > 2) return;
  const identified = receipts.map(assetReceiptIdentity);
  const issuer = identified[0]?.companyId;
  if (issuer && identified.every(row => row?.companyId === issuer)) return issuer;
}

export function assetStatementLookup(text, titlePeriods, receipts) {
  const includeAssets = /자산\s*(?:총계|총액)/u.test(text);
  const equity = /자본\s*(?:총계|총액)/u.test(text);
  const noncontrolling = /비지배\s*지분/u.test(text);
  if (!includeAssets && !equity && !noncontrolling || /2\s*조|대규모\s*법인|도달|가정|의무/u.test(text)) return;
  const annual = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:사업연도\s*)?(?:말|결산|12\s*월\s*31\s*일)/gu)]
    .map(([,year]) => `${year}-12-31`);
  const quarter = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*([1-3])\s*분기/gu)]
    .map(([,year,number]) => `${year}-${{1:"03-31",2:"06-30",3:"09-30"}[number]}`);
  const half = [...text.matchAll(/(?<!\d)(20\d{2})\s*년(?:도)?\s*(?:반기|상반기)/gu)].map(([,year]) => `${year}-06-30`);
  const numbered = receipts.length <= 2 ? receipts.flatMap(receipt => assetReceiptIdentity(receipt)?.periodEnd ?? []) : [];
  const exactDates = [...text.matchAll(/(?<!\d)(20\d{2})[-./](12[-./]31|09[-./]30|06[-./]30|03[-./]31)(?!\d)/gu)]
    .map(([,year,day]) => `${year}-${day.replace(/[./]/u,"-")}`);
  const requestedPeriods = [...new Set([...annual, ...quarter, ...half, ...titlePeriods, ...numbered, ...exactDates])];
  const separate = /별도|개별/u.test(text);
  const consolidated = /연결/u.test(text);
  const separateNci = /(?:별도|개별)\s*(?:재무\s*상태표(?:의)?\s*)?비지배\s*지분/u.test(text);
  const consolidatedNci = noncontrolling && (!separateNci || /연결\s*(?:재무\s*상태표(?:의)?\s*)?비지배\s*지분/u.test(text));
  const separateEquity = separate && (!separateNci || /(?:별도|개별)(?:의)?\s*(?:재무\s*상태표(?:의)?\s*)?자본\s*(?:총계|총액)/u.test(text));
  const ratioRequested = noncontrolling && !separateNci && /비율|비중|몇\s*%|퍼센트|소수점/u.test(text);
  const equityFields = [
    ...(consolidatedNci ? ['noncontrollingInterest'] : []),
    ...(ratioRequested || equity && consolidated ? ['consolidatedEquity'] : []),
    ...(equity && (separateEquity || !consolidated && !ratioRequested) ? ['separateEquity'] : []),
  ];
  const wantsKind = /\bkind\b|거래소\s*(?:원문|접수)/iu.test(text);
  const wantsDart = /\bdart\b|금감원\s*(?:원문|접수)/iu.test(text);
  const original = /최초|첫\s*제출|정정\s*전/u.test(text);
  const compare = receipts.length !== 1 && (original && /정정/u.test(text) || /정정\s*전\s*(?:[·/→-]|과|및)?\s*후/u.test(text) ||
    receipts.length === 2 && /비교|대조|차이|같은\s*값/u.test(text));
  return {issuerPeriods:disclosureQueryScope(text).issuerPeriods,
    periodEnds:receipts.length && requestedPeriods.length > 1 && !equityFields.length ? [] : requestedPeriods.sort(),
    authority:wantsKind === wantsDart ? undefined : wantsKind ? "KIND" : "DART",
    edition: compare ? "compare" : /정정/u.test(text) ? "amended" : /최신|최종/u.test(text) ? "latest" : original ? "original" : "registered",
    includeSeparate:includeAssets && (separate || !consolidated), includeConsolidated:includeAssets && consolidated,
    equityFields,ratioRequested,separateNci,
    asksApproval:/승인|가결|정기\s*주주총회|주총/u.test(text), asksComparison:/비교|대조|차이|증감|늘었|줄었/u.test(text)};
}

export function assetEditionSelection(company, lookup, asOf, receipts) {
  const [periodEnd] = lookup.periodEnds;
  const exact = receipts.map(assetReceiptIdentity);
  const authority = exact[0]?.authority ?? lookup.authority ?? "DART";
  const unavailable = {authority,periodEnd,amendments:[]};
  if (lookup.periodEnds.length !== 1 || receipts.length !== 0 && receipts.length !== 2 ||
      lookup.authority && lookup.authority !== authority || exact.some(row =>
        !row || row.authority !== authority || row.companyId !== company || row.periodEnd !== periodEnd)) return unavailable;
  const ordered = visibleAssetFilings(company,asOf,periodEnd).filter(row => {
    const kind = kindByDart.get(row.receipt);
    return authority === "DART" || kind && kind.publishedOn <= asOf;
  }).sort((a,b) => a.receipt.localeCompare(b.receipt));
  const selected = exact.length ? ordered.filter(row => exact.some(pinned => pinned.dartReceipt === row.receipt)) : ordered;
  const before = selected.find(row => row.edition !== "amended");
  const amendments = selected.filter(row => row.edition === "amended");
  if (exact.length && (!before || amendments.length !== 1)) return unavailable;
  return {authority,periodEnd,before,amendments};
}

export function assetFilingChoices(company, lookup, asOf, receipts) {
  const exact = receipts[0];
  const pinnedKind = exact && kindByReceipt.get(exact);
  const authority = exact ? pinnedKind ? "KIND" : "DART" : lookup.authority ?? "DART";
  if (!lookup.periodEnds.length || receipts.length > 1 || exact && lookup.authority && lookup.authority !== authority) {
    return {authority,exact,periods:[]};
  }
  const selected = pinnedKind ? pinnedKind.dartReceipt : exact;
  const pairedPeriod = lookup.issuerPeriods?.[disclosureCompanyNames[company]];
  const periodEnds = pairedPeriod && lookup.periodEnds.includes(pairedPeriod) ? [pairedPeriod] : lookup.periodEnds;
  const periods = periodEnds.map(periodEnd => {
    const visible = visibleAssetFilings(company,asOf,periodEnd).filter(row => {
      const mirror = kindByDart.get(row.receipt);
      return authority === "DART" || Boolean(mirror && mirror.publishedOn <= asOf);
    });
    const ordered = [...visible].sort((a,b) => a.receipt.localeCompare(b.receipt));
    const choices = exact ? visible.filter(row => row.receipt === selected)
      : lookup.edition === "latest" ? ordered.filter(row => row.publishedOn === ordered.at(-1)?.publishedOn)
      : lookup.edition === "amended" ? ordered.filter(row => row.edition === "amended")
      : lookup.edition === "original" ? ordered.filter(row => row.edition !== "amended").slice(0,1) : visible.slice(0,1);
    return {periodEnd,choices};
  });
  return {authority,exact,periods};
}
