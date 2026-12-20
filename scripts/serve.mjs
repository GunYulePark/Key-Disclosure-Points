import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {revisionRelease, revisionSnapshotBody} from './revision-release.mjs';
import {createHash} from 'node:crypto';
import formReviews from '../src/form-revision-audit.json' with {type:'json'};
import bioGuideSpec from '../research/bio-guide-rag-sources.json' with {type:'json'};
import governanceGuideSpec from '../research/governance-guide-search-sources.json' with {type:'json'};
import sourceCatalogue from '../src/reference-catalog.json' with {type:'json'};
const devPreview=process.argv.includes('--dev-preview');
const mergerRag=devPreview&&process.argv.includes('--merger-rag');
const docs=path.resolve(fileURLToPath(new URL(mergerRag?'../.local/merger-rag/site':devPreview?'../.local/case-preview/site':'../docs',import.meta.url)));
const base='/Key-Disclosure-Points/';
const requestedPort=process.argv.find(arg=>arg.startsWith('--port='));
const port=requestedPort?Number(requestedPort.slice('--port='.length)):mergerRag?4176:devPreview?4175:4174;
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Use a local port from 1024 to 65535.');
const handlePilot=mergerRag?(await import('./merger-rag/http.mjs')).mergerRagHandler('http://127.0.0.1:'+port):null;
const localSearchHandlers=new Map();
const localSnapshots=new Map([
 [base+'data/form-revision-review.json','../.local/form-revision-review/snapshot.json'],
 [base+'data/ckd-cp-followup.json','../.local/cp-followup/latest.json'],
]);
const localSearchFactories={
 dividend:async()=>(await import('./merger-rag/dividend-http.mjs')).dividendSearchHandler(port),
 treasury:async()=>{
  const [{localSearchHandler},{loadTreasurySearch,treasuryIndexFile}]=await Promise.all([
   import('./merger-rag/local-search-http.mjs'),import('./merger-rag/treasury-index.mjs'),
  ]);
  return localSearchHandler(port,{name:'treasury',indexFile:treasuryIndexFile,loadSearch:loadTreasurySearch});
 },
 'form-rule':async()=>{
  const [{localSearchHandler},{loadFormRuleSearch,formRuleIndexFile}]=await Promise.all([
   import('./merger-rag/local-search-http.mjs'),import('./merger-rag/form-rule-index.mjs'),
  ]);
  return localSearchHandler(port,{name:'form-rule',indexFile:formRuleIndexFile,loadSearch:loadFormRuleSearch});
 },
 'bio-rule':async()=>{
  const [{localSearchHandler},{loadBioRuleSearch,bioRuleIndexFile}]=await Promise.all([
   import('./merger-rag/local-search-http.mjs'),import('./merger-rag/bio-rule-index.mjs'),
  ]);
  return localSearchHandler(port,{name:'bio-rule',indexFile:bioRuleIndexFile,loadSearch:loadBioRuleSearch});
 },
 'governance-rule':async()=>{
  const [{localSearchHandler},{loadGovernanceRuleSearch,governanceRuleIndexFile}]=await Promise.all([
   import('./merger-rag/local-search-http.mjs'),import('./merger-rag/governance-rule-index.mjs'),
  ]);
  return localSearchHandler(port,{name:'governance-rule',indexFile:governanceRuleIndexFile,loadSearch:loadGovernanceRuleSearch});
 },
 'fss-bio-rule':async()=>{
  const [{localSearchHandler},{loadFssBioRuleSearch,fssBioRuleIndexFile}]=await Promise.all([
   import('./merger-rag/local-search-http.mjs'),import('./merger-rag/fss-bio-rule-index.mjs'),
  ]);
  return localSearchHandler(port,{name:'fss-bio-rule',indexFile:fssBioRuleIndexFile,loadSearch:loadFssBioRuleSearch});
 },
 'statutory-rule':async()=>{
  const [{localSearchHandler},{loadStatutoryRuleSearch,statutoryRuleIndexFile}]=await Promise.all([
   import('./merger-rag/local-search-http.mjs'),import('./merger-rag/statutory-rule-index.mjs'),
  ]);
  return localSearchHandler(port,{name:'statutory-rule',indexFile:statutoryRuleIndexFile,loadSearch:loadStatutoryRuleSearch});
 },
 'krx-rule':async()=>{
  const [{localSearchHandler},{krxRuleIndexFile,loadKrxRuleSearch}]=await Promise.all([
   import('./merger-rag/local-search-http.mjs'),import('./merger-rag/krx-rule-index.mjs'),
  ]);
  return localSearchHandler(port,{name:'krx-rule',indexFile:krxRuleIndexFile,loadSearch:loadKrxRuleSearch});
 },
 revision:async()=>{
  const [{localSearchHandler},{loadRevisionSearch}]=await Promise.all([
   import('./merger-rag/local-search-http.mjs'),import('./merger-rag/revision-index.mjs'),
  ]);
  return localSearchHandler(port,{name:'revision',locateIndex:revisionRelease,loadSearch:loadRevisionSearch});
 },
 event:async()=>{
  const [{localSearchHandler},{loadEventSearch,eventIndexFile}]=await Promise.all([
   import('./merger-rag/local-search-http.mjs'),import('./merger-rag/event-index.mjs'),
  ]);
  return localSearchHandler(port,{name:'event',indexFile:eventIndexFile,loadSearch:loadEventSearch});
 },
};
http.createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 if(handlePilot&&await handlePilot(req,res,pathname))return;
 if(pathname==='/'){res.writeHead(302,{Location:base});res.end();return;}
 if(!pathname.startsWith(base)){res.writeHead(404);res.end();return;}
 if(devPreview&&pathname===base+'api/rule-search-status'&&req.method==='GET'&&['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){
  try{
   const {ruleSearchStatus}=await import('./merger-rag/rule-search-status.mjs');
   const body=JSON.stringify(await ruleSearchStatus());
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   res.end(body);
  }catch{res.writeHead(503);res.end();}
  return;
 }
 const hwpProof=devPreview&&/^api\/fss-bio-proof\/([a-f0-9]{24})$/.exec(pathname.slice(base.length));
 if(hwpProof&&req.method==='GET'&&['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){
  try{
   const {fssBioProof}=await import('./merger-rag/fss-bio-rule-index.mjs');
   const svg=await fssBioProof(hwpProof[1]);
   if(!svg)throw new Error('fss_bio_proof_unavailable');
   res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; sandbox"});
   res.end(svg);
  }catch{res.writeHead(404);res.end();}
  return;
 }
 const krxProof=devPreview&&/^api\/krx-rule-(original|text)\/(rule|bylaw|listing(?:-2523)?)(?:\/([\d%a-f]+))?$/iu.exec(pathname.slice(base.length));
 if(krxProof&&req.method==='GET'&&['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){
  try{
   const [,kind,edition,encoded]=krxProof;
   const {krxRuleArticle,krxRuleOriginal}=await import('./merger-rag/krx-rule-index.mjs');
   if(kind==='original'&&!encoded){
    const original=await krxRuleOriginal(edition);
    if(!original)throw new Error('krx_rule_not_found');
    res.writeHead(200,{'Content-Type':'application/x-hwp','Content-Disposition':'attachment; filename="krx-rule-'+original.book+'.hwp"',
     'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(original.body);
   }else{
    const article=encoded&&await krxRuleArticle(edition,decodeURIComponent(encoded));
    if(!article)throw new Error('krx_rule_not_found');
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
     'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});
    res.end(article);
   }
  }catch{res.writeHead(404);res.end();}
  return;
 }
 const ruleOriginal=devPreview&&/^api\/(form-rule|bio-rule|governance-rule)-pdf\/([a-z0-9-]+)$/.exec(pathname.slice(base.length));
 if(ruleOriginal&&req.method==='GET'&&['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){
  const [,kind,id]=ruleOriginal;
  const edition=kind==='form-rule'&&formReviews.versions.find(item=>item.id===id);
  const guide=kind==='bio-rule'&&id===bioGuideSpec.id&&sourceCatalogue.find(item=>item.id===bioGuideSpec.sourceId);
  const governance=kind==='governance-rule'&&id===governanceGuideSpec.id&&governanceGuideSpec;
  const original=edition?{path:'form-revision-review/official/'+edition.id+'-4.pdf',sha256:edition.files.text.sha256}
   :guide?{path:'bio-rule-search/official/guide-'+bioGuideSpec.id+'.pdf',sha256:guide.sha256}
   :governance?{path:'governance-rule-search/official/guide-'+governance.id+'.pdf',sha256:governance.sha256}:null;
  if(!original){res.writeHead(404);res.end();return;}
  try{
   const file=await readFile(new URL('../.local/'+original.path,import.meta.url));
   if(createHash('sha256').update(file).digest('hex')!==original.sha256)throw new Error('invalid_rule_original');
   res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'inline','Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff'});
   res.end(file);
  }catch{res.writeHead(404);res.end();}
  return;
 }
 const search=devPreview&&/^api\/(dividend|treasury|form-rule|bio-rule|fss-bio-rule|governance-rule|statutory-rule|krx-rule|revision|event)-search$/.exec(pathname.slice(base.length));
 if(search){
  const name=search[1];
  if(!localSearchHandlers.has(name)){
   const creation=localSearchFactories[name]().catch(error=>{localSearchHandlers.delete(name);throw error;});
   localSearchHandlers.set(name,creation);
  }
  try{
   await (await localSearchHandlers.get(name))(req,res);
  }catch{
   res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
   res.end(JSON.stringify({error:'local_'+name+'_index_unavailable'}));
  }
  return;
 }
 if(devPreview&&pathname===base+'data/disclosure-revisions.json'){
  try{
   const body=await revisionSnapshotBody();
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
   res.end(body);
  }catch{res.writeHead(404);res.end();}
  return;
 }
 const localSnapshot=devPreview&&localSnapshots.get(pathname);
 if(localSnapshot){
  try{
   const body=await readFile(new URL(localSnapshot,import.meta.url));
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   res.end(body);
  }catch{res.writeHead(404);res.end();}
  return;
 }
 const filingList=devPreview&&/^data\/(dart|kind)-review-candidates\.json$/.exec(pathname.slice(base.length));
 if(filingList){
  try{
   const body=await readFile(new URL(`../.local/${filingList[1]}-review-candidates/snapshot.json`,import.meta.url));
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   res.end(body);
  }catch{res.writeHead(404);res.end();}
  return;
 }
 const relative=decodeURIComponent(pathname.slice(base.length))||'index.html';
 const file=path.resolve(docs,relative);
 if(!file.startsWith(docs+path.sep)){res.writeHead(403);res.end();return;}
 try{const body=await readFile(file);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream')});res.end(body);}catch{res.writeHead(404);res.end();}
}).listen(port,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:'+port+base));
