import assert from 'node:assert/strict';
import { rankEvidence, deliver } from '../pro.mira/functions.js';
const id='bdt-ranktest20270101';
let job;
const ctx={space:{storage:{
  get:async key=>key==='job.'+id?{value:job}:null,
  set:async (key,value)=>{assert.equal(key,'job.'+id);job=value;}
}}};
function reset(overrides={}){
  job={id,at:Date.parse('2027-01-01T08:00:00Z'),kind:'investigate',mode:'reviews',
    version:3,topic:'AI 会议记录',days:30,budget:0.034,domestic:true,...overrides};
}
const calls=['xiaohongshu','zhihu','bilibili'].map((p,i)=>({
  endpoint:p+'.search',price:i?0.002:0.03,status:'ok'
}));
const title='AI 会议记录工具怎么选？';
const answer='https://www.zhihu.com/question/123456/answer/2114646869611655864';
const rows=[
  {model_type:'note',note:{title:'会议记录工具如何节约时间',id:'abcdef1234567890abcdef12',
    time:1798781697,liked_count:22,comments_count:6,user:{name:'private'}}},
  {object:{type:'answer',title,url:answer,created_time:1798781697,voteup_count:4,excerpt:'<p>摘要</p>'}},
  {object:{type:'answer',title,url:answer+'9',created_time:1798781697}},
  {type:'video',bvid:'BV1up2az6Exo',title:'<em>会议记录</em>实操演示',pubdate:1798781697,like:300,review:23},
  {type:'ketang',title:'课程',url:'https://example.com/sale',date:'2027-01-01'},
  {title:'转载',url:answer+'?utm_source=a',date:'2027-01-01'},
  {title:'旧帖',url:'https://example.org/old',date:'2026-12-02'},
  {title:'未来',url:'https://example.org/new',date:'2027-01-02'},
  {title:'无日期',url:'https://example.org/nodate'},
  {title:'恶意',url:'https://bad@www.zhihu.com/question/1',date:'2027-01-01'},
  {title:'临界日期',url:'https://example.org/edge?access_token=private',date:'2026-12-03'},
  {title:'跨站搬运标题需要保留单份证据',url:'https://one.example/repost',date:'2026-12-25'},
  {title:'跨站搬运标题需要保留单份证据',url:'https://two.example/repost',date:'2026-12-26'},
];
const report={id,methods:['reviews'],summary:'测试',limits:'示例',usage:'合计 0.034',findings:[]};
const run=(xs=rows,log=calls)=>rankEvidence({id,rows:xs,calls:log},ctx);
reset();
await assert.rejects(deliver(report,ctx));
await assert.rejects(run([],[]));
await assert.rejects(run([],calls.concat(calls[0])));
await assert.rejects(run(Array(91).fill(rows[0])));
const pool=await run();
assert.deepEqual(pool.stats,{submitted:13,invalid:2,undated:1,outside:2,duplicates:2,unique:6});
assert.equal(pool.estimated,0.034);
assert.equal(pool.over,false);
assert.ok(!JSON.stringify(pool).includes('private'));
assert.equal(pool.ranked.filter(x=>x.src==='zhihu').length,2);
assert.equal(pool.ranked.find(x=>x.src==='bilibili').title,'会议记录实操演示');
assert.equal(pool.ranked.find(x=>x.src==='xiaohongshu').likes,22);
assert.ok(pool.ranked.some(x=>x.url===answer));
assert.deepEqual(await run([]),pool);
await assert.rejects(deliver({...report,findings:[{claim:'错引',refs:['E45']}]},ctx));
await deliver({...report,findings:[{claim:'示例',refs:['E1','E1']}]},ctx);
assert.equal(job.result.findings[0].sources.length,1);
assert.equal(job.result.findings[0].sources[0].url,pool.ranked[0].url);
assert.ok(!job.pool);
await assert.rejects(run());
reset();
const fallback=await run([],calls.map(x=>({...x,status:'skipped',price:0})));
assert.equal(fallback.estimated,0);
await deliver({...report,usage:'无权限'},ctx);
reset();
assert.ok((await run([],calls.map(c=>({...c,price:0.02})))).over);
reset({budget:0,domestic:false});
await assert.rejects(run());
assert.equal((await run(rows,[])).estimated,0);
console.log('PASS: 3 platforms, date and URL filters, cross-posts, citations, costs, fallback, retry');
