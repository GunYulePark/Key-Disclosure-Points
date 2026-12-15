import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import spec from "../../research/bio-guide-rag-sources.json" with {type:"json"};
import guide from "../../src/bio-december-guide.json" with {type:"json"};
import catalogue from "../../src/reference-catalog.json" with {type:"json"};
import {bioRuleQuery} from "../../src/form-rule-query.mjs";
import {localCorpusPath,localPublicIndex} from "./local-public-index.mjs";
import {dayInKorea,validPdfLocation} from "./form-rule-index.mjs";

const digest = catalogue.find(row => row.id === spec.sourceId).sha256;
const publishedOn = guide.postedOn.replaceAll(".","-");
const marker = "invalid_krx_bio_corpus";
const key = (topic,page) => topic + ":" + page;
const positions = new Map(spec.positions.map(row => [key(row.topic,row.page),row.rectangles]));
const checks = new Map(guide.checks.map(row => [row.id,row]));
const iso = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const guideUrl = id => "https://kind.krx.co.kr/external/dst/reference/" + id + "/";
const statusFile = new URL("../../.local/bio-rule-search/source-status.json",import.meta.url);

export function validateBioRuleCorpus(corpus) {
  const edition = corpus?.edition;
  if (corpus?.schemaVersion !== 1 || corpus.kind !== "krx-bio-guide-reviewed" || !iso(corpus.checkedThrough) ||
      edition?.id !== spec.id || edition.publishedOn !== publishedOn || edition.publishedOn > corpus.checkedThrough ||
      edition.effectiveOn !== null || edition.noticeUrl !== guide.noticeUrl || edition.pdfUrl !== guide.pdfUrl ||
      edition.sha256 !== digest || !Array.isArray(corpus.pending) || !Array.isArray(corpus.chunks) ||
      corpus.chunks.length !== positions.size) throw new Error(marker);
  if (corpus.pending.some(row => !/^\d+$/u.test(row?.id) || Number(row.id) <= Number(spec.id) ||
      !iso(row.publishedOn) || row.publishedOn < publishedOn || row.publishedOn > corpus.checkedThrough ||
      !row.pdfUrl?.startsWith(guideUrl(row.id)))) throw new Error(marker);
  const seen = new Set();
  for (const chunk of corpus.chunks) {
    const identity = key(chunk?.topic,chunk?.page);
    const proof = positions.get(identity);
    const check = checks.get(chunk?.topic);
    const id = createHash("sha256").update(digest + ":" + identity).digest("hex").slice(0,24);
    if (!proof || seen.has(identity) || chunk.id !== id || chunk.title !== check.title ||
        chunk.text !== check.change || chunk.draftChecklist !== check.action || chunk.publishedOn !== publishedOn ||
        !validPdfLocation(chunk.pdf,chunk.page) || chunk.pdf.pageCount !== spec.pageCount ||
        proof.length !== chunk.pdf.boxes.length || proof.some((rectangle,index) => rectangle.some((value,coordinate) =>
          Math.abs(value * (coordinate % 2 ? chunk.pdf.height : chunk.pdf.width) - chunk.pdf.boxes[index][coordinate]) > .001)))
      throw new Error(marker);
    seen.add(identity);
  }
  return corpus;
}

const store = localPublicIndex("bio-rule",validateBioRuleCorpus,[marker]);
export const bioRuleIndexFile = store.path;
export const writeBioRuleIndex = store.write;
export const inspectBioRuleIndex = store.inspect;

export async function readBioRuleSourceStatus() {
  try {
    return JSON.parse(await readFile(statusFile,"utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return;
    return {state:"unavailable"};
  }
}

export async function loadBioRuleSearch(filename = bioRuleIndexFile) {
  const {corpus,fingerprint,close,forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(row => [row.id,row]));
  return {close,async search(payload) {
    if (!payload || Object.keys(payload).some(key => key !== "question") || typeof payload.question !== "string" ||
        !payload.question.trim() || payload.question.length > 450) throw new Error("invalid_bio-rule_query");
    const scope = bioRuleQuery(payload.question);
    const summary = {fingerprint,checkedThrough:corpus.checkedThrough,asOf:scope?.cutoff.date ?? dayInKorea(),editions:[],passages:[]};
    if (!scope) return {...summary,state:"unsupported"};
    const {asOf} = summary;
    if (scope.cutoff.state === "invalid" || scope.cutoff.state === "ambiguous") return {...summary,state:"invalid_date"};
    if (scope.otherMarket) return {...summary,state:"other_market"};
    const current = await readBioRuleSourceStatus();
    if (current?.state === "unavailable" ||
        current?.state === "failed" && current.requestedThrough >= corpus.checkedThrough && asOf >= corpus.checkedThrough)
      return {...summary,state:"source_unverified"};
    const pending = current?.checkedThrough >= corpus.checkedThrough && Array.isArray(current.pending) ?
      [...corpus.pending,...current.pending] : corpus.pending;
    if (pending.some(row => row.publishedOn <= asOf)) return {...summary,state:"pending_new_edition"};
    if (asOf > corpus.checkedThrough) return {...summary,state:"outside_snapshot"};
    if (asOf < corpus.edition.publishedOn) return {...summary,state:"edition_unverified"};
    const codes = scope.codes.length ? scope.codes : ["scope"];
    const eligible = corpus.chunks.filter(item => codes.includes(item.topic));
    const rank = await forQuery(scope.cutoff.text,asOf);
    const methods = await rank(eligible.map(item => item.id));
    const {id,noticeUrl,publishedOn,effectiveOn,pdfUrl,sha256} = corpus.edition;
    const ranked = methods.hybrid.map(({id:rowId},index) => {
      const {id:passageId,title,text,draftChecklist,page,pdf} = byId.get(rowId);
      return {id:passageId,title,text,draftChecklist,page,pdf,documentId:id,sha256,rank:index+1,
        selected:true,url:pdfUrl+"#page="+page};
    });
    return {...summary,state:"evidence",editions:[{id,noticeUrl,publishedOn,effectiveOn,articles:[]}],
      passages:ranked};
  }};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error("Usage: node scripts/merger-rag/bio-rule-index.mjs .local/<verified-bio-corpus>.json");
  console.log(JSON.stringify(await writeBioRuleIndex(await localCorpusPath(process.argv[2]))));
}
