// Build a separate public tree from an explicit list. Never publish the workspace.
import {readFileSync,writeFileSync,mkdirSync,existsSync,lstatSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const out=resolve(process.argv[2]);
assert(!existsSync(out),'Choose a fresh output directory');
const manifest=JSON.parse(readFileSync('plugin.json','utf8'));
assert.match(manifest.version,/^\d+\.\d+\.\d+$/);
const files=['plugin.json','.mcp.json','LICENSE','pro.mira/functions.js',
  ...['cover','shot-1-guide','shot-2-modes-budget','shot-3-report-history'].map(n=>'pro.mira/assets/'+n+'.png'),
  ...['panel.html','panel.js','panel.css','modes.js','icon.png','owl.svg','strategies.js','tracking.js'].map(n=>'pro.mira/ui/'+n),
  ...['server','runner','models','queue','follow'].map(n=>'pro.mira/service/'+n+'.mjs'),
  ...['recent','deep','needs','reviews','compare','verify'].map(n=>'skills/bdt-'+n+'/SKILL.md'),
  ...['LICENSE.last30days','UPSTREAM.md','upstream.sha256','scripts/research.py'].map(n=>'skills/bdt-recent/'+n),
  ...'__init__ cjk dates dedupe devto entity_extract fetch_memo fusion hackernews health http log query reddit_refs relevance rerank rust_accel schema signals'.split(' ').map(n=>'skills/bdt-recent/scripts/l30/'+n+'.py')];
for(const file of [...files,'README.md']){
  const source=file==='README.md'?'tools/market/README.md':file;
  assert(lstatSync(source).isFile(),source);
  let data=readFileSync(source);
  if(!file.endsWith('.png')){
    let text=data.toString('utf8');
    if(file.endsWith('UPSTREAM.md')) text=text.split('## 开发验证')[0].trimEnd()+'\n';
    if(file.endsWith('panel.js')||file.endsWith('runner.mjs')){
      text=text.replace('baodating-dev-v2@dev|','');
    }
    assert(!/baodating-dev|\.mirasim[\\/]plugins[\\/]cache|[A-Z]:[\\/]Users[\\/]|\/home\/|\/Users\/|BEGIN [A-Z ]*PRIVATE KEY|\b(?:ghp_|github_pat_|sk-proj-)[a-z0-9_-]{15,}/i.test(text),file);
    data=Buffer.from(text);
  }
  const dest=join(out,file);
  mkdirSync(dirname(dest),{recursive:true});
  writeFileSync(dest,data,{flag:'wx'});
}
console.log('Market package',manifest.version,files.length+1,'files');
