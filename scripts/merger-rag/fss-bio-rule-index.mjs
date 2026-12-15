import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import spec from "../../research/fss-bio-hwp-search-sources.json" with {type:"json"};
import {fssBioBestPracticeQuery} from "../../src/form-rule-query.mjs";
import {localCorpusPath,localPublicIndex} from "./local-public-index.mjs";
import {dayInKorea} from "./form-rule-index.mjs";

const sha = text=>createHash("sha256").update(text).digest("hex");
const digest = value=>typeof value === "string" && /^[0-9a-f]{64}$/u.test(value);
const validDate = value=>typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value);
const problem = "invalid_fss_bio_rule_corpus";
const statusPath = new URL("../../.local/rule-reference-coverage/status.json",import.meta.url);
const previewRoot = new URL("../../.local/fss-bio-rule-search/",import.meta.url);
const regions = new Map(spec.regions.map(row=>[sha(`${spec.sha256}:${row.id}:${row.page}`).slice(0,24),row]));

export async function readFssBioReference() {
  return JSON.parse(await readFile(statusPath,"utf8"));
}

function validateCorpus(corpus) {
  if (corpus?.schemaVersion !== 1 || corpus.kind !== "fss-bio-reviewed-hwp" || !validDate(corpus.checkedThrough) ||
      corpus.checkedThrough < spec.publishedOn || !Array.isArray(corpus.chunks) || corpus.chunks.length !== regions.size)
    throw new Error(problem);
  const ids = new Set();
  for (const chunk of corpus.chunks) {
    const region = regions.get(chunk?.id);
    if (!region || ids.has(chunk.id) || chunk.documentId !== spec.id || chunk.region !== region.id || chunk.topic !== region.topic ||
        chunk.page !== region.page || chunk.publishedOn !== spec.publishedOn || chunk.sourceUrl !== spec.originalUrl || chunk.sha256 !== spec.sha256 ||
        chunk.title !== region.title || typeof chunk.text !== "string" || sha(chunk.text) !== region.textSha256 ||
        chunk.pageWidth !== 793.7 || chunk.pageHeight !== 1122.5 || JSON.stringify(chunk.box) !== JSON.stringify(region.box) ||
        chunk.kind !== (region.headers ? "source-table" : undefined) || chunk.tableUnit !== region.unit ||
        JSON.stringify(chunk.tableHeaders) !== JSON.stringify(region.headers) || !digest(chunk.previewSha256)) throw new Error(problem);
    ids.add(chunk.id);
  }
  return corpus;
}

const store = localPublicIndex("fss-bio-rule",validateCorpus,[problem]);
export const fssBioRuleIndexFile = store.path;
export const inspectFssBioRuleIndex = store.inspect;

export async function loadFssBioRuleSearch(filename = fssBioRuleIndexFile) {
  const {corpus,fingerprint,close,forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(row=>[row.id,row]));
  return {close,async search(payload) {
    if (!payload || Object.keys(payload).some(key=>key !== "question") || typeof payload.question !== "string" ||
        !payload.question.trim() || payload.question.length > 450) throw new Error("invalid_fss-bio-rule_query");
    const scope = fssBioBestPracticeQuery(payload.question);
    const summary = {asOf:scope?.cutoff.date ?? dayInKorea(),checkedThrough:corpus.checkedThrough,fingerprint,editions:[],passages:[]};
    if (!scope) return {...summary,state:"unsupported"};
    if (["ambiguous","invalid"].includes(scope.cutoff.state)) return {...summary,state:"invalid_date"};
    if (summary.asOf < spec.publishedOn) return {...summary,state:"edition_unverified"};
    const current = await readFssBioReference().catch(()=>undefined);
    const proof = current?.sources?.["fss-bio"];
    if (proof?.state === "pending" && proof.publishedOn <= summary.asOf) return {...summary,state:"pending_new_edition"};
    if (summary.asOf > corpus.checkedThrough) return {...summary,state:"outside_snapshot"};
    if (!proof || proof.state === "source_failed" && current.checkedThrough >= corpus.checkedThrough && summary.asOf >= corpus.checkedThrough)
      return {...summary,state:"source_unverified"};
    const selected = corpus.chunks.filter(row=>scope.codes.includes(row.topic));
    if (!selected.length) return {...summary,state:"article_unverified"};
    const ranking = await forQuery(scope.cutoff.text,summary.asOf);
    const {hybrid} = await ranking(selected.map(row=>row.id));
    const passages = hybrid.map(({id},index)=>{
      const {documentId,sha256,title,text,page,sourceUrl,kind,tableUnit,tableHeaders} = byId.get(id);
      return {id,documentId,sha256,title,text,page,url:sourceUrl,previewUrl:`api/fss-bio-proof/${id}`,kind,tableUnit,tableHeaders,rank:index+1,selected:true};
    });
    const {id,title,publishedOn,noticeUrl,originalUrl} = spec;
    return {...summary,state:"evidence",editions:[{id,title,publishedOn,noticeUrl,originalUrl,effectiveOn:null,articles:[]}],passages};
  }};
}

export async function fssBioProof(id) {
  if (!regions.has(id)) return;
  const {corpus} = await store.inspect();
  const row = corpus.chunks.find(chunk=>chunk.id === id);
  const svg = await readFile(new URL(`page-${row.page}.svg`,previewRoot),"utf8");
  if (sha(svg) !== row.previewSha256 || !svg.endsWith("</svg>")) return;
  const [x,y,right,bottom] = row.box;
  const overlay = `<rect x="${x}" y="${y}" width="${right-x}" height="${bottom-y}" fill="#ffdf48" opacity="0.20" stroke="#aa6000" stroke-width="2"/>`;
  return svg.slice(0,-6) + overlay + "</svg>";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error("Usage: node scripts/merger-rag/fss-bio-rule-index.mjs .local/<verified-hwp-corpus>.json");
  console.log(JSON.stringify(await store.write(await localCorpusPath(process.argv[2]))));
}
