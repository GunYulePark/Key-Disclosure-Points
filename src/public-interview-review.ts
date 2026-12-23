import {hasOutsideCorpusIssuer} from './disclosure-query-base.mjs';
import {chatCompanies, chatQuery, searchDisclosureLibrary, type ChatSource} from './disclosure-library';
import {reviewDisclosureDecision} from './disclosure-decisions';
import {agmEvidenceHref, agmReviewTopics} from './agm-commercial-act-review';
import {electronicAgmConveningDecree, electronicAgmGuideSource} from './electronic-agm-query.mjs';
import ownershipSources from './ownership-review-sources.json';

const officialHosts = new Set([
  'kind.krx.co.kr', 'dart.fss.or.kr', 'www.law.go.kr', 'law.go.kr', 'www.fss.or.kr',
  'www.krx.co.kr', 'global.krx.co.kr', 'www.fsc.go.kr', 'www.moj.go.kr', 'www.immigration.go.kr',
  'nedrug.mfds.go.kr', 'www.ftc.go.kr', 'www.klca.or.kr',
]);

function links(...sources: (ChatSource | undefined)[]) {
  const checked = new Map<string, string>();
  for (const source of sources) {
    if (!source) continue;
    try {
      const url = new URL(source.url);
      if (url.protocol === 'https:' && officialHosts.has(url.hostname) && !url.username && !url.password && !url.port) {
        checked.set(url.href, source.label);
      }
    } catch { /* A route inside the site is separate from an official original. */ }
  }
  return [...checked].map(([url, label]) => ({url, label}));
}

const unverified = (text: string) => ({title: '미확인', details: [{label: '확인 범위', text, links: []}], sources: []});

function registeredGift(query: ReturnType<typeof chatQuery>) {
  const text = query.cutoff.text;
  if (query.companies.length !== 1 || query.companies[0] !== 'ckd' ||
      !/증여|수증/u.test(text) || /증여세|정정\s*(?:본|표)|기재정정/u.test(text) ||
      query.externalCompanies.length || hasOutsideCorpusIssuer(text)) return;
  const {priorSellerPlan: plan, priorSeller: outcome, issuerRegister} = ownershipSources.rows;
  const date = query.cutoff.state === 'dated' ? query.cutoff.date : undefined;
  const filingDates = [...text.matchAll(/\b(20\d{2})\s*(?:[-./]|년)\s*(\d{1,2})\s*(?:[-./]|월)\s*(\d{1,2})(?:\s*일)?/gu)]
    .map(([,year,month,day]) => `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
  const actualDate = '2026-10-02';
  const planReceipts = [plan.receipt, plan.dartReceipt];
  const resultReceipts = [outcome.receipt, outcome.dartReceipt, issuerRegister.receipt];
  if (/내년|향후/u.test(text) || query.year && query.year !== '2026' || filingDates.some(value =>
      ![plan.publishedOn, outcome.publishedOn, actualDate].includes(value)) ||
      query.receipts.some(receipt => !planReceipts.includes(receipt) && !resultReceipts.includes(receipt))) {
    return unverified('지정한 시점 또는 접수의 종근당 증여 공시 근거는 미확인입니다.');
  }
  const planRequested = query.receipts.some(receipt => planReceipts.includes(receipt)) || filingDates.includes(plan.publishedOn) ||
    /거래\s*계획|수증\s*예정/u.test(text) && !/실제|결과|완료|소유\s*상황/u.test(text);
  const resultRequested = query.receipts.some(receipt => resultReceipts.includes(receipt)) ||
    filingDates.includes(actualDate) || filingDates.includes(outcome.publishedOn);
  const planOnly = planRequested && !resultRequested;
  const resultOnly = resultRequested && !planRequested;
  const requested = (receipt: string) => !query.receipts.length || query.receipts.includes(receipt);
  const details = [];
  if (!planOnly && (!date || date >= outcome.publishedOn)) {
    const amount = '2026-10-02 수증한 종근당 보통주는 528,807주이며, 변동 전 204,813주에서 변동 후 733,620주가 됐습니다.';
    const personalReport = requested(outcome.receipt) || requested(outcome.dartReceipt);
    const resultLinks = links(requested(outcome.receipt) ? outcome.source : undefined,
      requested(outcome.dartReceipt) ? outcome.alternative : undefined,
      query.receipts.includes(issuerRegister.receipt) ? issuerRegister.source : undefined);
    details.push({label: '실제 수증 · 2026-10-08 공시',
      text: personalReport ? amount + ' 임원 소유상황보고서의 보고자는 이주원, 증여자는 이장한입니다.' : amount,
      links: resultLinks});
  }
  if (!resultOnly && (!date || date >= plan.publishedOn)) {
    details.push({label: '사전 거래계획 · 2026-08-28 공시',
      text: '2026-09-30~2026-10-29 사이 보통주 528,807주를 수증할 예정이라고 신고했습니다.',
      links: links(requested(plan.receipt) ? plan.source : undefined, requested(plan.dartReceipt) ? plan.alternative : undefined)});
  }
  if (!details.length) return unverified('조회 기준일까지 공개된 해당 증여 공시를 확인하지 못했습니다.');
  if (!planOnly && date && date < outcome.publishedOn) {
    details.push({label: '실제 수증 결과', text: '조회 기준일까지 실제 수증 결과 공시는 미확인입니다.', links: []});
  }
  return {title: '종근당 주식 증여 공시', details, sources: []};
}

function generalRule(query: ReturnType<typeof chatQuery>) {
  const text = query.cutoff.text;
  if (query.companies.length || query.externalCompanies.length || query.receipts.length ||
      query.cutoff.state !== 'none' || hasOutsideCorpusIssuer(text)) return;
  if (query.topics.has('electronic-meeting') && /의무|언제|어떻게|차이|달라|통지|소집/u.test(text)) {
    const rule = agmReviewTopics['electronic-agm'];
    return {
      title: '전자주총과 사전 전자투표',
      details: [{
        label: '개최 의무와 적용 시점',
        text: `${rule.effectiveOn} 시행. ${rule.rule.change}`,
        links: links(...rule.rule.sources.map(source => ({...source, url: agmEvidenceHref(source)}))),
      }, {
        label: '당일 전자출석과 사전 투표',
        text: '전자주총에서는 총회 당일 전자적으로 출석해 질의하고 표결할 수 있습니다. 사전 전자투표는 총회 전에 의결권을 행사하는 절차입니다. 병행 개최 시 소집공고의 개최 방식에 전자출석 방법과 당일 표결 절차를 안내합니다.',
        links: links(electronicAgmConveningDecree, electronicAgmGuideSource('conveningNotice')),
      }],
      sources: [],
    };
  }
  if (/^(?:기업\s*)?공시(?:가|는|란|의\s*뜻은?)?\s*(?:뭐|뭔|무엇|어떤|뜻|의미|설명)/u.test(text)) {
    return {title: '기업 공시',
      details: [{label: '무엇을 공개하나요?',
        text: '상장회사가 투자 판단에 필요한 재무상태, 주요 경영사항, 주주총회 결과 등을 공개하는 절차입니다. 정기보고서는 DART에서, 거래소 공시는 KIND에서도 확인할 수 있습니다.',
        links: links({label: '금융감독원 전자공시시스템', url: 'https://dart.fss.or.kr/'},
          {label: '한국거래소 기업공시채널', url: 'https://kind.krx.co.kr/'})}], sources: []};
  }
}

export function reviewPublicQuestion(question: string, progress: (step: number, scope?: string) => void = () => {}) {
  progress(1);
  const parsed = chatQuery(question, 'all');
  const facilityQuestion = parsed.companies.length === 1 && parsed.companies[0] === 'kb' &&
    /공장|adc|시설/u.test(parsed.cutoff.text) && /정책\s*자금|공장\s*투자\s*계획/u.test(parsed.cutoff.text);
  const query = facilityQuestion ? {...parsed, kyongboFunding: true, cutoff: {...parsed.cutoff,
    text: /정책\s*자금/u.test(parsed.cutoff.text) ? parsed.cutoff.text + ' 회사 공시와 금융위 대출 신청' : parsed.cutoff.text}} : parsed;
  if (query.cutoff.state === 'invalid' || query.cutoff.state === 'ambiguous') {
    return unverified('기준일을 한 개만 YYYY-MM-DD 형식으로 지정해 주세요.');
  }
  const names = query.companies.map(id => chatCompanies[id]).concat(query.externalCompanies);
  progress(2, [names.join('·'), query.knowledgeDate && '기준일 ' + query.knowledgeDate,
    query.receipts.length && '접수 ' + query.receipts.join(', ')].filter(Boolean).join(' · '));
  const candidates = searchDisclosureLibrary(question);
  const outside = hasOutsideCorpusIssuer(query.cutoff.text) || query.externalCompanies.length > 0;
  const registered = candidates.filter(item => links(...item.links).length > 0);
  progress(3);
  const gift = registeredGift(query);
  if (gift) return gift;
  const general = generalRule(query);
  // A case for an issuer outside the corpus may be shown as a registered reference.
  const decision = outside || general ? undefined : reviewDisclosureDecision(query, candidates);
  if (general) return general;
  if (decision) {
    const selected = registered.filter(item => decision.evidenceIds.includes(item.id));
    const details = decision.details.map(row => ({label: row.label, text: row.text, links: links(row.source, row.alternative)}));
    if (decision.receiptChoices?.length) {
      details.push({label: '접수번호 선택', text: decision.receiptChoices.map(row =>
        [row.publishedOn, row.publishedAt, row.receipt, row.title].filter(Boolean).join(' · ')).join('\n'), links: []});
    }
    return {title: decision.title, details, sources: links(...(decision.ruleSources ?? []), ...selected.flatMap(item => item.links))};
  }
  if (!registered.length || outside && !query.externalCompanies.length) {
    return unverified('공개 검토실에 이 질문에 해당하는 근거가 없습니다. 회사명·공시 제목·시점이나 확인할 항목을 구체적으로 적어 주세요.');
  }
  const hasSubject = Boolean(query.topics.size || query.receipts.length || query.titlePeriods.length);
  const usable = registered.filter(item => {
    if (!hasSubject || outside && item.kind !== 'example') return false;
    if (item.kind === 'rule') return !outside;
    if (query.periods.length && (!item.reportPeriod || !query.periods.includes(item.reportPeriod))) return false;
    if (query.year && query.periods.length && item.reportYear !== query.year) return false;
    if (!outside && names.length && !item.company?.split(/[·,]/u).some(company => names.includes(company.trim()))) return false;
    return item.kind !== 'listing' || Boolean(query.receipts.length || query.titlePeriods.length);
  });
  if (!usable.length) return unverified('이 질문을 판단할 수 있는 공개 근거가 미확인입니다. 확인할 공시나 조문을 알려 주세요.');
  return {
    title: outside ? '등록된 참고 사례' : '질문과 관련된 공개 근거',
    details: usable.slice(0, 4).map(item => ({label: item.title,
      text: [item.date, item.text, item.action].filter(Boolean).join('\n'), links: links(...item.links)})),
    sources: [],
  };
}
