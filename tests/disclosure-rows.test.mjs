import assert from 'node:assert/strict';
import test from 'node:test';
import {filingVersion} from '../scripts/merger-rag/disclosure-candidates.mjs';
import {indexDisclosureRows, rerankDisclosureRows} from '../scripts/merger-rag/disclosure-rows.mjs';

const ranked = (...ids) => ids.map((id, index) => ({id, score: 1 / (index + 1)}));

function filing(id, title, receipt, row) {
  return {id, title, text: row, url: `https://dart.fss.or.kr/report/viewer.do?rcpNo=${receipt}`,
    publishedOn: `${receipt.slice(0, 4)}-${receipt.slice(4, 6)}-${receipt.slice(6, 8)}`,
    locations: [{kind: 'html-row', xpath: `/html/body/table/tbody/tr[@id="${id}"]`}]};
}

function index(chunks) {
  return indexDisclosureRows(chunks, new Map(chunks.map(chunk => [chunk.id, filingVersion(chunk)])));
}

const dividendQuestion = '가나다제약의 2025년 결산배당 이사회 결정일과 보통주 주당액, 정기 주주총회 결과의 회의일과 기말 배당금은 무엇인가요?';
const decisionTitle = '가나다제약 2025년 결산 현금·현물배당 결정';
const meetingTitle = '가나다제약 2025년 결산 정기주주총회 결과';
const decision = '20260212000001';
const meeting = '20260325000001';
const asOf = '2026-04-01';

const dividendRows = [
  filing('board-date', decisionTitle, decision, '10. 이사회결의일(결정일) | 2026-02-12'),
  filing('board-amount', decisionTitle, decision, '3. 1주당 배당금(원) | 보통주식 | 150'),
  filing('meeting-date', meetingTitle, meeting, '5. 주주총회일자 | 2026-03-25'),
  filing('meeting-amount', meetingTitle, meeting, '1주당 배당금(원) | 보통주식 | 기말배당금 | 150'),
];

test('dividend evidence uses exact rows of the named company and period when an AGM is already first', () => {
  const otherCompany = filing('other-company', '가나다제약홀딩스 2025년 결산 정기주주총회 결과', '20260325000002',
    '5. 주주총회일자 | 2026-03-25');
  const earlierYear = filing('earlier-year', '가나다제약 2024년 결산 정기주주총회 결과', '20250325000001',
    '5. 주주총회일자 | 2025-03-25');
  const meetingNote = filing('note', meetingTitle, meeting, '이사회가 당사 재무제표를 승인했습니다.');
  const data = index([...dividendRows, otherCompany, earlierYear, meetingNote]);
  const ranking = ranked('meeting-amount', 'other-company', 'earlier-year', 'board-date', 'note', 'board-amount', 'meeting-date');
  const result = rerankDisclosureRows(ranking, {text: dividendQuestion, asOf}, [], data);
  assert.equal(result.status, 'reranked');
  assert.deepEqual(result.ranking.slice(0, 5).map(row => row.id), ['meeting-amount', 'other-company', 'board-date', 'board-amount', 'meeting-date']);
  assert.deepEqual(new Set(result.ranking), new Set(ranking));
  assert.equal(result.moves[1].rows[0].role, 'meeting-date');
  assert.match(result.moves[1].rows[0].xpath, /meeting-date/);
  assert.equal(rerankDisclosureRows(ranking, {text: dividendQuestion.replace('가나다제약', '가나다제약유통'), asOf}, [], data).status,
    'company_unresolved');
});

test('a named amendment is required by filing date, and an unspecified competing version stays unresolved', () => {
  const amended = '20260401000001';
  const amendedTitle = '가나다제약 2025년 결산 기재정정 정기주주총회 결과';
  const data = index([...dividendRows,
    filing('revised-date', amendedTitle, amended, '5. 주주총회일자 | 2026-03-25'),
    filing('revised-amount', amendedTitle, amended, '1주당 배당금(원) | 보통주식 | 기말배당금 | 160')]);
  const ranking = ranked('meeting-date', 'meeting-amount', 'board-date', 'board-amount', 'untyped', 'revised-amount', 'revised-date');
  assert.equal(rerankDisclosureRows(ranking, {text: dividendQuestion, asOf}, [], data).ranking, ranking);
  const text = dividendQuestion.replace('정기 주주총회', '4월 1일 기재정정 정기 주주총회');
  assert.deepEqual(rerankDisclosureRows(ranking, {text, asOf}, [], data).versions, [decision, amended]);
  assert.equal(rerankDisclosureRows(ranking, {text, asOf: '2026-03-31'}, [], data).ranking, ranking);
});

test('an attachment can rank first and a different transaction or missing signed row cannot supply the evidence', () => {
  const originalTitle = '가나다제약 가나홀딩스 회사합병 결정 최초 공시';
  const attachmentTitle = '가나다제약 가나홀딩스 회사합병 결정 첨부정정';
  const data = index([
    filing('original', originalTitle, '20260602000001', '14. 이사회결의일(결정일) | 2026년 06월 02일'),
    filing('signed', attachmentTitle, '20260604000001', '계약서(계획서) | 첨부 정정 | 날인 전 | 날인 후'),
    filing('opinion', attachmentTitle, '20260604000001', '이사회 의견서 | 양식 변경 | - | -'),
    filing('other', '가나다제약 별도거래 회사합병 결정 최초 공시', '20260501000001', '14. 이사회결의일(결정일) | 2026년 05월 01일'),
  ]);
  const query = {text: '가나다제약이 가나홀딩스를 합병하기로 한 이사회 결의일과 계약서 첨부정정은 무엇인가요?', asOf: '2026-06-04'};
  const ranking = ranked('signed', 'other', 'filler1', 'filler2', 'filler3', 'original');
  const result = rerankDisclosureRows(ranking, query, [], data);
  assert.deepEqual(result.ranking.slice(0, 5).map(row => row.id), ['signed', 'other', 'filler1', 'filler2', 'original']);
  assert.equal(rerankDisclosureRows(ranked('original', 'opinion'), query, [], data).status, 'required_rows_unresolved');
  assert.equal(rerankDisclosureRows(ranking, {...query, asOf: '2026-06-03'}, [], data).ranking, ranking);
});
