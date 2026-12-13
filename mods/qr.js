/* QR-Codes erzeugen und lesen, ohne Netz und ohne fremde Bibliothek (13.12., für das Mitspielen in mods/mp.js).
   Selbst geschrieben für Mastersword vs Zombies. Lizenz: MIT (frei benutzbar, ohne Gewähr).
   Die Tabellen und Regeln folgen der QR-Norm ISO/IEC 18004 (Versionen 1 bis 40, Fehlerkorrektur L, M, Q, H).
   window.MVZQR:
     encode(teile, {ecl:'M'|'L'|'auto', minV, maxV, mask}) → {size, version, ecl, mask, m:Uint8Array(size*size)} (1 = dunkel)
       teile: Text oder Liste [{mode:'byte'|'alnum', text}]
     toCanvas(qr, px, rand) → Canvas (weiß, mit Rand), toDataURL(qr, px, rand)
     decode(imageData oder {data,width,height}) → Text oder null (eigener Leser: Suchmuster, Perspektive, Reed-Solomon)
     sampleText: für Tests */
(function(){
  'use strict';
  // ---------- Galois-Feld GF(256), Polynom 0x11D ----------
  const EXP=new Uint8Array(512),LOG=new Uint8Array(256);
  {let x=1;for(let i=0;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=0x11D;}for(let i=255;i<512;i++)EXP[i]=EXP[i-255];}
  const mul=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0;
  const div=(a,b)=>a?EXP[(LOG[a]+255-LOG[b])%255]:0;
  // ---------- Tabellen (Index 0 unbenutzt) ----------
  const ECL={L:0,M:1,Q:2,H:3},ECLBITS=[1,0,3,2];
  const ECC=[
    [-1,7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
    [-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28],
    [-1,13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30,28,30,30,30,30,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
    [-1,17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28,30,24,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30]];
  const BLK=[
    [-1,1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25],
    [-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49],
    [-1,1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20,23,23,25,27,29,34,34,35,38,40,43,45,48,51,53,56,59,62,65,68],
    [-1,1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25,25,34,30,32,35,37,40,42,45,48,51,54,57,60,63,66,70,74,77,81]];
  function rawModules(v){let r=(16*v+128)*v+64;if(v>=2){const n=Math.floor(v/7)+2;r-=(25*n-10)*n-55;if(v>=7)r-=36;}return r;}
  const dataCw=(v,e)=>Math.floor(rawModules(v)/8)-ECC[e][v]*BLK[e][v];
  function alignPos(v){if(v===1)return[];const n=Math.floor(v/7)+2,size=v*4+17,step=Math.floor((v*8+n*3+5)/(n*4-4))*2,r=[6];
    for(let p=size-7;r.length<n;p-=step)r.splice(1,0,p);return r;}
  // ---------- Reed-Solomon ----------
  function rsDivisor(deg){const r=new Uint8Array(deg);r[deg-1]=1;let root=1;
    for(let i=0;i<deg;i++){for(let j=0;j<deg;j++){r[j]=mul(r[j],root);if(j+1<deg)r[j]^=r[j+1];}root=mul(root,2);}return r;}
  function rsRemainder(data,div){const r=new Uint8Array(div.length);
    for(const b of data){const f=b^r[0];r.copyWithin(0,1);r[r.length-1]=0;for(let i=0;i<div.length;i++)r[i]^=mul(div[i],f);}return r;}
  /* Fehler in einem Block berichtigen (Berlekamp-Massey, Chien, Forney). cw: Datenbytes + Prüfbytes, nsym Prüfbytes. Gibt false, wenn zu viele Fehler. */
  function rsCorrect(cw,nsym){const n=cw.length,S=new Uint8Array(nsym);let bad=false;
    for(let i=0;i<nsym;i++){const x=EXP[i];let y=0;for(let j=0;j<n;j++)y=mul(y,x)^cw[j];S[i]=y;if(y)bad=true;}
    if(!bad)return true;
    let C=[1],B=[1],L=0,m=1,b=1;
    for(let k=0;k<nsym;k++){let d=S[k];for(let i=1;i<=L;i++)d^=mul(C[i]||0,S[k-i]);
      if(d===0){m++;continue;}
      const T=C.slice(),coef=div(d,b),need=B.length+m;while(C.length<need)C.push(0);
      for(let i=0;i<B.length;i++)C[i+m]^=mul(coef,B[i]);
      if(2*L<=k){L=k+1-L;B=T;b=d;m=1;}else m++;}
    while(C.length>1&&C[C.length-1]===0)C.pop();
    if(C.length-1!==L||2*L>nsym)return false;
    const ev=(P,x)=>{let y=0;for(let i=P.length-1;i>=0;i--)y=mul(y,x)^P[i];return y;};   // P[0] niedrigster Grad
    // Omega = S(x)·Lambda(x) mod x^nsym
    const Om=new Uint8Array(nsym);for(let i=0;i<nsym;i++){let s=0;for(let j=0;j<=i&&j<C.length;j++)s^=mul(C[j],S[i-j]);Om[i]=s;}
    const dL=[];for(let i=1;i<C.length;i+=2){dL[i-1]=C[i];dL[i]=0;}   // formale Ableitung
    let found=0;
    for(let p=0;p<n;p++){const Xi=EXP[(255-p)%255];   // X^-1
      if(ev(C,Xi)!==0)continue;found++;const X=EXP[p];const den=ev(dL,Xi);if(!den)return false;
      const e=mul(X,div(ev(Om,Xi),den));cw[n-1-p]^=e;}
    if(found!==L)return false;
    for(let i=0;i<nsym;i++){const x=EXP[i];let y=0;for(let j=0;j<n;j++)y=mul(y,x)^cw[j];if(y)return false;}
    return true;}
  // ---------- Bits ----------
  function Bits(){this.a=[];}
  Bits.prototype.put=function(v,n){for(let i=n-1;i>=0;i--)this.a.push((v>>>i)&1);};
  const ALNUM='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  const utf8=s=>{const u=unescape(encodeURIComponent(s)),r=new Uint8Array(u.length);for(let i=0;i<u.length;i++)r[i]=u.charCodeAt(i);return r;};
  const cntBits=(mode,v)=>{const g=v<10?0:v<27?1:2;return mode==='alnum'?[9,11,13][g]:mode==='num'?[10,12,14][g]:[8,16,16][g];};
  function segBits(seg,v){const b=new Bits();
    if(seg.mode==='alnum'){const t=seg.text;b.put(2,4);b.put(t.length,cntBits('alnum',v));
      for(let i=0;i+1<t.length;i+=2)b.put(ALNUM.indexOf(t[i])*45+ALNUM.indexOf(t[i+1]),11);if(t.length&1)b.put(ALNUM.indexOf(t[t.length-1]),6);}
    else{const u=utf8(seg.text);b.put(4,4);b.put(u.length,cntBits('byte',v));for(const x of u)b.put(x,8);}
    return b.a;}
  function toSegs(x){if(typeof x==='string')return[{mode:'byte',text:x}];return x.filter(s=>s&&s.text).map(s=>({mode:s.mode==='alnum'&&/^[0-9A-Z $%*+\-./:]*$/.test(s.text)?'alnum':'byte',text:s.text}));}
  // ---------- Muster ----------
  function Grid(v){this.v=v;this.size=v*4+17;this.m=new Uint8Array(this.size*this.size);this.f=new Uint8Array(this.size*this.size);}
  Grid.prototype.set=function(x,y,d){const i=y*this.size+x;this.m[i]=d?1:0;this.f[i]=1;};
  Grid.prototype.functionPatterns=function(){const n=this.size;
    for(let i=0;i<n;i++){this.set(6,i,i%2===0);this.set(i,6,i%2===0);}
    const finder=(cx,cy)=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy)),x=cx+dx,y=cy+dy;if(x>=0&&x<n&&y>=0&&y<n)this.set(x,y,d!==2&&d!==4);}};
    finder(3,3);finder(n-4,3);finder(3,n-4);
    const ap=alignPos(this.v),na=ap.length;
    for(let i=0;i<na;i++)for(let j=0;j<na;j++){if(i===0&&j===0||i===0&&j===na-1||i===na-1&&j===0)continue;
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)this.set(ap[i]+dx,ap[j]+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);}
    this.format(0,0);this.version();};
  Grid.prototype.format=function(e,mask){const n=this.size,data=ECLBITS[e]<<3|mask;let r=data;for(let i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);
    const bits=(data<<10|r)^0x5412,g=i=>(bits>>>i)&1;
    for(let i=0;i<=5;i++)this.set(8,i,g(i));this.set(8,7,g(6));this.set(8,8,g(7));this.set(7,8,g(8));for(let i=9;i<15;i++)this.set(14-i,8,g(i));
    for(let i=0;i<8;i++)this.set(n-1-i,8,g(i));for(let i=8;i<15;i++)this.set(8,n-15+i,g(i));this.set(8,n-8,1);};
  Grid.prototype.version=function(){if(this.v<7)return;let r=this.v;for(let i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1F25);const bits=this.v<<12|r;
    for(let i=0;i<18;i++){const b=(bits>>>i)&1,a=this.size-11+i%3,c=Math.floor(i/3);this.set(a,c,b);this.set(c,a,b);}};
  /* Reihenfolge der Daten-Module (Zickzack von rechts unten) */
  Grid.prototype.order=function(){const n=this.size,o=[];
    for(let right=n-1;right>=1;right-=2){if(right===6)right=5;
      for(let vert=0;vert<n;vert++)for(let j=0;j<2;j++){const x=right-j,up=((right+1)&2)===0,y=up?n-1-vert:vert;if(!this.f[y*n+x])o.push(y*n+x);}}
    return o;};
  const MASKS=[(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,(x,y)=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,
    (x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0];
  function applyMask(g,k){const n=g.size,fn=MASKS[k];for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;if(!g.f[i]&&fn(x,y))g.m[i]^=1;}}
  function penalty(g){const n=g.size,m=g.m;let p=0;
    const line=get=>{let run=1,prev=get(0);const h=[];   // Läufe zählen
      for(let i=1;i<=n;i++){const c=i<n?get(i):-1;if(c===prev)run++;else{if(run>=5)p+=run-2;h.push([prev,run]);run=1;prev=c;}}
      // 1:1:3:1:1 mit 4 hellen Modulen davor oder danach
      for(let i=2;i+2<h.length;i++){const [c,r]=h[i];if(c!==1||r%3)continue;const u=r/3;
        if(h[i-1][1]===u&&h[i+1][1]===u&&h[i-2][0]===1&&h[i-2][1]===u&&h[i+2][0]===1&&h[i+2][1]===u){
          const before=i-3<0?4:h[i-3][1],after=i+3>=h.length?4:h[i+3][1];if(before>=4*u||after>=4*u)p+=40;}}};
    for(let y=0;y<n;y++)line(x=>m[y*n+x]);for(let x=0;x<n;x++)line(y=>m[y*n+x]);
    for(let y=0;y+1<n;y++)for(let x=0;x+1<n;x++){const c=m[y*n+x];if(c===m[y*n+x+1]&&c===m[(y+1)*n+x]&&c===m[(y+1)*n+x+1])p+=3;}
    let dark=0;for(let i=0;i<m.length;i++)dark+=m[i];const k=Math.ceil(Math.abs(dark*20-m.length*10)/m.length)-1;p+=Math.max(0,k)*10;
    return p;}
  function encode(input,opt){opt=opt||{};const segs=toSegs(input);const minV=opt.minV||1,maxV=opt.maxV||40;
    const len=v=>segs.reduce((s,g)=>s+segBits(g,v).length,0);
    const fits=(v,e)=>len(v)<=dataCw(v,e)*8;
    let v=0,e=ECL.M;const want=opt.ecl||'auto';
    if(want==='auto'){   // kleinste Version mit L, dort M nehmen, wenn es noch passt (Vorschlag: so wenig Module wie möglich, aber gute Fehlerkorrektur)
      for(let t=minV;t<=maxV;t++)if(fits(t,ECL.L)){v=t;e=fits(t,ECL.M)?ECL.M:ECL.L;break;}}
    else{e=ECL[want]!=null?ECL[want]:ECL.M;for(let t=minV;t<=maxV;t++)if(fits(t,e)){v=t;break;}}
    if(!v)throw new Error('QR: zu lang');
    const bits=[];for(const g of segs)bits.push(...segBits(g,v));
    const cap=dataCw(v,e)*8;for(let i=0;i<4&&bits.length<cap;i++)bits.push(0);while(bits.length%8)bits.push(0);
    const data=[];for(let i=0;i<bits.length;i+=8){let b=0;for(let j=0;j<8;j++)b=b<<1|bits[i+j];data.push(b);}
    for(let p=0xEC;data.length<cap/8;p^=0xEC^0x11)data.push(p);
    // Blöcke und Prüfbytes
    const nb=BLK[e][v],ecl=ECC[e][v],raw=Math.floor(rawModules(v)/8),nShort=nb-raw%nb,shortLen=Math.floor(raw/nb),dv=rsDivisor(ecl),blocks=[];
    for(let i=0,k=0;i<nb;i++){const dl=shortLen-ecl+(i<nShort?0:1),d=data.slice(k,k+dl);k+=dl;blocks.push([d,rsRemainder(d,dv)]);}
    const out=[];const maxD=shortLen-ecl+1;
    for(let i=0;i<maxD;i++)for(const [d] of blocks)if(i<d.length)out.push(d[i]);
    for(let i=0;i<ecl;i++)for(const b of blocks)out.push(b[1][i]);
    const g=new Grid(v);g.functionPatterns();const ord=g.order();
    for(let i=0;i<ord.length;i++){const byte=out[i>>>3];g.m[ord[i]]=byte===undefined?0:(byte>>>(7-(i&7)))&1;}
    let best=opt.mask!=null?opt.mask:-1,bestP=Infinity;
    if(best<0)for(let k=0;k<8;k++){applyMask(g,k);g.format(e,k);const pp=penalty(g);if(pp<bestP){bestP=pp;best=k;}applyMask(g,k);}
    applyMask(g,best);g.format(e,best);
    return{size:g.size,version:v,ecl:'LMQH'[e],mask:best,m:g.m};}
  function toCanvas(qr,px,quiet){px=px||8;quiet=quiet==null?4:quiet;const n=qr.size,w=(n+quiet*2)*px,c=document.createElement('canvas');c.width=c.height=w;
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,w);x.fillStyle='#000';
    for(let y=0;y<n;y++)for(let i=0;i<n;i++)if(qr.m[y*n+i])x.fillRect((i+quiet)*px,(y+quiet)*px,px,px);return c;}
  const toDataURL=(qr,px,quiet)=>toCanvas(qr,px,quiet).toDataURL('image/png');

  // ================= Lesen =================
  /* Graustufen → schwarz/weiß mit örtlicher Schwelle (Mittelwert in einem Fenster, über ein Summen-Bild) */
  function gray(img){const {data,width:w,height:h}=img,g=new Uint8Array(w*h);for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=(data[j]*77+data[j+1]*150+data[j+2]*29)>>8;return g;}
  function binLocal(g,w,h){const I=new Uint32Array((w+1)*(h+1));
    for(let y=0;y<h;y++){let s=0;for(let x=0;x<w;x++){s+=g[y*w+x];I[(y+1)*(w+1)+x+1]=I[y*(w+1)+x+1]+s;}}
    const r=Math.max(8,Math.round(Math.min(w,h)/14)),b=new Uint8Array(w*h);
    for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1);
      const sum=I[y1*(w+1)+x1]-I[y0*(w+1)+x1]-I[y1*(w+1)+x0]+I[y0*(w+1)+x0],cnt=(x1-x0)*(y1-y0),mean=sum/cnt;
      b[y*w+x]=g[y*w+x]<mean*0.92-2?1:0;}}   // Vorschlag: 8 % unter dem Mittel = dunkel
    return b;}
  function binGlobal(g){let mn=255,mx=0;for(const v of g){if(v<mn)mn=v;if(v>mx)mx=v;}const t=(mn+mx)/2,b=new Uint8Array(g.length);for(let i=0;i<g.length;i++)b[i]=g[i]<t?1:0;return b;}
  /* Suchmuster (die drei großen Quadrate): Läufe dunkel-hell-dunkel-hell-dunkel im Verhältnis 1:1:3:1:1 */
  function ratioOk(c){let t=0;for(const v of c){if(!v)return false;t+=v;}if(t<7)return false;const u=t/7,d=u*0.7;
    return Math.abs(u-c[0])<d&&Math.abs(u-c[1])<d&&Math.abs(3*u-c[2])<3*d&&Math.abs(u-c[3])<d&&Math.abs(u-c[4])<d;}
  function crossRuns(b,w,h,x,y,dx,dy,maxC){   // Läufe durch (x,y) entlang einer Richtung zählen, Mitte muss dunkel sein
    const at=(i)=>{const X=Math.round(x+dx*i),Y=Math.round(y+dy*i);return X>=0&&X<w&&Y>=0&&Y<h?b[Y*w+X]:-1;};
    if(at(0)!==1)return null;const c=[0,0,0,0,0];let i=0;
    while(at(i)===1){c[2]++;i--;}while(at(i)===0&&c[1]<=maxC){c[1]++;i--;}while(at(i)===1&&c[0]<=maxC){c[0]++;i--;}
    const lo=i;i=1;while(at(i)===1){c[2]++;i++;}while(at(i)===0&&c[3]<=maxC){c[3]++;i++;}while(at(i)===1&&c[4]<=maxC){c[4]++;i++;}
    if(!ratioOk(c))return null;
    const start=lo+1+c[0]+c[1],end=i-1-c[4]-c[3];return{c,mid:(start+end)/2,tot:c.reduce((a,b)=>a+b,0)};}
  function findFinders(b,w,h){const cand=[];const step=Math.max(1,Math.floor(h/240));
    for(let y=0;y<h;y+=step){const c=[0,0,0,0,0];let s=0;   // s: welcher Lauf gerade gezählt wird (0, 2, 4 dunkel; 1, 3 hell)
      for(let x=0;x<=w;x++){const v=x<w?b[y*w+x]:0;
        if(v===1){if(s&1)s++;c[s]++;continue;}
        if(s&1){c[s]++;continue;}
        if(s<4){if(s===0&&c[0]===0)continue;s++;c[s]++;continue;}
        if(ratioOk(c))tryAt(x-c[4]-c[3]-c[2]/2,y,c);
        c[0]=c[2];c[1]=c[3];c[2]=c[4];c[3]=1;c[4]=0;s=3;}}
    function tryAt(cx,cy,c){const tot=c.reduce((a,b)=>a+b,0),mc=tot;
      const v=crossRuns(b,w,h,Math.round(cx),cy,0,1,mc);if(!v)return;const ny=cy+v.mid;
      const hh=crossRuns(b,w,h,Math.round(cx),Math.round(ny),1,0,mc);if(!hh)return;const nx=Math.round(cx)+hh.mid;
      const d=crossRuns(b,w,h,Math.round(nx),Math.round(ny),1,1,mc);if(!d)return;   // Diagonale
      const ms=(hh.tot+v.tot)/14;
      for(const q of cand)if(Math.abs(q.x-nx)<ms*2&&Math.abs(q.y-ny)<ms*2&&Math.abs(q.ms-ms)<ms*.6){q.x=(q.x*q.n+nx)/(q.n+1);q.y=(q.y*q.n+ny)/(q.n+1);q.ms=(q.ms*q.n+ms)/(q.n+1);q.n++;return;}
      cand.push({x:nx,y:ny,ms,n:1});}
    return cand;}
  function triples(cand){const c=cand.filter(q=>q.n>=2).sort((a,b)=>b.n-a.n).slice(0,10);if(c.length<3)return[];const out=[];
    for(let i=0;i<c.length;i++)for(let j=i+1;j<c.length;j++)for(let k=j+1;k<c.length;k++){const t=[c[i],c[j],c[k]];
      const ms=t.map(q=>q.ms),mx=Math.max(...ms),mn=Math.min(...ms);if(mx>mn*1.6)continue;
      const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),s=[[d(t[1],t[2]),0],[d(t[0],t[2]),1],[d(t[0],t[1]),2]].sort((a,b)=>a[0]-b[0]);
      const [a,bb,cc]=s;if(a[0]<mn*8)continue;const ratio=bb[0]/a[0],hyp=cc[0]/Math.hypot(a[0],bb[0]);
      if(ratio>1.5||Math.abs(hyp-1)>.15)continue;
      const tl=t[cc[1]],o=t.filter((_,q)=>q!==cc[1]);let tr=o[0],bl=o[1];
      if((tr.x-tl.x)*(bl.y-tl.y)-(tr.y-tl.y)*(bl.x-tl.x)<0){const z=tr;tr=bl;bl=z;}
      out.push({tl,tr,bl,score:(ratio-1)+Math.abs(hyp-1)*3+(mx/mn-1)});}
    return out.sort((a,b)=>a.score-b.score).slice(0,4);}
  /* Perspektive aus 4 Punktpaaren (Modul-Koordinaten → Bildpunkte) */
  function homography(src,dst){const A=[],B=[];
    for(let i=0;i<4;i++){const [x,y]=src[i],[u,v]=dst[i];A.push([x,y,1,0,0,0,-u*x,-u*y]);B.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);B.push(v);}
    for(let c=0;c<8;c++){let p=c;for(let r=c+1;r<8;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;
      [A[c],A[p]]=[A[p],A[c]];[B[c],B[p]]=[B[p],B[c]];if(Math.abs(A[c][c])<1e-12)return null;
      for(let r=0;r<8;r++)if(r!==c){const f=A[r][c]/A[c][c];if(!f)continue;for(let k=c;k<8;k++)A[r][k]-=f*A[c][k];B[r]-=f*B[c];}}
    const h=B.map((v,i)=>v/A[i][i]);
    return(x,y)=>{const z=h[6]*x+h[7]*y+1;return[(h[0]*x+h[1]*y+h[2])/z,(h[3]*x+h[4]*y+h[5])/z];};}
  function findAlign(b,w,h,ex,ey,ms){   // kleines Ausrichtungs-Quadrat nahe der erwarteten Stelle suchen
    let best=null;const R=Math.round(ms*5);
    const run=(x,y,dx,dy)=>{let n=0;while(n<ms*3){const X=Math.round(x+dx*(n+1)),Y=Math.round(y+dy*(n+1));if(X<0||X>=w||Y<0||Y>=h||!b[Y*w+X])break;n++;}return n;};
    for(let r=0;r<=R;r+=1)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
      const x=Math.round(ex+dx),y=Math.round(ey+dy);if(x<1||y<1||x>=w-1||y>=h-1||!b[y*w+x])continue;
      const l=run(x,y,-1,0),rr=run(x,y,1,0),u=run(x,y,0,-1),d=run(x,y,0,1),cw=l+rr+1,ch=u+d+1;
      if(cw<ms*.4||cw>ms*1.7||ch<ms*.4||ch>ms*1.7)continue;
      const cx=x+(rr-l)/2,cy=y+(d-u)/2;
      const light=(dx2,dy2)=>{let n=0,k=0;for(let t=1;t<=ms*1.8;t++){const X=Math.round(cx+dx2*(ms*.5+t)),Y=Math.round(cy+dy2*(ms*.5+t));if(X<0||X>=w||Y<0||Y>=h)return 0;if(!b[Y*w+X])n++;else if(n>0){k=1;break;}}return n>=ms*.4&&n<=ms*1.7&&k?1:0;};
      if(light(1,0)+light(-1,0)+light(0,1)+light(0,-1)<4)continue;
      best={x:cx,y:cy};return best;}
    return best;}
  function sampleGrid(b,w,h,map,n){const g=new Uint8Array(n*n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){const [u,v]=map(x+.5,y+.5),X=Math.round(u),Y=Math.round(v);g[y*n+x]=X>=0&&X<w&&Y>=0&&Y<h?b[Y*w+X]:0;}return g;}
  const FMT=[];for(let e=0;e<4;e++)for(let k=0;k<8;k++){const data=ECLBITS[e]<<3|k;let r=data;for(let i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);FMT.push([(data<<10|r)^0x5412,e,k]);}
  const pop=x=>{let c=0;while(x){c+=x&1;x>>>=1;}return c;};
  function readFormat(g,n){const at=(x,y)=>g[y*n+x];let a=0,b2=0;
    for(let i=0;i<=5;i++)a|=at(8,i)<<i;a|=at(8,7)<<6;a|=at(8,8)<<7;a|=at(7,8)<<8;for(let i=9;i<15;i++)a|=at(14-i,8)<<i;
    for(let i=0;i<8;i++)b2|=at(n-1-i,8)<<i;for(let i=8;i<15;i++)b2|=at(8,n-15+i)<<i;
    let best=null,bd=99;for(const f of FMT){const d=Math.min(pop(f[0]^a),pop(f[0]^b2));if(d<bd){bd=d;best=f;}}return bd<=3?best:null;}
  function decodeGrid(g,n){const v=(n-17)/4;if(v<1||v>40||v%1)return null;const f=readFormat(g,n);if(!f)return null;const [,e,mask]=f;
    const G2=new Grid(v);G2.functionPatterns();const ord=G2.order(),fn=MASKS[mask];
    const raw=Math.floor(rawModules(v)/8),bytes=new Uint8Array(raw);
    for(let i=0;i<raw*8;i++){const p=ord[i],x=p%n,y=(p-x)/n;const bit=g[p]^(fn(x,y)?1:0);if(bit)bytes[i>>>3]|=1<<(7-(i&7));}
    const nb=BLK[e][v],ecl=ECC[e][v],nShort=nb-raw%nb,shortLen=Math.floor(raw/nb),blocks=[];
    for(let i=0;i<nb;i++)blocks.push({dl:shortLen-ecl+(i<nShort?0:1),cw:[]});
    let k=0;const maxD=shortLen-ecl+1;
    for(let i=0;i<maxD;i++)for(const bl of blocks)if(i<bl.dl)bl.cw.push(bytes[k++]);
    for(let i=0;i<ecl;i++)for(const bl of blocks)bl.cw.push(bytes[k++]);
    const data=[];for(const bl of blocks){const cw=Uint8Array.from(bl.cw);if(!rsCorrect(cw,ecl))return null;for(let i=0;i<bl.dl;i++)data.push(cw[i]);}
    return parseData(data,v);}
  function parseData(data,v){let p=0;const bit=n=>{let r=0;for(let i=0;i<n;i++){const by=data[p>>>3];if(by===undefined)return-1;r=r<<1|((by>>>(7-(p&7)))&1);p++;}return r;};
    let out='',bytes=[];const flush=()=>{if(bytes.length){try{out+=decodeURIComponent(escape(String.fromCharCode(...bytes)));}catch(e){out+=String.fromCharCode(...bytes);}bytes=[];}};
    while(p+4<=data.length*8){const mode=bit(4);if(mode<=0)break;
      if(mode===4){const n=bit(cntBits('byte',v));for(let i=0;i<n;i++)bytes.push(bit(8));}
      else if(mode===2){flush();let n=bit(cntBits('alnum',v));while(n>=2){const x=bit(11);out+=ALNUM[Math.floor(x/45)]+ALNUM[x%45];n-=2;}if(n)out+=ALNUM[bit(6)];}
      else if(mode===1){flush();let n=bit(cntBits('num',v));while(n>=3){out+=String(bit(10)).padStart(3,'0');n-=3;}if(n===2)out+=String(bit(7)).padStart(2,'0');else if(n===1)out+=String(bit(4));}
      else if(mode===7){const b0=bit(8);if((b0&0x80)!==0)bit((b0&0x40)?16:8);}   // ECI überspringen
      else return null;}
    flush();return out;}
  function decodeBin(b,w,h){const cand=findFinders(b,w,h);
    for(const t of triples(cand)){const {tl,tr,bl}=t;
      /* Modulgröße entlang der Verbindungslinie messen (bei gedrehtem Code sind waagerechte Läufe länger) */
      const along=(a,b2)=>{const L=Math.hypot(b2.x-a.x,b2.y-a.y),dx=(b2.x-a.x)/L,dy=(b2.y-a.y)/L,r=crossRuns(b,w,h,Math.round(a.x),Math.round(a.y),dx,dy,a.ms*4);return r?r.tot/7:a.ms;};
      const mt=(along(tl,tr)+along(tr,tl))/2,ml=(along(tl,bl)+along(bl,tl))/2,ms=(mt+ml)/2;
      const dt=Math.hypot(tr.x-tl.x,tr.y-tl.y)/mt,dl=Math.hypot(bl.x-tl.x,bl.y-tl.y)/ml;let n0=Math.round((dt+dl)/2)+7;
      const r=n0&3;if(r===0)n0++;else if(r===2)n0--;else if(r===3)n0-=2;
      for(const n of [n0,n0+4,n0-4]){if(n<21||n>177)continue;
        const src=[[3.5,3.5],[n-3.5,3.5],[3.5,n-3.5]],dst=[[tl.x,tl.y],[tr.x,tr.y],[bl.x,bl.y]];
        const aff=homography(src.concat([[n-3.5,n-3.5]]),dst.concat([[tr.x+bl.x-tl.x,tr.y+bl.y-tl.y]]));if(!aff)continue;
        const maps=[];
        if(n>21){const [ex,ey]=aff(n-6.5,n-6.5),al=findAlign(b,w,h,ex,ey,ms);if(al){const hm=homography(src.concat([[n-6.5,n-6.5]]),dst.concat([[al.x,al.y]]));if(hm)maps.push(hm);}}
        maps.push(aff);
        for(const map of maps){const g=sampleGrid(b,w,h,map,n);let s=decodeGrid(g,n);if(s!=null)return s;
          const gt=new Uint8Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)gt[y*n+x]=g[x*n+y];s=decodeGrid(gt,n);if(s!=null)return s;}}}   // gespiegelt
    return null;}
  function decode(img){try{const w=img.width,h=img.height,g=gray(img);
      let s=decodeBin(binLocal(g,w,h),w,h);if(s!=null)return s;
      s=decodeBin(binGlobal(g),w,h);if(s!=null)return s;
      const inv=binLocal(g,w,h);for(let i=0;i<inv.length;i++)inv[i]^=1;return decodeBin(inv,w,h);   // helle Module auf dunklem Grund
    }catch(e){console.warn('qr',e);return null;}}
  window.MVZQR={encode,toCanvas,toDataURL,decode,_t:{rsCorrect,rsRemainder,rsDivisor,alignPos,dataCw,ECC,BLK}};
})();
