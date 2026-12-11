import {stat} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
import {loadDividendSearch} from './dividend-index.mjs';

const indexFile = fileURLToPath(new URL('../../.local/dividend-search/index.json', import.meta.url));
const bodyLimit = 4096;

function send(res, status, body) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(body));
}

async function readQuery(req) {
  const blocks = [];
  let bytes = 0;
  for await (const block of req.iterator({destroyOnReturn:false})) {
    bytes += block.length;
    if (bytes > bodyLimit) {
      req.resume();
      throw new Error('dividend_body_too_large');
    }
    blocks.push(block);
  }
  try {
    return JSON.parse(Buffer.concat(blocks).toString('utf8'));
  } catch {
    throw new Error('invalid_dividend_query');
  }
}

export function dividendSearchHandler(port) {
  const allowed = new Set(['127.0.0.1:' + port, 'localhost:' + port]);
  let index;
  let signature;
  let active = false;
  async function ready() {
    try {
      const file = await stat(indexFile);
      const next = `${file.mtimeMs}:${file.size}:${file.ino}`;
      if (signature !== next || !index) {
        const updated = await loadDividendSearch(indexFile);
        const prior = index;
        index = updated;
        signature = next;
        if (prior) await prior.close().catch(() => undefined);
      }
      return {index, refresh:'current'};
    } catch (error) {
      if (!index) throw error;
      return {index, refresh:'previous'};
    }
  }
  return async function handle(req, res) {
    const host = req.headers.host;
    if (req.method !== 'POST' || !allowed.has(host) || req.headers.origin !== 'http://' + host ||
        typeof req.headers['content-type'] !== 'string' ||
        req.headers['content-type'].split(';', 1)[0].trim() !== 'application/json') {
      send(res, 403, {error:'local_dividend_request_required'});
      return;
    }
    if (active) {
      send(res, 429, {error:'dividend_search_busy'});
      return;
    }
    active = true;
    try {
      const start = performance.now();
      const payload = await readQuery(req);
      const {index, refresh} = await ready();
      const result = await index.search(payload);
      send(res, 200, {...result, refresh, elapsedMs:Math.round(performance.now() - start)});
    } catch (error) {
      if (error.message === 'dividend_body_too_large') send(res, 413, {error:'invalid_dividend_query'});
      else if (error.message === 'invalid_dividend_query') send(res, 400, {error:error.message});
      else send(res, 503, {error:'local_dividend_index_unavailable'});
    } finally {
      active = false;
    }
  };
}
