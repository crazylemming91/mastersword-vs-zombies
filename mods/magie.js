/* Magie (Wunsch: teejay möchte zaubern; Vorschlag vom 22.12., Vater: „Passt alles rein“).
   - Zauberstab: eigener Gegenstand in der Leiste mit eigener Hand-Ansicht. Linksklick / „Schlag“ = Stab-Schlag (schwacher Nahkampf, füllt Fokus).
     Den ersten Stab schenkt der alte Zauberer im Lager ab Level 10 (mods/wizard.js, kleiner Haken in speak()).
   - Fokus-Leiste (blau, 100): jeder Zauber kostet Fokus. Füllt sich langsam von allein, Stab-Treffer und besiegte Zombies füllen schneller.
   - Zauber: Feuerball (Stufe 1), Eisring (3), Heil-Licht (5), Kettenblitz (8), Windstoß (12), Meteor (20).
     Flächenschaden: Mitte voller Schaden, Rand die Hälfte. Ein Zielkreis am Boden zeigt vorher, wo es trifft. Mitspieler werden nie verletzt.
   - Leveln: Magie-Stufe steigt durchs Zaubern (Magie-XP). Jeder Zauber bis Stufe 5 verbessern (Münzen + Runenstaub von Zombies und Bossen).
     Skillpunkte: pro Magie-Stufe 1 Punkt für Zerstörung, Fokus oder Schutz.
   - Kombos: Feuer auf gefrorene Zombies = Dampf-Explosion. Blitz auf nasse Zombies (Regen oder im Wasser) trifft doppelt.
   - Verbunden mit: elements.js (Feuer/Eis/Blitz gegen Element-Zombies), classes.js (Held Magier: Fokus schneller, Zauber stärker),
     weather.js (Regen = nass), schlag.js (Schlag-Bewegungen für den Stab), todfx.js (Tod-Animation feuer/eis/blitz/magie), mp.js (Mehrspieler).
   - Hardcore-Welt: eigene Magie aus mods/hcmagie.js (hc22, Wunsch 22.12.: Stab in einer zufälligen Truhe, Balkenstücke, Feuerkreis, Meteor, Sternenfeuer, Bumb, Heilen).
     Ohne hcmagie.js gilt das alte: nur Feuerball, Eisring, Heil-Licht mit festen Werten, Stab in Truhe T3. Keine Haltbarkeit.
   Tasten: K zaubern, Z Zauber wechseln (Linksklick mit dem Stab = Stab-Schlag). Handy: Knöpfe „Zaubern“ und „Wechseln“ rechts über den Pfeilen.
   Alle Zahlen sind Vorschläge (CFG). Für Tests: G.shared.magie */
MVZ.mod('magie',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G,SH=G.shared;
  const err=e=>console.error('Mod-Fehler',e);
  const hyp=Math.hypot,clamp=(v,a,b)=>v<a?a:v>b?b:v,TAU=Math.PI*2;

  /* ================= Werte (alles Vorschlag) ================= */
  const CFG={
    GIFT_LV:10,                         // ab diesem Level schenkt der Zauberer den Stab
    FOKUS:100,REGEN:2,                  // Fokus-Leiste: 100 Punkte, +2 pro Sekunde von allein
    HIT:5,KILL:4,                       // Stab-Treffer +5 Fokus (pro Zombie), besiegter Zombie +4
    STAB:{mul:.35,cd:.5,r:3,n:2,cos:.55,hcDmg:10,hcR:2.6},   // Stab-Schlag: 35 % vom Schwert-Schaden, bis 2 Zombies; Hardcore 10 Schaden
    MAX_ST:30,                          // höchste Magie-Stufe
    NEED:st=>30+15*st,                  // Magie-XP für die nächste Stufe (Stufe 1 → 2: 45)
    XP_HITMAX:8,                        // Magie-XP: Fokus-Kosten des Zaubers + 1 pro getroffenem Zombie (höchstens 8)
    SP_MAX:10,                          // höchstens 10 Punkte pro Weg
    ZER:{dmg:.08,r:.04},                // Zerstörung: pro Punkt +8 % Schaden, +4 % Fläche
    FOK:{max:5,regen:.08},              // Fokus: pro Punkt +5 Fokus, +8 % schneller
    SCH:{heal:.1,shield:.04,shieldT:8}, // Schutz: pro Punkt +10 % Heilung; nach Heil-Licht 8 s Schild, pro Punkt 4 % weniger Schaden
    UP:{coins:[0,0,3000,10000,30000,80000],rune:[0,0,5,12,25,45],dmg:.2,r:.06,cost:.04},  // Verbessern auf Stufe 2..5; pro Stufe +20 % Wirkung, +6 % Fläche, −4 % Fokus
    MAGIER:{regen:1.25,dmg:1.1},        // Held Magier (classes.js): Fokus 25 % schneller, Zauber 10 % stärker
    RUNE:{chance:.05,boss:5},           // Runenstaub: 5 % pro Zombie, Bosse und Riesen 5 Stück
    EDGE:.5,                            // Rand der Fläche: halber Schaden
    WET:2,                              // Blitz auf nasse Zombies: doppelt
    STEAM:{mul:.75,r:3,max:3},          // Dampf-Explosion: 75 % des Feuer-Schadens, Radius 3, höchstens 3 pro Zauber
    HC:{only:['feuer','eis','heil'],chest:'T3',feuer:60,eis:20,heil:1},   // Hardcore-Welt: feste Werte (Feuerball 60 Mitte, Eisring 20, Heil-Licht 1 Körper-Stufe)
    KEY_CAST:'KeyK',KEY_NEXT:'z',
    SP:{
      feuer: {name:'Feuerball',  cost:20,st:1, cd:.8,mul:2.5,r:3.5,range:24,burn:4,speed:26,col:[1,.45,.1],hex:'#ff7a1a',el:'feuer',
              t:'Eine Kugel aus Feuer fliegt los und explodiert. Zombies brennen danach.'},
      eis:   {name:'Eisring',    cost:30,st:3, cd:5, mul:1,  r:6,  freeze:4,col:[.55,.85,1],hex:'#8fd8ff',el:'eis',
              t:'Ein Ring aus Eis friert alle Zombies um dich herum ein.'},
      heil:  {name:'Heil-Licht', cost:35,st:5, cd:10,heal:.3,r:8,col:[1,.95,.55],hex:'#ffe98a',
              t:'Heilt dich und deine Freunde in der Nähe.'},
      kette: {name:'Kettenblitz',cost:40,st:8, cd:3, mul:2,  n:5,jump:6,range:18,fall:.85,col:[1,.95,.3],hex:'#ffe84a',el:'blitz',
              t:'Ein Blitz springt von Zombie zu Zombie, auf bis zu 5.'},
      wind:  {name:'Windstoß',   cost:25,st:12,cd:4, mul:.8, r:7,  cos:.35,push:34,col:[.8,1,.9],hex:'#c8ffe6',
              t:'Ein Windstoß vor dir schleudert Zombies weit weg.'},
      meteor:{name:'Meteor',     cost:90,st:20,cd:30,mul:8,  r:7,  range:26,delay:1.2,burn:6,col:[1,.35,.1],hex:'#ff5a1a',el:'feuer',
              t:'Ein riesiger Stein fällt vom Himmel. Großer Flächenschaden, danach lange Pause.'}}
  };
  const IDS=['feuer','eis','heil','kette','wind','meteor'];
  const PATHS=[{id:'zer',name:'Zerstörung',col:'#e8603a',t:'mehr Schaden, größere Fläche'},
               {id:'fok',name:'Fokus',col:'#4a8ef0',t:'mehr Fokus, füllt sich schneller'},
               {id:'sch',name:'Schutz',col:'#e8c84a',t:'Schild nach Heil-Licht, bessere Heilung'}];
  const TOOL='zstab',HTOOL='hcw_stab';

  /* ================= Daten ================= */
  const mkDef=()=>({stab:false,xp:0,st:1,rune:0,up:{},sp:{zer:0,fok:0,sch:0},sel:'feuer',casts:0,combos:0,wet2:0,hits:0,hint10:false,tip:false,runeSeen:false});
  function D(){const d=G.data('magie',mkDef());
    if(!d.up||typeof d.up!=='object')d.up={};for(const k of IDS)if(!(d.up[k]>=1))d.up[k]=1;
    if(!d.sp||typeof d.sp!=='object')d.sp={zer:0,fok:0,sch:0};for(const p of PATHS)if(!(d.sp[p.id]>=0))d.sp[p.id]=0;
    if(!(d.st>=1))d.st=1;if(!(d.xp>=0))d.xp=0;if(!(d.rune>=0))d.rune=0;if(!CFG.SP[d.sel])d.sel='feuer';return d;}
  let fokus=50,shieldT=0,warnT=0;const cds={};
  const HC=()=>SH.hcwelt||null;
  const inHC=()=>{try{const h=HC();return !!(h&&h.inWorld());}catch(e){return false;}};
  const inParty=()=>{try{const p=SH.party;return !!(p&&p.idx!=null&&G.S.world===p.idx);}catch(e){return false;}};
  const hcRun=()=>{try{return HC().run();}catch(e){return null;}};
  const owned=()=>{if(inHC()){const r=hcRun();return !!(r&&r.wp&&r.wp.stab);}return !!D().stab;};
  const magier=()=>{try{return !!(SH.classes&&SH.classes.id==='magier');}catch(e){return false;}};
  const avail=id=>!!CFG.SP[id]&&(inHC()?CFG.HC.only.includes(id):D().st>=CFG.SP[id].st);
  const list=()=>IDS.filter(avail);
  const spentPts=()=>{const s=D().sp;return s.zer+s.fok+s.sch;};
  const freePts=()=>Math.max(0,Math.min(CFG.MAX_ST,D().st)-spentPts());
  const fMax=()=>CFG.FOKUS+(inHC()?0:D().sp.fok*CFG.FOK.max);
  const fRegen=()=>CFG.REGEN*(1+(inHC()?0:D().sp.fok*CFG.FOK.regen))*(magier()&&!inHC()?CFG.MAGIER.regen:1);
  const upLv=id=>inHC()?1:D().up[id]||1;
  const cost=id=>Math.round(CFG.SP[id].cost*(1-CFG.UP.cost*(upLv(id)-1)));
  const radius=id=>{const s=CFG.SP[id];if(!s.r)return 0;return s.r*(1+CFG.UP.r*(upLv(id)-1))*(inHC()?1:1+CFG.ZER.r*D().sp.zer);};
  /* Schaden in der Mitte */
  function power(id){const s=CFG.SP[id];
    if(inHC())return id==='feuer'?CFG.HC.feuer:id==='eis'?CFG.HC.eis:0;
    return (s.mul||0)*G.damage()*(1+CFG.UP.dmg*(upLv(id)-1))*(1+CFG.ZER.dmg*D().sp.zer)*(magier()?CFG.MAGIER.dmg:1);}
  const addF=n=>{fokus=clamp(fokus+n,0,fMax());};
  const alive=z=>z&&z.dying<=0&&!z.dead&&!(z.ghostT>0);
  const em=(el,z)=>{try{return el&&SH.elements&&SH.elements.mult?SH.elements.mult(el,z.elem):1;}catch(e){return 1;}};
  const wet=z=>{try{if(G.tileAt(z.x,z.z)==='W')return true;if(z.wetT>0)return true;return !inHC()&&!!(SH.weather&&SH.weather.rain)&&!G.inLager(z.x,z.z)&&!(G.W&&G.W.indoor);}catch(e){return false;}};
  const gy=(x,z)=>{try{return Math.max(0,G.groundAt(x,z)||0);}catch(e){return 0;}};
  const say=t=>{try{G.toast(t);}catch(e){}};
  const beep=(...a)=>{try{G.beep(...a);}catch(e){}};

  /* ================= Treffer ================= */
  /* kind: 'feuer' | 'eis' | 'blitz' | 'magie' (für todfx.js und hcfx.js). ctx zählt Treffer für Magie-XP */
  function hit(z,d,kind,ctx,burn){
    if(!alive(z)||!(d>0))return;
    z._fxC=kind;z._fxT=G.time;
    if(ctx){ctx.hits++;ctx.set&&ctx.set.add(z);}
    if(inHC()){const h=HC();try{h.hitZ(z,d,kind==='feuer'?'sonne':'stick',false,kind==='feuer');}catch(e){err(e);}return;}
    G.hurtZombie(z,d,true,false,!!burn);
  }
  function zombiesNear(x,z,r){const out=[];const hc=inHC(),h=HC();
    for(const o of G.zombies){if(!alive(o))continue;if(hc&&h&&h.isHc&&!h.isHc(o))continue;const s=(o.t&&o.t.size)||1,d=Math.max(0,hyp(o.x-x,o.z-z)-.3*s);if(d<=r&&Math.abs((o.y||0)-P.y)<6)out.push([o,d]);}
    return out;}
  /* Fläche: Mitte voller Schaden, Rand die Hälfte */
  const fall=(d,r)=>1-(1-CFG.EDGE)*clamp(d/r,0,1);

  /* ================= Zielen ================= */
  const eye=()=>({x:P.x,y:P.y+1.7,z:P.z});
  function dir(){const cp=Math.cos(P.pitch);return{x:Math.sin(P.yaw)*cp,y:Math.sin(P.pitch),z:-Math.cos(P.yaw)*cp};}
  /* Zombie im Blick (enger Kegel), sonst null */
  function aimZombie(range,cone){const e=eye(),d=dir();let best=null,bs=-1;const hc=inHC(),h=HC();
    for(const z of G.zombies){if(!alive(z))continue;if(hc&&h&&h.isHc&&!h.isHc(z))continue;const s=(z.t&&z.t.size)||1,hx=z.x-e.x,hy=(z.y||0)+1.1*s-e.y,hz=z.z-e.z,l=hyp(hx,hy,hz);
      if(l>range||l<.3)continue;const c=(hx*d.x+hy*d.y+hz*d.z)/l;if(c<cone)continue;if(G.losBlocked(P.x,P.z,z.x,z.z))continue;const sc=c-l*.002;if(sc>bs){bs=sc;best=z;}}
    return best;}
  /* Bodenpunkt, auf den du schaust (höchstens range weit, nicht durch Mauern) */
  function aimGround(range){const d=dir(),fl=Math.hypot(d.x,d.z)||1,ux=d.x/fl,uz=d.z/fl;let dist=range;
    if(P.pitch<-.04)dist=clamp(1.7/Math.tan(-P.pitch),2,range);
    let ok=0;for(let s=1;s<=dist;s+=1){if(G.losBlocked(P.x,P.z,P.x+ux*s,P.z+uz*s))break;ok=s;}
    dist=Math.min(dist,Math.max(1.5,ok));const x=P.x+ux*dist,z=P.z+uz*dist;return{x,z,y:gy(x,z),z0:null};}
  function aimPoint(id){const s=CFG.SP[id];const z=aimZombie(s.range||18,.94);if(z)return{x:z.x,z:z.z,y:gy(z.x,z.z),z0:z};return aimGround(s.range||18);}
  let aimC=null,aimT=0;   // Zielkreis: alle 0,1 s neu

  /* ================= Effekte ================= */
  const fx=[];const FX_MAX=40;
  const addFx=f=>{fx.push(f);if(fx.length>FX_MAX)fx.shift();return f;};
  /* Netz: Effekte für Mitspieler zeigen. Der Gastgeber setzt bei Zaubern von Gästen Einfrieren, Brennen und Wegstoßen. */
  const mp=()=>SH.mp||null;
  const online=()=>{try{const m=mp();return !!(m&&m.role&&m.online&&m.online());}catch(e){return false;}};
  const isHost=()=>{try{const m=mp();return !!(m&&m.isHost&&m.isHost());}catch(e){return false;}};
  function net(msg){try{const m=mp();if(m&&m.role&&m.send)m.send('mgc',msg);}catch(e){err(e);}}
  const chans=G.mpChans=G.mpChans||{};
  chans.mgc=(m,from)=>{try{if(!m||!m.s)return;const a=m.a||[];
    if(m.s==='feuer')addFx({k:'ball',x:a[0],y:a[1],z:a[2],tx:a[3],ty:a[4],tz:a[5],id:'feuer',r:a[6]||3.5,t:0,remote:true,hc:!!m.hc});
    else if(m.s==='meteor')addFx({k:'meteor',x:a[0],z:a[1],y:gy(a[0],a[1]),r:a[2]||7,t:0,delay:CFG.SP.meteor.delay,remote:true});
    else if(m.s==='eis'){addFx({k:'ice',x:a[0],z:a[1],y:gy(a[0],a[1]),r:a[2]||6,t:0});if(isHost())statusAt('eis',a[0],a[1],a[2]||6);}
    else if(m.s==='kette')addFx({k:'bolt',pts:a,t:0});
    else if(m.s==='wind'){addFx({k:'wind',x:a[0],z:a[1],yaw:a[2],r:a[3]||7,y:gy(a[0],a[1]),t:0});if(isHost())statusAt('wind',a[0],a[1],a[3]||7,a[2]);}
    else if(m.s==='heil'){addFx({k:'heal',x:a[0],z:a[1],y:gy(a[0],a[1]),r:a[2]||8,t:0});gotHeal(m,from);}
    else if(m.s==='dampf')addFx({k:'steam',x:a[0],z:a[1],y:a[2]||0,t:0});
  }catch(e){err(e);}};
  /* Zustände für Zauber von Gästen (nur beim Gastgeber; Schaden kommt über die normalen Treffer des Gasts) */
  function statusAt(id,x,z,r,yaw){const s=CFG.SP[id];
    for(const [o,d] of zombiesNear(x,z,r)){
      if(id==='eis')o.frozen=Math.max(o.frozen||0,s.freeze);
      else if(id==='feuer'||id==='meteor'){if(!inHC())o.burn=Math.max(o.burn||0,s.burn);}
      else if(id==='wind'){const fx0=Math.sin(yaw),fz0=-Math.cos(yaw),dx=o.x-x,dz=o.z-z,l=hyp(dx,dz)||1;if(l>.7&&(dx*fx0+dz*fz0)/l<s.cos)continue;const f=fall(d,r);o.kx=(o.kx||0)+dx/l*s.push*f;o.kz=(o.kz||0)+dz/l*s.push*f;}}}
  function gotHeal(m,from){
    if(G.state!=='play'&&G.state!=='shop')return;
    const a=m.a||[];if(hyp(P.x-a[0],P.z-a[1])>(a[2]||8))return;
    let who='Ein Freund';try{const n=mp().nameOf(from);if(n)who=n;}catch(e){}
    if(inHC()){const h=HC();if(m.hc&&h&&h.heal&&h.heal(CFG.HC.heil))say(who+' heilt dich mit Heil-Licht.');return;}
    if(m.hc)return;
    const mx=G.maxHp(),add=Math.round(mx*clamp(+m.h||0,0,1));if(!(add>0)||G.S.hp<=0)return;
    G.S.hp=Math.min(mx,G.S.hp+add);G.floatText(P.x,P.y+2,P.z,'+'+G.fmt(add)+' ♥','gain');say(who+' heilt dich mit Heil-Licht.');D().healed=(D().healed||0)+1;
  }

  /* ================= Zauber ================= */
  function needT(id){return 'Den '+CFG.SP[id].name+' lernst du mit Magie-Stufe '+CFG.SP[id].st+'.';}
  function why(id){
    if(G.state!=='play')return 'x';
    if(inParty())return 'Auf der Party-Insel wirkt keine Magie.';
    if(!owned())return inHC()?'Du hast hier keinen Zauberstab. Vielleicht liegt einer in einer Truhe.':'Du brauchst einen Zauberstab. Der alte Zauberer im Lager hat einen für dich'+(G.S.level<CFG.GIFT_LV?' (ab Level '+CFG.GIFT_LV+').':'.');
    if(!CFG.SP[id])return 'x';
    if(inHC()&&!CFG.HC.only.includes(id))return 'In der Hardcore-Welt gehen nur Feuerball, Eisring und Heil-Licht.';
    if(!avail(id))return needT(id);
    if(cds[id]>0)return CFG.SP[id].name+' ist noch nicht bereit ('+Math.ceil(cds[id])+' s).';
    if(fokus+1e-6<cost(id))return 'Zu wenig Fokus. Schlag mit dem Stab zu, dann füllt er sich schneller.';
    return '';}
  function holdStab(){const id=inHC()?HTOOL:TOOL,S=G.S;let i=S.hot.indexOf(id);if(i<0&&!inHC()){G.giveTool(TOOL);i=S.hot.indexOf(id);}if(i>=0&&S.sel!==i){S.sel=i;if(G.resetSig)G.resetSig();}}
  function anim(seq){try{const s=SH.schlag;if(s&&s.pick)s.pick(seq);}catch(e){}P.swing=.0001;}
  const HM=()=>{try{return inHC()&&SH.hcmagie&&SH.hcmagie.on?SH.hcmagie:null;}catch(e){return null;}};   /* hc22: Hardcore-Magie (mods/hcmagie.js) übernimmt in der Hardcore-Welt */
  function cast(id){
    {const hm=HM();if(hm)return hm.cast(id);}   /* hc22 */
    id=id||curSel();
    const w=why(id);
    if(w){if(w!=='x'&&G.time>warnT){say(w);warnT=G.time+1.2;try{G.SND.no();}catch(e){}}return false;}
    const s=CFG.SP[id],ctx={hits:0,id,set:new Set()};
    if(id==='kette'&&!aimZombie(s.range,.82)&&!nearestFront(8)){if(G.time>warnT){say('Kein Zombie in Sicht.');warnT=G.time+1.2;}return false;}
    holdStab();
    fokus-=cost(id);cds[id]=s.cd;anim('zauber');P.atkCd=Math.max(P.atkCd||0,.3);
    const d=D();d.casts++;
    try{SPELL[id](ctx);}catch(e){err(e);}
    if(id!=='feuer'&&id!=='meteor')gainM(cost(id)+Math.min(ctx.hits,CFG.XP_HITMAX));
    else gainM(cost(id));
    return true;}
  function nearestFront(r){let best=null,bd=r;for(const [z,d] of zombiesNear(P.x,P.z,r)){const dx=z.x-P.x,dz=z.z-P.z,l=hyp(dx,dz)||1;if((dx*Math.sin(P.yaw)-dz*Math.cos(P.yaw))/l<.3)continue;if(d<bd){bd=d;best=z;}}return best;}
  const SPELL={
    feuer(ctx){const s=CFG.SP.feuer,t=aimPoint('feuer'),e=eye(),d=dir();const sx=e.x+d.x*.8,sy=e.y-.25,sz=e.z+d.z*.8,ty=t.z0?(t.z0.y||0)+1:t.y+.3;
      addFx({k:'ball',x:sx,y:sy,z:sz,tx:t.x,ty,tz:t.z,id:'feuer',r:radius('feuer'),pow:power('feuer'),t:0,mine:true,ctx,hc:inHC()});
      net({s:'feuer',a:[r2(sx),r2(sy),r2(sz),r2(t.x),r2(ty),r2(t.z),r2(radius('feuer'))],hc:inHC()?1:0});
      beep(260,.25,'sawtooth',.04,380);try{G.noise(.25,.04,900);}catch(e){}},
    eis(ctx){const s=CFG.SP.eis,r=radius('eis'),pw=power('eis');
      for(const [z,d] of zombiesNear(P.x,P.z,r)){const f=fall(d,r);hit(z,pw*f*em('eis',z),'eis',ctx);if(alive(z)||z.net)z.frozen=Math.max(z.frozen||0,s.freeze*(inHC()?1:1+.1*(upLv('eis')-1)));}
      addFx({k:'ice',x:P.x,z:P.z,y:gy(P.x,P.z),r,t:0});net({s:'eis',a:[r2(P.x),r2(P.z),r2(r)]});
      beep(1200,.3,'triangle',.05,-700);setTimeout(()=>beep(1500,.2,'sine',.03,-500),90);},
    heil(ctx){const s=CFG.SP.heil,r=s.r;let frac=0;
      if(inHC()){const h=HC();if(h&&h.heal&&h.heal(CFG.HC.heil)){try{G.floatText(P.x,P.y+2,P.z,'Heil-Licht: 1 Stufe besser','gain');}catch(e){}}else say('Du bist ganz heil. Deine Freunde in der Nähe werden trotzdem geheilt.');}
      else{frac=s.heal*(1+CFG.UP.dmg*(upLv('heil')-1))*(1+CFG.SCH.heal*D().sp.sch);const mx=G.maxHp(),add=Math.round(mx*frac);G.S.hp=Math.min(mx,G.S.hp+add);G.floatText(P.x,P.y+2,P.z,'+'+G.fmt(add)+' ♥','gain');
        if(D().sp.sch>0)shieldT=CFG.SCH.shieldT;}
      addFx({k:'heal',x:P.x,z:P.z,y:gy(P.x,P.z),r,t:0});
      net({s:'heil',a:[r2(P.x),r2(P.z),r],h:+Math.min(1,frac*.8).toFixed(3),hc:inHC()?1:0});   // Freunde bekommen 80 % davon (Vorschlag)
      beep(660,.18,'sine',.05,300);setTimeout(()=>beep(990,.25,'sine',.04,200),120);},
    kette(ctx){const s=CFG.SP.kette;let cur=aimZombie(s.range,.82)||nearestFront(8);if(!cur)return;
      const seen=new Set(),pts=[[r2(P.x+Math.sin(P.yaw)*.6),r2(P.y+1.4),r2(P.z-Math.cos(P.yaw)*.6)]];let pw=power('kette'),wetN=0;
      for(let i=0;i<s.n&&cur;i++){seen.add(cur);const sz=(cur.t&&cur.t.size)||1;pts.push([r2(cur.x),r2((cur.y||0)+1.2*sz),r2(cur.z)]);
        let d=pw*em('blitz',cur);if(wet(cur)){d*=CFG.WET;wetN++;G.floatText(cur.x,(cur.y||0)+3,cur.z,'Nass: doppelt!','hs');}
        hit(cur,d,'blitz',ctx);pw*=s.fall;
        const from=cur;let nx=null,nd=s.jump;for(const [o,dd] of zombiesNear(from.x,from.z,s.jump)){if(seen.has(o))continue;const q=hyp(o.x-from.x,o.z-from.z);if(q<nd){nd=q;nx=o;}}cur=nx;}
      if(wetN){D().wet2+=wetN;}
      addFx({k:'bolt',pts,t:0});net({s:'kette',a:pts});
      beep(1400,.15,'sawtooth',.05,-1100);try{G.noise(.2,.05,3000);}catch(e){}},
    wind(ctx){const s=CFG.SP.wind,r=radius('wind'),pw=power('wind'),fx0=Math.sin(P.yaw),fz0=-Math.cos(P.yaw);
      for(const [z,d] of zombiesNear(P.x,P.z,r)){const dx=z.x-P.x,dz=z.z-P.z,l=hyp(dx,dz)||1;if(l>.7&&(dx*fx0+dz*fz0)/l<s.cos)continue;if(G.losBlocked(P.x,P.z,z.x,z.z))continue;
        const f=fall(d,r);hit(z,pw*f,'magie',ctx);z.kx=(z.kx||0)+dx/l*s.push*f;z.kz=(z.kz||0)+dz/l*s.push*f;z.recoil=.2;}
      addFx({k:'wind',x:P.x,z:P.z,yaw:P.yaw,r,y:P.y,t:0});net({s:'wind',a:[r2(P.x),r2(P.z),+P.yaw.toFixed(3),r2(r)]});
      try{G.noise(.45,.07,700);}catch(e){}beep(300,.35,'sine',.03,-200);},
    meteor(ctx){const s=CFG.SP.meteor,t=aimPoint('meteor');
      addFx({k:'meteor',x:t.x,z:t.z,y:t.y,r:radius('meteor'),pow:power('meteor'),t:0,delay:s.delay,mine:true,ctx});
      net({s:'meteor',a:[r2(t.x),r2(t.z),r2(radius('meteor'))]});
      beep(180,1.1,'sawtooth',.04,-120);}
  };
  const r2=v=>Math.round(v*100)/100;
  /* Explosion (Feuerball, Meteor): Fläche, Brennen, Dampf-Kombo */
  function explode(f,id){const s=CFG.SP[id],r=f.r,pw=f.pow;
    const frozen=[];let n=0;
    for(const [z,d] of zombiesNear(f.x,f.z,r)){const wasF=z.frozen>0;hit(z,pw*fall(d,r)*em('feuer',z),'feuer',f.ctx,true);n++;
      if(wasF&&frozen.length<CFG.STEAM.max)frozen.push(z);else if(!inHC()&&(alive(z)||z.net))z.burn=Math.max(z.burn||0,s.burn);}
    for(const z of frozen)steam(z,pw,f.ctx);
    if(f.ctx)gainM(Math.min(f.ctx.hits,CFG.XP_HITMAX));
    return n;}
  function steam(z,pw,ctx){z.frozen=0;const x=z.x,zz=z.z,y=(z.y||0)+1;
    D().combos++;G.floatText(x,y+2.2,zz,'Dampf-Explosion!','hs');
    for(const [o,d] of zombiesNear(x,zz,CFG.STEAM.r))hit(o,pw*CFG.STEAM.mul*fall(d,CFG.STEAM.r),'magie',ctx);
    addFx({k:'steam',x,z:zz,y,t:0});net({s:'dampf',a:[r2(x),r2(zz),r2(y)]});
    try{G.noise(.35,.06,1800);}catch(e){}}

  /* ================= Magie-Stufe ================= */
  function gainM(n){if(inHC()||!(n>0))return;const d=D();if(d.st>=CFG.MAX_ST)return;d.xp+=n;
    while(d.st<CFG.MAX_ST&&d.xp>=CFG.NEED(d.st)){d.xp-=CFG.NEED(d.st);d.st++;
      const nw=IDS.find(k=>CFG.SP[k].st===d.st);
      try{G.banner('Magie-Stufe '+d.st+'!');}catch(e){}
      say(nw?'Neuer Zauber: '+CFG.SP[nw].name+'! Und 1 Skillpunkt im Inventar unter Magie.':'Du hast 1 Skillpunkt. Verteile ihn im Inventar unter Magie.');
      try{G.SND.quest();}catch(e){}}
    if(d.st>=CFG.MAX_ST)d.xp=0;}
  function setStufe(st){const d=D();d.st=clamp(st|0,1,CFG.MAX_ST);d.xp=0;}

  /* ================= Verbessern und Skillpunkte ================= */
  const upCost=id=>{const l=D().up[id]||1;if(l>=5)return null;return{coins:G.cp(CFG.UP.coins[l+1]),rune:CFG.UP.rune[l+1]};};
  function upgrade(id){const d=D(),c=upCost(id);if(!CFG.SP[id]||!c)return false;
    if(d.st<CFG.SP[id].st){say(needT(id));return false;}
    if(d.rune<c.rune){say('Dir fehlt Runenstaub ('+d.rune+' von '+c.rune+'). Er fällt von Zombies und Bossen.');try{G.SND.no();}catch(e){}return false;}
    if(!G.pay(c.coins))return false;
    d.rune-=c.rune;d.up[id]++;say(CFG.SP[id].name+' ist jetzt auf Stufe '+d.up[id]+'!');return true;}
  function addPt(p){const d=D();if(!PATHS.some(x=>x.id===p))return false;if(freePts()<1){say('Du hast keinen freien Skillpunkt. Neue gibt es mit jeder Magie-Stufe.');return false;}
    if(d.sp[p]>=CFG.SP_MAX){say('Dieser Weg ist schon voll.');return false;}d.sp[p]++;try{G.SND.buy();}catch(e){}return true;}
  function select(id){const d=D();if(!avail(id)){if(CFG.SP[id])say(inHC()?'In der Hardcore-Welt gehen nur Feuerball, Eisring und Heil-Licht.':needT(id));return false;}d.sel=id;aimT=0;return true;}
  function next(dir){{const hm=HM();if(hm)return hm.next(dir);}   /* hc22 */
    const l=list();if(!l.length)return null;const d=D();let i=l.indexOf(d.sel);i=i<0?0:(i+(dir||1)+l.length)%l.length;d.sel=l[i];aimT=0;
    say(CFG.SP[d.sel].name+' · '+cost(d.sel)+' Fokus');beep(700+i*90,.07,'triangle',.04,120);sig='';return d.sel;}

  /* ================= Stab: Leiste, Hand, Schlag ================= */
  const STAB_ICON=['......gg','.....ggg','....wgg.','...w.g..','..w.....','.w......','w.......','........'];
  const icon=()=>G.sprite('mg_stab',STAB_ICON,{w:'#8a5a2c',g:'#6fb8ff'});
  function stabMelee(){
    if((P.atkCd||0)>0)return;const S=CFG.STAB;
    P.atkCd=S.cd/Math.max(.25,MOD.atkSpeed||1);anim('stab');try{G.SND.swing();}catch(e){}
    const fx0=Math.sin(P.yaw),fz0=-Math.cos(P.yaw),hc=inHC(),h=HC(),c=[];
    for(const z of G.zombies){if(!alive(z))continue;if(hc&&h&&h.isHc&&!h.isHc(z))continue;const dx=z.x-P.x,dz=z.z-P.z,d=hyp(dx,dz),rr=hc?S.hcR:S.r;
      if(d>rr||Math.abs((z.y||0)-P.y)>2.5)continue;if(d>.7&&(dx*fx0+dz*fz0)/d<S.cos)continue;if(G.losBlocked(P.x,P.z,z.x,z.z))continue;c.push([d,z]);}
    c.sort((a,b)=>a[0]-b[0]);if(P.miss>0)c.length=0;
    let n=0;
    for(const [d,z] of c.slice(0,hc?1:S.n)){if(z.block&&z.block(z))continue;const l=d||1;z.kx=(z.kx||0)+(z.x-P.x)/l*6;z.kz=(z.kz||0)+(z.z-P.z)/l*6;
      if(hc){try{h.hitZ(z,S.hcDmg,'stick',false,false);}catch(e){err(e);}}else G.hurtZombie(z,G.damage()*S.mul,true,false);
      n++;G.puff(z.x,(z.y||0)+1.3,z.z,[.45,.7,1],4);}
    if(n){addF(CFG.HIT*n);D().hits+=n;try{G.SND.hit();}catch(e){}}
  }
  const WOOD=[.5,.32,.16],WOOD2=[.38,.24,.12],GOLD=[.95,.78,.25];
  function gemCol(){{const hm=HM();if(hm&&hm.gemCol)return hm.gemCol();}   /* hc22 */
    const id=inHC()&&!CFG.HC.only.includes(D().sel)?'feuer':D().sel,c=CFG.SP[id].col,g=.75+.25*Math.sin(G.time*4),low=fokus<cost(id);return low?[c[0]*.45+.2,c[1]*.45+.2,c[2]*.45+.25]:[Math.min(1,c[0]*g+.15),Math.min(1,c[1]*g+.15),Math.min(1,c[2]*g+.15)];}
  function handDraw(mesh,m){try{
    mesh.box(m,-.032,-.3,-.032,.032,.74,.032,WOOD);mesh.box(m,-.04,.16,-.04,.04,.22,.04,WOOD2);mesh.box(m,-.04,.48,-.04,.04,.53,.04,WOOD2);
    mesh.box(m,-.075,.72,-.03,-.035,.92,.03,GOLD);mesh.box(m,.035,.72,-.03,.075,.92,.03,GOLD);mesh.box(m,-.03,.72,-.075,.03,.92,-.035,GOLD);mesh.box(m,-.03,.72,.035,.03,.92,.075,GOLD);
    const c=gemCol();mesh.box(m,-.055,.77,-.055,.055,.9,.055,c);
    const t=G.time;for(let i=0;i<2;i++){const a=t*3+i*Math.PI,x=Math.cos(a)*.13,z=Math.sin(a)*.13,y=.84+Math.sin(t*5+i)*.05;mesh.box(m,x-.015,y-.015,z-.015,x+.015,y+.015,z+.015,c);}
  }catch(e){}}
  G.toolDef(TOOL,{name:'Zauberstab',icon,own:()=>!!D().stab&&!inHC(),dmg:()=>G.damage()*CFG.STAB.mul,use(){if(inHC())return;stabMelee();},hand:handDraw});
  G.toolDef(HTOOL,{name:'Zauberstab',icon,own:()=>false,dmg:()=>CFG.STAB.hcDmg,use(){if(!inHC())return;stabMelee();},hand:handDraw});
  /* Schlag-Bewegungen von schlag.js mitbenutzen */
  function wrapAny(){const SW=G.SWING;if(!SW||(SW.any&&SW.any._mg))return;const oa=SW.any;const f=it=>it===TOOL||it===HTOOL||(oa?!!oa(it):false);f._mg=true;SW.any=f;}
  wrapAny();
  try{const s=SH.schlag;if(s&&s.SEQ){s.SEQ.stab=[0,5,3,1,6];s.SEQ.zauber=[6,3];}}catch(e){}   // Stab: hin, her, von oben, schräg, Stich. Zaubern: Stab nach vorn oder von oben
  /* Außenansicht und Mitspieler: Stab in der rechten Hand */
  HOOK.heroDraw.push((mesh,base,h)=>{try{
    if(!h||(h.item!==TOOL&&h.item!==HTOOL))return;const f=h.look&&h.look.g==='f',sw=h.swing>0?Math.sin(h.swing*Math.PI):0;
    let m=h.me&&h.swing>0&&G.SWING.arm?G.SWING.arm(base,h.swing,f):null;
    if(!m)m=M.mul(base,M.mul(M.tr(-(f?.39:.41),1.42,0),M.rx(-.25-sw*1.5)));
    mesh.box(m,-.035,-.665,-.5,.035,-.6,1.0,WOOD);mesh.box(m,-.06,-.69,.98,.06,-.57,1.1,GOLD);
    const c=h.me?gemCol():[.45,.75,1];mesh.box(m,-.05,-.68,1.06,.05,-.58,1.18,c);
  }catch(e){}});

  /* ================= Hardcore-Welt: Stab in Truhe T3, Leiste ================= */
  function hcSetup(){const h=HC();if(!h||h._mg)return;h._mg=true;
    h.moreWp=(h.moreWp||[]).concat(['stab']);
    const oc=h.onChest;h.onChest=function(c){try{if(oc)oc.apply(this,arguments);}finally{try{
      const r=h.run();if(c&&c.id===CFG.HC.chest&&r&&r.wp&&!r.wp.stab){r.wp.stab=true;h.applyHot('stab');r.sel='stab';
        setTimeout(()=>{try{if(inHC())say('In der Truhe lag auch ein Zauberstab! Hier gehen Feuerball, Eisring und Heil-Licht.'+(G.touch?' Tipp auf Zaubern.':' Taste K zaubert, Z wechselt.'));}catch(e){}},2600);}
    }catch(e){err(e);}}};}
  hcSetup();
  function giveHc(){const h=HC(),r=hcRun();if(!h||!r)return false;r.wp.stab=true;if(inHC())h.applyHot('stab');return true;}

  /* ================= Der alte Zauberer schenkt den Stab (Haken in mods/wizard.js) ================= */
  const WIZ='Der alte Zauberer';
  function wizardTalk(met){   // met: kennt man sich schon? Sonst zuerst die Begrüßung des Zauberers
    if(inHC())return null;const d=D();
    if(!d.stab&&G.S.level>=CFG.GIFT_LV){giveStab();
      return [WIZ,'Ich spüre Magie in dir! Nimm diesen Zauberstab. Er braucht Fokus, das ist die blaue Leiste. Fang mit dem Feuerball an.',G.touch?'Tipp auf Zaubern. Mit Wechseln suchst du dir einen Zauber aus.':'Taste K zaubert, Taste Z wechselt den Zauber. Mehr im Inventar unter Magie.'];}
    if(!d.stab&&!d.hint10&&met!==false){d.hint10=true;return [WIZ,'Ich habe ein Geschenk für dich: einen Zauberstab. Komm wieder, wenn du Level '+CFG.GIFT_LV+' bist.',''];}
    return null;}
  function giveStab(){const d=D();d.stab=true;if(!inHC()){if(!G.giveTool(TOOL))say('Deine Leiste ist voll. Mach einen Platz frei, dann kommt der Zauberstab hinein.');}
    fokus=fMax();try{G.SND.quest();}catch(e){}try{const w=SH.wizard;if(w)G.puff(w.X,2.4,w.Z,[.45,.75,1],16);}catch(e){}G.save&&G.save();}

  /* ================= Runenstaub ================= */
  HOOK.kill.push((z,reward)=>{try{
    if(owned()&&(reward||(inHC()&&hyp(z.x-P.x,z.z-P.z)<20)))addF(CFG.KILL);
    if(!reward||inHC()||inParty()||!D().stab)return;
    const big=((z.t&&z.t.size)||1)>=1.8||(SH.mp&&SH.mp.isBoss&&SH.mp.isBoss(z));
    if(big)G.dropItem(z.x,z.z,{k:'rune',n:CFG.RUNE.boss});else if(Math.random()<CFG.RUNE.chance)G.dropItem(z.x,z.z,{k:'rune',n:1});
  }catch(e){err(e);}});
  HOOK.takeItem.push((it,x,z)=>{if(!it||it.k!=='rune')return undefined;const d=D(),n=Math.max(1,it.n|0);d.rune+=n;G.floatText(x,1.3,z,'+'+n+' Runenstaub','gain');try{G.SND.coin();}catch(e){}
    if(!d.runeSeen){d.runeSeen=true;say('Runenstaub! Damit verbesserst du deine Zauber im Inventar unter Magie.');}return true;});
  HOOK.dropDraw.push((d,dyn,dynT)=>{if(!d.it||d.it.k!=='rune')return false;const y=(d.gy||0)+(d.fall||0)+.35+.08*Math.sin(G.time*3+d.x),m=M.mul(M.tr(d.x,y,d.z),M.mul(M.ry(G.time*1.6),M.rz(.6)));
    dyn.box(m,-.12,-.12,-.12,.12,.12,.12,[.62,.42,1]);dyn.box(m,-.06,-.06,-.14,.06,.06,.14,[.9,.8,1]);if(dynT)dynT.box(null,d.x-.22,y-.22,d.z-.22,d.x+.22,y+.22,d.z+.22,[.6,.4,1],.3);return true;});

  /* ================= Schild (Weg „Schutz“) ================= */
  HOOK.incoming.push(d=>{if(shieldT>0&&!inHC()&&d>0)return d*(1-Math.min(.4,CFG.SCH.shield*D().sp.sch));});

  /* ================= Jedes Bild ================= */
  let giveT=0;
  HOOK.update.push(dt=>{try{
    for(const k in cds)if(cds[k]>0)cds[k]=Math.max(0,cds[k]-dt);
    if(shieldT>0)shieldT-=dt;
    if(owned())addF(fRegen()*dt);else fokus=Math.min(fokus,fMax());
    if(fokus>fMax())fokus=fMax();
    /* Stab fehlt in der Leiste (zum Beispiel war sie voll): sobald Platz ist, kommt er hinein */
    giveT-=dt;if(giveT<=0){giveT=2;if(D().stab&&!inHC()&&G.S.hot&&G.S.hot.indexOf(TOOL)<0)G.giveTool(TOOL);wrapAny();}
    /* Zielkreis */
    aimT-=dt;if(aimT<=0){aimT=.1;aimC=null;
      if(G.state==='play'&&holding()&&owned()&&!inParty()&&!HM()){const id=curSel();   /* hc22: in der Hardcore-Welt zeichnet hcmagie.js den Zielkreis */
        if(id==='feuer'||id==='meteor'){const t=aimPoint(id);aimC={id,x:t.x,z:t.z,y:t.y,r:radius(id)};}
        else if(id==='eis'||id==='heil')aimC={id,x:P.x,z:P.z,y:gy(P.x,P.z),r:radius(id)||CFG.SP[id].r,me:true};
        else if(id==='kette'){const z=aimZombie(CFG.SP.kette.range,.82)||nearestFront(8);if(z)aimC={id,z0:z,r:.9};}
        else if(id==='wind')aimC={id,wind:true,r:radius('wind')};}}
    /* Effekte */
    for(let i=fx.length-1;i>=0;i--){const f=fx[i];f.t+=dt;
      if(f.k==='ball'){const dx=f.tx-f.x,dy=f.ty-f.y,dz=f.tz-f.z,l=hyp(dx,dy,dz),st=CFG.SP.feuer.speed*dt;let boom=l<=st;
        if(!boom){f.x+=dx/l*st;f.y+=dy/l*st;f.z+=dz/l*st;
          if(f.mine)for(const z of G.zombies){if(!alive(z))continue;const s=(z.t&&z.t.size)||1;if(hyp(z.x-f.x,z.z-f.z)<.6*s+.3&&f.y>(z.y||0)-.2&&f.y<(z.y||0)+2.2*s){boom=true;f.tx=z.x;f.tz=z.z;f.ty=f.y;f.x=z.x;f.z=z.z;break;}}
          if(f.t>3)boom=true;}
        if(boom){if(l<=st){f.x=f.tx;f.y=f.ty;f.z=f.tz;}fx.splice(i,1);const y=gy(f.x,f.z);
          addFx({k:'boom',x:f.x,z:f.z,y,r:f.r,t:0,col:CFG.SP.feuer.col});G.puff(f.x,y+.8,f.z,[1,.55,.12],10);
          if(f.mine)explode(f,'feuer');else if(isHost()&&!f.hc)statusAt('feuer',f.x,f.z,f.r);
          beep(120,.3,'sawtooth',.05,-60);try{G.noise(.3,.06,600);}catch(e){}}
        continue;}
      if(f.k==='meteor'){if(f.t>=f.delay&&!f.done){f.done=true;addFx({k:'boom',x:f.x,z:f.z,y:f.y,r:f.r,t:0,big:true,col:CFG.SP.meteor.col});
          G.puff(f.x,f.y+1,f.z,[1,.45,.1],16);G.puff(f.x,f.y+.5,f.z,[.35,.3,.28],10);
          if(f.mine){explode(f,'meteor');try{if(SH.feel&&SH.feel.kick)SH.feel.kick(.5);}catch(e){}}else if(isHost())statusAt('meteor',f.x,f.z,f.r);
          try{G.noise(.8,.09,300);}catch(e){}beep(70,.6,'sawtooth',.07,-30);}
        if(f.t>=f.delay+.05)fx.splice(i,1);continue;}
      const life=f.k==='boom'?(f.big?.8:.55):f.k==='ice'?.8:f.k==='heal'?1.1:f.k==='bolt'?.3:f.k==='wind'?.5:f.k==='steam'?.7:.5;
      if(f.t>=life)fx.splice(i,1);}
  }catch(e){err(e);}});
  const holding=()=>{const s=G.sel;return s===TOOL||s===HTOOL;};
  const curSel=()=>{const s=D().sel;return inHC()&&!CFG.HC.only.includes(s)?'feuer':s;};
  HOOK.world.push(()=>{fx.length=0;aimC=null;shieldT=0;try{hcSetup();}catch(e){}});
  HOOK.death.push(()=>{shieldT=0;});
  HOOK.start.push(()=>{wrapAny();fokus=Math.min(fMax(),Math.max(fokus,fMax()*.5));sig='';
    try{const s=SH.schlag;if(s&&s.SEQ&&!s.SEQ.stab){s.SEQ.stab=[0,5,3,1,6];s.SEQ.zauber=[6,3];}}catch(e){}});

  /* ================= Zeichnen ================= */
  function ring(mesh,x,y,z,r,col,al,n,th){if(!(r>.05))return;n=n||Math.max(12,Math.min(28,Math.round(r*4)));const seg=Math.PI*r/n*1.05;th=th||.08;
    for(let i=0;i<n;i++){const a=i/n*TAU,m=M.mul(M.tr(x+Math.cos(a)*r,y,z+Math.sin(a)*r),M.ry(-a));if(al===undefined)mesh.box(m,-th,0,-seg,th,.06,seg,col);else mesh.box(m,-th,0,-seg,th,.06,seg,col,al);}}
  HOOK.render.push((dyn,dynT)=>{try{
    const t=G.time;
    /* Zielkreis */
    if(aimC&&dynT){const c=CFG.SP[aimC.id].col,low=fokus<cost(aimC.id)||cds[aimC.id]>0,col=low?[.6,.6,.65]:c,al=.45+.15*Math.sin(t*6);
      if(aimC.wind){const r=aimC.r,n=9,s=CFG.SP.wind;for(let i=0;i<n;i++){const a=P.yaw+(i/(n-1)-.5)*2*Math.acos(s.cos),x=P.x+Math.sin(a)*r,z=P.z-Math.cos(a)*r,y=gy(x,z)+.05;dynT.box(null,x-.12,y,z-.12,x+.12,y+.06,z+.12,col,al);}}
      else if(aimC.z0){const z=aimC.z0,s=(z.t&&z.t.size)||1;if(alive(z))ring(dynT,z.x,(z.y||0)+.05,z.z,.8*s,col,al,14);}
      else{const x=aimC.me?P.x:aimC.x,z=aimC.me?P.z:aimC.z,y=(aimC.me?gy(P.x,P.z):aimC.y)+.05;ring(dynT,x,y,z,aimC.r,col,al);ring(dynT,x,y,z,aimC.r*.5,col,al*.6,12,.05);
        if(!aimC.me)dynT.box(null,x-.12,y,z-.12,x+.12,y+.06,z+.12,col,al);}}
    for(const f of fx){
      if(f.k==='ball'){const s=.18+.04*Math.sin(t*20);dyn.box(null,f.x-s*.6,f.y-s*.6,f.z-s*.6,f.x+s*.6,f.y+s*.6,f.z+s*.6,[1,.9,.4]);
        if(dynT){dynT.box(null,f.x-s*1.6,f.y-s*1.6,f.z-s*1.6,f.x+s*1.6,f.y+s*1.6,f.z+s*1.6,[1,.45,.1],.55);const m=M.mul(M.tr(f.x,f.y,f.z),M.ry(t*9));dynT.box(m,-s*2.2,-.03,-.03,s*2.2,.03,.03,[1,.7,.2],.5);}}
      else if(f.k==='boom'&&dynT){const life=f.big?.8:.55,k=f.t/life,al=1-k,c=f.col||[1,.45,.1];ring(dynT,f.x,f.y+.06,f.z,f.r*Math.min(1,k*2.2),c,.7*al);
        const s=f.r*(.2+.2*Math.min(1,k*3))*(f.big?1:.85),m=M.mul(M.tr(f.x,f.y+s*.7,f.z),M.ry(f.t*4));
        dynT.box(m,-s,-s*.7,-s,s,s*.7,s,[1,.6,.15],.45*al);dynT.box(m,-s*.6,-s*.5,-s*.6,s*.6,s*.5,s*.6,[1,.9,.5],.6*al);}
      else if(f.k==='meteor'){const k=clamp(f.t/f.delay,0,1),y=f.y+26*(1-k),x=f.x-6*(1-k),z=f.z,s=f.r*.18;
        dyn.box(M.mul(M.tr(x,y+s,z),M.mul(M.ry(t*3),M.rx(t*2))),-s,-s,-s,s,s,s,[.35,.22,.15]);
        if(dynT){dynT.box(null,x-s*1.5,y,z-s*1.5,x+s*1.5,y+s*3,z+s*1.5,[1,.45,.1],.45);for(let i=1;i<=3;i++){const q=i*.12,tx=x-6*q*.3,ty=y+26*q*.3;dynT.box(null,tx-s*(1-i*.2),ty,z-s*(1-i*.2),tx+s*(1-i*.2),ty+s,z+s*(1-i*.2),[1,.6,.2],.3);}
          ring(dynT,f.x,f.y+.06,f.z,f.r,[1,.2,.1],.35+.3*Math.sin(t*14));ring(dynT,f.x,f.y+.06,f.z,f.r*k,[1,.5,.1],.5,16);}}
      else if(f.k==='ice'){const k=Math.min(1,f.t/.3),al=1-f.t/.8,r=f.r*k;if(dynT)ring(dynT,f.x,f.y+.06,f.z,r,[.6,.9,1],.75*al);
        if(dynT&&k<1)dynT.box(null,f.x-r,f.y+.03,f.z-r,f.x+r,f.y+.08,f.z+r,[.6,.88,1],.18*al);
        for(let i=0;i<16;i++){const a=i/16*TAU+.3,x=f.x+Math.cos(a)*r,z=f.z+Math.sin(a)*r,h=.6+.5*((i*7)%3)/2,m=M.mul(M.mul(M.tr(x,f.y,z),M.ry(-a)),M.rz((i%2?.25:-.25)));
          if(al>.1){dyn.box(m,-.1,0,-.1,.1,h*al+.1,.1,[.75,.93,1]);if(dynT)dynT.box(m,-.17,0,-.17,.17,(h*al+.1)*1.1,.17,[.6,.9,1],.35*al);}}}
      else if(f.k==='heal'&&dynT){const k=f.t/1.1,al=1-k;dynT.box(null,f.x-.9,f.y,f.z-.9,f.x+.9,f.y+4.2*Math.min(1,k*4),f.z+.9,[1,.95,.55],.25*al);ring(dynT,f.x,f.y+.06,f.z,f.r*Math.min(1,k*2),[1,.92,.4],.55*al);
        for(let i=0;i<8;i++){const a=i/8*TAU+t,rr=.6+.4*((i*3)%4)/3,y=f.y+.3+((k*2+i*.13)%1)*2.6;dyn.box(null,f.x+Math.cos(a)*rr-.05,y-.05,f.z+Math.sin(a)*rr-.05,f.x+Math.cos(a)*rr+.05,y+.05,f.z+Math.sin(a)*rr+.05,[1,.97,.7]);}}
      else if(f.k==='bolt'&&dynT){const p=f.pts||[],al=1-f.t/.3;
        for(let j=1;j<p.length;j++){const a=p[j-1],b=p[j];let px=a[0],py=a[1],pz=a[2];const n=5;
          for(let i=1;i<=n;i++){const k=i/n,j2=i<n?.45:0,x=a[0]+(b[0]-a[0])*k+(Math.random()-.5)*j2,y=a[1]+(b[1]-a[1])*k+(Math.random()-.5)*j2,z=a[2]+(b[2]-a[2])*k+(Math.random()-.5)*j2;
            const mx=(px+x)/2,my=(py+y)/2,mz=(pz+z)/2,h=Math.max(Math.abs(x-px),Math.abs(z-pz))/2+.05;dynT.box(null,mx-h,my-.05,mz-h,mx+h,my+.05,mz+h,[1,1,.6],.9*al);px=x;py=y;pz=z;}}}
      else if(f.k==='wind'&&dynT){const k=f.t/.5,al=1-k,s=CFG.SP.wind,half=Math.acos(s.cos),n=11;
        for(const q of[.45,.75,1]){const r=f.r*q*Math.min(1,k*1.8+.15);for(let i=0;i<n;i++){const a=f.yaw+(i/(n-1)-.5)*2*half,x=f.x+Math.sin(a)*r,z=f.z-Math.cos(a)*r,y=f.y+.4+q*.6;
          dynT.box(M.mul(M.tr(x,y,z),M.ry(Math.PI-a+Math.PI/2)),-.3,-.04,-.05,.3,.04,.05,[.85,1,.95],.6*al);}}}
      else if(f.k==='steam'&&dynT){const k=f.t/.7,al=1-k;for(let i=0;i<5;i++){const a=i*1.26,r=.4+k*1.6,s=.35+k*.6,x=f.x+Math.cos(a)*r,z=f.z+Math.sin(a)*r,y=f.y+k*1.4+i*.1;
          dynT.box(null,x-s,y-s,z-s,x+s,y+s,z+s,[.95,.97,1],.5*al);}}
    }
    /* Der Zauberer hat ein Geschenk: leuchtender Stab über seinem Hut */
    const w=SH.wizard;if(w&&!inHC()&&!(G.W&&G.W.noLager)&&!D().stab&&G.S.level>=CFG.GIFT_LV&&hyp(P.x-w.X,P.z-w.Z)<60){const y=3.25+.12*Math.sin(t*3),m=M.mul(M.tr(w.X,y,w.Z),M.mul(M.ry(t*1.5),M.rz(.5)));
      dyn.box(m,-.04,-.35,-.04,.04,.3,.04,WOOD);dyn.box(m,-.08,.3,-.08,.08,.46,.08,[.45,.75,1]);if(dynT)dynT.box(null,w.X-.3,y-.1,w.Z-.3,w.X+.3,y+.55,w.Z+.3,[.45,.75,1],.25);}
  }catch(e){err(e);}});

  /* ================= Anzeige: Fokus-Leiste, Status, Handy-Knöpfe ================= */
  G.css(`
#mgBar{height:13px;margin-top:3px;background:#0c1630;border:2px solid #000;position:relative;display:none}
#mgBar i{position:absolute;inset:0 auto 0 0;background:linear-gradient(#6fb8ff,#2f6fe0)}
#mgBar span{position:absolute;left:4px;top:0;font-size:10px;line-height:13px;text-shadow:0 1px 0 #000,1px 0 0 #000,-1px 0 0 #000,0 -1px 0 #000;white-space:nowrap;color:#fff}
body.mg-on #mgBar{display:block}
#mgBar.lo i{background:#4a5a80}
body.touch #mgBar{height:10px}body.touch #mgBar span{font-size:8px;line-height:10px}
#touch #tMg,#touch #tMgW{display:none;line-height:1.1}
body.touch.mg-on #touch #tMg,body.touch.mg-on #touch #tMgW{display:block}
#touch #tMg{right:6px;bottom:184px;width:58px;height:58px;font-size:9px;background:rgba(40,70,160,.6);border-color:rgba(160,210,255,.8)}
#touch #tMg small{display:block;font-size:7.5px;opacity:.9;margin-top:1px}
#touch #tMg.lo{background:rgba(40,46,70,.55);border-color:rgba(160,170,200,.5)}
#touch #tMgW{right:70px;bottom:190px;width:44px;height:40px;border-radius:10px;font-size:8px;background:rgba(40,50,110,.5)}
.mgSp{display:inline-block;min-width:86px;font-size:11px;opacity:.85}
.mgTop{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:13px;padding:2px 4px 8px}
.mgTop b{color:#9fd0ff}
.mgOn{color:#9be06a;font-size:12px}
`);
  const who=document.getElementById('who'),bar=document.createElement('div');bar.id='mgBar';bar.innerHTML='<i></i><span></span>';if(who)who.appendChild(bar);
  const tb=document.createElement('button'),tw=document.createElement('button');tb.id='tMg';tw.id='tMgW';tb.type=tw.type='button';tb.setAttribute('aria-label','Zaubern');tw.setAttribute('aria-label','Zauber wechseln');tw.innerHTML='Wech-<br>seln';
  try{const t=document.getElementById('touch');if(t){t.appendChild(tb);t.appendChild(tw);}}catch(e){}
  tb.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(G.state==='play')cast();});
  tw.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(G.state==='play')next(1);});
  let sig='';
  HOOK.hud.push(st=>{try{
    {const hm=HM();if(hm){document.body.classList.toggle('mg-on',!!hm.hud(st,tb));return;}}   /* hc22: Balkenstücke statt Fokus */
    const on=owned()&&!inParty();document.body.classList.toggle('mg-on',on);
    if(!on)return;
    const mx=fMax(),id=curSel(),c=cost(id),lo=fokus<c||cds[id]>0;
    const s=Math.floor(fokus)+'|'+mx+'|'+id+'|'+(lo?1:0)+'|'+Math.ceil(cds[id]||0);
    if(s!==sig){sig=s;bar.firstChild.style.width=(fokus/mx*100).toFixed(1)+'%';bar.lastChild.textContent='Fokus '+Math.floor(fokus)+' / '+mx;bar.classList.toggle('lo',fokus<c);
      tb.innerHTML='Zau-<br>bern<small>'+G.esc(CFG.SP[id].name)+(cds[id]>0?' '+Math.ceil(cds[id])+' s':'')+'</small>';tb.classList.toggle('lo',lo);}
    if(holding())st.push(CFG.SP[id].name+' · '+c+' Fokus'+(cds[id]>0?' · noch '+Math.ceil(cds[id])+' s':'')+(G.touch?'':' · K zaubern, Z wechseln'));
    if(shieldT>0)st.push('Zauber-Schild · '+Math.ceil(shieldT)+' s');
  }catch(e){err(e);}});

  /* ================= Tasten ================= */
  document.addEventListener('keydown',e=>{
    if(e.repeat||G.state!=='play'||e.ctrlKey||e.metaKey||e.altKey)return;if(e.target&&e.target.tagName==='INPUT')return;
    if(e.code===CFG.KEY_CAST){if(!owned()&&!inHC()&&!D().stab&&G.S.level<CFG.GIFT_LV)return;e.preventDefault();cast();}
    else if((e.key||'').toLowerCase()===CFG.KEY_NEXT&&owned()){e.preventDefault();next(e.shiftKey?-1:1);}
  });

  /* ================= Inventar: Reiter „Magie“ ================= */
  function tabHtml(){{const hm=HM();if(hm)return hm.tabHtml();}   /* hc22 */
    const d=D(),hc=inHC(),st=d.st,need=CFG.NEED(st);let h='';
    if(!d.stab&&!hc){h+=G.grp('Magie');
      h+=G.row(false,G.swt('#6fb8ff'),'Noch kein Zauberstab',G.S.level>=CFG.GIFT_LV?'Geh zum alten Zauberer im Lager. Er hat ein Geschenk für dich.':'Ab Level '+CFG.GIFT_LV+' schenkt dir der alte Zauberer im Lager einen Zauberstab.','');
      h+=G.grp('Diese Zauber kannst du lernen');for(const k of IDS){const s=CFG.SP[k];h+=G.row(false,G.swt(s.hex),s.name,s.t+' · '+s.cost+' Fokus · ab Magie-Stufe '+s.st,'');}return h;}
    h+=G.grp('Magie'+(hc?' (Hardcore-Welt: feste Werte, nur 3 Zauber)':''));
    h+='<div class="mgTop"><span>Magie-Stufe <b>'+st+'</b>'+(st<CFG.MAX_ST?' · '+G.fmt(d.xp)+' / '+G.fmt(need)+' Magie-XP':' (höchste)')+'</span><span>Fokus <b>'+Math.floor(fokus)+' / '+fMax()+'</b></span><span>Runenstaub <b>'+G.fmt(d.rune)+'</b></span><span>Skillpunkte frei <b>'+freePts()+'</b></span></div>';
    h+=G.row(false,'','So geht es',(G.touch?'Tipp auf Zaubern. Mit Wechseln suchst du den Zauber aus.':'Taste K zaubert, Taste Z wechselt den Zauber.')+' Mit dem Stab schlagen füllt den Fokus schneller. Der Kreis am Boden zeigt, wo der Zauber trifft. In der Mitte ist er am stärksten, am Rand halb so stark.','');
    h+=G.grp('Zauber');
    for(const k of IDS){const s=CFG.SP[k],ok=avail(k),sel=curSel()===k,l=d.up[k]||1,c=upCost(k);
      let small=s.t+' · '+cost(k)+' Fokus';
      if(!ok)small+=hc?' · nicht in der Hardcore-Welt':' · ab Magie-Stufe '+s.st;
      else if(!hc)small+=' · Zauber-Stufe '+l+' von 5'+(c?' · Verbessern: '+G.fmt(c.coins)+' Münzen + '+c.rune+' Runenstaub':'');
      let acts=G.act(sel?'Gewählt':'Wählen','mg:sel:'+k,!ok||sel);
      if(!hc&&c)acts+=G.act('Verbessern','mg:up:'+k,!ok||d.rune<c.rune||G.S.coins<c.coins);
      h+=G.row(sel,G.swt(s.hex),s.name+(ok&&!hc?' <span class="mgSp">Stufe '+l+'</span>':''),small,'<span class="acts">'+acts+'</span>');}
    if(!hc){h+=G.grp('Skill-Wege · '+freePts()+' Punkte frei');
      for(const p of PATHS){const n=d.sp[p.id];let small=p.t+' · '+n+' / '+CFG.SP_MAX;
        if(p.id==='zer')small+=' · jetzt +'+Math.round(n*CFG.ZER.dmg*100)+' % Schaden, +'+Math.round(n*CFG.ZER.r*100)+' % Fläche';
        else if(p.id==='fok')small+=' · jetzt +'+n*CFG.FOK.max+' Fokus, +'+Math.round(n*CFG.FOK.regen*100)+' % schneller';
        else small+=' · jetzt +'+Math.round(n*CFG.SCH.heal*100)+' % Heilung, Schild '+Math.round(Math.min(.4,n*CFG.SCH.shield)*100)+' %';
        h+=G.row(n>0,G.swt(p.col),p.name,small,G.act('+1 Punkt','mg:sp:'+p.id,freePts()<1||n>=CFG.SP_MAX));}
      h+=G.row(false,'','Runenstaub','Fällt manchmal von Zombies, von Bossen und Riesen immer. Du brauchst ihn zum Verbessern.','');
      if(magier())h+=G.row(true,G.swt('#7b3fc4'),'Held Magier','Dein Fokus füllt sich 25 % schneller, deine Zauber sind 10 % stärker.','');}
    return h;}
  G.invTab({id:'magie',label:'Magie',render:tabHtml});
  HOOK.shopAct.push((k,a)=>{if(k!=='mg')return false;
    if(a[1]==='sel'){if(select(a[2]))try{G.SND.buy();}catch(e){}}else if(a[1]==='up')upgrade(a[2]);else if(a[1]==='sp')addPt(a[2]);
    sig='';return true;});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('mg_first','Simsalabim','Wirke deinen ersten Zauber',()=>D().casts>=1,1);
    G.achDef('mg_st5','Zauberlehrling','Erreiche Magie-Stufe 5',()=>D().st>=5,2);
    G.achDef('mg_st20','Großer Magier','Erreiche Magie-Stufe 20',()=>D().st>=20,4);
    G.achDef('mg_dampf','Dampfkessel','Mach eine Dampf-Explosion: Feuer auf einen gefrorenen Zombie',()=>D().combos>=1,2);
    G.achDef('mg_nass','Nasser Blitz','Triff einen nassen Zombie mit dem Kettenblitz',()=>D().wet2>=1,2);
    G.achDef('mg_up5','Meisterzauber','Verbessere einen Zauber auf Stufe 5',()=>IDS.some(k=>(D().up[k]||1)>=5),3);
  }

  /* ================= Für Tests und andere Mods ================= */
  G.shared.magie={CFG,IDS,PATHS,TOOL,HTOOL,data:D,cast,next,select,upgrade,addPt,freePts,giveStab,giveHc,wizardTalk,gainM,setStufe,power,radius,cost,fMax,fRegen,avail,owned,inHC,
    aimPoint,aimZombie,fall,wet,explode,stabMelee,holdStab,statusAt,ring,zombiesNear,anim,addFx,   /* hc22: ring, zombiesNear, anim, addFx für mods/hcmagie.js */
    get fokus(){return fokus;},set fokus(v){fokus=clamp(+v||0,0,fMax());},get cds(){return cds;},get fx(){return fx;},get aim(){return aimC;},get shield(){return shieldT;},set shield(v){shieldT=+v||0;},
    resetCd(){for(const k in cds)cds[k]=0;}};
});
