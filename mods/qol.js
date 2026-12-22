/* Komfort (Quality of Life): kleine Hilfen, die das Spielen angenehmer machen.
   1. Empfindlichkeit beim Umschauen (Maus und Handy getrennt)       5. Eigene Markierung auf der Karte (Taste M), „Was jetzt?“ zeigt hin
   2. Lautstärke für Musik und Geräusche getrennt                    6. Alte Ausrüstung auf einmal verkaufen (Inventar)
   3. Münz-Magnet: Münzen und kleine Sachen fliegen zu dir            7. Warnung bei wenig Leben und „Automatisch essen“
   4. „Zurück ins Lager“ im Drei-Punkte-Menü                          8. Schnellleiste selbst aufräumen (Inventar · Tasche · Sachen)
   Einstellungen: Drei-Punkte-Menü „Einstellungen“ oder Pause-Menü „Mehr Einstellungen“. Gespeichert in G.data('qol').
   Muss vor mods/ui.js geladen werden. Alle Zahlen sind Vorschläge. Für Tests: G.shared.qol */
MVZ.mod('qol',function(G){
  'use strict';
  const {HOOK,P,M,$}=G;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Zahlen (Vorschläge) ================= */
  const SENS_MIN=.3,SENS_MAX=2.5;            // Regler für die Empfindlichkeit
  const MAG_R=4,MAG_VIP=1.5;                  // Magnet-Reichweite in Blöcken, VIP etwas mehr
  const MAG_SPEED=7;                          // so schnell fliegen Sachen höchstens (Blöcke pro Sekunde)
  const MAG_KINDS={food:1,holy:1,feder:1,zutat:1,scroll:1,msrune:1,book:1,stone:1,osterei:1,armor:1};   // nur diese Sachen fliegen (Münzen immer)
  const HOME_T=3,HOME_FIGHT=8,HOME_MOVE=.6;   // Heimweg: 3 s warten, kein Zombie mit Ziel auf dich in 8 Blöcken, nicht bewegen
  const MARK_DONE=2.5;                        // so nah, dann ist die Markierung erreicht
  const LOW=.25;                              // unter 25 % Leben pulsiert der Rand
  const EAT_AT=.3,EAT_GOLD=.15,EAT_CD=3,EAT_BIG=.25;   // Auto-Essen: unter 30 %, Goldapfel/VIP-Karotte erst unter 15 %, höchstens alle 3 s; „passt“, wenn es 25 % heilt
  const GOLD={apfel:1,karotte:1};

  const data=()=>G.data('qol',{mouse:1,touch:1,music:1,sfx:1,magnet:true,warn:true,autoEat:false,marks:{},bag:{}});
  const S=()=>G.S;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function apply(){const d=data();
    if(G.SENS){G.SENS.mouse=clamp(+d.mouse||1,SENS_MIN,SENS_MAX);G.SENS.touch=clamp(+d.touch||1,SENS_MIN,SENS_MAX);}
    if(G.VOL){G.VOL.sfx=clamp(+d.sfx,0,1);G.VOL.music=clamp(+d.music,0,1);try{G.sfxOut&&G.sfxOut();}catch(e){}}
    try{const m=G.shared.music;if(m&&m.setVol)m.setVol();}catch(e){}}
  HOOK.start.push(()=>{apply();homeStop();sel=-1;});

  G.css(`
#qolBox,#qmBox{z-index:40}
#qolBox .panel{width:min(780px,100%)}
.qset{display:grid;grid-template-columns:1fr 1fr;column-gap:24px;margin:6px 0 4px}
.qset .qr:nth-child(2){border-top:0}
.qset .qr{display:grid;grid-template-columns:1fr auto;align-items:center;gap:4px 12px;padding:7px 2px;border-top:1px solid var(--line)}
.qset .qr:first-child{border-top:0}
.qset .qr b{font-weight:600}
.qset .qr small{grid-column:1/-1;color:var(--muted);font-size:12px;line-height:1.25}
.qset .qr .v{min-width:46px;text-align:right;font-variant-numeric:tabular-nums;color:var(--gold)}
.qset input[type=range]{grid-column:1/-1;width:100%;accent-color:#5fb03c;height:26px;margin:0}
.qset .qr button{min-width:74px;border-radius:8px;border:0;border-bottom:3px solid #0b0f0c;padding:5px 10px;font:600 13px var(--f-body);background:#3a4a3f;color:var(--paper)}
.qset .qr button.on{background:var(--grass);color:#10240a}
body.touch #qolBox .panel{padding:10px 14px}
body.touch #qolBox h2{margin:0 0 2px;font-size:16px}
body.touch .qset .qr{padding:4px 2px}
body.touch .qset .qr small{display:none}
body.touch .qset .qr b,body.touch .qset .qr .v{font-size:13px;line-height:1.2}
body.touch .qset input[type=range]{height:20px}
body.touch .qset .qr button{padding:3px 8px;min-width:58px;font-size:12px}
body.touch #qolBox .btns{margin-top:4px}
body.touch #qolBox .btns button{padding:5px 16px;font-size:14px}
body.touch #qolBox .panel{max-height:calc(100vh - 12px);overflow:auto}
body.touch .qset{column-gap:16px}
/* Karte */
#qmBox .panel{width:auto;max-width:100%;padding:14px 16px}
#qmBox h2{margin:0 0 4px}
#qmBox .sub{margin:0 0 8px}
#qmWrap{position:relative;line-height:0;border:3px solid #0b0f0c;border-radius:6px;overflow:hidden;background:#1b241e;margin:0 auto}
#qmCv{display:block;image-rendering:pixelated;cursor:crosshair;touch-action:none}
#qmLock{position:absolute;inset:0;display:grid;place-items:center;line-height:1.3;text-align:center;padding:12px;color:var(--muted);font-size:15px}
#qmBox .btns{margin-top:8px}
body.touch #qmBox .panel{padding:6px 10px}
body.touch #qmBox h2{display:none}
body.touch #qmBox .sub{font-size:12px;margin:0 0 4px}
body.touch #qmBox .btns{margin-top:4px}
body.touch #qmBox .btns button{padding:5px 12px;font-size:14px}
#miniWrap{pointer-events:auto;cursor:pointer}
/* Heimweg */
#qHome{position:absolute;left:50%;bottom:calc(var(--hbh,130px) + 96px);transform:translateX(-50%);padding:6px 14px;min-width:220px;text-align:center;font-size:15px;line-height:1.3}
#qHome i{display:block;height:7px;margin-top:5px;border-radius:4px;background:#0b0f0c;overflow:hidden}
#qHome i u{display:block;height:100%;width:0;background:linear-gradient(90deg,#7fe0ff,#5fb03c)}
body.touch #qHome{bottom:auto;top:30%;min-width:180px;font-size:13px}
/* Wenig Leben */
#qLow{position:fixed;inset:0;pointer-events:none;z-index:4;box-shadow:inset 0 0 70px 10px rgba(225,30,30,.55);animation:qLow 1.1s ease-in-out infinite}
@keyframes qLow{0%,100%{opacity:.35}50%{opacity:1}}
body.touch #qLow{box-shadow:inset 0 0 44px 6px rgba(225,30,30,.55)}
/* Schnellleiste aufräumen */
.qbar{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 4px}
.qbar .qs{position:relative;width:52px;height:52px;padding:0;border-radius:8px;border:3px solid #0b0f0c;background:#2c3b31 center/34px 34px no-repeat;image-rendering:pixelated;cursor:pointer;touch-action:none;color:var(--paper)}
.qbar .qs.sel{border-color:var(--gold);box-shadow:0 0 0 2px var(--gold)}
.qbar .qs.lock{opacity:.8;cursor:default}
.qbar .qs.empty{background-image:none;border-style:dashed;border-color:#4a5a4f}
.qbar .qs em{position:absolute;right:3px;bottom:1px;font:700 12px var(--f-body);font-style:normal;text-shadow:0 1px 0 #000}
.qbar .qs kbd{position:absolute;left:3px;top:1px;font:600 10px var(--f-body);color:var(--muted)}
.qbar .qs.over{border-color:#7fe0ff}
.qbag{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px}
.qbag .qb{display:flex;align-items:center;gap:8px;padding:5px 8px 5px 6px;border:2px solid #0b0f0c;border-radius:8px;background:var(--panel-2)}
.qbag .qb .ic{width:30px;height:30px;background:center/26px 26px no-repeat;image-rendering:pixelated}
.qbag .qb span{font-size:13px;line-height:1.2}
.qbag .qb small{display:block;color:var(--muted);font-size:11px}
.qinfo{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 2px;font-size:14px}
.qinfo .acts{display:flex;gap:6px;flex-wrap:wrap}
#qGhost{position:fixed;z-index:60;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:8px;border:3px solid var(--gold);background:#2c3b31 center/30px 30px no-repeat;image-rendering:pixelated;pointer-events:none;opacity:.9}
#hotbar .slot.qover{outline:3px solid #7fe0ff}
body:not(.touch) #hotbar .slot{pointer-events:auto;cursor:grab}   /* am Computer: Plätze anklicken und ziehen, wenn die Maus frei ist */
body.touch .qbar .qs{width:44px;height:44px;background-size:28px 28px}
`);

  /* ================= 1 + 2 + 3 + 7: Einstellungen ================= */
  const box=document.createElement('div');box.id='qolBox';box.className='overlay';box.hidden=true;
  box.innerHTML='<div class="panel"><h2>Einstellungen</h2><div class="qset" id="qSet"></div><div class="btns"><button class="big" type="button" data-q="close">Fertig</button></div></div>';
  document.body.appendChild(box);
  let setBack=null;
  const pct=v=>Math.round(v*100)+' %',mul=v=>(Math.round(v*10)/10).toFixed(1).replace('.',',')+'×';
  const SL=[
    ['mouse','Umschauen mit der Maus',SENS_MIN,SENS_MAX,.1,mul,'Weiter rechts: du drehst dich schneller.'],
    ['touch','Umschauen am Handy (Wischen)',SENS_MIN,SENS_MAX,.1,mul,'Gilt für das Wischen auf dem Bildschirm.'],
    ['music','Musik',0,1,.05,pct,'Nur die Lieder.'],
    ['sfx','Geräusche',0,1,.05,pct,'Schläge, Münzen, Truhen und alles andere.']];
  const TG=[
    ['sound','Ton','Aus: alles ist stumm.'],
    ['magnet','Münz-Magnet','Münzen und kleine Sachen in '+String(MAG_R).replace('.',',')+' Blöcken fliegen zu dir.'],
    ['warn','Warnung bei wenig Leben','Der Rand wird rot, wenn du fast kein Leben mehr hast.'],
    ['autoEat','Automatisch essen','Unter '+Math.round(EAT_AT*100)+' % Leben isst du von selbst etwas aus der Leiste.']];
  function tgVal(k){return k==='sound'?!!S().sound:!!data()[k];}
  function drawSet(){const d=data();let h='';
    for(const s of SL)h+='<div class="qr"><b>'+s[1]+'</b><span class="v" id="qv_'+s[0]+'">'+s[5](+d[s[0]])+'</span><input type="range" data-k="'+s[0]+'" min="'+s[2]+'" max="'+s[3]+'" step="'+s[4]+'" value="'+(+d[s[0]])+'"><small>'+s[6]+'</small></div>';
    for(const t of TG){const v=tgVal(t[0]);h+='<div class="qr"><b>'+t[1]+'</b><button type="button" data-t="'+t[0]+'" class="'+(v?'on':'')+'">'+(v?'An':'Aus')+'</button><small>'+t[2]+'</small></div>';}
    $('qSet').innerHTML=h;}
  function openSet(from){setBack=from||(G.state==='pause'?'pause':'play');if(setBack==='play'&&G.state==='play')G.setState('modal');drawSet();box.hidden=false;}
  function closeSet(){if(box.hidden)return;box.hidden=true;try{G.save();}catch(e){}if(setBack==='play'&&G.state==='modal')G.setState('play');
    if(setBack==='pause'){try{const b=$('btnSound');if(b)b.textContent='Ton: '+(S().sound?'an':'aus');}catch(e){}}}
  box.addEventListener('input',e=>{const r=e.target.closest('input[data-k]');if(!r)return;const k=r.dataset.k,s=SL.find(x=>x[0]===k);data()[k]=+r.value;apply();$('qv_'+k).textContent=s[5](+r.value);});
  box.addEventListener('change',e=>{const r=e.target.closest('input[data-k]');if(!r)return;if(r.dataset.k==='sfx')try{G.SND.coin();}catch(e){}try{G.save();}catch(e){}});
  box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
    if(b.dataset.q==='close'){closeSet();return;}
    const k=b.dataset.t;if(!k)return;if(k==='sound')S().sound=!S().sound;else data()[k]=!data()[k];drawSet();try{G.save();}catch(e){}});
  box.addEventListener('pointerdown',e=>e.stopPropagation());
  // Pause-Menü
  try{const pb=document.querySelector('#optSet .btns')||document.querySelector('#pause .btns');
    if(pb){const b=document.createElement('button');b.className='ghost';b.type='button';b.id='qolOpen';b.textContent='Mehr Einstellungen';b.addEventListener('click',()=>openSet('pause'));pb.appendChild(b);}}catch(e){err(e);}

  /* ================= 3: Münz-Magnet ================= */
  function foodFits(id){const f=G.FOODS[id];if(!f)return false;const s=S(),have=s.food[id]||0;if(have>=f.max)return false;if(s.hot.indexOf(id)>=0)return true;
    for(let i=1;i<G.slotCount();i++)if(!s.hot[i])return true;return false;}
  function magnetOk(d){if(d.fall>0||d.qNo)return false;if(!d.it)return true;const k=d.it.k;if(!MAG_KINDS[k])return false;if(k==='food')return foodFits(d.it.id);return true;}
  const magR=()=>MAG_R+(S().vip?MAG_VIP:0);
  let pulled=0;
  function magnet(dt){if(!data().magnet||S().hp<=0)return;const R=magR(),inL=G.inLager(P.x,P.z);
    for(const d of G.drops){const dx=P.x-d.x,dz=P.z-d.z,l=Math.hypot(dx,dz);if(l>R||l<.9)continue;
      if(G.inLager(d.x,d.z)!==inL||!magnetOk(d))continue;if(G.losBlocked&&G.losBlocked(d.x,d.z,P.x,P.z))continue;
      const v=Math.min(MAG_SPEED,2+(R-l)*2.2)*dt,st=Math.min(v,l-.5);if(st<=0)continue;
      d.x+=dx/l*st;d.z+=dz/l*st;try{d.gy=Math.max(0,G.groundAt(d.x,d.z));}catch(e){}d.qMag=1;pulled++;}}

  /* ================= 7: wenig Leben, automatisch essen ================= */
  const low=document.createElement('div');low.id='qLow';low.hidden=true;$('hud').appendChild(low);
  let eatT=-99,autoAte=0;
  function pickFood(){const s=S(),mx=G.maxHp(),have=[];
    for(let i=0;i<G.slotCount();i++){const id=s.hot[i];if(id&&G.FOODS[id]&&s.food[id]>0&&have.indexOf(id)<0)have.push(id);}
    const heal=id=>G.FOODS[id].heal||0,norm=have.filter(id=>!GOLD[id]).sort((a,b)=>heal(a)-heal(b));
    if(norm.length){const big=norm.find(id=>heal(id)>=mx*EAT_BIG);return big||norm[norm.length-1];}
    if(s.hp<mx*EAT_GOLD){const g=have.filter(id=>GOLD[id]).sort((a,b)=>heal(a)-heal(b));return g[0]||null;}
    return null;}
  function autoEat(){const d=data(),s=S();if(!d.autoEat||s.hp<=0||G.time<eatT+EAT_CD)return;if(s.hp>=G.maxHp()*EAT_AT)return;
    const id=pickFood();if(!id)return;eatT=G.time;const n=s.food[id];G.eat(id);if((s.food[id]||0)<n){autoAte++;G.floatText(P.x,2.3,P.z,'Mampf! '+G.FOODS[id].name,'gain');}}

  /* ================= 4: Zurück ins Lager ================= */
  const homeEl=G.hud('<div id="qHome" class="plate" hidden><span id="qHomeT"></span><i><u id="qHomeF"></u></i></div>');
  let home=null;
  const BOSS=['brothers','boss','dragon','frost','swamp','castle','tower','underwater','masmia','mastery','arena','dungeon','defense','invasion','abyss'];
  function fighting(){for(const z of G.zombies){if(z.dead||z.dying>0||!z.aggro)continue;if(Math.hypot(z.x-P.x,z.z-P.z)<HOME_FIGHT)return true;}return false;}
  function homeWhy(){const W=G.W,s=S();
    if(G.state!=='play'&&G.state!=='modal')return'Jetzt nicht.';
    if(W.noReset||(s.world>=6&&!W.main))return'Von hier gibt es keinen Heimweg. Such erst den Ausgang.';
    for(const k of BOSS){const m=G.shared[k];try{if(m&&m.active)return'Nicht während eines Boss-Kampfs!';}catch(e){}}
    if(G.inLager(P.x,P.z))return'Du bist schon im Lager.';
    if(fighting())return'Nicht im Kampf! Lauf erst weg oder besiege die Zombies.';
    return'';}
  function homeStart(){const why=homeWhy();if(why){G.toast(why);G.SND.no();return false;}
    home={t:0,x:P.x,z:P.z,hurt:P.lastHurt,hp:S().hp};homeEl.hidden=false;homeDraw();G.beep(520,.12,'triangle',.04,200);return true;}
  function homeStop(msg){if(!home)return;home=null;homeEl.hidden=true;if(msg){G.toast(msg);G.SND.no();}}
  function homeDraw(){if(!home)return;$('qHomeT').textContent='Heimweg ins Lager … '+Math.max(1,Math.ceil(HOME_T-home.t))+' · nicht bewegen';$('qHomeF').style.width=Math.min(100,home.t/HOME_T*100)+'%';}
  function homeTick(dt){if(!home)return;
    if(Math.hypot(P.x-home.x,P.z-home.z)>HOME_MOVE)return homeStop('Heimweg abgebrochen: Du hast dich bewegt.');
    if(P.lastHurt!==home.hurt||S().hp<home.hp)return homeStop('Heimweg abgebrochen: Du wurdest getroffen.');
    if(fighting())return homeStop('Heimweg abgebrochen: Ein Zombie greift an.');
    home.t+=dt;homeDraw();if(home.t<HOME_T)return;
    home=null;homeEl.hidden=true;
    try{G.puff(P.x,1,P.z,[.5,.85,1],20);}catch(e){}
    G.placeAt(G.LAGER_SPAWN);G.SND.quest();G.toast('Du bist wieder im Lager.');try{G.puff(P.x,1,P.z,[.5,.85,1],20);}catch(e){}}

  /* ================= 5: Markierung auf der Karte ================= */
  const wkey=()=>String((G.W&&G.W.name)||S().world);
  const markGet=()=>data().marks[wkey()]||null;
  function markSet(x,z){const d=data();if(x===null){delete d.marks[wkey()];return null;}d.marks[wkey()]={x:+x.toFixed(2),z:+z.toFixed(2)};return d.marks[wkey()];}
  function mark(){const m=markGet();return m?{txt:'Deine Markierung',x:m.x,z:m.z}:null;}
  function markTick(){const m=markGet();if(m&&Math.hypot(m.x-P.x,m.z-P.z)<MARK_DONE){markSet(null);G.toast('Du bist bei deiner Markierung.');G.SND.coin();}}
  HOOK.mini.push((c,w)=>{const m=markGet();if(!m)return;const x=w(m.x),z=w(m.z);c.fillStyle='#ff4fc3';c.strokeStyle='#fff';c.lineWidth=1.5;
    c.beginPath();c.moveTo(x,z);c.lineTo(x-4,z-7);c.arc(x,z-8,4,Math.PI*.8,Math.PI*.2,false);c.closePath();c.fill();c.stroke();});
  HOOK.render.push((dyn,dynT)=>{const m=markGet();if(!m||Math.abs(m.x-P.x)>90||Math.abs(m.z-P.z)>90)return;
    let y0=0;try{y0=Math.max(0,G.groundAt(m.x,m.z));}catch(e){}const t=G.time,b=Math.sin(t*2.5)*.15;
    if(dynT){dynT.box(null,m.x-.2,y0,m.z-.2,m.x+.2,y0+30,m.z+.2,[1,.35,.8],.38);dynT.box(null,m.x-.55,y0+.02,m.z-.55,m.x+.55,y0+.08,m.z+.55,[1,.4,.85],.5);}
    const mm=M.mul(M.tr(m.x,y0+1.5+b,m.z),M.mul(M.ry(t*1.6),M.rx(.785)));dyn.box(mm,-.22,-.22,-.22,.22,.22,.22,[1,.3,.78]);});
  // große Karte
  const mb=document.createElement('div');mb.id='qmBox';mb.className='overlay';mb.hidden=true;
  mb.innerHTML='<div class="panel"><h2>Karte</h2><p class="sub" id="qmSub"></p><div id="qmWrap"><canvas id="qmCv" width="864" height="360"></canvas><div id="qmLock" hidden></div></div><div class="btns"><button class="big" type="button" data-q="close">Weiterspielen</button><button class="ghost" type="button" data-q="clear">Markierung löschen</button></div></div>';
  document.body.appendChild(mb);
  const qcv=$('qmCv'),qcx=qcv.getContext('2d');let mapBack=null;
  const MW=()=>G.BIG?G.WX/G.TILE*1.6:G.WX/G.TILE*6,MH=()=>G.BIG?G.WZ/G.TILE*1.6:G.WZ/G.TILE*6;   // Größe der Minikarte in Pixeln (bigmap: große Welt kleiner, sonst zu riesig)
  function mapSize(){const touch=G.touch,aw=Math.min(window.innerWidth-(touch?24:60),980),ah=window.innerHeight-(touch?84:210),k=Math.max(1,Math.min(aw/MW(),ah/MH()));
    qcv.style.width=Math.floor(MW()*k)+'px';qcv.style.height=Math.floor(MH()*k)+'px';qcv.width=Math.round(MW()*(G.BIG?2.5:3));qcv.height=Math.round(MH()*(G.BIG?2.5:3));$('qmWrap').style.width=G.BIG?qcv.style.width:'';}   /* bigmap: quadratische Karte in die Mitte */
  function mapDraw(){if(mb.hidden)return;const has=!!S().maps[S().world];$('qmLock').hidden=has;
    if(!has){$('qmLock').textContent='Für diese Welt hast du noch keine Karte. Es gibt sie im Shop.';qcx.fillStyle='#1b241e';qcx.fillRect(0,0,qcv.width,qcv.height);return;}
    qcx.imageSmoothingEnabled=false;try{if(G.BIG&&G.miniFull)G.miniFull(qcx,qcv.width,qcv.height);else qcx.drawImage($('mini'),0,0,qcv.width,qcv.height);}catch(e){}   /* bigmap: die kleine Karte zeigt nur einen Ausschnitt, hier die ganze Welt */
    const m=markGet();if(m){const k=qcv.width/G.WX,x=m.x*k,z=m.z*k;qcx.strokeStyle='#ff4fc3';qcx.lineWidth=3;qcx.beginPath();qcx.arc(x,z,14+3*Math.sin(G.time*4),0,6.283);qcx.stroke();}}
  function mapSub(){$('qmSub').textContent=markGet()?'Tippe auf die Markierung, um sie zu löschen, oder woanders hin, um sie zu versetzen.':(G.touch?'Tippe':'Klick')+' auf die Karte: Dort kommt deine Markierung hin. „Was jetzt?“ zeigt dir dann den Weg.';
    mb.querySelector('[data-q="clear"]').hidden=!markGet();}
  function openMap(){if(!mb.hidden)return true;if(G.state==='play'){mapBack='play';G.setState('modal');}else if(G.state==='modal')mapBack='modal';else return false;
    mb.hidden=false;mapSize();mapSub();mapDraw();return true;}
  function closeMap(){if(mb.hidden)return;mb.hidden=true;try{G.save();}catch(e){}if(mapBack==='play'&&G.state==='modal')G.setState('play');}
  function mapTap(cx,cy){if(!S().maps[S().world])return null;const r=qcv.getBoundingClientRect();if(!r.width)return null;
    const x=(cx-r.left)/r.width*G.WX,z=(cy-r.top)/r.height*G.WZ;if(x<0||z<0||x>G.WX||z>G.WZ)return null;
    const m=markGet(),near=m&&Math.hypot(m.x-x,m.z-z)<Math.max(3,G.WX/r.width*22);
    if(near){markSet(null);G.SND.no();}else{markSet(x,z);G.SND.coin();}
    mapSub();mapDraw();return markGet();}
  qcv.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();mapTap(e.clientX,e.clientY);});
  mb.addEventListener('click',e=>{const b=e.target.closest('button[data-q]');if(!b){if(e.target===mb)closeMap();return;}
    if(b.dataset.q==='close')closeMap();else if(b.dataset.q==='clear'){markSet(null);mapSub();mapDraw();}});
  $('miniWrap').addEventListener('click',e=>{e.stopPropagation();openMap();});
  $('miniWrap').addEventListener('mousedown',e=>e.stopPropagation());
  addEventListener('resize',()=>{if(!mb.hidden)mapSize();});

  /* ================= 6: alte Ausrüstung verkaufen ================= */
  const special=i=>{const n=(G.SWORDS[i]||{}).name||'';return n==='Bossessword'||n==='Mastersword';};
  function oldList(t){const s=S(),L=[];let v=0;
    if(t==='s'){if(s.disarmed||!(s.sword>0))return{L,v};const ref=G.swDmg(s.sword);
      for(const i of s.ownS)if(i>0&&i!==s.sword&&!special(i)&&!G.enhS(i)&&G.swDmg(i)<ref){L.push(i);v+=G.sellS(i);}}
    else if(t==='b'){if(!(s.bow>=0))return{L,v};const ref=G.bwDmg(s.bow);
      for(const i of s.ownB)if(i!==s.bow&&!G.enhB(i)&&G.bwDmg(i)<ref){L.push(i);v+=G.sellB(i);}}
    else{s.spareA.forEach((q,k)=>{const cur=s.armor[q[1]];if(cur>0&&q[0]<cur&&!(q[2]>0)){L.push(k);v+=G.sellA(q[0],q[1]);}});}
    return{L,v};}
  let armed=null,armedAt=0;
  function sellOld(t){const s=S(),o=oldList(t);if(!o.L.length)return 0;
    if(t==='s'){s.ownS=s.ownS.filter(i=>o.L.indexOf(i)<0);for(const i of o.L)delete G.enh().s[i];}
    else if(t==='b'){s.ownB=s.ownB.filter(i=>o.L.indexOf(i)<0);for(const i of o.L)delete G.enh().b[i];}
    else{for(const k of o.L.slice().sort((a,b)=>b-a))s.spareA.splice(k,1);}
    G.addCoins(o.v);G.SND.coin();G.toast(o.L.length+(o.L.length===1?' Teil':' Teile')+' verkauft: +'+G.fmt(o.v)+' Münzen');G.resetSig();return o.L.length;}
  const NAMES={s:['Schwerter','das Schwert in deiner Hand'],b:['Bögen','dein Bogen'],a:['Rüstungsteile','die Rüstung, die du anhast']};
  function oldHtml(t){const o=oldList(t);if(!o.L.length)return'';const n=o.L.length,on=armed===t&&performance.now()-armedAt<8000;
    const full=G.S.coins+o.v>G.bagCap()?' · Achtung: So viele Münzen passen nicht in deine Tasche!':'';
    return G.grp('Aufräumen')+G.row(false,G.swt('#f4c430'),'Alte '+NAMES[t][0]+' verkaufen',n+(n===1?' Teil ist':' Teile sind')+' schwächer als '+NAMES[t][1]+'. Verbesserte (+1 und mehr) und besondere Teile bleiben.'+full,
      '<span class="acts">'+(on?G.act('Wirklich '+n+(n===1?' Teil':' Teile')+' für '+G.fmt(o.v)+' Münzen verkaufen?','qol:old:'+t)+G.act('Nein','qol:oldx'):G.act('Alle verkaufen +'+G.fmt(o.v),'qol:old:'+t))+'</span>');}
  G.tabExt('iswords',()=>oldHtml('s'));G.tabExt('ibows',()=>oldHtml('b'));G.tabExt('iarmor',()=>oldHtml('a'));

  /* ================= 8: Schnellleiste aufräumen ================= */
  let sel=-1;
  const hot=()=>S().hot,n=()=>G.slotCount();
  function itemOf(it){const s=S();if(!it)return null;
    if(it==='sword')return{name:s.disarmed?'Schwert (liegt am Boden)':G.SWORDS[s.sword].name,icon:s.disarmed?'':G.swordIcon(s.sword)};
    if(it==='bow')return s.bow>=0?{name:G.BOWS[s.bow].name,icon:G.bowIcon(s.bow),cnt:G.arrowCount()}:{name:'Bogen',icon:''};
    if(G.TOOLS[it]){let ic='';try{ic=G.TOOLS[it].icon();}catch(e){}return{name:G.TOOLS[it].name||it,icon:ic};}
    if(G.FOODS[it])return{name:G.FOODS[it].name,icon:G.foodIcon(it),cnt:s.food[it]||0};
    return{name:String(it),icon:''};}
  function fixSel(a,b){const s=S();if(s.sel===a)s.sel=b;else if(s.sel===b)s.sel=a;if(!s.hot[s.sel])s.sel=0;}
  function swap(a,b){const h=hot(),N=n();if(a===b||a<1||b<1||a>=N||b>=N)return false;const t=h[a];h[a]=h[b];h[b]=t;fixSel(a,b);G.resetSig();return true;}
  function takeOut(i){const s=S(),h=hot();if(i<1||i>=n()||!h[i])return false;const it=h[i];
    if(G.FOODS[it]){const b=data().bag;b[it]=(b[it]||0)+(s.food[it]||0);delete s.food[it];}
    h[i]=null;if(s.sel===i)s.sel=0;G.resetSig();return true;}
  function freeSlot(pref){const h=hot();if(pref>=1&&pref<n()&&!h[pref])return pref;for(let i=1;i<n();i++)if(!h[i])return i;return -1;}
  function outside(){const s=S(),h=hot(),L=[],b=data().bag;
    for(const id in b)if(b[id]>0&&G.FOODS[id])L.push({k:'food',id,name:G.FOODS[id].name,icon:G.foodIcon(id),cnt:b[id],t:G.FOODS[id].desc||('heilt '+G.fmt(G.FOODS[id].heal)+' ♥')});
    if(s.bow>=0&&h.indexOf('bow')<0)L.push({k:'bow',id:'bow',name:G.BOWS[s.bow].name,icon:G.bowIcon(s.bow),cnt:G.arrowCount(),t:'Bogen · '+G.arrowCount()+' Pfeile'});
    for(const id in G.TOOLS){if(h.indexOf(id)>=0)continue;let own=false;try{own=!!(G.TOOLS[id].own&&G.TOOLS[id].own());}catch(e){}if(!own)continue;let ic='';try{ic=G.TOOLS[id].icon();}catch(e){}L.push({k:'tool',id,name:G.TOOLS[id].name||id,icon:ic,t:'Werkzeug'});}
    return L;}
  function putIn(k,id,pref){const s=S(),h=hot();
    if(k==='food'){const b=data().bag,have=b[id]||0;if(!(have>0)||!G.FOODS[id])return 0;
      const inBar=h.indexOf(id)>=0;let slot=-1;if(!inBar){slot=freeSlot(pref);if(slot<0){G.toast('Die Leiste ist voll. Nimm erst etwas heraus.');G.SND.no();return 0;}}
      const max=G.FOODS[id].max,cur=s.food[id]||0,add=Math.min(have,max-cur);if(add<=0){G.toast('Mehr als '+max+' passen nicht in einen Platz.');G.SND.no();return 0;}
      if(!inBar)h[slot]=id;s.food[id]=cur+add;b[id]=have-add;if(b[id]<=0)delete b[id];G.resetSig();G.SND.buy();return add;}
    if(h.indexOf(id)>=0)return 0;
    const slot=freeSlot(pref);if(slot<0){G.toast('Die Leiste ist voll. Nimm erst etwas heraus.');G.SND.no();return 0;}
    if(k==='bow'){if(!(s.bow>=0))return 0;h[slot]='bow';}else{if(!G.TOOLS[id])return 0;h[slot]=id;}
    G.resetSig();G.SND.buy();return 1;}
  function move(i,d){const N=n(),j=i+d;if(i<1||j<1||j>=N)return false;swap(i,j);sel=j;return true;}
  function barHtml(){const s=S(),h=hot(),N=n();let b='';
    for(let i=0;i<N;i++){const it=itemOf(h[i]);b+='<button type="button" data-a="qol:sl:'+i+'" data-qs="'+i+'" class="qs'+(i===sel?' sel':'')+(i===0?' lock':'')+(!h[i]?' empty':'')+'"'+(it&&it.icon?' style="background-image:url('+it.icon+')"':'')+' title="'+G.esc(it?it.name:'leer')+'"><kbd>'+(i+1)+'</kbd>'+(it&&it.cnt!==undefined?'<em>'+G.fmt(it.cnt)+'</em>':'')+'</button>';}
    let info='';
    if(sel===0)info='<span>Das Schwert bleibt immer auf Platz 1.</span>';
    else if(sel>0&&sel<N&&h[sel]){const it=itemOf(h[sel]);info='<b>'+G.esc(it.name)+'</b><span class="acts">'+G.act('◀','qol:mv:'+sel+':-1',sel<=1)+G.act('▶','qol:mv:'+sel+':1',sel>=N-1)+G.act('Herausnehmen','qol:out:'+sel)+'</span><span style="color:var(--muted);font-size:12px">oder '+(G.touch?'tippe':'klick')+' einen anderen Platz an zum Tauschen</span>';}
    else if(sel>0&&sel<N)info='<span>Leerer Platz. Leg unten etwas hinein.</span>';
    else info='<span style="color:var(--muted)">'+(G.touch?'Tippe':'Klick')+' einen Platz an. '+(G.touch?'Du kannst Sachen auch ziehen.':'Du kannst Sachen auch mit der Maus ziehen.')+'</span>';
    const out=outside();let o='';
    for(const x of out)o+='<div class="qb"><i class="ic" style="background-image:url('+x.icon+')"></i><span>'+G.esc(x.name)+(x.k==='food'?' ×'+G.fmt(x.cnt):'')+'<small>'+G.esc(x.t||'')+'</small></span>'+G.act('In die Leiste','qol:in:'+x.k+':'+x.id)+'</div>';
    return G.grp('Schnellleiste aufräumen')+'<div class="qbar">'+b+'</div><div class="qinfo">'+info+'</div>'+
      G.grp('Nicht in der Leiste'+(out.length?'':' · nichts'))+(out.length?'<div class="qbag">'+o+'</div>':'')+(Object.keys(data().bag).length?'<p style="margin:4px 0 0;color:var(--muted);font-size:12px">Essen, das du herausnimmst, bleibt in deiner Tasche.</p>':'');}
  G.tabExt('istuff',barHtml);

  HOOK.shopAct.push((k,a)=>{if(k!=='qol')return false;const c=a[1];
    if(c==='sl'){const i=+a[2];if(performance.now()<noClick)return true;
      if(sel>0&&i>0&&sel!==i){swap(sel,i);sel=-1;G.SND.buy();}else sel=sel===i?-1:i;return true;}
    if(c==='out'){takeOut(+a[2]);sel=-1;return true;}
    if(c==='mv'){move(+a[2],+a[3]);return true;}
    if(c==='in'){putIn(a[2],a[3],sel);sel=-1;return true;}
    if(c==='old'){const t=a[2];if(armed===t&&performance.now()-armedAt<8000){armed=null;sellOld(t);}else{armed=t;armedAt=performance.now();}return true;}
    if(c==='oldx'){armed=null;return true;}
    return false;});

  // Ziehen: im Inventar (Maus und Finger) und in der Schnellleiste unten (nur Maus, wenn der Zeiger frei ist)
  let drag=null,noClick=0,ghost=null;
  const slotAt=(x,y)=>{const el=document.elementFromPoint(x,y);if(!el)return null;const q=el.closest('[data-qs]');if(q)return{el:q,i:+q.dataset.qs};const h=el.closest('#hotbar .slot');return h?{el:h,i:+h.dataset.i}:null;};
  function dragStart(e,i,src){if(i<1||!hot()[i])return;drag={i,x:e.clientX,y:e.clientY,on:false,src,id:e.pointerId,over:null};}
  document.addEventListener('pointerdown',e=>{if(e.button>0)return;const q=e.target.closest&&e.target.closest('[data-qs]');
    if(q&&G.state==='shop'){dragStart(e,+q.dataset.qs,'inv');return;}
    const h=e.target.closest&&e.target.closest('#hotbar .slot');if(h&&e.pointerType==='mouse'&&document.pointerLockElement==null)dragStart(e,+h.dataset.i,'bar');},true);
  document.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;
    if(!drag.on){if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<8)return;drag.on=true;ghost=document.createElement('div');ghost.id='qGhost';const it=itemOf(hot()[drag.i]);if(it&&it.icon)ghost.style.backgroundImage='url('+it.icon+')';document.body.appendChild(ghost);}
    ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';e.preventDefault();
    const t=slotAt(e.clientX,e.clientY);const el=t&&t.i>0?t.el:null;if(el!==drag.over){if(drag.over)drag.over.classList.remove('over','qover');drag.over=el;if(el)el.classList.add(el.dataset.qs!==undefined?'over':'qover');}},{passive:false});
  function dragEnd(e){if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;if(d.over)d.over.classList.remove('over','qover');if(ghost){ghost.remove();ghost=null;}if(!d.on)return;
    noClick=performance.now()+350;const t=e.type==='pointerup'?slotAt(e.clientX,e.clientY):null;
    if(t&&t.i>0&&t.i!==d.i&&swap(d.i,t.i)){sel=-1;G.SND.buy();try{G.save();}catch(err2){}}
    if(G.state==='shop')G.renderShop();}
  document.addEventListener('pointerup',dragEnd,true);document.addEventListener('pointercancel',dragEnd,true);
  addEventListener('click',e=>{if(performance.now()<noClick&&e.target.closest&&e.target.closest('#hotbar,[data-qs]')){e.stopPropagation();e.preventDefault();}},true);

  /* ================= Takt ================= */
  HOOK.update.push(dt=>{if(G.state!=='play')return;try{magnet(dt);autoEat();homeTick(dt);markTick();}catch(e){err(e);}});
  HOOK.hud.push(()=>{const s=S(),show=data().warn&&G.state==='play'&&s.hp>0&&s.hp<G.maxHp()*LOW;if(low.hidden===show)low.hidden=!show;
    if(home&&G.state!=='play'&&G.state!=='modal')homeStop();mapDraw();});
  HOOK.death.push(()=>homeStop());HOOK.world.push(()=>{homeStop();sel=-1;});
  addEventListener('keydown',e=>{
    if(!mb.hidden&&(e.code==='Escape'||e.code==='KeyM')){e.preventDefault();e.stopImmediatePropagation();closeMap();return;}
    if(!box.hidden&&e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeSet();return;}
    if(e.code==='KeyM'&&G.state==='play'&&!e.repeat&&!(e.target&&e.target.tagName==='INPUT')){e.preventDefault();openMap();}},true);

  /* ================= Drei-Punkte-Menü (mods/ui.js) ================= */
  const MI=G.shared.uiMenuItems||(G.shared.uiMenuItems=[]);
  MI.push({id:'qmap',label:'Karte und Markierung',run(){openMap();}},{id:'qhome',label:'Zurück ins Lager',run(){homeStart();}},{id:'qset',label:'Einstellungen',run(){openSet('play');}});

  G.shared.qol={data,apply,openSet,closeSet,openMap,closeMap,mapTap,mark,markSet,markGet,homeStart,homeStop,homeWhy,get home(){return home;},
    oldList,sellOld,takeOut,putIn,swap,move,outside,pickFood,magnetOk,get magR(){return magR();},get pulled(){return pulled;},get autoAte(){return autoAte;},
    get sel(){return sel;},set sel(v){sel=v;},CFG:{SENS_MIN,SENS_MAX,MAG_R,MAG_VIP,HOME_T,HOME_FIGHT,MARK_DONE,LOW,EAT_AT,EAT_GOLD,EAT_CD}};
});
