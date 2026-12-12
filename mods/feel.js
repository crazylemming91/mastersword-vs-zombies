/* Treffer-Gefühl: kleiner Bildschirm-Ruck bei Treffern, Zombies zucken zurück, satter Ton beim Sieg, Fanfare beim Level-Up.
   Der Ruck lässt sich im Pause-Menü abschalten. Alle Stärken sind Vorschläge. */
MVZ.mod('feel',function(G){
  'use strict';
  const {HOOK,P}=G,K=G.CAMK,SND=G.SND;
  const data=()=>G.data('feel',{shake:true});
  let trauma=0,t=0,lastHurt=0;
  const kick=v=>{if(data().shake)trauma=Math.min(1,trauma+v*(G.touch?.7:1));};

  /* Töne: der Kern ruft SND.hit, SND.kill und SND.level, wir ersetzen sie durch vollere Klänge */
  const beep=G.beep,noise=G.noise;
  SND.hit=()=>{noise(.07,.11,1500);beep(165,.09,'square',.05,-90);};
  SND.kill=()=>{noise(.16,.14,700);beep(196,.1,'square',.05,-60);setTimeout(()=>{beep(523,.09,'triangle',.05);beep(784,.16,'triangle',.04);},70);};
  const bigKill=()=>{noise(.35,.2,500);beep(98,.35,'sawtooth',.07,-40);[523,659,784,1047].forEach((f,i)=>setTimeout(()=>beep(f,.18,'triangle',.05),90+i*90));};
  SND.level=()=>{const n=[[523,.11],[523,.11],[659,.11],[784,.2],[659,.11],[784,.11],[1047,.42]];let d=0;
    n.forEach(q=>{setTimeout(()=>{beep(q[0],q[1]+.03,'square',.045);beep(q[0]/2,q[1]+.03,'triangle',.03);},d);d+=q[1]*1000;});
    setTimeout(()=>{beep(1319,.5,'triangle',.03);beep(1568,.5,'triangle',.025);},d-150);};

  HOOK.hurt.push((z,d,byPlayer,head,burn)=>{
    if(!byPlayer||burn)return;
    const dx=z.x-P.x,dz=z.z-P.z,l=Math.hypot(dx,dz)||1;z.rx=dx/l;z.rz=dz/l;z.recoil=.14;
    kick(head?.22:.12);
    if(head)beep(1200,.06,'square',.03,-500);
  });
  HOOK.kill.push((z,reward)=>{
    if(!reward)return;const s=z.t.size||1;
    if(s>=1.8||z.max>=20000){bigKill();kick(.5);G.puff(z.x,z.y+1.5*s,z.z,[1,.85,.3],24);}
    else kick(.16);
  });
  let lv=-1;
  HOOK.start.push(()=>{lv=G.S.level;lastHurt=0;trauma=0;});
  HOOK.update.push(dt=>{
    t+=dt;
    if(P.hurt>lastHurt+.1)kick(.3);lastHurt=P.hurt;
    if(lv>=0&&G.S.level>lv){kick(.25);for(let i=0;i<14;i++){const a=i/14*6.283;G.puff(P.x+Math.cos(a)*1.2,P.y+.4,P.z+Math.sin(a)*1.2,[1,.85,.25],2);}}
    lv=G.S.level;
    trauma=Math.max(0,trauma-dt*2.2);
  });
  /* Kamera-Ruck: jeden Frame setzen (auch wenn kein Update läuft, damit nichts hängen bleibt) */
  HOOK.render.push(()=>{
    const s=trauma*trauma;
    if(s<=0||G.state!=='play'){K.yaw=K.pitch=K.y=0;return;}
    K.yaw=.045*s*Math.sin(t*61.3);K.pitch=.04*s*Math.sin(t*53.7+1.3);K.y=.09*s*Math.sin(t*47.1+2.1);
  });

  G.shared.feel={kick,get trauma(){return trauma;},setShake(v){data().shake=!!v;},get shake(){return data().shake;}};
});
