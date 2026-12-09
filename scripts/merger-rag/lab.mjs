import {createHash} from 'node:crypto';
import {mkdir, readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {env, pipeline} from '@huggingface/transformers';

const corpusUrl = new URL('../../research/merger-rag/corpus.json', import.meta.url);
const schemaUrl = new URL('../../research/merger-rag/schema.sql', import.meta.url);
const model = 'Xenova/multilingual-e5-small';
const revision = '761b726dd34fb83930e26aab4e9ac3899aa1fa78';
const fields = 'id, kind, era, title, body, source_label, source_url, location';
const topK = 4;
const scopes = new Set(['unknown', 'yes', 'no']);
const compact = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const stop = new Set(['관련', '있나요', '하나요', '어떻게', '무엇', '알려줘', '해줘', '경우', '해야', '되나요', '질문']);
const subjects = /합병|공정\s*가액|기준\s*시가|외부\s*평가|평가\s*기관|매수\s*청구|주식매수|완전\s*자회사|위지윅|서로\s*합치|두\s*회사가\s*하나/;

function queryTerms(question) {
  return [...new Set((question.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .map(word => word.replace(/(?:이라는|하려면|에서는|이라면|으로|에서|에게|라도|을|를|은|는|이|가|에|도)$/u, ''))
    .map(compact).filter(word => word.length > 1 && !stop.has(word)))].slice(0, 24);
}

async function encode(embedder, texts, prefix) {
  const tensor = await embedder(texts.map(text => prefix + ': ' + text), {pooling: 'mean', normalize: true});
  const rows = tensor.tolist();
  if (rows.length !== texts.length || rows.some(row => row.length !== 384 || !row.every(Number.isFinite))) {
    throw new Error('invalid_embedding');
  }
  return rows.map(row => JSON.stringify(row));
}

function rankFusion(...sets) {
  const scores = new Map();
  for (const list of sets) list.forEach(({id}, index) => scores.set(id, (scores.get(id) ?? 0) + 1 / (60 + index + 1)));
  return [...scores].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id]) => id);
}

function validate(input) {
  if (!input || typeof input.question !== 'string' || !input.question.trim() || input.question.length > 320 ||
      typeof input.eventDate !== 'string' || !scopes.has(input.affiliated) || !scopes.has(input.whollyOwnedNoShares)) {
    throw new TypeError('invalid_pilot_input');
  }
  if (input.eventDate && (!/^\d{4}-\d{2}-\d{2}$/.test(input.eventDate) ||
      Number.isNaN(Date.parse(input.eventDate)) || new Date(input.eventDate).toISOString().slice(0,10) !== input.eventDate)) {
    throw new TypeError('invalid_pilot_input');
  }
}

export async function createLab({persistent = false, modelCache = '.local/merger-rag/models'} = {}) {
  const [corpusBytes, schema] = await Promise.all([readFile(corpusUrl), readFile(schemaUrl, 'utf8')]);
  const corpus = JSON.parse(corpusBytes);
  const fingerprint = createHash('sha256').update(corpusBytes).update(schema).update(model + revision + ':passage-v1:q8:transformers4').digest('hex');
  const stateDir = resolve('.local/merger-rag');
  await mkdir(stateDir, {recursive: true});
  env.cacheDir = resolve(modelCache);
  const embedder = await pipeline('feature-extraction', model, {revision, dtype: 'q8', device: 'cpu'});
  const db = new PGlite({dataDir: persistent ? resolve(stateDir, 'pg') : 'memory://', extensions: {vector}});
  try {
    await db.exec(schema);
    const {rows: previous} = await db.query('select fingerprint from merger_pilot.snapshot');
    if (previous[0]?.fingerprint !== fingerprint) {
      const passages = corpus.nodes.map(node => node.title + '\n' + node.text);
      const embeddings = await encode(embedder, passages, 'passage');
      await db.transaction(async tx => {
        await tx.exec('delete from merger_pilot.edge; delete from merger_pilot.node');
        const kinds = new Map(corpus.nodes.map(node => [node.id, node.kind]));
        for (const [index, node] of corpus.nodes.entries()) {
          const origin = corpus.sources[node.source];
          await tx.query(`insert into merger_pilot.node
            (id, kind, era, title, body, terms, search_text, source_label, source_url, location, embedding)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::vector)`,
          [node.id, node.kind, node.era, node.title, node.text, node.terms.map(compact), compact(node.title + node.text),
            origin.label, origin.url, node.location, embeddings[index]]);
        }
        for (const [head, predicate, tail, reason] of corpus.edges) {
          await tx.query('insert into merger_pilot.edge values ($1,$2,$3,$4,$5,$6)',
            [head, kinds.get(head), predicate, tail, kinds.get(tail), reason]);
        }
        await tx.query(`insert into merger_pilot.snapshot (fingerprint) values ($1)
          on conflict (singleton) do update set fingerprint = excluded.fingerprint`, [fingerprint]);
      });
    }
  } catch (error) {
    await db.close();
    await embedder.dispose();
    throw error;
  }

  async function retrieve(question, era) {
    const terms = queryTerms(question);
    const query = compact(question);
    const [queryVector] = await encode(embedder, [question], 'query');
    const [{rows: keyword}, {rows: semantic}] = await Promise.all([
      db.query(`select id from merger_pilot.node as n
        cross join lateral (select
          (select count(*) from unnest(n.terms) as alias(term) where strpos($1, term) > 0) * 3 +
          (select count(*) from unnest($2::text[]) as words(term) where strpos(n.search_text, term) > 0) as score) as scores
        where n.era in ('both', $3) and n.kind <> 'reference' and scores.score > 0 order by scores.score desc, id limit 8`, [query, terms, era]),
      db.query(`select id, 1 - (embedding <=> $1::vector) as similarity from merger_pilot.node
        where era in ('both', $2) and kind <> 'reference' order by embedding <=> $1::vector, id limit 8`, [queryVector, era]),
    ]);
    const hybrid = rankFusion(keyword, semantic).slice(0, topK);
    const {rows: paths} = await db.query(`select e.head, h.title as head_title, e.predicate, e.tail, t.title as tail_title, e.reason
      from merger_pilot.edge e
      join merger_pilot.node h on h.id = e.head
      join merger_pilot.node t on t.id = e.tail
      where e.head = any($1::text[]) and h.era in ('both', $2) and t.era in ('both', $2)
      order by array_position($1::text[], e.head), e.predicate, e.tail limit 8`, [hybrid, era]);
    return {
      keyword: keyword.slice(0, topK).map(row => row.id),
      semantic: semantic.slice(0, topK).map(row => row.id),
      hybrid,
      related: [...new Set(paths.map(path => path.tail))].filter(id => !hybrid.includes(id)).slice(0, topK),
      paths,
    };
  }

  async function review(input) {
    validate(input);
    const question = input.question.trim();
    const date = input.eventDate;
    const limits = {from: corpus.validFrom, through: corpus.verifiedThrough};
    if (!subjects.test(question) || /전자주주총회|현금배당|마일스톤/.test(question) && !/합병|매수청구/.test(question)) {
      return {status: 'unsupported', message: '이 화면은 주권상장법인의 일반 합병만 검토합니다.', limits};
    }
    if (!date) return {status: 'missing_date', message: '합병을 결의한 이사회 날짜를 입력하면 적용 판본을 확인할 수 있습니다.', limits};
    if (input.whollyOwnedNoShares === 'yes' && input.affiliated === 'no') {
      return {status: 'facts_conflict', message: '완전자회사 전량 보유와 비계열 선택이 충돌합니다. 사실관계를 다시 확인하세요.', limits};
    }
    const mentioned = [...question.matchAll(/(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/g)]
      .map(match => [match[1], match[2].padStart(2, '0'), match[3].padStart(2, '0')].join('-'));
    if (mentioned.length && !mentioned.includes(date)) {
      return {status: 'date_conflict', message: '질문에 적힌 날짜와 이사회 결의일을 확인하세요.', limits};
    }
    if (date < limits.from || date > limits.through) {
      return {status: 'outside_snapshot', message: '저장된 판본의 확인 기간 밖입니다. 해당 날짜의 법령을 추가 확인해야 합니다.', limits};
    }
    const era = date < corpus.effectiveOn ? 'old' : 'new';
    const search = await retrieve(question, era);
    const checks = buildChecks(input, era, search);
    const ids = [...new Set([...search.hybrid, ...search.related, ...checks.flatMap(item => item.evidence)])];
    const {rows: cards} = await db.query(`select ${fields} from merger_pilot.node where id = any($1::text[])
      and era in ('both', $2) order by array_position($1::text[], id)`, [ids, era]);
    const available = new Set(cards.map(item => item.id));
    if (checks.some(check => check.evidence.some(id => !available.has(id)))) throw new Error('citation_mismatch');
    return {status: 'review', date, limits, era, checks, cards, search, model, fingerprint: fingerprint.slice(0, 12),
      labels: Object.fromEntries(corpus.nodes.map(node => [node.id, node.title]))};
  }

  return {review, retrieve, close: async () => {
    try { await db.close(); } finally { await embedder.dispose(); }
  }};
}

function buildChecks(input, era, search) {
  const items = [];
  const add = (title, detail, ...evidence) => items.push({title, detail, evidence});
  const addRule = (title, detail, ...evidence) => items.push({title, detail, evidence, fixedInDraft: true});
  const focus = new Set([...search.hybrid, ...search.related]);
  if (era === 'old') {
    addRule('종전 판본 적용', '입력한 결의일에는 종전 규정을 적용합니다. 공시일이 바뀌었거나 거래조건 변경으로 새 결의가 있었다면 결의 이력을 대조합니다.', 'transition');
    addRule('이사회 의견서와 첨부 확인', '결의 전 작성한 이사회 의견서의 목적·기대효과, 가액·거래조건과 이사 전원의 서명 또는 기명날인을 확인하고 실제 공시 첨부를 대조합니다.', 'old-board');
    add('거래 유형별 가격 기준', '계열 여부와 상장 여부를 확인해 종전 산식을 대조합니다.', 'old-pricing');
    addRule('외부평가 대상과 감사 절차', '종전 시행령의 거래 유형별 평가 요건과 감사 동의 또는 감사위원회 의결을 대조합니다.', 'old-appraisal');
    return items;
  }
  addRule('개정 판본 적용', '입력한 결의일의 거래에는 개정 규정이 적용됩니다. 공정가액 산정 근거와 이사회 의견서를 대조합니다.', 'transition', 'fair-value', 'board-opinion');
  const exemption = input.whollyOwnedNoShares;
  if (exemption === 'yes') {
    addRule('외부평가 면제 요건 대조', '발행주식 전부 보유와 신주 미발행이 모두 확인되면 이 외부평가 예외를 검토합니다. 회사합병 결정 6번에는 평가를 받지 않은 근거 및 사유를 기재하고, 이사회 의견서와 다른 공시 의무는 별도로 확인합니다.', 'wholly-owned', 'board-opinion', 'filing-exemption');
  } else if (exemption === 'unknown') {
    addRule('외부평가 예외 확인', '원칙적으로 외부평가가 필요합니다. 발행주식 전체 보유와 신주 미발행을 함께 확인하기 전에는 면제를 확정할 수 없습니다.', 'external-appraisal', 'wholly-owned');
  } else {
    addRule('외부평가 및 보고서 준비', '입력한 사실관계에는 완전자회사 무신주 예외가 적용되지 않습니다. 평가보고서를 준비하고 별도 예외 적용 여부를 확인합니다.', 'external-appraisal', 'wholly-owned');
  }
  if (input.affiliated === 'yes') {
    add('계열 거래 추가 점검', '외부평가를 받는다면 감사 또는 감사위원회의 평가기관 선정 자료를 확인합니다. 상대 법인과 특수관계인의 출자·채무보증 등을 대조합니다.', 'affiliate-selector', 'affiliate-interest');
  } else if (input.affiliated === 'unknown' && (focus.has('affiliate-selector') || focus.has('affiliate-interest'))) {
    add('계열 관계 확인', '계열 관계가 확인되면 평가기관 선정 절차와 특수관계인 공시를 검토합니다.', 'affiliate-selector', 'affiliate-interest');
  }
  if (search.hybrid.includes('buyout')) {
    add('주식매수청구 협의 결과', '매수청구 적용과 협의 결과를 확인합니다. 협의가 성립하지 않으면 별도의 매수가격 산정·평가·공시 절차를 검토합니다.', 'buyout');
  }
  if (input.affiliated === 'yes') {
    addRule('계열 거래 서식 확인', '회사합병 결정 15번에 해당 특수관계인 이해관계를 기재합니다. 외부평가를 하는 경우 선정주체를 확인하고 감사 또는 감사위원회의 제1-4호 선정 의견서를 해당 보고서에 첨부합니다.', 'filing-selection', 'filing-placement', 'affiliate-interest');
  }
  addRule('본문과 첨부 대조', '회사합병 결정 제38-44호는 5·6·13·14·15번을 확인합니다. 증권신고서·소액공모 제출 여부에 따라 제1부 Ⅸ·Ⅹ 또는 주요사항보고서 상세기재를 대조합니다. 해당 증권신고서와 주요사항보고서는 이사회 의견서·해당 외부평가보고서의 첨부를 별도로 확인합니다.', 'filing-placement', 'filing-detailed', 'filing-attachments');
  return items;
}
