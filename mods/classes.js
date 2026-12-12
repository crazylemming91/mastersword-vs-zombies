/* Heldenklassen: Man wählt im Shop (Tab „Held“) einen Helden. Jeder hat einen Vorteil und eine Super-Fähigkeit,
   die sich im Kampf auflädt. Auslösen mit Taste X oder dem Handy-Knopf „Super“. */
MVZ.mod('classes',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  /* ================= Zahlen (alles Vorschläge) ================= */
  const CFG={
    max:100,hit:2,kill:6,boss:30,          // Super-Leiste: voll bei 100, +2 je Treffer, +6 je Sieg, +30 je Boss
    bossSize:1.8,bossPart:.5,              // ab dieser Größe macht eine Super nur halben Schaden
    price:500,priceMax:50000,              // Wechseln kostet 500 Münzen mal Level, höchstens 50.000
    deathKeep:.5,                          // nach dem Tod bleibt die halbe Ladung
    armor:.85,arrow:1.25,xp:1.2,speed:1.12,// Vorteile: Ritter, Waldläufer, Magier, Schattenläufer
    whirlR:4.5,whirlMul:3,whirlPush:16,    // Wirbelschlag
    rainR:5,rainRange:18,rainT:3,rainTicks:12,rainMul:6,   // Pfeilregen: 12 Schübe in 3 s, zusammen 600 %
    fireN:5,fireRange:16,fireMul:2,fireGap:.22,fireSpeed:24,fireBurn:8,   // Sternenfeuer
    shadowT:5,shadowMul:5,shadowKeep:12,   // Schattenschritt: 5 s unsichtbar, Bonus-Treffer hält 12 s
    ach:{used:50,kills:100}};
  const KINDS={
    ritter:{name:'Ritter',art:'ein',col:'#2f5fc4',acc:'#6fa3ff',adv:'15 % weniger Schaden',sup:'Wirbelschlag',
      supT:'Trifft alle Zombies um dich herum mit dreifachem Schaden und stößt sie weg.',
      icon:['...ss...','..ssss..','.sbbbbs.','.sbggbs.','.sbggbs.','.sbbbbs.','..sbbs..','...ss...'],pal:{s:'#dfe6f2',b:'#2f5fc4',g:'#f4c430'}},
    wald:{name:'Waldläufer',art:'ein',col:'#2f8a3e',acc:'#7fd96a',adv:'Pfeile machen 25 % mehr Schaden',sup:'Pfeilregen',
      supT:'3 Sekunden lang regnet es Pfeile auf die Stelle, auf die du schaust.',
      icon:['.....ggg','....bggg','...b.bgg','..b.b..g','.b.b....','b.b.....','bb......','b.......'],pal:{g:'#7fd96a',b:'#8a5a2b'}},
    magier:{name:'Magier',art:'ein',col:'#7b3fc4',acc:'#c58bff',adv:'20 % mehr XP',sup:'Sternenfeuer',
      supT:'Fünf Feuerkugeln fliegen zu den nächsten Zombies und zünden sie an.',
      icon:['...y....','...y....','.yyyyy..','..yyy...','.yy.yy..','.....oo.','....orro','.....oo.'],pal:{y:'#ffe066',o:'#ff9a2e',r:'#e2412f'}},
    schatten:{name:'Schattenläufer',art:'ein',col:'#2b2836',acc:'#58d6c8',adv:'12 % schneller laufen',sup:'Schattenschritt',
      supT:'Du bist 5 Sekunden unsichtbar. Dein nächster Treffer macht fünffachen Schaden.',
      icon:['..dddd..','.dddddd.','dddddddd','dtddddtd','dttddttd','dddddddd','.dddddd.','..d..d..'],pal:{d:'#3a3548',t:'#58d6c8'}}};
  const IDS=Object.keys(KINDS);
  for(const id of IDS){KINDS[id].id=id;KINDS[id].c=G.hex(KINDS[id].col);KINDS[id].a=G.hex(KINDS[id].acc);}

  /* ================= Daten ================= */
  const DEF=()=>({id:'',ch:0,used:0,k_ritter:0,k_wald:0,k_magier:0,k_schatten:0,v:1});
  const D=()=>{const m=G.S.mods&&G.S.mods.classes;return m&&m.v===1&&m.k_schatten!==undefined?m:G.data('classes',DEF());};
  const peek=()=>(G.S&&G.S.mods&&G.S.mods.classes)||DEF();
  const cur=()=>KINDS[D().id]||null;
  const price=()=>G.cp(Math.min(CFG.priceMax,CFG.price*G.S.level));
  const isBoss=z=>((z.t&&z.t.size)||1)>=CFG.bossSize;
  const R=v=>Math.max(1,Math.round(v));

  /* ================= Zustand der laufenden Supers (wird nicht gespeichert) ================= */
  let inS=false;                 // gerade wird Super-Schaden verteilt: lädt die Leiste nicht
  let whirl=0,rain=null,balls=[],queue=[],bonus=0,shade=0,smokeT=0;
  const sw={t:-1,d:0};           // letzter Schwertschlag (Zeit, Schaden), um eigene Treffer zu erkennen
  let markT=-1,readyT=0,lastSig='';
  function stopAll(){whirl=0;rain=null;balls=[];queue=[];bonus=0;shade=0;}

  /* ================= Aufladen ================= */
  function add(n){
    const d=D();if(!d.id||d.ch>=CFG.max)return;
    d.ch=Math.min(CFG.max,d.ch+n);
    if(d.ch>=CFG.max){G.toast('Super bereit! '+(G.touch?'Tipp auf den Knopf „Super“.':'Drück die Taste X.'));G.beep(660,.1,'square',.05);setTimeout(()=>G.beep(990,.16,'square',.05),110);}
  }
  /* Super-Schaden: zählt als Treffer des Spielers, große Bosse bekommen nur die Hälfte */
  function superHit(z,dmg){
    if(!z||z.dying>0||z.dead)return 0;
    const dd=R(dmg*(isBoss(z)?CFG.bossPart:1));
    z._cl=1;inS=true;try{G.hurtZombie(z,dd,true,false);}finally{inS=false;}
    return dd;
  }
  function markShots(){
    if(D().id!=='wald'||MOD.bow!==undefined)return;   // gibt es im Kern einmal MOD.bow, läuft der Bonus darüber
    const sh=MVZ.shots;for(let i=0;i<sh.length;i++){const a=sh[i];if(!a._cl){a._cl=1;a.dmg*=CFG.arrow;}}
  }
  HOOK.attack.push(dmg=>{sw.t=G.time;sw.d=dmg;});
  HOOK.hurt.push((z,dmg,byPlayer)=>{
    if(!byPlayer||inS)return;
    const d=D();if(!d.id)return;
    /* Nur eigene Treffer zählen: Pfeil oder Schwert. Brand, Türme, Fallen, Hund und Zaun laden nicht auf. */
    const direct=z.byBow||(sw.t===G.time&&(dmg===R(sw.d)||dmg===R(sw.d*1.5))&&Math.hypot(z.x-P.x,z.z-P.z)<3.7);
    if(!direct)return;
    z._cl=1;add(CFG.hit);
    if(bonus>0){bonus=0;queue.push({z,d:dmg*(CFG.shadowMul-1)});G.floatText(z.x,z.y+3,z.z,'Schattenschlag!','cls');G.beep(180,.25,'sawtooth',.07,420);}
  });
  HOOK.kill.push((z,reward)=>{
    if(!reward)return;
    const d=D();if(!d.id)return;
    d['k_'+d.id]=(d['k_'+d.id]||0)+1;
    if(!inS&&z._cl)add(isBoss(z)?CFG.boss:CFG.kill);   // nur Zombies, die der Spieler selbst getroffen hat (kein Fallen-Feuer)
  });
  HOOK.zombie.push(()=>{if(markT!==G.time){markT=G.time;markShots();}});   // Pfeile, die in diesem Frame abgeschossen wurden
  HOOK.incoming.push(d=>{if(d>0&&D().id==='ritter')return d*CFG.armor;});
  HOOK.death.push(()=>{const d=D();d.ch=Math.floor(d.ch*CFG.deathKeep);stopAll();sync();});
  HOOK.world.push(()=>{stopAll();});
  HOOK.start.push(()=>{stopAll();D();lastSig='';sync();});
  HOOK.hud.push(st=>{if(bonus>0)st.push('Schattenschlag bereit '+Math.ceil(bonus)+' s');});

  /* ================= Die vier Supers ================= */
  /* Stelle, auf die der Spieler schaut: am Boden, höchstens `max` Blöcke weit, nicht hinter Mauern */
  function aimPoint(max){
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw),tp=Math.tan(G.clamp(P.pitch,-1.5,1.5)),ey=P.y+1.7-(P.sit?P.sit.h:0)+(P.eyeUp||0);
    let x=P.x,z=P.z;
    for(let t=.5;t<=max+1e-6;t+=.5){
      const nx=P.x+fx*t,nz=P.z+fz*t;
      if(nx<1||nz<1||nx>G.WX-1||nz>G.WZ-1||G.losBlocked(P.x,P.z,nx,nz))break;
      x=nx;z=nz;
      if(ey+tp*t<=Math.max(0,G.groundAt(nx,nz)))break;
    }
    return{x,z,y:Math.max(0,G.groundAt(x,z))};
  }
  const alive=z=>!(z.dying>0||z.dead);
  const inSight=r=>G.zombies.filter(z=>alive(z)&&Math.hypot(z.x-P.x,z.z-P.z)<=r&&!G.losBlocked(P.x,P.z,z.x,z.z))
    .sort((a,b)=>Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z));
  const SUPER={
    ritter(){
      const t=inSight(CFG.whirlR).filter(z=>Math.abs(z.y-P.y)<=2.5);
      if(!t.length){G.toast('Kein Zombie in der Nähe.');return false;}
      const dmg=G.damage()*CFG.whirlMul;
      for(const z of t){const dx=z.x-P.x,dz=z.z-P.z,l=Math.hypot(dx,dz)||1,k=CFG.whirlPush*(isBoss(z)?.3:1);z.kx+=dx/l*k;z.kz+=dz/l*k;superHit(z,dmg);}
      whirl=.45;P.swing=.0001;
      for(let i=0;i<14;i++){const a=i/14*6.283;G.puff(P.x+Math.cos(a)*2.2,P.y+1,P.z+Math.sin(a)*2.2,[.85,.9,1],2);}
      G.noise(.3,.12,1800);G.beep(260,.3,'sawtooth',.06,520);
      return true;
    },
    wald(){
      const p=aimPoint(CFG.rainRange);
      rain={x:p.x,z:p.z,y:p.y,t:0,n:0,dmg:G.damage()*CFG.rainMul/CFG.rainTicks};
      P.swing=.0001;G.beep(760,.35,'triangle',.06,-420);
      return true;
    },
    magier(){
      const t=inSight(CFG.fireRange);
      if(!t.length){G.toast('Kein Zombie in Sicht.');return false;}
      const dmg=G.damage()*CFG.fireMul;
      for(let i=0;i<CFG.fireN;i++)balls.push({wait:i*CFG.fireGap,z:t[i%t.length],dmg,life:3,go:false,x:0,y:0,zz:0,i});
      P.swing=.0001;
      return true;
    },
    schatten(){
      P.invis=Math.max(P.invis,CFG.shadowT);bonus=CFG.shadowKeep;shade=CFG.shadowT;
      for(const z of G.zombies)if(!(z.t&&z.t.ghost))z.aggro=false;
      G.puff(P.x,P.y+.4,P.z,[.16,.12,.24],26);G.puff(P.x,P.y+.2,P.z,[.3,.8,.75],8);
      G.beep(240,.5,'sine',.07,-130);G.noise(.35,.06,500);
      return true;
    }};
  function fire(){
    const d=D(),c=KINDS[d.id];
    if(!c||G.state!=='play'||!(G.S.hp>0)||P.laugh>0)return false;
    if(P.sit){G.toast('Im Sitzen geht das nicht. Steh erst auf.');return false;}
    if(d.ch<CFG.max){if(G.time>readyT){readyT=G.time+2;G.toast('Deine Super-Leiste ist erst zu '+Math.floor(d.ch)+' % voll.');G.SND.no();}return false;}
    if(!SUPER[d.id]())return false;
    d.ch=0;d.used++;
    G.banner(c.sup+'!');sync();
    return true;
  }
  function ballStep(b,dt){
    if(b.wait>0){b.wait-=dt;if(b.wait>0)return true;}
    if(!b.go){b.go=true;const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);b.x=P.x+fx*.5;b.y=P.y+1.5+(P.eyeUp||0);b.zz=P.z+fz*.5;G.beep(520+b.i*90,.18,'sawtooth',.05,300);}
    if(!b.z||!alive(b.z)){   // Ziel schon besiegt: das nächste nehmen
      let best=null,bd=CFG.fireRange;
      for(const z of G.zombies){if(!alive(z))continue;const q=Math.hypot(z.x-P.x,z.z-P.z);if(q<bd&&!G.losBlocked(P.x,P.z,z.x,z.z)){bd=q;best=z;}}
      b.z=best;if(!best){G.puff(b.x,b.y,b.zz,[1,.6,.15],6);return false;}
    }
    const z=b.z,s=(z.t&&z.t.size)||1,tx=z.x,ty=z.y+1.2*s,tz=z.z,dx=tx-b.x,dy=ty-b.y,dz=tz-b.zz,l=Math.hypot(dx,dy,dz),st=CFG.fireSpeed*dt;
    b.life-=dt;
    if(l<=st+.45*Math.max(1,s)||b.life<=0){
      z.burn=Math.max(z.burn||0,CFG.fireBurn);superHit(z,b.dmg);
      G.puff(tx,ty,tz,[1,.55,.12],12);G.puff(tx,ty,tz,[1,.9,.4],5);G.noise(.15,.08,900);
      return false;
    }
    b.x+=dx/l*st;b.y+=dy/l*st;b.zz+=dz/l*st;
    G.parts.push({x:b.x,y:b.y,z:b.zz,vx:G.rnd(-.6,.6),vy:G.rnd(.2,1.2),vz:G.rnd(-.6,.6),life:.3,c:[1,.5+Math.random()*.4,.1],s:.09});
    return true;
  }
  function rainStep(dt){
    const r=rain,gap=CFG.rainT/CFG.rainTicks;r.t+=dt;
    while(rain&&r.t>=gap&&r.n<CFG.rainTicks){
      r.t-=gap;r.n++;
      for(const z of G.zombies.slice())if(alive(z)&&Math.hypot(z.x-r.x,z.z-r.z)<=CFG.rainR&&Math.abs(z.y-r.y)<=3.5)superHit(z,r.dmg);
      for(let i=0;i<3;i++){const a=Math.random()*6.283,q=Math.sqrt(Math.random())*CFG.rainR;G.puff(r.x+Math.cos(a)*q,r.y+.1,r.z+Math.sin(a)*q,[.75,.6,.35],2);}
      G.beep(820+Math.random()*300,.05,'square',.02,-200);
    }
    if(rain&&r.n>=CFG.rainTicks)rain=null;
  }

  HOOK.update.push(dt=>{
    const d=D();
    if(d.id==='magier')MOD.xp*=CFG.xp;
    else if(d.id==='schatten')MOD.pSpeed*=CFG.speed;
    else if(d.id==='wald'){if(MOD.bow!==undefined)MOD.bow*=CFG.arrow;else markShots();}
    if(queue.length){const q=queue;queue=[];for(const e of q)superHit(e.z,e.d);}
    if(whirl>0)whirl=Math.max(0,whirl-dt);
    if(bonus>0)bonus=Math.max(0,bonus-dt);
    if(shade>0){shade=Math.max(0,shade-dt);if(P.invis<=0)shade=0;
      smokeT-=dt;if(smokeT<=0){smokeT=.12;G.parts.push({x:P.x+G.rnd(-.35,.35),y:P.y+G.rnd(.1,1.1),z:P.z+G.rnd(-.35,.35),vx:0,vy:G.rnd(.4,1.2),vz:0,life:.5,c:[.16,.12,.24],s:.1});}}
    if(rain)rainStep(dt);
    if(balls.length)balls=balls.filter(b=>ballStep(b,dt));
    sync();
  });

  /* ================= Zeichnen ================= */
  const hash=n=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s);};
  HOOK.render.push((dyn,dynT)=>{
    if(G.state==='menu')return;
    const c=KINDS[peek().id];
    /* Umhang und Abzeichen in der Außenansicht */
    if(c&&G.camMode){
      const ps=P.pose||null,base=M.mul(M.tr(P.x,P.y-(P.sit?P.sit.h:0)+(P.eyeUp||0)+(ps&&ps.dy||0),P.z),M.ry(Math.PI-P.yaw+(ps&&ps.spin||0)));
      const fl=.1+(P.moving&&P.ground&&!P.sit?.3+Math.sin(G.time*9)*.07:Math.sin(G.time*1.7)*.03);
      const m=M.mul(base,M.mul(M.tr(0,1.5,-.165),M.rx(fl))),len=P.sit?.6:.86;
      dyn.box(m,-.29,-len,-.05,.29,.02,0,c.c);                              // Umhang
      dyn.box(m,-.29,-len,-.056,.29,-len+.07,-.05,c.a);                     // heller Saum
      dyn.box(m,-.09,-.5,-.058,.09,-.3,-.05,c.a);                           // Zeichen auf dem Rücken
      dyn.box(base,-.32,1.44,-.2,.32,1.52,.19,c.c);                         // Kragen
      dyn.box(base,-.07,1.2,.16,.07,1.34,.185,c.a);                         // Abzeichen auf der Brust
      dyn.box(base,-.04,1.23,.185,.04,1.31,.195,[.96,.77,.19]);
    }
    /* Wirbelschlag: zwei Ringe, die nach außen laufen */
    if(whirl>0){
      const k=1-whirl/.45,al=.75*(1-k);
      for(let j=0;j<2;j++){const r=.8+(CFG.whirlR-.8)*Math.min(1,k*(1+j*.35)),n=18;
        for(let i=0;i<n;i++){const a=i/n*6.283+k*5*(j?-1:1),x=P.x+Math.cos(a)*r,z=P.z+Math.sin(a)*r,y=P.y+.9+j*.35;
          dynT.box(null,x-.2,y-.05,z-.2,x+.2,y+.05,z+.2,j?[.6,.75,1]:[.92,.95,1],al);}}
    }
    /* Pfeilregen: Kreis am Boden und fallende Pfeile */
    if(rain){
      const r=rain,n=28,y=r.y+.06;
      for(let i=0;i<n;i++){const a=i/n*6.283+G.time*.6,x=r.x+Math.cos(a)*CFG.rainR,z=r.z+Math.sin(a)*CFG.rainR,gy=Math.max(y,G.groundAt(x,z)+.06);
        dyn.box(null,x-.26,gy,z-.26,x+.26,gy+.12,z+.26,i%2?[1,.86,.25]:[1,.97,.7]);}
      for(let i=0;i<24;i++){const q=G.time*2.4+i*.29,ph=q-Math.floor(q),sd=Math.floor(q)*17+i,a=hash(sd)*6.283,rr=Math.sqrt(hash(sd+.5))*CFG.rainR,
          x=r.x+Math.cos(a)*rr,z=r.z+Math.sin(a)*rr,ay=r.y+10*(1-ph);
        dyn.box(null,x-.05,ay,z-.05,x+.05,ay+1.1,z+.05,[.8,.62,.36]);dyn.box(null,x-.09,ay-.16,z-.09,x+.09,ay,z+.09,[.86,.88,.92]);
        dyn.box(null,x-.11,ay+.95,z-.11,x+.11,ay+1.2,z+.11,[1,.86,.25]);}
    }
    /* Sternenfeuer: Feuerkugeln */
    for(const b of balls){if(!b.go)continue;const s=.17+Math.sin(G.time*30+b.i)*.03;
      dyn.box(null,b.x-s,b.y-s,b.zz-s,b.x+s,b.y+s,b.zz+s,[1,.62,.12]);dyn.box(null,b.x-s*.55,b.y-s*.55,b.zz-s*.55,b.x+s*.55,b.y+s*.55,b.zz+s*.55,[1,.95,.6]);
      dynT.box(null,b.x-s*2,b.y-s*2,b.zz-s*2,b.x+s*2,b.y+s*2,b.zz+s*2,[1,.8,.3],.3);}
  });

  /* ================= Anzeige, Taste, Handy-Knopf ================= */
  G.css('#clBar{position:absolute;left:250px;bottom:12px;width:150px;font:700 12px var(--f-display);color:var(--paper);text-shadow:0 2px 0 #000;letter-spacing:.03em;pointer-events:none}'+
    '#clBar b{display:block;margin-bottom:3px;white-space:nowrap}'+
    '#clBar span{display:block;height:12px;border:2px solid #0b0f0c;background:rgba(20,26,22,.8)}'+
    '#clBar i{display:block;height:100%;width:0;background:#7bd3ff}'+
    '#clBar.full span{border-color:var(--gold);animation:clGlow .7s infinite alternate}#clBar.full b{color:var(--gold)}'+
    '@keyframes clGlow{from{box-shadow:0 0 0 0 rgba(244,196,48,0)}to{box-shadow:0 0 10px 3px rgba(244,196,48,.9)}}'+
    'body.touch #clBar{left:auto;right:170px;bottom:84px;width:54px}body.touch #clBar b{display:none}body.touch #clBar span{height:7px;border-width:1px}'+
    '#touch #tSuper{right:170px;bottom:96px;width:54px;height:54px;font-size:10px;opacity:.7}'+
    '#touch #tSuper.full{opacity:1;border-color:var(--gold);color:var(--gold);background:rgba(120,88,8,.7);animation:clGlow .7s infinite alternate}'+
    '#clShade{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 110px 46px rgba(34,18,62,.85);opacity:0;transition:opacity .3s}#clShade.on{opacity:1}'+
    '.fl.cls{color:#d9b8ff;font-size:21px}body.touch .fl.cls{font-size:15px}'+
    '.row .nm small.clS{color:var(--paper)}.row .nm small.clK{display:inline}');
  const barEl=G.hud('<div id="clBar" hidden><b></b><span><i></i></span></div>'),shadeEl=G.hud('<div id="clShade"></div>');
  const tEl=document.createElement('button');
  tEl.id='tSuper';tEl.type='button';tEl.textContent='Super';tEl.hidden=true;tEl.setAttribute('aria-label','Super-Fähigkeit auslösen');
  (function(){
    const box=G.$('touch');if(!box)return;box.appendChild(tEl);
    tEl.addEventListener('pointerdown',e=>{e.preventDefault();fire();});
    tEl.addEventListener('contextmenu',e=>e.preventDefault());
  })();
  document.addEventListener('keydown',e=>{
    if(e.code!=='KeyX'||e.repeat||G.state!=='play'||(e.target&&e.target.tagName==='INPUT'))return;
    fire();
  });
  function sync(){
    const d=peek(),c=KINDS[d.id],pc=c?Math.floor(Math.min(CFG.max,d.ch)/CFG.max*100):0,full=!!c&&d.ch>=CFG.max,sh=shade>0;
    const sig=(d.id||'')+':'+pc+':'+(full?1:0)+':'+(sh?1:0)+':'+(G.touch?1:0);
    if(sig===lastSig)return;lastSig=sig;
    barEl.hidden=!c;tEl.hidden=!c;shadeEl.classList.toggle('on',sh);
    if(!c)return;
    barEl.classList.toggle('full',full);tEl.classList.toggle('full',full);
    barEl.firstElementChild.textContent=full?c.sup+': Taste X':'Super '+pc+' %';
    const f=barEl.querySelector('i');f.style.width=pc+'%';f.style.background=c.acc;
  }

  /* ================= Shop-Tab „Held“ ================= */
  const icon=c=>G.sprite('cls_'+c.id,c.icon,c.pal);
  function choose(id){
    const d=D(),c=KINDS[id];if(!c||d.id===id)return false;
    if(d.id){
      if(!G.inLager(P.x,P.z)){G.toast('Den Helden wechselst du nur im Lager.');G.SND.no();return false;}
      if(!G.pay(price()))return false;
      d.ch=0;
    }else G.SND.buy();
    stopAll();d.id=id;
    G.toast('Du bist jetzt '+c.art+' '+c.name+': '+c.adv+'. Deine Super heißt '+c.sup+'.');
    lastSig='';sync();G.save();
    return true;
  }
  G.shopTab({id:'classes',label:'Held',render(){
    const d=D(),has=!!d.id,p=price(),camp=G.inLager(P.x,P.z);
    let h=G.grp(has?'Dein Held: '+KINDS[d.id].name+'. Wechseln kostet '+G.fmt(p)+' Münzen (500 mal dein Level) und geht nur im Lager. Die Super-Leiste fängt dann bei 0 an.'
      :'Wähle deinen Helden. Die erste Wahl ist gratis.');
    for(const id of IDS){const c=KINDS[id],on=d.id===id;
      h+=G.row(on,G.ic(icon(c)),c.name+' <small class="clK">· '+G.fmt(d['k_'+id]||0)+' Zombies besiegt</small>','<small class="clS">Vorteil: '+c.adv+'</small>Super „'+c.sup+'“: '+c.supT,
        (on?'':G.price(has?p:0))+G.btn(on?'Dein Held':has?'Wechseln':'Wählen','cls:pick:'+id,has?p:0,on||(has&&!camp)));}
    h+=G.grp('So geht die Super');
    h+=G.row(false,'','Aufladen','Jeder eigene Treffer mit Schwert oder Bogen füllt die Leiste ein Stück, jeder Sieg noch mehr, ein Boss am meisten.','');
    h+=G.row(false,'','Auslösen',G.touch?'Ist die Leiste voll, leuchtet der Knopf „Super“. Tipp ihn an.':'Ist die Leiste voll, drück die Taste X.','');
    h+=G.row(false,'','Gut zu wissen','Stirbst du, bleibt die halbe Ladung. Sehr große Bosse bekommen von einer Super nur den halben Schaden.','');
    return h;}});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='cls')return false;
    if(a[1]==='pick')choose(a[2]);
    return true;});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('clHeld','Held','Wähle im Shop einen Helden',()=>!!peek().id,1);
    G.achDef('clSuper','Super!','Benutze '+CFG.ach.used+'-mal eine Super-Fähigkeit',()=>peek().used>=CFG.ach.used,2);
    G.achDef('clVier','Vier Wege','Besiege mit jedem der vier Helden '+CFG.ach.kills+' Zombies',()=>{const d=peek();return IDS.every(id=>(d['k_'+id]||0)>=CFG.ach.kills);},4);
  }

  /* ================= Für Tests und andere Mods ================= */
  G.shared.classes={CFG,KINDS,IDS,
    get id(){return D().id;},get kind(){return cur();},
    get charge(){return D().ch;},set charge(v){D().ch=G.clamp(+v||0,0,CFG.max);sync();},
    get bonus(){return bonus;},get rain(){return rain;},get balls(){return balls;},get whirl(){return whirl;},
    choose,fire,price,aim:aimPoint,data:D,
    set(id){D().id=KINDS[id]?id:'';stopAll();lastSig='';sync();}};
});
