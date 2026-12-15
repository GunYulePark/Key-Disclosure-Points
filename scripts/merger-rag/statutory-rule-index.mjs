import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {candidateLimit} from "./disclosure-hybrid.mjs";
import {dayInKorea} from "./form-rule-index.mjs";
import {localCorpusPath,localPublicIndex} from "./local-public-index.mjs";
import {statutoryRuleQuery} from "../../src/statutory-rule-query.mjs";
import spec from "../../research/statutory-search-sources.json" with {type:"json"};

const invalid = "invalid_statutory_rule_corpus";
const statusFile = new URL("../../.local/statutory-rule-search/source-status.json",import.meta.url);
const iso = day => typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(day) &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day;
const digest = value => typeof value === "string" && /^[0-9a-f]{64}$/u.test(value);
const xpath = value => typeof value === "string" &&
  /^\/html\/body\/(?:div(?:\[\d+\])?\/)+(?:p(?:\[\d+\])?|ul\/li\/br\[\d+\])$/u.test(value);
const shortId = value => typeof value === "string" && /^[0-9a-f]{24}$/u.test(value);
const expected = new Map(spec.families.flatMap(family => family.editions.map(item => [item.id,{family,...item}])));

function sameSource(url,base) {
  return typeof url === "string" && url.startsWith(base+"#:~:text=") && url.length > base.length+9;
}

function allowedBody(value,edition) {
  try {
    const url = new URL(value);
    const administrative = edition.family.format === "administrative";
    const amendment = edition.family.format === "amendment";
    return url.origin === "https://www.law.go.kr" &&
      url.pathname === (administrative ? "/LSW/admRulLsInfoR.do" : amendment ? "/LSW/lsRvsDocInfoR.do" : "/LSW/lsInfoR.do") &&
      url.searchParams.getAll(administrative ? "admRulSeq" : "lsiSeq").join(",") === edition.sequence &&
      url.searchParams.get("chrClsCd") === "010202" &&
      (!amendment || url.searchParams.get("lsRvsGubun") === "Doc") &&
      (administrative || url.searchParams.get("efYd") === edition.effectiveOn.replaceAll("-",""));
  } catch {
    return false;
  }
}

export function validateStatutoryCorpus(corpus) {
  if (corpus?.schemaVersion !== 1 || corpus.kind !== "public-statutory-articles" || !iso(corpus.checkedThrough) ||
      !Array.isArray(corpus.editions) || !Array.isArray(corpus.pending) || !Array.isArray(corpus.chunks) ||
      !corpus.chunks.length || corpus.chunks.length > 4000) throw new Error(invalid);
  const configured = [...expected.values()].filter(edition => (edition.availableOn ?? edition.publishedOn) <= corpus.checkedThrough);
  if (corpus.editions.length !== configured.length) throw new Error(invalid);
  const editions = new Map();
  for (const item of corpus.editions) {
    const authority = expected.get(item?.id);
    if (!authority || editions.has(item.id) || item.familyId !== authority.family.id || item.number !== authority.number ||
        item.publishedOn !== authority.publishedOn || item.effectiveOn !== authority.effectiveOn || item.availableOn !== authority.availableOn ||
        item.publishedOn > corpus.checkedThrough || !digest(item.sha256) ||
        !allowedBody(item.bodyUrl,authority) || item.noticeUrl !== (authority.noticeUrl ?? item.bodyUrl) ||
        !item.articles || Object.keys(item.articles).length !== Object.values(authority.articleDigests).filter(Boolean).length ||
        Object.entries(item.articles).some(([article,proof]) => authority.articleDigests[article] !== proof?.digest ||
          !digest(proof?.digest) || !xpath(proof.xpath) || !sameSource(proof.url,item.bodyUrl))) throw new Error(invalid);
    editions.set(item.id,item);
  }
  const seen = new Set();
  const covered = new Set();
  for (const chunk of corpus.chunks) {
    const edition = editions.get(chunk?.documentId);
    const proof = edition?.articles[chunk.article];
    if (!proof || !shortId(chunk.id) || seen.has(chunk.id) || chunk.familyId !== edition.familyId ||
        chunk.publishedOn !== edition.publishedOn || chunk.effectiveOn !== edition.effectiveOn ||
        chunk.sha256 !== edition.sha256 || chunk.articleDigest !== proof.digest || !xpath(chunk.xpath) ||
        !sameSource(chunk.url,edition.bodyUrl) || !["article","paragraph"].includes(chunk.locationLevel) ||
        typeof chunk.title !== "string" || chunk.title.length > 180 || typeof chunk.text !== "string" ||
        !chunk.text || chunk.text.length > 1600 ||
        !(chunk.paragraph === null || Number.isSafeInteger(chunk.paragraph) && chunk.paragraph > 0) ||
        chunk.item !== undefined && !/^\d+(?:의\d+)?$/u.test(chunk.item) ||
        chunk.subitem !== undefined && !/^[가-하]$/u.test(chunk.subitem))
      throw new Error(invalid);
    seen.add(chunk.id);
    covered.add(edition.id + ":" + chunk.article);
  }
  if (corpus.editions.some(item => Object.keys(item.articles).some(code => !covered.has(item.id + ":" + code)))) throw new Error(invalid);
  if (corpus.pending.some(row => !iso(row?.publishedOn) || !iso(row.effectiveOn) || row.publishedOn > corpus.checkedThrough ||
      !spec.families.some(family => family.id === row.familyId && family.currentUrl === row.url))) throw new Error(invalid);
  return corpus;
}

const store = localPublicIndex("statutory-rule",validateStatutoryCorpus,[invalid],{maxIndexBytes:24 * 1024 * 1024,compressVectors:true});
export const statutoryRuleIndexFile = store.path;
export const writeStatutoryRuleIndex = store.write;
export const inspectStatutoryRuleIndex = store.inspect;

export async function readStatutorySourceStatus() {
  try {
    return JSON.parse(await readFile(statusFile,"utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return;
    return {state:"unavailable"};
  }
}

function matchTarget(chunk,target) {
  return chunk.article === target.article && (target.paragraph === undefined || chunk.paragraph === target.paragraph) &&
    (target.item === undefined || (target.paragraph !== undefined || chunk.paragraph === null) &&
      (chunk.item ?? /^(\d+(?:의\d+)?)\.\s/u.exec(chunk.text)?.[1]) === target.item) &&
    (target.subitem === undefined || chunk.subitem === target.subitem);
}

function selectedEditions(visible,asOf,number,compare) {
  if (number) return visible.filter(item => item.number === number);
  const active = visible.filter(item => item.effectiveOn <= asOf);
  return active.slice(compare ? -2 : -1);
}

export async function loadStatutoryRuleSearch(filename = statutoryRuleIndexFile) {
  const {corpus,fingerprint,close,forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(row => [row.id,row]));
  return {close,async search(payload) {
    if (!payload || Object.keys(payload).some(key => key !== "question") || typeof payload.question !== "string" ||
        !payload.question.trim() || payload.question.length > 450) throw new Error("invalid_statutory-rule_query");
    const request = statutoryRuleQuery(payload.question);
    const asOf = request?.cutoff.date ?? dayInKorea();
    const summary = {asOf,checkedThrough:corpus.checkedThrough,fingerprint,passages:[],editions:[],missing:[]};
    if (!request) return {...summary,state:"unsupported"};
    const {family,cutoff,requested,number,compare,upcoming} = request;
    if (request.multipleFamilies) return {...summary,state:"multiple_instruments"};
    if (family === "commercial-addendum" && !number) return {...summary,state:"addendum_number_required"};
    if (cutoff.state === "invalid" || cutoff.state === "ambiguous") return {...summary,state:"invalid_date"};
    if (!requested.length || requested.length > 5) return {...summary,state:"article_unverified"};
    const current = await readStatutorySourceStatus();
    if (!number && (current?.state === "unavailable" || current?.state === "failed" &&
      current.requestedThrough >= corpus.checkedThrough && asOf >= corpus.checkedThrough))
      return {...summary,state:"source_unverified"};
    const warnings = current?.checkedThrough >= corpus.checkedThrough && Array.isArray(current?.pending)
      ? [...corpus.pending,...current.pending] : corpus.pending;
    if (!number && warnings.some(item => item.familyId === family && item.publishedOn <= asOf && item.effectiveOn <= asOf))
      return {...summary,state:"pending_new_edition"};
    if (asOf > corpus.checkedThrough) return {...summary,state:"outside_snapshot"};
    const visible = corpus.editions.filter(item => item.familyId === family && (item.availableOn ?? item.publishedOn) <= asOf)
      .sort((a,b) => a.effectiveOn.localeCompare(b.effectiveOn));
    let selected = selectedEditions(visible,asOf,number,compare);
    if (!selected.length || compare && !number && selected.length < 2) return {...summary,state:"edition_unverified"};
    // Expose a verified future provision separately when it has already been promulgated.
    const active = selected.at(-1);
    const futureTarget = (edition,target) => edition.articles[target.article] &&
      (upcoming ? edition.articles[target.article].digest !== active.articles[target.article]?.digest : !active.articles[target.article]);
    const future = !number && !compare && visible.find(item => item.effectiveOn > asOf && requested.some(target=>futureTarget(item,target)));
    if (future) selected = [...selected,future];
    const rank = await forQuery(cutoff.text,asOf);
    const missing = [];
    const ranked = [];
    const first = new Set();
    const answerEditions = [];
    for (const edition of selected) {
      const codes = [];
      for (const target of requested) {
        if (future && edition.id === future.id && !futureTarget(edition,target)) continue;
        const matches = corpus.chunks.filter(row => row.documentId === edition.id && matchTarget(row,target));
        if (!matches.length) {
          missing.push({editionId:edition.id,article:target.article,paragraph:target.paragraph,item:target.item,subitem:target.subitem});
          continue;
        }
        if (!codes.includes(target.article)) codes.push(target.article);
        const [firstMatch] = matches;
        first.add(firstMatch.id);
        ranked.push(...(await rank(matches.map(item => item.id))).hybrid);
      }
      answerEditions.push({id:edition.id,number:edition.number,noticeUrl:edition.noticeUrl,publishedOn:edition.publishedOn,
        title:family === "commercial-addendum" ? "상법 개정 부칙" : undefined,
        effectiveOn:edition.effectiveOn,future:edition.effectiveOn > asOf,
        articles:codes.map(code => ({code,...edition.articles[code]}))});
    }
    if (!first.size) return {...summary,state:"article_unverified",editions:answerEditions,missing};
    ranked.sort((a,b) => b.score-a.score || a.id.localeCompare(b.id));
    const ordered = [...new Set([...first,...ranked.map(row => row.id)])].slice(0,candidateLimit);
    const chosen = new Set([...first,...ordered.slice(0,6)]);
    return {...summary,state:"evidence",editions:answerEditions,missing,
      passages:ordered.map((id,index) => ({...byId.get(id),rank:index+1,selected:chosen.has(id)}))};
  }};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error("Usage: node scripts/merger-rag/statutory-rule-index.mjs .local/<reviewed-law-corpus>.json");
  console.log(JSON.stringify(await writeStatutoryRuleIndex(await localCorpusPath(process.argv[2]))));
}
