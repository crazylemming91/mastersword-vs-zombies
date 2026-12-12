/* Glücksrad (Idee des Erfinders): einmal am Tag (Kalendertag) drehen.
   Öffnen über das Drei-Punkte-Menü („Glücksrad“). 8 Felder, Gewichte und Mengen sind Vorschläge.
   Münzen wachsen mit dem Level wie bei den Aufträgen (80 * Level^1,35 + 200).
   Seltenes Feld: erst ein Glitzer-Sticker (Album), danach ein Heiliger Segen oder ein Kruzifix zum Aufheben für später.
   Für Tests: G.shared.wheel (setNow, spin(fertig), open, close, can, SEG) */
MVZ.mod('wheel',function(G){
  'use strict';
  const {HOOK,P}=G;
  const SH=G.shared;
  let now=()=>new Date();
  const data=()=>G.data('wheel',{day:'',spins:0,last:-1,holy:{segen:0,kreuz:0},rare:0,told:''});
  const dayKey=()=>{const d=now();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();};
  const can=()=>data().day!==dayKey();
  const unit=()=>Math.round(80*Math.pow(Math.max(1,G.S.level||1),1.35))+200;   // wie mods/jobs.js
  /* Felder: Gewicht ist Vorschlag (Summe 100) */
  const SEG=[
    {id:'coins',  lbl:'Münzen',  col:'#f4c430',w:24},
    {id:'food',   lbl:'Essen',   col:'#e57a3a',w:16},
    {id:'homing', lbl:'Pfeile',  col:'#c58bff',w:12},
    {id:'feder',  lbl:'Federn',  col:'#9b6bd8',w:12},
    {id:'kristall',lbl:'Kristall',col:'#8fe3ff',w:12},
    {id:'scroll', lbl:'Rolle',   col:'#5fd06a',w:10},
    {id:'xp',     lbl:'XP',      col:'#7bd3ff',w:8},
    {id:'rare',   lbl:'Selten!', col:'#ff5fa8',w:6}];
  const STICKER='rad_stern';
  function defSticker(){try{if(SH.album&&SH.album.def&&!(SH.album.list&&SH.album.list().some(s=>s.id===STICKER)))SH.album.def(STICKER,'Glücksrad-Stern','#ffd84a',true,'Glücksrad');}catch(e){}}
  defSticker();
  function pick(){const tot=SEG.reduce((a,s)=>a+s.w,0);let r=Math.random()*tot;for(let i=0;i<SEG.length;i++){r-=SEG[i].w;if(r<0)return i;}return 0;}
  /* Gewinn geben, gibt {txt, big} zurück */
  function give(i){const s=SEG[i],S=G.S,d=data();
    const coins=n=>{G.addCoins(n);return G.fmt(n)+' Münzen';};
    switch(s.id){
      case'coins':return{txt:coins(unit())};
      case'food':{const a=G.giveFood('brot',3,true),b=G.giveFood('steak',2,true);if(a+b>0)return{txt:(a?a+' Brot':'')+(a&&b?' und ':'')+(b?b+' Steak':'')};return{txt:coins(unit())};}
      case'homing':if(SH.homing&&SH.homing.add){SH.homing.add(20);return{txt:'20 Verfolgungspfeile'};}
        G.mat('feder',4);return{txt:'4 Spürfedern'};
      case'feder':G.mat('feder',4);return{txt:'4 Spürfedern'};
      case'kristall':G.mat('kristall',3);return{txt:'3 Kristalle'};
      case'scroll':if(SH.scrolls&&SH.scrolls.add&&SH.scrolls.KINDS){const k=SH.scrolls.KINDS[Math.floor(Math.random()*SH.scrolls.KINDS.length)];SH.scrolls.add(k.id,1,1);return{txt:'1 '+k.name};}
        {const x=Math.round(G.xpNeed()*.25);G.gainXp(x);return{txt:G.fmt(x)+' XP'};}
      case'xp':{const x=Math.round(G.xpNeed()*.3);G.gainXp(x);return{txt:G.fmt(x)+' XP'};}
      case'rare':{d.rare=(d.rare|0)+1;
        if(SH.album&&SH.album.give&&!(SH.album.has&&SH.album.has(STICKER))){defSticker();SH.album.give(STICKER);return{txt:'Glitzer-Sticker „Glücksrad-Stern“',big:true};}
        if(SH.holy&&SH.holy.start){const k=Math.random()<.5?'segen':'kreuz';d.holy[k]=(d.holy[k]|0)+1;
          return{txt:(k==='segen'?'Heiliger Segen':'Heiliges Kruzifix')+' für später. Start im Menü (⋯).',big:true};}
        return{txt:coins(unit()*5),big:true};}
    }
    return{txt:coins(unit())};}
  /* Drehen: wählt das Feld sofort, gibt den Gewinn am Ende der Drehung */
  let spinning=false,result=null;
  function spin(instant){if(spinning||!can())return null;const d=data(),i=pick();
    d.day=dayKey();d.spins=(d.spins|0)+1;d.last=i;G.save&&G.save();
    const fin=()=>{spinning=false;result=give(i);result.i=i;
      try{G.SND.chest?G.SND.chest(result.big?2:1):(G.SND.quest&&G.SND.quest());}catch(e){}
      G.toast('Glücksrad: '+result.txt+'!');if(result.big)G.banner('Seltener Gewinn!');G.save&&G.save();draw();};
    if(instant||box.hidden){fin();return i;}
    spinning=true;anim(i,fin);draw();return i;}

  /* ---------- Fenster ---------- */
  G.css('#whBox{position:fixed;inset:0;z-index:40;background:#000a;display:flex;align-items:center;justify-content:center}#whBox[hidden]{display:none}'+
    '#whBox .bk{background:#1b241e;border:2px solid #0b0f0c;border-radius:16px;padding:14px 16px;width:min(380px,94vw);max-height:94vh;overflow:auto;color:#f2ead8;text-align:center;font:15px system-ui}'+
    '#whBox h3{margin:0 0 6px;font-size:20px;color:#ffd84a}#whBox .rad{position:relative;width:260px;height:260px;margin:6px auto}'+
    '#whBox canvas{width:260px;height:260px;display:block}#whBox .pin{position:absolute;left:50%;top:-6px;margin-left:-12px;width:0;height:0;border-left:12px solid transparent;border-right:12px solid transparent;border-top:24px solid #fff;filter:drop-shadow(0 2px 0 #000)}'+
    '#whBox .res{min-height:40px;margin:6px 0;font-weight:600}#whBox .res b{color:#ffd84a}#whBox .note{opacity:.75;font-size:13px}'+
    '#whBox button{background:#3f8fe0;color:#fff;border:0;border-bottom:3px solid #2a62a0;border-radius:10px;padding:9px 18px;margin:4px;font:600 16px system-ui;cursor:pointer}#whBox button:disabled{opacity:.45}#whBox button.g{background:#3a4a3f;border-bottom-color:#0b0f0c}'+
    'body.touch #whBox .rad,body.touch #whBox canvas{width:190px;height:190px}body.touch #whBox .bk{padding:8px 10px}body.touch #whBox h3{font-size:16px}');
  const box=document.createElement('div');box.id='whBox';box.hidden=true;document.body.appendChild(box);
  let cv=null,rot=0;
  function paint(c){const x=c.getContext('2d'),R=c.width/2,n=SEG.length,a=Math.PI*2/n;x.clearRect(0,0,c.width,c.height);
    for(let i=0;i<n;i++){const s=-Math.PI/2+i*a;x.beginPath();x.moveTo(R,R);x.arc(R,R,R-6,s,s+a);x.closePath();x.fillStyle=SEG[i].col;x.fill();x.lineWidth=3;x.strokeStyle='#0b0f0c';x.stroke();
      x.save();x.translate(R,R);x.rotate(s+a/2);x.textAlign='right';x.fillStyle='#10180f';x.font='bold '+Math.round(R*.13)+'px system-ui';x.fillText(SEG[i].lbl,R-46,R*.045);x.restore();}
    x.beginPath();x.arc(R,R,R-4,0,Math.PI*2);x.lineWidth=6;x.strokeStyle='#0b0f0c';x.stroke();
    x.beginPath();x.arc(R,R,R*.12,0,Math.PI*2);x.fillStyle='#ffd84a';x.fill();x.lineWidth=4;x.stroke();}
  function draw(){if(box.hidden)return;const d=data(),c=can();
    let res='';
    if(spinning)res='Das Rad dreht sich …';
    else if(result)res='Gewonnen: <b>'+G.esc(result.txt)+'</b>';
    else if(!c)res='Heute schon gedreht. Morgen wieder!';
    else res='Einmal am Tag drehen. Was gewinnst du?';
    let h='<div class="bk"><h3>Glücksrad</h3><div class="rad"><canvas width="520" height="520"></canvas><div class="pin"></div></div><div class="res">'+res+'</div>';
    h+='<div>'+(c&&!spinning?'<button data-a="spin">Drehen!</button>':'')+'<button class="g" data-a="x"'+(spinning?' disabled':'')+'>Zu</button></div>';
    const hs=(d.holy.segen|0)+(d.holy.kreuz|0);if(hs)h+='<p class="note">Für später: '+(d.holy.segen?d.holy.segen+' × Segen ':'')+(d.holy.kreuz?d.holy.kreuz+' × Kruzifix':'')+'. Starten über das Menü (⋯).</p>';
    h+='<p class="note">Münzen, Essen, Pfeile, Federn, Kristalle, Schriftrollen, XP oder etwas Seltenes.</p></div>';
    box.innerHTML=h;cv=box.querySelector('canvas');paint(cv);cv.style.transform='rotate('+rot+'deg)';}
  function anim(i,fin){const step=360/SEG.length,center=(i+.5)*step,jit=(Math.random()-.5)*step*.6;
    const from=rot%360,to=360*6+((360-center+jit)%360+360)%360,T=3600,t0=performance.now();let lastSeg=-1;rot=from;
    const fr=t=>{const k=Math.min(1,(t-t0)/T),e=1-Math.pow(1-k,3);rot=from+(to-from)*e;if(cv)cv.style.transform='rotate('+rot+'deg)';
      const sg=Math.floor(rot/step);if(sg!==lastSeg){lastSeg=sg;try{G.beep(900+(k*-300),.03,'square',.025);}catch(e){}}
      if(k<1&&!box.hidden)requestAnimationFrame(fr);else{rot=to%360;fin();}};
    requestAnimationFrame(fr);}
  function open(){if(!box.hidden)return true;if(G.state!=='play')return false;result=null;G.setState('modal');box.hidden=false;draw();return true;}
  function close(){if(spinning)return;box.hidden=true;result=null;if(G.state==='modal')G.setState('play');}
  box.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b){if(e.target===box)close();return;}
    if(b.dataset.a==='spin')spin(false);else if(b.dataset.a==='x')close();});
  addEventListener('keydown',e=>{if(!box.hidden&&e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}},true);

  /* Gespeicherter Segen: draußen starten */
  function useHoly(){const d=data();const k=d.holy.segen>0?'segen':d.holy.kreuz>0?'kreuz':null;if(!k||!SH.holy)return false;
    if(G.inLager&&G.inLager(P.x,P.z)){G.toast('Heb ihn dir für draußen auf. Im Lager bringt er nichts.');return false;}
    d.holy[k]--;SH.holy.start(k);return true;}

  /* ---------- Menü ---------- */
  const MI=SH.uiMenuItems||(SH.uiMenuItems=[]);
  MI.push({id:'wheel',get label(){return can()?'Glücksrad (bereit!)':'Glücksrad';},run(){open();}},
    {id:'wheelHoly',get label(){const d=data();return d.holy.segen>0?'Heiligen Segen starten':'Heiliges Kruzifix starten';},show(){const d=data();return !!SH.holy&&((d.holy.segen|0)+(d.holy.kreuz|0))>0;},run(){useHoly();}});
  HOOK.start.push(()=>{defSticker();const d=data();if(can()&&d.told!==dayKey()){d.told=dayKey();setTimeout(()=>{if(G.state==='play')G.toast('Das Glücksrad ist bereit. Du findest es im Menü (⋯).');},4000);}});
  if(G.achDef)G.achDef('wh_7','Glückspilz','Dreh das Glücksrad 7-mal',()=>(data().spins|0)>=7,1);
  G.shared.wheel={SEG,data,can,unit,spin,give,open,close,useHoly,dayKey,setNow(f){now=f;},get spinning(){return spinning;},get result(){return result;}};
});
