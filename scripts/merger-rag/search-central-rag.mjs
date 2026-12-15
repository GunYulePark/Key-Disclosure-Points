import {readFileSync} from 'node:fs';
import {encode, openEmbedder} from './local-retrieval.mjs';

const approval = JSON.parse(readFileSync('.local/task01/approved-target.json','utf8'));
const task = JSON.parse(readFileSync(0,'utf8'));
const token = process.env.SUPABASE_DEV_ACCESS_TOKEN;
const publishable = process.env.SUPABASE_DEV_PUBLISHABLE_KEY;
if (!token || !publishable || !/^[a-z]{20}$/u.test(approval.project_ref ?? '') ||
    !/^[a-f0-9-]{36}$/iu.test(approval.workspace_id ?? '')) throw new Error('Configure the approved development project and its Auth session');
const {query = '', asOf, kind, company, receipt, series, article, version, keywordOnly = false, limit = 10} = task;
if (typeof query !== 'string' || query.length > 480 || !/^\d{4}-\d{2}-\d{2}$/u.test(asOf ?? '') ||
    !['regulation','filing','precedent'].includes(kind)) throw new Error('Supply query, ISO asOf and kind');

let embedding = null;
if (query.trim() && !keywordOnly) {
  const embedder = await openEmbedder('.local/merger-rag/models',{offline:true});
  try { [embedding] = await encode(embedder,[query],'query'); }
  finally { await embedder.dispose(); }
}
const response = await fetch(`https://${approval.project_ref}.supabase.co/rest/v1/rpc/kdp_search_disclosure_rag`,{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(25_000),
  headers:{apikey:publishable,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
  body:JSON.stringify({p_workspace:approval.workspace_id,p_query:query,p_as_of:asOf,p_kind:kind,
    p_company:company,p_receipt:receipt,p_series:series,p_article:article,p_version:version,p_embedding:embedding,p_limit:limit}),
});
if (!response.ok) throw new Error(`Central RAG query failed with HTTP ${response.status}`);
console.log(JSON.stringify(await response.json(),null,2));
