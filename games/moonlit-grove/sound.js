/* Real media elements are reused. Web Audio covers a rejected media play(). */
(() => {
  'use strict';
  const names='button chip buy stop coin reel collect multi upgrade snipe pay absorb rise respin count big mega super moon'.split(' ');
  const fanfares=['big','mega','super','moon'];
  const pools=new Map();
  const options={effects:true,bgm:true};
  let music,ctx,started=false,spinning=false;
  function safe(fn) {
    try { return fn(); } catch { return undefined; }
  }
  function voice(name) {
    const el=new Audio('sfx/'+name+'.mp3');
    el.preload='auto';
    el.setAttribute('playsinline','');
    el.setAttribute('webkit-playsinline','');
    el.preservesPitch=false;
    el.webkitPreservesPitch=false;
    return {el,serial:0,primed:false};
  }
  for (const name of names) {
    const count=['coin','chip','absorb','button'].includes(name)?4:name==='stop'?2:1;
    pools.set(name,Array.from({length:count},()=>safe(()=>voice(name))).filter(Boolean));
  }
  music=safe(()=>voice('bgm').el);
  if (music) {
    music.loop=true;
    safe(()=>{ music.volume=.72; });
  }
  const hidden=()=>document.hidden || window.__torenetAudioGuard?.diagnostics?.().hiddenByPortal;
  function playMusic() {
    if (started && music?.paused && options.bgm && !hidden()) safe(()=>music.play()?.catch(()=>{}));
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
        ctx=new Context();
        const source=ctx.createBufferSource();
        source.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
        source.connect(ctx.destination);
        source.start(0);
      }
      if (ctx.state!=='running') ctx.resume()?.catch(()=>{});
    });
    // A muted autoplay without a gesture doesn't unlock later iPhone playback.
    if (gesture) for (const voices of pools.values()) for (const v of voices) safe(()=>prime(v));
    playMusic();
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
  function effect(name,index=0,volume=1) {
    if (!options.effects || hidden()) return;
    if (fanfares.includes(name)) {
      for (const track of fanfares) {
        const prior=pools.get(track)?.[0];
        if (prior && !prior.el.paused) safe(()=>prior.el.pause());
      }
    }
    // Semitones. E4 samples become A3 through D6 across a full board.
    const step=Math.max(0,Math.min(29,index));
    const rate=name==='stop'||name==='absorb'?2**((step-7)/12):
      name==='rise'||name==='count'?index:
      ['chip','button','coin'].includes(name)?2**(Math.min(19,index)/12):1;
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
  // D, D-A, D-F#-A, add the octave, then a high fifth and a celesta flourish.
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
    for (const pool of pools.values()) for (const v of pool) {
      v.serial++;
      safe(()=>v.el.pause());
    }
  }
  function set(key,on) {
    options[key]=on;
    if (!options.effects) silence();
    else if (key==='effects' && spinning) reel(true);
    if (!options.bgm) safe(()=>music?.pause());
    else playMusic();
  }
  for (const event of ['pointerdown','touchend','keydown','click']) {
    document.addEventListener(event,init,{capture:true,passive:true});
  }
  function suspend() { silence(); safe(()=>music?.pause()); }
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
    safe(()=>{music.volume=on ? .36 : .72;});
  }
  window.Music={init,effect,land,sweep,options,set,reel,finale,silence};
})();
