import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {candidateLimit} from "./disclosure-hybrid.mjs";
import {localCorpusPath,localPublicIndex} from "./local-public-index.mjs";
import {formRuleQuery} from "../../src/form-rule-query.mjs";
import verified from "../../src/form-revision-audit.json" with {type:"json"};
import sourceSpecs from "../../research/form-revision-sources.json" with {type:"json"};

const invalid = "invalid_fss_form_corpus";
const isDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const digest = value => typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);
const shortId = value => typeof value === "string" && /^[a-f0-9]{24}$/u.test(value);
const noticeUrl = id => "https://dart.fss.or.kr/info/selectGuide.do?seqno=" + id.slice(8);
const validNotice = row => row && /^general-\d+$/u.test(row.id) && isDate(row.publishedOn) &&
  isDate(row.effectiveOn) && row.noticeUrl === noticeUrl(row.id);
export const dayInKorea = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const reviewedSnapshot = new URL("../../.local/form-revision-review/snapshot.json",import.meta.url);
const articleCode = /^\d+(?:-\d+)+$/u;
const textTargets = [
  [/미\s*교환|교환\s*청구.{0,12}(?:없|않)/u,/교환청구되지않/u],
  [/코너스톤/u,/코너스톤/u],
  [/공정\s*(?:한\s*)?가액/u,/공정한?가액/u],
  [/기술\s*(?:이전|도입)/u,/기술(?:이전|도입)/u],
  [/자기\s*거래/u,/자기거래/u],
  [/인수\s*자금.{0,8}(?:공개|공시|조달)/u,/인수자금조달방법|조달방법을공시할수없는/u],
];

function verifiedTable(chunk, edition) {
  const spec = sourceSpecs.versions.find(row => row.notice === edition.id);
  const relative = (sourceSpecs.relativeTables?.[chunk.article] ?? []).filter(table =>
    (table.from ?? "") <= edition.effectiveOn && edition.effectiveOn < (table.before ?? "9999-12-31"))
    .map(table => ({...table,page:edition.articles[chunk.article].page + table.offset}));
  const allowed = [...(spec?.tables?.[chunk.article] ?? []),...relative];
  return allowed.some(table => {
    const headers = table.headers?.map(row => row.filter(Boolean).join(" | ")).join(" / ");
    const label = "표 원문 · " + (table.label ?? table.marker) + (headers ? " · 열 제목 " + headers : "") +
      (table.unit !== undefined ? " · 단위 " + (table.unit || "원문 입력란") : "");
    return table.page === chunk.page && chunk.tableUnit === table.unit && chunk.tableLabel === table.label && chunk.text === label &&
      JSON.stringify(chunk.tableHeaders) === JSON.stringify(table.headers);
  });
}

function validLocation(location,text,page) {
  return location?.kind === "pdf" && location.page === page && Number.isSafeInteger(location.line) && location.line > 0 &&
    shortId(location.spanId) && Number.isSafeInteger(location.start) && location.start >= 0 &&
    Number.isSafeInteger(location.end) && location.end - location.start === Array.from(text).length;
}

export function validPdfLocation(value,page) {
  return value && Number.isSafeInteger(value.pageCount) && page <= value.pageCount && value.pageCount <= 700 &&
    Number.isFinite(value.width) && value.width > 0 && Number.isFinite(value.height) && value.height > 0 &&
    Array.isArray(value.boxes) && value.boxes.length <= 300 && value.boxes.every(box => Array.isArray(box) &&
      box.length === 4 && box.every(Number.isFinite) && box[0] >= 0 && box[1] >= 0 &&
      box[2] > box[0] && box[3] > box[1] && box[2] <= value.width + .5 && box[3] <= value.height + .5);
}

export function validateFormRuleCorpus(corpus) {
  if (corpus?.schemaVersion !== 1 || corpus.kind !== "fss-reviewed-clauses" || !isDate(corpus.checkedThrough) ||
      !Array.isArray(corpus.editions) || !Array.isArray(corpus.pending) || !Array.isArray(corpus.chunks) ||
      !corpus.editions.length || !corpus.chunks.length || corpus.chunks.length > 1200) throw new Error(invalid);
  const editions = new Map();
  for (const row of corpus.editions) {
    const source = verified.versions.find(item => item.id === row?.id);
    const spec = sourceSpecs.versions.find(item=>item.notice===row?.id);
    if (!validNotice(row) || !source || editions.has(row.id) || row.publishedOn > corpus.checkedThrough ||
        row.publishedOn !== source.publishedOn || row.effectiveOn !== source.effectiveOn ||
        row.pdfUrl !== source.files.text.url || row.sha256 !== source.files.text.sha256 ||
        !row.articles || sourceSpecs.sections.some(code=>!row.articles[code]) ||
        !Object.entries(row.articles).every(([code,article]) => {
          const official = source.sections[code];
          return official && article.page === official.page && article.endPage === official.endPage &&
            article.digest === official.textSha256 && (!article.introduced || official.change === "introduced");
        }) || (row.headings && (Object.keys(row.headings).length !== spec?.headingCount ||
          Object.entries(row.headings).some(([code,heading])=>!articleCode.test(code) || !Number.isSafeInteger(heading?.page) ||
            heading.page < 1 || heading.page > 700 || !Number.isSafeInteger(heading.line) || heading.line < 1 ||
            typeof heading.title !== "string" || !heading.title || heading.title.length > 140) ||
          Object.entries(row.articles).some(([code,article])=>row.headings[code]?.page!==article.page))))
      throw new Error(invalid);
    editions.set(row.id,row);
  }
  const ids = new Set();
  const coveredPages = new Set();
  for (const chunk of corpus.chunks) {
    const edition = editions.get(chunk?.documentId);
    const section = edition?.articles[chunk.article];
    if (!section || !shortId(chunk.id) || ids.has(chunk.id) || !digest(chunk.sha256) ||
        chunk.publishedOn !== edition.publishedOn || chunk.effectiveOn !== edition.effectiveOn ||
        chunk.sourceUrl !== edition.pdfUrl || chunk.sha256 !== edition.sha256 || chunk.sectionDigest !== section.digest ||
        !Number.isSafeInteger(chunk.page) || chunk.page < section.page || chunk.page > section.endPage || !validPdfLocation(chunk.pdf,chunk.page) ||
        typeof chunk.text !== "string" || !chunk.text.trim() || chunk.text.length > 1600 ||
        typeof chunk.title !== "string" || !chunk.title.includes("제" + chunk.article + "조") || chunk.title.length > 100 ||
        !Array.isArray(chunk.locations) || (chunk.kind === "pdf-table" ? chunk.locations.length !== 0 || chunk.pdf.boxes.length!==1 ||
          !verifiedTable(chunk,edition) :
          chunk.text.split("\n").length !== chunk.locations.length ||
          !chunk.text.split("\n").every((line,index) => validLocation(chunk.locations[index],line,chunk.page))))
      throw new Error(invalid);
    ids.add(chunk.id);
    coveredPages.add([edition.id,chunk.article,chunk.page].join(":"));
  }
  for (const edition of editions.values()) {
    for (const [code,{page,endPage}] of Object.entries(edition.articles)) {
      for (let n=page;n<=endPage;n++) {
        if (!coveredPages.has([edition.id,code,n].join(":"))) throw new Error(invalid);
      }
    }
  }
  if (corpus.pending.some(row => !validNotice({...row,noticeUrl:row?.url}) || row.publishedOn > corpus.checkedThrough || editions.has(row.id)))
    throw new Error(invalid);
  return corpus;
}

const store = localPublicIndex("form-rule",validateFormRuleCorpus,[invalid]);
export const formRuleIndexFile = store.path;
export const writeFormRuleIndex = store.write;
export const inspectFormRuleIndex = store.inspect;

export async function readFormRuleSourceStatus() {
  try {
    const current = JSON.parse(await readFile(reviewedSnapshot,"utf8"));
    if (isDate(current?.checkedThrough) && Array.isArray(current.pending)) return current;
  } catch (error) {
    if (error.code === "ENOENT") return;
  }
  return {status:"unavailable"};
}

export async function loadFormRuleSearch(filename = formRuleIndexFile) {
  const {corpus,fingerprint,close,forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(chunk => [chunk.id,chunk]));
  const calendar = [...corpus.editions].sort((a,b) => a.effectiveOn.localeCompare(b.effectiveOn));
  return {close,async search(payload) {
    if (!payload || Object.keys(payload).some(key => key !== "question") || typeof payload.question !== "string" ||
        !payload.question.trim() || payload.question.length > 450) throw new Error("invalid_form-rule_query");
    const scope = formRuleQuery(payload.question);
    const summary = {fingerprint,checkedThrough:corpus.checkedThrough,asOf:scope?.cutoff.date ?? dayInKorea(),editions:[],passages:[]};
    if (!scope) return {...summary,state:"unsupported"};
    const {cutoff,codes,editions,compare} = scope;
    if (cutoff.state === "invalid" || cutoff.state === "ambiguous" || editions.includes(null) || editions.length > 2)
      return {...summary,state:"invalid_date"};
    if (!codes.length || codes.length > 5) return {...summary,state:"article_unverified"};
    const {asOf} = summary;
    const visible = calendar.filter(row => row.publishedOn <= asOf && row.effectiveOn <= asOf);
    const newest = visible.at(-1);
    const current = await readFormRuleSourceStatus();
    const latestCheck = current?.checkedThrough >= corpus.checkedThrough ? current : undefined;
    const attemptedAfterIndex = latestCheck?.lastFailure?.requestedThrough >= corpus.checkedThrough;
    if (!editions.length && (current?.status === "unavailable" || attemptedAfterIndex && asOf >= corpus.checkedThrough))
      return {...summary,state:"source_unverified"};
    const pending = [...corpus.pending,...(latestCheck?.pending ?? [])];
    if (!editions.length && pending.some(row => validNotice({...row,noticeUrl:row?.url}) &&
      row.publishedOn <= asOf && row.effectiveOn <= asOf &&
      (!newest || row.effectiveOn >= newest.effectiveOn)))
      return {...summary,state:"pending_new_edition"};
    if (asOf > corpus.checkedThrough) return {...summary,state:"outside_snapshot"};
    const selected = editions.length ? visible.filter(row => editions.includes(row.effectiveOn))
      : visible.slice(compare ? -2 : -1);
    if (!selected.length || editions.length && selected.length !== editions.length ||
        compare && !editions.length && selected.length < 2) return {...summary,state:"edition_unverified"};
    const isIndexed = selected.some(edition=>codes.some(code=>edition.articles[code]));
    const rank = isIndexed ? await forQuery(cutoff.text,asOf) : undefined;
    const requiredTerms = textTargets.filter(([question]) => question.test(cutoff.text)).map(([,source]) => source);
    const results = [];
    const tablesAsked = /표|열\s*제목|행\s*제목|단위/u.test(cutoff.text);
    for (const edition of selected) {
      if (!rank) break;
      const candidates = corpus.chunks.filter(chunk => chunk.documentId === edition.id && codes.includes(chunk.article));
      const methods = await rank(candidates.map(row => row.id));
      const addressed = methods.hybrid.filter(({id}) => tablesAsked && byId.get(id).kind === "pdf-table" ||
        requiredTerms.some(term => term.test(byId.get(id).text.replace(/\s/gu,""))));
      results.push({ranking:methods.hybrid,addressed,firstPages:codes.map(code => candidates.find(chunk => chunk.article === code &&
        chunk.page === edition.articles[code]?.page)?.id).filter(Boolean)});
    }
    // Keep each requested article and edition visible before adding semantic results.
    const best = [...new Set(results.flatMap(result => result.firstPages))];
    const semantic = results.flatMap(result => result.ranking).sort((a,b) => b.score - a.score || a.id.localeCompare(b.id));
    const targeted = results.flatMap(result => result.addressed);
    const ranking = [...targeted,...semantic.filter(item => !targeted.some(row => row.id === item.id))];
    const extra = ranking.filter(row => !best.includes(row.id)).slice(0,Math.max(0,6-best.length)).map(row => row.id);
    const chosen = new Set([...best,...extra]);
    const ordered = [...chosen,...ranking.map(row => row.id).filter(id => !chosen.has(id))].slice(0,candidateLimit);
    const passages = ordered.map((id,index) => {
      const {title,text,article,page,documentId,sourceUrl,sha256,sectionDigest,locations,pdf,kind,tableUnit,tableHeaders,tableLabel} = byId.get(id);
      return {id,rank:index+1,selected:chosen.has(id),title,text,article,page,documentId,sha256,sectionDigest,locations,pdf,kind,tableUnit,tableHeaders,tableLabel,url:sourceUrl + "#page=" + page};
    });
    const missing = [];
    const entries = selected.map(edition => {
      const {id,noticeUrl,pdfUrl,publishedOn,effectiveOn,articles} = edition;
      const prior = visible[visible.indexOf(edition)-1];
      return {id,noticeUrl,publishedOn,effectiveOn,articles:codes.flatMap(code => {
        const target = articles[code];
        const heading = edition.headings?.[code];
        if (!target) {
          if (heading) return [{code,title:heading.title,page:heading.page,endPage:heading.page,state:"heading",url:pdfUrl+"#page="+heading.page}];
          missing.push({editionId:edition.id,article:code});
          return [];
        }
        const previous = prior?.articles[code];
        return [{code,...target,url:pdfUrl+"#page="+target.page,
          change:target.introduced ? "introduced" : previous ? previous.digest === target.digest ? "same" : "revised" : undefined}];
      })};
    });
    return {...summary,state:passages.length ? "evidence" : entries.some(row=>row.articles.length) ? "headings_only" : "article_unverified",
      editions:entries,passages,missing};
  }};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error("Usage: node scripts/merger-rag/form-rule-index.mjs .local/<reviewed-form-corpus>.json");
  console.log(JSON.stringify(await writeFormRuleIndex(await localCorpusPath(process.argv[2]))));
}
