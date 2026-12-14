(function(){
  'use strict';
  const scene=document.getElementById('scenery'), fx=document.getElementById('fireworks');
  const c=scene.getContext('2d'), f=fx.getContext('2d');
  let seed;
  function rand(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296; }
  function leaf(x,y,a,length,w,color){
    c.save();c.translate(x,y);c.rotate(a);c.fillStyle=color;
    c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(length*.42,-w,length,0);
    c.quadraticCurveTo(length*.35,w*.8,0,0);c.fill();c.restore();
  }
  function branch(x,y,a,len,light){
    c.save();c.translate(x,y);c.rotate(a);c.scale(len/130,len/130);
    c.strokeStyle=light?'#16464c':'#071827';c.lineWidth=2.5;
    c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(64,-36,138,-18);c.stroke();
    for(let i=0;i<12;i++){
      const s=i/12;
      leaf(22+s*113,-10-Math.sin(s*2.8)*13,(i%2?1:-1)*(.16+rand()*.97),
        32+rand()*61,7+rand()*10,light?['#14464b','#246059','#135258'][i%3]:['#071a27','#092732','#0b3138'][i%3]);
    }
    c.restore();
  }
  function bamboo(x,y,width,angle,light){
    c.save();c.translate(x,y);c.rotate(angle);
    const g=c.createLinearGradient(0,0,width,0);
    const colors=light?['#12333e','#20605b','#143e4b','#0e333b','#448271']:['#061327','#0f3b43','#09202e','#061822','#235154'];
    colors.forEach((v,i)=>g.addColorStop(i*.25,v));
    const section=width*5.2+65;
    for(let j=0;j<10;j++){
      c.fillStyle=g;c.fillRect(0,-section,width,section);
      c.fillStyle=light?'#316459':'#102f36';c.fillRect(-2,-section,width+4,7);
      c.fillStyle='#061320';c.fillRect(-1,-section+7,width+2,3);
      if(rand()<.85)branch(width,-section+4,-rand()*1.2,60+rand()*110,light);
      c.translate(0,-section);
    }
    c.restore();
  }
  function lantern(x,y,scale){
    c.save();c.translate(x,y);c.scale(scale,scale);
    const lg=c.createRadialGradient(0,0,6,0,0,145);
    lg.addColorStop(0,'#ff9a3699');lg.addColorStop(1,'#ff602000');
    c.fillStyle=lg;c.fillRect(-145,-145,290,290);
    c.fillStyle='#291921';c.fillRect(-2,-650,4,595);
    c.fillStyle='#d34331';c.fillRect(-2,58,4,30);c.fillRect(-6,86,12,44);
    c.fillStyle='#ffd57a';c.fillRect(-7,84,14,5);
    c.fillStyle='#2c1c29';c.fillRect(-29,-66,58,132);
    c.fillStyle='#e9a451';c.fillRect(-28,-61,56,122);
    const g=c.createRadialGradient(0,3,2,0,0,63);
    g.addColorStop(0,'#fff4a1');g.addColorStop(.4,'#ffa634');g.addColorStop(.8,'#e33721');g.addColorStop(1,'#8c1921');
    c.fillStyle=g;c.beginPath();if(c.roundRect)c.roundRect(-43,-55,86,110,28);else c.ellipse(0,0,43,55,0,0,Math.PI*2);c.fill();
    c.strokeStyle='#96232799';c.lineWidth=1.6;
    for(let i=-4;i<=4;i++){c.beginPath();c.ellipse(0,12*i,43-Math.max(0,Math.abs(i)-2)*4,4,0,0,Math.PI);c.stroke();}
    c.restore();
  }
  function fit(){
    const w=innerWidth,h=innerHeight,d=Math.min(devicePixelRatio||1,2);
    for(const canvas of [scene,fx]){canvas.width=w*d;canvas.height=h*d;}
    c.setTransform(d*w/1600,0,0,d*h/1000,0,0);f.setTransform(d,0,0,d,0,0);
    seed=171;
    for(let i=0;i<165;i++){
      c.fillStyle='rgba(255,245,194,'+rand()*.85+')';
      c.beginPath();c.arc(rand()*1600,rand()*480,rand()*1.8,0,Math.PI*2);c.fill();
    }
    for(let side=0;side<2;side++){
      c.save();if(side){c.translate(1600,0);c.scale(-1,1);}
      c.globalAlpha=.61;
      for(let j=0;j<6;j++)bamboo(rand()*190,1090+rand()*70,11+rand()*18,(rand()-.5)*.31,true);
      c.globalAlpha=1;
      bamboo(115,1070,35,-.072,false);bamboo(2,1140,52,.15,false);
      bamboo(177,1160,28,-.19,false);
      for(let i=0;i<7;i++)branch(rand()*205,rand()*113,rand()*.54,96+rand()*185,false);
      for(let j=0;j<48;j++)leaf(rand()*408,1020-rand()*110,-rand()*2.5,65+rand()*162,18+rand()*21,j%4?'#061323':'#0d3035');
      // Compensate for the landscape artwork on a narrow portrait screen.
      const aspect=1.6*h/w;
      if(w/h<.85){
        c.scale(aspect,1);
        lantern(130/aspect,139,.44);
      }else{
        c.scale(aspect,1);
        lantern((side?194:152)/aspect,side?231:299,side ? .76 : .94);
        if(side)lantern(96/aspect,370,.54);
      }
      c.restore();
    }
  }
  fit();addEventListener('resize',fit);
  const dust=document.querySelector('.dust');
  for(let i=0;i<52;i++){
    const el=document.createElement('i'),s=1+rand()*3;
    el.style.cssText='top:'+rand()*97+'%;left:'+rand()*100+'%;width:'+s+'px;height:'+s+'px;animation-delay:-'+rand()*8+'s';
    dust.append(el);
  }
  let frame;
  window.stopBurst=function(){
    cancelAnimationFrame(frame);
    f.clearRect(0,0,innerWidth,innerHeight);
  };
  window.burst=function(){
    if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
    cancelAnimationFrame(frame);
    const size=Math.min(innerWidth,innerHeight);
    const medals=Array.from({length:42},(_,i)=>{
      const side=i%2?1:-1;
      return {x:innerWidth*(.5+side*(.26+rand()*.21)),vx:side*(rand()-.42)*size*.32,
        vy:-size*(.31+rand()*.74),delay:rand()*.76,turn:rand()*8+8,r:size*(.013+rand()*.018)};
    });
    const points=[];
    for(const [cx,cy,delay,color] of [[.23,.35,0,'#fff09a'],[.78,.29,.12,'#ff6527'],[.64,.58,.32,'#fffde0'],[.29,.62,.46,'#ff9f21']]){
      for(let i=0;i<66;i++){
        const a=(i+rand()*.6)*Math.PI*2/66, v=size*(.18+rand()*.38);
        points.push({x:innerWidth*cx,y:innerHeight*cy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,delay,color});
      }
    }
    const start=performance.now();
    function animate(now){
      const t=(now-start)/1000;
      f.clearRect(0,0,innerWidth,innerHeight);
      if(t>2.05)return;
      // A side fountain of flipping medals under gravity keeps the amount clear.
      for(const m of medals){
        const age=t-m.delay;
        if (age<0 || age>1.28) continue;
        const x=m.x+m.vx*age, y=innerHeight*.58+m.vy*age+size*.94*age*age;
        f.save();
        f.globalAlpha=Math.min(1,age*9,(1.28-age)*3);
        f.translate(x,y);
        f.rotate(age*4.8);
        f.scale(.18+.82*Math.abs(Math.cos(age*m.turn)),1);
        f.fillStyle='#ffc53f';f.strokeStyle='#fffab9';f.lineWidth=1.8;
        f.beginPath();f.arc(0,0,m.r,0,Math.PI*2);f.fill();f.stroke();
        f.strokeStyle='#ab4c0b';
        f.beginPath();f.arc(0,0,m.r*.68,0,Math.PI*2);f.stroke();
        f.fillStyle='#fff9cb';f.fillRect(-m.r*.23,-m.r*.23,m.r*.46,m.r*.46);
        f.restore();
      }
      f.lineWidth=2;
      f.lineCap='round';
      for(const p of points){
        const age=t-p.delay;
        if(age<0 || age>.88)continue;
        f.globalAlpha=Math.max(0,1-age/.88);
        f.strokeStyle=p.color;
        f.beginPath();
        for(const dt of [Math.max(0,age-.05),age]){
          const travel=(1-Math.exp(-2.3*dt))/2.3;
          f.lineTo(p.x+p.vx*travel,p.y+p.vy*travel+size*.21*dt*dt);
        }
        f.stroke();
      }
      frame=requestAnimationFrame(animate);
    }
    frame=requestAnimationFrame(animate);
  };
})();
