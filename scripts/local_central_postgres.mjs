import {readFile, readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const dependencyRoot = resolve(process.env.KDP_SQL_CHECK_DEPS || 'scripts/merger-rag');
const require = createRequire(resolve(dependencyRoot, 'package.json'));
const {PGlite} = require('@electric-sql/pglite');
const {vector} = require('@electric-sql/pglite-pgvector');

export const createLocalCentralPostgres = () => new PGlite({extensions:{vector}});

export async function setupLocalCentralPostgres(db) {
  // Supply only the Supabase Auth and Storage objects used by application migrations.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage; create schema extensions;
    grant usage on schema extensions to anon,authenticated,service_role;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth,storage to anon,authenticated,service_role;
    grant execute on function auth.uid() to anon,authenticated,service_role;
    create table storage.objects(bucket_id text,name text,metadata jsonb,primary key(bucket_id,name));
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated,service_role;
  `);
  const migrationRoot = resolve('supabase/migrations');
  for (const filename of (await readdir(migrationRoot)).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec(await readFile(resolve(migrationRoot,filename),'utf8'));
  }
}
