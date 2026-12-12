/* pets: Hund als Haustier, dazu Schafe und Kühe auf jeder Karte. Siehe MODS.md */
MVZ.mod('pets',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const hyp=Math.hypot,rnd=G.rnd,clamp=G.clamp,hex=G.hex,TAU=Math.PI*2;

  /* ---------- Werte (Vorschläge, hier leicht zu ändern) ---------- */
  const CFG={
    dogPrice:2500,   /* Münzen für einen Hund */
    coatPrice:300,   /* Münzen für den Hundemantel */
    coatWool:2,      /* Wolle für den Hundemantel */
    bite:20,         /* Schaden pro Biss */
    biteEvery:1,     /* Sekunden zwischen zwei Bissen */
    lastHit:true,    /* Zombies, die du schon getroffen hast, beißt der Hund nicht tot. So bleibt dir die XP */
    grace:60,        /* so viele Sekunden hält der Hund Kälte oder Hitze ohne Mantel aus */
    recover:3,       /* so viel schneller erholt er sich, wenn er wieder geschützt ist */
    sheep:4,cows:3,  /* Tiere pro Welt */
    cowHp:60,        /* Lebenspunkte einer Kuh */
    regrow:120,      /* Sekunden, bis die Wolle nachgewachsen ist */
    woolMin:1,woolMax:2,meatMin:2,meatMax:3,
    guard:9,         /* Zombies in diesem Abstand zum Spieler greift der Hund an */
    biteRun:3,       /* nach so vielen Bissen holt er erst etwas vom Boden, wenn dort etwas liegt */
    fetch:10,        /* Dinge in diesem Abstand zum Spieler holt der Hund */
    tele:18          /* ist der Hund weiter weg, setzt er zum Spieler nach */
  };
  G.matDef('wolle','Wolle','#f1efe6','für Kleidung');
  G.matDef('fleisch','Fleisch','#c9544a','roh, zum Braten am Herd');

  /* ---------- gespeicherte Daten ---------- */
  const DEF={dog:false,col:0,coat:false,hint:false,tipW:false,tipF:false};
  let dat=null;
  function D(){const s=G.S;if(!dat||!s.mods||s.mods.pets!==dat)dat=G.data('pets',DEF);return dat;}

  /* ---------- Farben ---------- */
  const COLS=[
    {id:'orange',name:'Oranger Hund',sw:'#e98a2e',fur:hex('#e98a2e'),dark:hex('#bf6216'),light:hex('#f9dcb0')},
    {id:'grau',name:'Grauer Hund',sw:'#8e979e',fur:hex('#8e979e'),dark:hex('#666f77'),light:hex('#dbe0e4')}];
  const C_EYE=hex('#e6e9eb'),C_PUP=hex('#474d53'),C_NOSE=hex('#1b1b1d'),C_MOUTH=hex('#d2322d'),C_TONGUE=hex('#f2687c'),C_COLLAR=hex('#d63a2f'),C_TAG=hex('#f4c430');
  const C_COAT=hex('#2f6fd0'),C_TRIM=hex('#f4c430'),C_EARIN=hex('#f3b3a6');
  const C_WOOL=hex('#f4f2ea'),C_WOOL2=hex('#e3e0d3'),C_SKIN=hex('#eccdb9'),C_SFACE=hex('#4b443e'),C_SMUZ=hex('#655c54'),C_SLEG=hex('#3a3531'),C_WHITE=hex('#f7f7f2'),C_BLACK=hex('#161616');
  const C_COW=hex('#f4f1e8'),C_PATCH=hex('#2f2824'),C_HOOF=hex('#2b2622'),C_PINK=hex('#f0a9a6'),C_HORN=hex('#e9dcbc'),C_UDDER=hex('#f3b6bd');
  const C_HATR=[.85,.16,.15],C_HATW=[.97,.97,.95],C_COIN=[.96,.77,.19],C_COIN2=[.66,.48,0],C_BAR0=[.05,.05,.05],C_BAR1=[.9,.25,.22];
  const T_COLD=[.62,.82,1],T_HOT=[1,.38,.3],T_HIT=[1,.25,.2];
  const ITEMCOL={brot:'#c9873a',steak:'#b5483c',obst:'#e0453c',book:'#8a5cf0',armor:'#c8d0d6'};

  /* ---------- kleine Helfer ---------- */
  function turn(o,ty,k){let d=ty-o.yaw;while(d>Math.PI)d-=TAU;while(d<-Math.PI)d+=TAU;o.yaw+=clamp(d,-k,k);}
  const inHouse=(x,z)=>x>3.5&&x<12.5&&z>55.5&&z<62.5;
  const GZ=70;let GX=28;                              /* Mitte vom Lagertor (x folgt G.LX, großes Lager: 40) */
  const gateOpen=()=>(GX=G.LX||28,hyp(P.x-GX,P.z-GZ)<5.5);          /* so weit öffnet der Kern das Tor */
  const tmp={x:0,z:0,y:0};
  function freeAt(x,z,r,isZ){tmp.x=x;tmp.z=z;tmp.y=0;G.collide(tmp,r,isZ);return hyp(tmp.x-x,tmp.z-z)<.02;}
  function bark(){G.beep(330,.06,'square',.04,-110);setTimeout(()=>G.beep(270,.09,'square',.04,-110),90);}
  function whine(){G.beep(880,.22,'triangle',.035,-260);setTimeout(()=>G.beep(760,.3,'triangle',.03,-300),240);}

  /* =====================================================================
     Hund
     ===================================================================== */
  const dog={x:0,z:0,y:0,yaw:0,walk:0,moving:false,mode:'follow',tgt:null,carry:null,carryT:0,biteCd:0,biteT:0,think:0,direct:true,trail:false,going:false,
    want:false,stuck:0,prog:0,wantT:0,st:0,nudge:0,nd:1,exposure:0,cause:'',safe:true,warn:0,sayT:0,barkT:0,happy:0,snap:true,tele:0,
    px:0,pz:0,biteRun:0,still:0,spot:0,spx:0,spz:0,spotT:0,outT:0,idle:0,sit:0,
    get col(){return D().col;},get coat(){return D().coat;}};
  const crumbs=[];                                    /* Spur des Spielers, damit der Hund um Ecken findet */
  let wx=0,wz=0;

  /* Weg zu einem Ziel. Liegt der Lagerzaun dazwischen, geht es durchs Tor. */
  function route(tx,tz){
    const a=G.inLager(dog.x,dog.z),b=G.inLager(tx,tz);GX=G.LX||28;
    if(a===b){wx=tx;wz=tz;return true;}
    if(!a&&dog.z<52.4&&dog.x<GX+.9){wx=GX+1.5;wz=Math.min(dog.z,51.3);return false;}
    if(Math.abs(dog.z-GZ)<1.3&&Math.abs(dog.x-GX)<2.4){wx=a?GX+1.4:GX-1.4;wz=GZ;return false;}
    wx=a?GX-1.2:GX+1.2;wz=GZ;return false;
  }
  /* Kann der Hund ein Ziel gut erreichen? */
  function reach(x,z,gate){
    if(G.inLager(dog.x,dog.z)!==G.inLager(x,z))return gate&&hyp(x-GX,z-GZ)<12;
    return !G.losBlocked(dog.x,dog.z,x,z);
  }
  /* Passt ein Essen noch in die Slots? Sonst würde der Hund es immer wieder bringen. */
  function canTake(d){
    const it=d.it;if(!it||it.k!=='food')return true;
    const S=G.S,f=G.FOODS[it.id];if(!f)return true;
    if(S.hot.indexOf(it.id)>=0)return(S.food[it.id]||0)<f.max;
    const hb=G.$('hotbar'),n=Math.max(4,hb?hb.children.length:0);
    for(let i=1;i<n;i++)if(!S.hot[i])return true;
    return false;
  }
  /* Steht der Spieler still, setzt sich der Hund vor ihn, damit man ihn auch sieht */
  const SPOTS=[[2.3,-.9],[2.3,.9],[1.9,-1.3],[1.9,1.3]];
  function frontSpot(){
    const s=Math.sin(P.yaw),c=Math.cos(P.yaw),inL=G.inLager(P.x,P.z),dry=G.tileAt(P.x,P.z)!=='W';
    for(const o of SPOTS){
      const x=P.x+s*o[0]+c*o[1],z=P.z-c*o[0]+s*o[1];
      if(x<1||z<1||x>G.WX-1||z>G.WZ-1||G.inLager(x,z)!==inL||G.losBlocked(P.x,P.z,x,z))continue;
      if(dry&&G.tileAt(x,z)==='W')continue;
      if(!freeAt(x,z,.35,false))continue;
      dog.spx=x;dog.spz=z;return true;
    }
    return false;
  }
  const PLACES=[[Math.PI,1.6],[Math.PI-.8,1.6],[Math.PI+.8,1.6],[Math.PI/2,1.5],[-Math.PI/2,1.5],[Math.PI,1],[.7,1.7],[-.7,1.7],[0,1.7]];
  /* Hund neben den Spieler setzen (Start, Weltwechsel, zu weit weg, festgehangen) */
  function place(pop){
    dog.snap=false;
    const inL=G.inLager(P.x,P.z),dry=G.tileAt(P.x,P.z)!=='W';let fx=P.x,fz=P.z;
    for(const pl of PLACES){
      const a=P.yaw+pl[0],x=P.x+Math.sin(a)*pl[1],z=P.z-Math.cos(a)*pl[1];
      if(x<1||z<1||x>G.WX-1||z>G.WZ-1||G.inLager(x,z)!==inL||G.losBlocked(P.x,P.z,x,z))continue;
      if(dry&&G.tileAt(x,z)==='W')continue;
      if(!freeAt(x,z,.3,false))continue;
      fx=x;fz=z;break;
    }
    dog.x=fx;dog.z=fz;dog.y=G.tileAt(fx,fz)==='W'?-.42:0;dog.yaw=Math.atan2(P.x-fx,P.z-fz);
    dog.mode=dog.carry?'bring':'follow';dog.tgt=null;dog.stuck=0;dog.nudge=0;dog.prog=0;dog.wantT=0;dog.st=.5;dog.direct=true;dog.trail=false;dog.going=false;dog.think=0;dog.spot=0;dog.idle=0;dog.sit=0;dog.px=P.x;dog.pz=P.z;dog.still=0;crumbs.length=0;
    if(pop){dog.tele++;G.puff(fx,.5,fz,[1,1,1],5);}
  }
  function think(pd){
    const inL=G.inLager(dog.x,dog.z);
    dog.direct=inL===G.inLager(P.x,P.z)&&!G.losBlocked(dog.x,dog.z,P.x,P.z);
    if(dog.direct){crumbs.length=0;dog.trail=false;}
    else{
      let k=-1;
      for(let i=crumbs.length-1;i>=0;i--){const c=crumbs[i];if(G.inLager(c.x,c.z)===inL&&!G.losBlocked(dog.x,dog.z,c.x,c.z)){k=i;break;}}
      if(k>0)crumbs.splice(0,k);
      dog.trail=k>=0;
    }
    if(dog.carry){dog.mode='bring';dog.tgt=null;return;}
    if(pd>CFG.guard+2.5){dog.mode='follow';dog.tgt=null;return;}
    const T=G.time,gate=gateOpen();let zb=null,db=null,bd=6;
    for(const z of G.zombies){
      if(z.dying>0||z.dead||z._petNo>T||(CFG.lastHit&&z.tagged&&z.hp<=CFG.bite))continue;
      const d=hyp(z.x-dog.x,z.z-dog.z);if(d>=bd||hyp(z.x-P.x,z.z-P.z)>CFG.guard||!reach(z.x,z.z,gate))continue;
      bd=d;zb=z;
    }
    bd=12;
    for(const d of G.drops){
      if(d.fall>0||d._petNo>T)continue;
      const dd=hyp(d.x-dog.x,d.z-dog.z);if(dd>=bd||hyp(d.x-P.x,d.z-P.z)>CFG.fetch||!reach(d.x,d.z,gate)||!canTake(d))continue;
      bd=dd;db=d;
    }
    /* Beißen und Holen wechseln sich ab, damit bei vielen Zombies die Münzen nicht liegen bleiben */
    if(zb&&(!db||dog.biteRun<CFG.biteRun)){
      if(dog.mode!=='bite'&&T>dog.barkT){dog.barkT=T+5;bark();G.floatText(dog.x,dog.y+1.35,dog.z,'Wuff!','gain');}
      dog.mode='bite';dog.tgt=zb;return;}
    if(db){dog.mode='fetch';dog.tgt=db;return;}
    dog.mode='follow';dog.tgt=null;
  }
  function bite(z){
    dog.biteCd=CFG.biteEvery;dog.biteT=.25;dog.biteRun++;
    /* Der Kern zeigt beim ersten Sieg ohne Spieler den Zaun-Hinweis. Der passt hier nicht, darum kurz ausblenden. */
    const S=G.S,had=S.fenceHint;S.fenceHint=true;
    try{G.hurtZombie(z,CFG.bite,false);}finally{if(had===undefined)delete S.fenceHint;else S.fenceHint=had;}
    G.beep(180,.07,'square',.045,-70);
    if(z.dying>0||z.dead){dog.tgt=null;dog.mode='follow';dog.happy=1.5;const d=D();
      if(!d.hint){d.hint=true;G.toast('Dein Hund hat einen Zombie besiegt. Dafür gibt es keine XP, aber Münzen.');}}
  }
  function grab(d){
    const i=G.drops.indexOf(d);if(i<0){dog.tgt=null;dog.mode='follow';return;}
    G.drops.splice(i,1);dog.carry=d;dog.carryT=0;dog.biteRun=0;dog.mode='bring';dog.tgt=null;G.beep(640,.05,'triangle',.03,220);
  }
  /* Getragenes abgeben. Klappt es nicht (Slots voll), legt der Hund es ab und lässt es eine Weile liegen. */
  function deliver(putBack){
    const d=dog.carry;if(!d)return;dog.carry=null;dog.mode='follow';
    d.x=dog.x+Math.sin(dog.yaw)*.45;d.z=dog.z+Math.cos(dog.yaw)*.45;
    let ok=false;try{ok=G.pickDrop(d);}catch(e){console.error('Mod-Fehler',e);}
    if(ok)dog.happy=1.2;
    else if(putBack){d._petNo=G.time+60;G.drops.push(d);}
  }
  function dropCarry(){const d=dog.carry;if(!d)return;dog.carry=null;d.x=dog.x;d.z=dog.z;d._petNo=G.time+5;G.drops.push(d);}
  function newDog(){dog.exposure=0;dog.cause='';dog.safe=true;dog.warn=0;dog.carry=null;dog.biteCd=0;dog.happy=2;dog.snap=true;if(G.state!=='menu')place(false);}
  function dieDog(cause){
    const d=D();dropCarry();d.dog=false;d.coat=false;dog.exposure=0;dog.cause='';dog.tgt=null;dog.mode='follow';
    G.puff(dog.x,dog.y+.5,dog.z,cause==='cold'?[.75,.88,1]:[1,.6,.4],16);
    G.beep(440,.25,'triangle',.05,-200);setTimeout(()=>G.beep(300,.5,'triangle',.05,-180),240);
    G.banner(cause==='cold'?'Hund erfroren':'Hund überhitzt');
    G.toast((cause==='cold'?'Dein Hund ist erfroren.':'Deinem Hund war es zu heiß. Er ist gestorben.')+' Im Shop unter „Tiere“ gibt es einen neuen. Ein Hundemantel schützt ihn.');
    G.save();
  }
  /* Kälte und Hitze: nur wenn es einen Wetter-Mod gibt */
  function climate(dt){
    const w=G.shared.weather,d=D();let c='';
    if(w&&!d.coat&&!inHouse(dog.x,dog.z))c=w.cold?'cold':w.hot?'hot':'';
    if(!c){dog.safe=true;if(dog.exposure>0){dog.exposure=Math.max(0,dog.exposure-dt*CFG.recover);if(dog.exposure<=0){dog.cause='';dog.warn=0;}}return false;}
    dog.safe=false;dog.cause=c;const cold=c==='cold';
    if(dog.warn===0){dog.warn=1;whine();G.toast(cold?'Dein Hund friert! Er braucht einen Hundemantel oder muss ins Haus.':'Deinem Hund ist viel zu heiß! Er braucht einen Hundemantel oder muss ins Haus.');}
    dog.exposure+=dt;const left=CFG.grace-dog.exposure;
    if(dog.warn===1&&left<=CFG.grace/2){dog.warn=2;whine();G.toast((cold?'Dein Hund friert immer noch.':'Deinem Hund ist immer noch zu heiß.')+' Noch '+Math.ceil(left)+' Sekunden!');}
    if(dog.warn===2&&left<=10){dog.warn=3;whine();G.toast('Schnell! Dein Hund hält nur noch '+Math.max(1,Math.ceil(left))+' Sekunden durch.');}
    dog.sayT-=dt;if(dog.sayT<=0){dog.sayT=5;G.floatText(dog.x,dog.y+1.35,dog.z,cold?'Brrr!':'Hechel!','dmg');}
    if(left<=0){dieDog(c);return true;}
    return false;
  }
  function tickDog(dt){
    const d=D();if(!d.dog)return;
    if(dog.snap)place(false);
    const lc=crumbs[crumbs.length-1];
    if(!lc||hyp(P.x-lc.x,P.z-lc.z)>.9){crumbs.push({x:P.x,z:P.z});if(crumbs.length>60)crumbs.shift();}
    if(hyp(P.x-dog.px,P.z-dog.pz)>dt*.6)dog.still=0;else dog.still+=dt;
    dog.px=P.x;dog.pz=P.z;
    let pd=hyp(P.x-dog.x,P.z-dog.z);
    if(pd>CFG.tele){place(true);pd=hyp(P.x-dog.x,P.z-dog.z);}
    if(climate(dt))return;
    dog.think-=dt;if(dog.think<=0){dog.think=.2;think(pd);}
    if(dog.biteCd>0)dog.biteCd-=dt;if(dog.biteT>0)dog.biteT-=dt;if(dog.happy>0)dog.happy-=dt;
    /* Ziel bestimmen */
    let mode=dog.mode,gx=P.x,gz=P.z,stop=0,sp=7.4,want=false,face=NaN;
    if(mode==='bite'){const z=dog.tgt;
      if(!z||z.dying>0||z.dead||(CFG.lastHit&&z.tagged&&z.hp<=CFG.bite)){mode=dog.mode='follow';dog.tgt=null;}
      else{const end=route(z.x,z.z);gx=wx;gz=wz;stop=end?1:0;sp=8.2;want=true;}}
    else if(mode==='fetch'){const dr=dog.tgt;
      if(!dr||dr.fall>0||G.drops.indexOf(dr)<0){mode=dog.mode='follow';dog.tgt=null;}
      else{route(dr.x,dr.z);gx=wx;gz=wz;sp=8.2;want=true;}}
    if(mode==='follow'||mode==='bring'){
      if(dog.direct){
        if(inHouse(P.x,P.z)&&inHouse(dog.x,dog.z)&&mode==='follow'){
          /* im Haus ein Plätzchen neben dem Spieler suchen, damit er ganz drin ist */
          let ox=8-P.x,oz=59-P.z,l=hyp(ox,oz);if(l<.3){ox=1;oz=0;l=1;}
          gx=clamp(P.x+ox/l*1.2,4.1,11.9);gz=clamp(P.z+oz/l*1.2,56.1,61.9);
          const sd=hyp(gx-dog.x,gz-dog.z);if(sd>.7)dog.going=true;else if(sd<.25)dog.going=false;
          want=dog.going;stop=.1;sp=5;
        }else if(mode==='bring'){gx=P.x;gz=P.z;stop=1.4;want=pd>1.5;}
        else{
          const home=inHouse(P.x,P.z);
          if(dog.still>1&&!home&&dog.y>-.1){
            if(dog.spot===0||(dog.spot<0&&dog.still>dog.spotT)){dog.spot=frontSpot()?1:-1;dog.spotT=dog.still+1.5;dog.outT=0;}
            else if(dog.spot>0){/* schaut der Spieler inzwischen woanders hin? */
              const ax=dog.spx-P.x,az=dog.spz-P.z,l=hyp(ax,az)||1;
              if((ax*Math.sin(P.yaw)-az*Math.cos(P.yaw))/l<.7){dog.outT+=dt;if(dog.outT>1.2)dog.spot=0;}else dog.outT=0;}
          }else dog.spot=0;
          if(dog.spot>0){gx=dog.spx;gz=dog.spz;const sd=hyp(gx-dog.x,gz-dog.z);if(sd>.5)dog.going=true;else if(sd<.15)dog.going=false;want=dog.going;stop=.05;sp=5.5;}
          else{gx=P.x;gz=P.z;const far=home?1.1:2.7,near=home?.9:1.9;if(pd>far)dog.going=true;else if(pd<near)dog.going=false;want=dog.going;stop=near-.1;}
        }
      }else if(dog.trail&&crumbs.length){
        const c=crumbs[0];gx=c.x;gz=c.z;want=true;
        if(hyp(c.x-dog.x,c.z-dog.z)<.6&&crumbs.length>1)crumbs.shift();
      }else{route(P.x,P.z);gx=wx;gz=wz;want=pd>1.6;stop=0;}
    }
    /* Laufen */
    const ox=dog.x,oz=dog.z;let dx=gx-dog.x,dz=gz-dog.z,dist=hyp(dx,dz),gux=0,guz=0;
    if(want&&dist>stop+.03){
      if(pd>7&&(mode==='follow'||mode==='bring'))sp=11;
      if(dog.y<-.1)sp*=.6;
      let ux=dx/dist,uz=dz/dist;gux=ux;guz=uz;
      if(dog.nudge>0){dog.nudge-=dt;const s=dog.nd,t=ux;ux=ux*.3-uz*s;uz=uz*.3+t*s;const l=hyp(ux,uz)||1;ux/=l;uz/=l;}
      const step=Math.min(sp*dt,dist-stop);
      dog.x+=ux*step;dog.z+=uz*step;face=Math.atan2(ux,uz);
    }else want=false;
    /* nicht im Spieler stehen */
    pd=hyp(P.x-dog.x,P.z-dog.z);
    if(pd<.8){if(pd<1e-3){dog.x+=.8;}else{const k=.8-pd;dog.x-=(P.x-dog.x)/pd*k;dog.z-=(P.z-dog.z)/pd*k;}}
    G.collide(dog,.3,false);
    const mv=hyp(dog.x-ox,dog.z-oz);dog.moving=want&&mv>dt*.4;dog.walk+=mv*9;dog.want=want;dog.prog+=(dog.x-ox)*gux+(dog.z-oz)*guz;
    if(!want&&mode==='follow'&&mv<dt*.4)dog.idle+=dt;else dog.idle=0;
    dog.sit=clamp(dog.sit+(dog.idle>1.2&&dog.y>-.1&&dog.safe?4:-6)*dt,0,1);
    const gy=G.tileAt(dog.x,dog.z)==='W'?-.42:0;dog.y+=clamp(gy-dog.y,-4*dt,4*dt);
    pd=hyp(P.x-dog.x,P.z-dog.z);
    /* Ankommen */
    if(mode==='bite'&&dog.tgt){const z=dog.tgt,zd=hyp(z.x-dog.x,z.z-dog.z);
      if(zd<1.35){face=Math.atan2(z.x-dog.x,z.z-dog.z);if(dog.biteCd<=0)bite(z);}}
    else if(mode==='fetch'&&dog.tgt){const dr=dog.tgt;if(hyp(dr.x-dog.x,dr.z-dog.z)<.8)grab(dr);}
    else if(mode==='bring'&&dog.carry){dog.carryT+=dt;if((pd<1.75&&dog.direct)||pd<1.1||dog.carryT>10)deliver(true);}
    if(face===face)turn(dog,face,13*dt);else if(pd<6)turn(dog,Math.atan2(P.x-dog.x,P.z-dog.z),5*dt);
    /* Festhängen: Alle halbe Sekunde wird geprüft, ob der Hund seinem Ziel näher gekommen ist. Wenn nicht, weicht er
       seitlich aus. Hilft das einige Sekunden lang nicht, gibt er das Ziel auf oder setzt zum Spieler nach. */
    dog.st-=dt;if(want)dog.wantT+=dt;
    if(dog.st<=0){dog.st=.5;
      if(dog.wantT<.45)dog.stuck=0;
      else if(dog.prog<.3){dog.stuck+=.5;if(dog.stuck>=1){dog.nudge=.4;dog.nd=Math.random()<.5?1:-1;}}
      else if(dog.prog>=1.2)dog.stuck=Math.max(0,dog.stuck-.25);
      dog.prog=0;dog.wantT=0;
      if(dog.stuck>=3){dog.stuck=0;dog.nudge=0;const tg=dog.tgt;
        if((dog.mode==='bite'||dog.mode==='fetch')&&tg){tg._petNo=G.time+15;dog.tgt=null;dog.mode='follow';}
        else place(true);}
    }
  }

  /* =====================================================================
     Schafe und Kühe
     ===================================================================== */
  const animals=[];
  let ambT=8;
  const okSpot=(x,z)=>G.tileAt(x,z)==='G'&&!G.inLager(x,z);
  function spawnAnimals(){
    animals.length=0;
    /* Unter Wasser (Unterwasser-Welten, Masmia, Abgrund) keine Schafe und Kühe: dort leben Meerestiere (mods/meer.js) */
    if(G.W&&(G.W.uw||G.W.abyss))return;
    const W=G.W,map=W.map,TH=map.length,TW=map[0].length,TS=G.TILE;
    /* Gras-Kästchen, die man vom Lagertor aus zu Fuß erreicht (keine Inseln) */
    let tiles=[];const seen=new Uint8Array(TW*TH);
    if(map[17]&&map[17][7]==='G'){seen[17*TW+7]=1;tiles.push(17*TW+7);}
    for(let h=0;h<tiles.length;h++){const i=tiles[h],x=i%TW,z=(i-x)/TW;
      for(const n of[[x-1,z],[x+1,z],[x,z-1],[x,z+1]]){const nx=n[0],nz=n[1];if(nx<0||nz<0||nx>=TW||nz>=TH)continue;const j=nz*TW+nx;if(seen[j]||map[nz][nx]!=='G')continue;seen[j]=1;tiles.push(j);}}
    if(tiles.length<10){tiles=[];for(let z=0;z<TH;z++)for(let x=0;x<TW;x++)if(map[z][x]==='G')tiles.push(z*TW+x);}
    if(!tiles.length)return;
    const put=(kind,near)=>{
      for(let k=0;k<80;k++){
        const i=tiles[Math.floor(Math.random()*tiles.length)],tx=i%TW,tz=(i-tx)/TW,x=tx*TS+rnd(1,TS-1),z=tz*TS+rnd(1,TS-1);
        if(near&&k<50&&hyp(x-30,z-70)>30)continue;
        if(!okSpot(x,z)||hyp(x-W.spawn.x,z-W.spawn.z)<4)continue;
        let bad=false;
        for(const s of G.spawners)if(hyp(s.x-x,s.z-z)<(s.r||.8)+4){bad=true;break;}
        if(!bad)for(const a of animals)if(hyp(a.x-x,a.z-z)<3.5){bad=true;break;}
        if(bad||!freeAt(x,z,.9,true))continue;
        const cow=kind==='kuh';
        animals.push({kind,x,z,y:0,yaw:rnd(0,TAU),r:cow?.6:.45,sp:cow?.75:.95,hp:cow?CFG.cowHp:1,max:cow?CFG.cowHp:1,wool:true,regrow:0,dead:false,dying:0,flash:0,
          go:false,t:rnd(0,5),tx:x,tz:z,walk:rnd(0,6),moving:false,graze:Math.random()<.5,gb:0,flee:0,fx:0,fz:0,sayT:0});
        return;
      }
    };
    for(let i=0;i<CFG.sheep;i++)put('schaf',i===0);
    for(let i=0;i<CFG.cows;i++)put('kuh',i===0);
  }
  function stepAnimal(a,ux,uz,sp,dt){
    const st=sp*dt,nx=a.x+ux*st,nz=a.z+uz*st;
    if(!okSpot(nx,nz)||!okSpot(nx+ux*.8,nz+uz*.8))return false;
    const ox=a.x,oz=a.z;a.x=nx;a.z=nz;G.collide(a,a.r,true);
    if(!okSpot(a.x,a.z)){a.x=ox;a.z=oz;return false;}
    const mv=hyp(a.x-ox,a.z-oz);a.walk+=mv*(a.kind==='kuh'?5.5:8);a.moving=true;turn(a,Math.atan2(ux,uz),5*dt);
    return mv>st*.3;
  }
  function tickAnimals(dt){
    for(const a of animals){
      if(a.dead)continue;
      if(a.dying>0){a.dying-=dt;if(a.dying<=0)a.dead=true;continue;}
      if(a.flash>0)a.flash-=dt;
      if(!a.wool&&a.kind==='schaf'){a.regrow-=dt;if(a.regrow<=0){a.wool=true;a.regrow=0;}}
      a.moving=false;a.t-=dt;
      if(a.flee>0){a.flee-=dt;
        if(!stepAnimal(a,a.fx,a.fz,a.sp*3.2,dt)){const t=a.fx;a.fx=-a.fz;a.fz=t;}}
      else if(a.go){const dx=a.tx-a.x,dz=a.tz-a.z,d=hyp(dx,dz);
        if(d<.3||a.t<=0||!stepAnimal(a,dx/d,dz/d,a.sp,dt)){a.go=false;a.t=rnd(2,8);a.graze=Math.random()<.65;}}
      else if(a.t<=0){const an=rnd(0,TAU),r=rnd(2,7);a.tx=a.x+Math.sin(an)*r;a.tz=a.z+Math.cos(an)*r;a.go=true;a.t=rnd(4,9);a.graze=false;}
      a.gb+=clamp((a.graze&&!a.go&&a.flee<=0?1:0)-a.gb,-2.5*dt,2.5*dt);
      /* dem Spieler aus dem Weg gehen */
      const px=a.x-P.x,pz=a.z-P.z,pd=hyp(px,pz),need=a.r+.45;
      if(pd<need&&pd>1e-3&&Math.abs(P.y-a.y)<1.2){const k=need-pd,nx=a.x+px/pd*k,nz=a.z+pz/pd*k;if(okSpot(nx,nz)){a.x=nx;a.z=nz;G.collide(a,a.r,true);}}
    }
    /* ab und zu ein Mäh oder Muh in der Nähe */
    ambT-=dt;
    if(ambT<=0){ambT=rnd(14,32);let best=null,bd=12;
      for(const a of animals){if(a.dead||a.dying>0)continue;const d=hyp(a.x-P.x,a.z-P.z);if(d<bd){bd=d;best=a;}}
      if(best)voice(best,.5);}
  }
  function voice(a,vol){
    if(a.kind==='kuh'){G.beep(150,.55,'sawtooth',.05*vol,-45);G.floatText(a.x,1.9,a.z,'Muh!','gain');}
    else{G.beep(370,.3,'sawtooth',.04*vol,-70);G.floatText(a.x,1.5,a.z,'Mäh!','gain');}
  }
  function runAway(a,t){const dx=a.x-P.x,dz=a.z-P.z,l=hyp(dx,dz)||1;a.fx=dx/l;a.fz=dz/l;a.flee=t;a.go=false;a.graze=false;}
  function shear(a){
    if(!a.wool){G.floatText(a.x,1.5,a.z,'Noch keine Wolle','dmg');return;}
    const n=CFG.woolMin+Math.floor(Math.random()*(CFG.woolMax-CFG.woolMin+1));
    a.wool=false;a.regrow=CFG.regrow;G.mat('wolle',n);
    G.floatText(a.x,1.6,a.z,'+'+n+' Wolle','gain');G.puff(a.x,.9,a.z,[.96,.95,.9],12);G.SND.coin();voice(a,1);runAway(a,1.6);
    const d=D();if(!d.tipW){d.tipW=true;G.toast('Wolle! Daraus wird Kleidung, zum Beispiel ein Hundemantel. Die Wolle wächst wieder nach.');}
  }
  function hitCow(a,dmg){
    const n=Math.max(1,Math.round(dmg));a.hp-=n;a.flash=.16;
    G.floatText(a.x,1.9,a.z,'−'+G.fmt(n)+' ♥','dmg');G.puff(a.x,1,a.z,[.85,.2,.18],4);G.SND.hit();
    if(a.hp>0){runAway(a,2.2);return;}
    a.hp=0;a.dying=.3;a.flee=0;
    const m=CFG.meatMin+Math.floor(Math.random()*(CFG.meatMax-CFG.meatMin+1));G.mat('fleisch',m);
    G.floatText(a.x,1.4,a.z,'+'+m+' Fleisch','gain');G.puff(a.x,.9,a.z,[.95,.93,.88],14);G.beep(150,.5,'sawtooth',.05,-60);
    const d=D();if(!d.tipF){d.tipF=true;G.toast('Fleisch! Es liegt im Inventar unter „Sachen“. Die Kuh kommt beim nächsten Map-Reset wieder.');}
  }
  /* Schwertschlag: gleiche Reichweite und gleicher Kegel wie im Kern */
  HOOK.attack.push(dmg=>{
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);let best=null,bd=3.3;
    for(const a of animals){
      if(a.dead||a.dying>0)continue;
      const dx=a.x-P.x,dz=a.z-P.z,d=hyp(dx,dz);
      if(d>bd||Math.abs(a.y-P.y)>2.5)continue;
      if(d>.7&&(dx*fx+dz*fz)/d<.55)continue;
      if(G.losBlocked(P.x,P.z,a.x,a.z))continue;
      bd=d;best=a;
    }
    if(!best)return;
    if(best.kind==='schaf')shear(best);else hitCow(best,dmg);
  });

  /* =====================================================================
     Hooks
     ===================================================================== */
  function carryHome(){const d=dog.carry;if(!d)return;dog.carry=null;try{d.x=dog.x;d.z=dog.z;G.pickDrop(d);}catch(e){console.error('Mod-Fehler',e);}}
  HOOK.world.push(()=>{D();carryHome();spawnAnimals();dog.snap=true;dog.tgt=null;dog.mode='follow';crumbs.length=0;});
  HOOK.reset.push(()=>{carryHome();spawnAnimals();dog.tgt=null;if(dog.mode!=='bring')dog.mode='follow';});
  HOOK.start.push(()=>{D();dog.snap=true;dog.exposure=0;dog.cause='';dog.warn=0;dog.carry=null;if(!animals.length)spawnAnimals();});
  HOOK.update.push(dt=>{
    let r=dt,n=0;
    while(r>1e-6&&n++<40){const s=Math.min(.05,r);r-=s;tickDog(s);tickAnimals(s);}
  });
  HOOK.hud.push(st=>{
    if(!D().dog||dog.exposure<=0||!dog.cause)return;
    const cold=dog.cause==='cold';
    if(dog.safe)st.push(cold?'Hund wärmt sich auf':'Hund kühlt sich ab');
    else st.push((cold?'Hund friert':'Hund überhitzt')+': noch '+Math.max(0,Math.ceil(CFG.grace-dog.exposure))+' s');
  });

  /* =====================================================================
     Zeichnen
     ===================================================================== */
  function leg(mesh,base,x,hip,z,w,len,a,col,foot,fh){
    if(a>-.01&&a<.01){mesh.box(base,x-w,hip-len,z-w,x+w,hip,z+w,col);if(foot)mesh.box(base,x-w-.008,hip-len,z-w-.008,x+w+.008,hip-len+fh,z+w+.03,foot);}
    else{const m=M.mul(base,M.mul(M.tr(x,hip,z),M.rx(a)));mesh.box(m,-w,-len,-w,w,0,w,col);if(foot)mesh.box(m,-w-.008,-len,-w-.008,w+.008,-len+fh,w+.03,foot);}
  }
  /* vier Beine, über Kreuz im Takt */
  function legs(mesh,base,lx,zf,zr,hip,w,len,sw,col,foot,fh){
    leg(mesh,base,-lx,hip,zf,w,len,sw,col,foot,fh);leg(mesh,base,lx,hip,zf,w,len,-sw,col,foot,fh);
    leg(mesh,base,-lx,hip,zr,w,len,-sw,col,foot,fh);leg(mesh,base,lx,hip,zr,w,len,sw,col,foot,fh);
  }
  /* kleine rote Mütze, Mitte unten bei (0,y,z) */
  function hat(mesh,m,y,z,s){
    mesh.box(m,-.14*s,y,z-.14*s,.14*s,y+.06*s,z+.14*s,C_HATW);
    mesh.box(m,-.11*s,y+.06*s,z-.11*s,.11*s,y+.18*s,z+.11*s,C_HATR);
    mesh.box(m,-.07*s,y+.18*s,z-.1*s,.07*s,y+.28*s,z+.04*s,C_HATR);
    mesh.box(m,-.05*s,y+.24*s,z-.19*s,.05*s,y+.34*s,z-.09*s,C_HATW);
  }
  function bar(mesh,x,y,z,f,camYaw,w){
    const m=M.mul(M.tr(x,y,z),M.ry(-camYaw)),h=w*.5;
    mesh.box(m,-h-.03,-.03,-.01,h+.03,.13,.01,C_BAR0);mesh.box(m,-h,0,-.02,-h+w*clamp(f,0,1),.1,.02,C_BAR1);
  }
  function drawDog(mesh){
    const d=D(),c=COLS[d.col]||COLS[0],t=G.time;
    let fur=c.fur,dark=c.dark,light=c.light;
    const ex=dog.exposure>0?dog.cause:'';
    if(ex){const tc=ex==='cold'?T_COLD:T_HOT,k=.15+.25*Math.min(1,dog.exposure/CFG.grace);fur=G.tint(fur,tc,k);dark=G.tint(dark,tc,k);light=G.tint(light,tc,k);}
    const shake=ex==='cold'&&!dog.safe?Math.sin(t*41)*.014:0,swim=dog.y<-.1,sit=dog.sit;
    const base=M.mul(M.tr(dog.x+shake,dog.y,dog.z),M.ry(dog.yaw));
    const sw=dog.moving?Math.sin(dog.walk)*.7:swim?Math.sin(t*8)*.5:0;
    /* Sitzen: Po nach unten, Rumpf schräg, Kopf bleibt gerade */
    let bm=base,hy=0,hz=0,fy=.36,fz=.25;
    if(sit>.01){const a=-.6*sit,ca=Math.cos(a),sa=Math.sin(a),py=.34-.18*sit;
      bm=M.mul(base,M.mul(M.tr(0,py,-.3),M.mul(M.rx(a),M.tr(0,-.34,.3))));
      hy=py+ca*.26-sa*.6-.6;hz=-.3+sa*.26+ca*.6-.3;fy=py-sa*.55+.02;fz=-.3+ca*.55;}
    leg(mesh,base,-.13,fy,fz,.055,fy,sw,fur,light,.1);leg(mesh,base,.13,fy,fz,.055,fy,-sw,fur,light,.1);
    if(sit>.5){for(const x of[-.14,.14]){mesh.box(base,x-.06,0,-.42,x+.06,.12,-.02,fur);mesh.box(base,x-.065,0,-.04,x+.065,.1,.06,light);}}
    else{leg(mesh,base,-.13,.36,-.3,.055,.36,-sw,fur,light,.1);leg(mesh,base,.13,.36,-.3,.055,.36,sw,fur,light,.1);}
    /* Rumpf, Rückenstreifen, Bauch */
    mesh.box(bm,-.19,.34,-.42,.19,.66,.36,fur);
    mesh.box(bm,-.09,.66,-.42,.09,.68,.2,dark);
    mesh.box(bm,-.13,.325,-.34,.13,.34,.3,light);
    /* Halsband mit Marke */
    mesh.box(bm,-.205,.47,.2,.205,.685,.28,C_COLLAR);
    mesh.box(bm,-.04,.4,.28,.04,.48,.3,C_TAG);
    if(d.coat){
      mesh.box(bm,-.215,.4,-.37,.215,.7,.17,C_COAT);
      mesh.box(bm,-.222,.4,-.37,.222,.707,-.31,C_TRIM);mesh.box(bm,-.222,.4,.11,.222,.707,.17,C_TRIM);
      mesh.box(bm,-.08,.7,-.31,.08,.712,.11,C_TRIM);
    }
    /* Schwanz */
    const wag=Math.sin(t*(dog.happy>0||dog.carry||sit>.5?17:8))*(dog.moving?.3:.55);
    let m=M.mul(bm,M.mul(M.tr(0,.6,-.42),M.mul(M.ry(wag),M.rx(-.8))));
    mesh.box(m,-.045,0,-.045,.045,.3,.045,fur);mesh.box(m,-.05,.3,-.05,.05,.41,.05,light);
    /* Kopf */
    const lunge=dog.biteT>0?Math.sin(dog.biteT/.25*Math.PI)*.17:0;
    m=lunge||hy||hz?M.mul(base,M.tr(0,hy,hz+lunge)):base;
    mesh.box(m,-.2,.56,.28,.2,.98,.68,fur);
    mesh.box(m,-.115,.58,.68,.115,.775,.88,light);
    mesh.box(m,-.05,.72,.88,.05,.79,.905,C_NOSE);
    mesh.box(m,-.09,.585,.88,.09,.64,.895,C_MOUTH);
    mesh.box(m,-.04,ex==='hot'?.44:.49,.855,.04,.6,.905,C_TONGUE);
    for(const s of[-1,1]){
      mesh.box(m,s<0?-.168:.072,.8,.68,s<0?-.072:.168,.905,.694,C_EYE);
      mesh.box(m,s<0?-.142:.098,.82,.694,s<0?-.098:.142,.878,.7,C_PUP);
      mesh.box(m,s<0?-.2:.085,.98,.3,s<0?-.085:.2,1.17,.41,dark);
      mesh.box(m,s<0?-.185:.1,1.17,.31,s<0?-.1:.185,1.25,.4,dark);
      mesh.box(m,s<0?-.172:.112,1,.41,s<0?-.112:.172,1.15,.418,C_EARIN);
    }
    const cr=dog.carry;
    if(cr){
      if(!cr.it){mesh.box(m,-.1,.54,.895,.1,.69,.925,C_COIN);mesh.box(m,-.05,.575,.925,.05,.655,.935,C_COIN2);}
      else mesh.box(m,-.1,.52,.89,.1,.7,1,hex(ITEMCOL[cr.it.id]||ITEMCOL[cr.it.k]||'#f4c430'));
    }
    if(G.S.xmas)hat(mesh,m,.98,.56,.72);
  }
  function drawSheep(mesh,a,lod){
    const base=M.mul(M.tr(a.x,a.y,a.z),M.ry(a.yaw));
    legs(mesh,base,.17,.24,-.28,.4,.05,.4,a.moving&&!lod?Math.sin(a.walk)*.5:0,C_SLEG,null,0);
    if(lod){/* weit weg: nur Rumpf und Kopf */
      if(a.wool)mesh.box(base,-.3,.38,-.46,.3,.96,.4,C_WOOL);else mesh.box(base,-.21,.44,-.42,.21,.82,.36,C_SKIN);
      mesh.box(base,-.15,.62,.34,.15,.98,.7,C_SFACE);return;}
    if(a.wool){
      mesh.box(base,-.3,.38,-.46,.3,.92,.4,C_WOOL);
      /* Wollknubbel */
      mesh.box(base,-.22,.92,-.38,.22,1,.3,C_WOOL2);mesh.box(base,-.12,1,-.26,.14,1.05,.14,C_WOOL);
      mesh.box(base,-.36,.5,-.34,-.3,.84,.26,C_WOOL2);mesh.box(base,.3,.5,-.34,.36,.84,.26,C_WOOL2);
      mesh.box(base,-.2,.5,-.53,.2,.86,-.46,C_WOOL2);mesh.box(base,-.07,.68,-.6,.07,.82,-.53,C_WOOL);
      mesh.box(base,-.2,.46,.4,.2,.7,.45,C_WOOL2);
    }else{
      mesh.box(base,-.21,.44,-.42,.21,.82,.36,C_SKIN);
      mesh.box(base,-.215,.6,-.3,.215,.7,-.1,C_WOOL2);mesh.box(base,-.215,.52,.05,.215,.62,.22,C_WOOL2);
      mesh.box(base,-.035,.6,-.47,.035,.72,-.42,C_SKIN);
    }
    /* Kopf, beim Grasen gesenkt */
    const m=a.gb>.01?M.mul(base,M.mul(M.tr(0,.78,.36),M.mul(M.rx(a.gb*.95),M.tr(0,-.78,-.36)))):base;
    mesh.box(m,-.15,.62,.34,.15,.98,.7,C_SFACE);
    mesh.box(m,-.1,.62,.7,.1,.76,.77,C_SMUZ);
    mesh.box(m,-.045,.72,.77,.045,.76,.782,C_BLACK);
    for(const s of[-1,1]){
      mesh.box(m,s<0?-.125:.045,.82,.7,s<0?-.045:.125,.905,.712,C_WHITE);
      mesh.box(m,s<0?-.1:.066,.835,.712,s<0?-.066:.1,.89,.718,C_BLACK);
      mesh.box(m,s<0?-.27:.15,.84,.4,s<0?-.15:.27,.92,.5,C_SFACE);
    }
    if(a.wool)mesh.box(m,-.17,.94,.3,.17,1.07,.62,C_WOOL);
    if(G.S.xmas)hat(mesh,m,a.wool?1.07:.98,.5,.9);
  }
  function drawCow(mesh,a,lod){
    let s=1;if(a.dying>0)s=Math.max(.05,a.dying/.3);
    let base=M.mul(M.tr(a.x,a.y,a.z),M.ry(a.yaw));
    const hit=a.flash>0,cw=hit?G.tint(C_COW,T_HIT,.7):C_COW,cp=hit?G.tint(C_PATCH,T_HIT,.7):C_PATCH;
    if(s<1){/* schrumpft beim Verschwinden */
      const k=M.id();k[0]=s;k[5]=s;k[10]=s;base=M.mul(base,k);}
    legs(mesh,base,.24,.42,-.5,.56,.075,.56,a.moving&&!lod?Math.sin(a.walk)*.45:0,cw,lod?null:C_HOOF,.12);
    mesh.box(base,-.36,.55,-.72,.36,1.2,.56,cw);
    if(lod){/* weit weg: Rumpf, zwei Flecken, Kopf */
      mesh.box(base,-.38,.86,-.44,-.08,1.22,.02,cp);mesh.box(base,.14,.6,.04,.38,1.02,.44,cp);
      mesh.box(base,-.2,.86,.56,.2,1.3,.98,cw);mesh.box(base,-.17,.86,.98,.17,1.03,1.07,C_PINK);return;}
    /* Flecken, ragen ein Stück heraus */
    mesh.box(base,-.38,.86,-.44,-.08,1.22,.02,cp);
    mesh.box(base,.14,.6,.04,.38,1.02,.44,cp);
    mesh.box(base,-.12,.92,-.74,.38,1.22,-.5,cp);
    mesh.box(base,-.38,.55,.2,-.2,.8,.5,cp);
    /* Euter und Schwanz */
    mesh.box(base,-.15,.42,-.46,.15,.55,-.16,C_UDDER);
    mesh.box(base,-.03,.68,-.76,.03,1.16,-.72,cw);mesh.box(base,-.05,.56,-.78,.05,.7,-.7,cp);
    /* Kopf */
    const m=a.gb>.01?M.mul(base,M.mul(M.tr(0,1.05,.56),M.mul(M.rx(a.gb*.8),M.tr(0,-1.05,-.56)))):base;
    mesh.box(m,-.2,.86,.56,.2,1.3,.98,cw);
    mesh.box(m,-.22,1.06,.6,-.02,1.32,1,cp);
    mesh.box(m,-.17,.86,.98,.17,1.03,1.07,C_PINK);
    mesh.box(m,-.11,.93,1.07,-.05,.98,1.08,C_BLACK);mesh.box(m,.05,.93,1.07,.11,.98,1.08,C_BLACK);
    for(const sd of[-1,1]){
      mesh.box(m,sd<0?-.175:.075,1.09,.98,sd<0?-.075:.175,1.2,1.008,C_WHITE);
      mesh.box(m,sd<0?-.145:.105,1.11,1.008,sd<0?-.105:.145,1.18,1.015,C_BLACK);
      mesh.box(m,sd<0?-.27:.19,1.26,.66,sd<0?-.19:.27,1.44,.74,C_HORN);
      mesh.box(m,sd<0?-.33:.2,1.1,.6,sd<0?-.2:.33,1.19,.72,sd<0?cp:cw);
    }
    if(G.S.xmas)hat(mesh,m,1.3,.76,1.15);
  }
  HOOK.render.push((mesh,meshT,camYaw)=>{
    if(D().dog&&!dog.snap)drawDog(mesh);
    /* nur zeichnen, was man sehen kann: nicht hinter der Kamera, nicht im Nebel, weit weg einfacher */
    const far=Math.min(130,G.MOD.fog[1]+4),cs=Math.sin(camYaw),cc=Math.cos(camYaw);
    for(const a of animals){
      if(a.dead)continue;
      const dx=a.x-P.x,dz=a.z-P.z,d2=dx*dx+dz*dz;if(d2>far*far||dx*cs-dz*cc<-7)continue;
      const lod=d2>38*38;
      if(a.kind==='schaf')drawSheep(mesh,a,lod);
      else{drawCow(mesh,a,lod);if(a.hp<a.max&&a.dying<=0)bar(mesh,a.x,G.S.xmas?2:1.75,a.z,a.hp/a.max,camYaw,1.1);}
    }
  });

  /* =====================================================================
     Shop-Tab „Tiere“
     ===================================================================== */
  const dogIcon=i=>G.ic(G.sprite('pet-dog'+i,["d......d","dd....dd","ffffffff","fgffffgf","ffssssff","ffskksff",".frrrrf.","...tt..."],
    i?{f:'#8e979e',d:'#666f77',s:'#dbe0e4',g:'#e6e9eb',k:'#1b1b1d',r:'#d2322d',t:'#f2687c'}:{f:'#e98a2e',d:'#bf6216',s:'#f9dcb0',g:'#e6e9eb',k:'#1b1b1d',r:'#d2322d',t:'#f2687c'}));
  const coatIcon=()=>G.ic(G.sprite('pet-coat',["........",".yb..by.","ybbbbbby","ybbbbbby","ybbbbbby","ybbbbbby",".yyyyyy.","........"],{b:'#2f6fd0',y:'#f4c430'}));
  const sheepIcon=()=>G.ic(G.sprite('pet-schaf',["..wwww..",".wwwwww.","wwkkkkww","wkekkekw","wwkkkkww",".wkkkkw.",".wwwwww.","..k..k.."],{w:'#f4f2ea',k:'#4b443e',e:'#f7f7f2'}));
  const cowIcon=()=>G.ic(G.sprite('pet-kuh',["h......h",".wwwbbb.","wwwwwbbw","wkwwwwkw","wwwwwwww",".pppppp.",".pkppkp.","..pppp.."],{w:'#f4f1e8',b:'#2f2824',k:'#161616',p:'#f0a9a6',h:'#e9dcbc'}));
  function tab(){
    const d=D(),wool=G.matCount('wolle'),meat=G.matCount('fleisch'),dp=G.cp(CFG.dogPrice),kp=G.cp(CFG.coatPrice),w=G.shared.weather;let h='';
    h+=G.grp(d.dog?'Dein Hund · er folgt dir, beißt Zombies und bringt dir Münzen':'Hund · such dir eine Farbe aus');
    COLS.forEach((c,i)=>{
      const mine=d.dog&&d.col===i;
      if(!d.dog)h+=G.row(false,dogIcon(i),c.name,'folgt dir, beißt Zombies ('+CFG.bite+' Schaden) und bringt dir Münzen',G.price(dp)+G.btn('Kaufen','pet:buy:'+i,dp));
      else h+=G.row(mine,dogIcon(i),c.name,mine?'Zombies können ihm nichts tun.':'andere Fellfarbe, kostet nichts',G.act(mine?'Dein Hund':'Fell wechseln','pet:col:'+i,mine));
    });
    h+=G.grp('Kleidung für den Hund · du hast '+wool+' Wolle');
    const lack=wool<CFG.coatWool;
    const b=d.coat?G.btn('Angezogen','pet:coat',kp,true):!d.dog?G.btn('Erst Hund kaufen','pet:coat',kp,true):lack?'<button type="button" class="poor" data-a="pet:coat">Kaufen</button>':G.btn('Kaufen','pet:coat',kp);
    h+=G.row(d.coat,coatIcon(),'Hundemantel','hält bei Kälte warm und bei Hitze kühl',G.price(kp)+'<span class="pr">+ '+CFG.coatWool+' Wolle</span>'+b);
    if(d.dog&&!d.coat&&w&&(w.cold||w.hot))h+=G.row(false,'','Achtung: Draußen ist es gerade sehr '+(w.cold?'kalt':'heiß')+'.','Ohne Mantel hält dein Hund das nur '+CFG.grace+' Sekunden aus. Im Haus ist er sicher.','');
    else if(!d.coat&&w)h+=G.row(false,'','Ohne Mantel kann dein Hund sterben, wenn es sehr kalt oder sehr heiß ist.','Er warnt dich vorher. Im Haus ist er sicher.','');
    h+=G.grp('Tiere auf der Karte');
    h+=G.row(false,sheepIcon(),'Schafe','Schlag ein Schaf mit dem Schwert, dann bekommst du '+CFG.woolMin+' bis '+CFG.woolMax+' Wolle. Die Wolle wächst nach.','<span class="pr">'+wool+' Wolle</span>');
    h+=G.row(false,cowIcon(),'Kühe','Eine besiegte Kuh gibt '+CFG.meatMin+' bis '+CFG.meatMax+' Fleisch. Nach dem Map-Reset ist sie wieder da.','<span class="pr">'+meat+' Fleisch</span>');
    return h;
  }
  G.shopTab({id:'pets',label:'Tiere',render:tab});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='pet')return false;
    const d=D(),t=a[1],i=+a[2]===1?1:0;
    if(t==='buy'){
      if(!d.dog&&G.pay(G.cp(CFG.dogPrice))){d.dog=true;d.col=i;d.coat=false;newDog();bark();G.toast('Du hast jetzt einen Hund! Er folgt dir überallhin.'+(G.shared.weather?' Tipp: Kauf ihm bald einen Hundemantel.':''));}
    }else if(t==='col'){
      if(d.dog&&d.col!==i){d.col=i;G.SND.buy();}
    }else if(t==='coat'){
      const miss=CFG.coatWool-G.matCount('wolle');
      if(!d.dog)G.toast('Erst brauchst du einen Hund.');
      else if(d.coat){}
      else if(miss>0){G.SND.no();G.toast('Dir fehl'+(miss===1?'t':'en')+' noch '+miss+' Wolle. Schlag ein Schaf mit dem Schwert, dann bekommst du welche.');}
      else if(G.pay(G.cp(CFG.coatPrice))){G.mat('wolle',-CFG.coatWool);d.coat=true;dog.happy=2;G.toast('Dein Hund trägt jetzt einen Mantel. Kälte und Hitze machen ihm nichts mehr aus.');}
    }
    return true;
  });

  /* =====================================================================
     Für Tests und andere Mods
     ===================================================================== */
  G.shared.pets={
    cfg:CFG,animals,
    get dog(){return D().dog?dog:null;},
    /* schenkt einen Hund. farbe: 'orange' oder 'grau' (auch 0 oder 1) */
    giveDog(farbe){const d=D();d.dog=true;d.col=(farbe===1||farbe==='grau')?1:0;newDog();return dog;},
    giveCoat(an){D().coat=an!==false;},
    respawn:spawnAnimals
  };
});
