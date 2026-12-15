import {PGlite} from "@electric-sql/pglite";
import {vector} from "@electric-sql/pglite-pgvector";
import {inspectFormRuleIndex} from "./form-rule-index.mjs";
import {inspectBioRuleIndex} from "./bio-rule-index.mjs";
import {inspectGovernanceRuleIndex} from "./governance-rule-index.mjs";
import {inspectFssBioRuleIndex} from "./fss-bio-rule-index.mjs";
import {inspectStatutoryRuleIndex} from "./statutory-rule-index.mjs";
import {inspectKrxRuleIndex} from "./krx-rule-index.mjs";

// Measure the validated public corpus in a temporary local database.
const inspectors = [inspectFormRuleIndex,inspectBioRuleIndex,inspectGovernanceRuleIndex,
  inspectFssBioRuleIndex,inspectStatutoryRuleIndex,inspectKrxRuleIndex];
const indexes = await Promise.all(inspectors.map(inspect=>inspect(undefined,{includeVectors:true})));
const rows = indexes.flatMap(({corpus,vectors})=>corpus.chunks.map((chunk,index)=>{
  const {id,publishedOn,effectiveOn,text,...source} = chunk;
  return {collection:corpus.kind,id,publishedOn,effectiveOn,text,source,embedding:vectors[index]};
}));

const db = new PGlite({extensions:{vector}});
try {
  await db.exec(`create extension vector;
    create table rule_passage (
      collection text not null,
      id text not null,
      published_on date not null,
      effective_on date,
      body text not null,
      source jsonb not null,
      embedding vector(384) not null,
      primary key (collection,id)
    );
    create index rule_passage_edition on rule_passage (collection,published_on,effective_on);`);
  await db.transaction(async tx=>{
    for (let start=0;start<rows.length;start+=100) {
      await tx.query(`insert into rule_passage
        select collection,id,"publishedOn","effectiveOn",text,source,embedding::vector
        from jsonb_to_recordset($1::jsonb) as item(collection text,id text,"publishedOn" date,
          "effectiveOn" date,text text,source jsonb,embedding text)`,[JSON.stringify(rows.slice(start,start+100))]);
    }
  });
  await db.exec("vacuum analyze rule_passage;");
  const {rows:[storage]} = await db.query(`select count(*)::int as chunks,
    sum(octet_length(body))::int as body_utf8_bytes,
    sum(pg_column_size(source))::int as provenance_value_bytes,
    sum(pg_column_size(embedding))::int as embedding_value_bytes,
    pg_table_size('rule_passage')::int as table_and_toast_bytes,
    pg_indexes_size('rule_passage')::int as btree_bytes,
    pg_total_relation_size('rule_passage')::int as total_bytes
    from rule_passage`);
  if (storage.chunks !== rows.length) throw new Error("rule_passage_count_mismatch");
  await db.exec(`create index rule_passage_embedding on rule_passage using hnsw (embedding vector_cosine_ops);`);
  const {rows:[hnsw]} = await db.query(`select pg_relation_size('rule_passage_embedding')::int as hnsw_bytes,
    pg_total_relation_size('rule_passage')::int as total_with_hnsw_bytes`);
  console.log(JSON.stringify({engine:"PGlite with pgvector",measuredAt:new Date().toISOString(),
    dimensions:indexes[0].dimensions,local_index_bytes:indexes.reduce((bytes,index)=>bytes+index.size,0),
    ...storage,...hnsw},null,2));
} finally {
  await db.close();
}
