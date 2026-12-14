/* The only owner of host access and standalone demo funds. */
(function(root) {
  'use strict';
  const node=typeof module==='object' && module.exports;
  const G=node?require('./engine.js'):root.Grove;
  const {BETS,STEP,START}=G.config;
  const game='taketori';
  // [minimum %, maximum %, step %, probability in ten-thousandths]
  const bands=[
    [0,0,1,100], [20,60,4,5415], [65,95,5,1900], [100,150,5,1470],
    [160,300,10,755], [350,650,25,260], [700,1100,50,80], [1200,2000,100,20]
  ];
  function drawDemoWinPt(pricePt,random=Math.random) {
    let roll=random()*10000;
    for (const [lo,hi,step,weight] of bands) {
      roll-=weight;
      if (roll<0) {
        const pct=lo+step*Math.floor(random()*((hi-lo)/step+1));
        return Math.round(pricePt*pct/100);
      }
    }
    throw RangeError('抽選範囲外です。');
  }
  function portalFor(win) {
    try {
      const p=win.parent;
      if (p && p!==win && typeof p.__torenetGetBalance==='function' &&
          typeof p.__torenetGetCurrentBet==='function' && typeof p.__torenetSetCurrentBet==='function') return p;
    } catch { /* Cross-origin parents cannot supply the same-origin portal API. */ }
    return null;
  }
  function createAPI(win,random=Math.random) {
    const portal=portalFor(win);
    let funds=START, selected=BETS[0], purchasing=false, serial=0;
    function status() {
      const balance=portal?portal.__torenetGetBalance():funds;
      const requested=portal?portal.__torenetGetCurrentBet():selected;
      const rounded=Number.isSafeInteger(requested)?requested-requested%STEP:STEP;
      const bet=Math.min(G.maxBet(balance),Math.max(STEP,rounded))||null;
      return {balance,bet,local:!portal};
    }
    function select(n) {
      if (purchasing || !G.canBuy(status().balance,n)) return false;
      if (portal) {
        portal.__torenetSetCurrentBet(n);
        return portal.__torenetGetCurrentBet()===n;
      }
      selected=n;
      return true;
    }
    function reset() {
      if (portal || purchasing) return false;
      funds=START;
      selected=BETS[0];
      return true;
    }
    async function purchase(pricePt) {
      const state=status();
      if (purchasing || pricePt!==state.bet || !G.canBuy(state.balance,pricePt)) {
        throw Error('購入額と保有ポイントをご確認ください。');
      }
      purchasing=true;
      try {
        const resultId=win.crypto?.randomUUID?.() || 'taketori-'+Date.now()+'-'+(++serial)+'-'+Math.random();
        let winPt;
        if (portal) {
          if (portal.__torenetGetCurrentBet()!==pricePt) portal.__torenetSetCurrentBet(pricePt);
          if (portal.__torenetGetCurrentBet()!==pricePt) throw Error('購入額を同期できません。');
          // The portal wrapper replaces both fields and settles the balance itself.
          if (win.__torenetPortalProxied) winPt=0;
          else if (typeof portal.__torenetDrawDemoWinPt==='function') winPt=portal.__torenetDrawDemoWinPt(game,pricePt);
          else throw Error('ポータルの準備中です。');
        } else {
          winPt=drawDemoWinPt(pricePt,random);
          funds-=pricePt;
        }
        try {
          // Look up the current object on every purchase, including after ready.
          const result=await win.GamePresentation.play({game,resultId,winPt,pricePt});
          if (!portal) funds+=result.winPt;
          return result;
        } catch (error) {
          if (!portal) funds+=pricePt;
          throw error;
        }
      } finally { purchasing=false; }
    }
    function observe(refresh) {
      if (!portal) return;
      win.__tartarusSyncBet=win.__taketoriSyncBet=win.__moonlitSyncBet=()=>refresh(status());
      // Existing portals notify only their older games. Never write to a pooled
      // iframe's parent from a poll or it could change another game's bet.
      let last='';
      win.setInterval(()=>{
        const snapshot=status();
        const key=snapshot.balance+'|'+snapshot.bet;
        if (key!==last) { last=key; refresh(snapshot); }
      },400);
    }
    return {status,select,purchase,reset,observe};
  }
  if (node) module.exports={bands,drawDemoWinPt,createAPI};
  else root.GroveAPI=createAPI(root);
})(globalThis);
