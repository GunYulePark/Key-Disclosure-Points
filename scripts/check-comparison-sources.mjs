import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {build} from "esbuild";

const path = process.argv[2];
if (!path) throw new Error("Usage: node scripts/check-comparison-sources.mjs .local/<run>/cases.json");
const raw = (await readFile(path, "utf8")).replace(/^\uFEFF/, "");
const cases = JSON.parse(raw);
if (!Array.isArray(cases) || !cases.length) throw new Error("Provide at least one comparison case");

const {outputFiles} = await build({
  entryPoints: [fileURLToPath(new URL("../src/disclosure-library.ts", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "esm",
});
const {chatQuery, searchDisclosureLibrary} = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64")
);
const codes = new Set();
const rows = cases.map(({id, question, sources}) => {
  if (typeof id !== "string" || !id || codes.has(id) || typeof question !== "string" ||
      !Array.isArray(sources) || !sources.length) throw new Error("Invalid comparison case");
  codes.add(id);
  const {cutoff} = chatQuery(question, "all");
  if (cutoff.state !== "dated") throw new Error(id + ": provide a single judgment date");
  const declared = new Set();
  for (const entry of sources) {
    if (typeof entry.text !== "string" || !entry.text.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(entry.published) ||
        entry.published > cutoff.date || !Array.isArray(entry.urls) || !entry.urls.length ||
        !entry.urls.every(url => typeof url === "string" && url.startsWith("https://"))) {
      throw new Error(id + ": validate the source excerpt, publication date and URLs");
    }
    for (const url of entry.urls) declared.add(url);
  }
  const results = searchDisclosureLibrary(question);
  const referenced = new Set(results.flatMap(entry => entry.links.map(link => link.url)));
  return {id, cutoff: cutoff.date, resultIds: results.map(entry => entry.id),
    packetUrlCount: declared.size, referencedUrlCount: referenced.size,
    outsidePacket: [...referenced].filter(url => !declared.has(url)),
    packetOnly: [...declared].filter(url => !referenced.has(url))};
});
console.log(JSON.stringify({
  packetSha256: createHash("sha256").update(raw).digest("hex"), rows,
}, null, 2));
if (rows.some(row => !row.resultIds.length || row.outsidePacket.length)) process.exitCode = 1;
