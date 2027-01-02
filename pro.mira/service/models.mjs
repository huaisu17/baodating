const allowedId=s=>typeof s==='string'&&s.length>0&&s.length<=300&&!/[\u0000-\u001f]/.test(s);
export function agentChoices(data){
  return data.agents.filter(a=>a.installed&&allowedId(a.id)&&a.id!=='echo')
    .map(a=>({id:a.id,label:a.label||a.id}));
}

// An explicit empty effort list means this model has no adjustable level.
export function modelChoices(data){
  const choices=[];
  for(const m of data.models||[]){
    if(!allowedId(m.id)||m.hidden||m.enabled===false||m.available===false) continue;
    const items=data.effortByModel?.[m.id]??data.effort??[];
    const efforts=items.map(e=>typeof e==='string'?e:e.id).filter(allowedId);
    const label=[m.label||m.id,m.providerName].filter(Boolean).join(' · ');
    choices.push({id:m.id,label,efforts});
  }
  return choices;
}

export function validateSelection(choice,agents,data){
  if(!choice) return {};
  const {agent,model,effort}=choice;
  if(!agents.some(a=>a.id===agent)||data.agent!==agent) throw Error('智能体已不可用，请重新选择');
  const found=modelChoices(data).find(m=>m.id===model);
  if(!found) throw Error('已选模型已不可用，请重新选择');
  if(effort&&!found.efforts.includes(effort)) throw Error('该模型不支持此思考深度，请重新选择');
  return {agent,model,...(effort?{effort}:{})};
}
