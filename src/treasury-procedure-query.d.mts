import type registry from './treasury-procedure-sources.json';

export function treasuryProcedureQuestion(text:string): (keyof typeof registry.questions)[];
