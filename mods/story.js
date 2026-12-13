/* Geschichte: In jeder Welt 1 bis 6 sitzt ein Dorfbewohner im Käfig. Befreit wohnt er im Lager und hilft.
   Am Ankunfts-Portal jeder Welt liegt ein Brief der Prinzessin aus Schloss Berzom. */
MVZ.mod('story',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const N=6,TAU=Math.PI*2;
  const hidden=()=>!(G.S.world>=0&&G.S.world<N);

  /* ================= Dorfbewohner (Vorschlag) ================= */
  const C=c=>G.hex(c);
  const SKIN=C('#efc39b'),SKIN2=C('#c98f62'),EYE=[.1,.1,.12];
  const V=[
    {name:'Gregor',job:'der Schmied',hint:'Schmied',home:[2,69.4],
     cage:[[30,46],[34,42],[24,46]],guards:['N','N','N'],
     col:{leg:C('#4a3a2c'),arm:C('#8a5a3a'),body:C('#6b4426'),head:SKIN2},hair:C('#2b1d14'),
     perk:'Deine Schläge machen 5 % mehr Schaden.',
     hello:['Danke, dass du mich gerettet hast! Meine Schmiede-Kunst macht dein Schwert schärfer.','Ein gutes Schwert ist wie ein guter Freund. Pass gut darauf auf.']},
    {name:'Rosa',job:'die Köchin',hint:'Köchin',home:[15.2,54.3],
     cage:[[22,40],[26,38],[18,38]],guards:['E','N','N'],
     col:{leg:C('#3a3550'),arm:C('#c0393b'),body:C('#c0393b'),head:SKIN},hair:C('#8a3b1c'),
     perk:'Jeden Tag gibt sie dir 3 Brote und 1 Steak.',daily:'food',
     hello:['Hunger? Ich koche jeden Tag etwas für dich.','Mit vollem Bauch kämpft es sich besser!']},
    {name:'Fridolin',job:'der Händler',hint:'Händler',home:[17.9,54.3],
     cage:[[42,26],[46,30],[38,22]],guards:['M','E','N'],
     col:{leg:C('#3b3a2a'),arm:C('#2f7a4a'),body:C('#2f7a4a'),head:SKIN},hair:C('#b08a4a'),
     perk:'Du bekommst 8 % mehr Münzen.',
     hello:['Ich kenne alle Händler im Land. Mit mir verdienst du mehr Münzen.','Ein Münzchen hier, ein Münzchen da, und schon ist der Beutel voll!']},
    {name:'Malve',job:'die Heilerin',hint:'Heilerin',home:[10.6,74.2],
     cage:[[46,16],[50,12],[42,20]],guards:['G','G','M'],
     col:{leg:C('#5a4a78'),arm:C('#a58ad0'),body:C('#a58ad0'),head:SKIN},hair:C('#e8e2d0'),
     perk:'Im Lager heilst du viel schneller.',
     hello:['Ruh dich im Lager aus. Hier heilen deine Wunden schneller.','Kräuter, Ruhe und ein Lächeln helfen fast immer.']},
    {name:'Bruno',job:'der Jäger',hint:'Jäger',home:[13.3,77.6],
     cage:[[50,30],[46,34],[50,26]],guards:['T','G'],
     col:{leg:C('#3a3324'),arm:C('#4f6b2f'),body:C('#4f6b2f'),head:SKIN2},hair:C('#5a3a1c'),
     perk:'Jeden Tag gibt er dir 20 Pfeile. Pfeile machen 10 % mehr Schaden.',daily:'arrows',
     hello:['Ruhig zielen, dann treffen. Hier sind Pfeile für dich.','Ich habe schon Spuren vom Drachen gesehen. Nimm viele Pfeile mit.']},
    {name:'Lina',job:'die Gärtnerin',hint:'Gärtnerin',home:[23.2,71.2],
     cage:[[38,38],[46,34],[42,30]],guards:['T','G','G'],
     col:{leg:C('#2f4f8a'),arm:C('#f0d36a'),body:C('#3a62a8'),head:SKIN},hair:C('#d9a03a'),
     perk:'Jeden Tag gibt sie dir 5 Äpfel und 1 Goldapfel.',daily:'fruit',
     hello:['Mein Garten wächst wieder! Nimm dir Obst mit.','Ein Apfel am Tag hält die Zombies fern. Na ja, fast.']}];
  const GUARD_MUL=1.2,GUARD_R=14,SPAWN_R=30,HEAL_LAGER=.02;

  /* ================= Briefe (Vorschlag) ================= */
  const LETTERS=[
    'Lieber Held, ich bin die Prinzessin vom heiligen Schloss Berzom. Der Zombieboss hat das Schloss umzingelt und mich im Turm eingesperrt. Seine Zombies haben auch Leute aus meinem Dorf gefangen. Befreie sie, dann helfen sie dir!',
    'Vom Turm aus habe ich gesehen, dass du schon in Welt 2 bist! Hier wohnt Butterbirne, der erste Bruder des Zombiebosses. Tipp: Neidzombies klauen dein Schwert. Hol es dir einfach wieder.',
    'Die Zombies im Schloss sind ganz aufgeregt, weil du immer näher kommst. Ich freue mich so! Tipp: Mannfreds erzählen Witze, bis du lachen musst. Besiege sie, bevor sie nah genug sind.',
    'Heute habe ich ein Lied über dich gesungen. Die Zombie-Wachen fanden es gar nicht lustig. Tipp: Die Lava hier ist gefährlich. Geh lieber über die Treppe nach oben.',
    'Aus meinem Fenster sehe ich ein riesiges Labyrinth. Du bist schon so weit gekommen! Tipp: Mit der Karte aus dem Shop findest du leichter den Weg.',
    'Der Zombieboss hat noch einen Bruder: einen Drachen, der über der Lava fliegt. Nur Pfeile können ihn treffen. Ich glaube fest an dich. Bald sehen wir uns im Schloss Berzom!'];
  const SIGN='Deine Prinzessin aus Schloss Berzom';

  /* ================= Daten ================= */
  const DEF={freed:[false,false,false,false,false,false],letters:[false,false,false,false,false,false],gift:['','','','','',''],talked:[false,false,false,false,false,false]};
  function data(){
    const d=G.data('story',DEF);
    for(const k of['freed','letters','talked'])if(!Array.isArray(d[k])||d[k].length<N)d[k]=DEF[k].map((v,i)=>!!(Array.isArray(d[k])&&d[k][i]));
    if(!Array.isArray(d.gift)||d.gift.length<N)d.gift=DEF.gift.slice();
    return d;}
  const today=()=>{try{const c=G.shared.clock;if(c&&c.day>0)return 'd'+c.day;}catch(e){}return 'r'+Math.floor(Date.now()/864e5);};

  /* ================= Plätze in der aktuellen Welt ================= */
  let cagePos=null,cageSolid=null,letterPos=null,guardsUp=false,helpT=0,lagerSolids=[];
  const okTile=t=>t==='G'||t==='H'||t==='S';
  function freeOf(x,z,r){for(const s of G.solids){if(s.dead||s.top<1)continue;if(x+r>s.x0&&x-r<s.x1&&z+r>s.z0&&z-r<s.z1)return false;}return true;}
  function pickCage(w,check){
    const list=V[w].cage;
    if(check)for(const c of list){
      const x=c[0],z=c[1],g=G.groundAt(x,z);let ok=g>=0;
      for(const o of[[-1.4,-1.4],[1.4,-1.4],[-1.4,1.4],[1.4,1.4],[0,0]])if(!okTile(G.tileAt(x+o[0],z+o[1]))||Math.abs(G.groundAt(x+o[0],z+o[1])-g)>.2)ok=false;
      if(ok&&freeOf(x,z,1.6))return{x,z};}
    return{x:list[0][0],z:list[0][1]};}
  function pickLetter(){
    const W=G.W;if(!W||!W.portals||!W.portals.length)return null;
    let p=W.portals[0],bd=1e9;if(W.spawn)for(const q of W.portals){const d=Math.hypot(q.x-W.spawn.x,q.z-W.spawn.z);if(d<bd){bd=d;p=q;}}
    const c=p.ax==='z'?[[2.6,2.4],[2.6,-2.4],[-2.6,2.4],[-2.6,-2.4]]:[[2.4,2.6],[2.4,-2.6],[-2.4,2.6],[-2.4,-2.6]];
    for(const o of c){const x=p.x+o[0],z=p.z+o[1];if(x>1&&z>1&&x<G.WX-1&&z<G.WZ-1&&okTile(G.tileAt(x,z))&&G.groundAt(x,z)>=0&&freeOf(x,z,.4))return{x,z};}
    return{x:p.x+c[0][0],z:p.z+c[0][1]};}

  /* ================= Benutzen ================= */
  const IT_CAGE={id:'story-cage',x:0,z:0,r:-1,txt:'',tt:'',use(){tryFree();}};
  const IT_LETTER={id:'story-letter',x:0,z:0,r:-1,txt:'Rechtsklick: Brief aufheben',tt:'Antippen: Brief aufheben',use(){takeLetter();}};
  const IT_V=V.map((v,i)=>({id:'story-v'+i,x:v.home[0],z:v.home[1],r:-1,txt:'Rechtsklick: mit '+v.name+' sprechen',tt:'Antippen: mit '+v.name+' sprechen',use(){talk(i);}}));
  HOOK.interact.push(w=>w>=0&&w<N?[IT_CAGE,IT_LETTER].concat(IT_V):[]);

  function guardsNear(){
    if(!cagePos)return 0;let n=0;const w=G.S.world;
    for(const z of G.zombies)if(z.storyG===w&&!z.dead&&!(z.dying>0)&&Math.hypot(z.x-cagePos.x,z.z-cagePos.z)<GUARD_R)n++;
    return n;}
  function spawnGuards(){
    guardsUp=true;const w=G.S.world,v=V[w];if(!v||!cagePos||G.zombies.length>40)return;
    const g0=G.groundAt(cagePos.x,cagePos.z);
    v.guards.forEach((k,j)=>{
      if(!G.ZT[k])k='N';
      for(let t=0;t<8;t++){const a=j/v.guards.length*TAU+t*.8+.4,x=cagePos.x+Math.cos(a)*3.2,z=cagePos.z+Math.sin(a)*3.2;
        if(!okTile(G.tileAt(x,z))||Math.abs(G.groundAt(x,z)-g0)>.5||!freeOf(x,z,.45))continue;
        const zo=G.spawnFree(k,x,z,GUARD_MUL,{aggro:false,storyG:w});
        if(zo){zo.y=Math.max(0,G.groundAt(x,z));zo.home={x:cagePos.x,z:cagePos.z,count:1,free:true};}
        break;}});}
  function tryFree(){
    const w=G.S.world,d=data();if(hidden()||d.freed[w])return;
    if(!guardsUp)spawnGuards();
    const n=guardsNear();
    if(n>0){G.toast('Besiege erst die Wachen! Noch '+n+(n===1?' Wache.':' Wachen.'));try{G.SND.no();}catch(e){}return;}
    if(mpGate('story:free',[w]))return;   // 13.12.: im Mehrspieler für alle
    free(w);}
  /* 13.12. Mehrspieler (mods/mp.js): Befreit einer einen Dorfbewohner, ist er bei allen befreit (wohnt bei jedem im Lager).
     Wer ihn schon hatte, bekommt als Dank 20 Pass-Punkte und 250 Münzen je Welt-Nummer (Vorschlag). */
  const mpGate=(n,a,o)=>{try{const m=G.shared.mp;return !!(m&&m.gate&&m.gate(n,a,o));}catch(e){return false;}};
  const mpWho=id=>{try{return G.shared.mp.nameOf(id);}catch(e){return'Ein Mitspieler';}};
  (G.mpEvents=G.mpEvents||{})['story:free']={fn:(x,i)=>{const k=x.a[0]|0;if(!V[k])return;
    if(free(k)){if(!i.mine)G.toast(mpWho(i.from)+' hat '+V[k].name+' befreit. Jetzt wohnt '+V[k].name+' auch in deinem Lager!');return;}
    if(i.mine||i.late)return;
    try{if(G.shared.pass&&G.shared.pass.addPoints)G.shared.pass.addPoints(20);}catch(e){}
    const c=250*(k+1);G.addCoins(c);
    G.toast(mpWho(i.from)+' hat '+V[k].name+' befreit. Du hilfst mit: +'+G.fmt(c)+' Münzen und 20 Pass-Punkte.');}};
  function free(i){
    const d=data(),v=V[i];if(!v||d.freed[i])return false;
    d.freed[i]=true;
    let ref=false;
    if(G.S.world===i&&cageSolid){cageSolid.dead=true;ref=true;}
    if(lagerSolids[i]){lagerSolids[i].dead=false;ref=true;}
    if(ref)try{G.refresh();}catch(e){}
    if(G.S.world===i&&cagePos){const y=Math.max(0,G.groundAt(cagePos.x,cagePos.z));G.puff(cagePos.x,1.4+y,cagePos.z,[1,.85,.3],24);G.floatText(cagePos.x,2.6+y,cagePos.z,'Danke!','gain');}
    G.banner(v.name+' ist frei!');
    G.toast(v.name+' '+v.job+' wohnt jetzt in deinem Lager. '+v.perk);
    G.beep(523,.12,'triangle',.06);setTimeout(()=>G.beep(659,.12,'triangle',.06),120);setTimeout(()=>G.beep(784,.25,'triangle',.06),240);
    try{if(G.shared.pass&&G.shared.pass.addPoints)G.shared.pass.addPoints(20);}catch(e){}
    G.save();return true;}

  /* ================= Sprechen im Lager ================= */
  let sayEl=null,sayT=0,sayI=-1;
  G.css('#stSay{position:absolute;left:50%;top:146px;transform:translateX(-50%);width:max-content;max-width:min(560px,64vw);padding:10px 16px;font-size:16px;line-height:1.35;text-align:center;border-color:var(--gold);z-index:5}'+
    '#stSay b{display:block;color:var(--gold);font-size:13px;margin-bottom:3px}#stSay small{display:block;font-size:12px;margin-top:5px;color:#bfe3a0}'+
    'body.touch #stSay{top:98px;max-width:56vw;font-size:12px;padding:6px 10px}body.touch #stSay b,body.touch #stSay small{font-size:10px}');
  function say(i,text,foot){
    if(!sayEl)sayEl=G.hud('<div id="stSay" class="plate" hidden></div>');
    const v=V[i];sayEl.innerHTML='<b>'+G.esc(v.name+' '+v.job)+'</b>'+G.esc(text)+(foot?'<small>'+G.esc(foot)+'</small>':'');
    sayEl.hidden=false;sayT=9;sayI=i;G.beep(440+i*40,.09,'sine',.05,80);}
  function giftReady(i){const v=V[i],d=data();return !!v.daily&&d.freed[i]&&d.gift[i]!==today();}
  function giveGift(i){
    const v=V[i],d=data();let got='';
    if(v.daily==='food'){const a=G.giveFood('brot',3,true),b=G.giveFood('steak',1,true);if(a||b)got=(a?a+' Brot':'')+(a&&b?' und ':'')+(b?b+' Steak':'');}
    else if(v.daily==='arrows'){if(Array.isArray(G.S.arrows)){G.S.arrows[0]=(G.S.arrows[0]||0)+20;try{G.resetSig();}catch(e){}got='20 Pfeile';}}
    else if(v.daily==='fruit'){const a=G.giveFood('obst',5,true),b=G.giveFood('apfel',1,true);if(a||b)got=(a?a+' Äpfel':'')+(a&&b?' und ':'')+(b?'1 Goldapfel':'');}
    if(!got)return '';
    d.gift[i]=today();G.save();return got;}
  function talk(i){
    const d=data(),v=V[i];if(!d.freed[i])return;
    const text=v.hello[d.talked[i]?1+Math.floor(Math.random()*(v.hello.length-1)):0];d.talked[i]=true;
    let foot=v.perk;
    if(v.daily){
      if(giftReady(i)){const got=giveGift(i);
        if(got){foot='Du bekommst: '+got+'. Morgen gibt es wieder etwas.';G.floatText(v.home[0],2.6,v.home[1],'+'+got,'gain');try{G.SND.coin();}catch(e){}}
        else foot='Mach erst Platz in deiner Leiste, dann gebe ich dir etwas.';}
      else foot='Heute hast du schon etwas bekommen. Komm morgen wieder.';}
    {let jt='';try{jt=G.shared.jobs?G.shared.jobs.talk(i):'';}catch(e){console.error(e);}if(jt)foot=jt+(foot?' '+foot:'');}
    say(i,text,foot);}

  /* ================= Briefe ================= */
  let letEl=null,letOpen=false,letFromPlay=false;
  G.css('#stLet{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px}#stLet[hidden]{display:none}'+
    '#stLet .bx{max-width:min(540px,92vw);max-height:92vh;overflow:auto;background:#f3e3bf;color:#3a2a14;border:4px solid #8a6a3a;box-shadow:0 0 0 3px #3a2a14,0 10px 30px rgba(0,0,0,.5);padding:18px 24px;font-size:18px;line-height:1.5;text-align:left}'+
    '#stLet h3{margin:0 0 10px;font:700 15px/1.2 var(--f-display);color:#8a3b1c}#stLet p{margin:0 0 10px}#stLet i{display:block;text-align:right;color:#6b4a24;margin-bottom:12px}'+
    '#stLet button{display:block;margin:0 auto;min-width:160px;min-height:46px;font:700 16px var(--f-display);background:#8a3b1c;color:#fff;border:3px solid #3a2a14;cursor:pointer}'+
    'body.touch #stLet .bx{font-size:15px;padding:10px 16px;line-height:1.38}body.touch #stLet h3{font-size:12px;margin-bottom:6px}body.touch #stLet p{margin-bottom:4px}body.touch #stLet i{margin-bottom:8px}body.touch #stLet button{min-height:42px}');
  function letterBox(){
    if(letEl)return letEl;
    letEl=document.createElement('div');letEl.id='stLet';letEl.hidden=true;
    letEl.innerHTML='<div class="bx"><h3></h3><p></p><i></i><button type="button">Weiter</button></div>';
    document.body.appendChild(letEl);
    const stop=e=>e.stopPropagation();
    for(const ev of['mousedown','mouseup','click','touchstart','touchend','touchmove','pointerdown','pointerup','contextmenu'])letEl.addEventListener(ev,stop);
    letEl.querySelector('button').addEventListener('click',e=>{e.preventDefault();closeLetter();});
    return letEl;}
  function openLetter(i){
    if(!LETTERS[i])return;
    const e=letterBox();
    e.querySelector('h3').textContent='Brief der Prinzessin · '+(i+1)+' von '+N;
    e.querySelector('p').textContent=LETTERS[i];e.querySelector('i').textContent=SIGN;
    letFromPlay=G.state==='play';if(letFromPlay)G.setState('modal');
    e.hidden=false;letOpen=true;
    try{e.querySelector('button').focus({preventScroll:true});}catch(er){}}
  function closeLetter(){
    if(!letEl||!letOpen)return;letEl.hidden=true;letOpen=false;
    if(letFromPlay&&G.state==='modal')G.setState('play');letFromPlay=false;}
  window.addEventListener('keydown',e=>{if(!letOpen)return;if(e.code==='Escape'||e.code==='Enter'||e.code==='Space'||e.code==='KeyE'){closeLetter();e.preventDefault();e.stopImmediatePropagation();}},true);
  function giveLetter(i){
    const d=data();if(!(i>=0&&i<N))return false;const first=!d.letters[i];d.letters[i]=true;
    if(first){G.beep(880,.1,'sine',.05);setTimeout(()=>G.beep(1175,.18,'sine',.05),100);}
    G.save();openLetter(i);return first;}
  function takeLetter(){const w=G.S.world;if(hidden()||data().letters[w]||G.state!=='play')return;giveLetter(w);}

  /* ================= Hooks ================= */
  HOOK.solids.push((add,w)=>{
    cagePos=null;cageSolid=null;letterPos=null;lagerSolids=[];
    if(!(w>=0&&w<N))return;
    const d=data();
    cagePos=pickCage(w,true);
    if(!d.freed[w])cageSolid=add(cagePos.x-.95,cagePos.z-.95,cagePos.x+.95,cagePos.z+.95,2.7);
    V.forEach((v,i)=>{const s=add(v.home[0]-.3,v.home[1]-.3,v.home[0]+.3,v.home[1]+.3,2.1);if(s){s.dead=!d.freed[i];lagerSolids[i]=s;}});
    letterPos=pickLetter();});
  HOOK.world.push(()=>{guardsUp=false;helpT=0;if(sayEl)sayEl.hidden=true;sayT=0;});
  HOOK.reset.push(()=>{guardsUp=false;});
  HOOK.death.push(()=>{if(sayEl)sayEl.hidden=true;sayT=0;});

  const yaws=V.map(()=>0);
  HOOK.update.push(dt=>{
    const w=G.S.world;
    if(hidden()){IT_CAGE.r=IT_LETTER.r=-1;for(const it of IT_V)it.r=-1;return;}
    const d=data();
    /* Käfig */
    if(cagePos&&!d.freed[w]){
      const v=V[w],dist=Math.hypot(P.x-cagePos.x,P.z-cagePos.z);
      IT_CAGE.x=cagePos.x;IT_CAGE.z=cagePos.z;IT_CAGE.r=2.9;
      IT_CAGE.txt='Rechtsklick: '+v.name+' befreien';IT_CAGE.tt='Antippen: '+v.name+' befreien';
      if(!guardsUp&&dist<SPAWN_R)spawnGuards();
      helpT-=dt;if(dist<18&&helpT<=0){helpT=5;G.floatText(cagePos.x,2.9+Math.max(0,G.groundAt(cagePos.x,cagePos.z)),cagePos.z,'Hilfe!','hs');}
    }else IT_CAGE.r=-1;
    /* Brief */
    if(letterPos&&!d.letters[w]){
      IT_LETTER.x=letterPos.x;IT_LETTER.z=letterPos.z;IT_LETTER.r=2.4;
      if(G.state==='play'&&Math.hypot(P.x-letterPos.x,P.z-letterPos.z)<.9)takeLetter();
    }else IT_LETTER.r=-1;
    /* Dorfbewohner im Lager */
    V.forEach((v,i)=>{const it=IT_V[i];it.r=d.freed[i]?2.6:-1;
      if(!d.freed[i])return;const dx=P.x-v.home[0],dz=P.z-v.home[1];
      if(dx*dx+dz*dz<81){let t=Math.atan2(dx,dz)-yaws[i];while(t>Math.PI)t-=TAU;while(t<-Math.PI)t+=TAU;yaws[i]+=t*Math.min(1,dt*4);}});
    if(sayT>0){sayT-=dt;const v=V[sayI];if(sayT<=0||!v||Math.hypot(P.x-v.home[0],P.z-v.home[1])>7){sayT=0;if(sayEl)sayEl.hidden=true;}}
    /* Vorteile */
    if(d.freed[0])MOD.pDmg*=1.05;
    if(d.freed[2])MOD.coins*=1.08;
    if(d.freed[4]&&MOD.bow)MOD.bow*=1.1;
    if(d.freed[3]&&!(G.shared.modes&&G.shared.modes.noHeal())&&G.inLager(P.x,P.z)){const mx=G.maxHp();if(G.S.hp>0&&G.S.hp<mx)G.S.hp=Math.min(mx,G.S.hp+mx*HEAL_LAGER*dt);}
  });

  HOOK.hud.push(st=>{
    if(hidden()||!cagePos)return;const d=data(),w=G.S.world;if(d.freed[w])return;
    if(Math.hypot(P.x-cagePos.x,P.z-cagePos.z)<SPAWN_R){const n=guardsNear();st.push(V[w].name+' im Käfig'+(n?' · Wachen: '+n:' · Käfig öffnen!'));}});

  /* ================= Zeichnen ================= */
  const IRON=[.3,.31,.34],IRON2=[.22,.23,.26],WOOD=[.42,.29,.16],PAPER=[.96,.9,.74],PAPER2=C('#d8c49a'),RIBBON=[.78,.15,.17],GOLD=[1,.85,.2];
  function cage(dyn,x,z,y,open){
    const h=.9,H=2.5,b=.05;
    dyn.box(null,x-h-.08,y,z-h-.08,x+h+.08,y+.14,z+h+.08,WOOD);
    dyn.box(null,x-h-.08,y+H,z-h-.08,x+h+.08,y+H+.14,z+h+.08,IRON2);
    for(const sx of[-1,1])for(const sz of[-1,1])dyn.box(null,x+sx*h-.08,y,z+sz*h-.08,x+sx*h+.08,y+H,z+sz*h+.08,IRON2);
    for(let k=1;k<6;k++){const o=-h+k*h*2/6;
      dyn.box(null,x+o-b,y+.14,z-h-b,x+o+b,y+H,z-h+b,IRON);
      dyn.box(null,x-h-b,y+.14,z+o-b,x-h+b,y+H,z+o+b,IRON);
      dyn.box(null,x+h-b,y+.14,z+o-b,x+h+b,y+H,z+o+b,IRON);
      if(!open)dyn.box(null,x+o-b,y+.14,z+h-b,x+o+b,y+H,z+h+b,IRON);}
    if(!open){dyn.box(null,x-h,y+1.2,z+h-.07,x+h,y+1.3,z+h+.07,IRON);dyn.box(null,x-.12,y+1.05,z+h+.05,x+.12,y+1.35,z+h+.14,GOLD);}
    else{const m=M.mul(M.tr(x+h,y,z+h),M.ry(1.9));dyn.box(m,-.05,.14,0,.05,H,h*2,IRON);dyn.box(m,-.06,1.2,0,.06,1.3,h*2,IRON);}
  }
  function face(i){
    const v=V[i],hair=v.hair;
    return (mesh,b,s,al)=>{
      mesh.box(b,-.16*s,1.74*s,.26*s,-.07*s,1.82*s,.275*s,EYE,al);mesh.box(b,.07*s,1.74*s,.26*s,.16*s,1.82*s,.275*s,EYE,al);
      mesh.box(b,-.07*s,1.6*s,.26*s,.07*s,1.63*s,.275*s,[.55,.25,.2],al);
      mesh.box(b,-.28*s,1.92*s,-.28*s,.28*s,2.06*s,.28*s,hair,al);mesh.box(b,-.28*s,1.5*s,-.28*s,.28*s,1.95*s,-.2*s,hair,al);
      const xm=G.S.xmas;
      if(i===0){mesh.box(b,-.2*s,1.5*s,.24*s,.2*s,1.6*s,.3*s,hair,al);mesh.box(b,-.31*s,.78*s,.15*s,.31*s,1.35*s,.2*s,C('#3a2a1c'),al);
        mesh.box(b,.48*s,.55*s,.05*s,.56*s,1.05*s,.13*s,WOOD,al);mesh.box(b,.4*s,1.0*s,-.04*s,.64*s,1.16*s,.22*s,[.45,.46,.5],al);}
      if(i===1){mesh.box(b,-.25*s,.78*s,.15*s,.25*s,1.4*s,.2*s,[.97,.97,.95],al);if(!xm){mesh.box(b,-.24*s,2.06*s,-.24*s,.24*s,2.2*s,.24*s,[.97,.97,.95],al);mesh.box(b,-.3*s,2.2*s,-.3*s,.3*s,2.45*s,.3*s,[.97,.97,.95],al);}}
      if(i===2){mesh.box(b,.3*s,.7*s,-.22*s,.48*s,1.0*s,.18*s,C('#8a5a2a'),al);if(!xm){mesh.box(b,-.38*s,2.06*s,-.38*s,.38*s,2.1*s,.38*s,C('#e0b23a'),al);mesh.box(b,-.24*s,2.1*s,-.24*s,.24*s,2.3*s,.24*s,C('#e0b23a'),al);}}
      if(i===3){mesh.box(b,-.3*s,.2*s,-.18*s,.3*s,.8*s,.18*s,v.col.body,al);if(!xm)for(let k=0;k<5;k++){const a=k/5*TAU;mesh.box(b,(Math.sin(a)*.25-.05)*s,2.04*s,(Math.cos(a)*.25-.05)*s,(Math.sin(a)*.25+.05)*s,2.13*s,(Math.cos(a)*.25+.05)*s,k%2?C('#f06aa0'):C('#fff27a'),al);}}
      if(i===4){mesh.box(b,-.05*s,.8*s,-.24*s,.05*s,1.6*s,-.18*s,WOOD,al);mesh.box(b,-.3*s,1.0*s,-.22*s,.3*s,1.06*s,-.17*s,WOOD,al);if(!xm){mesh.box(b,-.34*s,2.04*s,-.34*s,.34*s,2.1*s,.34*s,C('#5a3a1c'),al);mesh.box(b,-.22*s,2.1*s,-.22*s,.22*s,2.26*s,.22*s,C('#5a3a1c'),al);}}
      if(i===5){mesh.box(b,-.22*s,1.1*s,.15*s,-.12*s,1.5*s,.2*s,C('#3a62a8'),al);mesh.box(b,.12*s,1.1*s,.15*s,.22*s,1.5*s,.2*s,C('#3a62a8'),al);
        if(!xm){mesh.box(b,-.42*s,2.04*s,-.42*s,.42*s,2.09*s,.42*s,C('#e6cf7a'),al);mesh.box(b,-.24*s,2.09*s,-.24*s,.24*s,2.24*s,.24*s,C('#e6cf7a'),al);}}
    };}
  const FACES=V.map((v,i)=>face(i));
  HOOK.render.push((dyn,dynT)=>{
    if(hidden())return;const d=data(),w=G.S.world,t=G.time;
    /* Käfig mit Gefangenem */
    if(cagePos&&Math.hypot(P.x-cagePos.x,P.z-cagePos.z)<95){
      const y=Math.max(0,G.groundAt(cagePos.x,cagePos.z)),fr=d.freed[w];
      cage(dyn,cagePos.x,cagePos.z,y,fr);
      if(!fr){const wave=Math.sin(t*5)*.4,yaw=Math.atan2(P.x-cagePos.x,P.z-cagePos.z);
        G.biped(dyn,cagePos.x,y+.14,cagePos.z,yaw,.85,V[w].col,0,-2.6+wave,-2.6-wave,FACES[w]);}}
    /* Brief am Boden */
    if(letterPos&&!d.letters[w]&&Math.hypot(P.x-letterPos.x,P.z-letterPos.z)<80){
      const x=letterPos.x,z=letterPos.z,y=Math.max(0,G.groundAt(x,z)),m=M.mul(M.tr(x,y+.1,z),M.ry(.6));
      dyn.box(m,-.3,-.07,-.07,.3,.07,.07,PAPER);dyn.box(m,-.34,-.09,-.09,-.26,.09,.09,PAPER2);dyn.box(m,.26,-.09,-.09,.34,.09,.09,PAPER2);
      dyn.box(m,-.05,-.08,-.08,.05,.08,.08,RIBBON);
      const by=y+1.3+Math.sin(t*3)*.15;
      dyn.box(null,x-.08,by+.25,z-.08,x+.08,by+.65,z+.08,GOLD);dyn.box(null,x-.08,by,z-.08,x+.08,by+.15,z+.08,GOLD);
      dynT.box(null,x-.35,y,z-.35,x+.35,y+.9,z+.35,[1,.9,.5],.18);}
    /* Dorfbewohner im Lager */
    if(Math.hypot(P.x-14,P.z-66)<90)V.forEach((v,i)=>{if(!d.freed[i])return;
      const bob=Math.sin(t*1.3+i)*.06;
      G.biped(dyn,v.home[0],0,v.home[1],yaws[i],1,v.col,0,bob,-bob,FACES[i]);
      if(giftReady(i)){const y=2.75+.1*Math.sin(t*3+i);dyn.box(null,v.home[0]-.12,y,v.home[1]-.12,v.home[0]+.12,y+.24,v.home[1]+.12,GOLD);}});
  });

  /* ================= Inventar ================= */
  const hexOf=c=>'#'+c.map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');
  G.invTab({id:'story',label:'Geschichte',render(){
    const d=data();let h=G.grp('Dorfbewohner ('+d.freed.filter(Boolean).length+' von '+N+' befreit)');
    V.forEach((v,i)=>{
      if(d.freed[i])h+=G.row(true,G.swt(hexOf(v.col.body)),G.esc(v.name+' '+v.job),G.esc(v.perk)+(v.daily?(giftReady(i)?' Heute wartet etwas auf dich.':' Heute schon abgeholt.'):''),'<span class="pr">im Lager</span>');
      else h+=G.row(false,G.swt('#3a3a3a'),'Unbekannt ('+v.hint+')','Gefangen in Welt '+(i+1)+'. Besiege die Wachen und öffne den Käfig.','');});
    h+=G.grp('Briefe der Prinzessin ('+d.letters.filter(Boolean).length+' von '+N+')');
    for(let i=0;i<N;i++){
      if(d.letters[i])h+=G.row(true,G.swt('#f3e3bf'),'Brief '+(i+1),G.esc(LETTERS[i].slice(0,56))+' …',G.act('Lesen','story:read:'+i));
      else h+=G.row(false,G.swt('#3a3a3a'),'Brief '+(i+1),'Liegt am Portal in Welt '+(i+1)+'.','');}
    return h;}});
  HOOK.shopAct.push((k,a)=>{if(k!=='story')return false;if(a[1]==='read')openLetter(+a[2]);return true;});

  /* ================= Erfolge (Vorschlag) ================= */
  G.achDef('story_first','Retter','Befreie einen Dorfbewohner aus dem Käfig',()=>data().freed.some(Boolean),1);
  G.achDef('story_all','Das Dorf lebt','Befreie alle sechs Dorfbewohner',()=>data().freed.every(Boolean),4);
  G.achDef('story_letters','Brieffreund','Sammle alle sechs Briefe der Prinzessin',()=>data().letters.every(Boolean),2);

  /* ================= Für andere Mods und Tests ================= */
  function goal(){
    try{
      const w=G.S.world;if(hidden())return null;const d=data();
      if(!d.letters[w]&&letterPos)return{txt:'Lies den Brief der Prinzessin am Portal',x:letterPos.x,z:letterPos.z};
      if(!d.freed[w]&&G.S.level>=(G.WORLD_LV[w]||1)){const c=cagePos||pickCage(w,false);return{txt:'Befreie '+V[w].name+' aus dem Käfig',x:c.x,z:c.z};}
      for(let i=0;i<N;i++)if(giftReady(i))return{txt:V[i].name+' hat im Lager etwas für dich',x:V[i].home[0],z:V[i].home[1]};
    }catch(e){}
    return null;}
  G.shared.story={
    get villagers(){const d=data();return V.map((v,i)=>({name:v.name,job:v.job,world:i,perk:v.perk,freed:!!d.freed[i],home:{x:v.home[0],z:v.home[1]}}));},
    get letters(){const d=data();return LETTERS.map((t,i)=>({text:t,got:!!d.letters[i]}));},
    get cage(){return cagePos;},get letterPos(){return letterPos;},get guards(){return guardsNear();},get open(){return letOpen;},
    free,tryFree,giveLetter,goal,read:openLetter,close:closeLetter,talk,spawnGuards,giftReady,V,LETTERS,data};
});
