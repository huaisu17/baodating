import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deliver } from '../pro.mira/functions.js';
const ext=JSON.parse(readFileSync(new URL('../plugin.json',import.meta.url))).extensions['pro.mira'];
const prompts=ext.contributes.apps[0].prompts;
assert.deepEqual(prompts.map(p=>p.id),['suggest','investigate0','investigate10','investigate30','investigate100']);
assert.match(prompts[1].prompt,/严禁调用 social_data_call/);
for(const p of prompts.slice(2)) assert.ok(p.prompt.includes((Number(p.id.slice(11))/100).toFixed(2)+' 额度'));
assert.ok(prompts.every(p=>p.prompt.includes('{selection}') && p.prompt.includes('bdt_report')));
const id='bdt-1234567890';
const data=new Map();
const ctx={space:{storage:{get:async k=>data.get(k),set:async(k,v)=>data.set(k,v)}}};
const job={id,kind:'investigate',topic:'test'};
const report={id,summary:'无可靠证据',usage:'网页',limits:'样本不足',findings:[]};
await assert.rejects(deliver(report,ctx));
data.set('job.'+id,job);
for (const url of ['javascript:alert(1)','data:text/html,abc','file:///etc','https://x@example.org/']) {
  await assert.rejects(deliver({...report,findings:[{claim:'test',sources:[{url}]}]},ctx));
}
assert.equal((await deliver(report,ctx)).ok,true);
await assert.rejects(deliver(report,ctx));
assert.equal(data.get('job.'+id).result.title,'test');
console.log('PASS: manifest, unknown id, invalid URLs, empty evidence and duplicate response');
