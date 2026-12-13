/* Mehrspieler: bis zu 4 Spieler über WebRTC, ohne Server. Verbindung per Code-Austausch:
   Der Gastgeber erstellt einen Einladungs-Code, der Gast antwortet mit einem Antwort-Code.
   Gastgeber steuert die Zombies, Gäste sehen Spiegel davon. Jeder bekommt eigene Beute (geteilte Drops).
   Zahlen wie die Zombie-Stärke pro Spieler sind Vorschläge. Für Tests: G.shared.mp
   13.12.: Lebenszeichen, Gnadenfrist statt sofortigem Rauswurf, Warteschlange mit Puffer-Schutz, Stückeln, Neu-Beitritt mit gleichem Platz,
   Mehrspieler-Ereignisse (syncEvent/onEvent/gate/share/teamSum). Siehe MODS.md „13.12.: Mehrspieler-Ereignisse“. */
MVZ.mod('mp',function(G){
  'use strict';
  const {HOOK,NET,P}=G,MAXG=3,MAINW=9,NEAR=35,SCALE=.6;
  const data=()=>G.data('mp',{chat:true,stun:false});
  const ST={role:null,peers:[],myId:0,hostW:-1,pend:null,log:[],trade:null,guestKill:false,players:[],gone:[],lostInfo:null,htok:'',hostTok:'',hostAway:false};
  const byNid=new Map();let nidC=1;
  // ---------- Codes ----------
  const b64=u=>{let s='';for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s);};
  const unb64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
  async function pack(o){const s=JSON.stringify(o);
    if(typeof CompressionStream!=='undefined'){try{const cs=new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw'));return'MZ1'+b64(new Uint8Array(await new Response(cs).arrayBuffer()));}catch(e){/* 12.12.: ältere Handys kennen deflate-raw nicht */}}
    return'MZ0'+btoa(unescape(encodeURIComponent(s)));}
  async function unpack(c){c=String(c||'').replace(/\s+/g,'');
    if(c.startsWith('MZ1')){const ds=new Blob([unb64(c.slice(3))]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return JSON.parse(await new Response(ds).text());}
    if(c.startsWith('MZ0'))return JSON.parse(decodeURIComponent(escape(atob(c.slice(3)))));
    throw new Error('code');}
  const ice=()=>({iceServers:data().stun?[{urls:'stun:stun.l.google.com:19302'}]:[]});
  function gathered(pc){return new Promise(res=>{if(pc.iceGatheringState==='complete')return res();const t=setTimeout(res,data().stun?6000:2500);
    pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);res();}});});}
  /* ---------- Senden (13.12.: Warteschlange, Puffer-Schutz, Stückeln, Lebenszeichen) ----------
     Jeder Mitspieler hat eine eigene Warteschlange. Es wird nur so viel an den Datenkanal gegeben, wie in seinen Puffer passt (CFG.hi).
     Zustands-Nachrichten (Zombies, Spieler, Party-Stand) haben einen Schlüssel: eine neuere ersetzt eine noch nicht gesendete ältere.
     Große Nachrichten werden in Stücke geteilt (manche Handys nehmen höchstens 64 KB). Alle Zahlen sind Vorschläge. */
  const CFG={ping:1000,shaky:3500,grace:15000,away:90000,iceAfter:4000,hi:256*1024,lo:64*1024,chunk:15000,qMax:20000,qBytes:48e6,tick:.1,lostShow:120000};
  const STAT={sent:0,skip:0,drop:0,err:0,ck:0,shaky:0,lost:0,ice:0,back:0};
  const now=()=>performance.now();
  let ckId=1;
  function enqueue(p,s,key){
    if(!p.q)p.q=[];
    if(!p.qb)p.qb=0;
    if(key)for(let i=p.q.length-1;i>=0;i--)if(p.q[i].k===key){p.qb-=p.q[i].s.length;p.q.splice(i,1);STAT.skip++;break;}
    if(s.length>CFG.chunk){const id=ckId++,n=Math.ceil(s.length/CFG.chunk);STAT.ck++;
      for(let i=0;i<n;i++){const e={s:JSON.stringify({ty:'ck',i:id,k:i,n,s:s.slice(i*CFG.chunk,(i+1)*CFG.chunk)}),k:''};p.q.push(e);p.qb+=e.s.length;}}
    else{p.q.push({s,k:key||''});p.qb+=s.length;}
    /* Notbremse: zu viel wartet. Zuerst alte Zustände wegwerfen (die kommen neu), erst dann das Älteste */
    while(p.q.length>CFG.qMax||p.qb>CFG.qBytes){const j=p.q.findIndex(e=>e.k);const e=p.q.splice(j>=0?j:0,1)[0];p.qb-=e.s.length;STAT.drop++;}
    flush(p);}
  function flush(p){const dc=p.dc;if(!dc||dc.readyState!=='open'||!p.q||!p.q.length)return;
    while(p.q.length&&dc.bufferedAmount<CFG.hi){try{dc.send(p.q[0].s);}catch(e){STAT.err++;break;}p.qb-=p.q.shift().s.length;STAT.sent++;}}
  const canSend=p=>p&&!p.gone&&p.open&&p.dc&&p.dc.readyState==='open';
  const sendTo=(p,m,key)=>{if(canSend(p))enqueue(p,typeof m==='string'?m:JSON.stringify(m),key);};
  const live=()=>ST.peers.filter(p=>p.dc&&p.dc.readyState==='open');
  const bcast=(m,skip,key)=>{const s=JSON.stringify(m);for(const p of live())if(p.id!==skip)sendTo(p,s,key);};
  const toHost=(m,key)=>sendTo(ST.peers[0],m,key);
  // an Spieler-ID schicken (über Gastgeber)
  function sendRel(to,m){if(ST.role==='host'){const p=ST.peers.find(x=>x.id===to);sendTo(p,{ty:'rel',from:0,m});}else toHost({ty:'rel',to,m});}
  const myName=()=>String(G.S.name||'Spieler').slice(0,16);
  const nameOf=id=>{if(id===ST.myId)return myName();if(ST.role==='host'){const p=ST.peers.find(x=>x.id===id);if(p)return p.name;}if(id===0&&ST.role==='guest'&&ST.peers[0])return ST.peers[0].name||'Gastgeber';const r=ST.players.find(x=>x.id===id);return r?r.name:'Spieler '+(id+1);};
  /* Kennung dieses Geräts: so erkennt der Gastgeber einen Mitspieler wieder, der neu beitritt */
  const tok=()=>{const d=data();if(!d.tok)d.tok=Math.random().toString(36).slice(2,10);return d.tok;};
  // ---------- Gastgeber ----------
  function watchPc(p){const pc=p.pc;
    /* 13.12.: „disconnected“ ist oft nur ein kurzer Aussetzer und erholt sich von selbst. Nicht mehr sofort rauswerfen, das macht jetzt der Wächter (watchdog). */
    pc.addEventListener('connectionstatechange',()=>{const s=pc.connectionState;
      if(s==='failed'||s==='closed'){if(p.gone)return;if(p.open)lost(p,'failed');else if(ST.role==='host')dropPend(p);
        else{p.gone=true;reset();G.toast('Verbinden hat nicht geklappt. Lass dir einen neuen Einladungs-Code geben.');draw();}}
      else if(s==='disconnected'){if(p.open&&!p.shaky)setShaky(p,true);}
      else if(s==='connected'&&p.shaky&&now()-(p.rx||0)<CFG.shaky)setShaky(p,false);});}
  async function hostInvite(reuse){
    if(ST.role==='guest')return null;
    if(ST.pend&&!ST.pend.open)dropPend(ST.pend);
    if(live().length+ST.peers.filter(p=>!p.dc||p.dc.readyState!=='open').length>=MAXG)cleanPeers();
    if(ST.peers.length>=MAXG){G.toast('Es können höchstens 4 Spieler zusammen spielen.');return null;}
    ST.role='host';ST.myId=0;if(!ST.htok)ST.htok=Math.random().toString(36).slice(2,10);
    const used=new Set(ST.peers.map(p=>p.id));let id=1;if(reuse>0&&reuse<=MAXG&&!used.has(reuse))id=reuse;else while(used.has(id))id++;
    const pc=new RTCPeerConnection(ice()),dc=pc.createDataChannel('mvz',{ordered:true});
    const p={id,pc,dc,name:'Spieler '+(id+1),w:-1,st:null,r:mkRemote(id),open:false,q:[]};ST.peers.push(p);hookDc(p);watchPc(p);
    await pc.setLocalDescription(await pc.createOffer());await gathered(pc);
    p.code=await pack({t:'o',id,s:pc.localDescription.sdp});ST.pend=p;draw();return p.code;}
  function dropPend(p){p.gone=true;try{p.pc.close();}catch(e){}ST.peers=ST.peers.filter(x=>x!==p);if(ST.pend===p)ST.pend=null;if(!ST.peers.length&&ST.role==='host')ST.role=null;draw();}
  async function hostAccept(code){
    let o;try{o=await unpack(code);}catch(e){G.toast('Der Antwort-Code stimmt nicht. Kopiere ihn bitte ganz.');return false;}
    const p=ST.peers.find(x=>x.id===o.id&&!x.open);if(!p||o.t!=='a'){G.toast('Dieser Antwort-Code passt zu keiner Einladung.');return false;}
    try{await p.pc.setRemoteDescription({type:'answer',sdp:o.s});}catch(e){G.toast('Verbinden hat nicht geklappt. Erstelle einen neuen Code.');return false;}
    if(ST.pend===p)ST.pend=null;draw();return true;}
  function cleanPeers(){ST.peers=ST.peers.filter(p=>p.open||p===ST.pend);}
  // ---------- Gast ----------
  async function guestJoin(code){
    let o;try{o=await unpack(code);}catch(e){G.toast('Der Einladungs-Code stimmt nicht. Kopiere ihn bitte ganz.');return null;}
    if(o.t!=='o'){G.toast('Das ist kein Einladungs-Code.');return null;}
    leave(true);ST.role='guest';ST.myId=o.id;keep.clear();
    const pc=new RTCPeerConnection(ice()),p={id:0,pc,dc:null,name:'Gastgeber',open:false,q:[]};ST.peers=[p];
    pc.addEventListener('datachannel',e=>{p.dc=e.channel;hookDc(p);});watchPc(p);
    await pc.setRemoteDescription({type:'offer',sdp:o.s});await pc.setLocalDescription(await pc.createAnswer());await gathered(pc);
    ST.answer=await pack({t:'a',id:o.id,s:pc.localDescription.sdp});draw();return ST.answer;}
  function hookDc(p){const dc=p.dc;
    try{dc.bufferedAmountLowThreshold=CFG.lo;}catch(e){}
    dc.addEventListener('bufferedamountlow',()=>flush(p));
    dc.addEventListener('open',()=>{p.open=true;p.rx=now();
      if(ST.role==='guest'){ST.lostInfo=null;toHost({ty:'hello',name:myName(),look:G.myLook(),lv:G.S.level,tok:tok()});}
      draw();});
    dc.addEventListener('message',e=>{
      if(api&&api.sim&&api.sim.rxDrop>now())return;   // nur für Tests: Empfang verwerfen
      p.rx=now();if(p.shaky&&p.pc.connectionState!=='disconnected')setShaky(p,false);
      let m;try{m=JSON.parse(e.data);}catch(err){return;}
      if(m.ty==='ck'){m=unchunk(p,m);if(!m)return;}
      try{if(!sysMsg(p,m))onMsg(p,m);}catch(err){console.error('mp',err);}});
    dc.addEventListener('close',()=>{if(p.bye||!p.open)drop(p);else lost(p,'close');});}
  function unchunk(p,m){const C=p.ck||(p.ck={}),b=C[m.i]||(C[m.i]={n:m.n,parts:[],got:0});
    if(b.parts[m.k]===undefined){b.parts[m.k]=String(m.s||'');b.got++;}if(b.got<b.n)return null;delete C[m.i];
    try{return JSON.parse(b.parts.join(''));}catch(e){return null;}}
  /* Lebenszeichen, Sichtbarkeit, ICE-Neustart, Abschied: für beide Seiten gleich */
  function sysMsg(p,m){
    if(m.ty==='png'){sendTo(p,{ty:'pog',t:m.t},'pog');return true;}
    if(m.ty==='pog'){p.rtt=Math.round(now()-m.t);return true;}
    if(m.ty==='vis'){const a=!!m.h;if(a!==!!p.away){p.away=a;if(ST.role==='host')G.toast(a?p.name+' ist kurz weg (Bildschirm aus?). Wir warten.':p.name+' ist wieder da.');}updWarn();return true;}
    if(m.ty==='bye'){p.bye=true;if(ST.role==='guest'){G.toast('Der Gastgeber hat das gemeinsame Spiel beendet.');reset();draw();}else drop(p);return true;}
    if(m.ty==='sdp'){gotSdp(p,m.d);return true;}
    return false;}
  function setShaky(p,v){if(!!p.shaky===v)return;p.shaky=v;
    if(v){p.shakyT=now();STAT.shaky++;}
    else{const long=now()-(p.shakyT||0)>2500;p.iceTry=false;STAT.back++;
      if(long)G.toast(ST.role==='host'?'Verbindung zu '+p.name+' ist wieder da.':'Verbindung ist wieder da.');
      if(ST.role==='guest')toHost({ty:'sync'});}   // nach einem Aussetzer: verpasste gemeinsame Ereignisse nachholen (doppelte fallen über seq weg)
    updWarn();}
  /* ICE-Neustart: geht ohne Server nur über den Datenkanal selbst. Klappt, wenn der Kanal noch etwas durchlässt (zum Beispiel WLAN wechselt). */
  async function tryIce(p){p.iceTry=true;const pc=p.pc;if(!pc.restartIce||pc.signalingState!=='stable')return;
    try{pc.restartIce();const o=await pc.createOffer({iceRestart:true});await pc.setLocalDescription(o);await gathered(pc);if(p.gone)return;
      STAT.ice++;sendTo(p,{ty:'sdp',d:{type:'offer',sdp:pc.localDescription.sdp}});
      setTimeout(()=>{if(!p.gone&&pc.signalingState==='have-local-offer')pc.setLocalDescription({type:'rollback'}).catch(()=>{});},12000);}catch(e){console.warn('mp ice',e);}}
  async function gotSdp(p,d){const pc=p.pc;if(!d||!d.sdp)return;
    try{if(d.type==='offer'&&ST.role==='guest'){await pc.setRemoteDescription(d);await pc.setLocalDescription(await pc.createAnswer());await gathered(pc);sendTo(p,{ty:'sdp',d:{type:'answer',sdp:pc.localDescription.sdp}});}
      else if(d.type==='answer'&&pc.signalingState==='have-local-offer')await pc.setRemoteDescription(d);}catch(e){console.warn('mp sdp',e);}}
  /* Wächter: jede Sekunde Lebenszeichen schicken und prüfen. Kurze Aussetzer: „Verbindung wackelt …“, erst nach der Gnadenfrist raus. */
  let wdLast=0;
  function watchdog(){const t=now(),slept=wdLast&&t-wdLast>CFG.ping*4;wdLast=t;
    if(!ST.role)return updWarn();
    for(const p of ST.peers.slice()){if(p.gone||!p.open)continue;
      if(slept)p.rx=t;   // das eigene Gerät hat geschlafen, nicht der andere
      sendTo(p,{ty:'png',t:Math.round(t)},'png');flush(p);
      const cs=p.pc.connectionState,age=t-(p.rx||t);
      if(cs==='failed'||cs==='closed'){lost(p,'failed');continue;}
      if(!p.shaky&&(age>CFG.shaky||cs==='disconnected'))setShaky(p,true);
      if(!p.shaky)continue;
      const lim=p.away||cs==='connected'?CFG.away:CFG.grace;
      if(age>lim){lost(p,'timeout');continue;}
      if(ST.role==='host'&&!p.iceTry&&t-p.shakyT>CFG.iceAfter&&cs!=='connected')tryIce(p);}
    updWarn();}
  setInterval(()=>{try{watchdog();}catch(e){console.error('mp',e);}},CFG.ping);
  /* Bildschirm aus, anderer Tab, App im Hintergrund: den anderen Bescheid sagen, damit sie länger warten */
  function vis(h){if(!ST.role)return;const m={ty:'vis',h:h?1:0};for(const p of ST.peers)if(canSend(p)){sendTo(p,m);flush(p);}
    if(!h){const t=now();wdLast=t;for(const p of ST.peers)if(p.open)p.rx=Math.max(p.rx||0,t);if(ST.role==='guest')toHost({ty:'sync'});}}
  document.addEventListener('visibilitychange',()=>vis(document.visibilityState==='hidden'));
  addEventListener('pagehide',()=>vis(true));addEventListener('pageshow',()=>vis(false));
  /* unfreiwillig getrennt (nicht „Verlassen“): Platz merken, damit der Mitspieler leicht wieder beitreten kann */
  function lost(p,why){if(p.gone)return;STAT.lost++;const wasOpen=p.open;p.gone=true;try{p.pc.close();}catch(e){}
    if(ST.role==='host'){ST.peers=ST.peers.filter(x=>x!==p);
      if(wasOpen){ST.gone=ST.gone.filter(g=>g.id!==p.id&&g.tok!==p.tok);ST.gone.push({id:p.id,name:p.name,tok:p.tok||'',t:now()});
        const t=p.name+' hat keine Verbindung mehr. Unter Mitspielen: „Neuer Code für '+p.name+'“.';G.toast(t);bcast({ty:'chat',from:-1,t:p.name+' hat keine Verbindung mehr.'});addLog(-1,t);}
      if(ST.trade&&ST.trade.with===p.id)ST.trade=null;if(!ST.peers.length)ST.role=null;}
    else if(ST.role==='guest'){const hn=p.name||'Gastgeber';reset();
      ST.lostInfo={name:hn,t:now(),why};G.toast('Die Verbindung zu '+hn+' ist abgebrochen. Dein Spielstand bleibt. Lass dir einen neuen Code geben.');}
    updWarn();draw();}
  function drop(p){if(p.gone)return;p.gone=true;try{p.pc.close();}catch(e){}
    if(ST.role==='host'){ST.peers=ST.peers.filter(x=>x!==p);if(p.open){G.toast(p.name+' hat das Spiel verlassen.');bcast({ty:'chat',from:-1,t:p.name+' hat das Spiel verlassen.'});}
      if(ST.trade&&ST.trade.with===p.id)ST.trade=null;if(!ST.peers.length)ST.role=null;}
    else if(ST.role==='guest'){G.toast('Die Verbindung zum Gastgeber ist weg. Du spielst jetzt allein weiter.');reset();}
    updWarn();draw();}
  function reset(){ST.role=null;ST.peers=[];ST.pend=null;ST.answer=null;ST.trade=null;ST.players=[];ST.hostW=-1;ST.hostAway=false;NET.guest=false;NET.hit=null;NET.spHit=null;NET.remotes.length=0;
    for(const z of G.zombies)if(z.net)z.dead=true;byNid.clear();clearTags();tc.clear();tcMine.clear();}
  function leave(quiet){for(const p of ST.peers.slice()){p.gone=true;if(canSend(p)){p.bye=true;try{p.dc.send('{"ty":"bye"}');}catch(e){}}
      const pp=p;setTimeout(()=>{try{pp.dc&&pp.dc.close();}catch(e){}try{pp.pc.close();}catch(e){}},150);}
    ST.gone=[];ST.lostInfo=null;reset();if(!quiet)G.toast('Du spielst jetzt wieder allein.');updWarn();draw();}
  /* Hinweis oben: wackelt / kurz weg / abgebrochen. DOM nur ändern, wenn sich der Text ändert. */
  let warnEl=null,warnTxt='';
  function updWarn(){let t='',lostH=false;
    if(ST.role==='guest'){const h=ST.peers[0];if(h&&h.open&&h.shaky)t=h.away||ST.hostAway?'Der Gastgeber ist kurz weg … wir warten.':'Verbindung wackelt … einen Moment.';else if(h&&h.open&&h.away)t='Der Gastgeber ist kurz weg … wir warten.';}
    else if(ST.role==='host'){const s=ST.peers.filter(p=>p.open&&(p.shaky||p.away));if(s.length)t=s.map(p=>p.away?p.name+' ist kurz weg …':'Verbindung zu '+p.name+' wackelt …').join(' · ');}
    else if(ST.lostInfo&&now()-ST.lostInfo.t<CFG.lostShow){t='Verbindung zu '+ST.lostInfo.name+' abgebrochen. Tippe hier zum Neu-Beitreten.';lostH=true;}
    if(t===warnTxt)return;warnTxt=t;
    if(!warnEl){warnEl=document.createElement('div');warnEl.id='mpWarn';document.body.appendChild(warnEl);
      warnEl.addEventListener('click',()=>{if(warnEl.dataset.lost)open();});}
    warnEl.hidden=!t;warnEl.textContent=t;if(lostH)warnEl.dataset.lost='1';else delete warnEl.dataset.lost;}
  // ---------- Mitspieler-Objekte ----------
  function mkRemote(id){return{id,name:'',x:0,y:0,z:0,yaw:0,walk:0,swing:0,item:null,sword:0,bow:0,armor:[0,0,0,0],look:null,alive:false,w:-1,lv:1,say:'',sayT:0,tx:0,ty:0,tz:0};}
  function setRemote(r,s){if(!s)return;const jump=Math.hypot(s.x-r.x,s.z-r.z)>6||r.w!==s.w;
    Object.assign(r,{name:s.name||r.name,yaw:s.yaw,walk:s.walk,swing:s.swing,item:s.item,sword:s.sword,bow:s.bow,armor:s.armor,alive:!!s.alive,w:s.w,lv:s.lv,tt:s.tt||'',tx:s.x,ty:s.y,tz:s.z});
    if(s.look)r.look=s.look;if(jump){r.x=s.x;r.y=s.y;r.z=s.z;}}
  function myState(){const S=G.S;return{id:ST.myId,name:myName(),x:+P.x.toFixed(2),y:+P.y.toFixed(2),z:+P.z.toFixed(2),yaw:+P.yaw.toFixed(2),walk:P.moving&&P.ground?+Math.sin(P.walkT*1.9).toFixed(2)*.6:0,swing:+(P.swing||0).toFixed(2),
    item:S.hot[S.sel]||null,sword:S.disarmed?-1:S.sword,bow:S.bow,armor:S.armor,alive:G.state!=='menu'&&S.hp>0,w:S.world,lv:S.level,tt:(()=>{try{return G.myTitle?String(G.myTitle()||'').slice(0,30):'';}catch(e){return'';}})()};}
  let lookT=0;
  // ---------- Nachrichten ----------
  function onMsg(p,m){
    if(ST.role==='host'){
      if(m.ty==='hello'){p.name=String(m.name||p.name).slice(0,16);p.r.name=p.name;p.r.look=m.look;p.lv=m.lv;p.tok=String(m.tok||'').slice(0,12);
        const back=!!p.tok&&ST.gone.some(g=>g.tok===p.tok);ST.gone=ST.gone.filter(g=>g.tok!==p.tok&&g.id!==p.id);
        sendTo(p,{ty:'welcome',id:p.id,w:G.S.world,host:myName(),htok:ST.htok,back});const t=p.name+(back?' ist wieder da!':' spielt jetzt mit!');G.toast(t);G.SND.quest&&G.SND.quest();
        bcast({ty:'chat',from:-1,t},p.id);addLog(-1,t);replay(p);}
      else if(m.ty==='sync'){sendTo(p,{ty:'world',w:G.S.world});replay(p);}
      else if(m.ty==='evq'){hostEmit(String(m.n||''),m.d,m.o||{},p.id);}
      else if(m.ty==='tc'){tcGot(p.id,m.k,m.v);bcast({ty:'tc',from:p.id,k:m.k,v:m.v},p.id,'tc:'+p.id+':'+m.k);}
      else if(m.ty==='st'){p.st=m.s;p.w=m.s.w;p.r.name=p.name;setRemote(p.r,Object.assign({},m.s,{name:p.name}));if(m.s.look)p.r.look=m.s.look;}
      else if(m.ty==='hit'){const z=byNid.get(m.id);if(!z||z.dying>0||z.dead||p.w!==G.S.world)return;
        ST.guestKill=true;z._fxG=fxOk(m.c);try{G.hurtZombie(z,Math.min(+m.d||0,1e12),hostNear(z)||isBoss(z),!!m.head,!!m.burn);}finally{ST.guestKill=false;delete z._fxG;}}
      else if(m.ty==='sph'){if(p.w!==G.S.world)return;const sp=G.spawners[m.i];if(sp&&!sp.dead)G.hitSpawner(sp,Math.min(+m.d||0,1e12));}
      else if(m.ty==='chat'){const t=clean(m.t);if(!t)return;showChat(p.id,t);bcast({ty:'chat',from:p.id,t},p.id);}
      else if(m.ty==='rel'){if(m.to===0)onRel(p.id,m.m);else{const q=ST.peers.find(x=>x.id===m.to);sendTo(q,{ty:'rel',from:p.id,m:m.m});}}
      else if(m.ty==='pz'){if(m.w>=0&&p.w!==m.w){p.w=m.w;if(p.st)p.st.w=m.w;}const f={ty:'pz',ch:String(m.ch||''),w:m.w,from:p.id,d:m.d,l:m.l?1:0},s=JSON.stringify(f);pzGot(f);for(const q of live())if(q!==p&&q.w===f.w)sendTo(q,s,f.l?'pz:'+f.ch+':'+p.id:'');}
      return;}
    // Gast
    if(m.ty==='welcome'){ST.myId=m.id;ST.hostW=m.w;p.name=m.host||'Gastgeber';if(m.htok!==ST.hostTok){ST.hostTok=m.htok||'';seen.clear();}
      G.toast(m.back?'Wieder verbunden mit '+p.name+'. Weiter geht es!':'Verbunden! Du spielst bei '+p.name+'.');followWorld(m.w);draw();}
    else if(m.ty==='tk'){   // 13.12.: ein Bündel pro Takt statt drei Nachrichten (Zombies, Spieler, Spawner)
      if(m.p){ST.players=m.p.filter(x=>x&&x.id!==ST.myId);syncRemotes();}
      if(m.w===G.S.world&&ST.hostW===m.w){if(m.z)applyZs(m.z);if(m.s)applySp(spArr(m.s));}}
    else if(m.ty==='ev'){gotEv(m);}
    else if(m.ty==='evn'){G.toast(m.why||'Der Gastgeber kann das gerade nicht starten.');}
    else if(m.ty==='tc'){tcGot(m.from,m.k,m.v);}
    else if(m.ty==='world'){ST.hostW=m.w;followWorld(m.w);}
    else if(m.ty==='zs'){if(m.w===G.S.world&&ST.hostW===m.w)applyZs(m.z);}
    else if(m.ty==='kill'){let z=byNid.get(m.id);
      /* 13.12. (Bosse): Boss-Siege zählen für jeden Gast in derselben Welt, egal wo er steht. Fehlt der Spiegel (gerade erst angekommen), wird er kurz angelegt. */
      if(m.b&&(!z||z.dead)&&m.w===G.S.world&&ST.hostW===m.w&&!bossDone.has(m.id)&&G.ZT[m.k]){z=G.spawnFree(m.k,m.x,m.z,m.mul||1,{net:true,nid:m.id,aggro:true});if(z){z.hp=1;z.max=Math.max(1,m.max||1);byNid.set(m.id,z);}}
      if(!z||z.dying>0||z.dead)return;z.x=m.x;z.z=m.z;z._fxC=fxOk(m.c);
      if(m.b){bossDone.add(m.id);z.mpBoss=1;}
      const near=Math.hypot(P.x-z.x,P.z-z.z)<NEAR&&G.S.hp>0&&G.state==='play';G.killZombie(z,m.b?true:!!m.r&&near,!!m.head);}
    else if(m.ty==='rst'){if(m.w===G.S.world&&ST.hostW===m.w){resetFromHost=true;try{MVZ.mapReset();}catch(e){console.error('mp',e);}finally{resetFromHost=false;}}}
    else if(m.ty==='hurt'){const z=byNid.get(m.id);hurtMe(z,m.d);}
    else if(m.ty==='sp'){if(m.w===G.S.world)applySp(spArr(m.s));}
    else if(m.ty==='spk'){if(m.w!==G.S.world)return;const sp=G.spawners[m.i];if(sp&&!sp.dead){spApply=true;try{G.hitSpawner(sp,sp.hp+1);}finally{spApply=false;}}}
    else if(m.ty==='pl'){ST.players=m.p;syncRemotes();}
    else if(m.ty==='chat'){showChat(m.from,m.t);}
    else if(m.ty==='rel'){onRel(m.from,m.m);}
    else if(m.ty==='pz'){pzGot(m);}
  }
  /* ---------- Spieleranzahl und Rätsel-Funk ----------
     G.players(): wie viele Spieler gerade in derselben Welt sind (1 ohne Mehrspieler).
     Der Gast zählt nach der Liste, die der Gastgeber schickt. Für Tests: G.shared.mp.testPlayers = 1 bis 4.
     Rätsel-Funk: G.shared.mp.send(kanal, daten) schickt an alle Mitspieler in derselben Welt (über den Gastgeber).
     Empfangen: G.mpChans[kanal] = (daten, vonId) => {...}. Das darf ein Mod schon setzen, bevor mp.js geladen ist. */
  const chans=G.mpChans=G.mpChans||{};
  function pzGot(m){if(!m||m.w!==G.S.world)return;const fn=chans[m.ch];if(typeof fn==='function')try{fn(m.d,m.from);}catch(e){console.error('mp',e);}}
  /* 13.12.: latest = Zustand, der oft kommt: ersetzt eine noch nicht gesendete ältere Nachricht (Party-Stand 'pty' t:'s' automatisch) */
  function pzSend(ch,d,o){if(!ST.role)return false;ch=String(ch);const lt=!!(o&&o.latest)||(ch==='pty'&&d&&d.t==='s');
    const m={ty:'pz',ch,w:G.S.world,from:ST.myId,d,l:lt?1:0},s=JSON.stringify(m),key=lt?'pz:'+ch+':'+ST.myId:'';
    if(ST.role==='host'){for(const p of live())if(p.w===m.w)sendTo(p,s,key);}else toHost(s,key);return true;}
  /* ---------- 13.12.: Mehrspieler-Ereignisse (siehe MODS.md „13.12.: Mehrspieler-Ereignisse“) ----------
     syncEvent(name,daten,opt): allein sofort; Gastgeber prüft (allow), verteilt an alle und führt es selbst aus; Gast fragt nur.
     keep: der Gastgeber merkt sich das Ereignis und schickt es Beitretenden und Wiederkehrern (info.late). */
  const EV=G.mpEvents=G.mpEvents||{};
  const keep=new Map(),seen=new Set();let evSeq=0;
  const evReg=n=>{const r=EV[n];return typeof r==='function'?{fn:r}:(r&&typeof r==='object'?r:null);};
  function online(){if(ST.role==='host')return ST.peers.some(p=>p.open&&!p.gone);if(ST.role==='guest')return !!(ST.peers[0]&&ST.peers[0].open);return false;}
  function evRun(n,d,info){const r=evReg(n);if(!r||typeof r.fn!=='function')return;const was=api.inEvent;api.inEvent=true;
    try{r.fn(d,info);}catch(e){console.error('mp ereignis '+n,e);}finally{api.inEvent=was;}}
  function evAllow(n,d,from){const r=evReg(n);if(!r||typeof r.allow!=='function')return{ok:true,d};let v;
    try{v=r.allow(d,from);}catch(e){console.error('mp allow '+n,e);v=false;}
    if(v===false)return{ok:false,why:''};if(typeof v==='string')return{ok:false,why:v};if(v&&typeof v==='object')return{ok:true,d:v};return{ok:true,d};}
  function hostEmit(n,d,o,from){if(!n)return false;o=o||{};const a=evAllow(n,d,from);
    if(!a.ok){if(from>0){const q=ST.peers.find(x=>x.id===from);sendTo(q,{ty:'evn',n,why:a.why||''});}else if(a.why)G.toast(a.why);return false;}
    const seq=++evSeq,m={ty:'ev',n,d:a.d,seq,from,w:o.world?G.S.world:-1};
    if(o.unkeep)keep.delete(String(o.unkeep));if(o.keep)keep.set(String(o.keep),m);
    const s=JSON.stringify(m);for(const p of live())if(m.w<0||p.w===m.w)sendTo(p,s);
    evRun(n,a.d,{from,mine:from===0,late:false,solo:false,seq});return true;}
  function gotEv(m){if(!m||!m.n||seen.has(m.seq))return;seen.add(m.seq);if(seen.size>4000)seen.clear();
    if(m.w>=0&&m.w!==G.S.world&&!m.late)return;
    evRun(m.n,m.d,{from:m.from,mine:m.from===ST.myId,late:!!m.late,solo:false,seq:m.seq});}
  function replay(p){for(const m of keep.values())sendTo(p,Object.assign({},m,{late:1}));
    for(const [k,v] of tcMine)sendTo(p,{ty:'tc',from:0,k,v});for(const [k,o] of tc)for(const [id,v] of o)if(id!==p.id)sendTo(p,{ty:'tc',from:id,k,v});}
  function syncEvent(n,d,o){n=String(n||'');o=o||{};if(d===undefined)d=null;
    if(ST.role==='guest'&&online()){toHost({ty:'evq',n,d,o:{keep:o.keep||'',unkeep:o.unkeep||'',world:!!o.world}});return'asked';}
    if(ST.role==='host'||!ST.role){if(ST.role==='host'&&online())return hostEmit(n,d,o,0)?'host':false;
      const a=evAllow(n,d,0);if(!a.ok){if(a.why)G.toast(a.why);return false;}
      if(o.unkeep)keep.delete(String(o.unkeep));if(o.keep)keep.set(String(o.keep),{ty:'ev',n,d:a.d,seq:++evSeq,from:0,w:o.world?G.S.world:-1});
      evRun(n,a.d,{from:ST.myId,mine:true,late:false,solo:true,seq:0});return'solo';}
    /* Gast ohne Verbindung (gerade abgebrochen): wie allein */
    evRun(n,d,{from:ST.myId,mine:true,late:false,solo:true,seq:0});return'solo';}
  function onEvent(n,fn,o){EV[String(n)]=Object.assign({fn},o||{});}
  /* gate(name,args,opt): für Start-Funktionen in anderen Mods. Gibt wahr zurück, wenn der Aufruf umgeleitet wurde (dann sofort aufhören).
     Allein oder innerhalb eines Ereignisses: falsch, die Funktion läuft normal weiter. */
  function gate(n,args,o){if(api.inEvent||!online())return false;syncEvent(n,{a:Array.isArray(args)?args:[]},o);return true;}
  function share(n,fn,o){EV[n]=Object.assign({},EV[n]||{},{fn:d=>fn.apply(null,d&&Array.isArray(d.a)?d.a:[])});
    return(...a)=>{if(api.inEvent||!online())return fn(...a);return syncEvent(n,{a},o);};}
  /* Mannschafts-Zähler: teamSum(key, meinWert) gibt meinen Wert plus die zuletzt gemeldeten Werte der Mitspieler zurück */
  const tc=new Map(),tcMine=new Map();
  function tcGot(from,k,v){k=String(k);if(!(from>=0))return;let o=tc.get(k);if(!o){o=new Map();tc.set(k,o);}o.set(from,+v||0);}
  function teamSum(k,v){k=String(k);v=+v||0;if(online()&&tcMine.get(k)!==v){tcMine.set(k,v);
      if(ST.role==='host')bcast({ty:'tc',from:0,k,v},undefined,'tc:0:'+k);else toHost({ty:'tc',k,v},'tc:'+k);}
    let s=v;const o=tc.get(k);if(o&&online())for(const [id,x] of o){if(id===ST.myId)continue;if(ST.role==='host'?ST.peers.some(p=>p.id===id&&p.open):ST.players.some(q=>q.id===id)||id===0)s+=x;}return s;}
  function players(){
    const t=api&&api.testPlayers;if(t>=1)return Math.min(4,Math.floor(t));
    if(ST.role==='host')return Math.min(4,1+ST.peers.filter(p=>p.open&&p.st&&p.w===G.S.world).length);
    if(ST.role==='guest'){if(!(ST.peers[0]&&ST.peers[0].open))return 1;return Math.min(4,1+ST.players.filter(s=>s&&s.w===G.S.world).length);}
    return 1;}
  G.players=()=>{try{return players();}catch(e){return 1;}};
  let api=null;
  const hostNear=z=>Math.hypot(P.x-z.x,P.z-z.z)<NEAR&&G.S.hp>0&&G.state==='play';
  /* 13.12. (Fehlerbericht des Vaters „Bosse in den Welten“): Bosse gehören der ganzen Gruppe. Schaden der Gäste zählt als Spieler-Treffer,
     der Sieg gibt jedem Spieler in derselben Welt die volle Belohnung (auch weit weg). Eigene Boss-Arten: G.shared.mp.bossKeys.add('KEY'). */
  const BOSSK=new Set(['Z','B1','BR1','BR3','BR4','BR5','KV','ER','HX','CK','MPR','RB','SMAG','AZW','AZE','AZR','MKOL','MRIT','MFB','CHC']);
  const bossDone=new Set();
  function isBoss(z){if(!z||!z.t)return false;if(z.mpBoss||z.boss===true||z.brother||z.ck||z.twBoss||z.dgBoss||z.arBoss||z.msMb||z.mfBoss||z.t.boss||z.t.uwBoss)return true;
    if(z.cg!==undefined&&/^CG\d$/.test(z.t.k))return true;return BOSSK.has(z.t.k);}
  /* Gast in derselben Welt wie der Gastgeber: dann rechnet der Gastgeber Bosse und Welt-Ereignisse, der Gast zeigt nur */
  const guestHere=()=>ST.role==='guest'&&online()&&ST.hostW===G.S.world;
  const hostLead=()=>ST.role==='host'&&ST.peers.some(p=>p.open&&!p.gone&&p.w===G.S.world);
  const othersAlive=()=>NET.remotes.some(r=>r&&r.alive&&r.w===G.S.world);
  function hurtMe(z,d){if(G.state!=='play'||P.inv>0||P.protect>0||!(d>0))return;
    const v=z&&z.t?z.t.roll*.05:.1,dd=d*G.MOD.zDmg*(1+G.rnd(-v,v));if(G.damagePlayer(dd,false,z||null)===0||!z)return;
    const dx=P.x-z.x,dz=P.z-z.z,l=Math.hypot(dx,dz)||1;P.kx+=dx/l*8;P.kz+=dz/l*8;}
  function followWorld(w){const W=G.WORLDS[w];if(!(w>=0&&W&&(w<6||W.main||W.mpSync)))return;   // nur Hauptwelten und Mitspiel-Welten (nicht Verlies, Arena, geheime Räume)
  if(G.S.world!==w&&G.state!=='menu'){MVZ.travel(w);G.toast('Du folgst dem Gastgeber nach '+G.W.name+'.');}}
  // ---------- Zombie-Spiegel (Gast) ----------
  function applyZs(arr){const seen=new Set();
    for(const a of arr){const [id,k,x,z,yaw,hp,max,mul,sz]=a;seen.add(id);let m=byNid.get(id);
      if(m&&(m.dead||!G.zombies.includes(m))){byNid.delete(id);m=null;}
      if(!m){const kk=G.ZT[k]?k:'N';m=G.spawnFree(kk,x,z,mul,{net:true,nid:id,aggro:true});if(sz)m.mpSize=sz;byNid.set(id,m);m.y=Math.max(0,G.groundAt(x,z));}
      if(m.dying>0)continue;m.tx=x;m.tz=z;m.tyaw=yaw;m.hp=hp;m.max=max;m.mul=mul;}
    for(const [id,m] of byNid)if(!seen.has(id)){if(m.dying<=0&&!m.dead)m.dead=true;byNid.delete(id);}}
  function applySp(s){let ch=false;s.forEach((q,i)=>{const sp=G.spawners[i];if(!sp)return;if(!sp.dead&&!q[1])sp.hp=q[0];
    if(sp.dead&&!q[1]){sp.dead=false;sp.solid.dead=false;sp.hp=q[0];ch=true;}
    /* 13.12.: beim Gastgeber schon zerstört (zum Beispiel verpasst, später beigetreten oder nach eigenem Map-Reset): still mitziehen, ohne Belohnung */
    else if(!sp.dead&&q[1]){sp.dead=true;sp.solid.dead=true;sp.hp=0;ch=true;}});
    if(ch)G.refresh();
    if(s.rt>0)try{G.resetT=s.rt+3;}catch(e){}}
  /* letzter Eintrag im Spawner-Feld ist der Map-Reset-Zähler des Gastgebers (13.12.) */
  function spArr(s){if(!Array.isArray(s))return[];if(s.length&&!Array.isArray(s[s.length-1])){const a=s.slice(0,-1);a.rt=+s[s.length-1]||0;return a;}return s;}
  let spApply=false;
  // ---------- Handel ----------
  const emptyOffer=()=>({c:0,f:{},m:{},s:[]});
  function tradeStart(id){if(ST.trade&&ST.trade.with!==id)tradeCancel();ST.trade={with:id,mine:emptyOffer(),theirs:emptyOffer(),ok:false,tok:false};sendRel(id,{ty:'treq'});draw();}
  function tradeCancel(quiet){if(!ST.trade)return;const id=ST.trade.with;ST.trade=null;if(!quiet)sendRel(id,{ty:'trx'});draw();}
  function tradeSend(){const T=ST.trade;if(!T)return;T.ok=false;T.tok=false;sendRel(T.with,{ty:'tro',o:T.mine});draw();}
  function have(o){const S=G.S;if(o.c>S.coins+1e-6)return false;for(const id in o.f)if((S.food[id]||0)<o.f[id])return false;
    for(const id in o.m)if(G.matCount(id)<o.m[id])return false;for(const i of o.s)if(!S.ownS.includes(i)||(S.sword===i&&!S.disarmed))return false;return true;}
  function tradeOk(){const T=ST.trade;if(!T)return;if(!have(T.mine)){G.toast('Du hast nicht mehr alles, was du anbietest.');return;}T.ok=true;sendRel(T.with,{ty:'trok'});if(T.tok)tradeDo();draw();}
  function tradeDo(){const T=ST.trade;if(!T||!T.ok||!T.tok)return;const S=G.S,a=T.mine,b=T.theirs;
    if(!have(a)){tradeCancel();G.toast('Der Tausch hat nicht geklappt.');return;}
    S.coins=Math.max(0,S.coins-a.c);for(const id in a.f){S.food[id]-=a.f[id];if(S.food[id]<=0){delete S.food[id];const k=S.hot.indexOf(id);if(k>0)S.hot[k]=null;}}
    for(const id in a.m)G.mat(id,-a.m[id]);S.ownS=S.ownS.filter(i=>!a.s.includes(i));
    if(b.c>0)G.addCoins(b.c);for(const id in b.f)if(G.FOODS[id]){const n=b.f[id];const got=G.giveFood(id,n,true);if(got<n)G.addCoins((n-got)*Math.max(1,(G.FOODS[id].price||5)));}
    for(const id in b.m)G.mat(id,b.m[id]);
    for(const i of b.s){if(!G.SWORDS[i])continue;if(S.ownS.includes(i))G.addCoins(Math.round((G.SWORDS[i].price||100)/2));else S.ownS.push(i);}
    G.resetSig();G.SND.buy&&G.SND.buy();G.toast('Tausch mit '+nameOf(T.with)+' geschafft!');S.mpTrades=(S.mpTrades||0)+1;
    ST.trade=null;G.save();draw();}
  function onRel(from,m){if(!m)return;
    if(m.ty==='treq'){if(!ST.trade||ST.trade.with!==from){ST.trade={with:from,mine:emptyOffer(),theirs:emptyOffer(),ok:false,tok:false};G.toast(nameOf(from)+' möchte mit dir tauschen. Schau unter Abenteuer · Mitspielen.');}draw();}
    else if(m.ty==='tro'){if(!ST.trade||ST.trade.with!==from)return;const o=m.o||{};ST.trade.theirs={c:Math.max(0,+o.c||0),f:o.f||{},m:o.m||{},s:Array.isArray(o.s)?o.s:[]};ST.trade.ok=false;ST.trade.tok=false;draw();}
    else if(m.ty==='trok'){if(!ST.trade||ST.trade.with!==from)return;ST.trade.tok=true;if(ST.trade.ok)tradeDo();draw();}
    else if(m.ty==='trx'){if(ST.trade&&ST.trade.with===from){ST.trade=null;G.toast(nameOf(from)+' hat den Tausch abgebrochen.');draw();}}}
  // ---------- Chat ----------
  const QUICK=['Hilfe!','Komm her!','Super!','Danke!','Ich geh zum Lager.','Achtung, Boss!','Lass uns tauschen.','Bis gleich!'];
  const clean=t=>String(t||'').replace(/[<>]/g,'').trim().slice(0,80);
  function addLog(from,t){ST.log.push([from,t]);if(ST.log.length>30)ST.log.shift();}
  function showChat(from,t){t=clean(t);if(!t)return;addLog(from,t);if(from>=0){const r=NET.remotes.find(x=>x.id===from)||ST.players.find(x=>x.id===from);if(r){r.say=t;r.sayT=5;}
      const rr=remoteObj(from);if(rr){rr.say=t;rr.sayT=5;}G.toast(nameOf(from)+': '+t);}else G.toast(t);draw();}
  function chat(t){t=clean(t);if(!t||!ST.role)return;addLog(ST.myId,t);if(ST.role==='host')bcast({ty:'chat',from:0,t});else toHost({ty:'chat',t});mySay=t;mySayT=5;draw();}
  let mySay='',mySayT=0;
  // ---------- Kern-Haken ----------
  NET.hit=null;NET.spHit=null;
  function remoteObj(id){if(ST.role==='host'){const p=ST.peers.find(x=>x.id===id);return p&&p.r;}return gRem.get(id);}
  const gRem=new Map();
  function syncRemotes(){for(const s of ST.players){let r=gRem.get(s.id);if(!r){r=mkRemote(s.id);gRem.set(s.id,r);}setRemote(r,s);}
    for(const id of [...gRem.keys()])if(!ST.players.some(s=>s.id===id))gRem.delete(id);}
  function scaleFresh(){const n=1+NET.remotes.length;if(n<2)return;const f=1+SCALE*(n-1);
    for(const z of G.zombies){if(z.mpS||z.net||z.dying>0)continue;z.mpS=1;if(z.hp>=z.max){z.max*=f;z.hp=z.max;z.mpF=f;}}}
  let snapT=0,spT=0,stT=0,spPrev=[];
  /* 13.12.: Das Netz läuft in echter Zeit und auch, wenn ein Fenster offen ist (G.state 'modal', 'inv', 'shop', 'pause') oder ein Boss-Film
     die Spielzeit fast anhält. Vorher hing alles an HOOK.update (Spielzeit): Fenster beim Gastgeber = Gäste sahen nichts mehr, Boss-Film = Takt 14-mal langsamer. */
  let netLast=now(),netBusy=false;
  const idle=G.mpIdle=G.mpIdle||[];   // Mods: Funktionen (dt) für regelmäßige Stand-Meldungen, laufen hier, solange HOOK.update ruht
  function netRun(inPlay){if(netBusy)return;netBusy=true;const t=now(),dt=Math.min(.25,Math.max(0,(t-netLast)/1000));netLast=t;
    try{netStep(dt);}catch(e){console.error('mp',e);}
    try{shareStep(dt);}catch(e){console.error('mp',e);}
    const slow=(G.TIMEK&&G.TIMEK.k<.5);
    if(ST.role&&(!inPlay||slow)&&G.state!=='menu')for(const f of idle){try{f(dt);}catch(e){console.error('mp idle',e);}}
    netBusy=false;}
  HOOK.update.push(()=>netRun(true));
  (function loop(){if(G.state!=='play'&&now()-netLast>30)netRun(false);requestAnimationFrame(loop);})();
  setInterval(()=>{if(ST.role&&G.state!=='play'&&now()-netLast>180)netRun(false);},200);   // Fallback, falls requestAnimationFrame stockt
  function netStep(dt){
    if(mySayT>0)mySayT-=dt;
    for(const r of NET.remotes)if(r.sayT>0)r.sayT-=dt;
    if(!ST.role)return;
    // Mitspieler weich bewegen
    const k=Math.min(1,dt*12);
    const all=ST.role==='host'?ST.peers.map(p=>p.r):[...gRem.values()];
    for(const r of all){r.x+=(r.tx-r.x)*k;r.y+=(r.ty-r.y)*k;r.z+=(r.tz-r.z)*k;if(r.sayT>0)r.sayT-=dt;}
    if(ST.role==='host'){
      const S=G.S;
      NET.remotes.length=0;for(const p of ST.peers)if(p.open&&p.st&&p.w===S.world)NET.remotes.push(p.r);
      if(!live().length)return;
      scaleFresh();
      /* 13.12.: ein Bündel pro Takt (CFG.tick, Vorschlag 10 pro Sekunde) mit Zombies, Spielern und alle 0,5 s den Spawnern.
         Einmal in Text verwandelt, an alle gleich. Schlüssel 'tk': ist der Kanal voll, ersetzt das neue Bündel das alte. */
      snapT+=dt;if(snapT>=CFG.tick){snapT=0;const arr=[];
        for(const z of G.zombies){if(z.dying>0||z.dead||z.net)continue;if(!z.nid){z.nid=nidC++;}byNid.set(z.nid,z);
          arr.push([z.nid,z.t.k,+z.x.toFixed(2),+z.z.toFixed(2),+z.yaw.toFixed(2),Math.round(z.hp),Math.round(z.max),+(z.mul||1).toFixed(3),z.t.size&&!G.ZT[z.t.k]?z.t.size:0]);}
        for(const [id,z] of byNid)if(z.dead||!G.zombies.includes(z))byNid.delete(id);
        lookT-=CFG.tick;const lk=lookT<=0;if(lk)lookT=2;const me=myState();if(lk)me.look=G.myLook();
        const list=[me].concat(ST.peers.filter(p=>p.open&&p.st).map(p=>Object.assign({},p.st,{id:p.id,name:p.name,look:lk?p.r.look:undefined})));
        spT+=CFG.tick;let sp=null;if(spT>=.5){spT=0;sp=G.spawners.map(q=>[Math.max(0,Math.round(q.hp)),q.dead?1:0]);sp.push(Math.round(G.resetT||0));
          sp.forEach((q,i)=>{if(q[1]&&spPrev[i]===0)bcastW({ty:'spk',w:S.world,i});});spPrev=sp.map(q=>q[1]);}
        const here=JSON.stringify({ty:'tk',w:S.world,z:arr,p:list,s:sp||undefined}),away=JSON.stringify({ty:'tk',w:S.world,p:list});
        for(const p of live())sendTo(p,p.w===S.world?here:away,'tk');}
    }else{
      const same=ST.hostW===G.S.world&&ST.peers[0]&&ST.peers[0].open;
      NET.guest=!!same;NET.hit=same?guestHit:null;NET.spHit=same?guestSp:null;
      NET.remotes.length=0;for(const r of gRem.values())if(r.w===G.S.world)NET.remotes.push(r);
      if(same){const zs=G.zombies;for(let i=zs.length-1;i>=0;i--){const z=zs[i];if(!z.net&&!(z.dying>0)){z.dead=true;zs.splice(i,1);}}   // 13.12.: dead, damit Boss-Mods ihren eigenen (doppelten) Boss beim Gast loslassen
        for(const z of zs){if(!z.net||z.dying>0||z.tx===undefined)continue;const ox=z.x,oz=z.z;z.x+=(z.tx-z.x)*k;z.z+=(z.tz-z.z)*k;
          let dy=z.tyaw-z.yaw;while(dy>Math.PI)dy-=6.283;while(dy<-Math.PI)dy+=6.283;z.yaw+=dy*k;
          const mv=Math.hypot(z.x-ox,z.z-oz);if(mv>1e-4)z.walk+=mv*3;const gy=z.fixY!=null?z.fixY:G.tileAt(z.x,z.z)==='W'?-1.05:G.groundAt(z.x,z.z);z.y+=(gy-z.y)*k;}}
      stT+=dt;if(stT>=CFG.tick){stT=0;lookT-=CFG.tick;const s=myState();if(lookT<=0){s.look=G.myLook();lookT=2;}toHost({ty:'st',s},'st');}
    }
  }
  /* 13.12.: geteilter Welt-Zustand (Uhr, Wetter, Schneesturm …). state(kanal,{get,set,every,min}) im Mod:
     Gastgeber schickt get() bei Änderung (höchstens alle min s, Vorschlag 0,25) und sonst alle every s (1,5), solange Mitspieler in seiner Welt sind.
     Gast in derselben Welt bekommt set(wert, erstes) und fragt mit hello alle 2 s, bis ein Stand da ist (oder 4 s nichts kam).
     Rückgabe {got} (Gast folgt gerade dem Gastgeber: eigene Uhr anhalten) und push() (sofort senden). */
  const shares=new Map();
  function stateShare(ch,o){ch=String(ch);const sh={ch,o,sig:'',age:99,got:false,rx:99,hello:0,force:false};shares.set(ch,sh);
    chans[ch]=(d,from)=>{if(!d)return;
      if(ST.role==='host'){if(d.a==='hello')sh.force=true;return;}
      if(d.a==='st'&&guestHere()){const first=!sh.got;sh.got=true;sh.rx=0;try{o.set(d.v,first);}catch(e){console.error('mp '+ch,e);}}};
    return{get got(){return sh.got&&guestHere();},push(){sh.force=true;}};}
  /* Mods, die vor mp.js geladen werden: (G.mpStates=G.mpStates||[]).push({ch,get,set,every,min}); danach steht in .h der Griff ({got}) */
  {const L=G.mpStates=G.mpStates||[];for(const e of L)if(e&&e.ch&&!e.h)e.h=stateShare(e.ch,e);
    L.push=function(...a){for(const e of a)if(e&&e.ch&&!e.h)e.h=stateShare(e.ch,e);return Array.prototype.push.apply(this,a);};}
  function shareStep(dt){if(!shares.size)return;
    if(hostLead()){for(const sh of shares.values()){sh.age+=dt;let v=null;try{v=sh.o.get();}catch(e){console.error('mp '+sh.ch,e);}if(v==null)continue;
      const sig=JSON.stringify(v);if(sh.force||(sig!==sh.sig&&sh.age>=(sh.o.min||.25))||sh.age>=(sh.o.every||1.5)){pzSend(sh.ch,{a:'st',v},{latest:true});sh.sig=sig;sh.age=0;sh.force=false;}}}
    else if(guestHere()){for(const sh of shares.values()){sh.rx+=dt;sh.hello-=dt;if((!sh.got||sh.rx>4)&&sh.hello<=0){sh.hello=2;pzSend(sh.ch,{a:'hello'});}}}
    else for(const sh of shares.values())sh.got=false;}
  function bcastW(m){for(const p of live())if(p.w===G.S.world)sendTo(p,m);}
  function guestHit(z,d,byPlayer,head,burn){if(!z.nid)return;let c=0;try{const tf=G.shared.todfx;c=tf?tf.causeNow(z,byPlayer,burn)||0:0;}catch(e){}toHost({ty:'hit',id:z.nid,d,head:!!head,burn:!!burn,c});}
  /* Tod-Animation (mods/todfx.js): nur bekannte Ursachen annehmen */
  const fxOk=c=>typeof c==='string'&&/^(schwert|bogen|magie|eis|blitz|feuer)$/.test(c)?c:null;
  function guestSp(sp,d){if(spApply)return false;const i=G.spawners.indexOf(sp);if(i<0)return false;toHost({ty:'sph',i,d:Math.round(d)});
    sp.flash=.15;G.floatText(sp.x,2.2,sp.z,'−'+G.fmt(d),'dmg');G.puff(sp.x,1,sp.z,[.15,.15,.17],4);return true;}
  HOOK.kill.push((z,reward,head)=>{if(ST.role!=='host'||z.net)return;const b=isBoss(z);if(!z.nid){if(!b)return;z.nid=nidC++;}
    bcastW({ty:'kill',id:z.nid,r:reward||ST.guestKill?1:0,head:!!head,x:+z.x.toFixed(2),z:+z.z.toFixed(2),c:z._fxC||0,b:b?1:0,k:z.t.k,w:G.S.world,mul:+(z.mul||1).toFixed(3),max:Math.round(z.max||1)});});
  /* 13.12.: Map-Reset gibt der Gastgeber vor. Der Gast setzt keinen eigenen (sein Zähler läuft immer hinter dem des Gastgebers her). */
  let resetFromHost=false;
  HOOK.reset.push(()=>{if(ST.role==='host')bcastW({ty:'rst',w:G.S.world});});
  HOOK.remoteHit.push((z,TG)=>{if(ST.role!=='host')return;const p=ST.peers.find(x=>x.r===TG);if(!p)return;
    if(!z.nid){z.nid=nidC++;byNid.set(z.nid,z);}sendTo(p,{ty:'hurt',id:z.nid,d:z.t.dmg*(z.mul||1)});});
  HOOK.world.push(i=>{bossDone.clear();for(const sh of shares.values()){sh.got=false;sh.hello=0;sh.force=true;}if(ST.role==='host'){byNid.clear();spPrev=[];bcast({ty:'world',w:i});}else if(ST.role==='guest'){byNid.clear();stT=0;if(online())toHost({ty:'st',s:myState()},'st');}});   // 13.12.: neue Welt sofort melden (sonst verwirft der Gastgeber Antworten an die alte Welt)
  // ---------- Zeichnen ----------
  HOOK.render.push(dyn=>{if(!ST.role)return;
    for(const r of NET.remotes){if(!r.alive&&r.look===null)continue;
      try{G.drawHero(dyn,{x:r.x,y:r.y,z:r.z,yaw:r.yaw,walk:r.walk||0,swing:r.swing||0,item:r.item,sword:r.sword,bow:r.bow,armor:r.armor||[0,0,0,0],look:fixLook(r),pose:r.alive?(r.pose||null):{dy:-.45,ra:-.2,la:-.2},sit:!r.alive});}catch(e){}}
    updTags();});
  function fixLook(r){if(r._lk!==r.look){r._lk=r.look;try{r._cl=r.look&&G.shared.looks&&G.shared.looks.clean?G.shared.looks.clean(r.look):r.look;}catch(e){r._cl=null;}}return r._cl||G.skinLook(0);}
  let tagBox=null;const tags=new Map();
  function clearTags(){for(const e of tags.values())e.remove();tags.clear();}
  function updTags(){if(!tagBox){tagBox=document.createElement('div');tagBox.id='mpTags';document.body.appendChild(tagBox);}
    const seen=new Set();
    for(const r of NET.remotes){seen.add(r.id);let e=tags.get(r.id);if(!e){e=document.createElement('div');e.className='mpTag';tagBox.appendChild(e);tags.set(r.id,e);}
      const s=G.toScreen(r.x,r.y+2.35,r.z);if(!s||Math.hypot(r.x-P.x,r.z-P.z)>45){e.hidden=true;continue;}
      e.hidden=false;e.style.transform='translate('+Math.round(s.x)+'px,'+Math.round(s.y)+'px) translate(-50%,-100%)';
      const txt=(r.sayT>0?'<i>'+G.esc(r.say)+'</i>':'')+(r.tt?'<small>'+G.esc(r.tt)+'</small>':'')+'<b>'+G.esc(r.name||'Spieler')+'</b>'+(r.alive?'':' (besiegt)');if(e._t!==txt){e._t=txt;e.innerHTML=txt;}}
    for(const [id,e] of tags)if(!seen.has(id)){e.remove();tags.delete(id);}}
  // ---------- Fenster ----------
  G.css('#mpWarn{position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:31;background:#2a2f3acc;color:#ffd24a;font:600 14px system-ui;padding:6px 14px;border-radius:10px;pointer-events:auto;max-width:92vw;text-align:center}#mpWarn[hidden]{display:none}#mpWarn[data-lost]{background:#5a2424e6;color:#fff;cursor:pointer}'+
    '#mpTags{position:fixed;inset:0;pointer-events:none;z-index:4}.mpTag{position:absolute;left:0;top:0;text-align:center;font:600 13px system-ui;color:#fff;text-shadow:0 1px 3px #000;white-space:nowrap}'+
    '.mpTag small{display:block;font-size:11px;color:#ffd24a;letter-spacing:.5px}.mpTag i{display:block;font-style:normal;background:#fffe;color:#222;border-radius:8px;padding:2px 8px;margin-bottom:2px;text-shadow:none}'+
    '#mpBox{position:fixed;inset:0;background:#0009;display:flex;align-items:center;justify-content:center;z-index:30}#mpBox[hidden]{display:none}'+
    '#mpBox .bk{background:#1d2430;color:#eee;border-radius:14px;padding:14px;width:min(760px,94vw);max-height:90vh;overflow:auto;font:14px system-ui}'+
    '#mpBox .hd{display:flex;gap:8px;align-items:center;margin-bottom:8px}#mpBox .sp{flex:1}#mpBox h4{margin:10px 0 4px}'+
    '#mpBox textarea{width:100%;height:64px;font:11px monospace;background:#0e1219;color:#9fe;border:1px solid #445;border-radius:8px}'+
    '#mpBox button{background:#3f8fe0;color:#fff;border:0;border-radius:8px;padding:6px 10px;margin:2px;font:600 13px system-ui;cursor:pointer}#mpBox button:disabled{opacity:.45}#mpBox button.g{background:#4b5566}'+
    '#mpBox .pl{display:flex;align-items:center;gap:8px;background:#283140;border-radius:8px;padding:6px 8px;margin:4px 0}#mpBox .note{opacity:.75;font-size:12.5px}'+
    '#mpBox .cols{display:flex;gap:10px;flex-wrap:wrap}#mpBox .col{flex:1;min-width:240px;background:#283140;border-radius:8px;padding:8px}'+
    '#mpBox .it{display:flex;align-items:center;gap:6px;margin:2px 0}#mpBox .it span{flex:1}#mpBox .log{background:#0e1219;border-radius:8px;padding:6px;max-height:120px;overflow:auto;font-size:13px}'+
    '#mpBox input[type=text]{flex:1;background:#0e1219;color:#eee;border:1px solid #445;border-radius:8px;padding:6px}');
  const box=document.createElement('div');box.id='mpBox';box.hidden=true;document.body.appendChild(box);
  let view='main';
  const nm=id=>(G.FOODS[id]||{name:id}).name;
  const matName=id=>G.matName?G.matName(id):id;
  function offerTxt(o){const a=[];if(o.c>0)a.push(G.fmt(o.c)+' Münzen');for(const id in o.f)a.push(o.f[id]+' × '+nm(id));for(const id in o.m)a.push(o.m[id]+' × '+matName(id));
    for(const i of o.s)a.push((G.SWORDS[i]||{name:'Schwert'}).name);return a.length?a.map(x=>'<div class="it"><span>'+G.esc(x)+'</span></div>').join(''):'<div class="note">Noch nichts.</div>';}
  function draw(){if(box.hidden)return;const S=G.S,d=data();let h='<div class="bk"><div class="hd"><b>Mitspielen</b><span class="note">bis zu 4 Spieler</span><span class="sp"></span><button data-a="x" class="g">Zu (Esc)</button></div>';
    const goneH=()=>ST.gone.length?'<h4>Verbindung verloren</h4>'+ST.gone.map(g=>'<div class="pl"><b>'+G.esc(g.name)+'</b><span class="note">wartet auf einen neuen Code</span><span class="sp"></span><button data-a="re:'+g.id+'">Neuer Code für '+G.esc(g.name)+'</button><button class="g" data-a="forget:'+g.id+'">Vergessen</button></div>').join(''):'';
    if(!ST.role){
      if(ST.lostInfo)h+='<p class="note" id="mpLost" style="color:#ffd24a;opacity:1">Die Verbindung zu '+G.esc(ST.lostInfo.name)+' ist abgebrochen. Dein Spielstand ist sicher. So geht es weiter: '+G.esc(ST.lostInfo.name)+' tippt unter Mitspielen auf „Neuer Code für '+G.esc(myName())+'“ und schickt dir den Code. Füge ihn unten bei „Ich bin Gast“ ein.</p>';
      h+=goneH();
      h+='<p>Spielt zusammen! Einer ist <b>Gastgeber</b>, die anderen sind <b>Gäste</b>. Ihr schickt euch dafür Codes, zum Beispiel per Nachricht.</p>'+
        '<div class="cols"><div class="col"><h4>Ich bin Gastgeber</h4><div class="note">Erstelle einen Einladungs-Code für jeden Mitspieler.</div><button data-a="inv">Einladungs-Code erstellen</button>'+(ST.err?'<p class="note" id="mpErr" style="color:#ffb4a0">'+G.esc(ST.err)+'</p>':'')+'</div>'+
        '<div class="col"><h4>Ich bin Gast</h4><div class="note">Füge hier den Einladungs-Code vom Gastgeber ein.</div><textarea id="mpIn" placeholder="Einladungs-Code"></textarea><button data-a="join">Beitreten</button></div></div>'+
        '<h4>Einstellungen</h4><label class="it"><input type="checkbox" data-a="stun"'+(d.stun?' checked':'')+'><span>Auch übers Internet verbinden (fragt einen öffentlichen Helfer-Dienst nach eurer Adresse). Ohne Haken klappt es nur im selben WLAN.</span></label>';
    }else if(ST.role==='guest'&&!(ST.peers[0]&&ST.peers[0].open)){
      h+='<h4>Fast geschafft!</h4><p>Schick diesen <b>Antwort-Code</b> an den Gastgeber. Wenn er ihn eingibt, seid ihr verbunden.</p><textarea id="mpOut" readonly>'+(ST.answer||'Code wird erstellt …')+'</textarea>'+
        '<button data-a="copy">Kopieren</button><button data-a="leave" class="g">Abbrechen</button>';
    }else{
      const list=ST.role==='host'?ST.peers.filter(p=>p.open).map(p=>({id:p.id,name:p.name,w:p.w,lv:p.st?p.st.lv:p.lv})):ST.players.map(p=>({id:p.id,name:p.name,w:p.w,lv:p.lv}));
      h+='<h4>Spieler</h4><div class="pl"><b>'+G.esc(myName())+'</b><span class="note">du'+(ST.role==='host'?', Gastgeber':'')+'</span></div>';
      for(const p of list)h+='<div class="pl"><b>'+G.esc(p.name||'Spieler')+'</b><span class="note">Level '+(p.lv||1)+' · '+(p.w===S.world?'bei dir':(G.WORLDS[p.w]?G.WORLDS[p.w].name:'woanders'))+'</span><span class="sp"></span><button data-a="tr:'+p.id+'">Tauschen</button></div>';
      if(ST.role==='host')h+=goneH();
      if(ST.role==='host'){const open=ST.peers.filter(p=>p.open).length;
        if(ST.pend)h+='<h4>Einladung</h4><div class="note">1. Schick diesen Einladungs-Code an deinen Mitspieler.</div><textarea id="mpOut" readonly>'+ST.pend.code+'</textarea><button data-a="copy">Kopieren</button>'+
          '<div class="note">2. Füge seinen Antwort-Code hier ein.</div><textarea id="mpIn" placeholder="Antwort-Code"></textarea><button data-a="acc">Verbinden</button><button data-a="unpend" class="g">Einladung löschen</button>';
        else if(open<MAXG)h+='<button data-a="inv">Noch jemanden einladen</button>';}
      if(ST.trade)h+=tradeHtml();
      h+='<h4>Chat</h4><div class="log">'+(ST.log.length?ST.log.map(l=>'<div>'+(l[0]>=0?'<b>'+G.esc(nameOf(l[0]))+':</b> ':'')+G.esc(l[1])+'</div>').join(''):'<span class="note">Noch keine Nachrichten.</span>')+'</div>'+
        '<div>'+QUICK.map((q,i)=>'<button class="g" data-a="q:'+i+'">'+G.esc(q)+'</button>').join('')+'</div><div class="it"><input type="text" id="mpTxt" maxlength="80" placeholder="Eigene Nachricht"><button data-a="say">Senden</button></div>'+
        '<p><button data-a="leave" class="g">'+(ST.role==='host'?'Spiel beenden':'Spiel verlassen')+'</button></p>';}
    box.innerHTML=h+'</div>';}
  function tradeHtml(){const T=ST.trade,S=G.S,o=T.mine;let mine='';
    const add=(lbl,act,can)=>'<div class="it"><span>'+G.esc(lbl)+'</span><button class="g" data-a="'+act+'"'+(can?'':' disabled')+'>+</button></div>';
    const left=S.coins-o.c;mine+='<div class="it"><span>Münzen: '+G.fmt(o.c)+'</span><button class="g" data-a="c:100"'+(left>=100?'':' disabled')+'>+100</button><button class="g" data-a="c:1000"'+(left>=1000?'':' disabled')+'>+1000</button><button class="g" data-a="c:0">0</button></div>';
    for(const id in S.food)if(S.food[id]>0)mine+=add(nm(id)+' ('+(o.f[id]||0)+' von '+S.food[id]+')','f:'+id,(o.f[id]||0)<S.food[id]);
    for(const id in (S.mats||{}))if(S.mats[id]>0)mine+=add(matName(id)+' ('+(o.m[id]||0)+' von '+S.mats[id]+')','m:'+id,(o.m[id]||0)<S.mats[id]);
    for(const i of S.ownS)if(i>0&&!(S.sword===i&&!S.disarmed)&&!o.s.includes(i))mine+=add((G.SWORDS[i]||{name:'Schwert'}).name,'s:'+i,true);
    return'<h4>Tausch mit '+G.esc(nameOf(T.with))+'</h4><div class="cols"><div class="col"><b>Du gibst</b>'+offerTxt(o)+'<button class="g" data-a="clr">Leeren</button><hr>'+mine+'</div>'+
      '<div class="col"><b>Du bekommst</b>'+offerTxt(T.theirs)+'<p class="note">'+(T.tok?nameOf(T.with)+' ist einverstanden.':nameOf(T.with)+' überlegt noch.')+'</p></div></div>'+
      '<button data-a="ok"'+(T.ok?' disabled':'')+'>'+(T.ok?'Du bist einverstanden':'Einverstanden')+'</button><button class="g" data-a="trx">Tausch abbrechen</button>';}
  async function copy(){const t=document.getElementById('mpOut');if(!t)return;t.select();try{await navigator.clipboard.writeText(t.value);G.toast('Code kopiert.');}catch(e){try{document.execCommand('copy');G.toast('Code kopiert.');}catch(e2){}}}
  box.addEventListener('click',async e=>{const t=e.target.closest('[data-a]');if(!t){if(e.target===box)close();return;}const a=t.dataset.a.split(':'),v=a[1];
    if(a[0]==='stun'){data().stun=t.checked;return;}
    const inp=()=>(document.getElementById('mpIn')||{}).value||'';
    if(a[0]==='x')return close();
    if(a[0]==='inv'){t.disabled=true;const old=t.textContent;t.textContent='Code wird erstellt …';
      /* 12.12. (Fehler am Handy): nie ewig warten, sondern Grund zeigen */
      let why='';try{if(typeof RTCPeerConnection==='undefined')why='Dieser Browser kann hier keine direkte Verbindung aufbauen.';
        else{const r=await Promise.race([hostInvite(),new Promise(res=>setTimeout(()=>res('zeit'),12000))]);if(r==='zeit')why='Es hat zu lange gedauert.';}}
      catch(err){why='Der Browser hat die Verbindung nicht erlaubt.';console.warn('mp hostInvite',err);}
      if(why){for(const x of ST.peers)if(!x.open&&!x.code){x.gone=true;try{x.pc.close();}catch(e2){}}ST.peers=ST.peers.filter(x=>x.open||x.code);if(!ST.peers.length)ST.role=null;
        ST.err='Code konnte nicht erstellt werden. '+why+' Versuch es noch einmal. Klappt es wieder nicht, öffne den Spiel-Link im Browser (zum Beispiel Chrome) statt in einer App.';draw();
        const b2=box.querySelector('[data-a="inv"]');if(b2){b2.disabled=false;b2.textContent=old;}return;}
      ST.err='';}
    else if(a[0]==='acc')await hostAccept(inp());
    else if(a[0]==='join'){const c=inp();t.disabled=true;await guestJoin(c);}
    else if(a[0]==='copy')return copy();
    else if(a[0]==='unpend'){const p=ST.pend;ST.pend=null;if(p){p.gone=true;try{p.pc.close();}catch(err){}ST.peers=ST.peers.filter(x=>x!==p);if(!ST.peers.length)ST.role=null;}}
    else if(a[0]==='leave')leave();
    else if(a[0]==='re'){t.disabled=true;if(ST.pend&&!ST.pend.open)dropPend(ST.pend);const c=await hostInvite(+v);if(!c)G.toast('Code konnte nicht erstellt werden. Versuch es noch einmal.');}
    else if(a[0]==='forget'){ST.gone=ST.gone.filter(g=>g.id!==+v);}
    else if(a[0]==='tr')tradeStart(+v);
    else if(a[0]==='trx')tradeCancel();
    else if(a[0]==='ok')tradeOk();
    else if(ST.trade&&['c','f','m','s','clr'].includes(a[0])){const o=ST.trade.mine,S=G.S;
      if(a[0]==='c')o.c=v==='0'?0:Math.min(S.coins,o.c+(+v));else if(a[0]==='f')o.f[v]=Math.min(S.food[v]||0,(o.f[v]||0)+1);
      else if(a[0]==='m')o.m[v]=Math.min(G.matCount(v),(o.m[v]||0)+1);else if(a[0]==='s'){if(!o.s.includes(+v))o.s.push(+v);}else if(a[0]==='clr')ST.trade.mine=emptyOffer();
      tradeSend();return;}
    else if(a[0]==='q')chat(QUICK[+v]);
    else if(a[0]==='say'){const i=document.getElementById('mpTxt');chat(i&&i.value);}
    draw();});
  box.addEventListener('keydown',e=>{e.stopPropagation();if(e.code==='Enter'&&e.target.id==='mpTxt'){chat(e.target.value);}if(e.code==='Escape')close();});
  function open(){if(G.state!=='play'&&G.state!=='inv')return false;if(G.state==='inv')G.setState('play');box.hidden=false;G.setState('modal');draw();return true;}
  function close(){box.hidden=true;if(G.state==='modal')G.setState('play');G.save&&G.save();}
  addEventListener('keydown',e=>{if(!box.hidden&&e.code==='Escape'){close();e.preventDefault();}});
  G.invTab({id:'mp',label:'Mitspielen',render(){let h=G.grp('Mitspielen · bis zu 4 Spieler');
    h+=G.row(true,G.swt('#3f8fe0'),ST.role?(ST.role==='host'?'Du bist Gastgeber':'Du bist Gast')+' · '+(1+NET.remotes.length)+' Spieler hier':'Zusammen spielen',
      'Gemeinsam Zombies jagen, tauschen und chatten. Zombies werden stärker, je mehr ihr seid. Jeder bekommt eigene Beute.',G.act('Öffnen','mp:open'));return h;}});
  HOOK.shopAct.push(k=>{if(k!=='mp')return false;if(G.state!=='play')G.setState('play');open();return true;});
  if(G.achDef){G.achDef('mp_1','Zusammen stark','Spiele mit einem Freund zusammen',()=>!!G.S.mpPlayed,2);G.achDef('mp_tr','Händler','Tausche mit einem Mitspieler',()=>(G.S.mpTrades||0)>=1,1);}
  HOOK.update.push(()=>{if(ST.role&&NET.remotes.length&&!G.S.mpPlayed)G.S.mpPlayed=true;});
  HOOK.hud.push(st=>{if(ST.role)st.push((ST.role==='host'?'Gastgeber':'Gast')+' · '+(1+(ST.role==='host'?live().length:ST.players.length))+' Spieler');});
  addEventListener('beforeunload',()=>{try{leave(true);}catch(e){}});
  api=G.shared.mp={ST,NET,players:G.players,send:pzSend,testPlayers:0,hostInvite,hostAccept,guestJoin,leave,chat,tradeStart,tradeOk,tradeCancel,tradeSend,open,close,pack,unpack,byNid,get role(){return ST.role;},
    /* 13.12. */CFG,STAT,syncEvent,onEvent,gate,share,teamSum,online,isGuest:()=>ST.role==='guest'&&online(),isHost:()=>ST.role==='host'&&online(),myId:()=>ST.myId,nameOf,inEvent:false,keep,watchdog,
    /* 13.12. Bosse */isBoss,bossKeys:BOSSK,guestHere,hostLead,othersAlive,idle,state:stateShare,
    sim:{rxDrop:0},peerInfo:()=>ST.peers.map(p=>({id:p.id,name:p.name,open:!!p.open,shaky:!!p.shaky,away:!!p.away,q:p.q?p.q.length:0,buf:p.dc?p.dc.bufferedAmount:0,rtt:p.rtt||0,cs:p.pc&&p.pc.connectionState})),get warn(){return warnTxt;}};
});
