type Cutoff = {state: "none" | "ambiguous"; text: string}
  | {state: "invalid"; reason?: "intraday"; text: string}
  | {state: "dated"; text: string; date: string};

export const dateToken: RegExp;
export function calendarDate(match: RegExpMatchArray): string | null;
export function disclosureCutoff(text: string): Cutoff;
export function minuteDisclosureCutoff(text:string): {cutoff:Extract<Cutoff,{state:'dated'}>;minute:string} | undefined;
