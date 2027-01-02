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
let releaseWatch=()=>{};
function show(home=false) {
  releaseWatch();
  releaseWatch=()=>{};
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
let route='independent',bridge=null;
const phaseText={queued:'排队中',starting:'正在创建独立会话',running:'后台执行中',stopping:'正在停止',cancelled:'已停止',failed:'未完成',done:'已完成'};
const terminal=s=>['failed','cancelled','done'].includes(s?.phase);
async function stored(key){
  const raw=await sdk.storage.get(key);
  if(raw?.found===false) return undefined;
  return raw&&typeof raw==='object'&&'value' in raw?raw.value:raw;
}
const drafts=new Map();
let scope='',draftReady=false,writeDrafts=Promise.resolve(),draftStorage=true;
function scopeId(){
  if(route==='independent') return route;
  if(route==='linked') return $('sourceKey').value?'linked:'+$('sourceKey').value:'';
  if(!currentSession) return '';
  return currentSession.stable?'current:'+currentSession.key:'memory:'+currentSession.key;
}
function draftHint(text){
  $('draftState').textContent=text;
  $('clearDraft').hidden=!$('topic').value&&$('depth').value==='1';
}
function saveDraft(){
  if(!scope||!draftReady) return;
  const topic=$('topic').value,depth=Number($('depth').value);
  drafts.delete(scope);
  if(topic||depth!==1) drafts.set(scope,{topic,depth});
  while(drafts.size>16) drafts.delete(drafts.keys().next().value);
  if(scope.startsWith('memory:')||!draftStorage) return draftHint('仅在本面板保留');
  const target=scope;
  draftHint('正在保存…');
  // Collapse queued keystrokes when the storage bridge is slower than typing.
  const write=writeDrafts=writeDrafts.then(()=>{
    if(write!==writeDrafts) return;
    const items=[...drafts].filter(([key])=>!key.startsWith('memory:'));
    return sdk.storage.set('drafts.v6',{items});
  }).then(()=>{
    if(scope===target&&write===writeDrafts) draftHint(drafts.has(scope)?'草稿已保存':'草稿已清空');
  }).catch(()=>{if(scope===target&&write===writeDrafts) draftHint('保存失败，仅在本面板保留')});
}
function switchDraft(){
  const next=scopeId();
  if(!draftReady||scope===next) return;
  if(scope.startsWith('memory:')) drafts.delete(scope);
  scope=next;
  const saved=drafts.get(scope);
  $('topic').value=saved?.topic||'';
  $('depth').value=String(saved?.depth||1);
  $('topics').replaceChildren();
  strategies.switchSource();
  dataMode(false);
  count();
  notice();
  draftHint(!scope?'请先连接会话':scope.startsWith('memory:')||!draftStorage?'仅在本面板保留':saved?'已恢复此来源的草稿':'按来源自动保存');
}
async function initDrafts(){
  try {
    const saved=await stored('drafts.v6');
    for(const [key,value] of saved?.items?.slice(-16)||[]){
      if(typeof key==='string'&&typeof value?.topic==='string'&&[1,3,5].includes(value.depth))
        drafts.set(key,{topic:value.topic.slice(0,600),depth:value.depth});
    }
  }catch {draftStorage=false}
  draftReady=true;
  switchDraft();
  syncButtons();
}
async function service(tool,args,onProgress){
  const r=await sdk.service.call('research',tool,args,onProgress?{onProgress}:undefined);
  const text=r?.content?.[0]?.text;
  if(r?.isError) throw Error(text||'后台服务暂不可用');
  const data=text??r;
  return typeof data==='string'?JSON.parse(data):data;
}
function syncButtons(){
  const ready=draftReady&&scope&&scope===scopeId()&&(route==='current'?currentSession:bridge&&!modelBlocked);
  $('topic').disabled=$('depth').disabled=$('clearDraft').disabled=busy||!draftReady||!scope;
  $('sourceKey').disabled=busy||!bridge;
  $('useFocus').disabled=busy||!bridge;
  $('modelBox').inert=busy||!bridge;
  $('start').disabled=busy || !ready;
  $('watchTopic').disabled=busy||!draftReady||!scope;
  $('suggest').disabled=busy || !ready || route==='independent';
  $('suggest').hidden=route==='independent';
  $('example').hidden=route!=='independent'||Boolean($('topic').value);
  $('example').disabled=$('topic').disabled;
  for(const b of $('routes').children) b.disabled=busy;
  $('refresh').disabled=busy;
}
const effortLabels={none:'不思考',off:'关闭',minimal:'极低',low:'低',medium:'中',high:'高',xhigh:'极高',max:'最高',ultra:'超高',persistent:'持续',auto:'自动'};
const levelName=id=>effortLabels[id]||id||'默认深度';
const agentEl=$('agentChoice'),modelEl=$('modelChoice'),levelEl=$('effortChoice');
let modelRevision=0,modelBlocked=false,models=[],selection=null,loaded=false;
let fixed=null,priorChoice=null,writeChoice=Promise.resolve();
function rememberChoice(choice){
  fixed=choice;
  writeChoice=writeChoice.then(()=>sdk.storage.set('settings.model',choice||{}))
    .catch(()=>{$('modelHelp').textContent='本次生效，未能记住设置。'});
}
function modelState(message,blocked=false){
  modelBlocked=blocked;
  $('modelHelp').textContent=message;
  $('modelSummary').textContent=blocked?message:($('temporary').checked?'仅下次 · ':'')+choiceLabel(selection);
  $('modelSummary').title=$('modelSummary').textContent;
  syncButtons();
}
function choiceLabel(s){
  return s?[s.agentLabel||s.agent,s.label||s.model,levelName(s.effort)].join(' · '):'跟随 Mira 默认';
}
function saveChoice(){
  const m=models.find(item=>item.id===modelEl.value);
  if(agentEl.value&&!m) return modelState('请选择模型',true);
  selection=agentEl.value?{agent:agentEl.value,agentLabel:agentEl.selectedOptions[0].text,model:m.id,label:m.label,effort:levelEl.value}:null;
  modelState(m&&!m.efforts.length?'该模型不提供可调思考深度。':'仅用于后台任务，按所选模型计量。');
  if(!$('temporary').checked&&JSON.stringify(selection)!==JSON.stringify(fixed)) rememberChoice(selection);
}
function levels(preferred=''){
  const m=models.find(item=>item.id===modelEl.value);
  levelEl.replaceChildren(new Option(m?.efforts.length?'模型默认':'不可调',''));
  for(const e of m?.efforts||[]) levelEl.add(new Option(levelName(e),e));
  levelEl.disabled=!m?.efforts.length;
  if(!m) return modelState('请选择模型',true);
  if(preferred&&!m.efforts.includes(preferred)) return modelState('原思考档位已失效，请重选',true);
  levelEl.value=preferred;
  saveChoice();
}
function filterModels(keep,initial=false){
  const query=$('filterModels').value.trim().toLowerCase();
  const matches=models.filter(m=>(m.label+' '+m.id).toLowerCase().includes(query));
  modelEl.replaceChildren(new Option(matches.length?'选择模型':'没有匹配的模型',''));
  for(const m of matches) modelEl.add(new Option(m.label,m.id));
  modelEl.value=matches.some(m=>m.id===keep)?keep:'';
  if(!modelEl.value) levels();
  else if(!initial&&(!levelEl.options.length||modelBlocked)) levels(selection?.model===keep?selection.effort:'');
}
async function loadModels(preferred){
  const rev=++modelRevision,agent=agentEl.value;
  $('modelChoices').hidden=!agent;
  $('filterModels').value='';
  models=[];
  modelEl.replaceChildren();
  levelEl.replaceChildren();
  if(!agent) return saveChoice();
  modelState('正在读取模型…',true);
  try{
    let first;
    do{
      const page=await service('catalog',{...bridge,agent,offset:models.length});
      if(rev!==modelRevision) return;
      first??=page;
      models.push(...page.models);
      if(!page.models.length||models.length>=page.total) break;
    }while(true);
    const target=preferred?.model||first.defaultModel||models[0]?.id;
    filterModels(target,true);
    if(!modelEl.value) return modelState('原模型不可用，请重新选择',true);
    levels(preferred?.effort);
  }catch {if(rev===modelRevision) modelState('无法读取模型，请刷新目录',true)}
}
async function loadAgents(preferred=selection){
  if(!bridge) return;
  const rev=++modelRevision;
  modelState('正在读取智能体…',true);
  try{
    const {agents,defaultAgent}=await service('catalog',{...bridge,agent:'',offset:0});
    if(rev!==modelRevision) return;
    agentEl.replaceChildren(new Option('跟随 Mira 默认',''));
    for(const a of agents) agentEl.add(new Option(a.label,a.id));
    loaded=true;
    if(!preferred?.agent){
      $('modelChoices').hidden=true;
      selection=null;
      return modelState('当前默认智能体 · '+(agents.find(a=>a.id===defaultAgent)?.label||'Mira'));
    }
    agentEl.value=preferred.agent;
    if(!agentEl.value) {agentEl.selectedIndex=-1;return modelState('原智能体不可用，请重选',true)}
    await loadModels(preferred);
  }catch {if(rev===modelRevision) modelState('无法读取目录，请刷新',Boolean(preferred?.agent))}
}
let focusedKey='',focusRevision=0,lastFocusAt=0,manualSource=false;
async function detectFocus(){
  if(!bridge||route!=='linked'||document.hidden||$('form').hidden) return;
  lastFocusAt=Date.now();
  const rev=++focusRevision;
  const result=await service('focus',bridge).catch(()=>null);
  if(rev!==focusRevision||route!=='linked') return;
  const picker=$('sourceKey');
  let hit=Array.from(picker.options).find(o=>o.value&&o.value===result?.key);
  if(!hit&&result?.key){
    try {
      const {sessions}=await sdk.sessions.list({limit:50});
      if(rev!==focusRevision||route!=='linked') return;
      const entry=sessions.find(s=>s.key===result.key);
      if(entry){
        hit=new Option((entry.title||'未命名')+' · '+entry.agent+' #'+entry.key.slice(-6),entry.key);
        picker.add(hit);
      }
    }catch{}
  }
  focusedKey=hit?.value||'';
  if(hit&&!picker.value&&!manualSource) {picker.value=focusedKey;switchDraft()}
  $('focusLabel').textContent=hit?'正在查看 · '+hit.text:'未识别活跃会话，可手动选择';
  $('useFocus').hidden=!hit||focusedKey===picker.value;
  syncButtons();
}
function showBackground(reason='', forceStatus=false){
  const ready=Boolean(bridge),label=ready?'就绪':reason?'未连接':'检查中';
  const title=ready?(route==='linked'?'仅引用回答，后台独立执行':'无需打开工作会话'):reason?'后台服务不可用':'正在连接本机 Mira';
  const hint=reason?reason.replace(/[。！]+$/,'')+'。请刷新重试，或点右上角「？」检查后台环境。也可切换到「当前会话」。':'可以单独选择模型。后台调查结束后自动归档，需要确认权限时请在 Mira 中处理。';
  $('sessionBar').dataset.state=ready?'ready':reason?'offline':'checking';
  $('connection').textContent=label;
  $('sessionTitle').textContent=title;
  $('sessionDetail').title=hint;
  $('sessionDetail').setAttribute('aria-expanded',String(expanded));
  $('sessionHint').textContent=hint;
  $('sessionHint').hidden=!reason&&!expanded;
  $('binding').textContent='消耗模型用量，后台会话结束后自动归档';
  if(!active) pushStatus(label,title,forceStatus===true);
  syncButtons();
}
async function connectBackground(forceStatus=false,initial=false){
  const revision=++bindingVersion;
  ++modelRevision;
  ++focusRevision;
  bridge=null;
  showBackground('',false);
  let timer;
  try {
    if(!sdk?.service?.call) throw Error('请使用支持托管服务的 Mira 桌面端');
    const me=await sdk.me();
    const args={appId:me.app.id,owner:me.id};
    const probe=await Promise.race([service('probe',args),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('后台连接超时')),initial?8000:25000);
    })]);
    if(!probe?.ready) throw Error('未收到服务确认');
    if(probe.version!==$('version').textContent) throw Error('后台版本不一致，请重新加载插件');
    if(revision!==bindingVersion) return;
    if(route==='linked'){
      const previous=$('sourceKey').value;
      const {sessions}=await sdk.sessions.list({limit:50});
      if(revision!==bindingVersion) return;
      $('sourceKey').replaceChildren(new Option('选择要引用的会话…',''));
      for(const s of sessions) {
        if(!s.key) continue;
        $('sourceKey').add(new Option((s.title||'未命名')+' · '+s.agent+' #'+s.key.slice(-6),s.key));
      }
      if(sessions.some(s=>s.key===previous)) $('sourceKey').value=previous;
      else if(previous) manualSource=true;
      switchDraft();
    }
    await writeChoice;
    const saved=await stored('settings.model').catch(()=>null);
    if(revision!==bindingVersion) return;
    bridge=args;
    if(route==='linked') detectFocus();
    loaded=false;
    modelBlocked=false;
    priorChoice=fixed=saved?.agent?saved:null;
    const preferred=$('temporary').checked?selection:fixed;
    if(preferred?.agent||$('modelBox').open) loadAgents(preferred);
    else {selection=null;modelState('设置仅用于独立调查和关联会话。')}
    showBackground('',forceStatus===true);
  } catch(e) {
    if(revision!==bindingVersion) return;
    // Only an untouched first launch may change the destination. Never retry a submission.
    if(initial&&!userInteracted&&!$('topic').value&&!$('form').hidden&&!busy){
      selectRoute('current');
      $('fallbackHint').hidden=false;
      return;
    }
    const reason=String(e.message||e);
    showBackground(reason.includes('版本不一致')?'后台版本不一致，请重新加载插件':
      '后台需要 Mira 桌面端、Node.js 20+ 和托管服务权限',forceStatus===true);
  } finally {clearTimeout(timer)}
}
function selectRoute(value,initial=false){
  if(busy) return;
  $('fallbackHint').hidden=true;
  route=value;
  ++modelRevision;
  ++focusRevision;
  $('modelBox').hidden=route==='current';
  ++bindingVersion;
  currentSession=null;
  switchDraft();
  expanded=false;
  for(const b of $('routes').children) b.setAttribute('aria-pressed',String(b.dataset.route===route));
  $('contextPicker').hidden=route!=='linked';
  updateStartLabel();
  if(!$('form').hidden) notice();
  if(route==='current') {showSession(null);binding(true)}
  else connectBackground(false,initial);
}
function showSession(session, forceStatus=false) {
  currentSession=session;
  switchDraft();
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
  return {key:key||name||folder,stable:Boolean(key),title:name||[agent,folder||shortId].filter(Boolean).join(' '),
    shortId,agent,identified:Boolean(key||name||folder)};
}
async function binding(force=false){
  if (busy || document.hidden) return;
  if(route!=='current') return;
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
  $('method').value=id;
  strategies.sync();
  if (id==='recent' && $('days').value==='0') $('days').value='30';
}
function dataMode(value) {
  live=value;
  document.querySelectorAll('[data-live]').forEach(b=>b.setAttribute('aria-pressed',String(value)===b.dataset.live));
  $('budgetRow').hidden=live!==true;
  $('threeSites').hidden=live!=='domestic';
  $('cost').textContent=live==='domestic'?'先查价，每站最多一页。预算不能硬性封顶，无权限时改查网页。':live?'全网数据按次计费，预算不能强制封顶。无权限时改查网页。':'无需个人 Plus，不调用付费全网数据。';
}
function count() {
  $('count').textContent=$('topic').value.length+' / 600';
  $('example').hidden=route!=='independent'||Boolean($('topic').value);
}
function fill(topic) {
  notice();
  $('topic').value=topic.slice(0,600);
  count();
  saveDraft();
  $('topic').focus();
}
function chooseTopics(job) {
  destination(job,()=>{
    $('topics').replaceChildren(...job.result.topics.map(t=>btn(t,()=>replaceTopic(t,()=>{}))));
    $('topics').prepend(el('p','选一个问题，编辑后再开始调查。'));
  });
}
async function getJob(id,viewer) {
  const owner=viewer??(await sdk.me()).id;
  if(!owner) return;
  const job=await stored('job.'+id);
  if(!job||job.id!==id) return;
  // Only legacy current-session records predate owner IDs.
  if(job.owner===owner||(!job.route&&!Object.hasOwn(job,'owner'))) return job;
}
async function openStoredJob(id){
  const epoch=view;
  const job=await getJob(id).catch(()=>null);
  if(epoch!==view) return;
  if(!job) return notice('记录已移除或当前用户无法查看，请刷新任务中心。');
  openJob(job);
}
async function submit(kind) {
  if (busy||!scope||scope!==scopeId()) return;
  if (route==='current'&&(!currentSession || !bound())) return showSession(null);
  const topic=$('topic').value.trim();
  if (kind==='investigate' && !topic) {
    $('topic').focus();
    return notice(route==='independent'?'请填写调查问题，或点「试填示例」看看。':'写下你想查的问题，或点击「从对话提取」。');
  }
  const id='bdt-'+Array.from(crypto.getRandomValues(new Uint8Array(10)),x=>x.toString(16).padStart(2,'0')).join('');
  const params=kind==='suggest'?{id}:{id,topic,mode,days:Number($('days').value),
    publicEngine:!$('engineRow').hidden && $('engine').checked,
    domestic:live==='domestic',counter:$('counter').checked,budget:live==='domestic'?0.034:live?Number($('budget').value):0};
  const strategy=kind==='investigate'&&strategies.snapshot();
  if(strategy) params.strategy=strategy;
  const job={...params,kind,version:3,center:true,at:Date.now()};
  if(route!=='current') return submitBackground(job);
  const origin=view;
  const target=currentSession.key;
  if(currentSession.stable) job.currentKey=target;
  ++bindingVersion;
  $('refresh').removeAttribute('aria-busy');
  busy=true;
  syncButtons();
  notice('正在提交…');
  let saved=false;
  try {
    const me=await sdk.me();
    if(!me?.id) throw Error('无法确认当前用户，请刷新后重试。');
    job.owner=me.id;
    await sdk.storage.set('job.'+id,job);
    saved=true;
    // Use only the host's own plugin ID. A topic cannot select a callback target.
    const appId=me.app?.id;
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
    dataMode(false);
    monitorTask(job);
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
async function submitBackground(job){
  if(!bridge) return notice('请先刷新后台服务连接。');
  if(modelBlocked) return notice('请检查模型设置。');
  if(selection) job.selection={...selection};
  if(route==='linked'){
    if(!$('sourceKey').value) return notice('请选择一个会话。');
    job.sourceKey=$('sourceKey').value;
    job.sourceTitle=$('sourceKey').selectedOptions[0].text.slice(0,160);
    job.depth=Number($('depth').value);
  }
  const args={...bridge,id:job.id};
  Object.assign(job,{route,owner:args.owner});
  const origin=view;
  busy=true;
  syncButtons();
  try {
    await sdk.storage.set('job.'+job.id,job);
    dataMode(false);
    monitorTask(job);
    launchService('run',job,args);
    priorChoice=fixed;
    if($('temporary').checked){
      $('temporary').checked=false;
      selection=fixed;
      loadAgents(fixed);
    }
    if(origin===view) waitFor(job);
  } catch {notice('任务未保存，请检查插件存储权限。')}
  finally {busy=false;syncButtons()}
}
const tracking=new Set();
const progressText={...phaseText,retrying:'连接中断，正在重新连接'};
const activities={thinking:'模型正在思考',search:'正在检索资料',web:'正在查看网页',command:'正在执行命令',files:'正在处理文件',agents:'正在等待智能体',tool:'正在调用工具'};
async function launchService(tool,job,args){
  tracking.add(job.id);
  try{
    const result=await service(tool,args,({message})=>{
      if(active===job.id&&progressText[message]) pushStatus('调查中',progressText[message]);
    });
    if(terminal(result)&&(!active||active===job.id)) pushStatus('已结束','请在历史中查看调查结果');
  }catch(e){
    try{
      if(!terminal(await stored('run.'+job.id))) await sdk.storage.set('error.'+job.id,String(e.message||e).slice(0,160));
      if(active===job.id) notice(String(e.message||e).slice(0,160));
    }catch{}
  }finally{tracking.delete(job.id);invalidateQueue();refreshTasks()}
}
async function taskArgs(job){
  const me=await sdk.me();
  if(!me?.id||job.owner!==me.id) throw Error('请由原任务用户操作');
  return {owner:me.id,appId:me.app.id,id:job.id};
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
      if(!await getJob(job.id)) throw Error('当前用户无法操作该记录。');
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
  const again=btn('编辑后重试',()=>reuse(job,Boolean(job.counter)),'secondary');
  again.hidden=true;
  const proceed=btn('继续排队',async()=>{
    if(proceed.textContent==='继续排队'){
      proceed.textContent='确认继续，使用原设置和预算';
      return;
    }
    proceed.disabled=true;
    try{
      const args=await taskArgs(job);
      await sdk.storage.remove('error.'+job.id);
      await service('requeue',args);
      invalidateQueue();
      monitorTask(job);
      if(view===epoch) waitFor(job);
    }catch(e){proceed.disabled=false;notice(e.message)}
  },'secondary');
  proceed.hidden=true;
  const status=el('p','','runState');
  status.setAttribute('role','status');
  const track=el('progress','','progressTrack');
  track.setAttribute('aria-label','正在执行');
  track.hidden=!job.route;
  const resume=btn('恢复原任务（不重新调查）',async()=>{
    resume.disabled=true;
    try {
      const args=await taskArgs(job);
      await sdk.storage.remove('error.'+job.id);
      monitorTask(job);
      launchService('resume',job,args);
      status.textContent='正在核对原任务回执…';
      await new Promise(resolve=>setTimeout(resolve,1200));
      if(view===epoch) waitFor(job);
    }catch(e){resume.disabled=false;notice(e.message)}
  },'secondary');
  resume.hidden=true;
  const recovery=recoveryForm(job,epoch);
  const stop=btn('停止后台调查',async()=>{
    stop.disabled=true;
    try {
      const args=await taskArgs(job);
      await sdk.storage.set('cancel.'+job.id,true);
      stop.textContent='已请求停止，等待确认';
      try {await service('cancel',args);invalidateQueue();refreshTasks();wake()}
      catch {if(epoch===view) notice('已记录停止请求。若跟踪断开，请恢复原任务以确认停止。')}
    } catch {stop.disabled=false;notice('停止请求未送达，请重试。')}
  },'stop secondary');
  stop.hidden=!job.route;
  recovery.hidden=Boolean(job.route);
  const heading=el('h1',job.kind==='suggest'?'正在提取选题':'正在调查');
  const settings=job.route?[job.sourceTitle?'引用 '+job.sourceTitle+' 最近 '+job.depth+' 条回答':'独立调查',
    job.kind==='suggest'?'仅提取选题':job.budget?'全网数据预算 '+job.budget+' 额度':'仅网页'].join(' · '):'';
  out.append(heading,el('div',job.topic||'从所选对话提取公开问题','card lead'),el('p',settings),
    el('small',job.route?choiceLabel(job.selection):'当前会话'),track,status,proceed,stop,resume,again,recovery,
    el('p',job.route?'后台按提交顺序执行。可继续添加任务，完成后在面板提醒。请留意 Mira 的权限确认。':'可先返回首页，稍后在任务中心查看。停止任务请在工作会话里操作。'),
    btn('查看任务中心',historyPage,'secondary'));
  if(job.strategy) out.insertBefore(el('p',nameOf(job.mode)+' · '+strategies.describe(job.strategy)),track);
  if(job.route) out.append(btn('继续添加调查',()=>{homePage();dataMode(false);$('topic').select()},'text'));
  let activity='',sessionKey='',checking=false,finished=false;
  const disposers=[];
  const wake=()=>{
    if(epoch!==view||finished||checking) return;
    clearTimeout(timer);
    timer=setTimeout(check,180);
  };
  async function readActivity(){
    if(!sessionKey||epoch!==view||document.hidden) return;
    try {
      const list=await sdk.sessions.list({limit:50});
      const item=list.sessions.find(s=>s.key===sessionKey);
      const value=activities[item?.activity]||({waiting:'等待确认',queued:'等待执行',running:'模型执行中'})[item?.status]||'';
      if(activity!==value){activity=value;wake()}
    }catch{}
  }
  releaseWatch=()=>{finished=true;for(const dispose of disposers.splice(0)) {try{dispose()}catch{}}};
  function watch(api,cb){
    try{
      const off=api?.watch?.(cb);
      if(typeof off==='function') disposers.push(off);
    }catch{}
  }
  watch(sdk.storage,wake);
  if(job.route) watch(sdk.sessions,readActivity);
  async function check() {
    if (epoch!==view || active!==job.id||checking||finished) return;
    checking=true;
    try {
      const updated=await getJob(job.id);
      if (epoch!==view) return;
      if (!updated?.id) {
        releaseWatch();
        heading.textContent='记录不可用';
        status.textContent='记录已移除或当前用户无法查看，请返回任务中心。';
        track.hidden=stop.hidden=resume.hidden=proceed.hidden=again.hidden=recovery.hidden=true;
        return;
      }
      if (updated.result) return openJob(updated);
      let elapsed=Math.floor((Date.now()-job.at)/1000);
      let label='等待会话回传';
      if(job.route){
        const run=await stored('run.'+job.id);
        const error=!terminal(run)&&await stored('error.'+job.id);
        const ids=run&&!terminal(run)?await liveQueue(job):null;
        if(epoch!==view) return;
        const joined=ids?.includes(job.id);
        if(run?.phase==='queued'){
          const paused=ids&&!joined&&!tracking.has(job.id);
          heading.textContent=paused?'排队已暂停':'等待后台执行';
          const position=ids?.indexOf(job.id);
          status.textContent=paused?'任务尚未启动。请先核对前一项是否已结束，再按原配置继续。':
            position>0?'前面还有 '+position+' 项 · 已等待 '+elapsed+' 秒':'正在核对排队状态…';
          proceed.hidden=!paused||stop.disabled;
          track.hidden=resume.hidden=recovery.hidden=again.hidden=true;
          stop.hidden=false;
          if(!stop.disabled) stop.textContent='取消排队';
          timer=setTimeout(check,2000);
          return;
        }
        proceed.hidden=true;
        if(!stop.disabled) stop.textContent='停止后台调查';
        if(run?.startedAt) elapsed=Math.floor((Date.now()-run.startedAt)/1000);
        heading.textContent=job.kind==='suggest'?'正在提取选题':'正在调查';
        if(run?.sessionKey&&sessionKey!==run.sessionKey){sessionKey=run.sessionKey;readActivity()}
        label=phaseText[run?.phase]||'等待本机服务确认';
        if(run?.phase==='running'&&activity) label=activity;
        const stopped=run?.phase==='cancelled';
        const lost=run?.phase==='failed'||(!joined&&(error||elapsed>900||
          (ids&&elapsed>12&&!tracking.has(job.id))));
        if(stopped||lost||run?.phase==='done'){
          track.hidden=stop.hidden=true;
          recovery.hidden=stopped;
          const confirmedFailure=run?.phase==='failed'&&!run.uncertain;
          heading.textContent=stopped?'已停止':confirmedFailure?'调查未完成':'核对调查状态';
          status.textContent=error?'未确认执行状态。'+error:(!terminal(run)?'跟踪已断开，请先核对原任务。':label+' '+(run?.message||''));
          if(run?.uncertain) status.textContent+=' 请先恢复原任务，避免重复提交。';
          if(confirmedFailure&&job.kind==='investigate') status.textContent+=' 可编辑后重试，默认仅查网页。';
          again.hidden=job.kind==='suggest'||run?.uncertain||!['failed','cancelled'].includes(run?.phase);
          resume.hidden=stopped||(confirmedFailure&&!run.sessionKey)||run?.phase==='done'||tracking.has(job.id);
          pushStatus(stopped?'已停止':'需核对',status.textContent);
          if(stopped){releaseWatch();return}
          if(epoch===view) timer=setTimeout(check,3000);
          return;
        }
        track.hidden=stop.hidden=false;
        resume.hidden=joined||tracking.has(job.id)||elapsed<12;
        if(run?.phase==='stopping'){stop.disabled=true;stop.textContent='等待停止确认'}
        pushStatus('调查中',label);
      }
      status.textContent=(updated.pool&&!stop.disabled?'已合并 '+updated.pool.stats.unique+' 条候选，等待报告':label)+' · '+elapsed+' 秒';
      if (elapsed>120&&!job.route) status.textContent+='。会话已结束但未回传时，可在下方导入原回答。';
      if (elapsed>900) {
        status.textContent='已暂停自动刷新，请在 Mira 核对执行状态。';
        recovery.hidden=false;
        return;
      }
    } catch {
      if (epoch===view) status.textContent='读取结果失败，稍后自动重试。';
    } finally {checking=false}
    if (epoch===view) timer=setTimeout(check,1800);
  }
  check();
}
const taskRecords=new Map(),unread=new Map(),seen=new Set();
let queueCache=null,queueRev=0,taskRefresh=null,refreshAgain=false,centerView=null;
function invalidateQueue(){queueCache=null;queueRev++}
async function liveQueue(job){
  if(!job.route||!job.owner) return null;
  if(queueCache?.owner===job.owner&&Date.now()-queueCache.at<8000) return queueCache.ids;
  const revision=queueRev;
  const ids=(async()=>{
    const {owner,appId}=await taskArgs(job);
    const data=await service('queue',{owner,appId});
    return revision===queueRev&&Array.isArray(data.ids)?data.ids:null;
  })().catch(()=>null);
  queueCache={owner:job.owner,at:Date.now(),ids};
  return ids;
}
function monitorTask(job){
  taskRecords.set(job.id,{...job,group:'pending',label:'等待确认'});
  updateTasks();
}
function markSeen(job){
  if(!job.center) return;
  seen.add(job.id);
  unread.delete(job.id);
  sdk.storage.set('seen.'+job.id,true).catch(()=>{});
  updateTasks();
}
function updateStartLabel(){
  const pending=[...taskRecords.values()].some(j=>j.route&&j.group==='pending'&&j.center);
  $('start').lastChild.textContent=route==='current'?'发送到当前会话':pending?'加入后台队列':'开始后台调查';
}
function updateTasks(){
  updateStartLabel();
  const pending=[...taskRecords.values()].filter(j=>j.group==='pending'&&j.center).length;
  const total=unread.size+pending;
  $('taskCount').hidden=!total;
  $('taskCount').textContent=String(total);
  $('history').title='任务中心 · '+pending+' 项进行中，'+unread.size+' 条新结果';
  const first=unread.values().next().value;
  $('taskNews').hidden=!first;
  if(first){
    $('taskLink').textContent=unread.size>1?unread.size+' 条新结果 · 查看任务中心':
      '已完成 · '+(first.result.title||first.topic||'提取选题');
    $('taskLink').onclick=()=>unread.size>1?historyPage():openStoredJob(first.id);
    $('dismissNews').onclick=()=>markSeen(first);
  }
  if(centerView?.epoch===view) centerView.render();
}
function classify(job,run,error,ids){
  if(job.result) return ['done',job.result.imported?'原文导入':'已完成'];
  if(run?.phase==='cancelled') return ['closed','已停止'];
  if(run?.phase==='failed') return ['review',run.uncertain?'待核对原任务':'未完成'];
  const age=Date.now()-(run?.startedAt||job.at);
  const pos=ids?.indexOf(job.id);
  if(run?.phase==='queued'){
    if(pos===-1&&!tracking.has(job.id)) return ['review','排队已暂停'];
    return ['pending',pos>0?'排队中 · 前方 '+pos+' 项':'等待启动'];
  }
  if(run?.phase==='done'||(error&&!(pos>=0))||(age>900000&&!(pos>=0))||
    (job.route&&pos===-1&&age>12000&&!tracking.has(job.id))) return ['review','待核对'];
  return ['pending',phaseText[run?.phase]||(job.route?'等待确认':'待回传')];
}
function needsRefresh(j){
  if(j.group==='pending') return true;
  if(!j.center||terminal(j.run)) return false;
  return (j.group==='review'||j.route&&j.group==='done')&&Date.now()-(j.run?.startedAt||j.at)<900000;
}
let taskViewer;
async function refreshTasks(scan=false){
  if(!sdk?.storage) return;
  if(taskRefresh){refreshAgain=true;return taskRefresh}
  taskRefresh=(async()=>{
    let viewer;
    try{viewer=(await sdk.me())?.id}catch{}
    if(taskViewer!==viewer){
      if(taskViewer){
        taskRecords.clear();unread.clear();seen.clear();invalidateQueue();
        updateTasks();
      }
      taskViewer=viewer;
      scan=true;
    }
    if(!viewer) throw Error('无法确认当前用户');
    let ids=[...taskRecords.values()].filter(needsRefresh).map(j=>j.id);
    if(scan){
      const raw=await sdk.storage.keys();
      ids=(Array.isArray(raw)?raw:raw.keys).filter(k=>k.startsWith('job.')).map(k=>k.slice(4));
      for(const key of taskRecords.keys()) if(!ids.includes(key)&&!tracking.has(key)){
        taskRecords.delete(key);unread.delete(key);
      }
    }
    for(const id of ids){
      const job=await getJob(id,viewer);
      if(job?.id!==id){taskRecords.delete(id);unread.delete(id);continue}
      const run=job.route?await stored('run.'+id):null;
      const waiting=job.route&&!job.result&&!terminal(run);
      const error=waiting&&await stored('error.'+id);
      const live=waiting&&run?await liveQueue(job):null;
      const [group,label]=classify(job,run,error,live);
      const record={...job,run,group,label};
      taskRecords.set(id,record);
      if(job.center&&job.result&&!seen.has(id)&&active!==id&&!unread.has(id)){
        const read=await stored('seen.'+id);
        if(read) seen.add(id);
        else if(!seen.has(id)&&active!==id){
          unread.set(id,record);
          pushStatus('调查完成','在包打听任务中心查看新结果');
        }
      }
    }
    updateTasks();
  })().catch(()=>{
    if(centerView?.epoch===view) notice('暂时无法更新任务，请稍后刷新。');
  }).finally(()=>{
    taskRefresh=null;
    if(refreshAgain){refreshAgain=false;refreshTasks(true)}
  });
  return taskRefresh;
}
function initTasks(){
  if(!sdk?.storage) return;
  refreshTasks(true);
  let scheduled;
  try{sdk.storage.watch?.(()=>{
    clearTimeout(scheduled);
    scheduled=setTimeout(()=>{if(!document.hidden) refreshTasks()},350);
  })}catch{}
  setInterval(()=>{
    if(!document.hidden&&[...taskRecords.values()].some(needsRefresh))
      refreshTasks();
  },4500);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){invalidateQueue();refreshTasks(true)}
  });
}
function historyPage(){
  show();
  const epoch=view;
  const bar=el('div','','line'),filters=el('div','','segments taskFilters'),list=el('div','读取中…');
  const reload=btn('刷新',()=>{invalidateQueue();refreshTasks(true)},'text');
  bar.append(el('h1','任务中心'),reload);
  out.append(bar,filters,list);
  if(!sdk?.storage){list.textContent='请在 Mira 内查看插件记录。';return}
  let filter='all',previous='';
  for(const [key,label] of [['all','全部'],['pending','进行中'],['review','待处理'],['done','已完成']]){
    const b=btn(label,()=>{filter=key;render()});
    b.dataset.group=key;
    b.dataset.label=label;
    filters.append(b);
  }
  function render(){
    const records=[...taskRecords.values()];
    const signature=JSON.stringify([filter,...records.map(j=>[j.id,j.label,j.result?.title,unread.has(j.id),j.run?.phase])]);
    if(previous===signature) return;
    previous=signature;
    for(const b of filters.children){
      const key=b.dataset.group;
      b.setAttribute('aria-pressed',String(key===filter));
      const count=records.filter(j=>j.group===key).length;
      b.textContent=b.dataset.label+(count&&key!=='done'?' '+count:'');
    }
    const jobs=records.filter(j=>filter==='all'||j.group===filter);
    list.textContent=jobs.length?'':'暂无符合条件的任务。';
    const order={pending:0,review:1,done:2,closed:3};
    jobs.sort((a,b)=>order[a.group]-order[b.group]||
      (a.group==='pending'?(a.run?.queuedAt||a.at)-(b.run?.queuedAt||b.at):b.at-a.at));
    for(const job of jobs){
      const row=el('div','','line taskRow');
      const entry=btn('',()=>openStoredJob(job.id),'entry');
      const state=el('small',(unread.has(job.id)?'新 · ':'')+(job.watchId?'追踪 · ':'')+job.label+' · '+
        (job.route==='linked'?'关联会话':job.route?'独立调查':'当前会话'),'taskState '+job.group);
      entry.append(state,el('strong',job.result?.title||job.topic||'从对话提取选题'),
        el('small',new Date(job.at).toLocaleString('zh-CN')+(job.budget?' · 预算 '+job.budget:'')));
      const remove=btn('删除',async()=>{
        if(remove.textContent==='删除'){remove.textContent='确认删除';return}
        try{
          if(!await getJob(job.id)) return notice('记录已移除或当前用户无法删除。');
          const run=job.route&&await stored('run.'+job.id);
          if(run&&(!terminal(run)||run.uncertain)) return notice('请先停止或核对原任务。');
          await sdk.storage.remove('job.'+job.id);
          for(const prefix of ['run.','cancel.','error.','seen.']) await sdk.storage.remove(prefix+job.id);
          taskRecords.delete(job.id);
          unread.delete(job.id);
          updateTasks();
        }catch {notice('删除失败，请重试。')}
      },'text');
      remove.disabled=Boolean(job.route&&(job.run&&(!terminal(job.run)||job.run.uncertain)||tracking.has(job.id)||!job.run&&job.group==='pending'));
      row.append(entry,remove);
      list.append(row);
    }
  }
  centerView={epoch,render};
  releaseWatch=()=>{centerView=null};
  invalidateQueue();
  refreshTasks(true);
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
function replaceTopic(topic,apply){
  const use=()=>{
    $('topics').replaceChildren();
    fill(topic);
    apply();
  };
  if(!$('topic').value.trim()||$('topic').value===topic) return use();
  const box=el('div','','destination');
  box.append(el('strong','已有草稿，是否替换？'),el('p',topic),
    btn('保留草稿',()=>box.remove()),btn('替换草稿',use));
  $('topics').replaceChildren(box);
  box.scrollIntoView({block:'nearest'});
}
async function destination(job,apply){
  if(busy||!draftReady) return;
  const original=job.route==='independent'?'independent':job.route==='linked'?'linked:'+job.sourceKey:
    job.currentKey?'current:'+job.currentKey:'';
  const accept=()=>{
    homePage();
    dataMode(false);
    apply();
  };
  if(original&&original===scope&&scope===scopeId()) return accept();
  show();
  const epoch=view,previous=scope;
  const box=el('div','','destination');
  out.append(el('h1','选择调查来源'),el('p',job.topic||'从对话提取的选题'),box);
  box.append(el('strong','仅填入问题，不自动提交。'),
    btn('独立调查 · 不引用会话',()=>{selectRoute('independent');accept()}));
  if(previous&&previous!=='independent'){
    const label=route==='linked'?$('sourceKey').selectedOptions[0].text:currentSession.title;
    box.append(btn('使用当前选择 · '+label,()=>{
      if(scope!==previous||scopeId()!==previous) return notice('来源已变化，请重新选择。');
      accept();
    }));
  }
  if(job.route!=='linked') return;
  try{
    const {sessions}=await sdk.sessions.list({limit:50});
    if(view!==epoch) return;
    const source=sessions.find(s=>s.key&&s.key===job.sourceKey);
    if(!source) throw Error();
    const label=(source.title||'未命名')+' · '+source.agent+' #'+source.key.slice(-6);
    box.append(btn('回到原关联会话 · '+label,()=>{
      manualSource=true;
      $('sourceKey').replaceChildren(new Option(label,source.key));
      selectRoute('linked');
      accept();
    }));
  }catch {box.append(el('p','原会话已不在可选列表中。'))}
}
function reuse(job,counter) {
  destination(job,()=>replaceTopic(job.topic,()=>{
    strategies.restore(job,counter||job.counter);
    notice('已填入原问题。请核对来源，默认仅查网页。');
  }));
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
const strategies=window.createStrategies({$,modes,channels:channelNames,getMode:()=>mode,
  select,webOnly:()=>dataMode(false),stored,storage:sdk?.storage});
function showPool(pool,md,strategy){
  const {ranked,stats,calls,estimated,over}=pool;
  const section=el('details','','evidence');
  section.open=over || !ranked.length || strategy?.layout==='evidence';
  const headline='证据明细 · '+stats.submitted+' 条候选，保留 '+stats.unique+' 条';
  section.append(el('summary',headline));
  const excluded='已排除 '+stats.invalid+' 条无效或不支持的内容、'+stats.undated+' 条日期不明、'+stats.outside+' 条超出日期范围、'+stats.duplicates+' 条重复。';
  section.append(el('p',excluded));
  md.push('## '+headline,excluded);
  if(strategy?.priority){
    const detail='优先来源 · '+channelNames[strategy.priority]+'。基础分占 95%，匹配来源加 5 分。当前展示 '+ranked.filter(r=>r.src===strategy.priority).length+' 条来自该来源。';
    section.append(el('p',detail));
    md.push(detail);
  }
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
function receipt(job){
  const epoch=view,r=job.result;
  const box=el('details','','receipt');
  const summary=el('summary'),body=el('div');
  box.append(summary,body);
  function render(run){
    const pending=job.route&&!terminal(run)&&Date.now()-(run?.startedAt||job.at)<900000;
    const actual=run?.actualModel||'未回传';
    const effort=run?.actualEffort?levelName(run.actualEffort):'未回传';
    const duration=Number.isFinite(run?.elapsedMs)?(run.elapsedMs/1000).toFixed(1)+' 秒':'未回传';
    summary.textContent='执行详情 · '+(pending?'等待后台回执':job.route?actual:'当前会话');
    const rows=[
      '来源 · '+(job.route==='linked'?job.sourceTitle||'关联会话 #'+job.sourceKey?.slice(-6):job.route?'独立调查':'当前会话'),
      '请求配置 · '+(job.route?choiceLabel(job.selection):'沿用当前会话')
    ];
    if(job.route) rows.push('实际模型 · '+actual+'　思考深度 · '+effort,'后台耗时 · '+duration);
    if(run?.startedAt&&run?.queuedAt) rows.push('排队等待 · '+Math.max(0,Math.round((run.startedAt-run.queuedAt)/1000))+' 秒');
    if(job.route==='linked') rows.push('计划引用 '+job.depth+' 条回答 · 实际 '+(Number.isInteger(run?.contextCount)?run.contextCount+' 条':'未回传'));
    if(job.strategy) rows.push('调查策略 · '+strategies.describe(job.strategy));
    if(job.route&&run?.message) rows.push(run.message);
    rows.push('结果 · '+(r.imported?(run?.recovered?'后台原文恢复':'导入原文')+'，引用未核验':'结构化回传'));
    if(!r.imported){
      const count=new Set(r.findings.flatMap(f=>f.sources.map(s=>validUrl(s.url)?.href)).filter(Boolean)).size;
      rows.push((r.pool?'候选 '+r.pool.stats.submitted+' 条 · 保留 '+r.pool.stats.unique+' 条 · ':'')+'引用 '+count+' 个不同链接');
    }
    const pool=r.pool||job.pool;
    rows.push(job.budget==null?'数据预算 · 未记录':job.budget?'全网数据预算 '+job.budget+' · '+(pool?.calls?.length?'估算 '+pool.estimated+' 额度':'费用未回传'):'仅网页 · 未授权付费数据');
    rows.push('模型用量另计，实际费用以 Mira 账单为准。');
    body.replaceChildren(...rows.map(v=>el('div',v)));
    return pending;
  }
  async function read(){
    const run=await stored('run.'+job.id).catch(()=>null);
    if(epoch!==view) return;
    if(render(run||job.run)) timer=setTimeout(read,2000);
  }
  if(render(job.run)) read();
  else if(job.route&&!job.run) read();
  return box;
}
function showImported(job,meta) {
  const {title,reply}=job.result;
  out.append(el('h1',title),el('small',meta),receipt(job),el('p','会话导入 · 以下为原回答，未通过插件核验引用。','card lead'));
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
  markSeen(job);
  if (job.kind==='suggest') return chooseTopics(job);
  show();
  const method=r.methods?.length?r.methods.map(nameOf).join(' + '):nameOf(job.mode);
  const meta=method+' · '+(job.days?'近 '+job.days+' 天':'不限时间')+' · '+new Date(job.at).toLocaleDateString('zh-CN');
  if (r.imported) return showImported(job,meta);
  const layout=job.strategy?.layout;
  const md=['# '+r.title,meta,job.topic];
  out.append(el('h1',r.title),el('small',meta));
  const comparison=job.watchId?follows.compare(job,md):null;
  const marker=out.lastChild;
  if(job.strategy) md.push('调查策略 · '+strategies.describe(job.strategy));
  if(layout==='evidence'&&r.pool) showPool(r.pool,md,job.strategy);
  out.append(el('div',r.summary,'card lead'));
  const lines=trace(r);
  if (lines.length>1) {
    const detail=el('details','','trace');
    detail.open=Boolean(r.fallback || r.audit?.some(x=>x.status!=='ok'));
    detail.append(el('summary',lines[0]+(r.audit?.length?' · last30days':'') ),...lines.slice(1).map(l=>el('div',l)));
    out.append(detail);
  }
  md.push(r.summary,...lines);
  if(layout==='brief'&&r.findings.length) md.push('## 结论速览',r.findings.map(f=>'- '+f.claim).join('\n'),'## 引用与出处');
  if (!r.findings.length) out.append(el('h3','暂无可核实的原文证据'));
  else {
    const urls=new Set(r.findings.flatMap(f=>f.sources.map(s=>validUrl(s.url)?.href)).filter(Boolean));
    out.append(el('h2',r.findings.length+' 条发现 · '+urls.size+' 个原文链接','findingsTitle'));
  }
  for (const [i,f] of r.findings.entries()) {
    const brief=layout==='brief';
    const card=el(brief?'details':'article','',brief?'card briefSources':'card finding');
    card.append(el(brief?'summary':'h3',(i+1)+'. '+f.claim+(brief?' · '+f.sources.length+' 条出处':'')));
    md.push(brief?'### 结论 '+(i+1):'## '+f.claim);
    for (const s of f.sources) {
      const url=validUrl(s.url);
      if (!url) continue;
      const prefix=s.ref?s.ref+' · ':'';
      card.append(btn(prefix+s.title+' ↗',()=>openLink(url),'link'),el('small',[url.hostname,s.date].filter(Boolean).join(' · ')));
      if(s.note) card.append(el('p',s.note));
      md.push('- '+prefix+s.title+' '+s.date+' <'+url.href+'>\n  '+s.note);
    }
    out.append(card);
  }
  md.push('## 局限与反例',r.limits,'## 数据使用（智能体估算）',r.usage);
  out.append(el('h3','局限与反例'),el('p',r.limits),el('h3','数据使用 · 智能体估算'),el('p',r.usage));
  if(r.pool&&layout!=='evidence') showPool(r.pool,md,job.strategy);
  if(job.watchId&&job.baseline&&r.findings.length){
    const full=el('details','','fullReport');
    full.append(el('summary','展开本次完整报告'));
    while(marker.nextSibling) full.append(marker.nextSibling);
    out.append(full);
  }
  out.append(receipt(job));
  const actions=el('div','','actions reportActions');
  actions.append(btn('复制 Markdown',async()=>{if(comparison) await comparison;await copy(md.join('\n\n'))}),
    job.watchId?btn('查看追踪',()=>follows.page()):btn('追踪此主题',()=>follows.save(job)),
    btn('找反例',()=>reuse(job,true)),btn('再查一次',()=>reuse(job,false)),btn('查看历史',historyPage));
  out.append(actions);
}
function healthPanel(){
  const box=el('section','','receipt'),results=el('div');
  results.setAttribute('role','status');
  const check=btn('检查后台环境',async()=>{
    check.disabled=true;
    results.textContent='正在读取本机环境…';
    const version=$('version').textContent;
    const rows=['面板版本 · '+version];
    try{
      const me=await sdk.me();
      const args={appId:me.app.id,owner:me.id};
      const status=await service('probe',args);
      rows.push('后台版本 · '+(status.version||'未知'));
      if(status.version!==version) rows.push('版本不一致，请重新加载插件。');
      else{
        const info=await service('health',args);
        rows.push('本机 Mira CLI · 已连接','Node.js · '+info.node+(parseInt(info.node,10)<20?'，请升级至 20+':''),
          '智能体 · '+(info.agents??'无法读取')+' · 默认智能体模型数 '+(info.models??'无法读取'),
          'Python · '+(info.python||'未检测到 3.10+，可改用网页'),
          'last30days 核心文件 · '+(info.scripts?'可读取':'缺失，请检查安装包'));
      }
    }catch {rows.push('检查未完成，请检查 Mira 桌面端、Node.js 20+ 和服务权限。')}
    rows.push('模型权限、联网搜索与报告回传 · 待实际任务验证');
    results.replaceChildren(...rows.map(s=>el('div',s)));
    check.disabled=false;
  },'text');
  check.id='healthCheck';
  box.append(check,el('small','  不读对话，不启动模型。'),results);
  return box;
}
function helpPage() {
  show();
  out.append(el('h1','如何使用包打听'),
    el('p','输入问题，保留「仅网页」即可开始。后台不可用时，请在「当前会话」核对发送目标。网页调查无需额外安装工具。'),
    healthPanel());
  function group(title,...tips) {
    const section=el('details','','trace');
    section.append(el('summary',title),...tips.map(t=>el('p',t)));
    out.append(section);
  }
  group('三种模式有什么区别？',
    '独立调查不读取工作会话。关联会话只在提取选题或调查时读取选中的回答，排队时以实际执行时的内容为准。发送前请核对引用来源。',
    '当前会话直接向已连接的窗口发送任务，沿用该会话的模型。连接状态只确认发送目标，无法验证会员或搜索权限。');
  group('没有 Plus 能用吗？怎么计费？',
    '仅网页无需个人 Plus，六种方法都能用。模型需要支持网页搜索，部分平台内容可能缺失。调查和提取选题都会使用模型用量。',
    '三站速查计划各查一页小红书、知乎和 B 站，预算 0.034 额度。全网数据先查平台和价格，再按预算请求。权限不足或价格超预算时应跳过。预算是提示中的软约束，实际费用以 Mira 账单为准。',
    '付费来源只选一次，提交后自动恢复仅网页。报告可展开证据明细，查看候选、去重和估算费用。');
  group('如何选择方法、模板与模型？',
    ...modes.map(([,name,hint])=>name+' · '+hint),
    '展开「调查策略」可搭配方法、指定优先来源、报告结构和反例偏好。优先来源不会增加权限。模板不保存问题、会话、模型或付费设置。调查重点会交给模型，请只填公开信息。',
    '展开「模型与思考」可为后台任务选择智能体、模型和思考深度。勾选「仅下次」后，提交一次调查或选题就会恢复常用设置。');
  group('如何停止调查或找回结果？',
    '后台任务需要 Node.js 20+ 和托管服务权限，按顺序运行。打开「任务」查看进度。停止后请等待确认。服务中断后可继续未启动的排队任务，已启动的任务可尝试「恢复原任务」，只核对回执，不会重跑。',
    '历史保存在 Mira 插件存储中，删除记录不会清除会话或停止调查。当前会话缺少回传工具时，可打开待回传记录，粘贴导入回答。');
  group('草稿和追踪如何工作？',
    '按来源保存问题和引用条数，最多保留 16 份草稿。「清空草稿」只删除当前草稿。请勿输入隐私信息。',
    '点「＋追踪」或「追踪此主题」，默认每 7 天提醒。自动复查需单独确认，使用 Mira 默认模型和仅网页模式。面板关闭时不会启动复查。完成提醒只在插件面板内显示。对比只检查结论文字和引用链接，无法判断事实是否反转。');
}
for (const b of document.querySelectorAll('[data-icon]')) b.prepend(icon(b.dataset.icon));
for (const b of $('routes').children) b.onclick=()=>{homePage();selectRoute(b.dataset.route)};
$('sourceKey').onchange=()=>{manualSource=true;switchDraft();syncButtons();$('useFocus').hidden=!focusedKey||focusedKey===$('sourceKey').value};
$('depth').onchange=saveDraft;
$('clearDraft').onclick=()=>{$('depth').value='1';fill('')};
$('useFocus').onclick=()=>{$('sourceKey').value=focusedKey;$('sourceKey').onchange()};
$('modelBox').ontoggle=()=>{
  if(!$('modelBox').open) return;
  priorChoice=fixed;
  if(!loaded&&bridge) loadAgents();
};
$('temporary').onchange=()=>{
  if($('temporary').checked) rememberChoice(priorChoice);
  else if(!modelBlocked) rememberChoice(selection);
  if(!modelBlocked) modelState($('temporary').checked?'提交下一次后台调查或选题后恢复常用设置。':'已选择常用设置。');
};
$('reloadModels').onclick=()=>loadAgents();
$('resetModels').onclick=()=>{agentEl.value='';loadModels()};
agentEl.onchange=()=>loadModels();
modelEl.onchange=()=>levels();
levelEl.onchange=saveChoice;
$('filterModels').oninput=()=>filterModels(modelEl.value||selection?.model);
window.addEventListener('focus',detectFocus);
document.addEventListener('visibilitychange',detectFocus);
document.addEventListener('pointerenter',()=>{if(Date.now()-lastFocusAt>8000) detectFocus()});
for(const [id,name] of modes) $('method').add(new Option(name,id));
$('method').onchange=()=>select($('method').value);
$('example').onclick=()=>{
  if($('topic').value) return;
  dataMode(false);
  fill('近 30 天，AI 会议记录工具的用户最常抱怨什么？请列出原文和反例。');
};
for (const b of $('sources').children) b.onclick=()=>dataMode(b.dataset.live==='domestic'?'domestic':b.dataset.live==='true');
$('topic').oninput=()=>{count();notice();saveDraft()};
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
  if(route==='current') showSession(currentSession);
  else {
    $('sessionHint').hidden=!expanded;
    $('sessionDetail').setAttribute('aria-expanded',String(expanded));
  }
};
$('refresh').onclick=()=>route==='current'?binding(true):connectBackground(true);
let userInteracted=false;
for(const event of ['pointerdown','keydown','input','change']){
  document.addEventListener(event,()=>{userInteracted=true},{once:true,capture:true});
}
selectRoute('independent',true);
initDrafts();
initTasks();
follows.init();
window.addEventListener('focus',()=>binding());
document.addEventListener('visibilitychange',()=>binding());
setInterval(()=>binding(),5000);
