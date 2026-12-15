import type {disclosureCutoff} from "./disclosure-cutoff-base.mjs";

export function krxRuleQuery(question:string): {
  cutoff:ReturnType<typeof disclosureCutoff>;otherMarket:boolean;compare:boolean;
  requested:{edition:"rule"|"bylaw";article:string;paragraph?:string;item?:string;subitem?:string;section?:string}[];
} | undefined;
