import assert from 'node:assert/strict';
import {execute,compose,miraPort} from '../pro.mira/service/runner.mjs';
import {modelChoices,validateSelection} from '../pro.mira/service/models.mjs';
import {importReply,deliver} from '../pro.mira/functions.js';
const app='plugin:huaisu17.baodating@mira',id='bdt-1234567890123456';
const base={id,route:'independent',kind:'investigate',topic:'近况',mode:'deep',days:30,budget:0,publicEngine:false,counter:false,domestic:false};
const catalog={agent:'codex',models:[{id:'a'},{id:'b'}],effort:[{id:'low'}],effortByModel:{a:[{id:'high'}],b:[]}};
const chosen={agent:'codex',model:'a',effort:'high'};
assert.deepEqual(modelChoices(catalog).map(m=>m.efforts),[['high'],[]]);
assert.deepEqual(validateSelection({...chosen,route:'cloud',sessionKey:'other'},[{id:'codex'}],catalog),chosen);
for(const bad of [{model:'b'},{effort:'low'},{agent:'invalid'},{model:'missing'}]){
  assert.throws(()=>validateSelection({...chosen,...bad},[{id:'codex'}],catalog));
}
for(const test of ['solo','linked','missing','cancel','demo','resumed','recovery','unknown','race','custom']) {
  const job={...base};
  if(test==='custom') job.selection=chosen;
  if(test==='linked'||test==='missing') Object.assign(job,{route:'linked',sourceKey:test,depth:5});
  if(test==='demo') Object.assign(job,{kind:'suggest',route:'linked',sourceKey:'linked',depth:1});
  const data=new Map([['job.'+id,job]]);
  const ctx={space:{storage:{get:k=>data.get(k),set:(k,v)=>data.set(k,v)}}};
  const receipt={sessionKey:'new',taskId:'task'};
  let starts=0,archives=0,stops=0;
  const host={
    async app(action,a) {
      if(action==='storage.set') return data.set(a.key,a.value);
      if(action==='storage.get') return {value:data.get(a.key)};
      if(action==='sessions.list') return {sessions:[{key:'linked'}]};
      if(action==='fn.call') return ({importReply,deliver})[a.name](a.args,ctx);
      assert.fail(action);
    },
    async selection(s){return validateSelection(s,[{id:'codex'}],catalog)},
    async lookup(){return test==='unknown'?null:receipt},
    async start(ref,prompt,settings){
      assert.deepEqual(settings,test==='custom'?chosen:{});
      starts++;
      assert.equal(prompt.includes('授权摘要'),job.route==='linked');
      assert.ok(!prompt.includes('私人请求'));
      if(test==='cancel'||test==='race') data.set('cancel.'+id,true);
      return receipt;
    },
    async call(name,{sessionKey}){
      assert.equal(name,'getHistory');
      if(sessionKey==='linked') return {sessionKey,turns:[{phase:'done',text:'授权摘要',prompt:'私人请求'}]};
      assert.equal(sessionKey,'new');
      if(test==='cancel'&&!stops) return {turns:[{taskId:'task',phase:'running'}]};
      const turns=[{taskId:'task',phase:'done',modelLabel:'实际模型',effort:'low',text:test==='demo'?'{"topics":["离线测试选题"]}':'原报告'}];
      if(test==='resumed') turns.push({taskId:'next'});
      return {sessionKey,turns};
    },
    async stop(r){assert.deepEqual(r,receipt);stops++},
    async archive(key){assert.equal(key,'new');archives++},
    async sleep(){assert.fail('unexpected polling')}
  };
  const resuming=['recovery','unknown'].includes(test);
  const go=()=>execute(job,app,host,new AbortController().signal,{resuming});
  if(test==='missing'||test==='unknown'){await assert.rejects(go());assert.equal(starts,0);continue}
  await go();
  const run=data.get('run.'+id);
  assert.equal(run.actualModel,'实际模型');
  assert.equal(run.actualEffort,'low');
  if(!resuming){
    assert.equal(run.contextCount,job.route==='linked'?1:0);
    assert.ok(run.elapsedMs>=0);
  } else assert.equal(run.elapsedMs,undefined);
  await assert.rejects(go());
  assert.equal(starts,resuming?0:1);
  assert.equal(archives,0);
  if(test!=='cancel') assert.equal(run.archived,false);
  assert.equal(stops,test==='cancel'?1:0);
  const result=data.get('job.'+id).result;
  if(test==='demo') assert.deepEqual(result.topics,['离线测试选题']);
  else assert.equal(result?.reply,test==='cancel'?undefined:'原报告');
}
assert.throws(()=>compose({...base,budget:55},app,''));
assert.match(compose({...base,budget:0.034,domestic:true},app,''),/0\.034/);
const late=new Map([['job.'+id,{...base,kind:'suggest'}],['run.'+id,{phase:'cancelled'}]]);
await assert.rejects(deliver({id,topics:['late']},{space:{storage:late}}),/停止/);
assert.equal(miraPort({}),'4970');
assert.equal(miraPort({MIRASIM_HOST_PORT:'4950'}),'4950');
assert.equal(miraPort({MIRASIM_HOST_PORT:'bad'}),'4970');
assert.equal(miraPort({MIRASIM_HOST_PORT:'99999'}),'4970');
// Follow-up sub-investigation context: bounded digest, focusIndex, ownership, and zero secret leaks.
{
  const parentId='bdt-parent1234567890',childId='bdt-child01234567890';
  const parent={
    id:parentId,owner:'user-1',route:'linked',sourceKey:'secret-session',sourceTitle:'私密会话',
    selection:{agent:'codex',model:'private-model'},budget:1,kind:'investigate',topic:'原调查问题',
    mode:'reviews',days:30,at:Date.now(),
    result:{title:'原报告标题',summary:'原报告摘要',limits:'样本有限',usage:'仅网页',findings:[
      {claim:'第一条发现',sources:[{title:'官网文档',url:'https://example.org/doc',stance:'support',note:'官方说明'}]},
      {claim:'第二条发现',sources:[{title:'失败案例',url:'https://example.net/fail',stance:'counter',note:'踩坑记录'}]}
    ]}
  };
  const makeHost=(store)=>({
    async app(action,a){
      if(action==='storage.set') return store.set(a.key,a.value);
      if(action==='storage.get') return {value:store.get(a.key)};
      if(action==='sessions.list') return {sessions:[]};
      if(action==='fn.call') return ({importReply,deliver})[a.name](a.args,{space:{storage:{get:k=>store.get(k),set:(k,v)=>store.set(k,v)}}});
      assert.fail(action);
    },
    async selection(){return {}},
    async lookup(){return null},
    async start(ref,prompt,_settings,existingSessionKey=''){
      store.set('prompt.'+ref,prompt);
      store.set('reused.'+ref,existingSessionKey);
      return {sessionKey:existingSessionKey||'child-sess',taskId:'child-task'};
    },
    async call(name,{sessionKey}){
      assert.equal(name,'getHistory');
      return {sessionKey,turns:[{taskId:'child-task',phase:'done',text:'追问结果'}]};
    },
    async stop(){},async archive(){},async sleep(){}
  });
  // Archived parent -> falls back to fresh session with bounded parent digest.
  const child={...base,id:childId,owner:'user-1',route:'independent',parentId,focusIndex:1,mode:'verify',days:0,topic:'第二个说法有原文吗？'};
  const store=new Map([['job.'+parentId,parent],['run.'+parentId,{phase:'done',sessionKey:'orig-sess',archived:true}],['job.'+childId,child]]);
  await execute(child,app,makeHost(store),new AbortController().signal);
  const prompt=store.get('prompt.'+childId);
  assert.equal(store.get('reused.'+childId),'');
  assert.equal(Boolean(store.get('run.'+childId).reusedSession),false);
  assert.ok(prompt.includes('第二条发现')&&prompt.includes('https://example.net/fail')&&prompt.includes('踩坑记录'));
  assert.ok(!prompt.includes('第一条发现'));
  assert.ok(!prompt.includes('secret-session')&&!prompt.includes('private-model')&&!prompt.includes('私密会话'));
  assert.equal(store.get('run.'+childId).contextCount,1);
  // Unarchived parent -> continues inside the exact same session without re-sending parent digest.
  const sameId='bdt-same001234567890';
  const sameChild={...child,id:sameId};
  const sSame=new Map([['job.'+parentId,parent],['run.'+parentId,{phase:'done',sessionKey:'orig-sess',archived:false}],['job.'+sameId,sameChild]]);
  await execute(sameChild,app,makeHost(sSame),new AbortController().signal);
  assert.equal(sSame.get('reused.'+sameId),'orig-sess');
  assert.equal(sSame.get('run.'+sameId).reusedSession,true);
  assert.equal(sSame.get('run.'+sameId).archived,false);
  assert.ok(sSame.get('prompt.'+sameId).includes('同一调查会话内继续追问'));
  assert.ok(!sSame.get('prompt.'+sameId).includes('踩坑记录'));
  // Cross-owner parent must be rejected.
  const crossId='bdt-cross01234567890';
  const cross={...child,id:crossId,owner:'user-2'};
  const s2=new Map([['job.'+parentId,parent],['job.'+crossId,cross]]);
  await assert.rejects(execute(cross,app,makeHost(s2),new AbortController().signal),/其他用户/);
  // Out-of-bounds focusIndex must be rejected.
  const badId='bdt-badidx1234567890';
  const bad={...child,id:badId,focusIndex:9};
  const s3=new Map([['job.'+parentId,parent],['job.'+badId,bad]]);
  await assert.rejects(execute(bad,app,makeHost(s3),new AbortController().signal),/有效/);
  // Missing parent must be rejected.
  const missId='bdt-missing123456789';
  const miss={...child,id:missId};
  const s4=new Map([['job.'+missId,miss]]);
  await assert.rejects(execute(miss,app,makeHost(s4),new AbortController().signal),/已移除/);
}
console.log('PASS: independent, linked, isolation, fallback, abort, archive, replay, budget, topic, followup');
