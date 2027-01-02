import { randomBytes } from 'node:crypto';

const running=new Set();
const validId=id=>/^bdt-[a-z0-9]{10,40}$/.test(id);
const structured=job=>job?.result&&!job.result.imported&&Array.isArray(job.result.findings);

const MODES=['auto','recent','deep','reviews','compare','needs','verify'];
const DAYS=[0,1,7,30,90,365];
const ALSO=['','recent','deep','reviews','compare','needs','verify'];
const PRIORITY=['','web','zhihu','xiaohongshu','bilibili','devto','hackernews'];
const LAYOUTS=['standard','brief','evidence'];
function validStrategy(mode,strategy){
  if(strategy==null) return null;
  const {also,priority,layout,focus}=strategy;
  if(!ALSO.includes(also)||(also&&(mode==='auto'||also===mode))||
     !PRIORITY.includes(priority)||!LAYOUTS.includes(layout)||
     typeof focus!=='string'||focus.length>160)
    throw Error('追踪策略无效，请重新保存');
  return {also,priority,focus,layout};
}

// The panel owns preferences. Only the service advances the cursor and consumes
// automatic runs. The revision and previous ID reject stale or repeated clicks.
export async function reviewTopic(args,host,signal,submit,now=Date.now()){
  const {id,owner,revision,previous,automatic}=args;
  const key=JSON.stringify([args.appId,owner,id]);
  if(running.has(key)) throw Error('该主题正在提交，请稍后刷新');
  running.add(key);
  const read=async key=>(await host.app('storage.get',{key})).value;
  const write=(key,value)=>host.app('storage.set',{key,value});
  const drop=key=>host.app('storage.remove',{key});
  const planKey='watch.'+id,cursorKey='pulse.'+id;
  try{
    const plan=await read(planKey);
    const cursor=await read(cursorKey);
    if(!validId(id)||!owner||plan?.owner!==owner||plan.id!==id||!revision||plan.revision!==revision||
       (cursor?.last||'')!==previous||typeof automatic!=='boolean'||
       ![1,7,30].includes(plan.interval)||!Number.isFinite(plan.changed)||
       !MODES.includes(plan.mode)||!DAYS.includes(plan.days)||
       typeof plan.topic!=='string'||!plan.topic.trim()||plan.topic.length>600)
      throw Error('追踪设置已变化，请刷新后重试');
    const strategy=validStrategy(plan.mode,plan.strategy);
    const used=cursor?.revision===revision?cursor.used:0;
    const due=Math.max(plan.changed,cursor?.at||0)+plan.interval*86400000;
    if(automatic&&(plan.auto!==true||!Number.isInteger(used)||used<0||used>=3||!Number.isFinite(due)||now<due))
      throw Error('未开启自动复查、次数已用完或尚未到期');
    let baseline=cursor?.base||plan.base||'';
    if(previous){
      if(!validId(previous)) throw Error('追踪记录无效');
      const last=await read('job.'+previous);
      const state=await read('run.'+previous);
      if(last&&(last.owner!==owner||last.watchId!==id)) throw Error('无法核对上次任务');
      if(state?.uncertain||state&&!['done','failed','cancelled'].includes(state.phase))
        throw Error('上次复查仍在执行或等待核对，请查看任务中心');
      if(last&&!state&&!await read('error.'+previous)) throw Error('上次任务尚未确认，请在任务中心核对');
      if(automatic&&(!structured(last)||state?.phase!=='done'||!last.result.findings.length))
        throw Error('上次复查缺少有效结果，请先手动复查');
      if(structured(last)&&last.result.findings.length) baseline=previous;
    }
    if(baseline&&!validId(baseline)) throw Error('对照报告编号无效');
    const jobId='bdt-'+randomBytes(10).toString('hex');
    // No model override, linked context, external scripts or paid budget can be
    // inherited from the original report.
    const job={id:jobId,owner,version:3,center:true,kind:'investigate',at:now,
      route:'independent',topic:plan.topic,mode:plan.mode,days:plan.days,counter:plan.counter===true,
      domestic:false,budget:0,publicEngine:false,watchId:id,baseline,automatic};
    if(strategy) job.strategy=strategy;
    const current=await read(planKey);
    if(signal.aborted||current?.revision!==revision||current?.owner!==owner) throw Error('追踪设置已变化，未提交');
    await write('job.'+jobId,job);
    const nextCursor={last:jobId,base:baseline,revision,used:used+Number(automatic),at:now};
    let cursorWritten=false;
    try{
      await write(cursorKey,nextCursor);
      cursorWritten=true;
      if(signal.aborted||(await read(planKey))?.revision!==revision) throw Error('追踪设置已变化，未提交');
      await submit(jobId);
    }catch(error){
      // Roll back only if submit never created a run record (no chance of duplicate launch).
      const started=await read('run.'+jobId).catch(()=>true);
      if(!started){
        if(cursorWritten){
          await (cursor?write(cursorKey,cursor):drop(cursorKey)).catch(()=>{});
        }
        await drop('job.'+jobId).catch(()=>{});
      }else{
        await write('error.'+jobId,String(error.message).slice(0,160));
      }
      throw error;
    }
    return {id:jobId};
  }finally{running.delete(key)}
}
