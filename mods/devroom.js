/* Geheimer Entwickler-Raum (Idee des Erfinders): Die „Halle des Erfinders“, eine große, versteckte Ruhmeshalle für den Erfinder des Spiels.
   So findet man sie: Hinter dem Haus im Lager (Nordseite, zwischen Haus und Zaun) sieht ein Ziegel in der Hauswand anders aus.
   Schlägst du dreimal schnell mit dem Schwert dagegen, öffnet sich eine Geheimtür. Sie bleibt danach offen.
   Wer zum ersten Mal hinter das Haus läuft, hört ein leises „Psst“ als Hinweis.
   In der Halle: hohe Säulen mit Gold, Bögen, Buntglasfenster mit farbigem Licht, neun Banner für die neun Welten, Kronleuchter,
   Feuerschalen, ein roter Teppich und am Ende eine große goldene Statue des Erfinders auf einem Stufensockel im Lichtstrahl.
   Davor zwei Tafeln: die Ehrentafel („Erfunden von …“) und die Ruhmeshalle der Ideen. Dazu Danke-Brief, Mitspieler-Schild für Papa
   und ein Pult mit Feder, an dem man den Namen ändern kann (gespeichert in G.data('devroom').name).
   Beim Betreten: Lichtblitz, Goldregen, Fanfare und das Banner „Halle des Erfinders“ (beim ersten Mal groß).
   Die Halle ist eine eigene, versteckte Welt (noReset, ohne Zombies). Alle Zahlen, Namen und Texte sind Vorschläge.
   Für Tests: G.shared.devroom (ganz unten). */
const INVENTOR='TEEJAY KEMPA';        // Name des Erfinders auf Sockel, Ehrentafel und Statue. Leer lassen für „dem Erfinder“.
MVZ.mod('devroom',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,clamp=G.clamp;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte (Vorschläge) ================= */
  const KNOCKS=3,KNOCK_GAP=5;           // dreimal klopfen, höchstens 5 Sekunden Pause dazwischen
  const BRICK={x:8,y0:1.05,y1:1.45,z:55};   // der besondere Ziegel in der Nordwand des Hauses (außen)
  const DOOR={x0:7.4,x1:8.6,h:2.1,z:55,ix:8,iz:54.1};   // Geheimtür und ihr Benutzen-Punkt
  const OUT={x:8,z:53.5,yaw:Math.PI};   // hier steht man nach dem Verlassen des Raums
  const NAME_MAX=20;
  const PAPA='PAPA';                    // Mitspieler-Schild

  /* Ideen des Erfinders (kurze Auswahl aus dem Spielkonzept) */
  const WORLDS=[['Welt 1','Die erste Wiese mit Normalozombies','#58b03c'],['Welt 2','Neidzombies werfen dein Schwert weg','#c9c93a'],['Welt 3','Mannfreds machen dich mit Witzen wehrlos','#3f7fd8'],
    ['Welt 4','Lava und Geisterzombies','#d8582f'],['Welt 5','Ein Labyrinth voller Big Zombies','#8a8f96'],['Welt 6','Drei Zombiebosse auf ihren Inseln','#b3261e'],
    ['Welt 7','Der Frostgipfel','#9fd3f5'],['Welt 8','Der Gruselsumpf','#4f6b3a'],['Welt 9','Schloss Berzom und die Prinzessin','#f4c430']];
  const IDEAS=['Mit einem Bambus als Schwert fängt alles an','Der Zombie-Goblin lässt bei jedem Treffer Gold fallen','Mini-Boss Butterbirne wirft mit Leichen',
    'Riesen-Kevin flieht dreimal in eine andere Welt','Die Brüder des Haupt-Zombies als Mini-Bosse','Ein Zombie-Drache, den nur Pfeile treffen',
    'Ein Haus mit Bett, Getreide und Brot','Angeln mit lauten Zombiefischen','Das Lager verteidigen mit Tower Defense','Eine Überlebens-Arena mit Karten',
    'Verliese mit Rätseln und Wächter','Heldenklassen mit Super-Angriff','Ein Abenteuerpass mit Tänzen','Begleiter und ein Pferd zum Reiten',
    'Der Turm der Prüfungen','Zombie-Fußball mit einem Kürbis','Dieser geheime Raum'];

  /* ================= Die Hallen-Welt (Vorschlag: 28 breit, 36 tief, 12 hoch) ================= */
  const ROOM={x0:36,z0:4,x1:64,z1:40};            // Kacheln 9 bis 15, Reihen 1 bis 9 (eine Kachel = 4 Blöcke)
  const HALL_H=12;                                 // Höhe der Halle in Blöcken (Vorschlag)
  const IN={x0:37.1,z0:5.1,x1:62.9,z1:38.9};       // so weit kann man laufen
  const START={x:50,z:36.8,yaw:0};                 // hier steht man nach dem Betreten (Blick zur Statue)
  const PED={x:50,z:11,s:2.2,h:3.8,foot:4.2};      // Sockel: Mitte, halbe Breite des Kerns, Höhe, halbe Breite der untersten Stufe
  const STEPS=[[4.2,.35],[3.6,.7],[3,1.05]];       // Stufen: halbe Breite, Oberkante
  const STATUE_S=2.4;                              // Größe der Statue (Spielerfigur = 1)
  const DESK={x:39.2,z:30.5};                      // Pult mit Feder (im linken Seitengang)
  const PILLAR_X=[41.5,58.5],PILLAR_Z=[13,20,27,34],PIL=.6;   // Säulen
  const TAB_L={x0:42.6,x1:46.2,z:17.5},TAB_R={x0:53.8,x1:57.4,z:17.5};   // Ehrentafel (links) und Ruhmeshalle der Ideen (rechts)
  const BOWLS=[[45,16],[55,16],[43,24],[57,24],[43,31],[57,31]];          // Feuerschalen (nicht in der Sichtlinie zu den Tafeln)
  const CHAND=[[50,15.5,9.7],[50,27,10.6],[50,34,10.6]];   // Kronleuchter: x, z, Höhe des Rings (hoch genug, dass die Inschrift frei bleibt)
  const WINS=[['W',16.5],['W',23.5],['W',30.5],['E',16.5],['E',23.5],['E',30.5],['N',40.5],['N',59.5],['S',50],['S',41.5],['S',58.5]];   // Buntglasfenster: Wand, Mitte
  const MW=48;                                     // Kartenbreite des Kerns (MAPW)
  const row=(a,b)=>'W'.repeat(a)+'S'.repeat(b-a)+'W'.repeat(MW-b);
  const map=[row(0,0)];for(let i=0;i<9;i++)map.push(row(9,16));for(let i=0;i<3;i++)map.push(row(0,0));for(let i=0;i<7;i++)map.push(row(0,7));
  const idx=G.WORLDS.push({name:'Geheimer Entwickler-Raum',label:'Geheim',mapPrice:0,walls:false,noReset:true,ext:false,devroom:true,spawn:START,
    hint:'Psst! Du hast die Halle des Erfinders gefunden.',map,spawners:[],trees:[],portals:[]})-1;

  /* ================= Daten ================= */
  const DEF={found:false,visits:0,name:'',from:0,hint:0,inside:false};
  let dd=null;
  function D(){const m=G.S.mods;if(!dd||!m||m.devroom!==dd)dd=G.data('devroom',DEF);return dd;}
  const mainW=w=>w!==idx&&(w<6||!!(G.WORLDS[w]&&G.WORLDS[w].main));
  const name=()=>{const n=String(D().name||'').trim();return n||INVENTOR||'';};
  const nameText=()=>name()||'dem Erfinder';
  const inRoom=()=>G.S.world===idx;

  /* ================= Eintritts-Effekt: Lichtblitz, Goldregen, Fanfare ================= */
  const later=[],rain=[];
  let fxT=99;                                       // Sekunden seit dem letzten Betreten (für den Licht-Puls)
  const HZ={C3:130.81,G4:392,C5:523.25,E5:659.25,G5:783.99,A5:880,B5:987.77,C6:1046.5,E6:1318.5};
  /* Eigene kurze Fanfare „Halle des Erfinders“ (Vorschlag): aufsteigend, am Ende ein langer heller Ton mit Glocken.
     Klingt über die Flöte aus mods/music.js (G.shared.music.note), sonst über G.beep. */
  const FANFARE=[['G4',1],['C5',1],['E5',1],['G5',2],['E5',1],['G5',1],['A5',1],['B5',1],['C6',5]],FAN_SHORT=[['G5',1],['E5',1],['G5',1],['C6',4]],FAN_STEP=.13;
  function tone(f,d,voice,vol){
    if(!G.S.sound)return;
    const mu=G.shared.music;
    if(mu&&mu.note&&G.AC){try{mu.note(f,d,voice,vol);return;}catch(e){}}
    G.beep(f,Math.max(.12,d),voice==='bell'?'sine':'triangle',vol);
  }
  function fanfare(big){
    const seq=big?FANFARE:FAN_SHORT;let t=0;
    tone(HZ.C3,.9,'reed',.05);
    for(const[n,l]of seq){const f=HZ[n],d=l*FAN_STEP*.95;later.push([t,()=>tone(f,d,'flute',.07)]);t+=l*FAN_STEP;}
    const end=t-seq[seq.length-1][1]*FAN_STEP;
    later.push([end,()=>{tone(HZ.E5,.8,'bell',.05);tone(HZ.G5,.8,'bell',.04);tone(HZ.C3,1,'reed',.05);}]);
    if(big)later.push([end+.35,()=>tone(HZ.E6,.6,'bell',.035)]);
  }
  function goldRain(n){
    for(let i=0;i<n;i++)rain.push({x:G.rnd(42.5,57.5),y:HALL_H-.3+G.rnd(0,2.5),z:G.rnd(6,38),vy:-G.rnd(2.5,4.5),r:G.rnd(0,6),w:G.rnd(3,7),life:G.rnd(.3,1.3)});
    if(rain.length>220)rain.splice(0,rain.length-220);
  }
  const fl=document.createElement('div');fl.id='dvFlash';document.body.appendChild(fl);
  const tc=document.createElement('div');tc.id='dvTitle';tc.hidden=true;document.body.appendChild(tc);
  let titleT=0;
  function flash(big){fl.className='';void fl.offsetWidth;fl.className=big?'on big':'on';}
  function entryFx(first){
    fxT=0;flash(first);goldRain(first?160:70);fanfare(first);
    for(let i=0;i<(first?6:3);i++)later.push([.15+i*.22,()=>G.puff(PED.x+G.rnd(-2,2),PED.h+G.rnd(1,5),PED.z+G.rnd(-1,1),[1,.82,.2],16)]);
    if(first){
      tc.innerHTML='<div class="t">Halle des Erfinders</div><div class="s">Erfunden von <b>'+G.esc(up(nameText()))+'</b></div>';
      const cb=document.getElementById('banner');if(cb)cb.hidden=true;   // Welt-Name vom Reisen ausblenden, das große Banner ersetzt ihn
      tc.hidden=false;tc.className='';void tc.offsetWidth;tc.className='on';titleT=4.2;
    }else G.banner('Halle des Erfinders');
  }

  /* ================= Hinein und hinaus ================= */
  let knock=0,knockT=-99,hintT=0;
  function canEnter(){
    const sh=G.shared;
    if(sh.defense&&sh.defense.active)return 'Bring erst die Verteidigung zu Ende.';
    if((sh.boss&&sh.boss.active)||(sh.dragon&&sh.dragon.active))return 'Besiege erst den Boss.';
    try{for(const k of['frost','swamp','castle'])if(sh[k]&&sh[k].boss)return 'Besiege erst den Boss.';}catch(e){}
    try{if(sh.soccer&&sh.soccer.match)return 'Spiel erst das Fußballspiel zu Ende.';}catch(e){}
    return '';
  }
  function enter(){
    if(inRoom())return false;
    const why=canEnter();if(why){G.toast(why);return false;}
    const d=D(),from=G.S.world;d.from=mainW(from)?from:0;d.inside=true;G.S.maps[idx]=true;
    G.travel(idx);
    P.x=START.x;P.z=START.z;P.yaw=START.yaw;P.pitch=.08;
    d.visits=(d.visits||0)+1;
    const first=d.visits===1;
    if(first){
      G.toast('Du hast die geheime Halle des Erfinders gefunden! Hier wird der Erfinder des Spiels geehrt.');
      try{const A=G.shared.album;if(A)A.give('dev_room');}catch(e){}
    }else G.toast('Willkommen zurück in der Halle des Erfinders.');
    entryFx(first);
    try{bonusOnEnter(first);}catch(e){err(e);}
    G.save();return true;
  }
  function goOut(){
    const d=D(),to=mainW(d.from)?d.from:0;d.inside=false;rain.length=0;tc.hidden=true;titleT=0;
    if(G.S.world!==to)G.travel(to);
    P.x=OUT.x;P.z=OUT.z;P.y=0;P.vy=0;P.yaw=OUT.yaw;P.pitch=0;P.kx=P.kz=0;
  }
  function leave(){
    if(!inRoom())return false;
    goOut();G.toast('Du bist wieder hinter dem Haus. Die Geheimtür bleibt offen.');G.save();return true;
  }
  /* 13.12.: Mehrspieler: wer die Geheimtür findet, öffnet sie auch für die Mitspieler im Lager (Kanal 'dvr').
     Wer sie schon offen hat, sagt es Mitspielern in der Nähe alle 3 s (auch später Beitretenden). */
  const dsend=d=>{try{const m=G.shared.mp;if(m&&m.role&&m.send)m.send('dvr',d);}catch(e){}};
  (G.mpChans=G.mpChans||{}).dvr=m=>{if(!m||m.a!=='rv'||D().found||!mainW(G.S.world))return;reveal(true);G.toast('Ein Mitspieler hat die Geheimtür gefunden! Sie ist jetzt auch für dich offen.');};
  let dvrT=0;
  function reveal(net){
    const d=D();if(d.found)return;d.found=true;knock=0;if(!net)dsend({a:'rv'});
    G.banner('Eine Geheimtür!');G.toast('Der Ziegel war ein Schalter! Hinter dem Haus ist jetzt eine Geheimtür.');
    G.puff(DOOR.ix,1.2,DOOR.z-.2,[.75,.65,.5],26);G.beep(330,.2,'triangle',.06);later.push([.18,()=>G.beep(494,.2,'triangle',.06)]);later.push([.36,()=>G.beep(659,.35,'triangle',.06)]);
    G.refresh();G.save();
  }
  function hitBrick(){
    if(!mainW(G.S.world)||D().found)return false;
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw),dx=BRICK.x-P.x,dz=BRICK.z-P.z,d=hyp(dx,dz);
    if(P.z>BRICK.z||d>2.6||(dx*fx+dz*fz)/(d||1)<.5)return false;
    knock=G.time-knockT>KNOCK_GAP?1:knock+1;knockT=G.time;
    G.puff(BRICK.x,(BRICK.y0+BRICK.y1)/2,BRICK.z-.1,[.8,.68,.5],5);G.beep(180+knock*60,.08,'square',.05);
    G.floatText(BRICK.x,BRICK.y1+.4,BRICK.z-.3,knock>=KNOCKS?'Klack!':'Klopf','xp');
    if(knock>=KNOCKS)reveal();
    return true;
  }

  /* ================= Hooks ================= */
  HOOK.attack.push(()=>{hitBrick();});
  HOOK.start.push(()=>{
    dd=null;knock=0;knockT=-99;later.length=0;rain.length=0;closeOv();
    const d=D();
    if(inRoom()||d.inside){goOut();later.push([0,()=>{if(!inRoom()){P.x=OUT.x;P.z=OUT.z;P.yaw=OUT.yaw;}}]);}
  });
  HOOK.world.push(i=>{if(i===idx){try{const p=G.shared.pets;if(p&&p.animals)p.animals.length=0;}catch(e){}}});
  HOOK.respawn.push(()=>{if(inRoom())goOut();});
  HOOK.update.push(dt=>{
    for(let i=0;i<later.length;i++){const l=later[i];l[0]-=dt;if(l[0]<=0){later.splice(i--,1);try{l[1]();}catch(e){err(e);}}}
    if(titleT>0){titleT-=dt;if(titleT<=0)tc.hidden=true;}
    if(inRoom()){
      fxT+=dt;
      /* warmes, helles Hallenlicht; kurz nach dem Betreten etwas heller (Lichtblitz) */
      const glow=1+.25*Math.max(0,1-fxT/1.5);
      MOD.fog[0]=45;MOD.fog[1]=130;const sk=[.09,.06,.15],li=[1.1*glow,1.02*glow,.92*glow];for(let j=0;j<3;j++){MOD.sky[j]=sk[j];MOD.light[j]=li[j];}
      P.x=clamp(P.x,IN.x0,IN.x1);P.z=clamp(P.z,IN.z0,IN.z1);
      for(const z of G.zombies)if(!z.dead)z.dead=true;
      for(let i=0;i<rain.length;i++){const c=rain[i];
        if(c.y>.1){c.y+=c.vy*dt;c.vy=Math.max(-7,c.vy-3*dt);c.r+=c.w*dt;if(c.y<.1)c.y=.1;}
        else if((c.life-=dt)<=0)rain.splice(i--,1);}
      return;
    }
    /* Hinweis für alle, die hinter das Haus laufen */
    hintT-=dt;if(hintT>0)return;hintT=.5;
    const d=D();if(d.inside)d.inside=false;
    if(d.found&&mainW(G.S.world)){dvrT-=.5;if(dvrT<=0){dvrT=3;try{if(G.NET&&G.NET.remotes&&G.NET.remotes.some(r=>hyp(r.x-BRICK.x,r.z-BRICK.z)<16))dsend({a:'rv'});}catch(e){}}}if(d.found||!mainW(G.S.world))return;
    if(P.x>3&&P.x<13&&P.z>52.2&&P.z<54.9){
      if(!d.hint){d.hint=1;d.hintAt=G.time;G.toast('Psst! Ein Ziegel in dieser Wand sieht anders aus als die anderen.');}
      else if(d.hint===1&&G.time-(d.hintAt||0)>15){d.hint=2;G.toast('Vielleicht hilft Klopfen. Schlag dreimal schnell mit dem Schwert dagegen.');}
    }
  });
  try{const w=G.shared.weather;if(w&&w.shelters)w.shelters.push(()=>G.S.world===idx);}catch(e){}

  /* ================= Boni der Halle (Wunsch des Erfinders, alles Vorschlag) ================= */
  const BONUS={blessMin:10,blessXp:1.25,blessCoins:1.25,chestUnits:3,title:'Freund des Erfinders'};
  const CHEST={x:40.2,z:8.4};                                  // Erfinder-Truhe vorne links neben der Statue
  const dayKey=()=>{const t=new Date();return t.getFullYear()+'-'+(t.getMonth()+1)+'-'+t.getDate();};
  const weekKey=()=>{const t=new Date(),d=new Date(Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())),wd=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-wd+3);
    const y=d.getUTCFullYear(),f=new Date(Date.UTC(y,0,4));return y+'-W'+(1+Math.round(((d-f)/864e5-3+((f.getUTCDay()+6)%7))/7));};
  try{const A=G.shared.album;if(A&&A.def)A.def('dev_gold','Goldener Erfinder','#ffd24a',true,'Glitzer');}catch(e){err(e);}
  function healAll(){const S=G.S;S.hp=G.maxHp();P.stam=G.stamMax();P.exhaust=0;try{const H=G.shared.hunger;if(H)H.value=100;}catch(e){}}
  function giveCape(){const d=D();if(d.cape)return false;d.cape=true;
    try{const L=G.shared.looks;if(L&&L.data){const o=L.data().own;o['x:umhang']=1;o['col:#ffd24a']=1;}}catch(e){err(e);}
    try{const A=G.shared.album;if(A)A.give('dev_gold');}catch(e){}
    G.toast('Geschenk: der goldene Erfinder-Umhang! Zieh ihn im Figuren-Editor an (Umhang in Gold).');return true;}
  function bonusOnEnter(first){
    const d=D();healAll();
    if(first)later.push([4.5,giveCape]);else if(!d.cape)giveCape();
    if(d.blessDay!==dayKey()){d.blessDay=dayKey();d.bless=BONUS.blessMin*60;
      later.push([first?9:2.5,()=>G.toast('Segen des Erfinders: '+BONUS.blessMin+' Minuten lang +'+Math.round((BONUS.blessXp-1)*100)+' % EP und Münzen.')]);}
    else later.push([2.5,()=>G.toast('Leben, Ausdauer und Hunger sind wieder voll.')]);
  }
  function chestReady(){return D().chestWeek!==weekKey();}
  function openInvChest(){
    const d=D();if(!chestReady()){G.toast('Die Erfinder-Truhe ist für diese Woche leer. Nächste Woche ist wieder etwas drin.');return false;}
    const L=Math.max(1,G.S.level|0),coins=Math.round((80*Math.pow(L,1.35)+200)*BONUS.chestUnits/10)*10;
    if(G.bagCap&&G.S.coins+coins>G.bagCap()){G.toast('In deiner Tasche ist kein Platz für '+G.fmt(coins)+' Münzen. Gib erst Münzen aus.');G.SND.no();return false;}
    d.chestWeek=weekKey();d.chests=(d.chests|0)+1;G.addCoins(coins);
    const gifts=[];
    const hm=G.shared.homing;
    const pool=[()=>{if(!hm)return'';hm.add(20);return'20 Verfolgungspfeile';},()=>{G.mat('feder',6);return'6 Spürfedern';},
      ()=>G.giveFood('apfel',1,true)>0?'1 Goldapfel':'',()=>G.giveFood('g_bruehe',2,true)>0?'2 Heilbrühen':'',()=>{G.mat('kristall',4);return'4 Kristall';}];
    for(let i=0;i<2;i++){const f=pool.splice(Math.floor(Math.random()*pool.length),1)[0];try{const t=f();if(t)gifts.push(t);}catch(e){}}
    if(Math.random()<.15){const k=Math.random()<.5?'segen':'kreuz';G.dropItem(CHEST.x+1.2,CHEST.z+1.2,{k:'holy',id:k});gifts.push(k==='segen'?'ein Heiliger Zombie-Segen':'ein Heiliges Zombie-Kruzifix');}
    if(!(G.SND.chest&&G.SND.chest(2)))G.SND.quest();
    G.puff(CHEST.x,1.2,CHEST.z,[1,.85,.3],24);goldRain(30);
    G.banner('Erfinder-Truhe!');G.toast('+'+G.fmt(coins)+' Münzen'+(gifts.length?' und '+gifts.join(', '):'')+'. Danke für deinen Besuch!');G.save();return true;}
  G.myTitle=()=>D().visits>0?BONUS.title:'';
  G.css('#devB{margin-top:4px}#devB[hidden]{display:none}#devB span{display:inline-block;background:rgba(0,0,0,.55);border:2px solid #ffd24a;color:#ffe9a0;padding:1px 6px;font-size:12px;box-shadow:0 0 8px #ffd24a;white-space:nowrap}body.touch #devB span{font-size:10px}');
  const whoEl=document.getElementById('who'),devB=document.createElement('div');devB.id='devB';devB.hidden=true;if(whoEl)whoEl.appendChild(devB);let devSig='';
  HOOK.update.push(dt=>{const d=D();
    if(d.bless>0){MOD.xp*=BONUS.blessXp;MOD.coins*=BONUS.blessCoins;if(G.state==='play'){d.bless=Math.max(0,d.bless-dt);if(d.bless===0)G.toast('Der Segen des Erfinders ist vorbei. Morgen gibt es ihn wieder.');}}
    const k=d.bless>0?Math.ceil(d.bless/60):0;if(k+''!==devSig){devSig=k+'';devB.hidden=!k;devB.innerHTML=k?'<span>★ Segen des Erfinders · '+k+' min</span>':'';}});
  HOOK.hud.push(st=>{const d=D();if(d.bless>0)st.push('Segen des Erfinders: +25 % EP und Münzen, noch '+Math.ceil(d.bless/60)+' min');});
  HOOK.render.push(dyn=>{if(!inRoom())return;const x=CHEST.x,z=CHEST.z,op=!chestReady(),g=[1,.8,.22],w=[.45,.28,.14];
    dyn.box(null,x-.6,0,z-.4,x+.6,.6,z+.4,w);dyn.box(null,x-.62,.1,z-.42,x+.62,.18,z+.42,g);dyn.box(null,x-.62,.45,z-.42,x+.62,.53,z+.42,g);
    if(op)dyn.box(null,x-.6,.6,z-.45,x+.6,.72,z-.35,w);else{dyn.box(null,x-.6,.6,z-.4,x+.6,.85,z+.4,w);dyn.box(null,x-.1,.4,z+.4,x+.1,.62,z+.46,g);
      const y=1.2+.12*Math.sin(G.time*3);dyn.box(null,x-.06,y,z-.06,x+.06,y+.12,z+.06,[1,1,.7]);}});

  /* ================= Dinge zum Benutzen ================= */
  const IT_CHEST={id:'devChest',x:CHEST.x+.9,z:CHEST.z+.9,r:2,txt:'Rechtsklick: Erfinder-Truhe öffnen',tt:'Antippen: Erfinder-Truhe',use(){openInvChest();}};
  const IT_DOOR={id:'devDoor',x:-999,z:-999,r:2.2,txt:'Rechtsklick: Durch die Geheimtür gehen',tt:'Antippen: Geheimtür',use(){enter();}};
  const IT_EXIT={id:'devExit',x:START.x,z:39,r:1.8,txt:'Rechtsklick: Zurück ins Lager',tt:'Antippen: Zurück ins Lager',use(){leave();}};
  const IT_HONOR={id:'devHonor',x:(TAB_L.x0+TAB_L.x1)/2,z:TAB_L.z+1.4,r:2.3,txt:'Rechtsklick: Ehrentafel lesen',tt:'Antippen: Ehrentafel',use(){showHonor();}};
  const IT_IDEAS={id:'devIdeas',x:(TAB_R.x0+TAB_R.x1)/2,z:TAB_R.z+1.4,r:2.3,txt:'Rechtsklick: Ruhmeshalle der Ideen lesen',tt:'Antippen: Ideen',use(){showIdeas();}};
  const IT_THANKS={id:'devThanks',x:62.6,z:23.5,r:2.4,txt:'Rechtsklick: Danke-Brief lesen',tt:'Antippen: Danke-Brief',use(){showThanks();}};
  const IT_NAME={id:'devName',x:DESK.x+.5,z:DESK.z,r:2.2,txt:'Rechtsklick: Namen am Sockel ändern',tt:'Antippen: Namen ändern',use(){showName();}};
  const IT_STATUE={id:'devStatue',x:PED.x,z:PED.z+PED.foot+.7,r:2.6,txt:'Rechtsklick: Statue ansehen',tt:'Antippen: Statue',use(){
    G.toast('Diese goldene Statue ehrt '+nameText()+'. Ohne diese Ideen gäbe es Mastersword vs Zombies nicht.');
    G.puff(PED.x,PED.h+3,PED.z,[1,.82,.2],18);goldRain(25);tone(HZ.G5,.3,'bell',.05);later.push([.15,()=>tone(HZ.C6,.6,'bell',.05)]);}};
  const IT_PAPA={id:'devPapa',x:62.6,z:30.5,r:2.2,txt:'Rechtsklick: Mitspieler-Schild lesen',tt:'Antippen: Mitspieler-Schild',use(){G.toast('Mitspieler und Bauhelfer: Papa. Zusammen macht es am meisten Spaß!');}};
  const LIST_IN=[IT_EXIT,IT_HONOR,IT_IDEAS,IT_THANKS,IT_NAME,IT_STATUE,IT_PAPA,IT_CHEST];
  HOOK.interact.push(w=>{
    if(w===idx)return LIST_IN;
    if(!mainW(w))return[];
    const f=D().found;IT_DOOR.x=f?DOOR.ix:-999;IT_DOOR.z=f?DOOR.iz:-999;return[IT_DOOR];
  });
  /* Der Benutzen-Punkt der Tür hängt am Spielstand: bei jedem Bild aktuell halten (ein Vergleich) */
  HOOK.update.push(()=>{if(!inRoom()&&IT_DOOR.x<0&&D().found&&mainW(G.S.world)){IT_DOOR.x=DOOR.ix;IT_DOOR.z=DOOR.iz;}});
  HOOK.solids.push((add,w)=>{
    if(w!==idx)return;const o={opaque:true},R=ROOM;
    add(R.x0-6,R.z0-6,R.x1+6,R.z0+.5,HALL_H+1,o);add(R.x0-6,R.z1-.5,R.x1+6,R.z1+6,HALL_H+1,o);
    add(R.x0-6,R.z0-6,R.x0+.5,R.z1+6,HALL_H+1,o);add(R.x1-.5,R.z0-6,R.x1+6,R.z1+6,HALL_H+1,o);
    const f=PED.foot;add(PED.x-f,PED.z-f,PED.x+f,PED.z+f,PED.h+6);
    for(const x of PILLAR_X)for(const z of PILLAR_Z)add(x-PIL-.15,z-PIL-.15,x+PIL+.15,z+PIL+.15,HALL_H,o);
    for(const t of[TAB_L,TAB_R])add(t.x0-.1,t.z-.1,t.x1+.1,t.z+.5,4.8);
    for(const[x,z]of BOWLS)add(x-.4,z-.4,x+.4,z+.4,1.6);
    add(DESK.x-.3,DESK.z-.4,DESK.x+.3,DESK.z+.4,1.1);
    add(CHEST.x-.6,CHEST.z-.4,CHEST.x+.6,CHEST.z+.4,.7);
  });

  /* ================= Pixel-Schrift (5 mal 7) ================= */
  const FONT={A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[14,17,16,16,16,17,14],D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],
    G:[14,17,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[14,4,4,4,4,4,14],J:[7,2,2,2,2,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],
    M:[17,27,21,21,17,17,17],N:[17,17,25,21,19,17,17],O:[14,17,17,17,17,17,14],P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],
    S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],
    Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],'Ä':[10,0,14,17,31,17,17],'Ö':[10,0,14,17,17,17,14],'Ü':[10,0,17,17,17,17,14],'ß':[14,17,17,22,17,17,22],
    0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,30,1,1,17,14],
    6:[6,8,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],9:[14,17,17,15,1,2,12],'-':[0,0,0,14,0,0,0],'.':[0,0,0,0,0,12,12],
    '!':[4,4,4,4,4,0,4],'?':[14,17,1,2,4,0,4],':':[0,12,12,0,12,12,0],' ':[0,0,0,0,0,0,0],'&':[12,18,20,8,21,18,13],"'":[4,4,0,0,0,0,0],',':[0,0,0,0,12,4,8]};
  function up(s){return String(s).replace(/ß/g,'\u0001').toUpperCase().replace(/\u0001/g,'ß');}
  /* Text an eine Fläche schreiben. (cx,cz) Mitte, y Oberkante, (ax,az) Leserichtung, (nx,nz) zeigt aus der Fläche heraus.
     Nebeneinanderliegende Pixel einer Zeile werden zu einem Quader zusammengefasst (weniger Ecken). */
  function text3d(m,str,cx,y,cz,ax,az,nx,nz,px,col){
    const s=up(str),w=(s.length*6-1)*px,sx=cx-ax*w/2,sz=cz-az*w/2,t=.035;
    for(let i=0;i<s.length;i++){const g=FONT[s[i]]||FONT['?'];
      for(let r=0;r<7;r++){const rw=g[r];if(!rw)continue;
        for(let c=0;c<5;c++){if(!(rw&(16>>c)))continue;let e=c;while(e<4&&(rw&(16>>(e+1))))e++;
          const u0=(i*6+c)*px,u1=(i*6+e+1)*px,x0=sx+ax*u0,z0=sz+az*u0,x1=sx+ax*u1,z1=sz+az*u1;
          m.box(null,Math.min(x0,x1,x0+nx*t),y-(r+1)*px,Math.min(z0,z1,z0+nz*t),Math.max(x0,x1,x0+nx*t),y-r*px,Math.max(z0,z1,z0+nz*t),col);c=e;}}}
    return w;
  }
  const fitPx=(s,wmax,pmax)=>Math.min(pmax,wmax/Math.max(1,up(s).length*6-1));
  /* Namen auf eine oder zwei Zeilen verteilen (für Sockel und Ehrentafel) */
  function nameLines(nm,wmax,hmax,pmax){
    const one=Math.min(fitPx(nm,wmax,pmax),hmax/7);
    if(nm.indexOf(' ')<0)return{lines:[nm],px:one};
    let best=null;for(let i=0;i<nm.length;i++)if(nm[i]===' '){const a=nm.slice(0,i).trim(),b=nm.slice(i+1).trim(),l=a.length>b.length?a:b;if(!best||l.length<best[2].length)best=[a,b,l];}
    const two=Math.min(fitPx(best[2],wmax,pmax),hmax/15.5);
    return two>one*1.25?{lines:[best[0],best[1]],px:two}:{lines:[nm],px:one};
  }
  function textLines(m,L,cx,y,cz,ax,az,nx,nz,col){let yy=y;for(const l of L.lines){text3d(m,l,cx,yy,cz,ax,az,nx,nz,L.px,col);yy-=L.px*8.5;}return y-yy;}

  /* ================= Aussehen ================= */
  const C={wall:[.95,.84,.72],wall2:[.86,.76,.7],gold:[1,.8,.22],gold2:[.85,.62,.12],goldL:[1,.9,.45],wood:[.42,.27,.14],wood2:[.3,.19,.1],carpet:[.72,.1,.14],carpet2:[.95,.75,.2],
    board:[.13,.12,.2],paper:[.97,.94,.84],ink:[.25,.2,.45],white:[.98,.97,.94],dark:[.06,.05,.07],flame:[1,.6,.15],flame2:[1,.88,.35],
    marble:[.92,.88,.8],marble2:[.32,.27,.42],pillar:[.93,.9,.86],ceil:[.15,.13,.32],iron:[.2,.18,.22],red:[.7,.1,.12]};
  const R=ROOM;
  /* Punkte an einer Wand: u entlang der Wand, d in den Raum hinein */
  function wpt(side,u,d){return side==='W'?[R.x0+.5+d,u]:side==='E'?[R.x1-.5-d,u]:side==='N'?[u,R.z0+.5+d]:[u,R.z1-.5-d];}
  function wbox(m,side,u0,u1,y0,y1,d0,d1,c,al,t){const a=wpt(side,u0,d0),b=wpt(side,u1,d1);m.box(null,Math.min(a[0],b[0]),y0,Math.min(a[1],b[1]),Math.max(a[0],b[0]),y1,Math.max(a[1],b[1]),c,al,t);}
  const TD={W:[0,-1,1,0],E:[0,1,-1,0],N:[1,0,0,1],S:[-1,0,0,-1]};
  function wtext(m,side,str,u,y,d,px,col){const p=wpt(side,u,d),t=TD[side];return text3d(m,str,p[0],y,p[1],t[0],t[1],t[2],t[3],px,col);}
  const bright=(c,k)=>[Math.min(1,c[0]*k+.08),Math.min(1,c[1]*k+.08),Math.min(1,c[2]*k+.08)];
  const WC=WORLDS.map(q=>G.hex(q[2]));
  /* schräger Quader von A nach B (für Lichtstrahlen): Breite entlang e2, Dicke quer dazu */
  function beam(m,A,B,e2,hw,ht,c,al){
    let dx=B[0]-A[0],dy=B[1]-A[1],dz=B[2]-A[2];const L=hyp(dx,dy,dz);dx/=L;dy/=L;dz/=L;
    const ex=dy*e2[2]-dz*e2[1],ey=dz*e2[0]-dx*e2[2],ez=dx*e2[1]-dy*e2[0];
    const q=new Float32Array([dx,dy,dz,0,ex,ey,ez,0,e2[0],e2[1],e2[2],0,A[0],A[1],A[2],1]);
    m.box(q,0,-ht,-hw,L*1.08,ht,hw,c,al);
  }
  const RUNE_R=6.3,RUNES=16;
  const GLYPH=[[[-.25,-.05,.25,.05],[-.05,-.3,.05,.3]],[[-.25,-.3,-.15,.3],[-.15,-.05,.25,.05],[.15,-.3,.25,.3]],[[-.25,-.3,.25,-.2],[-.05,-.2,.05,.3],[-.25,.2,.25,.3]],
    [[-.3,-.05,.3,.05],[-.3,-.3,-.2,.3],[.2,-.3,.3,.05]]];
  function rune(m,x,z,a,i,y,col,al){const q=M.mul(M.tr(x,y,z),M.ry(-a-Math.PI/2));for(const b of GLYPH[i%GLYPH.length])m.box(q,b[0],0,b[1],b[2],.02,b[3],col,al);}
  let tip=[PED.x,9,PED.z];                          // Spitze des Statuen-Schwerts (für das Funkeln)
  function drawRoom(m,w){
    const st=G.T_STEIN,h=G.hash,H=HALL_H;
    /* Wände: unten Steinquader, oben größere Blöcke, dazwischen eine Goldleiste */
    const walls=[['N',R.x0,R.x1],['S',R.x0,R.x1],['W',R.z0+.5,R.z1-.5],['E',R.z0+.5,R.z1-.5]];
    for(const[sd,a,b]of walls){const base=sd==='N'||sd==='S'?C.wall:C.wall2,k=sd.charCodeAt(0);
      for(let u=a;u<b;u++)for(let y=0;y<4;y++){const v=.84+.16*h(u*3+y,k);wbox(m,sd,u,Math.min(b,u+1),y?y:-.2,y+1,-.5,0,[base[0]*v,base[1]*v,base[2]*v],1,st);}
      for(let u=a;u<b;u+=2)for(let y=4;y<H;y+=2){const v=.8+.14*h(u*5+y,k+9);wbox(m,sd,u,Math.min(b,u+2),y,y+2,-.5,0,[base[0]*v*.92,base[1]*v*.9,base[2]*v*.95],1,st);}
      wbox(m,sd,a,b,3.95,4.2,-.02,.1,C.gold);wbox(m,sd,a,b,0,.35,-.02,.08,C.marble2);
    }
    /* Decke mit Sternenhimmel, goldenen Balken und Oberlicht über der Statue */
    const SK={x0:47,x1:53,z0:PED.z-3,z1:PED.z+3};
    const cy=H,cb=[[R.x0,R.z0,R.x1,SK.z0],[R.x0,SK.z1,R.x1,R.z1],[R.x0,SK.z0,SK.x0,SK.z1],[SK.x1,SK.z0,R.x1,SK.z1]];
    for(const c of cb)m.box(null,c[0],cy,c[1],c[2],cy+.4,c[3],C.ceil);
    for(let i=0;i<70;i++){const x=R.x0+1+h(i,3)*(R.x1-R.x0-2),z=R.z0+1+h(i,5)*(R.z1-R.z0-2);if(x>SK.x0-.3&&x<SK.x1+.3&&z>SK.z0-.3&&z<SK.z1+.3)continue;const s=.05+.06*h(i,9);m.box(null,x-s,cy-.03,z-s,x+s,cy,z+s,C.goldL);}
    for(const z of PILLAR_Z)m.box(null,R.x0+.5,cy-.5,z-.3,R.x1-.5,cy,z+.3,C.gold2);
    for(const x of[...PILLAR_X,SK.x0,SK.x1])m.box(null,x-.3,cy-.5,R.z0+.5,x+.3,cy,R.z1-.5,C.gold2);
    m.box(null,SK.x0,cy-.5,SK.z0-.3,SK.x1,cy,SK.z0+.3,C.gold2);m.box(null,SK.x0,cy-.5,SK.z1-.3,SK.x1,cy,SK.z1+.3,C.gold2);
    for(const[a,b,c2,d]of[[SK.x0-.1,SK.z0,SK.x0,SK.z1],[SK.x1,SK.z0,SK.x1+.1,SK.z1],[SK.x0,SK.z0-.1,SK.x1,SK.z0],[SK.x0,SK.z1,SK.x1,SK.z1+.1]])m.box(null,a,cy,b,c2,cy+1.4,d,[1,.92,.66]);
    m.box(null,SK.x0,cy+1.4,SK.z0,SK.x1,cy+1.6,SK.z1,[1,.98,.85]);
    w.box(null,SK.x0,cy+.15,SK.z0,SK.x1,cy+.2,SK.z1,[1,.88,.5],.45);
    /* Lichtstrahl von oben auf die Statue */
    w.box(null,SK.x0+.4,PED.h,SK.z0+.4,SK.x1-.4,cy,SK.z1-.4,[1,.92,.6],.07);
    w.box(null,SK.x0+1.4,STEPS[0][1],SK.z0+1.4,SK.x1-1.4,cy,SK.z1-1.4,[1,.95,.7],.06);
    /* Boden: Marmor im Schachbrett */
    for(let x=R.x0+.5,i=0;x<R.x1-.5;x+=2,i++)for(let z=R.z0+.5,j=0;z<R.z1-.5;z+=2,j++){const v=.94+.06*h(i*7,j*3),c=(i+j)%2?C.marble2:C.marble;m.box(null,x,0,z,Math.min(R.x1-.5,x+2),.03,Math.min(R.z1-.5,z+2),[c[0]*v,c[1]*v,c[2]*v]);}
    /* Roter Teppich von der Tür bis die Stufen hinauf */
    const cz0=PED.z+PED.foot;
    m.box(null,48,.03,cz0,52,.07,R.z1-.5,C.carpet);m.box(null,47.8,.03,cz0,48.05,.08,R.z1-.5,C.carpet2);m.box(null,51.95,.03,cz0,52.2,.08,R.z1-.5,C.carpet2);
    for(let z=cz0+2;z<R.z1-1;z+=3)m.box(null,49.7,.07,z-.3,50.3,.08,z+.3,C.carpet2);
    /* Stufensockel und Statue */
    const px=PED.x,pz=PED.z,s=PED.s;
    let yb=0;for(const[hs,top]of STEPS){m.box(null,px-hs,yb,pz-hs,px+hs,top,pz+hs,yb?C.marble:C.marble2);m.box(null,px-hs-.02,top-.07,pz-hs-.02,px+hs+.02,top,pz+hs+.02,C.gold);
      m.box(null,48.2,yb,pz+hs-.6,51.8,top+.02,pz+hs+.02,C.carpet);yb=top;}
    m.box(null,px-s,yb,pz-s,px+s,PED.h-.3,pz+s,C.gold2);m.box(null,px-s-.25,PED.h-.3,pz-s-.25,px+s+.25,PED.h,pz+s+.25,C.gold);
    m.box(null,px-s-.12,yb,pz-s-.12,px+s+.12,yb+.25,pz+s+.12,C.gold);
    /* Namensschild vorne am Sockel */
    const nm=nameText(),fz=pz+s;
    m.box(null,px-2.05,yb+.18,fz,px+2.05,PED.h-.42,fz+.04,C.board);
    for(const[a,b]of[[px-2.05,px-1.95],[px+1.95,px+2.05]])m.box(null,a,yb+.18,fz,b,PED.h-.42,fz+.07,C.goldL);
    m.box(null,px-2.05,PED.h-.52,fz,px+2.05,PED.h-.42,fz+.07,C.goldL);m.box(null,px-2.05,yb+.18,fz,px+2.05,yb+.28,fz+.07,C.goldL);
    text3d(m,'Der Erfinder',px,PED.h-.64,fz+.05,1,0,0,1,.05,C.white);
    const top=PED.h-1.08,room=top-(yb+.42),NL=nameLines(nm,3.7,room,.12),nh=NL.px*(NL.lines.length*8.5-1.5);
    textLines(m,NL,px,top-(room-nh)/2,fz+.05,1,0,0,1,C.goldL);
    statue(m,px,PED.h,pz,STATUE_S);
    /* Runenkreis um den Sockel (die Runen leuchten beim Zeichnen auf) */
    for(let i=0;i<72;i++){const a=i/72*Math.PI*2,x=px+Math.cos(a)*RUNE_R,z=pz+Math.sin(a)*RUNE_R;if(z<R.z0+.6)continue;m.box(null,x-.12,.03,z-.12,x+.12,.045,z+.12,C.gold2);}
    for(let i=0;i<RUNES;i++){const a=i/RUNES*Math.PI*2,x=px+Math.cos(a)*(RUNE_R+.55),z=pz+Math.sin(a)*(RUNE_R+.55);if(z<R.z0+.8)continue;rune(m,x,z,a,i,.03,[.55,.4,.12],1);}
    /* Säulen mit Goldfuß und Goldkopf, Gebälk und Bögen */
    for(const x of PILLAR_X){
      for(const z of PILLAR_Z){
        m.box(null,x-.9,0,z-.9,x+.9,.45,z+.9,C.gold2);m.box(null,x-.75,.45,z-.75,x+.75,.75,z+.75,C.gold);
        m.box(null,x-PIL,.75,z-PIL,x+PIL,8.4,z+PIL,C.pillar,1,st);
        for(const y of[2.5,5.6])m.box(null,x-PIL-.04,y,z-PIL-.04,x+PIL+.04,y+.14,z+PIL+.04,C.gold);
        m.box(null,x-.78,8.4,z-.78,x+.78,8.8,z+.78,C.gold);m.box(null,x-.92,8.8,z-.92,x+.92,9.2,z+.92,C.gold2);
      }
      m.box(null,x-.8,9.2,R.z0+.5,x+.8,10,R.z1-.5,C.wall2,1,st);m.box(null,x-.84,9.95,R.z0+.5,x+.84,10.15,R.z1-.5,C.gold);m.box(null,x-.84,9.15,R.z0+.5,x+.84,9.3,R.z1-.5,C.gold);
      for(let k=0;k<PILLAR_Z.length-1;k++){const a=PILLAR_Z[k]+.92,b=PILLAR_Z[k+1]-.92,hb=(b-a)/2,mid=(a+b)/2;
        for(let z=a;z<b-.01;z+=.35){const d=Math.abs(z+.175-mid)/hb,y=7.6+1.6*Math.sqrt(Math.max(0,1-d*d));m.box(null,x-.55,y,z,x+.55,9.2,Math.min(b,z+.35),C.wall,1,st);m.box(null,x-.57,y-.1,z,x+.57,y,Math.min(b,z+.35),C.gold);}}
    }
    /* Großer Prunkbogen quer über die Halle mit der Inschrift */
    const AZ=PILLAR_Z[1],ax0=PILLAR_X[0]+.92,ax1=PILLAR_X[1]-.92,ah=(ax1-ax0)/2,ipx=fitPx('Halle des Erfinders',13.5,.12);
    m.box(null,ax0,10,AZ-.5,ax1,H,AZ+.5,C.red);
    for(let x=ax0;x<ax1-.01;x+=.4){const d=Math.abs(x+.2-50)/ah,y=9.2+.8*Math.sqrt(Math.max(0,1-d*d));m.box(null,x,y,AZ-.45,Math.min(ax1,x+.4),10,AZ+.45,C.red);m.box(null,x,y-.12,AZ-.5,Math.min(ax1,x+.4),y,AZ+.5,C.gold);}
    m.box(null,ax0,H-.25,AZ-.55,ax1,H,AZ+.55,C.gold);m.box(null,ax0,10.05,AZ+.5,ax1,10.15,AZ+.56,C.gold);
    text3d(m,'Halle des Erfinders',50,11.5,AZ+.52,1,0,0,1,ipx,C.goldL);
    text3d(m,'Halle des Erfinders',50,11.5,AZ-.52,-1,0,0,-1,ipx,C.goldL);
    /* Banner der Welten 1 bis 8 an den Säulen (links ungerade, rechts gerade, von der Tür zur Statue) */
    for(let k=0;k<8;k++)banner(m,PILLAR_X[k%2],PILLAR_Z[3-(k>>1)]+PIL,k);
    /* Welt 9 (Schloss Berzom): großes goldenes Banner hinter der Statue, darüber eine Krone */
    wbox(m,'N',46.2,53.8,3.6,11.2,0,.08,C.gold);wbox(m,'N',46.6,53.4,3.9,10.9,.08,.12,[.42,.06,.16]);
    for(let i=0;i<5;i++){const a=47+i*1.3;wbox(m,'N',a,a+.9,3.3+.2*(i%2),3.9,.08,.12,[.42,.06,.16]);wbox(m,'N',a+.3,a+.6,3.1+.2*(i%2),3.3+.2*(i%2),.08,.12,C.gold);}
    for(const u of[47,53])wbox(m,'N',u-.12,u+.12,4.2,10.6,.12,.15,C.gold);
    wbox(m,'N',47.2,52.8,9.35,9.75,.12,.16,WC[8]);for(const u of[47.4,48.6,50,51.4,52.6])wbox(m,'N',u-.28,u+.28,9.75,u===50?10.7:10.45,.12,.16,WC[8]);
    for(const u of[48.6,50,51.4])wbox(m,'N',u-.1,u+.1,9.45,9.65,.16,.19,[.2,.5,1]);
    wtext(m,'N','9',50,8.9,.13,.3,WC[8]);wtext(m,'N','Welt 9',50,5.1,.13,.11,WC[8]);
    /* Buntglasfenster mit farbigem Licht */
    WINS.forEach(([sd,uc],wi)=>stainedGlass(m,w,sd,uc,wi));
    /* Ehrentafel und Ruhmeshalle der Ideen vor dem Sockel */
    tablet(m,TAB_L);tablet(m,TAB_R);
    {const t=TAB_L,cx=(t.x0+t.x1)/2,z=t.z+.5+.03;let y=4.15;
      text3d(m,'Ehrentafel',cx,y,z,1,0,0,1,fitPx('Ehrentafel',3,.06),C.goldL);y-=.65;
      text3d(m,'Erfunden von',cx,y,z,1,0,0,1,fitPx('Erfunden von',3,.05),C.white);y-=.55;
      const L=nameLines(nm,3.1,1.4,.1);textLines(m,L,cx,y,z,1,0,0,1,C.goldL);
      for(let i=0;i<5;i++)m.box(null,cx-1+i*.5-.08,.95,z-.02,cx-1+i*.5+.08,1.11,z+.02,C.gold);}
    {const t=TAB_R,cx=(t.x0+t.x1)/2,z=t.z+.5+.03;let y=4.15;
      text3d(m,'Ruhmeshalle',cx,y,z,1,0,0,1,fitPx('Ruhmeshalle',3,.06),C.goldL);y-=.5;
      text3d(m,'der Ideen',cx,y,z,1,0,0,1,.05,C.goldL);y-=.55;
      for(let i=0;i<9;i++){const gx=cx+((i%3)-1)*.85,gy=y-Math.floor(i/3)*.6;m.box(null,gx-.32,gy-.46,z-.02,gx+.32,gy,z+.04,WC[i]);text3d(m,String(i+1),gx,gy-.1,z+.045,1,0,0,1,.04,C.dark);}
      text3d(m,'9 Welten',cx,1.35,z,1,0,0,1,.05,C.white);}
    /* Feuerschalen (Ständer; die Flammen flackern beim Zeichnen) */
    for(const[x,z]of BOWLS){m.box(null,x-.4,0,z-.4,x+.4,.15,z+.4,C.iron);m.box(null,x-.1,.15,z-.1,x+.1,1.1,z+.1,C.iron);m.box(null,x-.25,1.05,z-.25,x+.25,1.25,z+.25,C.gold2);
      m.box(null,x-.42,1.25,z-.42,x+.42,1.5,z+.42,C.gold);m.box(null,x-.34,1.48,z-.34,x+.34,1.52,z+.34,[.35,.08,.02]);}
    /* Kronleuchter */
    for(const[x,z,cyR]of CHAND){const y=cyR;m.box(null,x-.05,y+.3,z-.05,x+.05,H,z+.05,C.gold2);m.box(null,x-.25,y,z-.25,x+.25,y+.5,z+.25,C.gold);
      for(let i=0;i<10;i++){const a=i/10*Math.PI*2,cx=x+Math.cos(a)*1.6,czz=z+Math.sin(a)*1.6;m.box(null,cx-.32,y+.05,czz-.32,cx+.32,y+.2,czz+.32,C.gold);
        m.box(null,cx-.06,y+.2,czz-.06,cx+.06,y+.5,czz+.06,C.white);w.box(null,cx-.06,y+.5,czz-.06,cx+.06,y+.75,czz+.06,C.flame2,.95);w.box(null,cx-.18,y+.4,czz-.18,cx+.18,y+.9,czz+.18,C.flame,.18);
        const ia=Math.cos(a)*1.3,ib=Math.sin(a)*1.3;m.box(null,Math.min(x,x+ia)-.04,y+.1,Math.min(z,z+ib)-.04,Math.max(x,x+ia)+.04,y+.16,Math.max(z,z+ib)+.04,C.gold2);}
      m.box(null,x-.15,y-.4,z-.15,x+.15,y,z+.15,C.gold);w.box(null,x-.12,y-.7,z-.12,x+.12,y-.4,z+.12,[1,.4,.3],.85);}
    /* Wandfackeln */
    for(const[sd,u]of[['W',8.5],['W',37],['E',8.5],['E',37],['S',44.5],['S',55.5],['N',43.5],['N',56.5]]){
      wbox(m,sd,u-.08,u+.08,2.3,2.9,0,.3,C.wood);wbox(m,sd,u-.14,u+.14,2.9,3.08,.08,.36,C.gold2);
      wbox(w,sd,u-.1,u+.1,3.08,3.4,.12,.32,C.flame,.9);wbox(w,sd,u-.05,u+.05,3.15,3.6,.17,.27,C.flame2,.95);
      const p=wpt(sd,u,.22);w.box(null,p[0]-.3,2.9,p[1]-.3,p[0]+.3,3.7,p[1]+.3,C.flame,.14);}
    /* Tür in der Südwand */
    wbox(m,'S',48.6,51.4,0,3.4,0,.06,C.dark);wbox(m,'S',48.3,51.7,3.4,3.7,0,.12,C.gold);
    for(const u of[48.3,51.4])wbox(m,'S',u,u+.3,0,3.4,0,.12,C.gold);
    wtext(m,'S','Ausgang',50,4.6,.13,.09,C.goldL);
    /* Gemälde: das Meisterschwert (Westwand) */
    {const u=23.5;wbox(m,'W',u-1.5,u+1.5,1.3,3.7,0,.08,C.gold);wbox(m,'W',u-1.3,u+1.3,1.5,3.5,.08,.1,[.16,.26,.5]);
      wbox(m,'W',u-.07,u+.07,2,3.35,.1,.13,[.85,.93,1]);wbox(m,'W',u-.4,u+.4,1.95,2.05,.1,.14,C.gold);wbox(m,'W',u-.06,u+.06,1.6,1.95,.1,.14,[.45,.28,.14]);
      wtext(m,'W','Mastersword',u,1.44,.11,.025,C.goldL);}
    /* Danke-Brief an der Ostwand */
    {const u=23.5;wbox(m,'E',u-1.3,u+1.3,1.2,3.1,0,.05,C.paper);wbox(m,'E',u-.25,u+.25,2.8,3.15,.05,.08,[.8,.15,.15]);
      wtext(m,'E','Danke!',u,2.62,.06,.06,C.ink);for(let i=0;i<5;i++)wbox(m,'E',u-1,u+1-(i===4?.6:0),1.4+i*.17,1.44+i*.17,.05,.07,[.55,.52,.6]);}
    /* Mitspieler-Schild für Papa */
    {const u=30.5;wbox(m,'E',u-1.6,u+1.6,1.5,2.9,0,.06,C.wood2);wbox(m,'E',u-1.5,u+1.5,1.58,2.82,.06,.09,C.board);
      wtext(m,'E','Mitspieler',u,2.62,.1,.045,C.white);wtext(m,'E',PAPA,u,2.2,.1,.08,C.goldL);}
    /* Pult mit Feder */
    m.box(null,DESK.x-.25,0,DESK.z-.35,DESK.x+.25,.95,DESK.z+.35,C.wood);m.box(null,DESK.x-.35,.95,DESK.z-.45,DESK.x+.35,1.08,DESK.z+.45,C.wood2);
    m.box(null,DESK.x-.2,1.08,DESK.z-.3,DESK.x+.2,1.1,DESK.z+.3,C.paper);
    const fq=M.mul(M.tr(DESK.x,1.1,DESK.z-.15),M.rx(.5));m.box(fq,-.02,0,-.02,.02,.55,.02,C.white);m.box(fq,-.01,.25,-.06,.01,.55,.06,C.white);
    m.box(null,DESK.x-.12,1.1,DESK.z+.08,DESK.x+.02,1.22,DESK.z+.22,C.dark);
  }
  /* Banner einer Welt an der Südseite einer Säule */
  function banner(m,x,z,k){
    const c=WC[k],dk=[c[0]*.55,c[1]*.55,c[2]*.55],z1=z+.06;
    m.box(null,x-1,7.95,z-.05,x+1,8.1,z+.25,C.gold);for(const e of[-1,1])m.box(null,x+e*1.05-.08,7.9,z-.05,x+e*1.05+.08,8.15,z+.27,C.goldL);
    m.box(null,x-.8,3.9,z+.02,x+.8,7.95,z1,c);m.box(null,x-.8,3.9,z1,x-.65,7.95,z1+.02,dk);m.box(null,x+.65,3.9,z1,x+.8,7.95,z1+.02,dk);
    for(let i=0;i<4;i++){const hw=.8-i*.2;m.box(null,x-hw,3.9-(i+1)*.18,z+.02,x+hw,3.9-i*.18,z1,c);}
    m.box(null,x-.5,7.3,z1,x+.5,7.4,z1+.02,C.gold);m.box(null,x-.5,4.4,z1,x+.5,4.5,z1+.02,C.gold);
    text3d(m,String(k+1),x,6.95,z1+.005,1,0,0,1,.16,C.white);
    text3d(m,'Welt',x,5.6,z1+.005,1,0,0,1,.05,C.white);
    const e=M.mul(M.tr(x,4.95,z1+.01),M.rz(Math.PI/4));m.box(e,-.18,-.18,0,.18,.18,.03,C.goldL);
  }
  /* Tafel aus dunklem Stein mit Goldrahmen und Bogen oben */
  function tablet(m,t){
    const z0=t.z,z1=t.z+.5,x0=t.x0,x1=t.x1,cx=(x0+x1)/2;
    m.box(null,x0-.2,0,z0-.15,x1+.2,.5,z1+.15,C.marble2);m.box(null,x0-.22,.45,z0-.17,x1+.22,.55,z1+.17,C.gold);
    m.box(null,x0,.55,z0,x1,4.3,z1,C.board);
    for(let x=x0;x<x1-.01;x+=.3){const d=Math.abs(x+.15-cx)/((x1-x0)/2),y=4.3+.5*Math.sqrt(Math.max(0,1-d*d));m.box(null,x,4.3,z0,Math.min(x1,x+.3),y,z1,C.board);m.box(null,x,y,z0-.03,Math.min(x1,x+.3),y+.1,z1+.03,C.gold);}
    m.box(null,x0-.08,.55,z0-.03,x0+.06,4.4,z1+.03,C.gold);m.box(null,x1-.06,.55,z0-.03,x1+.08,4.4,z1+.03,C.gold);
    m.box(null,x0,.55,z1,x1,.7,z1+.03,C.gold);
  }
  const SHAFT=[[.45,.7,1],[1,.45,.4],[.5,1,.5],[1,.85,.35],[.8,.5,1],[.4,.9,1],[1,.6,.25],[.75,.55,1]];   // Lichtfarben der Fenster (Vorschlag)
  /* Buntglasfenster: Bleirahmen, leuchtende Scheiben in Weltfarben, Lichtstrahl und Farbfleck auf dem Boden */
  function stainedGlass(m,w,sd,uc,wi){
    const hw=1.3,y0=5.2,y1=9.4,arch=u=>y1+.9*Math.sqrt(Math.max(0,1-((u-uc)/hw)**2));
    wbox(m,sd,uc-hw-.2,uc+hw+.2,y0-.25,y0,0,.2,C.gold);
    wbox(m,sd,uc-hw-.2,uc-hw,y0,y1,0,.14,C.gold);wbox(m,sd,uc+hw,uc+hw+.2,y0,y1,0,.14,C.gold);
    const cols=4,cw=2*hw/cols;
    for(let c=0;c<cols;c++){const u0=uc-hw+c*cw,u1=u0+cw,top=arch((u0+u1)/2);
      wbox(m,sd,u0,u1,y0,top,0,.05,[.05,.04,.07]);wbox(m,sd,u0,u1,top,top+.12,0,.14,C.gold);
      for(let y=y0,r=0;y<top-.05;y+=.6,r++){const col=WC[(wi*2+c+r*3)%9];wbox(m,sd,u0+.05,u1-.05,y+.05,Math.min(top,y+.6)-.05,.05,.08,bright(col,1.25));}}
    const mid=SHAFT[wi%SHAFT.length],far=sd==='W'||sd==='E'?7.2:5.5;
    const A=wpt(sd,uc,.2),B=wpt(sd,uc,far),e2=sd==='N'||sd==='S'?[1,0,0]:[0,0,1];
    beam(w,[A[0],7.6,A[1]],[B[0],.05,B[1]],e2,1.15,.9,mid,.09);
    wbox(w,sd,uc-1.4,uc+1.4,.09,.1,far-1.5,far+1.3,mid,.3);
  }
  /* Goldene Statue im Stil der Spielerfigur, mit erhobenem Schwert, Umhang und Krone */
  function statue(m,x,y,z,s){
    const G1=[1,.83,.3],G2=[.93,.68,.18],G3=[.78,.53,.12],G4=[.62,.4,.08],FACE=[1,.88,.48];
    const B=(mm,a,b,c,d,e,f,cl)=>m.box(mm,a*s,b*s,c*s,d*s,e*s,f*s,cl);
    const base=M.tr(x,y,z);
    for(const sd of[-1,1]){
      let a=M.mul(base,M.mul(M.tr(sd*.15*s,.75*s,0),M.rx(sd*.12)));
      B(a,-.125,-.75,-.125,.125,0,.125,G3);B(a,-.135,-.75,-.135,.135,-.6,.17,G4);
      const right=sd<0;a=M.mul(base,M.mul(M.tr(sd*.41*s,1.42*s,0),M.mul(M.rx(right?-2.95:-.15),M.rz(right?.12:-.15))));
      B(a,-.1,-.5,-.1,.1,.06,.1,G2);B(a,-.09,-.68,-.09,.09,-.5,.09,FACE);
      if(right){/* Schwert zeigt in den Himmel: Griff in der Hand, Klinge in Verlängerung des Arms */
        B(a,-.035,-.74,-.035,.035,-.46,.035,G4);B(a,-.05,-.46,-.05,.05,-.4,.05,G1);B(a,-.18,-.8,-.06,.18,-.72,.06,G1);B(a,-.06,-.82,-.065,.06,-.76,.065,[.85,.12,.15]);
        B(a,-.075,-1.95,-.025,.075,-.8,.025,[.86,.95,1]);B(a,-.02,-1.93,-.032,.02,-.82,.032,[1,1,1]);B(a,-.04,-2.05,-.022,.04,-1.95,.022,[.86,.95,1]);
        const t=[0,-2.05*s,0];tip=[a[0]*t[0]+a[4]*t[1]+a[8]*t[2]+a[12],a[1]*t[0]+a[5]*t[1]+a[9]*t[2]+a[13],a[2]*t[0]+a[6]*t[1]+a[10]*t[2]+a[14]];}
    }
    B(base,-.3,.75,-.16,.3,1.5,.16,G1);B(base,-.31,.75,-.17,.31,.85,.17,G4);B(base,-.06,.86,.16,.06,.98,.175,G1);
    B(base,-.34,.3,-.26,.34,1.5,-.17,G3);B(base,-.36,1.38,-.27,.36,1.52,.05,G2);
    B(base,-.26,1.5,-.26,.26,2.02,.26,FACE);
    B(base,-.17,1.74,.26,-.07,1.84,.275,[.32,.2,.05]);B(base,.07,1.74,.26,.17,1.84,.275,[.32,.2,.05]);B(base,-.1,1.6,.26,.1,1.64,.275,G4);
    B(base,-.275,1.9,-.275,.275,2.05,.275,G2);B(base,-.275,1.6,-.275,.275,1.9,-.19,G2);
    B(base,-.29,2.05,-.29,.29,2.17,.29,G1);for(const[cx,cz]of[[-.23,-.23],[.23,-.23],[-.23,.23],[.23,.23],[0,.26],[0,-.26],[-.26,0],[.26,0]])B(base,cx-.05,2.17,cz-.03,cx+.05,2.36,cz+.03,G1);
    B(base,-.05,2.08,.28,.05,2.15,.3,[.85,.12,.15]);
  }
  /* Der besondere Ziegel und die Geheimtür am Haus (Nordwand außen, z = 55) */
  function drawSecret(m){
    const z=BRICK.z;
    if(!D().found){
      m.box(null,BRICK.x-.4,BRICK.y0,z-.05,BRICK.x+.4,BRICK.y1,z,[.93,.72,.42]);
      m.box(null,BRICK.x-.05,BRICK.y0+.15,z-.07,BRICK.x+.05,BRICK.y0+.25,z-.05,C.gold);
      for(const dx of[-.42,.42])m.box(null,BRICK.x+dx-.015,BRICK.y0,z-.055,BRICK.x+dx+.015,BRICK.y1,z-.04,[.35,.25,.15]);
    }else{
      m.box(null,DOOR.x0,0,z-.04,DOOR.x1,DOOR.h,z,C.dark);
      m.box(null,DOOR.x0-.15,0,z-.09,DOOR.x0,DOOR.h+.15,z,C.gold2);m.box(null,DOOR.x1,0,z-.09,DOOR.x1+.15,DOOR.h+.15,z,C.gold2);m.box(null,DOOR.x0-.15,DOOR.h,z-.09,DOOR.x1+.15,DOOR.h+.15,z,C.gold2);
      m.box(null,BRICK.x-.06,DOOR.h+.25,z-.08,BRICK.x+.06,DOOR.h+.37,z-.04,C.gold);
    }
  }
  HOOK.stat.push((m,w,world)=>{if(world===idx)drawRoom(m,w);else if(mainW(world))drawSecret(m);});
  /* Bewegtes Licht (sparsam: etwa 120 kleine Quader pro Bild, dazu kurz der Goldregen) */
  const SPARKS=40,coin=[1,.82,.2],coin2=[.75,.52,.08];
  HOOK.render.push((dyn,dynT)=>{
    if(!inRoom())return;
    const t=G.time,h=G.hash;
    /* schwebende goldene Funken: ein Teil steigt im Lichtstrahl auf, der Rest schwebt durch die Halle */
    for(let i=0;i<SPARKS;i++){let x,y,z;const ph=h(i,11),sp=.5+h(i,13);
      if(i<14){const a=t*.4*sp+i*2.1,r=.5+1.8*h(i,17);x=PED.x+Math.cos(a)*r;z=PED.z+Math.sin(a)*r;y=PED.h+((t*.12*sp+ph)%1)*(HALL_H-PED.h);}
      else{x=42.5+h(i,3)*15+Math.sin(t*.5+i)*.6;z=6+h(i,5)*32+Math.cos(t*.4+i*1.3)*.6;y=1+((t*.05*sp+ph)%1)*9.5;}
      const s=.045+.03*Math.sin(t*5+i*1.7)**2;dynT.box(null,x-s,y-s,z-s,x+s,y+s,z+s,[1,.9,.45],.95);}
    /* pulsierende Runen am Boden */
    for(let i=0;i<RUNES;i++){const a=i/RUNES*Math.PI*2,x=PED.x+Math.cos(a)*(RUNE_R+.55),z=PED.z+Math.sin(a)*(RUNE_R+.55);if(z<ROOM.z0+.8)continue;
      const k=Math.max(0,Math.sin(t*1.8-i*.785));rune(dynT,x,z,a,i,.05,[1,.82,.35],.15+.75*k*k);}
    /* Lichtstrahl atmet, beim Betreten heller */
    const pul=.05+.03*Math.sin(t*1.3)+.25*Math.max(0,1-fxT/2);
    dynT.box(null,PED.x-1.6,PED.h,PED.z-1.6,PED.x+1.6,HALL_H,PED.z+1.6,[1,.95,.7],pul);
    /* Funkeln an der Schwertspitze */
    const tw=.12+.08*Math.sin(t*6);dynT.box(null,tip[0]-tw,tip[1]-tw*2.5,tip[2]-.02,tip[0]+tw,tip[1]+tw*2.5,tip[2]+.02,[1,1,.85],.9);dynT.box(null,tip[0]-tw*2.5,tip[1]-tw,tip[2]-.02,tip[0]+tw*2.5,tip[1]+tw,tip[2]+.02,[1,1,.85],.9);
    /* Flammen der Feuerschalen: Glut, vier flackernde Zungen und ein heller Kern */
    for(let i=0;i<BOWLS.length;i++){const[x,z]=BOWLS[i];
      dynT.box(null,x-.34,1.5,z-.34,x+.34,1.68,z+.34,[1,.35,.05],.9);
      for(let k=0;k<4;k++){const ox=(k&1?.13:-.13),oz=(k&2?.13:-.13),f=Math.sin(t*(9+k*2.3)+i*1.7+k)*.5+.5,hh=.45+.35*f+.1*k%2;
        dynT.box(null,x+ox-.09,1.6,z+oz-.09,x+ox+.09,1.6+hh,z+oz+.09,[1,.5+.15*f,.08],.85);}
      const f=Math.sin(t*13+i)*.5+.5;dynT.box(null,x-.08,1.6,z-.08,x+.08,2.35+.3*f,z+.08,[1,.93,.45],.9);
      dynT.box(null,x-.6,1.5,z-.6,x+.6,2.6,z+.6,[1,.55,.1],.07);}
    /* Goldregen beim Betreten */
    for(const c of rain){const q=M.mul(M.tr(c.x,c.y+.11,c.z),M.ry(c.r));dyn.box(q,-.12,-.12,-.025,.12,.12,.025,coin);dyn.box(q,-.06,-.06,-.03,.06,.06,.03,coin2);}
  });

  /* ================= Fenster ================= */
  G.css('#dvOv{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:14px;background:rgba(10,14,11,.62);overflow:auto;touch-action:manipulation}'+
    '#dvOv .box{background:var(--panel,#24302a);color:var(--paper,#fff);border:3px solid #0b0f0c;border-top:6px solid #f4c430;padding:16px 20px 18px;max-width:min(620px,100%);max-height:92vh;overflow:auto;text-align:left;font:15px var(--f-body,system-ui)}'+
    '#dvOv h2{color:var(--gold,#f4c430);font-size:22px;margin:0 0 8px;text-align:center}#dvOv p{margin:6px 0;line-height:1.4}'+
    '#dvOv ul{margin:4px 0 8px;padding-left:20px;line-height:1.35}#dvOv li i{display:inline-block;width:12px;height:12px;margin-right:6px;border:1px solid #000;vertical-align:-1px}'+
    '#dvOv h3{font-size:15px;color:var(--gold,#f4c430);margin:10px 0 2px}#dvOv .big{font:700 26px var(--f-display,system-ui);color:var(--gold,#f4c430);text-align:center;margin:4px 0 10px;letter-spacing:1px}'+
    '#dvOv .chips{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;margin:8px 0}#dvOv .chips span{min-width:26px;padding:2px 6px;border:2px solid #000;font-weight:700;color:#111;text-align:center}'+
    '#dvOv .btns{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px}#dvOv button{font:700 15px var(--f-body,system-ui);padding:8px 14px}#dvOv button.alt{background:var(--panel-2,#3c4a3c);color:var(--paper,#fff)}'+
    '#dvOv input{width:100%;box-sizing:border-box;font:700 18px var(--f-body,system-ui);padding:8px 10px;margin:6px 0;text-transform:uppercase}'+
    'body.touch #dvOv .box{padding:8px 12px 10px;font-size:12px}body.touch #dvOv h2{font-size:16px}body.touch #dvOv h3{font-size:12px;margin-top:5px}body.touch #dvOv ul{columns:2;column-gap:18px}'+
    'body.touch #dvOv .big{font-size:19px;margin:2px 0 6px}body.touch #dvOv button{font-size:13px;padding:6px 10px}body.touch #dvOv input{font-size:15px;padding:5px 8px}'+
    /* Lichtblitz und großes Banner beim ersten Betreten */
    '#dvFlash{position:fixed;inset:0;z-index:25;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 42%,rgba(255,250,215,.95),rgba(255,205,70,.6) 38%,rgba(255,160,0,0) 78%)}'+
    '#dvFlash.on{animation:dvFl 1.3s ease-out}#dvFlash.big{animation-duration:2.2s}@keyframes dvFl{0%{opacity:0}10%{opacity:1}100%{opacity:0}}'+
    '#dvTitle{position:fixed;left:0;right:0;top:16%;z-index:26;pointer-events:none;text-align:center;padding:0 16px}'+
    '#dvTitle .t{font:700 64px/1.05 var(--f-display,system-ui);color:#ffd84a;letter-spacing:2px;text-shadow:0 5px 0 #6b3d00,0 0 26px rgba(255,200,60,.85),0 8px 18px rgba(0,0,0,.7)}'+
    '#dvTitle .s{margin-top:10px;font:700 26px var(--f-body,system-ui);color:#fff;text-shadow:0 3px 0 #000,0 0 12px rgba(0,0,0,.8)}#dvTitle .s b{color:#ffd84a}'+
    '#dvTitle.on{animation:dvTi 4.2s ease-out forwards}@keyframes dvTi{0%{opacity:0;transform:scale(.55)}12%{opacity:1;transform:scale(1.08)}20%{transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:scale(1.04)}}'+
    'body.touch #dvTitle{top:30%}body.touch #dvTitle .t{font-size:36px;letter-spacing:1px}body.touch #dvTitle .s{font-size:16px;margin-top:6px}');
  const ov=document.createElement('div');ov.id='dvOv';ov.hidden=true;document.body.appendChild(ov);
  let open='';
  function openOv(kind,html){
    if(open)closeOv();
    ov.innerHTML='<div class="box">'+html+'</div>';ov.hidden=false;open=kind;
    if(G.state==='play')G.setState('modal');
  }
  function closeOv(){ov.hidden=true;if(!open)return;open='';ov.innerHTML='';if(G.state==='modal')G.setState('play');}
  ov.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a;
    if(a==='close')closeOv();else if(a==='save')saveName(ov.querySelector('input').value);else if(a==='std')saveName('');else if(a==='ideas')showIdeas();});
  ov.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT'&&e.key==='Enter'){e.preventDefault();saveName(e.target.value);}});
  addEventListener('keydown',e=>{if(open&&e.code==='Escape'){closeOv();e.preventDefault();}});
  const btn=(a,t,alt)=>'<button type="button" data-a="'+a+'"'+(alt?' class="alt"':'')+'>'+t+'</button>';
  function showHonor(){
    const n=G.esc(nameText());
    let h='<h2>Ehrentafel</h2><p style="text-align:center">Erfunden von</p><div class="big">'+G.esc(up(nameText()))+'</div>'+
      '<p>'+n+' hat sich Mastersword vs Zombies ausgedacht: das Schwert, die Zombies, die Bosse und neun Welten.</p><div class="chips">';
    WORLDS.forEach((q,i)=>{h+='<span style="background:'+q[2]+'" title="'+G.esc(q[1])+'">'+(i+1)+'</span>';});
    h+='</div><p style="text-align:center">Danke für so viele tolle Ideen!</p><div class="btns">'+btn('ideas','Alle Ideen ansehen')+btn('close','Schließen',true)+'</div>';
    openOv('honor',h);
  }
  function showIdeas(){
    const n=G.esc(nameText());
    let h='<h2>Ruhmeshalle der Ideen</h2><p>Diese Welten und Ideen hat sich '+n+' ausgedacht:</p><h3>Neun Welten</h3><ul>';
    for(const q of WORLDS)h+='<li><i style="background:'+q[2]+'"></i><b>'+q[0]+':</b> '+G.esc(q[1])+'</li>';
    h+='</ul><h3>Noch mehr Ideen</h3><ul>';for(const t of IDEAS)h+='<li>'+G.esc(t)+'</li>';
    h+='</ul><div class="btns">'+btn('close','Schließen')+'</div>';openOv('ideas',h);
  }
  function showThanks(){
    const n=G.esc(nameText());
    openOv('thanks','<h2>Danke!</h2><p>Liebe Heldin, lieber Held,</p><p>dieses Spiel gibt es, weil '+n+' es sich ausgedacht hat. Die Welten, die Zombies, die Bosse, das Lager und sogar diese geheime Halle stammen aus diesen Ideen.</p>'+
      '<p>Jedes Mal, wenn du einen Zombie besiegst, spielst du ein Stück davon. Danke, '+n+', für so viele tolle Einfälle!</p><p>Und danke an Papa fürs Mitspielen und Mitbauen.</p>'+
      '<div class="btns">'+btn('close','Schließen')+'</div>');
  }
  function showName(){
    openOv('name','<h2>Name am Sockel</h2><p>Schreib hier den Namen des Erfinders. Er steht dann am Sockel der Statue und auf der Ehrentafel.</p>'+
      '<input type="text" maxlength="'+NAME_MAX+'" autocomplete="off" spellcheck="false" value="'+G.esc(name())+'" placeholder="dem Erfinder">'+
      '<div class="btns">'+btn('save','Speichern')+(INVENTOR?btn('std','Zurück zu '+G.esc(INVENTOR),true):'')+btn('close','Abbrechen',true)+'</div>');
    const i=ov.querySelector('input');if(i&&!G.touch)setTimeout(()=>{try{i.focus();i.select();}catch(e){}},30);
  }
  function clean(s){let o='';for(const ch of String(s||'').trim().slice(0,NAME_MAX))if(FONT[up(ch)]!==undefined)o+=ch;return o.replace(/\s+/g,' ').trim();}
  function saveName(v){
    const n=clean(v),d=D();d.name=n&&up(n)!==up(INVENTOR)?n:'';
    closeOv();
    if(inRoom())G.refresh();
    G.toast('Am Sockel steht jetzt: Erfunden von '+up(nameText())+'.');G.save();
    return name();
  }

  /* ================= Sticker und Erfolg ================= */
  try{const A=G.shared.album;if(A&&A.def)A.def('dev_room','Geheimer Raum','#f4c430',false,'Besonderes');}catch(e){err(e);}
  if(G.achDef)G.achDef('dev_found','Geheimraum gefunden','Finde den geheimen Entwickler-Raum',()=>D().visits>=1,2);

  G.shared.devroom={BONUS,CHEST,openChest:openInvChest,chestReady,healAll,weekKey,idx,INVENTOR,BRICK,DOOR,OUT,ROOM,IN,START,PED,DESK,HALL_H,TAB_L,TAB_R,STATUE_S,data:D,name,nameText,enter,leave,reveal,hitBrick,saveName,showName,showIdeas,showThanks,showHonor,close:closeOv,
    get open(){return open;},get inside(){return inRoom();},get knocks(){return knock;},get rain(){return rain.length;},get title(){return !tc.hidden;},get tip(){return tip.slice();}};
});
