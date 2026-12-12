/* Weihnachten: Deko, Weihnachtskleidung und Zombies mit Mützen. Nur im Dezember (wenn das Fest „Weihnachten“ aus mods/seasons.js läuft).
   - Lager: Lichterketten an Zaun, Haus und Shop, Schneemänner, geschmückte Tannen, Laternen, Geschenke unter dem Lichterbaum.
   - Hauptwelten: ein paar Bäume mit Lichtern, Schneemänner und leichter Schneefall.
   - Zombies tragen Weihnachtsmützen, Rentiergeweihe, Elfenmützen, Schals oder rote Nasen (jeder Zombie zufällig, bleibt so).
   - Am Weihnachtsmarkt gibt es Weihnachtskleidung für die eigene Figur. Einmal gekauft gehört sie dir für immer.
   - Tasche · Sachen: Weihnachtsdeko an oder aus.
   Alle Zahlen (Preise, Anzahl, Chancen) sind Vorschläge. Für Tests: G.shared.xmas */
MVZ.mod('xmas',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const data=()=>G.data('xmas',{deco:true,own:{},hello:''});
  const SE=()=>G.shared.seasons,LK=()=>G.shared.looks;
  const isX=()=>{const s=SE();try{return !!s&&s.cur()==='xmas';}catch(e){return false;}};
  const active=()=>isX()&&data().deco!==false;
  const mainW=w=>w<6||(G.WORLDS[w]&&G.WORLDS[w].main);
  let ACT=false;   // einmal pro Bild ausgerechnet

  /* ---------- Farben ---------- */
  const RED=[.85,.16,.15],WHT=[.97,.97,.95],GRN=[.12,.5,.2],GRN2=[.16,.6,.26],GOLD=[1,.82,.25],BRN=[.45,.3,.15],DBR=[.3,.2,.1],COAL=[.08,.08,.08],CAR=[1,.5,.1],CABLE=[.1,.25,.12];
  const BULB=[[1,.22,.2],[1,.85,.2],[.3,.6,1],[.3,.95,.4]];

  /* ---------- Plätze für die Deko ---------- */
  let deco=null;   // {w,bulbs:[[x,y,z,farbe,phase,zaun]],snow:[],firs:[],lamps:[],gifts:[],trees:[],sol:[]}
  function reservedL(){const r=[[G.LAGER_SPAWN.x,G.LAGER_SPAWN.z,3],[22,56.4,2.5],[22,58.6,2],[8.6,75,2],[G.LX||28,70,3.2]];
    try{const b=G.shared.banner&&G.shared.banner.spot;if(b)r.push([b.x,b.z,2.5]);}catch(e){}
    try{const z=G.shared.zoo&&G.shared.zoo.pen;if(z)r.push([z.x,z.z,4]);}catch(e){}
    try{const s=G.shared.story;if(s)for(const v of s.villagers)r.push([v.home.x,v.home.z,2]);}catch(e){}
    try{for(const s of SE().spots)r.push([s.x,s.z,s.k==='tree'?2.2:2]);}catch(e){}
    for(let i=0;i<G.S.workers;i++){const q=G.workerPos?G.workerPos(i):[9.6+(i%4)*1.25,72.6+Math.floor(i/4)*4.4+(i%2)*.6];r.push([q[0],q[1],1.2]);}
    return r;}
  // Dinge, die man anklicken kann (Truhen, Werkbank, Kleiderschrank …), auch freihalten
  function interactSpots(){const r=[];for(const f of HOOK.interact){if(f===myInteract)continue;try{const a=f(G.S.world);if(a)for(const e of a)if(e&&isFinite(e.x)&&isFinite(e.z)&&e.x>-900)r.push([e.x,e.z,Math.max(.8,Math.min(2,(e.r||1.5)*.7))]);}catch(e){}}return r;}
  const myInteract=()=>[];
  function freeAt(x,z,m,res,placed){
    for(const q of res)if(Math.hypot(q[0]-x,q[1]-z)<q[2]+m)return false;
    for(const q of placed)if(Math.hypot(q[0]-x,q[1]-z)<q[2]+m)return false;
    for(const s of G.solids){if(s.dead||s.top<.3)continue;if(x+m>s.x0&&x-m<s.x1&&z+m>s.z0&&z-m<s.z1)return false;}
    return true;}
  // im Lager: Haus (mit Dachrand), Shop-Theke und Weg vom Tor zum Startplatz frei lassen
  const lagerOk=(x,z,m)=>x-m>.3&&x+m<(G.LX||28)-.25&&!(G.onPath&&G.onPath(x,z,m))&&z-m>52.3&&z+m<79.85&&!(x+m>1.5&&x-m<13.8&&z+m>54&&z-m<64.4)&&!(x+m>18.2&&x-m<25.8&&z+m>54.2&&z-m<59.6)&&!(x+m>15&&z+m>68.6&&z-m<71.4);

  /* Lichterkette zwischen zwei Punkten, hängt etwas durch. step: Abstand der Birnen (Vorschlag) */
  function chain(out,x0,z0,x1,z1,y,sag,off,fence,step){const len=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.round(len/(step||.8)));
    for(let i=0;i<=n;i++){const t=i/n,seg=(t*len/2)%1,dip=Math.sin(seg*Math.PI)*sag;
      out.push([x0+(x1-x0)*t+off[0],y-dip,z0+(z1-z0)*t+off[1],(i+((x0*7+z0*3)|0))%4,i*1.9+x0*.7+z0*.3,fence?1:0]);}}

  function plan(add,w){
    const d={w,bulbs:[],snow:[],firs:[],lamps:[],gifts:[],trees:[],sol:[]};
    if(!isX()||!mainW(w))return d;
    const res=reservedL().concat(interactSpots()),placed=[];
    /* Zaun (Pfosten alle 2 Blöcke): Birnen auf der Innenseite */
    const LX=G.LX||28;   // Ostzaun (großes Lager: 40)
    chain(d.bulbs,0,52,LX,52,2.3,.22,[0,.24],true);chain(d.bulbs,LX,52,LX,68,2.3,.22,[-.24,0],true);chain(d.bulbs,LX,72,LX,80,2.3,.22,[-.24,0],true);
    chain(d.bulbs,.25,52,.25,80,2.3,.22,[.24,0],true);chain(d.bulbs,.25,79.75,LX,79.75,2.3,.22,[0,-.24],true);
    /* Haus-Dachrand und Shop-Dach */
    for(const r of[[2.4,54.4,13.6,63.6,3.56],[18.6,54.6,25.46,58.9,3.16]]){const e=.06;
      chain(d.bulbs,r[0],r[1]-e,r[2],r[1]-e,r[4],.08,[0,0]);chain(d.bulbs,r[0],r[3]+e,r[2],r[3]+e,r[4],.08,[0,0]);
      chain(d.bulbs,r[0]-e,r[1],r[0]-e,r[3],r[4],.08,[0,0]);chain(d.bulbs,r[2]+e,r[1],r[2]+e,r[3],r[4],.08,[0,0]);}
    /* Schneemänner, Tannen, Laternen: Kandidaten der Reihe nach, nur freie Plätze (Anzahl Vorschlag) */
    const put=(list,cands,m,max,k)=>{for(const c of cands){if(list.length>=max)break;if(!lagerOk(c[0],c[1],m)||!freeAt(c[0],c[1],m,res,placed))continue;
      list.push({x:c[0],z:c[1],yaw:Math.atan2(G.LAGER_SPAWN.x-c[0],G.LAGER_SPAWN.z-c[1])});placed.push([c[0],c[1],m+.4]);d.sol.push(add(c[0]-k,c[1]-k,c[0]+k,c[1]+k,k>.3?1.9:2,{}));}};
    put(d.snow,[[LX-2.6,76.4],[24.6,61.6],[15.6,54],[20.6,64.6],[2,66],[25.8,76.2],[22.6,62.6],[2,70.5],[14.6,77.6],[24,53.8]],.7,2,.45);
    put(d.firs,[[LX-1.15,55.4],[1.3,53.2],[LX-1.4,78.9],[1.25,79],[29.2,53.4],[14.3,64.3],[LX-1.2,60.5]],.8,3,.35);
    put(d.lamps,[[25.2,66.4],[25.2,73.6],[19.6,66.2],[19.4,73.8],[14.2,66],[14.2,74],[23,64.6],[23,75.4]],.35,4,.12);
    for(const f of d.firs)for(let k=0;k<12;k++){const a=k*2.3,lv=k%3,r=.83-lv*.22,y=.75+lv*.65;d.bulbs.push([f.x+Math.cos(a)*(r+.04),y,f.z+Math.sin(a)*(r+.04),k%4,k*1.3+f.x,0]);}
    /* Geschenke unter dem Lichterbaum vom Weihnachtsmarkt */
    try{const t=SE().spots.find(s=>s.k==='tree');if(t){const GC=[[.85,.16,.15],[.2,.45,.9],[.95,.8,.2],[.2,.65,.3],[.75,.35,.85]];
      for(let k=0;k<6;k++){const a=k*1.05+.4,r=1.15+(k%2)*.25,s=.18+(k%3)*.06;d.gifts.push({x:t.x+Math.cos(a)*r,z:t.z+Math.sin(a)*r,s,h:s*(1.2+(k%2)*.5),c:GC[k%5],b:GC[(k+2)%5]});}}}catch(e){}
    /* Hauptwelt draußen: Bäume mit Lichtern und Schneemänner (fest pro Welt, nicht jedes Mal anders) */
    const W=G.W;if(!W.lava){
      const XT=W.xmasTree||{r1:1.72,y1:2.95,r2:1.12,y2:4.55};   // eigene Baumform einer Welt (mods/themen.js)
      const trees=(W.trees||[]).filter(t=>!G.inLager(t[0],t[1])&&G.hash(Math.round(t[0]),Math.round(t[1]))<.45).slice(0,8);   // höchstens 8 Bäume (Vorschlag)
      for(const t of trees){d.trees.push({x:t[0],z:t[1]});
        for(let k=0;k<16;k++){const a=k/16*6.283,q=XT.r1;d.bulbs.push([t[0]+Math.max(-q,Math.min(q,Math.cos(a)*2.4)),XT.y1,t[1]+Math.max(-q,Math.min(q,Math.sin(a)*2.4)),k%4,k*1.7+t[0],0]);}
        for(let k=0;k<10;k++){const a=k/10*6.283,q=XT.r2;d.bulbs.push([t[0]+Math.max(-q,Math.min(q,Math.cos(a)*1.6)),XT.y2,t[1]+Math.max(-q,Math.min(q,Math.sin(a)*1.6)),(k+1)%4,k*2.1+t[1],0]);}}
      let sc=null;try{sc=G.shared.soccer&&G.shared.soccer.spot;}catch(e){}
      const sp=(W.spawners||[]).map(s=>[s[0]*G.TILE+2,s[1]*G.TILE+2]),po=(W.portals||[]).map(p=>[p.x,p.z]),wt=(W.trees||[]).map(t=>[t[0],t[1]]);
      const okW=(x,z)=>{if(x<LX+2&&z>49)return false;for(const a of[[0,0],[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]])if(G.tileAt(x+a[0],z+a[1])!=='G')return false;
        if(sp.some(q=>Math.hypot(q[0]-x,q[1]-z)<6)||po.some(q=>Math.hypot(q[0]-x,q[1]-z)<5)||wt.some(q=>Math.hypot(q[0]-x,q[1]-z)<3))return false;
        if(sc&&x>sc.x0-3&&x<sc.x1+3&&z>sc.z0-3&&z<sc.z1+3)return false;return freeAt(x,z,.8,res,placed);};
      const ws=[];for(let k=0;k<120&&ws.length<3;k++){const x=4+G.hash(k*3+w,17)*(G.WX-8),z=4+G.hash(k*5+w,29)*(G.WZ-8);   // 3 Schneemänner pro Welt (Vorschlag)
        if(!okW(x,z))continue;ws.push({x,z,yaw:G.hash(k,w)*6.28});placed.push([x,z,6]);d.sol.push(add(x-.45,z-.45,x+.45,z+.45,1.9,{}));}
      d.snow=d.snow.concat(ws);}
    const off=data().deco===false;for(const s of d.sol)s.dead=off;
    return d;}
  HOOK.solids.push((add,w)=>{deco=null;deco=plan(add,w);});
  HOOK.interact.push(myInteract);

  /* ---------- Feste Teile (werden einmal gebaut) ---------- */
  function snowman(m,x,z,yaw){const b=M.mul(M.tr(x,0,z),M.ry(yaw));
    m.box(b,-.45,0,-.45,.45,.75,.45,WHT);m.box(b,-.36,.75,-.36,.36,1.28,.36,WHT);m.box(b,-.26,1.28,-.26,.26,1.74,.26,WHT);
    m.box(b,-.16,1.5,.26,-.08,1.58,.28,COAL);m.box(b,.08,1.5,.26,.16,1.58,.28,COAL);m.box(b,-.04,1.4,.26,.04,1.47,.48,CAR);   // Augen und Karottennase
    for(const y of[.9,1.06])m.box(b,-.04,y,.36,.04,y+.07,.38,COAL);
    m.box(b,-.3,1.74,-.3,.3,1.8,.3,COAL);m.box(b,-.2,1.8,-.2,.2,2.14,.2,COAL);m.box(b,-.205,1.82,-.205,.205,1.88,.205,RED);   // Zylinder
    m.box(b,-.37,1.22,-.37,.37,1.34,.37,RED);m.box(b,.1,.95,.34,.22,1.24,.42,RED);   // Schal
    for(const sd of[-1,1]){m.box(b,sd<0?-.9:.36,1.05,-.03,sd<0?-.36:.9,1.11,.03,DBR);m.box(b,sd<0?-.9:.78,1.11,-.03,sd<0?-.84:.84,1.3,.03,DBR);}}
  function fir(m,x,z){m.box(null,x-.12,0,z-.12,x+.12,.5,z+.12,BRN);
    for(let k=0;k<3;k++){const r=.85-k*.22,y=.45+k*.65;m.box(null,x-r,y,z-r,x+r,y+.7,z+r,k%2?GRN2:GRN);}
    m.box(null,x-.12,2.4,z-.12,x+.12,2.66,z+.12,GOLD);
    for(let k=0;k<9;k++){const a=k*2.7+1,lv=k%3,r=.83-lv*.22,y=.6+lv*.65+.3;m.box(null,x+Math.cos(a)*r-.08,y,z+Math.sin(a)*r-.08,x+Math.cos(a)*r+.08,y+.16,z+Math.sin(a)*r+.08,[RED,GOLD,[.3,.5,1]][k%3]);}}
  function lamp(m,x,z){m.box(null,x-.18,0,z-.18,x+.18,.12,z+.18,DBR);m.box(null,x-.06,.12,z-.06,x+.06,1.65,z+.06,[.18,.18,.2]);
    m.box(null,x-.17,1.65,z-.17,x+.17,1.7,z+.17,[.18,.18,.2]);m.box(null,x-.14,1.7,z-.14,x+.14,2.02,z+.14,[1.5,1.25,.6]);
    m.box(null,x-.2,2.02,z-.2,x+.2,2.1,z+.2,[.18,.18,.2]);m.box(null,x-.1,2.1,z-.1,x+.1,2.2,z+.1,[.18,.18,.2]);
    m.box(null,x-.1,1.25,z-.1,x+.1,1.45,z+.1,RED);m.box(null,x-.15,1.3,z-.03,x+.15,1.4,z+.03,GRN);}   // rote Schleife
  HOOK.stat.push((m,w2,world)=>{const d=deco;if(!d||d.w!==world||data().deco===false||!isX())return;const fd=G.fenceDown;
    for(const s of d.snow)snowman(m,s.x,s.z,s.yaw);
    for(const f of d.firs)fir(m,f.x,f.z);
    for(const l of d.lamps)lamp(m,l.x,l.z);
    for(const g of d.gifts){m.box(null,g.x-g.s,0,g.z-g.s,g.x+g.s,g.h,g.z+g.s,g.c);m.box(null,g.x-.04,0,g.z-g.s-.01,g.x+.04,g.h+.01,g.z+g.s+.01,g.b);m.box(null,g.x-g.s-.01,0,g.z-.04,g.x+g.s+.01,g.h+.01,g.z+.04,g.b);
      m.box(null,g.x-.08,g.h,g.z-.08,g.x+.08,g.h+.1,g.z+.08,g.b);}
    for(const t of d.trees)m.box(null,t.x-.13,5.7,t.z-.13,t.x+.13,6.05,t.z+.13,GOLD);   // Stern auf dem Baum
    // Birnen (gedimmt) und Kabel; im Spiel blinken sie darüber hell
    let prev=null;for(const b of d.bulbs){if(b[5]&&fd)continue;const c=BULB[b[3]];m.box(null,b[0]-.06,b[1]-.14,b[2]-.06,b[0]+.06,b[1]-.02,b[2]+.06,[c[0]*.5,c[1]*.5,c[2]*.5]);
      m.box(null,b[0]-.025,b[1]-.03,b[2]-.025,b[0]+.025,b[1],b[2]+.025,CABLE);
      if(prev&&Math.hypot(prev[0]-b[0],prev[2]-b[2])<1.3){const x0=Math.min(prev[0],b[0])-.015,x1=Math.max(prev[0],b[0])+.015,z0=Math.min(prev[2],b[2])-.015,z1=Math.max(prev[2],b[2])+.015,y=Math.max(prev[1],b[1]);m.box(null,x0,y-.02,z0,x1,y+.005,z1,CABLE);}
      prev=b;}
  });

  /* ---------- Zombies ---------- */
  const OKK={N:1,E:1,M:1,T:1,S:1,RZ:1,RL:1,RG:1};   // normale Zombies mit normalem Kopf (Bosse, Geister, Unterwasser haben eigene Köpfe)
  const okZ=z=>!!OKK[z.t.k]&&!z.t.ghost&&!z.t.uw&&(z.t.size||1)<1.5&&!z._fs;
  // Vorschlag: 40 % Weihnachtsmütze, 25 % Rentiergeweih, 15 % Elfenmütze, 20 % ohne Mütze; 45 % Schal; 30 % rote Nase
  function dress(z){const r=Math.random();z._xm={h:r<.4?1:r<.65?2:r<.8?3:0,sc:Math.random()<.45?1+((Math.random()*3)|0):0,n:Math.random()<.3};
    if(!z._xm.h&&!z._xm.sc&&!z._xm.n)z._xm.n=true;}
  HOOK.zombie.push(z=>{if(!z._xm)dress(z);z.noHat=ACT&&z._xm.h>=2&&okZ(z);});
  HOOK.update.push(()=>{ACT=active();});
  const SCARF=[null,[[.85,.16,.15],WHT],[[.15,.55,.25],WHT],[[.2,.4,.85],[1,.85,.25]]];
  function antlers(mesh,b,s,y0,al){const c=[.55,.38,.2];
    for(const sd of[-1,1]){const x=sd*.17;
      mesh.box(b,(x-.035)*s,y0*s,-.035*s,(x+.035)*s,(y0+.32)*s,.035*s,c,al);
      mesh.box(b,Math.min(x,x+sd*.2)*s,(y0+.2)*s,-.03*s,Math.max(x,x+sd*.2)*s,(y0+.26)*s,.03*s,c,al);
      mesh.box(b,(x+sd*.17-.03)*s,(y0+.26)*s,-.03*s,(x+sd*.17+.03)*s,(y0+.42)*s,.03*s,c,al);
      mesh.box(b,(x-.03)*s,(y0+.32)*s,-.03*s,(x+.03)*s,(y0+.44)*s,.03*s,c,al);
      mesh.box(b,Math.min(x,x-sd*.1)*s,(y0+.36)*s,-.025*s,Math.max(x,x-sd*.1)*s,(y0+.41)*s,.025*s,c,al);}}
  function elfHat(mesh,b,s,y0,al,t){const g=[.15,.62,.28],g2=[.1,.5,.22];
    mesh.box(b,-.29*s,y0*s,-.29*s,.29*s,(y0+.09)*s,.29*s,RED,al);
    mesh.box(b,-.25*s,(y0+.09)*s,-.25*s,.25*s,(y0+.22)*s,.25*s,g,al);
    mesh.box(b,-.18*s,(y0+.22)*s,-.24*s,.18*s,(y0+.34)*s,.12*s,g2,al);
    mesh.box(b,-.11*s,(y0+.34)*s,-.26*s,.11*s,(y0+.44)*s,-.02*s,g,al);
    mesh.box(b,-.06*s,(y0+.4)*s,-.4*s,.06*s,(y0+.48)*s,-.2*s,g2,al);
    const sw=Math.sin(t*5)*.03;mesh.box(b,(-.06+sw)*s,(y0+.3)*s,-.5*s,(.06+sw)*s,(y0+.42)*s,-.38*s,GOLD,al);}   // Glöckchen
  function bigHat(mesh,b,s,y0,al){   // Weihnachtsmütze der Spieler: lang, hängt nach hinten, dicker Bommel
    mesh.box(b,-.31*s,y0*s,-.31*s,.31*s,(y0+.12)*s,.31*s,WHT,al);mesh.box(b,-.27*s,(y0+.12)*s,-.27*s,.27*s,(y0+.26)*s,.27*s,RED,al);
    mesh.box(b,-.2*s,(y0+.26)*s,-.26*s,.2*s,(y0+.38)*s,.14*s,RED,al);mesh.box(b,-.12*s,(y0+.32)*s,-.4*s,.12*s,(y0+.42)*s,-.1*s,RED,al);
    mesh.box(b,-.07*s,(y0+.22)*s,-.5*s,.07*s,(y0+.36)*s,-.36*s,RED,al);mesh.box(b,-.12*s,(y0+.06)*s,-.6*s,.12*s,(y0+.26)*s,-.44*s,WHT,al);}
  function scarf(mesh,b,s,c,al){mesh.box(b,-.29*s,1.4*s,-.2*s,.29*s,1.54*s,.2*s,c[0],al);mesh.box(b,-.295*s,1.45*s,-.205*s,.295*s,1.49*s,.205*s,c[1],al);
    mesh.box(b,.06*s,1.06*s,.16*s,.18*s,1.42*s,.22*s,c[0],al);mesh.box(b,.055*s,1.1*s,.215*s,.185*s,1.15*s,.225*s,c[1],al);}
  function drawZombies(dyn){const xs=G.S.xmas,t=G.time;
    for(const z of G.zombies){if(!z._xm||z.dead||!okZ(z))continue;if(Math.abs(z.x-P.x)>45||Math.abs(z.z-P.z)>45)continue;
      let s=z.grow*(z.t.size||1);if(z.dying>0)s*=Math.max(.05,z.dying/.35);
      let zx=z.x,zz=z.z,zy=z.y;if(z.recoil>0){const q=Math.sin(Math.min(1,z.recoil/.14)*Math.PI)*.22*(z.t.size||1);zx+=(z.rx||0)*q;zz+=(z.rz||0)*q;zy+=q*.25;}
      const b=M.mul(M.tr(zx,zy,zz),M.ry(z.yaw)),X=z._xm;
      if(X.h===1&&!xs)G.santaHat(dyn,b,s,1);
      else if(X.h===2)antlers(dyn,b,s,2.0,1);
      else if(X.h===3)elfHat(dyn,b,s,1.99,1,t+z.x);
      if(X.sc)scarf(dyn,b,s,SCARF[X.sc],1);
      if(X.n)dyn.box(b,-.055*s,1.635*s,.26*s,.055*s,1.725*s,.35*s,[1.25,.12,.1]);}}

  /* ---------- Spieler-Kleidung (Figuren-Editor in mods/looks.js) ---------- */
  // [Schlüssel, Name, Grundpreis (Vorschlag, steigt mit dem Level wie im Editor), Beschreibung]
  const SHOP=[['hat:5','Weihnachtsmütze',600,'Lang, mit dickem Bommel'],['hat:6','Rentiergeweih',1000,'Zwei Geweihe auf dem Kopf'],['hat:7','Elfenmütze',800,'Grün, mit Glöckchen'],
    ['x:xpulli','Weihnachtspulli',900,'Muster mit Tannen und Schnee'],['x:xschal','Lichterschal',1200,'Schal mit blinkenden Lichtern'],['x:xnase','Rote Nase',300,'Leuchtet rot']];
  const L0=LK();
  if(L0){L0.REQ.xmas={txt:'Gibt es im Dezember auf dem Weihnachtsmarkt',lbl:'Markt',ok:()=>false};
    for(const e of SHOP){const v=e[0].slice(e[0].indexOf(':')+1);
      if(e[0].startsWith('hat:')){if(!L0.HATS.some(h=>h[0]===+v))L0.HATS.push([+v,e[1],e[2],'xmas']);}
      else if(!L0.EXTRAS.some(x=>x.id===v))L0.EXTRAS.push({id:v,name:e[1],p:e[2],req:'xmas'});}}
  const owns=k=>{const L=LK();return !!(L&&L.data().own[k]);};
  const price=e=>{const L=LK();return L?L.cost(e[2]):e[2];};
  HOOK.heroDraw.push((mesh,base,h)=>{const L=h.look;if(!L)return;const helm=h.armor&&h.armor[0],chest=h.armor&&h.armor[1],t=performance.now()/1000,X=Array.isArray(L.x)?L.x:[];
    if(!helm&&L.hat>=5){if(L.hat===5)bigHat(mesh,base,1,2.0,1);else if(L.hat===6){mesh.box(base,-.285,1.97,-.08,.285,2.06,.0,[.55,.38,.2]);antlers(mesh,base,1,2.04,1);}else if(L.hat===7)elfHat(mesh,base,1,2.0,1,t);}
    if(X.indexOf('xpulli')>=0&&!chest){const f=L.g==='f',bw=(f?.27:.3)+.008,zf=.168;
      for(const zs of[1,-1]){const z0=zs>0?.16:-zf,z1=zs>0?zf:-.16;
        mesh.box(base,-bw,1.08,z0,bw,1.16,z1,WHT);mesh.box(base,-bw,.75,z0,bw,.81,z1,WHT);
        for(let k=0;k<3;k++){const x=-.18+k*.18;mesh.box(base,x-.07,1.2,z0,x+.07,1.26,z1,GRN);mesh.box(base,x-.045,1.26,z0,x+.045,1.32,z1,GRN);mesh.box(base,x-.02,1.32,z0,x+.02,1.37,z1,GRN);}
        for(let k=0;k<4;k++){const x=-.21+k*.14,y=k%2?.88:.94;mesh.box(base,x-.03,y,z0,x+.03,y+.06,z1,WHT);}
        mesh.box(base,-.1,1.43,z0,.1,1.5,z1,RED);}
      mesh.box(base,-bw,1.08,-.168,-bw+.01,1.16,.168,WHT);mesh.box(base,bw-.01,1.08,-.168,bw,1.16,.168,WHT);}
    if(X.indexOf('xschal')>=0){const g=[.15,.55,.25];mesh.box(base,-.29,1.4,-.2,.29,1.55,.2,g);mesh.box(base,.06,1.05,.17,.17,1.42,.22,g);
      for(let k=0;k<6;k++){const on=Math.sin(t*2.2+k*1.7)>0,c=BULB[k%4],cc=on?[c[0]*1.7,c[1]*1.7,c[2]*1.7]:[c[0]*.5,c[1]*.5,c[2]*.5],x=-.24+k*.096;mesh.box(base,x-.03,1.44,.2,x+.03,1.5,.23,cc);}
      for(let k=0;k<3;k++){const on=Math.sin(t*2.2+k*2.3+1)>0,c=BULB[(k+2)%4],cc=on?[c[0]*1.7,c[1]*1.7,c[2]*1.7]:[c[0]*.5,c[1]*.5,c[2]*.5],y=1.12+k*.1;mesh.box(base,.085,y,.22,.145,y+.05,.235,cc);}}
    if(X.indexOf('xnase')>=0)mesh.box(base,-.05,1.645,.26,.05,1.735,.34,[1.25,.12,.1]);
  });
  function wearing(k){const L=LK();if(!L)return false;const l=L.get(),v=k.slice(k.indexOf(':')+1);return k.startsWith('hat:')?l.hat===+v:Array.isArray(l.x)&&l.x.includes(v);}
  function wear(k,on){const L=LK();if(!L)return false;const l=L.get(),v=k.slice(k.indexOf(':')+1);
    if(k.startsWith('hat:'))l.hat=on?+v:(l.hat===+v?0:l.hat);else{l.x=(l.x||[]).filter(q=>q!==v);if(on)l.x.push(v);}
    L.set(l);return true;}
  function buy(k){const e=SHOP.find(q=>q[0]===k),L=LK();if(!e||!L)return false;if(owns(k))return true;
    if(!isX()){G.toast('Weihnachtskleidung gibt es nur im Dezember auf dem Weihnachtsmarkt.');return false;}
    if(!G.pay(price(e))){G.toast('Dafür hast du nicht genug Münzen.');G.SND.no&&G.SND.no();return false;}
    L.data().own[k]=1;data().own[k]=1;wear(k,true);G.SND.coin&&G.SND.coin();
    G.toast(e[1]+' gehört jetzt dir, für immer! Du hast es gleich angezogen.');
    try{const a=G.shared.album;if(a){a.give('looks1');if(Object.keys(L.data().own).length>=15)a.give('looks2');}}catch(er){}
    G.save&&G.save();return true;}

  /* ---------- Weihnachtsmarkt: Abschnitt Weihnachtskleidung ---------- */
  const icons={};
  const ICON={
    'hat:5':x=>{x.fillStyle='#d32f2f';x.beginPath();x.moveTo(6,24);x.lineTo(16,6);x.lineTo(26,24);x.fill();x.fillStyle='#fff';x.fillRect(4,22,24,6);x.beginPath();x.arc(17,6,4,0,7);x.fill();},
    'hat:6':x=>{x.strokeStyle='#8d5a2b';x.lineWidth=3;x.beginPath();for(const s of[-1,1]){x.moveTo(16+s*4,28);x.lineTo(16+s*5,8);x.moveTo(16+s*4,16);x.lineTo(16+s*12,12);x.lineTo(16+s*12,4);}x.stroke();},
    'hat:7':x=>{x.fillStyle='#2e9d48';x.beginPath();x.moveTo(6,24);x.lineTo(14,6);x.lineTo(27,4);x.lineTo(24,24);x.fill();x.fillStyle='#d32f2f';x.fillRect(4,22,24,6);x.fillStyle='#ffd54f';x.beginPath();x.arc(27,6,3.5,0,7);x.fill();},
    'x:xpulli':x=>{x.fillStyle='#c62828';x.fillRect(8,6,16,22);x.fillRect(2,8,6,14);x.fillRect(24,8,6,14);x.fillStyle='#fff';x.fillRect(8,14,16,3);x.fillStyle='#2e7d32';for(const a of[11,16,21]){x.beginPath();x.moveTo(a-3,25);x.lineTo(a,19);x.lineTo(a+3,25);x.fill();}},
    'x:xschal':x=>{x.fillStyle='#2e8b40';x.fillRect(4,8,24,7);x.fillRect(18,15,6,14);const c=['#ff4d4d','#ffd54f','#4d8dff','#4dff6a'];for(let k=0;k<5;k++){x.fillStyle=c[k%4];x.fillRect(5+k*5,10,3,3);}},
    'x:xnase':x=>{x.fillStyle='#ff3030';x.beginPath();x.arc(16,16,9,0,7);x.fill();x.fillStyle='#ffb0b0';x.beginPath();x.arc(13,13,3,0,7);x.fill();}};
  const icon=k=>{if(icons[k])return icons[k];const c=document.createElement('canvas');c.width=c.height=32;ICON[k](c.getContext('2d'));return icons[k]=c.toDataURL();};
  G.css('#fsBox .xmh{margin:12px 0 4px;text-align:center;color:#9fe39a;font-size:14px}#fsBox .xmg{display:grid;grid-template-columns:1fr 1fr;gap:2px 12px}'+
    '#fsBox .xmg .it{margin:4px 0}#fsBox .xmg small{color:#ffcdd2;font-weight:500}#fsBox button.on{background:#2e7d32}#fsBox button.ow{background:#555}'+
    '@media (max-width:620px){#fsBox .xmg{grid-template-columns:1fr}}@media (max-height:420px){#fsBox .pn{padding:8px 12px;font-size:12px}#fsBox h3{margin:0 0 4px}#fsBox .it{margin:2px 0}#fsBox .it img{width:26px;height:26px}#fsBox button{padding:5px 9px;font-size:12px}}');
  function marketHtml(){if(!LK())return'';let h='<div class="xmh">Weihnachtskleidung · gehört dir für immer</div><div class="xmg">';
    for(const e of SHOP){const k=e[0],own=owns(k),on=own&&wearing(k);
      h+='<div class="it"><img src="'+icon(k)+'" alt=""><span>'+G.esc(e[1])+'<br><small>'+G.esc(e[3])+'</small></span>'+
        (own?'<button data-x="wear:'+k+'" class="'+(on?'on':'ow')+'">'+(on?'Ausziehen':'Anziehen')+'</button>':'<button data-x="buy:'+k+'">'+G.fmt(price(e))+' Münzen</button>')+'</div>';}
    return h+'</div>';}
  function marketClick(id){const i=id.indexOf(':'),a=id.slice(0,i),k=id.slice(i+1);if(!SHOP.some(e=>e[0]===k))return false;
    if(a==='buy')buy(k);else if(a==='wear'){const on=!wearing(k);wear(k,on);G.toast(on?'Angezogen!':'Ausgezogen.');}return true;}
  if(SE()&&SE().marketExt)SE().marketExt({html:marketHtml,click:marketClick});

  /* ---------- Zeichnen: Blinken, Laternenschein, Schnee, Zombies ---------- */
  const NF=60,FL=new Float32Array(NF*4);for(let i=0;i<FL.length;i++)FL[i]=Math.random();   // 60 Flocken (Vorschlag, leichter Schneefall)
  const md=(v,l)=>((v%l)+l)%l;
  const roofed=(x,z)=>(x>2.2&&x<13.8&&z>54.2&&z<63.8)||(x>18.4&&x<25.6&&z>54.4&&z<59.1);
  HOOK.render.push(dyn=>{if(!ACT||G.state==='menu')return;
    try{if(G.shared.looks&&G.shared.looks.isOpen)return;}catch(e){}
    const t=G.time,d=deco,px=P.x,pz=P.z;
    if(d&&d.w===G.S.world){const fd=G.fenceDown;
      for(const b of d.bulbs){if(b[5]&&fd)continue;if(Math.abs(b[0]-px)>38||Math.abs(b[2]-pz)>38)continue;
        if(Math.sin(t*1.6+b[4])<.2)continue;const c=BULB[b[3]];dyn.box(null,b[0]-.068,b[1]-.15,b[2]-.068,b[0]+.068,b[1]-.01,b[2]+.068,[c[0]*1.8,c[1]*1.8,c[2]*1.8]);}
      for(const l of d.lamps){if(Math.abs(l.x-px)>30||Math.abs(l.z-pz)>30)continue;const f=1.55+.12*Math.sin(t*7+l.x*3)*Math.sin(t*3.3+l.z);dyn.box(null,l.x-.09,1.74,l.z-.09,l.x+.09,1.92,l.z+.09,[f*1.2,f,f*.45]);}
      for(const tr of d.trees){if(Math.abs(tr.x-px)>40||Math.abs(tr.z-pz)>40)continue;const k=1.3+.5*Math.sin(t*2+tr.x);dyn.box(null,tr.x-.15,5.68,tr.z-.15,tr.x+.15,6.07,tr.z+.15,[k*1.1,k*.9,k*.3]);}}
    // leichter Schneefall, wenn das Wetter nicht schon schneien lässt (nur Hauptwelten, nicht unter Wasser)
    let snowing=false;try{snowing=!!(G.shared.weather&&G.shared.weather.snow);}catch(e){}
    let uw=false;try{const u=G.shared.underwater;uw=!!(u&&u.worlds&&u.worlds.includes(G.S.world));}catch(e){}
    if(!snowing&&!uw&&mainW(G.S.world)&&!G.W.lava&&!G.W.roof){const R=9,L=18,H=9,lx=px-R,lz=pz-R;
      for(let i=0;i<NF;i++){const j=i*4,v=1.1*(.7+.6*FL[j+3]);
        const x=lx+md(FL[j]*L+.4*t-lx,L)+Math.sin(t*.9+i*1.7)*.35,z=lz+md(FL[j+1]*L+.2*t-lz,L)+Math.cos(t*.7+i*2.3)*.35,y=H-.4-md(FL[j+2]*H+v*t,H);
        if(roofed(x,z)&&y<4.7)continue;if(Math.abs(x-px)<1.4&&Math.abs(z-pz)<1.4&&y>P.y&&y<P.y+3.3)continue;
        const s=.035+.035*FL[j+3];dyn.box(null,x-s,y-s,z-s,x+s,y+s,z+s,[1.4,1.4,1.45]);}}
    drawZombies(dyn);
  });

  /* ---------- Tasche · Sachen: an und aus ---------- */
  const row=()=>{if(!isX())return'';const on=data().deco!==false;
    return G.grp('Weihnachten')+G.row(on,G.swt('#c62828'),'Weihnachtsdeko ist '+(on?'an':'aus'),
      'Lichterketten, Schneemänner, Schneeflocken und Zombies mit Mützen. Weihnachtskleidung gibt es am Weihnachtsmarkt im Lager.',G.act(on?'Ausschalten':'Einschalten','xmas:toggle'));};
  if(G.tabExt)G.tabExt('istuff',row);
  function setDeco(on){const d=data();d.deco=!!on;ACT=active();if(deco)for(const s of deco.sol)s.dead=!on;
    for(const z of G.zombies)z.noHat=false;G.refresh();}
  HOOK.shopAct.push((k,a)=>{if(k!=='xmas')return false;if(a[1]==='toggle'){setDeco(data().deco===false);G.toast(data().deco?'Weihnachtsdeko ist an.':'Weihnachtsdeko ist aus.');}return true;});
  HOOK.start.push(()=>{ACT=active();const y=String(new Date().getFullYear());if(isX()&&!SE().data().force&&data().hello!==y){data().hello=y;setTimeout(()=>{if(G.state==='play')G.toast('Neu am Weihnachtsmarkt: Weihnachtskleidung für deine Figur!');},7000);}});

  G.shared.xmas={data,active,isX,SHOP,buy,wear,wearing,owns,setDeco,get deco(){return deco;},okZ,dress};
});
