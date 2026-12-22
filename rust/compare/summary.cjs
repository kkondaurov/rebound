const fs=require('node:fs'),path=require('node:path');
const load=name=>JSON.parse(fs.readFileSync(path.join(process.argv[2]||'compare/data',name+'.json'),'utf8'));
const w=load("workflow"),r=load("renders");
const sum=xs=>xs.reduce((a,b)=>a+b,0);
function median(xs){const a=[...xs].sort((a,b)=>a-b);return(a[(a.length-1)>>1]+a[a.length>>1])/2;}
function stats(xs){const med=median(xs);return [med,median(xs.map(x=>Math.abs(x-med))),Math.min(...xs),Math.max(...xs)].map(x=>+x.toFixed(3));}
console.log("Medians, MAD, min and max in ms");
for (const k of ["blood","rust"]){
  console.log(k,r.sizes[k]);
  console.log('fresh check',stats(w.cold.map(a=>a[k])));
  for(const key of ['unchanged','edit','test'])console.log(key,stats(w.warm.map(a=>a[k][key])));
  for(const key of ['native','wasm'])console.log(key,stats(r[key].map(a=>sum(a[k]))));
}
console.log('Loop, cold start and demo frame counts',sum(r.frames),sum(r.ringFrames),r.demoFrames);
