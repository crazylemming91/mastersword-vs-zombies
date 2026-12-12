/* Geheimnisse: In jeder Welt 1 bis 6 liegen zwei versteckte Truhen (man sieht sie erst von nahem, ab und zu glitzern sie),
   ein rissiger Felsen, den nur die Spitzhacke aufbricht (darin eine große Truhe), und Zombies lassen selten eine Schatzkarte
   fallen. Die Karte zeigt ein X in der Welt, dort gräbt man einen Schatz aus. Die Plätze sucht der Mod selbst
   (über den Abbau-Mod, damit kein Weg versperrt wird). Alle Zahlen sind Vorschläge. */
MVZ.mod('secrets',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const hyp=Math.hypot,TAU=Math.PI*2;
  const CFG={chests:2,base:[300,2500,15000,80000,300000,1200000],see:9,glint:28,rockHits:3,rockMul:3,mapMul:1.5,mapChance:.01,seed:[11,23,37,41,53,67]};
  const data=()=>G.data('secrets',{found:{},rocks:{},map:null,dug:0,chests:0,broke:0});
  const hidden=()=>G.S.world>=6||G.W.noReset;
  let spots={},openAnim={},rockHit={},glintT=0,prevSwing=0;

  function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  /* Freie Plätze: zuerst über den Abbau-Mod (versperrt nie einen Weg), sonst einfache Suche */
  function freeSpots(w,seed,n){
    let out=[];const mn=G.shared.mining;
    try{if(mn&&mn.findSpots){const nodes=mn.nodes||[];out=mn.findSpots(w,seed).filter(s=>!nodes.some(o=>hyp(o.x-s.x,o.z-s.z)<3.2));}}catch(e){out=[];}
    if(out.length<n){const R=rng(seed*131+w);
      for(let i=0;i<4000&&out.length<n;i++){const x=6+R()*(G.WX-12),z=6+R()*(G.WZ-12);
        if(G.inLager(x,z)||hyp(Math.max(0,x-28),Math.max(0,52-z))<8)continue;
        let ok=true;for(let dx=-1.5;dx<=1.5&&ok;dx+=.75)for(let dz=-1.5;dz<=1.5&&ok;dz+=.75){if(G.tileAt(x+dx,z+dz)!=='G'||G.groundAt(x+dx,z+dz)!==0)ok=false;}
        if(!ok)continue;for(const s of G.solids)if(!s.dead&&x>s.x0-2&&x<s.x1+2&&z>s.z0-2&&z<s.z1+2){ok=false;break;}
        if(!ok)continue;for(const sp of G.spawners)if(hyp(sp.x-x,sp.z-z)<5){ok=false;break;}
        if(ok&&!out.some(o=>hyp(o.x-x,o.z-z)<10))out.push({x,z});}}
    return out.slice(0,n);
  }
  function plan(w){
    if(spots[w])return spots[w];
    const s=freeSpots(w,CFG.seed[w]||7,CFG.chests+1).map(p=>({x:p.x,z:p.z}));
    const res={chests:s.slice(0,CFG.chests),rock:s[CFG.chests]||null};
    spots[w]=res;return res;
  }
  const keyC=(w,i)=>w+':'+i;

  /* ---- Belohnungen ---- */
  function loot(mul,x,z,big){
    const w=Math.min(5,G.S.world),c=Math.round(CFG.base[w]*mul);G.dropCoins(x,z+1,c);
    if(G.shared.scrolls&&Math.random()<(big?1:.5))G.dropItem(x,z+1,{k:'scroll',kind:big?'gold':'loot'});
    if(G.shared.forge&&(big||Math.random()<.3))G.dropItem(x,z+1,{k:'stone',w:Math.random()<.5?'w':'a'});
    if(Math.random()<.6)G.dropItem(x,z+1,{k:'food',id:w>=2?'steak':'brot'});
    G.puff(x,1,z,[1,.85,.3],26);G.beep(660,.1,'triangle',.05);setTimeout(()=>G.beep(990,.12,'triangle',.05),100);setTimeout(()=>G.beep(1320,.25,'triangle',.05),200);
    return c;
  }

  /* ---- Hindernis Felsen und Dinge zum Benutzen ---- */
  let rockSolid=null;
  HOOK.solids.push((add,w)=>{rockSolid=null;if(w>=6)return;const p=spots[w];if(!p||!p.rock||data().rocks[w])return;
    const r=p.rock;rockSolid=add(r.x-.8,r.z-.8,r.x+.8,r.z+.8,2.2,{opaque:true,secret:true});});
  const IT_CH=[0,1].map(i=>({id:'secretChest'+i,x:-999,z:-999,r:1.9,txt:'Rechtsklick: Truhe öffnen',tt:'Antippen: Truhe öffnen',use(){openChest(i);}}));
  const IT_ROCK={id:'secretRock',x:-999,z:-999,r:2.4,txt:'Rechtsklick: Riss ansehen',tt:'Antippen: Riss ansehen',use(){rockUse();}};
  const IT_MAP={id:'secretDig',x:-999,z:-999,r:1.8,txt:'Rechtsklick: Schatz ausgraben',tt:'Antippen: Schatz ausgraben',use(){dig();}};
  HOOK.interact.push(()=>[IT_CH[0],IT_CH[1],IT_ROCK,IT_MAP]);
  function place(){
    const w=G.S.world,d=data();for(const it of IT_CH)it.x=it.z=-999;IT_ROCK.x=IT_ROCK.z=-999;IT_MAP.x=IT_MAP.z=-999;
    if(hidden())return;const p=plan(w);
    p.chests.forEach((c,i)=>{if(!d.found[keyC(w,i)]&&IT_CH[i]){IT_CH[i].x=c.x;IT_CH[i].z=c.z;}});
    if(p.rock&&!d.rocks[w]){IT_ROCK.x=p.rock.x;IT_ROCK.z=p.rock.z+1.1;}
    if(d.map&&d.map.w===w){IT_MAP.x=d.map.x;IT_MAP.z=d.map.z;}
  }
  HOOK.world.push(w=>{openAnim={};rockHit={};if(w>=6||G.W.noReset){place();return;}
    const had=!!spots[w];plan(w);
    if(!had&&spots[w].rock&&!data().rocks[w]){const r=spots[w].rock;rockSolid={x0:r.x-.8,z0:r.z-.8,x1:r.x+.8,z1:r.z+.8,top:2.2,opaque:true,secret:true};G.solids.push(rockSolid);G.refresh();}
    place();});
  HOOK.start.push(place);

  function openChest(i){
    const w=G.S.world,d=data(),k=keyC(w,i),c=plan(w).chests[i];if(!c||d.found[k])return;
    d.found[k]=true;d.chests++;openAnim[k]=G.time;const n=loot(1,c.x,c.z,false);
    try{G.SND.chest&&G.SND.chest(1);}catch(e){}G.banner('Geheime Truhe!');G.toast('Du hast eine versteckte Truhe gefunden! '+G.fmt(n)+' Münzen.');place();G.save();
  }
  const hasPick=()=>{try{return G.S.hot.indexOf('pick')>=0||(G.S.mods.mining&&G.S.mods.mining.pick>=0);}catch(e){return false;}};
  function rockUse(){
    if(!hasPick()){G.toast('Ein Felsen mit einem tiefen Riss. Mit einer Spitzhacke kannst du ihn aufschlagen. Spitzhacken gibt es an der Werkbank.');return;}
    if(G.sel!=='pick'){const i=G.S.hot.indexOf('pick');if(i>=0){G.S.sel=i;G.resetSig();}}
    hitRock();
  }
  function hitRock(){
    const w=G.S.world,d=data(),p=plan(w);if(!p.rock||d.rocks[w])return;
    rockHit[w]=(rockHit[w]||0)+1;P.swing=.0001;G.puff(p.rock.x,1.2,p.rock.z,[.55,.55,.58],10);G.noise(.12,.12,600);G.beep(140,.1,'square',.04,-40);
    if(G.shared.feel)G.shared.feel.kick(.18);
    if(rockHit[w]<CFG.rockHits){G.floatText(p.rock.x,2.6,p.rock.z,'Knack! ('+rockHit[w]+'/'+CFG.rockHits+')','dmg');return;}
    d.rocks[w]=true;d.broke++;if(rockSolid){rockSolid.dead=true;G.refresh();}
    G.puff(p.rock.x,1,p.rock.z,[.55,.55,.58],40);G.banner('Geheimversteck!');
    const n=loot(CFG.rockMul,p.rock.x,p.rock.z,true);G.toast('Im Felsen war eine große Truhe versteckt: '+G.fmt(n)+' Münzen und mehr!');place();G.save();
  }
  function dig(){
    const d=data(),m=d.map;if(!m||m.w!==G.S.world)return;
    d.map=null;d.dug++;G.puff(m.x,.3,m.z,[.45,.32,.18],30);G.noise(.3,.12,400);
    const n=loot(CFG.mapMul,m.x,m.z,false);G.banner('Schatz!');G.toast('Du hast den Schatz ausgegraben: '+G.fmt(n)+' Münzen!');place();G.save();
  }

  /* ---- Schatzkarten ---- */
  HOOK.kill.push((z,reward)=>{
    if(!reward||hidden()||z.home.free)return;const d=data();
    if(d.map||Math.random()>=CFG.mapChance*G.MOD.drop)return;
    G.dropItem(z.x,z.z,{k:'tmap'});
  });
  HOOK.takeItem.push(it=>{
    if(it.k!=='tmap')return undefined;const d=data();
    if(d.map){G.addCoins(50);G.toast('Du hast schon eine Schatzkarte. Diese tauschst du gegen 50 Münzen.');return true;}
    const w=G.S.world,s=freeSpots(w,Math.floor(Math.random()*1e6),1)[0];if(!s)return true;
    d.map={w,x:s.x,z:s.z};place();G.SND.quest();G.banner('Schatzkarte!');G.toast('Eine Schatzkarte! Folge dem Pfeil bei „Was jetzt?“. Das X liegt in Welt '+(w+1)+'.');
    return true;
  });
  HOOK.dropDraw.push((d,dyn)=>{if(d.it.k!=='tmap')return false;const t=G.time,m=M.mul(M.tr(d.x,.45+.06*Math.sin(t*3),d.z),M.ry(t*1.5));
    dyn.box(m,-.26,-.18,-.02,.26,.18,.02,[.93,.85,.62]);dyn.box(m,-.06,-.06,-.03,.06,.06,.03,[.8,.15,.12]);dyn.box(m,-.3,-.2,-.01,-.24,.2,.01,[.6,.45,.25]);dyn.box(m,.24,-.2,-.01,.3,.2,.01,[.6,.45,.25]);return true;});
  HOOK.mini.push((c,w)=>{const m=data().map;if(!m||m.w!==G.S.world)return;const x=w(m.x),z=w(m.z);c.strokeStyle='#e0453c';c.lineWidth=2;c.beginPath();c.moveTo(x-4,z-4);c.lineTo(x+4,z+4);c.moveTo(x+4,z-4);c.lineTo(x-4,z+4);c.stroke();});

  /* ---- Zeichnen ---- */
  function chest(dyn,x,z,yaw,open,s){
    const b=M.mul(M.tr(x,0,z),M.ry(yaw)),br=[.45,.27,.12],dk=[.3,.17,.07],gd=[.96,.77,.19];
    dyn.box(b,-.45*s,0,-.3*s,.45*s,.42*s,.3*s,br);dyn.box(b,-.47*s,.15*s,-.32*s,.47*s,.21*s,.32*s,gd);dyn.box(b,-.07*s,.22*s,.3*s,.07*s,.36*s,.34*s,gd);
    const lid=open?M.mul(b,M.mul(M.tr(0,.42*s,-.3*s),M.rx(-1.1))):M.mul(b,M.tr(0,.42*s,-.3*s));
    dyn.box(lid,-.45*s,0,0,.45*s,.18*s,.6*s,dk);dyn.box(lid,-.47*s,.05*s,.02*s,.47*s,.11*s,.62*s,gd);
  }
  HOOK.render.push((dyn,dynT)=>{
    if(hidden())return;const w=G.S.world,d=data(),p=spots[w];if(!p)return;const t=G.time;
    p.chests.forEach((c,i)=>{const k=keyC(w,i),dd=hyp(c.x-P.x,c.z-P.z);
      if(d.found[k]){if(openAnim[k]!==undefined&&t-openAnim[k]<20)chest(dyn,c.x,c.z,i*1.3,true,1);return;}
      if(dd<CFG.see)chest(dyn,c.x,c.z,i*1.3,false,1);});
    if(p.rock&&!d.rocks[w]){const r=p.rock,hits=rockHit[w]||0,g=[1,1,1],g2=[.85,.85,.88],k=[.12,.12,.13];
      dyn.box(null,r.x-.8,0,r.z-.8,r.x+.8,1.8,r.z+.8,g,1,G.T_STEIN);dyn.box(null,r.x-.6,1.8,r.z-.6,r.x+.5,2.2,r.z+.55,g2,1,G.T_STEIN);
      // Risse (auf allen vier Seiten), werden mit jedem Schlag länger
      const L=.5+hits*.4;for(const sd of[[0,-.81],[0,.81],[-.81,0],[.81,0]]){const ax=sd[0]===0,cx=r.x+sd[0],cz=r.z+sd[1];
        for(let j=0;j<5;j++){const y=.3+j*.3*L,o=(j%2?.12:-.08);if(y>1.75)break;
          if(ax)dyn.box(null,cx+o-.05,y,cz-.02,cx+o+.05,y+.32,cz+.02,k);else dyn.box(null,cx-.02,y,cz+o-.05,cx+.02,y+.32,cz+o+.05,k);}}}
    const m=d.map;if(m&&m.w===w&&hyp(m.x-P.x,m.z-P.z)<40){const a=.5+.3*Math.sin(t*4),r=[.85,.15,.12],y=G.groundAt(m.x,m.z)+.03;
      dyn.box(M.mul(M.tr(m.x,y,m.z),M.ry(.785)),-.7,0,-.1,.7,.06,.1,r);dyn.box(M.mul(M.tr(m.x,y,m.z),M.ry(-.785)),-.7,0,-.1,.7,.06,.1,r);
      dynT.box(null,m.x-.06,y,m.z-.06,m.x+.06,y+6,m.z+.06,[1,.5,.4],a*.5);}
  });
  HOOK.update.push(dt=>{
    if(hidden())return;const w=G.S.world,d=data(),p=spots[w];if(!p)return;
    glintT-=dt;if(glintT<=0){glintT=2.6;p.chests.forEach((c,i)=>{if(d.found[keyC(w,i)])return;const dd=hyp(c.x-P.x,c.z-P.z);if(dd<CFG.glint&&dd>3)G.puff(c.x,.6,c.z,[1,.92,.45],2);});}
    // Spitzhacke schwingen am Felsen
    const sw=P.swing;if(G.sel==='pick'&&prevSwing===0&&sw>0&&p.rock&&!d.rocks[w]){const r=p.rock,dx=r.x-P.x,dz=r.z-P.z,dd=hyp(dx,dz);
      if(dd<3.2&&(dx*Math.sin(P.yaw)-dz*Math.cos(P.yaw))/dd>.4)hitRock();}
    prevSwing=sw;
  });
  HOOK.hud.push(st=>{const m=data().map;if(m&&!hidden()&&m.w!==G.S.world&&G.time%20<6)st.push('Deine Schatzkarte gehört zu Welt '+(m.w+1));});

  if(G.achDef){
    G.achDef('sc_chest','Schatzsucher','Finde 3 versteckte Truhen',()=>data().chests>=3,2);
    G.achDef('sc_all','Meisterdetektiv','Finde alle 12 versteckten Truhen',()=>data().chests>=12,5);
    G.achDef('sc_rock','Felsbrecher','Brich einen rissigen Felsen auf',()=>data().broke>=1,2);
    G.achDef('sc_map','Kartenleser','Grab 3 Schätze mit einer Schatzkarte aus',()=>data().dug>=3,3);
  }
  G.shared.secrets={CFG,plan,get spots(){return spots;},data,openChest,hitRock,dig,
    giveMap(){const w=G.S.world,s=freeSpots(w,Math.floor(Math.random()*1e6),1)[0];if(s){data().map={w,x:s.x,z:s.z};place();}return data().map;},
    goal(){const m=data().map;if(!m||hidden())return null;if(m.w!==G.S.world)return null;return{txt:'Grab den Schatz aus. Folge der Schatzkarte zum roten X',x:m.x,z:m.z};}};
});
