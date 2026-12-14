/* Original medal dies, bamboo seals and festival charms. One SVG atlas per page. */
(() => {
  'use strict';
  const defs=[];
  function gradient(id,colors,axis='y') {
    const tag=axis==='r'?'radialGradient':'linearGradient';
    const dir={r:'cx=".32" cy=".22" r=".89"',x:'x2="1" y2="0"',y:'x2=".18" y2="1"'}[axis];
    const stops=colors.split(' ').map((color,i,a)=>
      '<stop offset="'+i/(a.length-1)+'" stop-color="#'+color+'"/>').join('');
    defs.push('<'+tag+' id="'+id+'" '+dir+'>'+stops+'</'+tag+'>');
  }
  gradient('gilt','fffedd ffd26d b5550c fee48a fffbcd ee9a29');
  gradient('jade','014139 15a76b c6ff93 57cc61 168358 043f42','x');
  gradient('ink','209585 035755 002333','r');
  gradient('red','ffb44e ff4935 d30f2d 630722','r');
  gradient('paper','fffde2 ffe4a4 f7b54c');
  gradient('cyan','ceffff 38e8ff 0368cd 171b70','r');
  gradient('violet','ffafff ce30e9 6920be 270f64','r');
  gradient('sun','fffef7 fff68a ffb521 f66c00','r');
  gradient('ice','ffffff c4f6ff 7397ff fffcff 83dff7 fff8cb','x');
  const art={};
  const star='<path d="M0 -11 Q1 -1 9 0 Q1 1 0 11 Q-1 1 -9 0 Q-1 -1 0 -11" fill="#fffde9"/>';
  const glint=(x,y,s=1)=>'<g transform="translate('+x+' '+y+') scale('+s+')">'+star+'</g>';
  const times=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
  const wreath=(n,shape)=>times(n,i=>'<g transform="rotate('+i*360/n+' 50 50)">'+shape+'</g>');
  const face=(text,x,y,size,fill='#fffce1',stroke='#642009')=>
    '<text x="'+x+'" y="'+y+'" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle" font-size="'+size+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke">'+text+'</text>';
  const metals=[
    ['bronze','fff1bd f5bd82 c47644 8d3619','ffdc9f fba76c b75c30','#733014'],
    ['silver','ffffff e7f3ff a2bdd9 506892','ffffff dbedff 829eb9','#29456e'],
    ['gold','fffed2 ffe37a ffa910 a95202','ffffce ffd239 ee8a0b','#852e02'],
    ['ruby','fff7cf ffb663 ed2744 8b041d','ff7962 e61933 720620','#701127'],
    ['platinum','ffffff ecfcff 9fc9fa 375abb','ffffff c3f5ff 53b6f1','#103971']
  ];
  for (const [g,[id,rim,body,ink]] of metals.entries()) {
    gradient(id+'-rim',rim+' '+rim.split(' ').slice(0,2).join(' '));
    gradient(id+'-die',body,'r');
    const edge=g===4?'ice':id+'-rim';
    const facet='<path d="M44 9L50 4L56 9L50 14Z" fill="#ffffff" opacity=".8"/><path d="M44 9L50 14L56 9" fill="'+ink+'" opacity=".6"/>';
    art[id]='<circle cx="50" cy="53" r="44" fill="'+ink+'" stroke="#180f1e" stroke-width="2"/>'+
      '<circle cx="50" cy="49" r="44" fill="url(#'+edge+')" stroke="#fffae1" stroke-width="1.4"/>'+
      '<circle cx="50" cy="49" r="39.5" stroke="'+ink+'" stroke-width="5" opacity=".52" fill="none"/>'+
      '<circle cx="50" cy="49" r="39.5" stroke="url(#'+edge+')" stroke-width="4" stroke-dasharray="2.4 3.8" fill="none"/>'+
      '<circle cx="50" cy="49" r="34" fill="url(#'+(id+'-die')+')" stroke="'+ink+'" stroke-width="2"/>'+
      '<path d="M19 50A31 31 0 0 0 81 50" stroke="#fffade" fill="none" stroke-width="2.4" opacity=".83"/>'+
      '<path d="M21 38Q49 50 79 32A32 32 0 0 0 21 38" fill="white" opacity=".22"/>'+
      (g>=2?wreath(g===4?12:4,facet):'')+
      (g>=3?wreath(4,'<path d="M44 9L50 1L56 9L50 15Z" fill="'+(g===4?'#388dff':'#ffd363')+'" stroke="#fffcd2" stroke-width="2"/>'):'')+
      glint(22,20,.7+g*.1)+(g>=2?glint(79,76,.8):'')+(g===4?glint(86,28)+glint(16,61):'');
  }
  const leaves='<path d="M29 49Q7 43 3 19Q22 24 29 49M27 52Q11 37 1 51Q11 58 27 52M66 43Q79 17 98 20Q87 40 66 43M70 47Q88 34 99 51Q82 55 70 47" fill="#8bdf49" stroke="#125934" stroke-width="2"/>';
  art.collect=leaves+'<g transform="rotate(12 50 50)">'+
    '<path d="M22 14Q30 46 23 82Q50 94 77 82Q70 45 78 14Z" fill="url(#jade)" stroke="#182d1c" stroke-width="4"/>'+
    '<path d="M22 24Q50 37 78 24M22 71Q50 83 78 71" stroke="#6f2307" fill="none" stroke-width="9"/>'+
    '<path d="M22 23Q50 36 78 23M22 70Q50 82 78 70" stroke="url(#gilt)" fill="none" stroke-width="6"/>'+
    '<ellipse cx="50" cy="15" rx="29" ry="11" fill="url(#ink)" stroke="url(#gilt)" stroke-width="6"/>'+
    '<ellipse cx="50" cy="16" rx="20" ry="5" fill="#001927"/></g>'+
    '<path d="M12 59Q54 75 85 44L89 53Q59 79 16 68Z" fill="url(#red)" stroke="#ffad48" stroke-width="2"/>'+
    '<path d="M49 20L72 31L75 55L53 71L27 60L24 33Z" fill="url(#ink)" stroke="url(#gilt)" stroke-width="3"/>'+
    face('K',50,61,45,'url(#gilt)','#002628')+glint(32,26,.8);
  art.multi='<path d="M14 84L4 37Q50 -16 96 37L84 84L50 96Z" fill="url(#red)" stroke="url(#gilt)" stroke-width="4"/>'+
    times(7,i=>'<path d="M50 89L'+(7+i*14.3)+' '+(13+Math.abs(i-3)**2*2.8)+'" stroke="#ffbc4c" stroke-width="2" opacity=".6"/>')+
    '<path d="M9 42Q50 -3 91 42M14 72Q50 56 86 72" stroke="#ffde8b" stroke-width="3" fill="none"/>'+
    '<path d="M33 86L50 76L67 86L50 96Z" fill="url(#gilt)"/>'+glint(50,13,.8);
  art.upgrade='<path d="M16 72V29L50 5L84 29V72L50 95Z" stroke="url(#gilt)" stroke-width="4" fill="url(#cyan)"/>'+
    '<path d="M50 10L89 47L70 44V65L50 51L30 65V44L11 47Z" fill="#fcffff" stroke="#085292" stroke-width="3"/>'+
    '<path d="M22 68L50 49L78 68V81L50 65L22 81Z" fill="url(#gilt)" stroke="#633807" stroke-width="2"/>'+
    glint(20,29)+glint(85,61,.8);
  art.snipe='<circle cx="50" cy="46" r="40" fill="url(#violet)" stroke="url(#gilt)" stroke-width="4"/>'+
    '<path d="M57 15A30 30 0 1 0 80 48A26 26 0 0 1 57 15" fill="url(#gilt)"/>'+
    '<circle cx="53" cy="38" r="16" stroke="white" stroke-width="2.5" fill="none"/>'+
    '<path d="M53 12V29M53 47V61M27 38H44M62 38H80" stroke="white" stroke-width="3"/>'+
    '<path d="M52 39L82 9L94 6L91 18L61 47L47 51Z" fill="url(#gilt)" stroke="#66146b" stroke-width="2"/>'+glint(53,39);
  art.pay='<circle cx="50" cy="44" r="37" fill="url(#sun)" stroke="#fff4b1" stroke-width="4"/>'+
    '<path d="M46 14A32 32 0 0 0 23 57" stroke="white" stroke-width="3" fill="none"/>'+
    '<path d="M46 50H5Q-2 37 15 38Q13 25 28 29Q35 33 35 41H46Q54 44 46 50M57 54H91Q102 47 93 41H85Q82 29 72 36Q66 36 67 46H57Q50 50 57 54" fill="url(#red)" stroke="#ffe580" stroke-width="2"/>'+
    '<path d="M50 29V60M34 44H66" stroke="#ab4612" stroke-width="10"/><path d="M50 28V59M34 43H66" stroke="#fffceb" stroke-width="6"/>'+glint(65,14,.8);
  document.getElementById('atlas').innerHTML='<defs>'+defs.join('')+Object.entries(art).map(([id,shape])=>
    '<symbol id="art-'+id+'" viewBox="0 0 100 100">'+shape+'</symbol>').join('')+'</defs>';

  window.glyph=({kind,value,used},unit=1)=>{
    let id=kind, label='', y=50, max=46, fill='#fffde6', stroke='#72121e', artText='';
    if (kind==='coin') {
      const g=Grove.grade(value,Math.round(unit*100));
      id=metals[g][0];
      label=String(value);
      fill=g===3?'#fffadc':metals[g][3];
      stroke=g===3?'#830726':'#fff5d4';
    } else if (kind==='multi') label='×'+value;
    else if (kind!=='upgrade') {
      label=kind==='snipe'?'×'+value:kind==='pay'?'+'+value:value?String(value):'';
      y=80; max=29;
      fill=kind==='snipe'?'#4a0954':kind==='collect'?'#034542':'#98200a';
      stroke='#fff4ca';
    }
    if (!Object.hasOwn(art,id) || !/^(?:[×+]?\d+(?:\.\d{1,2})?)?$/.test(label)) throw Error('絵柄が不正です');
    const lines=label.length>7?[label.slice(0,-6),label.slice(-6)]:[label];
    const size=Math.min(max,(kind==='coin'?117:144)/Math.max(1,...lines.map(s=>s.length)));
    if (label && (y===80 || label.length>=6)) {
      const height=size*lines.length+5;
      if (y===80) y=97-height/2;
      artText='<rect x="3" y="'+(y-height/2)+'" width="94" height="'+height+'" rx="10" fill="url(#paper)" stroke="#bc690f" stroke-width="2"/>';
      if (kind==='coin') {fill='#42223b';stroke='#ffedbf';}
    }
    if (label) lines.forEach((line,i)=>{artText+=face(line,50,y+size*(.35+i-(lines.length-1)/2),size,fill,stroke);});
    const check=used?'<circle cx="78" cy="77" r="17" fill="#08533d" stroke="#feefaa" stroke-width="2"/><path d="M68 76L76 84L89 69" fill="none" stroke="#fff3b1" stroke-width="5"/>':'';
    return '<svg class="glyph" aria-hidden="true" viewBox="0 0 100 100"><use href="#art-'+id+'"/>'+artText+check+'</svg>';
  };
})();
