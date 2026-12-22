class Instrument extends AudioWorkletProcessor {
  constructor(opts){
    super();
    this.rack=new Rack(opts.processorOptions.binary);
    this.frames=0;
    this.port.onmessage=e=>this.rack.command(e.data);
  }
  process(inputs,outputs){
    const [l,r]=outputs[0];
    this.rack.render(l,r);
    this.frames+=l.length;
    if(this.frames>=768){
      this.frames=0;
      this.port.postMessage({t:this.rack.position(),time:currentTime+l.length/sampleRate});
    }
    return true;
  }
}
registerProcessor('rebound',Instrument);
