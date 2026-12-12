import assert from "node:assert/strict";
import {createRequire} from "node:module";
import test from "node:test";
import {build} from "esbuild";

const {outputFiles} = await build({
  stdin: {contents: `
    import {createElement} from 'react';
    import {renderToStaticMarkup} from 'react-dom/server';
    import {KindCandidateList, parseKindCandidates} from './src/KindReviewCandidates';
    export {parseKindCandidates};
    export const render = (list, location) => renderToStaticMarkup(createElement(KindCandidateList, {list, location}));
  `, resolveDir: process.cwd()},
  bundle: true, write: false, platform: "node", format: "cjs", packages: "external",
});
const compiled = {exports: {}};
new Function("module", "exports", "require", outputFiles[0].text)(compiled, compiled.exports, createRequire(import.meta.url));
const {parseKindCandidates, render} = compiled.exports;

const successful = {
  schemaVersion: 1, kind: "kind-review-candidates", start: "2026-12-11", through: "2026-12-12",
  checkedAt: "2026-12-12T06:41:06+09:00", stats: [{company: "ckd"}, {company: "hold"}, {company: "kb"}], failures: [],
  candidates: [{company: "ckd", kindReceipt: "20261211000885", publishedOn: "2026-12-11", publishedAt: "16:25", title: "주주명부폐쇄기간 또는 기준일 설정"}],
};
const refreshFailure = {start: "2026-12-06", through: "2026-12-12", checkedAt: "2026-12-12T09:23:50+09:00", companies: ["ckd"]};

test("a scoped KIND outage retains the audited rows and marks their separate refresh attempt", () => {
  const list = parseKindCandidates({...successful, refreshFailure});
  const ckd = render(list, {company: "ckd"});
  assert.match(ckd, /공시 후보 \(1\) · 조회 실패/);
  assert.match(ckd, /20261211000885/);
  assert.match(ckd, /2026-12-12T06:41:06\+09:00/);
  assert.match(ckd, /2026-12-12T09:23:50\+09:00/);
  assert.match(ckd, /마지막으로 확인한 목록을 표시합니다/);
  const holdings = render(list, {company: "hold"});
  assert.match(holdings, /확인한 범위에서 찾은 검토 후보가 없습니다/);
  assert.doesNotMatch(holdings, /조회 실패|20261211000885/);
  assert.doesNotMatch(render(list, {company: "ckd", asOf: "2026-12-11"}), /조회 실패|09:23:50/);
  assert.doesNotMatch(render(parseKindCandidates(successful), {company: "ckd"}), /조회 실패/);
  assert.throws(() => parseKindCandidates({...successful, refreshFailure: {...refreshFailure, through: "2026-12-10"}}),
    /invalid_kind_refresh_failure_scope/);
});

test("a failed first scan and an unchecked company cannot be displayed as zero confirmed rows", () => {
  const empty = render(parseKindCandidates({...successful, stats: [], candidates: [], failures: [{company: "ckd"}]}), {company: "ckd"});
  assert.match(empty, /조회 실패/);
  assert.match(empty, /후보 건수는 미확인/);
  assert.doesNotMatch(empty, /공시 후보 \(0\)|확인한 목록|검토 후보가 없습니다/);
  const scoped = render(parseKindCandidates({...successful, stats: [{company: "ckd"}]}), {company: "kb"});
  assert.match(scoped, /조회 범위 확인/);
  assert.match(scoped, /후보 건수는 미확인/);
  assert.doesNotMatch(scoped, /공시 후보 \(0\)|조회 실패/);
});
