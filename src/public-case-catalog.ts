import {disclosureChanges} from "./disclosure-changes";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {publicEventCheckedThrough} from "./public-event-review";
import {caseRecordAuthority,ckdCpRecordRoute,publicCaseRecordFilings,publicCaseReviewChoices,publicCaseReviewHref} from "./public-case-record";
import {ckdCpCheckedThrough, ckdCpFilings} from "./ckd-cp-query.mjs";
import {directorRecordReceipts, directorRecordRoute} from "./public-event-sources";
import type {ChatCompany, ChatSource} from "./disclosure-library";

type ReviewRoute = {title:string;route:string};
export const publicCaseRoutes = new Map<string,ReviewRoute>([
  ...publicCaseReviewChoices(directorRecordReceipts,publicEventCheckedThrough).map(filing =>
    [filing.receipt,{title:filing.title,route:directorRecordRoute}] as const),
  ...disclosureChanges.flatMap(item => {
    if (!item.timeline) return [];
    const receipts = item.timeline.flatMap(entry => entry.evidence.flatMap(source => source.receipt ?? []));
    const target = {title:item.topic,route:`#changes-${item.id}`};
    return publicCaseReviewChoices(receipts,publicEventCheckedThrough).map(filing => [filing.receipt,target] as const);
  }),
]);

export const publicCaseReceipts = [...publicCaseRoutes.keys()];
const cpNotice = ckdCpFilings.summerNotice;
const answerReviewRoutes = new Map<string,ReviewRoute>([
  ...[cpNotice.dart.receipt,cpNotice.kind.receipt].map(receipt =>
    [receipt,{title:cpNotice.label,route:ckdCpRecordRoute}] as const),
  ...publicCaseRoutes,
]);

export function publicCaseLinksForSources(sources: ChatSource[], asOf = publicEventCheckedThrough, at?:string) {
  if (!sources.length || !/^\d{4}-\d{2}-\d{2}$/u.test(asOf)) return [];
  const date = new Date(asOf + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== asOf) return [];
  return [...answerReviewRoutes].flatMap(([receipt,item]) => {
    const checkedThrough = item.route === ckdCpRecordRoute ? ckdCpCheckedThrough : publicEventCheckedThrough;
    const recordDate = asOf > checkedThrough ? checkedThrough : asOf;
    const recordTime = recordDate === asOf ? at : undefined;
    const [filing] = publicCaseRecordFilings([receipt],recordDate,recordTime);
    if (!filing) return [];
    if (!filing.rows.some(({source}) => sources.some(citation => citation.url === source.url &&
        citation.xpath === source.xpath && citation.sha256 === source.sha256))) return [];
    const company = disclosureCompanyNames[filing.issuer as ChatCompany];
    const limit = recordDate === asOf ? "" : ` · ${recordDate} 확인 범위`;
    const route = recordTime && filing.topic === "director_change" ? directorRecordRoute : item.route;
    return [{id:filing.receipt,publishedOn:filing.publishedOn,publishedAt:filing.publishedAt ?? "",
      label:`${company} · ${caseRecordAuthority(filing)} · ${filing.receipt} 검토 열기${limit}`,
      href:publicCaseReviewHref(route,recordDate,filing.receipt,recordTime)}];
  }).sort((a,b) => b.publishedOn.localeCompare(a.publishedOn) || b.publishedAt.localeCompare(a.publishedAt) ||
    b.id.localeCompare(a.id)).map(({id,label,href}) => ({id,label,href}));
}
