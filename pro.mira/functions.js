// A single result key per request prevents one conversation replacing another.
const clean = (s, n = 400) => typeof s === 'string' ? s.trim().slice(0,n) : '';
const list = (a,n) => Array.isArray(a) ? a.slice(0,n) : [];
function source(s) {
  const url = clean(s?.url, 1200);
  if (!/^https?:\/\/[^/\s@\\]+(?:[/?#][^\s\\]*)?$/i.test(url)) return null;
  return {url, title:clean(s.title,150) || url, date:clean(s.date,35), note:clean(s.note,220)};
}
function execution(job,a) {
  const known=['recent','deep','reviews','compare','needs','verify'];
  const methods=[...new Set(list(a.methods,2))];
  const expected=[job.mode,job.strategy?.also].filter(Boolean);
  if (!methods.length || methods.length!==a.methods.length || methods.some(id=>!known.includes(id)) ||
      (job.mode!=='auto' && (methods.length!==expected.length || expected.some(id=>!methods.includes(id))))) {
    throw Error('请用 methods 数组回传实际方法编号，手选方法须完整匹配 '+expected.join('、'));
  }
  if (!methods.includes('recent')&&!job.sources) return {methods};
  if (!job.publicEngine) return {methods,fallback:'本次未启用公开源脚本'};
  // Two keyword sources x three terms, two single requests, repository pair and one release feed.
  const selected=(job.sources??'hackernews,devto').split(',');
  const repeated=selected.filter(s=>['hackernews','devto'].includes(s));
  const once=selected.filter(s=>!repeated.includes(s));
  const allowed=[...selected,'releases','issues','rss'];
  if(Array.isArray(a.audit)&&a.audit.length>11) throw Error('公开源回执超过 11 条');
  const audit=list(a.audit,11).map(row=>{
    const query=clean(row?.query,140);
    if (!query || !allowed.includes(row.source) ||
        !/^(ok|partial|error(:[A-Za-z]+)?)$/.test(row.status) ||
        ![row.received,row.in_window,row.kept].every(n=>Number.isInteger(n)&&n>=0&&n<=10000) ||
        row.received<row.in_window || row.in_window<row.kept) throw Error('请原样提供脚本 audit');
    const {source,status,received,in_window,kept}=row;
    return {query,source,status,received,in_window,kept};
  });
  if (audit.length) {
    const base=audit.filter(r=>repeated.includes(r.source));
    const terms=new Set(base.map(r=>r.query));
    if(repeated.length&&(!terms.size||terms.size>3)) throw Error('请提供 1 至 3 组关键词的运行记录');
    for (const q of terms) {
      const rows=base.filter(r=>r.query===q);
      if(rows.length!==repeated.length||new Set(rows.map(r=>r.source)).size!==repeated.length) throw Error('关键词来源回执不完整');
    }
    const single=audit.filter(r=>once.includes(r.source));
    if(single.length!==once.length||new Set(single.map(r=>r.source)).size!==once.length||
       single.some(r=>r.query!==single[0].query||(terms.size&&!terms.has(r.query)))) throw Error('公开源回执与本次组合不一致');
    for(const [src,expected] of [['releases',job.repo],['issues',job.repo],['rss',job.feed]]){
      const records=audit.filter(row=>row.source===src);
      if(records.length!==(expected?1:0)||(expected&&records[0].query!==expected)) throw Error('附加来源回执与本次设置不一致');
    }
    return {methods,audit};
  }
  if (!clean(a.fallback)) throw Error('请回传 last30days 脚本的 audit，未运行请填写 fallback');
  return {methods,fallback:clean(a.fallback,220)};
}
// Accept compact agent rows or individual records from Mira search responses.
// No credentials, user profiles, query strings from social URLs, or raw responses are retained.
const CN = ['xiaohongshu','zhihu','bilibili'];
function plain(value,n) {
  return clean(value,n*3).replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ')
    .replace(/&amp;/g,'&').replace(/\s+/g,' ').trim().slice(0,n);
}
function day(value){
  if (/^\d{10}(\d{3})?$/.test(String(value))) {
    const ms=Number(value)*(String(value).length===10?1000:1);
    return new Date(ms+28800000).toISOString().slice(0,10);
  }
  const iso=clean(value,10);
  if (!/^\d{4}-\d\d-\d\d$/.test(iso)) return '';
  const epoch=Date.parse(iso+'T00:00:00Z');
  return Number.isFinite(epoch) && new Date(epoch).toISOString().slice(0,10)===iso ? iso : '';
}
function count(value){
  const num=Number(value);
  return Number.isSafeInteger(num) && num>=0 && num<1e13?num:0;
}
function canonical(url){
  const m=/^https?:\/\/([a-z0-9.-]+)(\/[^?#\s\\]*)?(\?[^#\s\\]*)?(?:#[^\s\\]*)?$/i.exec(url);
  if (!m || !m[1].includes('.') || m[1].includes('..')) return null;
  const host=m[1].toLowerCase(), path=m[2]||'/';
  const query=(m[3]||'').slice(1).split('&').filter(s=>s && !/^(utm_\w+|spm|from|fbclid|gclid|xsec_token|token|access_token|api_key|signature|auth)=/i.test(s));
  const site=d=>host===d || host.endsWith('.'+d);
  if (site('xiaohongshu.com')){
    const note=/^\/(?:explore|discovery\/item|search_result)\/([a-z0-9]{16,40})\/?$/i.exec(path);
    return note && ['xiaohongshu','https://www.xiaohongshu.com/explore/'+note[1]];
  }
  if (site('zhihu.com')){
    if (/^\/p\/\d+\/?$/.test(path)) return ['zhihu','https://zhuanlan.zhihu.com'+path.replace(/\/$/,'')];
    return /^\/question\/\d+(?:\/answer\/\d+)?\/?$/.test(path) && ['zhihu','https://www.zhihu.com'+path.replace(/\/$/,'')];
  }
  if (site('bilibili.com')){
    const video=/^\/video\/(BV[a-zA-Z0-9]{10}|av\d+)\/?$/.exec(path);
    return video && ['bilibili','https://www.bilibili.com/video/'+video[1]];
  }
  return [site('dev.to')?'devto':site('news.ycombinator.com')?'hackernews':'web',
    url.split(':')[0].toLowerCase()+'://'+host+path+(query.length?'?'+query.join('&'):'')];
}
function normalizeRow(row){
  if (!row || typeof row!=='object' || row.type==='ketang') return null;
  const v=row.object || (typeof row.note==='object' && row.note) || row;
  let url=clean(v.url||v.share_url||v.arcurl,1200);
  if (/^BV[a-zA-Z0-9]{10}$/.test(v.bvid)) url='https://www.bilibili.com/video/'+v.bvid;
  if (row.model_type==='note' && /^[a-f0-9]{24}$/i.test(v.id)) url='https://www.xiaohongshu.com/explore/'+v.id;
  const link=canonical(url);
  const title=plain(v.title||v.question?.title||v.desc,140);
  if (!link || !title) return null;
  const [origin,href]=link;
  const hn=canonical(clean(v.discussion,180));
  const src=hn && hn[0]==='hackernews' && origin==='web'?'hackernews':origin;
  const type=row.sourceType;
  const sourceType=['official','paper','experience','media','social','other'].includes(type)?type:'other';
  return {src,url:href,title,sourceType,date:day(v.date||v.time||v.created_time||v.pubdate),
    note:plain(v.note||v.desc||v.excerpt||v.description||v.text,160),
    likes:count(v.likes??v.liked_count??v.voteup_count??v.like??v.engagement?.points??v.engagement?.reactions),
    comments:count(v.comments??v.comments_count??v.comment_count??v.review??v.engagement?.comments)};
}
function terms(s) {
  const tokens=new Set();
  for (const word of s.toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]+/g)||[]) {
    if (/^[a-z0-9]/.test(word) || word.length===1) tokens.add(word);
    else for(let i=1;i<word.length;i++) tokens.add(word.slice(i-1,i+1));
  }
  return tokens;
}
function overlap(left,right){
  let n=0;
  for(const word of left) if(right.has(word)) n++;
  return n;
}
function receipts(calls,job){
  if (!Array.isArray(calls) || calls.length>8) throw Error('调用记录上限为 8 条');
  const endpoints=new Set();
  let total=0;
  const log=calls.map(c=>{
    const endpoint=clean(c?.endpoint,64), state=c?.status;
    if (!/^[a-z0-9_.-]+$/.test(endpoint) || !['ok','empty','error','skipped'].includes(state)
        || !Number.isFinite(c.price) || c.price<0 || c.price>100) throw Error('请核对端点、价格和状态');
    if (job.domestic && (!CN.some(p=>endpoint===p+'.search') || endpoints.has(endpoint)))
      throw Error('三站模式每个搜索端点只记录一次');
    endpoints.add(endpoint);
    if(state==='ok') total+=Math.round(c.price*1e6);
    return {endpoint,status:state,price:c.price};
  });
  if (!job.budget && log.length) throw Error('仅网页模式不能包含付费调用记录');
  if (job.domestic && endpoints.size!==3) throw Error('请列出三站状态，未调用填 skipped 和价格 0');
  return {calls:log,estimated:total/1e6,over:total>Math.round((job.budget||0)*1e6)};
}
function rankRows(rows,job,calls) {
  if(!Array.isArray(rows) || rows.length>90) throw Error('请提供最多 90 条候选');
  const bill=receipts(calls,job);
  const until=Date.parse(day(job.at)+'T00:00:00Z');
  const query=terms(job.topic);
  const stats={submitted:rows.length,invalid:0,undated:0,outside:0,duplicates:0,unique:0};
  const byUrl=new Map(), maxima=new Map();
  for (const raw of rows) {
    const v=normalizeRow(raw);
    if (!v) {stats.invalid++; continue}
    if (!v.date && job.days) {stats.undated++; continue}
    const age=v.date?(until-Date.parse(v.date+'T00:00:00Z'))/86400000:null;
    if (age!==null && (age<0 || (job.days && age>=job.days))) {stats.outside++;continue}
    const interest=Math.log1p(v.likes+v.comments*2);
    const coverage=t=>overlap(query,terms(t))/Math.max(1,query.size);
    const titleTerms=terms(v.title);
    const precision=overlap(query,titleTerms)/Math.max(1,titleTerms.size);
    const match=0.55*coverage(v.title)+0.25*coverage(v.title+' '+v.note)+0.20*Math.sqrt(precision);
    const fresh=age===null?0:1-Math.min(1,age/(job.days||180));
    const base=0.7*match+0.2*fresh;
    const old=byUrl.get(v.url);
    if(old){
      stats.duplicates++;
      if(old.base>base || (old.base===base && old.interest>=interest)) continue;
    }
    byUrl.set(v.url,{v,base,interest});
  }
  for(const {v,interest} of byUrl.values()) maxima.set(v.src,Math.max(maxima.get(v.src)||0,interest));
  const priority=job.strategy?.priority;
  const ordered=[...byUrl.values()].map(({v,base,interest})=>{
    const score=base+0.1*interest/(maxima.get(v.src)||1);
    return {...v,score:Math.round(priority?95*score+(v.src===priority?5:0):100*score)};
  }).sort((a,b)=>b.score-a.score || b.date.localeCompare(a.date));
  const groups=[];
  for (const row of ordered) {
    const distinct=(row.src==='zhihu' && row.url.includes('/answer/'))||
      /^https?:\/\/(?:github\.com\/[^/]+\/[^/]+\/(?:issues|releases)\/|doi\.org\/)/i.test(row.url);
    const headline=row.title.toLowerCase().replace(/^(?:【转载】|转载[：:]|转自[：:]|\[转载\])\s*/,'').replace(/\s+/g,'');
    // Do not group nearly identical announcements with different versions or polarity.
    const markers=(headline.match(/\d+(?:\.\d+)*|不|无|未|没有|否|never|not/g)||[]).join('|');
    const tokens=terms(row.title);
    const same=groups.find(g=>{
      if (distinct || g.distinct || markers!==g.markers) return false;
      if(headline.length>=12&&headline===g.headline&&row.url.split('/')[2]!==g.row.url.split('/')[2]) return true;
      const n=overlap(tokens,g.tokens);
      return n>=7 && n/(tokens.size+g.tokens.size-n)>=0.88;
    });
    if (same) {stats.duplicates++;same.copies++;continue}
    groups.push({row,tokens,distinct,headline,markers,copies:0});
  }
  stats.unique=groups.length;
  // Reserve one candidate per channel before filling the remaining slots by score.
  const first=new Map();
  for (const g of groups) if (!first.has(g.row.src)) first.set(g.row.src,g);
  const keep=new Set(first.values());
  // Reserve up to half the shortlist for high-scoring articles from different domains.
  const host=g=>g.row.url.split('/')[2].replace(/^www\./,'');
  const domains=new Set([...keep].map(host));
  const cutoff=(groups[11]?.row.score||0)-8;
  for(const g of groups){
    if(keep.size>=6||g.row.score<cutoff) break;
    if(!domains.has(host(g))){keep.add(g);domains.add(host(g))}
  }
  for (const g of groups) if (keep.size<12) keep.add(g);
  const ranked=groups.filter(g=>keep.has(g)).map(({row,copies},i)=>({...row,ref:'E'+(i+1),copies}));
  return {...bill,stats,ranked};
}
async function pending(a,ctx){
  if (!/^bdt-[a-z0-9]{10,40}$/.test(a?.id || '')) throw Error('请求编号无效');
  const key='job.'+a.id;
  const storage=ctx.space.storage;
  const raw=await storage.get(key);
  const job=raw?.value ?? raw;
  if (!job || job.id!==a.id || job.result) throw Error('请求不在等待中，请直接在会话展示结果');
  if(job.owner&&ctx.me?.id&&ctx.me.id!==job.owner) throw Error('回传用户与任务不匹配');
  if(job.route){
    const state=await storage.get('run.'+a.id);
    if((state?.value??state)?.phase==='queued') throw Error('任务仍在排队，暂不接收回传');
    if(['stopping','cancelled'].includes((state?.value??state)?.phase)) throw Error('任务已请求停止，不再接收回传');
  }
  return {job,key,storage};
}
export async function rankEvidence(a,ctx) {
  const {job,key,storage}=await pending(a,ctx);
  if(job.kind!=='investigate') throw Error('选题不支持检索');
  // Ref numbers already issued for this job must remain stable across retries.
  if(job.pool) return job.pool;
  const pool=rankRows(a.rows,job,a.calls||[]);
  await storage.set(key,{...job,pool});
  return pool;
}
// Only the panel imports a pasted response. Preserve the original text without
// turning it into ranked evidence, execution receipts or a new research run.
export async function importReply(a,ctx) {
  const {job,key,storage}=await pending(a,ctx);
  const reply=typeof a.reply==='string'?a.reply.trim():'';
  if (!reply || reply.length>32000) throw Error('请粘贴 1 至 32000 字的会话回答');
  let result;
  if (job.kind==='suggest') {
    const topics=reply.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if (topics.length>3 || topics.some(t=>t.length>160)) throw Error('请提供 1 至 3 个选题，每行一个，最多 160 字');
    result={topics,imported:true};
  } else {
    result={title:job.topic,imported:true,reply};
  }
  await storage.set(key,{...job,result});
  return {ok:true,id:job.id};
}
function references(f,job) {
  if (!job.pool) return list(f?.sources,3).map(source).filter(Boolean);
  const ids=key=>{
    const value=f?.[key]??[];
    if(!Array.isArray(value)||value.some(id=>typeof id!=='string')) throw Error(key+' 须为证据编号数组');
    return new Set(value);
  };
  const refs=[...ids('refs')],support=ids('supportRefs'),counter=ids('counterRefs');
  if(refs.length>3) throw Error('每条发现最多引用 3 个不同编号');
  for(const id of [...support,...counter]){
    if(!refs.includes(id)) throw Error('支持和反例编号必须属于该发现的 refs');
    if(support.has(id)&&counter.has(id)) throw Error('同一发现的支持与反例编号不能重叠');
  }
  const found=refs.map(id=>job.pool.ranked.find(e=>e.ref===id));
  if (found.some(e=>!e)) throw Error('请只引用本轮排序返回的证据编号');
  return found.map(e=>({ref:e.ref,title:e.title,date:e.date,note:e.note,url:e.url,
    sourceType:e.sourceType||'other',stance:support.has(e.ref)?'support':counter.has(e.ref)?'counter':'unknown'}));
}
export async function deliver(a,ctx) {
  const {job,key,storage}=await pending(a,ctx);
  let result;
  if (job.kind==='suggest') {
    const topics=list(a.topics,3).map(t=>clean(t,160)).filter(Boolean);
    if (!topics.length) throw Error('缺少选题');
    result={topics};
  } else {
    if((job.domestic || job.version===3) && !job.pool) throw Error('请先调用 bdt_rank_v3 合并本轮证据');
    const findings=list(a.findings,6).map(f=>({
      claim:clean(f?.claim,420), sources:references(f,job)
    }));
    if (!clean(a.summary) || !clean(a.usage) || !clean(a.limits) ||
        !Array.isArray(a.findings) || findings.some(f=>!f.claim || !f.sources.length)) {
      throw Error('请提供 summary、usage、limits、findings，每条发现需有有效的原文网址');
    }
    result={...execution(job,a),title:clean(a.title,120)||job.topic||'对话调查',summary:clean(a.summary,900),
      limits:clean(a.limits,550),usage:clean(a.usage,350),findings};
  }
  const {pool,...meta}=job;
  if(pool) result.pool=pool;
  await storage.set(key,{...meta,result});
  return {ok:true,id:job.id};
}
