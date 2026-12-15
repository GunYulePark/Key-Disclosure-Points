import type {disclosureCutoff} from "./disclosure-cutoff-base.mjs";

export function formRuleQuery(question: string): {
  cutoff: ReturnType<typeof disclosureCutoff>;
  codes: string[];
  editions: (string | null)[];
  outOfScope: boolean;
  compare: boolean;
} | undefined;

export function bioRuleQuery(question: string): {
  cutoff: ReturnType<typeof disclosureCutoff>;
  codes: string[];
  otherMarket: boolean;
} | undefined;

export function governanceRuleQuery(question: string): ReturnType<typeof bioRuleQuery>;

export function fssBioBestPracticeQuery(question: string): {
  cutoff: ReturnType<typeof disclosureCutoff>;
  codes:string[];
} | undefined;
