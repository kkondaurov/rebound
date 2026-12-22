const fs=require('node:fs');
function diff(aa,bb) {
  const a=Buffer.isBuffer(aa)?aa:fs.readFileSync(aa);
  const b=Buffer.isBuffer(bb)?bb:fs.readFileSync(bb);
  if(a.length!==b.length||!a.subarray(0,44).equals(b.subarray(0,44)))throw Error('length or header mismatch');
  let sampleCount=(a.length-44)/2, count=0,max=0,err=0,power=0,first=-1;
  for(let i=44;i<a.length;i+=2){
    let x=a.readInt16LE(i), y=b.readInt16LE(i), d=Math.abs(y-x);
    if(d){count++;if(first<0)first=(i-44)/2;}
    max=Math.max(max,d);err+=d*d;power+=x*x;
  }
  return {sampleCount,count,max,first,err,power,snr:err?+(10*Math.log10(power/err)).toFixed(2):null};
}
module.exports=diff;
if(require.main===module)for(let i=2;i<process.argv.length;i+=2)console.log(JSON.stringify(diff(process.argv[i],process.argv[i+1])));
