import assert from 'node:assert/strict';
import {compose} from '../pro.mira/service/runner.mjs';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {deliver,rankEvidence} from '../pro.mira/functions.js';

const id='bdt-12345678901234567890',app='plugin:huaisu17.baodating@mira';
const job={id,kind:'investigate',version:3,mode:'reviews',topic:'AI 会议记录工具',
  days:30,at:Date.parse('2027-01-01T12:00:00Z'),budget:0,domestic:false,counter:true,publicEngine:true,
  sources:'hackernews,devto,openai,crossref',repo:'org/repo',feed:'python'};
const db=new Map();
const ctx={space:{storage:{get:k=>db.get(k),set:(k,v)=>db.set(k,v)}}};
const record=(source,query)=>({source,query,status:'ok',received:4,in_window:3,kept:1});
const audit=['AI','会议工具','meeting'].flatMap(q=>[record('hackernews',q),record('devto',q)]);
audit.push(record('crossref','AI'),record('openai','AI'),record('releases',job.repo),record('issues',job.repo),record('rss',job.feed));
const report={id,methods:['reviews'],summary:'未发现可靠证据',findings:[],usage:'仅网页',limits:'演示',audit};
db.set('job.'+id,{...job});
await rankEvidence({id,rows:[],calls:[]},ctx);
for(const sources of ['',null,'v2ex,v2ex','openai;test','sspai,v2ex,oschina,openai,weekly','bad']){
  assert.throws(()=>compose({...job,sources},app,''),/来源/);
}
for(const mode of ['auto','recent','reviews','verify','needs','deep','compare']){
  const prompt=compose({...job,mode},app,'');
  assert.match(prompt,/--sources/);
  const target=prompt.match(/后台随包脚本唯一位置为 "([^"]+)"/)?.[1];
  assert.ok(target);
  assert.equal(resolve(target.replace(/^\$HOME\//,()=>homedir()+'/')),
    fileURLToPath(new URL('../skills/bdt-recent/scripts/research.py',import.meta.url)));
  assert.ok(!target.includes(homedir().replaceAll('\\','/')));
  assert.match(prompt,/禁止使用全局技能副本/);
  assert.equal(JSON.parse(prompt.split('\n').at(-1)).sources,job.sources);
}
assert.doesNotMatch(compose({...job,publicEngine:false,sources:undefined,repo:'',feed:''},app,''),
  /后台随包脚本唯一位置/);
for(const invalid of [[],audit.slice(1),audit.slice(0,-1),[...audit,audit[0]],
   audit.map(r=>r.source==='openai'?record('crossref','AI'):r),
   audit.map(r=>r.source==='openai'?record('openai','missing'):r)]){
  await assert.rejects(deliver({...report,audit:invalid},ctx));
}
await deliver(report,ctx);
assert.equal(db.get('job.'+id).result.audit.length,11);
db.set('job.'+id,{...job,sources:'v2ex',repo:'',feed:''});
const title='AI 会议记录工具在大型远程会议中的实际使用体验';
const rows=[title,'转载：'+title,title+' 2.0',title+' 2.1'].map((t,i)=>({
  title:t,date:'2027-01-01',url:'https://example'+i+'.org/test'}));
const pool=await rankEvidence({id,rows,calls:[]},ctx);
assert.equal(pool.stats.duplicates,1);
await deliver({...report,audit:[],fallback:'缺少 Python'},ctx);
assert.equal(db.get('job.'+id).result.fallback,'缺少 Python');
console.log('PASS: multi-method sources, bounded receipts, missing runtime and version-aware reposts');
