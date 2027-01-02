import { createInterface } from 'node:readline';
import { probe, health, run, catalog, focus, cancel, archive, resume, version, queue, requeue, shutdown, follow } from './runner.mjs';

const fields={appId:{type:'string'},owner:{type:'string'}};
const schema=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const tools=[
  {name:'probe',description:'Check this plugin and the local desktop connection.',inputSchema:schema(fields)},
  {name:'health',description:'Check local dependencies without submitting a task.',inputSchema:schema(fields)},
  {name:'catalog',description:'Read model choices for an installed agent.',inputSchema:schema({...fields,agent:{type:'string'},offset:{type:'integer'}})},
  {name:'focus',description:'Match the current Mira tab to a visible session.',inputSchema:schema(fields)},
  {name:'queue',description:'Read live queue IDs for this user and plugin.',inputSchema:schema(fields)},
  {name:'follow',description:'Review an explicitly saved topic, using only public web sources.',inputSchema:schema({...fields,id:{type:'string'},revision:{type:'string'},previous:{type:'string'},automatic:{type:'boolean'}})},
  {name:'requeue',description:'Continue a waiting, never started task on explicit request.',inputSchema:schema({...fields,id:{type:'string'}})},
  {name:'cancel',description:'Stop one active investigation by request ID.',inputSchema:schema({...fields,id:{type:'string'}})},
  {name:'archive',description:'Archive a finished research session by request ID.',inputSchema:schema({...fields,id:{type:'string'}})},
  {name:'resume',description:'Recover an existing investigation without launching another.',inputSchema:schema({...fields,id:{type:'string'}})},
  {name:'run',description:'Only for pending investigations from the Baodating panel.',inputSchema:schema({...fields,id:{type:'string'}})}
];
const send=message=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...message})+'\n');
const active=new Map();
async function handle({id,method,params={}}) {
  if(method==='notifications/cancelled') return active.get(params.requestId)?.abort();
  if(id==null) return;
  if(method==='initialize') return send({id,result:{protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'bdt-local',version}}});
  if(method==='ping') return send({id,result:{}});
  if(method==='tools/list') return send({id,result:{tools}});
  if(method!=='tools/call'||!tools.some(t=>t.name===params.name)) return send({id,error:{code:-32601,message:'Unknown method'}});
  const controller=new AbortController();
  active.set(id,controller);
  try {
    const progressToken=params._meta?.progressToken;
    let progress=0;
    const report=message=>{
      if(progressToken!=null) send({method:'notifications/progress',params:{progressToken,progress:++progress,message}});
    };
    const data=await ({probe,health,run,catalog,focus,cancel,archive,resume,queue,requeue,follow})[params.name](params.arguments,controller.signal,report);
    send({id,result:{content:[{type:'text',text:JSON.stringify(data)}]}});
  } catch(e) {
    send({id,result:{isError:true,content:[{type:'text',text:e.message.slice(0,200)}]}});
  } finally {active.delete(id)}
}
const input=createInterface({input:process.stdin,crlfDelay:Infinity});
input.on('line',line=>{
  try {handle(JSON.parse(line)).catch(()=>{});}
  catch {send({id:null,error:{code:-32700,message:'Invalid JSON'}})}
});
input.on('close',()=>{shutdown();for(const controller of active.values()) controller.abort()});
