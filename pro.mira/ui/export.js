'use strict';

// Only the reviewed fields below are serialized. Never clone the panel DOM or job.
function reportHtml(job,audit,meta,includeLinks){
  const doc=document.implementation.createHTMLDocument('');
  doc.documentElement.lang='zh-CN';
  const add=(parent,tag,text,cls)=>{
    const node=doc.createElement(tag);
    if(text) node.textContent=briefText(text,5000);
    if(cls) node.className=cls;
    parent.append(node);
    return node;
  };
  const head=attrs=>{
    const node=add(doc.head,'meta');
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    return node;
  };
  doc.head.prepend(head({charset:'utf-8'}));
  head({'http-equiv':'Content-Security-Policy',content:"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"});
  head({name:'referrer',content:'no-referrer'});
  head({name:'viewport',content:'width=device-width, initial-scale=1'});
  const r=job.result;
  doc.title=briefText(r.title,120)+' · 包打听';
  add(doc.head,'style').textContent=`
    *{box-sizing:border-box}
    body{margin:0 auto;padding:clamp(18px,5vw,60px);max-width:920px;background:#f5f6f1;color:#1b312c;
      font:16px/1.7 system-ui,"Microsoft YaHei",sans-serif;overflow-wrap:anywhere}
    header{border-top:5px solid #166448;padding:20px 0}
    b,a{color:#146249}a{text-underline-offset:4px}
    h1,h2,p{margin:8px 0}h1{font-size:clamp(26px,4vw,38px);line-height:1.3}
    h2{font-size:20px;line-height:1.5}header p{font-size:18px}
    small,footer{color:#52645d;font-size:14px}
    article{background:white;border:1px solid #dae3db;padding:clamp(14px,3vw,28px);margin-bottom:18px;border-radius:14px}
    section{border-left:3px solid #819187;padding-left:15px;margin-top:20px;break-inside:avoid}
    section.support{border-color:#278264}section.counter{border-color:#c17a36}
    section.counter b{color:#994809}section p{margin:2px 0}footer{padding-top:12px}
    @media print{body{background:white;padding:0}article{border-radius:0}h2{break-after:avoid}}
  `;
  const header=add(doc.body,'header');
  add(header,'b','包打听  /  调查简报');
  add(header,'h1',r.title);
  add(header,'small',meta+' · '+audit.findings.length+' 条发现');
  if(job.parentId) add(header,'p',parentLabel(job),'origin');
  add(header,'p',r.summary);
  let omitted=false;
  for(const [i,f] of audit.findings.entries()){
    const article=add(doc.body,'article');
    add(article,'h2',(i+1)+'. '+f.claim);
    add(article,'small',[f.label,...f.issues].join(' · '));
    for(const [role,label] of stances){
      for(const item of f.items.filter(it=>it.stance===role)){
        const {s,url,date}=item;
        const section=add(article,'section','',role);
        add(section,'b',[label,kindOf(s),date==='missing'?'日期未明':s.date+(date==='outside'?' · 时段外':'')].join(' · '));
        const title=(s.ref?s.ref+' · ':'')+(s.title||'查看原文');
        const row=add(section,'p');
        if(includeLinks&&shareable(job,item)){
          const a=add(row,'a',title+' ↗');
          a.href=url.href;
          a.rel='noreferrer noopener';
        }else{
          omitted=true;
          add(row,'span',title);
        }
        if(s.note) add(section,'p',s.note);
      }
    }
  }
  const foot=add(doc.body,'footer');
  add(foot,'h2','局限与待核对事项');
  add(foot,'p',r.limits);
  if(omitted) add(foot,'p',includeLinks?'部分原文链接已省略。':'本简报未附原文链接。');
  const checks=add(foot,'ul');
  for(const line of audit.checks) add(checks,'li',line);
  add(foot,'p','来源类型和立场由模型标注，引用检查仅核对回传记录。请核实原文后再据此决策。');
  return '<!doctype html>\n'+doc.documentElement.outerHTML;
}

function threadHtml(jobs,includeLinks=true){
  const doc=document.implementation.createHTMLDocument('');
  doc.documentElement.lang='zh-CN';
  const add=(parent,tag,text,cls)=>{
    const node=doc.createElement(tag);
    if(text) node.textContent=briefText(text,5000);
    if(cls) node.className=cls;
    parent.append(node);
    return node;
  };
  const head=attrs=>{
    const node=add(doc.head,'meta');
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    return node;
  };
  doc.head.prepend(head({charset:'utf-8'}));
  head({'http-equiv':'Content-Security-Policy',content:"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"});
  head({name:'referrer',content:'no-referrer'});
  head({name:'viewport',content:'width=device-width, initial-scale=1'});
  const root=jobs[0];
  doc.title=briefText(root.result.title,100)+' · 汇总简报 · 包打听';
  add(doc.head,'style').textContent=`
    *{box-sizing:border-box}
    body{margin:0 auto;padding:clamp(18px,5vw,60px);max-width:920px;background:#f5f6f1;color:#1b312c;
      font:16px/1.7 system-ui,"Microsoft YaHei",sans-serif;overflow-wrap:anywhere}
    header{border-top:5px solid #166448;padding:20px 0}
    b,a{color:#146249}a{text-underline-offset:4px}
    h1,h2,h3,p{margin:8px 0}h1{font-size:clamp(26px,4vw,38px);line-height:1.3}
    h2{font-size:22px;line-height:1.45;margin-top:28px;border-top:1px solid #d5e0d7;padding-top:18px}
    h3{font-size:18px}small,footer{color:#52645d;font-size:14px}
    article{background:white;border:1px solid #dae3db;padding:clamp(14px,3vw,26px);margin-bottom:16px;border-radius:14px}
    section{border-left:3px solid #819187;padding-left:15px;margin-top:16px;break-inside:avoid}
    section.support{border-color:#278264}section.counter{border-color:#c17a36}
    section.counter b{color:#994809}section p{margin:2px 0}footer{padding-top:12px}
    @media print{body{background:white;padding:0}article{border-radius:0}}
  `;
  const header=add(doc.body,'header');
  add(header,'b','包打听  /  汇总调查简报（含 '+(jobs.length-1)+' 次追问）');
  add(header,'h1',root.result.title);
  add(header,'small','共 '+jobs.length+' 份报告 · '+new Date(root.at).toLocaleDateString('zh-CN'));
  for(const [i,item] of jobs.entries()){
    const r=item.result,audit=inspectReport(item);
    const method=r.methods?.length?r.methods.map(nameOf).join(' + '):nameOf(item.mode);
    const meta=method+' · '+(item.days?'近 '+item.days+' 天':'不限时间')+' · '+new Date(item.at).toLocaleDateString('zh-CN');
    const wrap=add(doc.body,'div');
    if(i>0){
      add(wrap,'h2','追问 '+i+' · '+r.title);
      add(wrap,'small',parentLabel(item)+' · '+meta);
      add(wrap,'p','追问问题：'+item.topic);
    }else add(wrap,'small',meta);
    add(wrap,'p',r.summary);
    for(const [idx,f] of audit.findings.entries()){
      const article=add(wrap,'article');
      add(article,'h3',(idx+1)+'. '+f.claim);
      add(article,'small',[f.label,...f.issues].join(' · '));
      for(const [role,label] of stances){
        for(const it of f.items.filter(x=>x.stance===role)){
          const {s,url,date}=it;
          const section=add(article,'section','',role);
          add(section,'b',[label,kindOf(s),date==='missing'?'日期未明':s.date+(date==='outside'?' · 时段外':'')].join(' · '));
          const title=(s.ref?s.ref+' · ':'')+(s.title||'查看原文');
          const row=add(section,'p');
          if(includeLinks&&shareable(item,it)){
            const a=add(row,'a',title+' ↗');
            a.href=url.href;
            a.rel='noreferrer noopener';
          }else add(row,'span',title);
          if(s.note) add(section,'p',s.note);
        }
      }
    }
    add(wrap,'small','局限与反例：'+r.limits);
  }
  const foot=add(doc.body,'footer');
  add(foot,'p','来源类型和立场由模型标注，引用检查仅核对回传记录。请核实原文后再据此决策。');
  return '<!doctype html>\n'+doc.documentElement.outerHTML;
}

function exportOptions(job,audit,meta,includeLinks){
  const box=el('details','','briefPreview');
  const download=btn('下载 HTML',()=>{
    let url;
    try{
      url=URL.createObjectURL(new Blob([html()],{type:'text/html;charset=utf-8'}));
      const anchor=el('a');
      anchor.download='baodating-'+new Date(job.at).toISOString().slice(0,10)+'.html';
      anchor.href=url;
      box.append(anchor);
      try{anchor.click()}finally{anchor.remove()}
    }catch{notice('当前环境无法下载，请复制源码并保存为 .html 文件。')}
    finally{if(url) setTimeout(()=>URL.revokeObjectURL(url),30000)}
  },'secondary');
  const label=el('label'),links=el('input');
  links.type='checkbox';
  links.checked=includeLinks();
  label.append(links,' 附上可分享的原文链接');
  box.ontoggle=()=>{if(box.open&&!includeLinks()) links.checked=false};
  const html=()=>reportHtml(job,audit,meta,links.checked);
  const actions=el('div','','actions');
  actions.append(download,btn('复制 HTML 源码',()=>copy(html())));
  box.append(el('summary','导出 HTML 简报'),label,actions,
    el('small','本地生成，含全部发现和引用说明。分享前请检查敏感信息。无法下载时可复制源码，保存为 .html 文件。'));
  return box;
}
