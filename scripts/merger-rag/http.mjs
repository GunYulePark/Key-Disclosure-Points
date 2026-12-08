import {createLab} from './lab.mjs';
import {defaultDraftModel, draftWithGemini} from './optional-draft.mjs';

const apiPath = '/Key-Disclosure-Points/api/merger-rag';

export function mergerRagHandler(origin) {
  let lab;
  let active = 0;
  return async function handle(req, res, pathname) {
    if (pathname !== apiPath) return false;
    function send(status, body) {
      res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'});
      res.end(JSON.stringify(body));
    }
    if (req.method !== 'POST' || req.headers.origin !== origin ||
        !req.headers['content-type']?.startsWith('application/json') ||
        req.headers.host !== new URL(origin).host) {
      send(403, {error: 'local_request_required'});
      return true;
    }
    if (active >= 2) {
      send(429, {error: 'pilot_busy'});
      return true;
    }
    active++;
    let payload;
    try {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req.iterator({destroyOnReturn: false})) {
        bytes += chunk.length;
        if (bytes > 4096) {
          req.resume();
          send(413, {error: 'invalid_pilot_input'});
          return true;
        }
        chunks.push(chunk);
      }
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      send(400, {error: 'invalid_pilot_input'});
      return true;
    } finally {
      if (payload === undefined) active--;
    }
    try {
      lab ??= createLab({persistent: true}).catch(error => {
        lab = undefined;
        throw error;
      });
      const result = await (await lab).review(payload);
      if (payload?.draft === true && result.status === 'review') {
        result.draft = await draftWithGemini(result, {
          key: process.env.KDP_RAG_GEMINI_KEY?.trim() || process.env.GEMINI_API_KEY?.trim(),
          model: process.env.KDP_RAG_GEMINI_MODEL?.trim() || defaultDraftModel,
        });
      }
      send(200, result);
    } catch (error) {
      const invalid = error.message === 'invalid_pilot_input';
      if (!invalid) console.error('Merger RAG failed:', error.name);
      send(invalid ? 400 : 503, {error: invalid ? 'invalid_pilot_input' : 'pilot_unavailable'});
    } finally {
      active--;
    }
    return true;
  };
}
