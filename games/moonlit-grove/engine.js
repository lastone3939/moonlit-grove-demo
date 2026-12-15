/* 竹取物語. All board indices are column * ROWS + row. */
(function (root) {
  'use strict';
  const config = {
    UPGRADE_STEPS:1, COLS:5, ROWS:6, STEP:500, MAX_BET:500000, START:1000000,
    BETS:[500,1000,5000,10000,50000,100000,500000],
    COINS:[1,2,5,10,20,25,50,100,250,500,1000,2500,5000],
    GRADES:['銅','銀','金','赤','プラチナ'], FLOORS:[1,2,5,10,20],
    MULTIPLIERS:[2,3,5,10,20],
    STAGES:[[150,'BIG WIN','big'],[300,'MEGA WIN','mega'],[600,'SUPER WIN','super'],[1200,'月の都','moon']],
    // Reveal/charge times are wall ms. Other step lengths are v8 score units,
    // scaled together by sequence.gd (30/41). Only ordinary rolls accelerate.
    STOP_MS:600, ABSORB_MS:240, HIT_MS:210, AIM_MS:340, SKILL_MS:1100,
    WAVE_MS:2600, SHORT_MS:500, NICE_MS:680,
    COUNT_MS:[2000,2240,2480,2760], REST_MS:200
  };
  const size = config.COLS * config.ROWS;
  // Clockwise from north, clipped in two dimensions before flattening.
  const around=Array.from({length:size},(_,at)=>{
    const x=Math.floor(at/config.ROWS), y=at%config.ROWS;
    const ring=[];
    for(const [dx,dy] of [[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]]){
      if(x+dx>=0 && x+dx<config.COLS && y+dy>=0 && y+dy<config.ROWS)
        ring.push((x+dx)*config.ROWS+y+dy);
    }
    return Object.freeze(ring);
  });
  const neighbors=at=>around[at];
  function seeded(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let n = Math.imul(state ^ (state >>> 15), 1 | state);
      n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
      return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
  }
  function maxBet(balance) {
    return Number.isSafeInteger(balance) && balance>0 ?
      Math.min(config.MAX_BET, balance - balance%config.STEP) : 0;
  }
  function canBuy(balance, bet) {
    return Number.isSafeInteger(bet) && bet>0 && bet%config.STEP===0 && bet<=maxBet(balance);
  }
  const pays = s => !s.used && (s.kind==='coin' || s.kind==='collect');
  // The ledger, including locked vessels, is denominated in whole PT.
  const sum = board => board.reduce((n,s)=>n+(pays(s)?s.value:0),0);
  const denomination = (n,pricePt) => Math.ceil(n*pricePt/100);
  function grade(value,pricePt) {
    for(let g=4;g>0;g--) if (value*100>=config.FLOORS[g]*pricePt) return g;
    return 0;
  }
  // Called only for the face that has just stopped. The next beat stays fixed.
  function chargeMs({kind,value},pricePt) {
    if (kind==='coin') return [0,0,0,337,446][grade(value,pricePt)];
    if (kind==='collect') return 483;
    if ((kind==='multi' || kind==='snipe') && value>=5) return value>=10?468:388;
    return 0;
  }
  function promote(value,pricePt) {
    const g=grade(value,pricePt);
    if (g===4) return value;
    return denomination(config.FLOORS[g+1],pricePt);
  }
  function valid(s) {
    if (!s || s.used || !Number.isSafeInteger(s.value)) return false;
    if (s.kind==='coin') return s.value>0;
    if (s.kind==='collect') return s.value>=0;
    if (s.kind==='leaf') return s.value===0 && [0,1,2].includes(s.variant);
    if (s.kind==='dragon') return s.value===1;
    if (s.kind==='shell') return s.value>0;
    switch(s.kind) {
      case 'multi': return config.MULTIPLIERS.includes(s.value);
      case 'upgrade': return s.value===1;
      case 'pay': return s.value>0;
      case 'snipe': return s.value>=2 && s.value<=5 && Array.isArray(s.targets) &&
        s.targets.length>=2 && s.targets.length<=4 && new Set(s.targets).size===s.targets.length;
      default: return false;
    }
  }
  function resolveRound(open, fixed=[], pricePt=100, level=0) {
    if (open.length!==size || !Array.from(open).every(valid)) throw RangeError('盤面に不正な絵柄があります');
    if (new Set(fixed).size!==fixed.length || fixed.some(i=>!Number.isInteger(i) || open[i]?.kind!=='collect'))
      throw RangeError('固定できるのは月の器だけです');
    if (!Number.isInteger(level) || level<0 || level>4 || !Number.isSafeInteger(pricePt) || pricePt<1 ||
        open.some(s=>s.kind==='coin' && grade(s.value,pricePt)<level)) throw RangeError('昇格帯が不正です');
    const steps=[], reveals=[], locked=[];
    const startLevel=level;
    // The floor changes on the reveal, independently of the later all-coin skill.
    // Never mutate the input or raise a face that stopped before the seal.
    open=open.slice();
    let floor=startLevel;
    for (const [at,face] of open.entries()) {
      if (face.kind==='upgrade') floor=Math.min(4,floor+config.UPGRADE_STEPS);
      if (face.kind==='coin' && grade(face.value,pricePt)<floor)
        open[at]={...face,value:denomination(config.FLOORS[floor],pricePt)};
      const symbol=open[at];
      if (symbol.kind==='collect') locked.push(at);
      if (fixed.includes(at)) continue;
      reveals.push({at,symbol,level:floor,ms:config.STOP_MS});
    }
    const board=open.slice();
    let moonlit=false;
    for (let at=0;at<size;at++) {
      const {kind,value,targets}=board[at];
      if (kind==='coin' || kind==='leaf' || fixed.includes(at)) continue;
      const step={at,kind,value};
      if (kind==='dragon' || kind==='shell') {
        // The row uses the current values but only the original coin positions.
        // The shell counts printed seals, including itself and locked vessels.
        const sources=[];
        for (const [i,s] of open.entries()) {
          if (kind==='dragon') {
            if (s.kind==='coin' && i%config.ROWS===at%config.ROWS && !board[i].used) sources.push(i);
          } else if (s.kind!=='leaf' && s.kind!=='coin') sources.push(i);
        }
        if (kind==='dragon' && sources.length<2) throw RangeError('写すコインが足りません');
        step.sources=kind==='dragon'?[sources[0],sources.at(-1)]:sources;
        const prize=kind==='dragon'?step.sources.reduce((n,i)=>n+board[i].value,0):sources.length*value;
        board[at]={kind:'coin',value:prize};
        step.changes=[{at,symbol:board[at]}];
      } else if (kind==='collect') {
        step.moves=[];
        let count=value;
        for (const [from,s] of board.entries()) {
          if (from===at || !pays(s) || !s.value) continue;
          count+=s.value;
          if (s.kind==='coin') board[from]={...s,used:true};
          step.moves.push({from,symbol:s,count,ms:config.ABSORB_MS});
        }
        board[at]={kind,value:count};
        for (const move of step.moves) move.ms=Math.min(move.ms,Math.floor(config.WAVE_MS/step.moves.length));
      } else {
        if (kind==='snipe' && targets.some(i=>!Number.isInteger(i) || board[i]?.kind!=='coin' || board[i].used))
          throw RangeError('星のしるべが不正です');
        if (kind==='upgrade') level=Math.min(4,level+config.UPGRADE_STEPS);
        step.level=level;
        step.changes=[];
        for (const i of kind==='multi'?neighbors(at):board.keys()) {
          const s=board[i];
          if (kind==='multi' && !s.value) continue;
          if (!pays(s) || (s.kind!=='coin' && kind!=='multi') || (kind==='snipe' && !targets.includes(i))) continue;
          // A new seal has already raised its remaining faces at their stops.
          // The replay highlights them without charging the promotion twice.
          const floorOnly=kind==='upgrade' && board[at].floorOnly;
          if (floorOnly && i<at) continue;
          const next=floorOnly?s.value:kind==='upgrade'?promote(s.value,pricePt):kind==='pay'?s.value+value:s.value*value;
          board[i]={...s,value:next};
          step.changes.push({at:i,symbol:board[i]});
        }
        if (kind==='pay') moonlit=true;
        if (kind==='snipe' && moonlit) {
          const last=step.changes.at(-1).at;
          board[last]={...board[last],value:board[last].value*2};
          step.echo={at:last,symbol:board[last]};
        }
        // Keep an activated seal visible, without including it in the payout.
        board[at]={...board[at],used:true};
      }
      steps.push(step);
    }
    const end=locked.length===size?'full':locked.length>fixed.length?'respin':'finish';
    return {open,fixed,reveals,steps,board,locked,total:sum(board),end,startLevel,level};
  }
  const game={config,size,neighbors,seeded,resolveRound,canBuy,maxBet,sum,grade,chargeMs,promote,denomination};
  if (typeof module!=='undefined' && module.exports) module.exports=game;
  else root.Grove=game;
})(globalThis);
