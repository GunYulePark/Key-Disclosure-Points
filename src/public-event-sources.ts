import catalog from "./public-disclosure-events.json";
import kindMirrors from "./public-event-kind-rows.json";
import type {ChatCompany, ChatSource} from "./disclosure-library";

type Filing = (typeof catalog.filings)[number];
type Row = Filing["rows"][number];

const byReceipt = new Map(catalog.filings.map(filing => [filing.receipt, filing]));
const verifiedLinks = new Map(kindMirrors.filings.map(row => [row.dartReceipt,row]));
const primaryFields: Partial<Record<string,string>> = {
  asset_acquisition: "amount",
  facility_investment: "amount",
  investment_rumor: "scale",
  contract_termination: "amount",
  provisional_results: "sales",
  annual_result_change: "sales",
};

export function publicEventKindSource(filing: Filing, row: Row): ChatSource | undefined {
  const mirror = verifiedLinks.get(filing.receipt);
  if (!mirror || mirror.company !== filing.issuer || mirror.publishedOn !== filing.publishedOn ||
      mirror.dartSha256 !== row.source.sha256) return;
  const xpath = (mirror.fields as Partial<Record<string,string>>)[row.key];
  const fragment = new URL(row.source.url).hash;
  if (!xpath || !fragment.startsWith("#:~:text=")) return;
  return {label:`KIND ${row.label} · ${mirror.kindPublishedAt} · ${mirror.kindReceipt}`,
    url:mirror.kindUrl + fragment, xpath, sha256:mirror.kindSha256, excerpt:row.source.excerpt};
}

export function publicEventRow(receipt: string, field: string) {
  const filing = byReceipt.get(receipt);
  const row = filing?.rows.find(item => item.key === field);
  if (!filing || !row) return;
  return {label:row.label, value:row.value, source:row.source, alternative:publicEventKindSource(filing,row)};
}

export function publicEventCandidateSource(receipt: string, issuer: ChatCompany, publishedOn: string) {
  const filing = byReceipt.get(receipt);
  if (filing?.issuer !== issuer || filing.publishedOn !== publishedOn) return;
  const field = primaryFields[filing.topic];
  const row = field && publicEventRow(receipt,field);
  if (!row) return;
  return {label:row.label, url:row.source.url, location:row.source.xpath, excerpt:row.source.excerpt,
    alternative:row.alternative, caseHref:filing.topic === "asset_acquisition" ? "#changes-ckd-bay-investment" : undefined};
}

export function publicEventKindCandidateSource(receipt: string, issuer: ChatCompany, publishedOn: string, publishedAt?: string) {
  const mirror = kindMirrors.filings.find(row => row.kindReceipt === receipt && row.company === issuer &&
    row.publishedOn === publishedOn && row.kindPublishedAt === publishedAt);
  const candidate = mirror && publicEventCandidateSource(mirror.dartReceipt,issuer,publishedOn);
  return candidate?.alternative ? candidate : undefined;
}
