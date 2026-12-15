import {readFileSync} from 'node:fs';
import {encode, model, openEmbedder, revision} from './local-retrieval.mjs';

const query = readFileSync(0, 'utf8');
if (!query.trim() || query.length > 960) throw new Error('invalid_query');
const embedder = await openEmbedder('.local/merger-rag/models', {offline:true});
try {
  const [vector] = await encode(embedder, [query], 'query');
  console.log(JSON.stringify({model:`${model}@${revision}:q8`, vector}));
} finally {
  await embedder.dispose();
}
