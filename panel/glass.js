const glass=$('sky'),g=glass.getContext('2d',{alpha:false});
let width=1,height=1,scale=1,plate=null,tail=0,lastPosition=0,highlight=-1;
const TAU=Math.PI*2;
function grain(){
  let m=3863;
  const noise=document.createElement('canvas'),s=noise.getContext('2d');
  noise.width=noise.height=168;
  const data=s.createImageData(168,168);
  for(let i=0;i<data.data.length;i+=4){
    m=(m*16807)%2147483647;
    data.data[i]=data.data[i+1]=data.data[i+2]=m%256;data.data[i+3]=255;
  }
  s.putImageData(data,0,0);
  document.body.style.setProperty('--grain','url('+noise.toDataURL()+')');
}
function rgba(rgb,a){return 'rgba('+rgb+','+a+')'}
function layout(){
  const rect=glass.getBoundingClientRect();width=rect.width;height=rect.height;
  scale=Math.min(3,window.devicePixelRatio||1);
  glass.width=Math.round(width*scale);glass.height=Math.round(height*scale);
  g.setTransform(scale,0,0,scale,0,0);
  const bg=g.createLinearGradient(0,0,0,height);
  bg.addColorStop(0,'#101919');bg.addColorStop(.50,'#152224');bg.addColorStop(1,'#0a1416');
  g.fillStyle=bg;g.fillRect(0,0,width,height);
  const w=width/12;
  for(let i=0;i<12;i++){
    const x=(i+.5)*w;
    g.fillStyle=i%4===0?'#99b6ab38':'#93a9a418';
    if(i>0)g.fillRect(w*i,.5,i%4===0?1.1:.7,height);
    g.fillStyle='#77978d12';g.fillRect(x-.5,30,1,height-51);
    for(let n=0;n<=16;n++){
      const y=height-22-(height-60)*n/16;
      const big=n%4===0;
      g.fillStyle=big?'#a7c7b546':'#7b9d923b';
      g.fillRect(x-(big?2.2:1),y-.7,big?4.4:2,1.4);
      if(big&&n>0){
        g.fillStyle='#9fb7ac0b';
        g.fillRect(i*w+1,y,w-1,.8);
      }
    }
  }
  const shade=g.createRadialGradient(width*.47,height*.5,20,width*.45,height*.5,width*.64);
  shade.addColorStop(.15,'#00000000');shade.addColorStop(1,'#0000003f');
  g.fillStyle=shade;g.fillRect(0,0,width,height);
  plate=document.createElement('canvas');plate.width=glass.width;plate.height=glass.height;
  plate.getContext('2d').drawImage(glass,0,0);
  showing=1;
}
function circle(x,y,r,fill){
  g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
}
function halo(x,y,r,color,strength){
  const rad=g.createRadialGradient(x,y,0,x,y,r);rad.addColorStop(0,rgba(color,strength));rad.addColorStop(.47,rgba(color,strength*.34));rad.addColorStop(1,rgba(color,0));
  g.fillStyle=rad;g.fillRect(x-r,y-r,2*r,2*r);
}
function orb(x,y,r,rgb,start,mute){
  if(mute){
    g.strokeStyle=rgba(rgb,.34);g.lineWidth=1.5;g.beginPath();g.arc(x,y,r*.8,0,TAU);g.stroke();
    g.beginPath();g.moveTo(x-r*.6,y+r*.6);g.lineTo(x+r*.6,y-r*.6);g.stroke();return;
  }
  const tailH=start-y;
  if(Math.abs(tailH)>1.5){
    const color=g.createLinearGradient(0,y,0,start);
    color.addColorStop(0,rgba(rgb,.65));color.addColorStop(.44,rgba(rgb,.19));color.addColorStop(1,rgba(rgb,0));
    g.fillStyle=color;
    g.beginPath();g.moveTo(x-r*.96,y);g.quadraticCurveTo(x-r*.5,y+tailH*.50,x,start);
    g.quadraticCurveTo(x+r*.5,y+tailH*.50,x+r*.96,y);g.fill();
    g.fillStyle=color;g.fillRect(x-.65,Math.min(y,start),1.3,Math.abs(tailH));
    for(let j=1;j<=6;j++)circle(x,y+tailH*j/7,r*.16*(1-j/9),rgba(rgb,.62-j*.075));
  }
  halo(x,y,3.8*r,rgb,.24);halo(x,y,1.65*r,rgb,.4);
  const globe=g.createRadialGradient(x-r*.32,y-r*.42,0,x,y,r*1.12);
  globe.addColorStop(0,'#fffdea');globe.addColorStop(.21,rgba(rgb,1));globe.addColorStop(.77,rgba(rgb,.94));globe.addColorStop(1,rgba(rgb,.24));
  circle(x,y,r,globe);
  g.strokeStyle=rgba(rgb,.9);g.lineWidth=.85;g.beginPath();g.arc(x,y,r-.1,0,TAU);g.stroke();
  circle(x-r*.28,y-r*.36,r*.14,'#fffff8bb');
}
function frame(now){
  requestAnimationFrame(frame);
  if(!showing&&!play&&tail<now&&msgTime.every(t=>t<now-60))return;
  showing=0;
  let tick=step;
  if(active&&play&&ctx){
    const latency=ctx.outputLatency||0;
    tick=Math.max(0,step+clamp(-.09,.05,ctx.currentTime-latency-stamp)*cfg[0]/15);
  }
  const beat=Math.floor(tick)%16;
  if(highlight!==(play?beat:-1)){
    if(highlight>=0)lights[highlight].className='';
    highlight=play?beat:-1;if(play)lights[beat].className='on';
  }
  $('pulse').className=play&&tick%4<.65?'on':'';
  const w=width/12,r=clamp(5.5,12.5,w*.145),floor=height-22;
  g.drawImage(plate,0,0,width,height);
  for(let i=0;i<12;i++){
    const x=(i+.5)*w,rgb=channel[i>>2],k=8+i*4,n=cfg[k+1],offset=cfg[k+2],mute=!!cfg[k+3];
    const over=i===hot,held=dragging===i;
    let h=(height-60)*n/16;
    const phase=((tick-offset)%n+n)%n;
    let p=fresh||held?1:e.rb_flight(c,56,i,tick);
    let y=mute?floor-1:floor-h*p;
    const prev=e.rb_flight(c,56,i,tick-.96);
    let py=fresh||held?floor-1:floor-h*prev;
    const power=(play&&!held&&!mute)?Math.max(0,1-phase/(cfg[0]*.009)):0;
    const manual=clamp(0,1,(msgTime[i]-now)/145),strike=Math.max(power,manual);
    if(strike>.02)tail=now+100;
    if(manual>0&&(!play||mute))y-=Math.sin(manual*Math.PI)*Math.min(h*.45,30);
    if(over){
      g.fillStyle=rgba(rgb,.062);g.fillRect(i*w+1,0,w-2,height);
    }
    const label=mute?'—':String(n).padStart(2,'0');
    g.font=(over?'bold ':'')+(width>615?12:10)+'px Menlo,monospace';g.textAlign='center';g.textBaseline='middle';
    g.fillStyle=rgba(rgb,mute ? .34 : over ? 1 : .86);g.fillText(label,x,17);
    if(!mute){
      const peak=floor-h;
      if(!fresh&&!held){
        g.strokeStyle=rgba(rgb,over ? .75 : .28);g.lineWidth=1.3;
        g.beginPath();g.moveTo(x-w*.15,peak);g.lineTo(x+w*.15,peak);g.stroke();
        g.fillStyle=rgba(rgb,.052);g.fillRect(x-.7,peak,1.4,h);
      }
      if(over&&w>42){
        g.fillStyle=rgba(rgb,.85);
        for(let sign of [-1,1]){
          g.beginPath();g.moveTo(x+sign*(r+3),peak);g.lineTo(x+sign*(r+8),peak-3);g.lineTo(x+sign*(r+8),peak+3);g.fill();
        }
      }
    }
    if(!fresh&&!held&&phase<.96)py=floor;
    if(mute)py=y;
    const baseLine=floor+r+1;
    if(strike>0)halo(x,baseLine,w*.76,rgb,strike*.72);
    g.fillStyle=rgba(rgb,mute ? .16 : .08+strike*.12);g.fillRect(x-w*.405,baseLine-.5,w*.81,4);
    g.strokeStyle=rgba(rgb,mute ? .19 : .68+strike*.32);g.lineWidth=1.7;
    const vibration=Math.sin(now*.15)*strike*5;
    g.beginPath();g.moveTo(x-w*.405,baseLine);g.quadraticCurveTo(x,baseLine+vibration,x+w*.405,baseLine);g.stroke();
    orb(x,y,r,rgb,py,mute);
    pads[i].classList.toggle('hit',strike>.15);
  }
  lastPosition=tick;
}
grain();sync();layout();new ResizeObserver(layout).observe(glass);requestAnimationFrame(frame);
