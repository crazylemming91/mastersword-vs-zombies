/* Geräusche der Umgebung: Vögel am Tag, Uhu und Grillen in der Nacht, dumpfes Grollen bei Blutmond. */
MVZ.mod('ambient',function(G){
  'use strict';
  let t=4,calls=0;
  const clock=()=>G.shared.clock||null;
  function bird(){const n=2+Math.floor(Math.random()*4),f=G.rnd(2300,3600);for(let i=0;i<n;i++)setTimeout(()=>G.beep(f*G.rnd(.92,1.12),G.rnd(.05,.1),'sine',.016,G.rnd(-500,700)),i*G.rnd(95,150));}
  function owl(){G.beep(340,.26,'sine',.03,-45);setTimeout(()=>G.beep(305,.5,'sine',.03,-55),390);}
  function crickets(){for(let i=0;i<6;i++)setTimeout(()=>G.beep(4300,.03,'sine',.007),i*55);}
  function bubbles(){const n=3+Math.floor(Math.random()*4);for(let i=0;i<n;i++)setTimeout(()=>G.beep(G.rnd(500,900),.05,'sine',.012,G.rnd(300,700)),i*G.rnd(70,130));}
  function drone(){G.beep(58,1.6,'sawtooth',.03,-12);}
  G.HOOK.update.push(dt=>{
    t-=dt;if(t>0)return;calls++;
    const c=clock();
    if(G.W&&(G.W.uw||G.W.abyss)){bubbles();t=G.rnd(5,12);return;}   // unter Wasser: keine Vögel, nur Blubbern
    if(c&&c.bloodMoon){drone();t=G.rnd(6,12);}
    else if(c&&c.night){if(Math.random()<.4)owl();else crickets();t=G.rnd(4,11);}
    else{bird();t=G.rnd(3,9);}
  });
  G.shared.ambient={get calls(){return calls;},bird,owl,crickets,drone};
});
