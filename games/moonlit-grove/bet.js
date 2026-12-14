'use strict';
/* Bet controls share a single validated selection with the portal and the demo. */
window.mountBetControls=({$,G,api,audio,paint,setUnit,amount,number,pt,message,stateOfPlay})=>{
    const {BETS}=G.config;
    const isBusy=()=>{const {current,purchasing}=stateOfPlay(); return !!current || purchasing;};
    function preview() {
      const unit=(api.status().bet||BETS[0])/100;
      setUnit(unit);
      const samples=[1,5,'snipe',2,1,10,2,'pay',1,10,2,1,5,1,'collect',1,5,2,1,10,2,'upgrade',1,5,2,1,20,2,'multi',1];
      samples.forEach((item,i)=>paint(i,typeof item==='number'?{kind:'coin',value:item*unit}:
        {kind:item,value:{snipe:3,pay:unit,collect:0,upgrade:1,multi:5}[item]},'sample'));
    }
    let showPreview=true, editing=false;
    function choose(n,click=true) {
      if (isBusy() || !api.select(n)) return false;
      if (click) audio.effect('chip');
      editing=false;
      refresh();
      message('購入額　'+pt(n));
      return true;
    }
    const choices=BETS.map(bet=>{
      const button=document.createElement('button');
      button.textContent=bet>=10000?bet/10000+'万':number(bet);
      button.setAttribute('aria-label',pt(bet));
      button.onclick=()=>choose(bet);
      $('stakes').append(button);
      return button;
    });
    const field=$('bet'), slider=$('slider');
    field.oninput=()=>{
      if (isBusy()) return;
      editing=true;
      const n=Number(field.value);
      if (/^\d+$/.test(field.value) && choose(n,false)) return;
      field.setAttribute('aria-invalid','true');
      $('buy').disabled=true;
      message('500 PT刻みで保有ポイント以内の額を入力');
    };
    field.onkeydown=e=>{
      if (e.key==='Escape') {
        editing=false;
        refresh();
        message('購入額を元に戻しました');
      }
      if (e.key==='Enter' && !editing) field.blur();
    };
    slider.oninput=()=>choose(Number(slider.value),false);
    slider.onchange=()=>audio.effect('chip');
    $('minus').onclick=()=>choose(api.status().bet-G.config.STEP);
    $('plus').onclick=()=>choose(api.status().bet+G.config.STEP);
    let lastPreview;
    function refresh(state = api.status()) {
      const {current,confirm}=stateOfPlay();
      const busy=isBusy();
      const bet=current?.pricePt??state.bet;
      const max=G.maxBet(state.balance);
      amount('balance',state.balance);
      choices.forEach((el,i)=>{
        el.disabled=busy || !G.canBuy(state.balance,BETS[i]);
        el.setAttribute('aria-pressed',String(bet===BETS[i]));
      });
      if (busy || !editing) {
        editing=false;
        field.value=bet===null?'':String(bet);
        field.className=bet>999999?'long':'';
        field.setAttribute('aria-invalid','false');
      }
      slider.max=field.max=String(Math.max(max,G.config.STEP));
      slider.value=String(bet||G.config.STEP);
      slider.style.setProperty('--fill',Math.min(100,Math.max(0,100*(bet-500)/Math.max(1,max-500)))+'%');
      slider.disabled=busy || max<=500;
      field.disabled=busy || !max;
      $('minus').disabled=busy || !bet || bet<=500;
      $('plus').disabled=busy || !bet || bet>=max;
      $('reset').hidden=!state.local;
      $('reset').disabled=busy;
      $('cost').textContent=bet?number(bet):'―';
      $('action').textContent=busy?'演出中':bet?'ボーナス購入':'ポイント不足';
      $('price').hidden=!bet;
      $('buy').hidden=!!current;
      $('buy').disabled=busy || !bet || editing;
      $('skip').hidden=!current || !!confirm;
      $('skipText').hidden=$('skip').hidden;
      $('confirm').hidden=!confirm;
      $('confirm').className=confirm?'primary overlay-action':'primary';
      $('rules').disabled=$('history').disabled=busy;
      $('rules').hidden=!!confirm;
      $('breakdown').hidden=!confirm;
      $('hostPrice').hidden=!current || bet<=G.config.MAX_BET;
      if (!$('hostPrice').hidden) $('hostPrice').textContent='購入額　'+pt(bet);
      if (!busy && showPreview && lastPreview!==bet) {preview();lastPreview=bet;}
    }
    return {
      refresh,
      start(){showPreview=false;},
      reset(){showPreview=true;lastPreview=undefined;refresh();}
    };
};
