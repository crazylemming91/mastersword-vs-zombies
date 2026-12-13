/* daynight: Tag und Nacht, Uhr, Sonne und Mond, Blutmond, Schlafen. Regeln stehen in MODS.md */
MVZ.mod('daynight',function(G){
'use strict';
const {HOOK,MOD}=G;

/* ================= Werte ================= */
const MORNING=6,EVENING=20;                       // Tag ist 06:00 bis 20:00, Nacht 20:00 bis 06:00
const RATE_DAY=(EVENING-MORNING)/(10*60);         // Spielstunden pro Sekunde: 14 Stunden in 10 Minuten
const RATE_NIGHT=(24-EVENING+MORNING)/(5*60);     // 10 Stunden in 5 Minuten
const START_HOUR=8;                               // neues Spiel: Tag 1, 08:00
const NIGHT_DMG=2.5;                              // Zombie-Schaden in der Nacht
const BLOOD_EVERY=5;                              // jede fünfte Nacht ist Blutmond
const REVIVE_MAX=30,REVIVE_MUL=3,ZOMBIE_LIMIT=45; // Wiederbelebung um Mitternacht
const WARN_HOUR=23;                               // Warnung vor Mitternacht

/* Himmel, Licht, Nebel und Sterne über den Tag. Dazwischen wird weich gemischt. */
const DAY_SKY=[.56,.79,.95],NIGHT_SKY=[.05,.08,.2],NIGHT_LIGHT=[.5,.6,.95],WHITE=[1,1,1];
const KEY=[
  [0,    NIGHT_SKY,     NIGHT_LIGHT,   .85,1],
  [4.7,  NIGHT_SKY,     NIGHT_LIGHT,   .85,1],
  [5.6,  [.38,.29,.45], [.66,.62,.86], .9, .4],
  [6.3,  [.94,.63,.45], [.97,.84,.74], 1,  0],
  [7.6,  DAY_SKY,       WHITE,         1,  0],
  [18.2, DAY_SKY,       WHITE,         1,  0],
  [19.4, [.96,.58,.36], [1,.82,.64],   1,  0],
  [20.2, [.46,.29,.45], [.72,.62,.84], .92,.35],
  [21.1, NIGHT_SKY,     NIGHT_LIGHT,   .85,1],
  [24,   NIGHT_SKY,     NIGHT_LIGHT,   .85,1]];
const BLOOD_SKY=[.36,.04,.05],BLOOD_LIGHT=[1.25,.37,.35],BLOOD_FOG=.75;

/* ================= Zustand ================= */
let D={day:1,hour:START_HOUR,dead:[],rev:0};      // wird beim Start durch die gespeicherten Daten ersetzt
let last=0,warned=0,stars=0,blood=0,fogK=1,sig='';
let forced=false;                                 // erzwungener Blutmond (forceBlood), wird nicht gespeichert
const sky=[0,0,0],lig=[0,0,0];
const isNight=h=>h>=EVENING||h<MORNING;
const phase=()=>!isNight(D.hour)?0:D.day%BLOOD_EVERY===0?2:1;   // nach der Uhr: 0 Tag, 1 Nacht, 2 Blutmond
function load(){
  D=G.data('daynight',{day:1,hour:START_HOUR,dead:[],rev:0});
  D.day=D.day>=1?Math.floor(D.day):1;
  if(!(D.hour>=0&&D.hour<24))D.hour=START_HOUR;
  if(!Array.isArray(D.dead))D.dead=[];
  last=phase();sig='';forced=false;               // ein erzwungener Blutmond endet beim Weltwechsel
}
function advance(dt){
  let left=dt;
  for(let i=0;i<6&&left>0;i++){
    const n=isNight(D.hour),rate=n?RATE_NIGHT:RATE_DAY,end=!n?EVENING:D.hour>=EVENING?24:MORNING,h=D.hour+left*rate;
    if(h<end){D.hour=h;return;}
    left=Math.max(0,left-(end-D.hour)/rate);
    if(end===24)D.hour=0;else{D.hour=end;if(end===MORNING)D.day++;}
  }
}

/* ================= Meldungen ================= */
const morningText=rest=>'Tag '+D.day+' beginnt.'+(D.day%BLOOD_EVERY===0?' Heute Nacht ist Blutmond!':rest||'');
function morningSound(){G.beep(523,.14,'triangle',.05);setTimeout(()=>G.beep(784,.24,'triangle',.05),130);}
function onMorning(){
  D.dead=[];
  G.toast('Guten Morgen! '+morningText(forced?'':' Die Zombies sind wieder normal stark.'));morningSound();
}
function onNight(){
  D.dead=[];
  G.toast(forced?'Es wird Nacht.':'Es wird Nacht. Zombies machen jetzt 2,5-mal so viel Schaden!');G.beep(247,.5,'triangle',.05,-110);
}
function onBlood(){
  D.dead=[];D.rev=0;warned=0;
  G.banner('Blutmond!');G.toast('Blutmond! Besiegte Zombies stehen um Mitternacht wieder auf.');
  G.beep(98,1.1,'sawtooth',.07,-38);setTimeout(()=>G.beep(73,1.3,'sawtooth',.07,-24),380);
}

/* ================= Blutmond: Wiederbelebung ================= */
HOOK.kill.push((z,reward)=>{
  if(!reward||phase()!==2||D.hour<EVENING||!z.t||z.t.flee||z.t.size>1.5||z.boss||z.noCorpse)return;        // nur vom Spieler besiegt, nur vor Mitternacht
  D.dead.push([z.t.k,Math.round(z.x*10)/10,Math.round(z.z*10)/10,G.S.world]);
  if(D.dead.length>REVIVE_MAX)D.dead.shift();
});
function revive(){
  D.rev=D.day;
  const w=G.S.world,list=D.dead.filter(e=>e[3]===w&&G.ZT[e[0]]&&!G.inLager(e[1],e[2]));D.dead=[];
  let live=0;for(const z of G.zombies)if(!z.dead&&!(z.dying>0))live++;
  const n=Math.min(list.length,REVIVE_MAX,Math.max(0,ZOMBIE_LIMIT-live));
  for(const e of list.slice(list.length-n)){
    const x=e[1]+G.rnd(-.25,.25),z=e[2]+G.rnd(-.25,.25);
    if(G.shared.corpses&&G.shared.corpses.take)G.shared.corpses.take(e[1],e[2],1);
    G.spawnFree(e[0],x,z,REVIVE_MUL);G.puff(x,.7,z,[.9,.12,.1],6);
  }
  if(!n)return;
  G.banner('Mitternacht!');
  G.toast(n===1?'Ein besiegter Zombie steht wieder auf. Er ist dreimal so stark!':n+' besiegte Zombies stehen wieder auf. Sie sind dreimal so stark!');
  G.beep(120,.7,'sawtooth',.08,160);G.noise(.5,.12,500);
}

/* ================= Ablauf ================= */
const lerp=(a,b,t)=>a+(b-a)*t,sm=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
function sample(h){
  let i=0;while(i<KEY.length-2&&h>=KEY[i+1][0])i++;
  const a=KEY[i],b=KEY[i+1],t=sm((h-a[0])/(b[0]-a[0]));
  for(let j=0;j<3;j++){sky[j]=lerp(a[1][j],b[1][j],t);lig[j]=lerp(a[2][j],b[2][j],t);}
  fogK=lerp(a[3],b[3],t);stars=lerp(a[4],b[4],t);
}
function bloodAmount(){
  if(D.day%BLOOD_EVERY)return 0;
  return D.hour<MORNING?sm(MORNING-D.hour):sm(D.hour-(EVENING-.5));   // wird ab 19:30 rot, verblasst ab 05:00
}
/* 13.12. Mehrspieler: die Uhr des Gastgebers gilt für alle in seiner Welt (Tag, Nacht, Blutmond gleichzeitig). Der Gast lässt seine Uhr dann nicht selbst laufen. */
const NETC={ch:'clk',every:2,min:.5,
  get(){return{d:D.day,h:Math.round(D.hour*1000)/1000,f:forced?1:0};},
  set(v){if(!v)return;const d=Math.floor(+v.d),h=+v.h;if(d>=1)D.day=d;if(h===h)D.hour=((h%24)+24)%24;if(forced!==!!v.f){forced=!!v.f;sig='';}}};
(G.mpStates=G.mpStates||[]).push(NETC);
const follow=()=>!!(NETC.h&&NETC.h.got);
(G.mpEvents=G.mpEvents||{})['clock:sleep']={fn:()=>{sleepNow();}};
HOOK.update.push(dt=>{
  if(!follow())advance(dt);
  const p=phase();
  if(p!==last){last=p;if(p===2)onBlood();else if(p===1)onNight();else onMorning();}
  if(p===2){
    if(D.hour<MORNING){if(D.rev!==D.day)revive();}
    else if(D.hour>=WARN_HOUR&&warned!==D.day){warned=D.day;if(D.dead.length)G.toast('Gleich ist Mitternacht! Dann stehen die besiegten Zombies wieder auf.');}
  }
  sample(D.hour);blood=bloodAmount();
  if(forced){blood=1;stars=1;}                   // erzwungen: Himmel wie in einer Blutmond-Nacht, auch am Tag
  for(let j=0;j<3;j++){MOD.sky[j]=lerp(sky[j],BLOOD_SKY[j],blood);MOD.light[j]*=lerp(lig[j],BLOOD_LIGHT[j],blood);}
  const f=lerp(fogK,BLOOD_FOG,blood);MOD.fog[0]*=f;MOD.fog[1]*=f;
  if(p)MOD.zDmg*=NIGHT_DMG;
});
HOOK.world.push(load);
HOOK.start.push(load);

/* ================= Sonne, Mond und Sterne ================= */
const TILT=.45,CT=Math.cos(TILT),ST=Math.sin(TILT);   // der Bogen ist etwas nach Süden geneigt
const SUNV=(()=>{const l=Math.hypot(.45,.8,.4);return[.45/l,.8/l,.4/l];})();   // Lichtrichtung aus dem Kern
const mat=new Float32Array(16),col=[0,0,0];mat[15]=1;
/* Stellt eine Fläche auf den Bogen: a=0 Osten, a=Pi/2 ganz oben, a=Pi Westen. Gibt zurück, wie hell der Kern sie zeichnet. */
function place(a,R,ex,ey,ez){
  const c=Math.cos(a),s=Math.sin(a),dx=c,dy=s*CT,dz=s*ST;
  mat[0]=0;mat[1]=-ST;mat[2]=CT;mat[4]=-s;mat[5]=c*CT;mat[6]=c*ST;mat[8]=dx;mat[9]=dy;mat[10]=dz;
  mat[12]=ex+dx*R;mat[13]=ey+dy*R;mat[14]=ez+dz*R;
  return .64+.36*Math.max(0,-(dx*SUNV[0]+dy*SUNV[1]+dz*SUNV[2]))-.05*dy;
}
/* Eckige Fläche. k mischt die Farbe mit dem Himmel (0 unsichtbar, 1 volle Farbe), weil der Himmel ohne Durchsicht gezeichnet wird. */
function square(mesh,cx,cy,h,r,g,b,k,l){
  const s=MOD.sky;col[0]=lerp(s[0],r,k)/l;col[1]=lerp(s[1],g,k)/l;col[2]=lerp(s[2],b,k)/l;
  mesh.box(mat,cx-h,cy-h,0,cx+h,cy+h,0,col);
}
const STARS=[];
for(let i=0;i<70;i++){
  const a=G.hash(i,11)*6.2832,y=.07+.9*G.hash(i,23),r=Math.sqrt(1-y*y),x=Math.cos(a)*r,z=Math.sin(a)*r;
  const ax=Math.abs(y)>=Math.abs(x)&&Math.abs(y)>=Math.abs(z)?1:Math.abs(x)>=Math.abs(z)?0:2;
  STARS.push([x*400,y*400,z*400,ax,1+1.5*G.hash(i,37),.55+.45*G.hash(i,53)]);
}
const FORCE_MOON=.79;                             // Platz des Mondes bei erzwungenem Blutmond am Tag: im Südosten, etwa 40 Grad hoch
const CRATERS=[[-.42,.36,.26],[.4,-.18,.22],[.12,.56,.14],[-.24,-.5,.18],[.5,.42,.1]];
HOOK.sky.push((mesh,ex,ey,ez)=>{
  const h=D.hour,s=MOD.sky,wx=G.shared.weather;
  /* Sterne */
  const sk=wx&&(wx.rain||wx.snow)?0:stars*(1-.45*blood);
  if(sk>.03)for(const t of STARS){
    const k=sk*t[5],l=t[3]===1?.59:.64,x=ex+t[0],y=ey+t[1],z=ez+t[2],d=t[4];
    col[0]=lerp(s[0],1,k)/l;col[1]=lerp(s[1],lerp(.97,.7,blood),k)/l;col[2]=lerp(s[2],lerp(1,.6,blood),k)/l;
    if(t[3]===1)mesh.box(null,x-d,y,z-d,x+d,y,z+d,col);else if(t[3]===0)mesh.box(null,x,y-d,z-d,x,y+d,z+d,col);else mesh.box(null,x-d,y-d,z,x+d,y+d,z,col);
  }
  /* Sonne: geht um 06:00 im Osten auf und um 20:00 im Westen unter */
  if(!forced&&h>MORNING-.8&&h<EVENING+.8){
    const a=Math.PI*(h-MORNING)/(EVENING-MORNING),l=place(a,300,ex,ey,ez),up=G.clamp(Math.sin(a)*2.2,0,1);
    square(mesh,0,0,33,1,1,.85,.3,l);
    square(mesh,0,0,22,1,.74+.2*up,.28+.4*up,1,l);
    square(mesh,0,0,13,1,.9+.08*up,.6+.3*up,1,l);
  }
  /* Mond: geht um 18:00 im Osten auf, steht um Mitternacht am höchsten und geht um 06:00 unter */
  const hm=h<12?h+24:h;
  if(hm>17.4||forced){
    let a=Math.PI*(hm-18)/12;
    if(forced)a=hm>17.4?G.clamp(a,FORCE_MOON,Math.PI-FORCE_MOON):FORCE_MOON;   // erzwungen: der rote Mond steht immer gut sichtbar am Himmel
    const l=place(a,300,ex,ey,ez),k=.3+.7*stars,sz=17+5*blood;
    const r=lerp(.93,1,blood),g=lerp(.95,.17,blood),b=lerp(1,.12,blood);
    square(mesh,0,0,sz*1.5,r,g,b,k*lerp(.14,.3,blood),l);
    square(mesh,0,0,sz,r,g,b,k,l);
    for(const c of CRATERS)square(mesh,c[0]*sz,c[1]*sz,c[2]*sz,r*lerp(.78,.66,blood),g*lerp(.82,.4,blood),b*lerp(.9,.5,blood),k,l);
  }
});

/* ================= Uhr in der Anzeige ================= */
/* Am Computer rechts neben der Karte, unten bündig. Am Handy unter der Karte. So bleibt oben Platz für Events und Meldungen. */
G.css('#dnClock{position:absolute;left:175px;top:180px;display:flex;align-items:center;gap:8px;padding:4px 10px;font-size:16px;white-space:nowrap}'+
  '#dnClock i{width:14px;height:14px;flex:none;background:#f4c430;box-shadow:0 0 0 2px #a87a00}'+
  '#dnClock small{font:400 11px var(--f-display);letter-spacing:.04em;color:var(--gold);margin-left:8px}'+
  '#dnClock.n i{background:#e6ecf5;box-shadow:0 0 0 2px #7f8ba3}#dnClock.n small{color:#b9c8ee}'+
  '#dnClock.b{border-color:#b9352f}#dnClock.b i{background:#e0342e;box-shadow:0 0 0 2px #7a1512}#dnClock.b small{color:#ff8a80}'+
  'body.touch #dnClock{left:4px;top:128px;gap:6px;padding:2px 6px;font-size:11px}'+
  'body.touch #dnClock i{width:8px;height:8px;box-shadow:0 0 0 1px #a87a00}'+
  'body.touch #dnClock.n i{box-shadow:0 0 0 1px #7f8ba3}body.touch #dnClock.b i{box-shadow:0 0 0 1px #7a1512}'+
  'body.touch #dnClock small{font-size:8px;margin-left:5px}');
const elClock=G.hud('<div id="dnClock" class="plate"><i></i><span><b>Tag 1 · 08:00</b><small>Tag</small></span></div>');
const elTime=elClock.querySelector('b'),elPhase=elClock.querySelector('small');
const two=n=>(n<10?'0':'')+n;
HOOK.hud.push(st=>{
  const m=Math.floor(D.hour*60+1e-6),hh=Math.floor(m/60)%24,mm=m%60,p=phase(),b=p===2||forced,s=D.day+'|'+hh+'|'+mm+'|'+p+'|'+forced;
  if(s!==sig){sig=s;
    elTime.textContent='Tag '+D.day+' · '+two(hh)+':'+two(mm);
    elPhase.textContent=b?'Blutmond':p===1?'Nacht':'Tag';
    const cls='plate'+(b?' b':p===1?' n':'');if(elClock.className!==cls)elClock.className=cls;}
  if(b){const n=p===2&&D.hour>=EVENING?D.dead.length:0;st.push((p?'Blutmond: Zombies 2,5× Schaden':'Blutmond')+(n?' · '+n+(n===1?' steht':' stehen')+' um Mitternacht auf':''));}
  else if(p===1)st.push('Nacht: Zombies 2,5× Schaden');
});

/* ================= Für andere Mods und Tests ================= */
function sleep(){
  /* Mehrspieler: Schlafen gilt für alle (sonst stellt die Uhr des Gastgebers die Nacht gleich wieder her) */
  try{const m=G.shared.mp;if(m&&m.gate&&phase()===1&&!forced&&m.gate('clock:sleep',[]))return true;}catch(e){}
  return sleepNow();
}
function sleepNow(){
  const p=phase();
  if(p===0){G.toast('Du kannst nur nachts schlafen.');return false;}
  if(p===2||forced){G.toast('Bei Blutmond kannst du nicht schlafen!');return false;}
  D.day++;D.hour=MORNING;D.dead=[];last=0;
  G.toast('Gut geschlafen! '+morningText());morningSound();G.save();
  return true;
}
G.shared.clock={
  get day(){return D.day;},get hour(){return D.hour;},get night(){return isNight(D.hour);},get bloodMoon(){return forced||phase()===2;},
  get pending(){return D.dead.length;},                       // gemerkte Zombies für die Wiederbelebung
  get forced(){return forced;},
  /* Blutmond sofort ein- oder ausschalten, egal wie spät es ist. Die Uhr läuft weiter. Kein Wiederbeleben, keine Meldung. */
  forceBlood(on){forced=!!on;sig='';},
  sleep,
  set(hour){const h=+hour;if(h===h)D.hour=((h%24)+24)%24;},  // stellt nur die Uhrzeit, der Tag bleibt
  setDay(n){n=Math.floor(+n);if(n>=1)D.day=n;}
};
G.shared.daynight=G.shared.clock;
});
