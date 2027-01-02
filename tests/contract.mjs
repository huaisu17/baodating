import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deliver, importReply } from '../pro.mira/functions.js';
const ext=JSON.parse(readFileSync(new URL('../plugin.json',import.meta.url))).extensions['pro.mira'];
const prompts=ext.contributes.apps[0].prompts;
assert.deepEqual(prompts.map(p=>p.id),['suggest','investigate0','domestic34','investigate10','investigate30','investigate100']);
assert.match(prompts[1].prompt,/严禁调用 social_data_call/);
assert.match(prompts[2].prompt,/0\.034 额度/);
assert.ok(prompts.every(p=>p.prompt.length<=4000));
assert.ok(prompts.slice(1).every(p=>p.prompt.includes('bdt_rank_v3')));
assert.ok(prompts.every(p=>p.prompt.includes('spaceAppCall') && p.prompt.includes('deliver') && p.prompt.includes('粘贴导入')));
assert.ok(prompts.slice(1).every(p=>p.prompt.includes('rankEvidence') && p.prompt.includes('data.ranked')));
for(const p of prompts.slice(3)) assert.ok(p.prompt.includes((Number(p.id.slice(11))/100).toFixed(2)+' 额度'));
assert.ok(prompts.every(p=>p.prompt.includes('{selection}') && p.prompt.includes('bdt_report_v3')));
const id='bdt-1234567890';
const data=new Map();
const ctx={space:{storage:{get:async k=>data.get(k),set:async(k,v)=>data.set(k,v)}}};
const job={id,mode:'recent',publicEngine:true,kind:'investigate',topic:'test'};
import {compose} from '../pro.mira/service/runner.mjs';
const extras={...job,id:'bdt-12345678901234567890',repo:'org/repo',feed:'node',days:30,budget:0,domestic:false,counter:true};
const promptFor=opts=>compose({...extras,...opts},'plugin:huaisu17.baodating@mira','');
assert.match(promptFor({}),/"repo":"org\/repo","feed":"node"/);
for(const opts of [{repo:'foo/../bad'},{feed:'http://example.org'},{mode:'deep'},{publicEngine:false}]){
  assert.throws(()=>promptFor(opts));
}
const record=(query,source)=>({query,source,status:'ok',received:3,in_window:2,kept:1});
const audit=['A','B','C'].flatMap(q=>[record(q,'devto'),record(q,'hackernews')]);
audit.push(record(extras.repo,'issues'),record(extras.repo,'releases'),{...record('node','rss'),status:'error:TimeoutError',received:0,in_window:0,kept:0});
const receipt={id:extras.id,methods:['recent'],summary:'样本',usage:'网页',limits:'样本不足',findings:[],audit};
data.set('job.'+extras.id,extras);
for(const bad of [audit.slice(0,-1),[...audit,audit[8]],[...audit.slice(0,-1),record('python','rss')]]){
  await assert.rejects(deliver({...receipt,audit:bad},ctx));
}
assert.equal((await deliver(receipt,ctx)).ok,true);
assert.equal(data.get('job.'+extras.id).result.audit.length,9);
const report={id,methods:['recent'],fallback:'无 Python',summary:'无可靠证据',usage:'网页',limits:'样本不足',findings:[]};
await assert.rejects(deliver(report,ctx));
data.set('job.'+id,{...job,owner:'first'});
await assert.rejects(deliver(report,{...ctx,me:{id:'second'}}),/回传用户/);
assert.equal(data.get('job.'+id).result,undefined);
data.set('job.'+id,job);
await assert.rejects(deliver({...report,fallback:''},ctx));
await assert.rejects(deliver({...report,methods:['deep']},ctx));
await assert.rejects(deliver({...report,audit:[{query:'test',source:'devto',status:'ok',received:1,in_window:2,kept:1}]},ctx));
for (const prompt of prompts.slice(1)) {
  assert.ok(prompt.prompt.includes('scripts/research.py'));
  for(const mode of ['recent','deep','verify','reviews','needs','compare']) {
    const md=readFileSync(new URL('../skills/bdt-'+mode+'/SKILL.md',import.meta.url),'utf8').replaceAll('\r','');
    for (const part of md.split(/\n# [^\n]+\n/)[1].trim().split('\n\n')) assert.ok(prompt.prompt.includes(part));
  }
}
for (const url of ['javascript:alert(1)','data:text/html,abc','file:///etc','https://x@example.org/']) {
  await assert.rejects(deliver({...report,findings:[{claim:'test',sources:[{url}]}]},ctx));
}
assert.equal((await deliver(report,ctx)).ok,true);
await assert.rejects(deliver(report,ctx));
assert.equal(data.get('job.'+id).result.title,'test');
await assert.rejects(importReply({id,reply:'不应覆盖'},ctx));
const pending='bdt-abcdefghij';
await assert.rejects(importReply({id:pending,reply:'未知任务'},ctx));
data.set('job.'+pending,{...job,id:pending,version:3});
for (const reply of ['   ', 'a'.repeat(32001)]) await assert.rejects(importReply({id:pending,reply},ctx));
const reply='已在会话完成\n[原文](https://example.com)';
await importReply({id:pending,reply},ctx);
assert.deepEqual(data.get('job.'+pending).result,{title:job.topic,reply,imported:true});
await assert.rejects(importReply({id:pending,reply:'覆盖'},ctx));
const suggest='bdt-abcdefghik';
data.set('job.'+suggest,{id:suggest,kind:'suggest'});
await importReply({id:suggest,reply:'问题一\n问题二'},ctx);
assert.deepEqual(data.get('job.'+suggest).result.topics,['问题一','问题二']);
console.log('PASS: manifest, unknown id, invalid URLs, empty evidence and duplicate response');
