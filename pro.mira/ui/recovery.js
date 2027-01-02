'use strict';

// Keep imported links separate from ranked evidence. Preview never persists or fetches URLs.
function renderReply(container,reply,preview=false) {
  const sources=new Map();
  const body=document.createDocumentFragment();
  const links=/\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s<>"），。]+/gi;
  for(const line of reply.split(/\r?\n/)){
    if(!line.trim()) continue;
    const node=el(/^#{1,6} /.test(line)?'h3':'p');
    let start=0;
    for(const match of line.matchAll(links)){
      const raw=match[2]||match[0].replace(/[.,;!?]+$/,'');
      const url=validUrl(raw);
      if(!url) continue;
      const label=match[1]||url.hostname;
      if(!sources.has(url.href)||match[1]) sources.set(url.href,{url,label});
      const link=btn(label+' ↗',()=>openLink(url),'link');
      link.title=url.href;
      if(match[1]) link.append(el('small',url.hostname));
      node.append(line.slice(start,match.index),link);
      start=match.index+(match[2]?match[0]:raw).length;
    }
    node.append(line.slice(start));
    body.append(node);
  }
  if(sources.size){
    const list=el('details','','receipt importedSources');
    list.append(el('summary','原文链接 · '+sources.size+' 个，已去重，未核验'));
    for(const {url,label} of sources.values()){
      const link=btn(label+' ↗',()=>openLink(url),'sourceUrl');
      link.append(el('small',url.hostname));
      link.title=url.href;
      list.append(link);
    }
    container.append(list);
  }else container.append(el('small','未识别到有效的网页链接，原回答仍可保存。'));
  if(preview){
    const details=el('details','','receipt');
    details.append(el('summary','预览导入后的正文'),body);
    container.append(details);
  }else container.append(body);
}

function recoveryForm(job,epoch) {
  const box=el('details','','trace');
  const input=el('textarea');
  const topics=job.kind==='suggest';
  input.placeholder=topics?'每行一个选题，最多三行':'粘贴完整回答，保留原文链接';
  input.setAttribute('aria-label','会话回答');
  const preview=el('div','','importPreview');
  const feedback=el('p');
  feedback.setAttribute('role','status');
  const save=btn('保存到这条记录',async()=>{
    const reply=input.value.trim();
    if(!reply||save.disabled) return;
    save.disabled=input.disabled=true;
    try {
      const current=await getJob(job.id);
      if(view!==epoch) return;
      if(!current) throw Error('当前用户无法操作该记录。');
      if(current.result) return openJob(current);
      await sdk.fn('importReply',{id:job.id,reply});
      const saved=await getJob(job.id);
      if (!saved?.result) throw Error('尚未收到保存确认');
      if (view===epoch) openJob(saved);
    } catch(e) {
      feedback.textContent='未能导入，请检查记录状态。'+String(e?.message||e).slice(0,120);
      save.disabled=input.disabled=false;
    }
  },'secondary');
  save.disabled=true;
  input.oninput=()=>{
    const reply=input.value.trim();
    preview.replaceChildren();
    feedback.textContent='';
    save.disabled=true;
    if(!reply) return;
    if(reply.length>32000){feedback.textContent='回答超过 32000 字，请精简后导入。';return}
    if(topics){
      const lines=reply.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
      if(lines.length>3||lines.some(t=>t.length>160)){
        feedback.textContent='最多 3 个选题，每行一个，每个最多 160 字。';return;
      }
      preview.append(el('strong','选题预览'),...lines.map(t=>el('p',t)));
    }else renderReply(preview,reply,true);
    save.disabled=false;
  };
  box.append(el('summary','会话已回答？粘贴导入'),
    el('p','请先确认会话已结束。预览不会提交。保存后该记录不再接收自动回传，不会重新检索或计费。'),
    input,feedback,preview,save);
  return box;
}
