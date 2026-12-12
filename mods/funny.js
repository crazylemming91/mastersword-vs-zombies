/* Lustige Zombies: Ab und zu ist ein Zombie aus dem Spawner ein Spaßvogel (gleich stark wie seine Sorte):
   - Rückwärts-Rudi läuft immer rückwärts und dreht dir den Hintern zu.
   - Nies-Norbert hat eine rote Nase. Bei Treffern niest er manchmal und verliert dabei Münzen.
   - Hüpf-Hilde hüpft die ganze Zeit wie ein Flummi.
   Namen und Zahlen sind Vorschläge. */
MVZ.mod('funny',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const KINDS={
    rw:{name:'Rückwärts-Rudi',t:'Läuft immer rückwärts.'},
    sneeze:{name:'Nies-Norbert',t:'Niest bei Treffern und verliert Münzen.'},
    hop:{name:'Hüpf-Hilde',t:'Hüpft wie ein Flummi.'}};
  const IDS=Object.keys(KINDS);
  const CFG={chance:.05,sneeze:.4,sneezeCoins:.6,hopH:1.1,hopT:.55};
  const data=()=>G.data('funny',{seen:{},sneezes:0,kills:0});
  HOOK.zombie.push((z,dt)=>{
    if(z.funny===undefined){z.funny=null;
      if(G.S.world>=6&&!G.W.main)return;if(z.home.free||(z.t.size||1)>=1.5||z.dg||z.elem)return;
      if(Math.random()<CFG.chance){z.funny=IDS[Math.floor(Math.random()*IDS.length)];z.fT=Math.random()*3;}}
    if(!z.funny)return;
    z.fT+=dt;
    if(z.funny==='rw'){const mx=z.x-(z.fx===undefined?z.x:z.fx),mz=z.z-(z.fz===undefined?z.z:z.fz);if(Math.hypot(mx,mz)>.001)z.yaw=Math.atan2(mx,mz)+Math.PI;}
    else if(z.funny==='hop'){const ph=(z.fT%CFG.hopT)/CFG.hopT;z.y=G.groundAt(z.x,z.z)+Math.max(0,Math.sin(ph*Math.PI))*CFG.hopH;if(ph<.08&&!z.landed){z.landed=true;if(Math.hypot(z.x-P.x,z.z-P.z)<14)G.beep(220,.06,'sine',.02,180);}else if(ph>.5)z.landed=false;}
    z.fx=z.x;z.fz=z.z;
    if(!z.fSeen&&Math.hypot(z.x-P.x,z.z-P.z)<12){z.fSeen=true;const d=data();G.floatText(z.x,z.y+2.9,z.z,KINDS[z.funny].name,'gain');
      if(!d.seen[z.funny]){d.seen[z.funny]=true;G.toast('Ein lustiger Zombie: '+KINDS[z.funny].name+'! '+KINDS[z.funny].t);}}
  });
  HOOK.hurt.push((z,d,byPlayer,head,burn)=>{
    if(z.funny!=='sneeze'||!byPlayer||burn||z.dying>0||z.hp<=0)return;
    if(Math.random()>=CFG.sneeze)return;
    const c=Math.max(1,Math.round(z.t.coins*(z.mul||1)*CFG.sneezeCoins));G.dropCoins(z.x+(Math.random()-.5),z.z+(Math.random()-.5),c);
    G.floatText(z.x,z.y+3.1,z.z,'Hatschi!','hs');G.puff(z.x+Math.sin(z.yaw)*.4,z.y+1.7,z.z+Math.cos(z.yaw)*.4,[.85,.95,.85],10);
    G.noise(.25,.12,2500);G.beep(700,.08,'triangle',.03,-400);z.frozen=Math.max(z.frozen||0,.6);data().sneezes++;
  });
  HOOK.kill.push((z,reward)=>{if(reward&&z.funny)data().kills++;});
  HOOK.render.push(dyn=>{
    for(const z of G.zombies){if(z.funny!=='sneeze'||z.dying>0||z.dead)continue;if(Math.abs(z.x-P.x)>40||Math.abs(z.z-P.z)>40)continue;
      const s=(z.grow||1)*(z.t.size||1),b=M.mul(M.tr(z.x,z.y,z.z),M.ry(z.yaw));dyn.box(b,-.07*s,1.66*s,.25*s,.07*s,1.8*s,.38*s,[.92,.18,.15]);}
  });
  if(G.achDef){G.achDef('fun_all','Spaßvögel','Triff alle drei lustigen Zombies',()=>IDS.every(k=>data().seen[k]),2);
    G.achDef('fun_sneeze','Gesundheit!','Bring Nies-Norbert 10-mal zum Niesen',()=>data().sneezes>=10,1);}
  G.shared.funny={KINDS,CFG,make(z,k){z.funny=k;z.fT=0;return z;},data};
});
