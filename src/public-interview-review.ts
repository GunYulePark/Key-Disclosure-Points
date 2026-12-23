import {hasOutsideCorpusIssuer} from './disclosure-query-base.mjs';
import {chatCompanies, chatQuery, searchDisclosureLibrary, type ChatSource} from './disclosure-library';
import {reviewDisclosureDecision} from './disclosure-decisions';
import {agmEvidenceHref, agmReviewTopics} from './agm-commercial-act-review';
import {electronicAgmConveningDecree, electronicAgmGuideSource} from './electronic-agm-query.mjs';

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
