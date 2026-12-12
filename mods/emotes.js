/* Emotes und Tänze: Emote-Rad mit Taste T, Handy-Knopf „Emote“ oder im Drei-Punkte-Menü.
   Winken, Jubeln, Daumen hoch, Lachen, Zeigen, Sitzen und drei eigene Tänze. Dazu alle Pass-Tänze, die man schon hat.
   Die Figur macht die Bewegung in der Außenansicht. Mitspieler sehen sie auch (Kanal 'emote' über mods/mp.js),
   über dem Kopf steht eine kleine Sprechblase.
   Taste T zeigt sonst einen Tier-Trick (Mod zoo). Darum gibt es im Rad den Knopf „Tier-Trick“.
   Alle Namen, Zeiten und Posen sind eigene Ideen (Vorschlag). Für Tests: G.shared.emotes */
MVZ.mod('emotes',function(G){
  'use strict';
  const {HOOK,P,M}=G;
  const PI=Math.PI,sin=Math.sin,cos=Math.cos,abs=Math.abs;
  const data=()=>G.data('emotes',{done:0,used:{}});

  /* ---------- Emotes: pose(o,t,e,k) füllt o (Winkel in Radiant), t Sekunden, e weiches Ein- und Ausblenden, k 0 bis 1 ---------- */
  const EM={
    winken:{name:'Winken',say:'Hallo!',dur:2.4,col:'#7bd3ff',
      tune:[[0,659,.1],[.15,784,.1],[1.2,880,.12],[1.5,988,.25]],
      pose(o,t,e,k){const p=G.shared.pass&&G.shared.pass.DANCES&&G.shared.pass.DANCES.winken;   // Pass-Tanz „Winken“ wiederverwenden
        if(p&&p.pose)return p.pose(o,t,e,k);o.ra=e*(-2.7+sin(t*12)*.42);o.la=e*.15;}},
    jubeln:{name:'Jubeln',say:'Juhu!',dur:2.2,col:'#ffd24a',
      tune:[[0,523,.08],[.12,659,.08],[.24,784,.08],[.36,1047,.25]],
      pose(o,t,e){const s=sin(t*14);o.la=e*(-2.75+.25*s);o.ra=e*(-2.75-.25*s);o.dy=e*abs(sin(t*7))*.22;o.ll=-.12*e;o.rl=.12*e;}},
    daumen:{name:'Daumen hoch',say:'Super!',dur:2,col:'#5fd25a',thumb:true,
      tune:[[0,784,.08],[.1,1175,.18]],
      pose(o,t,e){o.ra=e*(-1.35+.08*sin(t*5));o.la=e*.1;o.spin=e*.12;o.dy=e*.02*abs(sin(t*4));}},
    lachen:{name:'Lachen',say:'Haha!',dur:2.4,col:'#ff9a3c',
      tune:[[0,880,.06],[.16,830,.06],[.32,880,.06],[.48,830,.06],[.64,784,.06],[.8,740,.12]],
      pose(o,t,e){const s=sin(t*22);o.la=e*(-.55+.06*s);o.ra=e*(-.55-.06*s);o.dy=e*(.03*abs(s)-.04);o.spin=e*.08*sin(t*9);o.ll=e*.1;o.rl=-e*.1;}},
    zeigen:{name:'Zeigen',say:'Da!',dur:2,col:'#e0453c',
      tune:[[0,659,.1],[.15,988,.14]],
      pose(o,t,e){o.ra=e*-1.58;o.la=e*.25;o.ll=-.25*e;o.rl=.1*e;o.spin=-.08*e;o.dy=-.03*e;}},
    sitzen:{name:'Sitzen',say:'Pause',dur:Infinity,col:'#a58bd0',calm:true,
      tune:[[0,392,.12],[.15,330,.18]],
      pose(o,t,e){o.ll=o.rl=-1.45*e;o.dy=-.62*e;o.la=e*(.35+.03*sin(t*1.5));o.ra=e*(.35+.03*sin(t*1.5+1));}},
    zickzack:{name:'Zickzack-Hüpfer',say:'♪',dur:3.2,col:'#ff7ab8',dance:true,wave:'square',
      tune:Array.from({length:8},(_,i)=>[i*.4,i%2?587:440,.12]),
      pose(o,t,e){const b=t*PI*2.5,s=sin(b),h=abs(sin(b));o.dy=e*.28*h;o.spin=e*.45*s;
        o.la=e*(s>0?-2.4:-.4);o.ra=e*(s>0?-.4:-2.4);o.ll=e*.35*s;o.rl=-e*.35*s;}},
    muehle:{name:'Windmühle',say:'♪',dur:3.2,col:'#3fd0c8',dance:true,wave:'triangle',
      tune:[[0,523,.1],[.4,659,.1],[.8,784,.1],[1.2,659,.1],[1.6,523,.1],[2,659,.1],[2.4,784,.1],[2.8,1047,.3]],
      pose(o,t,e,k){const a=t*7;o.la=-a*e;o.ra=-(a+PI)*e;o.dy=e*.06*abs(sin(t*7));o.spin=e*2*PI*k*k*(3-2*k);o.ll=e*.18*sin(t*7);o.rl=-o.ll;}},
    blech:{name:'Blech-Roboter',say:'♪',dur:3.6,col:'#c0c8d0',dance:true,wave:'square',
      tune:Array.from({length:12},(_,i)=>[i*.3,[330,330,392,262][i%4],.07]),
      pose(o,t,e){const st=Math.floor(t/.3)%6;                                   // jede 0,3 s eine neue, steife Haltung
        const L=[[-1.57,0,0,0,.3],[0,-1.57,0,0,-.3],[-1.57,-1.57,.15,-.15,0],[-3,0,0,0,.6],[0,-3,0,0,-.6],[-.8,-.8,-.2,.2,0]][st];
        o.la=L[0]*e;o.ra=L[1]*e;o.ll=L[2]*e;o.rl=L[3]*e;o.spin=L[4]*e;o.dy=e*(st%2?.04:0);}}};
  const ORDER=['winken','jubeln','daumen','lachen','zeigen','sitzen','zickzack','muehle','blech'];

  /* Pass-Tänze, die man schon hat (außer Winken, das ist schon im Rad) */
  const pass=()=>G.shared.pass||null;
  function passDances(){const p=pass();if(!p||!p.DANCES)return[];let u=[];try{u=p.unlocked.dances||[];}catch(e){}return u.filter(id=>id!=='winken'&&p.DANCES[id]);}
  /* Definition für eine Emote-Id. Pass-Tänze haben die Form 'p:<id>' */
  function defOf(id){
    if(EM[id])return EM[id];
    if(typeof id==='string'&&id.slice(0,2)==='p:'){const p=pass(),d=p&&p.DANCES&&p.DANCES[id.slice(2)];
      if(d)return{name:d.name,say:'♪',dur:d.dur,col:'#ffe08a',dance:true,pose:d.pose,passDance:true};}
    return null;
  }

  /* ---------- Pose rechnen ---------- */
  function poseAt(def,t,o){
    const dur=def.dur,tt=Math.min(t,isFinite(dur)?dur:t);
    const e0=isFinite(dur)?Math.max(0,Math.min(1,tt/.3,(dur-tt)/.3)):Math.min(1,tt/.4),e=e0*e0*(3-2*e0);
    o.la=o.ra=o.ll=o.rl=o.dy=o.spin=0;o.thumb=0;
    try{def.pose(o,tt,e,isFinite(dur)?tt/dur:0);}catch(err){}
    if(def.thumb)o.thumb=e;
    return o;
  }

  /* ---------- Eigene Figur ---------- */
  let cur=null;
  const PO={la:0,ra:0,ll:0,rl:0,dy:0,spin:0,thumb:0,em:1};
  const riding=()=>!!(G.shared.mount&&G.shared.mount.riding);
  const wet=()=>!!P.inWater||(G.tileAt(P.x,P.z)==='W'&&G.groundAt(P.x,P.z)<0&&P.y<.3);
  function why(){
    if(G.state!=='play'||!(G.S.hp>0))return'jetzt nicht';
    if(P.sit)return'Im Sitzen geht das nicht. Steh erst auf.';
    if(riding())return'Beim Reiten geht das nicht. Steig erst ab.';
    if(wet())return'Im Wasser geht das nicht.';
    if(!P.ground||P.laugh>0||P.root>0||P.dash>0)return'Gerade nicht.';
    return'';
  }
  function play(id){
    const def=defOf(id);if(!def)return false;
    const w=why();if(w){if(w!=='jetzt nicht'&&w!=='Gerade nicht.')G.toast(w);return false;}
    if(def.passDance){const p=pass();if(!p)return false;stop(false);p.select(id.slice(2));const ok=p.dance(id.slice(2));if(ok){count(id);send({id});lastPass=id;}return ok;}
    stop(false);
    const p=pass();if(p&&p.dancing)p.stop();
    cur={id,def,t:0,ni:0,cam:G.camMode,hp:G.S.hp,x:P.x,z:P.z};
    MVZ.setCam(2);
    poseAt(def,0,PO);P.pose=PO;
    count(id);send({id});
    btn.classList.add('on');
    return true;
  }
  function count(id){const d=data();d.done++;d.used[id]=(d.used[id]||0)+1;}
  function stop(done){
    const c=cur;if(!c)return false;
    cur=null;
    if(P.pose===PO)P.pose=null;
    if(c.cam!==2&&G.camMode===2)MVZ.setCam(c.cam);
    send({id:''});
    btn.classList.remove('on');
    sayEl.hidden=true;
    return true;
  }
  function step(dt){
    const c=cur,S=G.S,k=G.keys||{},j=MVZ.joy||{x:0,y:0};
    if(S.hp<c.hp-.01||!(S.hp>0)
      ||P.moving||k.KeyW||k.KeyA||k.KeyS||k.KeyD||k.Space||abs(j.x)+abs(j.y)>.15||Math.hypot(P.x-c.x,P.z-c.z)>.3
      ||P.swing>0||P.draw>0||P.sit||!P.ground||P.dash>0||P.laugh>0||wet()||riding()){stop(false);return;}
    c.hp=S.hp;c.t+=dt;
    const def=c.def;
    if(c.t>=def.dur){stop(true);return;}
    const tune=def.tune||[];
    while(c.ni<tune.length&&tune[c.ni][0]<=c.t){const n=tune[c.ni++];G.beep(n[1],n[2],def.wave||'triangle',.04);}
    if(def.dance&&c.t%1.2<dt)G.puff(P.x,P.y+2.2,P.z,G.hex(def.col),3);
    poseAt(def,c.t,PO);P.pose=PO;
  }
  HOOK.attack.push(()=>{if(cur)stop(false);});
  HOOK.incoming.push(d=>{if(cur&&d>0)stop(false);});
  HOOK.death.push(()=>{stop(false);});
  HOOK.world.push(()=>{stop(false);remEm.clear();});
  if(HOOK.respawn)HOOK.respawn.push(()=>{stop(false);});
  HOOK.start.push(()=>{stop(false);data();});

  /* ---------- Mitspieler: Emote-Start und -Ende über mp senden, beim Empfänger selbst abspielen ---------- */
  const remEm=new Map();   // id -> {id,def,t}
  let lastPass='';
  function send(m){try{const mp=G.shared.mp;if(mp&&mp.role&&mp.send)mp.send('emote',m);}catch(e){}}
  G.mpChans=G.mpChans||{};
  G.mpChans.emote=(m,from)=>{
    if(!m||typeof from!=='number')return;
    const id=String(m.id||'').slice(0,24),def=id?defOf(id):null;
    if(!def){remEm.delete(from);const r=remote(from);if(r)r.pose=null;return;}
    remEm.set(from,{id,def,t:0});
    const r=remote(from);if(r){r.say=def.say;r.sayT=Math.min(isFinite(def.dur)?def.dur:4,4);}
  };
  const remote=id=>(G.NET&&G.NET.remotes||[]).find(r=>r.id===id)||null;
  function remStep(dt){
    const N=G.NET;if(!N)return;
    for(const r of N.remotes){
      const s=remEm.get(r.id);
      if(!s||!r.alive){if(r.pose&&r.pose.em)r.pose=null;continue;}
      s.t+=dt;
      if(s.t>=s.def.dur||abs(r.walk||0)>.05||(r.swing||0)>0){remEm.delete(r.id);r.pose=null;continue;}
      r.pose=poseAt(s.def,s.t,r.pose&&r.pose.em?r.pose:{em:1});
    }
    for(const id of [...remEm.keys()])if(!N.remotes.some(r=>r.id===id)&&!(G.shared.mp&&G.shared.mp.role))remEm.delete(id);
  }

  HOOK.update.push(dt=>{
    if(cur)step(dt);
    /* Pass-Tänze (Taste B) auch an Mitspieler schicken */
    const p=pass(),pd=p&&p.dancing?'p:'+p.dancing:'';
    if(pd!==lastPass){if(pd)send({id:pd});else if(!cur)send({id:''});lastPass=pd;}
    remStep(dt);
  });

  /* ---------- Daumen zeichnen (eigene Figur und Mitspieler) ---------- */
  HOOK.heroDraw.push((mesh,base,h)=>{
    const ps=h&&h.pose;if(!ps||!(ps.thumb>.2))return;
    const L=h.look||{},f=L.g==='f',sk=G.hex(L.hand||L.skin||'#f0c08a');
    const m=M.mul(base,M.mul(M.tr(-(f?.39:.41),1.42,0),M.rx(ps.ra||0)));
    mesh.box(m,-.1,-.74,-.06,.1,-.62,.1,sk);                                         // Faust
    mesh.box(m,-.035,-.76,.1,.035,-.6,.2,sk);                                         // Daumen
  });

  /* ---------- Sprechblase über dem eigenen Kopf ---------- */
  G.css('#emSay{position:fixed;left:0;top:0;z-index:5;pointer-events:none;background:#fffffff0;color:#1b241e;border-radius:10px;padding:3px 10px;font:700 15px system-ui,sans-serif;white-space:nowrap;box-shadow:0 2px 6px #0006}'+
    '#emSay:after{content:"";position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top-color:#fffffff0}'+
    '#emSay[hidden]{display:none}#emSay b{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:0}');
  const sayEl=document.createElement('div');sayEl.id='emSay';sayEl.hidden=true;document.body.appendChild(sayEl);
  HOOK.render.push(()=>{
    if(!cur||!G.camMode||G.state==='menu'){if(!sayEl.hidden)sayEl.hidden=true;return;}
    const s=G.toScreen&&G.toScreen(P.x,P.y+2.55+(PO.dy||0),P.z);if(!s){sayEl.hidden=true;return;}
    const txt='<b style="background:'+cur.def.col+'"></b>'+G.esc(cur.def.say);
    if(sayEl._t!==txt){sayEl._t=txt;sayEl.innerHTML=txt;}
    sayEl.hidden=false;sayEl.style.transform='translate('+Math.round(s.x)+'px,'+Math.round(s.y)+'px) translate(-50%,-100%)';
  });

  /* ---------- Emote-Rad ---------- */
  G.css('#emWheel{position:fixed;inset:0;z-index:36;display:flex;align-items:center;justify-content:center;background:rgba(8,12,9,.45)}#emWheel[hidden]{display:none}'+
    '#emWheel .ring{position:relative;width:360px;height:360px;border-radius:50%;background:radial-gradient(circle,#243128 0 34%,#1b241ee8 35% 100%);border:3px solid #0b0f0c;box-shadow:0 14px 40px #0008}'+
    '#emWheel .ring button{position:absolute;width:84px;height:62px;margin:-31px 0 0 -42px;border-radius:14px;border:0;border-bottom:3px solid #0b0f0c;background:#2c3b31;color:var(--paper,#f3ead7);font:700 12px system-ui,sans-serif;cursor:pointer;line-height:1.15;padding:4px}'+
    '#emWheel .ring button:hover,#emWheel .ring button:focus{background:#3c5444;outline:2px solid #ffd24a}'+
    '#emWheel .ring button i{display:block;width:16px;height:16px;border-radius:50%;margin:0 auto 4px;border:2px solid #0b0f0c}'+
    '#emWheel .ring button.ds i{border-radius:3px;transform:rotate(45deg)}'+
    '#emWheel .ring .mid{left:50%;top:50%;width:92px;height:92px;margin:-46px 0 0 -46px;border-radius:50%;background:#3a4a3f;font-size:13px}'+
    '#emWheel .side{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:94vw}'+
    '#emWheel .side button{border-radius:10px;border:0;border-bottom:3px solid #0b0f0c;background:#4a3f22;color:#ffe08a;font:700 12px system-ui,sans-serif;padding:7px 10px;cursor:pointer}'+
    '#emWheel .side span{color:#cfd8cf;font:600 12px system-ui,sans-serif;align-self:center}'+
    '#emWheel .hint{position:absolute;left:50%;top:96px;transform:translateX(-50%);color:#cfd8cf;font:600 13px system-ui,sans-serif;text-shadow:0 1px 3px #000;white-space:nowrap}'+
    'body.touch #emWheel .ring{width:270px;height:270px}body.touch #emWheel .ring button{width:66px;height:48px;margin:-24px 0 0 -33px;font-size:10px}'+
    'body.touch #emWheel .ring button i{width:11px;height:11px;margin-bottom:2px}body.touch #emWheel .ring .mid{width:70px;height:70px;margin:-35px 0 0 -35px}'+
    'body.touch #emWheel .side{bottom:6px}body.touch #emWheel .side button{padding:5px 8px;font-size:11px}body.touch #emWheel .hint{top:4px;font-size:11px}'+
    '#touch #tEmote,#touch #tDance{display:none!important}#touch #tEmote.on{background:#ffd24a;color:#10240a}');
  const wheel=document.createElement('div');wheel.id='emWheel';wheel.hidden=true;document.body.appendChild(wheel);
  let wasCam=0;
  function zooOk(){const z=G.shared.zoo;return !!(z&&z.show&&((G.shared.companions&&G.shared.companions.active)||(G.shared.pets&&G.shared.pets.dog)));}
  function drawWheel(){
    const ids=ORDER.slice();if(zooOk())ids.push('trick');
    const n=ids.length,R=G.touch?100:134,C=G.touch?135:180;
    let h='<div class="hint">'+(G.touch?'Tippe auf ein Emote':'Klick ein Emote an · T oder Esc schließt')+'</div><div class="ring">';
    ids.forEach((id,i)=>{const a=-PI/2+i/n*PI*2,x=C+cos(a)*R,y=C+sin(a)*R;
      const nm=id==='trick'?'Tier-Trick':EM[id].name,col=id==='trick'?'#c98a3a':EM[id].col,ds=id!=='trick'&&EM[id].dance;
      h+='<button type="button" data-em="'+id+'" class="'+(ds?'ds':'')+'" style="left:'+x.toFixed(0)+'px;top:'+y.toFixed(0)+'px"><i style="background:'+col+'"></i>'+G.esc(nm)+'</button>';});
    h+='<button type="button" class="mid" data-em="x">Zu</button></div>';
    const pd=passDances();
    if(pd.length){const p=pass();h+='<div class="side"><span>Pass-Tänze:</span>'+pd.map(id=>'<button type="button" data-em="p:'+id+'">'+G.esc(p.DANCES[id].name)+'</button>').join('')+'</div>';}
    wheel.innerHTML=h;
  }
  function open(){
    if(!wheel.hidden)return true;
    if(G.state!=='play')return false;
    G.setState('modal');drawWheel();wheel.hidden=false;openedAt=performance.now();
    return true;
  }
  function close(){if(wheel.hidden)return;wheel.hidden=true;if(G.state==='modal')G.setState('play');}
  function choose(id){
    close();
    if(id==='x'||!id)return false;
    if(id==='trick'){const z=G.shared.zoo;if(z&&z.show)try{return !!z.show();}catch(e){}return false;}
    return play(id);
  }
  let openedAt=0;
  wheel.addEventListener('click',e=>{if(performance.now()-openedAt<350)return;   // Klick vom selben Fingertipp, der das Rad geöffnet hat
    const b=e.target.closest('[data-em]');if(!b){if(e.target===wheel)close();return;}e.stopPropagation();choose(b.dataset.em);});
  /* Taste T: im Spiel öffnet sie das Rad (vor dem Tier-Trick des Zoos, der ist jetzt im Rad), im Rad schließt sie es */
  addEventListener('keydown',e=>{
    if(e.target&&e.target.tagName==='INPUT')return;
    if(!wheel.hidden){
      if(e.code==='Escape'||e.code==='KeyT'||e.code==='Tab'){e.preventDefault();e.stopImmediatePropagation();close();return;}
      const n=+e.key;if(n>=1&&n<=9){e.preventDefault();e.stopImmediatePropagation();choose(ORDER[n-1]);}
      return;}
    if(e.code==='KeyT'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&G.state==='play'){e.preventDefault();e.stopImmediatePropagation();if(cur)stop(false);else open();}
  },true);

  /* Handy-Knopf */
  const btn=document.createElement('button');
  btn.id='tEmote';btn.type='button';btn.textContent='Emote';btn.setAttribute('aria-label','Emotes und Tänze');
  (function(){const box=G.$('touch');if(!box)return;box.appendChild(btn);
    btn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(cur)stop(false);else open();});
    btn.addEventListener('contextmenu',e=>e.preventDefault());})();
  /* Handy: ein Knopf „Spaß“ oben in der Leiste (neben Essen) öffnet ein kleines Untermenü mit Emote und Tanz.
     So stört nichts das Laufen (links) oder die Knöpfe rechts (Wunsch des Erfinders, 4.12.) */
  G.css('#touch #tFun{top:auto;right:auto;width:46px;height:36px;border-radius:8px;border-width:2px;font-size:9px}#touch #tFun.on{background:#ffd24a;color:#10240a}'+
    '#tFunMenu{position:absolute;z-index:30;display:flex;gap:6px;padding:6px;background:rgba(20,26,22,.92);border:2px solid #0b0f0c;border-radius:10px;pointer-events:auto}#tFunMenu[hidden]{display:none}'+
    '#touch #tFunMenu button{position:static!important;width:auto;height:auto;inset:auto;margin:0;min-width:72px;min-height:44px;font:700 13px var(--f-body,system-ui);border-radius:8px;border:2px solid #ffd24a;background:#2b3a2f;color:#fff}');
  const fun=document.createElement('button');fun.id='tFun';fun.type='button';fun.textContent='Spaß';fun.setAttribute('aria-label','Emote und Tanz');
  const funM=document.createElement('div');funM.id='tFunMenu';funM.hidden=true;
  funM.innerHTML='<button type="button" data-f="emote">Emote</button><button type="button" data-f="dance">Tanz</button>';
  (function(){const box=G.$('touch');if(!box)return;box.appendChild(fun);box.appendChild(funM);
    const fire=el=>{if(!el)return;try{el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}));}catch(e){}};
    const shut=()=>{funM.hidden=true;fun.classList.remove('on');};
    fun.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();
      if(!funM.hidden){shut();return;}
      const d=G.$('tDance');funM.querySelector('[data-f="dance"]').hidden=!d||d.hidden;
      funM.hidden=false;fun.classList.add('on');});
    funM.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();const b=e.target.closest('button[data-f]');if(!b)return;
      shut();fire(G.$(b.dataset.f==='emote'?'tEmote':'tDance'));});
    fun.addEventListener('contextmenu',e=>e.preventDefault());
    /* Platz: rechts neben der Leiste unten (zwischen Leiste und Sprung-Knopf). Dort verdeckt er weder XP-Leiste, Menü noch Steuerung */
    const place=()=>{try{const hb=G.$('hotbar');if(!hb||!hb.offsetParent)return;const r=hb.getBoundingClientRect(),bx=box.getBoundingClientRect();
      let x=Math.round(r.right-bx.left+10),y=Math.round(r.top-bx.top+(r.height-36)/2);
      /* Liegt dort ein anderer Knopf (z. B. „Delfin“ unter Wasser), links neben die Leiste ausweichen (Fehler 6.12.) */
      const hits=(L,T)=>[...box.querySelectorAll('button'),G.$('prompt')].some(b=>{if(!b)return false;if(b===fun||funM.contains(b)||b.hidden||!b.offsetWidth||getComputedStyle(b).display==='none')return false;const q=b.getBoundingClientRect(),a=[L+bx.left,T+bx.top,L+bx.left+46,T+bx.top+36];return a[0]<q.right&&a[2]>q.left&&a[1]<q.bottom&&a[3]>q.top;});
      if(hits(x,y)){const xl=Math.round(r.left-bx.left-56),joyR=innerWidth*.42,top0=Math.round(r.top-bx.top);   /* nie in die Lauf-Zone links unten (Wunsch: Laufen nicht blockieren) */
        const C=[[x,top0-44],[x,top0-88],[x+52,y],[xl,y],[x,top0-132]].filter(c=>c[1]>=40&&(c[0]+bx.left>joyR||c[1]+bx.top+36<innerHeight*.3));
        for(const c of C)if(!hits(c[0],c[1])){x=c[0];y=c[1];break;}}
      fun.style.left=x+'px';fun.style.top=y+'px';
      const mw=funM.offsetWidth||162;funM.style.left=Math.max(4,Math.min(bx.width-mw-4,x+46-mw))+'px';funM.style.top='';funM.style.bottom=Math.round(bx.bottom-(r.top+bx.top-bx.top)+8)+'px';}catch(e){}};
    let pT=0;G.HOOK.update.push(dt=>{pT-=dt;if(pT<=0){pT=.5;place();}});addEventListener('resize',place);
    fun.addEventListener('pointerdown',place,true);
    addEventListener('pointerdown',e=>{if(!funM.hidden&&!funM.contains(e.target)&&e.target!==fun)shut();},true);})();
  /* Drei-Punkte-Menü */
  (G.shared.uiMenuItems=G.shared.uiMenuItems||[]).push({id:'emotes',label:'Emotes und Tänze',show:()=>true,run(){setTimeout(open,0);}});

  /* Kurze Liste im Pass-Reiter */
  G.tabExt('pass',()=>{let h=G.grp('Emotes · '+(G.touch?'Knopf „Emote“':'Taste T')+' öffnet das Emote-Rad');
    h+=G.row(false,G.swt('#ffd24a'),ORDER.map(id=>EM[id].name).join(', '),'Deine Figur macht die Bewegung, und Mitspieler sehen sie auch. Du hast schon '+G.fmt(data().done)+' Emotes gemacht.',G.act('Rad öffnen','emo:open'));
    return h;});
  HOOK.shopAct.push((k,a)=>{if(k!=='emo')return false;if(a[1]==='open'){if(G.state!=='play')G.setState('play');setTimeout(open,0);}return true;});

  if(G.achDef){
    G.achDef('emo_10','Gute Laune','Mach 10 Emotes',()=>data().done>=10,1);
    G.achDef('emo_all','Alle Bewegungen','Probier jedes Emote aus dem Rad einmal aus',()=>ORDER.every(id=>data().used[id]>0),2);
  }

  G.shared.emotes={EM,ORDER,play,stop:()=>stop(false),open,close,choose,poseAt,defOf,passDances,data,
    get playing(){return cur?cur.id:'';},get time(){return cur?cur.t:0;},get isOpen(){return!wheel.hidden;},remotes:remEm,
    /* für Tests: Nachricht wie von Mitspieler id */
    _got(m,from){G.mpChans.emote(m,from);}};
});
