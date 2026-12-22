// Thin host for Blood. All DSP, timing, note triggering and WAV generation
// run in the same Wasm module. One independent heap per voice rack or export.
class Rack {
  constructor(binary, size=2048) {
    const e=this.e=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
    e.__wasm_call_ctors?.();
    const alloc=n=>{const p=e.blood_alloc(n*4,16)>>>0;if(!p)throw Error('Allocation failed');return p};
    this.c=alloc(56); this.k=alloc(3); this.z=alloc(196640); this.o=alloc(2*size);
    this.r=alloc(24);
    this.cfg=new Uint32Array(e.memory.buffer,this.c,56);
    this.clock=new Uint32Array(e.memory.buffer,this.k,3);
    this.tape=new Float32Array(e.memory.buffer,this.z,196640);
    this.out=new Float32Array(e.memory.buffer,this.o,2*size);
    this.entropy=new Uint32Array(e.memory.buffer,this.r,24);
    this.go=0; this.fingers=0; this.reset();
  }
  reset() {this.clock.set([0,720000,0]);this.tape.fill(0);this.fingers=0;}
  command(m) {
    if(m.cfg)this.cfg.set(m.cfg);
    if(m.reset)this.reset();
    if(m.go!==undefined)this.go=+m.go;
    if(m.hit)this.fingers|=m.hit;
  }
  render(left,right){
    const n=left.length;
    this.e.rb_audio(this.c,56,this.k,3,this.z,196640,this.o,n*2,this.go,this.fingers);
    this.fingers=0;
    for(let i=0;i<n;i++){left[i]=this.out[2*i];right[i]=this.out[2*i+1]}
  }
  position(){return this.clock[0]-1+this.clock[1]/720000}
}
