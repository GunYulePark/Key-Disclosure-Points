import type {disclosureCutoff} from './disclosure-cutoff-base.mjs';
import type {ChatCompany} from './disclosure-library';

export function dividendKindCutoff(text:string, standard?:ReturnType<typeof disclosureCutoff>):
  {cutoff:ReturnType<typeof disclosureCutoff>;minute?:string;company?:ChatCompany};
