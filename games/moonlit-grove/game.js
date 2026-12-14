/* 月華の竹林 — replay the host's confirmed PT, one cell at a time. */
(() => {
  'use strict';
  const bridge = window.GamePresentation;
  try { start(); }
  catch (error) {
    bridge._fail(error.message);
    document.getElementById('message').textContent = '読み込みに失敗しました。再読み込みしてください。';
  }

  function start() {
    const G = window.Grove, api = window.GroveAPI, audio = window.Music;
    const {BETS, STAGES, MULTIPLIERS} = G.config;
    const $ = id => document.getElementById(id);
    const panel = $('panel'), stage = $('stage'), box = $('celebrate');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const number = n => n.toLocaleString('ja-JP');
    const pt = n => number(n) + ' PT';
    const message = text => { $('message').textContent = text; };
    const names={coin:'コイン',collect:'竹吸い',multi:'紅扇の倍舞',upgrade:'天竹昇り',snipe:'月影の的',pay:'満月の恵み'};
    const history = [];
    let speed = 1, current = null, purchasing = false, skip = false, release, confirm;
    let endNow=false, niceUntil=0;
    const visible=[], nice=$('nice'), promotion=$('promotion');
    const cursor={round:0,step:0,echo:false,opening:true};
    let confirmedBoard;
    let unit = BETS[0]/100;
    const cells = Array.from({length:G.size}, () => {
      const cell = document.createElement('div');
      cell.setAttribute('role','img');
      $('board').append(cell);
      return cell;
    });
    function paint(at, symbol, css = '') {
      visible[at]=symbol;
      const cell = cells[at], {kind,value} = symbol;
      const grade=kind==='coin'?G.grade(value,Math.round(unit*100)):0;
      cell.className='cell '+kind+(symbol.used?' used':'')+(grade===4?' platinum':grade===3?' ruby':'')+' '+css;
      cell.innerHTML=glyph(symbol,unit);
      const label=kind==='multi'||kind==='snipe'?' ×'+value:
        kind==='coin'||kind==='pay'||(kind==='collect'&&value)?' '+pt(value):'';
      cell.setAttribute('aria-label',(kind==='coin'?G.config.GRADES[grade]:'')+names[kind]+label+(symbol.used?' 発動済み':''));
    }
    function amount(id,n) {
      const text = number(n);
      $(id).textContent = text;
      $(id).className = text.length > 12 ? 'long' : text.length > 8 ? 'compact' : '';
    }

    function meter(label,value) {
      $('meterLabel').textContent=label;
      amount('win',value);
    }

    // Only include exposed faces. A coin moving to K is removed before K grows.
    // Check the two changes together and never count the flight as a payout.
    function checkNice(at) {
      if (endNow || (niceUntil && nice.hidden)) return;
      const total=G.sum(visible.filter(Boolean));
      if (total<=current.pricePt) return;
      $('niceTotal').textContent='合計 '+pt(total)+'　購入額突破';
      if(niceUntil)return;
      niceUntil=performance.now()+G.config.NICE_MS;
      nice.className=(skill.hidden?at%6<3:!skill.className.includes('low'))?'low':'';
      nice.style.setProperty('--nice-ms',G.config.NICE_MS+'ms');
      nice.hidden=false;
      audio.effect('nice');
    }
    function hideGrade(){
      promotion.hidden=$('gradeFlash').hidden=true;
    }
    function gradeUp(at,level) {
      const name=G.config.GRADES[level];
      $('gradeName').textContent=name+(level===4?'':'以上');
      promotion.className=at%6<3?'low':'';
      promotion.setAttribute('data-level',level);
      promotion.hidden=false;
      $('gradeFlash').hidden=reduced;
      audio.effect('bloom');
      message('天竹昇り　以降は'+name+'以上');
    }

    const controls=mountBetControls({$,G,api,audio,paint,setUnit:n=>{unit=n;},amount,number,pt,message,
      stateOfPlay:()=>({current,purchasing,confirm})});
    const {refresh}=controls;

    function wait(ms,wall=false) {
      if (endNow || (skip && !wall)) return Promise.resolve();
      return new Promise(resolve => {
        const timer = setTimeout(finish,wall?ms:ms / speed);
        function finish() {
          clearTimeout(timer);
          release = null;
          if (niceUntil && performance.now()>=niceUntil-.01) nice.hidden=true;
          resolve();
        }
        release = finish;
      });
    }
    function skipToResult() {
      if (!current || confirm || endNow) return;
      endNow=skip;
      skip = true;
      $('skipText').textContent='結果へ進む';
      $('skip').setAttribute('aria-label','結果へ進む');
      audio.reel(false);
      audio.silence();
      audio.effect('button');
      release?.();
    }
    $('skip').onclick = $('skipText').onclick = skipToResult;
    $('confirm').onclick = () => {
      if (!confirm) return;
      audio.effect('chip',7);
      audio.effect('button',-5);
      if (panel.open) panel.close();
      const done = confirm;
      confirm = null;
      done();
    };
    document.addEventListener('keydown',e => {
      if (!current || panel.open || e.repeat) return;
      if (e.code === 'Space' && e.target?.tagName === 'BUTTON') return;
      if (e.code !== 'Space' && e.key !== 'Escape') return;
      e.preventDefault();
      if (confirm) $('confirm').onclick();
      else skipToResult();
    });
    $('speed').onclick = () => {
      audio.effect('button');
      speed = speed % 3 + 1;
      $('rate').textContent = speed + '×';
      stage.style.setProperty('--speed',speed);
      $('fireworks').style.setProperty('--speed',speed);
      $('gradeFlash').style.setProperty('--speed',speed);
    };

    function spin(at,level,opening=false) {
      const cell=cells[at];
      visible[at]=undefined;
      cell.className='cell rolling';
      cell.setAttribute('data-floor',level);
      cell.style.setProperty('--column',Math.floor(at/G.config.ROWS));
      cell.setAttribute('aria-label','回転中');
      const rng=G.seeded(7189+at+level*31);
      cell.style.setProperty('--offset','-'+Math.floor(rng()*510)+'ms');
      cell.style.setProperty('--cycle',430+at%5*27+'ms');
      const strip=Array.from({length:3},()=>{
        const n=Math.floor(rng()*17);
        const role=['collect','upgrade','multi','pay','snipe'][n];
        const value={collect:0,upgrade:1,multi:3,pay:Math.ceil(unit),snipe:2}[role];
        return glyph(role?{kind:role,value}:{kind:'coin',value:Math.ceil(unit*Math.max(G.config.FLOORS[level],[1,2,5,10,25,50,100][n%7]))},unit);
      });
      cell.innerHTML='<div class="strip">'+strip.join('')+strip[0]+'</div>'+
        (opening && !reduced?'<i class="husk" aria-hidden="true"></i>':'');
    }
    async function openRound(round,index) {
      if (index) audio.effect('respin');
      message(index?'竹吸いを固定　再び回転！':'全30マス　回転中');
      for (const at of round.fixed) paint(at,round.open[at],'locked');
      for (const {at} of round.reveals) spin(at,round.startLevel,true);
      $('track').style.setProperty('--progress','0%');
      audio.reel(true);
      audio.effect('split',speed);
      try {
        const {STOP_MS}=G.config;
        // Use a monotonic beat grid so painting a rare face never delays the following cell.
        // Re-anchor on speed changes or after returning from a throttled background tab.
        let rate=speed, beat=performance.now()+STOP_MS/rate;
        await wait(STOP_MS);
        let floor=round.startLevel;
        for (const [i,{at,symbol,ms,level}] of round.reveals.entries()) {
          if (skip) return;
          const now=performance.now();
          if (rate!==speed || now-beat>80) beat=now;
          rate=speed;
          const cell=cells[at], grade=G.grade(symbol.value,current.pricePt);
          const charge=G.chargeMs(symbol,current.pricePt);
          const phase=charge || 320;
          paint(at,symbol,'land focus');
          $('track').style.setProperty('--progress',(i+1)/round.reveals.length*100+'%');
          audio.effect('stop',i,symbol.kind==='coin'?1:.72);
          if (symbol.kind!=='coin') audio.effect('bamboo');
          audio.card(symbol.kind,grade);
          if (i===round.reveals.length-1) audio.reel(false);
          const label=(index?'リスピン '+index:'月華リール')+(floor?'　'+G.config.GRADES[floor]+'以上':'');
          const position=label+'　'+(i+1)+' / '+round.reveals.length;
          message(position);
          if (symbol.kind==='coin') meter(G.config.GRADES[grade]+'コイン PT',symbol.value);
          else if (symbol.kind==='pay') meter('満月の恵み PT','+'+number(symbol.value));
          else meter(names[symbol.kind],symbol.kind==='collect'?'K':symbol.kind==='upgrade'?'＋1段':'×'+symbol.value);
          checkNice(at);
          if (level>floor) {
            floor=level;
            gradeUp(at,level);
            for(const later of round.reveals.slice(i+1)) spin(later.at,level);
          }
          if (charge) {
            $('board').className='charged';
            cell.style.setProperty('--charge',charge+'ms');
            cell.style.setProperty('--strike',(ms-charge)+'ms');
            cell.classList.add('charge');
            audio.effect('rise',speed*540/charge,speed===1?.95:.66);
            message(symbol.kind==='coin'?G.config.GRADES[grade]+'　'+pt(symbol.value):names[symbol.kind]+'　'+(symbol.kind==='collect'?'K':'×'+symbol.value));
          } else if (symbol.kind==='coin') audio.land(grade,speed);
          else if (symbol.kind!=='upgrade') audio.effect('chip',0,.62);
          // Both phases are present on every stop, even when there is no accent.
          await wait(Math.max(0,(beat+phase/rate-performance.now())*rate));
          if (skip) return;
          cell.classList.remove('land');
          if (charge) {
            $('board').className='';
            cell.classList.remove('charge');
            cell.classList.add('impact');
            if (symbol.kind==='coin') audio.land(grade,speed);
            else { audio.effect('chip',8);audio.effect('coin',-5); }
          }
          if (rate!==speed) {
            rate=speed;
            beat=performance.now()-phase/rate;
          }
          beat+=ms/rate;
          await wait(Math.max(0,(beat-performance.now())*rate));
          cell.classList.remove('focus');
          cell.classList.remove('impact');
          hideGrade();
        }
      } finally { audio.reel(false); }
      message('全マス停止　'+(round.steps.length?'秘技発動':'獲得額を集計'));
      await wait(480);
    }
    async function absorb(target,move,index) {
      const source=cells[move.from];
      source.classList.add('glow');
      audio.effect('absorb',index);
      let token;
      if (!reduced) {
        const a=source.getBoundingClientRect(), b=cells[target].getBoundingClientRect();
        const base=stage.getBoundingClientRect(), dx=b.left-a.left+b.width*.08, dy=b.top-a.top-b.height*.32;
        token=document.createElement('div');
        token.className='flight';
        token.style.cssText='left:'+(a.left-base.left)+'px;top:'+(a.top-base.top)+'px;width:'+a.width+'px;height:'+a.height+'px';
        token.innerHTML=glyph(move.symbol,unit);
        stage.append(token);
        token.animate?.([
          {transform:'scale(1.12)'},
          {transform:'translate('+(dx*.55-dy*.21)+'px,'+(dy*.55+dx*.21)+'px) rotate(105deg) scale(.8)'},
          {transform:'translate('+dx+'px,'+dy+'px) rotate(320deg) scale(.08)'}
        ],{duration:move.ms/speed,easing:'ease-in',fill:'forwards'});
      }
      await wait(move.ms);
      token?.remove();
      if (skip) return;
      audio.effect('button',index-5,.38);
      if (move.symbol.kind==='coin') paint(move.from,{...move.symbol,used:true},'taken');
      else source.classList.remove('glow');
      meter('竹吸い合計 PT',move.count);
      paint(target,{kind:'collect',value:move.count},'vacuum glow pulse');
      checkNice(target);
    }
    const skill=$('technique');
    async function fanWave({at,value,changes}) {
      const origin=cells[at], burst=document.createElement('div');
      burst.className='fan-wave';
      burst.setAttribute('aria-hidden','true');
      // The light travels along actual grid vectors. Edges and other seals
      // have no ray, and nothing is marked until all reels have stopped.
      const rows=G.config.ROWS;
      for (const hit of changes) {
        const dx=Math.floor(hit.at/rows)-Math.floor(at/rows), dy=hit.at%rows-at%rows;
        const ray=document.createElement('i');
        ray.style.setProperty('--angle',Math.atan2(dy,dx)+'rad');
        ray.style.setProperty('--reach',Math.hypot(dx,dy)*97+'%');
        burst.append(ray);
      }
      if (!reduced) origin.append(burst);
      $('board').className='active multi radiating';
      message('紅扇の倍舞　周囲'+changes.length+'枚に ×'+value);
      audio.effect('rise',speed,.88);
      try {
        await wait(300);
        if (skip) return;
        for (const {at:to} of changes) {
          cells[to].classList.add('linked');
          cells[to].setAttribute('data-factor','×'+value);
        }
        await wait(240);
        let extra=0;
        for (const [i,hit] of changes.entries()) {
          if (skip) return;
          const last=i===changes.length-1;
          const pitch=[0,2,4,7,9,12,14,16][Math.round(i*7/Math.max(1,changes.length-1))];
          const gain=.56+.40*(i+1)/changes.length;
          audio.effect('coin',pitch,gain);
          if (last || i>=3) audio.effect('chip',pitch-7+5,last?.74:.38);
          paint(hit.at,hit.symbol,'linked hit');
          checkNice(hit.at);
          extra+=hit.symbol.value-hit.symbol.value/value;
          meter('紅扇の増加分 PT',extra);
          message('紅扇 ×'+value+'　'+(i+1)+' / '+changes.length+' 枚');
          await wait(last?610:180);
        }
      } finally {
        if (!reduced) burst.remove();
        for (const hit of changes) cells[hit.at].classList.remove('linked');
      }
    }
    async function resolveRound(round) {
      if (!round.total) {
        message('秘技のみ　対象コインなし');
        for (const step of round.steps) {
          if (skip) return;
          paint(step.at,round.board[step.at],'pulse');
          cursor.step++;
          await wait(32);
        }
        return;
      }
      for (const step of round.steps) {
        if (skip) return;
        const {kind,at,value,changes}=step;
        const power={collect:'K　全吸収',multi:'周囲'+changes?.length+'枚 ×'+value,upgrade:'全コイン昇格　'+G.config.GRADES[step.level]+'以上',
          pay:'全コイン ＋'+number(value),snipe:changes?.length+'枚 ×'+value}[kind];
        $('board').className='active '+kind;
        cells[at].classList.add('source');
        skill.className=kind+(at%6<3?' low':'');
        $('skillName').textContent=names[kind];
        $('skillPower').textContent=power;
        skill.hidden=false;
        message(names[kind]+'　'+power);
        if (kind==='pay') meter('満月の恵み PT','+'+number(value));
        else meter(names[kind],kind==='collect'?'K':kind==='upgrade'?'＋1段':'×'+value);
        audio.effect(kind,kind==='multi'?MULTIPLIERS.indexOf(value):0);
        if (kind==='snipe') for (const hit of changes) cells[hit.at].classList.add('target');
        await wait(G.config.SKILL_MS);
        skill.hidden=true;
        if (skip) return;
        if (step.moves) {
          if (value) meter('竹吸い合計 PT',value);
          else if (step.moves.length) meter('吸収中 PT',step.moves[0].symbol.value);
          cells[at].classList.add('vacuum');
          for (const [i,move] of step.moves.entries()) {
            if (skip) return;
            message('竹吸い　'+(i+1)+' / '+step.moves.length+' 枚');
            await absorb(at,move,i);
          }
          if(skip)return;
          paint(at,round.board[at],'locked pulse');
        } else if (kind==='multi') {
          await fanWave(step);
          if (skip) return;
          paint(at,round.board[at]);
        } else {
          for (const [i,change] of changes.entries()) {
            if (skip) return;
            const duration=kind==='snipe'?G.config.AIM_MS:Math.min(G.config.HIT_MS,Math.floor(G.config.WAVE_MS/changes.length));
            message(names[kind]+'　'+(i+1)+' / '+changes.length+' 枚');
            cells[change.at].classList.add('gather');
            await wait(duration*.4);
            if (skip) return;
            paint(change.at,change.symbol,'pulse hit');
            checkNice(change.at);
            meter(({upgrade:'昇格後',snipe:'的中',pay:'加算後'})[kind]+' PT',change.symbol.value);
            const pitch=[0,2,4,7,9,12,9,7][i%8];
            audio.effect(kind==='upgrade'?'chip':kind==='snipe'?'coin':'button',pitch,kind==='snipe'?.84:.60);
            await wait(duration*.6);
          }
          if (step.echo && !skip) {
            cursor.echo=true;
            const {at:target,symbol}=step.echo;
            $('board').className='active eclipse';
            cells[target].classList.add('target');
            skill.className='eclipse'+(target%6<3?' low':'');
            $('skillName').textContent='月蝕連撃';
            $('skillPower').textContent='最後の的にもう一度 ×2';
            skill.hidden=false;
            message('満月の恵み × 月影の的');
            meter('追撃前 PT',changes.at(-1).symbol.value);
            audio.effect('rise',speed*.75);
            await wait(720);
            if (skip) return;
            paint(target,symbol,'pulse hit impact');
            checkNice(target);
            meter('月蝕連撃 PT',symbol.value);
            audio.land(4,speed);
            await wait(520);
            skill.hidden=true;
          }
          if(skip)return;
          paint(at,round.board[at]);
        }
        cursor.step++;
        cursor.echo=false;
        await wait(300);
        $('board').className='';
        for (const cell of cells) cell.classList.remove('hit');
        if (kind==='upgrade') {
          message(round.end==='respin'?'次のリールも'+G.config.GRADES[step.level]+'以上':'全コイン昇格！');
          await wait(420);
        }
      }
      if (!skip && round.end==='respin') {
        message('竹吸い合計　'+pt(round.total)+'　リスピン！');
        await wait(620);
      }
    }
    // A short action uses the very same deltas as the normal animation. They
    // hold absolute results, so a tap halfway through a wave is idempotent.
    async function shortAction(step,echo,empty) {
      const {kind,at,value,moves,changes,level}=step;
      const key=echo?'eclipse':kind, origin=echo?step.echo.at:at;
      const hits=echo?[step.echo]:changes;
      const targets=hits?hits.map(c=>c.at):moves.map(m=>m.from);
      const power=empty?'対象コインなし':echo?'最後の的に ×2':{
        multi:'周囲'+targets.length+'枚 ×'+value, snipe:targets.length+'枚 ×'+value,
        pay:'全コイン ＋'+number(value), upgrade:'全コイン昇格　'+G.config.GRADES[level]+'以上',
        collect:targets.length+'枚を吸収'
      }[kind];
      const title=echo?'月蝕連撃':names[kind];
      skill.className=key+' brief'+(origin%6<3?' low':'');
      if(!nice.hidden)nice.className=origin%6<3?'':'low';
      $('skillName').textContent=title;
      $('skillPower').textContent=power;
      skill.hidden=false;
      $('board').className='active '+key+' brief';
      cells[origin].classList.add('source');
      for(const i of targets)cells[i].classList.add('marked');
      message(title+'　'+power);
      audio.effect(echo?'rise':kind,echo?1.35:kind==='multi'?MULTIPLIERS.indexOf(value):0,.9,true);
      const duration=empty?320:G.config.SHORT_MS;
      await wait(150,true);
      if(endNow)return;
      if(hits){
        for(const c of hits)paint(c.at,c.symbol,'hit pulse');
        if(!echo)paint(at,{...visible[at],used:true},'source');
      }else{
        for(const m of moves)if(m.symbol.kind==='coin')paint(m.from,{...m.symbol,used:true},'taken');
        paint(at,{kind,value:moves.at(-1)?.count??value},'locked pulse source');
      }
      checkNice(origin);
      meter('盤面合計 PT',G.sum(visible));
      await wait(duration-150,true);
      skill.hidden=true;
      $('board').className='';
      for(const cell of cells)for(const cls of ['source','hit','marked'])cell.classList.remove(cls);
    }
    async function shortRounds(rounds) {
      hideGrade();
      skill.hidden=true;
      $('board').className='';
      $('track').style.setProperty('--progress','100%');
      for(let i=cursor.round;i<rounds.length && !endNow;i++){
        const round=rounds[i], same=i===cursor.round;
        const board=same && !cursor.opening?visible.slice():round.open;
        board.forEach((s,at)=>paint(at,s,round.fixed.includes(at)?'locked':''));
        checkNice(0);
        meter('盤面合計 PT',G.sum(visible));
        for(let j=same?cursor.step:0;j<round.steps.length && !endNow;j++){
          const step=round.steps[j];
          if(!(same && j===cursor.step && cursor.echo))await shortAction(step,false,!round.total);
          if(step.echo && !endNow)await shortAction(step,true,false);
        }
      }
    }
    async function countUp(winPt,pricePt) {
      if (skip || !winPt) return;
      const levels=STAGES.filter(([n])=>winPt*100>=n*pricePt);
      if (!levels.length) levels.push([0,'今回の配当','coin']);
      meter('獲得PT',0);
      message('今回の配当');
      box.hidden=false;
      audio.finale(true);
      let previous=0;
      for (const [i,[,label,sound]] of levels.entries()) {
        if (skip) return;
        const goal=levels[i+1]?Math.min(Math.floor(winPt*.8),Math.ceil(levels[i+1][0]*pricePt/100)):winPt;
        $('banner').textContent=label;
        box.style.setProperty('--filled','0%');
        message(label);
        box.className=sound==='moon'?'highest':sound;
        if (!reduced) $('banner').animate?.([{transform:'scale(.6)',opacity:0},{transform:'scale(1.09)'},{transform:'scale(1)',opacity:1}],{duration:285/speed});
        if (sound!=='coin' || winPt>=pricePt) audio.effect(sound);
        const duration=levels[0][0]?G.config.COUNT_MS[i]:920;
        if (levels[0][0]) audio.sweep(true,speed,i,duration);
        if (sound==='moon') { $('fireworks').classList.add('golden'); window.burst(); }
        const frames=duration/40;
        for (let j=1;j<=frames && !skip;j++) {
          const value=previous+Math.floor((goal-previous)*j/frames);
          amount('win',value);
          amount('count',value);
          box.style.setProperty('--filled',(100*j/frames)+'%');
          await wait(40);
        }
        audio.sweep(false);
        previous=goal;
        await wait(G.config.REST_MS);
      }
      await wait(levels.length===4?1060:340);
    }
    function clearEffects() {
      audio.reel(false);
      hideGrade();
      nice.hidden=true;
      $('track').style.setProperty('--progress','0%');
      audio.sweep(false);
      audio.finale(false);
      skill.hidden=box.hidden=true;
      $('board').className=box.className='';
      $('fireworks').classList.remove('golden');
      window.stopBurst();
    }
    async function present(payload) {
      current=payload;
      skip=endNow=false;
      niceUntil=0;
      nice.hidden=true;
      hideGrade();
      $('skipText').textContent='タップしてスキップ';
      $('skip').setAttribute('aria-label','演出をスキップ');
      controls.start();
      unit=payload.pricePt/100;
      if (panel.open) panel.close();
      try {
        if (!purchasing) audio.init(false);
        meter('停止額 PT',0);
        refresh();
        const plan=window.GrovePlanner.plan(payload);
        const last=plan.fallback?window.GrovePlanner.simple(payload):plan.rounds.at(-1);
        const total=G.sum(last.board);
        if (total!==payload.winPt || total!==plan.total) throw Error('盤面の合計が確定PTと一致しません。');
        if (!plan.fallback) {
          for (const [index,round] of plan.rounds.entries()) {
            if (skip) break;
            Object.assign(cursor,{round:index,step:0,echo:false,opening:true});
            await openRound(round,index);
            if (!skip) {
              cursor.opening=false;
              await resolveRound(round);
            }
          }
          if(skip && !endNow)await shortRounds(plan.rounds);
        }
        last.board.forEach((symbol,at)=>paint(at,symbol));
        checkNice(0);
        const remaining=niceUntil-performance.now();
        if(remaining>0 && !endNow)await wait(remaining,true);
        clearEffects();
        if(!plan.fallback && !skip)await countUp(total,payload.pricePt);
        clearEffects();
        meter('獲得PT',total);
        message('今回の配当　'+pt(total));
        confirmedBoard=last.board;
        await new Promise(done=>{confirm=done;refresh();});
        history.unshift({pricePt:payload.pricePt,winPt:total});
        if (history.length>20) history.pop();
        return {ok:true,game:payload.game,resultId:payload.resultId,winPt:total,
          presentationFingerprint:plan.presentationFingerprint,fallback:plan.fallback};
      } finally {
        confirmedBoard=null;
        current=null;
        confirm=null;
        clearEffects();
        refresh();
      }
    }

    $('buy').onclick = async () => {
      if (current || purchasing || panel.open || $('buy').disabled) return;
      const bet = api.status().bet;
      if (!bet || $('cost').textContent !== number(bet)) {
        refresh();
        message('購入額をご確認ください');
        return;
      }
      purchasing = true;
      audio.init();
      audio.effect('buy');
      try { await api.purchase(bet); }
      catch (error) { message(error.message); }
      finally { purchasing = false; refresh(); }
    };
    $('reset').onclick = () => {
      if (current || !api.reset()) return;
      audio.effect('button');
      amount('win',0);
      controls.reset();
      message('仮残高を1,000,000 PTに戻しました');
    };
    function openPanel(title,content) {
      audio.effect('button');
      $('title').textContent = title;
      $('contents').innerHTML = content;
      panel.showModal();
      panel.scrollTop = 0;
    }
    $('close').onclick = () => { audio.effect('button'); panel.close(); };
    panel.oncancel = () => audio.effect('button');
    $('sound').onclick = () => {
      openPanel('音の設定','<div class="setting">効果音<button id="effects"></button></div>'+
        '<div class="setting">BGM<button id="bgm"></button></div>');
      for (const key of ['effects','bgm']) {
        const button = $(key);
        const show = () => {
          button.setAttribute('aria-pressed',String(audio.options[key]));
          button.textContent = audio.options[key] ? 'ON' : 'OFF';
          button.setAttribute('aria-label',(key === 'effects' ? '効果音 ' : 'BGM ')+button.textContent);
          const on = audio.options.effects || audio.options.bgm;
          $('sound').querySelector('use').setAttribute('href',on ? '#i-audio' : '#i-mute');
          $('sound').setAttribute('aria-pressed',String(on));
        };
        show();
        button.onclick = () => {
          audio.set(key,!audio.options[key]);
          audio.effect('button');
          show();
        };
      }
    };
    $('breakdown').onclick = () => {
      if (!confirm || !confirmedBoard) return;
      const rows=confirmedBoard.map((s,i)=>{
        if (s.used || !['coin','collect'].includes(s.kind)) return '';
        const label=s.kind==='coin'?G.config.GRADES[G.grade(s.value,current.pricePt)]:'竹吸い K';
        const position=(1+Math.floor(i/G.config.ROWS))+'列 '+(1+i%G.config.ROWS)+'行';
        return '<tr><th scope="row">'+position+'</th><td>'+label+'</td><td>'+pt(s.value)+'</td></tr>';
      }).join('');
      openPanel('配当内訳','<h3>獲得合計　'+pt(G.sum(confirmedBoard))+'</h3>'+
        (rows?'<table class="ledger"><thead><tr><th>左上から</th><th>絵柄</th><th>獲得PT</th></tr></thead><tbody>'+rows+'</tbody></table>':
          '<p>対象コインはありません。</p>'));
    };
    $('history').onclick = () => {
      const detailed = history.some(p => p.pricePt >= 1e8 || p.winPt >= 1e8);
      const rows = history.map(({pricePt,winPt},i) =>
        '<tr><th scope="row">'+(i ? i+'回前' : '今回')+'</th><td data-label="購入額">'+pt(pricePt)+'</td><td data-label="獲得PT">'+pt(winPt)+'</td></tr>').join('');
      openPanel('配当履歴',rows ? '<table class="'+(detailed?'detailed':'')+'"><thead><tr><th>直近20回</th><th>購入額</th><th>獲得PT</th></tr></thead><tbody>'+rows+'</tbody></table>' :
        '<p>まだ配当履歴はありません。</p>');
    };
    $('rules').onclick = () => {
      const base = (api.status().bet || BETS[0])/100;
      const heading = (kind,value,text) => '<h3>'+glyph({kind,value},base)+text+'</h3>';
      openPanel('遊び方・配当表',
        '<p>500 PT刻みで購入額を設定。左上から縦に1列ずつ止まり、全停止後に同じ順で秘技が発動します。タップで回転を止め、残りの秘技を順に短く表示します。もう一度タップすると結果へ進みます。合計が購入額を超えた瞬間にNICEが出ます。</p>'+
        heading('coin',5*base,'コインの表示額はそのままPT')+'<p>購入額に対する1枚の割合で色が決まります。銅は2%未満、銀は2%、金は5%、赤は10%、プラチナは20%以上から。現在のプラチナは'+pt(20*base)+'以上です。</p>'+
        heading('collect',0,'竹吸い・K')+'<p>全コインを吸収し、ほかのKの値も加算。元のKも残ります。Kを固定して無料リスピン！ 新しいKが出ないと終了です。</p>'+
        heading('multi',3,'紅扇の倍舞')+'<p>紅扇の上下左右と斜め、隣接する最大8マスが対象です。周りに残っているコインと竹吸いKの額だけを '+MULTIPLIERS.map(m=>'×'+m).join('・')+' のいずれかに。複数の紅扇が届くと順に掛かります。</p>'+
        heading('upgrade',1,'天竹昇り')+'<p>停止した瞬間から、次のマスとリスピンの最低グレードが1段上がります。全停止後には全コインを1段昇格します。上限はプラチナです。</p>'+
        heading('snipe',3,'月影の的')+'<p>選ばれた2〜4枚のコインを2〜5倍にします。</p>'+
        heading('pay',base,'満月の恵み')+'<p>絵柄の数字をすべてのコインに加算します。</p><h3>月蝕連撃</h3><p>同じ回転で満月の恵みの後に月影の的が発動すると、最後の的をさらに2倍にします。</p>'+
        '<h3>今回の配当</h3><p>最後のコインとKの合計が獲得PTです。チェック付きの秘技は発動済み。対象コインがない特殊役だけの盤面は0 PTです。</p>'+
        '<h3>勝利演出</h3><p>'+STAGES.map(([n,label])=>label+'　購入額の'+n/100+'倍以上').join('<br>')+'</p>');
    };
    api.observe(refresh);
    refresh();
    message('購入額を選んでリールを回そう');
    bridge._attach(present);
  }
})();
