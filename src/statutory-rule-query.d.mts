import type {disclosureCutoff} from "./disclosure-cutoff-base.mjs";

export function statutoryRuleQuery(question:string): {
  family:string;
  cutoff:ReturnType<typeof disclosureCutoff>;
  requested:{article:string;paragraph?:number;item?:string;subitem?:string}[];
  number?:string;
  multipleFamilies:boolean;
  upcoming:boolean;
  compare:boolean;
} | undefined;
