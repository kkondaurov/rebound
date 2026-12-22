const {chromium}=require('playwright-core');
const path=require('node:path');
const assert=require('node:assert/strict');
const target=process.argv[2]||path.join(__dirname,'../../docs/index.html');
const url=/^https?:/.test(target)?target:require('node:url').pathToFileURL(path.resolve(target)).href;
const output=process.argv[3];
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--mute-audio','--no-default-browser-check','--disable-sync']});
 try{
 const errors=[],network=[];
 const page=await browser.newPage({viewport:{width:1380,height:910},deviceScaleFactor:1,acceptDownloads:true});
 page.setDefaultTimeout(5000);
 page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text())});
 page.on('pageerror',m=>errors.push(String(m)));
 page.on('request',req=>{if(/^https?:/.test(req.url())&&req.url()!==url)network.push(req.url())});
 const locator=s=>page.locator(s),click=s=>locator(s).click(),get=s=>page.evaluate(s);
 const state=()=>get('Array.from(cfg)');
 await page.goto(url);await page.waitForTimeout(300);
 assert.equal(await get("document.querySelectorAll('.lane').length"),12);
 const initial=await state();
 assert.equal(initial[0],104);
 const name=()=>locator('#name').textContent();
 assert.equal(await name(),'Copper Rain');
 await click('#prev');assert.equal((await state())[4],4);
 await click('#undo');assert.deepEqual(await state(),initial);
 await click('#prev');await click('#next');assert.deepEqual(await state(),initial);
 await click('#play');
 await page.waitForFunction(()=>window.AudioContext && step>1);
 assert.equal(await get('node.constructor.name'),'AudioWorkletNode');
 assert.equal(await get('ctx.sampleRate'),48000);
 // Tap the device output inside the Web Audio graph without touching the sound device.
 await get('globalThis.analyser=ctx.createAnalyser(); analyser.fftSize=2048;node.connect(analyser);true');
 await page.waitForTimeout(560);
 const measure=()=>get('(()=>{let a=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(a);return Math.max(...a.map(Math.abs))})()');
 const peak=await measure();assert.ok(peak>.005&&peak<1);
 console.log('Worklet, transport and live audio OK, mono peak',peak);
 await page.keyboard.press('Space');await page.waitForTimeout(135);
 const paused=await get('step');await page.waitForTimeout(170);assert.equal(await get('step'),paused);
 await click('#stop');await page.waitForTimeout(220);
 assert.equal(await get('step'),0);
 assert.equal(await measure(),0);
 await page.keyboard.press('a');await page.waitForTimeout(90);assert.ok(await measure()>.001);
 console.log('Pause, stop, keyboard pluck while stopped OK');
 await click('#next');assert.equal((await state())[4],1);
 await click('#prev');assert.deepEqual(await state(),initial);
 for(let bank=0;bank<5;bank++){
   await locator('#bank').selectOption({index:bank});
   assert.equal((await state())[4],bank);
   await click('#play');await page.waitForTimeout(290);assert.ok(await measure()>.001);
   const download=page.waitForEvent('download',{timeout:20000});await click('#print');
   const file=await download;
   assert.equal(await file.failure(),null);
   if(output)await file.saveAs(path.join(output,'browser'+(bank+1)+'.wav'));
   assert.ok(await get('play'));await click('#stop');
   console.log('Downloaded during playback',file.suggestedFilename());
 }
 await locator('#bank').selectOption({index:0});
 await click('#vary'); assert.notDeepEqual(await state(),initial);
 await click('#undo');assert.deepEqual(await state(),initial);
 await click('#slower'); assert.equal((await state())[0],103);
 await click('#faster');assert.equal((await state())[0],104);
 const drag=async(el,dy)=>{
    let b=await el.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+dy,{steps:10});await page.mouse.up();
 };
 await drag(locator('#dial0'),-40);
 let now=await state();assert.equal(now[1],88);assert.equal(await name(),'Copper Rain ·');
 await locator('#dial0').dblclick();assert.deepEqual(await state(),initial);
 await page.keyboard.down('Shift');await drag(locator('#dial0'),-40);await page.keyboard.up('Shift');
 assert.equal((await state())[1],66);
 await click('#reset');assert.deepEqual(await state(),initial);assert.equal(await name(),'Copper Rain');
 await drag(locator('#tempo'),-40);assert.ok((await state())[0]>120);await click('#reset');
 let col=locator('.lane').nth(1);
 await drag(col,-70); assert.ok((await state())[13]>9);
 await col.click({button:'right'});assert.equal((await state())[15],1);
 await col.click({button:'right'});assert.equal((await state())[15],0);
 await col.click({modifiers:['Shift']});assert.equal((await state())[14],7);
 await col.click({modifiers:['Alt']});assert.equal((await state())[14],6);
 await col.focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowRight');
 assert.equal((await state())[14],7);
 await click('#reset');assert.deepEqual(await state(),initial);
 for(const lane of await locator('.lane').all())await lane.click({button:'right'});
 await click('#print');assert.match(await locator('#toast').textContent(),/Unmute/);
 await click('#reset');assert.deepEqual(await state(),initial);
 console.log('Patch select, all five playback tests, variation, undo, dials, drag, mute, offset and reset OK');
 await click('#help'); assert.ok(await locator('#instructions').isVisible());await page.keyboard.press('Escape');
 await click('#engine'); assert.ok(await locator('#about').isVisible());await click('.close');
 console.log('Help and engine sheets OK');
 for(let w of [320,375,430,480,600,659,661,700,780,840,881,960,1049,1051,1100,1180,1200,1440,1920]){
   await page.setViewportSize({width:w,height:850});
   const problems=await page.evaluate(()=>{
     const bad=[];
     const els=['.transport','.tempo','.dials','.actions','.brand','.bank','.speaker'];
     for(const el of els){
       const r=document.querySelector(el).getBoundingClientRect();
       if(r.right>innerWidth||r.left<0)bad.push([el,r.left,r.right]);
       for(const el2 of els){
         if(el===el2)continue;
         const o=document.querySelector(el2).getBoundingClientRect();
         if(o.width>0&&r.width>0&&Math.min(o.right,r.right)-Math.max(o.left,r.left)>1&&Math.min(o.bottom,r.bottom)-Math.max(o.top,r.top)>1)bad.push([el,el2]);
       }
     }
     if(document.body.scrollWidth>innerWidth)bad.push(['scroll',document.body.scrollWidth]);
     return bad;
   });if(problems.length)errors.push([w,problems]);
 }
 console.log('Desktop widths through phone checked. Extra HTTP requests',network.length,'Issues',errors);
 assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
 const touch=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 await touch.goto(url);
 await touch.locator('#play').tap();await touch.waitForFunction(()=>step>1);await touch.locator('#stop').tap();
 let tap=touch.locator('.lane').nth(4);
 await tap.tap();await tap.tap();assert.equal(await touch.evaluate(()=>cfg[27]),1);
 console.log('Touch transport and double tap mute OK');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
