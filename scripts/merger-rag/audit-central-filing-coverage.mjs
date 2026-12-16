import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {relative,resolve,sep,isAbsolute} from 'node:path';
import {readPreparedBatch,shaPattern} from './central-rag-batch.mjs';
import {disclosureCompanyNames, matchesReceiptPublication} from '../../src/disclosure-query-base.mjs';
import exclusionSpec from '../../research/disclosure-review-exclusions.json' with {type:'json'};

const [batch,dartFile,kindFile,output,sqlOutput,...extra] = process.argv.slice(2);
if (!shaPattern.test(batch ?? '') || !dartFile || !kindFile || !output || extra.length || sqlOutput && !sqlOutput.endsWith('.sql'))
  throw new Error('Provide <prepared batch> <DART snapshot> <KIND snapshot> <.local/result.json> [<.local/record.sql>]');

function localFile(path) {
  const base = resolve('.local');
  const file = resolve(path);
  const location = relative(base,file);
  if (!location || location === '..' || location.startsWith('..' + sep) || isAbsolute(location))
    throw new Error('Use paths inside .local');
  return file;
}

const read = path => readFile(localFile(path),'utf8').then(JSON.parse);
const {workspace_id:workspace,approved} = await read('.local/task01/approved-target.json');
if (approved !== true) throw new Error('Missing approved development workspace');
const [{manifest,versions,passages},dart,kind] = await Promise.all([readPreparedBatch(batch,workspace),read(dartFile),read(kindFile)]);
const companies = Object.keys(disclosureCompanyNames);
const date = /^\d{4}-\d{2}-\d{2}$/u;
if (dart.start !== kind.start || dart.through !== kind.through || !date.test(dart.start) ||
    !date.test(dart.through) || dart.start > dart.through) throw new Error('DART and KIND must cover the same interval');

const groupedVersions = new Map(versions.filter(row=>row.kind==='filing').map(row=>[
  `${row.details.authority}:${row.company_id}:${row.receipt}`, row]));
const withEvidence = new Set(passages.filter(row => shaPattern.test(row.source_sha256 ?? '') &&
  (row.location.xpath || row.location.page)).map(row=>row.version_id));
const exclusions = new Set(exclusionSpec.receipts.map(({authority,receipt,url,sha256}) => {
  const source = new URL(url);
  if (!/^\d{14}$/u.test(receipt) || !shaPattern.test(sha256) || !/^https:\/\//u.test(url) ||
      (authority === 'DART' ? source.hostname !== 'dart.fss.or.kr' || source.searchParams.get('rcpNo') !== receipt :
       authority !== 'KIND' || source.hostname !== 'kind.krx.co.kr' || !source.pathname.includes(`/${receipt.slice(-6)}/`)))
    throw new Error('Invalid out-of-scope filing proof');
  return `${authority}:${exclusionSpec.filingCompany}:${receipt}`;
}));
const summary = [];
const pending = [];
const cohort = [];
for (const [portal,snapshot] of [['dart',dart],['kind',kind]]) {
  const channel = portal.toUpperCase();
  const idField = `${portal}Receipt`;
  if (snapshot.schemaVersion !== 1 || snapshot.kind !== `${portal}-review-candidates` ||
      !Array.isArray(snapshot.failures) || snapshot.failures.length || !Array.isArray(snapshot.stats) ||
      !Array.isArray(snapshot.candidates) || snapshot.stats.length !== companies.length ||
      !Number.isFinite(Date.parse(snapshot.checkedAt))) throw new Error(`Incomplete ${channel} listing`);
  const receipts = new Set();
  for (const row of snapshot.candidates) {
    if (!companies.includes(row.company) || !date.test(row.publishedOn) ||
        row.publishedOn < snapshot.start || row.publishedOn > snapshot.through || !/^\d{14}$/u.test(row[idField] ?? '') ||
        !matchesReceiptPublication(channel,row.company,row[idField],row.publishedOn,row.publishedAt) || receipts.has(row[idField]))
      throw new Error(`Invalid or duplicate ${channel} receipt`);
    receipts.add(row[idField]);
  }
  for (const company of companies) {
    const [entry,...others] = snapshot.stats.filter(row => row.company === company);
    const candidates = snapshot.candidates.filter(row=>row.company===company);
    if (!entry || others.length || !Number.isSafeInteger(entry.listed) || entry.listed < candidates.length ||
        !Array.isArray(entry.pageHashes) || !entry.pageHashes.length || entry.pageHashes.some(value=>!shaPattern.test(value)))
      throw new Error(`Unverified ${channel} listing for ${company}`);
    let indexed = 0;
    let excluded = 0;
    for (const row of candidates) {
      const receipt = row[idField];
      const key = `${channel}:${company}:${receipt}`;
      const edition = groupedVersions.get(key);
      const found = edition && edition.published_on === row.publishedOn && withEvidence.has(edition.version_id);
      const omit = exclusions.has(key);
      if (omit && found) throw new Error(`Out-of-scope company filing should not be indexed: ${receipt}`);
      cohort.push({authority:channel,company,receipt,published:row.publishedOn,excluded:omit});
      if (found) indexed++;
      else if (omit) excluded++;
      else pending.push({authority:channel,...row});
    }
    summary.push({authority:channel,company,listed:entry.listed,candidates:candidates.length,indexed,excluded,
      pending:candidates.length-indexed-excluded,checked_at:snapshot.checkedAt});
  }
}
const result = {schemaVersion:1,start:dart.start,through:dart.through,batch,manifest:manifest.manifest,summary,pending};
await writeFile(localFile(output),JSON.stringify(result,null,2)+'\n');
if (sqlOutput) {
  const observed = new Date(Math.min(Date.parse(dart.checkedAt),Date.parse(kind.checkedAt))).toISOString();
  const sourceDigest = createHash('sha256').update(JSON.stringify([dart,kind,exclusionSpec])).digest('hex');
  const literal = value => `'${value.replaceAll("'","''")}'`;
  const params = [workspace,batch,manifest.manifest,result.start,result.through,observed,sourceDigest,
    JSON.stringify(summary),JSON.stringify(cohort)].map(literal);
  await writeFile(localFile(sqlOutput),`select kdp_private.kdp_record_rag_filing_audit(${params.join(',')});\n`);
}
console.log(JSON.stringify({start:result.start,through:result.through,summary,output}));
