'use strict';
const $ = id => document.getElementById(id);
const sdk = window.space;
const modes = window.BDT_MODES;
const paths = {
  refresh:'M20 9a8.5 8.5 0 0 0-14-3L3 9M3 4v5h5M4 15a8.5 8.5 0 0 0 14 3l3-3M21 20v-5h-5',
  history:'M3 11a9 9 0 1 1 2 7 M3 4v7h7 M12 7v5l3 2',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2.3Q12 12 12 14 M12 17h.01',
  spark:'M10 3Q10 12 2 12Q10 12 10 21Q10 12 18 12Q10 12 10 3Z M19 2v6 M16 5h6',
  bubble:'M5 4H19Q21 4 21 6V15Q21 17 19 17H10L4 21V17Q2 17 2 15V6Q2 4 5 4 M7 9H16 M7 13H12',
  recent:'M3 18 9 11 13 15 21 6 M14 6H21V13',
  deep:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18 M16 8 13.5 13.5 8 16 10.5 10.5Z',
  reviews:'M2 5H17V15H9L5 18V15H2Z M20 9H22V19H19V22L14 19H11 M6 10h.1 M10 10h.1 M14 10h.1',
  compare:'M5 20V9H10V20Z M14 20V4H19V20Z M2 20H22',
  needs:'M9 17C9 14 5 14 5 9a7 7 0 0 1 14 0c0 5-4 5-4 8Z M10 21H14 M12 16V11L10 9 M12 11L14 9',
  verify:'M12 2 21 6V11Q21 18 12 22Q3 18 3 11V6Z M8 12 11 15 16 9',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16 22 22',
  web:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12H22 M12 2Q3 12 12 22Q21 12 12 2',
  layers:'M2 7 12 2 22 7 12 12Z M2 12 12 17 22 12 M2 17 12 22 22 17'
};
function icon(name) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(svg.namespaceURI,'path');
  for (const [k,v] of Object.entries({viewBox:'0 0 24 24',class:'icon',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(k,v);
  path.setAttribute('d',paths[name]);
  svg.append(path);
  return svg;
}
function el(tag,text='',cls='') {
  const node=document.createElement(tag);
  node.textContent=text;
  node.className=cls;
  return node;
}
function btn(label,fn,cls='') {
  const b=el('button',label,cls);
  b.onclick=fn;
  return b;
}
function notice(message='') {
  const target=$('form').hidden?'notice':'feedback';
  for (const id of ['notice','feedback']) {
    $(id).hidden=!message || id!==target;
    $(id).textContent=id===target?message:'';
  }
}
let mode='auto', live=false, active=null, timer, view=0, busy=false;
const out=$('other');
const nameOf=id=>modes.find(m=>m[0]===id)?.[1] || '智能选择';
function show(home=false) {
  view++;
  clearTimeout(timer);
  active=null;
  notice();
  $('form').hidden=!home;
  out.hidden=home;
  out.replaceChildren();
  if (!home) out.append(btn('← 返回调查',homePage,'text'));
  window.scrollTo(0,0);
}
function homePage(){show(true);binding()}
function bound() {
  try { return !!sdk?.session?.bound?.() && !!sdk.session.send } catch { return false }
}
const STATUS_INTERVAL=2200;
let currentSession=null, bindingVersion=0, expanded=false;
let lastStatus='', lastStatusAt=0, statusTimer=null, pendingStatus=null;
function flushStatus(){
  clearTimeout(statusTimer);
  statusTimer=null;
  if (!pendingStatus || !sdk?.ui?.status) return;
  const {label,tooltip,key}=pendingStatus;
  if (key===lastStatus) { pendingStatus=null; return; }
  const wait=STATUS_INTERVAL-(Date.now()-lastStatusAt);
  if (wait>0) {
    statusTimer=setTimeout(flushStatus,wait);
    return;
  }
  pendingStatus=null;
  lastStatus=key;
  lastStatusAt=Date.now();
  try { Promise.resolve(sdk.ui.status(label,tooltip)).catch(()=>{}); } catch {}
}
function pushStatus(label, title, force=false){
  if (!sdk?.ui?.status) return;
  const tooltip=(label+' · '+title).slice(0,80);
  const key=label+'\n'+tooltip;
  if (!force && key===lastStatus && !pendingStatus) return;
  if (force) lastStatus='';
  pendingStatus={label,tooltip,key};
  flushStatus();
}
function syncButtons(){
  $('start').disabled=$('suggest').disabled=busy || !currentSession;
  $('refresh').disabled=busy;
}
function showSession(session, forceStatus=false) {
  currentSession=session;
  const offline=!session;
  const title=session?.title || (offline?'打开工作会话后刷新':'会话名称暂不可用');
  const state=offline?'offline':session.identified?'ready':'unknown';
  const label=offline?'未连接':state==='ready'?'已连接':'已绑定';
  const hint=offline?'在 Mira 打开或新建工作会话，再点右侧刷新。仍未连接时，请在该会话旁重新打开包打听。':
    [session.agent,session.shortId,'检查目标后再发送'].filter(Boolean).join(' · ');
  $('sessionBar').dataset.state=state;
  $('connection').textContent=label;
  $('sessionTitle').textContent=title;
  $('sessionDetail').title=title+'\n'+hint;
  $('sessionDetail').setAttribute('aria-expanded',String(expanded));
  $('sessionHint').textContent=hint;
  $('sessionHint').hidden=!offline && !expanded && session.identified;
  $('binding').textContent=offline?'连接工作会话后即可调查':'使用当前会话的模型额度';
  syncButtons();
  pushStatus(label,title,forceStatus);
}
async function readSession(){
  if (!bound()) return null;
  let info, timeout;
  try {
    info=await Promise.race([sdk.session.info(),new Promise(resolve=>{
      timeout=setTimeout(resolve,2500);
    })]);
  } catch { /* Some hosts expose only the binding flag. */ }
  finally {clearTimeout(timeout)}
  if (!bound()) return null;
  const field=k=>typeof info?.[k]==='string'?info[k].trim():'';
  const key=field('sessionKey'), agent=field('agent'), name=field('title'), folder=field('folder');
  const shortId=key?'#'+key.slice(-8):'';
  return {key:key||name||folder,title:name||[agent,folder||shortId].filter(Boolean).join(' '),
    shortId,agent,identified:Boolean(key||name||folder)};
}
async function binding(force=false){
  if (busy || document.hidden) return;
  const version=++bindingVersion;
  $('refresh').setAttribute('aria-busy','true');
  try {
    const session=await readSession();
    if (version!==bindingVersion) return;
    showSession(session,force===true);
  } finally {
    if (version===bindingVersion) $('refresh').removeAttribute('aria-busy');
  }
}
function select(id) {
  mode=id;
  $('engineRow').hidden=!['auto','recent'].includes(mode);
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===id));
  if (id==='recent' && $('days').value==='0') $('days').value='30';
}
function dataMode(value) {
  live=value;
  document.querySelectorAll('[data-live]').forEach(b=>b.setAttribute('aria-pressed',String(value)===b.dataset.live));
  $('budgetRow').hidden=live!==true;
  $('threeSites').hidden=live!=='domestic';
  $('cost').textContent=live==='domestic'?'全网数据 · 每站最多一页，先查价。无权限时改查网页。预算由智能体执行，不能硬性封顶。':live?'全网数据按次计费，预算不能强制封顶。无权限时改查公开网页。':'无需个人 Plus。使用会话的网页搜索能力，不调用付费全网数据。';
}
function count() {$('count').textContent=$('topic').value.length+' / 600'}
function fill(topic) {
  notice();
  $('topic').value=topic.slice(0,600);
  count();
  $('topic').focus();
}
function chooseTopics(job) {
  homePage();
  $('topics').replaceChildren(...job.result.topics.map(t=>btn(t,()=>{
    fill(t);
    $('topics').replaceChildren();
  })));
  $('topics').prepend(el('p','选一个问题，编辑后再开始调查。'));
}
async function getJob(id) {
  const raw=await sdk.storage.get('job.'+id);
  return raw?.value ?? raw;
}
async function submit(kind) {
  if (busy) return;
  if (!currentSession || !bound()) return showSession(null);
  const topic=$('topic').value.trim();
  if (kind==='investigate' && !topic) {
    $('topic').focus();
    return notice('写下你想查的问题，或点击「从对话提取」。');
  }
  const id='bdt-'+Array.from(crypto.getRandomValues(new Uint8Array(10)),x=>x.toString(16).padStart(2,'0')).join('');
  const params=kind==='suggest'?{id}:{id,topic,mode,days:Number($('days').value),
    publicEngine:!$('engineRow').hidden && $('engine').checked,
    domestic:live==='domestic',counter:$('counter').checked,budget:live==='domestic'?0.034:live?Number($('budget').value):0};
  const job={...params,kind,version:3,at:Date.now()};
  const origin=view;
  const target=currentSession.key;
  ++bindingVersion;
  $('refresh').removeAttribute('aria-busy');
  busy=true;
  syncButtons();
  notice('正在提交…');
  let saved=false;
  try {
    await sdk.storage.set('job.'+id,job);
    saved=true;
    // Use only the host's own plugin ID. A topic cannot select a callback target.
    let appId;
    try {appId=(await sdk.me?.())?.app?.id} catch {}
    if (typeof appId==='string' && /^plugin:(?:baodating-dev-v2@dev|(?:[a-z0-9_-]+\.)?baodating@[a-z0-9_.-]+)$/i.test(appId)) {
      params.appId=appId;
    }
    const checked=await readSession();
    showSession(checked);
    if (!checked || checked.key!==target) {
      throw Error(checked?'会话已切换或名称暂不可用。请核对顶部会话后重试。':'会话已断开，请重新连接。');
    }
    const promptId=kind==='suggest'?kind:params.domestic?'domestic34':'investigate'+Math.round(params.budget*100);
    await sdk.session.send(promptId,JSON.stringify(params));
    if (origin===view) waitFor(job);
  } catch(e) {
    if (saved) {
      try {await sdk.storage.remove('job.'+id)} catch {}
    }
    notice('未能提交，请检查工作会话与插件权限。'+String(e?.message||e).slice(0,150));
  } finally {
    busy=false;
    syncButtons();
  }
}
function recoveryForm(job,epoch) {
  const box=el('details','','trace');
  const input=el('textarea');
  input.placeholder=job.kind==='suggest'?'每行一个选题，最多三行':'粘贴完整回答，保留原文链接';
  input.setAttribute('aria-label','会话回答');
  const feedback=el('p');
  feedback.setAttribute('role','status');
  const save=btn('保存到这条记录',async()=>{
    if (!input.value.trim()) {feedback.textContent='请先粘贴会话回答。';return}
    save.disabled=true;
    try {
      await sdk.fn('importReply',{id:job.id,reply:input.value});
      const saved=await getJob(job.id);
      if (!saved?.result) throw Error('尚未收到保存确认');
      if (view===epoch) openJob(saved);
    } catch(e) {
      feedback.textContent='未能导入，请检查记录状态。'+String(e?.message||e).slice(0,120);
      save.disabled=false;
    }
  },'secondary');
  box.append(el('summary','会话已回答？粘贴导入'),el('p','仅在会话已结束且回传失败时使用。导入后这条记录将关闭，不再接收自动回传。不会重新检索或计费。'),input,feedback,save);
  return box;
}
function waitFor(job) {
  show();
  active=job.id;
  const epoch=view;
  const status=el('p');
  out.append(el('h1',job.kind==='suggest'?'正在提取选题':'正在调查'),el('div',job.topic||'从当前对话提取公开问题','card lead'),status,
    recoveryForm(job,epoch),el('p','可先返回首页，稍后在历史中查看。停止任务请在工作会话里操作。'),btn('查看历史',historyPage,'secondary'));
  async function check() {
    if (epoch!==view || active!==job.id) return;
    try {
      const updated=await getJob(job.id);
      if (epoch!==view) return;
      if (!updated?.id) {status.textContent='记录已移除。';return}
      if (updated.result) return openJob(updated);
      const elapsed=Math.floor((Date.now()-job.at)/1000);
      status.textContent=(updated.pool?'已合并 '+updated.pool.stats.unique+' 条候选，等待报告 · ':'等待会话回传 · ')+elapsed+' 秒';
      if (elapsed>120) status.textContent+='。会话已结束但未回传时，可在下方导入原回答。';
      if (elapsed>900) {
        status.textContent='已暂停自动刷新，可从历史重新打开。';
        return;
      }
    } catch {
      if (epoch===view) status.textContent='读取结果失败，稍后自动重试。';
    }
    if (epoch===view) timer=setTimeout(check,1800);
  }
  check();
}
async function historyPage() {
  show();
  const epoch=view;
  out.append(el('h1','调查历史'));
  const list=el('div','读取中…');
  out.append(list);
  if (!sdk?.storage) {list.textContent='请在 Mira 内查看插件记录。';return}
  try {
    const raw=await sdk.storage.keys();
    const keys=Array.isArray(raw)?raw:raw.keys;
    const jobs=[];
    for (const key of keys.filter(k=>k.startsWith('job.'))) {
      if (epoch!==view) return;
      const job=await getJob(key.slice(4));
      if (job?.id) jobs.push(job);
    }
    list.textContent=jobs.length?'':'还没有调查记录。';
    for (const job of jobs.sort((a,b)=>b.at-a.at)) {
      const row=el('div','', 'line');
      const entry=btn(job.result?.title || job.topic || '从对话提取选题',()=>openJob(job),'entry');
      entry.append(el('small',(job.result?.imported?'会话导入':job.result?'已完成':'待回传')+' · '+new Date(job.at).toLocaleString('zh-CN')));
      const remove=btn('删除',async()=>{
        if (remove.textContent==='删除') {remove.textContent='确认删除';return}
        try {
          await sdk.storage.remove('job.'+job.id);
          row.remove();
          if (!list.children.length) list.textContent='还没有调查记录。';
        } catch {notice('删除失败，请重试。')}
      },'text');
      remove.style.flexShrink='0';
      row.append(entry,remove);
      list.append(row);
    }
  } catch {list.textContent='读取历史失败，请重新打开面板。'}
}
function validUrl(value) {
  try {
    const u=new URL(value);
    if (['https:','http:'].includes(u.protocol) && !u.username && !u.password) return u;
  } catch {}
}
function presentText(text) {
  $('copyBox')?.remove();
  const area=el('textarea');
  area.id='copyBox';
  area.readOnly=true;
  area.value=text;
  out.append(area);
  area.focus();
  area.select();
  notice('已选中，请按 Ctrl+C 或 ⌘C 复制。');
}
async function copy(text) {
  try {await navigator.clipboard.writeText(text);notice('已复制，可粘贴到会话或文档。')}
  catch {presentText(text)}
}
async function openLink(url) {
  try {
    if (!sdk?.ui?.openExternal) throw Error();
    await sdk.ui.openExternal(url.href);
  } catch {presentText(url.href)}
}
function reuse(job,counter) {
  homePage();
  select(job.mode);
  $('days').value=String(job.days);
  $('counterRow').hidden=!counter;
  $('counter').checked=counter;
  dataMode(false);
  $('engine').checked=Boolean(job.publicEngine);
  fill(job.topic);
  notice('已填入原问题。再次调查默认仅查网页，可重新选择全网数据。');
}
function trace(r) {
  if (!r.methods?.length) return [];
  const lines=['调查方法 · '+r.methods.map(nameOf).join('、')];
  if (r.fallback) lines.push('未使用脚本 · '+r.fallback);
  if (r.audit?.length) {
    lines.push('last30days 5.1.2 · 会话回传，合并前统计');
    for(const x of r.audit) {
      const src=x.source==='hackernews'?'Hacker News':'DEV';
      const state=x.status==='ok'?'完成':x.status==='partial'?'部分失败':'请求失败';
      lines.push(src+' · '+x.query+' · '+state+' · 返回 '+x.received+' / 窗口内 '+x.in_window+' / 保留 '+x.kept);
    }
  }
  return lines;
}
const channelNames={xiaohongshu:'小红书',zhihu:'知乎',bilibili:'B 站',web:'网页',hackernews:'Hacker News',devto:'DEV'};
function showPool(pool,md){
  const {ranked,stats,calls,estimated,over}=pool;
  const section=el('details','','evidence');
  section.open=over || !ranked.length;
  const headline='证据明细 · '+stats.submitted+' 条候选，保留 '+stats.unique+' 条';
  section.append(el('summary',headline));
  const excluded='已排除 '+stats.invalid+' 条无效或不支持的内容、'+stats.undated+' 条日期不明、'+stats.outside+' 条超出日期范围、'+stats.duplicates+' 条重复。';
  section.append(el('p',excluded));
  md.push('## '+headline,excluded);
  if(calls.length){
    const cost='按会话记录估算 '+estimated+' 额度'+(over?' · 已超出所选预算':'');
    section.append(el('strong',cost,over?'costAlert':''));
    md.push(cost);
    for(const call of calls){
      const label=channelNames[call.endpoint.split('.')[0]]||call.endpoint;
      const info=label+' · '+({ok:'有数据',empty:'无结果',error:'失败',skipped:'跳过'})[call.status]+
        (call.status==='ok'?' · '+call.price+' 额度':'');
      section.append(el('div',info));
      md.push('- '+info);
    }
  }
  if (ranked.length) {
    const note='展示前 '+ranked.length+' 条。排序考虑主题、日期和站内互动，分数不代表可信度。';
    section.append(el('p',note));
    md.push(note);
  }
  for (const entry of ranked){
    const url=validUrl(entry.url);
    if(!url) continue;
    const item=el('div','','entryLine');
    const line=[entry.ref,channelNames[entry.src],entry.date||'无日期','排序分 '+entry.score].join(' · ');
    item.append(el('small',line),btn(entry.title+' ↗',()=>openLink(url),'link'));
    if(entry.note) item.append(el('p',entry.note));
    section.append(item);
    md.push('- '+line+' '+entry.title+' <'+url.href+'>');
  }
  out.append(section);
}
function showImported(job,meta) {
  const {title,reply}=job.result;
  out.append(el('h1',title),el('small',meta),el('p','会话导入 · 以下为原回答，未通过插件核验引用。','card lead'));
  // Display text and explicit web links only. Never interpret pasted HTML.
  for (const line of reply.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const node=el(/^#{1,6} /.test(line)?'h3':'p');
    let start=0;
    for (const match of line.matchAll(/\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s<>"）。，]+/gi)) {
      const url=validUrl(match[2]||match[0]);
      if (!url) continue;
      const link=btn((match[1]||url.hostname)+' ↗',()=>openLink(url),'link');
      link.title=url.href;
      if (match[1]) link.append(el('small',url.hostname));
      node.append(line.slice(start,match.index),link);
      start=match.index+match[0].length;
    }
    node.append(line.slice(start));
    out.append(node);
  }
  const actions=el('div','','actions');
  actions.append(btn('复制 Markdown',()=>copy(reply)),btn('找反例',()=>reuse(job,true)),btn('再查一次',()=>reuse(job,false)),btn('查看历史',historyPage));
  out.append(actions);
}
function openJob(job) {
  const r=job.result;
  if (!r) return waitFor(job);
  if (job.kind==='suggest') return chooseTopics(job);
  show();
  const meta=nameOf(job.mode)+' · '+(job.days?'近 '+job.days+' 天':'不限时间')+' · '+new Date(job.at).toLocaleDateString('zh-CN');
  if (r.imported) return showImported(job,meta);
  out.append(el('h1',r.title),el('small',meta),el('div',r.summary,'card lead'));
  const lines=trace(r);
  if (lines.length) {
    const detail=el('details','','trace');
    detail.open=Boolean(r.fallback || r.audit?.some(x=>x.status!=='ok'));
    detail.append(el('summary',lines[0]+(r.audit?.length?' · last30days':'') ),...lines.slice(1).map(l=>el('div',l)));
    if (lines.length===1) out.append(el('small',lines[0]));
    else out.append(detail);
  }
  const md=['# '+r.title,meta,job.topic,r.summary,...lines];
  if (!r.findings.length) out.append(el('h3','暂无可核实的原文证据'));
  for (const [i,f] of r.findings.entries()) {
    const card=el('article','','card');
    card.append(el('h3',(i+1)+'. '+f.claim));
    md.push('## '+f.claim);
    for (const s of f.sources) {
      const url=validUrl(s.url);
      if (!url) continue;
      const prefix=s.ref?s.ref+' · ':'';
      card.append(btn(prefix+s.title+' ↗',()=>openLink(url),'link'),el('small',url.hostname+'  '+s.date),el('p',s.note));
      md.push('- '+prefix+s.title+' '+s.date+' <'+url.href+'>\n  '+s.note);
    }
    out.append(card);
  }
  md.push('## 局限与反例',r.limits,'## 数据使用（智能体估算）',r.usage);
  out.append(el('h3','局限与反例'),el('p',r.limits),el('h3','数据使用 · 智能体估算'),el('p',r.usage));
  if(r.pool) showPool(r.pool,md);
  const actions=el('div','','actions');
  actions.append(btn('复制 Markdown',()=>copy(md.join('\n\n'))),btn('找反例',()=>reuse(job,true)),btn('再查一次',()=>reuse(job,false)),btn('查看历史',historyPage));
  out.append(actions);
}
function helpPage() {
  show();
  out.append(el('h1','如何使用包打听'),el('p','在 Mira 工作会话旁打开。点击顶部会话名可展开详情，右侧按钮可刷新连接。直接写问题，或用「从对话提取」请当前模型给出选题。选题也会使用模型额度。'),
    el('p','没有个人 Plus 可以选「仅网页」，六种调查方式都能用。会话需要支持网页搜索，无法直接访问的平台内容可能缺失。连接状态只表示会话绑定，不代表会员或搜索权限。'),
    el('p','选好调查方式和时间后，点击「开始调查」会向当前会话发送任务。外部检索只应使用可公开的信息。'),
    el('p','三站速查通过 Mira 全网数据各查一页小红书、知乎和 B 站，预算 0.034 额度。无权限或价格超出预算时跳过。报告可展开证据明细，查看会话提交的候选、去重和估算费用。'),
    el('p','全网数据会先查询平台和价格，再请求可用的数据。预算只约束调查提示，模型用量另计。请以 Mira 账单为准。'),
    el('p','历史保存在 Mira 插件存储中，跨会话查看。删除历史不会清除会话或停止调查。会话连接只确认发送目标。若会话工具缺失，可打开待回传记录，粘贴导入会话回答。'),
    el('h2','调查方法'));
  for(const [,name,hint] of modes) out.append(el('p',name+' · '+hint));
}
for (const b of document.querySelectorAll('[data-icon]')) b.prepend(icon(b.dataset.icon));
$('auto').dataset.mode='auto';
$('auto').onclick=()=>select('auto');
for (const [id,name,hint] of modes) {
  const b=btn('',()=>select(id),'method');
  const label=el('span');
  label.append(el('strong',name),el('small',hint));
  b.dataset.mode=id;
  b.append(icon(id),label);
  $('methods').append(b);
}
for (const b of $('sources').children) b.onclick=()=>dataMode(b.dataset.live==='domestic'?'domestic':b.dataset.live==='true');
$('topic').oninput=()=>{count();notice()};
$('start').onclick=()=>submit('investigate');
$('suggest').onclick=()=>submit('suggest');
$('history').onclick=historyPage;
$('help').onclick=helpPage;
$('home').onclick=homePage;
select(mode);
dataMode(false);
syncButtons();
$('sessionDetail').onclick=()=>{
  expanded=!expanded;
  showSession(currentSession);
};
$('refresh').onclick=()=>binding(true);
binding();
window.addEventListener('focus',()=>binding());
document.addEventListener('visibilitychange',()=>binding());
setInterval(()=>binding(),5000);
