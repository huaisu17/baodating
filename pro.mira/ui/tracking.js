'use strict';
// Compare only the citations the reports actually used. A rewritten claim that
// shares an article is a candidate for review, never proof of a factual change.
function reportDelta(before,after){
  const normalize=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').replace(/[。.]$/,'');
  function key(source){
    try{
      const url=new URL(source.url);
      url.hash='';
      for(const k of [...url.searchParams.keys()]) if(/^(utm_.*|fbclid|gclid|spm)$/i.test(k)) url.searchParams.delete(k);
      url.searchParams.sort();
      return url.href;
    }catch{return source.url}
  }
  const remaining=new Set(before);
  const index=rows=>new Map(rows.flatMap(f=>f.sources.map(s=>[key(s),s])));
  const known=index(before),current=index(after);
  const difference=(a,b)=>[...a.values()].filter(s=>!b.has(key(s)));
  const fresh=[],changed=[],evidence=[];
  const links=difference(current,known),removed=difference(known,current);
  const signature=(f,stance)=>JSON.stringify(f.sources.map(s=>[key(s),stance?s.stance||'unknown':'']).sort());
  function best(f,exact){
    const refs=new Set(f.sources.map(key));
    let prior,score=-1;
    for(const old of remaining){
      if(exact&&normalize(old.claim)!==normalize(f.claim)) continue;
      const overlap=new Set(old.sources.map(key).filter(u=>refs.has(u))).size;
      if(!exact&&!overlap) continue;
      const weight=signature(old,true)===signature(f,true)?2:overlap/(refs.size+old.sources.length-overlap||1);
      if(weight>score){score=weight;prior=old}
    }
    if(prior){
      remaining.delete(prior);
      if(signature(prior,false)!==signature(f,false)) evidence.push({claim:f.claim,label:'引用调整'});
      const oldRoles=new Map(prior.sources.map(s=>[key(s),s.stance||'unknown']));
      if(f.sources.some(s=>oldRoles.has(key(s))&&oldRoles.get(key(s))!==(s.stance||'unknown')))
        evidence.push({claim:f.claim,label:'引用立场变化 · 待核对'});
    }
    return prior;
  }
  const unmatched=after.filter(f=>{
    return !best(f,true);
  });
  for(const f of unmatched){
    const prior=best(f,false);
    if(!prior) fresh.push(f);
    else {
      const tokens=(s,re)=>(normalize(s).match(re)||[]).join('|');
      const differs=re=>tokens(prior.claim,re)!==tokens(f.claim,re);
      const flags=[];
      if(differs(/[-+]?\d+(?:\.\d+)*%?/g)) flags.push('数字变化');
      if(differs(/不|未|无|否|没有|无法|\b(?:not|no|never)\b/gi)) flags.push('否定表述变化');
      changed.push({before:prior,after:f,flags});
    }
  }
  const missing=remaining.size;
  const unchanged=after.length>0&&after.every(f=>f.sources.length)&&
    !fresh.length&&!changed.length&&!links.length&&!removed.length&&!evidence.length&&!missing;
  return {fresh,changed,links,removed,evidence,missing,unchanged};
}

async function quietReview(job,run,viewer){
  if(!job.automatic||!job.watchId||!job.baseline||run?.phase!=='done'||!job.result?.findings?.length) return false;
  try{
    const previous=await getJob(job.baseline,viewer);
    if(!previous?.result?.findings?.length||previous.topic!==job.topic||previous.days!==job.days) return false;
    const r=job.result;
    if(r.pool?.over||r.pool?.calls?.some(c=>c.status!=='ok')||r.audit?.some(c=>c.status!=='ok')||
        (r.fallback&&r.fallback!=='本次未启用公开源脚本')) return false;
    const audit=inspectReport(job);
    if(!r.pool||audit.findings.some(f=>f.issues.length||!f.items.length||f.items.some(i=>i.stance==='unknown'||kindOf(i.s)==='类型未明'))) return false;
    return reportDelta(previous.result.findings,r.findings).unchanged;
  }catch{return false}
}

const follows=(()=>{
  const day=86400000,plans=new Map(),blocked=new Map(),starting=new Set();
  let scanning=false,revision=0;
  const newId=()=> 'bdt-'+Array.from(crypto.getRandomValues(new Uint8Array(10)),x=>x.toString(16).padStart(2,'0')).join('');
  const date=at=>new Date(at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const due=p=>Math.max(p.changed,p.cursor?.at||0)+p.interval*day;
  const remaining=p=>p.auto?Math.max(0,3-(p.revision===p.cursor?.revision?p.cursor.used:0)):0;
  const baseInfo='复查仅使用公开网页和 Mira 默认模型，不读取会话，不运行公开源脚本。每次消耗模型用量。';
  function updateBadge(){
    const count=[...plans.values()].filter(p=>due(p)<=Date.now()||blocked.has(p.id)).length;
    $('dueDot').hidden=!count;
    $('following').title=count?'有 '+count+' 个追踪主题待处理':'持续追踪';
    for(const node of document.querySelectorAll('.watchDue[data-at]')){
      if(Number(node.dataset.at)<=Date.now()) node.textContent='已到复查时间';
    }
  }
  async function load(ownerId){
    const token=++revision;
    let me=ownerId;
    if(me===undefined){
      try{me=(await sdk.me?.())?.id||''}catch{me=''}
    }
    const keys=await sdk.storage.keys();
    const items=[];
    for(const key of (Array.isArray(keys)?keys:keys.keys).filter(k=>k.startsWith('watch.'))){
      const p=await stored(key);
      if(!p?.id||key!=='watch.'+p.id) continue;
      if(!me||p.owner!==me) continue;
      items.push({...p,cursor:await stored('pulse.'+p.id)});
    }
    if(token!==revision) return;
    plans.clear();
    for(const plan of items) plans.set(plan.id,plan);
    updateBadge();
  }
  async function persist(plan,changes){
    const {cursor,...settings}=plan;
    const next={...settings,...changes,revision:newId(),changed:Date.now()};
    await sdk.storage.set('watch.'+plan.id,next);
    blocked.delete(plan.id);
    plans.set(plan.id,{...next,cursor});
    updateBadge();
  }
  async function save(source){
    const topic=source.topic?.trim();
    if(!topic) return notice('请先填写要追踪的问题。');
    const epoch=view;
    try{
      const me=await sdk.me();
      await load(me.id);
      if(epoch!==view) return;
      const existing=[...plans.values()].find(p=>p.owner===me.id&&p.topic===topic);
      if(existing) return page('已追踪此主题，保留原策略。');
      const plan={id:newId(),owner:me.id,topic,mode:source.mode,days:source.days,
        interval:7,auto:false,counter:Boolean(source.counter),base:source.result?.findings?.length?source.id:''};
      if(source.strategy) plan.strategy=source.strategy;
      await persist(plan,{});
      if(epoch===view) page('已保存，默认每 7 天提醒一次。');
    }catch{notice('无法保存追踪，请检查插件存储权限。')}
  }
  async function check(p,automatic){
    if(starting.has(p.id)) return;
    starting.add(p.id);
    const epoch=view;
    try{
      const me=await sdk.me();
      if(me.id!==p.owner) throw Error('请使用保存该主题的账号');
      const args={owner:me.id,appId:me.app.id};
      const info=await service('probe',args);
      if(!info?.ready||info.version!==$('version').textContent) throw Error('请先刷新后台服务版本');
      if(automatic&&document.hidden) return;
      const {id}=await service('follow',{...args,id:p.id,revision:p.revision,previous:p.cursor?.last||'',automatic});
      const job=await getJob(id);
      if(!job?.id||job.watchId!==p.id) throw Error('请在任务中心核对复查任务');
      blocked.delete(p.id);
      invalidateQueue();
      monitorTask(job);
      refreshTasks();
      if(!automatic&&view===epoch) waitFor(job);
      else pushStatus('追踪中','复查任务已加入队列');
    }catch(e){
      blocked.set(p.id,String(e.message||e).slice(0,130));
      if(view===epoch&&!automatic) notice(blocked.get(p.id));
    }finally{
      starting.delete(p.id);
      await load().catch(()=>{});
      if(automatic&&view===epoch&&$('watchList')) render();
    }
  }
  async function tick(){
    if(scanning||document.hidden||!sdk?.storage) return;
    scanning=true;
    try{
      await load();
      for(const p of [...plans.values()]){
        if(document.hidden) break;
        if(remaining(p)>0&&Date.now()>=due(p)&&!blocked.has(p.id)) await check(p,true);
      }
      updateBadge();
    }catch { /* A later visible check retries reading settings. */ }
    finally{scanning=false}
  }
  function init(){
    $('following').onclick=()=>page();
    $('watchTopic').onclick=()=>save({topic:$('topic').value,mode,days:Number($('days').value),
      counter:$('counter').checked,strategy:strategies.snapshot()});
    tick();
    setInterval(tick,60000);
    document.addEventListener('visibilitychange',tick);
  }
  async function page(message='',clearBlocked=false){
    show();
    if(clearBlocked) blocked.clear();
    const epoch=view;
    const bar=el('div','','line');
    bar.append(el('h1','持续追踪'),btn('刷新',()=>page('',true),'text'));
    const list=el('div','正在读取…');
    list.id='watchList';
    out.append(bar,el('p',baseInfo),list,el('p','面板打开且可见时检查到期主题，错过多期最多补一次。启用自动复查后最多执行 3 次。修改周期会重新计时并切回提醒。'));
    if(message) notice(message);
    try{await load();if(view===epoch) render()}
    catch{list.textContent='无法读取追踪记录，请刷新后重试。'}
  }
  function render(){
    const list=$('watchList');
    if(!list) return;
    list.textContent=plans.size?'':'在调查问题旁点「＋追踪」，或在报告末尾点「追踪此主题」。';
    for(const p of [...plans.values()].sort((a,b)=>due(a)-due(b))){
      const box=el('article','','card watchCard');
      const time=due(p),left=remaining(p);
      const status=left?'自动剩 '+left+' 次':p.auto?'自动次数已用完':'仅提醒';
      const row=el('div','','line');
      const interval=el('select');
      interval.setAttribute('aria-label','追踪周期');
      for(const n of [1,7,30]) interval.add(new Option('每 '+n+' 天',n));
      interval.value=String(p.interval);
      row.append(el('strong',status),interval);
      const next=el('p',time<=Date.now()?'已到复查时间':'下次 · '+date(time),'watchDue');
      next.dataset.at=String(time);
      box.append(row,el('h3',p.topic),el('small',[nameOf(p.mode),p.days?'近 '+p.days+' 天':'不限时间',
        strategies.describe(p.strategy),p.counter?'查反例':''].filter(Boolean).join(' · ')),next);
      if(blocked.has(p.id)) box.append(el('p',blocked.get(p.id),'watchError'));
      const actions=el('div','','actions');
      async function change(fn){
        const epoch=view;
        box.inert=true;
        try{await fn();if(epoch===view) await page()}
        catch{notice('设置未保存，请重试。')}
        finally{box.inert=false}
      }
      interval.onchange=()=>change(()=>persist(p,{interval:Number(interval.value),auto:false}));
      const run=btn('立即复查',async()=>{
        run.disabled=true;
        await check(p,false);
        run.disabled=false;
      });
      actions.append(run);
      const last=p.cursor?.last||p.base;
      if(last) actions.append(btn('最近记录',async()=>{
        const epoch=view;
        const job=await getJob(last).catch(()=>null);
        if(epoch===view) job?.id?openJob(job):notice('记录已移除，请手动复查以重新建立对照。');
      }));
      const toggle=btn(left?'暂停自动':'开启自动',()=>{
        if(!left&&toggle.textContent==='开启自动'){
          toggle.textContent='确认自动复查 3 次';
          return notice('从现在起每 '+p.interval+' 天自动调查一次，共 3 次。'+baseInfo);
        }
        change(()=>persist(p,{auto:!left}));
      });
      const remove=btn('取消追踪',()=>{
        if(remove.textContent==='取消追踪'){
          remove.textContent='确认取消追踪';
          return notice('保留历史及已提交的任务。要停止已提交的复查，请到任务中心操作。');
        }
        change(async()=>{
          await sdk.storage.remove('watch.'+p.id);
          await sdk.storage.remove('pulse.'+p.id);
          blocked.delete(p.id);
        });
      });
      actions.append(toggle,remove);
      box.append(actions);
      list.append(box);
    }
  }
  function compare(job,md){
    const box=el('section','','card changes');
    out.append(box);
    const ready=(async()=>{
      if(!job.baseline){
        box.append(el('strong',job.result.findings.length?'首次复查 · 已建立对照':'暂无可对照的结论'));
        return;
      }
      const previous=await getJob(job.baseline).catch(()=>null);
      if(!previous?.result?.findings?.length||previous.topic?.trim()!==job.topic?.trim()){
        box.append(el('strong','上次报告不可用，本次单独展示。'));
        return;
      }
      const when=date(previous.at);
      const title='与 '+when+' 的报告对比';
      const lines=['## '+title];
      box.append(el('h3',title));
      const delta=reportDelta(previous.result.findings,job.result.findings);
      const {fresh,changed,links,removed,evidence,missing}=delta;
      const summary=!job.result.findings.length?'本次无可核实结论，无法判断变化。':
        delta.unchanged?'结论与引用未变。':
        '新增结论 '+fresh.length+' · 表述变化 '+changed.length+' · 新引用 '+links.length+
        (removed.length?' · 未再引用 '+removed.length:'');
      box.append(el('p',summary));
      lines.push(summary);
      for(const item of fresh){
        box.append(el('strong','新增 · '+item.claim));
        lines.push('- 新增 · '+item.claim);
      }
      for(const item of changed){
        const line=(item.flags.length?item.flags.join(' · ')+' · 待核对\n':'')+'上次 · '+item.before.claim+'\n本次 · '+item.after.claim;
        box.append(el('p',line));
        lines.push(line);
      }
      for(const item of evidence){
        const line=item.label+' · '+item.claim;
        box.append(el('p',line));
        lines.push('- '+line);
      }
      for(const s of removed){
        box.append(el('small','未再引用 · '+s.title));
        lines.push('- 未再引用 · '+s.title);
      }
      for(const s of links){
        const url=validUrl(s.url);
        if(!url) continue;
        box.append(btn('新引用 · '+s.title+' ↗',()=>openLink(url),'link'));
        lines.push('- 新引用 · '+s.title+' <'+url.href+'>');
      }
      const note=(missing?'上次有 '+missing+' 条结论本次未提及。':'')+'按结论文字、链接及引用立场比对，变化需人工核实。';
      box.append(el('small',note),btn('打开上次报告',()=>openStoredJob(previous.id),'text'));
      lines.push(note);
      md.splice(3,0,...lines);
    })();
    return ready;
  }
  return {init,save,page,tick,compare};
})();
