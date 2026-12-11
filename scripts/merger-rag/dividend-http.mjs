import {fileURLToPath} from 'node:url';
import {loadDividendSearch} from './dividend-index.mjs';
import {localSearchHandler} from './local-search-http.mjs';

const indexFile = fileURLToPath(new URL('../../.local/dividend-search/index.json', import.meta.url));

export function dividendSearchHandler(port) {
  return localSearchHandler(port, {name:'dividend', indexFile, loadSearch:loadDividendSearch});
}
