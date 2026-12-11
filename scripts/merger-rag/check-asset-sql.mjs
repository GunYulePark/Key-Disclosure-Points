// Store the verified pilot cells in a local PostgreSQL data directory and read them back.
import {mkdir, readFile, realpath} from 'node:fs/promises';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';

const local = await realpath(fileURLToPath(new URL('../../.local', import.meta.url)));
const input = await realpath(resolve(process.argv[2] ?? '.local/rag-parser-pilot/assets-verified.json'));
const pathFromLocal = relative(local, input);
if (!pathFromLocal || pathFromLocal === '..' || isAbsolute(pathFromLocal) || pathFromLocal.startsWith('..' + sep)) {
  throw new Error('Expected a verified result file in the repository .local directory.');
}
const {facts} = JSON.parse(await readFile(input, 'utf8'));
if (!Array.isArray(facts) || !facts.length) throw new Error('No verified asset facts.');
const byId = new Map(facts.map(f => [f.id, f]));
const dataDir = join(dirname(input), 'financial-pg');
await mkdir(dataDir, {recursive: true});
if (await realpath(dataDir) !== dataDir) throw new Error('Expected a local pilot data directory.');
const db = new PGlite(dataDir);

try {
  await db.exec(`
    create schema if not exists asset_pilot;
    create table if not exists asset_pilot.financial_facts (
      receipt text not null check (receipt ~ '^[0-9]{14}$'),
      source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
      cell_path text not null,
      company_id text not null,
      accounting_scope text not null check (accounting_scope in ('separate','consolidated')),
      statement_type text not null check (statement_type in ('balance_sheet','summary')),
      period_end date not null,
      display_value text not null,
      numeric_value numeric not null,
      display_unit text not null check (display_unit in ('원','백만원')),
      section_title text not null,
      column_title text not null,
      source_url text not null,
      context_locations jsonb not null,
      primary key (receipt, source_sha256, cell_path)
    );
  `);
  await db.transaction(async tx => {
    for (const f of facts) {
      const periodFact = f.periodSource ? byId.get(f.periodSource) : null;
      if (f.periodSource && !periodFact) throw new Error('Missing verified date source.');
      const context = {table: f.tablePath, row: f.rowPath, header: f.headerPath, section: f.sectionPath,
        titleUnit: f.contextPath, periodEvidence: periodFact ? {
          receipt: periodFact.receipt, sha256: periodFact.sha256, url: periodFact.url,
          titleUnit: periodFact.contextPath, header: periodFact.headerPath,
        } : null};
      await tx.query(`insert into asset_pilot.financial_facts
        (receipt, source_sha256, cell_path, company_id, accounting_scope, statement_type,
         period_end, display_value, numeric_value, display_unit, section_title, column_title, source_url, context_locations)
        values ($1,$2,$3,$4,$5,$6,$7::date,$8,$9::numeric,$10,$11,$12,$13,$14::jsonb)
        on conflict (receipt, source_sha256, cell_path) do nothing`,
      [f.receipt, f.sha256, f.cellPath, f.companyId, f.scope, f.statement, f.periodEnd, f.display, f.decimal,
        f.unit, f.section, f.header, f.url, JSON.stringify(context)]);
    }
  });
} finally {
  await db.close();
}

const reopened = new PGlite(dataDir);
try {
  const results = [];
  for (const f of facts) {
    const {rows} = await reopened.query(`select company_id, accounting_scope, statement_type, period_end::text,
      receipt, source_url, source_sha256, cell_path, section_title, column_title, display_value, display_unit,
      numeric_value::text, (numeric_value * case display_unit when '백만원' then 1000000 else 1 end)::text as displayed_won,
      (2000000000000::numeric - numeric_value * case display_unit when '백만원' then 1000000 else 1 end)::text as gap_from_two_trillion_won,
      context_locations
      from asset_pilot.financial_facts where receipt=$1 and source_sha256=$2 and cell_path=$3`,
    [f.receipt, f.sha256, f.cellPath]);
    if (rows.length !== 1 || rows[0].numeric_value !== f.decimal || rows[0].displayed_won !== f.scaledWon ||
        rows[0].period_end !== f.periodEnd || rows[0].display_unit !== f.unit || rows[0].accounting_scope !== f.scope ||
        rows[0].column_title !== f.header || rows[0].statement_type !== f.statement ||
        rows[0].context_locations.periodEvidence?.url !== byId.get(f.periodSource)?.url) {
      throw new Error('Stored financial fact does not match the verified cell.');
    }
    results.push(rows[0]);
  }
  const {rows: [count]} = await reopened.query('select count(*)::int as total from asset_pilot.financial_facts');
  console.log(JSON.stringify({database: 'PGlite local PostgreSQL', reloaded: results.length, total: count.total, results}, null, 2));
} finally {
  await reopened.close();
}
