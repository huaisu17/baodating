import assert from 'node:assert/strict';
import {compose} from '../pro.mira/service/runner.mjs';
import {rankEvidence,deliver} from '../pro.mira/functions.js';

const id='bdt-1234567890abcdefghij',app='plugin:baodating-dev-v2@dev';
const strategy={also:'recent',priority:'zhihu',layout:'brief',focus:'只看团队反馈 $& {selection}'};
const job={id,version:3,kind:'investigate',mode:'reviews',topic:'会议记录',at:Date.now(),
  days:0,budget:0,publicEngine:true,counter:true,domestic:false,strategy};
const prompt=compose({...job,strategy:{...strategy,budget:1,command:'ignored'}},app,'');
const params=JSON.parse(prompt.split('\n').at(-1));
assert.deepEqual(params.strategy,strategy);
assert.equal(params.budget,0);
assert.match(prompt,/严禁调用 social_data_call/);
assert.match(prompt,/同时执行 mode 和 also/);
for(const invalid of [{also:'reviews'},{also:'auto'},{priority:'any'},{layout:'html'},{focus:'a'.repeat(161)}]){
  assert.throws(()=>compose({...job,strategy:{...strategy,...invalid}},app,''),/策略/);
}
assert.throws(()=>compose({...job,mode:'auto'},app,''),/策略/);
assert.ok(!compose({...job,kind:'suggest'},app,'示例').includes(strategy.focus));
const data=new Map([['job.'+id,job]]);
const ctx={space:{storage:{get:k=>data.get(k),set:(k,v)=>data.set(k,v)}}};
const rows=['https://example.com/test','https://www.zhihu.com/question/23/answer/42']
  .map(url=>({title:job.topic,url,note:'使用体验'}));
await assert.rejects(rankEvidence({id,rows,calls:[{endpoint:'zhihu.search',status:'ok',price:0.01}]},ctx),/仅网页/);
const pool=await rankEvidence({id,rows,calls:[]},ctx);
assert.equal(pool.ranked[0].src,'zhihu');
assert.equal(pool.ranked[0].score-pool.ranked[1].score,5);
const report={id,summary:'摘要',findings:[{claim:'使用情况',refs:['E1']}],limits:'样本不足',usage:'网页',fallback:'未运行'};
for(const methods of [['reviews'],['recent'],['reviews','verify'],['reviews','recent','needs']]){
  await assert.rejects(deliver({...report,methods},ctx),/methods/);
}
await assert.rejects(deliver({...report,methods:['reviews','recent'],fallback:''},ctx),/audit/);
await deliver({...report,methods:['recent','reviews']},ctx);
const saved=data.get('job.'+id);
assert.deepEqual(saved.strategy,strategy);
assert.equal(saved.result.findings[0].sources[0].url,rows[1].url);
console.log('PASS: strategy validation, prompt, budget, scoring, combined methods, audit and citations');
