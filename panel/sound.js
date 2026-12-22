// Shared host for the two engines. All DSP, timing, note triggering and WAV generation
// run in the same Wasm module. One independent heap per voice rack or export.
class Rack {
  constructor(binary, size=2048) {
    const e=this.e=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
    e.__wasm_call_ctors?.();
    const alloc=n=>{const p=(e.rb_alloc||e.blood_alloc)(n*4,16)>>>0;if(!p)throw Error('Allocation failed');return p};
    this.words=e.rb_words();this.tape=e.rb_tape_words();
    this.c=alloc(this.words);this.k=alloc(3);this.z=alloc(this.tape);this.o=alloc(2*size);
    this.cfg=new Uint32Array(e.memory.buffer,this.c,this.words);
    this.out=new Float32Array(e.memory.buffer,this.o,2*size);
    this.go=0; this.fingers=0; this.reset();
  }
  reset() {this.e.rb_reset(this.k,3,this.z,this.tape);this.fingers=0;}
  command(m) {
    if(m.cfg)this.cfg.set(m.cfg);
    if(m.reset)this.reset();
    if(m.go!==undefined)this.go=+m.go;
    if(m.hit)this.fingers|=m.hit;
  }
  render(left,right){
    const n=left.length;
    this.e.rb_audio(this.c,this.words,this.k,3,this.z,this.tape,this.o,n*2,this.go,this.fingers);
    this.fingers=0;
    for(let i=0;i<n;i++){left[i]=this.out[2*i];right[i]=this.out[2*i+1]}
  }
  position(){return this.e.rb_position(this.k,3)}
}
