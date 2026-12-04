import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const directory = 'supabase/functions/kdp-disclosure-gemini/';
await build({
  absWorkingDir: root,
  entryPoints: [directory + 'entry.ts'],
  outfile: directory + 'index.js',
  bundle: true,
  format: 'esm',
  target: 'es2022',
  platform: 'neutral',
  legalComments: 'none',
});
console.log('Built the shared Gemini function locally.');
