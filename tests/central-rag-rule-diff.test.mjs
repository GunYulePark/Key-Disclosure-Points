import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compareRuleSnapshots, ruleSnapshotDigest} from '../scripts/merger-rag/central-rag-rule-diff.mjs';

const url = 'https://www.law.go.kr/';
const edition = {kind:'regulation',version_id:'old',series:'statute',title:'시험 규정',published_on:'2026-01-01',
  available_on:'2026-01-01',effective_on:'2026-01-20',checked_through:'2026-12-16',source_url:url};
const first = {version_id:'old',passage_id:'old:1',article:'1',content_kind:'official_text',body:'시행일에 적용한다.',
  title:'제1조',source_url:url+'#old',source_sha256:'aa',location:{paragraph:1},embedding:[1]};
const second = {...first,passage_id:'old:2',article:'2',title:'제2조',body:'공개된 절차를 이용한다.'};
const active = {versions:[edition],passages:[first,second]};

test('a refresh date and vector update alone leave the official snapshot unchanged', () => {
  const refreshed = {versions:[{...edition,checked_through:'2026-12-17',row_sha256:'changed'}],
    passages:[{...first,embedding:[2],row_sha256:'changed'},second]};
  assert.deepEqual(ruleSnapshotDigest(active),ruleSnapshotDigest(refreshed));
  assert.deepEqual(compareRuleSnapshots(active,refreshed),[]);
});

test('the review identifies changed articles and distinguishes text from proof', () => {
  const refreshed = {versions:[edition],passages:[{...first,body:'공표일에 적용한다.'},
    {...second,source_url:url+'#updated',location:{paragraph:2}}]};
  assert.notEqual(ruleSnapshotDigest(active).digest,ruleSnapshotDigest(refreshed).digest);
  const [change] = compareRuleSnapshots(active,refreshed);
  assert.equal(change.state,'edition_changed');
  assert.deepEqual(change.articles.map(({article,textChanged,proofChanged})=>[article,textChanged,proofChanged]),
    [['1',true,false],['2',false,true]]);
  assert.equal(change.articles[1].afterUrl,url+'#updated');
});

test('a future edition is compared to its preceding effective edition and ignores filing rows', () => {
  const upcoming = {...edition,version_id:'scheduled',published_on:'2026-12-16',available_on:'2026-12-16',effective_on:'2027-01-01'};
  const newArticle = {...first,version_id:'scheduled',passage_id:'scheduled:1',body:'승인 전에 적용한다.'};
  const secondArticle = {...second,version_id:'scheduled',passage_id:'scheduled:2'};
  const [change] = compareRuleSnapshots(active,{versions:[edition,upcoming,{...edition,kind:'filing',version_id:'filing'}],
    passages:[first,second,newArticle,secondArticle,{...first,version_id:'filing'}]});
  assert.equal(change.state,'edition_added');
  assert.equal(change.before.id,'old');
  assert.equal(change.after.effectiveOn,'2027-01-01');
  assert.deepEqual(change.articles.map(({article,textChanged})=>[article,textChanged]),[['1',true],['2',false]]);
  const [removed] = compareRuleSnapshots(active,{versions:[],passages:[]});
  assert.equal(removed.state,'edition_removed');
  assert.equal(removed.articles[0].afterCount,0);
});
