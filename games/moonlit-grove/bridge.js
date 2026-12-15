(() => {
  'use strict';
  const api=window.GamePresentation, account=window.GroveAPI;
  const auto=document.getElementById('auto-confirm');
  const assist=document.getElementById('advance');
  assist.onclick=()=>{
    if(pending&&!pending.shown)commands.push({cmd:'skip',ticket:pending.ticket});
    else if(!pending)window.GroveBridge.action('buy',0);
  };
  let ctx,mix,muted=false,pending=null,firstGesture=false,serial=0,lastTime=0,previousClock=null;
  const commands=[];
  const trace=window.__taketoriAudioTrace=window.__moonlitAudioTrace??=[];
  let event='',eventTime=0,lastStop='',lastBamboo='';
  async function load(){
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      ctx=new Audio({latencyHint:'interactive'});
      const asset=async name=>{
        const r=await fetch('./audio/'+name);
        if(!r.ok)throw Error(name+' '+r.status);
        return r;
      };
      const decode=async name=>decodeTaketoriFLAC(ctx,await (await asset(name)).arrayBuffer());
      const [map,atlas,drive,score]=await Promise.all([
        asset('atlas.json').then(r=>r.json()),decode('atlas.flac'),
        decode('drive.flac').catch(e=>{console.warn(e);return null}),
        decode('forest.flac').catch(e=>{console.warn(e);return null})
      ]);
      mix=createGroveMix(ctx,map,atlas,score,drive);
      mix.mute(muted);
      if(firstGesture)mix.start(ctx.currentTime);
    }catch(e){console.error('音声を準備できませんでした',e)}
  }
  const loaded=load();
  const wake=()=>{
    firstGesture=true;
    if(ctx && !document.hidden && ctx.state!=='running')ctx.resume().catch(()=>{});
    if(ctx)mix?.start(ctx.currentTime);
  };
  for(const ev of ['pointerdown','touchend','keydown'])addEventListener(ev,wake,{passive:true,capture:true});
  document.addEventListener('visibilitychange',()=>{
    lastTime=0;mix?.mute(document.hidden||muted);
    if(!document.hidden && firstGesture)wake();
  });
  function refresh(){commands.push({cmd:'status',...account.status(),muted,available:!!mix})}
  function present(payload){
    let plan;
    try{
      plan=GrovePlanner.plan(payload);
      if(plan.total!==payload.winPt||Grove.sum(plan.rounds.at(-1).board)!==payload.winPt)throw Error('精算不一致');
    }catch{
      const rounds=[GrovePlanner.simple(payload)];
      plan={rounds,presentationFingerprint:GrovePlanner.fingerprint(rounds),fallback:true};
    }
    for(const round of plan.rounds)for(const r of round.reveals)r.charge=Grove.chargeMs(r.symbol,payload.pricePt);
    if(ctx)mix?.start(ctx.currentTime);
    lastTime=0;
    assist.setAttribute('aria-label','次の宝・K・秘技までスキップ');
    const ticket=++serial;
    refresh();
    commands.push({cmd:'play',ticket,...payload,...plan});
    return new Promise((resolve,reject)=>{pending={resolve,reject,ticket,plan,payload,shown:false}});
  }
  auto.onclick=()=>{if(pending?.shown)commands.push({cmd:'confirm',ticket:pending.ticket})};
  const safeArea=()=>{
    const style=getComputedStyle(document.body);
    return ['Top','Right','Bottom','Left'].map(k=>parseFloat(style['padding'+k])||0);
  };
  function resize(){
    commands.push({cmd:'insets',size:[innerWidth,innerHeight],insets:safeArea(),reduced:matchMedia('(prefers-reduced-motion: reduce)').matches});
  }
  addEventListener('resize',resize);
  window.GroveBridge={
    attach(){
      loaded.then(()=>{
        resize();refresh();account.observe(refresh);api._attach(present);
        document.getElementById('loading').hidden=true;
      });
    },
    take(){return commands.length?JSON.stringify(commands.splice(0)):''},
    delta(){
      const running=ctx?.state==='running';
      const t=running?ctx.currentTime*1000:performance.now();
      const dt=(!lastTime||running!==previousClock||document.hidden)?0:Math.max(0,Math.min(100,t-lastTime));
      previousClock=running;lastTime=t;return dt;
    },
    // Never queue past impacts for the next iOS audio unlock.
    // AudioContext seconds, sampled before the Godot state change and at source scheduling.
    beginEvent(kind){event=kind;eventTime=ctx?.currentTime??0},
    cue(key,rate,pan,gain,speed=1,effectiveSpeed=speed){
      if(document.hidden||muted||ctx?.state!=='running'||!mix)return;
      // Also protect the first audible note after a muted or hidden stretch.
      if(key===lastStop)key='stop'+(Number(key.slice(4))===11?10:Number(key.slice(4))+1);
      if(key===lastBamboo)key='bamboo'+((Number(key.slice(6))+1)%3);
      const audioStartTime=mix.play(key,rate,pan,gain,ctx.currentTime,effectiveSpeed);
      if(audioStartTime===undefined)return;
      if(key.startsWith('stop'))lastStop=key;
      if(key.startsWith('bamboo'))lastBamboo=key;
      if(trace.length>=4096)trace.splice(0,512);
      trace.push({event,eventTime,audioStartTime,id:key,speed,effectiveSpeed});
    },
    cancel(){mix?.cancel()},
    action(name,n){
      if(name==='sound'){muted=!muted;mix?.mute(muted);if(!muted)wake();refresh();return}
      if(pending)return;
      if(name==='bet')account.select(n);
      if(name==='reset')account.reset();
      if(name==='buy'){
        wake();
        account.purchase(account.status().bet).then(result=>{
          if(!result)commands.push({cmd:'error',message:'購入が取り消されました。'});
        }).catch(e=>commands.push({cmd:'error',message:e.message})).finally(refresh);
      }
      refresh();
    },
    result(ticket){
      if(ticket!==pending?.ticket)return;
      pending.shown=true;
      auto.className='overlay-action';auto.hidden=false;assist.hidden=true;
    },
    finish(ticket,total,fallback){
      if(ticket!==pending?.ticket||!pending.shown)return;
      const p=pending;pending=null;auto.className='';auto.hidden=true;assist.hidden=false;
      assist.setAttribute('aria-label','ボーナス購入');
      p.resolve({ok:true,...p.payload,winPt:total,fallback:fallback||p.plan.fallback,presentationFingerprint:p.plan.presentationFingerprint});
      refresh();
    },
    mark(kind,spin,phase,pt,cell=-1){
      if(kind==='skill'||kind==='close'||kind==='finish')mix?.special(kind==='skill');
      document.dispatchEvent(new CustomEvent('grove-event',{detail:{kind,spin,phase,pt,cell}}));
    }
  };
})();
