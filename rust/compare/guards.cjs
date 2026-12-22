// Change only disposable copies. The filesystem probe is compile-only.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process'),assert=require('node:assert/strict');
const reference=path.resolve(process.argv[2],'rebound');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rebound-guards-'));
const tasks={
  blood:{file:'engine.blood',anchor:'let drift =',insert:'let _ = std.sys.Fs.read_text("note.txt") ?? ""',
    audio:'strings.blood',line:'    let bpm = tempo(cfg)',copy:'    let scratch: Vec<f32> = mix.to_vec()\n    if !scratch.is_empty() { mix[0] = scratch[0] }',
    check:['blood','check'],test:['blood','test','-k','audio is independent']},
  rust:{file:'src/strings.rs',anchor:'let drift =',insert:'let _ = std::fs::read_to_string("note.txt").unwrap_or_default();',
    audio:'src/strings.rs',line:'    let bpm = c.tempo();',copy:'    let scratch = mix.to_vec();\n    if !scratch.is_empty() { mix[0] = scratch[0]; }',
    check:['cargo','check','--lib','--offline','--locked'],test:['cargo','test','--offline','--locked','--test','audio','callback_has_no_allocations']}
};
const output={};
try{
  for(const [lang,p] of Object.entries(tasks)){
    const dir=path.join(tmp,lang);
    fs.mkdirSync(dir);
    function run([cmd,...args]){
      const r=spawnSync(cmd,args,{cwd:dir,encoding:'utf8',env:{...process.env,BLOOD_CALLS:'0'}});
      if(r.error)throw r.error;
      return {code:r.status,log:r.stdout+'\n'+r.stderr};
    }
    function checkOK(cmd){
      const r=run(cmd);assert.equal(r.code,0,r.log);
    }
    function inject(f,needle,code){
      const file=path.join(dir,f),src=fs.readFileSync(file,'utf8');
      assert.equal(src.split(needle).length,2,needle);
      fs.writeFileSync(file,src.replace(needle,code+'\n'+needle));
      return ()=>fs.writeFileSync(file,src);
    }
    if(lang==='blood'){
      for(const f of fs.readdirSync(reference,{withFileTypes:true})){
        if(f.isFile()&&(f.name.endsWith('.blood')||f.name==='package.lock')){
          fs.copyFileSync(path.join(reference,f.name),path.join(dir,f.name));
        }
      }
      checkOK(['blood','pkg','fetch']);
    }else{
      for(const f of ['src','Cargo.toml','Cargo.lock','tests/audio.rs'])fs.cpSync(f,path.join(dir,f),{recursive:true});
    }
    checkOK(p.check);
    checkOK(p.test);
    const restore=inject(p.file,p.anchor,p.insert);
    const io=run(p.check);
    restore(); // never execute the file read
    if(lang==='blood'){
      assert.notEqual(io.code,0);assert.match(io.log,/service_wiring|does not hold/);
    }else assert.equal(io.code,0,io.log);
    const restoreCopy=inject(p.audio,p.line,p.copy);
    checkOK(p.check);
    const alloc=run(p.test);
    assert.notEqual(alloc.code,0);
    if(lang==='blood')assert.match(alloc.log,/budget_exceeded/);
    else assert.match(alloc.log,/left: 1\s+right: 0/);
    restoreCopy();checkOK(p.test);
    output[lang]={fileReadCheck:io.code===0?'accepted':io.log.split('\n').find(l=>l.includes('service_wiring')),
      copyCheck:'accepted',copyTest:lang==='blood'?alloc.log.match(/\w+budget_exceeded/)[0]:'allocation count was 1, expected 0',restored:'pass'};
  }
  console.log(JSON.stringify(output,null,2));
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
