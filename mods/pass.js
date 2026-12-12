/* Abenteuerpass mit Jahreszeiten: 30 Stufen mit Belohnungen, die man nur durch Spielen freischaltet.
   Dazu Tänze (Taste B, Handy-Knopf „Tanz“) und Winter-Schmuck für die Außenansicht.
   Alles ist gratis. Es gibt kein echtes Geld und keine Stufen zu kaufen.
   Regeln stehen in MODS.md. Für Tests und andere Mods: G.shared.pass (ganz unten). */
MVZ.mod('pass',function(G){
  'use strict';
  const {HOOK,P,M}=G;

  /* ================= Saison (alles Vorschläge; weitere Saisons kommen als neue Tabelle dazu) ================= */
  const C=k=>({t:'coins',k}),F=(id,n)=>({t:'food',id,n}),A=(i,n)=>({t:'arrows',i,n}),R=kind=>({t:'scroll',kind,n:1}),
    ST=(w,n)=>({t:'stone',w,n}),AP=n=>({t:'ap',n}),T=id=>({t:'dance',id}),W=(id,ap)=>({t:'wear',id,ap:ap||0});
  const SEASON={id:'winter1',name:'Winter-Saison',
    need:n=>80+20*n,                                           // Punkte für Stufe n
    pts:{kill:1,spawner:15,boss:100,ach:25,quest:30,arena:50}, // Pass-Punkte je Quelle
    bosses:['Z','B1','KV'],                                    // Zombie-Typen, die als Boss zählen (der Drache zählt über seinen Zähler)
    coins:(k,lv)=>k*(40+20*lv),                                // Münzen-Belohnung: Faktor mal (40 + 20 mal Level)
    swap:2,                                                    // fehlt ein Mod (Schriftrollen, Schmiede): Münzen mit diesem Faktor
    rewards:[
      C(1),T('jubel'),F('brot',3),W('schal'),A(0,20),T('hampel'),C(2),R('xp'),W('bommel'),AP(2),
      T('flocke'),ST('w',1),F('steak',3),W('ohren'),C(3),T('gruss'),A(1,20),R('gold'),W('geweih'),AP(3),
      ST('a',1),T('sieger'),F('apfel',1),W('umhang'),C(4),R('loot'),T('pinguin'),ST('wa',1),C(5),W('krone',5)]};
  const LV=SEASON.rewards.length,CUM=[0];
  for(let n=1;n<=LV;n++)CUM[n]=CUM[n-1]+SEASON.need(n);
  const ACH={danced:10,half:15};
  const ARROW_NAMES=['Holzpfeile','Eisenpfeile','Diamantpfeile'],ARROW_MAX=999;

  /* ================= Tänze: pose(o,t,e,k) füllt o. t Sekunden, e weiches Ein- und Ausblenden, k 0 bis 1 ================= */
  const PI=Math.PI,sin=Math.sin,cos=Math.cos,abs=Math.abs;
  const beat=(n,gap,fn)=>Array.from({length:n},(_,i)=>[i*gap].concat(fn(i)));
  const FIRST='winken';
  const DANCES={
    winken:{name:'Winken',txt:'Ein freundlicher Gruß mit der Hand.',dur:2.4,wave:'triangle',
      tune:[[0,659,.1],[.15,784,.1],[.3,659,.1],[.45,784,.1],[.9,880,.12],[1.05,784,.1],[1.2,880,.12],[1.5,988,.3]],
      pose(o,t,e){o.ra=e*(-2.7+sin(t*12)*.42);o.la=e*.15;o.spin=e*sin(t*6)*.28;o.dy=e*abs(sin(t*6))*.04;}},
    jubel:{name:'Jubelsprung',txt:'Drei hohe Sprünge mit den Armen in der Luft.',dur:2.6,wave:'square',
      tune:[[0,392,.3,400],[.8,440,.3,450],[1.6,494,.3,560],[2.4,1175,.15]],
      pose(o,t,e){const p=t<2.4?(t/.8)%1:0,h=4*p*(1-p);o.dy=.7*h;o.la=o.ra=e*(-.5-2.5*h);o.ll=-.5*h;o.rl=.5*h;}},
    hampel:{name:'Hampelmann',txt:'Arme hoch, Beine auseinander und hüpfen.',dur:3,wave:'square',
      tune:beat(8,.375,i=>[i%2?494:330,.09]),
      pose(o,t,e){const b=t*PI*8/3,op=(1-cos(b))/2;o.la=o.ra=-2.9*op*e;o.ll=-.55*op*e;o.rl=.55*op*e;o.dy=.2*abs(sin(b))*e;}},
    flocke:{name:'Schneeflocken-Dreher',txt:'Zwei Drehungen im Schnee-Gestöber.',dur:3.2,wave:'sine',snow:[.9,.96,1],
      tune:[[0,1319,.09],[.2,1175,.09],[.4,988,.09],[.6,880,.09],[.9,988,.09],[1.1,1175,.09],[1.3,1319,.09],[1.5,1568,.12],[1.9,1319,.09],[2.1,1175,.09],[2.3,1319,.09],[2.5,1760,.12],[2.85,2093,.3]],
      pose(o,t,e,k){const s=k*k*(3-2*k),w=sin(t*6);o.spin=4*PI*s;o.la=e*(-1.5+.55*w);o.ra=e*(-1.5-.55*w);o.dy=e*(.12+.06*sin(t*10));o.ll=e*.25*sin(t*8);o.rl=-o.ll;}},
    gruss:{name:'Ritter-Gruß',txt:'Ein Ausfallschritt und der Arm zeigt nach vorn. Zweimal.',dur:2.8,wave:'square',
      tune:[[0,392,.14],[.2,392,.09],[.35,523,.4],[1.4,440,.14],[1.6,440,.09],[1.75,587,.45]],
      pose(o,t){const q=sin(PI*((t/1.4)%1)),d=t<2.8?Math.min(1,q*q*1.6):0;o.ll=-.65*d;o.rl=.65*d;o.dy=-.75*(1-cos(.65*d));o.ra=-2.05*d;o.la=.6*d;o.spin=-.35*d;}},
    sieger:{name:'Siegerpose',txt:'Ein Hüpfer, dann geht die Faust nach oben.',dur:3,wave:'square',snow:[1,.85,.3],
      tune:[[0,440,.1],[.15,554,.1],[.3,659,.1],[.45,880,.3],[1,740,.12],[1.2,880,.12],[1.4,988,.12],[1.6,1109,.5]],
      pose(o,t,e){const p=t/.5,h=t<.5?4*p*(1-p):0,pump=t>.7&&t<2.6?Math.max(0,sin((t-.7)*9.9)):0;
        o.dy=.45*h;o.ra=e*(-3+.45*pump);o.la=e*.3;o.ll=-.22*e;o.rl=.22*e;o.spin=e*.4*sin(t*2.1);}},
    pinguin:{name:'Pinguin-Watschel',txt:'Watscheln wie ein Pinguin auf dem Eis.',dur:3.2,wave:'triangle',
      tune:beat(8,.4,i=>[i%2?294:220,.16,i%2?-60:60]),
      pose(o,t,e,k){const w=sin(t*8);o.spin=e*(.3*w+.7*sin(2*PI*k));o.la=e*(-.35+.3*sin(t*16));o.ra=e*(-.35+.3*sin(t*16));o.ll=e*.3*w;o.rl=-e*.3*w;o.dy=e*.07*abs(cos(t*8));}}};
  const DIDS=Object.keys(DANCES);

  /* ================= Schmuck ================= */
  const WEAR={
    schal:{name:'Schal',slot:'schal',txt:'Rot mit weißen Streifen.'},
    bommel:{name:'Bommelmütze',slot:'head',txt:'Blau mit einer dicken weißen Bommel.'},
    ohren:{name:'Ohrenschützer',slot:'head',txt:'Grün und kuschelig.'},
    geweih:{name:'Rentier-Geweih',slot:'head',txt:'Ein Haarreif mit Geweih und Ohren.'},
    umhang:{name:'Eiskristall-Umhang',slot:'cape',txt:'Ein Kragen aus Eis mit einem schmalen Umhang.'},
    krone:{name:'Goldene Winterkrone',slot:'head',txt:'Die Hauptbelohnung der Winter-Saison.'}};
  const WIDS=Object.keys(WEAR);
  const stageOf=(t,id)=>SEASON.rewards.findIndex(r=>r.t===t&&r.id===id)+1;

  /* ================= Daten ================= */
  const isO=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
  const DEF=()=>({v:1,season:SEASON.id,pts:0,got:{},dances:{},sel:FIRST,own:{},wear:{head:'',schal:0,cape:0},danced:0,base:null});
  const okSet=new WeakSet();
  function counts(){
    const S=G.S,m=S.mods||{},pg=m.progress;let ach=0,qn=0;
    if(S.ach)for(const k in S.ach)if(S.ach[k])ach++;
    if(pg&&Array.isArray(pg.quests))for(const q of pg.quests)if(q&&q.got)qn++;
    return{sp:S.spawnersKilled|0,ach,dr:(m.dragon&&m.dragon.kills)|0,ar:(m.arena&&m.arena.wins)|0,qd:pg&&typeof pg.day==='string'?pg.day:'',qn};
  }
  function fix(d){
    d.v=1;
    if(!isO(d.got))d.got={};if(!isO(d.dances))d.dances={};if(!isO(d.own))d.own={};if(!isO(d.wear))d.wear={head:'',schal:0,cape:0};
    d.pts=Math.max(0,Math.round(+d.pts||0));d.danced=Math.max(0,d.danced|0);
    if(d.season!==SEASON.id){d.season=SEASON.id;d.pts=0;d.got={};}       // neue Saison: Stufen von vorn, Tänze und Schmuck bleiben
    d.pts=Math.min(d.pts,CUM[LV]);
    d.dances[FIRST]=1;if(!DANCES[d.sel]||!d.dances[d.sel])d.sel=FIRST;
    const w=d.wear;
    if(!WEAR[w.head]||WEAR[w.head].slot!=='head'||!d.own[w.head])w.head='';
    w.schal=w.schal&&d.own.schal?1:0;w.cape=w.cape&&d.own.umhang?1:0;
    if(!isO(d.base))d.base=counts();                                     // gezählt wird erst ab jetzt
  }
  function D(){
    const m=G.S.mods;let d=m&&m.pass;
    if(!d||!okSet.has(d)){d=G.data('pass',DEF());fix(d);okSet.add(d);}
    return d;
  }
  const PEEK=DEF();
  const peek=()=>{const d=G.S&&G.S.mods&&G.S.mods.pass;return d&&okSet.has(d)?d:PEEK;};
  const levelOf=pts=>{let n=0;while(n<LV&&pts>=CUM[n+1])n++;return n;};
  const level=()=>levelOf(D().pts);
  const coinsFor=k=>Math.round(SEASON.coins(k,G.S.level));

  /* ================= Punkte ================= */
  function addPoints(n){
    n=Math.round(+n||0);if(!(n>0))return 0;
    const d=D(),before=levelOf(d.pts);
    d.pts=Math.min(CUM[LV],d.pts+n);
    const now=levelOf(d.pts);
    if(now>before){
      if(now>=LV)G.banner('Saison geschafft!');
      G.toast('Pass-Stufe '+now+' erreicht! Deine Belohnung wartet im Inventar unter „Pass“.');
      G.beep(587,.1,'square',.05);setTimeout(()=>G.beep(880,.2,'square',.05),120);
    }
    return n;
  }
  let pollT=0;
  function poll(){
    const d=D(),b=d.base,c=counts(),PT=SEASON.pts;let add=0;
    if(c.sp>b.sp)add+=(c.sp-b.sp)*PT.spawner;
    if(c.ach>b.ach)add+=(c.ach-b.ach)*PT.ach;
    if(c.dr>b.dr)add+=(c.dr-b.dr)*PT.boss;
    if(c.ar>b.ar)add+=(c.ar-b.ar)*PT.arena;
    if(c.qd!==b.qd){b.qd=c.qd;b.qn=0;}                                    // neuer Tag, neue Aufgaben
    if(c.qn>b.qn)add+=(c.qn-b.qn)*PT.quest;
    b.sp=c.sp;b.ach=c.ach;b.dr=c.dr;b.ar=c.ar;b.qn=c.qn;
    if(add)addPoints(add);
    return add;
  }
  HOOK.kill.push((z,reward)=>{
    if(!reward||!z||!z.t)return;
    addPoints(SEASON.bosses.indexOf(z.t.k)>=0?SEASON.pts.boss:SEASON.pts.kill);
  });

  /* ================= Belohnungen ================= */
  const spr=(k,rows,pal)=>G.ic(G.sprite('pass_'+k,rows,pal));
  const ICON={
    coins:()=>spr('coin',['..dddd..','.dggggd.','dgglgggd','dglggggd','dggggggd','dggggggd','.dggggd.','..dddd..'],{d:'#a87a00',g:'#f4c430',l:'#fff1a8'}),
    arrows:i=>spr('arrow'+i,['.....sss','......ss','.....b.s','....b...','...b....','f.b.....','ffb.....','.ff.....'],{s:['#c9a36a','#d5dadd','#6fe6ee'][i]||'#d5dadd',b:'#8a5a2b',f:'#f2f2ee'}),
    ap:()=>spr('ap',['...cc...','...cc...','cccccccc','.cccccc.','..cccc..','.cccccc.','.cc..cc.','cc....cc'],{c:'#7bd3ff'}),
    dance:()=>spr('dance',['w..ww..w','w..ww..w','.wwwwww.','...ww...','...ww...','..wwww..','.ww..ww.','ww....ww'],{w:'#ffe08a'}),
    scroll:c=>spr('scroll'+c,['.pppppp.','pccccccp','.pppppp.','.pccccp.','.pppppp.','.pccccp.','pppppppp','.pppppp.'],{p:'#e8dcc0',c}),
    stone:c=>spr('stone'+c,['...cc...','..clcc..','.cllccc.','ccllcccc','cccccccc','.cccccc.','..cccc..','...cc...'],{c,l:'#ffffff'}),
    schal:()=>spr('schal',['........','.rrrrrr.','rrrrrrrr','.rrrrrr.','....rr..','....ww..','....rr..','....ww..'],{r:'#d8392f',w:'#f6f6f2'}),
    bommel:()=>spr('bommel',['...ww...','...ww...','..bbbb..','.bbbbbb.','.bwbwbw.','.bbbbbb.','wwwwwwww','wwwwwwww'],{b:'#2f6fd0',w:'#f6f6f2'}),
    ohren:()=>spr('ohren',['..kkkk..','.k....k.','k......k','k......k','gg....gg','gg....gg','gg....gg','........'],{k:'#3a3f46',g:'#4fbf5a'}),
    geweih:()=>spr('geweih',['n.n..n.n','n.n..n.n','nnn..nnn','.n....n.','.n....n.','.dddddd.','..dddd..','........'],{n:'#c79a5a',d:'#7a5230'}),
    umhang:()=>spr('umhang',['.iiiiii.','iiiiiiii','.iiwiii.','.iwwwii.','.iiwiii.','.iiiiii.','.iiiiii.','.wwwwww.'],{i:'#8fd6f7',w:'#ffffff'}),
    krone:()=>spr('krone',['........','g..gg..g','g..gg..g','gg.gg.gg','gggggggg','gigiigig','gggggggg','........'],{g:'#f4c430',i:'#8fd6f7'})};
  const STONE={w:['wstein','Waffenstein','#ff7a3c'],a:['rstein','Rüstungsstein','#4fc3f7']};
  const apTxt=n=>n+(n===1?' Erfolgspunkt':' Erfolgspunkte');
  /* Fehlt der Mod für Schriftrollen oder Steine, gibt es Münzen */
  const real=r=>(r.t==='scroll'&&!G.shared.scrolls)||(r.t==='stone'&&!G.shared.forge)?C(SEASON.swap):r;
  function info(r0){
    const r=real(r0);let txt='',ic='';
    if(r.t==='coins'){txt=G.fmt(coinsFor(r.k))+' Münzen';ic=ICON.coins();}
    else if(r.t==='food'){const f=G.FOODS&&G.FOODS[r.id];txt=r.n+' × '+(f?f.name:r.id);ic=G.foodIcon?G.ic(G.foodIcon(r.id)):G.swt('#c9873a');}
    else if(r.t==='arrows'){txt=r.n+' '+ARROW_NAMES[r.i];ic=ICON.arrows(r.i);}
    else if(r.t==='scroll'){const k=(G.shared.scrolls.KINDS||[]).find(x=>x.id===r.kind)||{name:'Schriftrolle',col:'#7bd3ff'};txt=r.n+' × '+k.name;ic=ICON.scroll(k.col);}
    else if(r.t==='stone'){const l=r.w==='wa'?['w','a']:[r.w];txt=l.map(w=>r.n+' × '+STONE[w][1]).join(' und ');ic=ICON.stone(STONE[l[0]][2]);}
    else if(r.t==='ap'){txt=apTxt(r.n);ic=ICON.ap();}
    else if(r.t==='dance'){txt='Tanz „'+DANCES[r.id].name+'“';ic=ICON.dance();}
    else if(r.t==='wear'){txt='Schmuck: '+WEAR[r.id].name;ic=ICON[r.id]();}
    if(r.ap)txt+=' und '+apTxt(r.ap);
    return{txt,ic};
  }
  const wait=t=>{G.toast(t+' Die Belohnung wartet auf dich.');G.SND.no();return false;};
  function give(r0){
    const S=G.S,d=D(),r=real(r0);
    if(r.t==='coins'){
      const n=coinsFor(r.k);
      if(n>G.bagCap()+1e-6)return wait('Diese Belohnung ist größer als deine Tasche. Kauf im Shop eine größere Tasche.');
      if(S.coins+n>G.bagCap()+1e-6)return wait('Deine Tasche ist zu voll. Gib erst Münzen aus oder kauf im Shop eine größere Tasche.');
      G.addCoins(n);
    }else if(r.t==='food'){
      const f=G.FOODS[r.id],slots=G.slotCount();let slot=S.hot.indexOf(r.id)>=0;
      if(!slot)for(let i=1;i<slots;i++)if(!S.hot[i]){slot=true;break;}
      if(!f||!slot)return wait('In deiner Leiste ist kein Platz für das Essen.');
      if((S.food[r.id]||0)+r.n>f.max)return wait('Du trägst schon zu viel davon.');
      if(G.giveFood(r.id,r.n,true)<r.n)return wait('In deiner Leiste ist kein Platz für das Essen.');
    }else if(r.t==='arrows'){
      if(S.arrows[r.i]+r.n>ARROW_MAX)return wait('Mehr als '+ARROW_MAX+' Pfeile einer Sorte kannst du nicht tragen.');
      S.arrows[r.i]+=r.n;if(G.resetSig)G.resetSig();
    }else if(r.t==='scroll')G.shared.scrolls.add(r.kind,1,r.n);
    else if(r.t==='stone'){if(r.w!=='a')G.mat('wstein',r.n);if(r.w!=='w')G.mat('rstein',r.n);}
    else if(r.t==='ap')S.ap=(S.ap||0)+r.n;
    else if(r.t==='dance'){d.dances[r.id]=1;d.sel=r.id;}                  // neuer Tanz ist gleich ausgewählt
    else if(r.t==='wear'){d.own[r.id]=1;wear(r.id,true,true);}            // neuer Schmuck ist gleich angelegt
    else return false;
    if(r.ap)S.ap=(S.ap||0)+r.ap;
    return true;
  }
  function claim(n){
    n=n|0;const d=D(),r=SEASON.rewards[n-1];
    if(!r||d.got[n]||levelOf(d.pts)<n)return false;
    const txt=info(r).txt;
    if(!give(r))return false;
    d.got[n]=1;G.SND.buy();
    const more=r.ap?' und '+apTxt(r.ap):'';
    G.toast(r.t==='dance'?'Neuer Tanz: '+DANCES[r.id].name+more+'. '+(G.touch?'Tipp auf den Knopf „Tanz“.':'Tanzen geht mit der Taste B.')
      :r.t==='wear'?'Neuer Schmuck: '+WEAR[r.id].name+more+'. Schau dich mit '+(G.touch?'dem Knopf „Sicht“':'der Taste V')+' von außen an.'
      :'Stufe '+n+': '+txt+'.');
    G.save();
    return true;
  }
  const open=()=>{const d=D(),lv=levelOf(d.pts);let n=0;for(let i=1;i<=lv;i++)if(!d.got[i])n++;return n;};

  /* ================= Tänze auswählen, Schmuck tragen ================= */
  function select(id){const d=D();if(!DANCES[id]||!d.dances[id])return false;d.sel=id;return true;}
  function wear(id,on,quiet){
    const d=D(),w=WEAR[id];if(!w||!d.own[id])return false;
    if(w.slot==='head')d.wear.head=on?id:d.wear.head===id?'':d.wear.head;
    else d.wear[w.slot]=on?1:0;
    if(!quiet&&on&&w.slot==='head'&&G.S.xmas)G.toast('Solange die Weihnachts-Skins an sind, siehst du die Weihnachtsmütze.');
    return true;
  }
  const worn=id=>{const d=peek(),w=WEAR[id];return !!w&&!!d.own[id]&&(w.slot==='head'?d.wear.head===id:!!d.wear[w.slot]);};

  /* ================= Tanzen ================= */
  let cur=null,snowT=0;
  const PO={la:0,ra:0,ll:0,rl:0,dy:0,spin:0};
  const riding=()=>!!(G.shared.mount&&G.shared.mount.riding);
  const wet=()=>!!P.inWater||(G.tileAt(P.x,P.z)==='W'&&G.groundAt(P.x,P.z)<0&&P.y<.3);
  function setPose(c){
    const def=c.def,t=Math.min(c.t,def.dur),e0=Math.max(0,Math.min(1,t/.3,(def.dur-t)/.3)),e=e0*e0*(3-2*e0);
    PO.la=PO.ra=PO.ll=PO.rl=PO.dy=PO.spin=0;
    def.pose(PO,t,e,t/def.dur);
    P.pose=PO;
  }
  function stop(done){
    const c=cur;if(!c)return false;
    cur=null;
    if(P.pose===PO)P.pose=null;
    if(c.cam!==2&&G.camMode===2)MVZ.setCam(c.cam);                         // vorige Ansicht zurück (außer man hat selbst umgeschaltet)
    if(done)D().danced++;
    tEl.classList.remove('on');
    return true;
  }
  function dance(id){
    if(G.state!=='play'||!(G.S.hp>0))return false;
    const d=D();id=id||d.sel;const def=DANCES[id];
    if(!def||!d.dances[id])return false;
    if(cur)stop(false);
    if(P.sit){G.toast('Im Sitzen kannst du nicht tanzen. Steh erst auf.');return false;}
    if(riding()){G.toast('Beim Reiten kannst du nicht tanzen. Steig erst ab.');return false;}
    if(wet()){G.toast('Im Wasser kannst du nicht tanzen.');return false;}
    if(!P.ground||P.laugh>0||P.root>0||P.dash>0)return false;
    cur={id,def,t:0,ni:0,cam:G.camMode,hp:G.S.hp,x:P.x,z:P.z};
    MVZ.setCam(2);
    setPose(cur);snowT=0;
    tEl.classList.add('on');
    return true;
  }
  const toggle=()=>cur?!stop(false):dance();
  function step(dt){
    const c=cur,S=G.S,k=G.keys||{},j=MVZ.joy||{x:0,y:0};
    if(S.hp<c.hp-.01||!(S.hp>0)                                            // Schaden
      ||P.moving||k.KeyW||k.KeyA||k.KeyS||k.KeyD||abs(j.x)+abs(j.y)>.15||Math.hypot(P.x-c.x,P.z-c.z)>.3   // Bewegen
      ||P.swing>0||P.draw>0                                                // Schlagen, Bogen spannen
      ||P.sit||!P.ground||P.dash>0||P.laugh>0||wet()||riding()){stop(false);return;}
    c.hp=S.hp;c.t+=dt;
    const def=c.def;
    if(c.t>=def.dur){stop(true);return;}
    while(c.ni<def.tune.length&&def.tune[c.ni][0]<=c.t){const n=def.tune[c.ni++];G.beep(n[1],n[2],def.wave,.045,n[3]||0);}
    if(def.snow){snowT-=dt;if(snowT<=0){snowT=.09;const a=Math.random()*6.283;
      G.parts.push({x:P.x+cos(a)*.7,y:P.y+2.3+Math.random()*.4,z:P.z+sin(a)*.7,vx:cos(a)*.5,vy:-.6,vz:sin(a)*.5,life:.7,c:def.snow,s:.07});}}
    setPose(c);
  }
  HOOK.attack.push(()=>{if(cur)stop(false);});
  HOOK.incoming.push(d=>{if(cur&&d>0)stop(false);});
  HOOK.death.push(()=>{stop(false);});
  HOOK.world.push(()=>{stop(false);});
  if(HOOK.respawn)HOOK.respawn.push(()=>{stop(false);});
  HOOK.start.push(()=>{stop(false);D();pollT=0;});
  HOOK.update.push(dt=>{
    pollT-=dt;if(pollT<=0){pollT=.5;poll();}
    if(cur)step(dt);
  });

  /* ================= Schmuck zeichnen (nur in der Außenansicht) ================= */
  const RED=[.85,.22,.18],WHITE=[.97,.97,.95],BLUE=[.18,.43,.82],LBLUE=[.6,.8,1],DARK=[.2,.22,.26],GREEN=[.3,.75,.36],LGREEN=[.62,.93,.62],
    HORN=[.78,.6,.36],BROWN=[.48,.32,.19],ICE=[.56,.84,.97],DEEP=[.26,.56,.88],GOLD=[.96,.77,.19],GOLD2=[.8,.58,.08];
  HOOK.render.push(dyn=>{
    if(G.state==='menu'||!G.camMode)return;
    const d=peek(),w=d.wear,head=!G.S.xmas&&w.head&&d.own[w.head]?w.head:'',schal=w.schal&&d.own.schal,cape=w.cape&&d.own.umhang;
    if(!head&&!schal&&!cape)return;
    const ps=P.pose||null,base=M.mul(M.tr(P.x,P.y-(P.sit?P.sit.h:0)+(P.eyeUp||0)+(ps&&ps.dy||0),P.z),M.ry(PI-P.yaw+(ps&&ps.spin||0)));
    const b=(x0,y0,z0,x1,y1,z1,c)=>dyn.box(base,x0,y0,z0,x1,y1,z1,c);
    const s2=(x0,y0,z0,x1,y1,z1,c)=>{b(x0,y0,z0,x1,y1,z1,c);b(-x1,y0,z0,-x0,y1,z1,c);};      // links und rechts gleich
    if(cape){
      const fl=.1+(P.moving&&P.ground&&!P.sit?.3+sin(G.time*9)*.07:sin(G.time*1.7)*.03);
      const m=M.mul(base,M.mul(M.tr(0,1.47,-.245),M.rx(fl))),len=P.sit?.5:.74;
      b(-.35,1.45,-.25,.35,1.535,.21,ICE);                                  // Kragen über den Schultern
      s2(.2,1.535,-.2,.33,1.6,.12,WHITE);                                   // Eiszacken auf den Schultern
      s2(.24,1.6,-.1,.3,1.68,.02,LBLUE);
      b(-.06,1.39,.21,.06,1.5,.235,DEEP);b(-.03,1.42,.235,.03,1.47,.25,WHITE);   // Spange vorn
      dyn.box(m,-.17,-len,-.04,.17,0,0,ICE);                                // schmaler Umhang
      dyn.box(m,-.17,-len,-.047,.17,-len+.06,-.04,WHITE);
      dyn.box(m,-.02,-.46,-.048,.02,-.18,-.04,WHITE);dyn.box(m,-.14,-.34,-.048,.14,-.3,-.04,WHITE);         // Eiskristall: Stern mit acht Zacken
      for(const sx of[-1,1])for(const sy of[-1,1]){const x=sx*.075,y=-.32+sy*.075;
        dyn.box(m,x-.025,y-.025,-.048,x+.025,y+.025,-.04,WHITE);dyn.box(m,x+sx*.03,y+sy*.03,-.047,x+sx*.07,y+sy*.07,-.04,DEEP);}
      dyn.box(m,-.035,-.355,-.05,.035,-.285,-.04,DEEP);
    }
    if(schal){
      b(-.335,1.42,-.3,.335,1.57,.295,RED);                                 // um den Hals
      b(-.34,1.47,-.305,.34,1.5,.3,WHITE);
      b(.07,1.02,.16,.25,1.44,.22,RED);                                     // Ende hängt vorn herunter
      b(.065,1.2,.158,.255,1.26,.225,WHITE);b(.065,1.08,.158,.255,1.14,.225,WHITE);
      b(.07,.98,.17,.11,1.02,.21,WHITE);b(.14,.98,.17,.18,1.02,.21,WHITE);b(.21,.98,.17,.25,1.02,.21,WHITE);   // Fransen
    }
    if(head==='bommel'){
      b(-.31,2,-.31,.31,2.12,.31,WHITE);b(-.285,2.12,-.285,.285,2.3,.285,BLUE);b(-.29,2.17,-.29,.29,2.22,.29,LBLUE);
      b(-.19,2.3,-.19,.19,2.4,.19,BLUE);b(-.11,2.4,-.11,.11,2.6,.11,WHITE);
    }else if(head==='ohren'){
      b(-.3,2.05,-.05,.3,2.115,.05,DARK);s2(.275,1.86,-.045,.325,2.115,.045,DARK);
      s2(.265,1.6,-.14,.375,1.9,.14,GREEN);s2(.375,1.66,-.08,.39,1.84,.08,LGREEN);
    }else if(head==='geweih'){
      b(-.29,2.05,-.05,.29,2.105,.05,BROWN);
      s2(.13,2.1,-.035,.2,2.5,.035,HORN);s2(.2,2.28,-.035,.37,2.345,.035,HORN);s2(.31,2.345,-.035,.37,2.5,.035,HORN);
      s2(.03,2.36,-.035,.13,2.42,.035,HORN);s2(.03,2.42,-.035,.09,2.52,.035,HORN);
      s2(.27,1.96,-.07,.38,2.07,.07,BROWN);
    }else if(head==='krone'){
      b(-.31,2.03,-.31,.31,2.14,.31,GOLD);b(-.315,2.03,-.315,.315,2.055,.315,GOLD2);
      s2(.21,2.14,.21,.31,2.27,.31,GOLD);s2(.21,2.14,-.31,.31,2.27,-.21,GOLD);                 // vier Ecken
      b(-.07,2.14,.23,.07,2.34,.31,GOLD);b(-.07,2.14,-.31,.07,2.3,-.23,GOLD);s2(.23,2.14,-.07,.31,2.3,.07,GOLD);
      b(-.045,2.07,.31,.045,2.12,.325,ICE);b(-.045,2.07,-.325,.045,2.12,-.31,ICE);s2(.31,2.07,-.045,.325,2.12,.045,ICE);   // Eis-Steine
      b(-.04,2.34,.25,.04,2.39,.29,WHITE);
    }
  });

  /* ================= Taste B und Handy-Knopf „Tanz“ ================= */
  G.css('.psbar{display:block;height:12px;background:#0c100d;border:2px solid var(--line);margin:3px 0 2px;max-width:420px}.psbar i{display:block;height:100%;background:#7bd3ff}.psbar.done i{background:var(--gold)}'+
    '.row.psLock{opacity:.6}.row.psReady{border-left-color:#5fb03c}'+
    '#touch #tDance{right:24px;bottom:190px;width:46px;height:46px;font-size:10px}');
  const tEl=document.createElement('button');
  tEl.id='tDance';tEl.type='button';tEl.textContent='Tanz';tEl.setAttribute('aria-label','Tanzen');
  (function(){
    const box=G.$('touch');if(!box)return;box.appendChild(tEl);
    tEl.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();toggle();});
    tEl.addEventListener('contextmenu',e=>e.preventDefault());
  })();
  document.addEventListener('keydown',e=>{
    if(e.code!=='KeyB'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||G.state!=='play'||(e.target&&e.target.tagName==='INPUT'))return;
    toggle();
  });

  /* ================= Inventar-Tab „Pass“ ================= */
  const cls=(h,c)=>c?h.replace('class="row','class="row '+c):h;
  G.invTab({id:'pass',label:'Pass',render(){
    const d=D(),lv=levelOf(d.pts),done=lv>=LV,nOpen=open(),PT=SEASON.pts;
    const have=done?1:d.pts-CUM[lv],need=done?1:SEASON.need(lv+1);
    let h=G.grp(SEASON.name+' · Stufe '+lv+' von '+LV+(nOpen?' · '+nOpen+(nOpen===1?' Belohnung wartet':' Belohnungen warten'):''));
    h+=G.row(done,ICON.krone(),done?'Saison geschafft!':'Noch '+G.fmt(need-have)+(need-have===1?' Punkt':' Punkte')+' bis Stufe '+(lv+1),
      '<span class="psbar'+(done?' done':'')+'"><i style="width:'+(have/need*100).toFixed(1)+'%"></i></span>'+(done?'Du hast alle '+LV+' Stufen erreicht.':G.fmt(have)+' von '+G.fmt(need)+' Pass-Punkten'),'');
    h+=G.grp('Belohnungen · Pass-Punkte gibt es fürs Spielen, alles ist gratis');
    SEASON.rewards.forEach((r,i)=>{const n=i+1,got=!!d.got[n],ready=!got&&lv>=n,q=info(r);
      h+=cls(G.row(got,q.ic,'Stufe '+n+': '+q.txt,got?'':ready?'Bereit zum Abholen':'Ab '+G.fmt(CUM[n])+' Pass-Punkten (du hast '+G.fmt(d.pts)+')',
        G.btn(got?'Abgeholt':ready?'Abholen':'Gesperrt','pass:claim:'+n,0,got||!ready)),got?'':ready?'psReady':'psLock');});
    h+=G.grp('Tänze · '+(G.touch?'Knopf „Tanz“':'Taste B')+' spielt den ausgewählten Tanz');
    DIDS.forEach(id=>{const dn=DANCES[id],has=!!d.dances[id],on=d.sel===id;
      h+=cls(G.row(on,has?ICON.dance():G.swt('#2c3b31'),dn.name,has?dn.txt:'Gibt es auf Stufe '+stageOf('dance',id),
        has?G.act(on?'Ausgewählt':'Auswählen','pass:sel:'+id,on):''),has?'':'psLock');});
    h+=G.grp('Schmuck · siehst du in der Außenansicht ('+(G.touch?'Knopf „Sicht“':'Taste V')+')');
    WIDS.forEach(id=>{const w=WEAR[id],has=!!d.own[id],on=has&&worn(id);
      h+=cls(G.row(on,has?ICON[id]():G.swt('#2c3b31'),w.name,has?w.txt+(on&&w.slot==='head'&&G.S.xmas?' Die Weihnachtsmütze verdeckt ihn gerade.':''):'Gibt es auf Stufe '+stageOf('wear',id),
        has?G.act(on?'Ablegen':'Anlegen','pass:wear:'+id,false):''),has?'':'psLock');});
    h+=G.grp('So bekommst du Pass-Punkte');
    h+=G.row(false,ICON.ap(),'Einfach spielen','Zombie '+PT.kill+' · Spawner '+PT.spawner+' · Boss '+PT.boss+' · neuer Erfolg '+PT.ach
      +(G.shared.progress?' · Tagesaufgabe '+PT.quest:'')+(G.shared.arena?' · Sieg in der Arena '+PT.arena:'')+'. Kaufen kann man nichts.','');
    return h;}});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='pass')return false;
    if(a[1]==='claim')claim(+a[2]);
    else if(a[1]==='sel'){if(select(a[2]))G.SND.buy();}
    else if(a[1]==='wear'){if(wear(a[2],!worn(a[2])))G.SND.buy();}
    return true;});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('psTanz','Tänzer','Tanze '+ACH.danced+'-mal einen Tanz zu Ende',()=>peek().danced>=ACH.danced,1);
    G.achDef('psHalb','Halbzeit','Erreiche Stufe '+ACH.half+' im Abenteuerpass',()=>levelOf(peek().pts)>=ACH.half,2);
    G.achDef('psSieg','Saison-Sieger','Erreiche Stufe '+LV+' im Abenteuerpass',()=>levelOf(peek().pts)>=LV,5);
  }

  /* ================= Für Tests und andere Mods ================= */
  G.shared.pass={SEASON,DANCES,WEAR,CUM,ACH,LEVELS:LV,
    get level(){return level();},get points(){return D().pts;},set points(v){D().pts=Math.max(0,Math.min(CUM[LV],Math.round(+v||0)));},
    get open(){return open();},get done(){return level()>=LV;},
    addPoints,poll,claim,info:n=>info(SEASON.rewards[n-1]),coins:coinsFor,
    dance,stop:()=>stop(false),toggle,get dancing(){return cur?cur.id:'';},get time(){return cur?cur.t:0;},
    get selected(){return D().sel;},select,
    get unlocked(){const d=D();return{dances:DIDS.filter(id=>d.dances[id]),wear:WIDS.filter(id=>d.own[id])};},
    unlock(id){const d=D();if(DANCES[id])d.dances[id]=1;else if(WEAR[id])d.own[id]=1;else return false;return true;},
    wear,worn,get wearing(){const w=D().wear;return{head:w.head,schal:!!w.schal,cape:!!w.cape};},
    data:D};
});
