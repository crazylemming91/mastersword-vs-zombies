/* Lager ausbauen: Pfeiltürme am Zaun, die von selbst schießen, ein stärkerer Zaun und Fallen vor dem Tor.
   Alles wird im Shop unter „Lager“ mit Münzen gekauft. Der Ausbau gilt in jeder Welt 1 bis 6 (ein Stand für alle),
   in versteckten Welten (Index ab 6) ruht er. Türme und Fallen nehmen dem Spieler keine Belohnung weg:
   An Zombies, die der Spieler schon getroffen hat, und an Bossen machen sie nie den letzten Schlag (Regel wie beim Hund).
   Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.camp (ganz unten). */
MVZ.mod('camp',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hex=G.hex,clamp=G.clamp,hyp=Math.hypot;

  /* ================= Vorgaben und Vorschläge (alle Zahlen hier) ================= */
  const CFG={
    worlds:6,                              // Ausbau wirkt in den Welten mit Index 0 bis 5
    lastHit:true,                          // Spieler-Zombies und Bossen nie den letzten Schlag nehmen
    onlyAggro:true,                       // true: Türme schießen nur auf Zombies, die schon angreifen
    boss:1.8,                              // ab dieser Größe gilt ein Zombie als Boss
    tower:{buy:[2000,8000,30000,100000],   // Preis für den 1., 2., 3. und 4. Turm (egal an welchem Platz)
      up:[3000,10000,35000,120000],        // Ausbau auf Stufe 2, 3, 4, 5
      base:[15,30,55,90,140],              // Grundschaden je Stufe
      pct:[.15,.2,.25,.32,.4],             // oder dieser Anteil von G.damage(), wenn das mehr ist
      every:[1.2,1.1,1,.85,.7],            // Sekunden zwischen zwei Schüssen
      range:[14,15.5,17,18.5,20],          // Reichweite in Blöcken
      speed:42,half:.7,top:3.6},           // Pfeiltempo, halbe Sockelbreite, Höhe der Kollision
    fence:{price:[1500,6000,25000,80000,250000],
      dmg:[1.5,2,3,4,6],                   // Faktor auf den Zaun-Schaden (MOD.fence)
      hp:[1.25,1.5,2,2.5,3]},              // Faktor auf das Zaun-Leben in der Lager-Verteidigung (liest defense.js)
    trap:{price:3000,up:[10000,30000],     // Kauf und Ausbau auf Stufe 2, 3. Umbauen kostet nichts, die Stufe bleibt
      step:.9,                             // so nah an der Mitte der Platte löst ein Zombie sie aus
      stachel:{name:'Stachelfalle',kurz:'Stacheln',r:1.3,pct:[.6,.8,1],base:[40,90,180],every:[3,2.6,2.2]},
      eis:{name:'Eisfalle',kurz:'Eis',r:2,freeze:[2.5,3,3.5],boss:.5,every:[8,7,6],rest:2},   // rest: so lange nach dem Auftauen friert eine Falle denselben Zombie nicht wieder ein
      feuer:{name:'Feuerfalle',kurz:'Feuer',r:1.5,burn:[5,7,9],every:[6,5,4]}},
    ach:{hits:100}
  };
  const T=CFG.tower,F=CFG.fence,TR=CFG.trap,KINDS=['stachel','eis','feuer'];
  /* Plätze: Türme innen am Zaun (in jeder Welt gleich), Fallen in einer Reihe vor dem Tor */
  const TOWERS=[
    {x:26.9,z:66.7,name:'Torturm 1',wo:'links vom Tor',lad:[-1,0]},
    {x:26.9,z:73.3,name:'Torturm 2',wo:'rechts vom Tor',lad:[-1,0]},
    {x:26.7,z:53.3,name:'Eckturm 1',wo:'in der Ecke hinten rechts',lad:[0,1]},
    {x:1.6,z:53.3,name:'Eckturm 2',wo:'in der Ecke beim Haus',lad:[1,0]}];
  const TRAPS=[{x:29.6,z:68.2,name:'Falle links'},{x:29.6,z:70,name:'Falle Mitte'},{x:29.6,z:71.8,name:'Falle rechts'}];
  const SHIFT=[[0,0],[1.2,0],[2.2,0],[0,-.9],[0,.9],[1.2,-.9],[1.2,.9]];   // Ausweichplätze, falls in einer Welt etwas im Weg ist
  const AREA={x0:28.7,z0:67,x1:32,z1:73};                                 // Tor-Vorfeld
  const LINES=[[0,52,28,52,1],[28,52,28,68,0],[28,72,28,80,0]];            // Zaun-Stücke des Kerns (letzte Zahl: läuft entlang x)
  /* Großes Lager (3.12.): Zaun und Tor stehen bei x = G.LX (40 statt 28). Torturm, Eckturm, Fallen und Zaun rücken mit. */
  const BASE={tw:TOWERS.map(t=>t.x),tr:TRAPS.map(t=>t.x),a0:AREA.x0,a1:AREA.x1};
  function relayout(){const dx=(G.LX||28)-28;for(let i=0;i<3;i++)TOWERS[i].x=BASE.tw[i]+dx;TRAPS.forEach((t,i)=>{t.x=BASE.tr[i]+dx;});AREA.x0=BASE.a0+dx;AREA.x1=BASE.a1+dx;
    LINES[0][2]=28+dx;LINES[1][0]=LINES[1][2]=LINES[2][0]=LINES[2][2]=28+dx;}
  const TH=3.4,PF=3.56;                                                    // Plattform: Unterkante und Boden

  /* ================= Daten ================= */
  let d=null;
  function D(){
    const S=G.S;
    if(!d||!S.mods||S.mods.camp!==d){
      d=G.data('camp',{tw:[0,0,0,0],fence:0,tr:[['',0],['',0],['',0]],hits:0,kills:0,hint:0});
      if(!Array.isArray(d.tw))d.tw=[];
      for(let i=0;i<4;i++)d.tw[i]=clamp(Math.floor(+d.tw[i]||0),0,5);
      d.tw.length=4;d.fence=clamp(Math.floor(+d.fence||0),0,5);
      if(!Array.isArray(d.tr))d.tr=[];
      for(let i=0;i<3;i++){const t=Array.isArray(d.tr[i])?d.tr[i]:['',0],k=KINDS.indexOf(t[0])>=0?t[0]:'';d.tr[i]=[k,k?clamp(Math.floor(+t[1]||1),1,3):0];}
      d.tr.length=3;d.hits=+d.hits||0;d.kills=+d.kills||0;
    }
    return d;
  }
  const on=()=>G.S.world<CFG.worlds;
  const kom=v=>String(Math.round(v*100)/100).replace('.',',');
  const count=()=>D().tw.reduce((n,v)=>n+(v>0?1:0),0);
  const full=()=>{const x=D();return x.tw.every(v=>v>=5)&&x.fence>=5&&x.tr.every(t=>t[0]&&t[1]>=3);};
  const towerDmg=lv=>Math.max(T.base[lv-1],Math.round(T.pct[lv-1]*G.damage()));
  const spikeDmg=lv=>Math.max(TR.stachel.base[lv-1],Math.round(TR.stachel.pct[lv-1]*G.damage()));
  const big=z=>(z.size||(z.t&&z.t.size)||1)>=CFG.boss;
  const spare=(z,dm)=>CFG.lastHit&&(z.tagged||big(z))&&z.hp<=dm;       // diesen Treffer nicht machen: Er wäre der letzte Schlag
  const alive=z=>z&&!(z.dying>0)&&!z.dead;

  /* ================= Zustand zur Laufzeit ================= */
  const tw=TOWERS.map(()=>({cd:0,yaw:0,to:0,kick:0,box:null}));
  const tp=TRAPS.map(s=>({x:s.x,z:s.z,ok:true,cd:0,fx:0}));
  const arrows=[],cand=[];
  let spotKey=null;

  /* Hindernisse: nur gebaute Türme. Beim Welt-Laden über HOOK.solids, beim Kauf zur Laufzeit. */
  const mkBox=i=>({x0:TOWERS[i].x-T.half,z0:TOWERS[i].z-T.half,x1:TOWERS[i].x+T.half,z1:TOWERS[i].z+T.half,top:T.top,camp:i});
  HOOK.solids.push((add,world)=>{
    relayout();spotKey=null;
    for(const t of tw)t.box=null;
    if(world>=CFG.worlds)return;
    const x=D();
    for(let i=0;i<4;i++)if(x.tw[i]>0){const b=mkBox(i);tw[i].box=add(b.x0,b.z0,b.x1,b.z1,b.top,{camp:i});}
  });
  function ensure(){
    if(!on())return false;
    const x=D();let ch=false;
    for(let i=0;i<4;i++)if(x.tw[i]>0&&(!tw[i].box||G.solids.indexOf(tw[i].box)<0)){tw[i].box=mkBox(i);G.solids.push(tw[i].box);ch=true;}
    return ch;
  }
  /* nach jedem Kauf: Hindernisse nachtragen, feste Welt neu bauen, speichern */
  function sync(){ensure();G.refresh();G.save();}

  /* Fallen-Plätze dieser Welt prüfen: begehbarer Boden, nichts im Weg, sonst verschieben oder weglassen */
  function freeAt(x,z,i){
    if(x-.8<AREA.x0-.01||x+.8>AREA.x1+.01||z-.8<AREA.z0-.01||z+.8>AREA.z1+.01)return false;
    for(const o of[[0,0],[-.8,-.8],[.8,-.8],[-.8,.8],[.8,.8]]){const px=x+o[0],pz=z+o[1];if(G.tileAt(px,pz)!=='G'||Math.abs(G.groundAt(px,pz))>.01)return false;}
    for(const s of G.solids)if(!s.dead&&s.x0<x+.9&&s.x1>x-.9&&s.z0<z+.9&&s.z1>z-.9)return false;
    for(let j=0;j<i;j++)if(tp[j].ok&&Math.abs(tp[j].x-x)<1.7&&Math.abs(tp[j].z-z)<1.7)return false;
    return true;
  }
  function place(){
    if(spotKey===G.solids)return;
    spotKey=G.solids;
    for(let i=0;i<3;i++){const s=TRAPS[i],t=tp[i];t.ok=false;t.x=s.x;t.z=s.z;
      for(const o of SHIFT)if(freeAt(s.x+o[0],s.z+o[1],i)){t.x=s.x+o[0];t.z=s.z+o[1];t.ok=true;break;}}
  }

  /* ================= Treffer ohne Belohnung ================= */
  /* Der Kern zeigt beim ersten Sieg ohne Spieler den Zaun-Hinweis. Der passt hier nicht, darum kurz ausblenden (wie beim Hund). */
  function strike(z,dm){
    const S=G.S,had=S.fenceHint;S.fenceHint=true;
    try{G.hurtZombie(z,dm,false);}finally{if(had===undefined)delete S.fenceHint;else S.fenceHint=had;}
    if(!alive(z)){const x=D();x.kills++;
      if(!x.hint){x.hint=1;G.toast('Dein Lager hat einen Zombie besiegt. Dafür gibt es keine XP, aber Münzen.');}}
  }
  const vol=(x,z,v)=>v*clamp(1.25-hyp(P.x-x,P.z-z)/26,0,1);
  function snd(x,z,f,t,form,v,gl){const q=vol(x,z,v);if(q>.004)G.beep(f,t,form,q,gl);}
  function hiss(x,z,t,v,f){const q=vol(x,z,v);if(q>.004)G.noise(t,q,f);}

  /* ================= Türme ================= */
  const byDist=(a,b)=>a._cq-b._cq;
  function pick(i,lv){
    const s=TOWERS[i],r=T.range[lv-1],dm=towerDmg(lv);cand.length=0;
    for(const z of G.zombies){
      if(z.dying>0||z.dead||(CFG.onlyAggro&&!z.aggro&&!z.td))continue;
      const q=hyp(z.x-s.x,z.z-s.z);if(q>r||spare(z,dm))continue;
      z._cq=q;cand.push(z);}
    if(cand.length>1)cand.sort(byDist);
    for(const z of cand)if(!G.losBlocked(s.x,s.z,z.x,z.z)){cand.length=0;return z;}
    cand.length=0;return null;
  }
  const aimY=z=>z.y+1.2*Math.min(2,(z.grow||1)*((z.t&&z.t.size)||1));
  function shoot(i,lv,z){
    const s=TOWERS[i],t=tw[i];
    t.to=Math.atan2(z.x-s.x,z.z-s.z);t.yaw=t.to;t.kick=.18;
    arrows.push({x:s.x,y:PF+.62,z:s.z,sx:s.x,sz:s.z,tg:z,tx:z.x,ty:aimY(z),tz:z.z,dm:towerDmg(lv),life:1.6,yaw:t.to,pit:0});
    snd(s.x,s.z,620,.06,'triangle',.035,-320);
  }
  function fly(dt){
    for(let i=arrows.length-1;i>=0;i--){const a=arrows[i],z=a.tg;
      if(alive(z)){a.tx=z.x;a.ty=aimY(z);a.tz=z.z;}
      const dx=a.tx-a.x,dy=a.ty-a.y,dz=a.tz-a.z,q=hyp(dx,dy,dz),st=T.speed*dt;
      a.life-=dt;
      if(q<=st+.25){
        if(alive(z)&&!spare(z,a.dm)&&!G.losBlocked(a.sx,a.sz,z.x,z.z))strike(z,a.dm);
        else G.puff(a.tx,a.ty,a.tz,[.75,.6,.4],2);
        arrows.splice(i,1);continue;}
      if(a.life<=0){arrows.splice(i,1);continue;}
      a.x+=dx/q*st;a.y+=dy/q*st;a.z+=dz/q*st;a.yaw=Math.atan2(dx,dz);a.pit=Math.atan2(dy,hyp(dx,dz));
    }
  }

  /* ================= Fallen ================= */
  function trigger(i,k,lv){
    const t=tp[i],c=TR[k],zs=G.zombies,r=c.r;let n=0;
    if(k==='stachel'){const dm=spikeDmg(lv);
      for(let j=zs.length-1;j>=0;j--){const z=zs[j];if(!alive(z)||hyp(z.x-t.x,z.z-t.z)>r)continue;
        let q=dm;if(spare(z,q)){q=Math.floor(z.hp-1);if(q<1)continue;}
        strike(z,q);n++;}
      if(n){snd(t.x,t.z,240,.09,'square',.06,-120);hiss(t.x,t.z,.12,.1,2600);}}
    else if(k==='eis'){
      for(const z of zs){if(!alive(z)||hyp(z.x-t.x,z.z-t.z)>r||G.time<(z._campIce||0))continue;
        const s=big(z)?c.boss:c.freeze[lv-1];
        z.frozen=Math.max(z.frozen||0,s);z._campIce=G.time+s+c.rest;n++;
        G.puff(z.x,z.y+1.3,z.z,[.62,.86,1],5);}
      if(n){snd(t.x,t.z,1500,.3,'sine',.06,-900);snd(t.x,t.z,2100,.18,'triangle',.03,-700);G.puff(t.x,.4,t.z,[.8,.93,1],10);}}
    else{
      for(const z of zs){if(!alive(z)||hyp(z.x-t.x,z.z-t.z)>r)continue;
        z.burn=Math.max(z.burn||0,c.burn[lv-1]);n++;}
      if(n){hiss(t.x,t.z,.4,.12,700);snd(t.x,t.z,160,.25,'sawtooth',.04,120);G.puff(t.x,.5,t.z,[1,.55,.12],12);}}
    if(!n){t.cd=.4;return 0;}
    t.cd=c.every[lv-1];t.fx=.5;D().hits+=n;
    return n;
  }

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    if(!on())return;
    const x=D(),zs=G.zombies;
    if(x.fence>0)MOD.fence*=F.dmg[x.fence-1];
    for(let i=0;i<4;i++){const lv=x.tw[i];if(!lv)continue;const t=tw[i];
      if(t.kick>0)t.kick-=dt;
      t.cd-=dt;
      if(t.cd<=0){
        const z=zs.length?pick(i,lv):null;
        if(z){shoot(i,lv,z);t.cd+=T.every[lv-1];}
        else{t.cd=.25;t.to=TOWERS[i].idle+Math.sin(G.time*.5+i*2)*.9;}
      }
      let q=t.to-t.yaw;while(q>Math.PI)q-=6.2832;while(q<-Math.PI)q+=6.2832;t.yaw+=clamp(q,-2.5*dt,2.5*dt);
    }
    if(arrows.length)fly(dt);
    place();
    for(let i=0;i<3;i++){const k=x.tr[i][0],t=tp[i];
      if(t.fx>0)t.fx-=dt;
      if(!k||!t.ok)continue;
      if(t.cd>0){t.cd-=dt;if(t.cd>0)continue;}
      const st=TR.step;
      for(const z of zs){if(z.dying>0||z.dead||Math.abs(z.x-t.x)>st||Math.abs(z.z-t.z)>st)continue;
        trigger(i,k,x.tr[i][1]);break;}
    }
  });
  /* Ruhe-Blickrichtung der Armbrust: nach draußen */
  TOWERS[0].idle=1.2;TOWERS[1].idle=1.9;TOWERS[2].idle=.8;TOWERS[3].idle=3.14;
  function calm(){arrows.length=0;for(const t of tw){t.cd=.5;t.kick=0;}for(const t of tp){t.cd=0;t.fx=0;}}
  HOOK.world.push(()=>{calm();if(ensure())G.refresh();});
  HOOK.start.push(()=>{d=null;D();calm();if(ensure())G.refresh();});
  HOOK.reset.push(()=>{arrows.length=0;});

  /* ================= Zeichnen: feste Teile ================= */
  const C={wood:hex('#b07a42'),wood2:hex('#7a4f2a'),wood3:hex('#5f3c1f'),stone:[.8,.8,.84],stone2:hex('#74797d'),stone3:hex('#9aa0a6'),
    iron:[.24,.26,.29],iron2:[.4,.43,.47],steel:hex('#c9cdd0'),gold:hex('#f4c430'),dark:[.07,.06,.06],rope:hex('#efe6cf'),
    ice:hex('#7fc4f2'),ice2:hex('#d8f0ff'),fire:hex('#f08a1c'),fire2:hex('#ffd23f'),coal:[.16,.13,.12],red:hex('#e0453c'),
    flag:[null,null,null,hex('#e0453c'),hex('#3f7fe0'),hex('#f4c430')]};
  function drawTower(m,s,lv){
    const x=s.x,z=s.z,st=[0,0,1.2,2.2,TH,TH][lv];
    if(st>0){
      m.box(null,x-.7,0,z-.7,x+.7,st,z+.7,C.stone,1,G.T_STEIN);
      m.box(null,x-.78,0,z-.78,x+.78,.26,z+.78,C.stone2);
      if(st<TH)m.box(null,x-.76,st-.16,z-.76,x+.76,st,z+.76,C.stone2);
      else{
        m.box(null,x-.09,1.5,z-.72,x+.09,2.3,z+.72,C.dark);m.box(null,x-.72,1.5,z-.09,x+.72,2.3,z+.09,C.dark);        // Schießscharten
        m.box(null,x-.74,TH-.56,z-.74,x+.74,TH-.42,z+.74,lv>=5?C.gold:C.stone2);}
    }
    if(st<TH){
      const L=TH-st,y=st+L*.5,a=Math.atan2(L*.5,1.16),len=hyp(1.16,L*.5)*.98;
      for(const i of[-1,1])for(const j of[-1,1])m.box(null,x+i*.58-.1,st,z+j*.58-.1,x+i*.58+.1,TH,z+j*.58+.1,C.wood2);
      m.box(null,x-.62,y-.07,z-.66,x+.62,y+.07,z-.56,C.wood);m.box(null,x-.62,y-.07,z+.56,x+.62,y+.07,z+.66,C.wood);
      m.box(null,x-.66,y-.07,z-.62,x-.56,y+.07,z+.62,C.wood);m.box(null,x+.56,y-.07,z-.62,x+.66,y+.07,z+.62,C.wood);
      for(const k of[0,1]){const yy=st+L*(.25+.5*k),sg=k?-1:1;                                                       // Schrägstreben
        for(const j of[-1,1]){m.box(M.mul(M.tr(x,yy,z+j*.6),M.rz(a*sg)),-len/2,-.05,-.035,len/2,.05,.035,C.wood3);
          m.box(M.mul(M.tr(x+j*.6,yy,z),M.rx(-a*sg)),-.035,-.05,-len/2,.035,.05,len/2,C.wood3);}}
    }
    /* Plattform */
    m.box(null,x-1.04,TH-.1,z-1.04,x+1.04,TH,z+1.04,C.wood3);
    m.box(null,x-1,TH,z-1,x+1,PF,z+1,C.wood);
    if(lv<4){
      for(const i of[-1,1])for(const j of[-1,1])m.box(null,x+i*.93-.07,PF,z+j*.93-.07,x+i*.93+.07,PF+.82,z+j*.93+.07,C.wood2);
      for(const j of[-1,1]){m.box(null,x-.93,PF+.6,z+j*.93-.04,x+.93,PF+.72,z+j*.93+.04,C.wood);m.box(null,x+j*.93-.04,PF+.6,z-.93,x+j*.93+.04,PF+.72,z+.93,C.wood);}
    }else{                                                                                                          // Zinnen aus Stein
      const zc=lv>=5?C.stone3:C.stone2;
      for(const j of[-1,1]){m.box(null,x-1,PF,z+j*.92-.08,x+1,PF+.36,z+j*.92+.08,zc);m.box(null,x+j*.92-.08,PF,z-1,x+j*.92+.08,PF+.36,z+1,zc);}
      for(const i of[-1,0,1])for(const j of[-1,0,1]){if(!i&&!j)continue;m.box(null,x+i*.86-.15,PF+.36,z+j*.86-.15,x+i*.86+.15,PF+.72,z+j*.86+.15,zc);}
      if(lv>=5)for(const i of[-1,1])for(const j of[-1,1])m.box(null,x+i*.86-.08,PF+.72,z+j*.86-.08,x+i*.86+.08,PF+.84,z+j*.86+.08,C.gold);
    }
    /* Leiter an der Seite zur Lagermitte */
    {const lx=s.lad[0],lz=s.lad[1],o=(st>0?.86:.8);
      for(const j of[-1,1]){if(lx)m.box(null,x+lx*o-.04,0,z+j*.24-.04,x+lx*o+.04,PF,z+j*.24+.04,C.wood3);else m.box(null,x+j*.24-.04,0,z+lz*o-.04,x+j*.24+.04,PF,z+lz*o+.04,C.wood3);}
      for(let y=.35;y<PF-.1;y+=.42){if(lx)m.box(null,x+lx*o-.03,y,z-.24,x+lx*o+.03,y+.06,z+.24,C.wood);else m.box(null,x-.24,y,z+lz*o-.03,x+.24,y+.06,z+lz*o+.03,C.wood);}}
    /* Fahnenmast (die Fahne selbst weht in HOOK.render) */
    if(lv>=3){m.box(null,x-.96,PF,z-.96,x-.88,PF+2.5,z-.88,C.wood3);m.box(null,x-.98,PF+2.5,z-.98,x-.86,PF+2.62,z-.86,lv>=5?C.gold:C.steel);}
    /* Sockel der Armbrust */
    m.box(null,x-.16,PF,z-.16,x+.16,PF+.1,z+.16,C.wood3);
  }
  function drawFence(m,lv){
    const sk=G.FENCES[G.S.fence]||G.FENCES[0],post=hex(sk.post),rail=G.tint(hex(sk.rail),[0,0,0],.22),spike=hex(sk.spike);
    for(const L of LINES){const ax=L[4],a0=ax?L[0]:L[1],a1=ax?L[2]:L[3],c=ax?L[1]:L[0];
      /* u läuft am Zaun entlang, w zeigt nach draußen */
      const seg=(u0,u1,y0,y1,w0,w1,col)=>{if(ax)m.box(null,u0,y0,c-w1,u1,y1,c-w0,col);else m.box(null,c+w0,y0,u0,c+w1,y1,u1,col);};
      seg(a0,a1,1.14,1.4,-.065,.065,rail);                                                       // Stufe 1: dritte Latte
      if(lv>=2)for(let u=a0+1;u<a1;u+=2){seg(u-.11,u+.11,-.2,2.15,-.11,.11,post);seg(u-.07,u+.07,2.15,2.5,-.07,.07,spike);}   // Stufe 2: spitze Pfähle
      if(lv>=3)seg(a0-.2,a1+.2,2,2.15,-.21,.21,C.iron);                                          // Stufe 3: Eisenband oben
      if(lv>=4){seg(a0-.2,a1+.2,.3,.45,-.21,.21,C.iron);                                         // Stufe 4: Eisenband unten, Stacheln nach außen
        for(let u=a0+.5;u<a1;u+=1)seg(u-.05,u+.05,1.22,1.32,.06,.55,C.steel);}
      if(lv>=5){for(let u=a0+.5;u<a1;u+=1)seg(u-.05,u+.05,.33,.43,.2,.7,C.steel);                 // Stufe 5: zweite Reihe Stacheln, goldene Spitzen
        for(let u=a0;u<=a1+.01;u+=2)seg(u-.06,u+.06,2.9,3.14,-.06,.06,C.gold);}
    }
    const gx=G.LX||28;if(lv>=3)for(const z of[68,72]){m.box(null,gx-.34,2.5,z-.34,gx+.34,2.7,z+.34,C.iron);if(lv>=4)m.box(null,gx-.34,.5,z-.34,gx+.34,.7,z+.34,C.iron);
      if(lv>=5)m.box(null,gx-.1,3.6,z-.1,gx+.1,3.9,z+.1,C.gold);}
  }
  function drawTrap(m,t,k,lv){
    const x=t.x,z=t.z,rim=k==='eis'?hex('#3d6f96'):k==='feuer'?hex('#4a2a1c'):hex('#4b5056'),in_=k==='eis'?C.ice:k==='feuer'?C.coal:hex('#7c8288');
    m.box(null,x-.8,0,z-.8,x+.8,.07,z+.8,rim);m.box(null,x-.68,.07,z-.68,x+.68,.1,z+.68,in_);
    if(k==='stachel'){for(const i of[-1,0,1])for(const j of[-1,0,1]){const px=x+i*.42,pz=z+j*.42;m.box(null,px-.09,.1,pz-.09,px+.09,.14,pz+.09,C.iron);m.box(null,px-.045,.14,pz-.045,px+.045,.3,pz+.045,C.steel);}}
    else if(k==='eis'){
      m.box(null,x-.56,.1,z-.07,x+.56,.13,z+.07,C.ice2);m.box(null,x-.07,.1,z-.56,x+.07,.13,z+.56,C.ice2);
      const r=M.mul(M.tr(x,0,z),M.ry(.7854));m.box(r,-.5,.1,-.06,.5,.13,.06,C.ice2);m.box(r,-.06,.1,-.5,.06,.13,.5,C.ice2);
      for(const i of[-1,1])for(const j of[-1,1])m.box(null,x+i*.6-.08,.07,z+j*.6-.08,x+i*.6+.08,.34,z+j*.6+.08,C.ice2);
      m.box(null,x-.1,.1,z-.1,x+.1,.42,z+.1,[.92,.98,1]);}
    else{
      m.box(null,x-.56,.1,z-.56,x+.56,.12,z+.56,C.fire);
      for(const i of[-2,-1,0,1,2])m.box(null,x+i*.25-.05,.12,z-.6,x+i*.25+.05,.17,z+.6,C.iron);
      for(const i of[-1,1])m.box(null,x-.6,.12,z+i*.36-.05,x+.6,.17,z+i*.36+.05,C.iron);
      m.box(null,x-.14,.1,z-.14,x+.14,.3,z+.14,C.iron2);m.box(null,x-.08,.3,z-.08,x+.08,.36,z+.08,C.fire2);}
    for(let j=0;j<lv;j++)m.box(null,x-.72+j*.2,.07,z+.7,x-.6+j*.2,.14,z+.78,C.gold);       // Stufe: goldene Nieten vorn
  }
  HOOK.stat.push((m,w,world)=>{
    if(world>=CFG.worlds)return;
    const x=D();spotKey=null;place();                              // feste Welt wird neu gebaut: Plätze neu prüfen
    for(let i=0;i<4;i++)if(x.tw[i]>0)drawTower(m,TOWERS[i],x.tw[i]);
    if(x.fence>0&&!G.fenceDown)drawFence(m,x.fence);
    for(let i=0;i<3;i++)if(x.tr[i][0]&&tp[i].ok)drawTrap(m,tp[i],x.tr[i][0],x.tr[i][1]);
  });

  /* ================= Zeichnen: bewegte Teile ================= */
  HOOK.render.push((dyn,dynT)=>{
    if(!on())return;
    const x=D(),tm=G.time;
    if(P.x>70&&P.z<24&&!arrows.length)return;                       // ganz am anderen Ende der Karte sieht man das Lager nicht
    for(let i=0;i<4;i++){const lv=x.tw[i];if(!lv)continue;const s=TOWERS[i],t=tw[i];
      const b=M.mul(M.tr(s.x,PF+.1,s.z),M.ry(t.yaw)),k=t.kick>0?t.kick*.5:0;
      dyn.box(b,-.06,0,-.06,.06,.46,.06,C.wood3);
      const c=M.mul(b,M.mul(M.tr(0,.52,-k),M.rx(.16)));
      dyn.box(c,-.06,-.05,-.42,.06,.06,.5,C.wood2);                 // Schaft
      dyn.box(c,-.56,-.03,.34,.56,.04,.44,lv>=4?C.iron:C.wood);     // Bogen
      dyn.box(c,-.56,-.01,.3,-.52,.02,.44,C.rope);dyn.box(c,.52,-.01,.3,.56,.02,.44,C.rope);
      if(t.kick<=0){dyn.box(c,-.02,.06,-.2,.02,.1,.62,C.rope);dyn.box(c,-.04,.05,.62,.04,.11,.72,C.steel);}   // eingelegter Pfeil
      if(lv>=3){const fc=C.flag[lv],px=s.x-.92,pz=s.z-.92;
        for(let j=0;j<3;j++){const o=Math.sin(tm*5-j*1.1+i)*.045*(j+1);dyn.box(null,px+.04+j*.25,PF+1.9,pz-.018+o,px+.04+(j+1)*.25,PF+2.42-j*.03,pz+.018+o,j===1&&lv>=5?C.red:fc);}}
    }
    for(const a of arrows){const m=M.mul(M.tr(a.x,a.y,a.z),M.mul(M.ry(a.yaw),M.rx(-a.pit)));
      dyn.box(m,-.025,-.025,-.5,.025,.025,.35,C.rope);dyn.box(m,-.05,-.05,.35,.05,.05,.52,C.steel);dyn.box(m,-.07,-.012,-.5,.07,.012,-.32,C.red);}
    for(let i=0;i<3;i++){const k=x.tr[i][0],t=tp[i];if(!k||!t.ok)continue;
      /* Lampe an der Platte: hell = bereit */
      const rdy=t.cd<=0,lc=k==='eis'?C.ice2:k==='feuer'?C.fire2:C.steel;
      dyn.box(null,t.x+.56,.07,t.z+.68,t.x+.72,.19,t.z+.8,rdy?lc:C.dark);
      if(t.fx<=0)continue;
      const u=clamp(t.fx/.5,0,1),h=Math.sin(u*Math.PI);
      if(k==='stachel'){for(const a of[-1,0,1])for(const b of[-1,0,1]){const px=t.x+a*.42,pz=t.z+b*.42;dyn.box(null,px-.05,.14,pz-.05,px+.05,.3+h*1.05,pz+.05,C.steel);}}
      else if(k==='eis'){const r=TR.eis.r*(1-u*.6);
        dynT.box(null,t.x-r,.04,t.z-r,t.x+r,.1,t.z+r,C.ice2,.5*u);
        for(const a of[-1,1])for(const b of[-1,1])dyn.box(null,t.x+a*.6-.1,.3,t.z+b*.6-.1,t.x+a*.6+.1,.34+h*.9,t.z+b*.6+.1,C.ice2);
        dynT.box(null,t.x-.5,.1,t.z-.5,t.x+.5,.2+h*1.3,t.z+.5,C.ice,.35*u);}
      else{for(let j=0;j<6;j++){const a=j*1.047+tm*3,px=t.x+Math.cos(a)*.34,pz=t.z+Math.sin(a)*.34,fh=h*(.7+.5*Math.sin(tm*23+j*2.1));
          dyn.box(null,px-.12,.14,pz-.12,px+.12,.3+fh,pz+.12,j%2?C.fire:C.fire2);}
        dynT.box(null,t.x-.45,.14,t.z-.45,t.x+.45,.5+h*.9,t.z+.45,C.fire,.3*u);}
    }
  });

  /* ================= Kaufen und Ausbauen ================= */
  const towerPrice=i=>{const lv=D().tw[i];return lv<=0?T.buy[Math.min(3,count())]:lv<5?T.up[lv-1]:0;};
  const fencePrice=()=>{const lv=D().fence;return lv<5?F.price[lv]:0;};
  const trapPrice=i=>{const t=D().tr[i];return!t[0]?TR.price:t[1]<3?TR.up[t[1]-1]:0;};
  function buyTower(i){
    const x=D(),s=TOWERS[i];if(!s||x.tw[i]>0)return false;
    if(!G.pay(G.cp(towerPrice(i))))return false;
    x.tw[i]=1;tw[i].cd=1;sync();
    G.toast(s.name+' gebaut! Er schießt von selbst auf Zombies.');return true;
  }
  function upTower(i){
    const x=D(),s=TOWERS[i];if(!s||x.tw[i]<1||x.tw[i]>=5)return false;
    if(!G.pay(G.cp(towerPrice(i))))return false;
    x.tw[i]++;sync();
    G.toast(s.name+' ist jetzt Stufe '+x.tw[i]+'.');return true;
  }
  function upFence(){
    const x=D();if(x.fence>=5)return false;
    if(!G.pay(G.cp(fencePrice())))return false;
    x.fence++;sync();
    G.toast('Zaun verstärkt: Stufe '+x.fence+'. Er macht jetzt '+kom(F.dmg[x.fence-1])+'-mal so viel Schaden.');return true;
  }
  function setTrap(i,k){
    const x=D(),t=x.tr[i];if(!t||!TR[k]||KINDS.indexOf(k)<0||t[0]===k)return false;
    if(!t[0]){if(!G.pay(G.cp(TR.price)))return false;t[0]=k;t[1]=1;G.toast(TR[k].name+' aufgestellt.');}
    else{t[0]=k;G.SND.buy();G.toast('Umgebaut: '+TR[k].name+'.');}
    tp[i].cd=0;tp[i].fx=0;sync();return true;
  }
  function upTrap(i){
    const x=D(),t=x.tr[i];if(!t||!t[0]||t[1]>=3)return false;
    if(!G.pay(G.cp(trapPrice(i))))return false;
    t[1]++;sync();
    G.toast(TR[t[0]].name+' ist jetzt Stufe '+t[1]+'.');return true;
  }

  /* ================= Shop ================= */
  const spr=(k,rows,pal)=>G.ic(G.sprite('camp-'+k,rows,pal));
  const ICON={
    tower:()=>spr('tw',["..p.rr..","..p.r...","wwwwwww.","w.w.w.w.",".s...s..",".sssss..",".sgsgs..",".sssss.."],{p:'#5f3c1f',r:'#e0453c',w:'#b07a42',s:'#8d9296',g:'#74797d'}),
    fence:()=>spr('fe',["g..g..g.","p..p..p.","pippippi","p..p..p.","p..p..p.","pwwpwwpw","p..p..p.","p..p..p."],{g:'#f4c430',p:'#d9b26b',i:'#3d4248',w:'#c59850'}),
    stachel:()=>spr('st',["........",".s..s..s",".s..s..s","sss.sss.","........","rrrrrrrr","rmmmmmmr","rrrrrrrr"],{s:'#c9cdd0',r:'#4b5056',m:'#7c8288'}),
    eis:()=>spr('ei',["...w....",".w.w.w..","..www...","wwwwwww.","..www...",".w.w.w..","bbbbbbbb","bbbbbbbb"],{w:'#d8f0ff',b:'#3d6f96'}),
    feuer:()=>spr('fu',["...y....","..yy.y..","..yoyy..",".yoooy..",".ooroo..",".orrro..","kkkkkkkk","kkkkkkkk"],{y:'#ffd23f',o:'#f08a1c',r:'#e0453c',k:'#4a2a1c'}),
    empty:()=>spr('em',["........","........","........","........","........","rrrrrrrr","r......r","rrrrrrrr"],{r:'#4b5056'})};
  const trapText=(k,lv)=>{const c=TR[k],j=lv-1;
    return k==='stachel'?'Schaden '+G.fmt(spikeDmg(lv))+' · alle '+kom(c.every[j])+' s':k==='eis'?'friert Zombies '+kom(c.freeze[j])+' s ein · alle '+kom(c.every[j])+' s':'setzt Zombies '+kom(c.burn[j])+' s in Brand · alle '+kom(c.every[j])+' s';};
  G.shopTab({id:'camp',label:'Lager',render(){
    const x=D();place();
    let h=G.grp('Bau dein Lager zur Festung aus. Der Ausbau gilt in jeder Welt.');
    h+=G.grp('Pfeiltürme · '+count()+' von 4 gebaut');
    TOWERS.forEach((s,i)=>{const lv=x.tw[i],p=G.cp(towerPrice(i)),j=lv-1;
      h+=G.row(lv>0,ICON.tower(),s.name,lv>0?'Stufe '+lv+' von 5 · Schaden '+G.fmt(towerDmg(lv))+' · alle '+kom(T.every[j])+' s · '+kom(T.range[j])+' Blöcke weit':s.wo+' · schießt von selbst auf Zombies',
        lv>=5?G.btn('Höchste Stufe','camp:tw:'+i,0,true):G.price(p)+G.btn(lv>0?'Ausbauen':'Bauen','camp:tw:'+i,p));});
    h+=G.grp('Zaun');
    {const lv=x.fence,p=G.cp(fencePrice());
      h+=G.row(lv>0,ICON.fence(),'Zaun verstärken',lv>0?'Stufe '+lv+' von 5 · '+kom(F.dmg[lv-1])+'-facher Schaden an Zombies · '+kom(F.hp[lv-1])+'-faches Leben in der Lager-Verteidigung':'Der Zaun tut Zombies mehr weh und hält in der Lager-Verteidigung länger',
        lv>=5?G.btn('Höchste Stufe','camp:fence',0,true):G.price(p)+G.btn('Ausbauen','camp:fence',p));}
    h+=G.grp('Fallen vor dem Tor · umbauen kostet nichts');
    TRAPS.forEach((s,i)=>{const t=x.tr[i],k=t[0],lv=t[1],p=G.cp(trapPrice(i));
      let b='<span class="acts">';
      for(const q of KINDS)b+=k?G.act(TR[q].kurz,'camp:trap:'+i+':'+q,q===k):G.btn(TR[q].kurz,'camp:trap:'+i+':'+q,p);
      b+='</span>';
      const no=k&&!tp[i].ok&&on()?' · in dieser Welt ist dort kein Platz':'';
      h+=G.row(!!k,k?ICON[k]():ICON.empty(),s.name+(k?': '+TR[k].name:''),k?'Stufe '+lv+' von 3 · '+trapText(k,lv)+no:'Noch leer. Such dir eine Sorte aus.',
        b+(k?(lv>=3?G.btn('Höchste Stufe','camp:trapup:'+i,0,true):G.price(p)+G.btn('Ausbauen','camp:trapup:'+i,p)):G.price(p)));});
    h+=G.grp('Gut zu wissen');
    h+=G.row(false,'','Fallen','lösen aus, wenn ein Zombie darauf tritt. Dir tun sie nichts. Die kleine Lampe leuchtet, wenn die Falle bereit ist.','');
    h+=G.row(false,'','Keine XP','Besiegt ein Turm oder eine Falle einen Zombie, gibt es keine XP, aber Münzen. Bei Zombies, die du schon getroffen hast, lassen sie dir den letzten Schlag.','');
    return h;}});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='camp')return false;
    const i=+a[2];
    if(a[1]==='tw'){if(D().tw[i]>0)upTower(i);else buyTower(i);}
    else if(a[1]==='fence')upFence();
    else if(a[1]==='trap')setTrap(i,a[3]);
    else if(a[1]==='trapup')upTrap(i);
    return true;});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('camp4','Burgherr','Baue alle 4 Pfeiltürme',()=>count()>=4,2);
    G.achDef('camptrap','Fallensteller','Triff '+CFG.ach.hits+' Zombies mit deinen Fallen',()=>D().hits>=CFG.ach.hits,2);
    G.achDef('campmax','Festung','Baue Türme, Zaun und Fallen auf die höchste Stufe aus',()=>full(),5);
  }

  /* ================= Schalter für Tests und andere Mods ================= */
  G.shared.camp={
    CFG,TOWERS,TRAPS,
    get active(){return on();},
    get towers(){return D().tw.slice();},                                  // Stufe je Turm, 0 = nicht gebaut
    get traps(){return D().tr.map((t,i)=>({kind:t[0],lv:t[1],x:tp[i].x,z:tp[i].z,ok:tp[i].ok,cd:Math.max(0,tp[i].cd)}));},
    get fence(){return D().fence;},
    get fenceHpMul(){const lv=D().fence;return lv>0&&on()?F.hp[lv-1]:1;},  // Faktor für das Zaun-Leben in der Lager-Verteidigung
    get fenceDmgMul(){const lv=D().fence;return lv>0&&on()?F.dmg[lv-1]:1;},
    get arrows(){return arrows;},get data(){return D();},get full(){return full();},
    buyTower,upTower,setTrap,upTrap,upFence,towerPrice,fencePrice,trapPrice,
    towerDmg,spikeDmg,
    towerStats(i){const lv=D().tw[i];return lv>0?{lv,dmg:towerDmg(lv),every:T.every[lv-1],range:T.range[lv-1]}:null;},
    /* Plätze: für die geladene Welt geprüft (Hindernisse), sonst nur nach der Karte */
    spots(w){
      if(w===undefined)w=G.S.world;relayout();
      const tws=TOWERS.map(s=>({x:s.x,z:s.z,half:T.half}));
      if(w===G.S.world){place();return{towers:tws,traps:tp.map(t=>({x:t.x,z:t.z,ok:t.ok&&w<CFG.worlds}))};}
      const mp=G.WORLDS[w]&&G.WORLDS[w].map,tile=(x,z)=>mp?mp[Math.floor(z/4)][Math.floor(x/4)]:'';
      return{towers:tws,traps:TRAPS.map(s=>({x:s.x,z:s.z,ok:w<CFG.worlds&&[[0,0],[-.8,-.8],[.8,-.8],[-.8,.8],[.8,.8]].every(o=>tile(s.x+o[0],s.z+o[1])==='G')}))};
    },
    /* für Tests: Stand direkt setzen (ohne Münzen) und alles neu aufbauen */
    set(o){const x=D();if(o.tw)x.tw=o.tw.slice(0,4);if(o.fence!==undefined)x.fence=o.fence;if(o.tr)x.tr=o.tr.map(t=>t.slice());
      d=null;D();                                                          // neu holen: prüft und begrenzt die Werte
      for(let i=0;i<4;i++)if(!(d.tw[i]>0)&&tw[i].box){const j=G.solids.indexOf(tw[i].box);if(j>=0)G.solids.splice(j,1);tw[i].box=null;}
      calm();sync();}
  };
});
