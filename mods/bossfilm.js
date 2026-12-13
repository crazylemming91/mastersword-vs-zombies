/* Boss-Filme (4.12., Wunsch des Erfinders): „Spektakuläre Boss-Sequenzen bei allen Bossen. Beim Erscheinen, Phasenwechsel und Tod.“
   Ein gemeinsames Werkzeug für alle Bosse. Es erkennt die Bosse selbst (G.zombies und der Zombie-Drache), die Boss-Mods müssen nichts melden.
   - Erscheinen (lang 3,6 s, kurz 2,5 s): Kamerafahrt vom Spieler zum Boss, Breitbild-Balken, großer Name mit Untertitel, Lichtsäule, Bodenwelle.
   - Phasenwechsel (lang 2,2 s, kurz 1,5 s): schnelle Fahrt nah ans Gesicht, Farbblitz, Wut-Funken, Bildschirmwackeln.
   - Tod (lang 3,6 s, kurz 2,5 s): Zeitlupe, Kamera kreist, Explosion aus Licht und Konfetti, Beute regnet (nur zum Ansehen, die echte Beute legt der Boss-Mod).
   Während einer Szene läuft die Spielzeit fast nicht (G.TIMEK.k im Kern), Boss und Spieler sind unverwundbar, der Spieler steht still.
   Überspringen: „Weiter“ antippen, Taste oder Klick (ab 0,6 s). Beim zweiten Mal desselben Bosses wird die Szene von selbst kürzer.
   Einstellung „Boss-Filme: an / kurz / aus“ im Pause-Menü und unter „Einstellungen“ (mods/qol.js).
   Bosse ohne eigene Phasen bekommen Phasen bei 66 % und 33 % Leben: andere Farbe, Wut-Funken, 10 % schneller je Phase (Vorschlag).
   Mehrspieler: Der Gastgeber löst aus und schickt die Szene über G.shared.mp.send('bf',…), die Gäste spielen dieselbe Szene.
   Nicht während Mini-Spielen (Kamera-Mod, Party, Parkour, Lasso, Fußball, Lager-Mini-Spiele, Fotomodus) und nicht in Fenstern.
   Welt-Filme (5.12.): beim ersten Betreten jeder Welt ein Rundflug mit großem Weltnamen (6,5 s, kurz 3,8 s), pro Spielstand gemerkt.
   Alle Zahlen sind Vorschläge. Für Tests und andere Mods: G.shared.bossfilm (ganz unten). */
MVZ.mod('bossfilm',function(G){
  'use strict';
  const {HOOK,P,M}=G,K=G.CAMK,SH=G.shared;
  const TK=G.TIMEK||{k:1};
  const err=e=>console.error('Mod-Fehler',e);
  const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,sm=t=>t<=0?0:t>=1?1:t*t*(3-2*t),hyp=Math.hypot,rnd=(a,b)=>a+Math.random()*(b-a);
  const now=()=>performance.now()/1000;
  if(!K)return;

  /* ================= Zahlen (Vorschlag) ================= */
  const CFG={
    dur:{a:[3.6,2.5],p:[2.2,1.5],d:[3.6,2.5],w:[6.5,3.8]},   // Sekunden [lang, kurz]; w = Welt-Film beim ersten Betreten
    slow:{a:.07,p:.06,d:.14,w:.05},              // Spielzeit-Faktor während der Szene (Zeitlupe). Welt-Film im Mehrspieler: 1 (läuft für die anderen weiter)
    grace:.6,                                    // ab dann lässt sich die Szene überspringen
    after:.8,                                    // so lange ist der Spieler danach noch geschützt
    cdA:60,                                      // dieselbe Boss-Art erscheint höchstens alle 60 s mit Film
    wait:8,                                      // so lange wartet ein Auftritt, wenn gerade ein Mini-Spiel läuft
    rage:.1,                                     // Bosse ohne eigene Phasen: +10 % Tempo je Phase
    th:[.66,.33],                                // dort beginnen Phase 2 und 3
    blend:.4,                                    // Überblenden der Kamera am Anfang und Ende
    maxFx:700
  };
  const MODES=['an','kurz','aus'];
  const data=()=>G.data('bossfilm',{mode:'an',seen:{}});

  /* ================= Welche Bosse gibt es? ================= */
  const C={red:[1,.32,.2],gold:[1,.8,.25],green:[.45,.9,.35],violet:[.7,.4,1],ice:[.55,.85,1],sea:[.3,.8,1],dark:[.6,.35,.9],orange:[1,.6,.2]};
  const BRO_SUB='Bruder des Zombiebosses';
  const TOWER_SUB={Grollbart:'der Steinwächter',Rostzahn:'der Kettenwächter','Frostmähne':'die Eiswächterin',Schattenkralle:'der Nachtwächter',Ombrax:'der Herr des Turms'};
  const DG_SUB={DW1:'der Wurzelwächter',DW2:'der Tropfsteinwächter',DW3:'die Kristallwächterin'};
  /* Liste für den Bericht und die Tests: id, Name (Platzhalter, wo der Erfinder noch keinen Namen gegeben hat), Datei */
  const LIST=[
    ['Z','Zombieboss','index.html (Welt 6)'],['B1','Butterbirne','mods/boss.js'],['dragon','Zombie-Drache','mods/dragon.js'],['KV','Riesen-Kevin','mods/kevin.js'],
    ['BR1','Matschmelone','mods/brothers.js'],['BR3','Rumpelrübe','mods/brothers.js'],['BR4','Brutzelbart','mods/brothers.js'],['BR5','Nebelnase','mods/brothers.js'],
    ['ER','Eisriese','mods/frost.js'],['HX','Sumpfhexe','mods/swamp.js'],['CK','König Kohlrabius','mods/castle.js'],['CG','Turmwachen (4 Brüder)','mods/castle.js'],
    ['arena','Arena-Riese, Arena-König','mods/arena.js'],['tower','Turm-Wächter (5)','mods/tower.js'],['dg','Verlies-Wächter (3)','mods/dungeon.js'],
    ['AZW','Abgrund-Wächter','mods/abyss.js'],['AZE','Magier-Echo','mods/abyss.js'],['AZR','Tiefenkönig','mods/abyss.js'],['uw','Unterwasser-Bosse (6)','mods/underwater.js'],
    ['RB','Rissfürst','mods/invasion.js'],['SMAG','Schwarzer Magier','mods/masmia.js'],['MKOL','Muschelkoloss','mods/masmia.js'],['MRIT','Schattenritter','mods/masmia.js'],
    ['MFB','Mauerbrecher','mods/mastery.js'],['MPR','Riesen-Mieper','mods/mieper.js']];
  const nm=z=>(z.t&&z.t.name)||'Boss';
  /* Ein Boss-Eintrag: id (für „schon gesehen“), name, sub (Untertitel), col (Farbe der Effekte), th (Phasen-Grenzen), gen (Wut-Phasen von hier) */
  function classify(z){
    if(!z||!z.t)return null;const k=z.t.k;
    if(k==='Z')return{id:'Z',name:'Zombieboss',sub:'der Anführer aller Zombies',col:C.red,th:CFG.th,gen:true};
    if(k==='B1')return{id:'B1',name:nm(z),sub:'der erste Bruder des Zombiebosses',col:C.violet,th:[.5]};
    if(k==='BR1'||k==='BR3'||k==='BR4'||k==='BR5')return{id:k,name:nm(z),sub:BRO_SUB,col:k==='BR4'?C.orange:k==='BR5'?C.violet:k==='BR3'?C.red:C.green,th:[.5]};
    if(k==='KV')return{id:'KV',name:'Riesen-Kevin',sub:'der Riese aus den Zombie-Schriftrollen',col:C.gold,th:[],kevin:true};
    if(k==='ER')return{id:'ER',name:nm(z),sub:'Herr des Frostgipfels',col:C.ice,th:[.5]};
    if(k==='HX')return{id:'HX',name:nm(z),sub:'Herrin des Gruselsumpfs',col:C.green,th:[.5]};
    if(k==='CK')return{id:'CK',name:nm(z),sub:'Herrscher von Schloss Berzom',col:C.gold,th:[2/3,1/3]};
    if(z.cg!==undefined&&/^CG\d$/.test(k))return{id:'CG'+z.cg,name:nm(z),sub:'Turmwache von Schloss Berzom',col:C.orange,th:[.5]};
    if(z.arBoss)return{id:'ar_'+(z.arBoss.name||'boss'),name:z.arBoss.name||nm(z),sub:'Boss der Arena',col:C.gold,th:CFG.th,gen:true};
    if(z.twBoss)return{id:'tw_'+nm(z),name:nm(z),sub:TOWER_SUB[nm(z)]||'Wächter des Turms',col:C.violet,th:CFG.th,gen:true};
    if(z.dgBoss)return{id:'dg_'+k,name:nm(z),sub:DG_SUB[k]||'Wächter des Verlieses',col:C.green,th:CFG.th,gen:true};
    if(k==='AZW')return{id:'AZW',name:nm(z),sub:'Wächter des Abgrunds',col:C.sea,th:CFG.th,gen:true};
    if(k==='AZE')return{id:'AZE',name:nm(z),sub:'ein Schatten aus der Schattenhalle',col:C.dark,th:CFG.th};
    if(k==='AZR')return{id:'AZR',name:nm(z),sub:'der Riese aus der Tiefe',col:C.sea,th:CFG.th};
    if(z.t.uwBoss)return{id:'uw'+z.t.uwBoss,name:nm(z),sub:'Boss der Unterwasser-Welt U'+z.t.uwBoss,col:C.sea,th:[.5]};
    if(k==='RB')return{id:'RB',name:nm(z),sub:'der Anführer der Invasion',col:C.violet,th:[.66,.33]};
    if(k==='SMAG')return{id:'SMAG',name:nm(z),sub:'der Herr von Masmia',col:C.dark,th:[.8,.6,.4,.2]};
    if(z.msMb)return{id:k,name:nm(z),sub:'Wächter im Tempel von Masmia',col:C.sea,th:CFG.th,gen:true};
    if(k==='MPR')return{id:'MPR',name:'Riesen-Mieper',sub:'der Anführer der Mieper',col:C.sea,th:[.5]};   // Mieper-Update 9.12.: Phase 2 ab halbem Leben
    if(k==='MFB'||z.mfBoss)return{id:'MFB',name:nm(z),sub:'Boss der Festungs-Welle',col:C.orange,th:CFG.th,gen:true};
    if(z.boss===true&&(z.t.size||1)>=1.5)return{id:'x_'+k,name:nm(z),sub:'Boss',col:C.red,th:CFG.th,gen:true};
    return null;
  }
  const DRAGON={id:'dragon',name:'Zombie-Drache',sub:'Bruder des Zombiebosses, Herr der Lüfte',col:C.orange,th:[.5]};
  function infoOf(z){if(z.bfI===undefined){let i=null;try{i=classify(z);}catch(e){err(e);}z.bfI=i||0;}return z.bfI||null;}
  const alive=z=>!!z&&!z.dead&&!(z.dying>0)&&z.hp>0;
  const phaseOf=(i,o)=>{if(!o||!(o.max>0)||!i.th)return 1;const f=o.hp/o.max;let p=1;for(const t of i.th)if(f<=t+1/o.max)p++;return p;};
  const sizeOf=o=>o?(o.mpSize||(o.t&&o.t.size)||o.bfSize||1):1;

  /* ================= Wann nicht? ================= */
  function blocked(){
    if(G.state!=='play')return 'Zustand';
    if(!(G.S.hp>0))return 'tot';
    if(K.ov||K.mv!=null||K.free)return 'Kamera';
    try{
      if(SH.cam&&SH.cam.mode)return 'Kamera-Mod';
      if(SH.party&&SH.party.session)return 'Party';
      if(SH.parkour&&SH.parkour.active)return 'Parkour';
      if(SH.lasso&&SH.lasso.run)return 'Lasso';
      if(SH.soccer&&SH.soccer.match)return 'Fußball';
      const ms=SH.minispiele;if(ms&&(ms.ziel||ms.kegeln||ms.memOpen))return 'Mini-Spiel';
      if(SH.photo&&SH.photo.on)return 'Foto';
      const W=G.W;if(W&&(W.lasso||W.party))return 'Mini-Welt';
    }catch(e){err(e);}
    return '';
  }
  function mode(){if(navigator.webdriver&&!api.test)return 'aus';const m=data().mode;return MODES.indexOf(m)>=0?m:'an';}

  /* ================= Meldungen während der Szene ================= */
  const recent=[],held=[];let echoUntil=0,echoName='';
  /* Alle Meldungen (Kern und Mods) laufen über G.CAMK.qt (mods/cam.js setzt es für den Fokus-Modus). Wir hängen uns davor:
     gibt qt wahr zurück, zeigt der Kern die Meldung nicht. */
  const oT=G.toast,oB=G.banner;let prevQt=null;
  function myQt(t,b){
    if(cur){held.push([b?'b':'t',t]);return true;}
    if(b&&now()<echoUntil&&typeof t==='string'&&(/besiegt/i.test(t)||(echoName&&t.indexOf(echoName)>=0)))return true;   // „Besiegt!“ hat der Film schon gezeigt
    recent.push([now(),b?'b':'t',t]);if(recent.length>8)recent.shift();
    return prevQt?prevQt.call(this,t,b):false;}
  function hookQt(){if(K.qt!==myQt){prevQt=typeof K.qt==='function'?K.qt:null;K.qt=myQt;}}
  hookQt();
  function grabRecent(){const t=now(),out={banner:''};
    for(const r of recent){if(t-r[0]>.5)continue;
      if(r[1]==='b'){out.banner=String(r[2]||'');try{G.$('banner').hidden=true;}catch(e){}}
      else{held.push(['t',r[2]]);try{G.$('toast').hidden=true;}catch(e){}}}
    recent.length=0;return out;}
  function flush(){
    const list=held.splice(0),name=echoName;let d=0;
    for(const h of list){
      if(h[1]==null)continue;const s=String(h[1]);
      if(h[0]==='b'&&(/^Phase|besiegt|Mini-Boss/i.test(s)||(name&&s.indexOf(name)>=0)))continue;   // das hat der Film schon gezeigt
      setTimeout(()=>{try{if(cur){held.push(h);return;}(h[0]==='b'?oB:oT).call(G,h[1]);}catch(e){err(e);}},d);d+=h[0]==='b'?900:1800;
    }
  }

  /* ================= Bild: Breitbild, Titel, Blitz ================= */
  G.css(`
#bfOv{position:fixed;inset:0;z-index:40;pointer-events:none;overflow:hidden;font-family:var(--f-display,inherit)}
#bfOv.on{pointer-events:auto}
#bfOv .bfBar{position:absolute;left:0;right:0;height:0;background:#050507;transition:height .35s ease}
#bfOv .bfBar.t{top:0}#bfOv .bfBar.b{bottom:0}
#bfOv.show .bfBar{height:12vh}
#bfOv .bfFlash{position:absolute;inset:0;opacity:0;background:#fff}
#bfOv .bfVig{position:absolute;inset:0;opacity:0;transition:opacity .4s;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(0,0,0,.55) 100%)}
#bfOv.show .bfVig{opacity:1}
#bfOv .bfTi{position:absolute;left:0;right:0;bottom:calc(12vh + 18px);text-align:center;color:#fff;opacity:0;transition:opacity .25s}
#bfOv.ti .bfTi{opacity:1}
#bfOv .bfTi i{display:inline-block;font-style:normal;font-size:15px;letter-spacing:.22em;text-transform:uppercase;padding:3px 12px;border-radius:3px;background:var(--bfc,#e44);color:#111;font-weight:700}
#bfOv .bfTi b{display:block;font-size:54px;line-height:1.05;margin-top:6px;color:var(--gold,#f4c430);text-shadow:0 4px 0 #000,0 0 22px var(--bfc,#e44),0 0 4px #000;letter-spacing:.02em}
#bfOv .bfTi span{display:block;font-size:20px;margin-top:6px;color:#f3efe2;text-shadow:0 2px 0 #000,0 0 8px #000;opacity:0;transform:translateY(6px);transition:opacity .4s .35s,transform .4s .35s}
#bfOv.ti .bfTi span{opacity:1;transform:none}
#bfOv .bfSkip{position:absolute;right:16px;bottom:calc(12vh/2 - 20px);height:40px;padding:0 18px;border-radius:20px;border:2px solid rgba(255,255,255,.55);background:rgba(20,20,24,.75);color:#fff;font:700 16px var(--f-display,inherit);opacity:0;transition:opacity .3s;cursor:pointer}
#bfOv.sk .bfSkip{opacity:1}
#bfOv .bfSkip:after{content:' \\25B6'}
body.bfOn #hud,body.bfOn #touch,body.bfOn #toast,body.bfOn #banner{visibility:hidden}
body.touch #bfOv .bfTi b{font-size:30px;display:inline-block;max-width:92vw}
body.touch #bfOv .bfTi span{font-size:14px}
body.touch #bfOv .bfTi i{font-size:11px}
body.touch #bfOv.show .bfBar{height:10vh}
body.touch #bfOv .bfTi{bottom:calc(10vh + 8px)}
body.touch #bfOv .bfSkip{bottom:calc(10vh/2 - 19px);height:38px;font-size:15px;right:12px}
@keyframes bfPop{0%{transform:scale(2.2);opacity:0;letter-spacing:.3em}55%{transform:scale(.94);opacity:1}100%{transform:scale(1);letter-spacing:.02em}}
@keyframes bfShake{0%,100%{transform:none}25%{transform:translate(-3px,1px)}75%{transform:translate(3px,-1px)}}
#bfOv.ti .bfTi b{animation:bfPop .55s cubic-bezier(.2,.8,.3,1.2) both}
`);
  const ov=document.createElement('div');ov.id='bfOv';
  ov.innerHTML='<div class="bfVig"></div><div class="bfFlash"></div><div class="bfBar t"></div><div class="bfBar b"></div><div class="bfTi"><i></i><b></b><span></span></div><button class="bfSkip" type="button">Weiter</button>';
  document.body.appendChild(ov);
  const elK=ov.querySelector('.bfTi i'),elN=ov.querySelector('.bfTi b'),elS=ov.querySelector('.bfTi span'),elF=ov.querySelector('.bfFlash');
  const css=c=>'rgb('+Math.round(c[0]*255)+','+Math.round(c[1]*255)+','+Math.round(c[2]*255)+')';
  function flash(c,peak,len){try{elF.style.background=c?css(c):'#fff';elF.animate([{opacity:peak},{opacity:0}],{duration:len*1000,easing:'ease-out'});}catch(e){}}
  ov.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();trySkip();});
  ov.addEventListener('touchstart',e=>{e.stopPropagation();},{passive:true});

  /* ================= Klänge (eigene Stiche) ================= */
  const B=(f,d,t,v,s)=>{try{G.beep(f,d,t,v,s);}catch(e){}},N=(d,v,f)=>{try{G.noise(d,v,f);}catch(e){}};
  const later=(ms,fn)=>setTimeout(()=>{try{fn();}catch(e){}},ms);
  function stingA(short){
    N(.3,.24,160);B(55,1.6,'sawtooth',.07,-12);B(110,.5,'square',.03,-30);
    later(320,()=>{B(147,.32,'square',.045);B(73,.32,'triangle',.06);});
    later(640,()=>{B(175,.32,'square',.045);B(87,.32,'triangle',.06);});
    later(short?900:980,()=>{B(208,1.1,'square',.05,-6);B(104,1.1,'sawtooth',.05);B(311,1.1,'triangle',.03);N(.3,.2,220);});
  }
  function stingW(){   // freundliche Fanfare für eine neue Welt
    [392,523,659,784].forEach((f,i)=>later(i*170,()=>{B(f,.35,'triangle',.045);B(f/2,.35,'sine',.03);}));
    later(720,()=>{B(1047,1.3,'triangle',.035);B(659,1.3,'sine',.03);B(523,1.3,'sine',.025);});
    for(let i=0;i<5;i++)later(900+i*160,()=>B(rnd(1568,2349),.12,'sine',.018));
  }
  function stingP(){
    N(.3,.2,1800);B(120,.55,'sawtooth',.07,260);
    later(240,()=>{N(.3,.26,300);B(62,.7,'square',.07,-20);});
    later(380,()=>{B(392,.25,'triangle',.04);B(466,.4,'triangle',.035);});
  }
  function stingD(){
    N(.3,.3,500);B(80,.8,'sawtooth',.08,-40);
    [523,659,784,1047,1319].forEach((f,i)=>later(340+i*105,()=>B(f,.22,'triangle',.05)));
    later(900,()=>{B(784,.8,'triangle',.03);B(988,.8,'triangle',.028);B(1175,.8,'triangle',.026);});
    for(let i=0;i<6;i++)later(1100+i*130,()=>B(rnd(1568,2637),.09,'sine',.025));
  }

  /* ================= Effekte (laufen in echter Zeit) ================= */
  const fx=[],rings=[],pillars=[];
  function add(p){if(fx.length<CFG.maxFx)fx.push(p);}
  function burst(x,y,z,c,n,sp,up,life,s,g){for(let i=0;i<n;i++){const a=Math.random()*6.283,v=rnd(.3,1)*sp;add({x,y,z,vx:Math.sin(a)*v,vy:rnd(.2,1)*up,vz:Math.cos(a)*v,life:life*rnd(.6,1),max:life,c,s:s*rnd(.7,1.3),g,glow:1});}}
  const CONF=[[1,.3,.35],[1,.8,.2],[.3,.8,1],[.5,1,.4],[.9,.45,1],[1,.6,.2],[1,1,1]];
  function confetti(x,y,z,n,sp){for(let i=0;i<n;i++){const a=Math.random()*6.283,v=rnd(.3,1)*sp;add({x,y,z,vx:Math.sin(a)*v,vy:rnd(4,11),vz:Math.cos(a)*v,life:rnd(2.2,3.4),max:3.4,c:CONF[i%CONF.length],s:.13,g:6,drag:1.6,spin:rnd(-9,9),conf:1});}}
  function lootRain(x,z,n,y0){for(let i=0;i<n;i++){const a=Math.random()*6.283,r=rnd(.5,5.5),gem=Math.random()<.3;
    add({x:x+Math.sin(a)*r,y:y0+rnd(5,11),z:z+Math.cos(a)*r,vx:0,vy:-rnd(0,2),vz:0,life:rnd(2.2,3.3),max:3.3,c:gem?CONF[(Math.random()*5|0)]:[1,.82,.2],s:gem?.16:.2,g:9,spin:rnd(-7,7),coin:!gem,gem,floor:y0+.08});}}
  function ring(x,y,z,c,v,life,w){rings.push({x,y,z,r:.4,v,life,max:life,c,w:w||.18});}
  function pillar(x,y,z,c,w,life,h){pillars.push({x,y,z,c,w,life,max:life,h:h||22});}
  function ember(o,c,rate,dt,s){if(Math.random()>rate*dt)return;const sz=sizeOf(o),a=Math.random()*6.283,r=rnd(.3,.75)*sz;
    add({x:o.x+Math.sin(a)*r,y:(o.y||0)+rnd(.2,1.9)*sz,z:o.z+Math.cos(a)*r,vx:0,vy:rnd(1.2,2.6),vz:0,life:rnd(.5,.9),max:.9,c,s:.08*Math.max(1,sz*.6),g:-1,glow:1});}
  let lastT=now();
  function stepFx(){
    const t=now(),dt=Math.min(.05,t-lastT);lastT=t;
    if(G.state!=='play'&&!cur)return;
    for(const p of fx){p.life-=dt;p.vy-=(p.g||0)*dt;if(p.drag){const k=Math.max(0,1-p.drag*dt);p.vx*=k;p.vz*=k;if(p.vy<-2.2)p.vy=-2.2;}
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(p.spin)p.r=(p.r||0)+p.spin*dt;
      if(p.floor!==undefined&&p.y<p.floor){p.y=p.floor;p.vy=p.bounced?0:-p.vy*.35;p.bounced=1;p.spin*=.5;}}
    for(let i=fx.length-1;i>=0;i--)if(fx[i].life<=0)fx.splice(i,1);
    for(const r of rings){r.life-=dt;r.r+=r.v*dt;}for(let i=rings.length-1;i>=0;i--)if(rings[i].life<=0)rings.splice(i,1);
    for(const q of pillars)q.life-=dt;for(let i=pillars.length-1;i>=0;i--)if(pillars[i].life<=0)pillars.splice(i,1);
  }
  const lc=[0,0,0];
  function lit(c,k){const L=G.MOD.light,q=k===undefined?1:k;lc[0]=Math.min(2.5,c[0]*q/Math.max(.3,L[0]));lc[1]=Math.min(2.5,c[1]*q/Math.max(.3,L[1]));lc[2]=Math.min(2.5,c[2]*q/Math.max(.3,L[2]));return lc;}
  function drawFx(dyn,dynT){
    for(const p of fx){const f=clamp(p.life/(p.max||1),0,1),s=p.s*(p.glow?(.4+.6*f):1);
      if(p.conf||p.coin||p.gem){const m=M.mul(M.tr(p.x,p.y,p.z),M.mul(M.ry(p.r||0),M.rx((p.r||0)*.7)));
        if(p.coin)dyn.box(m,-s,-.03,-s,s,.03,s,lit(p.c,1.1));else if(p.gem)dyn.box(m,-s*.7,-s*.7,-s*.7,s*.7,s*.7,s*.7,lit(p.c,1.2));else dyn.box(m,-s,-.012,-s*.6,s,.012,s*.6,lit(p.c));}
      else dynT.box(null,p.x-s,p.y-s,p.z-s,p.x+s,p.y+s,p.z+s,lit(p.c,1.3),.35+.6*f);}
    for(const r of rings){const f=clamp(r.life/r.max,0,1),n=28,w=r.w*(.5+f);
      for(let i=0;i<n;i++){const a=i/n*6.283,x=r.x+Math.sin(a)*r.r,z=r.z+Math.cos(a)*r.r;dynT.box(null,x-w,r.y,z-w,x+w,r.y+.12+.35*f,z+w,lit(r.c,1.3),.75*f);}}
    for(const q of pillars){const f=clamp(q.life/q.max,0,1),u=1-f,grow=sm(Math.min(1,u*4)),w=q.w*(.4+.6*Math.min(1,f*2.5))*(.85+.15*Math.sin(now()*30));
      dynT.box(null,q.x-w,q.y,q.z-w,q.x+w,q.y+q.h*grow,q.z+w,lit(q.c,1.4),.45*Math.min(1,f*2.5));
      dynT.box(null,q.x-w*.45,q.y,q.z-w*.45,q.x+w*.45,q.y+q.h*grow,q.z+w*.45,lit([1,1,1],1.3),.5*Math.min(1,f*2.5));}
  }

  /* ================= Die Szene ================= */
  let cur=null,camFn=null;
  const queue=[],pend=[],played=new Map(),lastBy=new Map();
  function tpos(c){
    const o=c.obj;
    if(o&&o.x!==undefined&&!o.dead&&!(c.kind!=='d'&&o.dying>0)){c.x=o.x;c.y=o.y||0;c.z=o.z;}
    return c;
  }
  function eye(){return{x:P.x,y:P.y+1.7+(P.eyeUp||0),z:P.z,yaw:P.yaw,pitch:P.pitch};}
  const angLerp=(a,b,t)=>{let d=b-a;d=Math.atan2(Math.sin(d),Math.cos(d));return a+d*t;};
  /* Welt-Film: Rundflug hoch über der Welt, dann hinunter zum Spieler */
  function worldBox(){
    let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;
    for(let x=2;x<G.WX-1;x+=4)for(let z=2;z<G.WZ-1;z+=4){const t=G.tileAt(x,z);if(t==='W')continue;if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z;}
    if(x1<x0){x0=0;z0=0;x1=G.WX;z1=G.WZ;}
    const fog=(G.MOD.fog&&G.MOD.fog[1])||210;   // dunkle Welten mit dichtem Nebel: näher heran, sonst sieht man nichts
    const cx=(x0+x1)/2,cz=(z0+z1)/2,R=clamp(Math.min(hyp(x1-x0,z1-z0)*.42,fog*1.6*.42),6,80);
    if(G.W&&G.W.roof){const r=Math.min(R,13);return{cx,cz,R:r,H:r*1.5};}   // Höhle (Vorschlag): eng und steil von oben in die Gänge schauen
    return{cx,cz,R,H:clamp(R*.55,4.5,40)};
  }
  function shotW(c){
    const u=clamp(c.t/c.dur,0,1),B=c.box,a=c.a0+u*1.35;
    const tx=lerp(B.cx,P.x,sm((u-.55)/.45)),tz=lerp(B.cz,P.z,sm((u-.55)/.45));
    const cx=B.cx+Math.sin(a)*B.R,cz=B.cz+Math.cos(a)*B.R,cy=B.H+Math.sin(u*Math.PI)*4;
    const dx=tx-cx,dy=0-cy,dz=tz-cz;
    const o={x:cx,y:cy,z:cz,yaw:Math.atan2(dx,-dz),pitch:Math.atan2(dy,hyp(dx,dz))};
    const bl=c.blend,b=Math.min(sm(c.t/bl),sm((c.dur-c.t)/bl));
    if(b<1){const e=eye();e.yaw=c.eye.yaw;e.pitch=c.eye.pitch;o.x=lerp(e.x,o.x,b);o.y=lerp(e.y,o.y,b);o.z=lerp(e.z,o.z,b);o.yaw=angLerp(e.yaw,o.yaw,b);o.pitch=lerp(e.pitch,o.pitch,b);}
    return o;
  }
  /* Steht etwas Hohes zwischen Ziel (bx,bz,by) und Kamera (cx,cz,cy)? */
  function occ(bx,bz,by,cx,cz,cy){
    const dx=cx-bx,dz=cz-bz;
    for(const s of G.solids){if(s.dead||s.zOnly||s.sp||!(s.top>1))continue;let t0=0,t1=1;
      if(Math.abs(dx)<1e-9){if(bx<s.x0||bx>s.x1)continue;}else{let u=(s.x0-bx)/dx,v=(s.x1-bx)/dx;if(u>v){const t=u;u=v;v=t;}if(u>t0)t0=u;if(v<t1)t1=v;if(t0>t1)continue;}
      if(Math.abs(dz)<1e-9){if(bz<s.z0||bz>s.z1)continue;}else{let u=(s.z0-bz)/dz,v=(s.z1-bz)/dz;if(u>v){const t=u;u=v;v=t;}if(u>t0)t0=u;if(v<t1)t1=v;if(t0>t1)continue;}
      if(t0<.12)continue;   /* der Boss selbst oder direkt daneben */
      if(by+(cy-by)*t0<s.top)return true;}
    return false;
  }
  function shot(c){
    if(c.kind==='w')return shotW(c);
    const u=clamp(c.t/c.dur,0,1),p=tpos(c),S=c.size,big=c.fly?1.6:1;
    let a,dist,h,ly;
    if(c.kind==='a'){const e=sm(u);a=c.a0+lerp(-.8,.35,e);dist=lerp(S*3+9,S*1.5+3,e)*big;h=lerp(S*2.4+5.5,S*.45+.6,e);ly=lerp(S*.9,S*1.5,e);}
    else if(c.kind==='p'){const e=sm(Math.min(1,u*1.7));a=c.a0+.22*Math.sin(u*2.4);dist=lerp(S*2.5+5.5,S*1.9+3.2,e)*big;h=lerp(S*1.3+2,S*.95+.7,e);ly=S*1.35;}
    else{a=c.a0+u*1.9;dist=(S*2+5.5+u*2.5)*big;h=S*1.1+2+u*3.2;ly=S*.75;}
    if(c.fly){ly=0;h*=.5;}
    let cx=p.x+Math.sin(a)*dist,cz=p.z+Math.cos(a)*dist;
    try{for(let i=0;i<7&&G.losBlocked(p.x,p.z,cx,cz);i++){dist*=.75;h=h*.75+S*.2;cx=p.x+Math.sin(a)*dist;cz=p.z+Math.cos(a)*dist;}}catch(e){}
    /* Bäume, Blöcke und Häuser zwischen Kamera und Boss: erst etwas drehen, dann näher und höher (Vorschlag) */
    try{const ty0=p.y+ly;if(occ(p.x,p.z,ty0,cx,cz,p.y+h)){let best=null;
      for(const o of[.45,-.45,.9,-.9]){const a2=a+o,x2=p.x+Math.sin(a2)*dist,z2=p.z+Math.cos(a2)*dist;if(!G.losBlocked(p.x,p.z,x2,z2)&&!occ(p.x,p.z,ty0,x2,z2,p.y+h)){best=o;break;}}
      if(best!==null){a+=best;cx=p.x+Math.sin(a)*dist;cz=p.z+Math.cos(a)*dist;}
      else for(let i=0;i<6&&occ(p.x,p.z,ty0,cx,cz,p.y+h);i++){dist*=.8;h=h*.85+S*.5+1;cx=p.x+Math.sin(a)*dist;cz=p.z+Math.cos(a)*dist;}}}catch(e){}
    cx=clamp(cx,.6,G.WX-.6);cz=clamp(cz,.6,G.WZ-.6);
    let gy=0;try{gy=Math.max(G.groundAt(cx,cz),0);}catch(e){}
    let cy=p.y+h;if(cy<gy+.6)cy=gy+.6;
    const tx=p.x,ty=p.y+ly,tz=p.z,dx=tx-cx,dy=ty-cy,dz=tz-cz;
    const o={x:cx,y:cy,z:cz,yaw:Math.atan2(dx,-dz),pitch:Math.atan2(dy,hyp(dx,dz))};
    /* Wackeln */
    const A=c.shake(c.t)*(SH.feel&&SH.feel.shake===false?.3:1);
    if(A>0){const t=c.t;o.x+=(Math.sin(t*41)+Math.sin(t*23.7))*A*.09;o.y+=Math.sin(t*37.3)*A*.08;o.yaw+=Math.sin(t*29.1)*A*.018;o.pitch+=Math.sin(t*33.9)*A*.016;}
    /* Überblenden vom und zum Spieler */
    const bi=c.skipBlendIn?1:sm(c.t/CFG.blend),bo=sm((c.dur-c.t)/CFG.blend),b=Math.min(bi,bo);
    if(b<1){const e=c.eye;o.x=lerp(e.x,o.x,b);o.y=lerp(e.y,o.y,b);o.z=lerp(e.z,o.z,b);o.yaw=angLerp(e.yaw,o.yaw,b);o.pitch=lerp(e.pitch,o.pitch,b);}
    return o;
  }
  function holdList(){const out=[];for(const z of G.zombies){if(!alive(z))continue;const i=infoOf(z);if(i)out.push({z,x:z.x,zz:z.z,hp:z.hp});}return out;}
  /* Blickrichtung der Kamera: von der Seite des Spielers, aber mit freier Sicht (Mauern) */
  function heading(c){
    const p=tpos(c);const dx=P.x-p.x,dz=P.z-p.z;
    const a0=hyp(dx,dz)>.5?Math.atan2(dx,dz):(c.obj&&c.obj.yaw!==undefined?c.obj.yaw:0);
    const S=c.size||1,r=(S*2+5)*(c.fly?1.6:1);
    for(const o of[0,.6,-.6,1.2,-1.2,1.9,-1.9,2.6,-2.6,3.14]){const a=a0+o;let ok=true;
      for(const q of[.5,1]){const x=p.x+Math.sin(a)*r*q,z=p.z+Math.cos(a)*r*q;if(x<1||z<1||x>G.WX-1||z>G.WZ-1){ok=false;break;}try{if(G.losBlocked(p.x,p.z,x,z)){ok=false;break;}}catch(e){}}
      if(ok)return a;}
    return a0;
  }
  function begin(c){
    const lng=c.len==='lang';
    c.dur=CFG.dur[c.kind][lng?0:1];c.t=0;c.slow=CFG.slow[c.kind];c.world=G.S.world;c.eye=eye();
    c.size=c.size||sizeOf(c.obj);c.fly=!!c.fly;c.fired={};
    if(c.kind==='w'){c.box=worldBox();c.a0=Math.atan2(P.x-c.box.cx,P.z-c.box.cz);c.blend=lng?1.1:.8;c.x=P.x;c.y=P.y;c.z=P.z;
      try{if(SH.mp&&SH.mp.role)c.slow=1;}catch(e){}}   // Mehrspieler: die Welt läuft für die anderen weiter
    else c.a0=heading(c);
    c.root0=P.root||0;c.hp0=G.S.hp;c.hold=c.kind==='w'?[]:holdList();c.prevOv=K.ov;
    c.shake=c.kind==='w'?(()=>0):c.kind==='a'?(t=>t>.9&&t<2.2?.7*Math.sin((t-.9)/1.3*Math.PI):0):c.kind==='p'?(t=>t<.9?1.1*(1-t/.9):0):(t=>t>.15&&t<1.1?1.4*(1-(t-.15)/.95):0);
    cur=c;
    try{const sh=window.MVZ&&window.MVZ.shots;if(sh)sh.length=0;}catch(e){}
    for(const h of c.hold){h.z.burn=0;}
    if(c.dragon){try{SH.dragon.calm(true);}catch(e){}}
    camFn=()=>{try{return cur?shot(cur):null;}catch(e){err(e);return null;}};
    K.ov=camFn;TK.k=c.slow;
    const g=grabRecent();
    /* Texte */
    const i=c.info;
    if(c.kind==='w'){c.kick=i.kick;c.title=i.name;c.sub=i.sub;}
    else if(c.kind==='a'){c.kick=i.guard?'Wächter':'Boss';c.title=i.name;c.sub=i.sub;}
    else if(c.kind==='p'){c.kick=i.name;c.title=c.ptitle||('Phase '+c.ph);
      let s=c.psub||'';if(!s&&g.banner){const m=/:\s*(.+)$/.exec(g.banner);if(m)s=m[1];}
      c.sub=s||(i.gen?'Er wird wütend und schneller!':'Jetzt wird es ernst!');}
    else{c.kick=i.name;c.title='Besiegt!';c.sub='Super gemacht! Sammle deine Beute ein.';echoName=i.name;}
    ov.style.setProperty('--bfc',css(i.col||C.red));
    elK.textContent=c.kick;elN.textContent=c.title;elS.textContent=c.sub;
    ov.hidden=false;ov.className='on';void ov.offsetWidth;ov.classList.add('show');
    document.body.classList.add('bfOn');
    const d=data(),key=i.id+'|'+c.kind;d.seen[key]=(d.seen[key]||0)+1;
    lastBy.set(i.id+'|'+c.kind,now());
    /* Klang und Licht */
    if(c.kind==='w'){stingW();flash([1,1,1],.5,.8);}
    else if(c.kind==='a'){stingA(!lng);flash([0,0,0],.85,.5);}
    else if(c.kind==='p'){stingP();flash(i.col,.6,.45);}
    else{stingD();}
    /* Mehrspieler: Gastgeber schickt die Szene */
    if(!c.remote&&c.kind!=='w'){try{const mp=SH.mp;if(mp&&mp.role==='host'){const p=tpos(c);
      mp.send('bf',{k:c.kind,id:i.id,n:i.name,s:i.sub,c:i.col,g:i.gen?1:0,ph:c.ph||0,ti:c.kind==='p'?c.title:'',su:c.kind==='p'?c.sub:'',x:+p.x.toFixed(2),y:+(p.y||0).toFixed(2),z:+p.z.toFixed(2),sz:c.size,fl:c.fly?1:0,nid:c.obj&&c.obj.nid||0,l:lng?1:0});}}catch(e){err(e);}}
    try{if(api.onStart)api.onStart(c);}catch(e){}
  }
  function finish(skipped){
    const c=cur;if(!c)return;cur=null;
    TK.k=1;
    if(K.ov===camFn)K.ov=c.prevOv&&c.prevOv!==camFn?c.prevOv:null;
    camFn=null;
    P.root=Math.max(0,c.root0-c.t*c.slow);P.yaw=c.eye.yaw;P.pitch=c.eye.pitch;P.atkCd=Math.min(P.atkCd||0,.15);
    P.inv=Math.max(P.inv||0,CFG.after);
    if(G.S.hp<c.hp0)G.S.hp=c.hp0;
    if(c.dragon){try{SH.dragon.calm(false);}catch(e){}}
    ov.className='';document.body.classList.remove('bfOn');
    setTimeout(()=>{if(!cur)ov.hidden=true;},400);
    if(c.kind==='d')echoUntil=now()+6;
    api.last={kind:c.kind,id:c.info.id,skipped:!!skipped,t:+c.t.toFixed(2),dur:c.dur};
    api.count[c.kind]=(api.count[c.kind]||0)+1;
    try{if(api.onEnd)api.onEnd(c,skipped);}catch(e){}
    if(queue.length){const n=queue.shift();if(!blocked()){begin(n);return;}}
    flush();
  }
  function trySkip(){if(cur&&cur.t>=CFG.grace)finish(true);}
  /* Effekte im Takt der Szene */
  function cues(c){
    const p=tpos(c),i=c.info,S=c.size,y=p.y||0,col=i.col||C.red,once=(k,t,fn)=>{if(!c.fired[k]&&c.t>=t){c.fired[k]=1;try{fn();}catch(e){err(e);}}};
    if(c.kind==='w'){
      once('ti',.7,()=>ov.classList.add('ti'));
      once('sk',CFG.grace,()=>ov.classList.add('sk'));
      return;
    }
    if(c.kind==='a'){
      once('p',.15,()=>{pillar(p.x,y,p.z,col,.32*S,Math.min(1.6,c.dur-.3),26);burst(p.x,y+.3,p.z,[.55,.5,.45],26,4,2,1.2,.12,4);});
      once('r1',.95,()=>{ring(p.x,y+.05,p.z,col,9,1.2,.2);ring(p.x,y+.05,p.z,[1,1,1],6,1,.12);burst(p.x,y+S,p.z,col,40,6,5,1,.1,3);flash(col,.35,.35);});
      once('ti',.55,()=>ov.classList.add('ti'));
      once('sk',CFG.grace,()=>ov.classList.add('sk'));
      once('r2',1.6,()=>ring(p.x,y+.05,p.z,col,7,1,.16));
      if(c.t>.2&&c.t<c.dur-.4)for(let k=0;k<2;k++)add({x:p.x+rnd(-2.5,2.5)*S*.5,y:y+rnd(0,.4),z:p.z+rnd(-2.5,2.5)*S*.5,vx:0,vy:rnd(2,5),vz:0,life:.8,max:.8,c:col,s:.07,g:0,glow:1});
    }else if(c.kind==='p'){
      once('r',.05,()=>{ring(p.x,y+.05,p.z,col,11,.9,.22);burst(p.x,y+S*1.2,p.z,col,50,7,6,.9,.11,2);burst(p.x,y+S*1.2,p.z,[1,1,1],18,5,4,.6,.08,0);});
      once('ti',.2,()=>ov.classList.add('ti'));
      once('sk',CFG.grace,()=>ov.classList.add('sk'));
      once('r2',.55,()=>ring(p.x,y+.05,p.z,[1,1,1],8,.7,.14));
      if(c.t<c.dur-.3)for(let k=0;k<3;k++)ember(p,col,90,.016,S);
    }else{
      once('boom',.3,()=>{flash([1,1,1],.95,.9);pillar(p.x,y,p.z,[1,.95,.7],.4*S,1.1,30);ring(p.x,y+.05,p.z,[1,.9,.5],13,1.3,.25);ring(p.x,y+.05,p.z,col,8,1.1,.18);
        burst(p.x,y+S,p.z,[1,.95,.6],90,9,7,1.2,.12,2);confetti(p.x,y+S*.8,p.z,170,7);});
      once('ti',.75,()=>ov.classList.add('ti'));
      once('sk',CFG.grace,()=>ov.classList.add('sk'));
      once('loot',.9,()=>lootRain(p.x,p.z,70,y));
      once('c2',1.5,()=>confetti(p.x,y+S*.5,p.z,90,5));
    }
  }
  /* Uhr der Szene: echte Zeit, unabhängig von der Zeitlupe */
  let tickT=now();
  function tick(){
    const t=now(),dt=Math.min(.1,t-tickT);tickT=t;
    try{
      const c=cur;
      if(c){
        if(G.state!=='play'||G.S.world!==c.world){finish(true);}
        else{
          c.t+=dt;cues(c);
          if(c.kind==='a'&&c.obj&&c.obj.grow<1)c.obj.grow=Math.min(1,c.obj.grow+dt*1.1);   // Auftauchen in echter Zeit, nicht in Zeitlupe
          if(c.kind==='d'){const r=c.dur-c.t;TK.k=r<.7?lerp(1,c.slow,clamp(r/.7,0,1)):c.slow;}
          if(c.t>=c.dur)finish(false);
        }
      }
      stepFx();
    }catch(e){err(e);}
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  /* Taste oder Klick überspringt (am Computer mit Mausfang kommt der Klick nicht am Bild an) */
  document.addEventListener('keydown',e=>{if(!cur)return;if(cur.t>=CFG.grace&&!e.repeat){finish(true);}e.stopPropagation();},true);
  document.addEventListener('mousedown',e=>{if(!cur)return;if(document.pointerLockElement)trySkip();},true);

  /* ================= Auslösen ================= */
  function want(kind,info,obj,ex){
    ex=ex||{};
    const m=mode();if(m==='aus')return false;
    const key=info.id+'|'+kind;
    if(kind==='a'&&!ex.force){const l=lastBy.get(key);if(l&&now()-l<CFG.cdA)return false;}
    if(ex.remote){const l=lastBy.get(key);if(l&&now()-l<6)return false;}
    const seen=(data().seen[key]||0)>0;
    const c=Object.assign({kind,info,obj,len:m==='kurz'||seen?'kurz':'lang'},ex);
    if(obj){c.x=obj.x;c.y=obj.y||0;c.z=obj.z;}
    if(cur){
      if(kind==='d'&&cur.info.id===info.id&&cur.kind!=='d'){queue.unshift(c);finish(true);return true;}   // Tod schlägt den laufenden Auftritt
      if(queue.length<3&&!queue.some(q=>q.info.id===info.id&&q.kind===kind))queue.push(c);return true;
    }
    const b=blocked();
    if(b){if(kind==='a'&&pend.length<4&&!(ex.remote&&pend.some(q=>q.c.info.id===info.id)))pend.push({c,until:now()+CFG.wait});return false;}   // 13.12.: auch Szenen vom Gastgeber warten kurz (Gast hatte gerade ein Fenster offen)
    begin(c);return true;
  }

  /* ================= Bosse beobachten ================= */
  let dragonSeen=null,dragonPh=1,kvJumps=-1,kvLast=null;
  function rage(z,i,ph){
    if(!i.gen)return;
    if(z.bfSp0===undefined)z.bfSp0=z.speed;
    if(z.bfCol0===undefined){const b=z.col||G.ZCOLS[z.t.k];z.bfOwn=!!z.col;z.bfCol0=b?{leg:b.leg,arm:b.arm,body:b.body,head:b.head}:null;}
    z.speed=z.bfSp0*(1+CFG.rage*(ph-1));
    if(z.bfCol0){if(ph<=1)z.col=z.bfOwn?z.bfCol0:undefined;
      else{const tg=ph>=3?[1,.22,.12]:[1,.55,.15],k=ph>=3?.38:.24,b=z.bfCol0;z.col={leg:G.tint(b.leg,tg,k),arm:G.tint(b.arm,tg,k),body:G.tint(b.body,tg,k),head:G.tint(b.head,tg,k)};}}
    z.bfRage=ph;
  }
  function scan(dt){
    if(G.NET&&G.NET.guest){/* Gast: Szenen kommen vom Gastgeber */}
    for(const z of G.zombies){
      if(z.net){if(z.bfRage>1)ember(z,z.bfRage>=3?[1,.3,.15]:[1,.6,.2],z.bfRage*7,dt,sizeOf(z));continue;}
      if(!alive(z))continue;
      const i=infoOf(z);if(!i)continue;
      if(z.bfSize===undefined)z.bfSize=sizeOf(z);
      if(i.kevin){kvLast={x:z.x,y:z.y,z:z.z,s:sizeOf(z)};}
      if(!z.bfA){z.bfA=1;z.bfPh=phaseOf(i,z);
        let skip=false;
        if(i.kevin){try{const d=SH.kevin.state;const key='KV|'+d.kills+'|'+d.jumps;if(played.get(key))skip=true;played.set(key,1);}catch(e){}}
        if(!skip)want('a',i,z);
        if(i.gen&&z.bfPh>1)rage(z,i,z.bfPh);
        continue;}
      const ph=phaseOf(i,z);
      if(ph>z.bfPh){z.bfPh=ph;rage(z,i,ph);want('p',i,z,{ph});}
      else if(ph<z.bfPh&&z.hp>=z.max*.95){z.bfPh=1;rage(z,i,1);}    // Boss hat sich wieder geheilt (Spieler gestorben)
      if(z.bfRage>1)ember(z,z.bfRage>=3?[1,.3,.15]:[1,.6,.2],z.bfRage*7,dt,sizeOf(z));
    }
    /* Zombie-Drache: eigene Figur */
    const DR=SH.dragon;
    if(DR){try{const d=DR.d;
      if(d&&d.hp>0&&d!==dragonSeen){dragonSeen=d;dragonPh=DR.phase||1;d.bfSize=3.2;want('a',DRAGON,d,{fly:true,dragon:true,size:3.2});}
      else if(d&&d.hp>0&&DR.phase>dragonPh){dragonPh=DR.phase;want('p',DRAGON,d,{ph:dragonPh,fly:true,dragon:true,size:3.2});}
      if(d&&d.hp<=0&&d.mode==='fall'&&!d.bfDead){d.bfDead=1;want('d',DRAGON,d,{fly:true,size:3.2});}
    }catch(e){err(e);}}
    /* Riesen-Kevin: Sprünge sind seine Phasen */
    const KVa=SH.kevin;
    if(KVa){try{const d=KVa.state;const j=d.active?d.jumps:-1;
      if(kvJumps>=0&&j>kvJumps&&kvLast){const p=kvLast;played.set('KV|'+d.kills+'|'+j,1);
        want('p',{id:'KV',name:'Riesen-Kevin',sub:'',col:C.gold,th:[]},null,{x:p.x,y:p.y,z:p.z,size:p.s,ph:j+1,ptitle:'Kevin flieht!',psub:'Sprung '+j+' von 3. Er ruft Zombies!'});}
      kvJumps=j;}catch(e){err(e);}}
    /* wartende Auftritte */
    for(let k=pend.length-1;k>=0;k--){const q=pend[k];if(now()>q.until||(q.c.obj&&!alive(q.c.obj)&&!q.c.dragon)){pend.splice(k,1);continue;}
      if(!cur&&!blocked()){pend.splice(k,1);if(q.c.obj){q.c.x=q.c.obj.x;q.c.z=q.c.obj.z;}begin(q.c);break;}}
  }
  HOOK.update.push(dt=>{
    try{
      scan(dt);worldCheck();
      const c=cur;if(!c)return;
      if(c.kind==='w'){const L=G.MOD.light,av=(L[0]+L[1]+L[2])/3;const tg=av<.75?1.9:1.05;if(av<tg){const f=tg/Math.max(.1,av);L[0]*=f;L[1]*=f;L[2]*=f;}G.MOD.fog[0]*=1.6;G.MOD.fog[1]*=1.6;if(G.W&&G.W.roof){G.MOD.fog[0]=Math.max(G.MOD.fog[0],70);G.MOD.fog[1]=Math.max(G.MOD.fog[1],170);}}   // dunkle Welten beim Rundflug etwas heller zeigen
      /* Niemand wird getroffen: Spieler steht, Boss bleibt stehen und verliert kein Leben */
      P.root=Math.max(P.root||0,.25);P.atkCd=Math.max(P.atkCd||0,.25);P.inv=Math.max(P.inv||0,.3);
      if(G.S.hp<c.hp0)G.S.hp=c.hp0;
      for(const h of c.hold){const z=h.z;if(z.dead||z.dying>0)continue;z.x=h.x;z.z=h.zz;z.kx=0;z.kz=0;z.burn=0;if(z.hp<h.hp)z.hp=h.hp;}
      if(c.dragon&&c.obj&&c.kind!=='d'&&c.obj.hp>0){if(c.dh===undefined)c.dh=c.obj.hp;if(c.obj.hp<c.dh)c.obj.hp=c.dh;}
    }catch(e){err(e);}
  });
  HOOK.incoming.push(()=>cur?0:undefined);
  HOOK.kill.push(z=>{
    try{
      if(z.net)return;const i=infoOf(z);if(!i)return;
      if(i.kevin){const k=SH.kevin;if(k&&k.active)return;}
      want('d',i,z,{size:sizeOf(z)});
    }catch(e){err(e);}
  });
  HOOK.render.push((dyn,dynT)=>{try{if(fx.length||rings.length||pillars.length)drawFx(dyn,dynT);}catch(e){err(e);}});
  HOOK.start.push(()=>{hookQt();});
  HOOK.world.push(i=>{if(cur)finish(true);pend.length=0;queue.length=0;fx.length=0;rings.length=0;pillars.length=0;dragonSeen=null;wPend={w:G.S.world,t:now()};});

  /* ================= Welt-Film beim ersten Betreten (Wunsch des Erfinders) ================= */
  let wPend=null;
  function worldInfo(){
    const W=G.W||{},name=String(W.name||'Neue Welt'),m=/^(Welt\s*\d+)\s*:\s*(.+)$/.exec(name);
    const ss=String(W.hint||'').split(/(?<=[.!?])\s+/).filter(Boolean);
    let title=m?m[2]:name,kick=m?m[1]:'Neue Welt';
    if(!m&&ss.length&&ss[0].length<=30){title=ss[0].replace(/[!.]+$/,'');kick=name;ss.shift();}      // „Welt 9“ + „Schloss Berzom!“
    else if(ss.length>1&&ss[0].length<=30)ss.shift();                                                // „Tropenstrand!“ sagt nur den Namen noch einmal
    let sub=ss[0]||'';if(sub.length>90)sub=sub.slice(0,88).replace(/\s\S*$/,'')+' …';
    return{id:'w_'+name,name:title,kick,sub,col:C.gold,th:[]};
  }
  function worldCheck(){
    if(!wPend||cur)return;
    if(G.S.world!==wPend.w||now()-wPend.t>40){wPend=null;return;}
    if(blocked()||now()-wPend.t<.6)return;              // kurz warten, bis die Welt steht
    const d=data();if(!d.worlds)d.worlds={};
    const i=worldInfo(),key=G.W&&G.W.name||('w'+G.S.world);wPend=null;
    if(d.worlds[key])return;
    if(G.W&&(G.W.devroom||G.W.noFilm))return;   // geheimer Raum (Wunsch 6.12.): kein Rundflug, man soll den Raum selbst entdecken
    if(want('w',i,null,{force:true,len:mode()==='kurz'?'kurz':'lang'}))d.worlds[key]=1;
  }
  HOOK.death.push(()=>{if(cur)finish(true);});

  /* ================= Mehrspieler ================= */
  const chans=G.mpChans=G.mpChans||{};
  chans.bf=(m)=>{try{
    if(!m||!m.k||!(SH.mp&&SH.mp.role==='guest'))return;
    const info={id:String(m.id||'x'),name:String(m.n||'Boss'),sub:String(m.s||''),col:Array.isArray(m.c)?m.c:C.red,gen:!!m.g,th:[]};
    let obj=null;try{const by=SH.mp.byNid;if(m.nid&&by)obj=by.get(m.nid)||null;}catch(e){}
    if(obj&&m.k==='p'&&m.g){obj.bfRage=m.ph;rage(obj,Object.assign({},info,{gen:true}),m.ph);}
    want(m.k,info,obj&&m.k!=='d'?obj:null,{remote:true,force:true,x:m.x,y:m.y,z:m.z,size:m.sz||1,fly:!!m.fl,ph:m.ph,ptitle:m.ti||'',psub:m.su||'',len:m.l?'lang':'kurz'});
  }catch(e){err(e);}};

  /* ================= Einstellung „Boss-Filme“ ================= */
  const LABEL={an:'an',kurz:'kurz',aus:'aus'},HELP={an:'Beim ersten Mal lang, danach kurz.',kurz:'Immer kurz.',aus:'Keine Filme. Phasen gibt es trotzdem.'};
  function cycle(){const d=data(),i=MODES.indexOf(d.mode);d.mode=MODES[(i+1+MODES.length)%MODES.length];try{G.save();}catch(e){}return d.mode;}
  try{
    const pb=document.querySelector('#optSet .btns')||document.querySelector('#pause .btns');
    if(pb){const b=document.createElement('button');b.className='ghost';b.type='button';b.id='bfOpt';
      const peek=()=>{const m=G.S&&G.S.mods&&G.S.mods.bossfilm;return(m&&LABEL[m.mode])||'an';};
      const lab=()=>{b.textContent='Boss-Filme: '+peek();};lab();
      b.addEventListener('click',()=>{cycle();lab();});
      const ref=document.getElementById('qolOpen');if(ref&&ref.parentNode===pb)pb.insertBefore(b,ref);else pb.appendChild(b);
      new MutationObserver(()=>{try{if(!G.$('pause').hidden)lab();}catch(e){}}).observe(G.$('pause'),{attributes:true,attributeFilter:['hidden']});}
  }catch(e){err(e);}
  /* auch im Fenster „Einstellungen“ (mods/qol.js), dort baut qol die Liste bei jedem Klick neu */
  try{
    const qs=document.getElementById('qSet');
    if(qs){const put=()=>{if(qs.querySelector('#bfRow'))return;const d=data(),row=document.createElement('div');row.className='qr';row.id='bfRow';
        row.innerHTML='<b>Boss-Filme</b><button type="button" class="'+(d.mode==='aus'?'':'on')+'">'+(d.mode==='an'?'An':d.mode==='kurz'?'Kurz':'Aus')+'</button><small>'+HELP[d.mode]+'</small>';
        row.querySelector('button').addEventListener('click',e=>{e.stopPropagation();cycle();row.remove();put();});
        qs.appendChild(row);};
      new MutationObserver(()=>{try{put();}catch(e){}}).observe(qs,{childList:true});}
  }catch(e){err(e);}

  /* ================= Schnittstelle ================= */
  const api=G.shared.bossfilm={
    CFG,LIST,MODES,classify,data,
    test:false,                                    // Tests: im automatisierten Browser sind die Filme sonst aus
    count:{},last:null,onStart:null,onEnd:null,
    get cur(){return cur;},get busy(){return !!cur;},
    get hold(){return !!cur&&cur.kind!=='d';},     // für Boss-Mods: gerade läuft ein Auftritt oder Phasenwechsel
    get mode(){return mode();},
    setMode(m){if(MODES.indexOf(m)>=0)data().mode=m;return mode();},
    blocked,
    skip(){if(!cur)return false;cur.t=Math.max(cur.t,CFG.grace);finish(true);return true;},
    /* Szene von Hand: kind 'a' | 'p' | 'd', z = Zombie oder {x,y,z} */
    play(kind,z,ex){const i=(z&&z.t&&infoOf(z))||{id:'test',name:(ex&&ex.name)||'Test-Boss',sub:'Probe',col:C.red,th:CFG.th};return want(kind,i,z&&z.x!==undefined?z:null,Object.assign({force:true},ex||{}));},
    resetSeen(){data().seen={};lastBy.clear();played.clear();},
    /* Welt-Filme: worldSeen(true) = alle Welten als gesehen merken, worldSeen(false) = alle vergessen */
    worldSeen(v){const d=data();d.worlds={};if(v)for(const W of G.WORLDS)if(W&&W.name)d.worlds[W.name]=1;return d.worlds;},
    worldNow(){wPend={w:G.S.world,t:now()-1};worldCheck();return !!cur&&cur.kind==='w';},
    get fx(){return fx.length+rings.length+pillars.length;},
    get queue(){return queue.length;},get pending(){return pend.length;}
  };
});
