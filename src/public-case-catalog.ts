import {disclosureChanges} from "./disclosure-changes";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {publicEventCheckedThrough} from "./public-event-review";
import {caseRecordAuthority,publicCaseRecordFilings,publicCaseReviewChoices,publicCaseReviewHref} from "./public-case-record";
import type {ChatCompany, ChatSource} from "./disclosure-library";

export const publicCaseRoutes = new Map(disclosureChanges.flatMap(item => {
  if (!item.timeline) return [];
  const receipts = item.timeline.flatMap(entry => entry.evidence.flatMap(source => source.receipt ?? []));
  const target = {title:item.topic,route:`#changes-${item.id}`};
  return publicCaseReviewChoices(receipts,publicEventCheckedThrough).map(filing => [filing.receipt,target] as const);
}));

export const publicCaseReceipts = [...publicCaseRoutes.keys()];

export function publicCaseLinksForSources(sources: ChatSource[], asOf = publicEventCheckedThrough) {
  if (!sources.length) return [];
  return publicCaseRecordFilings(publicCaseReceipts,asOf).flatMap(filing => {
    if (!filing.rows.some(({source}) => sources.some(citation => citation.url === source.url &&
        citation.xpath === source.xpath && citation.sha256 === source.sha256))) return [];
    const item = publicCaseRoutes.get(filing.receipt)!;
    const company = disclosureCompanyNames[filing.issuer as ChatCompany];
    return [{id:filing.receipt,label:`${company} · ${caseRecordAuthority(filing)} · ${filing.receipt} 검토 열기`,
      href:publicCaseReviewHref(item.route,asOf,filing.receipt)}];
  });
}
