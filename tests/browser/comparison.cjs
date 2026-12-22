// Verify the published trio, or run against docs/ without a server.
'use strict';
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.join(__dirname,'../..');
const site='https://kkondaurov.github.io/rebound/';
const repo='https://github.com/kkondaurov/rebound';
const modules=['rebound.wasm','rebound-rust.wasm'].map(name=>
  fs.readFileSync(path.join(root,'bin',name),'base64'));

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,
    args:['--disable-background-networking','--mute-audio','--no-default-browser-check','--disable-sync']});
  try{
    const errors=[];
    const page=await browser.newPage({viewport:{width:1200,height:940}});
    page.setDefaultTimeout(20000);
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',req=>{
      if(/^https?:/.test(req.url())&&!req.isNavigationRequest())errors.push(req.url());
    });
    async function open(route,links){
      const url=process.argv[2]?new URL(route,process.argv[2]).href:
        pathToFileURL(path.join(root,'docs',route,'index.html')).href;
      const response=await page.goto(url);
      if(response)assert.ok(response.ok(),url);
      const urls=await page.locator('nav a').evaluateAll(as=>as.map(a=>a.href));
      assert.deepEqual(urls,[...links,repo]);
    }
    async function layout(){
      for(const width of [320,375,430,700,765,920,1061,1120,1920]){
        await page.setViewportSize({width,height:850});
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width);
      }
    }
    const wait=text=>page.waitForFunction(t=>document.querySelector('#score').textContent===t,text);
    await open('compare/',[site,site+'rust/']);
    await wait('Byte-for-byte match');
    assert.ok(await page.evaluate(expected=>data.modules.every((m,i)=>m===expected[i])&&data.modules.length===2,modules));
    assert.equal(await page.locator('#metrics .metric').count(),6);
    await page.click('#play');
    await page.waitForFunction(()=>which===1&&position>0);
    await page.click('#ref');
    await page.waitForFunction(()=>which===0&&position>0);
    await page.click('#ref');
    assert.ok(await page.evaluate(()=>audio===null));
    await page.selectOption('#pat',{index:1});
    await wait('Byte-for-byte match');
    await page.click('#all');
    await wait('All five match');
    const summary=await page.locator('#extra').textContent();
    assert.match(summary,/4,855,935 stereo frames checked.*0 different bytes/);
    console.log(summary);
    await layout();
    for(const [i,lang] of ['Blood','Rust'].entries()){
      await open(i?'rust/':'',[i?site:site+'rust/',site+'compare/']);
      assert.ok(await page.evaluate(expected=>btoa(String.fromCharCode(...binary))===expected,modules[i]));
      assert.match(await page.locator('#engine').textContent(),new RegExp(lang));
      await layout();
    }
    assert.deepEqual(errors,[]);
    console.log('Both players, comparison, module bytes, navigation, audio switching and layouts passed.');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
