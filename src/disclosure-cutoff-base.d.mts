type Cutoff = {state: "none" | "invalid" | "ambiguous"; text: string}
  | {state: "dated"; text: string; date: string};

export const dateToken: RegExp;
export function calendarDate(match: RegExpMatchArray): string | null;
export function disclosureCutoff(text: string): Cutoff;
