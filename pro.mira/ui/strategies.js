'use strict';
// Template names stay in plugin storage. Only the four investigation preferences
// enter the prompt. Never copy topics, conversations or paid settings into a preset.
window.createStrategies=function({$,modes,channels,getMode,select,webOnly,stored,storage}){
  const key='strategies.v8';
  const layouts={standard:'标准报告',brief:'结论速览',evidence:'证据优先'};
  const presets=[
    {name:'口碑与痛点',mode:'reviews',days:90,publicEngine:false,counter:true,
      strategy:{also:'needs',priority:'zhihu',layout:'evidence',focus:'区分真实使用经历和转述，找出反复出现的问题、影响人群和替代方案。'}},
    {name:'技术趋势核查',mode:'recent',days:30,publicEngine:false,counter:false,
      strategy:{also:'verify',priority:'hackernews',layout:'standard',focus:'用官方发布记录核对社区讨论，区分已经上线的功能和计划。'}},
    {name:'竞品速览',mode:'compare',days:0,publicEngine:false,counter:false,
      strategy:{also:'reviews',priority:'',layout:'brief',focus:'按上手成本、核心差异和适用人群归纳，标出无法验证的信息。'}}
  ];
  const choice=$('templateChoice'),name=$('templateName'),save=$('saveTemplate'),remove=$('deleteTemplate');
  const also=$('also'),priority=$('priority'),layout=$('layout'),focus=$('focusNote');
  let templates=[],saving=false,confirmation='',ready=false;
  const hint=text=>{$('strategyFeedback').textContent=text};
  const methods=modes.map(m=>m[0]);
  const known=t=>typeof t?.name==='string'&&t.name.trim()&&t.name.length<=24&&
    (t.mode==='auto'||methods.includes(t.mode))&&[0,1,7,30,90,365].includes(t.days)&&
    typeof t.publicEngine==='boolean'&&typeof t.counter==='boolean'&&
    (t.strategy?.also===''||t.mode!=='auto'&&methods.includes(t.strategy?.also)&&t.mode!==t.strategy.also)&&
    (t.strategy.priority===''||Object.hasOwn(channels,t.strategy.priority))&&
    Object.hasOwn(layouts,t.strategy.layout)&&typeof t.strategy.focus==='string'&&t.strategy.focus.length<=160;
  for(const [id,title] of modes) also.add(new Option(title,id));
  for(const [id,title] of Object.entries(channels)) priority.add(new Option(title,id));
  function options(selected=''){
    choice.replaceChildren(new Option('选择模板…',''));
    for(const [title,items,prefix] of [['内置模板',presets,'p'],['我的模板',templates,'u']]){
      if(!items.length) continue;
      const group=document.createElement('optgroup');
      group.label=title;
      items.forEach((t,i)=>group.append(new Option(t.name,prefix+i)));
      choice.append(group);
    }
    choice.value=selected;
  }
  function read(){
    return {also:also.value,priority:priority.value,layout:layout.value,focus:focus.value.trim()};
  }
  function snapshot(){
    const strategy=read();
    return strategy.also||strategy.priority||strategy.layout!=='standard'||strategy.focus?strategy:undefined;
  }
  function sync(){
    confirmation='';
    remove.textContent='删除模板';
    remove.hidden=!choice.value.startsWith('u');
    const mode=getMode();
    also.disabled=mode==='auto';
    also.options[0].text=also.disabled?'先选主方法':'不搭配';
    for(const opt of also.options) opt.disabled=opt.value===mode;
    if(also.disabled||mode===also.value) also.value='';
    $('engineRow').hidden=mode!=='auto'&&mode!=='recent'&&also.value!=='recent';
    $('publicSources').hidden=!$('engine').checked;
    if($('engineRow').hidden||!$('engine').checked) clearExtras();
    const labels=[also.value?'搭配'+also.selectedOptions[0].text:'',channels[priority.value],
      layout.value==='standard'?'':layouts[layout.value],focus.value.trim()?'已设重点':'',$('counter').checked?'查反例':''];
    $('strategySummary').textContent=labels.filter(Boolean).join(' · ')||(choice.value?choice.selectedOptions[0].text:'自定义与常用模板');
  }
  function clearExtras(){
    $('publicRepo').value=$('releaseFeed').value='';
  }
  function clear(){
    clearExtras();
    also.value=priority.value=focus.value=choice.value=name.value='';
    layout.value='standard';
    $('counter').checked=false;
    hint('');
    sync();
  }
  function apply(t){
    clearExtras();
    select(t.mode);
    $('days').value=String(t.days);
    $('engine').checked=Boolean(t.publicEngine);
    $('counter').checked=Boolean(t.counter);
    also.value=t.strategy?.also||'';
    priority.value=t.strategy?.priority||'';
    layout.value=t.strategy?.layout||'standard';
    focus.value=t.strategy?.focus||'';
    webOnly();
    sync();
  }
  function restore(job,counter){
    clear();
    apply({...job,counter});
    $('strategyBox').open=Boolean(counter||job.strategy);
  }
  function reset(){
    clear();
    select('auto');
    $('days').value='0';
    $('engine').checked=false;
    sync();
    webOnly();
  }
  choice.onchange=()=>{
    if(!choice.value) return reset();
    const own=choice.value.startsWith('u');
    const t=(own?templates:presets)[Number(choice.value.slice(1))];
    if(!t) return;
    name.value=own?t.name:'';
    apply(t);
    hint('已套用「'+t.name+'」 · 仅网页');
  };
  $('resetStrategy').onclick=reset;
  for(const field of [also,priority,layout,focus,$('counter'),name,$('days'),$('engine')]){
    const onEdit=()=>{hint('');sync()};
    field.addEventListener('input',onEdit);
    field.addEventListener('change',onEdit);
  }
  async function write(next,selected,message){
    if(saving||!ready) return;
    saving=true;
    $('strategyBox').inert=true;
    const oldScope=scope;
    try{
      await storage.set(key,{items:next});
      templates=next;
      options(oldScope===scope?selected:'');
      if(oldScope===scope){
        if(!selected) name.value='';
        hint(message);
      }
      sync();
    }catch{hint('未能保存更改，请检查插件存储。')}
    finally {saving=false;$('strategyBox').inert=false}
  }
  save.onclick=()=>{
    const title=name.value.trim();
    if(!title) return hint('请先输入模板名称。');
    const index=templates.findIndex(t=>t.name===title);
    if(index<0&&templates.length>=20) return hint('已保存 20 个模板，请先删除不需要的模板。');
    if(index>=0&&confirmation!=='save:'+title){
      confirmation='save:'+title;
      return hint('已有同名模板，再点保存将覆盖「'+title+'」。');
    }
    const t={name:title,mode:getMode(),strategy:read(),days:Number($('days').value),
      publicEngine:$('engine').checked,counter:$('counter').checked};
    if(!known(t)) return hint('请核对调查策略。');
    write([t,...templates.filter(x=>x.name!==title)],'u0','已保存「'+title+'」。');
  };
  remove.onclick=()=>{
    if(!choice.value.startsWith('u')) return;
    if(confirmation!=='delete'){
      confirmation='delete';
      remove.textContent='确认删除';
      return hint('将删除「'+choice.selectedOptions[0].text+'」，保留当前表单和已提交任务。');
    }
    write(templates.filter((_,i)=>'u'+i!==choice.value),'','模板已删除。');
  };
  let scope=0;
  function switchSource(){
    scope++;
    if(choice.value||snapshot()||name.value) reset();
    else clear();
  }
  options();
  save.disabled=true;
  stored(key).then(data=>{
    templates=(data?.items||[]).filter(known).slice(0,20);
    options(choice.value);
    ready=true;
    save.disabled=false;
  }).catch(()=>hint('模板存储暂不可用，仍可设置本次调查。'));
  return {sync,snapshot,restore,switchSource,clearExtras,describe(s){
    if(!s) return '';
    return [s.also?'搭配'+modes.find(m=>m[0]===s.also)?.[1]:'',s.priority?'优先'+channels[s.priority]:'',
      layouts[s.layout],s.focus?'重点 · '+s.focus:''].filter(Boolean).join(' · ');
  }};
};
