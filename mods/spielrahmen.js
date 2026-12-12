/* Mod „spielrahmen“ (4.12., Feinschliff der Mini-Spiele): gemeinsamer Rahmen für kurze Spiele.
   - intro(o): Start-Hinweis (Ziel in einem Satz, Steuerung für Computer oder Handy) und Countdown 3-2-1-Los.
   - num(t): große Zahl oder großes Wort in der Mitte (Countdown, „Tor!“).
   - pop(t,art): kleiner Punkte-Hinweis oben („+1“, „-2“) mit Ton. tone(art): nur der Ton.
   - result(o): Ergebnis-Bildschirm mit Platz, Punkten, Belohnung und den Knöpfen „Nochmal“ und „Fertig“.
   Genutzt von minispiele.js, parkour.js, soccer.js, lasso.js und (pop, tone) von party.js. Fehlt dieser Mod, laufen die Spiele wie vorher.
   Alle Zahlen sind Vorschläge. Für Tests: G.shared.rahmen */
MVZ.mod('spielrahmen',function(G){
  'use strict';
  const {HOOK,P}=G;
  const err=e=>console.error('Mod-Fehler',e);
  const CFG={
    hold:2.2,        // Vorschlag: so lange steht der Hinweis, bevor der Countdown beginnt (Sekunden)
    step:.75,        // Vorschlag: Dauer einer Countdown-Zahl
    numT:.8,         // Vorschlag: so lange bleibt eine große Zahl stehen
    popT:1.1         // Vorschlag: so lange schwebt ein Punkte-Hinweis
  };

  G.css(`
#srBox{position:fixed;inset:0;pointer-events:none;z-index:46;font:600 15px var(--f-body,system-ui);color:#fff}
#srBox [hidden]{display:none!important}
#srBox .srCard{position:absolute;left:50%;top:18%;transform:translateX(-50%);width:min(520px,72vw);background:rgba(28,22,44,.93);border:3px solid #0b0f0c;border-left:10px solid var(--c,#ffd24a);border-radius:14px;padding:10px 14px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.45)}
#srBox .srCard h3{margin:0;font:400 22px var(--f-display,system-ui);color:#ffd24a;letter-spacing:.02em}
#srBox .srCard .g{margin:5px 0 4px;font:700 17px var(--f-body,system-ui);line-height:1.3}
#srBox .srCard .k{display:inline-block;background:rgba(255,255,255,.1);border-radius:9px;padding:4px 10px;font:600 13.5px var(--f-body,system-ui);line-height:1.3}
#srBox .srNum{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font:400 110px var(--f-display,system-ui);color:#ffd24a;text-shadow:0 6px 0 #0b0f0c,0 0 30px rgba(0,0,0,.6);white-space:nowrap}
#srBox .srNum.w{font-size:76px}
#srBox .srNum.go{color:#8fe870}
#srBox .srPops{position:absolute;left:50%;top:96px;transform:translateX(-50%);width:0;height:0}
#srBox .srPop{position:absolute;left:0;top:0;transform:translateX(-50%);font:800 24px var(--f-body,system-ui);text-shadow:0 2px 0 #0b0f0c,0 0 8px rgba(0,0,0,.7);white-space:nowrap;animation:srUp 1.1s ease-out forwards}
#srBox .srPop.good{color:#8fe870}#srBox .srPop.bad{color:#ff7a6a}#srBox .srPop.gold{color:#ffd24a;font-size:28px}
@keyframes srUp{0%{opacity:0;transform:translate(-50%,10px) scale(.7)}15%{opacity:1;transform:translate(-50%,0) scale(1.15)}30%{transform:translate(-50%,-4px) scale(1)}100%{opacity:0;transform:translate(-50%,-40px)}}
#srRes{position:fixed;inset:0;z-index:47;display:flex;align-items:center;justify-content:center;background:rgba(10,8,20,.45);font:600 15px var(--f-body,system-ui);color:#fff}
#srRes[hidden]{display:none}
#srRes .rc{width:min(480px,92vw);max-height:94vh;overflow:auto;background:rgba(36,27,53,.97);border:3px solid #0b0f0c;border-radius:16px;padding:12px 16px;text-align:center;box-shadow:0 16px 50px rgba(0,0,0,.6)}
#srRes .md{display:inline-flex;align-items:center;justify-content:center;width:62px;height:62px;border-radius:50%;font:400 30px var(--f-display,system-ui);color:#2a1d00;border:4px solid #0b0f0c;margin-bottom:2px}
#srRes .md.p0{background:#ffd24a}#srRes .md.p1{background:#d6dbe3}#srRes .md.p2{background:#d58a4c}#srRes .md.p3{background:#7d7790;color:#fff}#srRes .md.n{background:#58b368;color:#0d240f}
#srRes h2{margin:2px 0 4px;font:400 26px var(--f-display,system-ui);color:#ffd24a}
#srRes .sc{font:800 20px var(--f-body,system-ui);margin:2px 0}
#srRes .ln{margin:4px 0;font-weight:500;line-height:1.35}
#srRes .rew{color:#9fe870;margin:6px 0}
#srRes .rec{color:#ffd24a;font-weight:800}
#srRes table{margin:6px auto;border-collapse:collapse;font-size:14.5px}#srRes td{padding:2px 8px;text-align:left}#srRes td.n{text-align:right;font-weight:800}
#srRes tr.me td{color:#ffd24a;font-weight:800}
#srRes .bt{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:10px}
#srRes button{min-height:48px;border-radius:12px;border:0;border-bottom:4px solid rgba(0,0,0,.45);background:#3a2d55;color:#fff;font:700 16px var(--f-body,system-ui);padding:6px 18px;cursor:pointer}
#srRes button.again{background:#58b368;color:#0d240f;min-width:150px}
body.touch #srBox .srCard{top:92px;width:min(430px,56vw);padding:6px 10px;border-left-width:7px}
body.touch #srBox .srCard h3{font-size:17px}body.touch #srBox .srCard .g{font-size:14px;margin:3px 0}body.touch #srBox .srCard .k{font-size:12px;padding:3px 8px}
body.touch #srBox .srNum{font-size:74px;top:66%}body.touch #srBox .srNum.w{font-size:52px}
body.touch #srBox .srPops{top:70px}body.touch #srBox .srPop{font-size:19px}body.touch #srBox .srPop.gold{font-size:22px}
body.touch #srRes .rc{padding:8px 12px}body.touch #srRes .md{width:46px;height:46px;font-size:22px}body.touch #srRes h2{font-size:21px;margin:0 0 2px}
body.touch #srRes .sc{font-size:16px}body.touch #srRes .ln{font-size:13px;margin:2px 0}body.touch #srRes table{font-size:13px}body.touch #srRes .bt{margin-top:6px}body.touch #srRes button{min-height:44px;font-size:15px}
`);
  const box=document.createElement('div');box.id='srBox';
  box.innerHTML='<div class="srCard" hidden></div><div class="srNum" hidden></div><div class="srPops"></div>';
  document.body.appendChild(box);
  const cardEl=box.querySelector('.srCard'),numEl=box.querySelector('.srNum'),popsEl=box.querySelector('.srPops');
  const resEl=document.createElement('div');resEl.id='srRes';resEl.hidden=true;document.body.appendChild(resEl);

  /* ================= Töne ================= */
  function tone(k){try{
    if(k==='good')G.beep(880,.07,'triangle',.045),setTimeout(()=>G.beep(1320,.09,'triangle',.04),60);
    else if(k==='gold'){G.beep(988,.08,'triangle',.05);setTimeout(()=>G.beep(1319,.08,'triangle',.05),70);setTimeout(()=>G.beep(1760,.14,'triangle',.05),140);}
    else if(k==='bad')G.beep(220,.16,'sawtooth',.035,-60);
    else if(k==='tick')G.beep(560,.1,'square',.045);
    else if(k==='go')G.beep(1040,.28,'square',.05);
    else if(k==='win'){[523,659,784,1047].forEach((f,i)=>setTimeout(()=>G.beep(f,i===3?.3:.12,'triangle',.06),i*120));}
    else if(k==='lose'){G.beep(392,.16,'triangle',.05);setTimeout(()=>G.beep(330,.25,'triangle',.05),170);}
  }catch(e){}}

  /* ================= große Zahl ================= */
  let numT=0;
  function num(t,kind){t=String(t);numEl.textContent=t;numEl.className='srNum'+(t.length>2?' w':'')+(kind==='go'?' go':'');numEl.hidden=false;numT=CFG.numT;}

  /* ================= Punkte-Hinweis ================= */
  let popN=0,popLast=0;
  function pop(t,kind,quiet){
    kind=kind||'good';const now=performance.now();
    const e=document.createElement('div');e.className='srPop '+kind;e.textContent=String(t);
    const off=(now-popLast<500)?((popN++%3)-1)*46:0;popLast=now;e.style.left=off+'px';
    popsEl.appendChild(e);setTimeout(()=>{try{e.remove();}catch(_){}},CFG.popT*1000+100);
    while(popsEl.children.length>5)popsEl.firstChild.remove();
    if(!quiet)tone(kind);
  }

  /* ================= Start-Hinweis und Countdown ================= */
  let IN=null;   // {o,t,ph:'hold'|'count',n}
  const ctl=o=>G.touch?(o.touch||o.pc||''):(o.pc||o.touch||'');
  function intro(o){
    o=o||{};if(IN)cancel();
    if(api.quick){if(o.go)try{o.go();}catch(e){err(e);}return{cancel(){}};}   /* Test-Schalter: ohne Hinweis sofort los */
    IN={o,t:o.hold!=null?o.hold:CFG.hold,ph:'hold',n:o.count!=null?o.count:3};
    cardEl.style.setProperty('--c',o.col||'#ffd24a');
    cardEl.innerHTML=(o.title?'<h3>'+G.esc(o.title)+'</h3>':'')+(o.goal?'<div class="g">'+G.esc(o.goal)+'</div>':'')+(ctl(o)?'<div class="k">'+G.esc(ctl(o))+'</div>':'');
    cardEl.hidden=false;
    if(IN.t<=0)startCount();
    return{cancel};
  }
  function startCount(){if(!IN)return;IN.ph='count';IN.t=CFG.step;if(IN.n>0){num(IN.n);tone('tick');}else goNow();}
  function goNow(){const o=IN&&IN.o;IN=null;cardEl.hidden=true;if(!o)return;if(o.count!==0){num('Los!','go');tone('go');}if(o.go)try{o.go();}catch(e){err(e);}}
  function cancel(){const o=IN&&IN.o;IN=null;cardEl.hidden=true;numEl.hidden=true;if(o&&o.onCancel)try{o.onCancel();}catch(e){err(e);}}
  function stepIntro(dt){
    if(!IN)return;
    try{if(IN.o.alive&&!IN.o.alive()){cancel();return;}}catch(e){}
    if(IN.o.freeze!==false){P.root=Math.max(P.root||0,.12);}
    IN.t-=dt;if(IN.t>0)return;
    if(IN.ph==='hold'){startCount();return;}
    IN.n--;if(IN.n>0){IN.t=CFG.step;num(IN.n);tone('tick');}else goNow();
  }
  /* Läuft auch, wenn ein Fenster offen ist (Zustand „modal“), damit der Countdown nicht hängen bleibt */
  let lastUpd=0,lastRaf=0;
  HOOK.update.push(dt=>{lastUpd=performance.now();try{tick(dt);}catch(e){err(e);}});
  function tick(dt){stepIntro(dt);if(numT>0){numT-=dt;if(numT<=0)numEl.hidden=true;}}
  function raf(now){requestAnimationFrame(raf);const dt=Math.min(.05,Math.max(0,(now-(lastRaf||now))/1000));lastRaf=now;
    if(G.state==='modal'&&now-lastUpd>120&&(IN||numT>0))try{tick(dt);}catch(e){err(e);}}
  requestAnimationFrame(raf);
  HOOK.world.push(()=>{if(IN&&!IN.o.keepWorld)cancel();});
  HOOK.death.push(()=>{cancel();});

  /* ================= Ergebnis-Bildschirm ================= */
  let RES=null,myModal=false;
  const PLACE=['1','2','3','4','5','6'];
  function result(o){
    o=o||{};closeRes(true);api.last=o;
    if(api.quick)return false;   /* Test-Schalter: kein Ergebnis-Fenster */
    RES=o;
    const pl=o.place,of=o.of||0;
    const md=pl!=null&&pl>=0?'<div class="md p'+Math.min(3,pl)+'">'+PLACE[Math.min(5,pl)]+'.</div>':'<div class="md n">'+G.esc(o.badge||'!')+'</div>';
    const title=o.title||(pl===0?'Gewonnen!':pl!=null?'Platz '+(pl+1)+(of?' von '+of:''):'Geschafft!');
    let h='<div class="rc">'+md+'<h2>'+G.esc(title)+'</h2>';
    if(o.score)h+='<div class="sc">'+G.esc(o.score)+'</div>';
    if(o.rows&&o.rows.length)h+='<table>'+o.rows.map(r=>'<tr class="'+(r[2]?'me':'')+'"><td class="n">'+G.esc(r[3]!=null?r[3]:'')+'</td><td>'+G.esc(r[0])+'</td><td class="n">'+G.esc(r[1])+'</td></tr>').join('')+'</table>';
    for(const l of o.lines||[])if(l)h+='<div class="ln'+(l.rec?' rec':'')+'">'+G.esc(l.t!=null?l.t:l)+'</div>';
    if(o.reward)h+='<div class="rew">'+G.esc(o.reward)+'</div>';
    h+='<div class="bt">'+(o.again?'<button type="button" class="again" data-sr="again">'+G.esc(o.againTxt||'Nochmal')+'</button>':'')+'<button type="button" data-sr="done">'+G.esc(o.doneTxt||'Fertig')+'</button></div></div>';
    resEl.innerHTML=h;resEl.hidden=false;
    if(G.state==='play'){G.setState('modal');myModal=true;}else myModal=G.state==='modal'&&myModal;
    tone(o.sound||(pl==null||pl===0?'win':'lose'));
    api.last=o;
    return true;
  }
  function closeRes(silent){
    if(!RES)return null;const o=RES;RES=null;resEl.hidden=true;resEl.innerHTML='';
    if(myModal){myModal=false;if(G.state==='modal')G.setState('play');}
    return o;
  }
  function press(a){const o=closeRes();if(!o)return false;const fn=a==='again'?o.again:o.done;if(fn)try{fn();}catch(e){err(e);}return true;}
  resEl.addEventListener('click',e=>{const b=e.target.closest('[data-sr]');if(!b)return;e.preventDefault();e.stopPropagation();press(b.dataset.sr);});
  resEl.addEventListener('mousedown',e=>e.stopPropagation());
  document.addEventListener('keydown',e=>{if(!RES||e.repeat)return;
    if(e.code==='Enter'||e.code==='Space'){e.preventDefault();e.stopPropagation();press(RES.again?'again':'done');}
    else if(e.code==='Escape'){e.preventDefault();e.stopPropagation();press('done');}},true);
  HOOK.start.push(()=>{cancel();closeRes();});

  /* Test: Hinweis und Countdown sofort beenden */
  function skip(){if(IN)goNow();}
  const api={CFG,intro,cancel,skip,num,pop,tone,result,close:closeRes,press,last:null,quick:false,
    get busy(){return !!IN;},get introId(){return IN?IN.o.id||'':'';},get open(){return !!RES;},get resEl(){return resEl;},get cardEl(){return cardEl;},step:tick};
  G.shared.rahmen=api;
});
