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
  assert.equal(archives,test==='resumed'?0:1);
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
console.log('PASS: independent, linked, isolation, fallback, abort, archive, replay, budget, topic');
