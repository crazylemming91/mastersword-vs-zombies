/* Welten 1 bis 6 bekommen ein eigenes Aussehen (Vorschlag, Themen vom Nutzer bestätigt):
   W1 Blumenwiese, W2 Tropenstrand, W3 Dschungel, W4 Vulkaninsel, W5 Kristallhöhle (unter der Erde), W6 Pirateninseln.
   Nur Aussehen: Boden- und Wasserfarben (über W.ground, W.sea, W.wallCol, W.treeDraw, W.miniCol im Kern), Himmel, Nebel, Licht,
   Deko (Blumen, Palmen, Lianen, Lavasteine, Kristalle, Stege, Wracks) und der Weltname oben im HUD.
   Spawner, Portale, Wege, Lager und Rätsel bleiben, wo sie sind. Große Deko kommt nur auf freie, breite Flächen.
   Andere Mods: G.shared.themen (THEMES, theme(), anchors(welt) = Baumkronen für den Lianen-Zombie, deco, glow(x,z)). */
MVZ.mod('themen',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const err=e=>console.error('Mod-Fehler',e);
  const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
  const TL=G.TILE;

  /* ================= Themen (alles Vorschlag) ================= */
  const THEMES=[
    {id:'wiese',name:'Blumenwiese',col:'#7ccf4a',
      hint:'Willkommen auf der Blumenwiese! Hier blüht es überall. Pass auf die Normalozombies auf.',
      sky:[1.02,1.02,.98],fog:null,light:[1.02,1.01,.96],
      mini:{G:'#6cc04a'}},
    {id:'strand',name:'Tropenstrand',col:'#f2d27a',
      hint:'Tropenstrand! Sand, Palmen und Neidzombies. Sie werfen dein Schwert weg.',
      sky:[.94,1.04,1.06],fog:null,light:[1.04,1.02,.96],
      sea:{tint:[.68,1.32,1.12],al:.72,plane:[.2,.74,.84],floor:[.95,.88,.62]},wallCol:[1.3,1.14,.84],
      mini:{G:'#8fcf5a',W:'#38c2cf'}},
    {id:'dschungel',name:'Dschungel',col:'#2f8a3a',
      hint:'Dschungel! Hohe Bäume, Lianen und Mannfreds. Ihre Witze machen dich wehrlos.',
      sky:[.82,.98,.8],fog:[44,150],light:[.9,1,.88],
      sea:{tint:[.62,.95,.55],al:.84,plane:[.18,.4,.2],floor:[.3,.32,.18]},
      mini:{G:'#3f7d2c',W:'#4d7a5a'}},
    {id:'vulkan',name:'Vulkaninsel',col:'#d8582f',
      hint:'Vulkaninsel! Lava ist tödlich. Hier gibt es Geisterzombies, sie werden unsichtbar.',
      sky:[1.12,.74,.6],fog:[36,150],light:[1.06,.92,.84],
      mini:{G:'#3a3436'}},
    {id:'hoehle',name:'Kristallhöhle',col:'#8a6cf0',
      hint:'Die Kristallhöhle! Ein Labyrinth unter der Erde. Die Kristalle leuchten dir den Weg. Hier wohnen die Big Zombies.',
      cave:true,skyTo:[.1,.08,.18],fog:[22,78],light:[.78,.74,.95],
      sea:{tint:[.5,.55,.95],al:.85,plane:[.12,.14,.35],floor:[.1,.08,.15]},wallCol:[.66,.6,.9],
      mini:{G:'#4a4560'}},
    {id:'piraten',name:'Pirateninseln',col:'#2a6f9a',
      hint:'Pirateninseln! Drei Zombiebosse warten, jeder auf seiner Insel. Im Meer schwimmen Haie: bleib an Land, auf Stegen und Wegen!',
      sky:[.92,1,1.06],fog:null,light:[1,1,1.02],lavaMsg:'Haie! Im Meer kannst du nicht schwimmen.',
      sea:{tint:[.42,.64,.8],al:1,tex:G.T_WASSER,plane:[.1,.3,.47],floor:[.05,.1,.15]},
      mini:{G:'#d9c27a',W:'#1f5f8a'}}];
  const here=()=>{const w=G.S&&G.S.world;return typeof w==='number'&&w>=0&&w<6&&G.WORLDS[w]&&G.WORLDS[w].theme?w:-1;};

  /* ================= Boden (über W.ground im Kern) ================= */
  // Abstand zum Wasser in Blöcken (0 = Wasser, bis 4), einmal pro Welt
  let dw=null,dwFor=null;
  function waterDist(){
    const W=G.W;if(dwFor===W.map&&dw)return dw;
    const X=G.WX,Z=G.WZ,d=new Uint8Array(X*Z).fill(9),q=[];
    for(let z=0;z<Z;z++)for(let x=0;x<X;x++){const t=W.map[z>>2][x>>2];if(t==='W'){d[z*X+x]=0;q.push(z*X+x);}}
    for(let z=0;z<Z;z++)for(const x of[0,X-1])if(d[z*X+x]>1){d[z*X+x]=1;q.push(z*X+x);}
    for(let x=0;x<X;x++)for(const z of[0,Z-1])if(d[z*X+x]>1){d[z*X+x]=1;q.push(z*X+x);}
    for(let h=0;h<q.length;h++){const i=q[h],x=i%X,z=(i-x)/X,n=d[i]+1;if(n>4)continue;
      for(const[dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz;if(nx<0||nz<0||nx>=X||nz>=Z)continue;const j=nz*X+nx;if(d[j]>n){d[j]=n;q.push(j);}}}
    dw=d;dwFor=W.map;return d;
  }
  const wd=(bx,bz)=>{const d=waterDist();return bx<0||bz<0||bx>=G.WX||bz>=G.WZ?0:d[bz*G.WX+bx];};
  const tileC=(tx,tz)=>{const m=G.W.map;return tz<0||tz>=m.length||tx<0||tx>=m[0].length?'W':m[tz][tx];};
  // Steg: schmaler Landweg (eine Kachel breit) zwischen Wasser
  function isSteg(tx,tz){if(tileC(tx,tz)!=='G')return false;return(tileC(tx-1,tz)==='W'&&tileC(tx+1,tz)==='W')||(tileC(tx,tz-1)==='W'&&tileC(tx,tz+1)==='W');}
  const GROUND=[
    (t,bx,bz,v)=>t==='G'?[[v*1.04,v*1.1,v*.84],G.T_GRASS,G.T_SIDE,[.95,1,.9]]:null,
    (t,bx,bz,v)=>{if(t==='S')return null;
      if(t==='G'){const d=wd(bx,bz),f=.94+.12*G.hash(bx*.37,bz*.41);
        if(d<=1)return[[v*1.28,v*1.12,v*.8],G.T_STEIN,G.T_STEIN,[1.18,1.02,.74]];
        if(d<=2)return[[v*1.55*f,v*1.38*f,v*.98*f],G.T_STEIN,G.T_STEIN,[1.35,1.18,.84]];
        return[[v*.86,v*1.12,v*.66],G.T_GRASS,G.T_SIDE,[1,1,.9]];}
      if(t==='H'||'^v<>'.includes(t))return[[v*1.32,v*1.16,v*.86],G.T_STEIN,G.T_STEIN,[1.22,1.06,.8]];return null;},
    (t,bx,bz,v)=>{const a=G.hash(bx*.21,bz*.23);if(t==='G')return[a<.12?[v*.36,v*.48,v*.28]:[v*.44,v*.64,v*.38],G.T_GRASS,G.T_SIDE,[.62,.7,.56]];if(t==='H')return[[v*.66,v*.86,v*.56],G.T_GRASS,G.T_SIDE,[.72,.8,.66]];return null;},
    (t,bx,bz,v)=>{if(t==='S')return null;const a=G.hash(bx*.31,bz*.29);
      if(t==='G'){if(a<.06)return[[v*.62,v*.4,v*.34],G.T_STEIN,G.T_STEIN,[.36,.3,.3]];return[[v*.44,v*.4,v*.42],G.T_STEIN,G.T_STEIN,[.36,.3,.3]];}
      return[[v*.56,v*.46,v*.44],G.T_STEIN,G.T_STEIN,[.4,.33,.32]];},
    (t,bx,bz,v)=>{if(t==='S')return null;const a=G.hash(bx*.53,bz*.47);
      if(a<.025)return[[.55,1.25,1.45],G.T_STEIN,G.T_STEIN,[.5,.46,.66]];
      return[[v*.5,v*.46,v*.66],G.T_STEIN,G.T_STEIN,[.5,.46,.66]];},
    (t,bx,bz,v)=>{if(t==='S')return null;
      if(t==='G'){if(isSteg(bx>>2,bz>>2))return[[v*.95,v*.72,v*.5],G.T_ERDE,G.T_ERDE,[.7,.52,.38]];
        const d=wd(bx,bz);if(d<=2)return[[v*1.45,v*1.3,v*.94],G.T_STEIN,G.T_STEIN,[1.2,1.04,.76]];
        return[[v*.84,v*.96,v*.66],G.T_GRASS,G.T_SIDE,[1,1,.9]];}
      return[[v*1.1,v*.98,v*.78],G.T_STEIN,G.T_STEIN,[.9,.8,.62]];}];

  /* ================= Bäume (über W.treeDraw im Kern) ================= */
  function palm(m,x,z,s,lean){
    s=s||1;const a=G.hash(x*.7,z*.3)*6.283,lx=Math.sin(a)*(lean||.9),lz=Math.cos(a)*(lean||.9),n=6,H=5.4*s,tr=[.55,.4,.25],tr2=[.48,.34,.2];
    let px=x,pz=z;
    for(let i=0;i<n;i++){const t=(i+1)/n,y0=i*H/n,y1=(i+1)*H/n,nx=x+lx*t*t,nz=z+lz*t*t,w=.26-.06*t;
      m.box(null,(px+nx)/2-w,y0,(pz+nz)/2-w,(px+nx)/2+w,y1+.05,(pz+nz)/2+w,i%2?tr:tr2);px=nx;pz=nz;}
    const top=H,gr=[.2,.55,.18],gr2=[.28,.66,.22];
    for(let k=0;k<7;k++){const b=k/7*6.283+a,mm=G.M.mul(G.M.tr(px,top,pz),G.M.mul(G.M.ry(b),G.M.rx(.42)));
      m.box(mm,-.32,-.06,0,.32,.06,1.6*s,k%2?gr:gr2);
      const m2=G.M.mul(G.M.tr(px+Math.sin(b)*1.45*s,top-.64*s,pz+Math.cos(b)*1.45*s),G.M.mul(G.M.ry(b),G.M.rx(.95)));
      m.box(m2,-.26,-.05,0,.26,.05,1.1*s,k%2?gr2:gr);}
    m.box(null,px-.3,top-.1,pz-.3,px+.3,top+.25,pz+.3,[.3,.6,.2]);
    for(let k=0;k<3;k++){const b=k*2.1+a;m.box(null,px+Math.sin(b)*.3-.15,top-.5,pz+Math.cos(b)*.3-.15,px+Math.sin(b)*.3+.15,top-.2,pz+Math.cos(b)*.3+.15,[.42,.28,.14]);}
  }
  function blossom(m,x,z){
    const lv=.92+.16*G.hash(x,z),pk=G.hash(x*.3,z*.9)<.5;
    m.box(null,x-.35,0,z-.35,x+.35,3.2,z+.35,G.hex('#7a4f2a'));
    const c1=pk?[1*lv,.62*lv,.76*lv]:[1*lv,.72*lv,.58*lv],c2=pk?[1*lv,.8*lv,.88*lv]:[1*lv,.84*lv,.72*lv],gr=[.3*lv,.62*lv,.26*lv];
    m.box(null,x-1.75,3,z-1.75,x+1.75,4.5,z+1.75,gr);m.box(null,x-1.8,4.2,z-1.8,x+1.8,4.75,z+1.8,c1);m.box(null,x-1.15,4.75,z-1.15,x+1.15,5.8,z+1.15,c2);
    for(let k=0;k<8;k++){const b=k*.785,r=1.78;m.box(null,x+Math.sin(b)*r-.14,3.2+((k*37)%10)/10,z+Math.cos(b)*r-.14,x+Math.sin(b)*r+.14,3.48+((k*37)%10)/10,z+Math.cos(b)*r+.14,k%2?c1:[1,.92,.4]);}
  }
  function jungleTree(m,x,z,s){
    s=s||1;const lv=.86+.2*G.hash(x,z),H=6.4*s,bark=[.36,.26,.17],bark2=[.3,.21,.14];
    m.box(null,x-.38,0,z-.38,x+.38,H,z+.38,bark);
    for(let k=0;k<4;k++){const b=k*1.571+.4,dx=Math.sin(b),dz=Math.cos(b);m.box(null,x+dx*.5-.14,0,z+dz*.5-.14,x+dx*.5+.14,1.1,z+dz*.5+.14,bark2);m.box(null,x+dx*.75-.1,0,z+dz*.75-.1,x+dx*.75+.1,.5,z+dz*.75+.1,bark2);}
    const g1=[.12*lv,.42*lv,.14*lv],g2=[.16*lv,.5*lv,.17*lv],g3=[.1*lv,.36*lv,.12*lv];
    m.box(null,x-2.6*s,H-.8,z-2.6*s,x+2.6*s,H+.6,z+2.6*s,g1);m.box(null,x-1.9*s,H+.6,z-1.9*s,x+1.9*s,H+1.5,z+1.9*s,g2);
    m.box(null,x+.6,H-1.2,z-3.1*s,x+2.4,H-.2,z-1.6,g3);m.box(null,x-3*s,H-1.1,z+.2,x-1.5,H-.1,z+2.2,g3);
    const vc=[.2,.48,.16];
    for(let k=0;k<7;k++){const b=k*.9+G.hash(x+k,z)*.6,r=1.7*s+.5*G.hash(z,x+k),vx=x+Math.sin(b)*r,vz=z+Math.cos(b)*r,len=1.8+2.4*G.hash(x*3+k,z*5);
      m.box(null,vx-.05,H-.8-len,vz-.05,vx+.05,H-.8,vz+.05,vc);
      if(k%2===0)m.box(null,vx-.14,H-.8-len*.6,vz-.04,vx+.14,H-.8-len*.6+.18,vz+.04,[.25,.6,.2]);}
    if(G.hash(x*.2,z*.7)<.5){const fx=x+.4,fz=z+.4;m.box(null,fx-.14,1.6,fz-.04,fx+.14,1.88,fz+.42,[.95,.3,.2]);}
  }

  /* ================= Welten einstellen ================= */
  THEMES.forEach((t,i)=>{const w=G.WORLDS[i];if(!w)return;
    w.theme=t.id;w.themeName=t.name;w.name='Welt '+(i+1)+': '+t.name;w.col=t.col;w.hint=t.hint;
    if(t.sea)w.sea=t.sea;if(t.wallCol)w.wallCol=t.wallCol;if(t.mini)w.miniCol=t.mini;if(t.lavaMsg)w.lavaMsg=t.lavaMsg;if(t.cave)w.roof=true;
    const gf=GROUND[i];w.ground=(tt,bx,bz,v,h)=>{try{return gf(tt,bx,bz,v,h);}catch(e){err(e);return null;}};
    if(i===0)w.treeDraw=(m,tr)=>{try{blossom(m,tr[0],tr[1]);return true;}catch(e){err(e);return false;}};
    if(i===1)w.xmasTree={r1:.42,y1:2.3,r2:.38,y2:3.9};
    if(i===2)w.xmasTree={r1:.55,y1:2.2,r2:.5,y2:3.6};
    if(i===1)w.treeDraw=(m,tr)=>{try{palm(m,tr[0],tr[1],1.05,.8);return true;}catch(e){err(e);return false;}};
    if(i===2)w.treeDraw=(m,tr)=>{try{jungleTree(m,tr[0],tr[1],1);return true;}catch(e){err(e);return false;}};
  });

  /* ================= Deko verteilen (in HOOK.solids, nach allen anderen Mods) ================= */
  let deco=null;          // {w, items:[...], anchors:[...], glows:[...], vents:[...], fins:[...]}
  const BUD={flowers:560,tufts:260,shells:90,ferns:260,pebbles:120,wallCry:300,floorCry:100,stal:170};   // Vorschlag: Mengen pro Welt (Handy)
  function rngOf(seed){let s=(seed*2654435761)>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
  function ctx(world){
    const W=G.W,LX=G.LX,no=[];
    for(const p of W.portals||[])no.push([p.x,p.z,4.6]);
    if(W.spawn)no.push([W.spawn.x,W.spawn.z,3.6]);
    for(const t of W.trees||[])no.push([t[0],t[1],2.6]);
    for(const s of W.spawners||[])no.push([s[0]*TL+2,s[1]*TL+2,s[3]==='big'?3.6:2.8]);
    for(const f of HOOK.interact){if(f===myInteract)continue;try{const r=f(world);if(r&&r.length)for(const e of r)if(e&&isFinite(e.x)&&isFinite(e.z))no.push([e.x,e.z,2.4]);}catch(e){}}
    let soc=null;try{const s=G.shared.soccer&&G.shared.soccer.spot;if(s)soc=s;}catch(e){}
    const sol=G.solids.filter(s=>!s.dead&&s.top>=.4&&!s.zOnly);
    const lev=(x,z)=>{const g=G.groundAt(x,z);return Math.abs(g)<.01?0:Math.abs(g-G.HIGH)<.01?G.HIGH:-1;};
    function okPoint(x,z,r,big){
      if(x<2||z<2||x>G.WX-2||z>G.WZ-2)return false;
      if(x<LX+(big?9:5)&&z>(big?48:50.5))return false;        // Lager und Platz vor dem Tor
      if(G.onPath&&G.onPath(x,z,r+.5))return false;
      for(const n of no)if(Math.hypot(n[0]-x,n[1]-z)<n[2]+r)return false;
      if(soc&&x>soc.x0-3-r&&x<soc.x1+3+r&&z>soc.z0-3-r&&z<soc.z1+3+r)return false;
      return true;}
    function tilesOk(x,z,rr,y0){
      for(let k=0;k<9;k++){const a=k*.785,px=k===8?x:x+Math.sin(a)*rr,pz=k===8?z:z+Math.cos(a)*rr;
        if(G.tileAt(px,pz)!=='G'||G.inLager(px,pz)||lev(px,pz)!==y0)return false;}
      return true;}
    function solidFree(x,z,r,mg){for(const s of sol)if(x+r+mg>s.x0&&x-r-mg<s.x1&&z+r+mg>s.z0&&z-r-mg<s.z1)return false;return true;}
    return{
      small(x,z,r){const y=lev(x,z);if(y<0||!okPoint(x,z,r,false)||!tilesOk(x,z,r+.15,y)||!solidFree(x,z,r,.15))return null;return y;},
      big(x,z,r){const y=lev(x,z);if(y<0||!okPoint(x,z,r,true)||!tilesOk(x,z,r+2.6,y)||!tilesOk(x,z,r+1.3,y)||!solidFree(x,z,r,1.6))return null;return y;},
      sea(x,z,r){if(x<-6||z<-6||x>G.WX+6||z>G.WZ+6)return false;for(let k=0;k<9;k++){const a=k*.785,px=k===8?x:x+Math.sin(a)*r,pz=k===8?z:z+Math.cos(a)*r;if(G.tileAt(px,pz)!=='W')return false;}return true;},
      addNo(x,z,r){no.push([x,z,r]);}};
  }
  function gen(world,add){
    const R=rngOf(world*97+13),C=ctx(world),it=[],an=[],gl=[],vt=[];
    const tryN=(n,f)=>{for(let i=0;i<n;i++)f(R()*G.WX,R()*G.WZ);};
    const solid=(x,z,r,top,k,o)=>{const s=add(x-r,z-r,x+r,z+r,top,o);s.thDeco=true;C.addNo(x,z,r+1.2);return s;};
    if(world===0){
      // Blumen in Flecken, Sonnenblumen, Pilzkreise, Grasbüschel
      const pal=[[1,.42,.62],[1,.86,.25],[.98,.98,1],[.7,.5,1],[.45,.62,1],[1,.55,.3]];
      let n=0;for(let p=0;p<500&&n<BUD.flowers;p++){const cx=R()*G.WX,cz=R()*G.WZ;if(C.small(cx,cz,1)===null)continue;const c=pal[Math.floor(R()*pal.length)],c2=pal[Math.floor(R()*pal.length)];
        const k=5+Math.floor(R()*7);for(let j=0;j<k&&n<BUD.flowers;j++){const x=cx+(R()-.5)*3.4,z=cz+(R()-.5)*3.4,y=C.small(x,z,.12);if(y===null)continue;it.push({k:'flower',x,z,y,c:j%3?c:c2,h:.3+R()*.35});n++;}}
      tryN(900,(x,z)=>{if(it.length>n+BUD.tufts)return;const y=C.small(x,z,.3);if(y!==null)it.push({k:'tuft',x,z,y,s:.5+R()*.5});});
      let sf=0;tryN(500,(x,z)=>{if(sf>=16)return;const y=C.big(x,z,.25);if(y===null)return;solid(x,z,.2,2.6);it.push({k:'sunflower',x,z,y,a:R()*6.283});sf++;});
      let mr=0;tryN(300,(x,z)=>{if(mr>=8)return;const y=C.small(x,z,1.2);if(y===null)return;for(let j=0;j<7;j++){const a=j/7*6.283;it.push({k:'shroom',x:x+Math.sin(a)*1.1,z:z+Math.cos(a)*1.1,y,s:.8+R()*.4});}mr++;});
      let bh=0;tryN(300,(x,z)=>{if(bh>=5)return;const y=C.big(x,z,.5);if(y===null)return;solid(x,z,.45,1.6);it.push({k:'hive',x,z,y});bh++;});
    }
    if(world===1){
      for(const t of G.W.trees||[])an.push({x:t[0],z:t[1],y:5.4});
      let pc=0;tryN(700,(x,z)=>{if(pc>=18)return;const y=C.big(x,z,.35);if(y===null)return;solid(x,z,.3,5);it.push({k:'palm',x,z,y,s:.85+R()*.35});an.push({x,z,y:5});pc++;});
      tryN(1400,(x,z)=>{if(it.length>pc+BUD.shells)return;if(wd(Math.floor(x),Math.floor(z))>2)return;const y=C.small(x,z,.2);if(y===null)return;it.push({k:R()<.25?'star':'shell',x,z,y,a:R()*6.283,c:R()<.5?[1,.86,.84]:[.98,.95,.86]});});
      let lg=0;tryN(400,(x,z)=>{if(lg>=10)return;if(wd(Math.floor(x),Math.floor(z))>2)return;const y=C.small(x,z,1);if(y===null)return;it.push({k:'drift',x,z,y,a:R()*3.14});lg++;});
      let um=0;tryN(500,(x,z)=>{if(um>=5)return;if(wd(Math.floor(x),Math.floor(z))>3)return;const y=C.big(x,z,.3);if(y===null)return;solid(x,z,.15,2.4);it.push({k:'umbrella',x,z,y,c:um%2?[.95,.35,.3]:[.25,.6,.95]});um++;});
    }
    if(world===2){
      for(const t of G.W.trees||[])an.push({x:t[0],z:t[1],y:5.8});
      let jt=0;tryN(1600,(x,z)=>{if(jt>=28)return;const y=C.big(x,z,.4);if(y===null)return;solid(x,z,.38,6);const s=.9+R()*.3;it.push({k:'jtree',x,z,y,s});an.push({x,z,y:6.4*s-.6});jt++;});
      tryN(2500,(x,z)=>{if(it.length>jt+BUD.ferns)return;const y=C.small(x,z,.5);if(y!==null){const r=R();it.push({k:r<.6?'fern':r<.8?'leaf':'bloom',x,z,y,a:R()*6.283,s:.9+R()*.8});}});
      let rk=0;tryN(400,(x,z)=>{if(rk>=10)return;const y=C.big(x,z,.7);if(y===null)return;solid(x,z,.65,1.3);it.push({k:'mossrock',x,z,y,s:.6+R()*.3});rk++;});
      // Lianen zwischen nahen Bäumen (über Kopfhöhe)
      const L=[];for(let i=0;i<an.length;i++)for(let j=i+1;j<an.length;j++){const d=Math.hypot(an[i].x-an[j].x,an[i].z-an[j].z);if(d>5&&d<15)L.push([i,j,d]);}
      L.sort((a,b)=>a[2]-b[2]);const deg=new Uint8Array(an.length);
      for(const l of L){if(deg[l[0]]>=2||deg[l[1]]>=2)continue;deg[l[0]]++;deg[l[1]]++;it.push({k:'liana',a:an[l[0]],b:an[l[1]]});}
    }
    if(world===3){
      let lr=0;tryN(900,(x,z)=>{if(lr>=16)return;const y=C.big(x,z,.8);if(y===null)return;const s=.6+R()*.5;solid(x,z,s,1.2+s);it.push({k:'lavarock',x,z,y,s,a:R()*6.283});gl.push({x,z,y:y+.6,c:[1,.45,.12],r:1.6});lr++;});
      let dt=0;tryN(500,(x,z)=>{if(dt>=10)return;const y=C.big(x,z,.25);if(y===null)return;solid(x,z,.2,3);it.push({k:'deadtree',x,z,y,a:R()*6.283});dt++;});
      let vn=0;tryN(500,(x,z)=>{if(vn>=9)return;const y=C.small(x,z,.9);if(y===null)return;it.push({k:'vent',x,z,y});vt.push({x,z,y});C.addNo(x,z,2);vn++;});
      tryN(900,(x,z)=>{if(it.length>lr+dt+vn+BUD.pebbles)return;const y=C.small(x,z,.25);if(y!==null)it.push({k:R()<.3?'obsid':'ash',x,z,y,a:R()*6.283,s:.5+R()*.6});});
      it.push({k:'volcano',x:G.WX*.42,z:-46});
    }
    if(world===4){
      // Kristalle wachsen aus den Mauern und am Boden an den Mauern
      const segs=(MVZ.walls||[]).slice(),cols=[[.35,1.5,1.75],[1.55,.45,1.65],[.95,.55,1.85],[.45,1.6,.95]];let nc=0,nf=0;
      for(let i=0;i<segs.length*4&&nc<BUD.wallCry;i++){const s=segs[Math.floor(R()*segs.length)];if(!s)break;const lx=s.x1-s.x0>s.z1-s.z0,len=lx?s.x1-s.x0:s.z1-s.z0;if(len<1.5)continue;
        const u=.6+R()*(len-1.2),side=R()<.5?-1:1,x=lx?s.x0+u:(side<0?s.x0:s.x1),z=lx?(side<0?s.z0:s.z1):s.z0+u;if(G.inLager(x,z)||x<G.LX+3&&z>50)continue;
        const y=.3+R()*2.2,c=cols[Math.floor(R()*cols.length)];it.push({k:'wcry',x,z,y,nx:lx?0:side,nz:lx?side:0,c,s:.5+R()*.6});nc++;
        if(nc%2===0)gl.push({x:x+(lx?0:side*.6),z:z+(lx?side*.6:0),y,c,r:1.3,wall:1});}
      for(let i=0;i<segs.length*3&&nf<BUD.floorCry;i++){const s=segs[Math.floor(R()*segs.length)];if(!s)break;const lx=s.x1-s.x0>s.z1-s.z0,len=lx?s.x1-s.x0:s.z1-s.z0;if(len<1.5)continue;
        const u=.5+R()*(len-1),side=R()<.5?-1:1,x=lx?s.x0+u:(side<0?s.x0-.45:s.x1+.45),z=lx?(side<0?s.z0-.45:s.z1+.45):s.z0+u;
        const y=C.small(x,z,.15);if(y===null)continue;const c=cols[Math.floor(R()*cols.length)];it.push({k:'fcry',x,z,y,c,s:.8+R()*.8,a:R()*6.283});gl.push({x,z,y:.5,c,r:1.6});nf++;}
      tryN(600,(x,z)=>{if(it.length>nc+nf+40)return;const y=C.small(x,z,.2);if(y!==null)it.push({k:'gshroom',x,z,y,s:.6+R()*.6});});
      for(let i=0;i<BUD.stal;i++){const x=-10+R()*(G.WX+20),z=-10+R()*(G.WZ+20);it.push({k:'stal',x,z,h:.6+R()*2.4,c:R()<.12?cols[Math.floor(R()*cols.length)]:null});}
      it.push({k:'ceiling'});
    }
    if(world===5){
      let pc=0;tryN(700,(x,z)=>{if(pc>=12)return;const y=C.big(x,z,.35);if(y===null)return;solid(x,z,.3,5);it.push({k:'palm',x,z,y,s:.8+R()*.3});pc++;});
      let bc=0;tryN(700,(x,z)=>{if(bc>=12)return;if(wd(Math.floor(x),Math.floor(z))>3)return;const y=C.big(x,z,.4);if(y===null)return;solid(x,z,.4,1.1);it.push({k:R()<.6?'barrel':'crate',x,z,y,a:R()*6.283});bc++;});
      let cn=0;tryN(700,(x,z)=>{if(cn>=5)return;if(wd(Math.floor(x),Math.floor(z))>2)return;const y=C.big(x,z,.5);if(y===null)return;solid(x,z,.45,.9);
        // Kanone zeigt zum nächsten Wasser
        let ba=0,bd=99;for(let k=0;k<16;k++){const a=k/16*6.283;for(let r=1;r<9;r++){if(G.tileAt(x+Math.sin(a)*r,z+Math.cos(a)*r)==='W'){if(r<bd){bd=r;ba=a;}break;}}}it.push({k:'cannon',x,z,y,a:ba});cn++;});
      let fl=0;tryN(600,(x,z)=>{if(fl>=4)return;const y=C.big(x,z,.2);if(y===null)return;solid(x,z,.12,5);it.push({k:'flag',x,z,y,c:fl%2?[.85,.2,.2]:[.12,.12,.14]});fl++;});
      tryN(1200,(x,z)=>{if(it.length>pc+bc+cn+fl+70)return;if(wd(Math.floor(x),Math.floor(z))>1)return;const y=C.small(x,z,.2);if(y!==null)it.push({k:'shell',x,z,y,a:R()*6.283,c:[1,.9,.86]});});
      // Stege: Pfosten und Bretter-Fugen auf schmalen Wegen
      const map=G.W.map;for(let tz=0;tz<map.length;tz++)for(let tx=0;tx<map[0].length;tx++)if(isSteg(tx,tz)){const x=tx*TL,z=tz*TL;if(G.inLager(x+2,z+2))continue;it.push({k:'steg',tx,tz,ns:tileC(tx-1,tz)==='W'&&tileC(tx+1,tz)==='W'});}
      // Wracks im Meer (weit weg vom Land, nur zum Anschauen)
      let wr=0;for(let i=0;i<500&&wr<3;i++){const x=-4+R()*(G.WX+8),z=-4+R()*(G.WZ+8);if(!C.sea(x,z,5.5))continue;if(it.some(o=>o.k==='wreck'&&Math.hypot(o.x-x,o.z-z)<30))continue;it.push({k:'wreck',x,z,a:R()*6.283,t:.18+R()*.15});wr++;}
      if(wr<3){const far=[[-14,30],[G.WX+14,20],[60,-14],[120,G.WZ+14]];for(const f of far){if(wr>=3)break;it.push({k:'wreck',x:f[0],z:f[1],a:R()*6.283,t:.2});wr++;}}
      // Leuchtturm auf einer Insel
      tryN(900,(x,z)=>{if(it.some(o=>o.k==='light'))return;if(wd(Math.floor(x),Math.floor(z))>4)return;const y=C.big(x,z,1.3);if(y===null)return;solid(x,z,1.2,8,'light',{opaque:true});it.push({k:'light',x,z,y});});
    }
    return{w:world,items:it,anchors:an,glows:gl,vents:vt};
  }
  function myInteract(){return [];}
  HOOK.solids.push((add,world)=>{
    deco=null;dw=null;dwFor=null;
    if(!(world>=0&&world<6)||!G.WORLDS[world]||!G.WORLDS[world].theme)return;
    try{deco=gen(world,add);}catch(e){err(e);deco=null;}
  });

  /* ================= Feste Deko zeichnen ================= */
  const box=(m,x0,y0,z0,x1,y1,z1,c,t)=>m.box(null,x0,y0,z0,x1,y1,z1,c,1,t);
  function drawItem(m,w,o){
    const x=o.x,z=o.z,y=o.y||0;
    switch(o.k){
      case 'flower':{const h=o.h,c=o.c;box(m,x-.03,y,z-.03,x+.03,y+h,z+.03,[.25,.6,.22]);box(m,x-.15,y+h,z-.06,x+.15,y+h+.1,z+.06,c);box(m,x-.06,y+h,z-.15,x+.06,y+h+.1,z+.15,c);m.top(x-.05,z-.05,x+.05,z+.05,y+h+.105,[1,.9,.3]);break;}
      case 'tuft':{const s=o.s,g=[.3,.68,.24];box(m,x-.2*s,y,z-.03,x+.2*s,y+.18*s,z+.03,g);box(m,x-.03,y,z-.2*s,x+.03,y+.26*s,z+.2*s,[.34,.74,.28]);break;}
      case 'sunflower':{const st=[.3,.6,.22];box(m,x-.06,y,z-.06,x+.06,y+2.3,z+.06,st);box(m,x-.36,y+.9,z-.04,x-.06,y+1.02,z+.04,st);box(m,x+.06,y+1.4,z-.04,x+.36,y+1.52,z+.04,st);
        const mm=G.M.mul(G.M.tr(x,y+2.45,z),G.M.ry(o.a));m.box(mm,-.42,-.42,0,.42,.42,.08,[1,.82,.15]);m.box(mm,-.55,-.18,.01,.55,.18,.07,[1,.75,.1]);m.box(mm,-.18,-.55,.01,.18,.55,.07,[1,.75,.1]);m.box(mm,-.22,-.22,.06,.22,.22,.12,[.42,.26,.12]);break;}
      case 'shroom':{const s=o.s;box(m,x-.04*s,y,z-.04*s,x+.04*s,y+.16*s,z+.04*s,[.95,.92,.85]);box(m,x-.13*s,y+.16*s,z-.13*s,x+.13*s,y+.24*s,z+.13*s,[.9,.2,.18]);m.top(x-.04*s,z-.08*s,x+.01*s,z-.03*s,y+.245*s,[1,1,1]);break;}
      case 'hive':{box(m,x-.06,y,z-.06,x+.06,y+.8,z+.06,[.45,.3,.18]);box(m,x-.4,y+.8,z-.35,x+.4,y+1.1,z+.35,[.95,.75,.3]);box(m,x-.35,y+1.1,z-.3,x+.35,y+1.35,z+.3,[.9,.68,.25]);box(m,x-.28,y+1.35,z-.24,x+.28,y+1.55,z+.24,[.95,.75,.3]);box(m,x-.08,y+.9,z+.35,x+.08,y+1,z+.37,[.2,.12,.05]);break;}
      case 'palm':palm(m,x,z,o.s);break;
      case 'shell':{const c=o.c,mm=G.M.mul(G.M.tr(x,y,z),G.M.ry(o.a));m.box(mm,-.12,0,-.09,.12,.06,.09,c);m.box(mm,-.08,.06,-.06,.08,.09,.06,c);break;}
      case 'star':{const c=[1,.5,.25],mm=G.M.mul(G.M.tr(x,y,z),G.M.ry(o.a));m.box(mm,-.22,0,-.05,.22,.04,.05,c);m.box(mm,-.05,0,-.22,.05,.04,.22,c);break;}
      case 'drift':{const mm=G.M.mul(G.M.tr(x,y,z),G.M.ry(o.a));m.box(mm,-.9,0,-.12,.9,.2,.12,[.72,.64,.52]);m.box(mm,.3,.05,.1,.36,.15,.45,[.66,.58,.48]);break;}
      case 'umbrella':{box(m,x-.05,y,z-.05,x+.05,y+2.3,z+.05,[.92,.9,.86]);const c=o.c,w2=[1,1,1];box(m,x-1.2,y+2.2,z-1.2,x+1.2,y+2.32,z+1.2,c);box(m,x-.8,y+2.32,z-.8,x+.8,y+2.44,z+.8,w2);box(m,x-.4,y+2.44,z-.4,x+.4,y+2.54,z+.4,c);
        box(m,x+.3,y,z+.5,x+1.5,y+.03,z+1.2,[.95,.85,.4]);break;}
      case 'jtree':jungleTree(m,x,z,o.s);break;
      case 'fern':{const s=o.s,g=[.18,.5,.16],g2=[.24,.6,.2];for(let k=0;k<5;k++){const mm=G.M.mul(G.M.tr(x,y,z),G.M.mul(G.M.ry(o.a+k*1.257),G.M.rx(-.9)));m.box(mm,-.08*s,0,-.02,.08*s,.75*s,.02,k%2?g:g2);}break;}
      case 'leaf':{const s=o.s;for(let k=0;k<3;k++){const mm=G.M.mul(G.M.tr(x,y,z),G.M.mul(G.M.ry(o.a+k*2.1),G.M.rx(-.55)));m.box(mm,-.03,0,-.03,.03,.6*s,.03,[.2,.45,.16]);m.box(mm,-.32*s,.55*s,-.02,.32*s,1.15*s,.02,k%2?[.16,.44,.15]:[.2,.52,.18]);}break;}
      case 'bloom':{const s=o.s;box(m,x-.03,y,z-.03,x+.03,y+.5*s,z+.03,[.2,.5,.18]);const mm=G.M.mul(G.M.tr(x,y+.5*s,z),G.M.ry(o.a));m.box(mm,-.16*s,0,-.16*s,.16*s,.1,.16*s,[.95,.28,.25]);m.box(mm,-.06,.1,-.06,.06,.16,.06,[1,.85,.2]);
        const m2=G.M.mul(G.M.tr(x,y,z),G.M.mul(G.M.ry(o.a+1),G.M.rx(-1.1)));m.box(m2,-.12*s,0,-.02,.12*s,.6*s,.02,[.16,.46,.14]);break;}
      case 'mossrock':{const s=o.s;box(m,x-.7*s,y-.1,z-.6*s,x+.7*s,y+.9*s,z+.6*s,[.42,.44,.4],G.T_STEIN);box(m,x-.5*s,y+.9*s,z-.4*s,x+.5*s,y+1.25*s,z+.45*s,[.4,.42,.38],G.T_STEIN);m.top(x-.72*s,z-.62*s,x+.4*s,z+.62*s,y+.91*s,[.25,.55,.2]);box(m,x-.5*s,y+1.25*s,z-.4*s,x+.2*s,y+1.3*s,z+.3*s,[.28,.6,.22]);break;}
      case 'liana':{const a=o.a,b=o.b,n=12,c=[.22,.46,.16],sag=1.4;for(let i=0;i<=n;i++){const t=i/n,px=lerp(a.x,b.x,t),pz=lerp(a.z,b.z,t),py=lerp(a.y,b.y,t)-Math.sin(t*Math.PI)*sag;box(m,px-.06,py-.06,pz-.06,px+.06,py+.06,pz+.06,c);
          if(i%3===1)box(m,px-.1,py-.2,pz-.03,px+.1,py-.06,pz+.03,[.3,.62,.22]);}break;}
      case 'lavarock':{const s=o.s,mm=G.M.mul(G.M.tr(x,y,z),G.M.ry(o.a)),r=[.2,.17,.17],r2=[.27,.22,.21],hot=[2.2,.75,.18];
        m.box(mm,-s,-.2,-s*.85,s,.9*s+.3,s*.85,r,1,G.T_STEIN);m.box(mm,-s*.7,.9*s+.3,-s*.6,s*.6,1.4*s+.4,s*.65,r2,1,G.T_STEIN);m.box(mm,-s*.3,1.4*s+.4,-s*.3,s*.25,1.7*s+.45,s*.3,r,1,G.T_STEIN);
        m.box(mm,-s*1.01,.3,-.05,s*1.01,.38,.05,hot);m.box(mm,-.04,.2,-s*.86,.04,.9*s+.25,s*.86,hot);m.box(mm,-s*.71,1.0*s+.3,-.04,s*.2,1.0*s+.36,s*.66,hot);break;}
      case 'deadtree':{const mm=G.M.mul(G.M.tr(x,y,z),G.M.ry(o.a)),c=[.16,.13,.12];m.box(mm,-.2,0,-.2,.2,2.8,.2,c);m.box(mm,-.07,1.6,-.07,.9,1.76,.07,c);m.box(mm,.75,1.6,-.07,.88,2.3,.07,c);m.box(mm,-.8,2.2,-.07,.07,2.34,.07,c);m.box(mm,-.07,2.5,-.6,.07,2.62,.07,c);break;}
      case 'vent':{const c=[.22,.18,.17];box(m,x-.9,y,z-.9,x+.9,y+.25,z+.9,c,G.T_STEIN);box(m,x-.6,y+.25,z-.6,x+.6,y+.4,z+.6,[.18,.15,.14],G.T_STEIN);m.top(x-.4,z-.4,x+.4,z+.4,y+.41,[2.4,.9,.2]);break;}
      case 'ash':{const s=o.s;m.top(x-.4*s,z-.3*s,x+.4*s,z+.3*s,y+.02,[.3,.29,.3]);break;}
      case 'obsid':{const s=o.s,mm=G.M.mul(G.M.tr(x,y,z),G.M.mul(G.M.ry(o.a),G.M.rz(.3)));m.box(mm,-.08*s,0,-.08*s,.08*s,.45*s,.08*s,[.1,.07,.14]);break;}
      case 'volcano':{const rk=[.24,.2,.2],rk2=[.3,.25,.24];for(let i=0;i<9;i++){const r=34-i*3.4,h=4+i*4.2;box(m,x-r,h-4.4,z-r*.8,x+r,h,z+r*.8,i%2?rk:rk2,G.T_STEIN);}
        box(m,x-4.2,38.6,z-3.4,x+4.2,39.2,z+3.4,[2.6,.95,.25]);
        for(let i=0;i<8;i++){const r=4.4+i*3.3;box(m,x-1.1+i*.3,39-i*4.2-4.4,z+r*.8-.3,x+1.1+i*.3,39-i*4.2,z+r*.8+.35,[2.3,.7,.16]);}break;}
      case 'wcry':{const s=o.s*1.25,c=o.c,nx=o.nx,nz=o.nz,ang=Math.atan2(nx,nz);
        if(o.y<1.4){const gx=x+nx*.7,gz=z+nz*.7;w.top(gx-.7,gz-.7,gx+.7,gz+.7,.03,[c[0]*.7,c[1]*.7,c[2]*.7],.14);}
        for(let k=0;k<3;k++){const tilt=.5+k*.35,b=ang+(k-1)*.6,mm=G.M.mul(G.M.tr(x,o.y+(k-1)*.12,z),G.M.mul(G.M.ry(b),G.M.rx(tilt)));const L=(.55+.25*((k+1)%2))*s;
          m.box(mm,-.09*s,-.09*s,0,.09*s,.09*s,L,k===1?c:[c[0]*.8,c[1]*.8,c[2]*.85]);m.box(mm,-.05*s,-.05*s,L,.05*s,.05*s,L+.14*s,[1.6,1.6,1.7]);}break;}
      case 'fcry':{const s=o.s,c=o.c;for(let k=0;k<4;k++){const b=o.a+k*1.6,tl=k?.45:.05,mm=G.M.mul(G.M.tr(x+Math.sin(b)*.12*k,y,z+Math.cos(b)*.12*k),G.M.mul(G.M.ry(b),G.M.rx(tl)));const L=(k?.55:.95)*s;
          m.box(mm,-.1*s,0,-.1*s,.1*s,L,.1*s,k?[c[0]*.8,c[1]*.8,c[2]*.85]:c);m.box(mm,-.05*s,L,-.05*s,.05*s,L+.16*s,.05*s,[1.6,1.6,1.7]);}
        w.top(x-.9,z-.9,x+.9,z+.9,y+.03,[c[0]*.8,c[1]*.8,c[2]*.8],.18);break;}
      case 'gshroom':{const s=o.s;box(m,x-.03*s,y,z-.03*s,x+.03*s,y+.18*s,z+.03*s,[.7,.75,.8]);box(m,x-.11*s,y+.18*s,z-.11*s,x+.11*s,y+.25*s,z+.11*s,[.3,1.3,1.4]);break;}
      case 'stal':{const h=o.h,c=o.c||[.26,.22,.32],tp=8;box(m,x-.35,tp-h*.5,z-.35,x+.35,tp,z+.35,c,o.c?undefined:G.T_STEIN);box(m,x-.18,tp-h,z-.18,x+.18,tp-h*.5,z+.18,c,o.c?undefined:G.T_STEIN);break;}
      case 'ceiling':{m.top(-40,-40,G.WX+40,G.WZ+40,8,[.2,.17,.26],1,G.T_STEIN);break;}
      case 'barrel':{const mm=G.M.mul(G.M.tr(x,y,z),G.M.ry(o.a)),c=[.55,.36,.2],b=[.3,.3,.32];m.box(mm,-.38,0,-.38,.38,1,.38,c);m.box(mm,-.4,.15,-.4,.4,.24,.4,b);m.box(mm,-.4,.76,-.4,.4,.85,.4,b);break;}
      case 'crate':{const mm=G.M.mul(G.M.tr(x,y,z),G.M.ry(o.a)),c=[.66,.48,.28],d=[.45,.3,.17];m.box(mm,-.4,0,-.4,.4,.8,.4,c);m.box(mm,-.42,.35,-.42,.42,.45,.42,d);m.box(mm,-.06,0,-.42,.06,.8,.42,d);break;}
      case 'cannon':{const mm=G.M.mul(G.M.tr(x,y,z),G.M.ry(o.a)),wd2=[.45,.3,.18],ir=[.2,.2,.22];m.box(mm,-.4,0,-.45,.4,.35,.45,wd2);for(const sx of[-.44,.4])m.box(mm,sx,0,-.32,sx+.04,.4,-.1,[.3,.2,.12]);
        const m2=G.M.mul(mm,G.M.mul(G.M.tr(0,.5,0),G.M.rx(-.18)));m.box(m2,-.17,-.17,-.5,.17,.17,.75,ir);m.box(m2,-.2,-.2,.62,.2,.2,.78,ir);m.box(m2,-.09,-.09,.78,.09,.09,.8,[.05,.05,.05]);break;}
      case 'flag':{box(m,x-.07,y,z-.07,x+.07,y+4.6,z+.07,[.45,.32,.2]);const c=o.c;box(m,x+.07,y+3.4,z-.03,x+1.7,y+4.4,z+.03,c);
        const k=c[0]>.5?[1,.9,.3]:[.95,.95,.95];for(const s of[-1,1]){const mm=G.M.mul(G.M.tr(x+.9,y+3.9,z),G.M.rz(s*.7));m.box(mm,-.05,-.36,-.05,.05,.36,.05,k);m.box(mm,-.12,s*.0-.36,-.05,.12,-.3,.05,k);}m.box(null,x+.78,y+4.12,z-.05,x+1.02,y+4.3,z+.05,k);break;}
      case 'steg':{const x0=o.tx*TL,z0=o.tz*TL,d=[.42,.28,.17],p=[.36,.24,.14];
        for(let i=1;i<8;i++){const q=i*.5;if(o.ns)m.top(x0+q-.03,z0,x0+q+.03,z0+TL,.02,d);else m.top(x0,z0+q-.03,x0+TL,z0+q+.03,.02,d);}
        for(const q of[.3,TL-.3]){if(o.ns){for(const ex of[x0-.15,x0+TL+.15])box(m,ex-.12,-1.4,z0+q-.12,ex+.12,.55,z0+q+.12,p);}else{for(const ez of[z0-.15,z0+TL+.15])box(m,x0+q-.12,-1.4,ez-.12,x0+q+.12,.55,ez+.12,p);}}
        break;}
      case 'wreck':{const mm=G.M.mul(G.M.tr(x,-.6,z),G.M.mul(G.M.ry(o.a),G.M.rz(o.t))),h=[.4,.27,.16],h2=[.33,.22,.13],dk=[.5,.36,.22];
        m.box(mm,-1.6,-1,-5,1.6,.9,4.4,h);m.box(mm,-1.2,-1,4.4,1.2,.9,5.6,h2);m.box(mm,-.6,-1,5.6,.6,.7,6.3,h2);m.box(mm,-1.7,.9,-5.1,1.7,1.15,4.5,dk);
        m.box(mm,-1.65,1.15,-5.1,1.65,1.9,-3.6,h2);m.box(mm,-.14,1.1,-.1,.14,8,.18,[.36,.25,.15]);m.box(mm,-1.8,6,-.05,1.8,6.18,.05,[.36,.25,.15]);
        m.box(mm,-1.6,3.4,.02,1.4,5.9,.08,[.86,.82,.7]);m.box(mm,-.4,3.1,.02,.6,3.4,.08,[.86,.82,.7]);
        m.box(mm,-1.66,-.2,-2.2,-1.6,.3,-1.6,[.08,.06,.05]);m.box(mm,-1.66,-.2,.8,-1.6,.3,1.4,[.08,.06,.05]);break;}
      case 'light':{const st=[.95,.95,.95],rd=[.85,.2,.18];for(let i=0;i<6;i++){const r=1.2-i*.08;box(m,x-r,y+i*1.1,z-r,x+r,y+(i+1)*1.1,z+r,i%2?rd:st);}
        box(m,x-.95,y+6.6,z-.95,x+.95,y+6.75,z+.95,[.2,.2,.22]);box(m,x-.6,y+6.75,z-.6,x+.6,y+7.5,z+.6,[1.8,1.6,.9]);box(m,x-.8,y+7.5,z-.8,x+.8,y+7.8,z+.8,rd);box(m,x-.3,y+7.8,z-.3,x+.3,y+8.1,z+.3,rd);
        box(m,x-.25,y,z+1.19,x+.25,y+1.6,z+1.22,[.35,.22,.12]);break;}
    }
  }
  HOOK.stat.push((m,w,world)=>{
    if(!deco||deco.w!==world||world!==G.S.world)return;
    for(const o of deco.items){try{drawItem(m,w,o);}catch(e){err(e);}}
    // Strand: Schaum an der Küste (W2 und W6)
    if(world===1||world===5){const X=G.WX,Z=G.WZ;for(let bz=0;bz<Z;bz++)for(let bx=0;bx<X;bx++){if(G.W.map[bz>>2][bx>>2]!=='W')continue;
      let land=false;for(const[dx,dz]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=bx+dx,nz=bz+dz;if(nx>=0&&nz>=0&&nx<X&&nz<Z&&G.W.map[nz>>2][nx>>2]!=='W'){land=true;break;}}
      if(land)w.top(bx,bz,bx+1,bz+1,-.27,[1,1,1],world===1?.4:.3);}}
  });

  /* ================= Himmel, Nebel, Licht ================= */
  HOOK.update.push(dt=>{
    const i=here();if(i<0)return;const t=THEMES[i];
    if(t.cave){
      for(let k=0;k<3;k++)MOD.sky[k]=lerp(MOD.sky[k],t.skyTo[k],.88);
      MOD.fog[0]=Math.min(MOD.fog[0],t.fog[0]);MOD.fog[1]=Math.min(MOD.fog[1],t.fog[1]);
      for(let k=0;k<3;k++)MOD.light[k]=Math.max(.52,MOD.light[k]*t.light[k]);
      return;}
    if(t.sky)for(let k=0;k<3;k++)MOD.sky[k]*=t.sky[k];
    if(t.light)for(let k=0;k<3;k++)MOD.light[k]*=t.light[k];
    if(t.fog){MOD.fog[0]=Math.min(MOD.fog[0],t.fog[0]);MOD.fog[1]=Math.min(MOD.fog[1],t.fog[1]);}
  });
  // In der Höhle ist man vor dem Wetter geschützt (Kleidung)
  try{const w=G.shared.weather;if(w&&w.shelters)w.shelters.push(()=>here()===4);}catch(e){}

  /* ================= Bewegte Deko ================= */
  const lit=c=>{const L=MOD.light;return[c[0]/Math.max(.3,L[0]),c[1]/Math.max(.3,L[1]),c[2]/Math.max(.3,L[2])];};
  const BUG=[];for(let i=0;i<12;i++)BUG.push({x:0,z:0,y:1,ph:Math.random()*6.283,sp:.6+Math.random()*.8,set:false,c:[[1,.6,.2],[.6,.8,1],[1,1,.5],[1,.5,.8]][i%4]});
  function respawnBug(b,r0,r1,y0,y1){const a=Math.random()*6.283,r=r0+Math.random()*(r1-r0);b.x=P.x+Math.sin(a)*r;b.z=P.z+Math.cos(a)*r;b.y=y0+Math.random()*(y1-y0);b.set=true;}
  const FINS=[];for(let i=0;i<4;i++)FINS.push({cx:0,cz:0,r:3,ph:Math.random()*6.283,sp:.4+Math.random()*.3,set:false});
  const SMOKE=new Float32Array(60);for(let i=0;i<60;i++)SMOKE[i]=Math.random();
  HOOK.render.push((dyn,dynT,camYaw)=>{
    const i=here();if(i<0||!deco||deco.w!==i)return;const t=G.time;
    if(i===0||i===2){ // Schmetterlinge (Wiese) und Glühwürmchen (Dschungel)
      const n=i===0?9:12;
      for(let k=0;k<n;k++){const b=BUG[k];if(!b.set||Math.hypot(b.x-P.x,b.z-P.z)>18)respawnBug(b,4,14,i===0?.6:1,i===0?2:3.4);
        b.x+=Math.sin(t*b.sp+b.ph)*.02;b.z+=Math.cos(t*b.sp*.8+b.ph*2)*.02;const yy=b.y+Math.sin(t*2+b.ph)*.2;
        if(i===0){const f=Math.sin(t*14+b.ph)*.9,ya=t*b.sp+b.ph,mm=G.M.mul(G.M.tr(b.x,yy,b.z),G.M.ry(ya));
          dyn.box(G.M.mul(mm,G.M.rz(f)),0,0,-.07,.16,.01,.07,b.c);dyn.box(G.M.mul(mm,G.M.rz(-f)),-.16,0,-.07,0,.01,.07,b.c);dyn.box(mm,-.02,-.02,-.06,.02,.02,.06,[.1,.1,.1]);}
        else{const on=(Math.sin(t*2.2+b.ph*3)+1)/2;if(on<.25)continue;dyn.box(null,b.x-.04,yy-.04,b.z-.04,b.x+.04,yy+.04,b.z+.04,lit([1.6*on,1.7*on,.5*on]));}}}
    if(i===4){ // Kristall-Leuchten: nahe Kristalle pulsieren
      let n=0;for(const g of deco.glows){const d=Math.abs(g.x-P.x)+Math.abs(g.z-P.z);if(d>20)continue;if(++n>16)break;
        const c=lit([g.c[0]*1.3+.3,g.c[1]*1.3+.3,g.c[2]*1.3+.3]);
        for(let k=0;k<3;k++){const a=t*(.8+k*.3)+g.x+k*2.1,q=(t*.4+k/3+g.z*.1)%1,r=.35+.25*k,yy=g.y+.2+q*.9,s=.035*(1-q)+.015;if(Math.sin(t*3+k*2+g.x)<-.3)continue;
          dyn.box(null,g.x+Math.sin(a)*r-s,yy-s,g.z+Math.cos(a)*r-s,g.x+Math.sin(a)*r+s,yy+s,g.z+Math.cos(a)*r+s,c);}}
      for(let k=0;k<10;k++){const b=BUG[k];if(!b.set||Math.hypot(b.x-P.x,b.z-P.z)>12)respawnBug(b,2,9,.5,3);const yy=b.y+Math.sin(t*.7+b.ph)*.4;const s=.03;
        dyn.box(null,b.x-s,yy-s,b.z-s,b.x+s,yy+s,b.z+s,lit([.8,1.4,1.6]));}}
    if(i===3){ // Rauch über Spalten, Glut fliegt
      let n=0;for(const v of deco.vents){if(Math.abs(v.x-P.x)+Math.abs(v.z-P.z)>40)continue;if(++n>5)break;
        for(let k=0;k<6;k++){const q=(t*.35+k/6+v.x*.13)%1,s=.25+q*.7,yy=v.y+.5+q*5,dx=Math.sin(t*.5+k)*q*.6;dynT.box(null,v.x+dx-s,yy-s,v.z-s,v.x+dx+s,yy+s,v.z+s,[.35,.32,.32],.42*(1-q));}
        for(let k=0;k<3;k++){const q=(t*.6+k/3+v.z*.21)%1,yy=v.y+.3+q*3.5,s=.05;dyn.box(null,v.x+Math.sin(k*2+t)*.4-s,yy-s,v.z+Math.cos(k*2+t)*.4-s,v.x+Math.sin(k*2+t)*.4+s,yy+s,v.z+Math.cos(k*2+t)*.4+s,lit([2,.8,.2]));}}
      for(let k=0;k<20;k++){const j=k*3,q=(SMOKE[j]+t*.08*(1+SMOKE[j+1]))%1,x=P.x+(SMOKE[j+1]-.5)*26,z=P.z+(SMOKE[j+2]-.5)*26,yy=P.y+7-q*8;if(yy<P.y-.5)continue;const s=.04;
        dyn.box(null,x-s,yy-s,z-s,x+s,yy+s,z+s,[.5,.48,.48]);}}
    if(i===1||i===5){ // Möwen kreisen, Haiflossen im Meer (W6)
      for(let k=0;k<3;k++){const a=t*.35+k*2.1,r=9+k*3,x=P.x+Math.sin(a)*r,z=P.z+Math.cos(a)*r,yy=10+k*1.5,fl=Math.sin(t*6+k)*.35,mm=G.M.mul(G.M.tr(x,yy,z),G.M.ry(a+Math.PI/2));
        dyn.box(mm,-.08,-.06,-.25,.08,.06,.25,[.95,.95,.95]);dyn.box(G.M.mul(mm,G.M.rz(fl)),.06,0,-.12,.7,.03,.12,[.9,.9,.92]);dyn.box(G.M.mul(mm,G.M.rz(-fl)),-.7,0,-.12,-.06,.03,.12,[.9,.9,.92]);}
      if(i===5)for(const f of FINS){if(!f.set||Math.hypot(f.cx-P.x,f.cz-P.z)>30){f.set=false;for(let tr=0;tr<12;tr++){const a=Math.random()*6.283,r=8+Math.random()*16,x=P.x+Math.sin(a)*r,z=P.z+Math.cos(a)*r;
          let ok=true;for(let q=0;q<8;q++){const b=q*.785;if(G.tileAt(x+Math.sin(b)*3.4,z+Math.cos(b)*3.4)!=='W'){ok=false;break;}}if(ok){f.cx=x;f.cz=z;f.r=2+Math.random()*1.2;f.set=true;break;}}if(!f.set)continue;}
        const a=t*f.sp+f.ph,x=f.cx+Math.sin(a)*f.r,z=f.cz+Math.cos(a)*f.r,mm=G.M.mul(G.M.tr(x,-.3,z),G.M.ry(a+Math.PI/2)),c=[.42,.46,.52];
        dyn.box(mm,-.06,0,-.35,.06,.3,.3,c);dyn.box(mm,-.05,.3,-.25,.05,.55,.1,c);dyn.box(mm,-.04,.55,-.15,.04,.7,-.02,c);
        dynT.box(null,x-.5,-.26,z-.5,x+.5,-.25,z+.5,[1,1,1],.35);}}
  });

  /* ================= HUD: Weltname ================= */
  G.css('#thName{margin-left:5px;font-weight:600;font-size:.86em;color:#ffe9a8}body.touch #thName{display:none}');
  let nameEl=null,nameSig=null;
  HOOK.hud.push(()=>{
    try{if(!nameEl){const tw=document.getElementById('tWorld');if(!tw)return;nameEl=document.createElement('small');nameEl.id='thName';tw.insertAdjacentElement('afterend',nameEl);}
      const i=here(),s=i>=0?THEMES[i].name:'';if(s!==nameSig){nameSig=s;nameEl.textContent=s;nameEl.hidden=!s;}}catch(e){err(e);}
  });

  /* ================= Schnittstelle ================= */
  G.shared.themen={
    THEMES,BUD,
    theme(i){i=i===undefined?here():i;return i>=0&&THEMES[i]?THEMES[i]:null;},
    anchors(i){i=i===undefined?G.S.world:i;return deco&&deco.w===i?deco.anchors:[];},
    get deco(){return deco;},
    isSteg,
    count(k){return deco?deco.items.filter(o=>!k||o.k===k).length:0;}
  };
});
