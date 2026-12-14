/* Decoder for the shipped 16-bit stereo FLAC streams. No media service,
 * sample-rate conversion, codec delay, or dependency on OS codecs. */
(function(root){
  'use strict';
  function decode(ctx,buffer){
    const a=new Uint8Array(buffer),view=new DataView(buffer);
    const expect=ok=>{if(!ok)throw Error('Invalid Taketori FLAC stream')};
    expect(view.getUint32(0)===0x664c6143 && (a[4]&127)===0);
    const info=view.getUint32(18),rate=info>>>12,frames=view.getUint32(22);
    expect(((info>>>9)&7)===1 && ((info>>>4)&31)===15 && (info&15)===0);
    expect(frames>0 && frames<4000000 && [24000,32000].includes(rate));
    let p=4,last=false;
    while(!last){
      last=!!(a[p]&128);
      p+=4+(view.getUint32(p)&0xffffff);
      expect(p<a.length);
    }
    let bit=p*8;
    function read(n){
      let v=0;
      while(n>0){
        const b=bit>>3,m=Math.min(n,8-(bit&7));
        v=(v<<m)|((a[b]>>(8-(bit&7)-m))&((1<<m)-1));
        bit+=m;n-=m;
      }
      return v;
    }
    const signed=n=>(read(n)<<(32-n))>>(32-n);
    function unary(){
      let n=0;
      while(bit<a.length*8){
        const x=a[bit>>3]<<(bit&7)&255;
        if(x){const z=Math.clz32(x)-24;bit+=z+1;return n+z}
        const width=8-(bit&7);bit+=width;n+=width;
      }
      throw Error('Truncated FLAC');
    }
    const fixed=[[],[1],[2,-1],[3,-3,1],[4,-6,4,-1]];
    function channel(data,n,bits){
      expect(!read(1));
      const type=read(6),wasted=read(1)?1+unary():0;
      bits-=wasted;
      if(type===0)data.fill(signed(bits),0,n);
      else if(type===1){for(let i=0;i<n;i++)data[i]=signed(bits)}
      else{
        expect(type>=32||type>=8&&type<=12);
        const order=type>=32?type-31:type-8;
        for(let i=0;i<order;i++)data[i]=signed(bits);
        let coeff=fixed[order],shift=1;
        if(type>=32){
          const precision=read(4)+1;
          shift=2**signed(5);
          coeff=Array.from({length:order},()=>signed(precision));
        }
        const width=4+read(2),parts=1<<read(4);
        expect(width<=5 && n%parts===0);
        let i=order;
        for(let j=0;j<parts;j++){
          const end=(j+1)*n/parts,k=read(width);
          if(k===(1<<width)-1){
            const size=read(5);
            for(;i<end;i++)data[i]=size?signed(size):0;
          }else for(;i<end;i++){
            const v=(unary()<<k)|read(k);
            data[i]=(v>>>1)^-(v&1);
          }
        }
        for(i=order;i<n;i++){
          let pred=0;
          for(let q=0;q<order;q++)pred+=coeff[q]*data[i-1-q];
          data[i]+=Math.floor(pred/shift);
        }
      }
      if(wasted)for(let i=0;i<n;i++)data[i]<<=wasted;
    }
    const out=ctx.createBuffer(2,frames,rate),l=out.getChannelData(0),r=out.getChannelData(1);
    const left=new Int32Array(65536),right=new Int32Array(65536);
    for(let pos=0;pos<frames;){
      expect(read(14)===0x3ffe && read(1)===0);
      read(1);
      const len=read(4),freq=read(4),mode=read(4),depth=read(3);
      expect((mode===1||mode>=8&&mode<=10) && (depth===0||depth===4) && read(1)===0);
      const lead=read(8);
      if(lead&128)bit+=8*(Math.clz32((~lead)&255)-25);
      const n=len===1?192:len<6?576<<(len-2):len===6?read(8)+1:len===7?read(16)+1:256<<(len-8);
      expect(len && pos+n<=frames);
      bit+=freq===12?16:freq>=13?24:8;
      channel(left,n,mode===9?17:16);
      channel(right,n,mode===8||mode===10?17:16);
      bit=((bit+7)&~7)+16;
      expect(bit<=a.length*8);
      for(let j=0;j<n;j++){
        let x=left[j],y=right[j];
        if(mode===8)y=x-y;
        else if(mode===9)x+=y;
        else if(mode===10){x+=(y+(y&1))>>1;y=x-y}
        l[pos+j]=x/32768;r[pos+j]=y/32768;
      }
      pos+=n;
    }
    return out;
  }
  root.decodeTaketoriFLAC=decode;
  if(typeof module==='object'&&module.exports)module.exports=decode;
})(globalThis);
