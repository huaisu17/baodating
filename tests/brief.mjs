import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../pro.mira/ui/report.js',import.meta.url),'utf8');
const {inspectReport,composeBrief}=runInNewContext(code+'\n;({inspectReport,composeBrief})',{
  validUrl(value){try{return new URL(value)}catch{return null}}
});
const source=(n,stance='support')=>({
  url:'https://example.org/'+n,ref:'E'+n,stance,date:'2027-01-01',
  title:'出处 '+n,sourceType:'paper'
});
function sample(groups){
  const findings=groups.map((sources,i)=>({claim:'结论'+(i+1),sources}));
  const job={at:Date.parse('2027-01-02T08:00:00Z'),days:7,sourceKey:'private-session',
    result:{title:'简报',summary:'演示 https://example.org/?token=private',limits:'样本有限',findings,pool:{ranked:groups.flat()}}};
  const audit=inspectReport(job);
  return {audit,brief:composeBrief(job,audit,'近 7 天'),plain:composeBrief(job,audit,'近 7 天',false)};
}
const many=sample([[source(1),source(2),source(3)],[source(4),source(5),source(6)],
  [source(7),source(8),source(9,'counter')]]);
assert.equal(many.brief.match(/https:/g).length,6);
assert.match(many.brief,/example\.org\/9>/);
assert.match(many.brief,/结论3.*反例与质疑.*支持|结论3.*支持.*反例与质疑/);
assert.match(many.brief,/部分链接已省略/);
assert.doesNotMatch(many.plain,/https:|private-session|\[\d+\]/);
assert.doesNotMatch(many.brief,/token=|private/);
assert.match(many.plain,/结论3.*存在分歧/);
const six=sample(Array.from({length:6},(_,i)=>[source(2*i+1),source(2*i+2)]));
for(let i=1;i<=6;i++) assert.match(six.brief,new RegExp('结论'+i+'.*支持 \\['));
const shared=sample([[source(1)],[source(1,'counter')]]);
assert.equal(shared.brief.match(/https:/g).length,1);
assert.match(shared.brief,/反例与质疑 \[1\]/);
assert.equal(shared.audit.findings[1].label,'缺少明确支持');
const stale=sample([[{...source(1),date:'2026-11-01'}],[{...source(2),date:''}]]);
assert.equal(stale.audit.findings[0].label,'缺少时段内支持');
assert.equal(stale.audit.findings[1].label,'支持日期待核对');
assert.doesNotMatch(stale.brief,/https:/);
const privateURL=sample([[{...source(1),url:'https://example.org/p?%74oken=secret'},
  {...source(2),url:'https://example.org/file?X-Amz-Signature=private'},
  {...source(3),url:'https://example.org/'+'x'.repeat(351)}]]);
assert.doesNotMatch(privateURL.brief,/https:|secret|private/);
assert.match(privateURL.brief,/省略/);
assert.match(sample([]).brief,/暂无可核实/);
console.log('PASS: per-finding links, counterexamples, duplicate URLs, date limits and text-only briefs');
