// Offline by default. Publish only a byte-identical candidate after live acceptance.
import {execFileSync} from 'node:child_process';
import {cpSync,existsSync,mkdtempSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir,tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('..',import.meta.url));
process.chdir(root);
const version=readFileSync('VERSION','utf8').trim();
assert.match(version,/^\d+\.\d+\.\d+$/);
const tag='v'+version;
const [mode,accepted,...rest]=process.argv.slice(2);
assert(!mode||mode==='--submit'&&accepted&&!rest.length,'Usage: node tools/release.mjs [--submit <tested package>]');
const run=(cmd,args,cwd=root)=>execFileSync(cmd,args,{cwd,stdio:'inherit',windowsHide:true});
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim();
const publisher=join(homedir(),'.mirasim','bin','mirasim-publish'+(process.platform==='win32'?'.exe':''));
const temp=mkdtempSync(join(tmpdir(),'baodating-'+version+'-'));
const pkg=join(temp,'package'),test=join(temp,'test');
const python=process.env.PYTHON||(process.platform==='win32'?'python':'python3');
const repo='huaisu17/baodating';
const remote='https://github.com/'+repo+'.git';
function compare(left,right){
  const files=dir=>readdirSync(dir,{recursive:true}).filter(f=>statSync(join(dir,f)).isFile()).sort();
  const names=files(left);
  assert.deepEqual(names,files(right),'Package contents differ');
  for(const file of names) assert(readFileSync(join(left,file)).equals(readFileSync(join(right,file))),file+' changed');
}
run(process.execPath,['build.mjs']);
run(process.execPath,['tools/market.mjs',pkg]);
run(publisher,['plugin','check',pkg]);
run(publisher,['plugin','pack',pkg,test]);
compare(pkg,test);
cpSync('tests',join(test,'tests'),{recursive:true,filter:p=>!p.includes('__pycache__')});
for(const name of readdirSync(join(test,'tests')).sort()){
  const path=join('tests',name);
  if(name.endsWith('.mjs')) run(process.execPath,[path],test);
  if(name.endsWith('.py')) run(python,name==='engine.py'?['-B','-I','-S',path]:['-B',path],test);
}
console.log('Verified offline:',pkg);
if(mode==='--submit'){
  compare(pkg,resolve(accepted));
  assert.equal(git('status','--porcelain'),'','Commit the tested sources first');
  assert.equal(git('ls-remote',remote,'refs/heads/main').split(/\s/)[0],git('rev-parse','HEAD'),'main differs from tested commit');
  assert(!git('ls-remote',remote,'refs/tags/'+tag),'Version already exists. Check market status instead.');
}
const tree=join(temp,'release');
cpSync(pkg,tree,{recursive:true});
const local=(...args)=>run('git',args,tree);
local('init','-q');
local('config','core.autocrlf','false');
local('add','-f','--','.');
local('-c','user.name=huaisu17','-c','user.email=huaisu17@users.noreply.github.com','commit','-q','-m','Baodating '+tag);
local('tag',tag);
const zip=join(temp,'baodating-'+tag+'.zip');
local('archive','--format=zip','--output='+zip,tag);
const unpacked=join(temp,'verified');
run(python,['-B','-m','zipfile','-e',zip,unpacked]);
compare(pkg,unpacked);
console.log('Verified archive:',zip);
if(mode==='--submit'){
  local('push',remote,'refs/tags/'+tag+':refs/tags/'+tag);
  run(publisher,['plugin','submit',repo]);
  run(publisher,['plugin','status',repo]);
}
