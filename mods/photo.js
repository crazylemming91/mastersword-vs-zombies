/* Fotomodus: Das Spiel hält an, die Kamera kreist um deinen Helden. Posen wählen, drehen, zoomen, Anzeige ausblenden, Foto speichern.
   Öffnen: Taste O oder im Pause-Menü „Fotomodus“. Posen und Namen sind Vorschläge. Für Tests: G.shared.photo */
MVZ.mod('photo',function(G){
  'use strict';
  const {HOOK,P,CAMK}=G;
  const POSES=[
    {id:'none',name:'Normal',f:null},
    {id:'wave',name:'Winken',f:(o,t)=>{o.ra=-2.7+Math.sin(t*9)*.35;}},
    {id:'cheer',name:'Jubeln',f:(o,t)=>{o.ra=o.la=-2.9;o.dy=Math.abs(Math.sin(t*5))*.3;}},
    {id:'hero',name:'Heldenpose',f:o=>{o.ra=-1.5;o.la=-.35;o.ll=.4;o.rl=-.4;}},
    {id:'win',name:'Sieger',f:o=>{o.ra=-3.1;o.la=.45;}},
    {id:'flex',name:'Muskeln',f:o=>{o.ra=o.la=-1.9;o.dy=-.05;}},
    {id:'spin',name:'Drehen',f:(o,t)=>{o.spin=t*3;o.ra=o.la=-1.2;}},
    {id:'scare',name:'Erschrocken',f:(o,t)=>{o.ra=o.la=-2.4+Math.sin(t*30)*.08;o.dy=.12;o.ll=-.2;o.rl=.2;}}];
  const PO={la:0,ra:0,ll:0,rl:0,dy:0,spin:0};
  let on=false,pose=0,ang=0,dist=4.2,h=1.4,hudOff=false,t0=0,prevCam=0,shots=0;
  const data=()=>G.data('photo',{shots:0,poses:{}});

  G.css('#phLayer{position:fixed;inset:0;z-index:40;touch-action:none;cursor:grab}'+
    '#phBar{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:41;display:flex;flex-wrap:wrap;gap:6px;justify-content:center;max-width:min(96vw,860px);background:rgba(0,0,0,.6);padding:8px;border-radius:12px}'+
    '#phBar button{font:700 13px system-ui,sans-serif;padding:7px 10px;border-radius:8px;border:0;background:#3c4a3c;color:#fff;cursor:pointer}'+
    '#phBar button.on{background:#e0a020;color:#222}#phBar .sep{width:100%;height:0}'+
    '#phFlash{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:42;transition:opacity .35s}'+
    '#phBar.min .po{display:none}');
  const layer=document.createElement('div');layer.id='phLayer';layer.hidden=true;document.body.appendChild(layer);
  const bar=document.createElement('div');bar.id='phBar';bar.hidden=true;document.body.appendChild(bar);
  const flash=document.createElement('div');flash.id='phFlash';document.body.appendChild(flash);
  function drawBar(){
    let hh=POSES.map((p,i)=>'<button class="po'+(i===pose?' on':'')+'" data-p="'+i+'">'+p.name+'</button>').join('');
    hh+='<div class="sep po"></div><button data-c="l">◀</button><button data-c="r">▶</button><button data-c="in">＋</button><button data-c="out">－</button><button data-c="up">▲</button><button data-c="dn">▼</button>'+
      '<button data-c="hud" class="'+(hudOff?'on':'')+'">Anzeige '+(hudOff?'aus':'an')+'</button><button data-c="shot">📷 Foto</button><button data-c="x">Fertig</button>';
    bar.innerHTML=hh;}
  bar.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
    if(b.dataset.p!==undefined){pose=+b.dataset.p;t0=performance.now();data().poses[POSES[pose].id]=1;drawBar();return;}
    const c=b.dataset.c;if(c==='l')ang-=.35;else if(c==='r')ang+=.35;else if(c==='in')dist=Math.max(1.8,dist-.6);else if(c==='out')dist=Math.min(12,dist+.6);
    else if(c==='up')h=Math.min(7,h+.4);else if(c==='dn')h=Math.max(.3,h-.4);else if(c==='hud'){hudOff=!hudOff;applyHud();drawBar();}
    else if(c==='shot')shot();else if(c==='x')close();});
  let drag=null;
  layer.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY};layer.setPointerCapture(e.pointerId);});
  layer.addEventListener('pointermove',e=>{if(!drag)return;ang+=(e.clientX-drag.x)*.01;h=G.clamp(h+(e.clientY-drag.y)*.02,.3,7);drag={x:e.clientX,y:e.clientY};});
  layer.addEventListener('pointerup',()=>{drag=null;});
  layer.addEventListener('wheel',e=>{dist=G.clamp(dist+(e.deltaY>0?.5:-.5),1.8,12);e.preventDefault();},{passive:false});
  function applyHud(){const hu=G.$('hud');if(hu)hu.style.visibility=hudOff?'hidden':'';bar.classList.toggle('min',false);}
  function open(){
    if(on||(G.state!=='play'&&G.state!=='pause'))return false;
    on=true;ang=P.yaw;dist=4.2;h=1.4;pose=0;hudOff=false;t0=performance.now();prevCam=G.camMode;
    G.setState('modal');layer.hidden=false;{const c=G.$('cross');if(c)c.style.visibility='hidden';}bar.hidden=false;drawBar();
    G.toast('Fotomodus: Ziehen dreht die Kamera. Wähl eine Pose und drück „Foto“.');return true;}
  function close(){if(!on)return;on=false;CAMK.ov=null;if(P.pose===PO)P.pose=null;layer.hidden=true;bar.hidden=true;hudOff=false;applyHud();{const c=G.$('cross');if(c)c.style.visibility='';}G.setState('play');}
  function shot(){
    const hu=G.$('hud'),was=hu.style.visibility;hu.style.visibility='hidden';bar.style.visibility='hidden';
    let url='';try{url=G.snap('image/png');}catch(e){console.error(e);}
    hu.style.visibility=was;bar.style.visibility='';
    flash.style.transition='none';flash.style.opacity='.9';requestAnimationFrame(()=>{flash.style.transition='opacity .35s';flash.style.opacity='0';});
    G.beep(1200,.05,'square',.04);setTimeout(()=>G.beep(800,.08,'square',.04),60);
    const d=data();d.shots++;shots++;
    if(url){const a=document.createElement('a');a.href=url;a.download='mastersword-foto-'+d.shots+'.png';document.body.appendChild(a);try{a.click();}catch(e){}a.remove();}
    G.toast('Foto gespeichert!');return url;}
  HOOK.render.push(()=>{
    if(!on)return;
    const t=(performance.now()-t0)/1000,p=POSES[pose];
    if(p.f){PO.la=PO.ra=PO.ll=PO.rl=PO.dy=PO.spin=0;p.f(PO,t);P.pose=PO;}else if(P.pose===PO)P.pose=null;
    const cx=P.x,cy=P.y+1.1,cz=P.z;let d=dist;
    // nicht durch Wände: Kamera näher holen, wenn etwas im Weg ist
    for(let k=.6;k<=dist;k+=.3){const x=cx+Math.sin(ang)*k,z=cz-Math.cos(ang)*k;if(G.losBlocked&&G.losBlocked(cx,cz,x,z)){d=Math.max(1.2,k-.3);break;}}
    const ex=cx+Math.sin(ang)*d,ez=cz-Math.cos(ang)*d,ey=Math.max(.4,cy+h-1.1);
    const dx=cx-ex,dz=cz-ez,dy=cy-ey;
    CAMK.ov={x:ex,y:ey,z:ez,yaw:Math.atan2(dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))};
  });
  addEventListener('keydown',e=>{
    if(e.code==='KeyO'&&!e.repeat){if(on){close();e.preventDefault();}else if(G.state==='play'){open();e.preventDefault();}}
    else if(on&&e.code==='Escape'){close();e.preventDefault();}
    else if(on&&(e.code==='ArrowLeft'||e.code==='ArrowRight')){ang+=e.code==='ArrowLeft'?-.2:.2;e.preventDefault();}});
  HOOK.death.push(()=>{if(on)close();});
  // Knopf im Pause-Menü
  {const btns=document.querySelector('#pause .btns');if(btns){const b=document.createElement('button');b.type='button';b.className='ghost';b.id='btnPhoto';b.textContent='Fotomodus';
    b.addEventListener('click',()=>{if(G.state==='pause'){G.setState('play');open();}});btns.appendChild(b);}}
  if(G.achDef){G.achDef('ph_first','Fotograf','Mach dein erstes Foto im Fotomodus',()=>data().shots>=1,1);
    G.achDef('ph_poses','Model','Probier alle Posen im Fotomodus aus',()=>POSES.slice(1).every(p=>data().poses[p.id]),1);}
  G.shared.photo={POSES,open,close,shot,get on(){return on;},setPose(i){pose=i;t0=performance.now();data().poses[POSES[i].id]=1;drawBar();},set ang(v){ang=v;},set dist(v){dist=v;}};
});
