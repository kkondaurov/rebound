// Feed both compiled modules exactly the same stream of edits and notes.
// Usage: node compare/behavior.cjs ..
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function create(file){
  const e=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(file))).exports;
  e.__wasm_call_ctors?.();
  const alloc=n=>(e.rb_alloc||e.blood_alloc)(n,16);
  const w=e.rb_words(),h=e.rb_history_words(),t=e.rb_tape_words();
  const c=alloc(4*w),hist=alloc(4*h),k=alloc(12),z=alloc(4*t),out=alloc(8192);
  const r=alloc(96),f=alloc(16),b=alloc(40),g=alloc(168*168*4);
  const mem=e.memory.buffer;
  const cfg=new Uint32Array(mem,c,w),clock=new Uint32Array(mem,k,3);
  const entropy=new Uint32Array(mem,r,24),defaults=new Uint32Array(mem,f,4);
  const ball=new Float64Array(mem,b,5);
  new Uint32Array(mem,hist,h).fill(0);
  e.rb_grain(g,168*168*4);
  return {cfg,clock,noise:Buffer.from(mem,g,168*168*4),
    reset(bank){e.rb_patch(c,w,bank);e.rb_reset(k,3,z,t);new Uint32Array(mem,hist,h).fill(0);},
    action(op,i,value,flat){
      if(op===7)return e.rb_undo(c,w,hist,h);
      const n=e.rb_remember(c,w,hist,h);
      if(op<4)e.rb_edit(c,w,i,op,value%24);
      if(op===4)e.rb_turn(c,w,i%4,(value%260)-50);
      if(op===5){entropy.set(flat);e.rb_vary(c,w,r,24);}
      if(op===6)e.rb_patch(c,w,(value%7)-1);
      if(op===8)e.rb_turn(c,w,i%4,e.rb_drag(cfg[i%4],(value%300)-150,i%2));
      if(op===9)e.rb_edit(c,w,i,0,e.rb_length(300,(value%410)-55));
      return n;
    },
    inspect(i,step,now,playing){
      const tick=e.rb_tick(c,w,step,0.008);
      e.rb_ball(c,w,b,5,i,tick,302.5,now,now-55,playing,+(i%7===0));
      return {pose:[...ball],state:[e.rb_factory(c,w,f,4),...defaults,e.rb_audible(c,w),e.rb_position(k,3)]};
    },
    audio(len,go,keys){
      e.rb_audio(c,w,k,3,z,t,out,len*2,go,keys);
      return Buffer.from(mem,out,len*8);
    }
  };
}
const a=create(path.join(process.argv[2],'bin/rebound.wasm')),b=create('../bin/rebound-rust.wasm');
assert.ok(a.noise.equals(b.noise));
let frames=0,steps=0,maxDelta=0;
for(let seed=1;seed<=1024;seed++){
  let x=seed;
  const rnd=()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return x>>>0;};
  const bank=rnd()%5;
  a.reset(bank);b.reset(bank);
  for(let j=0;j<20;j++){
    const op=rnd()%10,i=rnd()%12,v=rnd(),entropy=op===5?Array.from({length:24},rnd):null;
    const label='seed '+seed+', edit '+j;
    assert.equal(a.action(op,i,v,entropy),b.action(op,i,v,entropy),label);
    assert.deepEqual(a.cfg,b.cfg,label);
    const n=[64,127,128,255,512,1024][rnd()%6],play=+(rnd()%5!==0),keys=rnd()%4===0?1<<i:0;
    const left=a.audio(n,play,keys),right=b.audio(n,play,keys);
    assert.ok(left.equals(right),'live float mismatch at '+label);
    assert.deepEqual(a.clock,b.clock,label);
    frames+=n;
    const l=a.inspect(i,v%33+0.125,seed*123+j,play),r=b.inspect(i,v%33+0.125,seed*123+j,play);
    assert.deepEqual(l.state,r.state,label);
    l.pose.forEach((v,k)=>{maxDelta=Math.max(maxDelta,Math.abs(v-r.pose[k]));});
    steps++;
  }
}
assert.ok(maxDelta<1e-8,'display coordinates differ '+maxDelta);
console.log(JSON.stringify({sequences:1024,steps,stereoFrames:frames,maxPoseDelta:maxDelta},null,2));
