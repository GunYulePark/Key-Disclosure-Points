import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const devPreview=process.argv.includes('--dev-preview');
const mergerRag=devPreview&&process.argv.includes('--merger-rag');
const docs=path.resolve(fileURLToPath(new URL(mergerRag?'../.local/merger-rag/site':devPreview?'../.local/case-preview/site':'../docs',import.meta.url)));
const base='/Key-Disclosure-Points/';
const requestedPort=process.argv.find(arg=>arg.startsWith('--port='));
const port=requestedPort?Number(requestedPort.slice('--port='.length)):mergerRag?4176:devPreview?4175:4174;
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Use a local port from 1024 to 65535.');
const handlePilot=mergerRag?(await import('./merger-rag/http.mjs')).mergerRagHandler('http://127.0.0.1:'+port):null;
const revisionSnapshot=fileURLToPath(new URL('../.local/revision-review/snapshot.json',import.meta.url));
let dividendSearch;
let treasurySearch;
http.createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 if(handlePilot&&await handlePilot(req,res,pathname))return;
 if(pathname==='/'){res.writeHead(302,{Location:base});res.end();return;}
 if(!pathname.startsWith(base)){res.writeHead(404);res.end();return;}
 if(devPreview&&pathname===base+'api/dividend-search'){
  try{
   dividendSearch??=(await import('./merger-rag/dividend-http.mjs')).dividendSearchHandler(port);
   await dividendSearch(req,res);
  }catch{
   res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
   res.end(JSON.stringify({error:'local_dividend_index_unavailable'}));
  }
  return;
 }
 if(devPreview&&pathname===base+'api/treasury-search'){
  try{
   if(!treasurySearch){
    const [{localSearchHandler},{loadTreasurySearch,treasuryIndexFile}]=await Promise.all([
     import('./merger-rag/local-search-http.mjs'),import('./merger-rag/treasury-index.mjs'),
    ]);
    treasurySearch??=localSearchHandler(port,{name:'treasury',indexFile:treasuryIndexFile,loadSearch:loadTreasurySearch});
   }
   await treasurySearch(req,res);
  }catch{
   res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
   res.end(JSON.stringify({error:'local_treasury_index_unavailable'}));
  }
  return;
 }
 if(devPreview&&pathname===base+'data/disclosure-revisions.json'){
  try{
   const body=await readFile(revisionSnapshot);
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
   res.end(body);
  }catch{res.writeHead(404);res.end();}
  return;
 }
 const relative=decodeURIComponent(pathname.slice(base.length))||'index.html';
 const file=path.resolve(docs,relative);
 if(!file.startsWith(docs+path.sep)){res.writeHead(403);res.end();return;}
 try{const body=await readFile(file);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream')});res.end(body);}catch{res.writeHead(404);res.end();}
}).listen(port,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:'+port+base));
