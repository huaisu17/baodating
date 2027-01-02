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
  const hint=reason?reason.replace(/[。！]+$/,'')+'。请刷新重试，或点右上角「？」检查后台环境。也可切换到「当前会话」。':'可以单独选择模型。报告完成后可继续追问，点「调查完毕」归档，需要确认权限时请在 Mira 中处理。';
  $('sessionBar').dataset.state=ready?'ready':reason?'offline':'checking';
  $('connection').textContent=label;
  $('sessionTitle').textContent=title;
  $('sessionDetail').title=hint;
  $('sessionDetail').setAttribute('aria-expanded',String(expanded));
  $('sessionHint').textContent=hint;
  $('sessionHint').hidden=!reason&&!expanded;
  $('binding').textContent='消耗模型用量 · 点「调查完毕」归档';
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
  strategies.picker.refresh();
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
  if(params.publicEngine){
    params.sources=strategies.picker.selection();
    if(!params.sources){
      $('engineRow').open=true;
      return notice('请自选 1 至 4 个公开源，或切换到智能匹配。');
    }
    const repo=$('publicRepo').value.trim(),feed=$('releaseFeed').value;
    if(repo&&(!/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_][a-z0-9_.-]{0,99}$/i.test(repo)||repo.includes('..')||repo.endsWith('.git'))){
      $('engineRow').open=true;
      $('publicRepo').focus();
      return notice('请填写公开仓库的 owner/repo，例如 microsoft/vscode。不要填写网址、密钥或私有仓库。');
    }
    if(repo) params.repo=repo;
    if(feed) params.feed=feed;
  }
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
    if(kind==='investigate') strategies.clearExtras();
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
    if(job.kind==='investigate') strategies.clearExtras();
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
async function submitFollowUp(parent,{topic,mode:nextMode,focusIndex}){
  const text=String(topic||'').trim();
  if(!text||text.length>400) throw Error('请输入 1 至 400 字的追问问题。');
  if(!sdk?.service?.call) throw Error('当前环境不支持后台追问，可点「复制交接摘要」贴进会话追问。');
  const me=await sdk.me();
  if(!me?.id||!me?.app?.id) throw Error('无法确认当前用户，请刷新后重试。');
  const args={owner:me.id,appId:me.app.id};
  const info=await service('probe',args);
  if(!info?.ready||info.version!==$('version').textContent) throw Error('后台服务暂不可用或版本不一致，请刷新后重试。');
  const id='bdt-'+Array.from(crypto.getRandomValues(new Uint8Array(10)),x=>x.toString(16).padStart(2,'0')).join('');
  const job={id,owner:me.id,version:3,center:true,kind:'investigate',route:'independent',at:Date.now(),
    topic:text,mode:nextMode||'deep',days:nextMode==='recent'?(parent.days||30):0,
    publicEngine:false,domestic:false,budget:0,counter:false,parentId:parent.id};
  if(Number.isInteger(focusIndex)) job.focusIndex=focusIndex;
  await sdk.storage.set('job.'+id,job);
  monitorTask(job);
  launchService('run',job,{...args,id});
  waitFor(job);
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
  const evidence=el('div','','pendingEvidence');
  const hint=el('small','','callbackHint');
  hint.hidden=true;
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
    el('small',job.route?choiceLabel(job.selection):'当前会话'),track,status,hint,proceed,stop,resume,evidence,again,recovery,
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
        evidence.replaceChildren();
        hint.hidden=true;
        heading.textContent='记录不可用';
        status.textContent='记录已移除或当前用户无法查看，请返回任务中心。';
        track.hidden=stop.hidden=resume.hidden=proceed.hidden=again.hidden=recovery.hidden=true;
        return;
      }
      if (updated.result) return openJob(updated);
      if(updated.pool&&!evidence.childElementCount){
        showPool(updated.pool,[],updated.strategy,evidence,true);
      }
      let elapsed=Math.floor((Date.now()-job.at)/1000);
      let label=job.kind==='suggest'?'已发送，等待选题': '请求已发送，等待候选证据';
      hint.hidden=Boolean(job.route)||elapsed<30;
      if(!hint.hidden) hint.textContent=updated.pool
        ?'排序已完成。若会话已结束却没有报告，可粘贴原回答。'
        :'如果会话已经回答，可能未加载回传工具。请先核对原回答，再粘贴导入。';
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
      const quiet=await quietReview(job,run,viewer);
      if(quiet) record.label='结论与引用未变';
      taskRecords.set(id,record);
      // The report tool can finish before the background session closes.
      const settling=job.automatic&&job.watchId&&job.result&&needsRefresh(record);
      if(!quiet&&!settling&&job.center&&job.result&&!seen.has(id)&&active!==id&&!unread.has(id)){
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
      const state=el('small',(unread.has(job.id)?'新 · ':'')+(job.watchId?'追踪 · ':job.parentId?'追问 · ':'')+job.label+' · '+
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
const channelNames={xiaohongshu:'小红书',zhihu:'知乎',bilibili:'B 站',web:'网页',hackernews:'Hacker News',devto:'DEV'};
const strategies=window.createStrategies({$,modes,channels:channelNames,getMode:()=>mode,
  select,webOnly:()=>dataMode(false),stored,storage:sdk?.storage});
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
  group('报告里的支持与反例怎么看？',
    '一条材料对不同结论可能有不同作用。绿色为支持，橙色为反例与质疑。未标立场的材料单独展示。来源类型由模型判断，点击链接可核对原文。',
    '展开「引用检查」查看编号、域名、日期及缺失渠道。域名数量不能证明来源相互独立。排序分只影响阅读顺序。',
    '当部分发现有反例时，点「含反例的发现」集中查看。筛选不影响复制范围。',
    '展开「预览交接摘要」核对内容，也可取消附上链接。摘要在本地生成，最多选 6 个原文链接，优先覆盖各条发现并保留反例。导入的原回答仍可复制 Markdown。',
    '展开「导出 HTML 简报」可保存全部发现和引用说明。若下载未启动，请复制源码保存为 .html 文件。分享前请先检查内容和网址。');
  group('如何追问细节并汇总导出？',
    '在结构化报告底部展开「追问细节 · 带本报告再查证」，可选择针对整份报告或某一条发现，指定追问方式（默认深度调查），输入 1–400 字即可发起。',
    '同会话省额度：后台调查完成后默认保留原会话。点「调查完毕」归档之前，追问会直接发回同一个会话，不重复发送原报告摘要，保留完整上下文。',
    '点「调查完毕」才会归档该后台会话（共享同一会话的追问记录会同步标记已归档）。归档后再追问，或从「当前会话」报告追问，会自动新开独立会话并附带脱敏原报告摘要。',
    '追问默认仅网页，不继承原付费预算、私有会话或指定模型，消耗模型用量。若同一会话内还有正在执行的追问，请等待完成或停止后再点「调查完毕」。',
    '双向互链与汇总导出：子报告顶部可点回原报告，导出的 Markdown、交接摘要和 HTML 简报会自动注明「追问自：…」。原报告的「后续追问」里支持「汇总复制 Markdown」和「汇总下载 HTML」，可将原报告与全部已完成追问合并导出（支持多级追问）。');
  group('如何补充公开更新？',
    '展开「调查来源」勾选 last30days，六种方法都可用。智能匹配按问题和方法在本地选择，模板保存当前匹配出的来源。也可自选 1 至 4 个来源。Hacker News、DEV 和 Crossref 会收到公开关键词。其余订阅由 Python 3.10+ 读取后在本地筛选。',
    '可以另填公开仓库查 GitHub 发布和 Issues，或选 Python、Node.js 官方 RSS。附加项不存进模板。每路最多读取 30 条，其他资讯订阅最多 60 条。Crossref 仅检索论文元数据。展开报告的调查方法可核对各路回执，未匹配只代表本次样本没有命中。');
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
    '点「＋追踪」或「追踪此主题」，默认每 7 天提醒。自动复查需单独确认，使用 Mira 默认模型和仅网页模式。面板关闭时不会启动复查。对比会检查结论文字、链接和引用立场，事实是否反转需人工核对。自动复查若引用检查通过且这些内容未变，只保留记录，不新增未读提醒。');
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
$('publicRepo').oninput=()=>notice();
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
