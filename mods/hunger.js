/* Hunger: ein Balken unter dem Leben. Er sinkt langsam beim Spielen, Essen füllt ihn wieder auf.
   Hunger tötet nicht (außer im Hardcore bis höchstens 10 % Leben), er macht nur langsamer müde und heilt schlechter.
   Abgestimmt mit Schwierigkeit (mods/options.js) und Hardcore (mods/modes.js). Alle Zahlen sind Vorschläge. Für Tests: G.shared.hunger */
MVZ.mod('hunger',function(G){
  'use strict';
  const {HOOK,MOD,P}=G;
  // Minuten von voll bis leer (Vorschlag)
  const EMPTY_MIN={leicht:60,normal:40,schwer:30},HC_MIN=25;
  const BUSY=1.5,LAGER=.5;                  // beim Kämpfen und Rennen schneller hungrig, im Lager langsamer
  const FULL=85,LOW=30;                     // ab 85 satt (Bonus), unter 30 hungrig
  const SATT_REGEN=1.2;                     // satt: 20 % schnellere Heilung
  const LOW_REGEN=.5,LOW_STAM=.7;           // hungrig: halbe Heilung, Ausdauer lädt 30 % langsamer
  const ZERO_STAM=.4,ZERO_SPEED=.9;         // leer: keine Heilung, Ausdauer 60 % langsamer, 10 % langsamer laufen
  const HC_DMG=.01,HC_EVERY=4,HC_FLOOR=.1;  // Hardcore, leer: alle 4 s 1 % Leben, aber nie unter 10 %
  const RESPAWN=60;                         // nach dem Tod mindestens 60
  const FOOD={obst:15,brot:25,steak:45,apfel:100,karotte:100,suppe:40,goldsuppe:100,g_kraft:40,g_bruehe:35,g_riegel:30};
  const data=()=>G.data('hunger',{v:100,on:true,warn:0});
  const fill=id=>{if(FOOD[id]!==undefined)return FOOD[id];const f=G.FOODS[id];return f?Math.round(Math.min(70,20+Math.sqrt(Math.max(0,f.heal||0))*1.5)):20;};
  const diffId=()=>{try{return(G.data('options',{diff:'normal'}).diff)||'normal';}catch(e){return'normal';}};
  const hc=()=>{try{return!!G.data('modes',{}).hc;}catch(e){return false;}};
  const emptyMin=()=>hc()?HC_MIN:(EMPTY_MIN[diffId()]||40);
  const on=()=>data().on!==false;
  const state=v=>v<=0?'leer':v<LOW?'hungrig':v>=FULL?'satt':'ok';

  // Balken unter dem Leben
  G.css('#hgBar{height:9px;margin-top:3px;background:#2a1a08;border:2px solid #000;position:relative}#hgBar i{position:absolute;inset:0 auto 0 0;background:#e89a2c}'+
    '#hgBar span{position:absolute;right:3px;top:-15px;font-size:11px;text-shadow:0 1px 0 #000;white-space:nowrap}#hgBar.low i{background:#d0542a}#hgBar.zero{animation:hgB 1s infinite}'+
    '@keyframes hgB{50%{border-color:#d0542a}}body.touch #hgBar{height:7px}body.touch #hgBar span{display:none;font-size:10px;top:-4px;right:auto;left:calc(100% + 5px)}body.touch #hgBar.low span{display:block}');
  const who=document.getElementById('who'),bar=document.createElement('div');bar.id='hgBar';bar.innerHTML='<i></i><span></span>';if(who)who.appendChild(bar);
  const bi=bar.querySelector('i'),bs=bar.querySelector('span');
  let sig='';
  function drawBar(){const d=data();bar.hidden=!on();if(!on())return;const v=Math.max(0,Math.min(100,d.v)),s=state(v);
    const k=Math.round(v)+s;if(k===sig)return;sig=k;bi.style.width=v+'%';bar.className=s==='leer'?'low zero':s==='hungrig'?'low':'';
    bs.textContent=s==='leer'?'Sehr hungrig! Iss etwas':s==='hungrig'?'Hungrig':s==='satt'?'Satt':'Hunger';}

  let prevStam=null,hcT=0;
  HOOK.update.push(dt=>{
    const d=data();MOD.hungry=false;
    if(!on()){drawBar();prevStam=null;return;}
    MOD.hungry=d.v<90;
    if(G.state==='play'&&G.S.hp>0){
      let r=100/(emptyMin()*60);
      if(G.time-(P.lastUse||-99)<1)r*=BUSY;
      if(G.inLager(P.x,P.z))r*=LAGER;
      const before=d.v;d.v=Math.max(0,d.v-r*dt);
      if(before>=LOW&&d.v<LOW&&G.time>d.warn){d.warn=G.time+60;G.toast('Du bekommst Hunger. Iss etwas, sonst heilst du langsamer.');}
      if(before>0&&d.v<=0){G.toast('Du bist sehr hungrig! Ohne Essen heilst du nicht mehr und wirst langsam.');}
    }
    const s=state(d.v);
    // Heilung (MOD.regen wird jeden Frame vom Kern zurückgesetzt)
    if(s==='satt')MOD.regen*=SATT_REGEN;else if(s==='hungrig')MOD.regen*=LOW_REGEN;else if(s==='leer'){MOD.regen=0;MOD.pSpeed*=ZERO_SPEED;}
    // Ausdauer: einen Teil des Aufladens wieder abziehen
    const f=s==='hungrig'?LOW_STAM:s==='leer'?ZERO_STAM:1;
    if(prevStam!==null&&f<1&&G.state==='play'){const g=P.stam-prevStam;if(g>0)P.stam-=g*(1-f);}
    prevStam=P.stam;
    // Hardcore: leerer Magen tut weh, aber nie tödlich
    if(s==='leer'&&hc()&&G.state==='play'){hcT+=dt;if(hcT>=HC_EVERY){hcT=0;const mx=G.maxHp(),fl=mx*HC_FLOOR;if(G.S.hp>fl){G.S.hp=Math.max(fl,G.S.hp-mx*HC_DMG);P.hurt=.25;}}}else hcT=0;
    drawBar();
  });
  HOOK.eat.push(id=>{const d=data();if(!on())return;const a=fill(id),b=d.v;d.v=Math.min(100,d.v+a);
    if(b<LOW&&d.v>=LOW)G.toast('Lecker! Du bist nicht mehr hungrig.');sig='';drawBar();});
  HOOK.respawn.push(()=>{const d=data();d.v=Math.max(d.v,RESPAWN);sig='';});
  HOOK.hud.push(st=>{if(!on()||G.state!=='play')return;const s=state(data().v);if(s==='leer')st.push('Sehr hungrig: keine Heilung, langsamer');else if(s==='hungrig')st.push('Hungrig: Heilung halbiert');});
  // Ein- und Ausschalten unter Tasche · Sachen
  const row=()=>G.grp('Hunger')+G.row(true,G.swt('#e89a2c'),on()?'Hunger ist an · '+Math.round(data().v)+' von 100':'Hunger ist aus',
    'Der Balken sinkt beim Spielen. Essen füllt ihn auf. Satt heilst du schneller, hungrig langsamer. Hunger tötet dich nicht.',G.act(on()?'Ausschalten':'Einschalten','hunger:toggle'));
  if(G.tabExt)G.tabExt('istuff',row);
  HOOK.shopAct.push(k=>{if(k!=='hunger')return false;const d=data();d.on=!on();if(d.on&&d.v<50)d.v=50;sig='';drawBar();G.toast(d.on?'Hunger ist an.':'Hunger ist aus.');return true;});
  G.shared.hunger={data,fill,state,emptyMin,get value(){return data().v;},set value(v){data().v=Math.max(0,Math.min(100,+v||0));sig='';},CFG:{EMPTY_MIN,HC_MIN,BUSY,LAGER,FULL,LOW,FOOD}};
});
