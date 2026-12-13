/* Wetter mit Temperatur, Thermometer, Blitzen und Kleidung. Regeln und Hooks: siehe MODS.md */
MVZ.mod('weather',function(G){
  'use strict';
  const {HOOK,MOD,P}=G,rnd=G.rnd,clamp=G.clamp;

  /* ================= Werte ================= */
  const CHANGE=[120,240];   // so viele Sekunden bleibt ein Wetter (Vorschlag)
  const GRACE=20;           // Schonfrist nach jedem Wetterwechsel
  const NIGHT=4;            // nachts ist es so viele Grad kälter
  const SAFE_LV=5;          // bis zu diesem Level kommt nur mildes Wetter
  const HURT=5;             // ♥ pro Sekunde, wenn man falsch angezogen ist
  // Blitz (Vorschlag): Abstand in Sekunden, Vorwarnung, Umkreis um den Spieler, Anteil gezielt auf Zombies, Radius Zombies und Spieler, Schaden
  const BOLT={every:[4,9],first:[2,5],warn:1,range:14,aim:.35,zr:3,pr:2.5,zDmg:150,pPct:.15,life:.4};
  const SKY0=[.56,.79,.95],FOG0=[70,210];
  const LOWCAP=40,HARDCAP=100;  // Elementarwiderstand der Rüstung: nötig an der Grenze und bei der extremsten Temperatur

  /* Temperaturen aus den Notizen. w = wie oft es kommt, der Rest ist Aussehen und Wirkung (Vorschlag) */
  const KINDS={
    sonnig:       {name:'sonnig',night:'klare Nacht',t:[10,25],w:3,mild:1,sky:[.56,.79,.95],light:[1,1,1],fog:[70,210]},
    sonnigwolkig: {name:'sonnig-wolkig',night:'leicht bewölkt',t:[10,22],w:3,mild:1,sky:[.63,.8,.92],light:[.96,.97,.99],fog:[70,210]},
    starkbewoelkt:{name:'stark bewölkt',t:[19,22],w:2,mild:1,sky:[.5,.55,.61],light:[.76,.79,.84],fog:[60,190]},
    bewoelkt:     {name:'bewölkt',t:[15,18],w:2,mild:1,sky:[.63,.7,.77],light:[.87,.89,.93],fog:[65,200]},
    regen:        {name:'Regen',t:[19,21],w:2,rain:.75,slow:.9,slip:.4,sky:[.44,.5,.58],light:[.72,.76,.84],fog:[40,150]},
    gewitter:     {name:'Gewitter',t:[15,17],w:1,rain:1,storm:1,slow:.9,slip:.4,sky:[.26,.29,.37],light:[.55,.58,.68],fog:[35,130]},
    schnee:       {name:'Schnee',t:[-2,0],w:1,snow:1,cold:1,slip:.9,ground:1,sky:[.7,.75,.82],light:[.94,.96,1.02],fog:[20,90]},
    hagel:        {name:'Hagel',t:[4,6],w:1,hail:1,cold:1,slip:.8,ground:.3,sky:[.56,.61,.67],light:[.8,.83,.88],fog:[40,140]},
    sehrsonnig:   {name:'sehr sonnig',night:'warme Nacht',t:[29,31],w:1,sky:[.4,.72,1],light:[1.1,1.06,.93],fog:[80,230]},
    nebel:        {name:'Nebel',t:[4,11],w:1,mist:1,cold:1,sky:[.76,.79,.81],light:[.9,.91,.92],fog:[2,26]}};
  const IDS=Object.keys(KINDS);
  const TMIN=Math.min.apply(null,IDS.map(id=>KINDS[id].t[0]))-NIGHT,TMAX=Math.max.apply(null,IDS.map(id=>KINDS[id].t[1]));  // tiefster Winter (nachts) und größte Hitze
  const ALIAS={sun:'sonnig',sunny:'sonnig',clear:'sonnig',klar:'sonnig',wolkig:'sonnigwolkig',cloudy:'bewoelkt',rain:'regen',storm:'gewitter',thunder:'gewitter',snow:'schnee',hail:'hagel',hot:'sehrsonnig',heiss:'sehrsonnig',fog:'nebel',mist:'nebel'};
  const norm=s=>String(s).toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/[^a-z]/g,'');
  const kindId=s=>{const n=norm(s);return KINDS[n]?n:ALIAS[n]||null;};

  /* Kleidung aus den Notizen. Wolle kommt von den Schafen (Mod pets) */
  const CL={
    winter: {name:'Winterjacke',art:'eine',price:200,hp:6,wool:2,t:'Du hast es wärmer im Winter.',col:'#3d6fb8'},
    tshirt: {name:'T-Shirt',art:'ein',price:122,hp:2,wool:0,t:'Für heiße Tage.',col:'#f2d24b'},
    jacke:  {name:'Jacke',art:'eine',price:188,hp:11,wool:0,t:'Für Regentage.',col:'#d8493c'},
    hose:   {name:'Hose',art:'eine',price:40,hp:1,wool:0,t:'Die ist sehr wichtig.',col:'#4b5f95'},
    strumpf:{name:'Strumpfhose',art:'eine',price:60,hp:3,wool:1,t:'Gut für den Winter.',col:'#b56bb8'}};
  const ART={};for(const id in CL)ART[CL[id].name]=CL[id].art;
  const RULES=[['K','Schnee und alles unter 3 Grad','Winterjacke und Strumpfhose'],['k','Hagel und Nebel','Jacke oder Winterjacke, dazu die Hose'],['r','Regen und Gewitter','Jacke oder Winterjacke'],['h','Sehr sonnig, über 28 Grad','T-Shirt']];
  const WHY={K:'Du frierst',k:'Du frierst',r:'Du wirst nass',h:'Du schwitzt'};

  /* ================= Zustand ================= */
  let cur='sonnig',base=18,left=180,grace=0,expT=0,acc=0,pf=0,lastTier='',miss=[],exposed=false,inside=false;
  let boltT=3,warn=null,bolt=null,flash=0,bolts=0,sig='';
  const vis={sky:SKY0.slice(),light:[1,1,1],fog:FOG0.slice(),rain:0,snow:0,hail:0,ground:0};

  const night=()=>{const c=G.shared.clock;return !!(c&&c.night);};
  const temp=()=>base-(night()?NIGHT:0);
  const name=()=>{const k=KINDS[cur];return night()&&k.night?k.night:k.name;};
  const deg=t=>(t<0?'−':'')+Math.abs(t)+' Grad';
  /* gespeichert wird nur die Kleidung. hp merkt sich, wie viele ♥ schon in S.hpPlus stecken */
  let dc=null;
  function D(){const m=G.S.mods;if(dc&&m&&m.weather===dc)return dc;dc=G.data('weather',{own:{},hp:0,hint:false});if(!dc.own||typeof dc.own!=='object')dc.own={};return dc;}
  function syncHp(){const d=D(),S=G.S;let want=0;for(const id in CL)if(d.own[id])want+=CL[id].hp;if(want!==d.hp){S.hpPlus=(S.hpPlus||0)+want-(d.hp||0);d.hp=want;}}
  function give(id){const d=D();if(!CL[id]||d.own[id])return false;const before=G.maxHp();d.own[id]=true;syncHp();G.S.hp=Math.min(G.maxHp(),G.S.hp+G.maxHp()-before);return true;}
  /* Ohne Schafe gibt es keine Wolle. Dann kostet Kleidung nur Münzen */
  const woolOn=()=>!!G.shared.pets||G.matCount('wolle')>0||!!(G.S.mats&&'wolle' in G.S.mats);

  /* Geschützt ist man im Haus. Andere Mods können weitere Orte anmelden: G.shared.weather.shelters.push(()=>wahr) */
  const shelters=[()=>P.x>3.5&&P.x<12.5&&P.z>55.5&&P.z<62.5];
  function indoors(){for(const f of shelters){try{if(f())return true;}catch(e){}}return false;}
  /* Dächer: Haus, Shop. Darunter fällt nichts und schlägt kein Blitz ein (die Goldmine gibt es seit 11.12. nicht mehr) */
  const ROOFS=[{x0:2.4,z0:54.4,x1:13.6,z1:63.6,top:5.2},{x0:18.6,z0:54.6,x1:25.4,z1:58.9,top:3.5}];
  function roofed(x,z){if(G.W&&(G.W.dungeon!==undefined||G.W.roof))return{x0:-1e9,z0:-1e9,x1:1e9,z1:1e9,top:99};for(const r of ROOFS)if(x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1)return r;return null;}

  /* ================= Was braucht man? ================= */
  // K sehr kalt, k kalt, r nass, h heiß
  function tier(){const k=KINDS[cur],t=temp();return(k.cold?(t<3?'K':'k'):'')+(k.rain?'r':'')+(t>28?'h':'');}
  function lack(){
    const o=D().own,tr=tier(),m=[];
    if(tr.indexOf('K')>=0){if(!o.winter)m.push('Winterjacke');if(!o.strumpf)m.push('Strumpfhose');}
    else if(tr.indexOf('k')>=0){if(!o.winter&&!o.jacke)m.push('Jacke');if(!o.hose)m.push('Hose');}
    if(tr.indexOf('r')>=0&&!o.winter&&!o.jacke)m.push('Jacke');
    if(tr.indexOf('h')>=0&&!o.tshirt)m.push('T-Shirt');
    return m;
  }
  /* Elementarwiderstand (verstärkte Rüstung, G.elemRes im Kern): nötig sind 40 an der Grenze, 100 bei der extremsten Temperatur.
     Bei leichter Kälte über 3 Grad (Hagel, Nebel) und bei Nässe reichen 40 */
  function reqNow(){
    const tr=tier(),t=temp();
    if(tr.indexOf('K')>=0)return Math.round(LOWCAP+(HARDCAP-LOWCAP)*clamp((3-t)/(3-TMIN),0,1));
    if(tr.indexOf('h')>=0)return Math.round(LOWCAP+(HARDCAP-LOWCAP)*clamp((t-28)/(TMAX-28),0,1));
    return tr?LOWCAP:0;
  }
  function resNow(){const ov=G.shared.weather.resOverride;const res=(ov!==null&&ov!==undefined)?ov:(G.elemRes?G.elemRes():0);return Math.max(0,+res||0);}
  // Anteil der Strafe von 0 bis 1, wenn die passende Kleidung fehlt
  function pen(){const nd=reqNow();return nd>0?Math.max(0,1-resNow()/nd):0;}
  function announce(lead){
    const m=lack(),now=name()+', '+deg(temp());
    if(m.length&&pen()>0&&!indoors())G.toast((lead||'')+now+'! '+(m.length>1?'Dir fehlen '+m.join(' und '):'Dir fehlt '+ART[m[0]]+' '+m[0])+'. Geh in den Shop oder ins Haus.');
    else if(!lead)G.toast('Neues Wetter: '+now+'.');
  }

  /* ================= Wetter wechseln ================= */
  function roll(){
    const lv=G.S.level,pool=[];let sum=0;
    for(const id of IDS){const k=KINDS[id];if(id===cur||(lv<=SAFE_LV&&!k.mild))continue;pool.push(id);sum+=k.w;}
    let r=Math.random()*sum;for(const id of pool){r-=KINDS[id].w;if(r<=0)return id;}
    return pool[pool.length-1];
  }
  function snap(){const k=KINDS[cur];for(let i=0;i<3;i++){vis.sky[i]=k.sky[i];vis.light[i]=k.light[i];}vis.fog[0]=k.fog[0];vis.fog[1]=k.fog[1];vis.rain=k.rain||0;vis.snow=k.snow||0;vis.hail=k.hail||0;vis.ground=k.ground||0;}
  function setKind(id,now,quiet){
    const k=KINDS[id];if(!k)return false;
    cur=id;base=k.t[0]+Math.floor(Math.random()*(k.t[1]-k.t[0]+1));
    left=rnd(CHANGE[0],CHANGE[1]);grace=GRACE;expT=0;boltT=rnd(BOLT.first[0],BOLT.first[1]);lastTier=tier();sig='';
    if(now)snap();
    if(!quiet)announce('');
    return true;
  }

  /* ================= Blitz ================= */
  function thunder(dist){
    const v=clamp(1-dist/45,.35,1);
    G.noise(.28,.3*v,3200);G.beep(92,1.3,'sawtooth',.07*v,-48);
    for(let i=1;i<5;i++)setTimeout(()=>G.noise(.3,.24*v/i,230),i*230);
  }
  function pickSpot(){
    if(Math.random()<BOLT.aim){
      const c=[];for(const z of G.zombies)if(!(z.dying>0)&&!z.dead&&Math.hypot(z.x-P.x,z.z-P.z)<BOLT.range+2)c.push(z);
      if(c.length){const z=c[Math.floor(Math.random()*c.length)],x=clamp(z.x+rnd(-1.5,1.5),1,G.WX-1),zz=clamp(z.z+rnd(-1.5,1.5),1,G.WZ-1);if(!roofed(x,zz))return[x,zz];}
    }
    for(let i=0;i<8;i++){
      const a=Math.random()*6.283,r=BOLT.range*Math.sqrt(Math.random()),x=clamp(P.x+Math.cos(a)*r,1,G.WX-1),z=clamp(P.z+Math.sin(a)*r,1,G.WZ-1);
      if(!roofed(x,z))return[x,z];
    }
    return null;
  }
  /* Wer im Gerät „weniger Bewegung“ eingestellt hat, bekommt nur einen schwachen Lichtblitz */
  const CALM=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion:reduce)').matches);
  function strike(x,z){
    bolts++;flash=CALM?.5:1;
    const seg=[];let ox=0,oz=0;for(let i=0;i<BSEG;i++){seg.push(ox,oz);if(i%2)ox+=rnd(-.9,.9);else oz+=rnd(-.9,.9);}
    bolt={x,z,life:BOLT.life,seg};
    thunder(Math.hypot(x-P.x,z-P.z));G.puff(x,.3,z,[1,1,.75],14);
    /* Zombies am Einschlag. Wie beim Zaun gibt es dafür keine XP, nur Münzen. Der Zaun-Hinweis des Kerns soll dabei nicht kommen */
    const S=G.S,had='fenceHint' in S,fh=S.fenceHint;let killed=0;
    S.fenceHint=true;
    try{for(const zo of G.zombies.slice()){
      if(zo.dying>0||zo.dead||Math.hypot(zo.x-x,zo.z-z)>BOLT.zr)continue;
      G.hurtZombie(zo,BOLT.zDmg,false,false,false);if(zo.dying>0)killed++;}}
    finally{if(had)S.fenceHint=fh;else delete S.fenceHint;}
    if(killed){const d=D();if(!d.hint){d.hint=true;G.toast('Der Blitz hat einen Zombie besiegt. Dafür gibt es keine XP, nur Münzen zum Aufsammeln.');}}
    /* Spieler: 15 % seiner maximalen ♥, aber der Blitz allein lässt immer 1 ♥ übrig. Im Haus, mit Schutz und beim Ausweichen passiert nichts */
    if(G.state==='play'&&P.protect<=0&&P.inv<=0&&!indoors()&&Math.hypot(P.x-x,P.z-z)<=BOLT.pr){
      const d=Math.min(Math.round(G.maxHp()*BOLT.pPct),Math.floor(S.hp+(S.bonus||0)-1));
      if(d>=1){G.damagePlayer(d,true);const dx=P.x-x,dz=P.z-z,l=Math.hypot(dx,dz)||1;P.kx+=dx/l*7;P.kz+=dz/l*7;G.toast('Der Blitz hat dich getroffen! −'+G.fmt(d)+' ♥');}
    }
  }

  /* ================= Ablauf ================= */
  HOOK.start.push(()=>{
    dc=null;syncHp();
    const mild=IDS.filter(id=>KINDS[id].mild);setKind(mild[Math.floor(Math.random()*mild.length)],true,true);
    grace=0;warn=null;bolt=null;flash=0;miss=[];pf=0;acc=0;exposed=false;
  });
  HOOK.death.push(()=>{grace=GRACE;expT=0;acc=0;});
  /* 13.12. Mehrspieler: das Wetter des Gastgebers gilt für alle in seiner Welt. Der Gast würfelt dann kein eigenes. Blitze trifft jeder bei sich. */
  const NETW={ch:'wtr',every:2,min:.3,
    get(){return{k:cur,b:base,l:Math.round(left)};},
    set(v){if(!v||!KINDS[v.k])return;if(v.k!==cur)setKind(v.k,false,false);if(v.b===+v.b&&v.b!==base){base=v.b;sig='';}left=Math.max(1,+v.l||0)+5;}};
  (G.mpStates=G.mpStates||[]).push(NETW);
  HOOK.update.push(dt=>{
    left-=dt;if(left<=0&&!(NETW.h&&NETW.h.got))setKind(roll());
    const k=KINDS[cur];
    /* Aussehen weich überblenden und auf Himmel, Licht und Nebel multiplizieren */
    const a=1-Math.exp(-dt*.9);
    for(let i=0;i<3;i++){vis.sky[i]+=(k.sky[i]-vis.sky[i])*a;vis.light[i]+=(k.light[i]-vis.light[i])*a;MOD.sky[i]*=vis.sky[i]/SKY0[i];MOD.light[i]*=vis.light[i];}
    for(let i=0;i<2;i++){vis.fog[i]+=(k.fog[i]-vis.fog[i])*a;MOD.fog[i]*=vis.fog[i]/FOG0[i];}
    vis.rain+=((k.rain||0)-vis.rain)*a;vis.snow+=((k.snow||0)-vis.snow)*a;vis.hail+=((k.hail||0)-vis.hail)*a;
    vis.ground+=clamp((k.ground||0)-vis.ground,-dt*.06,dt*.06);
    /* Wirkung */
    if(k.slow){MOD.pSpeed*=k.slow;MOD.zSpeed*=k.slow;}
    if(k.slip)MOD.slip=Math.max(MOD.slip,k.slip);
    /* Kleidung */
    const tr=tier();
    if(tr!==lastTier){lastTier=tr;if(tr){grace=GRACE;expT=0;announce(tr.indexOf('h')>=0?'Es wird heiß: ':tr.indexOf('K')>=0?'Es wird kälter: ':'Es wird wärmer: ');}}
    if(grace>0)grace-=dt;
    miss=lack();pf=miss.length?pen():0;inside=pf>0&&indoors();
    exposed=pf>0&&!inside&&grace<=0;
    if(exposed){MOD.pDmg*=1-.5*pf;expT+=dt;
      if(expT>=1){expT-=1;acc+=HURT*pf;const d=Math.floor(acc+1e-6);if(d>=1){acc-=d;G.damagePlayer(d,true);if(G.state!=='play')return;}}}
    else{expT=0;acc=0;}
    /* Gewitter */
    if(k.storm){boltT-=dt;if(boltT<=0&&!warn){boltT=rnd(BOLT.every[0],BOLT.every[1]);const s=pickSpot();if(s)warn={x:s[0],z:s[1],t:BOLT.warn};}}
    if(warn){warn.t-=dt;if(warn.t<=0){const w=warn;warn=null;strike(w.x,w.z);}}
    if(bolt){bolt.life-=dt;if(bolt.life<=0)bolt=null;}
    if(flash>0){const f=Math.min(1,flash*flash);for(let i=0;i<3;i++){if(MOD.light[i]<1.25)MOD.light[i]*=1+f*(1.25/Math.max(.05,MOD.light[i])-1);if(MOD.sky[i]<.9)MOD.sky[i]*=1+f*(.9/Math.max(.02,MOD.sky[i])-1);}flash=Math.max(0,flash-dt*3);}
  });

  /* ================= Zeichnen ================= */
  const NR=150,NS=110,NH=80;                       // höchstens so viele Tropfen, Flocken, Körner
  const PH=new Float32Array(NR*4);for(let i=0;i<PH.length;i++)PH[i]=Math.random();
  const Q=new Float32Array(12),RAINC=[.74,.84,1],WHITE=[1.5,1.5,1.5],HAILC=[1.25,1.32,1.45],BOLTC=[2.6,2.6,2.1],BSEG=12;
  const mod=(v,l)=>((v%l)+l)%l;
  const under=(x,y,z)=>{const r=roofed(x,z);return!!r&&y<r.top;};
  /* Kamera: in der Augenansicht am Spieler, sonst bis 4,6 Blöcke dahinter. Teilchen direkt davor wären riesig im Bild */
  let cfx=0,cfz=0,cd=0;
  function close(x,y,z){
    if(y<P.y+.2||y>P.y+3.3)return false;
    let dx=x-P.x,dz=z-P.z;
    if(cd>0){const u=clamp(-(dx*cfx+dz*cfz)/cd,0,1);dx+=cfx*cd*u;dz+=cfz*cd*u;}
    return dx*dx+dz*dz<1.7;
  }
  let gtiles=[];
  function buildTiles(){gtiles=[];const T=G.TILE;for(let z=0;z<G.WZ;z+=T)for(let x=0;x<G.WX;x+=T)if(G.tileAt(x+1,z+1)==='G')gtiles.push([x,z,G.hash(x*.37+1,z*.53+2)]);}
  HOOK.world.push(()=>{buildTiles();warn=null;bolt=null;});
  HOOK.render.push((dyn,dynT,camYaw)=>{
    const t=G.time,fx=Math.sin(camYaw),fz=-Math.cos(camYaw);
    cfx=fx;cfz=fz;cd=G.camMode===1?4.6:G.camMode===2?3.8:0;
    /* Schneedecke: liegt Stück für Stück auf dem Gras, im Lager bleibt der Boden frei */
    if(vis.ground>.01){
      if(!gtiles.length)buildTiles();
      const T=G.TILE;
      for(const g of gtiles){if(g[2]>=vis.ground)continue;if((g[0]+2-P.x)*fx+(g[1]+2-P.z)*fz<-8)continue;
        const v=.93+.07*g[2];dyn.top(g[0],g[1],g[0]+T,g[1]+T,.05,[v,v+.01,v+.04]);}
    }
    /* Dichter Nebel: Der Kern rechnet Nebel pro Ecke, auf dem riesigen Meer rundherum stimmt er deshalb nicht.
       Ein Ring in Nebelfarbe kurz hinter der Sichtweite verdeckt das */
    if(MOD.fog[1]<60){
      const r=MOD.fog[1]+2,y0=P.y-3,y1=P.y+7,c=[0,0,0],N=24;
      for(let i=0;i<3;i++)c[i]=MOD.sky[i]/(.9777*Math.max(.05,MOD.light[i]));
      for(let i=0;i<N;i++){const a0=i/N*6.2832,a1=(i+1)/N*6.2832,x0=P.x+Math.cos(a0)*r,z0=P.z+Math.sin(a0)*r,x1=P.x+Math.cos(a1)*r,z1=P.z+Math.sin(a1)*r;
        Q[0]=x0;Q[1]=y0;Q[2]=z0;Q[3]=x1;Q[4]=y0;Q[5]=z1;Q[6]=x1;Q[7]=y1;Q[8]=z1;Q[9]=x0;Q[10]=y1;Q[11]=z0;dyn.quad(Q,0,1,0,c,1);}
    }
    /* Teilchen leben in einem Kasten vor der Kamera und wandern mit */
    const R=9,L=18,H=9,lx=P.x+fx*5-R,lz=P.z+fz*5-R;
    let n=Math.round(NR*clamp(vis.rain,0,1));
    if(n>0){
      const rx=Math.cos(camYaw)*.018,rz=Math.sin(camYaw)*.018;
      for(let i=0;i<n;i++){const j=i*4,v=15*(.8+.4*PH[j+3]);
        const x=lx+mod(PH[j]*L+2.4*t-lx,L),z=lz+mod(PH[j+1]*L+1.1*t-lz,L),y=H-.4-mod(PH[j+2]*H+v*t,H);
        if(under(x,y,z)||close(x,y,z))continue;
        const len=.45+.35*PH[j+3],sx=-2.4/v*len,sz=-1.1/v*len;
        Q[0]=x-rx;Q[1]=y;Q[2]=z-rz;Q[3]=x+rx;Q[4]=y;Q[5]=z+rz;Q[6]=x+rx+sx;Q[7]=y+len;Q[8]=z+rz+sz;Q[9]=x-rx+sx;Q[10]=y+len;Q[11]=z-rz+sz;
        dynT.quad(Q,0,1,0,RAINC,.55);}
    }
    n=Math.round(NS*clamp(vis.snow,0,1));
    for(let i=0;i<n;i++){const j=i*4,v=1.4*(.7+.6*PH[j+3]);
      const x=lx+mod(PH[j]*L+.5*t-lx,L)+Math.sin(t*.9+i*1.7)*.35,z=lz+mod(PH[j+1]*L+.2*t-lz,L)+Math.cos(t*.7+i*2.3)*.35,y=H-.4-mod(PH[j+2]*H+v*t,H);
      if(under(x,y,z)||close(x,y,z))continue;
      const s=.035+.035*PH[j+3];dyn.box(null,x-s,y-s,z-s,x+s,y+s,z+s,WHITE);}
    n=Math.round(NH*clamp(vis.hail,0,1));
    for(let i=0;i<n;i++){const j=i*4,v=20*(.85+.3*PH[j+3]);
      const x=lx+mod(PH[j+1]*L+1.5*t-lx,L),z=lz+mod(PH[j]*L+.7*t-lz,L),y=H-.4-mod(PH[j+2]*H+v*t,H);
      if(under(x,y,z)||close(x,y,z))continue;
      const s=.04+.025*PH[j+3];dyn.box(null,x-s,y-s,z-s,x+s,y+s,z+s,HAILC);}
    /* Blitz: erst eine helle Stelle am Boden als Warnung, dann die Säule */
    if(warn){const p=.5+.5*Math.sin(t*18),r=BOLT.pr;
      dynT.box(null,warn.x-r,.06,warn.z-r,warn.x+r,.1,warn.z+r,[1.9,1.8,1],.2+.22*p);
      dynT.box(null,warn.x-.07,.1,warn.z-.07,warn.x+.07,48,warn.z+.07,[1.9,1.9,1.5],.25+.2*p);}
    if(bolt){const b=bolt,w=.15;
      for(let i=0;i<BSEG;i++){const ox=b.seg[i*2],oz=b.seg[i*2+1],y0=i*4,y1=y0+4;
        dyn.box(null,b.x+ox-w,y0,b.z+oz-w,b.x+ox+w,y1,b.z+oz+w,BOLTC);
        if(i<BSEG-1){const nx=b.seg[i*2+2],nz=b.seg[i*2+3];dyn.box(null,b.x+Math.min(ox,nx)-w,y1-w,b.z+Math.min(oz,nz)-w,b.x+Math.max(ox,nx)+w,y1+w,b.z+Math.max(oz,nz)+w,BOLTC);}}
      const al=.3*clamp(b.life/BOLT.life,0,1);
      dynT.box(null,b.x-.7,0,b.z-.7,b.x+.7,48,b.z+.7,[.8,.88,1],al);
      dynT.box(null,b.x-BOLT.zr,.07,b.z-BOLT.zr,b.x+BOLT.zr,.12,b.z+BOLT.zr,[1,1,.7],al*1.5);}
  });

  /* ================= Thermometer und Statuszeile ================= */
  const TOP_D=222,TOP_T=94;
  G.css('#wxT{position:absolute;left:10px;top:'+TOP_D+'px;display:grid;grid-template-columns:150px auto;align-items:center;column-gap:10px;padding:6px 10px 4px;font-size:15px;line-height:1.2}'
    +'#wxT .wxB{position:relative;height:13px;background:#0c100d;border:2px solid var(--line)}'
    +'#wxT .wxB i{position:absolute;left:0;top:0;bottom:0;width:0;background:var(--gold);transition:width .6s}'
    +'#wxT .wxB u{position:absolute;top:0;bottom:0;width:1px;background:rgba(255,255,255,.4)}'
    +'#wxT .wxL{position:relative;height:14px;font-size:11px;color:var(--muted)}'
    +'#wxT .wxL span{position:absolute;top:1px;transform:translateX(-50%)}'
    +'#wxT .wxL span:first-child{transform:none}#wxT .wxL span:last-child{transform:translateX(-100%)}'
    +'#wxT .wxN{white-space:nowrap}#wxT .wxN b{display:block}#wxT .wxN span{color:var(--gold)}'
    +'#wxT .wxR{grid-column:1/3;font-size:12px;color:var(--muted);padding:1px 0 2px;white-space:nowrap}body.touch #wxT .wxR{display:none}'
    +'body.touch #wxT{left:98px;top:'+TOP_T+'px;grid-template-columns:76px auto;column-gap:6px;padding:1px 6px 0;font-size:11px;line-height:1.1}'
    +'body.touch #wxT .wxB{height:8px;border-width:1px}'
    +'body.touch #wxT .wxL{height:10px;font-size:8px}body.touch #wxT .wxL span{top:0}');
  const pos=g=>((g+3)/33*100).toFixed(1)+'%';
  const el=G.hud('<div id="wxT" class="plate"><div class="wxS"><div class="wxB"><i></i><u style="left:'+pos(0)+'"></u><u style="left:'+pos(10)+'"></u><u style="left:'+pos(20)+'"></u></div>'
    +'<div class="wxL"><span style="left:0">−3</span><span style="left:'+pos(10)+'">10</span><span style="left:'+pos(20)+'">20</span><span style="left:100%">30</span></div></div>'
    +'<div class="wxN"><b></b><span></span></div><div class="wxR" hidden></div></div>');
  const eN=el.querySelector('.wxN b'),eG=el.querySelector('.wxN span'),eF=el.querySelector('.wxB i'),eR=el.querySelector('.wxR');
  /* Liegt die Anzeige eines anderen Mods an derselben Stelle, rutscht das Thermometer darunter */
  const CORE={top:1,miniWrap:1,quest:1,combo:1,ztags:1,draw:1,cross:1,prompt:1,banner:1,floats:1,hurt:1,status:1,who:1,hotbar:1,right:1};
  function place(){
    try{
      const r=el.getBoundingClientRect();if(r.width<2)return;
      const h=r.height,start=G.touch?TOP_T:TOP_D,big=window.innerWidth*window.innerHeight*.3;let top=start;
      for(let pass=0;pass<4;pass++){let moved=false;
        for(const c of el.parentNode.children){if(c===el||CORE[c.id])continue;const q=c.getBoundingClientRect();
          if(q.width<2||q.height<2||q.width*q.height>big)continue;
          if(q.left<r.right&&q.right>r.left&&q.top<top+h&&q.bottom>top){top=Math.ceil(q.bottom+6);moved=true;}}
        if(!moved)break;}
      const v=top===start?'':top+'px';if(el.style.top!==v)el.style.top=v;
    }catch(e){}
  }
  let placeT=0;
  HOOK.hud.push(st=>{
    const t=temp(),n=name(),nd=reqNow(),rs=Math.round(resNow());
    /* Elementarwiderstand nur zeigen, wenn es darauf ankommt: Wetter verlangt etwas und die Kleidung fehlt */
    const rl=nd>0&&miss.length?'Elementarwiderstand '+rs+' · nötig '+nd:'',s=n+'|'+t+'|'+rl;
    if(s!==sig){sig=s;eN.textContent=n.charAt(0).toUpperCase()+n.slice(1);eG.textContent=(t<0?'−':'')+Math.abs(t)+' °C';eF.style.width=(clamp((t+3)/33,0,1)*100).toFixed(1)+'%';eR.textContent=rl;eR.hidden=!rl;}
    if(--placeT<=0){placeT=20;place();}
    if(!miss.length||pf<=0)return;                 // richtig angezogen oder die Rüstung hält es aus: keine Warnung
    const ar=G.touch&&rs>0?' · Widerstand '+rs+' von '+nd:'';   // am Handy steht es nicht am Thermometer
    if(inside)st.push('Im Haus bist du vor dem Wetter geschützt');
    else if(grace>0)st.push('Du brauchst: '+miss.join(', ')+' (noch '+Math.ceil(grace)+' s)'+ar);
    else st.push((WHY[tier().charAt(0)]||'Falsch angezogen')+': '+(pf>=.999?'halbe Kraft und −'+HURT+' ♥ pro Sekunde':Math.round((1-.5*pf)*100)+' % Kraft und −'+G.tr1(HURT*pf)+' ♥ pro Sekunde')+ar);
  });

  /* ================= Shop und Inventar ================= */
  function tab(shop){
    const d=D(),m=lack(),tr=tier(),wool=G.matCount('wolle'),wo=woolOn(),nd=reqNow(),rs=Math.round(resNow()),safe=!m.length||pen()<=0;
    let h=G.grp('Kleidung trägst du zusätzlich zur Rüstung. Was dir gehört, ziehst du von selbst an.');
    h+=G.row(safe,'','Jetzt: '+name()+', '+deg(temp()),!m.length?'Du bist richtig angezogen.':safe?'Dir fehlt Kleidung ('+m.join(', ')+'), aber deine Rüstung hält das aus.':'Du brauchst noch: '+m.join(', '),'');
    h+=G.row(nd>0&&rs>=nd,'','Elementarwiderstand '+rs+(nd>0?' · nötig '+nd:' · gerade ist keiner nötig'),'Verstärkte Rüstung schützt auch ohne passende Kleidung. Ab '+LOWCAP+' hält sie leichte Kälte und Hitze aus, ab '+HARDCAP+' alles.','');
    h+=G.grp(shop?'Kaufen':'Das gehört dir');
    let any=false;
    for(const id in CL){const c=CL[id],own=!!d.own[id];if(!shop&&!own)continue;any=true;
      const w=wo?c.wool:0,p=G.cp(c.price);
      h+=G.row(own,G.swt(c.col),c.name,'+'+c.hp+' ♥ · '+c.t+(w&&!own?' Braucht '+w+' Wolle von Schafen, du hast '+wool+'.':''),
        shop?G.price(p)+G.btn(own?'Gehört dir':'Kaufen','wclo:'+id,w>wool?Infinity:p,own):'');}
    if(!any)h+=G.row(false,'','Du hast noch keine Kleidung.','Im Shop gibt es welche.','');
    h+=G.grp('Was brauche ich wann? Sonst wirst du halb so stark und verlierst '+HURT+' ♥ pro Sekunde.');
    for(const r of RULES)h+=G.row(tr.indexOf(r[0])>=0,'',r[1],r[2],'');
    h+=G.row(false,'','Im Haus','Dort bist du immer geschützt.','');
    return h;
  }
  G.shopTab({id:'clothes',label:'Kleidung',render:()=>tab(true)});
  G.invTab({id:'iclothes',label:'Kleidung',render:()=>tab(false)});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='wclo')return false;
    const id=a[1],c=CL[id];if(!c||D().own[id])return true;
    const w=woolOn()?c.wool:0,have=G.matCount('wolle');
    if(w>have){G.SND.no();G.toast('Für die '+c.name+' brauchst du '+w+' Wolle, du hast '+have+'. Wolle bekommst du von Schafen.');return true;}
    if(!G.pay(G.cp(c.price)))return true;
    if(w)G.mat('wolle',-w);
    give(id);G.toast(c.name+' gekauft und gleich angezogen. +'+c.hp+' ♥');
    return true;
  });

  /* ================= Für andere Mods und Tests ================= */
  G.shared.weather={
    get kind(){return cur;},get name(){return name();},get temp(){return temp();},
    get cold(){return temp()<3;},get hot(){return temp()>28;},
    get rain(){return!!KINDS[cur].rain;},get snow(){return!!KINDS[cur].snow;},get hail(){return!!KINDS[cur].hail;},get fog(){return!!KINDS[cur].mist;},get storm(){return!!KINDS[cur].storm;},
    set(kind,now){const id=kindId(kind);return id?setKind(id,now):false;},
    /* Elementarwiderstand: need ist der gerade nötige Wert (0, wenn das Wetter nichts verlangt). resOverride ist ein Test-Schalter (Zahl oder null) */
    get need(){return reqNow();},lowcap:LOWCAP,hardcap:HARDCAP,resOverride:null,get res(){return resNow();},get penalty(){return lack().length?pen():0;},
    get base(){return base;},set base(v){base=Math.round(v);sig='';},
    kinds:IDS,KINDS,CLOTHES:CL,BOLT,shelters,roll,strike,give,sync:syncHp,
    next(){return setKind(roll());},owns(id){return!!D().own[id];},
    get left(){return left;},set left(v){left=v;},get grace(){return grace;},set grace(v){grace=v;},
    get missing(){return lack();},get tier(){return tier();},get exposed(){return exposed;},get indoors(){return indoors();},
    get bolts(){return bolts;},get bolt(){return bolt;},get warn(){return warn;},get vis(){return vis;},get flash(){return flash;},set flash(v){flash=v;}};
});
