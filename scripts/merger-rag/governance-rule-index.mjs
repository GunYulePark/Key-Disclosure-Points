import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import spec from "../../research/governance-guide-search-sources.json" with {type:"json"};
import guide from "../../src/governance-krx.json" with {type:"json"};
import {governanceRuleQuery} from "../../src/form-rule-query.mjs";
import {localCorpusPath,localPublicIndex} from "./local-public-index.mjs";
import {dayInKorea,validPdfLocation} from "./form-rule-index.mjs";

const sha = text => createHash("sha256").update(text).digest("hex");
const marker = "invalid_krx_governance_corpus";
const validDay = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const regionId = row => sha([spec.sha256,row.topic,row.page,...row.box].join(":")).slice(0,24);
const regions = new Map(spec.regions.map(row=>[regionId(row),row]));
const statusFile = new URL("../../.local/governance-rule-search/source-status.json",import.meta.url);

export function validateGovernanceRuleCorpus(corpus) {
  const edition = corpus?.edition;
  if (corpus?.schemaVersion !== 1 || corpus.kind !== "krx-governance-guide-reviewed" || !validDay(corpus.checkedThrough) ||
      edition?.id !== spec.id || edition.publishedOn !== spec.publishedOn || edition.publishedOn > corpus.checkedThrough ||
      edition.effectiveOn !== spec.effectiveOn || edition.title !== spec.title || edition.noticeUrl !== guide.kindNotice ||
      edition.pdfUrl !== guide.guide || edition.revisionUrl !== guide.changes || edition.sha256 !== spec.sha256 ||
      !Array.isArray(corpus.chunks) || corpus.chunks.length !== regions.size || !Array.isArray(corpus.pending) ||
      corpus.pending.some(row=>!/^\d+$/u.test(row?.id) || Number(row.id) <= Number(spec.id) ||
        !validDay(row.publishedOn) || row.publishedOn < spec.publishedOn || row.publishedOn > corpus.checkedThrough)) throw new Error(marker);
  const seen = new Set();
  for (const chunk of corpus.chunks) {
    const region = regions.get(chunk?.id);
    if (!region || seen.has(chunk.id) || chunk.topic !== region.topic || chunk.page !== region.page ||
        chunk.documentId !== spec.id || chunk.publishedOn !== spec.publishedOn || chunk.effectiveOn !== spec.effectiveOn ||
        chunk.sourceUrl !== guide.guide || chunk.sha256 !== spec.sha256 || typeof chunk.title !== "string" ||
        typeof chunk.text !== "string" || sha(chunk.text) !== region.textSha256 || !validPdfLocation(chunk.pdf,chunk.page) ||
        chunk.pdf.pageCount !== spec.pageCount || JSON.stringify(chunk.pdf.boxes) !== JSON.stringify([region.box]) ||
        chunk.kind !== (region.tableLabel ? "pdf-table" : undefined) || chunk.tableLabel !== region.tableLabel ||
        JSON.stringify(chunk.tableHeaders) !== JSON.stringify(region.tableHeaders)) throw new Error(marker);
    seen.add(chunk.id);
  }
  return corpus;
}

const store = localPublicIndex("governance-rule",validateGovernanceRuleCorpus,[marker]);
export const governanceRuleIndexFile = store.path;
export const inspectGovernanceRuleIndex = store.inspect;

export async function readGovernanceRuleSourceStatus() {
  try {
    return JSON.parse(await readFile(statusFile,"utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return;
    return {state:"unavailable"};
  }
}

export async function loadGovernanceRuleSearch(filename = governanceRuleIndexFile) {
  const {corpus,fingerprint,close,forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(chunk=>[chunk.id,chunk]));
  const topics = new Set(corpus.chunks.map(chunk=>chunk.topic));
  return {close,async search(payload) {
    if (!payload || Object.keys(payload).some(key=>key !== "question") || typeof payload.question !== "string" ||
        !payload.question.trim() || payload.question.length > 450) throw new Error("invalid_governance-rule_query");
    const scope = governanceRuleQuery(payload.question);
    const summary = {fingerprint,checkedThrough:corpus.checkedThrough,asOf:scope?.cutoff.date ?? dayInKorea(),editions:[],passages:[]};
    if (!scope) return {...summary,state:"unsupported"};
    const {asOf} = summary;
    if (scope.cutoff.state === "invalid" || scope.cutoff.state === "ambiguous") return {...summary,state:"invalid_date"};
    if (scope.otherMarket) return {...summary,state:"other_market"};
    if (asOf < corpus.edition.effectiveOn) return {...summary,state:"edition_unverified"};
    const current = await readGovernanceRuleSourceStatus();
    if (current?.state === "unavailable" ||
        current?.state === "failed" && current.requestedThrough >= corpus.checkedThrough && asOf >= corpus.checkedThrough)
      return {...summary,state:"source_unverified"};
    const pending = current?.checkedThrough >= corpus.checkedThrough && Array.isArray(current.pending) ?
      [...corpus.pending,...current.pending] : corpus.pending;
    if (pending.some(row=>row.publishedOn <= asOf)) return {...summary,state:"pending_new_edition"};
    if (asOf > corpus.checkedThrough) return {...summary,state:"outside_snapshot"};
    const codes = scope.codes;
    if (!codes.length || codes.length > 5 || codes.some(code=>!topics.has(code))) return {...summary,state:"article_unverified"};
    const eligible = corpus.chunks.filter(chunk=>codes.includes(chunk.topic));
    const rank = await forQuery(scope.cutoff.text,asOf);
    const ranked = (await rank(eligible.map(row=>row.id))).hybrid.map(({id})=>byId.get(id));
    const wantsTable = /표|열\s*제목/u.test(scope.cutoff.text);
    const required = codes.map(code=>ranked.find(row=>wantsTable && row.topic===code && row.kind==="pdf-table") ??
      ranked.find(row=>row.topic===code)).filter(Boolean);
    const ordered = [...new Set([...required,...ranked])];
    const passages = ordered.map(({id,documentId,title,text,page,pdf,kind,tableLabel,tableHeaders,sourceUrl,sha256},index)=>
      ({id,documentId,title,text,page,pdf,kind,tableLabel,tableHeaders,sha256,rank:index+1,selected:index<8,url:sourceUrl+"#page="+page}));
    return {...summary,state:"evidence",editions:[{...corpus.edition,articles:[]}],passages};
  }};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error("Usage: node scripts/merger-rag/governance-rule-index.mjs .local/<verified-corpus>.json");
  console.log(JSON.stringify(await store.write(await localCorpusPath(process.argv[2]))));
}
