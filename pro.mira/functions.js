// A single result key per request prevents one conversation replacing another.
const clean = (s, n = 400) => typeof s === 'string' ? s.trim().slice(0,n) : '';
const list = (a,n) => Array.isArray(a) ? a.slice(0,n) : [];
function source(s) {
  const url = clean(s?.url, 1200);
  if (!/^https?:\/\/[^/\s@\\]+(?:[/?#][^\s\\]*)?$/i.test(url)) return null;
  return {url, title:clean(s.title,150) || url, date:clean(s.date,35), note:clean(s.note,220)};
}
export async function deliver(a,ctx) {
  if (!/^bdt-[a-z0-9]{10,40}$/.test(a?.id || '')) throw Error('请求编号无效');
  const key='job.'+a.id;
  const storage=ctx.space.storage;
  const raw=await storage.get(key);
  const job=raw?.value ?? raw;
  if (!job || job.id!==a.id || job.result) throw Error('请求不在等待中，请直接在会话展示结果');
  let result;
  if (job.kind==='suggest') {
    const topics=list(a.topics,3).map(t=>clean(t,160)).filter(Boolean);
    if (!topics.length) throw Error('缺少选题');
    result={topics};
  } else {
    const findings=list(a.findings,6).map(f=>({
      claim:clean(f?.claim,420), sources:list(f?.sources,3).map(source).filter(Boolean)
    }));
    if (!clean(a.summary) || !clean(a.usage) || !clean(a.limits) ||
        !Array.isArray(a.findings) || findings.some(f=>!f.claim || !f.sources.length)) {
      throw Error('请提供 summary、usage、limits、findings，每条发现需有有效的原文网址');
    }
    result={title:clean(a.title,120)||job.topic||'对话调查',summary:clean(a.summary,900),
      limits:clean(a.limits,550),usage:clean(a.usage,350),findings};
  }
  await storage.set(key,{...job,result});
  return {ok:true,id:job.id};
}
