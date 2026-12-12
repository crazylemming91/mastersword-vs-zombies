/* Legendäre Ausrüstung: sehr seltene Teile mit Spezial-Effekten. Alle Namen, Zahlen und Effekte sind Vorschläge.
   Woher: Turm der Prüfungen (Stockwerk 10, 20, 30, 40, 50, je ein festes Teil) und eine kleine Chance bei Siegen über
   die Bosse der Welten 7 bis 9 (Eisriese, Sumpfhexe, König Kohlrabius). Man trägt höchstens 2 Teile gleichzeitig.
   Anzeige und Anlegen: im Inventar unter „Verstärken“ (unten angehängt, kein eigener Reiter).
   Für Tests und andere Mods: G.shared.legend {ITEMS, give(id), has(id), equip(id), unequip(id), equipped, on(id), data} */
MVZ.mod('legend',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const hyp=Math.hypot,err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte (Vorschläge) ================= */
  const SLOTS=2;                          // so viele Teile kann man gleichzeitig tragen
  const SHOW_LV=150;                      // ab diesem Level erscheint der Abschnitt im Reiter „Verstärken“ (oder wenn man schon ein Teil hat)
  const BOLT_N=10,BOLT_MUL=3,BOLT_R=2.5,BOLT_SPLASH=.5,BOLT_RANGE=7;   // Donnerreif: jeder 10. Schlag, 3-facher Schaden, 50 % im Umkreis 2,5
  const LEECH=.02,LEECH_CAP=.015;         // Rubinherz: 2 % des Schadens als Leben, höchstens 1,5 % des Lebens pro Treffer
  const JUMP_V=6.6,JUMP_STAM=10;          // Federstiefel: zweiter Sprung in der Luft
  const MIST_R=6,MIST_SLOW=.3;            // Nebelumhang: Zombies im Umkreis 6 sind 30 % langsamer
  const CROWN=.1;                         // Turmkrone: +10 % Schaden, XP und Münzen
  const ICE_P=.08,ICE_T=1.5;              // Eissplitter: 8 % Chance pro Treffer, 1,5 Sekunden eingefroren
  const NIGHT_COINS=1.5;                  // Nachtfalter-Brosche: nachts 1,5-fache Münzen
  const SPARK_CD=25;                      // Funkenschärpe: alle 25 Sekunden wird ein Treffer ganz abgewehrt
  const BOSS_P=.12,BOSS_PITY=8;           // Boss-Beute: 12 % pro Sieg, spätestens beim 8. Sieg sicher

  /* ================= Die Teile (Namen sind Vorschläge) ================= */
  /* src: 'tower' mit floor, oder 'boss' mit boss (Zombie-Typ) und bossName */
  const ITEMS={
    donner:{name:'Donnerreif',kind:'Ring',col:'#f4d03f',txt:'Jeder '+BOLT_N+'. Schwertschlag ist ein Blitzschlag mit dreifachem Schaden.',src:'tower',floor:10},
    rubin:{name:'Rubinherz',kind:'Amulett',col:'#e0453c',txt:'Lebensraub: Jeder Treffer heilt dich um 2 % des Schadens.',src:'tower',floor:20},
    feder:{name:'Federstiefel',kind:'Stiefel',col:'#9fd8ff',txt:'Doppelsprung: Spring in der Luft noch einmal.',src:'tower',floor:30},
    nebel:{name:'Nebelumhang',kind:'Umhang',col:'#7d6bd1',txt:'Zombies in deiner Nähe sind 30 % langsamer.',src:'tower',floor:40},
    krone:{name:'Turmkrone',kind:'Krone',col:'#ffb300',txt:'+10 % Schaden, XP und Münzen.',src:'tower',floor:50},
    eis:{name:'Eissplitter',kind:'Anhänger',col:'#bfe9ff',txt:'Deine Treffer frieren Zombies manchmal kurz ein.',src:'boss',boss:'ER',bossName:'Eisriesen'},
    falter:{name:'Nachtfalter-Brosche',kind:'Brosche',col:'#5b3f8c',txt:'Nachts bekommst du 1,5-mal so viele Münzen.',src:'boss',boss:'HX',bossName:'der Sumpfhexe'},
    funken:{name:'Funkenschärpe',kind:'Schärpe',col:'#ff7a2a',txt:'Alle '+SPARK_CD+' Sekunden wehrt ein Funkenschild einen Treffer ganz ab.',src:'boss',boss:'CK',bossName:'König Kohlrabius'}
  };
  const IDS=Object.keys(ITEMS);
  const whereTxt=it=>it.src==='tower'?'Turm der Prüfungen, Stockwerk '+it.floor+'.':'Seltene Beute von '+(it.boss==='ER'?'dem ':'')+it.bossName+'.';

  /* ================= Speicher ================= */
  const DEF={own:{},eq:[],tries:{},bolts:0,blocks:0};
  let dc=null;
  function D(){const m=G.S.mods;if(dc&&m&&m.legend===dc)return dc;dc=G.data('legend',DEF);
    if(!dc.own||typeof dc.own!=='object')dc.own={};if(!Array.isArray(dc.eq))dc.eq=[];if(!dc.tries||typeof dc.tries!=='object')dc.tries={};
    dc.eq=dc.eq.filter((id,i,a)=>ITEMS[id]&&dc.own[id]&&a.indexOf(id)===i).slice(0,SLOTS);return dc;}
  const has=id=>!!D().own[id];
  const on=id=>D().eq.indexOf(id)>=0;

  function give(id,quiet){
    const it=ITEMS[id];if(!it)return false;const d=D();
    if(d.own[id])return false;
    d.own[id]=1;
    let auto=false;if(d.eq.length<SLOTS){d.eq.push(id);auto=true;}
    if(!quiet){
      G.banner('Legendär: '+it.name+'!');
      G.toast(it.name+' ('+it.kind+'): '+it.txt+(auto?' Du trägst es schon.':' Leg es im Inventar unter „Verstärken“ an.'));
      for(let i=0;i<5;i++)setTimeout(()=>G.beep([523,659,784,1047,1319][i],i===4?.6:.13,'square',.06),i*110);
    }
    G.save();return true;
  }
  function equip(id){
    const d=D();if(!ITEMS[id]||!d.own[id])return false;if(on(id))return true;
    if(d.eq.length>=SLOTS){G.toast('Du trägst schon '+SLOTS+' Teile. Leg erst eins ab.');G.SND.no();return false;}
    d.eq.push(id);G.SND.buy();return true;
  }
  function unequip(id){const d=D(),i=d.eq.indexOf(id);if(i<0)return false;d.eq.splice(i,1);return true;}

  /* ================= Wirkungen ================= */
  let swings=0,jumpUsed=false,spaceWas=false,sparkT=0,bolt=null;
  HOOK.start.push(()=>{dc=null;D();swings=0;jumpUsed=false;sparkT=0;bolt=null;});
  HOOK.update.push(dt=>{
    const d=D();if(!d.eq.length){spaceWas=!!G.keys.Space;return;}
    if(on('krone')){MOD.pDmg*=1+CROWN;MOD.xp*=1+CROWN;MOD.coins*=1+CROWN;}
    if(on('falter')){const c=G.shared.clock;if(c&&c.night)MOD.coins*=NIGHT_COINS;}
    if(bolt){bolt.t-=dt;if(bolt.t<=0)bolt=null;}
    if(G.state!=='play'){spaceWas=!!G.keys.Space;return;}
    if(on('funken')&&sparkT>0)sparkT-=dt;
    /* Doppelsprung: neuer Druck auf Sprung, während man in der Luft ist */
    const sp=!!G.keys.Space;
    if(on('feder')){
      if(P.ground)jumpUsed=false;
      else if(sp&&!spaceWas&&!jumpUsed&&P.y>G.groundAt(P.x,P.z)+.15&&!P.inWater&&P.exhaust<=0&&P.laugh<=0&&P.root<=0&&!P.sit&&!(P.eyeUp>0)){
        if(G.useStam(JUMP_STAM)){P.vy=Math.max(P.vy,JUMP_V*(G.S.books&&G.S.books[1]?1.2:1));jumpUsed=true;G.puff(P.x,P.y+.1,P.z,[.75,.9,1],8);G.beep(660,.1,'triangle',.04,300);}
      }
    }
    spaceWas=sp;
  });
  /* Donnerreif: jeder 10. Schlag */
  function strike(dmg){
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);let best=null,bd=1e9;
    for(const z of G.zombies){if(z.dead||z.dying>0)continue;const dx=z.x-P.x,dz=z.z-P.z,l=hyp(dx,dz);if(l>BOLT_RANGE||Math.abs(z.y-P.y)>3)continue;
      if(l>.7&&(dx*fx+dz*fz)/l<.3)continue;if(G.losBlocked(P.x,P.z,z.x,z.z))continue;if(l<bd){bd=l;best=z;}}
    if(!best)return false;
    const x=best.x,z=best.z;D().bolts++;
    G.hurtZombie(best,dmg*BOLT_MUL,true,false);
    for(const q of G.zombies){if(q===best||q.dead||q.dying>0)continue;if(hyp(q.x-x,q.z-z)<=BOLT_R)G.hurtZombie(q,dmg*BOLT_SPLASH,true,false);}
    bolt={x,z,t:.35};G.floatText(x,2.8,z,'Blitzschlag!','hs');G.noise(.3,.3,2600);G.beep(1200,.25,'sawtooth',.05,-900);G.puff(x,1.5,z,[1,.95,.4],14);
    return true;
  }
  HOOK.attack.push(dmg=>{
    if(!on('donner'))return;
    swings++;if(swings>=BOLT_N){if(strike(dmg))swings=0;else swings=BOLT_N-1;}
  });
  HOOK.hurt.push((z,dd,byPlayer,head,burn)=>{
    if(!byPlayer||burn)return;
    if(on('rubin')){const S=G.S,mx=G.maxHp();if(S.hp>0&&S.hp<mx)S.hp=Math.min(mx,S.hp+Math.min(dd*LEECH,mx*LEECH_CAP));}
    if(on('eis')&&!(z.dying>0)&&!z.dead&&api.rng()<ICE_P){z.frozen=Math.max(z.frozen||0,ICE_T);G.puff(z.x,z.y+1.4,z.z,[.6,.85,1],5);}
  });
  /* Nebelumhang: ein Teil der Bewegung seit dem letzten Bild wird zurückgenommen (sehr große Bosse ausgenommen) */
  HOOK.zombie.push(z=>{
    if(!on('nebel')){z.lgx=undefined;return;}
    const big=(z.t&&z.t.size||1)>=2.4;
    if(z.lgx!==undefined&&!big&&hyp(z.x-P.x,z.z-P.z)<MIST_R){
      const mx=z.x-z.lgx,mz=z.z-z.lgz;if(hyp(mx,mz)<1){z.x-=mx*MIST_SLOW;z.z-=mz*MIST_SLOW;}
    }
    z.lgx=z.x;z.lgz=z.z;
  });
  /* Funkenschärpe */
  HOOK.incoming.push((dmg,raw,src)=>{
    if(!on('funken')||!(dmg>0)||!src||sparkT>0||G.state!=='play')return;
    sparkT=SPARK_CD;D().blocks++;
    G.floatText(P.x,P.y+2.3,P.z,'Funkenschild!','gain');G.puff(P.x,P.y+1.2,P.z,[1,.6,.2],14);G.beep(880,.15,'square',.05,-300);
    return 0;
  });

  /* ================= Boss-Beute (Welten 7 bis 9) ================= */
  function bossKey(id){
    const sh=G.shared;
    if(id==='eis')return(sh.frost&&sh.frost.BOSS&&sh.frost.BOSS.id)||'ER';
    if(id==='falter')return(sh.swamp&&sh.swamp.BOSS&&sh.swamp.BOSS.id)||'HX';
    return ITEMS[id].boss;
  }
  HOOK.kill.push((z,reward)=>{
    if(!reward||!z||!z.t)return;
    for(const id of IDS){
      const it=ITEMS[id];if(it.src!=='boss'||z.t.k!==bossKey(id))continue;
      const d=D();if(d.own[id])return;
      d.tries[id]=(d.tries[id]||0)+1;
      if(api.rng()<BOSS_P||d.tries[id]>=BOSS_PITY)setTimeout(()=>{try{give(id);}catch(e){err(e);}},2500);
      return;
    }
  });

  /* ================= Aussehen ================= */
  HOOK.render.push((dyn,dynT)=>{
    if(bolt){const u=bolt.t/.35;dynT.box(null,bolt.x-.12,0,bolt.z-.12,bolt.x+.12,14,bolt.z+.12,[1,.96,.55],.75*u);dynT.box(null,bolt.x-.35,0,bolt.z-.35,bolt.x+.35,14,bolt.z+.35,[1,1,.8],.25*u);}
    if(!(G.camMode||(G.CAMK&&G.CAMK.ov))||G.state==='menu')return;
    const d=D();if(!d.eq.length)return;
    const ps=P.pose||null,b=M.mul(M.tr(P.x,P.y-(P.sit?P.sit.h:0)+(P.eyeUp||0)+(ps&&ps.dy||0),P.z),M.ry(Math.PI-P.yaw+(ps&&ps.spin||0)));
    if(on('nebel')){const sw=P.moving?.25+.06*Math.sin(G.time*8):.06,c=G.hex(ITEMS.nebel.col);
      const m=M.mul(b,M.mul(M.tr(0,1.48,-.17),M.rx(-sw)));dyn.box(m,-.3,-1.05,-.05,.3,0,0,c);dyn.box(m,-.31,-1.05,-.06,.31,-.95,.005,[.95,.85,.4]);dyn.box(m,-.32,-.06,-.07,.32,.04,.03,[.25,.2,.45]);}
    if(on('krone')){const c=G.hex(ITEMS.krone.col);for(const q of[[-.25,-.25],[.15,-.25],[-.25,.15],[.15,.15]])dyn.box(b,q[0],2.02,q[1],q[0]+.1,2.2,q[1]+.1,c);dyn.box(b,-.25,2.0,-.25,.25,2.06,.25,c);}
    if(on('funken')&&sparkT<=0&&G.state==='play'){const y=.1+.4*Math.abs(Math.sin(G.time*2));dynT.box(b,-.5,y,-.5,.5,y+.04,.5,[1,.6,.2],.25);}
    if(on('feder')){const c=[.9,.97,1];for(const sx of[-1,1])dyn.box(b,sx*.15-.02,.1,-.2,sx*.15+.02,.3,-.12,c);}
  });

  /* ================= Anzeige: Abschnitt im Reiter „Verstärken“ ================= */
  function section(){
    const d=D(),n=IDS.filter(has).length;
    if(n===0&&G.S.level<SHOW_LV)return '';
    let h=G.grp('Legendäre Ausrüstung · '+n+' von '+IDS.length+' gefunden · Du trägst '+d.eq.length+' von '+SLOTS);
    if(!n)h+=G.row(false,'','Noch kein Teil','Legendäre Teile gibt es im Turm der Prüfungen und ganz selten von den Bossen der Welten 7 bis 9.','');
    for(const id of IDS){const it=ITEMS[id];
      if(!has(id)){h+=G.row(false,G.swt('#3a3f3b'),'??? ('+it.kind+')',whereTxt(it),'');continue;}
      const e=on(id);
      h+=G.row(e,G.swt(it.col),it.name+(e?' (angelegt)':''),it.kind+'. '+it.txt,G.act(e?'Ablegen':'Anlegen','legend:'+(e?'off':'on')+':'+id,!e&&d.eq.length>=SLOTS));}
    return h;
  }
  if(!G.tabExt('forge',section))G.invTab({id:'legend',label:'Legendär',render:section});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='legend')return false;
    if(a[1]==='on')equip(a[2]);else if(a[1]==='off')unequip(a[2]);
    return true;
  });
  HOOK.hud.push(st=>{if(on('funken')&&sparkT>0)st.push('Funkenschild lädt: '+Math.ceil(sparkT)+' s');});

  if(G.achDef){
    G.achDef('legend1','Legendär!','Finde ein legendäres Teil',()=>IDS.some(has),2);
    G.achDef('legendAll','Sammler der Legenden','Finde alle legendären Teile',()=>IDS.every(has),5);
  }

  const api={rng:Math.random};
  Object.assign(api,{ITEMS,IDS,SLOTS,
    VALUES:{SLOTS,SHOW_LV,BOLT_N,BOLT_MUL,BOLT_R,BOLT_SPLASH,LEECH,LEECH_CAP,JUMP_V,MIST_R,MIST_SLOW,CROWN,ICE_P,ICE_T,NIGHT_COINS,SPARK_CD,BOSS_P,BOSS_PITY},
    give(id,quiet){return give(id,quiet);},has,equip,unequip,on,where:id=>ITEMS[id]?whereTxt(ITEMS[id]):'',
    strike(){return strike(G.damage());},
    forTower(floor){for(const id of IDS)if(ITEMS[id].src==='tower'&&ITEMS[id].floor===floor)return id;return null;},
    reset(){const d=D();d.own={};d.eq=[];d.tries={};}
  });
  Object.defineProperties(api,{
    equipped:{get:()=>D().eq.slice()},
    data:{get:()=>D()},
    spark:{get:()=>sparkT},swings:{get:()=>swings}
  });
  G.shared.legend=api;
});
