import {publicCaseLinksForSources} from "./public-case-catalog";
import type {ChatDetail} from "./disclosure-library";

export default function PublicCaseAnswerLinks({details,asOf,at}: {details:ChatDetail[];asOf?:string;at?:string}) {
  const links = publicCaseLinksForSources(details.flatMap(detail => detail.source ?? []),asOf,at);
  return links.length ? <div className="chat-sources" role="group" aria-label="답변에 인용한 접수의 검토 기록">
    {links.map(link => <a key={link.id} href={link.href}>{link.label}</a>)}
  </div> : null;
}
