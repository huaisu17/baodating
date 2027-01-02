import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {ResearchQueue} from '../pro.mira/service/queue.mjs';
import {admission,execute} from '../pro.mira/service/runner.mjs';
import {importReply} from '../pro.mira/functions.js';

const appId='plugin:baodating-dev-v2@dev',owner='tester',key='local';
const ids=Array.from({length:10},(_,i)=>'bdt-1234567890'+i);
const data=new Map(),starts=[],stops=[],gates=new Map();
let concurrent=0,peak=0;
for(const id of ids){
  data.set('job.'+id,{id,owner,at:Date.now(),route:'independent',kind:'investigate',topic:'测试',
    mode:'deep',days:30,budget:0,publicEngine:false,domestic:false,counter:false});
}
const ctx={space:{storage:{get:k=>data.get(k),set:(k,v)=>data.set(k,v)}}};
const host={
  async app(action,args){
    if(action==='storage.get') return {value:data.get(args.key)};
    if(action==='storage.set') return data.set(args.key,args.value);
    if(action==='fn.call') return importReply(args.args,ctx);
    assert.fail(action);
  },
  async start(id){
    starts.push(id);
    if(id===ids[7]) throw Error('模拟启动回执丢失');
    peak=Math.max(peak,++concurrent);
    return {sessionKey:id,taskId:id};
  },
  async call(name,{sessionKey:id}){
    assert.equal(name,'getHistory');
    if(gates.has(id)) await gates.get(id).promise;
    const phase=id===ids[5]&&!stops.includes(id)?'running':'done';
    if(phase==='done') concurrent--;
    return {sessionKey:id,turns:[{taskId:id,phase,text:'原文',error:id===ids[2]}]};
  },
  async archive(){assert.fail('must not auto-archive on completion')},
  async stop(r){stops.push(r.taskId)},
  async sleep(){assert.fail('unexpected polling')}
};
const state=i=>data.get('run.'+ids[i]);
const item=(i,continuing=false)=>admission({appId,owner,id:ids[i]},host,continuing,async()=>{});
const until=async ok=>{
  for(let i=0;i<300&&!ok();i++) await delay(10);
  assert.ok(ok());
};
const hold=i=>{
  let release;
  const promise=new Promise(resolve=>{release=resolve});
  gates.set(ids[i],{promise,release});
  return release;
};
const q=new ResearchQueue();
const release=hold(0);
await Promise.all([0,1,2,3].map(i=>q.submit(key,item(i))));
await until(()=>state(0)?.phase==='running');
assert.deepEqual(starts,[ids[0]]);
assert.deepEqual(q.ids(key),ids.slice(0,4));
assert.equal(state(1).phase,'queued');
await assert.rejects(q.submit(key,item(1)),/已在队列/);
await assert.rejects(importReply({id:ids[1],reply:'误回传'},ctx),/排队/);
await q.cancel(key,ids[1]);
assert.equal(state(1).phase,'cancelled');
release();
await until(()=>!q.ids(key).length);
assert.deepEqual(starts,[ids[0],ids[2],ids[3]]);
assert.equal(state(2).phase,'failed');
assert.equal(state(3).phase,'done');
assert.equal(peak,1);
await assert.rejects(q.submit(key,item(0,true)),/待处理调查/);
await assert.rejects(q.submit(key,item(1,true)),/执行记录/);
const unblock=hold(4);
await q.submit(key,item(4));
await q.submit(key,item(5));
q.close();
unblock();
await until(()=>!q.ids(key).length);
assert.equal(state(5).phase,'queued');
await assert.rejects(execute(data.get('job.'+ids[5]),appId,host,new AbortController().signal,{resuming:true}),/尚未启动/);
data.get('job.'+ids[5]).at-=3600000;
const next=new ResearchQueue();
const finish=hold(5);
await next.submit(key,item(5,true));
await until(()=>state(5).phase==='running');
await next.cancel(key,ids[5]);
finish();
await until(()=>!next.ids(key).length);
assert.deepEqual(stops,[ids[5]]);
assert.equal(state(5).phase,'cancelled');
assert.equal(starts.filter(id=>id===ids[5]).length,1);
data.set('cancel.'+ids[6],true);
await assert.rejects(next.submit(key,item(6)),/取消/);
assert.ok(!starts.includes(ids[6]));
await next.submit(key,item(7));
await next.submit(key,item(8));
await until(()=>!next.ids(key).length);
assert.equal(state(7).uncertain,true);
assert.equal(state(8).phase,'queued');
assert.ok(!starts.includes(ids[8]));
console.log('PASS: FIFO, no duplicates, failure isolation, callback guard, pause, recovery and cancellation');
