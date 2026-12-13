import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const receiptNumber = /^\d{14}$/u;
const day = /^\d{4}-\d{2}-\d{2}$/u;
const sha256 = /^[0-9a-f]{64}$/u;
const dartViewer = "https://dart.fss.or.kr";
const kind = "https://kind.krx.co.kr";
const revisionMemo = "## 이 근거의 검토 기록";
const caseMemo = "## 저장한 검토 메모";
const memoFence = /^~{3,}$/u;

function reportParts(bytes) {
  let text;
  try {
    text = new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  } catch {
    throw new Error("review_report_invalid_utf8");
  }
  const lines = text.replace(/\r\n/gu,"\n").split("\n");
  const publicLines = [];
  const memos = [];
  let section;
  let fence;
  let body = [];
  for (const line of lines) {
    if (fence) {
      if (line === fence) {
        const memo = body.join("\n");
        if (!memo.trim()) throw new Error("review_report_empty_memo");
        memos.push(memo);
        fence = undefined;
        body = [];
      } else body.push(line);
      continue;
    }
    if (section === caseMemo && memos.length && line.trim()) throw new Error("review_report_unexpected_case_memo_tail");
    if (line.startsWith("## ")) section = line;
    if (memoFence.test(line)) {
      if (section !== revisionMemo && section !== caseMemo) throw new Error("review_report_unexpected_memo");
      fence = line;
    } else if (section !== caseMemo) publicLines.push(line);
    else if (line !== caseMemo && line.trim()) throw new Error("review_report_unframed_case_memo");
  }
  if (fence || section === caseMemo && !memos.length) throw new Error("review_report_incomplete_memo");
  return {publicLines, content:publicLines.join("\n").replace(/\n{3,}/gu,"\n\n").trimEnd(), memos};
}

function rowReceipt(url) {
  if (url.username || url.password || !url.hash.includes(":~:text=")) return;
  if (url.origin === dartViewer && url.pathname === "/report/viewer.do") {
    const [receipt, ...other] = url.searchParams.getAll("rcpNo");
    if (!other.length && receiptNumber.test(receipt)) return receipt;
  }
  if (url.origin === kind && !url.search) {
    const path = /^\/external\/(\d{4})\/(\d{2})\/(\d{2})\/(\d{6})\/\d{14}\/\d{5}\.htm$/u.exec(url.pathname);
    if (path) return path.slice(1).join("");
  }
}

function locationsFor(lines, receipt) {
  return lines.flatMap((line,index) => {
    const match = /\]\(<(https:[^<>]+)>\)\s*$/u.exec(line);
    if (!match || rowReceipt(new URL(match[1])) !== receipt) return [];
    const following = lines[index + 1];
    const detail = following?.startsWith("  - 발췌 · ") ? lines[index + 2] : following;
    const xpathText = detail?.replace(/\\([\[\]])/gu,"$1") ?? "";
    const location = /^ {2}- 위치 · `?(\/html\/body(?:\/[a-z0-9-]+(?:\[\d+\])?)+)`?$/iu.exec(xpathText)?.[1];
    return location ? [match[1] + "\n" + location] : [];
  });
}

export function checkReviewReportFiles(defaultBytes, memoBytes, {receipt, asOf, expectedMemoSha256}) {
  if (!receiptNumber.test(receipt) || !day.test(asOf) || !Number.isFinite(Date.parse(asOf)) ||
      new Date(asOf).toISOString().slice(0,10) !== asOf ||
      expectedMemoSha256 !== undefined && !sha256.test(expectedMemoSha256)) {
    throw new Error("review_report_expected_scope_invalid");
  }
  const plain = reportParts(defaultBytes);
  const included = reportParts(memoBytes);
  for (const variant of [plain,included]) {
    const [heading] = variant.publicLines;
    const header = variant.publicLines.find(line => line.startsWith("- 정정 접수 · "));
    const dates = variant.publicLines.filter(line => line.startsWith("- 조회 기준일 · "));
    const matches = header ? header.startsWith(`- 정정 접수 · ${receipt} (`) :
      heading?.startsWith("# ") && heading.includes(` · ${receipt} · `);
    if (!matches || dates.length !== 1 || dates[0] !== `- 조회 기준일 · ${asOf}`) {
      throw new Error("review_report_scope_mismatch");
    }
  }
  if (plain.memos.length || !included.memos.length) throw new Error("review_report_memo_scope_mismatch");
  if (plain.content !== included.content) throw new Error("review_report_public_content_changed");
  if (expectedMemoSha256 && !included.memos.some(memo => createHash("sha256").update(memo).digest("hex") === expectedMemoSha256)) {
    throw new Error("review_report_expected_memo_missing");
  }
  const rows = new Set(locationsFor(plain.publicLines,receipt));
  if (!rows.size) throw new Error("review_report_exact_original_location_missing");
  return {receipt,asOf,exactOriginalLocations:rows.size,memoBlocks:included.memos.length,
    defaultBytes:defaultBytes.byteLength,memoBytes:memoBytes.byteLength};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [receipt,asOf,defaultFile,memoFile,expectedMemoSha256,...extra] = process.argv.slice(2);
  if (!defaultFile || !memoFile || extra.length) {
    console.error("Usage: node scripts/check-review-report-files.mjs <receipt> <YYYY-MM-DD> <default.md> <with-memo.md> [expected-memo-sha256]");
    process.exitCode = 1;
  } else {
    try {
      const files = await Promise.all([readFile(defaultFile),readFile(memoFile)]);
      console.log(JSON.stringify(checkReviewReportFiles(...files,{receipt,asOf,expectedMemoSha256})));
    } catch (error) {
      console.error(error.code ?? error.message);
      process.exitCode = 1;
    }
  }
}
