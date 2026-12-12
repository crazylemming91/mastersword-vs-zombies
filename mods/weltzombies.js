/* Welt-Zombies (Vorschlag): In Welt 1 bis 6 wird etwa jeder siebte Zombie aus einem Spawner (15 %) zum Zombie dieser Welt.
   Sie geben etwas mehr XP und haben je einen eigenen Album-Sticker (das Album legt für jede Sorte in G.ZT einen an).
   W1 Pollen-Zombie: Niesewolke, 2 s lang gehen Schwertschläge daneben (P.miss im Kern).
   W2 Kokos-Zombie: wirft Kokosnüsse im Bogen, ein Schatten am Boden warnt, Treffer macht 1 s benommen.
   W3 Lianen-Zombie: schwingt an Lianen von Baum zu Baum und stößt dich um (wenig Schaden, starker Rückstoß).
   W4 Magma-Zombie: heiße Spur (3 % pro Sekunde für 3 s), beim Tod Spritzer (5 %) nach 0,5 s Warnkreisen. Nie tödlich, Feuerschutz halbiert.
   W5 Spiegel-Zombie: blinkt 3 s lang und wirft dann Pfeile zurück. Leuchtet im Dunkeln.
   W6 Säbel-Zombie: pariert jeden 3. Schwertschlag (z.block im Kern). Seine Krähe klaut Münzen, besiegt gibt es sie doppelt zurück.
   Für Tests und andere Mods: G.shared.weltzombies */
MVZ.mod('weltzombies',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const err=e=>console.error('Mod-Fehler',e);
  const rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;

  /* ================= Werte (alles Vorschlag) ================= */
  const CFG={
    share:.15,                                  // Anteil der Spawner-Zombies, die zum Welt-Zombie werden
    pollen:{every:[7,10],range:5,r:2.6,cloud:2.6,miss:2},
    coco:{every:[3.5,5.5],min:3.5,max:14,fly:1.15,r:1.35,dmg:.8,stun:1},
    liana:{every:[4,7],min:5,max:15,time:1,r:1.9,dmg:.6,push:15,root:.4,idle:[12,20]},
    magma:{trail:.45,life:4,burn:3,burnPct:.03,splash:.05,warn:.5,splashN:5,splashR:2.8,circle:1.15,fireRes:40,fireMul:.5},
    mirror:{every:[5,8],blink:3,speed:26,dmg:.7},
    sabre:{parry:3,every:[14,22],steal:.08,maxSteals:3,crowSpeed:9,range:12}};
  const KIND=[
    {k:'WPZ',name:'Pollen-Zombie',hp:120,dmg:22,roll:2,coins:9,xp:21,speed:2.3,col:{leg:[.42,.55,.2],arm:[.75,.8,.3],body:[.92,.82,.25],head:[.72,.86,.36]}},
    {k:'WKZ',name:'Kokos-Zombie',hp:450,dmg:55,roll:3,coins:200,xp:75,speed:2.5,col:{leg:[.55,.38,.2],arm:[.4,.66,.32],body:[.9,.55,.2],head:[.45,.7,.36]}},
    {k:'WLZ',name:'Lianen-Zombie',hp:800,dmg:60,roll:3,coins:330,xp:165,speed:2.7,col:{leg:[.2,.38,.16],arm:[.28,.52,.2],body:[.18,.44,.2],head:[.36,.6,.28]}},
    {k:'WMG',name:'Magma-Zombie',hp:1100,dmg:210,roll:4,coins:470,xp:440,speed:2.5,col:{leg:[.2,.15,.14],arm:[.3,.2,.17],body:[.24,.17,.15],head:[.32,.2,.17]}},
    {k:'WSP',name:'Spiegel-Zombie',hp:5500,dmg:260,roll:5,coins:680,xp:780,speed:2.4,col:{leg:[.75,.85,1],arm:[1,1.15,1.3],body:[.95,1.1,1.3],head:[1.05,1.2,1.35]}},
    {k:'WSB',name:'Säbel-Zombie',hp:5800,dmg:280,roll:5,coins:720,xp:800,speed:2.6,col:{leg:[.2,.2,.3],arm:[.45,.62,.35],body:[.75,.15,.15],head:[.45,.64,.36]}}];
  const HINT=[' Neu: Pollen-Zombies niesen. In der Wolke gehen deine Schläge 2 Sekunden lang daneben, der Bogen trifft aber.',
    ' Neu: Kokos-Zombies werfen Kokosnüsse. Ein dunkler Schatten zeigt, wo sie landen.',
    ' Neu: Lianen-Zombies schwingen von Baum zu Baum und stoßen dich um.',
    ' Neu: Magma-Zombies hinterlassen eine heiße Spur und spritzen beim Tod. Geh aus den roten Kreisen.',
    ' Neu: Spiegel-Zombies blinken. Dann werfen sie deine Pfeile zurück, nimm lieber das Schwert.',
    ' Neu: Säbel-Zombies parieren jeden dritten Schlag. Ihre Krähe klaut Münzen, du bekommst sie doppelt zurück.'];
  const LEX=[
    {wo:'in Welt 1',b:'Er niest eine gelbe Pollenwolke. Wer drinsteht, verfehlt 2 Sekunden lang mit dem Schwert.',t:'Geh schnell aus der Wolke oder nimm den Bogen. Pfeile treffen auch in der Wolke.'},
    {wo:'in Welt 2',b:'Er wirft Kokosnüsse im hohen Bogen. Ein Treffer macht dich 1 Sekunde benommen.',t:'Ein dunkler Schatten am Boden zeigt, wo die Nuss landet. Lauf einfach weg vom Schatten.'},
    {wo:'in Welt 3',b:'Er schwingt an Lianen durch die Luft und stößt dich um. Das tut kaum weh, wirft dich aber weit weg.',t:'Bleib nicht am Wasser stehen. Wenn er landet, ist er kurz langsam: dann zuschlagen.'},
    {wo:'in Welt 4',b:'Er hinterlässt eine heiße Spur und spritzt beim Tod Lava in roten Kreisen. Das macht dich nie ganz kaputt.',t:'Lauf nicht über die glühende Spur. Nach dem Sieg sofort aus den roten Kreisen gehen. Feuerschutz (Elementarwiderstand ab 40) halbiert die Hitze.'},
    {wo:'in Welt 5',b:'Er leuchtet im Dunkeln. Wenn er blinkt, wirft er deine Pfeile zurück.',t:'Beim Blinken nur mit dem Schwert angreifen. Das Blinken dauert 3 Sekunden.'},
    {wo:'in Welt 6',b:'Er pariert jeden dritten Schwertschlag. Seine Krähe klaut dir Münzen.',t:'Besiege ihn, dann bekommst du die geklauten Münzen doppelt zurück. Der Bogen wird nicht pariert.'}];
  const KEYS=KIND.map(k=>k.k);
  const kindOf=z=>z&&z.t?KEYS.indexOf(z.t.k):-1;

  /* ================= Sorten anmelden ================= */
  KIND.forEach((d,i)=>{const T={k:d.k,name:d.name,hp:d.hp,dmg:d.dmg,roll:d.roll,coins:d.coins,xp:d.xp,speed:d.speed,wz:i};G.ZT[d.k]=T;G.ZCOLS[d.k]=d.col;});
  const F=G.ZFACES,bx=(mesh,b,s,al)=>(x0,y0,z0,x1,y1,z1,c)=>mesh.box(b,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c,al);
  const eyes=(B,c)=>{B(-.18,1.74,.26,-.06,1.85,.275,c);B(.06,1.74,.26,.18,1.85,.275,c);};
  F.WPZ=(mesh,b,s,al)=>{try{const B=bx(mesh,b,s,al);eyes(B,[.15,.1,.05]);B(-.1,1.56,.26,.1,1.64,.28,[.85,.35,.3]);B(-.05,1.64,.27,.05,1.7,.3,[.9,.5,.45]);
    B(-.05,2.02,-.05,.05,2.2,.05,[.3,.6,.2]);for(let k=0;k<5;k++){const a=k*1.257,x=Math.sin(a)*.14,z=Math.cos(a)*.14;B(x-.08,2.18,z-.08,x+.08,2.26,z+.08,[1,.5,.7]);}B(-.06,2.2,-.06,.06,2.29,.06,[1,.9,.25]);}catch(e){}};
  F.WKZ=(mesh,b,s,al)=>{try{const B=bx(mesh,b,s,al);eyes(B,[.1,.06,.02]);B(-.12,1.56,.26,.12,1.62,.28,[.25,.12,.05]);
    B(-.29,1.98,-.29,.29,2.12,.29,[.45,.3,.16]);B(-.2,2.12,-.2,.2,2.22,.2,[.5,.34,.18]);for(const x of[-.22,-.08,.06,.2])B(x-.03,.78,-.27,x+.03,1.05,.27,[.4,.7,.3]);}catch(e){}};
  F.WLZ=(mesh,b,s,al)=>{try{const B=bx(mesh,b,s,al);eyes(B,[.95,.85,.2]);B(-.12,1.55,.26,.12,1.6,.28,[.1,.2,.05]);
    for(let k=0;k<6;k++){const a=k*1.05,x=Math.sin(a)*.27,z=Math.cos(a)*.27;B(x-.07,1.98,z-.07,x+.07,2.12+(k%2)*.08,z+.07,[.3,.66,.22]);}
    B(-.3,1.2,.2,.3,1.28,.3,[.25,.5,.18]);B(.2,.7,.2,.27,1.28,.27,[.25,.5,.18]);}catch(e){}};
  F.WMG=(mesh,b,s,al)=>{try{const B=bx(mesh,b,s,al),h=[2.2,.75,.15];eyes(B,[2.4,1.2,.2]);B(-.13,1.55,.26,.13,1.6,.28,h);
    B(-.02,.8,.25,.03,1.4,.27,h);B(-.2,1.05,.25,.1,1.1,.27,h);B(.1,1.25,.25,.24,1.3,.27,h);B(-.3,.9,-.27,.3,.95,-.25,h);B(-.08,1.95,-.08,.08,2.08,.08,h);}catch(e){}};
  F.WSP=(mesh,b,s,al)=>{try{const B=bx(mesh,b,s,al);B(-.22,1.6,.26,.22,1.92,.28,[1.5,1.6,1.75]);B(-.15,1.72,.28,-.05,1.82,.29,[.2,1.4,1.8]);B(.05,1.72,.28,.15,1.82,.29,[.2,1.4,1.8]);
    B(-.24,.85,.25,.24,1.4,.27,[1.3,1.45,1.6]);B(-.05,2.02,-.05,.05,2.22,.05,[.6,1.6,1.9]);}catch(e){}};
  F.WSB=(mesh,b,s,al)=>{try{const B=bx(mesh,b,s,al);B(-.18,1.74,.26,-.06,1.85,.275,[.1,.05,.05]);B(.04,1.7,.26,.2,1.88,.29,[.05,.05,.05]);B(-.28,1.86,-.05,.28,1.9,.28,[.05,.05,.05]);
    B(-.12,1.56,.26,.12,1.6,.28,[.15,.05,.05]);B(-.29,1.96,-.29,.29,2.1,.29,[.8,.12,.12]);B(-.06,1.9,-.38,.06,2.02,-.29,[.8,.12,.12]);
    B(.3,.5,-.03,.34,1.05,.03,[.82,.84,.88]);B(.27,1.05,-.08,.37,1.1,.08,[.85,.7,.2]);}catch(e){}};
  try{const pr=G.shared.progress;if(pr&&pr.INFO)KIND.forEach((d,i)=>{pr.INFO[d.k]=LEX[i];});}catch(e){err(e);}
  KIND.forEach((d,i)=>{const w=G.WORLDS[i];if(w&&w.hint&&w.hint.indexOf(d.name)<0)w.hint+=HINT[i];});

  /* ================= Zustand ================= */
  const clouds=[],nuts=[],patches=[],circles=[],bolts=[],sparks=[];
  let burnT=0,burnAcc=0,missMsgT=0,hintSeen={};
  const W=()=>G.S.world,inMain=()=>W()>=0&&W()<6;
  const canHit=()=>G.state==='play'&&P.inv<=0&&P.protect<=0&&!G.inLager(P.x,P.z);
  const immune=()=>{try{return!!(G.shared.invasion&&G.shared.invasion.immune);}catch(e){return false;}};
  const fireProt=()=>{try{return G.elemRes()>=CFG.magma.fireRes;}catch(e){return false;}};
  const kick=v=>{try{const f=G.shared.feel;if(f&&f.kick)f.kick(v);}catch(e){}};
  const once=(k,txt)=>{if(hintSeen[k])return;hintSeen[k]=1;G.toast(txt);};
  function softHurt(amount){  // Magma: nie tödlich, mindestens 1 HP bleibt
    const S=G.S;if(fireProt())amount*=CFG.magma.fireMul;amount=Math.min(Math.round(amount),Math.floor(S.hp)-1);if(amount<1)return 0;
    return G.damagePlayer(amount,true,{x:P.x,z:P.z,magma:true});}

  function init(z,i){
    const T=G.ZT[KEYS[i]],m=z.mul||1;z.t=T;z.hp=z.max=T.hp*m;z.speed=T.speed*rnd(.9,1.1);z.funny=null;z.elem=null;z._wz=1;
    z.ws={cd:rnd(2,5),swing:null,blink:0,hits:0,loot:0,steals:0,crow:null,lx:z.x,lz:z.z,trailT:0};
    if(i===5)z.block=parry;
    return z;}
  function eligible(z){
    if(!z||z.net||z.dg||z.iv||z.dying>0||z.dead||!z.home||z.home.free||!z.t)return false;
    if(G.spawners.indexOf(z.home)<0)return false;   // nur echte Spawner der Welt
    const k=z.t.k;if(k==='Z'||(z.t.size||1)>=2||KEYS.indexOf(k)>=0)return false;
    return true;}

  /* ================= Jedes Bild ================= */
  HOOK.update.push(dt=>{
    if(P.miss>0)P.miss=Math.max(0,P.miss-dt);
    if(!inMain()){clouds.length=nuts.length=patches.length=circles.length=bolts.length=0;burnT=0;return;}
    for(const z of G.zombies){if(z.ws){const k=kindOf(z);if(k>=0){z.col=KIND[k].col;if(k!==3&&k!==4)z.noHat=true;}}if(z._wz)continue;z._wz=1;if(eligible(z)&&Math.random()<CFG.share)init(z,W());else if(kindOf(z)>=0&&!z.ws)init(z,kindOf(z));}
    if(G.state!=='play')return;
    const S=G.S;
    /* Pollenwolken */
    for(let i=clouds.length-1;i>=0;i--){const c=clouds[i];c.t-=dt;if(c.t<=0){clouds.splice(i,1);continue;}
      if(Math.hypot(P.x-c.x,P.z-c.z)<c.r&&P.y<c.y+3&&!G.inLager(P.x,P.z)&&!immune()){if(!(P.miss>0)){G.floatText(P.x,P.y+2,P.z,'Hatschi!','burn');once('pollen','Pollen! In der Wolke gehen deine Schläge daneben. Raus da, oder nimm den Bogen.');}P.miss=Math.max(P.miss||0,CFG.pollen.miss);}}
    /* Kokosnüsse */
    for(let i=nuts.length-1;i>=0;i--){const n=nuts[i];n.t+=dt;if(n.t<n.T)continue;nuts.splice(i,1);
      G.puff(n.tx,n.ty+.3,n.tz,[.45,.3,.15],8);G.noise(.15,.08,500);
      if(Math.hypot(P.x-n.tx,P.z-n.tz)<CFG.coco.r&&Math.abs(P.y-n.ty)<1.6&&canHit()){
        const r=G.damagePlayer(n.dmg*MOD.zDmg,false,{x:n.tx,z:n.tz,coco:true});
        if(r!==0){P.root=Math.max(P.root||0,CFG.coco.stun);G.floatText(P.x,P.y+2.1,P.z,'Bonk! Benommen','dmg');kick(.4);once('coco','Eine Kokosnuss! Du bist kurz benommen. Achte auf den dunklen Schatten am Boden.');}}}
    /* Magma: Spur und Spritzer */
    for(let i=patches.length-1;i>=0;i--){const p=patches[i];p.t-=dt;if(p.t<=0){patches.splice(i,1);continue;}
      if(Math.hypot(P.x-p.x,P.z-p.z)<.75&&P.y<p.y+.6&&canHit()&&!immune()){if(burnT<=0)once('magma','Heiße Spur! Du brennst 3 Sekunden. Das macht dich aber nie ganz kaputt.');burnT=CFG.magma.burn;}}
    if(burnT>0){burnT-=dt;burnAcc+=G.maxHp()*CFG.magma.burnPct*dt;if(burnAcc>=Math.max(1,G.maxHp()*.015)){const a=burnAcc;burnAcc=0;if(canHit()&&!immune())softHurt(a);}
      if(Math.random()<dt*8)G.puff(P.x+rnd(-.3,.3),P.y+.4,P.z+rnd(-.3,.3),[1,.5,.1],1);}else burnAcc=0;
    for(let i=circles.length-1;i>=0;i--){const c=circles[i];c.t-=dt;if(c.t>0)continue;circles.splice(i,1);
      G.puff(c.x,c.y+.2,c.z,[1,.45,.1],10);G.noise(.2,.06,700);
      if(!(c.g&&c.g.hit)&&Math.hypot(P.x-c.x,P.z-c.z)<CFG.magma.circle&&Math.abs(P.y-c.y)<1.6&&canHit()&&!immune()){if(c.g)c.g.hit=true;const r=softHurt(G.maxHp()*CFG.magma.splash);if(r)G.floatText(P.x,P.y+2,P.z,'Heiß!','burn');}}
    /* Spiegel: Pfeile zurückwerfen, bevor der Kern sie bewegt */
    const mir=G.zombies.filter(z=>z.ws&&z.ws.blink>0&&kindOf(z)===4&&!(z.dying>0));
    if(mir.length){const shots=MVZ.shots||[];
      for(const a of shots){if(!(a.life>0))continue;const ex=a.x+a.vx*dt,ey=a.y+a.vy*dt,ez=a.z+a.vz*dt;
        for(const z of mir){if(Math.abs(z.x-a.x)>4||Math.abs(z.z-a.z)>4)continue;
          const dx=ex-a.x,dz=ez-a.z,L2=dx*dx+dz*dz||1e-9,u=clamp(((z.x-a.x)*dx+(z.z-a.z)*dz)/L2,0,1),px=a.x+dx*u,pz=a.z+dz*u,py=a.y+(ey-a.y)*u;
          if(Math.hypot(px-z.x,pz-z.z)>.62||py<z.y-.1||py>z.y+2.2)continue;
          a.life=0;const tx=P.x-px,ty=P.y+1.2-py,tz=P.z-pz,l=Math.hypot(tx,ty,tz)||1,v=CFG.mirror.speed;
          bolts.push({x:px,y:py,z:pz,vx:tx/l*v,vy:ty/l*v,vz:tz/l*v,life:2,dmg:z.t.dmg*(z.mul||1)*CFG.mirror.dmg});
          G.floatText(z.x,z.y+2.4,z.z,'Zurück!','hs');G.beep(1400,.1,'triangle',.05,-600);once('mirror','Der Spiegel-Zombie blinkt und wirft deine Pfeile zurück! Warte, bis er aufhört, oder nimm das Schwert.');break;}}}
    for(let i=bolts.length-1;i>=0;i--){const b=bolts[i];b.life-=dt;const ox=b.x,oz=b.z;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
      if(b.life<=0||b.y<G.groundAt(b.x,b.z)-.2||G.losBlocked(ox,oz,b.x,b.z)){bolts.splice(i,1);continue;}
      if(Math.hypot(b.x-P.x,b.z-P.z)<.7&&b.y>P.y&&b.y<P.y+2.1){bolts.splice(i,1);if(canHit())G.damagePlayer(b.dmg*MOD.zDmg,false,{x:b.x-b.vx*.05,z:b.z-b.vz*.05,mirror:true});}}
    for(let i=sparks.length-1;i>=0;i--){sparks[i].t-=dt;if(sparks[i].t<=0)sparks.splice(i,1);}
    if(missMsgT>0)missMsgT-=dt;
  });

  /* ================= Verhalten je Zombie ================= */
  function anchors(){let a=[];try{const th=G.shared.themen;if(th)a=th.anchors(W())||[];}catch(e){}if(!a.length)a=(G.W.trees||[]).map(t=>({x:t[0],z:t[1],y:5}));return a;}
  function landOk(sx,sz,ex,ez){
    if(ex<1||ez<1||ex>G.WX-1||ez>G.WZ-1)return false;
    if(G.tileAt(ex,ez)!=='G'||G.inLager(ex,ez))return false;
    if(Math.abs(G.groundAt(ex,ez)-G.groundAt(sx,sz))>.3)return false;
    for(let k=1;k<6;k++){const t=k/6;if(G.inLager(lerp(sx,ex,t),lerp(sz,ez,t)))return false;}
    if(G.losBlocked(sx,sz,ex,ez))return false;
    const o={x:ex,z:ez,y:G.groundAt(ex,ez)};G.collide(o,.4,true);return Math.hypot(o.x-ex,o.z-ez)<.3;}
  function startSwing(z,ex,ez,attack){
    const A=anchors(),mx=(z.x+ex)/2,mz=(z.z+ez)/2;let an=null,bd=12;
    for(const a of A){const d=Math.hypot(a.x-mx,a.z-mz);if(d<bd){bd=d;an=a;}}
    z.ws.swing={sx:z.x,sz:z.z,sy:z.y,ex,ez,ey:G.groundAt(ex,ez),t:0,ax:an?an.x:mx,az:an?an.z:mz,ay:an?an.y:8,atk:attack};
    G.beep(300,.25,'triangle',.03,400);}
  HOOK.zombie.push((z,dt,sees,dist)=>{
    const i=kindOf(z);if(i<0)return;if(!z.ws)init(z,i);const s=z.ws;
    if(i!==3&&i!==4)z.noHat=true;   // eigener Kopfschmuck statt Weihnachtsmütze
    if(z.net||G.state!=='play')return;
    s.cd-=dt;
    if(i===0){if(sees&&dist<CFG.pollen.range&&s.cd<=0&&!G.losBlocked(z.x,z.z,P.x,P.z)){s.cd=rnd(CFG.pollen.every[0],CFG.pollen.every[1]);
        const dx=P.x-z.x,dz=P.z-z.z,l=Math.hypot(dx,dz)||1;clouds.push({x:z.x+dx/l*1.3,z:z.z+dz/l*1.3,y:z.y,r:CFG.pollen.r,t:CFG.pollen.cloud,T:CFG.pollen.cloud});
        G.floatText(z.x,z.y+2.5,z.z,'Hatschi!','gain');G.noise(.35,.12,1800);}}
    else if(i===1){if(sees&&dist>CFG.coco.min&&dist<CFG.coco.max&&s.cd<=0&&!G.losBlocked(z.x,z.z,P.x,P.z)&&!G.inLager(P.x,P.z)){s.cd=rnd(CFG.coco.every[0],CFG.coco.every[1]);
        nuts.push({sx:z.x,sy:z.y+2.2,sz:z.z,tx:P.x,tz:P.z,ty:Math.max(G.groundAt(P.x,P.z),P.y<-.1?P.y:0),t:0,T:CFG.coco.fly+dist*.02,h:3+dist*.18,dmg:z.t.dmg*(z.mul||1)*CFG.coco.dmg});G.beep(220,.12,'triangle',.03,200);}}
    else if(i===2){
      if(s.swing){const w=s.swing;w.t+=dt/CFG.liana.time;const t=Math.min(1,w.t);
        z.x=lerp(w.sx,w.ex,t);z.z=lerp(w.sz,w.ez,t);z.y=lerp(w.sy,w.ey,t)+Math.sin(t*Math.PI)*2.4;z.kx=z.kz=0;z.wind=0;z.yaw=Math.atan2(w.ex-w.sx,w.ez-w.sz);
        if(t>=1){s.swing=null;z.y=w.ey;G.puff(z.x,z.y+.2,z.z,[.4,.6,.25],8);
          if(w.atk&&Math.hypot(P.x-z.x,P.z-z.z)<CFG.liana.r&&Math.abs(P.y-z.y)<1.6&&canHit()){
            const dx=P.x-w.sx,dz=P.z-w.sz,l=Math.hypot(dx,dz)||1,r=G.damagePlayer(z.t.dmg*(z.mul||1)*CFG.liana.dmg*MOD.zDmg,false,{x:z.x,z:z.z,liana:true});
            if(r!==0){P.kx+=dx/l*CFG.liana.push;P.kz+=dz/l*CFG.liana.push;P.root=Math.max(P.root||0,CFG.liana.root);G.floatText(P.x,P.y+2,P.z,'Umgestoßen!','dmg');kick(.5);
              once('liana','Ein Lianen-Zombie hat dich umgestoßen! Er schwingt von Baum zu Baum.');}}
          s.cd=rnd(CFG.liana.every[0],CFG.liana.every[1]);}
        return;}
      if(s.cd>0)return;
      if(sees&&dist>CFG.liana.min&&dist<CFG.liana.max&&!G.inLager(P.x,P.z)&&Math.abs(G.groundAt(z.x,z.z))<.05){
        if(landOk(z.x,z.z,P.x,P.z)){startSwing(z,P.x,P.z,true);return;}s.cd=1;}
      else if(!sees){const A=anchors();let pick=null;for(let k=0;k<6&&!pick;k++){const a=A[Math.floor(Math.random()*A.length)];if(!a)break;const ex=a.x+rnd(-1.6,1.6),ez=a.z+rnd(-1.6,1.6),d=Math.hypot(ex-z.x,ez-z.z);
          if(d>4&&d<12&&Math.hypot(ex-z.home.x,ez-z.home.z)<14&&landOk(z.x,z.z,ex,ez))pick=[ex,ez];}
        if(pick)startSwing(z,pick[0],pick[1],false);s.cd=rnd(CFG.liana.idle[0],CFG.liana.idle[1]);}}
    else if(i===3){s.trailT-=dt;const mv=Math.hypot(z.x-s.lx,z.z-s.lz);
      if(s.trailT<=0&&mv>.3){s.trailT=CFG.magma.trail;s.lx=z.x;s.lz=z.z;if(G.tileAt(z.x,z.z)!=='W'){patches.push({x:z.x,z:z.z,y:Math.max(0,G.groundAt(z.x,z.z)),t:CFG.magma.life,a:Math.random()*6.283});if(patches.length>60)patches.shift();}}}
    else if(i===4){if(s.blink>0){s.blink-=dt;if(s.blink<=0)s.cd=rnd(CFG.mirror.every[0],CFG.mirror.every[1]);}
      else if(sees&&dist<20&&s.cd<=0){s.blink=CFG.mirror.blink;G.beep(1800,.08,'sine',.03,400);}}
    else if(i===5){crowTick(z,s,dt,sees,dist);}
  });

  /* Säbel-Zombie: Parade (vom Kern über z.block gefragt) */
  function parry(z){try{
    if(!z.ws||kindOf(z)!==5)return false;z.ws.hits++;if(z.ws.hits%CFG.sabre.parry!==0)return false;
    G.floatText(z.x,z.y+2.4,z.z,'Pariert!','hs');G.beep(1250,.07,'square',.05,300);setTimeout(()=>G.beep(1900,.09,'triangle',.04),60);
    sparks.push({x:(z.x+P.x)/2,y:z.y+1.4,z:(z.z+P.z)/2,t:.25});
    const dx=P.x-z.x,dz=P.z-z.z,l=Math.hypot(dx,dz)||1;P.kx+=dx/l*4;P.kz+=dz/l*4;
    once('sabre','Der Säbel-Zombie pariert jeden dritten Schlag. Der Bogen kommt immer durch.');return true;}catch(e){err(e);return false;}}
  /* Krähe */
  function crowTick(z,s,dt,sees,dist){
    let c=s.crow;const perchX=z.x+Math.sin(z.yaw+1.6)*.35,perchZ=z.z+Math.cos(z.yaw+1.6)*.35,perchY=z.y+2.05;
    if(!c)c=s.crow={mode:'perch',x:perchX,y:perchY,z:perchZ,cd:rnd(4,9)};
    c.cd-=dt;
    if(c.mode==='perch'){c.x=perchX;c.y=perchY;c.z=perchZ;
      if(sees&&dist<CFG.sabre.range&&c.cd<=0&&s.steals<CFG.sabre.maxSteals&&G.S.coins>=1&&canHit())c.mode='fly';return;}
    const tg=c.mode==='fly'?{x:P.x,y:P.y+1.9,z:P.z}:{x:perchX,y:perchY,z:perchZ},dx=tg.x-c.x,dy=tg.y-c.y,dz=tg.z-c.z,d=Math.hypot(dx,dy,dz)||1,v=CFG.sabre.crowSpeed*dt;
    if(c.mode==='fly'&&(G.inLager(P.x,P.z)||!canHit()))c.mode='back';
    if(d<=Math.max(.6,v)){
      if(c.mode==='fly'){const n=Math.max(1,Math.floor(G.S.coins*CFG.sabre.steal));const take=Math.min(n,Math.floor(G.S.coins));
        if(take>0){G.S.coins-=take;s.loot+=take;s.steals++;G.floatText(P.x,P.y+2.2,P.z,'−'+G.fmt(take)+' Münzen','dmg');G.beep(700,.08,'square',.04,-300);
          once('crow','Die Krähe hat '+G.fmt(take)+' Münzen geklaut! Besiege den Säbel-Zombie, dann bekommst du sie doppelt zurück.');}
        c.mode='back';}
      else{c.mode='perch';c.cd=rnd(CFG.sabre.every[0],CFG.sabre.every[1]);}
      return;}
    c.x+=dx/d*v;c.y+=dy/d*v;c.z+=dz/d*v;
  }

  HOOK.kill.push((z,reward)=>{
    const i=kindOf(z);if(i<0||!z.ws)return;const s=z.ws;
    if(s.swing){s.swing=null;z.y=Math.max(0,G.groundAt(z.x,z.z));}
    if(i===3&&inMain()){const n=CFG.magma.splashN,g={hit:false};for(let k=0;k<n;k++){const a=k/n*6.283+Math.random()*.8,r=k===0?0:rnd(1.2,CFG.magma.splashR);const x=z.x+Math.sin(a)*r,zz=z.z+Math.cos(a)*r;
        if(G.inLager(x,zz))continue;circles.push({x,z:zz,y:Math.max(0,G.groundAt(x,zz)),t:CFG.magma.warn,T:CFG.magma.warn,g});}G.beep(160,.3,'sawtooth',.04,-60);}
    if(i===5&&s.loot>0){G.dropCoins(z.x,z.z,s.loot*2);G.floatText(z.x,z.y+2.2,z.z,'Krähen-Beute ×2!','gain');s.loot=0;}
  });
  HOOK.attack.push(()=>{
    if(!(P.miss>0)||missMsgT>0)return;
    let near=false;for(const z of G.zombies)if(!(z.dying>0)&&Math.hypot(z.x-P.x,z.z-P.z)<3.4){near=true;break;}
    if(near){missMsgT=.5;const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);G.floatText(P.x+fx*2,P.y+1.6,P.z+fz*2,'Daneben!','burn');}
  });
  const clear=()=>{clouds.length=nuts.length=patches.length=circles.length=bolts.length=sparks.length=0;burnT=0;burnAcc=0;P.miss=0;};
  HOOK.world.push(clear);HOOK.death.push(clear);
  // Magma ist nie tödlich: als letzter Hook die Höhe begrenzen (nach Schwierigkeit und Co.)
  HOOK.incoming.push((d,raw,src)=>{if(src&&src.magma){const m=Math.floor(G.S.hp)-1;return m<1?0:Math.min(d,m);}});
  HOOK.hud.push(st=>{
    if(P.miss>0)st.push('Hatschi! Schläge gehen daneben: '+Math.ceil(P.miss)+' s');
    if(burnT>0)st.push('Du brennst: '+Math.ceil(burnT)+' s'+(fireProt()?' (Feuerschutz)':''));
  });

  /* ================= Zeichnen ================= */
  const lit=c=>{const L=MOD.light;return[c[0]/Math.max(.3,L[0]),c[1]/Math.max(.3,L[1]),c[2]/Math.max(.3,L[2])];};
  function ring(dynT,x,y,z,r,c,al){const n=10;for(let k=0;k<n;k++){const a=k/n*6.283,px=x+Math.sin(a)*r,pz=z+Math.cos(a)*r,s=.13;dynT.box(null,px-s,y,pz-s,px+s,y+.05,pz+s,c,al);}}
  HOOK.render.push((dyn,dynT)=>{
    if(!inMain())return;const t=G.time,bl=Math.sin(t*16)>0;
    for(const c of clouds){const f=c.t/c.T;for(let k=0;k<12;k++){const a=k*.9+t*.6,r=c.r*(.15+.75*((k*37)%10)/10),s=.38+.18*Math.sin(t*2+k),px=c.x+Math.sin(a)*r,pz=c.z+Math.cos(a)*r,py=c.y+.6+((k*13)%7)/7*1.4;
        dynT.box(null,px-s,py-s*.7,pz-s,px+s,py+s*.7,pz+s,[1,.92,.35],.22*f+.05);}
      for(let k=0;k<10;k++){const a=k*.63+t*1.3,r=c.r*((k*7)%10)/10,py=c.y+.3+((k*5+t*2)%2.2),q=.04;dyn.box(null,c.x+Math.sin(a)*r-q,py-q,c.z+Math.cos(a)*r-q,c.x+Math.sin(a)*r+q,py+q,c.z+Math.cos(a)*r+q,[1,.9,.2]);}}
    for(const n of nuts){const u=clamp(n.t/n.T,0,1),x=lerp(n.sx,n.tx,u),z=lerp(n.sz,n.tz,u),y=lerp(n.sy,n.ty,u)+Math.sin(u*Math.PI)*n.h,s=.22,mm=G.M.mul(G.M.tr(x,y,z),G.M.rx(t*9));
      dyn.box(mm,-s,-s,-s,s,s,s,[.42,.27,.13]);dyn.box(mm,-.06,s,-.06,.06,s+.04,.06,[.2,.12,.05]);
      const r=.45+u*.9;dynT.box(null,n.tx-r,n.ty+.04,n.tz-r,n.tx+r,n.ty+.07,n.tz+r,[0,0,0],.25+.35*u);if(bl&&u>.4)ring(dynT,n.tx,n.ty+.05,n.tz,CFG.coco.r,[1,.25,.15],.7);}
    for(const p of patches){const f=Math.min(1,p.t/1.2),s=.42*f+.1,c=lit([1.5*f+.35,.42*f+.08,.06]);dyn.box(null,p.x-s,p.y+.02,p.z-s,p.x+s,p.y+.06,p.z+s,c);}
    for(const c of circles){const f=1-c.t/c.T;ring(dynT,c.x,c.y+.06,c.z,CFG.magma.circle,lit(bl?[1.6,.3,.1]:[1,.6,.1]),.85);dynT.box(null,c.x-CFG.magma.circle*f,c.y+.05,c.z-CFG.magma.circle*f,c.x+CFG.magma.circle*f,c.y+.08,c.z+CFG.magma.circle*f,lit([1.4,.4,.1]),.4);}
    for(const b of bolts){const l=Math.hypot(b.vx,b.vy,b.vz)||1,mm=G.M.mul(G.M.tr(b.x,b.y,b.z),G.M.mul(G.M.ry(Math.atan2(b.vx,b.vz)),G.M.rx(-Math.asin(b.vy/l))));dyn.box(mm,-.04,-.04,-.4,.04,.04,.4,lit([1.4,1.6,1.8]));}
    for(const s of sparks){for(let k=0;k<5;k++){const a=k*1.25+t*20,q=.05;dyn.box(null,s.x+Math.sin(a)*.3-q,s.y+Math.cos(a*1.3)*.25-q,s.z+Math.cos(a)*.3-q,s.x+Math.sin(a)*.3+q,s.y+Math.cos(a*1.3)*.25+q,s.z+Math.cos(a)*.3+q,[2,1.8,.8]);}}
    for(const z of G.zombies){if(!z.ws||z.dying>0||z.dead)continue;const i=kindOf(z);
      if(i===2&&z.ws.swing){const w=z.ws.swing,hx=z.x,hy=z.y+2.1,hz=z.z,n=10;for(let k=0;k<=n;k++){const u=k/n,x=lerp(hx,w.ax,u),y=lerp(hy,w.ay,u),zz=lerp(hz,w.az,u);dyn.box(null,x-.05,y-.05,zz-.05,x+.05,y+.05,zz+.05,[.22,.46,.16]);}}
      if(i===4){const p=z.ws.blink>0?(bl?.5:.15):.09+.05*Math.sin(t*2+z.x),c=z.ws.blink>0?[1.6,1.7,1.9]:[.4,1.2,1.6];dynT.box(null,z.x-.55,z.y,z.z-.55,z.x+.55,z.y+2.25,z.z+.55,lit(c),p);}
      if(i===5&&z.ws.crow){const c=z.ws.crow,fl=c.mode==='perch'?.2:Math.sin(t*18)*.8,mm=G.M.mul(G.M.tr(c.x,c.y,c.z),G.M.ry(c.mode==='perch'?z.yaw:Math.atan2(P.x-c.x,P.z-c.z))),k=[.08,.08,.1];
        dyn.box(mm,-.1,-.08,-.18,.1,.1,.18,k);dyn.box(mm,-.07,.06,.14,.07,.18,.28,k);dyn.box(mm,-.03,.1,.28,.03,.14,.36,[.95,.75,.2]);dyn.box(mm,-.06,-.04,-.32,.06,.04,-.18,k);
        dyn.box(G.M.mul(mm,G.M.rz(fl)),.08,0,-.12,.42,.03,.1,k);dyn.box(G.M.mul(mm,G.M.rz(-fl)),-.42,0,-.12,-.08,.03,.1,k);
        if(z.ws.loot>0)dyn.box(mm,-.06,-.16,0,.06,-.06,.12,[1,.82,.2]);}}
  });

  /* ================= Schnittstelle (auch für Tests) ================= */
  G.shared.weltzombies={
    CFG,KIND,KEYS,clouds,nuts,patches,circles,bolts,
    kindOf,
    spawn(i,x,z,extra){const d=KIND[i];if(!d)return null;const zo=G.spawnFree(d.k,x,z,1,Object.assign({aggro:true},extra||{}));return init(zo,i);},
    convert:init,
    get burn(){return burnT;},set burn(v){burnT=v;},
    fireProt,
    count(){let n=0,a=0;for(const z of G.zombies){if(z.dying>0)continue;a++;if(kindOf(z)>=0)n++;}return{n,all:a};}
  };
});
