// Run from the Rust crate. This script edits disposable copies only.
// Usage: node compare/workflow.cjs .. > workflow.json
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const root=path.resolve(process.argv[2]);
const reference=path.join(root,'rebound');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rebound-check-'));
const order=i=>i%2?['rust','blood']:['blood','rust'];
const versions={};
for(const tool of ['blood','rustc','cargo']){
  versions[tool]=execFileSync(tool,['--version'],{encoding:'utf8'}).trim();
}
const result={versions,clock:'ms, process start through exit, stdout and stderr captured',cold:[],warm:[]};
const buildDirs={};
let lastOutput;
function run(language,cmd,...args){
  const before=performance.now();
  lastOutput=execFileSync(cmd,args,{cwd:buildDirs[language],stdio:'pipe',env:{...process.env,BLOOD_CALLS:'0'}}).toString();
  return +(performance.now()-before).toFixed(3);
}
function prepare(lang,round){
  const dir=path.join(tmp,lang+round);
  fs.mkdirSync(dir);
  buildDirs[lang]=dir;
  if(lang==='blood'){
    for(const f of fs.readdirSync(reference,{withFileTypes:true})){
      if(f.isFile()&&(f.name.endsWith('.blood')||f.name==='package.lock')){
        fs.copyFileSync(path.join(reference,f.name),path.join(dir,f.name));
      }
    }
    run(lang,'blood','pkg','fetch');
  }else{
    for(const f of ['src','Cargo.lock','Cargo.toml','tests/audio.rs','tests/model.rs','tests/panel.rs']){
      fs.cpSync(f,path.join(dir,f),{recursive:true});
    }
  }
}
function check(lang){
  return lang==='blood'?run(lang,'blood','check'):run(lang,'cargo','check','--offline','--locked','--lib','--bin','rebound');
}
function tests(lang){
  if(lang==='blood'){
    // --seeds alone skips every unseeded test. Run the normal suite too.
    const all=run(lang,'blood','test');
    if(!lastOutput.includes('passed=15 failed=0 skipped=0')) throw Error('Blood tests missing '+lastOutput);
    const seeded=run(lang,'blood','test','-k','each unmuted','--seeds','1024');
    if(!lastOutput.includes('pass cases=1024')) throw Error('Blood seeds missing '+lastOutput);
    return +(all+seeded).toFixed(3);
  }
  const elapsed=run(lang,'cargo','test','--offline','--locked','--test','audio','--test','panel','--test','model');
  if(Array.from(lastOutput.matchAll(/([0-9]+) passed;/g)).reduce((n,m)=>n+(+m[1]),0)!==15) throw Error('Rust tests missing');
  return elapsed;
}
try{
  for(let i=0;i<4;i++){
    const row={};
    for(const lang of order(i)){
      prepare(lang,i);
      row[lang]=check(lang);
    }
    result.cold.push(row);
  }
  const sources={};
  for(const lang of order(0)){
    const file=path.join(buildDirs[lang],lang==='blood'?'engine.blood':'src/strings.rs');
    const text=fs.readFileSync(file,'utf8');
    if(text.split('0.95 + 0.1').length!==2)throw Error('velocity edit moved');
    sources[lang]={file,text};
    tests(lang);check(lang);
  }
  for(let i=0;i<10;i++){
    const row={value:(0.911+0.001*i).toFixed(3)};
    for(const lang of order(i)){
      const {file,text}=sources[lang];
      const unchanged=check(lang);
      fs.writeFileSync(file,text.replace('0.95 + 0.1',row.value+' + 0.1'));
      const edit=check(lang);
      const test=tests(lang);
      row[lang]={unchanged,edit,test};
    }
    result.warm.push(row);
    console.error(i+1,JSON.stringify(row));
  }
  console.log(JSON.stringify(result,null,2));
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
