import snapshot from "./dividend-review-rows.json";
import kindMirrors from "./dividend-kind-rows.json";
import {dividendFiscalYears} from "./dividend-fiscal-years.mjs";
import {annualDividendTopic,asksForDividendApproval,disclosureQueryScope,dividendNoticeIntents} from "./disclosure-query-base.mjs";
import type {ChatCompany, ChatDetail, ChatEvidence, ChatSource} from "./disclosure-library";

type Role = "record" | "decision" | "result" | "vote" | "notice";
type Field = "recordDate" | "decisionDate" | "recordNotice" | "perShare" | "totalWon" |
  "plannedMeeting" | "pendingApproval" | "voteDate" | "voteMonthDay" | "votePurpose" | "meetingDate" |
  "approval" | "priorNotice" | "noticeConfirmationDate" | "noticeRights" | "noticeDeadline";
type Row = {value: string | number; text: string; xpath: string; anchor?: string};
export type AnnualDividendFiling = {
  companyId: ChatCompany; role: Role; receipt: string; url: string; publishedOn: string;
  fiscalYear: string; fiscalCycle?: string; sha256: string; fields: Partial<Record<Field, Row>>;
};

const filings: AnnualDividendFiling[] = snapshot.versions as AnnualDividendFiling[];
export const dividendReviewedThrough = snapshot.checkedThrough;
const currencies = new Intl.NumberFormat("ko-KR");
const companyNames = {ckd: "종근당", hold: "종근당홀딩스", kb: "경보제약"};
const roleNames: Record<Role, string> = {
  record: "배당기준일 결정", decision: "배당 이사회안", result: "정기주주총회 결과",
  vote: "주총 의결권 기준일 설정", notice: "배당기준일 사전 안내",
};
const noticeRowNames: Partial<Record<Field,string>> = {noticeConfirmationDate:"공시 확인일 행",noticeRights:"주식 보유 조건",
  noticeDeadline:"배당기준일 공시 예정"};
const reviewFieldNames: Record<Field,string> = {
  recordDate:"배당기준일",decisionDate:"이사회 결정일",recordNotice:"기준일 공지",perShare:"보통주 1주당 배당금",totalWon:"배당금 총액",
  plannedMeeting:"주총 예정일",pendingApproval:"주총 승인 전 참고사항",voteDate:"주총 의결권 기준일",voteMonthDay:"의결권 기준일 원문 표기",
  votePurpose:"의결권 기준일 설정 사유",meetingDate:"실제 주총일",approval:"주총 승인 결과",priorNotice:"배당기준일 결정 예정",
  noticeConfirmationDate:"공시 확인일",noticeRights:"주식 보유 조건",noticeDeadline:"배당기준일 공시 예정",
};

type DividendEdition = AnnualDividendFiling & {kindPublishedAt?: string; kindTitle?: string; missingOriginals?: string[]};

export type AnnualDividendLookup = {
  fiscalYears: string[]; fiscalCycles: string[];
  issuerPeriods?: Record<string, string[]>; issuerCycles?: Record<string, string[]>;
  recordDate: boolean; voteDate: boolean; votePurpose: boolean; perShare: boolean; total: boolean;
  approval: boolean; payment: boolean; rights: boolean; proposedRecordDate: boolean;
  boardDate: boolean; plannedMeeting: boolean; noticeDate: boolean; noticeReceiptDate: boolean; noticeDeadline: boolean;
};

export function annualDividendLookup(text: string, timed = false): AnnualDividendLookup | undefined {
  if (!annualDividendTopic(text,timed)) return;
  const fiscalYears = dividendFiscalYears(text);
  const {fiscalCycles = [], issuerDividendPeriods: issuerPeriods, issuerDividendCycles: issuerCycles, receipts} = disclosureQueryScope(text);
  const proposedRecordDate = /이사회\s*안|배당\s*결정\s*공시/u.test(text);
  const voteDate = /의결권(?:을)?[^.?!]{0,14}기준일/u.test(text);
  const notice = receipts.length === 1 && dividendEdition(receipts[0])?.role === "notice";
  const {rights,noticeDate,noticeReceiptDate,noticeDeadline} = dividendNoticeIntents(text,notice);
  const asks = {
    recordDate: rights || /배당(?:의|은|는|에서)?\s*기준일|권리\s*기준일|배당(?:을)?\s*받(?:을|는)\s*주주/u.test(text) ||
      !voteDate && /[,·/]\s*기준일|과\s*기준일|배당(?:금|안)?(?:의)?\s*기준일/u.test(text),
    voteDate,
    votePurpose: /설정\s*사유|의결권[^.?!]{0,18}(?:설정\s*)?목적/u.test(text),
    perShare: /주\s*당|배당액|확정액|최종액|배당금|금액|얼마/u.test(text),
    total: /총액|총\s*배당금/u.test(text),
    approval: asksForDividendApproval(text),
    payment: /실제\s*지급|지급\s*(?:확정|완료|일)|입금/u.test(text),
    rights,
    boardDate: /이사회(?:\s*결의|\s*결정)\s*(?:일|날짜)|배당(?:을|를)?\s*(?:결의|결정)한\s*이사회(?:의)?\s*(?:일|날짜)/u.test(text),
    plannedMeeting: /(?:주총|주주총회)\s*예정\s*(?:일|날짜)/u.test(text),
    noticeDate, noticeReceiptDate, noticeDeadline,
  };
  if (!timed && !fiscalYears.length && !fiscalCycles.length && !asks.perShare && !asks.total && !asks.approval && !asks.payment &&
      !asks.boardDate && !asks.plannedMeeting && !asks.noticeDate && !asks.noticeDeadline && !asks.votePurpose) return;
  const scope = {fiscalYears, fiscalCycles, issuerPeriods, issuerCycles};
  if (!Object.values(asks).some(Boolean)) {
    return {...scope, ...asks, proposedRecordDate, recordDate: true, perShare: true, approval: true};
  }
  return {...scope, ...asks, proposedRecordDate};
}

function companyFiscalYears(lookup: AnnualDividendLookup, company: ChatCompany) {
  return lookup.issuerPeriods?.[companyNames[company]]?.map(period => period.slice(0, 4)) ?? lookup.fiscalYears;
}

function companyFiscalCycles(lookup: AnnualDividendLookup, company: ChatCompany) {
  return lookup.issuerCycles?.[companyNames[company]] ?? lookup.fiscalCycles;
}

export function dividendRowUrl(url: string, anchor?: string) {
  return anchor ? url + "#:~:text=" + encodeURIComponent(anchor).replaceAll("-", "%2D") : url;
}
function proof(filing: DividendEdition, row: Row) {
  const authority = filing.kindPublishedAt ? `KIND ${roleNames[filing.role]} · ${filing.kindPublishedAt}` : `DART ${roleNames[filing.role]}`;
  return {label: `${authority} · ${filing.receipt}`,
    url: dividendRowUrl(filing.url, row.anchor), excerpt: row.text, xpath:row.xpath, sha256:filing.sha256};
}

function dividendMirror(filing: AnnualDividendFiling) {
  return kindMirrors.filings.find(item => item.dartReceipt === filing.receipt && item.dartSha256 === filing.sha256 &&
    item.company === filing.companyId && item.publishedOn === filing.publishedOn);
}

function kindProof(filing: AnnualDividendFiling, field: Field): ChatSource | undefined {
  const row = filing.fields[field];
  const mirror = dividendMirror(filing);
  const xpath = mirror && (mirror.fields as Partial<Record<Field,string>>)[field];
  if (!row?.anchor || !mirror || !xpath) return;
  return {label:`KIND ${roleNames[filing.role]} · ${mirror.kindPublishedAt} · ${mirror.kindReceipt}`,
    url:dividendRowUrl(mirror.kindUrl,row.anchor), excerpt:row.text, xpath, sha256:mirror.kindSha256};
}

function dividendEdition(receipt: string): DividendEdition | undefined {
  const direct = filings.find(filing => filing.receipt === receipt);
  if (direct) return direct;
  const mirror = kindMirrors.filings.find(item => item.kindReceipt === receipt);
  const filing = mirror && filings.find(row => row.receipt === mirror.dartReceipt);
  if (!mirror || !filing || dividendMirror(filing) !== mirror) return;
  const fields: DividendEdition["fields"] = {};
  const missingOriginals: string[] = [];
  for (const key of Object.keys(filing.fields) as Field[]) {
    const row = filing.fields[key];
    const xpath = kindProof(filing,key)?.xpath;
    if (row && xpath) fields[key] = {...row,xpath};
    else missingOriginals.push(reviewFieldNames[key]);
  }
  return {...filing,receipt,url:mirror.kindUrl,sha256:mirror.kindSha256,fields,kindPublishedAt:mirror.kindPublishedAt,
    kindTitle:mirror.kindTitle,missingOriginals};
}

export function annualDividendReviewEdition(receipt: string) {
  const filing = dividendEdition(receipt);
  if (!filing) return;
  const issuer = filing.companyId;
  const rows = (Object.keys(filing.fields) as Field[]).flatMap(key => {
    const row = filing.fields[key];
    return row?.anchor ? [{key,label:reviewFieldNames[key],value:row.text,source:proof(filing,row)}] : [];
  });
  return {receipt,issuer,subject:issuer,publishedOn:filing.publishedOn,publishedAt:filing.kindPublishedAt,
    periodEnd:undefined,topic:"annual_dividend",title:`${filing.fiscalYear}년 결산 · ${filing.kindTitle ?? roleNames[filing.role]}`,
    rows,selectedAuthority: filing.kindPublishedAt ? "KIND" as const : "DART" as const,missingOriginals:filing.missingOriginals ?? []};
}

export function annualDividendReviewMirror(receipt: string) {
  const filing = filings.find(candidate => candidate.receipt === receipt);
  return filing && dividendMirror(filing)?.kindReceipt;
}

export function annualDividendRow(receipt: string, field: Field) {
  const filing = filings.find(candidate => candidate.receipt === receipt);
  const row = filing?.fields[field];
  if (filing && row) return proof(filing, row);
}

export function annualDividendKindRow(receipt: string, field: Field) {
  const filing = filings.find(candidate => candidate.receipt === receipt);
  if (filing) return kindProof(filing,field);
}

export function annualDividendCandidateSource(receipt: string, company: ChatCompany, publishedOn: string) {
  const filing = filings.find(candidate => candidate.receipt === receipt && candidate.companyId === company &&
    candidate.publishedOn === publishedOn);
  if (!filing) return;
  const fields: Record<Role,Field> = {notice:"priorNotice",vote:"voteDate",record:"recordDate",decision:"perShare",result:"approval"};
  const field = fields[filing.role];
  const row = filing.fields[field];
  if (row?.anchor) return {label: roleNames[filing.role] + " 원문", url: dividendRowUrl(filing.url, row.anchor), excerpt:row.text, primaryAuthority:"DART",
    location:row.xpath, alternative:kindProof(filing,field)};
}

export function annualDividendKindCandidateSource(receipt: string, company: ChatCompany, publishedOn: string, publishedAt?: string) {
  const match = kindMirrors.filings.find(item => item.kindReceipt === receipt && item.company === company &&
    item.publishedOn === publishedOn && item.kindPublishedAt === publishedAt);
  const candidate = match && annualDividendCandidateSource(match.dartReceipt,company,publishedOn);
  const kind = candidate?.alternative;
  if (candidate && kind?.xpath) return {...candidate,url:kind.url,location:kind.xpath,primaryAuthority:"KIND",alternative:candidate};
}

function approvedAnnualDividend(company: ChatCompany, fiscalYear: string, cutoff: string) {
  const matched = filings.filter(filing => filing.companyId === company && filing.fiscalYear === fiscalYear &&
    filing.role === "result" && filing.publishedOn <= cutoff && filing.fields.approval?.value === "가결" &&
    filing.fields.meetingDate);
  return matched.length === 1 ? matched[0] : undefined;
}

export function verifiedAnnualApproval(company: ChatCompany, fiscalYear: string, cutoff: string) {
  const filing = approvedAnnualDividend(company, fiscalYear, cutoff);
  if (!filing) return;
  return {date: String(filing.fields.meetingDate!.value), receipt: filing.receipt, evidence: proof(filing, filing.fields.approval!)};
}

export function verifiedAnnualCashDividend(company: ChatCompany, fiscalYear: string, cutoff: string) {
  const filing = approvedAnnualDividend(company, fiscalYear, cutoff);
  const amount = filing?.fields.perShare;
  if (!filing || !amount || typeof amount.value !== "number") return;
  return {won: amount.value, source: proof(filing, amount)};
}

export function annualDividendEvidence(
  lookup: AnnualDividendLookup, companies: ChatCompany[], through: string, receipts: string[], minute?: string,
): ChatEvidence[] {
  if (receipts.length > 1) return [];
  const exact = receipts.length ? dividendEdition(receipts[0]) : undefined;
  const editions: DividendEdition[] = receipts.length ? exact ? [exact] : [] : minute ? kindMirrors.filings.flatMap(mirror =>
    dividendEdition(mirror.kindReceipt) ?? []) : filings;
  return companies.flatMap(company => {
    const years = companyFiscalYears(lookup, company);
    const cycles = companyFiscalCycles(lookup, company);
    const scope = editions.filter(filing => filing.companyId === company &&
      (years.length === 0 || years.includes(filing.fiscalYear)) &&
      (cycles.length === 0 || filing.fiscalCycle && cycles.includes(filing.fiscalCycle)) &&
      (!receipts.length || filing.receipt === receipts[0]));
    const publicVersions = scope.filter(filing => filing.publishedOn <= through && (!minute || filing.kindPublishedAt &&
      (filing.publishedOn < through || filing.kindPublishedAt <= minute)));
    if (!years.length && !cycles.length && new Set(publicVersions.map(filing => filing.fiscalYear)).size > 1) return [];
    return publicVersions.map(filing => ({
      id: `annual-dividend-${filing.receipt}`, title: roleNames[filing.role], kind: "fact", topic: "dividend",
      company: companyNames[company], date: filing.publishedOn, availableOn: filing.publishedOn,
      reportYear: filing.fiscalYear, dividendFiling: filing,
      text: Object.values(filing.fields).map(row => row.text).join("\n"),
      links: [{label: `${filing.kindPublishedAt ? "KIND" : "DART"} · 접수 ${filing.receipt}`, url: filing.url}],
    }));
  });
}

type VisibleRow = {filing: AnnualDividendFiling; row: Row; key: Field};
function rowAt(versions: AnnualDividendFiling[], role: Role, key: Field): VisibleRow | undefined {
  const matching = versions.filter(filing => filing.role === role && filing.fields[key]);
  if (matching.length !== 1) return;
  return {filing: matching[0], row: matching[0].fields[key]!, key};
}

function asDetail(label: string, record: VisibleRow | undefined, fallback: string, text?: string): ChatDetail {
  if (!record) return {label, text: fallback};
  const displayed = typeof record.row.value === "number" ? currencies.format(record.row.value) + "원" : record.row.value;
  const source = proof(record.filing,record.row);
  const alternative = kindProof(record.filing,record.key);
  const noticeRowName = noticeRowNames[record.key];
  if (noticeRowName) {
    source.label += ` · ${noticeRowName}`;
    if (alternative) alternative.label += ` · ${noticeRowName}`;
  }
  return {label, text: text ?? displayed,source,alternative};
}

export function annualDividendDetails(
  lookup: AnnualDividendLookup, companies: ChatCompany[], sources: ChatEvidence[], receipts: string[], through: string,
): ChatDetail[] {
  const groups = companies.flatMap<{company: ChatCompany; year?: string; cycle?: string}>(company => {
    if (lookup.fiscalYears.length > 1) return companyFiscalYears(lookup, company).map(year => ({company, year}));
    if (lookup.fiscalCycles.length > 1) return companyFiscalCycles(lookup, company).map(cycle => ({company, cycle}));
    return [{company}];
  });
  return groups.flatMap(({company, year, cycle}) => {
    const versions = sources.flatMap(({dividendFiling: filing}) => filing?.companyId === company &&
      (!year || filing.fiscalYear === year) && (!cycle || filing.fiscalCycle === cycle) ? [filing] : []);
    const label = (value: string) => [companies.length > 1 ? companyNames[company] : "",
      year ? year + "년 결산" : cycle ? "제" + cycle + "기 결산" : "", value]
      .filter(Boolean).join(" · ");
    if (!versions.length) return [{label: label("결산배당"), text: "미확인 · 조회 범위에서 해당 결산기의 공시 원문을 확인하지 못했습니다."}];
    const meeting = rowAt(versions, "result", "meetingDate");
    const approval = rowAt(versions, "result", "approval");
    const approved = approval?.row.value === "가결" && Boolean(meeting);
    const planned = rowAt(versions, "decision", "plannedMeeting");
    const pending = rowAt(versions, "decision", "pendingApproval");
    const statedRecord = rowAt(versions, "record", "recordDate");
    const decisionRecord = rowAt(versions, "decision", "recordDate");
    const record = lookup.proposedRecordDate ? decisionRecord ?? statedRecord : statedRecord ?? decisionRecord;
    const vote = rowAt(versions, "result", "voteDate") ?? rowAt(versions, "vote", "voteDate") ??
      rowAt(versions, "notice", "voteDate");
    const voteMonthDay = rowAt(versions, "result", "voteMonthDay");
    const prior = rowAt(versions, "notice", "priorNotice");
    const scheduledBoard = /20\d{2}년\s*개최\s*예정인\s*이사회/u.exec(prior?.row.text ?? "")?.[0];
    const noticeAction = /결정\s*후\s*공시/u.test(prior?.row.text ?? "") ? "결정한 뒤 공시할" : "결정할";
    const noticeDecision = `${scheduledBoard ?? "이사회"}에서 배당기준일을 별도로 ${noticeAction} 예정이라고 안내했습니다.`;
    const recordOnly = rowAt(versions, "record", "recordNotice");
    const board = rowAt(versions, "decision", "decisionDate") ?? rowAt(versions, "record", "decisionDate");
    const stateNote = pending && planned && String(planned.row.value) > through
      ? "주총 승인 전 · 해당 배당안은 주총 승인 과정에서 변경될 수 있습니다."
      : "미확인 · 실제 주총 승인 결과 원문을 확인하지 못했습니다.";
    const missing = "미확인 · 기준일까지 공개된 이 항목의 원문 근거가 없습니다.";
    const amountRole = approved && !lookup.proposedRecordDate ? "result" : "decision";
    const details: ChatDetail[] = [];
    if (lookup.recordDate) {
      if (statedRecord && decisionRecord && statedRecord.row.value !== decisionRecord.row.value) {
        details.push({label: label("배당기준일"), text: "미확인 · 기준일 결정과 배당 이사회안의 원문 표기가 다릅니다."},
          asDetail(label("기준일 결정 원문"), statedRecord, missing),
          asDetail(label("배당 이사회안 원문"), decisionRecord, missing));
      } else details.push(prior && !record
        ? asDetail(label("배당기준일"), prior, missing, "미확인 · " + noticeDecision)
        : asDetail(label("배당기준일"), record, missing));
    }
    if (lookup.rights && !record) {
      const rights = rowAt(versions, "notice", "noticeRights");
      details.push(asDetail(label("연말 보유와 배당 권리"), rights, missing,
        "연말 보유만으로 배당 권리가 확정되지 않습니다. 추후 정하는 결산 배당기준일에 주식을 보유하지 않으면 배당이 지급되지 않는다고 안내했습니다."));
    }
    const votePublication = lookup.noticeReceiptDate && vote?.filing.role === "vote"
      ? `${vote.row.value} · 의결권 기준일 설정 공시 ${vote.filing.publishedOn} 공개` : undefined;
    if (lookup.voteDate) details.push(vote || !voteMonthDay ? asDetail(label("의결권 행사 기준일"), vote, missing,votePublication) :
      asDetail(label("의결권 행사 기준일"), voteMonthDay, missing,
        `원문 표기 ${voteMonthDay.row.value} · 기준일의 연도는 미확인입니다.`));
    if (lookup.votePurpose) details.push(asDetail(label("의결권 기준일 설정 사유"),
      rowAt(versions, "vote", "votePurpose"), missing));
    for (const [ask, field, caption] of [[lookup.perShare, "perShare", "보통주 1주당 배당금"],
      [lookup.total, "totalWon", "배당금 총액"]] as const) {
      if (ask) {
        const roles: Role[] = amountRole === "decision" && lookup.approval && approved && !receipts.length
          ? ["decision", "result"] : [amountRole];
        for (const role of roles) {
          const amount = rowAt(versions, role, field);
          const phase = roles.length > 1 || amount ? (role === "result" ? " 확정" : " 이사회안") : "";
          details.push(asDetail(label(caption + phase), amount, missing));
        }
      }
    }
    if (lookup.boardDate || !receipts.length && (lookup.perShare || lookup.total || lookup.approval) && board) {
      const selectedBoard = lookup.boardDate ? rowAt(versions, "decision", "decisionDate") : board;
      details.push(asDetail(label(selectedBoard?.filing.role === "record" ? "배당기준일 결정일" : "배당 이사회 결의일"), selectedBoard, missing));
    }
    if (lookup.plannedMeeting) details.push(asDetail(label("주총 예정일"), planned, missing));
    if (lookup.noticeDate) {
      const confirmation = rowAt(versions,"notice","noticeConfirmationDate");
      const publication = lookup.noticeReceiptDate && confirmation
        ? `${confirmation.row.value} · 배당 안내 공시 ${confirmation.filing.publishedOn} 공개` : undefined;
      details.push(asDetail(label("안내 공시 확인일"),confirmation,missing,publication));
    }
    if (lookup.noticeDeadline) {
      const timing = rowAt(versions, "notice", "noticeDeadline");
      details.push(asDetail(label("기준일 공시 예정"), timing, missing,
        `배당기준일 ${timing?.row.value} 공시할 예정이라고 안내했습니다.`));
    }
    if (lookup.approval || lookup.payment || lookup.perShare || lookup.total) {
      if (approval && meeting) {
        const cycle = approval.filing.fiscalCycle;
        details.push(asDetail(label("주총 의안 결과"), approval, missing,
          `${cycle ? "제" + cycle + "기" : "해당 결산기"} 재무제표 승인안 ${approval.row.value}`));
        details.push(asDetail(label("실제 주총일"), meeting, missing));
      } else {
        details.push(asDetail(label("주총 승인"), pending ?? recordOnly, stateNote,
          recordOnly && !pending ? "미확인 · 이날 공개한 내용은 배당기준일 결정입니다." : stateNote));
        if (planned && !lookup.plannedMeeting) details.push(asDetail(label("주총 예정일"), planned, missing));
      }
    }
    if (lookup.payment) details.push({label: label("실제 지급"), text: "미확인 · 실제 지급일이나 지급 완료를 확인할 원문 근거가 없습니다."});
    return details;
  });
}
