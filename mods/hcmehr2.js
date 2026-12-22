/* Hardcore-Welt: noch mehr Ideen, Teil 2 (Vater, 21.12.: „alle“). Gilt nur in der Hardcore-Welt (mods/hcwelt.js).
   1. Hund als Begleiter: ein streunender Hund auf der Wiese. Zweimal füttern (Apfel oder Fisch), dann folgt er dir.
      Er bellt, wenn ein Zombie nah kommt (Ton und Hinweis), und findet Kräuter (läuft hin, zeigt sie dir und bringt eins).
      Er kann nicht sterben: kommt ihm ein Zombie zu nah, läuft er jaulend zum Haus und kommt später wieder.
   2. Werkbank (neben dem Haus, rechts): Speer (weit), Steinaxt (viel Schaden, langsam), Holzschild (jeder 3. Treffer geht nicht auf den Körper)
      und Angel. Material (Holz, Steine, Schnur) aus dem Rucksack von mods/hcextra.js. Speer und Axt kommen in die Hardcore-Leiste.
   3. Angeln: mit der Angel am Teich oder Fluss. Warten, Biss, rechtzeitig tippen. Fisch roh essen (kann übel machen) oder am Lagerfeuer braten.
   4. Infektion: der Biss eines Starken Zombies kann dich anstecken. Du wirst grün (Bildrand und Hand), mit der Zeit schlimmer
      (Stufe 2: Ausdauer sinkt, Stufe 3: ab und zu wird ein Körperteil schlechter). Das Gegenmittel liegt in der Höhle (UG2) und der Unbekannte hat eins.
   5. Ziel-Tafel: 8 Aufgaben. Fertige Aufgaben geben Abzeichen (Erfolge im Abenteuer), die bleiben auch nach dem Tod.
      Tafel im Reiter „Modi“ und im Rucksack.
   Lauf-Sachen hängen am Hardcore-Lauf (G.shared.hcwelt.run().hm2, beim Tod weg). Ziele und Abzeichen: G.data('hcmehr2').
   Haken: hcwelt.js (api.moreWp, api.applyHot), hcextra.js (addPack, addFire, makeSick, nearFire). Alle Zahlen sind Vorschläge (CFG).
   Für Tests: G.shared.hcmehr2 */
MVZ.mod('hcmehr2',function(G){
  'use strict';
  const {HOOK,P,M}=G,SH=G.shared,HC=SH.hcwelt;
  const err=e=>console.error('Mod-Fehler',e);
  if(!HC){console.error('Mod-Fehler','hcmehr2.js braucht hcwelt.js');return;}
  const hyp=Math.hypot,clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a,b)=>a+Math.random()*(b-a);

  /* ================= Werte (alles Vorschlag) ================= */
  const CFG={
    /* 1. Hund */
    DOG:{home:[28+(HC.OX||0),38+(HC.OZ||0)],   /* bigmap: Haus-Gegend verschoben */     // hier streunt er herum
      feed:2,              // so oft füttern, bis er dir folgt
      speed:7.6,           // so schnell läuft er (du rennst 7,2)
      follow:2.4,          // Abstand hinter dir
      far:26,              // weiter weg: er springt zu dir (zum Beispiel nach der Treppe)
      bark:14,             // so nah muss ein Zombie sein, dann bellt er
      barkSay:6,           // Hinweis höchstens alle 6 s
      scared:1.5,          // so nah darf ihm ein Zombie kommen, sonst läuft er weg
      flee:20,             // so lange bleibt er dann im Haus
      herb:100,            // alle 100 s sucht er ein Kraut
      herbR:40},           // so weit sucht er
    /* 2. Werkbank. Material aus mods/hcextra.js */
    BENCH:{x:20.4+(HC.OX||0),z:7.1+(HC.OZ||0)},   /* bigmap */
    CRAFT:{speer:{holz:3,stein:1,schnur:1},axt:{holz:2,stein:3,schnur:1},schild:{holz:4,schnur:1},angel:{holz:2,schnur:2}},
    WP:{speer:{name:'Speer',dmg:45,cd:.8,reach:4.3,cone:.8,push:.9},          // weit, aber schmal zielen
        axt:{name:'Steinaxt',dmg:130,cd:1.25,reach:2.5,cone:.5,push:1.3}},     // viel Schaden, langsam
    SHIELD:{every:3,uses:10},   // jeder 3. Zombie-Treffer geht auf den Schild, nach 10 geblockten Treffern ist er kaputt
    /* 3. Angeln */
    FISH:{wait:[4,9],          // Sekunden bis zum Biss
      win:1.4,                 // so lange hast du Zeit zum Tippen
      fish:.8,plaster:.08,     // 80 % Fisch, 8 % ein Pflaster in einer Dose, sonst ein alter Stiefel
      raw:{food:6,sick:.25},   // roher Fisch: +6 Essen, 25 % übel
      fried:{food:20,stam:5},  // gebratener Fisch: +20 Essen, +5 Ausdauer
      walk:3},                 // so weit darfst du dich beim Angeln bewegen
    /* 4. Infektion */
    INF:{chance:.35,           // so oft steckt ein Biss vom Starken Zombie an
      step:150,                // alle 150 s eine Stufe schlimmer (bis Stufe 3)
      stam:.35,                // ab Stufe 2: Ausdauer −0,35 pro Sekunde
      hit:60,                  // ab Stufe 3: alle 60 s wird ein Körperteil schlechter
      vial:[184.3,47.6]},      // Gegenmittel in UG2 (hinten, zwischen den Mauern)
    GOAL_PTS:3                 // Erfolgspunkte pro Abzeichen
  };

  /* ================= Daten ================= */
  const DDEF={goals:{},fish:0,built:{},cured:0};
  let dc=null;
  function D(){const m=G.S.mods;if(dc&&m&&m.hcmehr2===dc)return dc;dc=G.data('hcmehr2',DDEF);
    for(const k of['goals','built'])if(!dc[k]||typeof dc[k]!=='object')dc[k]={};return dc;}
  const HDEF={dog:0,stay:0,feed:0,fisch:0,bfisch:0,gm:0,vial:0,angel:0,schild:0,inf:null,cnt:0};
  function H(){const r=HC.run();let h=r.hm2;if(!h||typeof h!=='object')h=r.hm2={};for(const k in HDEF)if(!(k in h))h[k]=HDEF[k];
    if(h.inf&&typeof h.inf!=='object')h.inf=null;return h;}
  const inW=()=>{try{return HC.inWorld();}catch(e){return false;}};
  const X=()=>{try{const E=SH.hcextra;return E?E.X():null;}catch(e){return null;}};
  const K=()=>SH.koerper||null;
  const q=()=>HC.quick?HC.CFG.QUICK:1;
  const say=t=>{try{G.toast(t);}catch(e){}};
  const beep=(...a)=>{try{G.beep(...a);}catch(e){}};
  const ft=(x,y,z,t,c)=>{try{G.floatText(x,y,z,t,c||'gain');}catch(e){}};
  const alive=z=>HC.alive(z)&&HC.isHc(z);
  const caveHere=()=>HC.inCave(P.x,P.z);
  const MATN={holz:'Holz',stein:'Steine',schnur:'Schnur'};

  /* ================= Waffen: Speer und Steinaxt ================= */
  Object.assign(HC.CFG.WP,CFG.WP);
  HC.moreWp=(HC.moreWp||[]).concat(['speer','axt']);
  const ICONS={speer:[['.......s','......ss','.....bs.','....b...','...b....','..b.....','.b......','b.......'],{b:'#8a5a2c',s:'#9a9aa2'}],
    axt:[['....sss.','...ssss.','...bsss.','...b.ss.','..b.....','.b......','b.......','b.......'],{b:'#8a5a2c',s:'#8c8c94'}]};
  function melee(kind){
    if(!inW())return;const w=CFG.WP[kind],k=K();
    P.atkCd=w.cd/Math.max(.25,G.MOD.atkSpeed||1);P.swing=.0001;try{G.SND.swing();}catch(e){}
    const fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);let best=null,bd=1e9;
    for(const z of G.zombies){if(!alive(z))continue;const dx=z.x-P.x,dz=z.z-P.z,d=hyp(dx,dz),rr=w.reach*((z.t&&z.t.size)||1)**.3;
      if(d>rr||Math.abs(z.y-P.y)>2.5)continue;if(d>.7&&(dx*fx+dz*fz)/d<w.cone)continue;if(G.losBlocked(P.x,P.z,z.x,z.z))continue;if(d<bd){bd=d;best=z;}}
    if(!best)return;
    let dmg=w.dmg;try{if(k&&k.armMul)dmg*=k.armMul(HC.run().bp);}catch(e){}
    const l=bd||1,ux=(best.x-P.x)/l,uz=(best.z-P.z)/l,push=w.push*8;
    best.kx=(best.kx||0)+ux*push;best.kz=(best.kz||0)+uz*push;best.recoil=.14;best.rx=ux;best.rz=uz;
    HC.hitZ(best,dmg,'messer',false,false);try{G.SND.hit();}catch(e){}
    G.puff(best.x,best.y+1.2,best.z,kind==='axt'?[.6,.6,.62]:[.8,.7,.5],kind==='axt'?7:4);
  }
  function handDraw(id){return(mesh,m,a)=>{try{
    if(id==='speer'){mesh.box(m,-.025,-.3,-.025,.025,1.35,.025,[.55,.36,.18]);mesh.box(m,-.05,1.35,-.02,.05,1.47,.02,[.6,.6,.64]);mesh.box(m,-.025,1.47,-.015,.025,1.58,.015,[.6,.6,.64]);mesh.box(m,-.035,1.28,-.035,.035,1.36,.035,[.9,.86,.7]);}
    else{mesh.box(m,-.03,-.08,-.03,.03,.72,.03,[.55,.36,.18]);mesh.box(m,-.05,.52,-.06,.24,.74,.06,[.52,.52,.56]);mesh.box(m,.2,.48,-.065,.28,.78,.065,[.62,.62,.66]);mesh.box(m,-.04,.56,-.04,.04,.68,.04,[.9,.86,.7]);}
  }catch(e){}};}
  for(const id of['speer','axt']){const w=CFG.WP[id];
    G.toolDef('hcw_'+id,{name:w.name,icon:()=>G.sprite('hcw_'+id,ICONS[id][0],ICONS[id][1]),own:()=>false,dmg:()=>w.dmg,use(){melee(id);},hand:handDraw(id)});}

  /* ================= Fenster ================= */
  G.css(`
#hm2Box{position:fixed;inset:0;z-index:9002;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:8px}
#hm2Box[hidden]{display:none}
#hm2Box .bx{width:min(620px,94vw);max-height:92vh;overflow:auto;background:#241c1c;color:#f1e6d6;border:4px solid #6b2a24;box-shadow:0 0 0 3px #0b0b0b,0 10px 30px rgba(0,0,0,.6);padding:14px 20px;font-size:16px;line-height:1.4;text-align:left}
#hm2Box h3{margin:0 0 8px;font:700 16px/1.2 var(--f-display);color:#ff8a6a}
#hm2Box p{margin:0 0 8px}
#hm2Box .msg{background:#3a2a12;border:2px solid #000;padding:4px 8px;margin-bottom:8px;color:#ffe27a;font-weight:600}
#hm2Box .ch{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px}
#hm2Box .ch span{background:rgba(255,255,255,.08);border:2px solid #111;padding:2px 8px;font-weight:600;font-size:14px}#hm2Box .ch span b{color:#ffd23a}
#hm2Box .rw{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.06);border:2px solid #111;padding:4px 8px;margin-bottom:4px}
#hm2Box .rw b{flex:1}#hm2Box .rw small{display:block;font-weight:400;opacity:.8;font-size:13px}
#hm2Box .rw.ok{background:rgba(255,210,58,.13);border-color:#7a5a10}
#hm2Box button{min-width:120px;min-height:40px;font:700 14px var(--f-display);background:#8a2a1c;color:#fff;border:3px solid #111;cursor:pointer}
#hm2Box .rw button{min-width:96px;min-height:36px;font-size:13px}
#hm2Box button.alt{background:#4a4a4a}#hm2Box button[disabled]{opacity:.4;cursor:default}
#hm2Box .bt{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px}
.hm2Md{flex:none;width:34px;height:34px;border-radius:50%;border:3px solid #111;display:flex;align-items:center;justify-content:center;font:700 15px var(--f-display);background:#4a4444;color:#8a8080}
.hm2Md.on{background:radial-gradient(circle at 35% 30%,#fff3a0,#f4c430 45%,#b07a10);color:#5a3a00;box-shadow:0 0 6px #ffd23a}
#hm2Box .st{font-size:13px;font-weight:700;color:#9be36a;white-space:nowrap}#hm2Box .st.no{color:#c8b8a8;font-weight:600}
body.touch #hm2Box .bx{padding:8px 12px;font-size:13px;line-height:1.3;max-height:96vh}body.touch #hm2Box h3{font-size:13px;margin-bottom:5px}
body.touch #hm2Box .rw{padding:2px 6px;gap:6px;margin-bottom:3px}body.touch #hm2Box .rw b{font-size:12px;line-height:1.15}body.touch #hm2Box .rw small{font-size:10px;line-height:1.15}
body.touch #hm2Box button{min-height:34px;min-width:90px;font-size:12px}body.touch #hm2Box .rw button{min-height:30px;min-width:66px;font-size:11px;padding:0 4px}
body.touch #hm2Box .grid{display:grid;grid-template-columns:1fr 1fr;gap:0 6px}body.touch #hm2Box .ch span{padding:1px 5px;font-size:11px}
body.touch .hm2Md{width:24px;height:24px;font-size:11px;border-width:2px}body.touch #hm2Box .st{font-size:10px}body.touch #hm2Box .hint{display:none}
`);
  let bx=null,bxOpen=false,bxFrom=false,acts=[],view=null,bxMsg='';
  const BENCHX=[];   /* hcmehr3: Haken addBench(fn) für weitere Werkbank-Zeilen */
  function root(){if(bx)return bx;bx=document.createElement('div');bx.id='hm2Box';bx.hidden=true;bx.innerHTML='<div class="bx"></div>';document.body.appendChild(bx);
    const stop=e=>e.stopPropagation();for(const ev of['mousedown','mouseup','touchstart','touchend','touchmove','pointerdown','pointerup','contextmenu','wheel'])bx.addEventListener(ev,stop);
    bx.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button');if(!b||b.disabled)return;e.preventDefault();const a=acts[+b.dataset.x];if(!a)return;
      if(a.close)closeBox();if(a.fn){try{const m=a.fn();if(typeof m==='string')bxMsg=m;}catch(er){err(er);}}if(!a.close&&bxOpen)draw();});
    return bx;}
  const row=(name,small,btn,cls)=>'<div class="rw'+(cls?' '+cls:'')+'"><b>'+G.esc(name)+'<small>'+G.esc(small)+'</small></b>'+btn+'</div>';
  function draw(){acts=[];const A=(t,fn,o)=>{o=o||{};acts.push({fn,close:!!o.close});return '<button type="button" data-x="'+(acts.length-1)+'"'+(o.dis?' disabled':'')+(o.alt?' class="alt"':'')+'>'+G.esc(t)+'</button>';};
    let v;try{v=view(A);}catch(e){err(e);v={title:'Fehler',html:'',foot:A('Fertig',null,{close:true})};}
    root().querySelector('.bx').innerHTML='<h3>'+G.esc(v.title)+'</h3>'+(bxMsg?'<div class="msg">'+G.esc(bxMsg)+'</div>':'')+v.html+'<div class="bt">'+v.foot+'</div>';}
  function open(fn,msg){
    try{const E=SH.hcextra;if(E&&E.boxOpen)E.closeBox();}catch(e){}
    if(HC.boxOpen)return false;view=fn;bxMsg=msg||'';root();draw();
    if(!bxOpen){bxFrom=G.state==='play';if(bxFrom)G.setState('modal');}bx.hidden=false;bxOpen=true;return true;}
  function closeBox(){if(!bx||!bxOpen)return;bx.hidden=true;bxOpen=false;if(bxFrom&&G.state==='modal')G.setState('play');bxFrom=false;rowSig='';}
  window.addEventListener('keydown',e=>{if(!bxOpen)return;if(e.code==='Escape'||e.code==='Enter'||e.code==='KeyB'){closeBox();e.preventDefault();e.stopImmediatePropagation();}},true);

  /* ================= 2. Werkbank ================= */
  const CRN={speer:'Speer',axt:'Steinaxt',schild:'Holzschild',angel:'Angel'};
  const CRT={speer:'Sticht weit ('+CFG.WP.speer.reach+' Blöcke), '+CFG.WP.speer.dmg+' Schaden. Gut zielen!',
    axt:CFG.WP.axt.dmg+' Schaden, aber langsam.',
    schild:'Jeder '+CFG.SHIELD.every+'. Zombie-Treffer geht auf den Schild. Hält '+CFG.SHIELD.uses+' Treffer.',
    angel:'Zum Angeln am Teich oder Fluss.'};
  const costTxt=k=>Object.keys(CFG.CRAFT[k]).map(m=>CFG.CRAFT[k][m]+' '+MATN[m]).join(', ');
  const have=k=>{const r=HC.run(),h=H();return k==='speer'||k==='axt'?!!(r.wp&&r.wp[k]):k==='schild'?h.schild>0:!!h.angel;};
  function craftWhy(k){
    if(!inW())return 'Das geht nur in der Hardcore-Welt.';
    const c=CFG.CRAFT[k];if(!c)return '?';const x=X();if(!x)return 'Dafür fehlt der Rucksack (hcextra).';
    if(have(k))return k==='schild'?'Du hast schon einen Schild.':'Das hast du schon.';
    for(const m in c)if(!(x[m]>=c[m]))return 'Dir fehlt '+MATN[m]+': du brauchst '+costTxt(k)+'.';
    return '';}
  function craft(k){
    const w=craftWhy(k);if(w){try{G.SND.no();}catch(e){}return w;}
    const x=X(),c=CFG.CRAFT[k],r=HC.run(),h=H();for(const m in c)x[m]-=c[m];
    if(k==='speer'||k==='axt'){r.wp[k]=true;r.sel=k;try{if(HC.applyHot)HC.applyHot(k);}catch(e){err(e);}}
    else if(k==='schild'){h.schild=CFG.SHIELD.uses;h.cnt=0;}
    else h.angel=1;
    D().built[k]=1;
    G.puff(CFG.BENCH.x,1.2,CFG.BENCH.z,[.8,.6,.35],12);beep(300,.08,'square',.03);setTimeout(()=>beep(420,.08,'square',.03),110);setTimeout(()=>beep(620,.14,'triangle',.04),220);
    rowSig='';G.save();
    return CRN[k]+' gebaut!'+(k==='speer'||k==='axt'?' Er ist jetzt in deiner Leiste.':k==='schild'?' Er schützt dich von selbst.':' Geh damit ans Wasser.');}
  function vBench(A){const x=X()||{holz:0,stein:0,schnur:0};
    let h='<div class="ch"><span>Holz <b>'+x.holz+'</b></span><span>Steine <b>'+x.stein+'</b></span><span>Schnur <b>'+x.schnur+'</b></span></div><div class="grid">';
    for(const k of['speer','axt','schild','angel']){const hv=have(k);
      h+=row(CRN[k]+(hv?' (hast du)':''),costTxt(k)+'. '+CRT[k],A('Bauen',()=>craft(k),{dis:!!craftWhy(k)}),hv?'ok':'');}
    for(const f of BENCHX)try{h+=f(A,row)||'';}catch(e){err(e);}   /* hcmehr3: weitere Zeilen (Reparieren, Kleidung) */
    h+='</div><p class="hint"><small>Holz: an Büschen. Steine: graue Haufen. Schnur: in Truhen.</small></p>';
    return{title:'Werkbank',html:h,foot:A('Fertig',null,{close:true})};}
  function openBench(){return open(vBench);}

  /* ================= 3. Angeln ================= */
  let fish=null;          // {st:'wait'|'bite'|'end', t, x, z, px, pz}
  function waterSpot(){let best=null,bd=9;if(caveHere())return null;
    for(let a=0;a<12;a++){const an=a/12*6.283;for(const d of[1,1.8,2.6,3.4]){const x=P.x+Math.sin(an)*d,z=P.z-Math.cos(an)*d;if(G.tileAt(x,z)==='W'&&d<bd){bd=d;best=[x,z];}}}
    if(best){/* Schwimmer etwas weiter hinaus aufs Wasser */const dx=best[0]-P.x,dz=best[1]-P.z,l=hyp(dx,dz)||1;for(const e of[2,1.5,1,.5,0]){const x=best[0]+dx/l*e,z=best[1]+dz/l*e;if(G.tileAt(x,z)==='W')return[x,z];}}
    return best;}
  function startFish(){
    if(!inW())return 'Das geht nur in der Hardcore-Welt.';const h=H();
    if(!h.angel)return 'Du hast keine Angel. Bau eine an der Werkbank (rechts neben dem Haus).';
    if(fish&&fish.st!=='end')return 'Du angelst schon.';
    const w=waterSpot();if(!w)return 'Geh dafür ans Wasser (Teich oder Fluss).';
    fish={st:'wait',t:rnd(CFG.FISH.wait[0],CFG.FISH.wait[1]),x:w[0],z:w[1],px:P.x,pz:P.z};
    P.yaw=Math.atan2(w[0]-P.x,-(w[1]-P.z));beep(500,.12,'sine',.03,-300);fishDraw();
    try{const i=G.S.hot.indexOf('hcw_hand');if(i>=0&&G.S.sel!==i){G.S.sel=i;if(G.resetSig)G.resetSig();}}catch(e){}   // Angel in die freie Hand
    return '';}
  function stopFish(txt){if(!fish)return;fish={st:'end',t:2.2,x:fish.x,z:fish.z,msg:txt||''};fishDraw();}
  function pull(){
    if(!fish||fish.st==='end')return '';
    if(fish.st==='wait'){stopFish('Zu früh gezogen! Der Fisch hat sich erschreckt.');try{G.SND.no();}catch(e){}return 'zu früh';}
    const h=H(),v=Math.random();let got;
    if(v<CFG.FISH.fish){h.fisch++;D().fish=(D().fish|0)+1;got='Du hast einen Fisch gefangen!';ft(fish.x,1.2,fish.z,'+1 Fisch');beep(660,.1,'triangle',.05);setTimeout(()=>beep(990,.16,'triangle',.05),110);}
    else if(v<CFG.FISH.fish+CFG.FISH.plaster){HC.run().items.pflaster++;got='Eine alte Dose! Darin ist ein Pflaster.';ft(fish.x,1.2,fish.z,'+1 Pflaster');beep(700,.12,'triangle',.05);}
    else{got='Nur ein alter Stiefel. Versuch es noch mal!';ft(fish.x,1.2,fish.z,'Stiefel','dmg');beep(200,.2,'triangle',.04,-60);}
    G.puff(fish.x,.2,fish.z,[.7,.85,1],10);stopFish(got);rowSig='';G.save();return got;}
  function fishTick(dt){if(!fish)return;
    if(fish.st==='end'){fish.t-=dt;if(fish.t<=0)fish=null;fishDraw();return;}
    if(!inW()||hyp(P.x-fish.px,P.z-fish.pz)>CFG.FISH.walk){stopFish('Du bist weggelaufen. Die Angel ist wieder eingepackt.');return;}
    fish.t-=dt;
    if(fish.st==='wait'&&fish.t<=0){fish.st='bite';fish.t=CFG.FISH.win;beep(880,.08,'square',.05);setTimeout(()=>beep(880,.08,'square',.05),120);G.puff(fish.x,.15,fish.z,[.75,.9,1],6);}
    else if(fish.st==='bite'&&fish.t<=0)stopFish('Zu spät! Der Fisch ist weggeschwommen.');
    fishDraw();}
  G.css(`
#hm2Fish{position:fixed;left:47%;top:13%;width:min(300px,44vw);z-index:40;display:none;background:rgba(14,22,34,.88);border:3px solid #1d3a5a;border-radius:12px;color:#e6f1ff;padding:8px 10px;text-align:center;font:600 15px system-ui,sans-serif;pointer-events:auto}
#hm2Fish.on{display:block}#hm2Fish.bite{border-color:#ffd23a;animation:hm2Bt .25s steps(2,jump-none) infinite}
@keyframes hm2Bt{from{background:rgba(14,22,34,.88)}to{background:rgba(70,56,10,.92)}}
#hm2Fish .bar{height:8px;background:#0a0f18;border:1px solid #000;border-radius:4px;margin:6px 0;overflow:hidden}#hm2Fish .bar i{display:block;height:100%;background:#5fb2ff}
#hm2Fish button{min-width:150px;min-height:44px;font:700 16px var(--f-display);background:#2a6fd0;color:#fff;border:3px solid #111;border-radius:9px;cursor:pointer}
#hm2Fish.bite button{background:#e0a010;color:#1b1200}#hm2Fish small{display:block;opacity:.75;font-size:12px;margin-top:4px}
body.touch #hm2Fish{font-size:12px;padding:4px 6px;top:12%;left:43%;width:25vw}body.touch #hm2Fish button{min-height:38px;min-width:0;width:100%;font-size:13px}body.touch #hm2Fish small{display:none}
`);
  const fishEl=document.createElement('div');fishEl.id='hm2Fish';fishEl.innerHTML='<div class="tx"></div><div class="bar"><i></i></div><button type="button">Ziehen!</button><small>Taste E oder Leertaste</small>';
  document.body.appendChild(fishEl);
  for(const ev of['pointerdown','mousedown','touchstart','mouseup','touchend'])fishEl.addEventListener(ev,e=>e.stopPropagation());
  fishEl.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();if(e.target.closest('button'))pull();});
  let fishSig='';
  function fishDraw(){const on=!!fish&&inW();
    const s=!on?'':fish.st+'|'+(fish.st==='bite'?Math.ceil(fish.t*10):0)+'|'+(fish.msg||'');if(s===fishSig)return;fishSig=s;
    fishEl.classList.toggle('on',on);if(!on)return;fishEl.classList.toggle('bite',fish.st==='bite');
    fishEl.firstChild.textContent=fish.st==='wait'?'Warte auf einen Biss ...':fish.st==='bite'?'Biss! Schnell ziehen!':fish.msg;
    fishEl.children[1].style.display=fish.st==='bite'?'':'none';fishEl.children[1].firstChild.style.width=(fish.st==='bite'?clamp(fish.t/CFG.FISH.win,0,1)*100:0)+'%';
    fishEl.children[2].style.display=fish.st==='end'?'none':'';fishEl.children[3].style.display=fish.st==='end'?'none':'';}
  window.addEventListener('keydown',e=>{if(!fish||fish.st==='end'||!inW()||G.state!=='play'||e.repeat)return;
    if(e.code==='KeyE'||e.code==='Space'||e.code==='Enter'){pull();e.preventDefault();e.stopImmediatePropagation();}},true);
  function eatFish(kind){
    if(!inW())return '';const h=H(),r=HC.run(),MX=HC.CFG.MAX,k=K();
    if(kind==='raw'?!(h.fisch>0):!(h.bfisch>0))return 'Du hast keinen '+(kind==='raw'?'Fisch.':'gebratenen Fisch.');
    if(k&&k.canEat&&!k.canEat())return 'Dir ist zu übel. Du kannst gerade nichts essen.';
    if(r.food>=MX.food-.5)return 'Du bist satt.';
    if(kind==='raw'){h.fisch--;r.food=Math.min(MX.food,r.food+CFG.FISH.raw.food);try{G.SND.eat();}catch(e){}
      if(Math.random()<CFG.FISH.raw.sick){try{const x=X();if(x&&!x.sick){x.sick=1;x.sickT=0;}if(k)k.E.sick=Math.max(k.E.sick,3);}catch(e){}beep(150,.3,'triangle',.05,-60);return 'Roher Fisch ... igitt, dir ist übel! Brat ihn lieber am Feuer.';}
      return 'Roher Fisch: +'+CFG.FISH.raw.food+' Essen. Gebraten wäre er besser.';}
    h.bfisch--;r.food=Math.min(MX.food,r.food+CFG.FISH.fried.food);r.stam=Math.min(MX.stam,r.stam+CFG.FISH.fried.stam);try{if(k&&k.eat)k.eat();G.SND.eat();}catch(e){}
    ft(P.x,P.y+1.9,P.z,'Bratfisch: +'+CFG.FISH.fried.food+' Essen');return 'Lecker, gebratener Fisch!';}
  function fryFish(){const h=H();if(!(h.fisch>0))return 'Du hast keinen Fisch. Angel einen am Teich.';
    try{const E=SH.hcextra;if(E&&E.nearFire&&!E.nearFire())return 'Dafür musst du am Feuer stehen.';}catch(e){}
    h.fisch--;h.bfisch++;beep(300,.2,'sawtooth',.02,200);return 'Fisch gebraten! Er gibt +'+CFG.FISH.fried.food+' Essen.';}
  function waterBox(){open(A=>{const h=H();
    const html='<p>Hier kannst du angeln oder trinken.</p>'+row('Angeln','Warten, bis es beißt. Dann schnell ziehen! Du hast '+h.fisch+(h.fisch===1?' Fisch.':' Fische.'),A('Angeln',()=>{const m=startFish();if(m)say(m);},{close:true}))+
      row('Trinken','Wasser direkt von hier. Es kann schmutzig sein.'   /* bigmap: viele Gewässer */,A('Trinken',drinkHere,{close:true}));
    return{title:'Am Wasser',html,foot:A('Fertig',null,{close:true,alt:true})};});}
  /* Trinken über den Trink-Punkt von hcwelt.js (unser Punkt kurz aus) */
  function drinkHere(){const it=IT.water;if(!it)return;const r0=it.r;it.r=-1;try{const o=G.getInteract();if(o&&o.id==='hcw-drink'&&o.use)o.use(o);else say('Hier ist kein Wasser.');}catch(e){err(e);}finally{it.r=r0;}}

  /* ================= 4. Infektion ================= */
  const infLv=()=>{const i=H().inf;return i?Math.min(3,1+Math.floor(i.t/CFG.INF.step)):0;};
  function infect(){const h=H();if(h.inf)return false;h.inf={t:0,hitT:0};
    say('Der Starke Zombie hat dich gebissen. Du bist infiziert! Such das Gegenmittel in der Höhle.');beep(120,.5,'sawtooth',.05,-40);rowSig='';return true;}
  function cure(){const h=H();if(!h.inf)return 'Du bist nicht infiziert. Heb das Gegenmittel lieber auf.';if(!(h.gm>0))return 'Du hast kein Gegenmittel.';
    h.gm--;h.inf=null;D().cured=(D().cured|0)+1;ft(P.x,P.y+1.9,P.z,'Geheilt!');beep(660,.12,'triangle',.05);setTimeout(()=>beep(990,.2,'triangle',.05),130);rowSig='';G.save();
    return 'Das Gegenmittel wirkt. Das Grün ist weg!';}
  function infTick(dt){const h=H(),i=h.inf;if(!i)return;const Q=q();i.t+=dt*Q;const lv=infLv(),r=HC.run();
    if(lv>=2)r.stam=Math.max(0,r.stam-CFG.INF.stam*dt*Q);
    if(lv>=3){i.hitT+=dt*Q;if(i.hitT>=CFG.INF.hit){i.hitT=0;HC.bodyHit(null,{say:'Die Infektion wird schlimmer! Du brauchst das Gegenmittel.',noPush:true});}}
    if(lv!==i.lv){if(i.lv)say(lv===2?'Die Infektion wird schlimmer. Du wirst schnell müde.':'Die Infektion ist sehr schlimm! Schnell das Gegenmittel!');i.lv=lv;rowSig='';}}
  G.css(`#hm2Inf{position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity 1.2s}
#hm2Inf i{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(80,230,40,0) 42%,rgba(80,220,40,.4) 70%,rgba(40,150,20,.85));animation:hm2In 2.6s ease-in-out infinite alternate}
@keyframes hm2In{from{opacity:.75}to{opacity:1}}`);
  const infEl=document.createElement('div');infEl.id='hm2Inf';infEl.innerHTML='<i></i>';
  try{const hud=document.getElementById('hud');document.body.insertBefore(infEl,hud||null);}catch(e){document.body.appendChild(infEl);}
  let infSig=-1;
  function infDraw(){const lv=inW()?infLv():0,s=lv?[0,.45,.7,.95][lv]:0;if(s!==infSig){infSig=s;infEl.style.opacity=s;}}
  /* grüne Hand (gleiche Lage wie die Hand im Kern) */
  HOOK.hand.push((hand,a,bob)=>{if(!inW())return;const fo=fish&&fish.st!=='end';if(!fo&&!H().inf)return;try{const lv=infLv();
    let m=M.tr(.58,-.6+bob-a*.05,-1.15+a*.08);m=M.mul(m,M.ry(.2+a*.6));m=M.mul(m,M.rx(-.62-a*1.05));m=M.mul(m,M.rz(-.1-a*.3));
    if(fo){const bend=fish.st==='bite'?.35+Math.sin(G.time*20)*.08:.05,r=M.mul(m,M.rx(bend));   // Angel in der Hand
      hand.box(r,-.02,-.1,-.02,.02,1.3,.02,[.55,.36,.18]);hand.box(r,-.012,1.3,-.012,.012,1.75,.012,[.45,.3,.15]);hand.box(r,-.045,.15,-.045,.045,.28,.045,[.3,.3,.32]);}
    if(!lv)return;
    const c=lv>=3?[.32,.62,.22]:lv===2?[.5,.72,.36]:[.72,.8,.5];hand.box(m,-.089,-.1,-.089,.089,.094,.089,c);
    if(lv>=2)hand.box(m,-.03,.094,-.03,.03,.096,.03,[.2,.45,.15]);}catch(e){}});

  /* ================= Schaden: Schild und Biss ================= */
  HOOK.incoming.unshift((d,raw,src)=>{
    if(!inW()||raw||!(d>0)||!src||src.x===undefined||G.state!=='play')return;
    const isZ=HC.isHc(src)||!!src.net;if(!isZ)return;
    const h=H();
    if(h.schild>0){h.cnt=(h.cnt|0)+1;if(h.cnt%CFG.SHIELD.every===0){h.schild--;
      ft(P.x,P.y+1.9,P.z,'Geblockt!');beep(240,.1,'square',.05,-40);G.puff(P.x+Math.sin(P.yaw)*.6,1.1,P.z-Math.cos(P.yaw)*.6,[.7,.55,.3],6);
      if(h.schild<=0)say('Dein Holzschild ist kaputt. Bau einen neuen an der Werkbank.');rowSig='';return 0;}}
    const kind=src.hcKind||(src.t&&src.t.hcKind);
    if(kind==='stark'&&!h.inf&&Math.random()<CFG.INF.chance)infect();
    if(fish&&fish.st!=='end')stopFish('Aua! Du hast die Angel losgelassen.');
  });

  /* ================= 1. Hund ================= */
  const dog={x:CFG.DOG.home[0],z:CFG.DOG.home[1],yaw:0,walk:0,moving:false,st:'stray',t:0,flee:0,herbT:CFG.DOG.herb,herb:-1,barkT:0,sayT:-99,sit:0,wag:0,run:null};
  const tame=()=>!!H().dog;
  function dogReset(){const t=tame();dog.st=t?'follow':'stray';dog.flee=0;dog.herb=-1;dog.herbT=CFG.DOG.herb;
    if(t){dog.x=P.x+1.5;dog.z=P.z+1.5;}else{dog.x=CFG.DOG.home[0];dog.z=CFG.DOG.home[1];}dog.run=HC.run();}
  function feedDog(){
    if(!inW())return '';const h=H(),r=HC.run();
    if(h.dog){dog.wag=2;dog.sit=1.2;ft(dog.x,1.2,dog.z,'Wuff!');beep(520,.06,'square',.03);setTimeout(()=>beep(620,.06,'square',.03),90);return 'Dein Hund freut sich und wedelt mit dem Schwanz.';}
    let food='';if(h.fisch>0){h.fisch--;food='einen Fisch';}else if(h.bfisch>0){h.bfisch--;food='einen Bratfisch';}else if(r.items.apfel>0){r.items.apfel--;food='einen Apfel';}
    if(!food){say('Der Hund hat Hunger. Bring ihm einen Apfel oder einen Fisch.');try{G.SND.no();}catch(e){}return 'kein Futter';}
    h.feed++;dog.wag=2;G.puff(dog.x,.6,dog.z,[1,.85,.5],6);try{G.SND.eat();}catch(e){}
    if(h.feed>=CFG.DOG.feed){h.dog=1;dog.st='follow';dog.herbT=CFG.DOG.herb*.4;
      try{G.banner('Ein neuer Freund!');}catch(e){}say('Der Hund mag dich! Er folgt dir jetzt, bellt bei Zombies und findet Kräuter.');
      beep(520,.07,'square',.04);setTimeout(()=>beep(660,.07,'square',.04),100);setTimeout(()=>beep(880,.15,'triangle',.05),220);rowSig='';G.save();return 'zahm';}
    say('Der Hund frisst '+food+' und schnuppert an dir. Noch '+(CFG.DOG.feed-h.feed)+'-mal füttern!');rowSig='';return 'gefüttert';}
  function stayDog(v){const h=H();if(!h.dog)return 'Du hast noch keinen Hund.';h.stay=v==null?(h.stay?0:1):(v?1:0);rowSig='';
    if(h.stay){ft(dog.x,1.2,dog.z,'Wuff.');return 'Dein Hund bleibt hier sitzen und passt auf.';}return callDog();}
  function callDog(){if(!tame())return 'Du hast noch keinen Hund.';H().stay=0;if(dog.flee>0)return 'Dein Hund hat Angst und versteckt sich im Haus. Er kommt bald wieder.';
    dog.x=P.x-Math.sin(P.yaw)*1.6;dog.z=P.z+Math.cos(P.yaw)*1.6;dog.st='follow';dog.herb=-1;ft(dog.x,1.2,dog.z,'Wuff!');return 'Dein Hund kommt angelaufen.';}
  function dogMove(tx,tz,sp,dt,stop){const dx=tx-dog.x,dz=tz-dog.z,d=hyp(dx,dz);dog.moving=false;
    if(d<(stop||.3))return d;const s=Math.min(d,sp*dt),nx=dog.x+dx/d*s,nz=dog.z+dz/d*s;
    if(G.tileAt(nx,nz)!=='W'){const o={x:nx,y:0,z:nz};G.collide(o,.3,true);dog.x=o.x;dog.z=o.z;}
    dog.yaw=Math.atan2(dx,dz);dog.walk+=s*3;dog.moving=true;return d;}
  function herbList(){const E=SH.hcextra;return E&&E.HERBS?E.HERBS:[];}
  function herbReady(i){const x=X();return !!x&&!((x.res['k'+i]||0)>HC.run().age);}
  function dogTick(dt){
    if(dog.run!==HC.run())dogReset();
    const h=H();if(dog.wag>0)dog.wag-=dt;if(dog.sit>0)dog.sit-=dt;
    /* Streuner: läuft langsam herum */
    if(!h.dog){dog.t-=dt;if(dog.t<=0||dog.tx===undefined){dog.t=rnd(2,5);const a=Math.random()*6.283,r=rnd(0,4);dog.tx=CFG.DOG.home[0]+Math.cos(a)*r;dog.tz=CFG.DOG.home[1]+Math.sin(a)*r;}
      dogMove(dog.tx,dog.tz,1.4,dt);IT.dog&&(IT.dog.x=dog.x,IT.dog.z=dog.z);return;}
    if(IT.dog){IT.dog.x=dog.x;IT.dog.z=dog.z;}
    /* Angst: läuft ins Haus */
    if(dog.flee>0){dog.flee-=dt;const Hs=HC.START;
      if(hyp(dog.x-P.x,dog.z-P.z)>40&&hyp(dog.x-Hs.x,dog.z-Hs.z)>3){dog.x=Hs.x+1;dog.z=Hs.z+1;}
      dogMove(Hs.x+1,Hs.z+1,CFG.DOG.speed,dt,.5);if(dog.flee<=0){dog.st='follow';say('Dein Hund traut sich wieder raus.');}return;}
    /* zu nah am Zombie: weglaufen (kann nicht sterben) */
    let near=null,nd=1e9;
    for(const z of G.zombies){if(!alive(z))continue;const d=hyp(z.x-dog.x,z.z-dog.z);if(d<nd){nd=d;near=z;}
      const dp=hyp(z.x-P.x,z.z-P.z);if(dp<CFG.DOG.bark&&!z._hm2b&&(z.aggro||z._al||dp<CFG.DOG.bark*.6)){z._hm2b=1;bark(z);}}
    if(near&&nd<CFG.DOG.scared&&!near.hcBoss){dog.flee=CFG.DOG.flee;dog.herb=-1;ft(dog.x,1.2,dog.z,'Jaul!','dmg');beep(900,.25,'sine',.04,-500);
      say('Dein Hund hat Angst und rennt ins Haus. Er kommt bald wieder.');return;}
    /* Bleib! (Rucksack): sitzt und wartet */
    if(h.stay){dog.moving=false;dog.sit=.5;dog.herb=-1;dog.st='stay';let d=Math.atan2(P.x-dog.x,P.z-dog.z)-dog.yaw;while(d>Math.PI)d-=6.283;while(d<-Math.PI)d+=6.283;dog.yaw+=clamp(d,-4*dt,4*dt);return;}
    if(dog.st==='stay')dog.st='follow';
    /* zu weit weg (Treppe, Teleport): springt zu dir */
    if(hyp(dog.x-P.x,dog.z-P.z)>CFG.DOG.far){dog.x=P.x-Math.sin(P.yaw)*1.6;dog.z=P.z+Math.cos(P.yaw)*1.6;dog.herb=-1;}
    /* Kräuter suchen */
    if(!caveHere()){dog.herbT-=dt*q();
      if(dog.herb<0&&dog.herbT<=0){dog.herbT=CFG.DOG.herb;let b=-1,bd=CFG.DOG.herbR;herbList().forEach((p,i)=>{if(!herbReady(i))return;const d=hyp(p[0]-P.x,p[1]-P.z);if(d<bd){bd=d;b=i;}});
        if(b>=0){dog.herb=b;dog.st='herb';dog.t=0;ft(dog.x,1.2,dog.z,'Wuff?');say('Dein Hund schnuppert. Er hat etwas gefunden!');}}}
    if(dog.herb>=0){const p=herbList()[dog.herb];
      if(!p||(dog.st!=='bring'&&!herbReady(dog.herb))){dog.herb=-1;dog.st='follow';}
      else if(dog.st==='herb'){if(dogMove(p[0],p[1],CFG.DOG.speed*.8,dt,.8)<=.8){dog.st='show';dog.t=2.5;ft(p[0],1.3,p[1],'Wuff! Hier!');beep(560,.07,'square',.04);setTimeout(()=>beep(560,.07,'square',.04),140);}}
      else if(dog.st==='show'){dog.t-=dt;dog.wag=.5;if(dog.t<=0){const x=X();if(x){x.res['k'+dog.herb]=HC.run().age+((SH.hcextra.CFG.HERB&&SH.hcextra.CFG.HERB.regrow)||120);dog.st='bring';}else{dog.herb=-1;dog.st='follow';}}}
      else if(dog.st==='bring'){if(dogMove(P.x,P.z,CFG.DOG.speed,dt,1.4)<=1.4){const x=X();if(x){x.kraut++;ft(dog.x,1.2,dog.z,'+1 Kraut');say('Dein Hund bringt dir ein Kraut!');beep(660,.1,'triangle',.04);}dog.herb=-1;dog.st='follow';dog.wag=2;rowSig='';}}
      return;}
    /* folgen */
    const tx=P.x-Math.sin(P.yaw)*CFG.DOG.follow*.7+Math.cos(P.yaw)*1.1,tz=P.z+Math.cos(P.yaw)*CFG.DOG.follow*.7+Math.sin(P.yaw)*1.1;
    const dd=hyp(dog.x-P.x,dog.z-P.z);
    if(dd>CFG.DOG.follow+.6||dog.moving)dogMove(tx,tz,dd>6?CFG.DOG.speed:Math.max(2.5,dd*1.6),dt,.5);
    else{dog.moving=false;let d=Math.atan2(P.x-dog.x,P.z-dog.z)-dog.yaw;while(d>Math.PI)d-=6.283;while(d<-Math.PI)d+=6.283;dog.yaw+=clamp(d,-4*dt,4*dt);}
  }
  function bark(z){dog.barkT=.6;ft(dog.x,1.3,dog.z,'Wuff! Wuff!','dmg');beep(330,.07,'square',.05,-80);setTimeout(()=>beep(300,.08,'square',.05,-80),150);
    dog.yaw=Math.atan2(z.x-dog.x,z.z-dog.z);
    if(G.time-dog.sayT>CFG.DOG.barkSay){dog.sayT=G.time;const dx=z.x-P.x,dz=z.z-P.z,a=Math.atan2(dx,-dz)-P.yaw;let w=((a%6.283)+6.283)%6.283;
      const dir=w<.8||w>5.5?'vor dir':w<2.4?'rechts':w<3.9?'hinter dir':'links';say('Dein Hund bellt: ein Zombie kommt ('+dir+')!');}}
  const DC={fur:[.56,.38,.2],fur2:[.44,.29,.15],belly:[.82,.7,.52],nose:[.08,.06,.06],col:[.85,.15,.12],stray:[.5,.44,.36],stray2:[.4,.35,.29]};
  function drawDog(dyn){
    const t=tame(),f=t?DC.fur:DC.stray,f2=t?DC.fur2:DC.stray2,sitting=!dog.moving&&(dog.sit>0||dog.st==='show');
    const y0=Math.max(0,G.groundAt(dog.x,dog.z)),b=M.mul(M.tr(dog.x,y0,dog.z),M.ry(dog.yaw)),sw=dog.moving?Math.sin(dog.walk)*.5:0;
    const by=sitting?.08:0,bark=dog.barkT>0?Math.sin(G.time*30)*.04:0;
    dyn.box(b,-.17,.34-by,-.42,.17,.62,.38,f);dyn.box(b,-.14,.3-by,-.3,.14,.36,.3,DC.belly);
    for(const s of[-1,1])for(const e of[-1,1]){const lm=M.mul(b,M.mul(M.tr(s*.11,.36,e*.28),M.rx(sitting&&e<0?-1.2:sw*s*e)));dyn.box(lm,-.055,-.36,-.055,.055,0,.055,f2);}
    const hm=M.mul(b,M.mul(M.tr(0,.66-by*.5+bark,.4),M.rx(dog.barkT>0?-.25:0)));
    dyn.box(hm,-.15,-.12,-.08,.15,.16,.2,f);dyn.box(hm,-.08,-.1,.2,.08,.04,.38,f2);dyn.box(hm,-.04,0,.38,.04,.05,.41,DC.nose);
    dyn.box(hm,-.1,.04,.2,-.05,.09,.205,DC.nose);dyn.box(hm,.05,.04,.2,.1,.09,.205,DC.nose);
    dyn.box(hm,-.16,.1,-.02,-.08,.28,.06,f2);dyn.box(hm,.08,.1,-.02,.16,.28,.06,f2);
    if(t)dyn.box(b,-.16,.5,.26,.16,.58,.36,DC.col);
    const wag=dog.wag>0||dog.moving?Math.sin(G.time*(dog.wag>0?22:10))*.6:.15,tm=M.mul(b,M.mul(M.tr(0,.56-by,-.4),M.mul(M.ry(wag),M.rx(-.8))));
    dyn.box(tm,-.04,-.04,-.34,.04,.04,0,f2);}

  /* ================= Interaktionen ================= */
  const IT={};
  HOOK.interact.push(w=>{
    if(w!==HC.idx)return null;const out=[];
    out.push(IT.bench={id:'hm2-bench',x:CFG.BENCH.x,z:CFG.BENCH.z,r:2.6,txt:'Rechtsklick: Werkbank',tt:'Antippen: Werkbank',use(){openBench();}});
    out.push(IT.dog={id:'hm2-dog',x:dog.x,z:dog.z,r:2.3,txt:'Rechtsklick: Hund füttern',tt:'Antippen: Hund füttern',use(){feedDog();}});
    out.push(IT.water={id:'hm2-water',x:-99,z:-99,r:-1,txt:'Rechtsklick: Angeln oder trinken',tt:'Antippen: Angeln oder trinken',use(){waterBox();}});
    out.push(IT.vial={id:'hm2-vial',x:CFG.INF.vial[0],z:CFG.INF.vial[1],r:2.4,txt:'Rechtsklick: Gegenmittel nehmen',tt:'Antippen: Gegenmittel nehmen',use(){takeVial();}});
    return out;});
  function takeVial(){const h=H();if(h.vial){say('Hier ist nichts mehr.');return;}h.vial=1;h.gm++;
    ft(CFG.INF.vial[0],1.4,CFG.INF.vial[1],'+1 Gegenmittel');try{G.SND.chest?G.SND.chest(1):G.SND.quest();}catch(e){}
    say('Ein Gegenmittel! Es heilt die Infektion vom Starken Zombie. Trinken: Rucksack.');rowSig='';G.save();}
  let wT=0,wP=[0,0];
  function itTick(dt){const h=H();
    if(IT.dog){IT.dog.txt=h.dog?'Rechtsklick: Hund streicheln':'Rechtsklick: Hund füttern ('+h.feed+'/'+CFG.DOG.feed+')';IT.dog.tt=h.dog?'Antippen: Hund streicheln':'Antippen: Hund füttern';IT.dog.r=dog.flee>0?-1:h.dog?1.4:2.3;}   // zahm: nur ganz nah (sonst stört er andere Punkte)
    if(IT.vial)IT.vial.r=h.vial?-1:2.4;
    wT-=dt;if(wT<=0&&IT.water){wT=.2;const ok=h.angel&&!fish&&!caveHere()&&!P.inWater&&nearWater();if(ok){IT.water.x=P.x;IT.water.z=P.z;IT.water.r=1;wP=[P.x,P.z];}else{IT.water.x=IT.water.z=-99;IT.water.r=-1;}}
    else if(IT.water&&IT.water.r>0){if(hyp(P.x-wP[0],P.z-wP[1])>1.2||fish){IT.water.x=IT.water.z=-99;IT.water.r=-1;wT=0;}else{IT.water.x=P.x;IT.water.z=P.z;}}}
  function nearWater(){for(let a=0;a<12;a++){const an=a/12*6.283;for(const d of[1,1.8,2.6])if(G.tileAt(P.x+Math.sin(an)*d,P.z-Math.cos(an)*d)==='W')return true;}return false;}

  /* ================= 5. Ziel-Tafel ================= */
  const pagesN=()=>{try{const E=SH.hcextra;return E?Object.keys(E.data().pages).length:0;}catch(e){return 0;}};
  const pagesMax=()=>{try{return SH.hcextra.PAGES.length;}catch(e){return 8;}};
  const chestsN=()=>{try{return Object.keys(HC.run().chests).length;}catch(e){return 0;}};
  const bossWon=()=>{try{const c=HC.cave;return !!(c&&!HC.guestHere()&&c.state().ug3.boss>0);}catch(e){return false;}};
  const GOALS=[
    {id:'tag3',t:'Überlebe 3 Tage',b:'Zäher Brocken',L:'Z',p:()=>Math.min(3,HC.run().day-1)+' von 3 Tagen',ok:()=>HC.run().day>=4},
    {id:'boss',t:'Besiege den Unbekannten',b:'Höhlenheld',L:'H',p:()=>'ganz unten in der Höhle (UG3)',ok:bossWon},
    {id:'seiten',t:'Finde alle Tagebuch-Seiten',b:'Ilkas Freund',L:'I',p:()=>pagesN()+' von '+pagesMax()+' Seiten',ok:()=>pagesN()>=pagesMax()},
    {id:'hund',t:'Zähme einen Hund',b:'Hundefreund',L:'W',p:()=>tame()?'Dein Hund folgt dir.':'Füttere den Hund auf der Wiese '+CFG.DOG.feed+'-mal.',ok:tame},
    {id:'werk',t:'Bau Speer, Steinaxt und Holzschild',b:'Bastler',L:'B',p:()=>['speer','axt','schild'].filter(k=>D().built[k]).length+' von 3 an der Werkbank',ok:()=>['speer','axt','schild'].every(k=>D().built[k])},
    {id:'fisch',t:'Fang 5 Fische',b:'Angler',L:'A',p:()=>Math.min(5,D().fish|0)+' von 5 Fischen',ok:()=>(D().fish|0)>=5},
    {id:'heil',t:'Heile eine Infektion',b:'Gerettet',L:'G',p:()=>'mit dem Gegenmittel aus der Höhle',ok:()=>(D().cured|0)>0},
    {id:'truhen',t:'Öffne alle Truhen in einem Lauf',b:'Schatzsucher',L:'S',p:()=>chestsN()+' von '+HC.CHESTS.length+' Truhen',ok:()=>chestsN()>=HC.CHESTS.length}];
  const doneN=()=>GOALS.filter(g=>D().goals[g.id]).length;
  function checkGoals(){const d=D();let n=0;
    for(const g of GOALS){if(d.goals[g.id])continue;let ok=false;try{ok=!!g.ok();}catch(e){}
      if(ok){d.goals[g.id]=1;n++;HC.later(1.2+n*2.2,()=>{try{G.banner('Abzeichen: '+g.b+'!');}catch(e){}say('Ziel geschafft: '+g.t+'. Das Abzeichen gilt auch im Abenteuer.');beep(784,.12,'triangle',.05);setTimeout(()=>beep(1047,.22,'triangle',.05),140);});}}
    if(n){rowSig='';G.save();try{MVZ.checkAch();}catch(e){}}return n;}
  const medal=(g,on)=>'<span class="hm2Md'+(on?' on':'')+'">'+g.L+'</span>';
  function vGoals(A){const d=D();
    let h='<p>Schaff die Ziele in der Hardcore-Welt. Jedes Ziel gibt ein <b>Abzeichen</b>, das bleibt auch nach dem Tod und zählt im Abenteuer als Erfolg. Geschafft: <b>'+doneN()+' von '+GOALS.length+'</b></p><div class="grid">';
    for(const g of GOALS){const on=!!d.goals[g.id];let p='';try{p=g.p();}catch(e){}
      h+='<div class="rw'+(on?' ok':'')+'">'+medal(g,on)+'<b>'+G.esc(g.t)+'<small>'+(on?'Abzeichen „'+G.esc(g.b)+'“':G.esc(p))+'</small></b><span class="st'+(on?'':' no')+'">'+(on?'geschafft':'offen')+'</span></div>';}
    return{title:'Ziel-Tafel',html:h+'</div>',foot:A('Fertig',null,{close:true})};}
  function openGoals(){return open(vGoals);}
  if(G.achDef)for(const g of GOALS)G.achDef('hm2_'+g.id,'Abzeichen: '+g.b,'Hardcore-Welt: '+g.t,()=>!!D().goals[g.id],CFG.GOAL_PTS);
  if(G.tabExt)G.tabExt('modes',()=>{
    if(!HC.unlocked())return '';const d=D(),n=doneN();
    let badges='';for(const g of GOALS)badges+='<span title="'+G.esc(g.b)+'" style="display:inline-block;margin-right:3px">'+medal(g,!!d.goals[g.id])+'</span>';
    return G.grp('Hardcore-Welt: Ziel-Tafel')+G.row(n>=GOALS.length,G.swt('#f4c430'),'Ziel-Tafel ('+n+' von '+GOALS.length+' Abzeichen)',
      'Aufgaben wie „Überlebe 3 Tage“ oder „Besiege den Unbekannten“. Die Abzeichen bleiben auch nach dem Tod.',G.act('Ansehen','hm2:goals'))+
      '<div style="display:flex;flex-wrap:wrap;gap:2px;margin:2px 0 8px 4px">'+badges+'</div>';});
  HOOK.shopAct.push((k,a)=>{if(k!=='hm2')return false;setTimeout(()=>{if(G.state==='shop')G.setState('play');if(a[1]==='goals')openGoals();},0);return true;});

  /* ================= Rucksack und Feuer (Haken in hcextra.js) ================= */
  try{const E=SH.hcextra;
    if(E&&E.addPack)E.addPack((A,rw)=>{if(!inW())return '';const h=H();let s='';
      if(h.fisch>0||h.bfisch>0){s+=rw('Fisch essen','Roh: +'+CFG.FISH.raw.food+' Essen (kann übel machen). Du hast '+h.fisch+'.',A('Roh essen',()=>eatFish('raw'),{dis:!(h.fisch>0)}));
        s+=rw('Bratfisch essen','+'+CFG.FISH.fried.food+' Essen, +'+CFG.FISH.fried.stam+' Ausdauer. Du hast '+h.bfisch+'.',A('Essen',()=>eatFish('fried'),{dis:!(h.bfisch>0)}));}
      if(h.gm>0||h.inf)s+=rw('Gegenmittel','Heilt die Infektion. Du hast '+h.gm+'.',A('Trinken',cure,{dis:!(h.gm>0)||!h.inf}));
      if(h.dog)s+=rw(h.stay?'Hund rufen':'Hund: Bleib!',h.stay?'Dein Hund wartet. Ruf ihn zu dir.':'Er setzt sich hin und wartet (zum Beispiel am Feuer).',A(h.stay?'Rufen':'Bleib!',()=>stayDog(),{dis:dog.flee>0}));
      s+=rw('Ziel-Tafel',doneN()+' von '+GOALS.length+' Abzeichen. Werkbank: rechts neben dem Haus.',A('Ansehen',()=>{setTimeout(openGoals,0);},{close:true}));
      return s;});
    if(E&&E.addFire)E.addFire((A,rw)=>{if(!inW())return '';const h=H();if(!(h.fisch>0)&&!h.angel)return '';
      return rw('Fisch braten','Du hast '+h.fisch+(h.fisch===1?' Fisch':' Fische')+'. Gebraten: +'+CFG.FISH.fried.food+' Essen.',A('Braten',fryFish,{dis:!(h.fisch>0)}));});
  }catch(e){err(e);}

  /* ================= Anzeige im Hardcore-Kasten ================= */
  G.css(`
#hm2Row{display:none;align-items:center;gap:5px;margin-top:5px;font:600 12px system-ui,sans-serif;color:#f3e9da;flex-wrap:wrap}
body.hcw-on #hm2Row{display:flex}#hm2Row:empty{display:none!important}
#hm2Row span{background:rgba(255,255,255,.07);border:1px solid #000;border-radius:5px;padding:1px 6px}
#hm2Row .inf{background:#2f6a1c;color:#dfffc8;border-color:#0d2a06}#hm2Row .inf.l3{animation:hcwBl .6s steps(2,jump-none) infinite;border:2px solid #000}
#hm2Row button{min-height:30px;padding:1px 8px;font:700 12px system-ui,sans-serif;background:#2f6a1c;color:#fff;border:2px solid #000;border-radius:7px;pointer-events:auto;cursor:pointer}
body.touch #hm2Row{margin-top:3px;gap:3px;font-size:10px}body.touch #hm2Row span{padding:0 4px}body.touch #hm2Row button{min-height:28px;font-size:10.5px;padding:0 6px}
`);
  const rowEl=document.createElement('div');rowEl.id='hm2Row';
  function mountRow(){const p=document.getElementById('hcwP');if(p&&rowEl.parentNode!==p){const go=p.querySelector('.go');p.insertBefore(rowEl,go||null);}}
  mountRow();
  for(const ev of['pointerdown','mousedown','touchstart'])rowEl.addEventListener(ev,e=>{if(e.target.closest('button'))e.stopPropagation();});
  rowEl.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;e.stopPropagation();e.preventDefault();if(G.state!=='play')return;if(b.dataset.h==='cure')say(cure());});
  let rowSig='';
  function panel(){mountRow();const h=H(),lv=infLv(),tc=G.touch;
    const sig=[tc,h.dog,h.stay,dog.flee>0,h.schild,lv,h.gm,h.fisch,h.bfisch].join('|');if(sig===rowSig)return;rowSig=sig;
    let s='';
    if(h.dog)s+='<span>'+(dog.flee>0?'Hund: hat Angst':h.stay?'Hund: wartet':'Hund'+(tc?'':': bei dir'))+'</span>';
    if(h.schild>0)s+='<span>Schild '+h.schild+'</span>';
    if(h.fisch+h.bfisch>0&&!tc)s+='<span>Fisch '+(h.fisch+h.bfisch)+'</span>';
    if(lv)s+='<span class="inf l'+lv+'">Infiziert '+['','I','II','III'][lv]+'</span>';
    if(lv&&h.gm>0)s+='<button type="button" data-h="cure">Gegenmittel</button>';
    rowEl.innerHTML=s;}

  /* ================= Zeichnen ================= */
  const BW=[.6,.42,.24],BW2=[.45,.3,.16];
  HOOK.stat.push((m,w,world)=>{
    if(world!==HC.idx)return;const B=CFG.BENCH,x0=B.x-1.1,x1=B.x+1.1,z0=B.z-.6,z1=B.z+.6;
    for(const lx of[x0+.08,x1-.22])for(const lz of[z0+.08,z1-.22])m.box(null,lx,0,lz,lx+.14,.9,lz+.14,BW2);
    m.box(null,x0,.9,z0,x1,1.04,z1,BW);m.box(null,x0+.1,.3,z0+.1,x1-.1,.36,z1-.1,BW2);
    m.box(null,x0+.2,1.04,z0+.15,x0+.75,1.1,z0+.5,[.5,.5,.53]);                                          // Steinplatte
    m.box(null,x1-.7,1.04,z1-.35,x1-.15,1.12,z1-.18,[.55,.36,.18]);m.box(null,x1-.3,1.04,z1-.42,x1-.12,1.2,z1-.1,[.55,.55,.6]);   // Hammer
    m.box(null,x0+.9,1.04,z0+.2,x0+1.15,1.12,z0+.45,[.92,.88,.7]);                                       // Schnur
    m.box(null,x1+.15,0,B.z-.08,x1+.3,1.9,B.z+.08,BW2);m.box(null,x1-.1,1.5,B.z-.42,x1+.55,2,B.z+.42,[.85,.7,.35]);   // Schild
    m.box(null,x1+.56,1.62,B.z-.3,x1+.58,1.88,B.z+.3,[.35,.22,.1]);
  });
  HOOK.solids.push((add,world)=>{if(world!==HC.idx)return;const B=CFG.BENCH;add(B.x-1.1,B.z-.6,B.x+1.1,B.z+.6,1.04);});
  HOOK.render.push((dyn,dynT)=>{
    if(!inW())return;const t=G.time,h=H();
    if(Math.abs(dog.x-P.x)<60&&Math.abs(dog.z-P.z)<60)drawDog(dyn);
    if(dog.st==='show'&&dog.herb>=0){const p=herbList()[dog.herb];if(p){const y=1.3+Math.sin(t*5)*.12;dynT.box(null,p[0]-.1,y,p[1]-.1,p[0]+.1,y+.35,p[1]+.1,[1,1,.6],.6);}}
    /* Gegenmittel in UG2 */
    if(!h.vial&&Math.abs(CFG.INF.vial[0]-P.x)<30&&Math.abs(CFG.INF.vial[1]-P.z)<20){const [vx,vz]=CFG.INF.vial,y=.05+Math.sin(t*2)*.03;
      dyn.box(null,vx-.4,0,vz-.4,vx+.4,.35,vz+.4,[.35,.32,.3]);dyn.box(null,vx-.12,.35+y,vz-.12,vx+.12,.72+y,vz+.12,[.35,.95,.4]);dyn.box(null,vx-.05,.72+y,vz-.05,vx+.05,.84+y,vz+.05,[.55,.4,.25]);
      dynT.box(null,vx-.3,.3,vz-.3,vx+.3,1.1,vz+.3,[.4,1,.45],.18+.08*Math.sin(t*3));}
    /* Schwimmer */
    if(fish&&fish.st!=='end'){const dip=fish.st==='bite'?-.12+Math.sin(t*18)*.06:Math.sin(t*2.4)*.03,y=-.05+dip;
      dyn.box(null,fish.x-.08,y,fish.z-.08,fish.x+.08,y+.12,fish.z+.08,[.95,.95,.95]);dyn.box(null,fish.x-.08,y+.12,fish.z-.08,fish.x+.08,y+.22,fish.z+.08,[.9,.15,.1]);
      const ex=P.x+Math.sin(P.yaw)*.5,ez=P.z-Math.cos(P.yaw)*.5,ey=P.y+1.6;for(let i=1;i<10;i++){const k=i/10,lx=ex+(fish.x-ex)*k,lz=ez+(fish.z-ez)*k,ly=ey+(y+.2-ey)*k-Math.sin(k*Math.PI)*.4;dynT.box(null,lx-.01,ly-.01,lz-.01,lx+.01,ly+.01,lz+.01,[.9,.9,.9],.7);}
      if(fish.st==='bite')for(let i=0;i<6;i++){const a=i/6*6.283+t*3,r=.3+((t*2)%1)*.5;dynT.box(null,fish.x+Math.cos(a)*r-.05,0,fish.z+Math.sin(a)*r-.05,fish.x+Math.cos(a)*r+.05,.03,fish.z+Math.sin(a)*r+.05,[.85,.95,1],.6);}}
  });

  /* ================= Pro Bild ================= */
  let gT=0,gN=0,lastRun=null;
  HOOK.update.push(dt=>{
    if(!inW()){if(fish){fish=null;fishDraw();}infDraw();return;}
    if(lastRun!==HC.run()){lastRun=HC.run();fish=null;fishDraw();dogReset();rowSig='';}
    infDraw();
    if(G.state!=='play')return;
    try{dogTick(dt);}catch(e){err(e);}
    if(dog.barkT>0)dog.barkT-=dt;
    itTick(dt);fishTick(dt);infTick(dt);
    gT-=dt;if(gT<=0){gT=.25;panel();if(++gN>=4){gN=0;checkGoals();}}
  });
  HOOK.kill.push(z=>{if(!inW()||!z||!z.hcBoss)return;const h=H();h.gm++;HC.later(4,()=>say(HC.cave&&HC.cave.CFG?HC.cave.CFG.BOSS_NAME+' hatte ein Gegenmittel dabei. Du hast es eingesteckt.':'Du hast ein Gegenmittel gefunden.'));rowSig='';});
  HOOK.world.push(()=>{fish=null;fishDraw();rowSig='';});
  HOOK.start.push(()=>{dc=null;fish=null;lastRun=null;closeBox();fishDraw();});

  /* ================= Für Tests ================= */
  G.shared.hcmehr2={addBench(f){BENCHX.push(f);},   /* hcmehr3 */
    CFG,GOALS,data:D,H,dog,feedDog,callDog,stayDog,craft,craftWhy,openBench,startFish,pull,eatFish,fryFish,waterBox,infect,cure,infLv,checkGoals,openGoals,closeBox,
    get fish(){return fish;},get boxOpen(){return bxOpen;},IT};
});
