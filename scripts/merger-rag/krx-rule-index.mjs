import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import spec from "../../research/krx-disclosure-rule-sources.json" with {type:"json"};
import {krxRuleQuery} from "../../src/krx-rule-query.mjs";
import {candidateLimit} from "./disclosure-hybrid.mjs";
import {dayInKorea} from "./form-rule-index.mjs";
import {localCorpusPath,localPublicIndex} from "./local-public-index.mjs";

const invalid = "invalid_krx_disclosure_corpus";
const official = "https://rule.krx.co.kr/out/index.do";
const base = new URL("../../.local/krx-rule-search/",import.meta.url);
const expected = new Map(spec.editions.map(edition=>[edition.id,edition]));
const familyOf = edition => expected.get(edition.id)?.familyId ?? edition.id;
const iso = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
const sha256 = value => createHash("sha256").update(value).digest("hex");
const origin = /^\/html\/body(?:\/div(?:\[\d+\])?)+$/u;
const code = /^\d+(?:의\d+)?$/u;
const archive = edition => "api/krx-rule-original/" + edition.id;
const localArticle = (editionId,article) => "api/krx-rule-text/" + editionId + "/" + encodeURIComponent(article);

export function validateKrxRuleCorpus(corpus) {
  if (corpus?.schemaVersion!==1 || corpus.kind!=="krx-disclosure-rules" || !iso(corpus.checkedThrough) ||
      !Array.isArray(corpus.editions) || corpus.editions.length!==expected.size || !Array.isArray(corpus.pending) ||
      corpus.pending.length || !Array.isArray(corpus.chunks) || corpus.chunks.length>1200) throw new Error(invalid);
  const ids = new Set();
  for (const row of corpus.chunks) {
    if (!/^[a-f0-9]{24}$/u.test(row?.id) || ids.has(row.id) || !expected.has(row.documentId) || !code.test(row.article))
      throw new Error(invalid);
    ids.add(row.id);
  }
  const editions = new Map();
  const groups = Map.groupBy(corpus.chunks,row=>row.documentId+":"+row.article);
  for (const edition of corpus.editions) {
    const trusted = expected.get(edition?.id);
    if (!trusted || editions.has(edition.id) || !edition.articles || !Object.keys(edition.articles).length ||
        ["book","title","number","publishedOn","effectiveOn","sha256"].some(key=>edition[key]!==trusted[key]) ||
        edition.publishedOn>corpus.checkedThrough || Object.keys(edition.articles).length!==Object.keys(trusted.articles).length)
      throw new Error(invalid);
    editions.set(edition.id,edition);
    for (const [article,location] of Object.entries(edition.articles)) {
      const proof = trusted.articles[article];
      const rows = groups.get(edition.id+":"+article);
      if (!proof || location.digest!==proof.digest || location.anchor!==proof.anchor || !origin.test(location.xpath) ||
          typeof location.title!=="string" || !location.title.startsWith("제") || location.title.length>160 || !rows?.length ||
          rows.some((row,i)=>row.line!==i+1 || row.xpath!==location.xpath || row.sha256!==edition.sha256 ||
            row.publishedOn!==edition.publishedOn || row.effectiveOn!==edition.effectiveOn ||
            row.title!==edition.title+" · "+location.title || typeof row.text!=="string" || !row.text || row.text.length>1200 ||
            !(row.paragraph===null || Number.isSafeInteger(row.paragraph) && row.paragraph>0) ||
            [row.item,row.section].some(value=>value!==null && !code.test(value)) ||
            !(row.subitem===null || /^[가-하]$/u.test(row.subitem))) ||
          sha256(rows.map(row=>row.text).join("\n"))!==location.digest) throw new Error(invalid);
      groups.delete(edition.id+":"+article);
    }
  }
  if (groups.size) throw new Error(invalid);
  return corpus;
}

const store = localPublicIndex("krx-rule",validateKrxRuleCorpus,[invalid]);
export const krxRuleIndexFile = store.path;
export const inspectKrxRuleIndex = store.inspect;

export async function readKrxRuleSourceStatus() {
  try {
    const value = JSON.parse(await readFile(new URL("source-status.json",base),"utf8"));
    if (value?.state==="verified" && iso(value.checkedThrough) && Array.isArray(value.pending) ||
        value?.state==="failed" && iso(value.requestedThrough)) return value;
  } catch (error) {
    if (error.code==="ENOENT") return;
  }
  return {state:"unavailable"};
}

function scopeMatch(row,target) {
  if (row.article!==target.article || target.paragraph && Number(target.paragraph)!==row.paragraph ||
      target.item && target.item!==row.item || target.subitem && target.subitem!==row.subitem ||
      target.section && target.section!==row.section) return false;
  return !target.item || Boolean(target.paragraph) || row.paragraph===null;
}

export async function loadKrxRuleSearch(filename=krxRuleIndexFile) {
  const {corpus,fingerprint,close,forQuery} = await store.open(filename);
  const byId = new Map(corpus.chunks.map(row=>[row.id,row]));
  return {close,async search(payload) {
    if (!payload || Object.keys(payload).some(key=>key!=="question") || typeof payload.question!=="string" ||
        !payload.question.trim() || payload.question.length>450) throw new Error("invalid_krx-rule_query");
    const query = krxRuleQuery(payload.question);
    const asOf = query?.cutoff.date ?? dayInKorea();
    const summary = {asOf,checkedThrough:corpus.checkedThrough,fingerprint,passages:[],editions:[],missing:[]};
    if (!query) return {...summary,state:"unsupported"};
    if (query.cutoff.state==="invalid" || query.cutoff.state==="ambiguous") return {...summary,state:"invalid_date"};
    if (query.otherMarket) return {...summary,state:"other_market"};
    const current = await readKrxRuleSourceStatus();
    if (current?.state==="unavailable" || current?.state==="failed" && current.requestedThrough>=corpus.checkedThrough && asOf>=corpus.checkedThrough)
      return {...summary,state:"source_unverified"};
    const requested = Map.groupBy(query.requested,row=>row.edition);
    if (current?.checkedThrough>=corpus.checkedThrough && current.pending.some(row=>requested.has(row.id) && row.effectiveOn<=asOf))
      return {...summary,state:"pending_new_edition"};
    if (asOf>corpus.checkedThrough) return {...summary,state:"outside_snapshot"};
    if (!query.requested.length || query.requested.length>5) return {...summary,state:"article_unverified"};
    const editions = Map.groupBy(corpus.editions.filter(row=>requested.has(familyOf(row)) && row.effectiveOn<=asOf),familyOf);
    if (editions.size!==requested.size || query.compare) return {...summary,state:"edition_unverified"};
    const rank = await forQuery(query.cutoff.text,asOf);
    const missing = [];
    const first = [];
    const results = [];
    const entries = [];
    for (const [family,targets] of requested) {
      const edition = editions.get(family).sort((a,b)=>a.effectiveOn.localeCompare(b.effectiveOn)).at(-1);
      const {id} = edition;
      const articles = new Map();
      for (const target of targets) {
        const matches = corpus.chunks.filter(row=>row.documentId===id && scopeMatch(row,target));
        if (!matches.length) {
          const {edition:editionId,...location} = target;
          missing.push({editionId,...location});
          continue;
        }
        first.push(matches[0].id);
        results.push(...(await rank(matches.map(row=>row.id))).hybrid);
        articles.set(target.article,{code:target.article,title:edition.articles[target.article].title,
          url:localArticle(id,target.article)});
      }
      entries.push({id,number:edition.number,title:edition.title,publishedOn:edition.publishedOn,
        effectiveOn:edition.effectiveOn,noticeUrl:official,originalUrl:archive(edition),articles:[...articles.values()]});
    }
    const ranked = results.sort((a,b)=>b.score-a.score || a.id.localeCompare(b.id));
    const ordered = [...new Set([...first,...ranked.map(row=>row.id)])].slice(0,candidateLimit);
    return {...summary,state:ordered.length ? "evidence" : "article_unverified",editions:entries,missing,
      passages:ordered.map((id,index)=>{
        const row = byId.get(id);
        return {...row,rank:index+1,selected:index<6,url:localArticle(row.documentId,row.article)+"#line-"+row.line};
      })};
  }};
}

export async function krxRuleOriginal(id) {
  const edition = expected.get(id);
  if (!edition) return;
  const body = await readFile(new URL("official/"+edition.book+".hwp",base));
  if (sha256(body)!==edition.sha256) return;
  return {body,book:edition.book};
}

const escape = text => text.replace(/[&<>"']/gu,value=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[value]);

export async function krxRuleArticle(id,article) {
  if (!expected.get(id)?.articles[article]) return;
  const {corpus} = await store.inspect();
  const edition = corpus.editions.find(row=>row.id===id);
  const section = edition?.articles[article];
  if (!section) return;
  const lines = corpus.chunks.filter(row=>row.documentId===id && row.article===article);
  const title = escape(edition.title+" · "+section.title);
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title}</title><style>
  body{max-width:52rem;margin:2rem auto;padding:0 1rem;font:1rem/1.7 system-ui,sans-serif;color:#213242}
  h1{font-size:1.45rem}a{color:#126a70}li{margin:.4rem 0;padding:.3rem .5rem;scroll-margin-top:1rem}
  li:target{background:#fff1b8;outline:2px solid #c98b36}code{overflow-wrap:anywhere}
  </style><main><h1>${title}</h1><p>${edition.effectiveOn} 시행 · 제${edition.number}호 · HTML 조문 발췌</p>
  <p><a href="../../krx-rule-original/${id}">검증한 공식 HWP 내려받기</a> ·
  <a href="${official}" target="_blank" rel="noreferrer">KRX 법무포털 열기</a></p>
  <p>포털 조문 ID <code>${escape(section.anchor)}</code> · 원본 HWP SHA-256 <code>${edition.sha256}</code></p>
  <ol>${lines.map(row=>`<li id="line-${row.line}">${escape(row.text)}</li>`).join("")}</ol></main></html>`;
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if (process.argv.length!==3) throw new Error("Usage: node scripts/merger-rag/krx-rule-index.mjs .local/<krx-corpus>.json");
  console.log(JSON.stringify(await store.write(await localCorpusPath(process.argv[2]))));
}
