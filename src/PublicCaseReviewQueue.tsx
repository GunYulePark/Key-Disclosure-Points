import {useEffect, useState} from "react";
import {disclosureChanges} from "./disclosure-changes";
import {disclosureCompanyNames} from "./disclosure-query-base.mjs";
import {publicEventCheckedThrough} from "./public-event-review";
import {caseQueueFilters, caseReviewOutcomes, publicCaseQueueHref, publicCaseQueueLocation, publicCaseQueueStatus,
  publicCaseRecordFilings, publicCaseReviewHref} from "./public-case-record";
import {publicEventKindTime} from "./public-event-sources";
import type {ChatCompany} from "./disclosure-library";

const statusLabel = {...caseReviewOutcomes,waiting:"검토 대기",earlier_review:"이전 조회일에 검토",evidence_updated:"원문 근거 재대조"};
const priority = {follow_up:0,evidence_updated:1,waiting:2,earlier_review:3,confirmed:4};
const queueCases = disclosureChanges.flatMap(item => item.timeline ? [{title:item.topic,route:`#changes-${item.id}`,
  receipts:item.timeline.flatMap(entry => entry.evidence.flatMap(source => source.receipt ?? []))}] : []);
const caseByReceipt = new Map(queueCases.flatMap(item => item.receipts.map(receipt => [receipt,item] as const)));
const queueReceipts = [...caseByReceipt.keys()];
type QueueStatus = Awaited<ReturnType<typeof publicCaseQueueStatus>>;

export default function PublicCaseReviewQueue({initialIssuer,query}: {initialIssuer?: ChatCompany;query?:string}) {
  const scope = publicCaseQueueLocation(query,initialIssuer);
  const {asOf,company:issuer,filter} = scope ?? {asOf:"",company:"all",filter:"all"};
  const [statusByReceipt,setStatusByReceipt] = useState<{asOf:string;receipts:Map<string,QueueStatus> | null}>();
  const status = statusByReceipt?.asOf === asOf ? statusByReceipt.receipts : undefined;

  useEffect(() => {
    if (!asOf) return;
    let active = true;
    let run = 0;
    async function refresh() {
      const id = ++run;
      try {
        const records = await Promise.all(publicCaseRecordFilings(queueReceipts,asOf).map(async filing =>
          [filing.receipt,await publicCaseQueueStatus(localStorage,filing,asOf)] as const));
        if (active && run === id) setStatusByReceipt({asOf,receipts:new Map(records)});
      } catch {
        if (active && run === id) setStatusByReceipt({asOf,receipts:null});
      }
    }
    void refresh();
    window.addEventListener("storage",refresh);
    return () => {
      active = false;
      window.removeEventListener("storage",refresh);
    };
  }, [asOf]);

  if (!scope) return <section className="change-case-browser" aria-labelledby="public-case-queue-title">
    <h2 id="public-case-queue-title">사례 검토 목록</h2>
    <p role="status">주소에 적힌 조회일·회사·검토 상태를 확인하세요. <a href={publicCaseQueueHref()}>전체 검토 목록 열기</a></p>
  </section>;

  const filings = publicCaseRecordFilings(queueReceipts,asOf)
    .filter(filing => issuer === "all" || filing.issuer === issuer)
    .sort((a,b) => (priority[status?.get(a.receipt)?.state ?? "waiting"] - priority[status?.get(b.receipt)?.state ?? "waiting"]));
  const shown = filter === "all" ? filings : !status ? [] : filings.filter(filing => {
    const state = status.get(filing.receipt)?.state;
    return filter === "pending" ? Boolean(state && state !== "confirmed") : state === filter;
  });

  return <section className="change-case-browser" aria-labelledby="public-case-queue-title">
    <h2 id="public-case-queue-title">사례 검토 목록</h2>
    <p>조회일에 공개된 사례의 접수와 이 브라우저의 검토 상태를 확인합니다.</p>
    <div className="change-review-fields change-asset-fields">
      <label>제출회사<select value={issuer} onChange={event => {
        window.location.hash = publicCaseQueueHref({...scope,company:event.target.value as typeof scope.company});
      }}>
        <option value="all">세 회사</option>
        {(Object.entries(disclosureCompanyNames) as [ChatCompany,string][]).map(([id,name]) => <option value={id} key={id}>{name}</option>)}
      </select></label>
      <label>조회 기준일<input type="date" value={asOf} max={publicEventCheckedThrough} onChange={event => {
        if (event.target.value && event.target.validity.valid) window.location.hash = publicCaseQueueHref({...scope,asOf:event.target.value});
      }}/></label>
      <label>검토 상태<select value={filter} onChange={event => {
        window.location.hash = publicCaseQueueHref({...scope,filter:event.target.value as typeof scope.filter});
      }}>
        {Object.entries(caseQueueFilters).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
    {status === null && <p role="status">이 브라우저의 검토 기록을 읽지 못했습니다.</p>}
    {shown.length ? <div className="change-conflict-table" aria-label="공개 공시의 접수와 검토 상태" role="region" tabIndex={0}>
      <table><thead><tr><th scope="col">제출회사와 공시</th><th scope="col">공개일과 접수</th><th scope="col">검토 상태</th></tr></thead>
        <tbody>{shown.map(filing => {
          const item = caseByReceipt.get(filing.receipt)!;
          const current = status?.get(filing.receipt);
          const recordedAsOf = current?.recordedAsOf;
          const kindTime = publicEventKindTime(filing);
          return <tr key={filing.receipt}>
            <th scope="row">{disclosureCompanyNames[filing.issuer as ChatCompany]}
              <div className="change-conflict-links"><a href={publicCaseReviewHref(item.route,asOf,filing.receipt)}
                aria-label={`${filing.receipt} ${filing.title} 검토 열기`}>{filing.title}</a></div>
              {item.title !== filing.title && <small>{item.title}</small>}
            </th>
            <td><time dateTime={filing.publishedOn}>{filing.publishedOn}</time>{kindTime && ` · KIND ${kindTime}`}
              <div>{filing.receipt}</div></td>
            <td>{current ? statusLabel[current.state] : status === null ? "기록 미확인" : "확인 중"}
              {recordedAsOf && recordedAsOf !== asOf && <div className="change-conflict-links">
                <a href={publicCaseReviewHref(item.route,recordedAsOf,filing.receipt)}>{recordedAsOf} 기록 열기</a>
              </div>}
            </td>
          </tr>;
        })}</tbody>
      </table>
    </div> : !filings.length ? <p role="status">조회 범위에서 등록된 사례 공시는 미확인입니다.</p> :
      status ? <p role="status">선택한 상태의 접수가 없습니다.</p> : status !== null ? <p role="status">검토 상태 확인 중입니다.</p> : null}
  </section>;
}
