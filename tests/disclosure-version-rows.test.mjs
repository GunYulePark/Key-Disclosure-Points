import assert from 'node:assert/strict';
import test from 'node:test';
import {indexDisclosureRows} from '../scripts/merger-rag/disclosure-rows.mjs';
import {indexDisclosureVersionRows, rerankDisclosureVersions} from '../scripts/merger-rag/disclosure-version-rows.mjs';

function chunk(id, title, version, ...rows) {
  return {id, title, version, publishedOn: `${version.slice(0, 4)}-${version.slice(4, 6)}-${version.slice(6, 8)}`,
    text: rows.join('\n'), locations: rows.map((_, i) => ({kind: 'html-row', xpath: `/table/tr[${i + 1}]`}))};
}

function index(chunks) {
  const versions = new Map(chunks.map(row => [row.id, row.version]));
  return indexDisclosureVersionRows(chunks, versions, indexDisclosureRows(chunks, versions));
}

const ranking = (...ids) => ids.map((id, i) => ({id, score: 1 / (i + 1)}));
const top = entries => entries.slice(0, 5).map(({id}) => id);
const company = '가나다제약';
const dividend = year => `${company} ${year}년 결산 현금·현물배당 결정`;
const meeting = year => `${company} ${year}년 결산 정기주주총회 결과`;
const amendment = `${company} 2025년 결산 기재정정 현금·현물배당 결정`;
const header = '정정항목 | 정정전 | 정정후';

test('two fiscal years reserve both evidence roles for each filing year', () => {
  const data = index([
    chunk('past-decision', dividend(2024), '20250301000001', '3. 1주당 배당금(원) | 보통주식 | 100'),
    chunk('past-meeting', meeting(2024), '20250324000001', '1주당 배당금(원) | 보통주식 | 기말배당금 | 100'),
    chunk('current-decision', dividend(2025), '20260301000001', '3. 1주당 배당금(원) | 보통주식 | 120'),
    chunk('current-meeting', meeting(2025), '20260324000001', '1주당 배당금(원) | 보통주식 | 기말배당금 | 120'),
  ]);
  const base = ranking('current-decision', 'd1', 'past-meeting', 'current-meeting', 'd2', 'past-decision');
  const query = {text: '가나다제약 2024년과 2025년 결산 배당에서 이사회가 공시한 배당액과 주총 결과의 기말 배당금은 각각 얼마인가요?',
    asOf: '2026-04-01'};
  const result = rerankDisclosureVersions(base, query, data);
  assert.equal(result.status, 'reranked');
  assert.deepEqual(top(result.ranking), ['current-decision', 'd1', 'past-meeting', 'current-meeting', 'past-decision']);
  assert.deepEqual(new Set(result.ranking), new Set(base));
  assert.equal(result.moves[0].rows[0].slot, '20250301000001:dividend-amount');
});

test('dates select separate correction tables and an ambiguous same-day correction requires a receipt', () => {
  const early = '20260205000001';
  const late = '20260311000001';
  const data = index([
    chunk('early', amendment, early, header, '6. 배당기준일 | 2025-04-01 | 2026-04-01'),
    chunk('late', amendment, late, header, '3. 1주당 배당금(원) - 보통주식 | 500 | 650', '5. 배당금총액(원) | 1000 | 1300'),
    chunk('wrong-date', amendment, '20260206000001', header, '6. 배당기준일 | 2026-04-01 | 2026-04-02'),
    chunk('ambiguous', amendment, '20260205000002', header, '6. 배당기준일 | 2026-04-01 | 2026-05-01'),
  ]);
  const base = ranking('late', 'wrong-date', 'd1', 'd2', 'd3', 'early');
  const query = {text: '가나다제약 2025년 결산 배당에서 2월 5일 기재정정의 배당기준일과 3월 11일 정정표의 보통주 주당 배당금 및 배당금 총액을 비교해 주세요.', asOf: '2026-03-12'};
  assert.deepEqual(top(rerankDisclosureVersions(base, query, data).ranking), ['late', 'wrong-date', 'd1', 'd2', 'early']);
  assert.equal(rerankDisclosureVersions(base, {...query, asOf: '2026-03-10'}, data).ranking, base);
  const ambiguous = [...base, {id: 'ambiguous', score: 0}];
  assert.equal(rerankDisclosureVersions(ambiguous, query, data).status, 'filing_versions_unresolved');
  assert.equal(rerankDisclosureVersions(ambiguous, {...query, text: `${query.text} 최초 요청 정정의 접수번호는 ${early}입니다.`}, data).status, 'reranked');
});

test('a merger original, same-day amended body and attachment stay separate', () => {
  const prefix = `${company} 상대회사 회사합병 결정`;
  const row = '14. 이사회결의일(결정일) | 2026년 11월 25일';
  const data = index([
    chunk('main', `${prefix} 최초 공시`, '20261125000001', row),
    chunk('amended', `${prefix} 기재정정`, '20261125000002', row),
    chunk('next-amended', `${prefix} 기재정정`, '20261126000003', row),
    chunk('attachment', `${prefix} 첨부정정`, '20261126000001', '계약서(계획서) | 날인 후 첨부 | 날인 전 | 날인 후'),
  ]);
  const base = ranking('attachment', 'next-amended', 'a', 'b', 'main', 'amended');
  const query = {text: '가나다제약 상대회사 합병의 11월 25일 최초 공시와 같은 날 기재정정의 이사회 결의일, 11월 26일 첨부정정 계약서를 비교해 주세요.', asOf: '2026-12-10'};
  const result = rerankDisclosureVersions(base, query, data);
  assert.deepEqual(top(result.ranking), ['attachment', 'next-amended', 'a', 'main', 'amended']);
  assert.deepEqual(result.required, ['20261125000001:merger-date', '20261125000002:merger-date', '20261126000001:attachment-change']);
});

test('a dated AGM body and its later correction use different receipts and preserve captured table rows', () => {
  const original = '20260326000001';
  const amended = '20260331000001';
  const originalRow = chunk('meeting-date', meeting(2025), original, '5. 주주총회일자 | 2026-03-26');
  const corrected = chunk('director', `${company} 2025년 결산 기재정정 정기주주총회 결과`, amended,
    header, '사외이사선임 세부내역 - 사외이사 신규선임 여부 | 신규선임 | 재선임');
  corrected.locations[1] = {kind: 'html-row', table: '/doc/table[2]', rowNumber: 6};
  const data = index([originalRow, corrected]);
  const base = ranking('meeting-date', 'a', 'b', 'c', 'd', 'director');
  const query = {text: '가나다제약 3월 26일 정기주총 결과의 실제 회의일과 3월 31일 정정표의 사외이사 선임 구분을 확인해 주세요.',
    asOf: '2026-04-01'};
  const result = rerankDisclosureVersions(base, query, data);
  assert.deepEqual(result.required, [`${amended}:director-status-change`, `${original}:meeting-date`]);
  assert.equal(result.moves[0].rows[0].rowNumber, 6);
  assert.equal(result.moves[0].rows[0].table, '/doc/table[2]');
  assert.equal(rerankDisclosureVersions(base, {...query, asOf: '2026-03-30'}, data).ranking, base);
});

test('a complete comparison gets the minimum width only when five chunks cannot cover it', () => {
  const data = index([
    chunk('past-decision', dividend(2024), '20250301000001', '10. 이사회결의일(결정일) | 2025-03-01',
      '3. 1주당 배당금(원) | 보통주식 | 100'),
    chunk('past-date', meeting(2024), '20250324000001', '5. 주주총회일자 | 2025-03-24'),
    chunk('past-amount', meeting(2024), '20250324000001', '1주당 배당금(원) | 보통주식 | 기말배당금 | 100'),
    chunk('current-decision', dividend(2025), '20260301000001', '10. 이사회결의일(결정일) | 2026-03-01',
      '3. 1주당 배당금(원) | 보통주식 | 120'),
    chunk('current-board-date', dividend(2025), '20260301000001', '10. 이사회결의일(결정일) | 2026-03-01'),
    chunk('current-board-amount', dividend(2025), '20260301000001', '3. 1주당 배당금(원) | 보통주식 | 120'),
    chunk('current-date', meeting(2025), '20260324000001', '5. 주주총회일자 | 2026-03-24'),
    chunk('current-amount', meeting(2025), '20260324000001', '1주당 배당금(원) | 보통주식 | 기말배당금 | 120'),
  ]);
  const query = {text: '가나다제약 2024년과 2025년 결산 배당에서 이사회 결정일과 주당액, 정기주총 결과의 회의일과 기말배당금을 각각 확인해 주세요.',
    asOf: '2026-04-01'};
  const base = ranking('past-date', 'filler', 'current-date', 'past-amount', 'current-amount',
    'current-board-date', 'current-board-amount', 'current-decision', 'past-decision');
  const options = {allowExpansion: true};
  assert.equal(rerankDisclosureVersions(base, query, data).status, 'required_rows_unresolved');
  const expanded = rerankDisclosureVersions(base, query, data, options);
  assert.equal(expanded.status, 'expanded');
  assert.equal(expanded.contextLimit, 6);
  assert.deepEqual(expanded.ranking.slice(0, 6).map(row => row.id),
    ['past-date', 'current-date', 'past-amount', 'current-amount', 'current-decision', 'past-decision']);
  assert.deepEqual(new Set(expanded.ranking), new Set(base));

  const split = base.filter(row => row.id !== 'current-decision');
  assert.equal(rerankDisclosureVersions(split, query, data, options).contextLimit, 7);
  const datesOnly = {...query, text: '가나다제약 2024년과 2025년 결산 배당의 이사회 결정일과 정기주총 결과의 실제 회의일을 확인해 주세요.'};
  assert.deepEqual(rerankDisclosureVersions(base, datesOnly, data, options), rerankDisclosureVersions(base, datesOnly, data));
  const missing = base.filter(row => row.id !== 'past-amount');
  assert.equal(rerankDisclosureVersions(missing, query, data, options).ranking, missing);
  assert.equal(rerankDisclosureVersions(base, {...query, asOf: '2026-03-23'}, data, options).ranking, base);
});
