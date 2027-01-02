import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {reviewTopic} from '../pro.mira/service/follow.mjs';
import {compose} from '../pro.mira/service/runner.mjs';

const reportDelta=runInNewContext(readFileSync(new URL('../pro.mira/ui/tracking.js',import.meta.url),'utf8')+'\nreportDelta',{URL});
const item=(claim,url)=>({claim,sources:[{url:'https://example.org/'+url}]});
const before=[item('发布了更新。','a?utm_source=u'),item('收费 10 元','b'),item('停止维护','c')];
const after=[item('发布了更新','a#top'),item('收费 20 元','b'),item('增加了免费版','d')];
const diff=reportDelta(before,after);
assert.equal(diff.changed.length,1);
assert.equal(diff.changed[0].before.claim,'收费 10 元');
assert.equal(diff.fresh[0].claim,'增加了免费版');
assert.equal(diff.missing,1);
assert.equal(diff.links.length,1);
assert.equal(reportDelta(after,after).fresh.length,0);
assert.equal(reportDelta(after,after).unchanged,true);
assert.equal(reportDelta([],[]).unchanged,false);
assert.equal(reportDelta(before.slice(0,1),after.slice(0,1)).unchanged,true);
assert.equal(diff.removed.length,1);
assert.equal(diff.changed[0].flags[0],'数字变化');
const negative=reportDelta([item('可以使用','x')],[item('不可以使用','x')]);
assert.equal(negative.changed[0].flags[0],'否定表述变化');
const role=stance=>({claim:'主张',sources:[{url:'https://example.org',stance}]});
const flip=reportDelta([role('support')],[role('counter')]);
assert.equal(flip.unchanged,false);
assert.match(flip.evidence[0].label,/立场变化/);
const swap=reportDelta([item('甲','a'),item('乙','b')],[item('甲','b'),item('乙','a')]);
assert.equal(swap.evidence.length,2);
assert.equal(swap.unchanged,false);
const pair={claim:'两个来源',sources:[...before[0].sources,...before[1].sources]};
assert.equal(reportDelta([before[0],pair],[{...pair,claim:'改写'}]).changed[0].before,pair);

const day=86400000,origin=Date.now(),id='bdt-12345678901234567890';
const plan={id,owner:'user',revision:'r1',interval:7,changed:origin,auto:false,
  topic:'功能追踪',mode:'recent',days:30,counter:true,sourceKey:'secret',budget:1,publicEngine:true,
  selection:{agent:'private'},base:'bdt-abcdef1234567890'};
const data=new Map([['watch.'+id,plan]]);
const host={async app(name,{key,value}){
  if(name==='storage.get') return {value:data.get(key)};
  if(name==='storage.set') return data.set(key,value);
  if(name==='storage.remove') return data.delete(key);
  assert.fail(name);
}};
const requests=[];
const args={id,owner:plan.owner,appId:'plugin:baodating-dev-v2@dev',revision:'r1',previous:'',automatic:true};
const submit=async key=>{
  const job=data.get('job.'+key);
  requests.push(key);
  assert.equal(job.route,'independent');
  assert.equal(job.budget,0);
  assert.equal(job.publicEngine,false);
  assert.equal(job.sourceKey,undefined);
  assert.equal(job.selection,undefined);
  assert.match(compose(job,args.appId,''),/严禁调用 social_data_call/);
  data.set('run.'+key,{phase:'running'});
};
const run=(days,extra={})=>reviewTopic({...args,...extra},host,new AbortController().signal,submit,origin+days*day);
const finish=key=>{
  data.get('job.'+key).result={findings:after};
  data.set('run.'+key,{phase:'done'});
};
await assert.rejects(run(8),/未开启/);
plan.auto=true;
await assert.rejects(run(6),/尚未到期/);
await assert.rejects(run(7,{owner:'other'}),/已变化/);
const simultaneous=await Promise.allSettled([run(22),run(22)]);
assert.equal(simultaneous.filter(r=>r.status==='fulfilled').length,1);
assert.equal(requests.length,1);
assert.equal(data.get('job.'+requests[0]).baseline,plan.base);
await assert.rejects(run(22),/已变化/);
args.previous=requests[0];
await assert.rejects(run(23),/尚未到期/);
await assert.rejects(run(29),/仍在执行/);
finish(args.previous);
for(const days of [29,36]){
  const {id:key}=await run(days);
  assert.equal(data.get('job.'+key).baseline,args.previous);
  args.previous=key;
  finish(key);
}
await assert.rejects(run(44),/次数已用完/);
assert.equal(requests.length,3);
const manual=await run(44,{automatic:false});
assert.equal(data.get('pulse.'+id).used,3);
data.set('run.'+manual.id,{phase:'failed',uncertain:true});
args.previous=manual.id;
await assert.rejects(run(45,{automatic:false}),/核对/);
plan.revision='r2';
await assert.rejects(run(55),/已变化/);
args.revision=plan.revision;
data.set('run.'+manual.id,{phase:'failed'});
await assert.rejects(run(55),/手动复查/);
const retry=await run(55,{automatic:false});
assert.equal(data.get('job.'+retry.id).baseline,requests[2]);
data.delete('watch.'+id);
await assert.rejects(run(80),/已变化/);

// Invalid mode/days/strategy must fail before mutating jobs or cursor.
const badId='bdt-99999999999999999999';
data.set('watch.'+badId,{...plan,id:badId,mode:'bogus',revision:'rb1'});
await assert.rejects(reviewTopic({id:badId,owner:plan.owner,appId:args.appId,revision:'rb1',previous:'',automatic:false},host,new AbortController().signal,submit,origin+10*day),/已变化/);
assert.equal(data.has('pulse.'+badId),false);
data.set('watch.'+badId,{...plan,id:badId,mode:'auto',days:30,strategy:{also:'deep',priority:'',layout:'standard',focus:''},revision:'rb2'});
await assert.rejects(reviewTopic({id:badId,owner:plan.owner,appId:args.appId,revision:'rb2',previous:'',automatic:false},host,new AbortController().signal,submit,origin+10*day),/策略无效/);
assert.equal(data.has('pulse.'+badId),false);

// Pre-abort or pre-admission submit error must roll back cursor & drop orphan job.
const rbId='bdt-88888888888888888888';
const rbPlan={...plan,id:rbId,revision:'rr1',auto:true};
const rbCursor={last:'',base:plan.base,revision:'rr1',used:1,at:origin};
data.set('watch.'+rbId,rbPlan);
data.set('pulse.'+rbId,rbCursor);
const jobsBefore=[...data.keys()].filter(k=>k.startsWith('job.')).length;
const aborted=new AbortController();
aborted.abort();
await assert.rejects(reviewTopic({id:rbId,owner:plan.owner,appId:args.appId,revision:'rr1',previous:'',automatic:true},host,aborted.signal,submit,origin+10*day),/未提交/);
assert.deepEqual(data.get('pulse.'+rbId),rbCursor);
assert.equal([...data.keys()].filter(k=>k.startsWith('job.')).length,jobsBefore);
await assert.rejects(reviewTopic({id:rbId,owner:plan.owner,appId:args.appId,revision:'rr1',previous:'',automatic:true},host,new AbortController().signal,async()=>{throw Error('queue closed')},origin+10*day),/queue closed/);
assert.deepEqual(data.get('pulse.'+rbId),rbCursor);
assert.equal([...data.keys()].filter(k=>k.startsWith('job.')).length,jobsBefore);

// Post-admission error (run.<jobId> exists) must keep cursor and record error.<jobId>.
let createdJob='';
await assert.rejects(reviewTopic({id:rbId,owner:plan.owner,appId:args.appId,revision:'rr1',previous:'',automatic:true},host,new AbortController().signal,async jid=>{createdJob=jid;data.set('run.'+jid,{phase:'starting'});throw Error('late fail')},origin+10*day),/late fail/);
assert.equal(data.get('pulse.'+rbId).last,createdJob);
assert.equal(data.get('pulse.'+rbId).used,2);
assert.equal(data.get('error.'+createdJob),'late fail');
console.log('PASS: due dates, limits, deduplication, pause, history, isolation, rollback and report changes');
