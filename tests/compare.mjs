import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
const [wasm, exe, outdir] = process.argv.slice(2);
const binary=fs.readFileSync(wasm);
const mod = new WebAssembly.Module(binary);
console.log('Wasm bytes',binary.length,'host imports',WebAssembly.Module.imports(mod).length);
let e = new WebAssembly.Instance(mod).exports;
e.__wasm_call_ctors?.();
let c = e.blood_alloc(224,16);
for (let bank=0;bank<5;bank++){
    e.rb_patch(c,56,bank);
    const n=e.rb_size(c,56,0);
    const p=e.blood_alloc(n,16);
    const t=performance.now();
    const result=e.rb_record(c,56,0,p,n);
    if(!result)throw new Error('failed');
    const tw=performance.now()-t;
    let bytes=Buffer.from(new Uint8Array(e.memory.buffer,p,n));
    e.blood_free(p,n);
    const name=outdir+'/native'+bank+'.wav';
    const start=performance.now();
    execFileSync(exe,[String(bank+1),name,'loop']);
    const tn=performance.now()-start;
    const native=fs.readFileSync(name);
    if(native.length!==n || !bytes.subarray(0,44).equals(native.subarray(0,44)))throw Error('header mismatch');
    let diff=0,max=0,peak=0;
    for(let i=44;i<n;i+=2){
        let s=bytes.readInt16LE(i),d=Math.abs(s-native.readInt16LE(i));
        if(d>0)diff++;
        max=Math.max(max,d);peak=Math.max(peak,Math.abs(s));
    }
    console.log(JSON.stringify({patch:bank+1,frames:(n-44)/4,wasm_ms:+tw.toFixed(2),native_ms:+tn.toFixed(2),peak,diff,max}));
    if(!peak || max>1)process.exitCode=1;
}
