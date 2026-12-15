import {createHash,randomUUID} from "node:crypto";
import {mkdir,readFile,rename,rm,writeFile} from "node:fs/promises";
import init,{HwpDocument} from "@rhwp/core";
import spec from "../../research/fss-bio-hwp-search-sources.json" with {type:"json"};

const base = new URL("../../.local/fss-bio-rule-search/",import.meta.url);
const reference = new URL("../../.local/rule-reference-coverage/",import.meta.url);
const digest = value => createHash("sha256").update(value).digest("hex");
const compact = value => value.replace(/\s/gu,"");
const idFor = region => digest(`${spec.sha256}:${region.id}:${region.page}`).slice(0,24);

async function publish(relative,content) {
  const filename = new URL(relative,base);
  const temp = new URL(".writing-"+randomUUID(),base);
  try {
    await writeFile(temp,content,{flag:"wx"});
    await rename(temp,filename);
  } finally {
    await rm(temp,{force:true});
  }
}

function excerpt(region,runs) {
  const [left,top,right,bottom] = region.box;
  const rows = new Map();
  for (const run of runs) {
    const center = run.x + run.w / 2;
    if (center < left || center > right || run.y < top || run.y + run.h > bottom || !run.text.trim()) continue;
    const row = rows.get(run.y) ?? [];
    row.push(run);
    rows.set(run.y,row);
  }
  return [...rows.entries()].sort(([a],[b])=>a-b).map(([,line])=>{
    const placed = line.sort((a,b)=>a.x-b.x);
    return placed.map((run,index)=>{
      const previous = placed[index-1];
      return (previous && run.x - previous.x - previous.w > 3 ? " " : "") + run.text;
    }).join("").trim();
  }).join("\n");
}

function validateTable(region,runs) {
  const [top,bottom] = region.headerBand;
  const columns = region.columnEdges;
  const expected = region.headers[0];
  if (columns.length !== expected.length + 1 || expected.some((label,index)=>
    compact(excerpt({box:[columns[index],top,columns[index+1],bottom]},runs)) !== compact(label)))
    throw new Error(`fss_bio_table_header_unverified: ${region.id}`);
}

const source = JSON.parse(await readFile(new URL("status.json",reference),"utf8"));
const verification = source.sources?.["fss-bio"];
if (verification?.state !== "original_verified" || verification.sha256 !== spec.sha256 ||
    verification.publishedOn !== spec.publishedOn || verification.originalUrl !== spec.originalUrl)
  throw new Error("fss_bio_official_reference_unverified");
const bytes = await readFile(new URL("official/fss-bio-449.hwp",reference));
if (digest(bytes) !== spec.sha256) throw new Error("fss_bio_original_digest_mismatch");
const wasmUrl = new URL("./node_modules/@rhwp/core/rhwp_bg.wasm",import.meta.url);
await init({module_or_path:await readFile(wasmUrl)});
await mkdir(base,{recursive:true});
const doc = new HwpDocument(bytes);
try {
  if (doc.pageCount() !== spec.pageCount) throw new Error("fss_bio_page_count_changed");
  const pages = new Map();
  for (const page of new Set(spec.regions.map(row=>row.page))) {
    const {runs} = JSON.parse(doc.getPageTextLayout(page-1));
    const dimensions = JSON.parse(doc.getPageInfo(page-1));
    // The HWP footer field identifies the printed page independently of the render array index.
    const footer = runs.filter(row=>row.y >= dimensions.footerArea.y && row.text.trim()).map(row=>row.text).join("");
    if (dimensions.pageNumber !== page || compact(footer) !== "-"+page+"-") throw new Error(`fss_bio_printed_page_mismatch: ${page}`);
    const svg = doc.renderPageSvg(page-1).trimEnd();
    if (!svg.endsWith("</svg>")) throw new Error(`fss_bio_page_svg_invalid: ${page}`);
    pages.set(page,{runs,dimensions,svg});
  }
  const chunks = spec.regions.map(region=>{
    const {runs,dimensions,svg} = pages.get(region.page);
    const [, ,right,bottom] = region.box;
    const text = excerpt(region,runs);
    const normalized = compact(text);
    if (right > dimensions.width || bottom > dimensions.height || !text || text.length > 2600 ||
        region.anchors.some(anchor=>!normalized.includes(compact(anchor))) ||
        region.textSha256 && digest(text) !== region.textSha256)
      throw new Error(`fss_bio_source_region_unverified: ${region.id}`);
    if (region.headers) validateTable(region,runs);
    const table = region.headers ? {kind:"source-table",tableHeaders:region.headers,tableUnit:region.unit} : {};
    return {id:idFor(region),region:region.id,topic:region.topic,documentId:spec.id,publishedOn:spec.publishedOn,
      sourceUrl:spec.originalUrl,sha256:spec.sha256,title:region.title,text,page:region.page,
      pageWidth:dimensions.width,pageHeight:dimensions.height,box:region.box,previewSha256:digest(svg),...table};
  });
  for (const [page,{svg}] of pages) await publish(`page-${page}.svg`,svg);
  await publish("corpus.json",JSON.stringify({schemaVersion:1,kind:"fss-bio-reviewed-hwp",checkedThrough:source.checkedThrough,chunks}));
  console.log(`Verified ${chunks.length} HWP excerpts in ${pages.size} printed pages`);
} finally {
  doc.free();
}
