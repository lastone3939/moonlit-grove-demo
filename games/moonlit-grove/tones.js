/* Original modal percussion. The browser, listening room and mix audit render
   the same 44.1 kHz mono samples. Web Audio resamples on the device clock. */
(function(root){
  'use strict';
  const hz=44100, tau=2*Math.PI;
  const lengths={bamboo:440, bloom:510, nice:560, split:740};
  function render(name) {
    const out=new Float32Array(Math.round(hz*lengths[name]/1000));
    let seed=75413;
    const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2147483648-1);
    // Independent decays let the skin and hard rim die before the air column.
    function mode(start,freq,amplitude,decay,bend=0,attack=.001) {
      const first=Math.round(start*hz);
      for(let i=first;i<out.length;i++){
        const t=(i-first)/hz;
        const phase=t*freq+bend*.011*(1-Math.exp(-t/.011));
        out[i]+=amplitude*Math.sin(tau*phase)*Math.exp(-t/decay)*(1-Math.exp(-t/attack));
      }
    }
    function grain(start,amp,decay) {
      let low=0;
      const first=Math.round(start*hz);
      for(let i=first;i<out.length;i++){
        const t=(i-first)/hz;
        low+=.4*(noise()-low);
        out[i]+=amp*low*Math.exp(-t/decay)*Math.min(1,t/.0005);
      }
    }
    if(name==='bamboo'){
      grain(0,.25,.007);
      mode(0,138,.48,.052,72);
      mode(.00096,294,1,.138,19);
      mode(.001,587,.36,.058,-43);
      mode(0,923,.52,.025,60);
      mode(0,1722,.28,.013,95);
      mode(.014,288,.19,.079,4,.009);
      mode(.043,882,.09,.062,0,.007);
    }else if(name==='split'){
      for(let i=0;i<5;i++){
        const t=i*.105;
        grain(t,.72,.033);
        mode(t,475+53*i,.38,.026,118);
        mode(t+.009,1160+80*i,.15,.017);
      }
    }else{
      // A rising open fifth and a separate three-note major-sixth flourish.
      const notes=name==='nice'?[587.33,739.99,987.77]:[293.66,440,587.33,880];
      for(const [i,f] of notes.entries()){
        const t=.018+i*(name==='nice'?.082:.065);
        mode(t,f,.64+i*.08,.093,0,.004);
        mode(t,f*2,.26,.059,0,.002);
        mode(t,f*3.01,.09,.042);
      }
    }
    let peak=0;
    for(let i=0;i<out.length;i++){
      if(name==='bamboo')out[i]=-Math.tanh(out[i]*1.1);
      out[i]*=Math.min(1,(out.length-1-i)/1200);
      peak=Math.max(peak,Math.abs(out[i]));
    }
    const level={bamboo:.216,bloom:.16,nice:.18,split:.095}[name];
    for(let i=0;i<out.length;i++){
      const t=i/hz;
      // Keep the initial wooden knock and the ringing body above the harp.
      // Leave a pocket for its three attacks from 10 to 65 ms.
      const contour=name==='bamboo'?1+.88*Math.exp(-t/.004)+.90*(1-Math.exp(-Math.max(0,t-.065)/.024)):1;
      out[i]*=level*contour/peak;
    }
    return out;
  }
  const tones={render,hz,lengths};
  if(typeof module==='object' && module.exports)module.exports=tones;
  else root.GroveTones=tones;
})(globalThis);
