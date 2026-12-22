'use strict';
const $=id=>document.getElementById(id);
const patchNames=['Copper Rain','Glasshouse','Night Freight','Lanterns','Black Ice'];
const charLabels=['A','S','D','F','G','H','J','K','L',';','\'','↵'];
const keyCodes=['KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Semicolon','Quote','Enter'];
const pitchNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const binary=Uint8Array.from(atob('@@WASM@@'),c=>c.charCodeAt(0));
// The editor has its own Wasm instance. Allocate before creating views since
// growing Wasm memory detaches existing buffers.
const e=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
e.__wasm_call_ctors?.();
function allocate(bytes){
  const p=(e.rb_alloc||e.blood_alloc)(bytes,16)>>>0;
  if(!p)throw Error('Allocation failed');
  return p;
}
const words=e.rb_words(),historyWords=e.rb_history_words(),noiseSize=168;
const c=allocate(4*words),historyPtr=allocate(4*historyWords),noisePtr=allocate(4*noiseSize*noiseSize);
const randomPtr=allocate(4*24),defaultsPtr=allocate(4*4),ballPtr=allocate(8*5);
const cfg=new Uint32Array(e.memory.buffer,c,words),defaults=new Uint32Array(e.memory.buffer,defaultsPtr,4);
const entropy=new Uint32Array(e.memory.buffer,randomPtr,24),ball=new Float64Array(e.memory.buffer,ballPtr,5);
new Uint32Array(e.memory.buffer,historyPtr,historyWords).fill(0);
e.rb_patch(c,words,0);
const channel=['255,117,63','255,206,117','103,235,207'];
const getNote=i=>pitchNames[cfg[8+4*i]%12]+(Math.floor(cfg[8+4*i]/12)-1);
const msgTime=new Float64Array(12).fill(-Infinity);
const pads=[],lanes=[],dialList=[],lights=[];
let showing=0, hot=-1, dragging=-1, play=false, fresh=true, timer;
let ctx=null,node=null,init=null,sendNow=null,queued=[],stamp=0,step=0,active=false;
function toast(message){
  $('toast').textContent=message;
  $('toast').className='show';
  clearTimeout(timer);
  timer=setTimeout(()=>$('toast').className='',2600);
}
function report(err){console.error(err);toast('The audio device did not start. Press Play again or open this file in Chrome.')}
function push(m){if(sendNow)sendNow(m);else if(init)queued.push(m)}
function snapshot(t,time){step=t;stamp=time;active=true}
async function connect(){
  ctx=new AudioContext({sampleRate:48000,latencyHint:'interactive'});
  const resumed=ctx.resume();
  if(ctx.sampleRate!==48000)throw Error('48 kHz audio unavailable');
  if(ctx.audioWorklet){
    const source=Rack.toString()+'\n'+@@WORKLET@@;
    const url='data:text/javascript;charset=utf-8,'+encodeURIComponent(source);
    try {
      await ctx.audioWorklet.addModule(url);
      node=new AudioWorkletNode(ctx,'rebound',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{binary}});
      node.port.onmessage=({data})=>snapshot(data.t,data.time);
      node.onprocessorerror=()=>{stop();toast('Audio processor stopped. Reload this file to start again.')};
      sendNow=m=>node.port.postMessage(m);
    } catch (err) {console.warn('Switching to the main-thread audio callback.',err)}
  }
  if(!sendNow){
    const live=new Rack(binary);
    node=ctx.createScriptProcessor(1024,0,2);
    node.onaudioprocess=ev=>{
      live.render(ev.outputBuffer.getChannelData(0),ev.outputBuffer.getChannelData(1));
      snapshot(live.position(),ev.playbackTime+1024/48000);
    };
    sendNow=m=>live.command(m);
  }
  sendNow({cfg:cfg.slice(),go:play});
  for(const item of queued)sendNow(item);
  queued=[];
  node.connect(ctx.destination);
  await resumed;
}
function wake(){
  if(!init){
    init=connect().catch(err=>{
      init=null;sendNow=null;queued=[];node?.disconnect();ctx?.close().catch(()=>{});ctx=null;stop();report(err);
    });
  }else if(ctx?.state==='suspended'){ctx.resume().catch(report)}
}
function remember(){
  $('undo').disabled=!e.rb_remember(c,words,historyPtr,historyWords);
}
function revert(){
  if($('undo').disabled)return;
  const bank=cfg[4];
  $('undo').disabled=!e.rb_undo(c,words,historyPtr,historyWords);
  sync(bank!==cfg[4]);
}
function swap(n){
  remember();
  e.rb_patch(c,words,n);
  sync(true);
}
function sync(reset=false){
  if(reset){step=0;active=false;fresh=!play;msgTime.fill(-Infinity)}
  push({cfg:cfg.slice(),reset,go:play});
  $('bank').selectedIndex=cfg[4];
  $('number').textContent=String(cfg[4]+1).padStart(2,'0');
  $('name').textContent=patchNames[cfg[4]]+(e.rb_factory(c,words,defaultsPtr,defaults.length)?' ·':'');
  $('tempo').value=cfg[0];$('tempoOut').value=cfg[0];
  for(let i=0;i<3;i++){
    const [d,v,a]=dialList[i];a.value=cfg[i+1];v.value=cfg[i+1];
    d.style.setProperty('--turn',(-135+2.7*cfg[i+1])+'deg');
  }
  for(let i=0;i<12;i++){
    const k=8+4*i,note=getNote(i),n=cfg[k+1],off=cfg[k+2],mute=!!cfg[k+3];
    pads[i].firstChild.innerHTML=note.slice(0,-1)+'<sub>'+note.slice(-1)+'</sub>';
    pads[i].classList.toggle('mute',mute);
    pads[i].setAttribute('aria-label','Pluck '+note+' ('+charLabels[i]+')');
    const desc=note+' · '+n+' sixteenths · offset '+off+(mute?' · muted':'');
    lanes[i].setAttribute('aria-label',note+' bounce time');
    lanes[i].setAttribute('aria-valuenow',n);
    lanes[i].setAttribute('aria-valuetext',desc);
  }
  showing=1;
}
function transport(){
  const label=play?'Pause':'Play';
  $('play').querySelector('span').textContent=label;
  $('play').setAttribute('aria-label',label);
  $('play').querySelector('use').setAttribute('href',play?'#i-pause':'#i-play');
  showing=1;
}
function toggle(){
  play=!play;fresh=false;
  if(play)wake();
  push({go:play});
  transport();
}
function stop(){
  play=false;fresh=true;step=0;active=false;
  push({reset:true,go:false});msgTime.fill(-Infinity);
  transport();
}
function pluck(i){
  wake();push({hit:1<<i});
  msgTime[i]=performance.now();
  showing=1;
}
function change(i,op,value,save=true){
  if(save)remember();
  e.rb_edit(c,words,i,op,value);sync();
  if(op===1||op===2)toast(getNote(i)+'   ·   offset '+cfg[10+4*i]+' of '+cfg[9+4*i]);
}
function nudge(i,d){
  const n=cfg[9+4*i];
  change(i,0,n+d);
}
function mute(i){change(i,3,0)}
function control(index,n){
  if(e.rb_turn(c,words,index,n))sync();
}
function bindDial(input,idx){
  let origin,initial,at;
  input.onpointerdown=ev=>{
    if(ev.button!==0)return;
    ev.preventDefault();remember();input.setPointerCapture(ev.pointerId);
    origin=[ev.clientX,ev.clientY];initial=cfg[idx];input.parentElement.parentElement.classList.add('active');
  };
  input.onpointermove=ev=>{
    if(!origin)return;
    ev.preventDefault();
    const delta=origin[1]-ev.clientY+ev.clientX-origin[0];
    control(idx,e.rb_drag(initial,delta,+ev.shiftKey));
  };
  input.onlostpointercapture=()=>{origin=null;input.parentElement.parentElement.classList.remove('active')};
  input.oninput=()=>{if(!origin){remember();control(idx,Number(input.value))}};
  input.ondblclick=()=>{remember();control(idx,defaults[idx])};
  input.addEventListener('wheel',ev=>{
    ev.preventDefault();
    if(!at||performance.now()-at>320)remember();at=performance.now();
    control(idx,cfg[idx]-Math.sign(ev.deltaY)*(ev.shiftKey?1:2));
  },{passive:false});
}
for(const [idx,label] of ['Tone','Sustain','Space'].entries()){
  const d=document.createElement('div');d.className='dial';
  d.innerHTML='<div class="knob"><b></b><input type="range" min="0" max="100" id="dial'+idx+'"></div><label for="dial'+idx+'">'+label+'</label><output></output>';
  document.querySelector('.dials').appendChild(d);
  const a=d.querySelector('input');dialList.push([d,d.querySelector('output'),a]);bindDial(a,idx+1);
}
bindDial($('tempo'),0);
$('prev').onclick=()=>swap(cfg[4]-1);
$('next').onclick=()=>swap(cfg[4]+1);
$('bank').onchange=ev=>{swap(ev.target.selectedIndex);ev.target.blur()};
$('play').onclick=toggle;
$('stop').onclick=stop;
$('reset').onclick=()=>{swap(cfg[4]);toast('Patch restored')};
$('slower').onclick=ev=>{remember();control(0,cfg[0]-(ev.shiftKey?5:1))};
$('faster').onclick=ev=>{remember();control(0,cfg[0]+(ev.shiftKey?5:1))};
$('vary').onclick=()=>{remember();crypto.getRandomValues(entropy);e.rb_vary(c,words,randomPtr,entropy.length);sync()};
$('undo').onclick=revert;
for(let i=0;i<16;i++){const b=document.createElement('i');$('meter').appendChild(b);lights.push(b)}
for(let i=0;i<12;i++){
  const key=document.createElement('button');key.className='key';
  key.style.setProperty('--lit','rgb('+channel[i>>2]+')');
  key.innerHTML='<b></b><i>'+charLabels[i]+'</i>';
  key.onpointerdown=ev=>{if(ev.button!==0)return;ev.preventDefault();pluck(i);key.classList.add('pressed');key.setPointerCapture(ev.pointerId)};
  key.onlostpointercapture=()=>key.classList.remove('pressed');
  key.onclick=ev=>{if(ev.detail===0)pluck(i)};
  key.oncontextmenu=ev=>{ev.preventDefault();mute(i)};
  pads.push(key);$('keys').appendChild(key);
  const lane=document.createElement('div');lane.className='lane';lane.tabIndex=0;
  lane.setAttribute('role','slider');lane.setAttribute('aria-orientation','vertical');
  lane.setAttribute('aria-valuemin',2);lane.setAttribute('aria-valuemax',16);
  let before=null, startY=0, moved=false,lastTouch=0;
  function setLength(ev){
    const rect=lane.getBoundingClientRect();
    const n=e.rb_length(rect.height,ev.clientY-rect.top);
    if(cfg[9+4*i]!==n||cfg[11+4*i])change(i,0,n,false);
  }
  lane.onpointerdown=ev=>{
    if(ev.button!==0||dragging>=0)return;
    ev.preventDefault();
    if(ev.shiftKey||ev.altKey){change(i,ev.altKey?2:1,0);return}
    const now=performance.now();
    if(ev.pointerType==='touch'&&lastTouch&&now-lastTouch<320&&before){
      cfg.set(before);lastTouch=0;mute(i);return;
    }
    remember();before=cfg.slice();startY=ev.clientY;moved=false;
    dragging=i;hot=i;lane.setPointerCapture(ev.pointerId);
    setLength(ev);showing=1;
  };
  lane.onpointermove=ev=>{
    if(dragging===i&&lane.hasPointerCapture(ev.pointerId)){if(Math.abs(ev.clientY-startY)>4)moved=true;setLength(ev)}
  };
  lane.onpointerup=ev=>{
    if(dragging===i&&lane.hasPointerCapture(ev.pointerId)){
      if(!moved&&ev.pointerType==='touch')lastTouch=performance.now();else lastTouch=0;
      if(!play)pluck(i);
    }
  };
  lane.onlostpointercapture=ev=>{dragging=-1;if(ev.pointerType==='touch'||!lane.matches(':hover'))hot=-1;showing=1};
  lane.onpointerenter=()=>{if(dragging<0){hot=i;showing=1}};
  lane.onpointerleave=()=>{if(dragging<0){hot=-1;showing=1}};
  lane.oncontextmenu=ev=>{ev.preventDefault();mute(i)};
  lane.onkeydown=ev=>{
    if(ev.key==='ArrowUp'||ev.key==='ArrowDown')nudge(i,ev.key==='ArrowUp'?1:-1);
    else if(ev.key==='ArrowRight'||ev.key==='ArrowLeft')change(i,ev.key==='ArrowRight'?1:2,0);
    else if(ev.key==='Enter'||ev.key==='Backspace')mute(i);
    else return;
    ev.preventDefault();ev.stopPropagation();
  };
  lanes.push(lane);$('lanes').appendChild(lane);
}
// Leave Enter available for the twelfth string after a mouse click.
document.addEventListener('click',ev=>{
  if(ev.detail>0&&ev.target.closest('button'))ev.target.closest('button').blur();
});
document.addEventListener('keydown',ev=>{
  if($('guide').open)return;
  if((ev.metaKey||ev.ctrlKey)&&ev.code==='KeyZ'){ev.preventDefault();revert();return}
  if(ev.ctrlKey||ev.metaKey||ev.altKey||(ev.target.tagName==='SELECT'&&ev.code!=='Space'))return;
  if(ev.code==='Space'){ev.preventDefault();if(!ev.repeat)toggle();return}
  if(ev.code==='Escape'){stop();return}
  if(ev.key==='?'){$('help').click();return}
  const i=keyCodes.indexOf(ev.code);
  if(i===11&&ev.target.matches('button,input,a'))return;
  if(i!==-1){
    ev.preventDefault();
    if(!ev.repeat){pluck(i);pads[i].classList.add('pressed')}
  }
});
document.addEventListener('keyup',ev=>pads[keyCodes.indexOf(ev.code)]?.classList.remove('pressed'));
window.addEventListener('blur',()=>pads.forEach(b=>b.classList.remove('pressed')));
function guide(inside){
  $('instructions').hidden=inside;$('about').hidden=!inside;$('guide').showModal();$('guide').scrollTop=0;
}
$('byteCount').textContent=binary.length.toLocaleString('en-US')+'-byte';
$('snippet').textContent=@@SNIPPET@@;
$('help').onclick=()=>guide(false);
$('engine').onclick=()=>guide(true);
$('guide').onclick=ev=>{if(ev.target===$('guide')){const r=$('guide').getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)$('guide').close()}};
function renderLoop(binary,settings){
  const e=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
  e.__wasm_call_ctors?.();
  const c=(e.rb_alloc||e.blood_alloc)(settings.byteLength,16)>>>0;
  if(!c)throw Error('Allocation failed');
  new Uint32Array(e.memory.buffer,c,settings.length).set(settings);
  const n=e.rb_size(c,settings.length,0),p=(e.rb_alloc||e.blood_alloc)(n,16)>>>0;
  if(!p||!e.rb_record(c,settings.length,0,p,n))throw Error('Export failed');
  return e.memory.buffer.slice(p,p+n);
}
$('print').onclick=async()=>{
  if(!e.rb_audible(c,words)){toast('Unmute at least one string to export.');return}
  const settings=cfg.slice(),button=$('print');
  button.disabled=true;toast('Rendering eight bars…');
  try{
    const code=renderLoop.toString()+'\nonmessage=({data})=>{const wave=renderLoop(...data);postMessage(wave,[wave])}';
    let url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    let bytes,worker;
    try{
      worker=new Worker(url);
      bytes=await new Promise((ok,no)=>{worker.onmessage=m=>ok(m.data);worker.onerror=no;worker.postMessage([binary,settings])});
    }catch{bytes=renderLoop(binary,settings)}
    finally{worker?.terminate();URL.revokeObjectURL(url)}
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
    a.download='Rebound - '+patchNames[settings[4]]+' - '+settings[0]+' BPM.wav';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    toast('Eight bars rendered  ·  48 kHz stereo WAV');
  }catch(err){console.error(err);toast('WAV export failed. Open this file in Chrome and try again.')}
  finally{button.disabled=false}
};
