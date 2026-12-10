import assert from 'node:assert/strict';
import test from 'node:test';
import {applyFilingLink, capFilingVersions, filingVersion} from '../scripts/merger-rag/disclosure-candidates.mjs';

const ranked = (...ids) => ids.map((id, index) => ({id, score: 1 / (index + 1)}));
const ids = ranking => ranking.map(({id}) => id);

test('DART sections share their filing receipt, while corrected receipts stay distinct', () => {
  const section = (number, element) => ({source: `section-${element}`, sha256: 'independent',
    url: `https://dart.fss.or.kr/report/viewer.do?rcpNo=${number}&eleId=${element}`});
  assert.equal(filingVersion(section('20260101000001', 1)), filingVersion(section('20260101000001', 2)));
  assert.notEqual(filingVersion(section('20260101000001', 1)), filingVersion(section('20260102000001', 1)));
});

test('version caps only change order and backfill when there are too few distinct filings', () => {
  const ranking = ranked('a1', 'a2', 'a3', 'a4', 'a5', 'b1', 'c1');
  const versions = new Map(ids(ranking).map(id => [id, id[0]]));
  assert.deepEqual(ids(capFilingVersions(ranking, versions, 2)), ['a1', 'a2', 'a3', 'b1', 'c1', 'a4', 'a5']);
  const extended = ranked(...ids(ranking), 'd1');
  versions.set('d1', 'd');
  const cap2 = capFilingVersions(extended, versions, 2);
  assert.deepEqual(ids(cap2), ['a1', 'a2', 'b1', 'c1', 'd1', 'a3', 'a4', 'a5']);
  assert.deepEqual(ids(capFilingVersions(extended, versions, 3)), ['a1', 'a2', 'a3', 'b1', 'c1', 'a4', 'a5', 'd1']);
  assert.deepEqual(cap2.toSorted((a, b) => b.score - a.score), extended);
});

test('meeting-date questions prefer the labelled date row of the linked filing', () => {
  const ranking = ranked('d1', 'm1', 'd2', 'm2', 'other', 'm3');
  const versions = new Map(ids(ranking).map(id => [id, id[0]]));
  const chunks = new Map(ids(ranking).map(id => [id, {source: id, publishedOn: '2026-03-26',
    text: id === 'm3' ? '5. 주주총회일자 | 2026-03-26' : '가. 배당 확정 금액'}]));
  const link = {from: 'd', to: 'm', kind: 'dividend_meeting'};
  const query = {text: '정기주총에서 배당을 언제 확정했나요?', asOf: '2026-03-26', forbiddenSources: []};
  const promoted = applyFilingLink(ranking, query, [link], chunks, versions);
  assert.deepEqual(ids(promoted.ranking), ['d1', 'm1', 'd2', 'm2', 'm3', 'other']);
  assert.deepEqual(promoted.promotion, {link, chunkId: 'm3', fromRank: 6, toRank: 5});
  assert.equal(applyFilingLink(ranking, {...query, text: '배당을 얼마로 확정했나요?'}, [link], chunks, versions).ranking, ranking);
});

test('attachment promotion respects cutoff, excluded sources, and the leading filing', () => {
  const ranking = ranked('a1', 'b1', 'a2', 'b2', 'b3', 'c1');
  const versions = new Map(ids(ranking).map(id => [id, id[0]]));
  const chunks = new Map(ids(ranking).map(id => [id, {source: id, publishedOn: id === 'c1' ? '2026-12-09' : '2026-12-08', text: ''}]));
  const query = {text: '합병 다음 날 교체한 첨부는 무엇인가요?', asOf: '2026-12-09', forbiddenSources: []};
  const link = {from: 'a', to: 'c', kind: 'merger_attachment'};
  assert.deepEqual(ids(applyFilingLink(ranking, query, [link], chunks, versions).ranking), ['a1', 'b1', 'a2', 'b2', 'c1', 'b3']);
  assert.equal(applyFilingLink(ranking, {...query, asOf: '2026-12-08'}, [link], chunks, versions).ranking, ranking);
  assert.equal(applyFilingLink(ranking, {...query, forbiddenSources: ['c1']}, [link], chunks, versions).ranking, ranking);
  assert.equal(applyFilingLink(ranking, query, [{...link, from: 'b'}], chunks, versions).ranking, ranking);
});
