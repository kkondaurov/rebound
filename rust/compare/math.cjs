// Rebuild the first-pass version with standard f32 functions. Leave the
// default release artifacts and reference instrument intact.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),diff=require('./diff.cjs');
const assert=require('node:assert/strict');
const reference=path.resolve(process.argv[2],'build/rebound');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rebound-math-'));
try{
  execFileSync('cargo',['build','--locked','--offline','--bin','rebound','--release','--features','std-math','--target-dir',root],{stdio:'inherit'});
  const results=[];
  for(let i=1;i<=5;i++){
    const paths=[reference,path.join(root,'release/rebound'),path.resolve('target/release/rebound')].map((exe,n)=>{
      const out=path.join(root,i+'-'+n+'.wav');
      execFileSync(exe,[String(i),out,'loop']);
      return out;
    });
    const standard=diff(paths[0],paths[1]),matched=diff(paths[0],paths[2]);
    assert.equal(matched.count,0);
    results.push({patch:i,standard,matched});
  }
  console.log(JSON.stringify(results,null,2));
}finally{fs.rmSync(root,{recursive:true,force:true});}
