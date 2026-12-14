/* PT is conserved by construction. The engine independently settles every board. */
(function(root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const G = node ? require('./engine.js') : root.Grove;
  const {COINS, MULTIPLIERS} = G.config;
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
      if (rng()<(rich ? .55:.43)) {
        const pool=ratio>=10?MULTIPLIERS:ratio>=3?[2,2,3,5,10]:[2,2,2,3,5];
        list.push({kind:'multi',value:pick(pool,rng)});
      }
      if (rng()<(rich ? .65:.52)) list.push({kind:'snipe',value:pick([2,3,4,5],rng)});
      if (rng()<(rich ? .48:.31)) list.push({kind:'pay',value:pick(rich?[1,2,5]:[1],rng)});
      shuffle(list,rng);
      // Promotion acts on standard faces before any PT additions or multipliers.
      if (level<4 && rng()<(rich ? .42:.22)) list.unshift({kind:'upgrade',value:1});
      if (!respin && !list.length && attempt<9) list.push({kind:'snipe',value:2});
    }
    if (respin) list.push({kind:'collect',value:0});
    return list;
  }

  function makeRound(input,rng,prior,remaining,attempt) {
    const {pricePt,winPt}=input, fixed=prior?.locked||[], level=prior?.level||0;
    const denom=n=>G.denomination(n,pricePt);
    const special=roles(rng,winPt/pricePt,remaining,level,attempt);
    const up=special.some(s=>s.kind==='upgrade');
    const limit=ceiling(winPt,remaining,fixed.length,denom(FLOORS[level+Number(up)]));
    const faces=[...new Set(COINS.filter(n=>n>=FLOORS[level]).map(denom))];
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
      if (s.kind==='multi') for (const at of pool) weights[at]*=s.value;
      if (s.kind==='pay') { s.value=denom(s.value); moonlit=true; }
      open[slots[i]]=s;
    }
    const baseline=G.resolveRound(open,fixed,pricePt,level);
    let rest=limit-baseline.total;
    if (rest<0) return null;
    if (remaining) rest=Math.floor(rest*(.12+.38*rng()));
    const output=up?v=>G.promote(v,pricePt):v=>v;
    // Each additional face has a known final cost. K transfers new coins once.
    // Take random affordable steps up the ladder until the remainder is small.
    const live=pool.slice(), indices=Array(G.size).fill(0);
    while (rest && live.length) {
      const pos=!remaining && attempt===12?0:Math.floor(rng()*live.length), at=live[pos];
      const next=faces[++indices[at]];
      if (next===undefined) { live.splice(pos,1); continue; }
      const delta=(output(next)-output(open[at].value))*weights[at];
      if (delta>rest) { live.splice(pos,1); continue; }
      if (delta>0) { open[at]=coin(next); rest-=delta; }
    }
    if (!remaining && rest) {
      // Never round an award. Prefer a different layout to a nonstandard face.
      if (up || (pricePt%100===0 && winPt%(pricePt/100)===0 && winPt<=5000*pricePt/100)) return null;
      const at=pool.find(i=>weights[i]===1);
      if (at===undefined) return null;
      open[at]=coin(open[at].value+rest);
    }
    const round=G.resolveRound(open,fixed,pricePt,level);
    return round.total<=limit && (remaining || round.total===winPt) ? round : null;
  }

  function smallBoard({winPt,pricePt},rng) {
    // At zero no positive-valued face can exist. A seal-only spin has no
    // eligible targets. Leave the seals in place and never display a zero coin.
    if (!winPt) return G.resolveRound(shuffle(Array.from({length:G.size},(_,i)=>i%2?
      {kind:'upgrade',value:1}:{kind:'multi',value:pick(MULTIPLIERS,rng)}),rng),[],pricePt);
    const scale=winPt<G.size?100:1;
    const unit=G.denomination(1,pricePt)*scale;
    let rest=winPt*scale-G.size;
    const amounts=Array(G.size).fill(1);
    // A low payout can be less than 30 base units. Retain as many ordinary
    // faces as possible, then distribute the remaining PT in exact hundredths.
    for (let i=0;i<G.size && rest>=unit-1;i++) {
      amounts[i]=unit;
      rest-=unit-1;
    }
    const tail=amounts.findIndex(n=>n<unit);
    if (rest) {
      const start=Math.max(0,tail);
      const shares=allocateExact(rest,amounts.slice(start).map(()=>1+Math.floor(rng()*4)));
      shares.forEach((n,i)=>{amounts[start+i]+=n;});
    }
    return G.resolveRound(shuffle(amounts.map(n=>coin(n/scale)),rng),[],pricePt);
  }
  function build(input,rng) {
    const {pricePt,winPt}=input, ratio=winPt/pricePt;
    const wanted=ratio>=8?(rng()<.8?3:2):ratio>=5?2+Number(rng()<.5):ratio>=1.5?1+Number(rng()<.45):
      ratio>=.6 && rng()<.42?1:0;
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
  function plan({resultId,winPt,pricePt}) {
    if (typeof resultId!=='string' || !resultId.trim() || [...resultId].length>128 ||
        !Number.isSafeInteger(winPt) || winPt<0 || winPt>1e12 ||
        !Number.isSafeInteger(pricePt) || pricePt<1 || pricePt>1e12) {
      throw RangeError('確定結果を確認してください。');
    }
    // Keep the v5 board seed stable for replays. Only the presentation has changed.
    const seed = hash(JSON.stringify(['grove-v5',resultId,winPt,pricePt]));
    const rng = G.seeded(seed);
    const rounds=build({winPt,pricePt},rng);
    const total=rounds.at(-1).total;
    if (total!==winPt) throw Error('盤面の合計が確定PTと一致しません。');
    const digest=hash(JSON.stringify([seed,rounds.map(r=>r.open)]));
    return {rounds,total,fallback:false,presentationFingerprint:'grove-v6-'+digest.toString(16).padStart(8,'0')};
  }
  const planner = {plan,allocateExact,simple:input=>smallBoard(input,G.seeded(hash(input.resultId)))};
  if (node) module.exports=planner;
  else root.GrovePlanner=planner;
})(globalThis);
