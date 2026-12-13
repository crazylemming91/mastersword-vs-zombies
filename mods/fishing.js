/* Angeln: Angeln aus dem Shop, Fische und Schätze aus dem Wasser, Zombiefische, die hungrige Zombies anlocken,
   ein Aquarium im Haus, Fischsuppe und Kämpfen mit der Angel (schlagen und Zombies heranziehen).
   Hängt sich nur über Hooks ein, siehe MODS.md. */
MVZ.mod('fishing',function(G){
  'use strict';
  const noL=()=>!!(G.W&&G.W.noLager);   /* 5.12.: Aquarium nicht auf der Party-Insel (kein Lager) */
  const {HOOK,MOD,P,M}=G,hex=G.hex,clamp=G.clamp,rnd=G.rnd,hyp=Math.hypot;

  /* ================= Werte (Vorschläge) ================= */
  // dmg: Schaden im Kampf · cast: so weit fliegt der Schwimmer · pull: so weit reicht der Haken für Zombies · wait: Sekunden bis zum Biss
  const RODS=[
    {name:'Holzangel',price:300,col:'#a9783f',dmg:10,cast:7,pull:8,wait:[6,9]},
    {name:'Eisenangel',price:3000,col:'#d5dadd',dmg:40,cast:9,pull:10,wait:[5,7.5]},
    {name:'Goldangel',price:30000,col:'#f4c430',dmg:150,cast:10.5,pull:12,wait:[4,6]},
    {name:'Diamantangel',price:300000,col:'#6fe6ee',dmg:600,cast:12,pull:14,wait:[3,4.5]}];
  // Chancen in Prozent je Angel. Fehlt der Mod für Schriftrollen oder Steine, verteilt sich deren Anteil auf den Rest.
  const CHANCE=[
    {rotauge:44,barsch:20,hecht:5,goldfisch:.5,zombie:12,stiefel:12,beutel:5,kiste:.5,rolle:.5,stein:.5},
    {rotauge:36,barsch:23,hecht:9,goldfisch:1.5,zombie:11,stiefel:8,beutel:7,kiste:1.5,rolle:1.5,stein:1.5},
    {rotauge:28,barsch:24,hecht:13,goldfisch:3,zombie:10,stiefel:4,beutel:9,kiste:3,rolle:3,stein:3},
    {rotauge:18,barsch:23,hecht:17,goldfisch:6,zombie:9,stiefel:1,beutel:10,kiste:6,rolle:5,stein:5}];
  const KIND={
    rotauge:{name:'Rotauge',col:'#c3ccd4',cm:[12,30],fish:true,t:'häufig'},
    barsch:{name:'Barsch',col:'#9bb23c',cm:[15,45],fish:true,t:'oft dabei'},
    hecht:{name:'Hecht',col:'#5f7d3a',cm:[40,120],fish:true,t:'selten'},
    goldfisch:{name:'Goldfisch',col:'#f6a21e',cm:[8,25],fish:true,t:'sehr selten · für die Goldfischsuppe'},
    zombie:{name:'Zombiefisch',col:'#5fb03c',cm:[20,66],fish:true,t:'lockt Zombies an · gehört nicht in die Suppe'},
    stiefel:{name:'Alter Stiefel',col:'#6b4526'},
    beutel:{name:'Münzbeutel',col:'#c9a36a'},
    kiste:{name:'Schatzkiste',col:'#f4c430'},
    rolle:{name:'Schriftrolle',col:'#7bd3ff',need:'scrolls'},
    stein:{name:'Verstärkungsstein',col:'#ff7a3c',need:'forge'}};
  const ORDER=['rotauge','barsch','hecht','goldfisch','zombie','stiefel','beutel','kiste','rolle','stein'];
  const FISH=['rotauge','barsch','hecht','goldfisch','zombie'];
  const SOUP_FROM=['rotauge','barsch','hecht'];     // in dieser Reihenfolge wandern Fische in den Topf
  const SOUP_FISH=2;
  const BITE_T=2;            // so viele Sekunden hat man Zeit, wenn es beißt
  const MAX_DIST=14;         // wer weiter wegläuft, holt die Schnur ein
  const MIN_CAST=1.5;
  const MELEE=3.3,PULL_TO=2.5,PULL_T=.4,PULL_CD=2,PULL_DMG=.25,BIG=1.5;
  const TANK_MAX=20,TANK_SHOW=12;
  const TANK_NEEDS_HOUSE=true;   // Fische einsetzen und herausnehmen geht nur, wenn man im Haus steht (false: von überall)
  const ZMAX=44,LURE=[3,5],LURE_R=[8,14],HUNGRY=1.15;   // angelockte Zombies sind hungrig und 15 % schneller
  const BAG=[4,8],CHEST=[25,40];                        // Münzen: so viele Zombies der Welt ist der Fang wert
  const AQ={x0:10,z0:61.9,x1:12,z1:62.5,top:1.85};      // Aquarium an der Südwand des Hauses, rechts neben der Tür

  const api={rng:Math.random,force:null};

  /* ================= Daten ================= */
  let D=null;
  function data(){
    const S=G.S;
    if(!D||!S.mods||S.mods.fishing!==D){
      D=G.data('fishing',{rod:-1,have:{},tank:{},caught:{},rec:{},total:0,catches:0,big:null,boots:0,bags:0,chests:0,rolls:0,stones:0,soups:0,rodKills:0,lured:0,seen:false});
      for(const k of['have','tank','caught','rec'])if(!D[k]||typeof D[k]!=='object')D[k]={};
      for(const k of['have','tank','caught'])for(const id of FISH)D[k][id]=Math.max(0,Math.floor(+D[k][id]||0));
      if(typeof D.rod!=='number'||!RODS[D.rod])D.rod=-1;
    }
    return D;
  }
  const tankN=()=>{const t=data().tank;let n=0;for(const id of FISH)n+=t[id];return n;};
  const inHouse=()=>P.x>3.5&&P.x<12.5&&P.z>55.5&&P.z<63;
  const zKey=()=>{const k=['N','E','M'][Math.min(2,G.S.world||0)];return G.ZT[k]?k:'N';};

  /* ================= Fang-Tabelle ================= */
  function table(i){
    const c=CHANCE[i]||CHANCE[0],out=[];let sum=0;
    for(const id of ORDER){const k=KIND[id];if(k.need&&!G.shared[k.need])continue;out.push([id,c[id]]);sum+=c[id];}
    for(const e of out)e[1]=e[1]/sum*100;
    return out;
  }
  function roll(i){const t=table(i);let r=api.rng()*100;for(const e of t){r-=e[1];if(r<0)return e[0];}return t[0][0];}

  /* ================= Bilder ================= */
  const ROD_SPR=[".....bbw","....bb.w","...bb..w","..bb...w",".bb....w","hb.....r","h......W","........"];
  const SPRS={
    rotauge:["........","...ff...",".bbbbb.t","bebbbbtt","bbbbbbtt",".bwwbb.t","...f....","........"],
    barsch:["........","..ffff..",".bdbdb.t","bebdbdtt","bbdbdbtt",".wwwwb.t","...f....","........"],
    hecht:["........","........","......f.",".bbbbbb.","bebsbsbt","bwwwwwbt","......f.","........"],
    goldfisch:["........","..ff..t.",".bbbb.tt","bebbbttt","bbbbb.tt",".bwwb.tt","..f...t.","........"],
    zombie:["........","..dd....",".bbbb..b","bebwbwbb","bbbwbwbb",".bdbb..b","...d....","........"],
    suppe:["...s....","..s.s...","...s.s..","rrrrrrrr","ryyoyyyr",".ryyyor.","..rrrr..","........"],
    goldsuppe:["...s....","..s.s...","...s.s..","rrrrrrrr","ryyoyyyr",".ryyyor.","..rrrr..","........"]};
  const PALS={
    rotauge:{b:'#c3ccd4',e:'#e0453c',w:'#f2f5f7',t:'#d9482f',f:'#d9482f'},
    barsch:{b:'#9bb23c',d:'#4d5e1f',e:'#111111',w:'#e8e2b0',t:'#e8862e',f:'#e8862e'},
    hecht:{b:'#5f7d3a',s:'#b9c98a',e:'#f4c430',w:'#dfe6c8',t:'#7a8f3f',f:'#7a8f3f'},
    goldfisch:{b:'#f6a21e',e:'#111111',w:'#ffe08a',t:'#ff7a1a',f:'#ff7a1a'},
    zombie:{b:'#5fb03c',d:'#2f6e2a',e:'#ff2a2a',w:'#f3ecdc'},
    suppe:{s:'#e8eef2',r:'#e3e7ea',y:'#d9a441',o:'#c3ccd4'},
    goldsuppe:{s:'#e8eef2',r:'#e3e7ea',y:'#f4c430',o:'#ff7a1a'}};
  const rodIcon=i=>{try{const k=RODS[i]?i:0;return G.sprite('fishing-rod'+k,ROD_SPR,{b:RODS[k].col,h:'#5a3a1f',w:'#e8e8e8',r:'#e0453c',W:'#ffffff'});}catch(e){return '';}};
  const fishIcon=id=>{try{return G.sprite('fishing-'+id,SPRS[id],PALS[id]);}catch(e){return '';}};

  /* ================= Essen ================= */
  G.FOODS.suppe={name:'Fischsuppe',heal:200,extra:0,price:0,max:99,found:true,col:'#d9a441',icon:()=>fishIcon('suppe')};
  G.FOODS.goldsuppe={name:'Goldfischsuppe',heal:2000,extra:500,price:0,max:99,found:true,col:'#f4c430',icon:()=>fishIcon('goldsuppe')};

  /* ================= Töne und Meldungen ================= */
  const sndCast=()=>G.beep(640,.22,'triangle',.035,-400);
  const sndPlop=()=>{G.beep(260,.09,'sine',.06,-140);G.noise(.12,.1,1600);};
  const sndBite=()=>{G.beep(880,.07,'square',.05);setTimeout(()=>G.beep(1175,.12,'square',.05),90);G.noise(.14,.12,2000);};
  const sndCatch=()=>{G.beep(660,.08,'triangle',.05);setTimeout(()=>G.beep(880,.08,'triangle',.05),80);setTimeout(()=>G.beep(1320,.16,'triangle',.05),160);};
  const sndSplash=()=>{G.noise(.5,.5,1100);G.beep(120,.4,'sawtooth',.07,-50);setTimeout(()=>G.noise(.35,.35,700),150);};
  let sayT=-9;
  function say(t){if(G.time<sayT)return;sayT=G.time+2.5;G.toast(t);}
  const cmTxt=cm=>cm>=100?G.tr1(cm/100)+' m':cm+' cm';

  /* ================= Zustand ================= */
  let line=null;        // ausgeworfene Schnur: {x,z,st:'fly'|'wait'|'bite',t,dur,wait,ri,sx,sy,sz}
  let hook=null;        // Zombie am Haken: {z,t,dur,after}
  let jumps=[],rings=[];
  let frame=0,usedFrame=-9,needRelease=false,pullCd=0;
  let tipCam=null;

  /* Hinweis, wenn es beißt (am Handy antippbar) */
  G.css('#fishHint{position:absolute;left:50%;top:41%;transform:translateX(-50%);padding:5px 16px;font:700 18px var(--f-display);color:var(--gold);border-color:var(--gold);white-space:nowrap}'+
    'body.touch #fishHint{top:26%;font-size:13px;padding:7px 14px;pointer-events:auto}'+
    '.fch{display:flex;flex-wrap:wrap;gap:1px 10px;margin-top:4px;font-size:13px;color:var(--paper)}.fch span{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}.fch i{width:9px;height:9px;flex:none;border:1px solid #0b0f0c}'+
    'body.touch .fch{font-size:12px;gap:0 8px}');
  let hintEl=null,hintOn=false;
  function hint(on){
    if(on===hintOn)return;hintOn=on;
    try{
      if(!hintEl){hintEl=G.hud('<div id="fishHint" class="plate" hidden>Es beißt! Jetzt ziehen!</div>');
        hintEl.addEventListener('pointerdown',e=>{e.preventDefault();try{if(G.state==='play'&&line&&line.st==='bite')landCatch();}catch(err){console.error('Mod-Fehler',err);}});}
      hintEl.hidden=!on;
    }catch(e){}
  }

  /* ================= Wohin zielt der Spieler? ================= */
  const waterAt=(x,z)=>!(G.W&&G.W.lava)&&G.tileAt(x,z)==='W'&&G.tileAt(x+.25,z)==='W'&&G.tileAt(x-.25,z)==='W'&&G.tileAt(x,z+.25)==='W'&&G.tileAt(x,z-.25)==='W';
  /* Strahl vom Auge bis zur Wasserfläche. Ergebnis: {x,z,d,ray} zum Auswerfen, {far:true}, {wall:true} oder null.
     ray ist die echte Entfernung, in der der Blick das Wasser trifft (sonst unendlich). */
  function aimWater(range){
    const sp=Math.sin(P.pitch),cp=Math.cos(P.pitch),hx=Math.sin(P.yaw),hz=-Math.cos(P.yaw),ey=P.y+1.7;
    const ok=s=>waterAt(P.x+hx*s,P.z+hz*s);
    let s=-1,ray=Infinity;
    if(sp<-.03){
      const s0=ey*cp/-sp,sw=(ey+.3)*cp/-sp;                  // dort trifft der Blick den Boden und die Wasserfläche
      if(G.tileAt(P.x+hx*s0,P.z+hz*s0)==='W'){
        ray=sw;
        if(sw<=range){for(let q=Math.max(sw,MIN_CAST);q<=Math.min(range,sw+1.26);q+=.25)if(ok(q)){s=q;break;}}
        if(s<0)for(let q=Math.min(range,sw);q>=MIN_CAST;q-=.25)if(ok(q)){s=q;break;}
        if(s<0)return sw>range?{far:true,ray}:null;
      }else{
        for(let q=s0;q<=Math.min(range,s0+1.5);q+=.25)if(q>=MIN_CAST&&ok(q)){s=q;break;}     // knapp vor das Ufer gezielt
        if(s<0)for(let q=Math.min(range,s0);q>=MIN_CAST;q-=.25)if(ok(q)){s=q;break;}       // über das Wasser hinweg gezielt
        if(s<0)return null;
      }
    }else{
      for(let q=range;q>=MIN_CAST;q-=.25)if(ok(q)){s=q;break;}                             // Blick geradeaus: so weit es geht
      if(s<0)return null;
    }
    const x=P.x+hx*s,z=P.z+hz*s;
    if(G.losBlocked(P.x,P.z,x,z))return ray<Infinity?{wall:true,ray}:null;      // Meldung nur, wenn der Blick wirklich aufs Wasser geht
    return{x,z,d:s,ray};
  }
  /* Zombie, auf den der Spieler zielt (großzügig, damit es auch am Handy klappt) */
  function aimZombie(range){
    const cp=Math.cos(P.pitch),dx=Math.sin(P.yaw)*cp,dy=Math.sin(P.pitch),dz=-Math.cos(P.yaw)*cp,ey=P.y+1.7;
    let best=null,bs=1e9;
    for(const z of G.zombies){
      if(z.dying>0||z.dead)continue;
      const s=(z.t.size||1)*(z.grow||1),vx=z.x-P.x,vz=z.z-P.z,hd=hyp(vx,vz);
      if(hd>range||hd<=MELEE)continue;
      const vy=z.y+1.1*s-ey,t=vx*dx+vy*dy+vz*dz;if(t<=0)continue;
      const off=hyp(vx-dx*t,vz-dz*t),offY=Math.abs(vy-dy*t);
      if(off>.95*Math.max(1,s)+.03*t||offY>1.2*s+.35)continue;
      if(G.losBlocked(P.x,P.z,z.x,z.z))continue;
      const sc=off+hd*.02;if(sc<bs){bs=sc;best={z,d:hd};}
    }
    return best;
  }

  /* ================= Kämpfen ================= */
  const rodDamage=rod=>(G.strength()+rod.dmg)*(P.buff>0?2.5:1)*MOD.pDmg;
  function hit(z,dmg){z.rodHit=true;try{G.hurtZombie(z,dmg,true,false);}finally{z.rodHit=false;}}
  HOOK.kill.push((z,reward)=>{if(reward&&z.rodHit)data().rodKills++;});
  function runAttack(dmg){for(const f of HOOK.attack){try{f(dmg);}catch(e){console.error('Mod-Fehler',e);}}}
  /* Schlag wie mit dem Schwert: 3,3 Blöcke weit, Kegel vor dem Spieler, bis zu drei Zombies */
  function strike(rod){
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw),c=[];
    for(const z of G.zombies){
      if(z.dying>0||z.dead)continue;
      const dx=z.x-P.x,dz=z.z-P.z,d=hyp(dx,dz);
      if(d>MELEE||Math.abs(z.y-P.y)>2.5)continue;
      if(d>.7&&(dx*fx+dz*fz)/d<.55)continue;
      if(G.losBlocked(P.x,P.z,z.x,z.z))continue;
      c.push([d,z]);
    }
    if(!c.length)return false;
    if(!G.useStam(3))return true;
    c.sort((a,b)=>a[0]-b[0]);
    const dmg=rodDamage(rod);
    P.atkCd=.42/MOD.atkSpeed;P.swing=.0001;G.SND.swing();needRelease=true;
    runAttack(dmg);
    for(const e of c.slice(0,3)){const z=e[1],l=e[0]||1;z.kx+=(z.x-P.x)/l*8;z.kz+=(z.z-P.z)/l*8;hit(z,dmg);}
    G.SND.hit();
    return true;
  }
  function swingAir(rod){
    if(!G.useStam(3))return;
    P.atkCd=.42/MOD.atkSpeed;P.swing=.0001;G.SND.swing();needRelease=true;
    runAttack(rodDamage(rod));
  }
  function startPull(z,rod){
    if(!G.useStam(4))return;
    P.atkCd=.45;P.swing=.0001;pullCd=PULL_CD;needRelease=true;
    G.beep(720,.16,'triangle',.04,-430);
    G.floatText(z.x,z.y+2.7*(z.t.size||1),z.z,'Am Haken!','hs');
    hit(z,Math.max(1,rodDamage(rod)*PULL_DMG));
    if(z.dying>0||z.dead)return;
    hook={z,t:0,dur:PULL_T,after:.15};
  }
  function updatePull(dt){
    const z=hook.z;
    if(hook.done){hook.after-=dt;if(hook.after<=0)hook=null;return;}
    if(z.dead||z.dying>0||G.zombies.indexOf(z)<0){hook=null;return;}
    hook.t+=dt;
    const dx=z.x-P.x,dz=z.z-P.z,d=hyp(dx,dz)||1;
    if(d>PULL_TO+.02){
      const left=Math.max(dt,hook.dur-hook.t+dt);
      let go=Math.min(d-PULL_TO,(d-PULL_TO)*dt/left);
      const ux=-dx/d,uz=-dz/d;
      while(go>1e-4){const st=Math.min(.25,go);z.x+=ux*st;z.z+=uz*st;G.collide(z,.4,true);go-=st;}   // kleine Schritte, damit er nicht durch Zaun oder Mauer rutscht
      z.kx=0;z.kz=0;z.yaw=Math.atan2(-dx,-dz);z.walk+=dt*14;
    }
    if(hyp(z.x-P.x,z.z-P.z)<=PULL_TO+.05||hook.t>=hook.dur){
      hook.done=true;z.kx=0;z.kz=0;z.atkCd=Math.max(z.atkCd||0,.7);
      G.puff(z.x,z.y+.2,z.z,[.8,.75,.6],5);G.beep(180,.08,'square',.04,-60);
    }
  }

  /* ================= Auswerfen, Beißen, Einholen ================= */
  function startCast(t,rod){
    const tip=tipWorld();
    line={x:t.x,z:t.z,st:'fly',t:0,dur:.3+t.d*.035,wait:rnd(rod.wait[0],rod.wait[1]),ri:data().rod,sx:tip[0],sy:tip[1],sz:tip[2],ph:Math.random()*6};
    P.atkCd=.4;P.swing=.0001;needRelease=true;sndCast();
  }
  function bite(){
    line.st='bite';line.t=0;sndBite();
    G.puff(line.x,-.2,line.z,[.85,.93,1],5);ripple(line.x,line.z,0);
    G.floatText(line.x,.4,line.z,'Es beißt!','hs');
  }
  function ripple(x,z,t){rings.push({x,z,t});if(rings.length>12)rings.shift();}
  function stopLine(text){line=null;hint(false);if(text)G.toast(text);}
  function landCatch(){
    const L=line;line=null;hint(false);
    P.atkCd=.5;P.swing=.0001;needRelease=true;
    const id=api.force&&KIND[api.force]?api.force:roll(L.ri);api.force=null;
    award(id,L.x,L.z);
  }
  function coins(range){
    const t=G.ZT[zKey()],n=Math.max(1,Math.round((t?t.coins:5)*rnd(range[0],range[1])*(G.mgCoinMul?G.mgCoinMul():G.coinMul())));
    G.addCoins(n);return n;
  }
  /* Der Fang kommt beim Spieler an */
  function award(id,x,z){
    const d=data(),k=KIND[id];if(!k)return null;
    d.catches++;
    jumps.push({id,x,z,t:0,dur:id==='zombie'?.95:.75});if(jumps.length>6)jumps.shift();
    G.puff(x,-.15,z,[.85,.93,1],id==='zombie'?6:8);ripple(x,z,0);
    const res={id};
    if(k.fish){
      const cm=Math.round(k.cm[0]+(k.cm[1]-k.cm[0])*Math.pow(Math.random(),1.5));
      d.have[id]++;d.caught[id]++;d.total++;res.cm=cm;
      const best=!d.big||cm>d.big.cm;
      if(cm>(d.rec[id]||0))d.rec[id]=cm;
      if(best)d.big={id,cm};
      G.floatText(x,1.5,z,'+1 '+k.name+' · '+cmTxt(cm),'gain');
      if(id==='zombie'){res.lured=zombieFish(x,z).length;return res;}
      sndCatch();
      if(id==='goldfisch')G.toast('Ein Goldfisch! Der ist sehr selten. Daraus wird die beste Suppe.');
      else if(!d.seen){d.seen=true;G.toast('Fisch gefangen! Im Inventar unter „Fische“ kannst du ihn kochen oder ins Aquarium setzen.');}
      else if(best&&d.total>3)G.toast('Neuer Rekord: '+k.name+' mit '+cmTxt(cm)+'!');
      return res;
    }
    if(id==='stiefel'){d.boots++;G.floatText(x,1,z,'Alter Stiefel','dmg');G.toast('Ein alter Stiefel. Der ist nichts wert.');G.beep(200,.18,'triangle',.05,-90);}
    else if(id==='beutel'){const n=coins(BAG);d.bags++;res.coins=n;G.floatText(x,1,z,'Münzbeutel! +'+G.fmt(n)+' Münzen','gain');G.SND.coin();setTimeout(()=>G.SND.coin(),90);}
    else if(id==='kiste'){const n=coins(CHEST);d.chests++;res.coins=n;G.floatText(x,1,z,'+'+G.fmt(n)+' Münzen','gain');G.banner('Schatzkiste!');G.toast('Du hast eine Schatzkiste geangelt: +'+G.fmt(n)+' Münzen.');G.SND.quest();}
    else if(id==='rolle'){
      const sc=G.shared.scrolls;
      if(sc&&sc.add){const ks=sc.KINDS||[{id:'xp',name:'XP-Schriftrolle'}],kk=ks[Math.floor(Math.random()*ks.length)];sc.add(kk.id,1,1);d.rolls++;res.kind=kk.id;
        G.floatText(x,1,z,'+1 '+kk.name,'gain');G.toast(kk.name+' geangelt! Du findest sie im Inventar unter „Schriftrollen“.');G.SND.quest();}
    }
    else if(id==='stein'){
      if(G.shared.forge){const w=Math.random()<.5,nm=w?'Waffenstein':'Rüstungsstein';G.mat(w?'wstein':'rstein',1);d.stones++;res.kind=w?'wstein':'rstein';
        G.floatText(x,1,z,'+1 '+nm,'gain');G.toast(nm+' geangelt! Im Inventar unter „Verstärken“ machst du damit etwas stärker.');G.SND.quest();}
    }
    return res;
  }
  /* Zombiefisch: lautes Platschen, hungrige Zombies kommen */
  function zombieFish(x,z){
    sndSplash();
    G.puff(x,-.1,z,[.82,.92,1],22);G.puff(x,.1,z,[.37,.69,.24],8);
    ripple(x,z,-.15);ripple(x,z,-.3);
    G.toast('Ein Zombiefisch! Sein Platschen lockt hungrige Zombies an.');
    return lure(LURE[0]+Math.floor(api.rng()*(LURE[1]-LURE[0]+1)));
  }
  function spotOk(sx,sz){
    if(sx<1||sz<1||sx>G.WX-1||sz>G.WZ-1||G.tileAt(sx,sz)!=='G'||G.inLager(sx,sz))return false;
    const pr={x:sx,z:sz,y:0};G.collide(pr,.45,true);return hyp(pr.x-sx,pr.z-sz)<.05;
  }
  function lureSpot(){
    for(let k=0;k<30;k++){const a=Math.random()*6.283,r=rnd(LURE_R[0],LURE_R[1]),sx=P.x+Math.cos(a)*r,sz=P.z+Math.sin(a)*r;if(spotOk(sx,sz))return[sx,sz];}
    for(let r=LURE_R[0]+.5;r<=60;r+=r<LURE_R[1]?1.5:2){       // kein Glück beim Würfeln: Ring für Ring nach dem nächsten Gras suchen
      const a0=Math.random()*6.283,n=Math.max(16,Math.round(r*2.5)),ok=[];
      for(let i=0;i<n;i++){const a=a0+i/n*6.283,sx=P.x+Math.cos(a)*r,sz=P.z+Math.sin(a)*r;if(spotOk(sx,sz))ok.push([sx,sz]);}
      if(ok.length)return ok[Math.floor(Math.random()*ok.length)];
    }
    return null;
  }
  function lure(n){
    const out=[],key=zKey();
    n=Math.min(n,ZMAX-G.zombies.length);
    for(let i=0;i<n;i++){
      const spot=lureSpot();if(!spot)break;
      const zo=G.spawnFree(key,spot[0],spot[1],1,{aggro:true,lured:true});
      zo.speed*=HUNGRY;zo.yaw=Math.atan2(P.x-zo.x,P.z-zo.z);
      G.puff(zo.x,.7,zo.z,[.3,.62,.22],8);
      out.push(zo);
    }
    data().lured+=out.length;
    return out;
  }

  /* ================= Die Angel als Werkzeug ================= */
  function use(){
    usedFrame=frame;
    const d=data(),rod=RODS[d.rod];if(!rod)return;
    if(line){
      if(needRelease||line.st==='fly')return;
      if(line.st==='bite'){landCatch();return;}
      line=null;hint(false);                                // zu früh gezogen
      if(strike(rod))return;                                // ein Zombie ist schon da: gleich zuschlagen
      P.atkCd=.5;P.swing=.0001;needRelease=true;G.beep(300,.12,'triangle',.03,-120);
      G.toast('Zu früh gezogen! Warte, bis der Schwimmer untertaucht.');
      return;
    }
    if(strike(rod))return;
    if(needRelease)return;                                  // Auswerfen und Haken brauchen einen neuen Klick
    const tz=aimZombie(rod.pull),tw=aimWater(rod.cast);
    if(tz&&!(tw&&tw.ray<tz.d)){
      if((tz.z.t.size||1)>BIG){say('Der ist zu groß und zu schwer für deine Angel.');swingAir(rod);return;}
      if(pullCd>0){P.atkCd=.3;P.swing=.0001;needRelease=true;G.SND.swing();return;}
      startPull(tz.z,rod);return;
    }
    if(tw&&tw.x!==undefined){
      if(P.inWater){say('Im Wasser kannst du nicht angeln. Geh ans Ufer.');swingAir(rod);return;}
      startCast(tw,rod);return;
    }
    if(tw&&tw.far)say('Das Wasser ist zu weit weg. Geh näher ran.');
    else if(tw&&tw.wall)say('Da ist eine Mauer im Weg.');
    swingAir(rod);
  }
  function drawRodHand(mesh,m,a){
    const d=data(),rod=RODS[d.rod]||RODS[0],c=hex(rod.col),c2=G.tint(c,[1,1,1],.35),wt=[.93,.93,.9];
    let r=m;
    if(line)r=M.mul(m,M.rx(-.2+(line.st==='bite'?Math.sin(G.time*38)*.035:0)));     // ausgeworfen: Angel nach vorn, beim Biss zittert sie
    mesh.box(r,-.03,-.07,-.03,.03,.22,.03,hex('#3a2a1c'));                           // Griff
    mesh.box(r,-.034,.16,-.034,.034,.2,.034,hex('#c9a36a'));
    mesh.box(r,.03,.06,-.03,.075,.14,.03,hex('#8d9296'));mesh.box(r,.075,.085,-.012,.1,.115,.012,[.15,.15,.16]);   // Rolle mit Kurbel
    mesh.box(r,-.02,.22,-.02,.02,.62,.02,c);mesh.box(r,-.015,.62,-.015,.015,.98,.015,c);mesh.box(r,-.01,.98,-.01,.01,1.3,.01,c2);
    for(const y of[.6,.96,1.27])mesh.box(r,-.006,y,-.035,.006,y+.03,-.012,[.2,.2,.22]);   // Ringe
    mesh.box(r,-.003,.14,-.028,.003,1.3,-.022,wt);                                      // Schnur am Stock
    const tx=r[4]*1.3+r[12],ty=r[5]*1.3+r[13],tz=r[6]*1.3+r[14];
    tipCam=[tx,ty,tz];
    if(!line&&!hook){                                                                   // Schwimmer baumelt an der Spitze
      const s=Math.sin(G.time*2.3)*.012-a*.05;
      mesh.box(null,tx-.003,ty-.22,tz-.003,tx+.003,ty,tz+.003,wt);
      mesh.box(null,tx-.022+s,ty-.3,tz-.022,tx+.022+s,ty-.26,tz+.022,[.97,.97,.95]);
      mesh.box(null,tx-.022+s,ty-.26,tz-.022,tx+.022+s,ty-.22,tz+.022,[.9,.2,.16]);
    }
  }
  G.toolDef('rod',{name:'Angel',icon(){return rodIcon(data().rod);},
    use(){use();},hand(mesh,m,a){drawRodHand(mesh,m,a);},own(){return data().rod>=0;},
    dmg(){return rodDamage(RODS[data().rod]||RODS[0]);}});     // dmg() nutzt der Kern noch nicht, siehe Bericht

  /* ================= Ablauf ================= */
  HOOK.update.push(dt=>{
    frame++;
    if(needRelease&&P.atkCd<=0&&usedFrame<frame-1)needRelease=false;
    if(pullCd>0)pullCd=Math.max(0,pullCd-dt);
    if(line){
      const rod=RODS[line.ri]||RODS[0];
      if(G.sel!=='rod')stopLine('');
      else if(hyp(P.x-line.x,P.z-line.z)>MAX_DIST)stopLine('Du bist zu weit weg. Die Schnur ist eingeholt.');
      else{
        line.t+=dt;
        if(line.st==='fly'){if(line.t>=line.dur){line.st='wait';line.t=0;sndPlop();G.puff(line.x,-.2,line.z,[.85,.93,1],6);ripple(line.x,line.z,0);}}
        else if(line.st==='wait'){if(line.t>=line.wait)bite();}
        else if(line.t>=BITE_T){line.st='wait';line.t=0;line.wait=rnd(rod.wait[0],rod.wait[1]);G.toast('Zu spät! Der Fisch ist weg. Warte auf den nächsten.');G.beep(220,.15,'triangle',.04,-80);}
      }
    }
    hint(!!line&&line.st==='bite');
    if(hook)updatePull(dt);
    if(jumps.length){for(const j of jumps)j.t+=dt;if(jumps.some(j=>j.t>=j.dur))jumps=jumps.filter(j=>j.t<j.dur);}
    if(rings.length){for(const r of rings)r.t+=dt;if(rings.some(r=>r.t>=.9))rings=rings.filter(r=>r.t<.9);}
  });
  function clearAll(){line=null;hook=null;jumps=[];rings=[];needRelease=false;hint(false);}
  HOOK.death.push(clearAll);
  HOOK.world.push(clearAll);
  HOOK.reset.push(()=>{hook=null;});
  HOOK.start.push(()=>{data();clearAll();pullCd=0;});
  HOOK.hud.push(st=>{
    if(line)st.push(line.st==='bite'?'Es beißt! Jetzt ziehen!':'Angel ausgeworfen');
    else if(pullCd>0&&G.sel==='rod')st.push('Haken wieder bereit in '+Math.ceil(pullCd)+' s');
  });

  /* ================= Zeichnen ================= */
  const tp=(m,x,y,z)=>[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];
  const TH=Math.tan(1.22/2)/Math.tan(1.05/2);          // Hand und Welt werden mit verschiedenem Blickwinkel gezeichnet
  const ROD3=1.45;
  function rodMat3(){                                   // Angel in der Hand der Figur (Ansicht von außen)
    const sw=P.swing>0?Math.sin(P.swing*Math.PI):0,base=M.mul(M.tr(P.x,P.y,P.z),M.ry(Math.PI-P.yaw));
    const arm=M.mul(base,M.mul(M.tr(-.41,1.42,0),M.rx(-.25-sw*1.5)));
    return[arm,M.mul(arm,M.mul(M.tr(0,-.62,.06),M.rx(-.8)))];
  }
  function tipWorld(){
    if(G.camMode)return tp(rodMat3()[1],0,0,ROD3);
    const t=tipCam||[.55,.4,-1.9],Dd=.7,k=Dd*TH/-t[2],X=t[0]*k,Y=t[1]*k;
    const sy=Math.sin(P.yaw),cy=Math.cos(P.yaw),sp=Math.sin(P.pitch),cp=Math.cos(P.pitch);
    const ey=P.y+1.7+(P.moving&&P.ground?Math.sin(P.walkT*1.9)*.035:0);
    return[P.x+cy*X-sy*sp*Y+sy*cp*Dd,ey+cp*Y+sp*Dd,P.z+sy*X+cy*sp*Y-cy*cp*Dd];
  }
  function seg(mesh,a,b,th,col){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=hyp(dx,dz),len=hyp(l,dy);if(len<1e-4)return;
    const m=M.mul(M.tr(a[0],a[1],a[2]),M.mul(M.ry(Math.atan2(dx,dz)),M.rx(-Math.atan2(dy,l))));
    mesh.box(m,-th,-th,0,th,th,len,col);
  }
  /* Schnur von der Angelspitze zu einem Punkt, mit etwas Durchhang */
  function cord(mesh,a,b,sag){
    const n=7,col=[.95,.95,.92],first=!G.camMode,ex=P.x,ey=P.y+1.7,ez=P.z;let p=a;
    for(let i=1;i<=n;i++){
      const k=Math.pow(i/n,1.8),q=[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k-sag*4*k*(1-k),a[2]+(b[2]-a[2])*k];
      const dist=hyp((p[0]+q[0])/2-ex,(p[1]+q[1])/2-ey,(p[2]+q[2])/2-ez);
      seg(mesh,p,q,first?clamp(dist*.0017,.0012,.014):.011,col);p=q;
    }
  }
  const LOOK={
    rotauge:{L:.36,H:.17,W:.09,body:[.76,.8,.84],belly:[.95,.96,.97],fin:[.85,.28,.18],eye:[.9,.15,.1],tail:.2,tl:.1,dor:.05},
    barsch:{L:.4,H:.2,W:.1,body:[.6,.7,.24],belly:[.91,.89,.69],fin:[.91,.52,.18],eye:[.06,.06,.06],tail:.2,tl:.1,dor:.09,stripe:[.28,.35,.12]},
    hecht:{L:.62,H:.13,W:.09,body:[.37,.49,.23],belly:[.87,.9,.78],fin:[.5,.58,.26],eye:[.96,.77,.19],tail:.17,tl:.11,dor:.04,spot:[.74,.8,.52],snout:.14},
    goldfisch:{L:.28,H:.2,W:.12,body:[.98,.62,.1],belly:[1,.86,.5],fin:[1,.42,.08],eye:[.06,.06,.06],tail:.3,tl:.17,dor:.07},
    zombie:{L:.42,H:.2,W:.11,body:[.37,.66,.24],belly:[.24,.42,.17],fin:[.2,.4,.16],eye:[1,.08,.08],tail:.22,tl:.11,dor:.06,bones:true,es:.06}};
  /* Im Aquarium schaut man auf die Schattenseite der Fische: dort etwas hellere Farben nehmen */
  const LOOK_TANK={};
  for(const id in LOOK){const o=Object.assign({},LOOK[id]);for(const k of['body','belly','fin','eye','stripe','spot'])if(o[k])o[k]=o[k].map(v=>v*1.38);LOOK_TANK[id]=o;}
  /* Fisch oder anderer Fang. Im eigenen Raum schaut der Fisch nach +z. */
  function drawThing(mesh,m,id,s,wig,look){
    const B=(x0,y0,z0,x1,y1,z1,c)=>mesh.box(m,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c);
    const L=(look||LOOK)[id];
    if(L){
      const hl=L.L/2,hh=L.H/2,hw=L.W/2,w=wig||0,es=L.es||.045,ez=hl-.05;
      B(-hw,-hh,-hl,hw,hh,hl-.05,L.body);
      B(-hw*.8,-hh*.75,hl-.05,hw*.8,hh*.75,hl+(L.snout||.03),L.body);
      B(-hw*.85,-hh-.012,-hl*.7,hw*.85,-hh+.03,hl*.8,L.belly);
      B(-.012+w*.5,-hh*.55,-hl-.05,.012+w*.5,hh*.55,-hl,L.fin);
      B(-.012+w,-L.tail/2,-hl-.04-L.tl,.012+w,L.tail/2,-hl-.04,L.fin);
      B(-.012,hh,-hl*.4,.012,hh+L.dor,hl*.35,L.fin);
      B(-hw-.03,-hh*.5,hl*.1,-hw,-hh*.5+.025,hl*.1+.08,L.fin);B(hw,-hh*.5,hl*.1,hw+.03,-hh*.5+.025,hl*.1+.08,L.fin);
      B(-hw-.008,hh*.1,ez-es,-hw+.004,hh*.1+es,ez,L.eye);B(hw-.004,hh*.1,ez-es,hw+.008,hh*.1+es,ez,L.eye);
      if(L.stripe)for(const q of[-.6,-.15,.3])B(-hw-.004,-hh*.6,hl*q,hw+.004,hh+.003,hl*q+.04,L.stripe);
      if(L.spot)for(const q of[-.7,-.3,.1])B(-hw-.004,-hh*.2,hl*q,hw+.004,hh*.35,hl*q+.05,L.spot);
      if(L.bones){for(const q of[-.55,-.2,.15])B(-hw-.005,-hh*.6,hl*q,hw+.005,hh*.55,hl*q+.025,[.93,.9,.82]);B(-hw-.004,hh*.25,-hl*.85,hw+.004,hh*1.01,-hl*.6,[.2,.36,.14]);}
      return;
    }
    if(id==='stiefel'){const b=[.42,.27,.15],d=[.25,.16,.09];
      B(-.07,-.02,-.08,.07,.3,.08,b);B(-.07,-.16,-.08,.07,-.02,.22,b);B(-.075,-.2,-.09,.075,-.16,.23,d);B(-.075,.26,-.085,.075,.31,.085,d);B(-.03,-.1,.22,.03,-.05,.235,[.8,.75,.6]);}
    else if(id==='beutel'){const b=[.79,.64,.42];
      B(-.13,-.14,-.11,.13,.1,.11,b);B(-.07,.1,-.06,.07,.17,.06,[.5,.36,.2]);B(-.1,.17,-.09,.1,.22,.09,b);B(-.06,-.06,.11,.06,.04,.125,[.96,.77,.19]);}
    else if(id==='kiste'){const b=[.5,.32,.16],g=[.96,.77,.19];
      B(-.2,-.13,-.13,.2,.08,.13,b);B(-.2,.08,-.13,.2,.16,.13,[.6,.4,.2]);B(-.205,.04,-.135,.205,.09,.135,g);B(-.04,-.02,.13,.04,.08,.145,g);B(-.205,-.13,-.135,-.15,.16,.135,g);B(.15,-.13,-.135,.205,.16,.135,g);}
    else if(id==='rolle'){B(-.2,-.07,-.07,.2,.07,.07,[.95,.9,.74]);B(-.23,-.085,-.085,-.18,.085,.085,[.72,.55,.3]);B(.18,-.085,-.085,.23,.085,.085,[.72,.55,.3]);B(-.04,-.08,-.08,.04,.08,.08,[.48,.83,1]);}
    else{B(-.12,-.12,-.12,.12,.12,.12,[1,.48,.24]);B(-.07,-.07,-.135,.07,.07,.135,[1,1,1]);}
  }
  /* Fische im Aquarium: höchstens 12, jede Sorte kommt dran */
  let tankSig='',tankList=[];
  function tankFish(){
    const t=data().tank,sig=t.rotauge+','+t.barsch+','+t.hecht+','+t.goldfisch+','+t.zombie;
    if(sig===tankSig)return tankList;
    tankSig=sig;tankList=[];
    const left=FISH.map(id=>t[id]);
    for(let go=true;go&&tankList.length<TANK_SHOW;){go=false;for(let i=0;i<FISH.length&&tankList.length<TANK_SHOW;i++)if(left[i]>0){left[i]--;tankList.push(FISH[i]);go=true;}}
    return tankList;
  }
  HOOK.render.push((dyn,dynT)=>{
    const d=data(),t=G.time;
    /* Angel in der Hand der Figur, wenn man sich von außen sieht */
    if(G.camMode&&G.sel==='rod'&&d.rod>=0){
      const mm=rodMat3(),c=hex(RODS[d.rod].col);
      dyn.box(mm[0],-.085,-.81,-.085,.085,-.655,.085,hex('#3a2a1c'));
      dyn.box(mm[1],-.03,-.03,-.16,.03,.03,.16,hex('#3a2a1c'));dyn.box(mm[1],.03,-.04,-.02,.08,.04,.08,hex('#8d9296'));
      dyn.box(mm[1],-.026,-.026,.16,.026,.026,ROD3*.6,c);dyn.box(mm[1],-.018,-.018,ROD3*.6,.018,.018,ROD3,c);
      if(!line&&!hook){const e=tp(mm[1],0,0,ROD3);dyn.box(null,e[0]-.008,e[1]-.4,e[2]-.008,e[0]+.008,e[1],e[2]+.008,[.95,.95,.92]);dyn.box(null,e[0]-.05,e[1]-.5,e[2]-.05,e[0]+.05,e[1]-.45,e[2]+.05,[.97,.97,.95]);dyn.box(null,e[0]-.05,e[1]-.45,e[2]-.05,e[0]+.05,e[1]-.4,e[2]+.05,[.9,.2,.16]);}
    }
    /* Schnur und Schwimmer */
    if(line){
      const tip=tipWorld();let bx=line.x,by=-.3,bz=line.z,sag=.25+hyp(line.x-P.x,line.z-P.z)*.03;
      if(line.st==='fly'){const k=clamp(line.t/line.dur,0,1);bx=line.sx+(line.x-line.sx)*k;bz=line.sz+(line.z-line.sz)*k;by=line.sy+(-.3-line.sy)*k+2.2*Math.sin(k*Math.PI)*Math.min(1,line.dur);sag=.05;}
      else if(line.st==='bite'){by=-.52+Math.sin(t*31)*.03;bx+=Math.sin(t*23)*.03;sag=.03;
        const r=.3+(.5*(line.t*2.2%1)),al=.55*(1-(line.t*2.2%1));ring(dynT,line.x,line.z,r,al);}
      else{by=-.3+Math.sin(t*2.4+line.ph)*.025;
        const near=line.wait-line.t;                                                     // kurz vor dem Biss kreist ein Schatten unter dem Schwimmer
        if(near<1.6){const a=t*3.2+line.ph,r=.25+near*.45;dyn.box(M.mul(M.tr(line.x+Math.cos(a)*r,-.62,line.z+Math.sin(a)*r),M.ry(-a)),-.05,-.03,-.17,.05,.03,.17,[.08,.16,.26]);}}
      dyn.box(null,bx-.09,by-.1,bz-.09,bx+.09,by+.1,bz+.09,[.97,.97,.95]);
      dyn.box(null,bx-.09,by+.1,bz-.09,bx+.09,by+.26,bz+.09,[.9,.2,.16]);
      dyn.box(null,bx-.02,by+.26,bz-.02,bx+.02,by+.38,bz+.02,[.15,.15,.16]);
      cord(dyn,tip,[bx,by+.38,bz],sag);
    }
    if(hook){const z=hook.z,s=(z.t.size||1)*(z.grow||1);cord(dyn,tipWorld(),[z.x,z.y+1.25*s,z.z],.04);}
    for(const r of rings)if(r.t>0)ring(dynT,r.x,r.z,.2+r.t*1.3,.6*(1-r.t/.9));
    /* Der Fang springt aus dem Wasser zum Spieler */
    for(const j of jumps){
      const k=clamp(j.t/j.dur,0,1),dd=hyp(j.x-P.x,j.z-P.z)||1,near=Math.min(1.6,dd*.6),ex=P.x+(j.x-P.x)/dd*near,ez=P.z+(j.z-P.z)/dd*near,kk=k*k*(3-2*k);
      const x=j.x+(ex-j.x)*kk,z=j.z+(ez-j.z)*kk,y=-.3+(P.y+.95)*k+1.05*Math.sin(k*Math.PI);
      const big=j.id==='zombie'?1.6:1.25,wig=Math.sin(t*34)*.05;
      drawThing(dyn,M.mul(M.tr(x,y,z),M.mul(M.ry(Math.atan2(ex-j.x,ez-j.z)+1.1+Math.sin(t*20)*.4),M.rx(-1+k*1.8))),j.id,big,wig);
    }
    /* Aquarium */
    const ax=P.x-11,az=P.z-62.2;
    if(ax*ax+az*az<26*26&&!noL()){
      const list=tankFish(),w=AQ.x1-AQ.x0;
      for(let i=0;i<list.length;i++){
        const id=list[i],L=LOOK[id],s=.5,half=(L.L/2+L.tl+.06)*s;
        const a=t*(.45+.3*G.hash(i,7))+i*1.9,amp=w/2-.1-half,turn=clamp(Math.cos(a)*5,-1,1),zc=(AQ.z0+AQ.z1)/2;
        const x=AQ.x0+w/2+Math.sin(a)*amp,y=1.02+.56*G.hash(i,3)+Math.sin(t*.9+i)*.03;
        const z=zc+(AQ.z0+.13+.34*G.hash(i,11)-zc)*Math.abs(turn);                      // beim Wenden in die Mitte, sonst ragt ein langer Fisch durchs Glas
        drawThing(dyn,M.mul(M.tr(x,y,z),M.ry(Math.PI-Math.PI/2*turn)),id,s,Math.sin(t*7+i*2)*.03,LOOK_TANK);
      }
      if(list.length&&ax*ax+az*az<8*8){const k=(t*.5)%1;dyn.box(null,10.32,.95+k*.7,62.3,10.35,.98+k*.7,62.33,[.85,.95,1]);dyn.box(null,10.36,.95+((k+.45)%1)*.7,62.24,10.38,.97+((k+.45)%1)*.7,62.26,[.85,.95,1]);}
    }
  });
  function ring(mesh,x,z,r,al){
    if(al<=.02)return;const y=-.285,w=.05,c=[.95,.98,1];
    mesh.box(null,x-r,y,z-r,x+r,y+.012,z-r+w,c,al);mesh.box(null,x-r,y,z+r-w,x+r,y+.012,z+r,c,al);
    mesh.box(null,x-r,y,z-r+w,x-r+w,y+.012,z+r-w,c,al);mesh.box(null,x+r-w,y,z-r+w,x+r,y+.012,z+r-w,c,al);
  }

  /* ================= Aquarium: Gestell, Glas, Kollision, Benutzen ================= */
  HOOK.stat.push((m,w)=>{if(noL())return;
    const B=(x0,y0,z0,x1,y1,z1,c)=>m.box(null,x0,y0,z0,x1,y1,z1,c);
    const x0=AQ.x0,x1=AQ.x1,z0=AQ.z0,z1=AQ.z1,wd=hex('#6b4526'),wd2=hex('#8a5a2c'),dk=hex('#23262b'),gn=hex('#2f9d46'),gn2=hex('#58b03c');
    /* Schrank */
    B(x0+.04,0,z0+.05,x1-.04,.76,z1,wd);B(x0,.76,z0,x1,.82,z1,wd2);
    B(x0+.12,.1,z0+.03,x0+.96,.68,z0+.05,wd2);B(x0+1.04,.1,z0+.03,x1-.12,.68,z0+.05,wd2);
    B(x0+.86,.36,z0+.01,x0+.92,.44,z0+.03,hex('#f4c430'));B(x0+1.08,.36,z0+.01,x0+1.14,.44,z0+.03,hex('#f4c430'));
    /* Rahmen und Deckel mit Lampe */
    for(const x of[x0,x1-.05])for(const z of[z0,z1-.05])B(x,.82,z,x+.05,1.72,z+.05,dk);
    B(x0,.82,z0,x1,.87,z1,dk);B(x0,1.72,z0,x1,1.8,z1,dk);B(x0+.2,1.69,z0+.1,x1-.2,1.72,z1-.1,hex('#fff6c8'));
    /* Rückwand, Kies, Pflanzen, Steine, kleine Truhe */
    B(x0+.05,.87,z1-.03,x1-.05,1.72,z1,hex('#1d4f80'));
    B(x0+.05,.87,z0+.05,x1-.05,.94,z1-.03,hex('#d9c7a0'));
    B(x0+.2,.94,z1-.2,x0+.25,1.42,z1-.15,gn);B(x0+.28,.94,z1-.16,x0+.33,1.26,z1-.11,gn2);B(x0+.14,.94,z1-.14,x0+.19,1.16,z1-.09,gn2);
    B(x1-.3,.94,z1-.19,x1-.25,1.5,z1-.14,gn);B(x1-.22,.94,z1-.14,x1-.17,1.3,z1-.09,gn2);B(x1-.38,.94,z1-.13,x1-.33,1.2,z1-.08,gn);
    B(x0+.55,.94,z0+.32,x0+.8,1.06,z0+.5,hex('#8d9296'));B(x0+.62,1.06,z0+.36,x0+.76,1.12,z0+.46,hex('#777c80'));
    B(x0+1.15,.94,z0+.34,x0+1.37,1.04,z0+.5,hex('#7a4a22'));B(x0+1.15,1.04,z0+.34,x0+1.37,1.07,z0+.5,hex('#f4c430'));B(x0+1.24,.98,z0+.33,x0+1.28,1.04,z0+.34,hex('#f4c430'));
    /* Wasser und Glas */
    w.box(null,x0+.05,.94,z0+.05,x1-.05,1.66,z1-.03,[.3,.62,.95],.16);
    w.box(null,x0+.05,.87,z0+.005,x1-.05,1.72,z0+.03,[.85,.95,1],.1);
    w.box(null,x0+.005,.87,z0+.05,x0+.03,1.72,z1-.05,[.85,.95,1],.1);w.box(null,x1-.03,.87,z0+.05,x1-.005,1.72,z1-.05,[.85,.95,1],.1);
  });
  HOOK.solids.push(add=>{if(!noL())add(AQ.x0,AQ.z0,AQ.x1,AQ.z1,AQ.top);});
  const IT_AQ={id:'fishing-aq',x:11,z:61.6,r:2.1,txt:'Rechtsklick: Aquarium ansehen',tt:'Antippen: Aquarium ansehen',use(){G.openInv('fish');}};
  HOOK.interact.push(()=>noL()?[]:[IT_AQ]);

  /* ================= Aquarium füllen, Kochen ================= */
  function toTank(id){
    const d=data();if(FISH.indexOf(id)<0||d.have[id]<1)return false;
    if(TANK_NEEDS_HOUSE&&!inHouse()){G.toast('Geh dafür zum Aquarium. Es steht im Haus im Lager.');G.SND.no();return false;}
    if(tankN()>=TANK_MAX){G.toast('Das Aquarium ist voll. Mehr als '+TANK_MAX+' Fische passen nicht hinein.');G.SND.no();return false;}
    d.have[id]--;d.tank[id]++;sndPlop();
    if(id==='zombie'&&d.tank.zombie===1)G.toast('Der Zombiefisch schwimmt jetzt im Aquarium. Hinter Glas ist er harmlos.');
    return true;
  }
  function fromTank(id){
    const d=data();if(FISH.indexOf(id)<0||d.tank[id]<1)return false;
    if(TANK_NEEDS_HOUSE&&!inHouse()){G.toast('Geh dafür zum Aquarium. Es steht im Haus im Lager.');G.SND.no();return false;}
    d.tank[id]--;d.have[id]++;G.beep(420,.08,'sine',.05,160);
    return true;
  }
  function cook(what,all){
    const d=data(),gold=what==='gold',id=gold?'goldsuppe':'suppe';
    if(!inHouse()){G.toast('Kochen kannst du nur im Haus im Lager.');G.SND.no();return 0;}
    const pool=gold?d.have.goldfisch:Math.floor((d.have.rotauge+d.have.barsch+d.have.hecht)/SOUP_FISH);
    if(pool<1){G.toast(gold?'Für die Goldfischsuppe brauchst du einen Goldfisch.':'Für eine Fischsuppe brauchst du '+SOUP_FISH+' Fische: Rotauge, Barsch oder Hecht.');G.SND.no();return 0;}
    const want=all?pool:1,got=G.giveFood(id,want,true);
    if(got<=0){G.toast(G.S.hot.indexOf(id)>=0?'Mehr als '+G.FOODS[id].max+' Suppen passen nicht in einen Slot.':'Kein Platz in deinen Slots. Iss erst etwas auf.');G.SND.no();return 0;}
    if(gold)d.have.goldfisch-=got;
    else{let need=got*SOUP_FISH;for(const f of SOUP_FROM){const n=Math.min(need,d.have[f]);d.have[f]-=n;need-=n;}}
    d.soups+=got;
    G.beep(330,.1,'sine',.05,160);setTimeout(()=>G.beep(390,.1,'sine',.05,160),110);setTimeout(()=>G.SND.buy(),230);
    G.toast((got===1?'1 '+G.FOODS[id].name:got+' '+G.FOODS[id].name+'n')+' gekocht.'+(got<want?' Mehr passt nicht in deine Slots.':' Sie liegt in deiner Leiste.'));
    return got;
  }

  /* ================= Shop ================= */
  const pct=v=>G.tr1(v)+' %';
  function chips(i){let h='<span class="fch">';for(const e of table(i))h+='<span><i style="background:'+KIND[e[0]].col+'"></i>'+KIND[e[0]].name+' '+pct(e[1])+'</span>';return h+'</span>';}
  function putInBar(){
    if(data().rod<0)return false;
    if(G.giveTool('rod')){G.resetSig();return true;}
    G.toast('Kein Platz in deinen Slots. Iss erst etwas auf.');G.SND.no();return false;
  }
  G.shopTab({id:'rods',label:'Angeln',render(){
    const d=data(),S=G.S;
    let h=G.grp('Nimm die Angel in die Hand, schau aufs Wasser und '+(G.touch?'drück Schlag':'klick links')+'. Taucht der Schwimmer unter, '+(G.touch?'drück gleich noch einmal':'klick gleich noch einmal')+'. Es zählt immer deine beste Angel.');
    if(d.rod>=0&&S.hot.indexOf('rod')<0)h+=G.row(true,G.ic(rodIcon(d.rod)),'Deine '+RODS[d.rod].name+' liegt nicht in der Leiste','Dafür brauchst du einen freien Slot.',G.act('In die Leiste legen','fish:slot'));
    RODS.forEach((r,i)=>{const own=d.rod===i,worse=d.rod>i,c=G.cp(r.price);
      h+=G.row(own,G.ic(rodIcon(i)),r.name,'Kampf: Schaden +'+G.fmt(r.dmg)+' · zieht Zombies aus '+G.tr1(r.pull)+' Blöcken heran<br>Angeln: wirft '+G.tr1(r.cast)+' Blöcke weit · es beißt nach '+G.tr1(r.wait[0])+' bis '+G.tr1(r.wait[1])+' Sekunden'+chips(i),
        G.price(c)+G.btn(own?'Gehört dir':worse?'Du hast eine bessere':'Kaufen','fish:buy:'+i,c,own||worse));});
    h+=G.grp('Gut zu wissen');
    h+=G.row(false,G.ic(fishIcon('zombie')),'Zombiefische platschen laut','Das lockt hungrige Zombies an. Angle lieber nicht mit wenig Leben.','');
    h+=G.row(false,G.ic(rodIcon(Math.max(0,d.rod))),'Mit der Angel kämpfen','Nah dran schlägst du zu. Zielst du auf einen Zombie weiter weg, ziehst du ihn zu dir heran. Sehr große Gegner sind zu schwer.','');
    h+=G.row(false,G.ic(fishIcon('suppe')),'Fische kochen und sammeln','Im Haus im Lager stehen Herd und Aquarium. Deine Fische findest du im Inventar unter „Fische“.','');
    return h;}});

  /* ================= Inventar ================= */
  G.invTab({id:'fish',label:'Fische',render(){
    const d=data(),S=G.S,inH=inHouse(),tn=tankN(),full=tn>=TANK_MAX;
    let h='';
    if(d.rod<0)h+=G.grp('Angel')+G.row(false,'','Du hast noch keine Angel.','Im Shop unter „Angeln“ gibt es welche.','');
    else{const bar=S.hot.indexOf('rod')>=0;
      h+=G.grp('Angel')+G.row(bar,G.ic(rodIcon(d.rod)),RODS[d.rod].name,bar?'liegt in deiner Leiste':'liegt nicht in deiner Leiste',G.act(bar?'Aus der Leiste nehmen':'In die Leiste legen','fish:'+(bar?'stow':'slot')));}
    h+=G.grp('Deine Fische · im Aquarium schwimmen '+tn+' von '+TANK_MAX);
    if(!inH)h+=G.row(false,'','Du bist gerade nicht im Haus.','Aquarium und Herd stehen im Haus im Lager. Dort kannst du Fische einsetzen und kochen.','');
    for(const id of FISH){const k=KIND[id],n=d.have[id],t=d.tank[id];
      h+=G.row(t>0,G.ic(fishIcon(id)),n+' × '+k.name,(t?'im Aquarium: '+t+' · ':'')+k.t+(d.rec[id]?' · größter: '+cmTxt(d.rec[id]):''),
        '<span class="acts">'+G.act('Ins Aquarium','fish:in:'+id,n<1||full)+G.act('Herausnehmen','fish:out:'+id,t<1)+'</span>');}
    const pool=d.have.rotauge+d.have.barsch+d.have.hecht,fs=G.FOODS.suppe,fg=G.FOODS.goldsuppe;
    h+=G.grp('Kochen · geht nur im Haus · die Suppe kommt in deine Slots');
    h+=G.row(false,G.ic(fishIcon('suppe')),'Fischsuppe kochen','aus '+SOUP_FISH+' Fischen: Rotauge, Barsch oder Hecht · heilt '+G.fmt(fs.heal)+' ♥ · du hast '+(S.food.suppe||0),
      '<span class="acts">'+G.act('1 kochen','fish:cook:suppe:1',pool<SOUP_FISH)+G.act('Alle kochen','fish:cook:suppe:all',pool<SOUP_FISH*2)+'</span>');
    h+=G.row(false,G.ic(fishIcon('goldsuppe')),'Goldfischsuppe kochen','aus 1 Goldfisch · heilt '+G.fmt(fg.heal)+' ♥ und gibt '+G.fmt(fg.extra)+' Extra-♥ · du hast '+(S.food.goldsuppe||0),
      G.act('Kochen','fish:cook:gold:1',d.have.goldfisch<1));
    h+=G.grp('Statistik');
    h+=G.row(false,G.swt('#3f8fe0'),'Gefangen: '+G.fmt(d.total)+(d.total===1?' Fisch':' Fische'),FISH.map(id=>d.caught[id]+' × '+KIND[id].name).join(' · '),'');
    h+=G.row(false,G.swt('#f4c430'),d.big&&KIND[d.big.id]?'Größter Fang: '+KIND[d.big.id].name+' mit '+cmTxt(d.big.cm):'Größter Fang: noch keiner','Hechte werden bis zu 1,2 m lang.','');
    h+=G.row(false,G.swt('#c9a36a'),'Aus dem Wasser gezogen',d.chests+(d.chests===1?' Schatzkiste':' Schatzkisten')+' · '+d.bags+' Münzbeutel · '+d.boots+(d.boots===1?' alter Stiefel':' alte Stiefel')+(G.shared.scrolls?' · '+d.rolls+(d.rolls===1?' Schriftrolle':' Schriftrollen'):'')+(G.shared.forge?' · '+d.stones+(d.stones===1?' Stein':' Steine'):''),'');
    h+=G.row(false,G.swt('#e5413c'),'Mit der Angel besiegt: '+G.fmt(d.rodKills)+(d.rodKills===1?' Zombie':' Zombies'),'Suppen gekocht: '+G.fmt(d.soups)+' · Zombies angelockt: '+G.fmt(d.lured),'');
    return h;}});

  HOOK.shopAct.push((k,a)=>{
    if(k!=='fish')return false;
    const d=data();
    if(a[1]==='buy'){
      const i=+a[2],r=RODS[i];if(!r||d.rod>=i)return true;
      if(!G.pay(G.cp(r.price)))return true;
      d.rod=i;G.resetSig();
      if(G.giveTool('rod'))G.toast(r.name+' gekauft! Sie liegt jetzt in deiner Leiste.');
      else G.toast(r.name+' gekauft! In deiner Leiste ist aber kein Platz. Iss etwas auf und leg sie dann hier in die Leiste.');
    }
    else if(a[1]==='slot'){if(putInBar())G.toast('Die Angel liegt jetzt in deiner Leiste.');}
    else if(a[1]==='stow'){G.takeTool('rod');G.resetSig();G.toast('Die Angel ist weggepackt. Im Inventar unter „Fische“ holst du sie wieder.');}
    else if(a[1]==='in')toTank(a[2]);
    else if(a[1]==='out')fromTank(a[2]);
    else if(a[1]==='cook')cook(a[2],a[3]==='all');
    return true;});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('fi1','Erster Fang','Zieh etwas mit der Angel aus dem Wasser',()=>data().catches>=1,1);
    G.achDef('fi25','Angler','Fange 25 Fische',()=>data().total>=25,2);
    G.achDef('fi200','Meisterangler','Fange 200 Fische',()=>data().total>=200,4);
    G.achDef('fiz','Zombiefisch-Fänger','Fange einen Zombiefisch',()=>data().caught.zombie>=1,2);
    G.achDef('fik','Schatzfischer','Angle eine Schatzkiste',()=>data().chests>=1,2);
    G.achDef('fia','Volles Aquarium','Lass jede Fischsorte gleichzeitig im Aquarium schwimmen',()=>{const t=data().tank;return FISH.every(id=>t[id]>=1);},3);
    G.achDef('fig','Angel-Kämpfer','Besiege 10 Zombies mit der Angel',()=>data().rodKills>=10,2);
    G.achDef('fis','Suppenkoch','Koche 10 Suppen',()=>data().soups>=10,1);
  }

  /* ================= Für Tests und andere Mods ================= */
  Object.defineProperties(api,Object.getOwnPropertyDescriptors({RODS,CHANCE,KIND,ORDER,FISH,AQ,TANK_MAX,BITE_T,MAX_DIST,PULL_TO,PULL_CD,
    get state(){return line?line.st:hook&&!hook.done?'pull':'idle';},
    get line(){return line;},get hook(){return hook;},get pullCd(){return pullCd;},get needRelease(){return needRelease;},
    data,table,roll,aimWater,aimZombie,award,lure,cook,toTank,fromTank,inHouse,tipWorld,rodIcon,fishIcon,
    give(i){const d=data();d.rod=RODS[i]?i:-1;G.resetSig();if(d.rod<0){G.takeTool('rod');return false;}return G.giveTool('rod');},
    forceCatch(id){api.force=id;},
    biteNow(){if(line&&line.st!=='bite'){if(line.st==='fly'){line.st='wait';line.t=0;}line.wait=line.t;}},
    release(){needRelease=false;},
    castAt(x,z){const d=data(),rod=RODS[d.rod];if(!rod)return false;startCast({x,z,d:hyp(x-P.x,z-P.z)},rod);return true;}}));
  G.shared.fishing=api;
});
