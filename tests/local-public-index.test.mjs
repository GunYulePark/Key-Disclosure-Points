import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import test from "node:test";
import {gzipSync} from "node:zlib";
import {localPublicIndex} from "../scripts/merger-rag/local-public-index.mjs";
import {model,revision} from "../scripts/merger-rag/local-retrieval.mjs";

const digest = value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const corpus = {chunks:[{id:"example"}]};
const vectors = [JSON.stringify(Array(384).fill(0.25))];
const envelope = {model,revision,dimensions:384,corpus,fingerprint:digest(corpus),vectorDigest:digest(vectors)};
const store = localPublicIndex("storage-test",value=>value,[],{compressVectors:true});
const archive = value=>({encoding:"gzip+base64",data:gzipSync(JSON.stringify(value)).toString("base64")});

test("local rule indexes read legacy and compressed vectors with the same digest",()=>{
  const legacy = store.validate({...envelope,vectors});
  const compressed = store.validate({...envelope,vectorArchive:archive(vectors)});
  assert.deepEqual(compressed.vectors,legacy.vectors);
  assert.equal(compressed.fingerprint,legacy.fingerprint);
});

test("a corrupted, inflated or conflicting vector archive is rejected",()=>{
  const invalid = /invalid_storage-test_index/u;
  assert.throws(()=>store.validate({...envelope,vectorArchive:{...archive(vectors),data:"broken"}}),invalid);
  assert.throws(()=>store.validate({...envelope,vectorArchive:archive([" ".repeat(30_000)])}),invalid);
  assert.throws(()=>store.validate({...envelope,vectorArchive:archive(vectors),vectors}),invalid);
  assert.throws(()=>store.validate({...envelope,vectorArchive:archive([JSON.stringify(Array(384).fill(0.5))])}),invalid);
});
