// Usage: node compare/renders.cjs .. > renders.json
// Each round renders all five eight-bar loops once in each engine.
// Run the native CLI and Wasm trials in separate groups, alternating order.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {gzipSync}=require('node:zlib');
const assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rebound-time-'));
const builds={
  blood:[path.join(root,'build/rebound'),path.join(root,'bin/rebound.wasm')],
  rust:[path.resolve('target/release/rebound'),path.resolve('../bin/rebound-rust.wasm')]
};
const order=i=>i%2?['rust','blood']:['blood','rust'];
const reference=[],modules={},sizes={};
const results={cpu:os.cpus()[0].model,os:os.platform(),arch:os.arch(),node:process.version,
  units:'ms for each preset in playing order 1..5',warmups:2,sizes,frames:[],native:[],wasm:[]};
for(const [lang,[exe,file]] of Object.entries(builds)){
  const bytes=fs.readFileSync(file);
  sizes[lang]={native:fs.statSync(exe).size,wasm:bytes.length,gzip:gzipSync(bytes,{level:9}).length};
  const mod=modules[lang]=new WebAssembly.Module(bytes);
  assert.deepEqual(WebAssembly.Module.imports(mod),[]);
}
function native(lang,bank,mode='loop'){
  const dest=path.join(tmp,'output.wav');
  const args=[String(bank+1),dest];if(mode==='loop')args.push('loop');
  if(mode==='demo')args[0]='demo';
  const t=performance.now();
  execFileSync(builds[lang][0],args,{stdio:'pipe'});
  const ms=performance.now()-t;
  const bytes=fs.readFileSync(dest);fs.unlinkSync(dest);
  return {bytes,ms};
}
function wasm(lang,bank,mode='loop'){
  // Compile the module once. Prepare a fresh VM and output storage outside
  // the timed section, then time only the public renderer call.
  const e=new WebAssembly.Instance(modules[lang]).exports;
  e.__wasm_call_ctors?.();
  const alloc=e.rb_alloc||e.blood_alloc;
  const w=e.rb_words(),c=alloc(4*w,16),flag=mode==='loop'?0:1;
  e.rb_patch(c,w,bank);
  const n=e.rb_size(c,w,flag),p=alloc(n,16);
  const t=performance.now();
  const ok=e.rb_record(c,w,flag,p,n);
  const ms=performance.now()-t;
  assert.equal(ok,1);
  return {bytes:Buffer.from(e.memory.buffer,p,n),ms};
}
try {
  for(const [kind,fn] of Object.entries({native,wasm})){
    for(let i=0;i<results.warmups+10;i++){
      const row={blood:[],rust:[]};
      for(let bank=0;bank<5;bank++){
        for(const lang of order(i+bank)){
          const {bytes,ms}=fn(lang,bank);
          if(!reference[bank]){
            reference[bank]=bytes;
            results.frames.push((bytes.length-44)/4);
          }
          assert.ok(reference[bank].equals(bytes),kind+' '+lang+' patch '+(bank+1)+' mismatch');
          row[lang].push(+ms.toFixed(3));
        }
      }
      if(i>=results.warmups)results[kind].push(row);
      console.error(kind,i,Object.fromEntries(Object.entries(row).map(([k,a])=>[k,Math.round(a.reduce((a,b)=>a+b))])));
    }
  }
  // Also compare the native performance demo and all cold-start modes.
  const demo=native('blood',0,'demo').bytes;
  assert.ok(demo.equals(native('rust',0,'demo').bytes));
  results.demoFrames=(demo.length-44)/4;
  results.ringFrames=[];
  for(let bank=0;bank<5;bank++){
    const ring=native('blood',bank,'ring').bytes;
    results.ringFrames.push((ring.length-44)/4);
    for(const trial of [native('rust',bank,'ring'),wasm('blood',bank,'ring'),wasm('rust',bank,'ring')]){
      assert.ok(ring.equals(trial.bytes),'cold start mismatch');
    }
  }
  console.log(JSON.stringify(results,null,2));
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
