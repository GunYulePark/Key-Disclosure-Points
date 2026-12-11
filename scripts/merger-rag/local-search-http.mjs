import {stat} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
const bodyLimit = 4096;

function send(res, status, body) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(body));
}

async function readQuery(req, invalid) {
  const blocks = [];
  let bytes = 0;
  for await (const block of req.iterator({destroyOnReturn:false})) {
    bytes += block.length;
    if (bytes > bodyLimit) {
      req.resume();
      throw new Error('local_search_body_too_large');
    }
    blocks.push(block);
  }
  try {
    return JSON.parse(Buffer.concat(blocks).toString('utf8'));
  } catch {
    throw new Error(invalid);
  }
}

export function localSearchHandler(port, {name, indexFile, loadSearch, locateIndex}) {
  const invalid = 'invalid_' + name + '_query';
  const unavailable = 'local_' + name + '_index_unavailable';
  const allowed = new Set(['127.0.0.1:' + port, 'localhost:' + port]);
  let index;
  let signature;
  let active = false;
  async function ready() {
    try {
      const location = locateIndex ? await locateIndex() : {index:indexFile};
      const file = await stat(location.index);
      const next = `${location.index}:${file.mtimeMs}:${file.size}:${file.ino}:${location.fingerprint ?? ''}`;
      if (signature !== next || !index) {
        const updated = await loadSearch(location.index);
        if (location.fingerprint && updated.fingerprint !== location.fingerprint) {
          await updated.close();
          throw new Error('local_revision_release_mismatch');
        }
        const prior = index;
        index = updated;
        signature = next;
        if (prior) await prior.close().catch(() => undefined);
      }
      return {index, refresh:location.collectionAttempt ? 'previous' : 'current'};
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
      send(res, 403, {error:'local_' + name + '_request_required'});
      return;
    }
    if (active) {
      send(res, 429, {error:name + '_search_busy'});
      return;
    }
    active = true;
    try {
      const start = performance.now();
      const payload = await readQuery(req, invalid);
      const {index, refresh} = await ready();
      const result = await index.search(payload);
      send(res, 200, {...result, refresh, elapsedMs:Math.round(performance.now() - start)});
    } catch (error) {
      if (error.message === 'local_search_body_too_large') send(res, 413, {error:invalid});
      else if (error.message === invalid) send(res, 400, {error:error.message});
      else send(res, 503, {error:unavailable});
    } finally {
      active = false;
    }
  };
}
