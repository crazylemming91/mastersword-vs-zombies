/* Zombie-Goblin: trägt einen Geldsack, läuft vor dem Spieler weg, verliert bei jedem Treffer Gold
   und lässt beim Tod mit kleiner Chance sehr viele Münzen fallen. */
MVZ.mod('goblin',function(G){
  'use strict';
  const {HOOK,P}=G;
  // Werte je Welt (Vorschlag): Leben, Münzen pro Treffer, Münzen beim Tod, Jackpot
  const TIER=[{hp:150,hit:4,coins:40,xp:40,jack:1500},{hp:1200,hit:25,coins:400,xp:150,jack:15000},{hp:2500,hit:60,coins:900,xp:300,jack:40000}];
  const JACKPOT=.1,STAY=75;
  G.ZT.O={k:'O',name:'Zombie-Goblin',hp:150,dmg:0,roll:2,coins:40,xp:40,speed:5.3,flee:true,size:.72};
  G.ZCOLS.O={leg:[.3,.42,.16],arm:[.52,.7,.22],body:[.45,.3,.16],head:[.56,.76,.24]};
  G.ZFACES.O=(mesh,b,s,al)=>{
    const k=[.05,.05,.05],ear=[.5,.7,.2],sack=[.72,.56,.3],gold=[.96,.77,.19];
    mesh.box(b,-.17*s,1.74*s,.26*s,-.05*s,1.9*s,.275*s,[.98,.9,.3],al);mesh.box(b,.05*s,1.74*s,.26*s,.17*s,1.9*s,.275*s,[.98,.9,.3],al);
    mesh.box(b,-.13*s,1.78*s,.262*s,-.08*s,1.86*s,.28*s,k,al);mesh.box(b,.08*s,1.78*s,.262*s,.13*s,1.86*s,.28*s,k,al);
    mesh.box(b,-.12*s,1.58*s,.26*s,.12*s,1.64*s,.275*s,k,al);
    mesh.box(b,-.5*s,1.72*s,-.06*s,-.26*s,1.9*s,.06*s,ear,al);mesh.box(b,.26*s,1.72*s,-.06*s,.5*s,1.9*s,.06*s,ear,al);
    /* Geldsack auf dem Rücken */
    mesh.box(b,-.3*s,.85*s,-.62*s,.3*s,1.5*s,-.16*s,sack,al);mesh.box(b,-.14*s,1.5*s,-.48*s,.14*s,1.66*s,-.3*s,sack,al);
    mesh.box(b,-.1*s,1.1*s,-.635*s,.1*s,1.3*s,-.62*s,gold,al);mesh.box(b,-.08*s,1.64*s,-.44*s,.02*s,1.72*s,-.34*s,gold,al);
  };
  let timer=300,goblin=null;
  /* schäbiges Goblin-Lachen */
  function laugh(){for(let i=0;i<7;i++)setTimeout(()=>G.beep(i%2?520:690,.09,'sawtooth',.05,i%2?-120:-200),i*95);}
  const tier=()=>TIER[Math.min(TIER.length-1,G.S.world)];
  function spawn(){
    if(goblin&&!goblin.dead&&!(goblin.dying>0))return goblin;
    for(let i=0;i<40;i++){
      const x=G.rnd(4,G.WX-4),z=G.rnd(4,G.WZ-4);
      if(G.tileAt(x,z)!=='G'||G.inLager(x,z)||Math.hypot(x-P.x,z-P.z)<16)continue;
      const probe={x,z,y:0};G.collide(probe,.4,true);if(Math.hypot(probe.x-x,probe.z-z)>.05)continue;
      const t=tier();
      goblin=G.spawnFree('O',x,z,1,{hp:t.hp,max:t.hp,aggro:false,gob:true,left:STAY});
      G.toast('Du hörst ein schäbiges Lachen. Ein Zombie-Goblin mit Geldsack ist aufgetaucht!');laugh();
      return goblin;
    }
    return null;
  }
  HOOK.world.push(()=>{goblin=null;timer=G.rnd(180,360);});
  HOOK.reset.push(()=>{goblin=null;});
  HOOK.update.push(dt=>{
    if(goblin&&(goblin.dead||goblin.dying>0))goblin=null;
    if(goblin){goblin.left-=dt;
      if(goblin.left<=0){G.puff(goblin.x,1,goblin.z,[.5,.7,.2],12);goblin.dead=true;goblin=null;G.toast('Der Zombie-Goblin ist entkommen.');}
      return;}
    timer-=dt;if(timer<=0){timer=G.rnd(240,480);if(G.zombies.length<44)spawn();}
  });
  /* Bei jedem Treffer des Spielers fällt Gold aus dem Sack */
  HOOK.hurt.push((z,d,byPlayer)=>{
    if(!z.gob||!byPlayer)return;
    G.dropCoins(z.x+G.rnd(-.8,.8),z.z+G.rnd(-.8,.8),tier().hit*G.luck());
    G.puff(z.x,z.y+1,z.z,[.96,.77,.19],5);G.beep(1200,.06,'square',.03,300);
  });
  HOOK.kill.push((z,reward)=>{
    if(!z.gob)return;
    const t=tier();z.t={k:'O',name:'Zombie-Goblin',hp:t.hp,dmg:0,roll:2,coins:t.coins,xp:t.xp,speed:5.3,flee:true,size:.72};
    if(reward&&Math.random()<JACKPOT){
      for(let i=0;i<8;i++)G.dropCoins(z.x+G.rnd(-2,2),z.z+G.rnd(-2,2),t.jack/8);
      G.banner('Jackpot!');G.toast('Der Geldsack ist geplatzt. Sammle die Münzen ein!');G.SND.quest();
    }
  });
  HOOK.hud.push(st=>{if(goblin)st.push('Zombie-Goblin: noch '+Math.ceil(goblin.left)+' s, '+Math.round(Math.hypot(goblin.x-P.x,goblin.z-P.z))+' Blöcke entfernt');});
  G.shared.goblin={spawn,get current(){return goblin;},TIER};
});
