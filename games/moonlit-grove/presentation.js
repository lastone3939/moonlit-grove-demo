/* 竹取物語 | GamePresentation v1.1. Only confirmed results cross this boundary. */
(() => {
  'use strict';
  const fault = (code,message)=>Object.assign(new Error(message),{code});
  let state='loading', runner, pending, failure, resolveReady, rejectReady;
  const ready=new Promise((resolve,reject)=>{ resolveReady=resolve; rejectReady=reject; });
  ready.catch(()=>{});

  function validate(input) {
    const {resultId,game,winPt,pricePt}=input||{};
    if (!input || typeof input!=='object' || Array.isArray(input) ||
        typeof resultId!=='string' || !resultId.trim() || [...resultId].length>128 ||
        !['taketori','moonlit_grove'].includes(game) || !Number.isSafeInteger(winPt) || winPt<0 || winPt>1e12 ||
        !Number.isSafeInteger(pricePt) || pricePt<1 || pricePt>1e12) {
      throw fault('INVALID_INPUT','確定結果の入力が不正です。');
    }
    return Object.freeze({resultId,game,winPt,pricePt});
  }
  function fail(code,message) {
    if (state==='closed') return;
    failure=fault(code,message);
    if (state==='loading') rejectReady(failure);
    state=code==='CLOSED'?'closed':'failed';
    runner=null;
    pending?.reject(failure);
    pending=null;
  }
  function play(input) {
    return new Promise((resolve,reject)=>{
      const payload=validate(input);
      if (failure) throw failure;
      if (state!=='ready') throw fault('NOT_READY','ready の完了をお待ちください。');
      if (pending) throw fault('BUSY','演出中です。');
      const current=pending={reject};
      let response;
      try { response=runner(payload); }
      catch (error) { fail('BRIDGE_ERROR',error?.message||'演出を開始できません。'); return; }
      Promise.resolve(response).then(result=>{
        if (pending!==current) return;
        if (result?.ok!==true || result.resultId!==payload.resultId || result.game!==payload.game ||
            result.winPt!==payload.winPt || typeof result.fallback!=='boolean' ||
            typeof result.presentationFingerprint!=='string' || !result.presentationFingerprint.trim()) {
          fail('PROTOCOL_ERROR','演出の完了値が一致しません。');
          return;
        }
        const {resultId,game,winPt,presentationFingerprint,fallback}=result;
        const detail=Object.freeze({ok:true,resultId,game,winPt,presentationFingerprint,fallback});
        pending=null;
        resolve(detail);
        document.dispatchEvent(new CustomEvent('presentation-completed',{detail}));
      },error=>{
        if (pending!==current) return;
        pending=null;
        reject(typeof error?.code==='string'?error:fault('PROTOCOL_ERROR',error?.message||'再生に失敗しました。'));
      });
    });
  }
  const api=Object.freeze({
    version:'1.1.0',ready,get state(){return state;},play,
    _attach(fn) {
      if (state!=='loading' || typeof fn!=='function') return;
      runner=fn;
      state='ready';
      resolveReady();
    },
    _fail(message){ fail('STARTUP_ERROR',String(message||'初期化に失敗しました。')); },
    _detach(){ fail('CLOSED','演出を終了しました。'); }
  });
  window.GamePresentation=api;
  // A standalone portal may wrap play() after ready. Keep legacy callers on that wrapper.
  for (const key of ['TaketoriPresentation','JewelCatchPresentation','MoonlitGrovePresentation']) {
    Object.defineProperty(window,key,{configurable:true,get:()=>window.GamePresentation});
  }
  window.addEventListener('pagehide',e=>{ if (!e.persisted) api._detach(); });
})();
