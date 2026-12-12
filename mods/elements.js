/* Elemente: Feuer, Eis und Blitz für das Schwert, dazu Element-Zombies ab Welt 2.
   Feuer schlägt Eis, Eis schlägt Blitz, Blitz schlägt Feuer: das passende Element macht doppelten Schaden, das gleiche nur halben.
   Element-Zombies leuchten in ihrer Farbe, haben etwas mehr Leben und treffen härter. Der Elementarwiderstand der Rüstung
   (Verstärken) schwächt ihre Treffer. Gekauft wird im Shop unter „Elemente“. Alle Zahlen sind Vorschläge. */
MVZ.mod('elements',function(G){
  'use strict';
  const {HOOK,P}=G;
  const EL={
    feuer:{name:'Feuer',col:[1,.45,.1],hex:'#ff7a1a',price:5000,beats:'eis',t:'Zombies fangen Feuer und brennen 3 Sekunden.'},
    eis:{name:'Eis',col:[.55,.85,1],hex:'#8fd8ff',price:5000,beats:'blitz',t:'Manchmal friert ein Zombie kurz ein.'},
    blitz:{name:'Blitz',col:[1,.95,.3],hex:'#ffe84a',price:20000,beats:'feuer',t:'Der Blitz springt auf zwei Zombies in der Nähe über.'}};
  const IDS=['feuer','eis','blitz'];
  const CFG={strong:2,weak:.5,zHp:1.3,zDmg:1.3,coins:1.5,
    chance:[0,.1,.2,.3,.3,.35],                  // Anteil Element-Zombies je Welt 1 bis 6
    pool:[[],['blitz','eis','feuer'],['eis','eis','blitz','feuer'],['feuer','feuer','eis','blitz'],['blitz','blitz','eis','feuer'],['feuer','feuer','blitz','eis']],
    burn:3,freeze:.8,freezeChance:.35,chain:2,chainR:4.5,chainK:.4};
  const data=()=>G.data('elements',{own:{},on:null,hint:{}});
  const sword=()=>{const d=data();return d.on&&d.own[d.on]?d.on:null;};
  const mult=(a,z)=>!a||!z?1:EL[a].beats===z?CFG.strong:a===z?CFG.weak:1;

  /* ---- Element-Zombies ---- */
  HOOK.zombie.push(z=>{
    if(z.elem!==undefined)return;z.elem=null;
    const w=G.S.world>=6&&G.W.main?5:G.S.world;if(w>=6||G.W.noReset||z.home.free||(z.t.size||1)>=1.8||z.dg)return;
    if(Math.random()>=(CFG.chance[w]||0))return;
    const p=CFG.pool[w];z.elem=p[Math.floor(Math.random()*p.length)];z.max*=CFG.zHp;z.hp*=CFG.zHp;
    const d=data();if(!d.hint[z.elem]&&Math.hypot(z.x-P.x,z.z-P.z)<16){d.hint[z.elem]=true;
      const e=EL[z.elem],good=IDS.find(k=>EL[k].beats===z.elem);G.toast('Ein '+e.name+'-Zombie! Mit einem '+EL[good].name+'-Schwert machst du doppelten Schaden.');}
  });
  HOOK.kill.push((z,reward)=>{if(reward&&z.elem)G.dropCoins(z.x,z.z,z.t.coins*(z.mul||1)*(CFG.coins-1));});
  HOOK.incoming.push((d,raw,src)=>{if(!src||!src.elem||raw)return;const r=Math.min(100,G.elemRes?G.elemRes():0);return d*CFG.zDmg*(1-r/200);});

  /* ---- Schwert mit Element ---- */
  let swingT=-1,zap=[];
  HOOK.attack.push(()=>{swingT=G.time;});
  HOOK.hurt.push((z,d,byPlayer,head,burn)=>{
    if(!byPlayer||burn||z.byBow||G.time!==swingT||G.sel!=='sword')return;
    const e=sword();if(!e)return;
    const m=mult(e,z.elem);
    if(m!==1){z.hp-=d*(m-1);if(m>1)G.floatText(z.x,z.y+2.9,z.z,'Doppelt!','hs');}
    if(z.hp<=0)return;
    if(e==='feuer')z.burn=Math.max(z.burn||0,CFG.burn);
    else if(e==='eis'){if(Math.random()<CFG.freezeChance){z.frozen=Math.max(z.frozen||0,CFG.freeze);G.puff(z.x,z.y+1.2,z.z,EL.eis.col,6);}}
    else if(e==='blitz'&&!z._chain){
      const near=G.zombies.filter(o=>o!==z&&o.dying<=0&&!o.dead&&Math.hypot(o.x-z.x,o.z-z.z)<CFG.chainR).sort((a,b)=>Math.hypot(a.x-z.x,a.z-z.z)-Math.hypot(b.x-z.x,b.z-z.z)).slice(0,CFG.chain);
      let from=z;for(const o of near){zap.push({a:[from.x,from.y+1.3,from.z],b:[o.x,o.y+1.3,o.z],t:.18});o._chain=true;
        G.hurtZombie(o,d*CFG.chainK*mult('blitz',o.elem),true,false);o._chain=false;from=o;}
      if(near.length)G.beep(1400,.12,'sawtooth',.03,-1100);}
  });

  /* ---- Zeichnen: Leuchtring um Element-Zombies, Blitze ---- */
  HOOK.render.push((dyn,dynT)=>{
    const t=G.time;
    for(const z of G.zombies){if(!z.elem||z.dying>0||z.dead||z.ghostT>0)continue;if(Math.abs(z.x-P.x)>40||Math.abs(z.z-P.z)>40)continue;
      const c=EL[z.elem].col,s=z.grow||1;dynT.box(null,z.x-.55*s,z.y+.03,z.z-.55*s,z.x+.55*s,z.y+.09,z.z+.55*s,c,.55);
      for(let i=0;i<3;i++){const a=t*2.4+i*2.094,r=.62*s,y=z.y+(.6+.5*Math.sin(t*3+i))*s;dyn.box(null,z.x+Math.cos(a)*r-.06,y-.06,z.z+Math.sin(a)*r-.06,z.x+Math.cos(a)*r+.06,y+.06,z.z+Math.sin(a)*r+.06,c);}}
    for(const q of zap){const n=5;let px=q.a[0],py=q.a[1],pz=q.a[2];
      for(let i=1;i<=n;i++){const k=i/n,x=q.a[0]+(q.b[0]-q.a[0])*k+(i<n?(Math.random()-.5)*.5:0),y=q.a[1]+(q.b[1]-q.a[1])*k+(i<n?(Math.random()-.5)*.5:0),z=q.a[2]+(q.b[2]-q.a[2])*k+(i<n?(Math.random()-.5)*.5:0);
        const mx=(px+x)/2,my=(py+y)/2,mz=(pz+z)/2,h=Math.max(Math.abs(x-px),Math.abs(z-pz))/2+.05;dynT.box(null,mx-h,my-.04,mz-h,mx+h,my+.04,mz+h,[1,1,.6],.8);px=x;py=y;pz=z;}}
  });
  HOOK.update.push(dt=>{if(zap.length){for(const q of zap)q.t-=dt;zap=zap.filter(q=>q.t>0);}});
  /* Funken an der Klinge in der Ego-Ansicht */
  HOOK.hand.push((mesh,sw)=>{const e=sword();if(!e||G.sel!=='sword')return;const c=EL[e].col,t=G.time;
    for(let i=0;i<3;i++){const y=-.25+((t*1.7+i*.33)%1)*.75,x=.62+Math.sin(t*9+i*2)*.05,z=-1.3+Math.cos(t*7+i)*.05;mesh.box(null,x-.018,y-.018,z-.018,x+.018,y+.018,z+.018,c);}});
  HOOK.hud.push(st=>{const e=sword();if(e&&G.sel==='sword')st.push(EL[e].name+'-Schwert');});

  /* ---- Shop ---- */
  G.shopTab({id:'elements',label:'Elemente',render(){
    const d=data(),on=sword();let h=G.grp('Gib deinem Schwert ein Element. Feuer schlägt Eis, Eis schlägt Blitz, Blitz schlägt Feuer.');
    h+=G.row(false,'','So geht es','Gegen den passenden Element-Zombie macht dein Schwert doppelten Schaden, gegen den gleichen nur halben. Element-Zombies leuchten in ihrer Farbe.','');
    for(const k of IDS){const e=EL[k],own=!!d.own[k],c=G.cp(e.price),vs=EL[e.beats].name;
      h+=G.row(on===k,G.swt(e.hex),e.name+'-Schwert','Stark gegen '+vs+'-Zombies. '+e.t,own?G.act(on===k?'Aktiv':'Benutzen','el:use:'+k,on===k):G.price(c)+G.btn('Kaufen','el:buy:'+k,c));}
    if(on)h+=G.row(false,G.swt('#8d9296'),'Ohne Element','Dein Schwert ganz normal.',G.act('Benutzen','el:off'));
    return h;}});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='el')return false;const d=data();
    if(a[1]==='buy'){const e=EL[a[2]];if(e&&!d.own[a[2]]&&G.pay(G.cp(e.price))){d.own[a[2]]=true;d.on=a[2];G.toast('Dein Schwert hat jetzt '+e.name+'!');}}
    else if(a[1]==='use'&&d.own[a[2]]){d.on=a[2];G.SND.buy();}
    else if(a[1]==='off'){d.on=null;G.SND.buy();}
    return true;});
  if(G.achDef){G.achDef('el_all','Elementmeister','Besitze Feuer, Eis und Blitz für dein Schwert',()=>IDS.every(k=>data().own[k]),3);}

  G.shared.elements={EL,CFG,mult,get on(){return sword();},give(k){const d=data();if(EL[k]){d.own[k]=true;d.on=k;}},setOn(k){data().on=k;}};
});
