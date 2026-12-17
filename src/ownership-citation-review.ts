import {useEffect, useState} from 'react';
import type {ChatSource} from './disclosure-library';
import {ownershipCitationId, type OwnershipCaseReview} from './ownership-review';

type FilingProof = {id: string; status: 'central' | 'official' | 'unverified'; authority?: 'DART' | 'KIND';
  label?: string; url?: string; excerpt?: string; preview?: string};
type RuleProof = {title: string; status: 'central' | 'official' | 'unverified'; url?: string;
  effectiveOn?: string | null; excerpt?: string};
export type OwnershipCitationResult = {filings: Record<string, FilingProof>; rules: Record<string, RuleProof>;
  pending: boolean; batchChanged: boolean};
type RuleTarget = NonNullable<ChatSource['centralArticles']>[number];

export const ruleCitationId = ({series, article}: RuleTarget) => `${series}:${article}`;

export function useOwnershipCitationReview(review: OwnershipCaseReview, csrf?: string, onAuthRequired?: () => void) {
  const [state, setState] = useState<OwnershipCitationResult>({filings: {}, rules: {}, pending: true, batchChanged: false});
  const sources = [...review.procedures, ...review.publicFacts, ...review.drafts]
    .flatMap(({source, alternative}) => [source, alternative].filter((item): item is ChatSource => Boolean(item)));
  const request = JSON.stringify({asOf: review.asOf, filingIds: [...new Set(sources.flatMap(source => ownershipCitationId(source) ?? []))],
    targets: [...new Map(sources.flatMap(source => source.centralArticles ?? [])
      .map(target => [ruleCitationId(target), target])).values()]});
  useEffect(() => {
    if (!csrf || !onAuthRequired) return;
    const controller = new AbortController();
    const {asOf, filingIds, targets}: {asOf: string; filingIds: string[]; targets: RuleTarget[]} = JSON.parse(request);
    const batches = new Set<string>();
    const trackBatch = (batch?: string) => {
      if (batch) batches.add(batch);
      if (batches.size > 1) setState(previous => ({...previous, batchChanged: true}));
    };
    async function filingReview() {
      if (!filingIds.length) return;
      try {
        const response = await fetch('/api/rag/ownership-citations', {method: 'POST', signal: controller.signal,
          headers: {'Content-Type': 'application/json', 'X-KDP-CSRF': csrf!},
          body: JSON.stringify({as_of: asOf, ids: filingIds})});
        if (controller.signal.aborted) return;
        if (response.status === 401) {onAuthRequired?.(); return;}
        if (!response.ok) throw new Error('ownership_citations_unavailable');
        const result: {state: 'ready' | 'batch_changed'; batch_id?: string; references: FilingProof[]} = await response.json();
        if (controller.signal.aborted) return;
        trackBatch(result.batch_id);
        setState(previous => ({...previous, batchChanged: previous.batchChanged || result.state === 'batch_changed',
          filings: Object.fromEntries(result.references.map(proof => [proof.id, proof]))}));
      } catch {
        if (!controller.signal.aborted) setState(previous => ({...previous, filings: Object.fromEntries(
          filingIds.map(id => [id, {id, status: 'unverified'}]))}));
      }
    }
    async function ruleReview() {
      if (!targets.length) return;
      const {requestCentralRag} = await import('./CentralRagSearch');
      for (let offset = 0; offset < targets.length && !controller.signal.aborted; offset += 2) {
        const part = targets.slice(offset, offset + 2);
        const answers = await Promise.allSettled(part.map(target => requestCentralRag(csrf!, {query: '', kind: 'regulation',
          ...target, as_of: asOf}, controller.signal, onAuthRequired!, '/api/rag/rule-review')));
        if (controller.signal.aborted) return;
        const received: Record<string, RuleProof> = {};
        answers.forEach((answer, index) => {
          const target = part[index];
          const result = answer.status === 'fulfilled' ? answer.value : undefined;
          trackBatch(result?.batch_id);
          if (result?.state === 'batch_changed') setState(previous => ({...previous, batchChanged: true}));
          const official = result?.official_rule;
          const row = result?.rows.find(candidate => candidate.source_sha256 &&
            ['official_text', 'excerpt', 'table_fields'].includes(candidate.content_kind) &&
            (candidate.location.xpath || candidate.location.page) && candidate.source_url.startsWith('https://'));
          const title = row?.title || official?.title || `제${target.article.replace('의', '조의')}${target.article.includes('의') ? '' : '조'}`;
          received[ruleCitationId(target)] = row ? {status: 'central', title, url: row.source_url,
            effectiveOn: row.effective_on, excerpt: row.body} : official?.rows.length ? {status: 'official', title,
            url: official.rows[0].url, effectiveOn: official.effective_on, excerpt: official.rows[0].excerpt} : {status: 'unverified', title};
        });
        setState(previous => ({...previous, rules: {...previous.rules, ...received}}));
      }
    }
    Promise.allSettled([filingReview(), ruleReview()]).then(() => {
      if (!controller.signal.aborted) setState(previous => ({...previous, pending: false}));
    });
    return () => controller.abort();
  }, [csrf, onAuthRequired, request]);
  return csrf && onAuthRequired ? state : undefined;
}
