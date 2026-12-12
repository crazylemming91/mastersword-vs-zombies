/* eggs: Eier aus dem Shop, Schafsdecke fürs Bett, Ausbrüten und Baby-Schafe und Baby-Kühe im Haus. Siehe MODS.md */
MVZ.mod('eggs',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const hyp=Math.hypot,rnd=G.rnd,clamp=G.clamp,hex=G.hex,TAU=Math.PI*2;

  /* ---------- Werte (Vorschläge, hier leicht zu ändern) ---------- */
  const CFG={
    price:{schaf:400,kuh:800},   /* Münzen für ein Ei */
    blanketWool:3,               /* Wolle für eine Schafsdecke */
    nestMax:3,                   /* so viele Eier passen unter die Decke */
    hatchDays:3,                 /* Spieltage bis zum Schlüpfen */
    houseMax:4,                  /* so viele Tiere passen ins Haus */
    growDays:5,                  /* gefütterte Tage, bis ein Tier ausgewachsen ist */
    daySeconds:900,              /* ohne Uhr-Mod zählen 15 Minuten Spielzeit als ein Tag */
    babySize:.5,fullSize:1,      /* Größe im Vergleich zu den Tieren draußen */
    loot:{schaf:{wolle:3,fleisch:2},kuh:{fleisch:6}},   /* das gibt es beim Schlachten */
    shearWool:1,                 /* Wolle beim Scheren, einmal am Tag */
    askTime:4,                   /* so viele Sekunden hat man für das zweite Drücken beim Schlachten */
    hatchGap:3                   /* Sekunden zwischen zwei schlüpfenden Eiern, damit man jede Meldung lesen kann */
  };
  const KIND={
    schaf:{mat:'schafei',egg:'Schaf-Ei',baby:'Baby-Schaf',name:'Schaf',ein:'Ein',das:'Das',es:'es',Es:'Es',say:'Mäh!',col:'#f1e7cb'},
    kuh:{mat:'kuhei',egg:'Kuh-Ei',baby:'Baby-Kuh',name:'Kuh',ein:'Eine',das:'Die',es:'sie',Es:'Sie',say:'Muh!',col:'#e9c9b8'}};
  const SORTS=['schaf','kuh'];
  const MATNAME={wolle:'Wolle',fleisch:'Fleisch',getreide:'Getreide'};
  G.matDef('schafei','Schaf-Ei',KIND.schaf.col,'schlüpft im Bett unter der Schafsdecke');
  G.matDef('kuhei','Kuh-Ei',KIND.kuh.col,'schlüpft im Bett unter der Schafsdecke');
  G.matDef('schafsdecke','Schafsdecke','#e3e0d3','gehört im Haus aufs Bett und hält Eier warm');

  /* ---------- Haus und Bett (Maße aus dem Kern und aus house.js) ---------- */
  const RX0=3.5,RX1=12.5,RZ0=55.5,RZ1=62.5;           /* Innenraum. Die Tür in der Südwand hat keine Kollision, darum bleiben die Tiere immer in diesem Rechteck */
  const BEDX=7,BEDZ=57.1,BEDR=.9;                     /* eigener Benutzen-Punkt rechts neben dem Bett. „Schlafen“ sitzt am Fußende bei (6,2 | 57,3) */
  const NEST=[[5.93,56.98],[6.2,56.98],[6.47,56.98]]; /* hier liegen die Eier auf der Decke */
  const BORN=[[7.35,57.5],[7.6,58.4],[6.3,58.5],[8.3,58.9]];   /* hier landet ein frisch geschlüpftes Baby */
  const inRoomP=()=>P.x>RX0&&P.x<RX1&&P.z>RZ0&&P.z<RZ1;
  function inHouse(){const h=G.shared.house;return h&&typeof h.inHouse==='function'?!!h.inHouse():P.x>3.4&&P.x<12.6&&P.z>55.4&&P.z<63.2;}

  /* ---------- gespeicherte Daten ---------- */
  /* schaf, kuh: Eier im Bestand. decke: Schafsdecken im Bestand. bed: Decke liegt auf dem Bett.
     nest: Eier im Bett {k Sorte, d Lege-Tag, s Platz}. an: Tiere {k Sorte, fed gefütterte Tage, last letzter Fütter-Tag, sh letzter Scher-Tag}.
     t: eigene Spielzeit, falls es keine Uhr gibt. hatched, raised, done: Zähler für geschlüpft, großgezogen, geschlachtet. */
  const DEF={schaf:0,kuh:0,decke:0,bed:false,nest:null,an:null,t:0,hatched:0,raised:0,done:0};
  const num=v=>typeof v==='number'&&isFinite(v)&&v>0?Math.floor(v):0;
  let dat=null;
  function D(){
    const S=G.S;
    if(!dat||!S.mods||S.mods.eggs!==dat){
      const d=G.data('eggs',DEF);
      for(const k of['schaf','kuh','decke','hatched','raised','done'])d[k]=num(d[k]);
      d.t=typeof d.t==='number'&&d.t>0&&isFinite(d.t)?d.t:0;d.bed=!!d.bed;
      d.nest=(Array.isArray(d.nest)?d.nest:[]).filter(e=>e&&KIND[e.k]).slice(0,CFG.nestMax);
      const used=[];
      for(const e of d.nest){e.d=num(e.d)||1;if(!Number.isInteger(e.s)||e.s<0||e.s>=CFG.nestMax||used[e.s]){let s=0;while(used[s])s++;e.s=s;}used[e.s]=true;}
      d.an=(Array.isArray(d.an)?d.an:[]).filter(a=>a&&KIND[a.k]);
      for(const a of d.an){a.fed=Math.min(CFG.growDays,num(a.fed));a.last=num(a.last);a.sh=num(a.sh);}
      dat=d;
    }
    return dat;
  }
  /* Der Bestand steht zusätzlich als Material im Inventar unter „Sachen“. Die Zahlen hier sind die echten. */
  function setMat(id,n){const h=G.matCount(id);if(h!==n)G.mat(id,n-h);}
  function sync(){const d=D();setMat('schafei',d.schaf);setMat('kuhei',d.kuh);setMat('schafsdecke',d.decke);}

  /* ---------- Tage ---------- */
  function clockDay(){const c=G.shared.clock;return c&&typeof c.day==='number'&&c.day>=1?Math.floor(c.day):0;}
  function today(){return clockDay()||1+Math.floor(D().t/CFG.daySeconds);}
  const grown=rec=>rec.fed>=CFG.growDays;
  const hungry=(rec,t)=>!grown(rec)&&rec.last!==t;
  function rest(e){const t=today();return Math.max(0,CFG.hatchDays-(t-Math.min(e.d,t)));}
  function restTxt(e){const r=rest(e);return r<=0?(D().an.length>=CFG.houseMax?'wartet, bis im Haus Platz ist':'schlüpft gleich'):r===1?'schlüpft morgen':'schlüpft in '+r+' Tagen';}
  function lootTxt(k){const L=CFG.loot[k],p=[];for(const id in L)p.push(L[id]+' '+(MATNAME[id]||id));return p.join(' und ');}
  const no=t=>{G.SND.no();G.toast(t);return false;};
  /* Wichtige Meldung, bei der gleichzeitig ein Erfolg kommt: Der Kern zeigt dann sofort „Erfolg: …“ und überdeckt sie.
     Darum kommt sie nach gut 3 Sekunden noch einmal. */
  function tell(t,again){G.toast(t);if(again)setTimeout(()=>{if(G.state==='play')G.toast(t);},3300);}
  const achSoon=id=>!!(G.achDef&&G.S.ach&&!G.S.ach[id]);

  /* =====================================================================
     Kaufen, Nähen, Decke und Eier ins Bett
     ===================================================================== */
  function buy(k){
    const K=KIND[k];if(!K||!G.pay(G.cp(CFG.price[k])))return false;
    const d=D();d[k]++;sync();
    G.toast(K.egg+' gekauft. '+(d.bed?'Leg es im Haus unter die Schafsdecke.':d.decke?'Leg erst die Schafsdecke im Haus aufs Bett.':'Jetzt brauchst du noch eine Schafsdecke.'));
    return true;
  }
  function sew(){
    const d=D();
    if(d.bed)return no('Deine Schafsdecke liegt schon auf dem Bett.');
    if(d.decke>0)return no('Du hast schon eine Schafsdecke. Leg sie im Haus aufs Bett.');
    const miss=CFG.blanketWool-G.matCount('wolle');
    if(miss>0)return no('Dir fehl'+(miss===1?'t':'en')+' noch '+miss+' Wolle. Schlag draußen ein Schaf mit dem Schwert, dann bekommst du welche.');
    G.mat('wolle',-CFG.blanketWool);d.decke=1;sync();G.SND.buy();
    G.toast('Schafsdecke genäht! Leg sie im Haus aufs Bett. Stell dich dazu neben das Bett.');
    return true;
  }
  function placeBlanket(){
    const d=D();
    if(d.bed)return no('Die Schafsdecke liegt schon auf dem Bett.');
    if(d.decke<1)return no('Du hast keine Schafsdecke. Im Shop unter „Eier“ nähst du eine aus '+CFG.blanketWool+' Wolle.');
    d.decke--;d.bed=true;sync();
    G.puff(6.2,.9,57.1,C_WOOL,10);G.noise(.16,.08,700);G.beep(330,.14,'triangle',.04,-90);
    G.toast('Die Schafsdecke liegt jetzt auf dem Bett. Darunter haben es Eier schön warm.');
    G.save();return true;
  }
  function freeSlot(d){for(let s=0;s<CFG.nestMax;s++)if(!d.nest.some(e=>e.s===s))return s;return 0;}
  function lay(k){
    const d=D(),K=KIND[k];if(!K)return false;
    if(d[k]<1)return no('Du hast kein '+K.egg+'. Im Shop unter „Eier“ gibt es welche.');
    if(!d.bed)return no('Die Eier brauchen erst eine Schafsdecke, sonst ist es ihnen zu kalt.');
    if(d.nest.length>=CFG.nestMax)return no('Unter die Decke passen nur '+CFG.nestMax+' Eier.');
    const e={k,d:today(),s:freeSlot(d)};d[k]--;d.nest.push(e);sync();
    G.puff(NEST[e.s][0],.85,NEST[e.s][1],C_WOOL,5);G.beep(620,.09,'triangle',.04,240);
    G.toast('Das '+K.egg+' liegt jetzt warm unter der Decke. In '+CFG.hatchDays+' Tagen schlüpft ein Baby.');
    G.save();return true;
  }
  const needHouse=()=>inHouse()||no('Dafür musst du im Haus im Lager sein.');
  /* Nachsehen: über jedem Ei steht kurz, wie lange es noch braucht */
  function look(){
    const d=D();if(!d.nest.length)return;
    const full=d.an.length>=CFG.houseMax,short=e=>{const r=rest(e);return r<=0?(full?'wartet auf Platz':'schlüpft gleich'):r===1?'morgen':'noch '+r+' Tage';};
    for(const e of d.nest)G.floatText(NEST[e.s][0],1.15+e.s*.12,NEST[e.s][1],short(e),'gain');
    G.toast(d.nest.map(e=>KIND[e.k].egg+': '+short(e)).join(' · '));
    G.beep(540,.06,'triangle',.03,120);
  }
  function useBed(){
    const d=D(),n=d.schaf+d.kuh;
    if(!d.bed){if(d.decke>0)placeBlanket();else no('Die Eier brauchen erst eine Schafsdecke, sonst ist es ihnen zu kalt.');return;}
    if(n<1){look();return;}
    if(d.schaf>0&&d.kuh>0&&d.nest.length<CFG.nestMax){G.openInv('aufzucht');return;}   /* beide Sorten da: im Tab aussuchen */
    lay(d.schaf>0?'schaf':'kuh');
  }

  /* =====================================================================
     Schlüpfen
     ===================================================================== */
  function hatch(e){
    const d=D(),K=KIND[e.k],first=!d.hatched,rec={k:e.k,fed:0,last:0,sh:0};
    d.an.push(rec);d.hatched++;
    houseSolids();const a=mkRt(rec);place(a,BORN);rt.push(a);a.hop=HOP;
    const nx=NEST[e.s][0],nz=NEST[e.s][1];
    G.puff(nx,.95,nz,C_SHELL,14);G.puff(a.x,.5,a.z,C_SHELL,6);
    G.noise(.1,.12,3000);setTimeout(()=>G.noise(.08,.1,3600),140);setTimeout(()=>G.beep(880,.1,'triangle',.05,320),300);setTimeout(()=>voice(a,1),620);
    G.banner('Geschlüpft!');
    tell(K.ein+' '+K.baby+' ist geschlüpft!'+(first?' Füttere '+K.es+' jeden Tag mit Getreide oder Fleisch.':inRoomP()?'':' '+K.Es+' wartet im Haus auf dich.'),achSoon('eggs1'));
    G.save();return a;
  }
  /* lässt höchstens ein Ei schlüpfen. force: auch wenn die Tage noch nicht um sind (für Tests) */
  function hatchCheck(force){
    const d=D(),t=today();
    for(let i=0;i<d.nest.length;i++){
      const e=d.nest[i];
      if(e.d>t)e.d=t;                                   /* die Uhr wurde zurückgestellt */
      if(!force&&t-e.d<CFG.hatchDays)continue;
      if(d.an.length>=CFG.houseMax){
        if(!e.w){e.w=1;G.toast('Ein Ei will schlüpfen, aber im Haus ist kein Platz. Dort wohnen schon '+CFG.houseMax+' Tiere.');}
        return null;}
      d.nest.splice(i,1);return hatch(e);
    }
    return null;
  }

  /* =====================================================================
     Füttern, Streicheln, Scheren, Schlachten
     ===================================================================== */
  function voice(a,vol){
    const cow=a.s.k==='kuh',g=(a.sc-CFG.babySize)/(CFG.fullSize-CFG.babySize||1),v=vol||1;
    if(cow)G.beep(250-100*g,.4+.15*g,'sawtooth',.045*v,-50);else G.beep(560-190*g,.24+.06*g,'sawtooth',.036*v,-90);
    G.floatText(a.x,top(a)+.25,a.z,KIND[a.s.k].say,'gain');
  }
  const top=a=>(a.s.k==='kuh'?1.45:1.08)*a.sc;
  function count(){const d=D(),t=today();let n=0;for(const a of d.an)if(hungry(a,t))n++;hungryN=n;}
  function setFed(rec,n){
    const d=D(),was=grown(rec);rec.fed=clamp(Math.floor(n)||0,0,CFG.growDays);
    const a=rtOf(rec);if(a){size(a);if(!fits(a)&&!fitAt(a,a.x,a.z))place(a,null);}   /* das größere Tier braucht mehr Platz */
    if(!was&&grown(rec)){d.raised++;return true;}
    return false;
  }
  function feed(i){
    const d=D(),rec=d.an[i];if(!rec)return false;
    const K=KIND[rec.k],t=today(),a=rtOf(rec);
    if(grown(rec))return no(K.das+' '+K.name+' ist schon ausgewachsen und braucht kein Futter mehr.');
    if(rec.last===t)return no(K.das+' '+K.baby+' ist für heute satt. Morgen hat '+K.es+' wieder Hunger.');
    let food='getreide';
    if(G.matCount('getreide')<1){food='fleisch';if(G.matCount('fleisch')<1)return no('Du hast kein Futter. Ernte Getreide auf dem Feld im Lager.');}
    G.mat(food,-1);rec.last=t;
    const done=setFed(rec,rec.fed+1);count();
    if(a){a.hop=HOP;G.puff(a.x,top(a)*.7,a.z,food==='getreide'?C_GRAIN:C_MEAT,5);G.floatText(a.x,top(a)+.3,a.z,'−1 '+MATNAME[food],'gain');}
    G.SND.eat();setTimeout(()=>G.SND.eat(),160);
    if(done){
      G.banner('Ausgewachsen!');G.SND.quest();if(a)G.puff(a.x,top(a)*.6,a.z,[1,.92,.4],12);
      tell(rec.k==='schaf'?'Dein Schaf ist ausgewachsen! Du kannst es jeden Tag scheren oder schlachten.':'Deine Kuh ist ausgewachsen! Du kannst sie jetzt schlachten.',achSoon('eggs2')||(d.raised>=10&&achSoon('eggs3')));
    }else G.toast(K.das+' '+K.baby+' frisst 1 '+MATNAME[food]+' und wächst. Tag '+rec.fed+' von '+CFG.growDays+'.');
    G.save();return true;
  }
  function pet(i){
    const rec=D().an[i];if(!rec)return false;const K=KIND[rec.k],a=rtOf(rec);
    if(a){a.hop=HOP;voice(a,.8);}
    G.toast(K.das+' '+K.baby+' ist satt und zufrieden. Tag '+rec.fed+' von '+CFG.growDays+'.');
    return true;
  }
  function shear(i){
    const rec=D().an[i];if(!rec)return false;const t=today(),a=rtOf(rec);
    if(rec.k!=='schaf')return no('Nur Schafe kann man scheren.');
    if(!grown(rec))return no('Das Baby-Schaf ist noch zu klein zum Scheren.');
    if(rec.sh===t)return no('Das Schaf ist heute schon geschoren. Morgen ist die Wolle nachgewachsen.');
    rec.sh=t;G.mat('wolle',CFG.shearWool);G.SND.coin();
    if(a){G.puff(a.x,.9*a.sc,a.z,C_WOOL,12);G.floatText(a.x,top(a)+.45,a.z,'+'+CFG.shearWool+' Wolle','gain');voice(a,1);a.hop=HOP;}
    G.toast('+'+CFG.shearWool+' Wolle. Morgen kannst du das Schaf wieder scheren.');
    G.save();return true;
  }
  /* Schlachten bleibt harmlos: ein weißes Wölkchen und ein Ton, das Tier ist weg, die Sachen sind im Inventar */
  function kill(i){
    const d=D(),rec=d.an[i];if(!rec)return false;const K=KIND[rec.k],a=rtOf(rec);
    if(!grown(rec))return no(K.das+' '+K.baby+' ist noch zu klein.');
    const L=CFG.loot[rec.k];for(const id in L)G.mat(id,L[id]);
    d.an.splice(i,1);d.done++;askRec=null;
    if(a){rt.splice(rt.indexOf(a),1);G.puff(a.x,.7*a.sc,a.z,C_CLOUD,22);G.puff(a.x,1.1*a.sc,a.z,C_CLOUD,10);G.floatText(a.x,top(a)+.2,a.z,'+'+lootTxt(rec.k),'gain');}
    G.beep(300,.32,'triangle',.05,-150);G.noise(.22,.06,600);setTimeout(()=>G.SND.coin(),220);
    G.toast('Du bekommst '+lootTxt(rec.k)+'.');
    count();G.save();return true;
  }
  /* Schlachten fragt erst nach: das zweite Drücken zählt */
  let askRec=null,askT=0,askTab=false;
  function askKill(i,tab){
    const rec=D().an[i];if(!rec)return false;const K=KIND[rec.k];
    if(!grown(rec))return no(K.das+' '+K.baby+' ist noch zu klein.');
    if(askRec===rec&&(tab?askTab:G.time<askT))return kill(i);
    askRec=rec;askTab=!!tab;askT=G.time+CFG.askTime;
    G.beep(420,.1,'triangle',.04,-60);
    G.toast('Willst du '+(rec.k==='schaf'?'das Schaf':'die Kuh')+' wirklich schlachten? Dann '+(G.touch?'tipp':tab?'klick':'drück')+' noch einmal.');
    return false;
  }
  const asking=rec=>askRec===rec&&(askTab?G.state==='shop':G.time<askT);
  /* was der gelbe Hinweis am Tier gerade anbietet */
  function modeOf(rec,t){
    if(!grown(rec))return rec.last===t?'pet':'feed';
    if(rec.k==='schaf'&&rec.sh!==t)return'shear';
    return asking(rec)?'sure':'kill';
  }
  function modeTxt(rec,m){
    const K=KIND[rec.k];
    return m==='feed'?K.baby+' füttern':m==='pet'?K.baby+' streicheln':m==='shear'?'Schaf scheren':m==='sure'?'Wirklich schlachten':K.name+' schlachten';
  }
  function useAnimal(i){
    const a=rt[i];if(!a)return;const d=D(),j=d.an.indexOf(a.s);if(j<0)return;
    const m=modeOf(a.s,today());
    if(m==='feed')feed(j);else if(m==='pet')pet(j);else if(m==='shear')shear(j);else askKill(j,false);
  }

  /* =====================================================================
     Tiere im Haus: Laufen und Ausweichen
     ===================================================================== */
  const rt=[];                    /* Laufzeit-Daten zu den Tieren, gleiche Reihenfolge wie D().an. Positionen werden nicht gespeichert */
  const HOP=.45,tmp={x:0,z:0,y:0};
  let TODAY=1,PIN=false,PMOVED=true,lpx=0,lpz=0,hungryN=0;
  function rtOf(rec){for(const a of rt)if(a.s===rec)return a;return null;}
  function size(a){
    const cow=a.s.k==='kuh',g=clamp(a.s.fed,0,CFG.growDays)/CFG.growDays,sc=CFG.babySize+(CFG.fullSize-CFG.babySize)*g;
    a.sc=sc;a.g=g;
    a.rw=(cow?.38:.33)*sc+.03;                        /* Rumpf-Radius. Geprüft werden drei Kreise: Kopf, Mitte, Po */
    a.of=(cow?.68:.42)*sc;a.ob=(cow?-.4:-.27)*sc;
    a.sp=(cow?.75:.95)*(1.3-.3*g);a.wk=(cow?5.5:8)/sc;
  }
  function mkRt(rec){
    const a={s:rec,x:8,z:59.6,y:0,yaw:rnd(0,TAU),walk:rnd(0,6),moving:false,go:false,follow:false,stop:.15,t:rnd(.5,3),tx:8,tz:59.6,
      gb:0,graze:false,stuck:0,tight:0,back:0,beg:0,hop:0,safe:0,bad:0,sc:.5,g:0,rw:.2,of:.2,ob:-.1,sp:1,wk:8};
    size(a);return a;
  }
  /* Möbel im Haus: alle Hindernisse aus G.solids, die in den Innenraum ragen (von house.js, vom Aquarium, von künftigen Mods).
     Gerechnet wird wie in G.collide, aber nur gegen diese paar Kisten. Das ist viel billiger, vor allem in Welten mit vielen Mauern.
     Die Hauswände braucht es dabei nicht: die Tiere bleiben ohnehin im Rechteck des Innenraums. */
  let SOL=[],solSrc=null,solN=-1;
  function houseSolids(){
    const all=G.solids;if(all===solSrc&&all.length===solN)return;
    solSrc=all;solN=all.length;SOL=all.filter(s=>!s.zOnly&&s.x0<RX1-.01&&s.x1>RX0+.01&&s.z0<RZ1-.01&&s.z1>RZ0+.01);
  }
  function collide(o,r){
    for(let pass=0;pass<2;pass++){
      let hit=false;
      for(const s of SOL){
        if(s.dead||s.top<=.01)continue;
        const cx=clamp(o.x,s.x0,s.x1),cz=clamp(o.z,s.z0,s.z1),dx=o.x-cx,dz=o.z-cz,d2=dx*dx+dz*dz;
        if(d2>=r*r)continue;
        hit=true;
        if(d2>1e-8){const d=Math.sqrt(d2);o.x=cx+dx/d*r;o.z=cz+dz/d*r;}
        else{const l=o.x-s.x0,rr=s.x1-o.x,t=o.z-s.z0,b=s.z1-o.z,mn=Math.min(l,rr,t,b);if(mn===l)o.x=s.x0-r;else if(mn===rr)o.x=s.x1+r;else if(mn===t)o.z=s.z0-r;else o.z=s.z1+r;}
      }
      if(!hit)return;
    }
  }
  function freeAt(x,z,r){tmp.x=x;tmp.z=z;collide(tmp,r);return hyp(tmp.x-x,tmp.z-z)<.01;}
  const inRoom=(x,z,m)=>x>=RX0+m&&x<=RX1-m&&z>=RZ0+m&&z<=RZ1-m;
  function turn(o,ty,k){let d=ty-o.yaw;while(d>Math.PI)d-=TAU;while(d<-Math.PI)d+=TAU;o.yaw+=clamp(d,-k,k);}
  /* Steht das Tier frei? Geprüft werden drei Kreise: Kopf, Mitte, Po. */
  function fits(a){
    const s=Math.sin(a.yaw),c=Math.cos(a.yaw),r=a.rw-.03;
    for(let j=0;j<3;j++){const o=j===0?a.of:j===1?0:a.ob,x=a.x+s*o,z=a.z+c*o;if(!inRoom(x,z,r)||!freeAt(x,z,r))return false;}
    return true;
  }
  /* schiebt das Tier aus Möbeln und Wänden und vom Spieler weg. Gibt falsch zurück, wenn es danach immer noch klemmt
     (zum Beispiel zwischen zwei Möbeln). Dann nimmt der Aufrufer den Schritt zurück. */
  function resolve(a,push){
    const s=Math.sin(a.yaw),c=Math.cos(a.yaw),r=a.rw,x0=a.x,z0=a.z;let moved=false;
    for(let j=0;j<3;j++){
      const o=j===0?a.of:j===1?0:a.ob,px=a.x+s*o,pz=a.z+c*o;
      tmp.x=px;tmp.z=pz;
      if(push){const dx=px-P.x,dz=pz-P.z,dd=hyp(dx,dz),need=r+.4;if(dd<need&&dd>1e-3&&P.y<1.2){tmp.x+=dx/dd*(need-dd);tmp.z+=dz/dd*(need-dd);}}
      collide(tmp,r);
      tmp.x=clamp(tmp.x,RX0+r,RX1-r);tmp.z=clamp(tmp.z,RZ0+r,RZ1-r);
      if(tmp.x!==px||tmp.z!==pz){a.x+=tmp.x-px;a.z+=tmp.z-pz;moved=true;}
    }
    return!moved||(hyp(a.x-x0,a.z-z0)<.45&&fits(a));   /* große Sätze gibt es nicht: lieber läuft der Spieler durch das Tier */
  }
  /* sucht an einem Platz eine Richtung, in der das Tier frei steht */
  function fitAt(a,x,z){
    const y0=a.yaw;
    for(let k=0;k<8;k++){a.x=x;a.z=z;a.yaw=y0+k*TAU/8;if(resolve(a,false)&&hyp(a.x-x,a.z-z)<.6)return true;}
    a.yaw=y0;return false;
  }
  function lone(a,x,z){for(const b of rt)if(b!==a&&hyp(b.x-x,b.z-z)<a.rw+b.rw+.1)return false;return true;}
  function place(a,spots){
    if(spots)for(const p of spots)if(hyp(p[0]-P.x,p[1]-P.z)>a.rw+.5&&lone(a,p[0],p[1])&&inRoom(p[0],p[1],a.rw)&&freeAt(p[0],p[1],a.rw+.04)&&fitAt(a,p[0],p[1]))return;
    for(let k=0;k<40;k++){
      const x=rnd(RX0+.7,RX1-.7),z=rnd(RZ0+.7,RZ1-.7);
      if(hyp(x-P.x,z-P.z)>a.rw+.6&&(k>25||lone(a,x,z))&&freeAt(x,z,a.rw+.1)&&fitAt(a,x,z))return;
    }
    if(!fitAt(a,8,59.6)){a.x=8;a.z=59.6;}
  }
  /* ist der gerade Weg zum Ziel frei? */
  function clear(a,tx,tz,stop){
    const dx=tx-a.x,dz=tz-a.z,L=hyp(dx,dz);if(L<.05)return true;
    const ux=dx/L,uz=dz/L,end=Math.max(0,L-stop)+a.of,r=a.rw+.03;
    for(let s=.3;s<=end+.001;s+=.3){const x=a.x+ux*s,z=a.z+uz*s;if(!inRoom(x,z,r)||!freeAt(x,z,r))return false;}
    return true;
  }
  /* neues Ziel: frei, auf geradem Weg erreichbar, und mit genug Platz, um sich dort wieder umzudrehen */
  function pick(a){
    const m=a.rw+.08,room=Math.max(a.of,-a.ob)*.8+a.rw;
    for(let k=0;k<10;k++){
      const x=rnd(RX0+m,RX1-m),z=rnd(RZ0+m,RZ1-m);
      if(hyp(x-a.x,z-a.z)<.8||!inRoom(x,z,room)||!freeAt(x,z,room)||!clear(a,x,z,0))continue;
      a.tx=x;a.tz=z;return true;
    }
    return false;
  }
  function halt(a){a.go=false;a.stuck=0;a.t=a.follow?rnd(.4,1):rnd(1.5,6);a.graze=!a.follow&&Math.random()<.5;}
  function tick(a,dt){
    const rec=a.s,hun=hungry(rec,TODAY);
    if(a.hop>0)a.hop=Math.max(0,a.hop-dt);
    if(a.beg>0)a.beg-=dt;
    a.moving=false;a.t-=dt;
    const pd=hyp(P.x-a.x,P.z-a.z),near=a.rw+.95;
    let ty=NaN,mx=0,mz=0,step=0;                       /* wohin drehen, wohin laufen */
    if(a.back>0){a.back-=dt;step=a.sp*.6*dt;mx=-Math.sin(a.yaw);mz=-Math.cos(a.yaw);}     /* rückwärts aus einer engen Ecke heraus */
    else if(!a.go){
      if(hun&&PIN&&pd<=near+.15){ty=Math.atan2(P.x-a.x,P.z-a.z);a.graze=false;}          /* hungrig: schaut den Spieler an und wartet */
      else if(a.t<=0){
        let ok=false;
        if(hun&&PIN&&a.beg<=0&&clear(a,P.x,P.z,near-.1)){a.follow=true;a.stop=near-.1;ok=true;}   /* hungrig: läuft zum Spieler */
        else if(pick(a)){a.follow=false;a.stop=.12;ok=true;}
        if(ok){a.go=true;a.t=rnd(6,12);a.graze=false;a.stuck=0;}else a.t=rnd(.6,1.6);
      }
    }else{
      if(a.follow){a.tx=P.x;a.tz=P.z;}
      const dx=a.tx-a.x,dz=a.tz-a.z,dist=hyp(dx,dz);
      if(dist<=a.stop||a.t<=0||(a.follow&&!(hun&&PIN)))halt(a);
      else{
        ty=Math.atan2(dx,dz);
        let df=ty-a.yaw;while(df>Math.PI)df-=TAU;while(df<-Math.PI)df+=TAU;
        const f=Math.cos(df);
        if(f>.3){step=Math.min(a.sp*f*dt,dist-a.stop);mx=dx/dist;mz=dz/dist;}
      }
    }
    /* 1. Drehen. Klemmt das Tier danach, wird die Drehung zurückgenommen. Bleibt es dabei, geht es ein Stück rückwärts. */
    if(ty===ty){
      const oy=a.yaw,ox=a.x,oz=a.z;turn(a,ty,(a.go?4.5:4)*dt);
      if(Math.abs(a.yaw-oy)>1e-4&&!resolve(a,false)){
        a.x=ox;a.z=oz;a.yaw=oy;
        if(step<=0){a.tight+=dt;if(a.tight>.35){a.tight=0;a.back=rnd(.5,.9);a.stuck=0;}}
      }else if(a.tight>0)a.tight=Math.max(0,a.tight-dt);
    }
    /* 2. Laufen */
    if(step>0){
      const ox=a.x,oz=a.z;a.x+=mx*step;a.z+=mz*step;
      if(!resolve(a,true)){a.x=ox;a.z=oz;}
      const mv=hyp(a.x-ox,a.z-oz);a.walk+=mv*a.wk*(a.back>0?-1:1);a.moving=mv>step*.2;
      if(mv<step*.35){a.stuck+=dt;if(a.stuck>.5){if(a.follow)a.beg=3;a.back=0;halt(a);}}else a.stuck=Math.max(0,a.stuck-dt*.5);
    }else if(PMOVED&&pd<Math.max(a.of,-a.ob)+a.rw+.45){ /* der Spieler kommt nah heran: Platz machen */
      const ox=a.x,oz=a.z;if(!resolve(a,true)){a.x=ox;a.z=oz;}
    }
    a.gb+=clamp((a.graze&&!a.go&&a.back<=0?1:0)-a.gb,-2.5*dt,2.5*dt);
    /* Sicherheit, ab und zu: Klemmt das Tier doch einmal (ein neues Möbel, ein Sprung im Spielstand), kommt es frei */
    a.safe-=dt;
    if(a.safe<=0){
      a.safe=.5;
      if(fits(a))a.bad=0;
      else{const ox=a.x,oz=a.z;if(resolve(a,false))a.bad=0;else{a.x=ox;a.z=oz;if(++a.bad>=3){a.bad=0;place(a,null);halt(a);}}}
    }
  }
  function apart(){
    for(let i=0;i<rt.length;i++)for(let j=i+1;j<rt.length;j++){
      const a=rt[i],b=rt[j],dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz,need=a.rw+b.rw+.06;
      if(d2>=need*need)continue;
      const d=Math.sqrt(d2),p=Math.min(.04,(need-d)*.5),ux=d>1e-3?dx/d:Math.sin(i*2.4+j),uz=d>1e-3?dz/d:Math.cos(i*2.4+j),ax=a.x,az=a.z,bx=b.x,bz=b.z;
      a.x-=ux*p;a.z-=uz*p;b.x+=ux*p;b.z+=uz*p;
      if(!resolve(a,false)){a.x=ax;a.z=az;}
      if(!resolve(b,false)){b.x=bx;b.z=bz;}
    }
  }
  function rebuild(){const d=D();houseSolids();rt.length=0;for(const rec of d.an){const a=mkRt(rec);place(a,null);rt.push(a);}}
  function inSync(d){if(rt.length!==d.an.length)return false;for(let i=0;i<rt.length;i++)if(rt[i].s!==d.an[i])return false;return true;}

  /* =====================================================================
     Benutzen-Punkte: einer am Bett, einer je Tier (wandert mit)
     ===================================================================== */
  const BED_TXT=['','Schafsdecke aufs Bett legen','Ei ins Bett legen','Ei unter die Decke legen','Nach den Eiern sehen'];
  const IT_BED={id:'eggs-bed',x:-999,z:BEDZ,r:BEDR,txt:'',tt:'',use:useBed};
  const IT_AN=[];
  const PET_FAR=2.5;
  for(let i=0;i<CFG.houseMax;i++)IT_AN.push({id:'eggs-animal',x:-999,z:-999,r:PET_FAR+.1,txt:'',tt:'',key:'',use(){useAnimal(i);}});
  HOOK.interact.push(()=>[IT_BED].concat(IT_AN));
  let bedMode=-1;
  function points(d){
    /* Bett: nur da, wenn es dort etwas zu tun gibt. So bleibt „Schlafen“ sonst ungestört. */
    const n=d.schaf+d.kuh;let m=0;
    if(!d.bed)m=d.decke>0?1:n>0?2:0;else m=n>0?3:d.nest.length?4:0;
    if(m!==bedMode){bedMode=m;IT_BED.txt='Rechtsklick: '+BED_TXT[m];IT_BED.tt='Antippen: '+BED_TXT[m];}
    /* und nur, wenn man zum Bett schaut. Wer daneben steht und ein Tier ansieht, bekommt das Tier. */
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw),bx=6.2-P.x,bz=57-P.z,bl=hyp(bx,bz)||1;
    IT_BED.x=m&&(bx*fx+bz*fz)/bl>.2?BEDX:-999;
    /* Tiere: Nur das Tier, auf das man zielt, bekommt den Hinweis (Blicklinie geht durch das Tier, höchstens eins).
       So schnappt ein Tier, das nur daneben steht, nicht den Herd oder das Bett weg. */
    let best=-1,bs=1e9,bdx=0,bdz=0,bdd=1;
    for(let i=0;i<IT_AN.length;i++){
      IT_AN[i].x=-999;
      const a=rt[i];if(!a)continue;
      const dx=a.x-P.x,dz=a.z-P.z,dd=hyp(dx,dz),len=Math.max(a.of,-a.ob)+a.rw;
      if(dd>len+.9||dd<.05)continue;
      const side=Math.abs(dx*fz-dz*fx);
      if(dx*fx+dz*fz<=0||side>len*.75+.12)continue;
      const sc=side+dd*.2+(modeOf(a.s,TODAY)==='pet'?10:0);              /* ein hungriges Tier geht vor einem satten, das davor steht */
      if(sc<bs){bs=sc;best=i;bdx=dx;bdz=dz;bdd=dd;}
    }
    if(best<0)return;
    const it=IT_AN[best],rec=rt[best].s,mo=modeOf(rec,TODAY),key=rec.k+mo;
    if(key!==it.key){it.key=key;const t=modeTxt(rec,mo);it.txt='Rechtsklick: '+t;it.tt='Antippen: '+t;}
    /* Der Punkt liegt auf der Linie zum Tier. Bei Füttern, Scheren und Schlachten nah am Spieler: das Tier, auf das man zielt, gewinnt
       gegen Bett, Herd oder Aquarium daneben. Beim Streicheln weit weg: das kommt nur, wenn sonst nichts zum Benutzen da ist. */
    const k=(mo==='pet'?PET_FAR:.3+.1*bdd)/bdd;it.x=P.x+bdx*k;it.z=P.z+bdz*k;
  }

  /* =====================================================================
     Ablauf
     ===================================================================== */
  let chk=0,lastDay=0,hatchCd=0,sayT=12;
  HOOK.update.push(dt=>{
    const d=D();
    if(!clockDay())d.t+=dt;
    TODAY=today();PIN=inRoomP();PMOVED=P.x!==lpx||P.z!==lpz;lpx=P.x;lpz=P.z;houseSolids();
    if(hatchCd>0)hatchCd-=dt;
    chk-=dt;
    if(chk<=0){
      chk=.5;
      if(TODAY!==lastDay){lastDay=TODAY;hatchCd=Math.max(hatchCd,2.5);}   /* erst die Meldung zum neuen Tag lesen lassen */
      if(d.nest.length&&hatchCd<=0&&hatchCheck(false))hatchCd=CFG.hatchGap;
      count();
    }
    if(askRec&&(askTab||G.time>=askT))askRec=null;      /* Nachfrage verfällt (die aus dem Tab, sobald wieder gespielt wird) */
    if(!inSync(d))rebuild();
    if(rt.length&&P.x<32&&P.z>48){                      /* nur rechnen, wenn der Spieler im oder am Lager ist */
      let r=dt,n=0;
      while(r>1e-6&&n++<8){const s=Math.min(.05,r);r-=s;for(const a of rt)tick(a,s);if(rt.length>1)apart();}
      sayT-=dt;
      if(sayT<=0){sayT=rnd(14,30);if(PIN)voice(rt[Math.floor(Math.random()*rt.length)],.5);}
    }
    points(d);
  });
  HOOK.start.push(()=>{D();sync();rebuild();chk=0;lastDay=0;hatchCd=0;askRec=null;bedMode=-1;count();});
  HOOK.world.push(()=>{D();askRec=null;});
  HOOK.hud.push(st=>{if(hungryN>0&&G.inLager(P.x,P.z))st.push(hungryN===1?'1 Tier hat Hunger':hungryN+' Tiere haben Hunger');});

  /* =====================================================================
     Zeichnen
     ===================================================================== */
  const C_WOOL=hex('#f4f2ea'),C_WOOL2=hex('#e3e0d3'),C_WOOL3=hex('#d2cebe'),C_SKIN=hex('#eccdb9'),C_SFACE=hex('#4b443e'),C_SMUZ=hex('#655c54'),C_SLEG=hex('#3a3531'),C_WHITE=hex('#f7f7f2'),C_BLACK=hex('#161616');
  const C_COW=hex('#f4f1e8'),C_PATCH=hex('#2f2824'),C_HOOF=hex('#2b2622'),C_PINK=hex('#f0a9a6'),C_HORN=hex('#e9dcbc'),C_UDDER=hex('#f3b6bd');
  const C_HATR=[.85,.16,.15],C_HATW=[.97,.97,.95],C_SHELL=[.97,.95,.88],C_CLOUD=[.97,.97,.95],C_GRAIN=[.95,.8,.25],C_GRAIN2=[.75,.58,.12],C_MEAT=[.79,.33,.29],C_GOLD=[.96,.77,.19];
  const C_EGG_S=hex('#f1e7cb'),C_EGG_S2=hex('#8d8273'),C_EGG_K=hex('#fbfaf5'),C_EGG_K2=hex('#2f2824'),C_TRIM=hex('#c9a36a');
  let MS=null,SC=1;               /* Ziel-Mesh und Größe für die Kästchen der Tiere */
  function B(m,x0,y0,z0,x1,y1,z1,c){MS.box(m,x0*SC,y0*SC,z0*SC,x1*SC,y1*SC,z1*SC,c);}
  function leg(base,x,hip,z,w,len,a,col,foot,fh){
    if(a>-.01&&a<.01){B(base,x-w,hip-len,z-w,x+w,hip,z+w,col);if(foot)B(base,x-w-.008,hip-len,z-w-.008,x+w+.008,hip-len+fh,z+w+.03,foot);}
    else{const m=M.mul(base,M.mul(M.tr(x*SC,hip*SC,z*SC),M.rx(a)));B(m,-w,-len,-w,w,0,w,col);if(foot)B(m,-w-.008,-len,-w-.008,w+.008,-len+fh,w+.03,foot);}
  }
  function legs(base,lx,zf,zr,hip,w,len,sw,col,foot,fh){
    leg(base,-lx,hip,zf,w,len,sw,col,foot,fh);leg(base,lx,hip,zf,w,len,-sw,col,foot,fh);
    leg(base,-lx,hip,zr,w,len,-sw,col,foot,fh);leg(base,lx,hip,zr,w,len,sw,col,foot,fh);
  }
  function hat(m,y,z,s){
    B(m,-.14*s,y,z-.14*s,.14*s,y+.06*s,z+.14*s,C_HATW);B(m,-.11*s,y+.06*s,z-.11*s,.11*s,y+.18*s,z+.11*s,C_HATR);
    B(m,-.07*s,y+.18*s,z-.1*s,.07*s,y+.28*s,z+.04*s,C_HATR);B(m,-.05*s,y+.24*s,z-.19*s,.05*s,y+.34*s,z-.09*s,C_HATW);
  }
  /* Kopf-Matrix: kippt den Kopf um den Hals (py, pz) nach unten */
  function headM(base,py,pz,ang){return ang>.01?M.mul(base,M.mul(M.tr(0,py*SC,pz*SC),M.mul(M.rx(ang),M.tr(0,-py*SC,-pz*SC)))):base;}
  const baseM=a=>M.mul(M.tr(a.x,a.y+(a.hop>0?Math.sin((1-a.hop/HOP)*Math.PI)*.22*a.sc:0),a.z),M.ry(a.yaw));
  /* Schaf und Kuh sehen aus wie in pets.js, nur kleiner */
  function drawSheep(a,shorn){
    const base=baseM(a);
    legs(base,.17,.24,-.28,.4,.05,.4,a.moving?Math.sin(a.walk)*.5:0,C_SLEG,null,0);
    if(!shorn){
      B(base,-.3,.38,-.46,.3,.92,.4,C_WOOL);
      B(base,-.22,.92,-.38,.22,1,.3,C_WOOL2);B(base,-.12,1,-.26,.14,1.05,.14,C_WOOL);
      B(base,-.36,.5,-.34,-.3,.84,.26,C_WOOL2);B(base,.3,.5,-.34,.36,.84,.26,C_WOOL2);
      B(base,-.2,.5,-.53,.2,.86,-.46,C_WOOL2);B(base,-.07,.68,-.6,.07,.82,-.53,C_WOOL);
      B(base,-.2,.46,.4,.2,.7,.45,C_WOOL2);
    }else{
      B(base,-.21,.44,-.42,.21,.82,.36,C_SKIN);
      B(base,-.215,.6,-.3,.215,.7,-.1,C_WOOL2);B(base,-.215,.52,.05,.215,.62,.22,C_WOOL2);
      B(base,-.035,.6,-.47,.035,.72,-.42,C_SKIN);
    }
    const m=headM(base,.78,.36,a.gb*.95);
    B(m,-.15,.62,.34,.15,.98,.7,C_SFACE);
    B(m,-.1,.62,.7,.1,.76,.77,C_SMUZ);
    B(m,-.045,.72,.77,.045,.76,.782,C_BLACK);
    for(const s of[-1,1]){
      B(m,s<0?-.125:.045,.82,.7,s<0?-.045:.125,.905,.712,C_WHITE);
      B(m,s<0?-.1:.066,.835,.712,s<0?-.066:.1,.89,.718,C_BLACK);
      B(m,s<0?-.27:.15,.84,.4,s<0?-.15:.27,.92,.5,C_SFACE);
    }
    if(!shorn)B(m,-.17,.94,.3,.17,1.07,.62,C_WOOL);
    if(G.S.xmas)hat(m,shorn?.98:1.07,.5,.9);
  }
  function drawCow(a){
    const base=baseM(a),cw=C_COW,cp=C_PATCH,g=a.g;
    legs(base,.24,.42,-.5,.56,.075,.56,a.moving?Math.sin(a.walk)*.45:0,cw,C_HOOF,.12);
    B(base,-.36,.55,-.72,.36,1.2,.56,cw);
    B(base,-.38,.86,-.44,-.08,1.22,.02,cp);
    B(base,.14,.6,.04,.38,1.02,.44,cp);
    B(base,-.12,.92,-.74,.38,1.22,-.5,cp);
    B(base,-.38,.55,.2,-.2,.8,.5,cp);
    if(g>=1)B(base,-.15,.42,-.46,.15,.55,-.16,C_UDDER);                 /* das Euter kommt erst, wenn die Kuh groß ist */
    B(base,-.03,.68,-.76,.03,1.16,-.72,cw);B(base,-.05,.56,-.78,.05,.7,-.7,cp);
    const m=headM(base,1.05,.56,a.gb*.8),hh=.05+.13*g;                  /* die Hörner wachsen mit */
    B(m,-.2,.86,.56,.2,1.3,.98,cw);
    B(m,-.22,1.06,.6,-.02,1.32,1,cp);
    B(m,-.17,.86,.98,.17,1.03,1.07,C_PINK);
    B(m,-.11,.93,1.07,-.05,.98,1.08,C_BLACK);B(m,.05,.93,1.07,.11,.98,1.08,C_BLACK);
    for(const sd of[-1,1]){
      B(m,sd<0?-.175:.075,1.09,.98,sd<0?-.075:.175,1.2,1.008,C_WHITE);
      B(m,sd<0?-.145:.105,1.11,1.008,sd<0?-.105:.145,1.18,1.015,C_BLACK);
      B(m,sd<0?-.27:.19,1.26,.66,sd<0?-.19:.27,1.26+hh,.74,C_HORN);
      B(m,sd<0?-.33:.2,1.1,.6,sd<0?-.2:.33,1.19,.72,sd<0?cp:cw);
    }
    if(G.S.xmas)hat(m,1.3,.76,1.15);
  }
  /* Hunger-Zeichen: kleine Sprechblase mit einer Ähre, dreht sich zur Kamera */
  function drawHunger(mesh,a,camYaw){
    const y=top(a)+(G.S.xmas?.34*a.sc:0)+.13+Math.sin(G.time*3+a.walk)*.03,m=M.mul(M.tr(a.x,y,a.z),M.ry(-camYaw));
    mesh.box(m,-.085,0,-.012,.085,.2,.012,C_WHITE);mesh.box(m,-.025,-.045,-.012,.025,0,.012,C_WHITE);
    mesh.box(m,-.009,.02,-.02,.009,.1,.02,C_GRAIN2);mesh.box(m,-.018,.08,-.02,.018,.18,.02,C_GRAIN);
    for(const yy of[.08,.125]){mesh.box(m,-.048,yy,-.02,-.024,yy+.035,.02,C_GRAIN);mesh.box(m,.024,yy,-.02,.048,yy+.035,.02,C_GRAIN);}
  }
  /* Schafsdecke auf dem Bett und die Eier darauf. Liegt über der orangen Decke aus house.js. */
  const KNOBS=[[5.7,56.75,.22,.2],[6.28,56.72,.26,.16],[6.52,57.2,.2,.24],[5.86,57.26,.24,.2],[6.2,57.42,.22,.2],[5.68,57.5,.18,.16],[6.5,57.52,.22,.14]];
  function drawBed(mesh,d){
    mesh.box(null,5.6,.6,56.62,6.8,.69,57.7,C_WOOL);
    mesh.box(null,5.59,.6,56.56,6.81,.73,56.68,C_WOOL2);                               /* dicker Rand oben */
    mesh.box(null,5.575,.34,56.66,5.6,.67,57.66,C_WOOL2);mesh.box(null,6.8,.34,56.66,6.825,.67,57.66,C_WOOL2);   /* hängt an den Seiten herunter */
    mesh.box(null,5.575,.3,56.66,5.6,.34,57.66,C_TRIM);mesh.box(null,6.8,.3,56.66,6.825,.34,57.66,C_TRIM);
    for(const k of KNOBS)mesh.box(null,k[0],.69,k[1],k[0]+k[2],.705,k[1]+k[3],C_WOOL2);
    const t=G.time;
    for(const e of d.nest){
      const cow=e.k==='kuh',sc=cow?1.18:1,p=NEST[e.s]||NEST[0],cx=p[0],cz=p[1],r=rest(e);
      mesh.box(null,cx-.125,.69,cz-.125,cx+.125,.745,cz+.125,C_WOOL3);             /* Mulde aus Wolle */
      /* am letzten Tag wackelt das Ei ab und zu */
      const wob=r<=1?Math.max(0,Math.sin(t*1.3+e.s*2.1)-.55)*Math.sin(t*19)*(r<=0?.5:.28):0;
      let m=M.tr(cx,.71,cz);if(wob)m=M.mul(m,M.rz(wob));
      const c=cow?C_EGG_K:C_EGG_S,c2=cow?C_EGG_K2:C_EGG_S2,w=.07*sc;
      mesh.box(m,-w,0,-w,w,.2*sc,w,c);mesh.box(m,-w-.018,.03*sc,-w-.018,w+.018,.145*sc,w+.018,c);mesh.box(m,-w*.62,.2*sc,-w*.62,w*.62,.25*sc,w*.62,c);
      if(cow){
        mesh.box(m,-w-.022,.07*sc,-.02,-w-.012,.14*sc,w+.022,c2);mesh.box(m,.01,.03*sc,w+.012,w+.022,.1*sc,w+.022,c2);
        mesh.box(m,-.02,.2*sc,-w*.62-.004,w*.62+.004,.255*sc,.02,c2);mesh.box(m,w+.012,.09*sc,-w-.022,w+.022,.15*sc,-.01,c2);
      }else{
        mesh.box(m,-w-.022,.09*sc,-.01,-w-.012,.12*sc,.03,c2);mesh.box(m,.02,.05*sc,w+.012,.05,.08*sc,w+.022,c2);
        mesh.box(m,-.04,.12*sc,w+.012,-.015,.145*sc,w+.022,c2);mesh.box(m,w+.012,.06*sc,-.04,w+.022,.09*sc,-.01,c2);
        mesh.box(m,-.02,.25*sc,-.02,.01,.258*sc,.01,c2);mesh.box(m,w+.012,.11*sc,.02,w+.022,.135*sc,.045,c2);
      }
    }
  }
  HOOK.render.push((mesh,meshT,camYaw)=>{
    /* Von draußen sieht man nur durch die Tür in der Südwand ins Haus. Sonst gibt es nichts zu zeichnen. */
    const dx=P.x-8,dz=P.z-59;if(dx*dx+dz*dz>30*30)return;
    if(P.z<62.5&&!(P.x>3&&P.x<13&&P.z>55))return;
    const d=D();
    if(d.bed)drawBed(mesh,d);
    /* kleiner Pfeil über dem Bett: hier gibt es etwas zu tun. Wer schon am Bett steht, sieht stattdessen den gelben Hinweis. */
    if(bedMode>0&&bedMode<4&&PIN&&!(bedMode===3&&d.nest.length>=CFG.nestMax)&&hyp(P.x-6.2,P.z-BEDZ)>1.8){
      const m=M.mul(M.tr(6.2,1.2+Math.sin(G.time*4)*.04,BEDZ),M.ry(G.time*2));
      mesh.box(m,-.11,.13,-.03,.11,.19,.03,C_GOLD);mesh.box(m,-.07,.065,-.03,.07,.13,.03,C_GOLD);mesh.box(m,-.03,0,-.03,.03,.065,.03,C_GOLD);
    }
    if(!rt.length)return;
    MS=mesh;
    for(const a of rt){
      SC=a.sc;
      if(a.s.k==='schaf')drawSheep(a,a.s.sh===TODAY&&grown(a.s));else drawCow(a);
      if(hungry(a.s,TODAY))drawHunger(mesh,a,camYaw);
    }
    MS=null;
  });

  /* =====================================================================
     Shop-Tab „Eier“ und Inventar-Tab „Aufzucht“
     ===================================================================== */
  const eggIcon=k=>G.ic(k==='kuh'
    ?G.sprite('egg-kuh',["...ww...","..wbbw..",".wwbbww.",".wwwwww.","wbbwwwww","wbbwwbbw",".wwwwbb.","..wwww.."],{w:'#fbfaf5',b:'#2f2824'})
    :G.sprite('egg-schaf',["...ww...","..wwww..",".wwkwww.",".wwwwkw.","wwwwwwww","wkwwkwww",".wwwwww.","..wwww.."],{w:'#f1e7cb',k:'#8d8273'}));
  const blanketIcon=()=>G.ic(G.sprite('egg-decke',["........","wwWwwwWw","wwwwWwww","Wwwwwwww","wwwWwwWw","wWwwwwww","tttttttt","........"],{w:'#f4f2ea',W:'#d2cebe',t:'#c9a36a'}));
  const babyIcon=k=>G.ic(k==='kuh'
    ?G.sprite('egg-baby-kuh',["h......h",".wwwbbb.","wwwwwbbw","wkwwwwkw","wwwwwwww",".pppppp.",".pkppkp.","..pppp.."],{w:'#f4f1e8',b:'#2f2824',k:'#161616',p:'#f0a9a6',h:'#e9dcbc'})
    :G.sprite('egg-baby-schaf',["..wwww..",".wwwwww.","wwkkkkww","wkekkekw","wwkkkkww",".wkkkkw.",".wwwwww.","..k..k.."],{w:'#f4f2ea',k:'#4b443e',e:'#f7f7f2'}));
  const pr=t=>'<span class="pr">'+t+'</span>';
  function shopRender(){
    const d=D(),wool=G.matCount('wolle');let h='';
    h+=G.grp('So ziehst du Tiere groß');
    h+=G.row(false,babyIcon('schaf'),'Eier ausbrüten',
      '1. Leg im Haus eine Schafsdecke aufs Bett und ein Ei darunter.<br>2. Nach '+CFG.hatchDays+' Tagen schlüpft ein Baby.<br>3. Füttere es jeden Tag mit Getreide oder Fleisch, dann ist es nach '+CFG.growDays+' Tagen groß.','');
    h+=G.grp('Eier · im Haus ist Platz für '+CFG.houseMax+' Tiere');
    for(const k of SORTS){
      const K=KIND[k],p=G.cp(CFG.price[k]);
      h+=G.row(false,eggIcon(k),K.egg,'Daraus schlüpft '+K.ein.toLowerCase()+' '+K.baby+'. Ausgewachsen gibt '+K.es+' '+lootTxt(k)+'. Du hast '+d[k]+'.',G.price(p)+G.btn('Kaufen','eggs:buy:'+k,p));
    }
    h+=G.grp('Schafsdecke · du hast '+wool+' Wolle');
    const b=d.bed?G.btn('Liegt auf dem Bett','eggs:sew',0,true):d.decke?G.btn('Hast du schon','eggs:sew',0,true):wool<CFG.blanketWool?'<button type="button" class="poor" data-a="eggs:sew">Nähen</button>':G.btn('Nähen','eggs:sew',0);
    h+=G.row(d.bed||d.decke>0,blanketIcon(),'Schafsdecke nähen','Hält die Eier im Bett warm. Du brauchst nur eine. Wolle bekommst du von den Schafen draußen.',pr(CFG.blanketWool+' Wolle')+b);
    return h;
  }
  function invRender(){
    const d=D(),inH=inHouse(),t=today(),full=d.nest.length>=CFG.nestMax;let h='';
    if(!inH)h+=G.row(false,'','Du bist gerade nicht im Haus.','Bett und Tiere sind im Haus im Lager. Nur dort kannst du Eier hineinlegen und Tiere füttern.','');
    h+=G.grp('Dein Bestand');
    h+=G.row(d.bed,blanketIcon(),'Schafsdecke',d.bed?'liegt auf dem Bett':d.decke?'noch nicht auf dem Bett':'fehlt noch · im Shop unter „Eier“ nähst du sie aus '+CFG.blanketWool+' Wolle',d.bed?'':G.act('Aufs Bett legen','eggs:bed',!inH||d.decke<1));
    for(const k of SORTS)h+=G.row(false,eggIcon(k),d[k]+' × '+KIND[k].egg,d[k]?'braucht '+CFG.hatchDays+' Tage unter der Decke':'gibt es im Shop unter „Eier“',G.act('Ins Bett legen','eggs:lay:'+k,!inH||d[k]<1));
    h+=G.grp('Eier im Bett · '+d.nest.length+' von '+CFG.nestMax+' Plätzen belegt');
    if(!d.nest.length)h+=G.row(false,'','Im Bett liegt kein Ei.',d.bed?'':'Die Eier brauchen erst eine Schafsdecke, sonst ist es ihnen zu kalt.','');
    for(const e of d.nest)h+=G.row(rest(e)<=0,eggIcon(e.k),KIND[e.k].egg,restTxt(e),'');
    if(full&&d.schaf+d.kuh>0)h+=G.row(false,'','Unter die Decke passen nur '+CFG.nestMax+' Eier.','','');
    h+=G.grp('Tiere im Haus · '+d.an.length+' von '+CFG.houseMax);
    if(!d.an.length)h+=G.row(false,'','Noch kein Tier.','Aus jedem Ei im Bett schlüpft ein Baby.','');
    d.an.forEach((a,i)=>{
      const K=KIND[a.k],g=grown(a);
      if(g){
        const sm='ausgewachsen'+(a.k==='schaf'?(a.sh===t?' · heute geschoren':' · hat Wolle für dich'):'')+' · Schlachten gibt '+lootTxt(a.k);
        h+=G.row(true,babyIcon(a.k),K.name,sm,'<span class="acts">'+(a.k==='schaf'?G.act('Scheren','eggs:shear:'+i,!inH||a.sh===t):'')+G.act(askRec===a&&askTab?'Wirklich?':'Schlachten','eggs:kill:'+i,!inH)+'</span>');
      }else{
        const fed=a.last===t;
        h+=G.row(false,babyIcon(a.k),K.baby,(a.fed?'Tag '+a.fed+' von '+CFG.growDays:'frisch geschlüpft · Tag 0 von '+CFG.growDays)+' · '+(fed?'heute gefüttert':'hat Hunger'),G.act(fed?'Satt':'Füttern','eggs:feed:'+i,!inH||fed));
      }
    });
    h+=G.grp('Futter');
    h+=G.row(false,G.swt('#e8c33a'),'Du hast '+G.matCount('getreide')+' Getreide und '+G.matCount('fleisch')+' Fleisch','Ein Baby frisst am Tag 1 Getreide. Ist keins da, nimmt es 1 Fleisch. Nur gefütterte Tage zählen.','');
    return h;
  }
  G.shopTab({id:'eggs',label:'Eier',render:shopRender});
  G.invTab({id:'aufzucht',label:'Aufzucht',render:invRender});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='eggs')return false;
    const t=a[1],i=+a[2];
    if(t!=='kill')askRec=null;
    if(t==='buy')buy(a[2]);
    else if(t==='sew')sew();
    else if(t==='bed'){if(needHouse())placeBlanket();}
    else if(t==='lay'){if(needHouse())lay(a[2]);}
    else if(t==='feed'){if(needHouse())feed(i);}
    else if(t==='shear'){if(needHouse())shear(i);}
    else if(t==='kill'){if(needHouse())askKill(i,true);}
    return true;
  });

  /* ---------- Erfolge ---------- */
  if(G.achDef){
    G.achDef('eggs1','Brutpfleger','Lass ein Tier aus einem Ei schlüpfen',()=>D().hatched>=1,1);
    G.achDef('eggs2','Bauer','Zieh ein Tier groß',()=>D().raised>=1,2);
    G.achDef('eggs3','Großer Stall','Zieh 10 Tiere groß',()=>D().raised>=10,3);
  }

  /* =====================================================================
     Für Tests und andere Mods
     ===================================================================== */
  G.shared.eggs={
    cfg:CFG,room:{x0:RX0,z0:RZ0,x1:RX1,z1:RZ1},bedPoint:IT_BED,points:IT_AN,nestSpots:NEST,
    get data(){return D();},
    get animals(){const d=D();if(!inSync(d))rebuild();return rt;},      /* Laufzeit-Daten: x, z, yaw, sc (Größe), rw, of, ob und s (gespeicherter Eintrag) */
    get nest(){return D().nest;},
    get hungry(){count();return hungryN;},
    today,rest,
    give(sorte,n){const d=D();if(!KIND[sorte])return 0;d[sorte]=Math.max(0,d[sorte]+(n===undefined?1:Math.floor(n)));sync();return d[sorte];},
    giveBlanket(){const d=D();if(!d.bed&&d.decke<1){d.decke=1;sync();}return d.decke;},
    placeBlanket,                                                       /* legt die Decke aufs Bett, ohne Haus-Prüfung */
    lay,                                                                /* lay(sorte): legt ein Ei aus dem Bestand ins Bett, ohne Haus-Prüfung */
    hatchNow(){return!!hatchCheck(true);},                              /* lässt das erste Ei sofort schlüpfen (wenn im Haus Platz ist) */
    feed,pet,shear,kill,askKill,                                        /* jeweils mit der Nummer des Tiers */
    age(i,tage){const rec=D().an[i];if(!rec)return false;setFed(rec,tage);count();return true;},   /* setzt die gefütterten Tage */
    buy,sew,useBed
  };
});
