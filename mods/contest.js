/* Lager-Wettbewerb: Wer hat das schönste Lager? Punkte gibt es für Deko, Türme und Bewohner.
   Jede Woche tritt dein Lager gegen drei Nachbarlager an. Wer vorne liegt, holt sich einmal pro Woche eine Belohnung.
   Deko kauft man im Inventar unter „Abenteuer“ > „Lager“. Sie wird von selbst an freie Plätze im Lager gestellt.
   Namen, Punkte, Preise und Gegner sind Vorschläge. Für Tests: G.shared.contest */
MVZ.mod('contest',function(G){
  'use strict';
  const {HOOK,M,P}=G;
  const DECO=[   // id, Name, Punkte, Grundpreis, höchstens so viele
    {id:'blume',name:'Blumenkübel',pts:5,price:1500,max:4,col:'#e0457a'},
    {id:'stroh',name:'Strohballen',pts:4,price:1200,max:3,col:'#e3c45a'},
    {id:'laterne',name:'Laterne',pts:6,price:3000,max:4,col:'#ffd36b'},
    {id:'bank',name:'Holzbank',pts:8,price:5000,max:2,col:'#8a5a2c'},
    {id:'kuerbis',name:'Kürbisreihe',pts:6,price:4000,max:2,col:'#ef6c00'},
    {id:'wimpel',name:'Wimpelkette',pts:10,price:15000,max:2,col:'#3f8fe0'},
    {id:'brunnen',name:'Brunnen',pts:20,price:40000,max:1,col:'#7fc8ff'},
    {id:'statue',name:'Goldene Heldenstatue',pts:25,price:120000,max:1,col:'#f4c430'}];
  const RIVALS=[['Lager Moosbach',60],['Lager Kieselgrund',110],['Lager Sonnenhang',170]];   // Startpunkte, wachsen jede Woche
  const RIVAL_GROW=.12,RIVAL_MAX=3.2;   // +12 % pro gespielter Woche, höchstens das 3,2-fache
  const data=()=>G.data('contest',{own:{},weeks:0,wk:'',claimed:'',best:0,place:{}});
  /* Selbst hingestellte Deko (mods/lagerbau.js): place['blume#0']={x,z,r} (r: Vierteldrehungen) oder {off:1} (liegt in der Kiste).
     Ohne Eintrag stellt sich ein Teil von selbst hin. Gilt für die Lager aller Hauptwelten (Vorschlag). */
  const pl=()=>{const d=data();if(!d.place||typeof d.place!=='object'||Array.isArray(d.place))d.place={};return d.place;};
  const HALF={blume:[.35,.35],stroh:[.45,.35],laterne:[.22,.22],bank:[.7,.25],kuerbis:[.55,.2],wimpel:[.8,.12],brunnen:[1,1],statue:[.9,.9]};
  const halfOf=(k,r)=>{const h=HALF[k]||[.45,.45];return (r|0)%2?[h[1],h[0]]:h;};
  const pad=n=>String(n).padStart(2,'0');
  let nowFn=()=>new Date();
  function weekKey(){const d=nowFn();d.setHours(0,0,0,0);d.setDate(d.getDate()+3-(d.getDay()+6)%7);const w1=new Date(d.getFullYear(),0,4);return d.getFullYear()+'-W'+pad(1+Math.round(((d-w1)/864e5-3+(w1.getDay()+6)%7)/7));}
  const lvMul=()=>1+Math.max(0,G.S.level)/50;
  const priceOf=it=>Math.round(it.price*lvMul());
  const sd=n=>{try{return G.data(n);}catch(e){return{};}};
  // ---------- Punkte ----------
  function score(){
    const parts={deko:0,tuerme:0,bewohner:0},det=[];
    const d=data();for(const it of DECO){const n=d.own[it.id]|0;if(n){parts.deko+=n*it.pts;det.push([it.name+(n>1?' ×'+n:''),'deko',n*it.pts]);}}
    const bn=G.shared.banner;if(bn&&bn.data().painted){parts.deko+=10;det.push(['Eigene Fahne','deko',10]);}
    if(G.S.fence>0){const p=Math.min(15,G.S.fence*3);parts.deko+=p;det.push(['Schöner Zaun','deko',p]);}
    const h=G.shared.house;if(h){const r=h.ripe();if(r){parts.deko+=r;det.push(['Reifes Getreide','deko',r]);}}
    const cp=G.shared.camp;if(cp){const tw=cp.towers.reduce((a,b)=>a+(b|0),0);if(tw){parts.tuerme+=tw*6;det.push(['Pfeiltürme (Stufen: '+tw+')','tuerme',tw*6]);}const f=cp.fence|0;if(f){parts.tuerme+=f*8;det.push(['Starker Zaun','tuerme',f*8]);}}
    if(G.shared.tower&&G.S.level>=150){parts.tuerme+=10;det.push(['Turm der Prüfungen','tuerme',10]);}
    const st=G.shared.story;if(st){const n=st.villagers.filter(v=>v.freed).length;if(n){parts.bewohner+=n*12;det.push(['Befreite Dorfbewohner: '+n,'bewohner',n*12]);}}
    const ev=sd('events');if(ev&&ev.saved){const p=Math.min(5,ev.saved)*4;parts.bewohner+=p;det.push(['Wanderer im Lager','bewohner',p]);}
    const zo=sd('zoo');if(zo&&zo.minis&&zo.minis.length){const p=Math.min(8,zo.minis.length)*3;parts.bewohner+=p;det.push(['Mini-Zombies im Zoo','bewohner',p]);}
    const total=parts.deko+parts.tuerme+parts.bewohner;return{total,parts,det};}
  function rivals(){const d=data(),m=Math.min(RIVAL_MAX,1+RIVAL_GROW*d.weeks);return RIVALS.map(r=>({name:r[0],pts:Math.round(r[1]*m)}));}
  function table(){const me={name:'Dein Lager',pts:score().total,me:true};return rivals().concat([me]).sort((a,b)=>b.pts-a.pts||(a.me?-1:1));}
  const place=()=>table().findIndex(r=>r.me)+1;
  function tick(){const d=data(),wk=weekKey();if(d.wk!==wk){if(d.wk)d.weeks++;d.wk=wk;}}
  function reward(pl){const lv=G.S.level,b=Math.round(150*Math.pow(lv,1.3))+500;return pl===1?b*3:pl===2?b*2:pl===3?b:0;}
  function claim(){tick();const d=data();if(d.claimed===d.wk){G.toast('Die Belohnung für diese Woche hast du schon.');return 0;}
    const pl=place(),c=reward(pl);if(!c){G.toast('Platz '+pl+': Für eine Belohnung musst du unter die ersten drei.');return 0;}
    d.claimed=d.wk;G.addCoins(c);G.toast('Platz '+pl+' im Lager-Wettbewerb! +'+G.fmt(c)+' Münzen');G.SND.quest&&G.SND.quest();
    const sc=score().total;if(sc>d.best)d.best=sc;
    try{if(G.shared.records)G.shared.records.add('lager',sc);}catch(e){}
    try{if(pl===1&&G.shared.album)G.shared.album.give('contest1');}catch(e){}
    return c;}
  function buy(id){const it=DECO.find(q=>q.id===id),d=data();if(!it)return false;const n=d.own[id]|0;if(n>=it.max){G.toast('Mehr davon passt nicht ins Lager.');return false;}
    const p=priceOf(it);if(G.S.coins<p){G.toast('Dir fehlen '+G.fmt(Math.ceil(p-G.S.coins))+' Münzen.');return false;}
    G.S.coins-=p;d.own[id]=n+1;G.SND.buy&&G.SND.buy();G.toast(it.name+' steht jetzt im Lager. +'+it.pts+' Punkte');relayout();return true;}
  function relayout(){for(const s of G.solids)if(s.ctDeco)s.dead=true;place_();for(const s of spots)G.solids.push(solidOf(s));}
  function solidOf(s){const h=halfOf(s.k,s.r);return{x0:s.x-h[0],z0:s.z-h[1],x1:s.x+h[0],z1:s.z+h[1],top:s.k==='statue'?3:1.2,deco:true,ctDeco:true};}
  // ---------- Plätze im Lager ----------
  let spots=[];
  function reserved(){const r=[[G.LAGER_SPAWN.x,G.LAGER_SPAWN.z,3]];const b=G.shared.banner&&G.shared.banner.spot;if(b)r.push([b.x,b.z,2]);const z=G.shared.zoo&&G.shared.zoo.pen;if(z)r.push([z.x,z.z,4.2]);
    const st=G.shared.story;if(st)for(const v of st.villagers)r.push([v.home.x,v.home.z,1.8]);const se=G.shared.seasons;if(se)for(const s of se.spots)r.push([s.x,s.z,2]);
    r.push([22,56.4,3],[20,76.75,3],[16,60.6,1.5],[G.LX||28,70,3],[6.55,75.1,1.9]);/* 11.12.: Platz der geretteten Wanderer an der Münz-Kiste (früher Goldmine) */try{const lp=G.shared.lagerportal&&G.shared.lagerportal.spot;if(lp)r.push([lp.x,lp.z,2.6]);}catch(e){}return r;}
  /* Platz-Prüfung für ein Teil (auch für das Bau-Menü). Gibt '' zurück oder den Grund, warum es nicht geht */
  function why(k,x,z,r,res,skipKey){
    const big=k==='brunnen'||k==='statue',h=halfOf(k,r),m=Math.max(h[0],h[1])+.15,LX=G.LX||28;
    if(!G.inLager(x,z)||x-h[0]<.6||x+h[0]>LX-.6||z-h[1]<52.6||z+h[1]>79.4)return'Nur im Lager.';
    if(G.onPath&&G.onPath(x,z,Math.min(h[0],h[1])*.5))return'Nicht auf den Weg.';
    if(x+h[0]>1.5&&x-h[0]<13.5&&z+h[1]>54&&z-h[1]<64.2)return'Zu nah am Haus.';
    const F=G.shared.house&&G.shared.house.field;if(F&&x+h[0]>F.x0&&x-h[0]<F.x1&&z+h[1]>F.z0&&z-h[1]<F.z1)return'Nicht aufs Feld.';
    for(const q of res||reserved())if(Math.hypot(q[0]-x,q[1]-z)<q[2]*.75+m*.6)return'Hier muss frei bleiben.';
    for(const q of spots){if(!q.man||q.key===skipKey)continue;const o=halfOf(q.k,q.r);if(Math.abs(q.x-x)<o[0]+h[0]+.15&&Math.abs(q.z-z)<o[1]+h[1]+.15)return'Da steht schon etwas.';}
    for(const s of G.solids){if(s.dead||s.top<.3||s.deco||s.zOnly)continue;if(x+h[0]+.1>s.x0&&x-h[0]-.1<s.x1&&z+h[1]+.1>s.z0&&z-h[1]-.1<s.z1)return'Da ist etwas im Weg.';}
    if(big&&G.tileAt(x,z)==='W')return'Nicht ins Wasser.';
    return'';}
  function place_(){spots=[];if(!G.inLager(G.LAGER_SPAWN.x,G.LAGER_SPAWN.z))return;const d=data(),P_=pl(),want=[];
    const res=reserved();
    /* selbst hingestellte Teile zuerst (passt eins in dieser Welt nicht, bleibt es hier weg) */
    for(const it of DECO)for(let k=0;k<(d.own[it.id]|0);k++){const key=it.id+'#'+k,q=P_[key];
      if(q&&q.off)continue;
      if(q&&isFinite(q.x)&&isFinite(q.z)){if(!why(it.id,q.x,q.z,q.r|0,res,key))spots.push({x:q.x,z:q.z,k:it.id,r:q.r&3,key,man:true});continue;}
      want.push([it,key]);}
    if(!want.length)return;
    const ok=(x,z,m)=>{if(!G.inLager(x-1.2,z-1.2)||!G.inLager(x+1.2,z+1.2))return false;if(x>1.5-m&&x<13.5+m&&z>54-m&&z<64.2+m)return false;const F=G.shared.house&&G.shared.house.field;if(F&&x>F.x0-m&&x<F.x1+m&&z>F.z0-m&&z<F.z1+m)return false;
      if(G.onPath&&G.onPath(x,z,m*.7))return false;
      if(res.some(q=>Math.hypot(q[0]-x,q[1]-z)<q[2]+m))return false;if(spots.some(q=>Math.hypot(q.x-x,q.z-z)<1.9+(q.man&&(q.k==='brunnen'||q.k==='statue')?.8:0)))return false;
      for(const s of G.solids){if(s.dead||s.top<.3||s.deco)continue;if(x+m>s.x0&&x-m<s.x1&&z+m>s.z0&&z-m<s.z1)return false;}return true;};
    // große Sachen zuerst, dann am Rand entlang
    want.sort((a,b)=>b[0].pts-a[0].pts);
    const XE=(G.LX||28)-1;
    // jedes Teil an den freien Platz, der am weitesten von den anderen Sachen weg ist (so verteilt es sich schön)
    for(const[it,key]of want){const big=it.id==='brunnen'||it.id==='statue',m=big?1.3:.7,e=big?2.2:1.2;let best=null,bd=-1;
      for(let z=55;z<80;z+=.5)for(let x=1;x<XE;x+=.5){if(x-e<.8||x+e>XE+.2||z-e<52.6||z+e>79.2||!G.inLager(x-e,z-e)||!G.inLager(x+e,z+e)||!ok(x,z,m))continue;
        let d=9;for(const q of spots)d=Math.min(d,Math.hypot(q.x-x,q.z-z));for(const q of res)d=Math.min(d,Math.hypot(q[0]-x,q[1]-z)-q[2]+2.5);
        if(d>bd+.01){bd=d;best={x,z,k:it.id,r:0,key};}}
      if(best)spots.push(best);}}
  HOOK.solids.push((add,w)=>{place_();for(const s of spots){const o=solidOf(s);add(o.x0,o.z0,o.x1,o.z1,o.top,{deco:true,ctDeco:true});}});
  HOOK.render.push(dyn=>{if(!spots.length||Math.abs(P.x-14)>70)return;const t=G.time;
    for(const s of spots){const b=s.r?M.mul(M.tr(s.x,0,s.z),M.ry(s.r*Math.PI/2)):M.tr(s.x,0,s.z),B=(x0,y0,z0,x1,y1,z1,c)=>dyn.box(b,x0,y0,z0,x1,y1,z1,c);
      if(s.k==='blume'){B(-.35,0,-.35,.35,.45,.35,[.55,.32,.2]);for(let k=0;k<5;k++){const a=k*1.26;B(Math.cos(a)*.18-.07,.45,Math.sin(a)*.18-.07,Math.cos(a)*.18+.07,.62,Math.sin(a)*.18+.07,[[.9,.27,.48],[1,.85,.2],[.6,.4,.95]][k%3]);}B(-.3,.45,-.3,.3,.5,.3,[.2,.55,.2]);}
      else if(s.k==='stroh'){B(-.45,0,-.35,.45,.6,.35,[.89,.77,.35]);B(-.46,.12,-.36,.46,.17,.36,[.6,.45,.15]);B(-.46,.42,-.36,.46,.47,.36,[.6,.45,.15]);}
      else if(s.k==='laterne'){B(-.06,0,-.06,.06,1.7,.06,[.2,.2,.22]);const on=G.S.night||Math.sin(t*.5)>-2;B(-.18,1.7,-.18,.18,2.05,.18,on?[1.7,1.4,.6]:[.8,.7,.3]);B(-.22,2.05,-.22,.22,2.12,.22,[.2,.2,.22]);}
      else if(s.k==='bank'){B(-.7,.35,-.22,.7,.45,.22,[.6,.4,.2]);B(-.7,.45,.18,.7,.9,.24,[.6,.4,.2]);B(-.65,0,-.2,-.55,.35,.2,[.3,.3,.32]);B(.55,0,-.2,.65,.35,.2,[.3,.3,.32]);}
      else if(s.k==='kuerbis'){for(let k=-1;k<=1;k++){B(k*.4-.17,0,-.17,k*.4+.17,.3,.17,[.95,.5,.08]);B(k*.4-.03,.3,-.03,k*.4+.03,.4,.03,[.3,.55,.15]);}}
      else if(s.k==='wimpel'){B(-.8,0,-.05,-.7,2.2,.05,[.45,.3,.15]);B(.7,0,-.05,.8,2.2,.05,[.45,.3,.15]);for(let k=0;k<6;k++){const y=2.05-Math.sin((k+.5)/6*Math.PI)*.25+Math.sin(t*2+k)*.03;B(-.65+k*.24,y-.25,-.02,-.49+k*.24,y,.02,[[.9,.2,.2],[1,.85,.2],[.25,.55,.95]][k%3]);}}
      else if(s.k==='brunnen'){B(-1,0,-1,1,.5,1,[.6,.62,.65]);B(-.85,.5,-.85,.85,.52,.85,[.35,.6,.95]);B(-.12,.5,-.12,.12,1.4,.12,[.6,.62,.65]);const h=1.45+Math.sin(t*6)*.05;B(-.25,1.4,-.25,.25,h,.25,[.55,.8,1.2]);}
      else if(s.k==='statue'){B(-.9,0,-.9,.9,.6,.9,[.85,.68,.2]);const g=[1,.82,.3];B(-.3,.6,-.15,-.05,1.5,.15,g);B(.05,.6,-.15,.3,1.5,.15,g);B(-.35,1.5,-.2,.35,2.3,.2,g);B(-.6,1.75,-.12,-.35,2.25,.12,g);B(.35,1.75,-.12,.6,2.25,.12,g);B(-.25,2.3,-.25,.25,2.8,.25,g);B(.6,1.9,-.04,.68,3,.04,[.9,.9,.95]);}}});
  // ---------- Anzeige im Inventar ----------
  function render(){tick();const d=data(),sc=score(),tb=table(),pl=tb.findIndex(r=>r.me)+1,c=reward(pl),can=d.claimed!==d.wk&&c>0;
    let h=G.grp('Lager-Wettbewerb · diese Woche Platz '+pl+' von 4');
    tb.forEach((r,i)=>{h+=G.row(!!r.me,G.swt(['#f4c430','#c0c6cc','#c98a3a','#56615a'][i]),(i+1)+'. '+G.esc(r.name),G.fmt(r.pts)+' Punkte','');});
    h+=G.row(can,G.swt('#f4c430'),'Wochen-Belohnung',d.claimed===d.wk?'Diese Woche schon abgeholt. Nächste Woche gibt es eine neue.':c?'Platz '+pl+': +'+G.fmt(c)+' Münzen':'Komm unter die ersten drei.',G.act('Abholen','contest:claim',!can));
    h+=G.grp('Deine Punkte: Deko '+sc.parts.deko+' · Türme '+sc.parts.tuerme+' · Bewohner '+sc.parts.bewohner);
    if(!sc.det.length)h+=G.row(false,'','Noch keine Punkte.','Kauf Deko, bau Pfeiltürme (Shop „Lager“) und befreie Dorfbewohner.','');
    for(const x of sc.det)h+=G.row(true,G.swt(x[1]==='deko'?'#e0457a':x[1]==='tuerme'?'#8d9296':'#3f8fe0'),G.esc(x[0]),'+'+x[2]+' Punkte','');
    h+=G.grp('Deko kaufen · sie stellt sich von selbst ins Lager');
    for(const it of DECO){const n=d.own[it.id]|0,p=priceOf(it),full=n>=it.max;h+=G.row(n>0,G.swt(it.col),G.esc(it.name)+' ('+n+'/'+it.max+')','+'+it.pts+' Punkte',(full?'':'<span class="pr">'+G.fmt(p)+'</span>')+G.act(full?'Voll':'Kaufen','contest:buy:'+it.id,full||G.S.coins<p));}
    return h;}
  G.invTab({id:'lager',label:'Lager',render});
  HOOK.shopAct.push((k,a)=>{if(k!=='contest')return false;if(a[1]==='claim')claim();else if(a[1]==='buy')buy(a[2]);return true;});
  HOOK.start.push(tick);
  if(G.shared.records&&G.shared.records.CAT)G.shared.records.CAT.lager={name:'Schönstes Lager',low:false};
  if(G.shared.album)G.shared.album.def('contest1','Schönstes Lager','#f4c430',true,'Besonderes');
  if(G.achDef)G.achDef('ct_100','Lager-Architekt','Erreiche 100 Punkte im Lager-Wettbewerb',()=>data().best>=100,2);
  G.shared.contest={DECO,RIVALS,data,score,rivals,table,place,claim,buy,reward,weekKey,get spots(){return spots;},setNow(f){nowFn=f;},relayout,why,halfOf,pl,reserved};
});
