import {deepStrictEqual} from 'node:assert';
import {readFile, stat} from 'node:fs/promises';

const readJson = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

async function verifyInstallation() {
  const [manifest, wanted, installed, lockFile] = await Promise.all([
    readJson('./package.json'),
    readJson('./package-lock.json'),
    readJson('./node_modules/.package-lock.json'),
    stat(new URL('./node_modules/.package-lock.json', import.meta.url)),
  ]);
  if (wanted.lockfileVersion !== 3 || installed.lockfileVersion !== 3) throw new Error('unsupported lockfile format');
  for (const field of ['dependencies', 'optionalDependencies', 'devDependencies']) {
    deepStrictEqual(manifest[field] ?? {}, wanted.packages[''][field] ?? {});
  }

  for (const [path, expected] of Object.entries(wanted.packages)) {
    if (path && !expected.optional && !Object.hasOwn(installed.packages, path)) {
      throw new Error('required dependency missing');
    }
  }
  await Promise.all(Object.entries(installed.packages).map(async ([path, cached]) => {
    if (!/^node_modules\/(?:[^/\\%?#]+\/)*[^/\\%?#]+$/u.test(path) || path.split('/').some(part => part === '..' || part === '.')) {
      throw new Error('invalid installed package path');
    }
    const expected = wanted.packages[path];
    if (!expected || cached.version !== expected.version || cached.resolved !== expected.resolved || cached.integrity !== expected.integrity) {
      throw new Error('installed dependency differs from lockfile');
    }
    const [actual, folder] = await Promise.all([readJson(`./${path}/package.json`), stat(new URL(`./${path}`, import.meta.url))]);
    if (!folder.isDirectory() || actual.version !== expected.version || folder.mtimeMs > lockFile.mtimeMs) {
      throw new Error('installed dependency needs verification');
    }
  }));

  // Loading the runtime checks the platform-specific bindings after the package comparison.
  await import('./local-retrieval.mjs');
}

try {
  await verifyInstallation();
  console.log('Local public review dependencies match the lockfile.');
} catch {
  console.log('Local public review dependencies need a clean install.');
  process.exitCode = 1;
}
