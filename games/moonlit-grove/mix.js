// Shared by live Godot playback and the OfflineAudioContext measurement.
(function(root){
  'use strict';
  function createMix(ctx, map, bytes, music) {
    const head=ctx.createGain(), bg=ctx.createGain(), limiter=ctx.createWaveShaper();
    // Linear through -7 dBFS, rounded knee without delay or compressor lookahead.
    limiter.curve=Float32Array.from({length:32769},(_,i)=>{
      const x=i/16384-1,a=Math.abs(x);
      return Math.sign(x)*(a<=.44?a:.44+.257*Math.tanh((a-.44)/.257));
    });
    head.connect(limiter).connect(ctx.destination);bg.connect(head);
    const cache={},voices=new Set();
    for(const [key,{offset,frames}] of Object.entries(map.registry)){
      // Web Audio decodes at the device rate. Round absolute boundaries to avoid drift.
      const from=Math.round(offset*bytes.sampleRate/map.rate);
      const to=Math.round((offset+frames)*bytes.sampleRate/map.rate);
      const clip=ctx.createBuffer(2,to-from,bytes.sampleRate);
      for(let c=0;c<2;c++)clip.getChannelData(c).set(bytes.getChannelData(c).subarray(from,to));
      cache[key]=clip;
    }
    let loop,ducks=[],muted=false,stageVoice;
    function start(at){
      if(loop||!music)return;
      loop=ctx.createBufferSource();loop.buffer=music;loop.loop=true;
      loop.loopEnd=Math.min(59.04,music.duration);loop.connect(bg);loop.start(at);
    }
    function duck(key,at){
      const [depth,hold]=key==='buy'?[.53,.75]:key==='multi'?[.23,1.05]:key==='fanLift'?[.49,.94]:
        key.startsWith('win')?[.3,1.55]:key==='build'?[.35,1.29]:
        key.startsWith('bamboo')?[.53,.45]:key.startsWith('stop')?[.79,.125]:
        ['nice','rise','upgrade','card','collect','snipe','pay','echo','resolve','bank'].includes(key)?[.54,.55]:
        ['hit','absorb','absorbLight','count'].includes(key)?[.67,.14]:[.84,.1];
      ducks=ducks.filter(x=>x.until>at);ducks.push({depth,until:at+hold});
      const g=bg.gain;
      g.cancelScheduledValues(at);
      g.setTargetAtTime(Math.min(...ducks.map(x=>x.depth)),at,.019);
      for(const t of [...new Set(ducks.map(x=>x.until))].sort((a,b)=>a-b))
        g.setTargetAtTime(Math.min(1,...ducks.filter(x=>x.until>t).map(x=>x.depth)),t,.172);
    }
    function play(key,rate,pan,volume,at=ctx.currentTime){
      if(!cache[key]||muted)return;
      const src=ctx.createBufferSource(),v=ctx.createGain();
      src.buffer=cache[key];src.playbackRate.value=rate;v.gain.value=volume;
      // Short mode keeps the attack and rests before the next 500 ms turn.
      const short=rate===1.18 && ['multi','echo','pay','snipe','upgrade','collect'].includes(key);
      if(short){
        v.gain.setValueAtTime(volume,at+.30);
        v.gain.linearRampToValueAtTime(0,at+.48);
      }
      src.connect(v);
      if(ctx.createStereoPanner && pan!==0){
        const panner=ctx.createStereoPanner();panner.pan.value=pan;v.connect(panner).connect(head);
      }else v.connect(head);
      const voice={src,v};
      voices.add(voice);
      // On accelerated play, a new card releases the preceding harmony.
      if(key.startsWith('win')||key==='resolve'||key==='build'){
        if(stageVoice){
          stageVoice.v.gain.setTargetAtTime(0,at,.036);
          stageVoice.src.stop(at+.19);
        }
        stageVoice=voice;
      }
      src.onended=()=>{voices.delete(voice);if(stageVoice===voice)stageVoice=null};
      if(key!=='roll'&&!key.startsWith('grade'))duck(key,at);
      src.start(at);
      return at;
    }
    function cancel(at=ctx.currentTime){
      for(const {src,v} of voices){
        v.gain.setTargetAtTime(0,at,.003);
        try{src.stop(at+.018)}catch{}
      }
      voices.clear();stageVoice=null;ducks=[];bg.gain.cancelScheduledValues(at);bg.gain.setTargetAtTime(1,at,.075);
    }
    function mute(flag){
      muted=flag;if(flag)cancel();
      head.gain.setTargetAtTime(flag?0:1,ctx.currentTime,.009);
    }
    return {play,start,mute,cancel};
  }
  if(typeof module==='object'&&module.exports)module.exports=createMix;
  else root.createGroveMix=createMix;
})(globalThis);
