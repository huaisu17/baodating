import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rankEvidence,deliver} from '../pro.mira/functions.js';

const ext=JSON.parse(readFileSync(new URL('../plugin.json',import.meta.url))).extensions['pro.mira'];
const fields=name=>ext.contributes.tools.find(tool=>tool.name===name).input.properties;
assert.ok(fields('bdt_rank_v3').rows.items.properties.sourceType);
for(const key of ['supportRefs','counterRefs']){
  assert.ok(fields('bdt_report_v3').findings.items.properties[key]);
  assert.ok(ext.contributes.apps[0].prompts.slice(1).every(p=>p.prompt.includes(key)));
}
const id='bdt-evidence110',key='job.'+id;
const data=new Map([[key,{id,kind:'investigate',topic:'会议工具',mode:'reviews',version:3,at:Date.now(),days:0}]]);
const ctx={space:{storage:data}};
const pool=await rankEvidence({id,calls:[],rows:['official','paper','experience','media','social','invented'].map(
  (sourceType,i)=>({title:'资料'+i,sourceType,url:'https://example.org/'+i})
)},ctx);
assert.deepEqual(pool.ranked.map(s=>s.sourceType),['official','paper','experience','media','social','other']);
const report={id,summary:'演示',methods:['reviews'],usage:'离线',limits:'演示'};
const finding={claim:'演示',refs:['E1','E2','E3'],supportRefs:['E1'],counterRefs:['E2']};
for(const wrong of [{counterRefs:['E1']},{supportRefs:['E4']},{refs:['E1','E2','E3','E4']},
  {refs:['E1','E2','E8']},{supportRefs:'E1'},{counterRefs:[{}]}]){
  await assert.rejects(deliver({...report,findings:[{...finding,...wrong}]},ctx));
  assert.equal(data.get(key).result,undefined);
}
await deliver({...report,findings:[finding,{...finding,supportRefs:['E2'],counterRefs:['E1']},
  {claim:'旧协议',refs:['E3']} ]},ctx);
const [a,b,c]=data.get(key).result.findings;
assert.deepEqual(a.sources.map(s=>s.stance),['support','counter','unknown']);
assert.equal(b.sources[0].stance,'counter');
assert.equal(a.sources[0].sourceType,'official');
assert.equal(c.sources[0].stance,'unknown');
assert.equal(pool.ranked[0].stance,undefined);
console.log('PASS: evidence schema, conflicting roles, foreign refs, stable per-claim roles and old reports');
