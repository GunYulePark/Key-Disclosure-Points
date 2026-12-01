import snapshot from './snapshot.json';
import additional from './additional-findings.json';
import context from './finding-context.json';

export type Evidence = {
  source_key?: string;
  url: string;
  receipt_no: string;
  location: string;
  excerpt: string;
  region: string;
  sha256: string;
};

export type Finding = {
  id: string;
  company_id: string;
  title: string;
  priority: string;
  date: string;
  candidate: boolean;
  action_type: string;
  correction_status: string;
  instructions: string;
  evidence: readonly Evidence[];
  facts?: unknown;
};

type ReviewContext = {
  conclusion: string;
  criterion: string;
  limit?: string;
  observations: Array<{source: string; value: string; location?: string}>;
  references?: Array<{label: string; url: string}>;
  related?: string[];
};

export const currentFindings: readonly Finding[] = snapshot.findings;
export const historicalFindings: readonly Finding[] = [...snapshot.historicalFindings, ...additional]
  .sort((a, b) => b.date.localeCompare(a.date));
export const allFindings = [...currentFindings, ...historicalFindings];
export const contextById: Readonly<Record<string, ReviewContext | undefined>> = context;
export const findIssue = (id: string) => allFindings.find(finding => finding.id === id);

// A report section can support more than one claim, so include the excerpt in its identity.
export const evidenceReference = (evidence: Evidence) =>
  `${evidence.source_key ?? evidence.receipt_no} · ${Array.from(evidence.excerpt).slice(0, 40).join('')}`;

export function searchableFinding(finding: Finding) {
  const detail = contextById[finding.id];
  return [
    finding.title, finding.instructions, finding.id, finding.correction_status,
    detail?.conclusion, detail?.criterion,
    ...(detail?.observations.flatMap(item => [item.location, item.value]) ?? []),
    ...finding.evidence.flatMap(item => [item.receipt_no, item.location, item.excerpt]),
  ].join(' ').toLowerCase();
}
