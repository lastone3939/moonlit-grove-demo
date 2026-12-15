/* PT is conserved by construction. The engine independently settles every board. */
(function(root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const G = node ? require('../engine.js') : root.Grove;
  const {MULTIPLIERS} = G.config;
  // Integer thousandths of price, rounded up to whole PT before entering the board.
  const LADDER=[1,2,3,4,6,8,10,14,20,30,50,100,200,250,500,1000,2500,5000,10000,25000,50000];
  function hash(text) {
    let h = 2166136261;
    for (let i=0; i<text.length; i++) h = Math.imul(h ^ text.charCodeAt(i),16777619);
    return h >>> 0;
  }

  // Hamilton distribution with integer products, including amounts near 10^12.
  function allocateExact(total, weights) {
    if (!Number.isSafeInteger(total) || total < 0 ||
        weights.some(w=>!Number.isSafeInteger(w) || w < 0)) throw RangeError('整数の配分値が必要です。');
    if (total===0) return weights.map(()=>0);
    const sum = weights.reduce((a,b)=>a+BigInt(b),0n);
    if (!sum) throw RangeError('配分先がありません。');
    const products = weights.map(w=>BigInt(w)*BigInt(total));
    const out = products.map(p=>Number(p/sum));
    const order = products.map((_,i)=>i).sort((a,b)=>Number(products[b]%sum-products[a]%sum) || a-b);
    const extra = total-out.reduce((a,b)=>a+b,0);
    for (let i=0; i<extra; i++) out[order[i]]++;
    return out;
  }
  function shuffle(a, rng) {
    for (let i=a.length-1; i>0; i--) {
      const j = Math.floor(rng()*(i+1));
      [a[i],a[j]] = [a[j],a[i]];
    }
    return a;
  }
  const coin=value=>({kind:'coin',value});
  const {FLOORS}=G.config;
  const pick=(list,rng)=>list[Math.floor(rng()*list.length)];

  // Reserve one full board per remaining spin, including every copy of a locked K.
  function ceiling(winPt, remaining, locked, floor) {
    if (!remaining) return winPt;
    let budget=winPt-(G.size-locked-remaining)*floor;
    for (let k=remaining;k>1;k--)
      budget=Math.floor((budget-(G.size-locked-k)*floor)/2);
    return budget;
  }
  function roles(rng, ratio, respin, level, attempt) {
    const list=[];
    if (attempt<12) {
      const rich=ratio>=2;
      if (rng()<(rich ? .99:.95)) {
        const pool=ratio>=10?MULTIPLIERS:ratio>=3?[2,2,3,5,10]:[2,2,2,3,5];
        list.push({kind:'multi',value:pick(pool,rng)});
        if (rng()<(rich ? .74:.51)) list.push({kind:'multi',value:pick([2,2,3,5],rng)});
      }
      if (rng()<(rich ? .94:.85)) list.push({kind:'snipe',value:pick([2,3,4,5],rng)});
      if (rng()<(rich ? .67:.52)) list.push({kind:'pay',value:pick(rich?[10,20,30]:[4,6,10],rng)});
      shuffle(list,rng);
      // Promotion acts on standard faces before any PT additions or multipliers.
      if (level<4 && rng()<(rich ? .57:.32)) list.unshift({kind:'upgrade',value:1,floorOnly:true});
      // Both transformations come after the modifiers and before collection.
      if (rng()<(rich ? .38:.28)) list.push({kind:'dragon',value:1});
      if (rng()<(rich ? .42:.32)) list.push({kind:'shell',value:pick(rich?[10,20,30]:[5,8,10],rng)});
      if (!respin && !list.length && attempt<8 && rng()<.55) list.push({kind:'snipe',value:2});
    }
    if (respin) list.push({kind:'collect',value:0});
    return list;
  }

  function makeRound(input,rng,prior,remaining,attempt) {
    const {pricePt,winPt}=input, fixed=prior?.locked||[], level=prior?.level||0;
    const denom=n=>G.denomination(n,pricePt);
    const special=roles(rng,winPt/pricePt,remaining,level,attempt);
    const up=special.some(s=>s.kind==='upgrade');
    const limit=ceiling(winPt,remaining,fixed.length,level || up ? denom(FLOORS[Math.min(4,level+(up?G.config.UPGRADE_STEPS:0))]) : Math.ceil(pricePt/1000));
    const faces=[...new Set(LADDER.filter(n=>!level||n>=10*FLOORS[level]).map(n=>Math.ceil(n*pricePt/1000)))];
    const pool=shuffle(Array.from({length:G.size},(_,i)=>i).filter(i=>!fixed.includes(i)),rng);
    const slots=pool.splice(0,special.length).sort((a,b)=>a-b);
    const open=Array.from({length:G.size},(_,i)=>fixed.includes(i)?prior.board[i]:coin(faces[0]));
    const weights=Array(G.size).fill(1);
    let moonlit=false;
    for (const [i,s] of special.entries()) {
      if (s.kind==='snipe') {
        s.targets=pool.slice(0,2+Math.floor(rng()*3));
        for (const at of s.targets) weights[at]*=s.value;
        if (moonlit) weights[Math.max(...s.targets)]*=2;
      }
      if (s.kind==='multi') {
        // K's carried stake and its copy are already in the baseline. Each
        // adjacent fresh coin contributes once, even when later absorbed.
        for (const at of G.neighbors(slots[i])) if (pool.includes(at)) weights[at]*=s.value;
      }
      if (s.kind==='pay' || s.kind==='shell') s.value=Math.ceil(s.value*pricePt/1000);
      if (s.kind==='pay') moonlit=true;
      if (s.kind==='dragon' && pool.filter(at=>at%6===slots[i]%6).length<2) return null;
      open[slots[i]]=s;
    }
    const baseline=G.resolveRound(open,fixed,pricePt,level);
    if (baseline.steps.some(s=>s.kind==='multi' && !s.changes.length)) return null;
    const mirror=baseline.steps.find(s=>s.kind==='dragon');
    if (mirror) for (const at of mirror.sources) weights[at]*=2;
    let rest=limit-baseline.total;
    if (rest<0) return null;
    if (remaining) rest=Math.floor(rest*(.08+.27*rng()));
    
    // Each additional face has a known final cost. K transfers new coins once.
    // Take random affordable steps up the ladder until the remainder is small.
    // Keep the first two columns modest. Reserve late, unweighted cells
    // for exact change and large awards, even on a concentrated board.
    const live=pool.filter(at=>at>=12 || weights[at]>1), indices=Array(G.size).fill(0);
    // The minimum after an upgrade was already charged in baseline.total.
    // Start each ladder at the actual face so there is no double charge.
    for (const at of pool) {
      open[at]=baseline.open[at];
      indices[at]=faces.indexOf(open[at].value);
    }
    // Alternate between evenly distributed, concentrated and amplified awards.
    for (const at of pool) {
      if (at>=12 || level || open[at].value!==faces[0]) continue;
      const top=at<6?1:3;
      const target=faces[Math.floor(rng()**1.5*top)] || faces[0];
      const delta=(target-open[at].value)*weights[at];
      if(delta>0 && delta<=rest){open[at]=coin(target);rest-=delta;}
    }
    const shape=rng();
    if (shape<.95) live.sort((a,b)=>weights[b]-weights[a]);
    const concentrate=shape<.69 ? .96 : shape<.95 ? .7 : .25;
    while (rest && live.length) {
      const pos=(!remaining && attempt===12) || rng()<concentrate ? 0 : Math.floor(rng()*live.length);
      const at=live[pos];
      const next=faces[++indices[at]];
      if (next===undefined) { live.splice(pos,1); continue; }
      const delta=(next-open[at].value)*weights[at];
      if (delta>rest) { live.splice(pos,1); continue; }
      if (delta>0) { open[at]=coin(next); rest-=delta; }
    }
    if (!remaining && rest) {
      // Never round an award. Prefer a different layout to a nonstandard face.
      const at=pool.find(i=>i>=12 && weights[i]===1);
      if (at===undefined) return null;
      open[at]=coin(open[at].value+rest);
    }
    const round=G.resolveRound(open,fixed,pricePt,level);
    return round.total<=limit && (remaining || round.total===winPt) ? round : null;
  }

  function smallBoard({winPt,pricePt},rng) {
    // Use decorative non-paying leaves for unfilled positions. Vary their
    // artwork even at zero. Keep at least one leaf near the 30 PT boundary.
    if (winPt<64) {
      const n=winPt?Math.min(winPt,18+Math.floor(rng()*11)):0;
      const parts=allocateExact(winPt-n,Array.from({length:n},()=>1+Math.floor(rng()*8)));
      const open=Array.from({length:G.size},(_,i)=>i<n?coin(1+parts[i]):
        {kind:'leaf',value:0,variant:Math.floor(rng()*3)});
      return G.resolveRound(shuffle(open,rng),[],pricePt);
    }
    // For low awards, vary the copper pieces in PT. Reserve the
    // exact cost of a local fan before distributing the unmultiplied change.
    const amounts=Array(G.size).fill(1);
    const slots=shuffle(amounts.map((_,i)=>i),rng);
    let rest=winPt-G.size;
    const origin=slots[0], ring=G.neighbors(origin);
    const factor=pick([2,2,3,5],rng);
    const cost=(factor-1)*ring.length-1;
    const fan=rest>=cost && rng()<.76;
    if (fan) {
      rest-=cost;
      for (const at of ring) {
        const add=Math.floor(rng()*rest/(factor*ring.length));
        amounts[at]+=add;
        rest-=add*factor;
      }
    }
    const free=fan?slots.filter(i=>i!==origin && !ring.includes(i)):slots;
    const shares=allocateExact(rest,free.map(()=>1+Math.floor(rng()**2*12)));
    free.forEach((at,i)=>{amounts[at]+=shares[i];});
    const open=amounts.map(coin);
    if (fan) open[origin]={kind:'multi',value:factor};
    return G.resolveRound(open,[],pricePt);
  }
  function build(input,rng) {
    const {pricePt,winPt}=input, ratio=winPt/pricePt;
    // Near the 30-coin minimum, the regular ladder would force identical boards.
    if (winPt<64 || ratio<.025)
      return [smallBoard(input,rng)];
    const chains=ratio>=8?[1,2,2,3,3,3]:ratio>=5?[0,1,2,2,3,3]:
      ratio>=2.25?[0,1,1,2,2,3]:ratio>=1.16?[0,1,1,1,2,2]:
      ratio>=.59?[0,0,1,1,1,2]:ratio>=.31?[0,0,1,1,1]:ratio>=.18?[0,0,1]:[0];
    const wanted=pick(chains,rng);
    // If a high floor or a multiplier leaves an indivisible remainder, keep the
    // respins by retrying with just K on the collecting rounds.
    function series(count,reserveChain=false) {
      const rounds=[];
      for (let remaining=count;remaining>=0;remaining--) {
        let round;
        const first=reserveChain && remaining?12:0;
        for (let attempt=first;attempt<=12 && !round;attempt++)
          round=makeRound(input,rng,rounds.at(-1),remaining,attempt);
        if (!round) return null;
        rounds.push(round);
      }
      return rounds;
    }
    for (let count=wanted;count>=0;count--) {
      const rounds=series(count) || (count>=2 && series(count,true));
      if (rounds) return rounds;
    }
    // A 30-coin layout with no effects always fits a normal integer-unit
    // result. Extra host PT and awards below 30 units use the small-board path.
    return [smallBoard(input,rng)];
  }
  // Only the offline test harness can supply a generator. Host payloads never select it.
  function generate({resultId,winPt,pricePt},rng) {
    if (typeof resultId!=='string' || !resultId.trim() || [...resultId].length>128 ||
        !Number.isSafeInteger(winPt) || winPt<0 || winPt>1e12 ||
        !Number.isSafeInteger(pricePt) || pricePt<1 || pricePt>1e12) {
      throw RangeError('確定結果を確認してください。');
    }
    if (!Number.isInteger(G.config.UPGRADE_STEPS) || G.config.UPGRADE_STEPS<1 || G.config.UPGRADE_STEPS>4)
      throw RangeError('昇格段数は1〜4です。');
    const rounds=build({winPt,pricePt},rng);
    const total=rounds.at(-1).total;
    if (total!==winPt) throw Error('盤面の合計が確定PTと一致しません。');
    return {rounds,total,fallback:false,presentationFingerprint:fingerprint(rounds)};
  }
  function fingerprint(rounds){
    const board=JSON.stringify(rounds.map(r=>r.open));
    const hex=n=>n.toString(16).padStart(8,'0');
    return 'taketori-v8-'+hex(hash(board))+hex(hash('v8/'+board));
  }
  function fresh(){
    const words=root.crypto.getRandomValues(new Uint32Array(4));
    const streams=Array.from(words,G.seeded);
    let i=0;
    return ()=>streams[i++&3]();
  }
  let last='';
  function plan(input){
    let p=generate(input,fresh());
    for(let retry=0;retry<4 && p.presentationFingerprint===last;retry++)p=generate(input,fresh());
    last=p.presentationFingerprint;
    return p;
  }
  function simple(input){
    let rng;
    try { rng=fresh(); } catch { rng=Math.random; }
    return smallBoard(input,rng);
  }
  const planner={plan,allocateExact,simple,fingerprint};
  if (node) module.exports={...planner,fixture:(input,seed)=>generate(input,G.seeded(seed))};
  else root.GrovePlanner=planner;
})(globalThis);
