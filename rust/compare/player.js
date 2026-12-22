function compareWorker(){
  self.onmessage=({data:{modules,bank,all}})=>{
    try{
      const mods=modules.map(s=>new WebAssembly.Module(Uint8Array.from(atob(s),x=>x.charCodeAt(0))));
      const selected=[];
      let frames=0,different=0;
      const banks=all?[0,1,2,3,4]:[bank];
      for(const i of banks){
        const [left,right]=mods.map(m=>{
          const e=new WebAssembly.Instance(m).exports;
          e.__wasm_call_ctors?.();
          const alloc=e.rb_alloc||e.blood_alloc,w=e.rb_words(),c=alloc(4*w,16);
          e.rb_patch(c,w,i);
          const n=e.rb_size(c,w,0),p=alloc(n,16);
          if(!p||!e.rb_record(c,w,0,p,n))throw new Error('Render failed');
          return new Uint8Array(e.memory.buffer.slice(p,p+n));
        });
        if(left.length!==right.length)throw Error('Different output lengths');
        for(let j=0;j<left.length;j++)different+=Number(left[j]!==right[j]);
        frames+=(left.length-44)/4;
        if(i===bank)selected.push(left.buffer,right.buffer);
      }
      postMessage({selected,frames,different},selected);
    }catch(error){postMessage({failure:String(error)})}
  };
}
const buttons=[$('ref'),$('play')],labels=['Blood','Rust'];
const canvases=[$('blood'),$('rust')];
let waves=[],sources=[],audio=null,which=-1,position=0;
function draw(){
  canvases.forEach((canvas,i)=>{
    const ctx=canvas.getContext('2d'),dpr=Math.min(2,window.devicePixelRatio||1);
    const w=canvas.width=Math.floor(canvas.clientWidth*dpr),h=canvas.height=Math.floor(canvas.clientHeight*dpr);
    const v=waves[i];
    ctx.fillStyle='#3b5256';
    ctx.fillRect(0,h/2,w,1);
    if(!v)return;
    ctx.fillStyle=i?'#71dfc7':'#ff8964';
    const dx=w/v.length;
    for(let n=0;n<v.length;n++){
      const extent=Math.max(1,v[n]*h*.49);
      ctx.fillRect(n*dx,h/2-extent,Math.max(1,dx*.82),2*extent);
    }
    if(position>0){ctx.fillStyle='#fff5ca';ctx.fillRect(position*w-1,0,2*dpr,h)}
  });
}
function envelope(buf){
  const samples=new Int16Array(buf,44);
  const a=new Float32Array(660);
  for(let i=0;i<samples.length;i++){
    const n=Math.floor(i*a.length/samples.length);
    a[n]=Math.max(a[n],Math.abs(samples[i])/32768);
  }
  return a;
}
function stop(){
  if(audio){audio.onended=null;audio.pause();audio=null;}
  which=-1;position=0;draw();
  buttons.forEach((b,i)=>{b.textContent='▶ Play '+labels[i]});
}
function animate(){
  if(!audio||audio.paused)return;
  position=audio.duration?audio.currentTime/audio.duration:0;
  draw();requestAnimationFrame(animate);
}
buttons.forEach((b,i)=>b.onclick=async()=>{
  const previous=which,t=audio?.currentTime||0;
  stop();if(previous===i)return;
  const next=audio=new Audio(sources[i]);
  which=i;
  if(t>0)next.currentTime=t;
  next.onended=stop;
  b.textContent='■ Stop '+labels[i];
  try{await next.play();if(audio===next)animate()}
  catch{if(audio===next){stop();$('extra').textContent='Audio playback unavailable. Check your browser’s audio settings and try again.'}}
});
function run(all){
  stop();
  sources.forEach(u=>URL.revokeObjectURL(u));sources=[];waves=[];draw();
  const inputs=[...buttons,$('pat'),$('all')];
  inputs.forEach(b=>b.disabled=true);
  $('score').textContent=all?'Checking five loops…':'Rendering both loops…';
  $('extra').textContent='Calculating the waveforms locally.';
  const url=URL.createObjectURL(new Blob(['('+compareWorker.toString()+')()'],{type:'text/javascript'}));
  let worker;
  function finish({selected,frames,different,failure}){
    worker?.terminate();URL.revokeObjectURL(url);
    $('pat').disabled=$('all').disabled=false;
    if(failure){$('score').textContent='Could not run the engines';$('extra').textContent='Try opening this page in Chrome. '+failure;return;}
    waves=selected.map(envelope);
    sources=selected.map(buf=>URL.createObjectURL(new Blob([buf],{type:'audio/wav'})));
    buttons.forEach(b=>b.disabled=false);draw();
    $('score').textContent=different?fmt(different)+' bytes differ':(all?'All five match':'Byte-for-byte match');
    $('extra').textContent=fmt(frames)+' stereo frames checked  ·  '+fmt(different)+' different bytes  ·  48 kHz, 16-bit'+(all?'  ·  Traces show the selected patch':'');
  }
  try{
    worker=new Worker(url);
    worker.onmessage=e=>finish(e.data);
    worker.onerror=()=>finish({failure:'Worker unavailable.'});
    worker.postMessage({modules:data.modules,bank:$('pat').selectedIndex,all});
  }catch(e){finish({failure:String(e)})}
}
window.addEventListener('resize',draw);
$('pat').onchange=()=>run(false);
$('all').onclick=()=>run(true);
run(false);
