/* Mehrspieler: bis zu 4 Spieler über WebRTC, ohne Server. Verbindung per Code-Austausch:
   Der Gastgeber erstellt einen Einladungs-Code, der Gast antwortet mit einem Antwort-Code.
   Gastgeber steuert die Zombies, Gäste sehen Spiegel davon. Jeder bekommt eigene Beute (geteilte Drops).
   Zahlen wie die Zombie-Stärke pro Spieler sind Vorschläge. Für Tests: G.shared.mp */
MVZ.mod('mp',function(G){
  'use strict';
  const {HOOK,NET,P}=G,MAXG=3,MAINW=9,NEAR=35,SCALE=.6;
  const data=()=>G.data('mp',{chat:true,stun:false});
  const ST={role:null,peers:[],myId:0,hostW:-1,pend:null,log:[],trade:null,guestKill:false,players:[]};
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
  // ---------- Senden ----------
  const sendTo=(p,m)=>{if(p&&p.dc&&p.dc.readyState==='open')try{p.dc.send(JSON.stringify(m));}catch(e){}};
  const live=()=>ST.peers.filter(p=>p.dc&&p.dc.readyState==='open');
  const bcast=(m,skip)=>{for(const p of live())if(p.id!==skip)sendTo(p,m);};
  const toHost=m=>sendTo(ST.peers[0],m);
  // an Spieler-ID schicken (über Gastgeber)
  function sendRel(to,m){if(ST.role==='host'){const p=ST.peers.find(x=>x.id===to);sendTo(p,{ty:'rel',from:0,m});}else toHost({ty:'rel',to,m});}
  const myName=()=>String(G.S.name||'Spieler').slice(0,16);
  const nameOf=id=>{if(id===ST.myId)return myName();const r=ST.players.find(x=>x.id===id);return r?r.name:'Spieler '+(id+1);};
  // ---------- Gastgeber ----------
  async function hostInvite(){
    if(ST.role==='guest')return null;
    if(live().length+ST.peers.filter(p=>!p.dc||p.dc.readyState!=='open').length>=MAXG)cleanPeers();
    if(ST.peers.length>=MAXG){G.toast('Es können höchstens 4 Spieler zusammen spielen.');return null;}
    ST.role='host';ST.myId=0;
    const used=new Set(ST.peers.map(p=>p.id));let id=1;while(used.has(id))id++;
    const pc=new RTCPeerConnection(ice()),dc=pc.createDataChannel('mvz',{ordered:true});
    const p={id,pc,dc,name:'Spieler '+(id+1),w:-1,st:null,r:mkRemote(id),open:false};ST.peers.push(p);hookDc(p);
    pc.addEventListener('connectionstatechange',()=>{if(['failed','closed','disconnected'].includes(pc.connectionState))drop(p);});
    await pc.setLocalDescription(await pc.createOffer());await gathered(pc);
    p.code=await pack({t:'o',id,s:pc.localDescription.sdp});ST.pend=p;draw();return p.code;}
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
    leave(true);ST.role='guest';ST.myId=o.id;
    const pc=new RTCPeerConnection(ice()),p={id:0,pc,dc:null,name:'Gastgeber',open:false};ST.peers=[p];
    pc.addEventListener('datachannel',e=>{p.dc=e.channel;hookDc(p);});
    pc.addEventListener('connectionstatechange',()=>{if(['failed','closed'].includes(pc.connectionState))drop(p);});
    await pc.setRemoteDescription({type:'offer',sdp:o.s});await pc.setLocalDescription(await pc.createAnswer());await gathered(pc);
    ST.answer=await pack({t:'a',id:o.id,s:pc.localDescription.sdp});draw();return ST.answer;}
  function hookDc(p){const dc=p.dc;
    dc.addEventListener('open',()=>{p.open=true;
      if(ST.role==='guest')toHost({ty:'hello',name:myName(),look:G.myLook(),lv:G.S.level});
      draw();});
    dc.addEventListener('message',e=>{let m;try{m=JSON.parse(e.data);}catch(err){return;}try{onMsg(p,m);}catch(err){console.error('mp',err);}});
    dc.addEventListener('close',()=>drop(p));}
  function drop(p){if(p.gone)return;p.gone=true;try{p.pc.close();}catch(e){}
    if(ST.role==='host'){ST.peers=ST.peers.filter(x=>x!==p);if(p.open){G.toast(p.name+' hat das Spiel verlassen.');bcast({ty:'chat',from:-1,t:p.name+' hat das Spiel verlassen.'});}
      if(ST.trade&&ST.trade.with===p.id)ST.trade=null;if(!ST.peers.length)ST.role=null;}
    else if(ST.role==='guest'){G.toast('Die Verbindung zum Gastgeber ist weg. Du spielst jetzt allein weiter.');reset();}
    draw();}
  function reset(){ST.role=null;ST.peers=[];ST.pend=null;ST.answer=null;ST.trade=null;ST.players=[];ST.hostW=-1;NET.guest=false;NET.hit=null;NET.spHit=null;NET.remotes.length=0;
    for(const z of G.zombies)if(z.net)z.dead=true;byNid.clear();clearTags();}
  function leave(quiet){for(const p of ST.peers.slice()){p.gone=true;try{p.dc&&p.dc.close();}catch(e){}try{p.pc.close();}catch(e){}}reset();if(!quiet)G.toast('Du spielst jetzt wieder allein.');draw();}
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
      if(m.ty==='hello'){p.name=String(m.name||p.name).slice(0,16);p.r.name=p.name;p.r.look=m.look;p.lv=m.lv;
        sendTo(p,{ty:'welcome',id:p.id,w:G.S.world,host:myName()});G.toast(p.name+' spielt jetzt mit!');G.SND.quest&&G.SND.quest();
        bcast({ty:'chat',from:-1,t:p.name+' spielt jetzt mit!'},p.id);addLog(-1,p.name+' spielt jetzt mit!');}
      else if(m.ty==='st'){p.st=m.s;p.w=m.s.w;p.r.name=p.name;setRemote(p.r,Object.assign({},m.s,{name:p.name}));if(m.s.look)p.r.look=m.s.look;}
      else if(m.ty==='hit'){const z=byNid.get(m.id);if(!z||z.dying>0||z.dead||p.w!==G.S.world)return;
        ST.guestKill=true;z._fxG=fxOk(m.c);try{G.hurtZombie(z,Math.min(+m.d||0,1e12),hostNear(z),!!m.head,!!m.burn);}finally{ST.guestKill=false;delete z._fxG;}}
      else if(m.ty==='sph'){if(p.w!==G.S.world)return;const sp=G.spawners[m.i];if(sp&&!sp.dead)G.hitSpawner(sp,Math.min(+m.d||0,1e12));}
      else if(m.ty==='chat'){const t=clean(m.t);if(!t)return;showChat(p.id,t);bcast({ty:'chat',from:p.id,t},p.id);}
      else if(m.ty==='rel'){if(m.to===0)onRel(p.id,m.m);else{const q=ST.peers.find(x=>x.id===m.to);sendTo(q,{ty:'rel',from:p.id,m:m.m});}}
      else if(m.ty==='pz'){const f={ty:'pz',ch:String(m.ch||''),w:m.w,from:p.id,d:m.d};pzGot(f);for(const q of live())if(q!==p&&q.w===f.w)sendTo(q,f);}
      return;}
    // Gast
    if(m.ty==='welcome'){ST.myId=m.id;ST.hostW=m.w;p.name=m.host||'Gastgeber';G.toast('Verbunden! Du spielst bei '+p.name+'.');followWorld(m.w);draw();}
    else if(m.ty==='world'){ST.hostW=m.w;followWorld(m.w);}
    else if(m.ty==='zs'){if(m.w===G.S.world&&ST.hostW===m.w)applyZs(m.z);}
    else if(m.ty==='kill'){const z=byNid.get(m.id);if(!z||z.dying>0||z.dead)return;z.x=m.x;z.z=m.z;z._fxC=fxOk(m.c);
      const near=Math.hypot(P.x-z.x,P.z-z.z)<NEAR&&G.S.hp>0&&G.state==='play';G.killZombie(z,!!m.r&&near,!!m.head);}
    else if(m.ty==='hurt'){const z=byNid.get(m.id);hurtMe(z,m.d);}
    else if(m.ty==='sp'){if(m.w===G.S.world)applySp(m.s);}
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
  function pzSend(ch,d){if(!ST.role)return false;const m={ty:'pz',ch:String(ch),w:G.S.world,from:ST.myId,d};
    if(ST.role==='host'){for(const p of live())if(p.w===m.w)sendTo(p,m);}else toHost(m);return true;}
  function players(){
    const t=api&&api.testPlayers;if(t>=1)return Math.min(4,Math.floor(t));
    if(ST.role==='host')return Math.min(4,1+ST.peers.filter(p=>p.open&&p.st&&p.w===G.S.world).length);
    if(ST.role==='guest'){if(!(ST.peers[0]&&ST.peers[0].open))return 1;return Math.min(4,1+ST.players.filter(s=>s&&s.w===G.S.world).length);}
    return 1;}
  G.players=()=>{try{return players();}catch(e){return 1;}};
  let api=null;
  const hostNear=z=>Math.hypot(P.x-z.x,P.z-z.z)<NEAR&&G.S.hp>0&&G.state==='play';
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
  function applySp(s){s.forEach((q,i)=>{const sp=G.spawners[i];if(!sp)return;if(!sp.dead&&!q[1])sp.hp=q[0];
    if(sp.dead&&!q[1]){sp.dead=false;sp.solid.dead=false;sp.hp=q[0];G.refresh();}});}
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
  let snapT=0,plT=0,spT=0,stT=0,spPrev=[];
  HOOK.update.push(dt=>{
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
      snapT+=dt;if(snapT>=.1){snapT=0;const arr=[];
        for(const z of G.zombies){if(z.dying>0||z.dead||z.net)continue;if(!z.nid){z.nid=nidC++;}byNid.set(z.nid,z);
          arr.push([z.nid,z.t.k,+z.x.toFixed(2),+z.z.toFixed(2),+z.yaw.toFixed(2),Math.round(z.hp),Math.round(z.max),+(z.mul||1).toFixed(3),z.t.size&&!G.ZT[z.t.k]?z.t.size:0]);}
        for(const [id,z] of byNid)if(z.dead||!G.zombies.includes(z))byNid.delete(id);
        for(const p of live())if(p.w===S.world)sendTo(p,{ty:'zs',w:S.world,z:arr});}
      plT+=dt;if(plT>=.066){plT=0;lookT-=.066;const me=myState();if(lookT<=0){me.look=G.myLook();}
        const list=[me].concat(ST.peers.filter(p=>p.open&&p.st).map(p=>Object.assign({},p.st,{id:p.id,name:p.name,look:lookT<=0?p.r.look:undefined})));
        if(lookT<=0)lookT=2;
        for(const p of live())sendTo(p,{ty:'pl',p:list.filter(x=>x.id!==p.id)});}
      spT+=dt;if(spT>=.5){spT=0;const s=G.spawners.map(sp=>[Math.max(0,Math.round(sp.hp)),sp.dead?1:0]);
        s.forEach((q,i)=>{if(q[1]&&spPrev[i]===0)bcastW({ty:'spk',w:S.world,i});});spPrev=s.map(q=>q[1]);
        bcastW({ty:'sp',w:S.world,s});}
    }else{
      const same=ST.hostW===G.S.world&&ST.peers[0]&&ST.peers[0].open;
      NET.guest=!!same;NET.hit=same?guestHit:null;NET.spHit=same?guestSp:null;
      NET.remotes.length=0;for(const r of gRem.values())if(r.w===G.S.world)NET.remotes.push(r);
      if(same){const zs=G.zombies;for(let i=zs.length-1;i>=0;i--){const z=zs[i];if(!z.net&&!(z.dying>0))zs.splice(i,1);}
        for(const z of zs){if(!z.net||z.dying>0||z.tx===undefined)continue;const ox=z.x,oz=z.z;z.x+=(z.tx-z.x)*k;z.z+=(z.tz-z.z)*k;
          let dy=z.tyaw-z.yaw;while(dy>Math.PI)dy-=6.283;while(dy<-Math.PI)dy+=6.283;z.yaw+=dy*k;
          const mv=Math.hypot(z.x-ox,z.z-oz);if(mv>1e-4)z.walk+=mv*3;const gy=z.fixY!=null?z.fixY:G.tileAt(z.x,z.z)==='W'?-1.05:G.groundAt(z.x,z.z);z.y+=(gy-z.y)*k;}}
      stT+=dt;if(stT>=.066){stT=0;lookT-=.066;const s=myState();if(lookT<=0){s.look=G.myLook();lookT=2;}toHost({ty:'st',s});}
    }
  });
  function bcastW(m){for(const p of live())if(p.w===G.S.world)sendTo(p,m);}
  function guestHit(z,d,byPlayer,head,burn){if(!z.nid)return;let c=0;try{const tf=G.shared.todfx;c=tf?tf.causeNow(z,byPlayer,burn)||0:0;}catch(e){}toHost({ty:'hit',id:z.nid,d,head:!!head,burn:!!burn,c});}
  /* Tod-Animation (mods/todfx.js): nur bekannte Ursachen annehmen */
  const fxOk=c=>typeof c==='string'&&/^(schwert|bogen|magie|eis|blitz|feuer)$/.test(c)?c:null;
  function guestSp(sp,d){if(spApply)return false;const i=G.spawners.indexOf(sp);if(i<0)return false;toHost({ty:'sph',i,d:Math.round(d)});
    sp.flash=.15;G.floatText(sp.x,2.2,sp.z,'−'+G.fmt(d),'dmg');G.puff(sp.x,1,sp.z,[.15,.15,.17],4);return true;}
  HOOK.kill.push((z,reward,head)=>{if(ST.role!=='host'||!z.nid||z.net)return;
    bcastW({ty:'kill',id:z.nid,r:reward||ST.guestKill?1:0,head:!!head,x:+z.x.toFixed(2),z:+z.z.toFixed(2),c:z._fxC||0});});
  HOOK.remoteHit.push((z,TG)=>{if(ST.role!=='host')return;const p=ST.peers.find(x=>x.r===TG);if(!p)return;
    if(!z.nid){z.nid=nidC++;byNid.set(z.nid,z);}sendTo(p,{ty:'hurt',id:z.nid,d:z.t.dmg*(z.mul||1)});});
  HOOK.world.push(i=>{if(ST.role==='host'){byNid.clear();spPrev=[];bcast({ty:'world',w:i});}else if(ST.role==='guest'){byNid.clear();}});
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
  G.css('#mpTags{position:fixed;inset:0;pointer-events:none;z-index:4}.mpTag{position:absolute;left:0;top:0;text-align:center;font:600 13px system-ui;color:#fff;text-shadow:0 1px 3px #000;white-space:nowrap}'+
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
    if(!ST.role){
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
  api=G.shared.mp={ST,NET,players:G.players,send:pzSend,testPlayers:0,hostInvite,hostAccept,guestJoin,leave,chat,tradeStart,tradeOk,tradeCancel,tradeSend,open,close,pack,unpack,byNid,get role(){return ST.role;}};
});
