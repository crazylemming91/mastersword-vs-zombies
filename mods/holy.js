/* Heilige Zombie-Drops und der Strahl des Masterswords (Ideen des Erfinders).
   1. Heiliger Zombie-Segen: 30 Sekunden ganz unverwundbar.
   2. Heiliges Zombie-Kruzifix: 30 Sekunden mehr Schaden, steigt alle 5 Sekunden um weitere +100 %
      (0-5 s: +100 %, 5-10 s: +200 % ... 25-30 s: +600 %, Vorschlag).
   Beide lassen Zombies nur sehr selten fallen. Aufheben startet die Wirkung sofort.
   3. Mastersword: Bei vollen Herzen schießt jeder Schlag zusätzlich einen Strahl. Er fliegt gerade und richtet 25 % des Waffenschadens an.
   Alle Zahlen sind Vorschläge. Für Tests: G.shared.holy */
MVZ.mod('holy',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const CFG={t:30,step:5,stepAdd:1,chance:.0008,bossChance:.05,beamPct:.25,beamSpeed:30,beamRange:26,beamR:.9};   // Vorschlag: etwa 1 von 1250 Zombies je Buff
  const KIND={segen:{name:'Heiliger Zombie-Segen',txt:'30 Sekunden unverwundbar',col:'#fff3b0',col2:'#ffd84a'},
              kreuz:{name:'Heiliges Zombie-Kruzifix',txt:'30 Sekunden immer mehr Schaden',col:'#ffcf3a',col2:'#b8860b'}};
  const data=()=>G.data('holy',{got:{segen:0,kreuz:0},beams:0});
  const act={segen:0,kreuz:0};          // Restzeit in Sekunden (nicht gespeichert, Buffs enden beim Neuladen)
  const crossMul=()=>{if(act.kreuz<=0)return 1;const run=CFG.t-act.kreuz;return 1+CFG.stepAdd*(1+Math.floor(Math.min(CFG.t-.001,run)/CFG.step));};
  function start(k){if(!KIND[k])return false;act[k]=CFG.t;const d=data();d.got[k]=(d.got[k]|0)+1;
    G.banner(KIND[k].name+'!');G.toast(KIND[k].name+': '+KIND[k].txt+'.');
    {const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);G.puff(P.x+fx*3.2,.4,P.z+fz*3.2,G.hex(KIND[k].col2),10);}G.beep(660,.12,'triangle',.06);setTimeout(()=>G.beep(880,.12,'triangle',.06),120);setTimeout(()=>G.beep(1320,.3,'triangle',.06),240);
    sig='';return true;}
  /* Drops */
  HOOK.kill.push((z,reward)=>{if(!reward||z.net)return;const boss=!!(z.boss||(z.t&&z.t.boss));
    for(const k of['segen','kreuz'])if(Math.random()<(boss?CFG.bossChance:CFG.chance)){G.dropItem(z.x+(k==='kreuz'?.6:-.6),z.z,{k:'holy',id:k});break;}});
  HOOK.takeItem.push((it,x,z)=>{if(it.k!=='holy')return undefined;start(it.id);return true;});
  HOOK.dropDraw.push((d,dyn,dynT)=>{if(!d.it||d.it.k!=='holy')return false;const K=KIND[d.it.id];if(!K)return true;
    const y=(d.gy||0)+.6+.12*Math.sin(G.time*2.5),b=M.mul(M.tr(d.x,y,d.z),M.ry(G.time*1.8)),c=G.hex(K.col),c2=G.hex(K.col2);
    if(d.it.id==='kreuz'){dyn.box(b,-.06,-.35,-.06,.06,.45,.06,c);dyn.box(b,-.25,.12,-.06,.25,.24,.06,c);dyn.box(b,-.03,-.05,.06,.03,.05,.08,[1,1,1]);}
    else{dyn.box(b,-.12,-.12,-.12,.12,.12,.12,c);for(const s of[-1,1]){const w=M.mul(b,M.rz(s*(.4+.25*Math.sin(G.time*6))));dyn.box(w,s*.12,-.04,-.03,s*.5,.1,.03,[1,1,1]);}
      dyn.box(b,-.2,.3,-.2,.2,.34,.2,c2);}
    if(dynT)dynT.box(null,d.x-.4,(d.gy||0)+.02,d.z-.4,d.x+.4,(d.gy||0)+1.4,d.z+.4,[c2[0],c2[1],c2[2],.18]);
    return true;});
  /* Wirkung */
  HOOK.incoming.push(()=>act.segen>0?0:undefined);
  let fxT=0;
  HOOK.update.push(dt=>{
    if(act.kreuz>0)MOD.pDmg*=crossMul();
    if(G.state!=='play')return;
    const was=act.kreuz>0?crossMul():0;
    for(const k in act)if(act[k]>0){act[k]=Math.max(0,act[k]-dt);if(act[k]===0){G.toast(KIND[k].name+' ist vorbei.');sig='';}}
    if(act.kreuz>0&&crossMul()!==was&&was){G.floatText(P.x,2.6,P.z,'Schaden +'+Math.round((crossMul()-1)*100)+' %','xp');G.beep(400+crossMul()*80,.1,'square',.04);}
    fxT-=dt;if(fxT<=0&&(act.segen>0||act.kreuz>0)){fxT=.35;const k=act.segen>0?'segen':'kreuz';{const an=G.rnd(0,6.283);G.puff(P.x+Math.cos(an)*1.1,P.y+G.rnd(.05,.4),P.z+Math.sin(an)*1.1,G.hex(KIND[k].col2),1);}}
    beamsUpdate(dt);drawBadge();
  });
  HOOK.respawn.push(()=>{act.segen=0;act.kreuz=0;sig='';});
  HOOK.reset.push(()=>{beams.length=0;});
  HOOK.hud.push(st=>{if(act.segen>0)st.push('Segen: unverwundbar '+Math.ceil(act.segen)+' s');if(act.kreuz>0)st.push('Kruzifix: Schaden +'+Math.round((crossMul()-1)*100)+' % · '+Math.ceil(act.kreuz)+' s');});
  /* Anzeige unter dem Leben */
  G.css('#holyB{display:flex;gap:6px;margin-top:4px}#holyB[hidden]{display:none}#holyB span{background:rgba(0,0,0,.55);border:2px solid #000;padding:1px 6px;font-size:12px;color:#fff;white-space:nowrap}'+
    '#holyB .s{border-color:#ffd84a;box-shadow:0 0 8px #ffd84a}#holyB .k{border-color:#ffcf3a;color:#ffe28a;box-shadow:0 0 8px #ff9a2a}body.touch #holyB span{font-size:10px}');
  const who=document.getElementById('who'),badge=document.createElement('div');badge.id='holyB';badge.hidden=true;if(who)who.appendChild(badge);
  let sig='';
  function drawBadge(){const k=(act.segen>0?Math.ceil(act.segen):0)+'|'+(act.kreuz>0?Math.ceil(act.kreuz)+'.'+crossMul():0);if(k===sig)return;sig=k;
    let h='';if(act.segen>0)h+='<span class="s">✦ Segen '+Math.ceil(act.segen)+' s</span>';if(act.kreuz>0)h+='<span class="k">✚ Schaden ×'+crossMul()+' · '+Math.ceil(act.kreuz)+' s</span>';
    badge.innerHTML=h;badge.hidden=!h;}

  /* ================= Mastersword-Strahl ================= */
  const beams=[];
  const masterIdx=()=>{const i=G.SWORDS.findIndex(s=>s.name==='Mastersword');return i;};
  const fullHp=()=>G.S.hp>=G.maxHp()-.5;
  function canBeam(){const S=G.S;return S.hot[S.sel]==='sword'&&!S.disarmed&&S.sword===masterIdx()&&fullHp();}
  HOOK.attack.push(dmg=>{if(!canBeam())return;
    const cp=Math.cos(P.pitch),dx=Math.sin(P.yaw)*cp,dy=Math.sin(P.pitch),dz=-Math.cos(P.yaw)*cp;
    beams.push({x:P.x+dx*.8,y:P.y+1.35+dy*.8,z:P.z+dz*.8,dx,dy,dz,d:0,dmg:dmg*CFG.beamPct,hit:new Set()});
    data().beams=(data().beams|0)+1;G.beep(1200,.12,'sine',.04,-500);});
  function beamsUpdate(dt){
    for(let i=beams.length-1;i>=0;i--){const b=beams[i],st=CFG.beamSpeed*dt,n=4;let dead=false;
      for(let s=0;s<n&&!dead;s++){b.x+=b.dx*st/n;b.y+=b.dy*st/n;b.z+=b.dz*st/n;b.d+=st/n;
        if(b.d>CFG.beamRange||b.x<0||b.z<0||b.x>G.WX||b.z>G.WZ||b.y<G.groundAt(b.x,b.z)-.2){dead=true;break;}
        for(const so of G.solids){if(so.dead||so.zOnly||!so.opaque||b.y>=so.top||b.x<so.x0||b.x>so.x1||b.z<so.z0||b.z>so.z1)continue;dead=true;break;}
        if(dead)break;
        for(const z of G.zombies){if(z.dead||z.dying>0||b.hit.has(z))continue;const zs=(z.grow||1)*((z.t&&z.t.size)||1);
          if(b.y<z.y-.2||b.y>z.y+2.1*zs||Math.hypot(b.x-z.x,b.z-z.z)>CFG.beamR*Math.max(1,zs))continue;
          b.hit.add(z);G.hurtZombie(z,b.dmg,true,false);G.puff(z.x,z.y+1.2,z.z,[.6,.85,1],8);dead=true;break;}}
      if(dead){G.puff(b.x,b.y,b.z,[.7,.9,1],6);beams.splice(i,1);}}
  }
  HOOK.render.push((dyn,dynT)=>{
    for(const b of beams){const m=M.mul(M.tr(b.x,b.y,b.z),M.mul(M.ry(Math.atan2(b.dx,b.dz)),M.rx(-Math.atan2(b.dy,Math.hypot(b.dx,b.dz)))));
      dyn.box(m,-.06,-.06,-.6,.06,.06,.6,[.85,.95,1]);if(dynT){dynT.box(m,-.22,-.22,-.9,.22,.22,.9,[.45,.75,1,.35]);dynT.box(m,-.5,-.05,-.3,.5,.05,.3,[.7,.85,1,.3]);}}
  });

  if(G.achDef){G.achDef('ho_segen','Gesegnet','Finde einen Heiligen Zombie-Segen',()=>data().got.segen>0,2);
    G.achDef('ho_kreuz','Heilige Kraft','Finde ein Heiliges Zombie-Kruzifix',()=>data().got.kreuz>0,2);
    G.achDef('ho_beam','Strahlen-Held','Schieß 100 Strahlen mit dem Mastersword',()=>(data().beams|0)>=100,2);}
  G.shared.holy={CFG,KIND,data,start,act,crossMul,canBeam,get beams(){return beams;},masterIdx};
});
