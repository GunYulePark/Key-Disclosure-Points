import type {disclosureCutoff} from "./disclosure-cutoff-base.mjs";

export function statutoryRuleQuery(question:string): {
  family:string;
  cutoff:ReturnType<typeof disclosureCutoff>;
  requested:{article:string;paragraph?:number;item?:number}[];
  number?:string;
  multipleFamilies:boolean;
  compare:boolean;
} | undefined;
