/* Der alte Zauberer steht im Lager und gibt Tipps zu allem, was es im Spiel gibt. */
MVZ.mod('wizard',function(G){
  'use strict';
  const {HOOK,M,P}=G;
  const X=16,Z=60.6,NAME='Der alte Zauberer',SHOW=11;
  const COL={leg:[.4,.42,.5],arm:[.47,.49,.58],body:[.47,.49,.58],head:[.91,.76,.62]};
  const ROBE=[.47,.49,.58],DARK=[.34,.36,.45],WHITE=[.95,.95,.93],WOOD=[.45,.3,.16],GEM=[.45,.8,1];
  let yaw=0,talkT=0,el=null,met=false;

  /* Tipps. when() blendet Tipps aus, deren Teil des Spiels nicht geladen ist. */
  const sh=G.shared,tch=()=>G.touch;
  const TIPS=[
    {t:()=>'Ziele beim Schlag auf den Kopf. Ein Kopftreffer macht anderthalbmal so viel Schaden und bringt mehr XP.'},
    {t:()=>'Besiege Zombies schnell hintereinander. Jede Serie bringt mehr XP, bis zum Dreifachen.'},
    {t:()=>tch()?'Mit den Pfeil-Knöpfen weichst du aus. Wer nicht getroffen wird, bekommt Bonus-XP.':'Mit A+E oder D+E weichst du aus. Wer nicht getroffen wird, bekommt Bonus-XP.'},
    {t:()=>'Der Zaun schützt das Lager. Zombies, die am Zaun sterben, geben aber keine XP. Nur ihre Münzen bleiben draußen liegen.'},
    {t:()=>'Deine Tasche fasst nur begrenzt viele Münzen. Im Shop gibt es größere.'},
    {t:()=>'Stirbst du, bleiben Münzen, Schwert und Essen bei deiner Leiche liegen. Lauf hin und hol sie dir zurück.'},
    {t:()=>(tch()?'Mit dem Knopf „Inv“':'Mit I oder Tab')+' öffnest du dein Inventar. Alte Waffen kannst du dort verkaufen oder in Splitter zerlegen.'},
    {t:()=>'Splitter brauchst du für die VIP-Stufen 2 und 3. Du bekommst sie durchs Zerlegen und für Erfolgspunkte.'},
    {t:()=>'Für Erfolge gibt es Erfolgspunkte. Im Shop unter „Erfolgspunkte“ kaufst du damit Dinge, die für immer bleiben, auch zusätzliche Slots.',when:()=>sh.perks},
    {t:()=>'Schriftrollen wirken nur 60 Sekunden. Kombiniere zwei gleiche im Inventar, dann ist die neue Rolle dreimal so viel wert.',when:()=>sh.scrolls},
    {t:()=>'Mit Verstärkungssteinen machst du Waffen und Rüstung stärker. Vorsicht: Einer von vier Versuchen geht schief, und dann zerbricht das Teil.',when:()=>sh.forge},
    {t:()=>'Verstärkte Rüstung gibt Elementarwiderstand. Ab 40 hältst du leichte Kälte und Hitze aus, ab 100 jedes Wetter.',when:()=>sh.forge},
    {t:()=>'Auf jeder Karte steht ein Riesen-Spawner mit rotem Kristall. Er hält 25-mal so viel aus, gibt aber auch 25-mal so viel Belohnung.'},
    {t:()=>'Hörst du ein schäbiges Lachen? Dann ist ein Zombie-Goblin da. Schlag ihn schnell: Bei jedem Treffer fällt Gold.',when:()=>sh.goblin},
    {t:()=>'An den Portalen reist du in andere Welten. Welt 2 gibt es ab Level '+G.WORLD_LV[1]+', Welt 3 ab Level '+G.WORLD_LV[2]+'.'},
    {t:()=>(tch()?'Mit dem Knopf „Sicht“':'Mit V')+' wechselst du die Ansicht und siehst dich selbst von hinten oder von vorne.'},
    {t:()=>'Ein Bogen trifft aus der Ferne. Halte den Schuss, bis der Bogen gespannt ist. Bessere Pfeile machen mehr Schaden.'},
    {t:()=>'Zauberbücher fallen selten von Normalozombies. Ihre Wirkung bleibt für immer.'},
    {t:()=>'An der Münz-Kiste im Lager arbeiten Männchen für dich. Je mehr du einstellst, desto mehr Münzen bekommst du.'},
    {t:()=>'Unter den Bäumen liegen manchmal Äpfel. Sie heilen dich ein wenig.'},
    {t:()=>'Nachts schlagen Zombies zweieinhalbmal so hart zu. Jede fünfte Nacht ist Blutmond: Um Mitternacht stehen alle besiegten Zombies wieder auf.',when:()=>sh.clock},
    {t:()=>'Achte auf das Thermometer. Mit falscher Kleidung bist du nur halb so stark und verlierst Leben. Im Haus bist du sicher.',when:()=>sh.weather},
    {t:()=>'Manchmal verirrt sich ein Wanderer. Bring ihn sicher ins Lager, dann arbeitet er bei deinen Männchen im Lager.',when:()=>sh.events},
    {t:()=>'Schafe geben Wolle für Kleidung, Kühe geben Fleisch zum Braten.',when:()=>sh.pets},
    {t:()=>'Im Haus kannst du schlafen. Aus Getreide vom Feld wird Mehl, und aus Mehl backst du Brot.',when:()=>sh.house},
    {t:()=>'Zerstörst du in Welt 2 alle Spawner, erscheint ein Mini-Boss. Er ist langsam, wirft aber mit Leichen. Weich den roten Kreisen am Boden aus.',when:()=>sh.boss},
    {t:()=>'Mit einer Angel aus dem Shop fängst du Fische. Zombiefische platschen laut und locken hungrige Zombies an.',when:()=>sh.fishing},
    {t:()=>'Besiegte Zombies bleiben bis zum Morgen liegen. Nachts stehen aus den Leichen Skelette auf.',when:()=>sh.corpses},
    {t:()=>'Welt 4 gibt es ab Level '+G.WORLD_LV[3]+'. Dort ist die Lava tödlich, und Geisterzombies werden immer wieder unsichtbar. Über die Treppe kommst du auf die zweite Etage und über die Brücke weiter.',when:()=>G.WORLDS[3]},
    {t:()=>'Welt 5 ist ein Labyrinth aus Steinmauern, ab Level '+G.WORLD_LV[4]+'. Kauf dir im Shop die Karte, dann findest du den Weg. Die Big Zombies dort halten viel aus.',when:()=>G.WORLDS[4]},
    {t:()=>'In Welt 6 warten drei Zombiebosse, jeder auf seiner Insel. Sie rufen Big Zombies zu Hilfe. Pass auf den schmalen Wegen auf: Lava ist tödlich.',when:()=>G.WORLDS[5]},
    {t:()=>'Mit R isst du etwas aus deiner Leiste, ohne das Schwert wegzustecken. Am Handy gibt es dafür den Knopf „Essen“.'},
    {t:()=>'Der Zombie-Drache in Welt 6 fliegt zu hoch für dein Schwert. Nur Pfeile können ihn verletzen.',when:()=>sh.dragon},
    {t:()=>'Bevor du nach Welt 4 darfst, musst du das Lager in Welt 3 verteidigen. Blas dafür ins Signalhorn im Lager. Fällt das Haus, hast du verloren.',when:()=>sh.defense},
    {t:()=>'Mit einem Schild wehrst du einfache Angriffe und Spucke von vorne ab. Zombie-Häuser kannst du zerstören, dann kommen keine Spucker mehr heraus.',when:()=>sh.shield},
    {t:()=>'Im Shop gibt es Eier. Näh eine Schafsdecke aus Wolle, leg sie aufs Bett und die Eier darunter. Nach drei Tagen schlüpfen Tiere, die du füttern musst.',when:()=>sh.eggs},
    {t:()=>'Zombie-Schriftrollen sind sehr selten. Mit vier Stück rufst du den Riesen-Kevin. Er flieht dreimal in eine andere Welt, bevor du ihn besiegen kannst.',when:()=>sh.kevin},
    {t:()=>'Im Lager steht eine Truhe unter einem lila Dach. Jeden Tag liegt etwas Neues drin, und jeden siebten Tag ist sie dreimal so voll.',when:()=>sh.progress},
    {t:()=>'Im Inventar unter „Heute“ stehen jeden Tag drei Aufgaben. Wer alle drei schafft, bekommt einen Erfolgspunkt.',when:()=>sh.progress},
    {t:()=>'Jede besiegte Zombie-Sorte füllt eine Seite in deinem Lexikon. Dort steht auch, was gegen sie hilft.',when:()=>sh.progress},
    {t:()=>'Ab Level 100 kannst du wiedergeboren werden: zurück auf Level 1, dafür mit einem Stern und für immer stärker.',when:()=>sh.progress},
    {t:()=>'In Welt 6 wartet ein Zombie-Drache, sobald alle drei Zombiebosse besiegt sind. Nur Pfeile verletzen ihn, also nimm viele mit!',when:()=>sh.dragon},
    {t:()=>'Im Shop gibt es den Reiter Lager. Bau dir Pfeiltürme, sie schießen von selbst auf Zombies, die dich angreifen.',when:()=>sh.camp},
    {t:()=>'Stell eine Eisfalle in die Mitte vor das Tor und Stacheln daneben. Dann stehen die Zombies still, wo es wehtut.',when:()=>sh.camp},
    {t:()=>'Im Shop gibt es den Reiter Held: Such dir einen Helden aus, die erste Wahl kostet nichts.',when:()=>sh.classes},
    {t:()=>'Triff und besiege Zombies, dann füllt sich deine Super-Leiste. Ist sie voll, drück X oder tipp auf Super.',when:()=>sh.classes},
    {t:()=>'Im Lager steht ein Tor zur Arena. Dort überlebst du zehn Minuten und sammelst Karten, die dich stärker machen. Du verlierst dort nichts.',when:()=>sh.arena},
    {t:()=>'Im Inventar unter Pass warten Belohnungen auf dich. Pass-Punkte bekommst du einfach fürs Spielen.',when:()=>sh.pass},
    {t:()=>'Drück die Taste B, dann tanzt dein Held. Am Handy tippst du auf den Knopf Tanz.',when:()=>sh.pass},
    {t:()=>'In Welt 1, 2 und 3 gibt es je eine dunkle Höhle mit zwei Fackeln, weit weg vom Lager am anderen Ende der Welt. Drinnen warten Rätsel, ein Wächter und eine Schatzkiste mit einem Herzstein.',when:()=>sh.dungeon},
    {t:()=>'Im Verlies zeigen bunte Steine an der Wand die Reihenfolge der Schalter. Weich den roten Zeichen des Wächters aus!',when:()=>sh.dungeon},
    {t:()=>'An der Werkbank im Lager gibt es Spitzhacken: Damit holst du draußen Stein, Eisen, Gold und Kristall aus den Brocken.',when:()=>sh.mining},
    {t:()=>'Aus Stein machst du Steinblöcke und baust mit Taste G Mauern. Aber sperr dich nicht ein, sonst reißen die Zombies sie ein.',when:()=>sh.mining},
    {t:()=>'Aus Begleiter-Eiern im Shop schlüpfen Tiere, die dir helfen. Zwei gleiche kannst du im Inventar unter Tiere zu einem stärkeren verschmelzen.',when:()=>sh.companions},
    {t:()=>tch()?'Mit einem Pferd aus dem Shop bist du viel schneller. Tipp auf den Knopf Reiten zum Auf- und Absteigen.':'Mit einem Pferd aus dem Shop bist du viel schneller. Mit der Taste H steigst du auf und ab.',when:()=>sh.mount}];
  TIPS.push({t:()=>'Ein Geheimnis der Magie: Feuer auf einen gefrorenen Zombie macht eine Dampf-Explosion. Und ein Blitz trifft nasse Zombies doppelt, zum Beispiel bei Regen.',when:()=>sh.magie&&sh.magie.data().stab});   /* magie */
  TIPS.push({t:()=>'Psst. Hinter dem Haus im Lager gibt es einen Ziegel, der anders aussieht. Man sagt, wer dreimal anklopft, findet etwas Besonderes.',when:()=>sh.devroom&&!(G.data('devroom').found)});
  const tips=()=>TIPS.filter(t=>!t.when||t.when());
  const data=()=>G.data('wizard',{i:0,met:false});

  G.css('#wiz{position:absolute;left:50%;top:146px;transform:translateX(-50%);width:max-content;max-width:min(600px,64vw);padding:10px 16px;font-size:16px;line-height:1.35;text-align:center;border-color:var(--gold);z-index:5}'+
    '#wiz b{display:block;color:var(--gold);font-size:13px;margin-bottom:3px}#wiz small{display:block;opacity:.7;font-size:12px;margin-top:5px}'+
    'body.touch #wiz{top:98px;max-width:52vw;font-size:12px;padding:6px 10px}body.touch #wiz b,body.touch #wiz small{font-size:10px}');
  function panel(){if(!el)el=G.hud('<div id="wiz" class="plate" hidden></div>');return el;}
  function say(head,text,foot){const e=panel();e.innerHTML='<b>'+G.esc(head)+'</b>'+G.esc(text)+(foot?'<small>'+G.esc(foot)+'</small>':'');e.hidden=false;talkT=SHOW;G.beep(520,.09,'sine',.05,90);setTimeout(()=>G.beep(700,.12,'sine',.05,60),90);}
  function speak(){
    const d=data(),list=tips();
    try{const mg=sh.magie&&sh.magie.wizardTalk&&sh.magie.wizardTalk(d.met);if(mg){if(!d.met){d.met=true;met=true;}say(mg[0],mg[1],mg[2]);return;}}catch(e){console.error('Mod-Fehler',e);}   /* magie: Zauberstab ab Level 10 (mods/magie.js) */
    if(!d.met){d.met=true;met=true;say(NAME,'Sei gegrüßt, junger Held. Ich kenne viele Geheimnisse dieser Welt. Sprich mich an, wann immer du einen Rat brauchst.',tch()?'Tipp mich nochmal an für den ersten Tipp.':'Sprich mich nochmal an für den ersten Tipp.');return;}
    if(sh.tales&&sh.tales.pending()){const t=sh.tales.tell();say(t[0],t[1],t[2]);return;}   // Tagesgeschichte (mods/tales.js)
    const i=d.i%list.length;d.i=i+1;
    say(NAME+' · Tipp '+(i+1)+' von '+list.length,list[i].t(),d.i>=list.length?'Das war der letzte Tipp. Danach fange ich wieder von vorne an.':'Sprich mich nochmal an für den nächsten Tipp.');}

  const noL=()=>!!(G.W&&G.W.noLager); /* 5.12.: nicht auf der Party-Insel (kein Lager) */
  HOOK.interact.push(()=>noL()?[]:[{id:'wizard',x:X,z:Z,r:3.2,txt:'Rechtsklick: mit dem Zauberer sprechen',tt:'Antippen: mit dem Zauberer sprechen',use:speak}]);
  HOOK.solids.push(add=>{if(!noL())add(X-.32,Z-.32,X+.32,Z+.32,2.2);});
  HOOK.start.push(()=>{met=data().met;});
  HOOK.world.push(()=>{if(el)el.hidden=true;talkT=0;});
  HOOK.death.push(()=>{if(el)el.hidden=true;talkT=0;});
  HOOK.update.push(dt=>{
    const dx=P.x-X,dz=P.z-Z,d=Math.hypot(dx,dz);
    if(d<9){let t=Math.atan2(dx,dz)-yaw;while(t>Math.PI)t-=2*Math.PI;while(t<-Math.PI)t+=2*Math.PI;yaw+=t*Math.min(1,dt*5);}
    if(talkT>0){talkT-=dt;if(talkT<=0||d>8){talkT=0;if(el)el.hidden=true;}}
  });

  function look(mesh,b,s,al){
    const k=[.1,.1,.12];
    /* Kutte */
    mesh.box(b,-.3*s,.06*s,-.2*s,.3*s,.95*s,.2*s,ROBE,al);mesh.box(b,-.31*s,.86*s,-.21*s,.31*s,.95*s,.21*s,WOOD,al);
    /* Augen, Brauen, Bart */
    mesh.box(b,-.16*s,1.78*s,.26*s,-.07*s,1.85*s,.275*s,k,al);mesh.box(b,.07*s,1.78*s,.26*s,.16*s,1.85*s,.275*s,k,al);
    mesh.box(b,-.19*s,1.86*s,.26*s,-.05*s,1.9*s,.29*s,WHITE,al);mesh.box(b,.05*s,1.86*s,.26*s,.19*s,1.9*s,.29*s,WHITE,al);
    mesh.box(b,-.2*s,1.5*s,.2*s,.2*s,1.72*s,.31*s,WHITE,al);mesh.box(b,-.15*s,1.22*s,.16*s,.15*s,1.5*s,.29*s,WHITE,al);mesh.box(b,-.08*s,1.04*s,.16*s,.08*s,1.22*s,.26*s,WHITE,al);
    mesh.box(b,-.28*s,1.5*s,-.28*s,.28*s,1.9*s,-.2*s,WHITE,al);
    /* Spitzhut (an Weihnachten trägt er die rote Mütze wie alle) */
    if(!G.S.xmas){
      mesh.box(b,-.42*s,2.02*s,-.42*s,.42*s,2.08*s,.42*s,DARK,al);mesh.box(b,-.27*s,2.08*s,-.27*s,.27*s,2.3*s,.27*s,ROBE,al);
      mesh.box(b,-.19*s,2.3*s,-.2*s,.19*s,2.52*s,.18*s,ROBE,al);mesh.box(b,-.12*s,2.52*s,-.16*s,.12*s,2.72*s,.08*s,ROBE,al);mesh.box(b,-.07*s,2.7*s,-.2*s,.07*s,2.84*s,-.04*s,DARK,al);}
    /* Stab mit leuchtendem Stein */
    const g=.5+.5*Math.sin(G.time*2.4);
    mesh.box(b,.5*s,0,.16*s,.57*s,2.2*s,.23*s,WOOD,al);mesh.box(b,.45*s,2.16*s,.11*s,.62*s,2.24*s,.28*s,WOOD,al);
    mesh.box(b,.47*s,2.24*s,.13*s,.6*s,2.4*s,.26*s,[GEM[0]*(.7+.3*g),GEM[1]*(.7+.3*g),GEM[2]],al);
  }
  HOOK.render.push((dyn,dynT)=>{
    if(noL()||Math.hypot(P.x-X,P.z-Z)>90)return;
    G.biped(dyn,X,0,Z,yaw,1,COL,0,Math.sin(G.time*1.2)*.06,-.35,look);
    /* Lichtschein am Stab, und ein gelbes Zeichen über dem Hut, solange man ihn noch nicht kennt */
    const bx=X+Math.cos(yaw)*.535+Math.sin(yaw)*.195,bz=Z-Math.sin(yaw)*.535+Math.cos(yaw)*.195;
    dynT.box(null,bx-.14,2.18,bz-.14,bx+.14,2.46,bz+.14,GEM,.25);
    if(!met){const y=3.15+.1*Math.sin(G.time*3);dyn.box(null,X-.07,y+.2,Z-.07,X+.07,y+.62,Z+.07,[1,.85,.2]);dyn.box(null,X-.07,y,Z-.07,X+.07,y+.13,Z+.07,[1,.85,.2]);}
  });

  G.shared.wizard={speak,tips,X,Z,say};   // say: 13.12. für tales.js (Mehrspieler)
});
