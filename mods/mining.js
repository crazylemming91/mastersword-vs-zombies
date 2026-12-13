/* Mod „mining“: Abbauen und Bauen.
   Erzbrocken stehen auf den Karten von Welt 1 bis 6. Mit einer Spitzhacke baut man sie ab, an der Werkbank im Lager
   macht man aus dem Material Steinblöcke, Pfeile, Münzen, Verstärkungssteine und Schriftrollen. Mit Steinblöcken baut
   man im Bau-Modus (Taste G, am Handy Knopf „Bauen“) eigene Mauern. Zombies laufen um Mauern herum. Kommen sie nicht
   zum Spieler durch, reißen sie die Mauer ein. */
MVZ.mod('mining',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G,hex=G.hex,hyp=Math.hypot,fmt=G.fmt,GW=G.WX,GH=G.WZ;

  /* ================= Stellschrauben (alles Vorschläge) ================= */
  const CFG={
    bench:{x:4.5,z:67,r:2.8},                 // Werkbank im Lager
    reach:3.5,                                // so weit reicht die Spitzhacke
    yield:[2,4],                              // Stück pro Brocken
    forget:4,                                 // nach so vielen Sekunden Pause fängt man beim Brocken von vorn an
    hack:.36,                                 // Sekunden zwischen zwei Hack-Schlägen
    count:10,                                 // Brocken pro Welt
    mix:[[6,3,1,0],[5,3,2,0],[4,3,2,1],[3,3,2,2],[3,2,3,2],[2,2,3,3],[3,2,2,3],[2,3,3,2]],   // Stein, Eisen, Gold, Kristall je Welt (7 Frost und 8 Sumpf seit 4.12.)
    seed:[4711,4712,4713,4714,4715,4716,4717,4718],
    lager:12,spawner:6,portal:7,arrive:8,house:5,dungeon:8,apart:[10,8,6],edge:3,clear:.75,
    half:.68,top:1.8,                         // halbe Breite und Höhe der Kollision (Aussehen: 1,4 breit, 1,2 hoch)
    build:{reach:6,max:40,every:.25,keep:1.2,h:2,hp:300,fac:[1,4,8,20,40,80,120,160],gate:{x0:28,z0:67,x1:32,z1:73},arrive:2},
    zombie:{near:1.1,still:1.5,move:.35,part:.2,big:5,melee:1.7},
    refresh:.5,                               // G.refresh() höchstens alle so viele Sekunden
    coinKey:['N','E','M','G','T','Z'],coinMul:40,   // Golderz: 40 mal die Münzen dieses Zombies
    ach:{mined:20,crystals:10,placed:30}
  };
  const PICKS=[
    {name:'Holz-Spitzhacke',price:200,div:1,dmg:5,head:'#b98a4e',hi:'#dcb679'},
    {name:'Eisen-Spitzhacke',price:5000,div:2,dmg:30,head:'#c5cbcf',hi:'#f1f4f5'},
    {name:'Diamant-Spitzhacke',price:100000,div:4,dmg:120,head:'#4fd8e6',hi:'#c4f8fc'}];
  const KIND={
    stein:{id:'stein',name:'Stein',mat:'stein',t:3,need:0,col:'#9aa0a6',rgb:[.6,.63,.65]},
    eisen:{id:'eisen',name:'Eisenerz',mat:'eisenerz',t:5,need:0,col:'#b5562d',rgb:[.71,.34,.18]},
    gold:{id:'gold',name:'Golderz',mat:'golderz',t:7,need:1,col:'#f4c430',rgb:[.96,.77,.19]},
    kristall:{id:'kristall',name:'Kristall',mat:'kristall',t:10,need:1,col:'#8fe3ff',rgb:[.56,.89,1]}};
  const KORDER=['stein','eisen','gold','kristall'];
  G.matDef('stein','Stein','#9aa0a6','Aus grauen Brocken. Für Steinblöcke und Pfeile');
  G.matDef('eisenerz','Eisenerz','#b5562d','Aus Brocken mit rostbraunen Sprenkeln');
  G.matDef('golderz','Golderz','#f4c430','Aus Brocken mit gelben Sprenkeln');
  G.matDef('kristall','Kristall','#8fe3ff','Aus Brocken mit hellblauen Zacken');
  G.matDef('steinblock','Steinblock','#7f868c','Zum Bauen von Mauern. Bau-Modus: Taste G oder Knopf „Bauen“');
  const MATS=['stein','eisenerz','golderz','kristall','steinblock'];
  const MATNAME={stein:'Stein',eisenerz:'Eisenerz',golderz:'Golderz',kristall:'Kristall',steinblock:'Steinblöcke'};
  const MATCOL={stein:'#9aa0a6',eisenerz:'#b5562d',golderz:'#f4c430',kristall:'#8fe3ff',steinblock:'#7f868c'};

  const DEF={pick:-1,blocks:null,mined:0,crystals:0,placed:0,tip:false,tipB:false};
  function data(){
    const d=G.data('mining',DEF);
    if(!d.blocks||typeof d.blocks!=='object'||Array.isArray(d.blocks))d.blocks={};
    if(!PICKS[d.pick])d.pick=-1;
    for(const k of['mined','crystals','placed'])if(!(d[k]>=0))d[k]=0;
    return d;
  }
  const peek=()=>(G.S&&G.S.mods&&G.S.mods.mining)||DEF;
  const pickOf=()=>PICKS[peek().pick]||null;
  function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
  let sayT=-9,sayLast='';
  function say(t){if(t===sayLast&&Math.abs(G.time-sayT)<2.5)return;sayT=G.time;sayLast=t;G.toast(t);G.SND.no();}
  /* Andere Mods hören zu (mods/handwerk.js, mods/tageswerk.js): fn(art,a,b) mit art 'mine' (Brocken,Stück), 'craft' (Rezept,Anzahl), 'place'.
     Bei 'craft' darf fn einen kurzen Text zurückgeben, der an die Meldung angehängt wird. */
  const LIS=[];
  function emit(ev,a,b){const out=[];for(const f of LIS){try{const r=f(ev,a,b);if(typeof r==='string'&&r)out.push(r);}catch(e){console.error('Mod-Fehler',e);}}return out.join(' ');}
  /* Ausgedachtes Material für Rezepte (zum Beispiel „ein beliebiges Welt-Erz“): VIRT[id]={name,col,count(),take(n)} */
  const VIRT={};
  const have=id=>VIRT[id]?VIRT[id].count():G.matCount(id);
  const takeMat=(id,n)=>{if(VIRT[id])VIRT[id].take(n);else G.mat(id,-n);};
  const nameOf=id=>VIRT[id]?VIRT[id].name:id==='steinblock'?'Steinblöcke':MATNAME[id]||G.matName(id);
  const colOf=id=>VIRT[id]?VIRT[id].col:MATCOL[id]||'#888888';
  /* Erweiterungen der Werkbank: X.level() Handwerks-Stufe, X.known(r) Rezept entdeckt, X.top() HTML oben im Fenster */
  const WX={level:()=>99,known:()=>true,top:()=>'',hint:()=>''};
  /* Welt-Nummer für Tabellen: 0 bis 5 Hauptwelten, 6 Frostgipfel, 7 Gruselsumpf, sonst -1 (Arena, Verliese, Schloss: nichts von diesem Mod) */
  const TIDX=w=>{if(w>=0&&w<6)return w;const Wd=G.WORLDS[w];return Wd&&Wd.main?(Wd.frost?6:Wd.swamp?7:-1):-1;};
  const okW=w=>TIDX(w)>=0;
  const hidden=()=>!okW(G.S.world);

  /* ================= Zustand ================= */
  let nodes=[];           // Erzbrocken: {i,x,z,ix,iz,kind,k,dead,prog,last,solid,seed}
  let blocks=[];          // gesetzte Steinblöcke: {x,z,hp,max,stage,solid,vis}
  let frame=0,mineReq=null,cur=null,hackT=0;
  let building=false,aim=null,actT=0,held=false,tapN=0,pend=0,holdMode='';
  let dirty=false,lastRef=-9;
  function touch(){dirty=true;}

  /* ================= Plätze für die Erzbrocken ================= */
  /* Gesperrte Kreise {x,z,r}. Hier kommen später die Höhleneingänge des Verlies-Mods dazu. */
  function avoid(world){
    const out=[],Wd=G.W,T=G.TILE;if(!Wd)return out;
    for(const t of Wd.spawners)out.push({x:t[0]*T+2,z:t[1]*T+2,r:CFG.spawner+(t[3]==='big'?1:0),k:'spawner'});
    for(const p of Wd.portals)out.push({x:p.x,z:p.z,r:CFG.portal,k:'portal'});
    if(Wd.spawn)out.push({x:Wd.spawn.x,z:Wd.spawn.z,r:CFG.arrive,k:'ankunft'});
    try{const hs=G.shared.shield&&G.shared.shield.houses;if(hs)for(const h of hs)out.push({x:h.x,z:h.z,r:(h.s||4)*.71+CFG.house,k:'haus'});}catch(e){}
    try{
      let ds=G.shared.dungeon&&G.shared.dungeon.spots;
      if(typeof ds==='function')ds=ds(world);
      if(ds&&!Array.isArray(ds))ds=ds[world];
      if(ds&&!Array.isArray(ds)&&typeof ds.x==='number')ds=[ds];              // Verlies-Mod: ein Platz je Welt
      if(Array.isArray(ds)&&ds.length&&ds.every(e=>Array.isArray(e)&&typeof e[0]!=='number'))ds=ds[world];   // eine Liste pro Welt
      if(Array.isArray(ds))for(const e of ds){
        if(!e)continue;
        if(Array.isArray(e)){if(typeof e[0]==='number'&&typeof e[1]==='number')out.push({x:e[0],z:e[1],r:e[2]>0?e[2]:CFG.dungeon,k:'verlies'});continue;}
        const w=e.w!==undefined?e.w:e.world;if(w!==undefined&&w!==world)continue;
        if(typeof e.x==='number'&&typeof e.z==='number')out.push({x:e.x,z:e.z,r:e.r>0?e.r:CFG.dungeon,k:'verlies'});
      }
    }catch(e){}
    return out;
  }
  function obstacles(){
    const out=[];
    for(const s of G.solids){if(s.dead||s.zOnly||s.sp||s.mn||s.top<1)continue;out.push(s);}
    for(const t of G.W.spawners){const x=t[0]*G.TILE+2,z=t[1]*G.TILE+2,r=t[3]==='big'?1.3:.8;out.push({x0:x-r,z0:z-r,x1:x+r,z1:z+r});}
    return out;
  }
  /* Raster aus 1-Block-Feldern: 1 heißt zu (Wasser, Lava oder näher als CFG.clear an einem Hindernis) */
  function grid(obs){
    const g=new Uint8Array(GW*GH),c=CFG.clear;
    for(let z=0;z<GH;z++)for(let x=0;x<GW;x++)if(G.tileAt(x+.5,z+.5)==='W')g[z*GW+x]=1;
    for(const s of obs){
      const x0=Math.max(0,Math.floor(s.x0-c-.5)),x1=Math.min(GW-1,Math.ceil(s.x1+c-.5)),z0=Math.max(0,Math.floor(s.z0-c-.5)),z1=Math.min(GH-1,Math.ceil(s.z1+c-.5));
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const cx=x+.5,cz=z+.5;if(cx>s.x0-c&&cx<s.x1+c&&cz>s.z0-c&&cz<s.z1+c)g[z*GW+x]=1;}
    }
    return g;
  }
  /* Flutfüllung vom Lagertor aus */
  function flood(g){
    const seen=new Uint8Array(GW*GH),q=new Int32Array(GW*GH),gz=Math.floor((G.GATE.z0+G.GATE.z1)/2);let h=0,t=0,st=-1;
    for(let r=0;r<10&&st<0;r++)for(let dz=-r;dz<=r&&st<0;dz++){const x=G.GATE.x+2+r,z=gz+dz;if(x<GW&&z>=0&&z<GH&&!g[z*GW+x])st=z*GW+x;}
    if(st<0)return seen;
    seen[st]=1;q[t++]=st;
    while(h<t){const i=q[h++],x=i%GW,z=(i-x)/GW;
      if(x>0&&!seen[i-1]&&!g[i-1]){seen[i-1]=1;q[t++]=i-1;}
      if(x<GW-1&&!seen[i+1]&&!g[i+1]){seen[i+1]=1;q[t++]=i+1;}
      if(z>0&&!seen[i-GW]&&!g[i-GW]){seen[i-GW]=1;q[t++]=i-GW;}
      if(z<GH-1&&!seen[i+GW]&&!g[i+GW]){seen[i+GW]=1;q[t++]=i+GW;}}
    return seen;
  }
  /* Der Rand um das 3-mal-3-Feld des Brockens (16 Felder im Kreis): Die freien Felder müssen an einem Stück liegen.
     Dann führt jeder Weg, der vorher über den Platz ging, einfach außen herum. So wird nie ein Gang versperrt. */
  const RING=[];
  for(let k=-2;k<=2;k++)RING.push([k,-2]);for(let k=-1;k<=2;k++)RING.push([2,k]);for(let k=1;k>=-2;k--)RING.push([k,2]);for(let k=1;k>=-1;k--)RING.push([-2,k]);
  function ringOk(g,ix,iz){
    const fr=c=>{const x=ix+c[0],z=iz+c[1];return x>=0&&z>=0&&x<GW&&z<GH&&!g[z*GW+x];};
    let free=0,runs=0,prev=fr(RING[RING.length-1]);
    for(const c of RING){const f=fr(c);if(f){free++;if(!prev)runs++;}prev=f;}
    return free===RING.length||(runs===1&&free>=6);
  }
  function fits(ix,iz,g,seen,av,placed,apart){
    const cx=ix+.5,cz=iz+.5;
    if(!seen[iz*GW+ix])return false;
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){if(g[(iz+dz)*GW+ix+dx]||G.tileAt(cx+dx,cz+dz)!=='G')return false;}
    if(hyp(Math.max(0,cx-(G.LX||28)),Math.max(0,52-cz))<CFG.lager)return false;
    for(const a of av)if(hyp(a.x-cx,a.z-cz)<a.r)return false;
    for(const n of placed)if(hyp(n.x-cx,n.z-cz)<apart)return false;
    return ringOk(g,ix,iz);
  }
  function findSpots(world,seed){
    const ti=TIDX(world);if(ti<0||!G.W||!CFG.mix[ti])return[];
    const obs=obstacles(),av=avoid(world),out=[],E=CFG.edge;
    let g=grid(obs),seen=flood(g);
    for(let lvl=0;lvl<CFG.apart.length&&out.length<CFG.count;lvl++){
      const R=rng((seed===undefined?CFG.seed[ti]:seed)*7919+world*977+lvl*31);
      for(let i=0;i<3000&&out.length<CFG.count;i++){
        const ix=E+Math.floor(R()*(GW-2*E)),iz=E+Math.floor(R()*(GH-2*E));
        if(!fits(ix,iz,g,seen,av,out,CFG.apart[lvl]))continue;
        const g2=g.slice();for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)g2[(iz+dz)*GW+ix+dx]=2;
        const s2=flood(g2);let ok=true;
        for(let j=0;j<g2.length;j++)if(seen[j]&&!g2[j]&&!s2[j]){ok=false;break;}
        if(!ok)continue;
        g=g2;seen=s2;out.push({x:ix+.5,z:iz+.5,ix,iz});
      }
    }
    /* Sorten: die wertvollen stehen am weitesten vom Lagertor weg */
    const mix=CFG.mix[ti],L=[];
    for(let k=3;k>=0;k--)for(let j=0;j<mix[k];j++)L.push(KORDER[k]);
    const far=n=>hyp(n.x-G.GATE.x,n.z-(G.GATE.z0+G.GATE.z1)/2);
    out.slice().sort((a,b)=>far(b)-far(a)).forEach((n,i,arr)=>{n.kind=L[Math.floor(i*L.length/arr.length)]||'stein';});
    out.forEach((n,i)=>{n.i=i;n.k=KIND[n.kind];n.dead=false;n.prog=0;n.last=-9;n.solid=null;n.seed=(world+1)*1000+i*37+n.ix*7+n.iz*13;});
    return out;
  }

  /* ================= Steinblöcke: Speichern und Laden ================= */
  const blockMax=w=>CFG.build.hp*(CFG.build.fac[TIDX(w)]||1);
  const blockAt=(x,z)=>{for(const b of blocks)if(b.x===x&&b.z===z)return b;return null;};
  const stageOf=b=>{const f=b.hp/b.max;return f>.75?0:f>.5?1:f>.25?2:3;};
  function store(){
    if(hidden())return;
    data().blocks[G.S.world]=blocks.map(b=>[b.x,b.z,Math.max(1,Math.round(b.hp))]);
  }
  function loadBlocks(add,world){
    const out=[],d=data(),list=Array.isArray(d.blocks[world])?d.blocks[world]:[],used={};
    for(const e of list){
      if(out.length>=CFG.build.max)break;
      if(!Array.isArray(e))continue;const x=e[0],z=e[1];
      if(!Number.isInteger(x)||!Number.isInteger(z)||x<1||z<1||x>=GW-1||z>=GH-1||used[x+','+z])continue;
      if(G.tileAt(x+.5,z+.5)!=='G'||G.inLager(x+.5,z+.5))continue;
      used[x+','+z]=true;
      const mx=blockMax(world),b={x,z,max:mx,hp:Math.min(mx,e[2]>0?e[2]:mx),stage:0,solid:null,vis:false};
      b.stage=stageOf(b);b.solid=add(x,z,x+1,z+1,CFG.build.h,{opaque:true,mn:true});out.push(b);
    }
    return out;
  }
  HOOK.solids.push((add,world)=>{
    nodes=[];blocks=[];cur=null;mineReq=null;aim=null;
    if(!okW(world))return;
    add(CFG.bench.x-.6,CFG.bench.z-1.15,CFG.bench.x+.55,CFG.bench.z+1.15,2.3,{mn:true});
    nodes=findSpots(world);
    for(const n of nodes)n.solid=add(n.x-CFG.half,n.z-CFG.half,n.x+CFG.half,n.z+CFG.half,CFG.top,{mn:true});
    blocks=loadBlocks(add,world);
  });

  /* ================= Aussehen: Brocken, Blöcke, Werkbank ================= */
  const ROCK=[[.84,.86,.88],[.72,.74,.77],[.92,.94,.96]],HOST=[[.47,.48,.5],[.4,.41,.44],[.54,.55,.57]];
  function drawNode(m,n){
    const R=rng(n.seed),x=n.x,z=n.z,k=n.kind,base=k==='stein'?ROCK:HOST;
    if(n.dead){                                              // Geröllrest
      for(let i=0;i<5;i++){const a=R()*6.283,r=.15+R()*.42,s=.1+R()*.11,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
        m.box(null,px-s,0,pz-s,px+s,s*1.3,pz+s,base[i%3],1,G.T_STEIN);}
      m.box(null,x-.5,0,z-.5,x+.5,.03,z+.5,[.36,.34,.3]);
      return;
    }
    const o1x=(R()-.5)*.18,o1z=(R()-.5)*.18,o2x=o1x+(R()-.5)*.2,o2z=o1z+(R()-.5)*.2;
    const B=[[x-.7,0,z-.7,x+.7,.62,z+.7],[x-.54+o1x,.62,z-.52+o1z,x+.52+o1x,.98,z+.54+o1z],[x-.3+o2x,.98,z-.3+o2z,x+.3+o2x,1.2,z+.3+o2z]];
    B.forEach((b,i)=>m.box(null,b[0],b[1],b[2],b[3],b[4],b[5],base[i],1,G.T_STEIN));
    if(k==='stein'){                                         // ein paar helle und dunkle Flecken
      for(let i=0;i<8;i++)speck(m,B[i%2],R,i%2?[.78,.8,.82]:[.36,.38,.41],.16,.02);
      return;
    }
    if(k==='eisen'||k==='gold'){
      const c1=k==='eisen'?[.72,.34,.16]:[.98,.8,.16],c2=k==='eisen'?[.55,.24,.12]:[1,.92,.45];
      for(let i=0;i<22;i++)speck(m,B[i%3===2?1:i%3===1&&i%2?2:0],R,i%3?c1:c2,k==='gold'?.15:.17,.035);
      return;
    }
    /* Kristall: hellblaue Zacken oben und an den Seiten */
    const c1=[.5,.86,1],c2=[.78,.95,1],c3=[.34,.68,.92];
    const spike=(px,py,pz,yaw,tilt,len,w)=>{const mm=M.mul(M.tr(px,py,pz),M.mul(M.ry(yaw),M.rz(tilt)));
      m.box(mm,-w,0,-w,w,len,w,c1);m.box(mm,-w*.62,len,-w*.62,w*.62,len+w*1.5,w*.62,c2);m.box(mm,-w*1.04,0,-w*1.04,w*1.04,len*.3,w*1.04,c3);};
    spike(x+o2x,1.1,z+o2z,R()*6.283,.12,.6,.11);
    spike(x+o1x-.28,.9,z+o1z+.2,R()*6.283,.5,.5,.09);
    spike(x+o1x+.3,.9,z+o1z-.22,R()*6.283,-.55,.46,.09);
    for(let i=0;i<4;i++){const a=i*1.571+R()*.5,r=.52;spike(x+Math.cos(a)*r,.5+R()*.12,z+Math.sin(a)*r,-a+1.571,-.85-R()*.25,.34+R()*.14,.075);}
    for(let i=0;i<8;i++)speck(m,B[i%2],R,i%2?c1:c2,.11,.03);
  }
  /* kleiner Fleck auf einer Seite oder oben auf einem Klotz b=[x0,y0,z0,x1,y1,z1] */
  function speck(m,b,R,c,size,out){
    const f=Math.floor(R()*5),s=size*(.6+R()*.6),h=s*(.6+R()*.7);
    const ux=b[0]+.06+R()*(b[3]-b[0]-.12-s),uz=b[2]+.06+R()*(b[5]-b[2]-.12-s),uy=b[1]+.05+R()*Math.max(.01,b[4]-b[1]-.1-h);
    if(f===0)m.box(null,ux,b[4]-.02,uz,ux+s,b[4]+out,uz+s,c);
    else if(f===1)m.box(null,b[3]-.02,uy,uz,b[3]+out,uy+h,uz+s,c);
    else if(f===2)m.box(null,b[0]-out,uy,uz,b[0]+.02,uy+h,uz+s,c);
    else if(f===3)m.box(null,ux,uy,b[5]-.02,ux+s,uy+h,b[5]+out,c);
    else m.box(null,ux,uy,b[2]-out,ux+s,uy+h,b[2]+.02,c);
  }
  const CRACK=[[[.2,1.2,.06,.5],[.2,1.15,.25,.06],[.42,.8,.06,.4]],
    [[.7,.3,.06,.6],[.55,.3,.2,.06],[.42,.75,.3,.06],[.68,1.3,.06,.45]],
    [[.1,.2,.06,.5],[.1,.65,.2,.06],[.85,1,.06,.7],[.3,1.6,.3,.06],[.5,.1,.06,.3]]];
  const C_CRACK=[.1,.1,.12];
  function drawBlock(m,b){
    const x=b.x,z=b.z,h=((x*73856093)^(z*19349663))>>>0,v=(.93+(h%100)/100*.12)*(1-.06*b.stage),top=CFG.build.h;
    m.box(null,x,0,z,x+1,1,z+1,[.8*v,.82*v,.87*v],1,G.T_STEIN);
    m.box(null,x,1,z,x+1,top-.14,z+1,[.72*v,.74*v,.8*v],1,G.T_STEIN);
    m.box(null,x,top-.14,z,x+1,top,z+1,[.6*v,.62*v,.67*v]);
    m.box(null,x-.012,.97,z-.012,x+1.012,1.03,z+1.012,[.3,.31,.34]);
    for(let st=0;st<b.stage;st++)for(const c of CRACK[st])for(let f=0;f<4;f++){
      const u=f&1?1-c[0]-c[2]:c[0],u1=u+c[2],v0=c[1],v1=Math.min(top-.02,c[1]+c[3]),o=.016;
      if(f===0)m.box(null,x+u,v0,z-o,x+u1,v1,z+.01,C_CRACK);
      else if(f===1)m.box(null,x+u,v0,z+.99,x+u1,v1,z+1+o,C_CRACK);
      else if(f===2)m.box(null,x-o,v0,z+u,x+.01,v1,z+u1,C_CRACK);
      else m.box(null,x+.99,v0,z+u,x+1+o,v1,z+u1,C_CRACK);
    }
  }
  const C={wood:hex('#8a5a2c'),wood2:hex('#6b4526'),wood3:hex('#a8743c'),iron:[.2,.21,.25],iron2:[.3,.32,.36],steel:[.78,.81,.84],roof:hex('#8f3b2c'),roof2:hex('#74301f'),stone:[.6,.62,.65]};
  function drawBench(m){
    const x=CFG.bench.x,z=CFG.bench.z,b=(x0,y0,z0,x1,y1,z1,c,t)=>m.box(null,x+x0,y0,z+z0,x+x1,y1,z+z1,c,1,t);
    for(const dz of[-1.08,.96])for(const dx of[-.48,.36])b(dx,0,dz,dx+.12,.85,dz+.12,C.wood2);          // Beine
    b(-.55,.85,-1.12,.52,.97,1.12,C.wood);b(-.55,.4,-1.02,.5,.46,1.02,C.wood2);                          // Platte, Ablage
    b(-.6,.97,-1.12,-.52,1.95,1.12,C.wood2);                                                             // Rückwand
    for(const dz of[-.7,-.25,.2,.65])b(-.525,.97,dz,-.5,1.95,dz+.04,C.wood);
    for(const dz of[-1.15,1.03])b(-.62,0,dz,-.5,2.5,dz+.12,C.wood2);                                     // Pfosten
    b(-.75,2.5,-1.3,.75,2.6,1.3,C.roof);b(-.6,2.6,-1.15,.45,2.68,1.15,C.roof2);                          // Dach
    /* Amboss */
    b(-.22,.97,-.82,.22,1.04,-.38,C.iron);b(-.12,1.04,-.72,.12,1.16,-.48,C.iron2);b(-.26,1.16,-.84,.26,1.32,-.36,C.iron);
    b(-.1,1.2,-1.06,.1,1.32,-.84,C.iron);b(-.06,1.23,-1.12,.06,1.3,-1.06,C.iron2);
    /* Hammer auf dem Amboss */
    b(-.05,1.32,-.5,.3,1.36,-.46,C.wood3);b(-.12,1.32,-.56,-.02,1.42,-.4,C.iron2);
    /* Holzscheit mit Säge */
    b(-.3,.97,.25,.3,1.17,.95,C.wood3);b(-.3,.99,.24,.3,1.15,.26,hex('#d9b072'));b(-.3,.99,.94,.3,1.15,.96,hex('#d9b072'));
    b(-.34,1.12,.58,.26,1.42,.61,C.steel);
    for(let i=0;i<6;i++)b(-.32+i*.1,1.07,.58,-.27+i*.1,1.12,.61,C.steel);
    b(.26,1.14,.55,.42,1.44,.64,hex('#d9732b'));b(.3,1.22,.54,.38,1.36,.65,C.wood2);
    /* Steinblock und Erz als Schmuck */
    b(-.2,.97,-.2,.16,1.3,.14,C.stone,G.T_STEIN);b(-.44,.46,-.9,-.1,.72,-.56,[.47,.48,.5],G.T_STEIN);b(-.3,.72,-.8,-.22,.76,-.7,[.98,.8,.16]);b(-.4,.56,-.56,-.3,.66,-.54,[.98,.8,.16]);
    /* Spitzhacke an der Rückwand */
    b(-.52,1.2,-.03,-.47,1.85,.03,C.wood3);b(-.52,1.74,-.3,-.46,1.84,.3,C.steel);b(-.52,1.66,-.38,-.46,1.76,-.3,C.steel);b(-.52,1.66,.3,-.46,1.76,.38,C.steel);
  }
  HOOK.stat.push((m,w,world)=>{
    if(!okW(world))return;
    drawBench(m);
    for(const n of nodes)drawNode(m,n);
    for(const b of blocks){drawBlock(m,b);b.vis=true;}
  });

  /* ================= Spitzhacke: Slot-Bild und Aussehen in der Hand ================= */
  const PICK_ROWS=["..HHHH..",".HHssHH.","HL.ss.HH","H..ss..H","...ss...","...ss...","...ss...","...sd..."];
  const pickIcon=i=>{const p=PICKS[i]||PICKS[0];return G.sprite('mnPick'+(PICKS[i]?i:0),PICK_ROWS,{H:p.head,L:p.hi,s:'#8a5a2c',d:'#6b4526'});};
  function drawPickHand(mesh,m){
    const p=pickOf()||PICKS[0],c=hex(p.head),c2=hex(p.hi);
    mesh.box(m,-.03,-.08,-.03,.03,.9,.03,C.wood);mesh.box(m,-.036,.08,-.036,.036,.15,.036,C.wood2);
    mesh.box(m,-.05,.84,-.08,.05,.98,.08,c);
    for(const s of[-1,1]){
      mesh.box(m,-.04,.86,s<0?-.26:.08,.04,.96,s<0?-.08:.26,c);
      mesh.box(m,-.032,.8,s<0?-.38:.26,.032,.92,s<0?-.26:.38,c);
      mesh.box(m,-.024,.71,s<0?-.46:.38,.024,.84,s<0?-.38:.46,c2);
    }
  }
  const pickDmg=p=>(G.strength()+p.dmg)*(P.buff>0?2.5:1)*MOD.pDmg;

  /* ================= Zielen ================= */
  function rayBox(ox,oy,oz,dx,dy,dz,x0,y0,z0,x1,y1,z1){
    let t0=0,t1=1e9,a,b,t;
    if(Math.abs(dx)<1e-9){if(ox<x0||ox>x1)return -1;}else{a=(x0-ox)/dx;b=(x1-ox)/dx;if(a>b){t=a;a=b;b=t;}if(a>t0)t0=a;if(b<t1)t1=b;if(t0>t1)return -1;}
    if(Math.abs(dy)<1e-9){if(oy<y0||oy>y1)return -1;}else{a=(y0-oy)/dy;b=(y1-oy)/dy;if(a>b){t=a;a=b;b=t;}if(a>t0)t0=a;if(b<t1)t1=b;if(t0>t1)return -1;}
    if(Math.abs(dz)<1e-9){if(oz<z0||oz>z1)return -1;}else{a=(z0-oz)/dz;b=(z1-oz)/dz;if(a>b){t=a;a=b;b=t;}if(a>t0)t0=a;if(b<t1)t1=b;if(t0>t1)return -1;}
    return t0;
  }
  const eyeY=()=>P.y+1.7+(P.eyeUp||0);
  /* Brocken im Blick (bis CFG.reach). Steht man direkt davor, reicht es, grob hinzuschauen. */
  function aimNode(){
    const cp=Math.cos(P.pitch),fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw),dx=fx*cp,dy=Math.sin(P.pitch),dz=fz*cp,ox=P.x,oy=eyeY(),oz=P.z;
    let best=null,bt=CFG.reach,near=null,nd=2.6;
    for(const n of nodes){
      if(n.dead)continue;const ex=n.x-ox,ez=n.z-oz,d=hyp(ex,ez);if(d>CFG.reach+1.2||Math.abs(P.y)>1.5)continue;
      const h=CFG.half+.14,t=rayBox(ox,oy,oz,dx,dy,dz,n.x-h,-.3,n.z-h,n.x+h,1.8,n.z+h);
      if(t>=0&&t<=bt){bt=t;best=n;}
      if(d<nd&&(ex*fx+ez*fz)/(d||1)>.72){nd=d;near=n;}
    }
    return best||near;
  }

  /* ================= Abbauen ================= */
  G.css('#mnBar{position:absolute;left:50%;top:63%;transform:translateX(-50%);width:190px;padding:5px 9px 7px;text-align:center;font:700 14px var(--f-body);color:var(--paper);border-color:var(--gold);white-space:nowrap}'+
    '#mnBar div{height:9px;margin-top:4px;background:#0b0f0c;border:1px solid #0b0f0c}#mnBar i{display:block;height:100%;width:0;background:var(--gold)}'+
    'body.touch #mnBar{top:56%;width:140px;font-size:11px;padding:3px 7px 5px}body.touch #mnBar div{height:7px;margin-top:2px}'+
    '#touch #tBuild{right:176px;bottom:160px;width:46px;height:46px;font-size:10px}#touch #tBuild.on{border-color:var(--gold);color:var(--gold)}'+
    '#mnWin .mnMat{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:15px;padding:0 0 4px}#mnWin .mnMat span{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}'+
    '#mnWin .mnMat i{width:13px;height:13px;border:2px solid #0b0f0c;flex:none}#mnWin .pr.mnOwn{color:var(--gold)}'+
    '#mnWin .mnC{display:inline-flex;align-items:center;gap:5px;padding:1px 8px 1px 5px;margin:3px 5px 0 0;border-radius:8px;font-size:13px;font-weight:700;white-space:nowrap}'+
    '#mnWin .mnC i{width:10px;height:10px;border:1px solid #0b0f0c;flex:none}#mnWin .mnC.ok{background:#24521f;color:#c8f5b8}#mnWin .mnC.no{background:#5e2320;color:#ffcfc6}'+
    '#mnWin .mnHint{display:block;color:var(--muted);font-size:13px;margin-top:2px}#mnWin .mnCan{font-size:12px;background:#5fb03c;color:#10240a;border-radius:7px;padding:1px 7px;vertical-align:2px}'+
    '#mnWin .mnLock .row{opacity:.62}#mnWin .mnQ{display:inline-flex;align-items:center;justify-content:center;font:700 14px var(--f-body);color:var(--muted);background:#2c3b31}'+
    '#mnWin .mnFil{padding:6px 0 2px}#mnWin .row.own{border-left-color:#5fb03c}'+
    'body.touch #mnWin .row{gap:8px;padding:5px 8px}body.touch #mnWin .row button{min-width:0;padding:8px 10px;font-size:13px}body.touch #mnWin .mnMat{font-size:13px;gap:2px 12px}body.touch #mnWin .row .nm{font-size:14px}body.touch #mnWin .row .nm small{font-size:12px}');
  let barEl=null,barSig='';
  function bar(n,f){
    const sig=n?n.kind+'|'+Math.round(f*50):'';
    if(sig===barSig)return;barSig=sig;
    try{
      if(!barEl){if(!n)return;barEl=G.hud('<div id="mnBar" class="plate" hidden><span></span><div><i></i></div></div>');}
      barEl.hidden=!n;
      if(n){barEl.firstElementChild.textContent=n.k.name+' abbauen';barEl.querySelector('i').style.width=Math.round(G.clamp(f,0,1)*100)+'%';}
    }catch(e){}
  }
  function finish(n){
    const d=data(),cnt=CFG.yield[0]+Math.floor(Math.random()*(CFG.yield[1]-CFG.yield[0]+1));
    n.dead=true;n.prog=0;if(n.solid)n.solid.dead=true;
    G.mat(n.k.mat,cnt);d.mined++;if(n.kind==='kristall')d.crystals+=cnt;
    G.floatText(n.x,1.5,n.z,'+'+cnt+' '+n.k.name,'gain');
    G.puff(n.x,.7,n.z,n.k.rgb,16);G.puff(n.x,.5,n.z,[.5,.5,.52],10);G.noise(.3,.3,900);G.SND.coin();
    if(cur===n){cur=null;bar(null);}
    if(mineReq&&mineReq.n===n)mineReq=null;
    touch();
    emit('mine',n,cnt);
    return cnt;
  }
  /* kleine Splitter, die vom Brocken wegspringen (klein, damit sie den Blick nicht verdecken) */
  function chips(n){
    const ps=G.parts;if(!ps)return;
    const a=Math.atan2(P.x-n.x,P.z-n.z),sx=Math.sin(a),sz=Math.cos(a);
    for(let i=0;i<5;i++)ps.push({x:n.x+sx*.62+(Math.random()-.5)*.5,y:.55+Math.random()*.6,z:n.z+sz*.62+(Math.random()-.5)*.5,
      vx:sx*.5+(Math.random()-.5)*2.2,vy:1.2+Math.random()*2,vz:sz*.5+(Math.random()-.5)*2.2,life:.3+Math.random()*.25,c:i%2?n.k.rgb:[.5,.51,.54],s:.025+Math.random()*.025});
  }
  function runAttack(dmg){for(const f of HOOK.attack){try{f(dmg);}catch(e){console.error('Mod-Fehler',e);}}}
  /* schwacher Schlag wie mit dem Schwert: Kegel vor dem Spieler, bis zu drei Zombies, sonst ein Spawner */
  function strike(p){
    if(!G.useStam(3))return;
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw),dmg=pickDmg(p),c=[];
    P.atkCd=.45/MOD.atkSpeed;P.swing=.0001;G.SND.swing();
    runAttack(dmg);
    for(const z of G.zombies){
      if(z.dying>0||z.dead)continue;
      const dx=z.x-P.x,dz=z.z-P.z,d=hyp(dx,dz);
      if(d>3.3||Math.abs(z.y-P.y)>2.5)continue;
      if(d>.7&&(dx*fx+dz*fz)/d<.55)continue;
      if(G.losBlocked(P.x,P.z,z.x,z.z))continue;
      c.push([d,z]);
    }
    c.sort((a,b)=>a[0]-b[0]);
    for(const e of c.slice(0,3)){const z=e[1],l=e[0]||1;z.kx+=(z.x-P.x)/l*8;z.kz+=(z.z-P.z)/l*8;G.hurtZombie(z,dmg,true,false);}
    if(c.length){G.SND.hit();return;}
    let best=null,bd=3.8;
    for(const s of G.spawners){if(s.dead)continue;const dx=s.x-P.x,dz=s.z-P.z,d=hyp(dx,dz);if(d<bd&&(dx*fx+dz*fz)/d>.5&&!G.losBlocked(P.x,P.z,s.x,s.z)){bd=d;best=s;}}
    if(best&&G.hitSpawner)G.hitSpawner(best,dmg);
  }
  function use(){
    const d=peek(),p=PICKS[d.pick];if(!p||building)return;
    const n=aimNode();
    if(n&&!G.losBlocked(P.x,P.z,n.x,n.z)){
      if(n.k.need>d.pick){say('Für '+n.k.name+' ist die Holz-Spitzhacke zu weich. Du brauchst eine aus Eisen.');P.atkCd=.5;P.swing=.0001;G.SND.swing();return;}
      mineReq={n,f:frame};return;
    }
    strike(p);
  }
  G.toolDef('pick',{name:'Spitzhacke',icon(){return pickIcon(peek().pick);},use(){use();},hand(mesh,m){drawPickHand(mesh,m);},own(){return peek().pick>=0;},dmg(){return pickDmg(pickOf()||PICKS[0]);}});

  /* ================= Bauen ================= */
  /* Erweiterung durch mods/bauen.js (Treppen, Türen, Fenster): G.shared.bauen.ext */
  const X=()=>{const b=G.shared.bauen;return b&&b.ext||null;};
  const xActive=()=>{const x=X();try{return !!(x&&x.active());}catch(e){return false;}};
  const canBuild=()=>!hidden()&&(G.matCount('steinblock')>0||blocks.length>0||!!(X()&&X().can()));
  function placeWhy(ix,iz,ext){
    const B=CFG.build,cx=ix+.5,cz=iz+.5,Wd=G.W;
    if(hidden())return'Hier kannst du nicht bauen.';
    if(!Number.isInteger(ix)||!Number.isInteger(iz)||ix<1||iz<1||ix>=GW-1||iz>=GH-1)return'Hier ist die Welt zu Ende.';
    if(G.inLager(cx,cz))return'Im Lager kannst du nicht bauen.';
    const t=G.tileAt(cx,cz);
    if(t==='W')return Wd.lava?'Auf Lava kannst du nicht bauen.':'Im Wasser kannst du nicht bauen.';
    if(t!=='G')return'Hier kannst du nicht bauen.';
    {const gd=(G.LX||28)-28;if(ix+1>B.gate.x0+gd&&ix<B.gate.x1+gd&&iz+1>B.gate.z0&&iz<B.gate.z1)return'Vor dem Tor muss der Weg frei bleiben.';}
    if(blockAt(ix,iz))return'Hier steht schon ein Block.';
    if(X()&&X().occupied(ix,iz))return'Hier steht schon etwas.';
    if(!ext&&blocks.length>=B.max)return'Mehr als '+B.max+' Blöcke gehen in einer Welt nicht. Bau erst einen ab.';
    if(!ext&&G.matCount('steinblock')<1)return'Du hast keine Steinblöcke mehr. An der Werkbank machst du neue.';
    if(hyp(P.x-cx,P.z-cz)<B.keep)return'Zu nah an dir. Geh einen Schritt zurück.';
    for(const z of G.zombies)if(!z.dead&&!(z.dying>0)&&hyp(z.x-cx,z.z-cz)<B.keep)return'Da steht ein Zombie im Weg.';
    for(const s of G.spawners)if(hyp(Math.max(0,Math.abs(s.x-cx)-s.r),Math.max(0,Math.abs(s.z-cz)-s.r))<B.keep)return'Zu nah an einem Spawner.';
    for(const p of Wd.portals){const hx=p.ax==='z'?.3:1.7,hz=p.ax==='z'?1.7:.3;if(hyp(Math.max(0,Math.abs(p.x-cx)-hx),Math.max(0,Math.abs(p.z-cz)-hz))<B.keep)return'Zu nah an einem Portal.';}
    if(Wd.spawn&&hyp(Wd.spawn.x-cx,Wd.spawn.z-cz)<B.arrive)return'Hier kommst du aus dem Portal. Der Platz muss frei bleiben.';
    for(const n of nodes)if(hyp(Math.max(0,Math.abs(n.x-cx)-CFG.half),Math.max(0,Math.abs(n.z-cz)-CFG.half))<B.keep)return'Zu nah an einem Erzbrocken.';
    try{const hs=G.shared.shield&&G.shared.shield.houses;if(hs)for(const h of hs)if(G.distBox(cx,cz,h)<B.keep)return'Zu nah an einem Zombie-Haus.';}catch(e){}
    for(const s of G.solids){if(s.dead||s.mn||s.zOnly)continue;if(cx+.48>s.x0&&cx-.48<s.x1&&cz+.48>s.z0&&cz-.48<s.z1)return'Da steht schon etwas.';}
    return'';
  }
  function placeBlock(ix,iz){
    const why=placeWhy(ix,iz);if(why)return why;
    const w=G.S.world,mx=blockMax(w),b={x:ix,z:iz,hp:mx,max:mx,stage:0,vis:false,solid:{x0:ix,z0:iz,x1:ix+1,z1:iz+1,top:CFG.build.h,opaque:true,mn:true}};
    G.solids.push(b.solid);blocks.push(b);G.mat('steinblock',-1);
    const d=data();d.placed++;store();touch();emit('place',b,1);
    G.beep(150,.08,'square',.05,-60);G.noise(.08,.16,700);G.puff(ix+.5,.3,iz+.5,[.62,.64,.67],6);
    return true;
  }
  function dropBlock(b){
    const i=blocks.indexOf(b);if(i<0)return false;
    blocks.splice(i,1);b.gone=true;b.solid.dead=true;
    const j=G.solids.indexOf(b.solid);if(j>=0)G.solids.splice(j,1);
    if(aim&&aim.blk===b)aim=null;
    store();touch();return true;
  }
  function removeBlock(ix,iz){
    const b=blockAt(ix,iz);if(!b||!dropBlock(b))return false;
    G.mat('steinblock',1);G.beep(240,.07,'square',.04,120);G.puff(ix+.5,1,iz+.5,[.62,.64,.67],6);
    return true;
  }
  let brokeT=-99;
  function hurtBlock(b,d){
    if(!b||b.gone||!(d>0))return false;
    b.hp-=d;
    if(b.hp<=0){
      dropBlock(b);G.puff(b.x+.5,1,b.z+.5,[.6,.62,.65],22);G.noise(.35,.4,600);G.beep(110,.25,'sawtooth',.06,-60);
      if(Math.abs(G.time-brokeT)>6){brokeT=G.time;G.toast('Die Zombies haben einen Steinblock zerstört!');}
      return true;
    }
    const st=stageOf(b);if(st!==b.stage){b.stage=st;b.vis=false;store();touch();}
    return false;
  }
  /* Wohin zeigt der Blick? Ein eigener Block (abbauen) oder eine Boden-Zelle (bauen) */
  function buildAim(){
    const B=CFG.build,cp=Math.cos(P.pitch),dx=Math.sin(P.yaw)*cp,dy=Math.sin(P.pitch),dz=-Math.cos(P.yaw)*cp,ox=P.x,oy=eyeY(),oz=P.z;
    let tg=B.reach/Math.max(cp,.05);
    if(dy<-.02){const t=-oy/dy;if(t<tg)tg=t;}
    let best=null,bt=tg+.001;
    for(const b of blocks){
      if(hyp(b.x+.5-ox,b.z+.5-oz)>B.reach+1.5)continue;
      const t=rayBox(ox,oy,oz,dx,dy,dz,b.x,0,b.z,b.x+1,B.h,b.z+1);
      if(t>=0&&t<bt){bt=t;best=b;}
    }
    const x=X();
    if(x){const h=x.aim(ox,oy,oz,dx,dy,dz,bt);if(h)return{pc:h};}
    if(best)return{blk:best};
    const ix=Math.floor(ox+dx*tg),iz=Math.floor(oz+dz*tg);
    if(xActive())return{ix,iz,why:x.why(ix,iz),ext:true};
    return{ix,iz,why:placeWhy(ix,iz)};
  }
  /* Ein gehaltener Schlag bleibt bei dem, womit er angefangen hat: nur setzen oder nur abbauen.
     Sonst würde der frisch gesetzte Block gleich wieder abgebaut, weil der Blick jetzt auf ihm liegt. */
  function buildAct(tap){
    if(!aim)return;
    if(aim.pc){
      if(!tap&&holdMode==='place')return;
      holdMode='remove';P.swing=.0001;X().remove(aim.pc);aim=null;return;
    }
    if(aim.blk){
      if(!tap&&holdMode==='place')return;
      holdMode='remove';P.swing=.0001;removeBlock(aim.blk.x,aim.blk.z);return;
    }
    if(!tap&&holdMode==='remove')return;
    P.swing=.0001;
    if(aim.why){say(aim.why);return;}
    holdMode='place';if(aim.ext)X().place(aim.ix,aim.iz);else placeBlock(aim.ix,aim.iz);
  }
  function setBuild(on,quiet){
    on=!!on;if(on===building)return;
    building=on;actT=0;tapN=0;aim=null;holdMode='';
    if(!quiet){
      const d=data();
      if(on)G.toast(G.touch?'Bau-Modus an. „Schlag“ setzt einen Steinblock. „Bauen“ beendet.':'Bau-Modus an. Linksklick setzt einen Steinblock. Taste G beendet.');
      else G.toast('Bau-Modus aus.');
      if(on&&!d.tipB){d.tipB=true;setTimeout(()=>{if(building)G.toast('Schau auf einen eigenen Block und schlag zu, dann nimmst du ihn wieder mit.');},3500);}
      G.beep(on?520:380,.07,'triangle',.04,on?200:-120);
    }
    sync();
  }
  function toggleBuild(){
    if(G.state!=='play')return false;
    if(building){setBuild(false);return true;}
    if(hidden()){say('Hier kannst du nicht bauen.');return false;}
    if(!canBuild()){say('Du hast keine Steinblöcke. An der Werkbank im Lager machst du welche aus Stein.');return false;}
    setBuild(true);return true;
  }

  /* Eingaben. Der Kern verrät nicht, ob „Schlag“ gehalten wird, deshalb hört der Bau-Modus selbst zu. */
  const cv=G.$('gl'),locked=()=>document.pointerLockElement===cv;
  if(cv){
    cv.addEventListener('mousedown',e=>{if(e.button!==0||G.state!=='play'||G.touch)return;if(locked())held=true;else pend=performance.now();});
    document.addEventListener('mouseup',e=>{if(e.button!==0)return;if(pend){if(!locked()&&building&&G.state==='play')tapN=1;pend=0;}held=false;});
  }
  window.addEventListener('blur',()=>{held=false;pend=0;});
  document.addEventListener('keydown',e=>{
    if(e.code!=='KeyG'||e.repeat||G.state!=='play'||(e.target&&e.target.tagName==='INPUT'))return;
    try{toggleBuild();}catch(err){console.error('Mod-Fehler',err);}
  });
  const tEl=document.createElement('button');
  tEl.id='tBuild';tEl.type='button';tEl.textContent='Bauen';tEl.hidden=true;tEl.setAttribute('aria-label','Bau-Modus an oder aus');
  (function(){
    const box=G.$('touch');if(box)box.appendChild(tEl);
    tEl.addEventListener('pointerdown',e=>{e.preventDefault();try{toggleBuild();}catch(err){console.error('Mod-Fehler',err);}});
    tEl.addEventListener('contextmenu',e=>e.preventDefault());
    const ta=G.$('tAtk');
    if(ta){const up=()=>{held=false;};ta.addEventListener('pointerdown',()=>{if(G.state==='play')held=true;});ta.addEventListener('pointerup',up);ta.addEventListener('pointercancel',up);}
  })();
  let syncSig='';
  function sync(){
    const sig=(canBuild()?1:0)+'|'+(building?1:0);if(sig===syncSig)return;syncSig=sig;
    tEl.hidden=!canBuild();tEl.classList.toggle('on',building);
  }

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    frame++;
    if(dirty&&Math.abs(G.time-lastRef)>=CFG.refresh){dirty=false;lastRef=G.time;G.refresh();}
    /* Abbauen */
    const n=mineReq&&mineReq.f>=frame-1&&!mineReq.n.dead&&G.sel==='pick'&&!building?mineReq.n:null;
    if(n){
      if(cur&&cur!==n)cur.prog=0;
      cur=n;
      const p=pickOf()||PICKS[0],dur=n.k.t/p.div;
      n.prog+=dt;n.last=G.time;
      hackT-=dt;
      if(hackT<=0){hackT=CFG.hack;P.swing=.0001;G.beep(n.kind==='kristall'?980:n.kind==='stein'?420:560,.05,'square',.035,-220);G.noise(.06,.16,2400);
        chips(n);}
      if(n.prog>=dur)finish(n);else bar(n,n.prog/dur);
    }else{
      bar(null);hackT=0;
      if(cur&&(cur.dead||G.time-cur.last>CFG.forget)){cur.prog=0;cur=null;}
    }
    /* Bauen */
    if(building){
      if(!canBuild()){setBuild(false,true);G.toast('Keine Steinblöcke mehr. Bau-Modus aus.');return;}
      P.atkCd=Math.max(P.atkCd,.12);if(P.draw>0)P.draw=0;         // kein Schwert, kein Bogen, solange gebaut wird
      if(pend){if(locked())pend=0;else if(performance.now()-pend>250){held=true;pend=0;}}
      aim=buildAim();
      actT-=dt;
      if(!held)holdMode='';
      if(tapN>0){tapN=0;actT=CFG.build.every;buildAct(true);}
      else if(held&&actT<=0){actT=CFG.build.every;buildAct(false);}
      if(!held&&actT<0)actT=0;
    }else{aim=null;tapN=0;}
  });
  /* Zombies an der Mauer: Wer den Spieler jagt und feststeckt, schlägt auf den Block neben sich */
  const ZB=CFG.zombie;
  HOOK.zombie.push((z,dt,sees,dist)=>{
    if(!blocks.length||!(z.aggro||z.td)||z.t.flee){z.mnT=0;return;}        // z.td: Welle der Lager-Verteidigung
    if(z.mnX===undefined||hyp(z.x-z.mnX,z.z-z.mnZ)>ZB.move){z.mnX=z.x;z.mnZ=z.z;z.mnT=0;return;}
    z.mnT=(z.mnT||0)+dt;if(z.mnT<ZB.still)return;
    z.mnC=(z.mnC||0)-dt;
    let b=z.mnB;
    if(!b||b.gone||z.mnC<=0){
      z.mnC=.3;b=null;let bd=ZB.near;
      for(const k of blocks){const d=G.distBox(z.x,z.z,k.solid);if(d<bd){bd=d;b=k;}}
      z.mnB=b;
    }
    if(!b)return;
    if(z.aggro&&dist<ZB.melee&&!G.losBlocked(z.x,z.z,P.x,P.z))return;            // er kämpft gerade mit dem Spieler
    const dps=ZB.part*z.t.dmg*(z.mul||1)*MOD.zDmg*((z.t.size||1)>1?ZB.big:1);
    z.mnH=(z.mnH||0)-dt;
    if(z.mnH<=0){z.mnH=.55;z.yaw=Math.atan2(b.x+.5-z.x,b.z+.5-z.z);G.puff((b.x+.5+z.x)/2,1.1,(b.z+.5+z.z)/2,[.62,.64,.67],4);if(dist<26)G.noise(.07,.14,520);}
    if(hurtBlock(b,dps*dt))z.mnB=null;
  });
  HOOK.reset.push(()=>{
    let back=false;
    for(const n of nodes){if(n.dead){n.dead=false;if(n.solid)n.solid.dead=false;back=true;}n.prog=0;}
    cur=null;mineReq=null;
    if(back){dirty=false;lastRef=G.time;G.refresh();}
  });
  HOOK.world.push(()=>{building=false;aim=null;held=false;tapN=0;pend=0;cur=null;mineReq=null;dirty=false;bar(null);syncSig='';sync();});
  HOOK.start.push(()=>{data();syncSig='';sync();});
  HOOK.death.push(()=>{setBuild(false,true);held=false;bar(null);});
  HOOK.render.push((dyn,dynT)=>{
    if(hidden())return;
    for(const b of blocks)if(!b.vis)drawBlock(dyn,b);
    if(building&&aim){
      const h=CFG.build.h;
      if(aim.pc||aim.ext){try{X().draw(dyn,dynT,aim);}catch(e){}}
      else if(aim.blk){const b=aim.blk;dynT.box(null,b.x-.04,0,b.z-.04,b.x+1.04,h+.04,b.z+1.04,[1,.82,.25],.38);}
      else{const c=aim.why?[1,.2,.16]:[.3,1,.42];
        dynT.box(null,aim.ix+.03,.02,aim.iz+.03,aim.ix+.97,h,aim.iz+.97,c,.42);
        dyn.box(null,aim.ix,.0,aim.iz,aim.ix+1,.045,aim.iz+.06,c);dyn.box(null,aim.ix,.0,aim.iz+.94,aim.ix+1,.045,aim.iz+1,c);
        dyn.box(null,aim.ix,.0,aim.iz,aim.ix+.06,.045,aim.iz+1,c);dyn.box(null,aim.ix+.94,.0,aim.iz,aim.ix+1,.045,aim.iz+1,c);}
    }
  });
  let tipT=0;
  HOOK.hud.push(st=>{
    if(winOpen&&G.state!=='modal'){winOpen=false;if(win)win.hidden=true;}
    sync();
    if(G.state!=='play'||hidden())return;
    if(building){let t='';try{t=X()?X().hud():'';}catch(e){}st.push(t||('Bau-Modus: '+G.matCount('steinblock')+' Steinblöcke · '+blocks.length+' von '+CFG.build.max+' gesetzt'));return;}
    if(!nodes.length||G.inLager(P.x,P.z))return;
    let near=null,nd=4.2;
    for(const n of nodes){if(n.dead)continue;const d=hyp(n.x-P.x,n.z-P.z);if(d<nd){nd=d;near=n;}}
    if(!near)return;
    const d=peek();
    if(d.pick<0){if(!d.tip&&G.time>tipT){tipT=G.time+30;data().tip=true;G.toast('Das ist ein Erzbrocken: '+near.k.name+'. Mit einer Spitzhacke baust du ihn ab. Die gibt es an der Werkbank im Lager.');}
      st.push(near.k.name+': Du brauchst eine Spitzhacke');}
    else if(G.sel!=='pick')st.push(near.k.name+': Nimm die Spitzhacke in die Hand');
    else if(near.k.need>d.pick)st.push(near.k.name+': Du brauchst eine Eisen-Spitzhacke');
    else if(!cur)st.push(near.k.name+': Schau hin und halte '+(G.touch?'„Schlag“':'die linke Maustaste'));
  });

  /* ================= Werkbank: Rezepte ================= */
  const zCoins=()=>{const k=CFG.coinKey[Math.min(5,Math.max(0,TIDX(G.S.world)))],t=G.ZT[k]||G.ZT.N||{coins:5};return Math.max(1,Math.round(CFG.coinMul*t.coins*(G.mgCoinMul?G.mgCoinMul():G.coinMul?G.coinMul():1)));};
  const tool=()=>G.touch?'Knopf „Bauen“':'Taste G';
  const RECIPES=[
    {id:'block',grp:'bauen',col:'#7f868c',name:()=>'2 Steinblöcke',txt:'Zum Bauen von Mauern',cost:{stein:4},
      make(n){G.mat('steinblock',2*n);return'+'+2*n+' Steinblöcke. Draußen baust du damit Mauern: '+tool()+'.';}},
    {id:'pfeile',grp:'waffen',col:'#d5dadd',name:()=>'20 Eisenpfeile',txt:'Für den Bogen',cost:{eisenerz:3,stein:1},
      room:()=>Math.floor((999-G.S.arrows[1])/20),full:'Mehr als 999 Eisenpfeile kannst du nicht tragen.',
      make(n){G.S.arrows[1]=Math.min(999,G.S.arrows[1]+20*n);G.resetSig();return'+'+20*n+' Eisenpfeile.';}},
    {id:'muenzen',grp:'muenzen',col:'#f4c430',name:()=>fmt(zCoins())+' Münzen',txt:'In jeder Welt gibt es mehr dafür',cost:{golderz:4},
      room:()=>Math.floor((G.bagCap()-G.S.coins+1e-6)/zCoins()),full:'Deine Tasche ist zu voll für diese Münzen. Gib erst Münzen aus oder kauf eine größere Tasche.',
      make(n){const c=zCoins()*n;G.addCoins(c);G.SND.coin();return'+'+fmt(c)+' Münzen.';}},
    {id:'wstein',grp:'waffen',col:'#ff7a3c',name:()=>'1 Waffenstein',txt:'Verstärkt Schwerter und Bögen',cost:{kristall:5,golderz:2},on:()=>!!G.shared.forge,
      make(n){G.mat('wstein',n);return'+'+n+(n===1?' Waffenstein.':' Waffensteine.');}},
    {id:'rstein',grp:'waffen',col:'#4fc3f7',name:()=>'1 Rüstungsstein',txt:'Verstärkt Rüstungsteile',cost:{kristall:5,golderz:2},on:()=>!!G.shared.forge,
      make(n){G.mat('rstein',n);return'+'+n+(n===1?' Rüstungsstein.':' Rüstungssteine.');}},
    {id:'rolle',grp:'rollen',col:'#7bd3ff',name:()=>'1 Schriftrolle',txt:'Welche es wird, ist Zufall',cost:{kristall:3,eisenerz:3},on:()=>!!(G.shared.scrolls&&G.shared.scrolls.add&&G.shared.scrolls.KINDS),
      make(n){const ks=G.shared.scrolls.KINDS,got=[];for(let i=0;i<n;i++){const k=ks[Math.floor(Math.random()*ks.length)];G.shared.scrolls.add(k.id,1,1);got.push(k.name);}
        return n===1?'+1 '+got[0]+'.':'+'+n+' Schriftrollen.';}}];
  /* Gruppen in der Werkbank (Reihenfolge). Rezepte ohne grp landen unter „Sonstiges“. */
  const GROUPS=[['ofen','Schmelzofen: Erz zu Barren'],['bauen','Bauen'],['waffen','Waffen und Verstärken'],['rollen','Schriftrollen'],['muenzen','Münzen'],['mehr','Sonstiges']];
  const times=r=>{let n=1e9;for(const id in r.cost)n=Math.min(n,Math.floor(have(id)/r.cost[id]));return n;};
  const costText=r=>Object.keys(r.cost).map(id=>r.cost[id]+' '+nameOf(id)+' (du hast '+have(id)+')').join(' und ');
  /* Kosten als Kästchen: grün, wenn genug da ist, sonst rot mit der fehlenden Menge */
  const costChips=r=>Object.keys(r.cost).map(id=>{const need=r.cost[id],h=have(id),ok=h>=need;
    return'<span class="mnC '+(ok?'ok':'no')+'"><i style="background:'+colOf(id)+'"></i>'+Math.min(h,need)+'/'+need+' '+nameOf(id)+(ok?'':' · fehlt '+(need-h))+'</span>';}).join('');
  const lvOk=r=>!(r.lv>1)||WX.level()>=r.lv;
  function craft(id,all){
    const r=RECIPES.find(e=>e.id===id);if(!r||(r.on&&!r.on()))return 0;
    if(!lvOk(r)){G.toast('Dieses Rezept lernst du ab Handwerks-Stufe '+r.lv+'.');G.SND.no();return 0;}
    const n0=times(r);
    if(n0<1){G.toast('Dafür fehlt dir Material. Du brauchst '+Object.keys(r.cost).map(k=>r.cost[k]+' '+nameOf(k)).join(' und ')+'.');G.SND.no();return 0;}
    const room=r.room?r.room():1e9;
    if(room<1){G.toast(r.full);G.SND.no();return 0;}
    const n=all?Math.min(n0,room):1;
    for(const k in r.cost)takeMat(k,r.cost[k]*n);
    const txt=r.make(n);
    G.beep(620,.08,'triangle',.05,260);G.noise(.08,.12,1800);
    const more=emit('craft',r,n);
    G.toast(txt+(more?' '+more:''));sync();
    return n;
  }
  function buyPick(i){
    const d=data(),p=PICKS[i];if(!p||d.pick>=i)return false;
    if(!G.pay(G.cp(p.price)))return false;
    d.pick=i;G.resetSig();
    if(G.giveTool('pick'))G.toast(p.name+' gekauft! Sie liegt in deiner Leiste.');
    else G.toast(p.name+' gekauft! In deiner Leiste ist kein Platz. Iss etwas auf, dann legst du sie hier in die Leiste.');
    return true;
  }
  function putInBar(){
    if(peek().pick<0)return false;
    if(G.giveTool('pick')){G.resetSig();return true;}
    G.toast('Kein Platz in deinen Slots. Iss erst etwas auf.');G.SND.no();return false;
  }

  /* ================= Werkbank: Fenster ================= */
  let win=null,winOpen=false,winT=0;
  let onlyCan=false;
  function pickHtml(){
    const d=data(),S=G.S;let h='';
    h+=G.grp('Spitzhacken');
    PICKS.forEach((p,i)=>{
      const c=G.cp(p.price),mine=d.pick===i;
      if(d.pick>i)return;                                                    // schlechtere Spitzhacken nicht mehr zeigen
      h+=G.row(mine,G.ic(pickIcon(i)),p.name,(i===0?'Schafft Stein und Eisenerz':'Schafft alle Erze')+' · '+(p.div>1?p.div+'-mal so schnell':'normales Tempo')+' · Schlag +'+p.dmg,
        mine?'<span class="pr mnOwn">Deine</span>':G.price(c)+G.btn('Kaufen','mn:buy:'+i,c));
    });
    if(d.pick>=0){const inBar=S.hot.indexOf('pick')>=0;
      h+=G.row(inBar,G.ic(pickIcon(d.pick)),inBar?'Deine Spitzhacke liegt in der Leiste':'Deine Spitzhacke liegt nicht in der Leiste',inBar?'Nimm sie in die Hand, schau auf einen Brocken und halte „Schlag“.':'Dafür brauchst du einen freien Slot.',
        G.act(inBar?'Aus der Leiste nehmen':'In die Leiste legen','mn:'+(inBar?'stow':'slot')));}
    return h;
  }
  function renderWin(){
    if(!win)return;
    const d=data(),S=G.S;
    const mats=MATS.slice();for(const id in MATNAME)if(mats.indexOf(id)<0&&G.matCount(id)>0)mats.push(id);
    let h='<div class="mnMat">'+mats.map(id=>'<span><i style="background:'+colOf(id)+'"></i>'+nameOf(id)+' <b>'+G.matCount(id)+'</b></span>').join('')+'</div>';
    try{h+=WX.top()||'';}catch(e){console.error('Mod-Fehler',e);}
    if(d.pick<0)h+=pickHtml();
    const vis=RECIPES.filter(r=>!(r.on&&!r.on()));
    const canN=vis.filter(r=>lvOk(r)&&WX.known(r)&&Math.min(times(r),r.room?r.room():1e9)>=1).length;
    h+='<div class="mnFil">'+G.act(onlyCan?'Alle Rezepte zeigen':'Nur was ich bauen kann ('+canN+')','mn:fil')+'</div>';
    let secret=0;
    for(const g of GROUPS){
      let rows='';
      for(const r of vis){
        if((GROUPS.some(x=>x[0]===r.grp)?r.grp:'mehr')!==g[0])continue;
        if(!WX.known(r)){secret++;if(!onlyCan)rows+=G.row(false,'<span class="sw mnQ">?</span>','Geheimes Rezept','<span class="mnHint">'+(WX.hint(r)||'Sammle neues Material, dann steht es im Rezeptbuch.')+'</span>','');continue;}
        if(!lvOk(r)){if(!onlyCan)rows+='<div class="mnLock">'+G.row(false,G.swt(r.col),r.name(),costChips(r)+'<span class="mnHint">'+(r.txt?r.txt+' · ':'')+'Lernst du ab Handwerks-Stufe '+r.lv+'</span>','<span class="pr">ab Stufe '+r.lv+'</span>')+'</div>';continue;}
        const t=times(r),n=Math.min(t,r.room?r.room():1e9),full=t>=1&&n<1;
        if(onlyCan&&n<1)continue;
        rows+=G.row(n>=1,G.swt(r.col),r.name()+(n>=1?' <span class="mnCan">'+(n>1?n+'-mal':'1-mal')+'</span>':''),costChips(r)+'<span class="mnHint">'+(r.txt||'')+(full?' · '+r.full:'')+'</span>',
          '<span class="acts">'+G.act('1 herstellen','mn:one:'+r.id,n<1)+G.act('Alles','mn:all:'+r.id,n<1)+'</span>');
      }
      if(rows)h+=G.grp(g[1])+rows;
    }
    if(onlyCan&&!canN)h+=G.row(false,'','Gerade kannst du nichts herstellen.','Bau draußen Erzbrocken ab oder sammle Wolle, dann geht es weiter.','');
    if(d.pick>=0)h+=pickHtml();
    win.querySelector('#mnList').innerHTML=h;
    win.querySelector('#mnCoins').textContent=fmt(Math.floor(S.coins));
  }
  function winAct(a){
    if(a[1]==='buy')buyPick(+a[2]);
    else if(a[1]==='slot')putInBar();
    else if(a[1]==='stow'){G.takeTool('pick');G.resetSig();}
    else if(a[1]==='one')craft(a[2],false);
    else if(a[1]==='all')craft(a[2],true);
    else if(a[1]==='fil')onlyCan=!onlyCan;
  }
  function openWin(force){
    if(G.state!=='play'||(hidden()&&!force))return false;   // force: eigene Werkbank eines anderen Mods (mods/meer.js: Korallen-Werkbank unter Wasser)
    setBuild(false,true);
    if(!win){
      win=document.createElement('div');win.id='mnWin';win.className='overlay';win.hidden=true;
      win.innerHTML='<div class="panel wide"><div class="head"><h2>Werkbank</h2><span class="purse"><i class="coin">1</i><b id="mnCoins">0</b></span><button type="button" class="ghost" id="mnClose">Schließen</button></div><div class="list" id="mnList"></div></div>';
      document.body.appendChild(win);
      win.querySelector('#mnClose').addEventListener('click',()=>{closeWin();});
      win.addEventListener('click',e=>{
        const b=e.target.closest('button[data-a]');if(!b||b.disabled)return;
        const a=b.dataset.a.split(':');if(a[0]!=='mn')return;
        try{winAct(a);G.save();renderWin();}catch(err){console.error('Mod-Fehler',err);}
      });
    }
    renderWin();
    win.hidden=false;winOpen=true;winT=performance.now();
    G.setState('modal');
    return true;
  }
  function closeWin(){
    if(!winOpen)return false;
    winOpen=false;if(win)win.hidden=true;
    if(G.state==='modal')G.setState('play');
    return true;
  }
  document.addEventListener('keydown',e=>{
    if(!winOpen||e.repeat||performance.now()-winT<250)return;
    if(e.code==='Escape'||e.code==='KeyE'||e.code==='KeyF'){e.preventDefault();closeWin();}
  });
  document.addEventListener('contextmenu',e=>{if(winOpen)e.preventDefault();});
  const IT={id:'mining-bench',x:CFG.bench.x+.3,z:CFG.bench.z,r:CFG.bench.r,txt:'Rechtsklick: Werkbank benutzen',tt:'Antippen: Werkbank benutzen',use(){openWin();}};
  HOOK.interact.push(w=>okW(w)?[IT]:[]);

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('mnBerg','Bergmann','Baue '+CFG.ach.mined+' Erzbrocken ab',()=>peek().mined>=CFG.ach.mined,1);
    G.achDef('mnKris','Kristalljäger','Sammle '+CFG.ach.crystals+' Kristalle',()=>peek().crystals>=CFG.ach.crystals,2);
    G.achDef('mnMauer','Mauerbauer','Setze '+CFG.ach.placed+' Steinblöcke',()=>peek().placed>=CFG.ach.placed,2);
  }

  /* ================= Schnittstelle für Tests und andere Mods ================= */
  G.shared.mining={
    CFG,PICKS,KIND,RECIPES,GROUPS,MATNAME,MATCOL,VIRT,WX,TIDX,avoid,findSpots,
    listen(fn){LIS.push(fn);},have,times,
    get nodes(){return nodes;},get blocks(){return blocks;},
    get building(){return building;},set building(v){setBuild(v,true);},
    get aim(){return aim;},get current(){return cur;},get winOpen(){return winOpen;},
    give(i){const d=data();d.pick=PICKS[i]?i:-1;G.resetSig();if(d.pick<0){G.takeTool('pick');return false;}return G.giveTool('pick');},
    mine(i){const n=nodes[i];return n&&!n.dead?finish(n):0;},
    craft(id,all){return craft(id,!!all);},
    buy(i){return buyPick(i);},
    why(x,z,ext){return placeWhy(x,z,ext);},
    place(x,z){return placeBlock(x,z);},
    remove(x,z){return removeBlock(x,z);},
    hitBlock(x,z,d){return hurtBlock(blockAt(x,z),d);},
    press(v){held=!!v;},
    toggle(){return toggleBuild();},
    open(force){return openWin(!!force);},close(){return closeWin();},
    coins(){return zCoins();}
  };
});
