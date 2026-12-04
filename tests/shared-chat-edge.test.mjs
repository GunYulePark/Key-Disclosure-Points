import assert from "node:assert/strict";
import test from "node:test";
import {createSharedChat} from "../supabase/functions/kdp-disclosure-gemini/shared-chat.ts";

const workspace = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const project = "https://test.supabase.co";
const publicQuery = {company:"ckd", intent:"requirements", ids:["rule", "own", "other"]};
const fixtureKey = "synthetic_key_not_an_actual_credential";
const providerOutput = ids => ({status:"completed", steps:[{
  type:"model_output", content:[{type:"text", text:JSON.stringify({ids,insufficient:false})}],
}]});

function fixture(flags = {}) {
  const calls = [];
  const app = createSharedChat({
    projectUrl:project, workspace, publishableKey:"fixture-publishable", quotaKey:"fixture-quota",
    geminiKey:flags.key ?? fixtureKey, model:"gemini-3.8-flash",
    corpus:[
      {id:"rule",title:"첨부 기준",kind:"rule",text:"정기공시 규정"},
      {id:"own",title:"종근당",kind:"fact",company:"종근당",text:"종근당 공시"},
      {id:"other",title:"홀딩스",kind:"fact",company:"종근당홀딩스",text:"홀딩스 공시"},
      {id:"private",title:"비공개 접수",kind:"intake",text:"비공개 자료 표식"},
    ],
    send:async (input, init) => {
      const url = new URL(input);
      const headers = new Headers(init?.headers);
      calls.push({path:url.pathname,headers,body:init?.body && JSON.parse(init.body)});
      if (url.pathname === "/auth/v1/user") {
        assert.equal(headers.get("authorization"),"Bearer fixture.user.session");
        if (flags.invalid) return Response.json({}, {status:401});
        return Response.json({id:userId,role:"authenticated",is_anonymous:flags.anonymous ?? false});
      }
      if (url.pathname === "/rest/v1/kdp_workspace_members") {
        assert.equal(url.searchParams.get("workspace_id"), "eq." + workspace);
        assert.equal(url.searchParams.get("user_id"), "eq." + userId);
        return Response.json(flags.nonmember ? [] : [{member_role:"viewer"}]);
      }
      if (url.pathname === "/rest/v1/rpc/kdp_reserve_shared_chat") {
        assert.equal(headers.get("apikey"),"fixture-quota");
        assert.equal(headers.get("authorization"),null);
        assert.deepEqual(JSON.parse(init.body),{p_workspace:workspace,p_user:userId});
        return Response.json(!flags.limited);
      }
      assert.equal(url.origin,"https://generativelanguage.googleapis.com");
      assert.equal(headers.get("x-goog-api-key"),fixtureKey);
      assert.equal(headers.get("authorization"),null);
      return Response.json(providerOutput(flags.output ?? ["own", "rule"]));
    },
  });
  function ask(body, authentication = "Bearer fixture.user.session") {
    return app(new Request(project + "/functions/v1/kdp-disclosure-gemini", {method:"POST",
      headers:{"Authorization":authentication,"Content-Type":"application/json"}, body:JSON.stringify(body)}));
  }
  return {ask,calls};
}

test("server configuration is available to signed-in members without a client credential", async()=>{
  const {ask,calls} = fixture();
  const status = await ask({status:true});
  assert.deepEqual(await status.json(), {ready:true});
  assert.equal(status.headers.get("cache-control"), "no-store");
  assert.deepEqual(calls.map(row=>row.path), ["/auth/v1/user","/rest/v1/kdp_workspace_members"]);
  const notConfigured = fixture({key:""});
  assert.deepEqual(await (await notConfigured.ask({status:true})).json(), {ready:false});
  assert.equal((await notConfigured.ask(publicQuery)).status, 503);
  assert.equal(notConfigured.calls.length, 4);
});

test("forwards only permitted public corpus and filtered company evidence to Gemini", async()=>{
  const {ask,calls} = fixture();
  assert.deepEqual(await (await ask(publicQuery)).json(), {ids:["own","rule"],insufficient:false});
  const sent = calls.at(-1).body;
  assert.equal(sent.store,false);
  assert.ok(!("tools" in sent));
  assert.ok(!JSON.stringify(sent).includes(fixtureKey));
  assert.deepEqual(JSON.parse(sent.input[0].text).evidence.map(row=>row.id), ["rule","own"]);
  assert.equal((await ask({...publicQuery,question:"내부 질문 원문"})).status, 400);
  assert.equal((await ask({...publicQuery,ids:["private"]})).status, 400);
  assert.equal(calls.length,4);
});

test("blocks anonymous and non-member sessions, enforces quota, rejects fabricated citations", async()=>{
  for (const [flags,status,num] of [
    [{invalid:true},401,1],
    [{anonymous:true},401,1],
    [{nonmember:true},403,2],
    [{limited:true},429,3],
    [{output:["invented"]},502,4],
  ]) {
    const {ask,calls} = fixture(flags);
    assert.equal((await ask(publicQuery)).status,status);
    assert.equal(calls.length,num);
  }
  const {ask,calls} = fixture();
  assert.equal((await ask(publicQuery,"")).status,401);
  assert.equal(calls.length,0);
});
