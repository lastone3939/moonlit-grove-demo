/* Real media elements are reused. Web Audio covers a rejected media play(). */
(() => {
  'use strict';
  const names='button chip buy stop coin reel collect multi upgrade snipe pay absorb rise respin count big mega super moon card'.split(' ');
  const fanfares=['big','mega','super','moon'];
  const pools=new Map();
  const tones=window.GroveTones, buffers=new Map(), accents=new Map();
  const options={effects:true,bgm:true};
  let music,ctx,started=false,spinning=false;
  let score,loadingScore=false,mediaOnly=false,loopVoice,offset=0,musicVolume=.72;
  const period=60;
  const buffered=/^https?:$/.test(window.location?.protocol) && typeof window.fetch==='function';
  function safe(fn) {
    try { return fn(); } catch { return undefined; }
  }
  function voice(name) {
    // Chip cues share the coin master, but keep their own pool for five-note landings.
    const el=new Audio('sfx/'+(name==='chip'?'coin':name)+'.mp3');
    el.preload='auto';
    el.setAttribute('playsinline','');
    el.setAttribute('webkit-playsinline','');
    el.preservesPitch=false;
    el.webkitPreservesPitch=false;
    return {el,serial:0,primed:false};
  }
  for (const name of names) {
    const count=['coin','chip','absorb','button'].includes(name)?4:name==='card'?3:name==='stop'?2:1;
    pools.set(name,Array.from({length:count},()=>safe(()=>voice(name))).filter(Boolean));
  }
  music=safe(()=>voice('bgm').el);
  if (music) {
    music.loop=true;
    if (buffered) music.preload='none';
    safe(()=>{ music.volume=.72; });
  }
  const hidden=()=>document.hidden || window.__torenetAudioGuard?.diagnostics?.().hiddenByPortal;
  function pauseMusic() {
    if (loopVoice) {
      const {source,start}=loopVoice;
      offset=(offset+source.context.currentTime-start)%period;
      safe(()=>source.stop());
      loopVoice=null;
    }
    safe(()=>music?.pause());
  }
  function playMusic() {
    if (!started || !options.bgm || hidden() || loadingScore || loopVoice || music?.paused===false) return;
    if (buffered && !mediaOnly && ctx?.decodeAudioData) {
      if (!score) {
        loadingScore=true;
        // Decode once. A looping AudioBufferSourceNode crosses the bar line
        // on the audio clock even if the main thread is painting a new reel.
        const context=ctx;
        window.fetch('sfx/bgm.mp3',{mode:'same-origin'}).then(r=>{
          if (!r.ok) throw Error('BGM');
          return r.arrayBuffer();
        }).then(bytes=>context.decodeAudioData(bytes)).then(buffer=>{
          if (Math.abs(buffer.duration-period)>.1) throw Error('BGM length');
          score=buffer;
        }).catch(()=>{mediaOnly=true;}).finally(()=>{loadingScore=false;playMusic();});
        return;
      }
      try {
        const source=ctx.createBufferSource(),gain=ctx.createGain();
        source.buffer=score;
        source.loop=true;
        // LAME delay on decoders that retain the padding in this master.
        source.loopStart=score.duration>=period+1105/44100 ? 1105/44100 : 0;
        source.loopEnd=Math.min(score.duration,source.loopStart+period);
        gain.gain.value=musicVolume;
        source.connect(gain);
        gain.connect(ctx.destination);
        const start=ctx.currentTime;
        source.start(start,source.loopStart+offset);
        loopVoice={source,gain,start};
        return;
      } catch { mediaOnly=true; }
    }
    if (music?.paused) safe(()=>music.play()?.catch(()=>{}));
  }
  function prime(v) {
    if (v.primed || !v.el.paused) return;
    const id=++v.serial;
    v.el.muted=true;
    Promise.resolve(v.el.play()).then(()=>{
      v.primed=true;
      if (id!==v.serial) return;
      v.el.pause();
      v.el.currentTime=0;
      v.el.muted=false;
    }).catch(()=>{ if (id===v.serial) v.el.muted=false; });
  }
  function init(gesture=true) {
    started=true;
    if (hidden()) return;
    safe(()=>{
      const Context=window.AudioContext||window.webkitAudioContext;
      if (!Context) return;
      if (!ctx || ctx.state==='closed') {
        if (loopVoice) pauseMusic();
        ctx=new Context();
        const source=ctx.createBufferSource();
        source.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
        source.connect(ctx.destination);
        source.start(0);
        buffers.clear();
        for(const name of Object.keys(tones.lengths)){
          const samples=tones.render(name);
          const buffer=ctx.createBuffer(1,samples.length,tones.hz);
          buffer.getChannelData(0).set(samples);
          buffers.set(name,buffer);
        }
      }
      if (ctx.state!=='running') ctx.resume()?.catch(()=>{});
    });
    // A muted autoplay without a gesture doesn't unlock later iPhone playback.
    if (gesture) for (const voices of pools.values()) for (const v of voices) safe(()=>prime(v));
    playMusic();
  }
  function accent(name,rate){
    const buffer=buffers.get(name);
    if(buffer && ctx.state!=='closed' && safe(()=>{
      const source=ctx.createBufferSource();
      source.buffer=buffer;
      if(name==='split')source.playbackRate.value=rate||1;
      source.connect(ctx.destination);
      source.onended=()=>{if(accents.get(name)===source)accents.delete(name);};
      accents.get(name)?.stop();
      source.start();
      accents.set(name,source);
      return true;
    }))return;
    // Browsers without AudioContext still mark the beat with a pitched cue.
    if(name==='bamboo')effect('button',-10);
    else if(name==='split')effect('button',-5,.35);
    else effect('chip',name==='nice'?9:4,.82);
  }
  function fallback(name,rate) {
    if (!ctx || ctx.state!=='running' || !options.effects || hidden()) return;
    safe(()=>{
      const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime;
      osc.frequency.value=(420+names.indexOf(name)*36)*rate;
      gain.gain.setValueAtTime(.07,t);
      gain.gain.exponentialRampToValueAtTime(.0001,t+.15);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t); osc.stop(t+.16);
    });
  }
  function effect(name,index=0,volume=1,brief=false) {
    if (!options.effects || hidden()) return;
    if (Object.hasOwn(tones.lengths,name)) return accent(name,index);
    if (fanfares.includes(name)) {
      for (const track of fanfares) {
        const prior=pools.get(track)?.[0];
        if (prior && !prior.el.paused) safe(()=>prior.el.pause());
      }
    }
    // Semitones. E4 samples become A3 through D6 across a full board.
    const step=Math.max(0,Math.min(29,index));
    const normalRate=name==='stop'||name==='absorb'?2**((step-7)/12):
      name==='rise'||name==='count'?index:
      name==='multi'?2**([0,2,4,5,7][index]/12):
      name==='chip'?2**((index+7)/12):
      ['button','coin','card'].includes(name)?2**(Math.min(19,index)/12):1;
    // Compress long skill cues into the half-second recap, keeping pitch order.
    const rate=brief?normalRate*({collect:2.4,multi:2.5,upgrade:2.55,snipe:2.2,pay:2.7}[name]||1):normalRate;
    const pool=pools.get(name);
    if (!pool?.length) return fallback(name,rate);
    const v=pool.shift();
    pool.push(v);
    const id=++v.serial;
    const retry=()=>{ if (id===v.serial) fallback(name,rate); };
    try {
      v.el.muted=false;
      safe(()=>{ v.el.currentTime=0; });
      safe(()=>{ v.el.playbackRate=rate; });
      safe(()=>{ if (v.el.volume!==volume) v.el.volume=volume; });
      Promise.resolve(v.el.play()).then(()=>{v.primed=true;},retry);
    } catch { retry(); }
  }
  // A short harp turn, independent of the rising stop sequence. The last
  // voicing is reserved for the five special faces, before skill activation.
  const turns=[
    [[0,.59]], [[4,.72]], [[7,.85]], [[0,.83],[12,.48]],
    [[7,.91],[12,.64]], [[0,.94],[7,.63],[14,.46]]
  ];
  function card(kind,grade) {
    for (const [pitch,gain] of turns[kind==='coin'?grade:5]) effect('card',pitch,gain);
  }
  // D, D-A, D-F#-A, add the octave, then a high fifth.
  function land(grade,speed=1) {
    const gain=speed===1?1:speed===2?.84:.70;
    effect('coin',0,gain*(.63+grade*.065));
    if (grade>=1) effect('coin',7,.50*gain);
    if (grade>=2) effect('coin',4,.50*gain);
    if (grade>=3) effect('coin',12,.47*gain);
    if (grade===4) effect('chip',12,.56*gain);
  }
  function sweep(on,speed=1,tier=0,duration=2400) {
    const v=pools.get('count')?.[0];
    if (!v) return;
    v.el.loop=on;
    if (on) effect('count',1200*(speed===1?2:1)*speed/duration,.65+tier*.05);
    else { v.serial++;safe(()=>v.el.pause()); }
  }
  function reel(on) {
    spinning=on;
    const v=pools.get('reel')?.[0];
    if (!v) return;
    v.el.loop=on;
    if (on && options.effects && !hidden()) effect('reel');
    else {
      v.serial++;
      safe(()=>v.el.pause());
    }
  }
  function silence() {
    for(const source of accents.values())safe(()=>source.stop());
    accents.clear();
    for (const pool of pools.values()) for (const v of pool) {
      v.serial++;
      safe(()=>v.el.pause());
    }
  }
  function set(key,on) {
    options[key]=on;
    if (!options.effects) silence();
    else if (key==='effects' && spinning) reel(true);
    if (!options.bgm) pauseMusic();
    else playMusic();
  }
  for (const event of ['pointerdown','touchend','keydown','click']) {
    document.addEventListener(event,init,{capture:true,passive:true});
  }
  function suspend() { silence(); pauseMusic(); }
  function restore() {
    if (!started || hidden()) return;
    if (ctx && ctx.state!=='running' && ctx.state!=='closed') safe(()=>ctx.resume()?.catch(()=>{}));
    playMusic();
    if (spinning) reel(true);
  }
  document.addEventListener('visibilitychange',()=>document.hidden?suspend():restore());
  window.addEventListener('pagehide',suspend);
  window.addEventListener('pageshow',restore);
  window.addEventListener('focus',restore);
  function finale(on) {
    musicVolume=on ? .36 : .72;
    safe(()=>{music.volume=musicVolume;});
    if (loopVoice) loopVoice.gain.gain.setTargetAtTime(musicVolume,ctx.currentTime,.035);
  }
  window.Music={init,effect,card,land,sweep,options,set,reel,finale,silence};
})();
