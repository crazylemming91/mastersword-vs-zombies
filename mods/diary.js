/* Schatzsucher-Tagebuch: ein Buch, das sich mit Zeichnungen von allem füllt, was man entdeckt hat.
   Kapitel: Orte (besuchte Welten), Wesen (besiegte Zombie-Arten und Bosse), Schätze (Zutaten, legendäre Teile, Rohstoffe)
   und Geschichten (vom alten Zauberer, mods/tales.js). Unentdecktes ist ein Fragezeichen.
   Öffnen: Taste J oder im Inventar unter „Album“ (Knopf oben). Die Zeichnungen werden mit Buntstift-Strichen
   aus den Farben im Spiel gemalt, nichts davon ist ein fertiges Bild. Für Tests: G.shared.diary */
MVZ.mod('diary',function(G){
  'use strict';
  const {HOOK}=G;
  const PER=6;   // Einträge pro Seite (Vorschlag)
  const data=()=>G.data('diary',{kill:{},place:{},seen:0});
  const SKIP={BR5d:1,K:1};
  const RAW={stein:['Stein','#8d9296'],eisenerz:['Eisenerz','#c48a6a'],golderz:['Golderz','#f4c430'],kristall:['Kristall','#8fe3ff'],getreide:['Getreide','#e3c45a'],wolle:['Wolle','#f1f1ea'],fleisch:['Fleisch','#c0504a']};   // keine eigenen Wesen (Spiegel-Trugbild, Skelett-Kopie)
  // ---------- Entdeckungen merken ----------
  HOOK.kill.push(z=>{if(!z||!z.t||!z.t.k||SKIP[z.t.k])return;const d=data();if(!d.kill[z.t.k]){d.kill[z.t.k]=1;news('Neues Wesen im Tagebuch: '+z.t.name);}else d.kill[z.t.k]++;});
  function visit(){const w=G.W;if(!w||!w.name)return;const d=data();if(!d.place[w.name]){d.place[w.name]={col:w.col||'',i:G.S.world};if(Object.keys(d.place).length>1)news('Neuer Ort im Tagebuch: '+w.name);}}
  HOOK.world.push(visit);HOOK.start.push(visit);
  let fresh=0;function news(t){fresh++;if(G.state==='play')G.toast(t+' (Taste J)');}
  // ---------- Kapitel ----------
  const hex=c=>Array.isArray(c)?'rgb('+c.map(v=>Math.round(v*255)).join(',')+')':c;
  function chapters(){
    const d=data(),out=[];
    // Orte: alle Welten, die keine Test-Welten sind
    const places=G.WORLDS.map((w,i)=>({w,i})).filter(o=>o.w&&o.w.name&&!/test/i.test(o.w.name)).map(o=>({id:'p'+o.i,name:o.w.name,got:!!d.place[o.w.name],kind:'place',col:o.w.col||['#5aa04a','#3f8f6a','#c9a54a','#b04a2a','#5a5a7a','#8a2a1a'][o.i%6],sub:o.w.hint?String(o.w.hint).split('.')[0]+'.':''}));
    out.push({t:'Orte',items:places});
    const ws=Object.values(G.ZT).filter(t=>t&&t.k&&!SKIP[t.k]&&t.name).map(t=>({id:'z'+t.k,name:t.name,got:!!d.kill[t.k],kind:'beast',col:G.ZCOLS[t.k]||null,size:t.size||1,boss:(t.size||1)>=1.5,sub:d.kill[t.k]?'Besiegt: '+G.fmt(d.kill[t.k])+'×':''}));
    out.push({t:'Wesen',items:ws});
    const tr=[];const cb=G.shared.cookbook;if(cb){const f=cb.data().found||{};for(const g of cb.ING)tr.push({id:g.id,name:g.name,got:!!f[g.id]||G.matCount(g.id)>0,kind:'herb',col:g.col,sub:'Zutat für das Kochbuch'});}
    const lg=G.shared.legend;if(lg&&lg.ITEMS)for(const k in lg.ITEMS){const it=lg.ITEMS[k];tr.push({id:'l'+k,name:it.name,got:!!lg.has(k),kind:'gem',col:it.col,sub:it.kind+': '+it.txt});}
    for(const m in RAW)tr.push({id:'m'+m,name:RAW[m][0],got:G.matCount(m)>0||!!d['m_'+m],kind:'ore',col:RAW[m][1],sub:'Rohstoff'});
    out.push({t:'Schätze',items:tr});
    const tl=G.shared.tales;if(tl){const h=tl.data().heard;out.push({t:'Geschichten',items:tl.TALES.map((x,i)=>({id:'t'+i,name:x[0],got:h.includes(i),kind:'tale',col:'#7d6bd1',sub:h.includes(i)?x[1]:'Der Zauberer erzählt sie dir an einem anderen Tag.'}))});}
    return out;}
  // Rohstoffe merken, sobald man sie einmal hatte
  let chkT=0,chkT2=1,gotN=0;HOOK.update.push(dt=>{chkT-=dt;if(chkT>0)return;chkT=3;const d=data();if(!(chkT2-=1)){chkT2=5;try{gotN=chapters().reduce((a,x)=>a+x.items.filter(i=>i.got).length,0);}catch(e){}}for(const m in RAW)if(!d['m_'+m]&&G.matCount(m)>0)d['m_'+m]=1;});
  // ---------- Zeichnungen (Buntstift auf Papier) ----------
  const cache={};
  function rnd(s){let x=0;for(const c of s)x=(x*31+c.charCodeAt(0))|0;return()=>{x=(x*1103515245+12345)|0;return((x>>>8)&65535)/65535;};}
  function sketch(e){
    const key=e.id+(e.got?1:0);if(cache[key])return cache[key];
    const c=document.createElement('canvas');c.width=120;c.height=90;const g=c.getContext('2d'),r=rnd(e.id);
    const line=(pts,col,w)=>{g.strokeStyle=col;g.lineWidth=w||1.6;g.lineCap='round';g.lineJoin='round';for(let k=0;k<2;k++){g.beginPath();pts.forEach((p,i)=>{const x=p[0]+(r()-.5)*1.6,y=p[1]+(r()-.5)*1.6;i?g.lineTo(x,y):g.moveTo(x,y);});g.stroke();}};
    const fill=(x,y,w,h,col)=>{g.fillStyle=col;g.globalAlpha=.75;for(let k=0;k<Math.ceil(h/2);k++){g.fillRect(x+(r()-.5)*1.5,y+k*2,w+(r()-.5)*2,1.4);}g.globalAlpha=1;line([[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]],'#3b2a1a',1.1);};
    if(!e.got){g.fillStyle='#3b2a1a';g.globalAlpha=.25;g.font='bold 54px serif';g.textAlign='center';g.fillText('?',60,66);g.globalAlpha=1;return cache[key]=c.toDataURL();}
    if(e.kind==='place'){const col=hex(e.col);g.fillStyle='#bfe1f2';g.globalAlpha=.5;g.fillRect(4,4,112,50);g.globalAlpha=1;
      const hills=[];for(let x=4;x<=116;x+=8)hills.push([x,40+Math.sin(x*.08+r()*2)*8+r()*4]);hills.push([116,86],[4,86]);g.fillStyle=col;g.globalAlpha=.7;g.beginPath();hills.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.fill();g.globalAlpha=1;line(hills.slice(0,-2),'#3b2a1a',1.4);
      for(let k=0;k<3;k++){const x=15+r()*90,y=50+r()*20;fill(x-1,y,3,7,'#6b4426');g.fillStyle='#2e7d32';g.beginPath();g.arc(x,y-3,6,0,7);g.fill();}
      g.fillStyle='#f4c430';g.beginPath();g.arc(98,16,7,0,7);g.fill();line([[4,4],[116,4],[116,86],[4,86],[4,4]],'#3b2a1a',1);}
    else if(e.kind==='beast'){const cl=e.col||{leg:[.24,.47,.19],arm:[.38,.68,.28],body:[.31,.6,.23],head:[.4,.71,.3]},s=Math.min(1.25,.8+e.size*.18),cx=60,b=86;
      const box=(x,y,w,h,k)=>fill(cx+x*s,b-(y+h)*s,w*s,h*s,hex(cl[k]));
      box(-11,0,9,24,'leg');box(2,0,9,24,'leg');box(-14,24,28,26,'body');box(-24,40,10,8,'arm');box(14,40,10,8,'arm');box(-12,50,24,22,'head');
      g.fillStyle='#1b1b1b';g.fillRect(cx-7*s,b-64*s,4*s,4*s);g.fillRect(cx+3*s,b-64*s,4*s,4*s);if(e.boss){g.fillStyle='#f4c430';g.font='bold 14px serif';g.fillText('★',6,18);}}
    else if(e.kind==='gem'){const col=hex(e.col),p=[[60,12],[88,36],[60,80],[32,36],[60,12]];g.fillStyle=col;g.globalAlpha=.75;g.beginPath();p.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.fill();g.globalAlpha=1;line(p,'#3b2a1a',1.5);line([[32,36],[88,36]],'#3b2a1a',1);line([[48,36],[60,80],[72,36]],'#3b2a1a',1);
      g.strokeStyle='#fff';g.globalAlpha=.8;g.beginPath();g.moveTo(50,26);g.lineTo(56,20);g.stroke();g.globalAlpha=1;}
    else if(e.kind==='herb'){const col=hex(e.col);line([[60,84],[60,40]],'#4a7a2a',2);for(let k=0;k<4;k++){const y=74-k*10,dx=(k%2?1:-1)*16;g.fillStyle='#6fbf4a';g.globalAlpha=.7;g.beginPath();g.ellipse(60+dx*.6,y,10,5,dx>0?-.5:.5,0,7);g.fill();g.globalAlpha=1;}
      g.fillStyle=col;g.beginPath();g.arc(60,30,13,0,7);g.fill();line([[47,30],[60,17],[73,30],[60,43],[47,30]],'#3b2a1a',1.2);}
    else if(e.kind==='ore'){const col=hex(e.col);fill(30,40,60,38,'#8d9296');for(let k=0;k<5;k++)fill(36+r()*44,46+r()*24,8,6,col);}
    else{fill(30,18,60,64,'#a9783f');fill(36,24,48,52,'#f3e7c8');for(let k=0;k<6;k++)line([[42,32+k*7],[78,32+k*7]],'#7d6bd1',1);}
    return cache[key]=c.toDataURL();}
  // ---------- Buch ----------
  G.css('#diary{position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.55);z-index:40}#diary[hidden]{display:none}'+
    '#diary .bk{width:min(940px,96vw);max-height:92vh;display:flex;flex-direction:column;background:#6b4426;border:4px solid #3b2a1a;border-radius:10px;padding:10px;box-shadow:0 10px 40px #000}'+
    '#diary .tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;align-items:center}#diary .tabs button{font:inherit;font-size:14px;padding:5px 10px;background:#a9783f;border:2px solid #3b2a1a;color:#fff;cursor:pointer;border-radius:5px}#diary .tabs button.on{background:#f3e7c8;color:#3b2a1a}'+
    '#diary .tabs .x{margin-left:auto}#diary .pg{display:grid;grid-template-columns:1fr 1fr;gap:8px;flex:1;min-height:0;overflow:auto}'+
    '#diary .page{background:#f3e7c8;background-image:repeating-linear-gradient(#f3e7c8 0 23px,#e5d6b0 23px 24px);border-radius:4px;padding:10px;color:#3b2a1a;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-content:start}'+
    '#diary .en{text-align:center;font-size:12px;line-height:1.2}#diary .en img{width:100%;max-width:120px;aspect-ratio:4/3;display:block;margin:0 auto 3px;background:#fbf4e2;border:1px solid #c9b88f;transform:rotate(var(--r))}#diary .en b{display:block;font-size:13px}#diary .en.no{opacity:.55}#diary .en small{display:block;opacity:.8;font-size:11px}'+
    '#diary .ft{display:flex;justify-content:space-between;align-items:center;color:#f3e7c8;margin-top:8px;font-size:14px}#diary .ft button{font:inherit;padding:4px 12px;background:#a9783f;border:2px solid #3b2a1a;color:#fff;border-radius:5px;cursor:pointer}'+
    '@media (max-width:700px){#diary .pg{grid-template-columns:1fr}#diary .page{grid-template-columns:repeat(3,1fr)}#diary .en small{display:none}}');
  const box=document.createElement('div');box.id='diary';box.hidden=true;document.body.appendChild(box);
  let chap=0,page=0;
  function draw(){
    const cs=chapters(),c=cs[Math.min(chap,cs.length-1)],n=c.items.length,pages=Math.max(1,Math.ceil(n/(PER*2)));page=Math.min(page,pages-1);
    const got=cs.reduce((a,x)=>a+x.items.filter(i=>i.got).length,0),all=cs.reduce((a,x)=>a+x.items.length,0);
    const part=k=>c.items.slice(page*PER*2+k*PER,page*PER*2+(k+1)*PER).map((e,i)=>'<div class="en'+(e.got?'':' no')+'"><img alt="" style="--r:'+((i*37%7)-3)+'deg" src="'+sketch(e)+'"><b>'+(e.got?G.esc(e.name):'???')+'</b>'+(e.got&&e.sub?'<small>'+G.esc(e.sub)+'</small>':'')+'</div>').join('');
    box.innerHTML='<div class="bk"><div class="tabs">'+cs.map((x,i)=>'<button data-c="'+i+'" class="'+(i===chap?'on':'')+'">'+G.esc(x.t)+' '+x.items.filter(e=>e.got).length+'/'+x.items.length+'</button>').join('')+'<button class="x" data-x="1">Zu (Esc)</button></div>'+
      '<div class="pg"><div class="page">'+part(0)+'</div><div class="page">'+part(1)+'</div></div>'+
      '<div class="ft"><button data-p="-1"'+(page?'':' disabled')+'>◀ Zurück</button><span>Schatzsucher-Tagebuch · '+got+' von '+all+' entdeckt · Seite '+(page+1)+' von '+pages+'</span><button data-p="1"'+(page<pages-1?'':' disabled')+'>Weiter ▶</button></div></div>';}
  box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b){if(e.target===box)close();return;}
    if(b.dataset.x)close();else if(b.dataset.c!==undefined){chap=+b.dataset.c;page=0;draw();}else if(b.dataset.p){page+= +b.dataset.p;draw();}});
  function open(){if(G.state!=='play'&&G.state!=='inv')return false;fresh=0;draw();box.hidden=false;if(G.state==='play')G.setState('modal');try{G.shared.album&&G.shared.album.give('diary');}catch(e){}return true;}
  function close(){box.hidden=true;if(G.state==='modal')G.setState('play');}
  addEventListener('keydown',e=>{if(!box.hidden){if(e.code==='Escape'||e.code==='KeyJ'){close();e.preventDefault();}else if(e.code==='ArrowRight'||e.code==='ArrowLeft'){page+=e.code==='ArrowRight'?1:-1;page=Math.max(0,page);draw();}return;}
    if(e.code==='KeyJ'&&G.state==='play'&&!e.repeat){open();e.preventDefault();}});
  if(G.tabExt)G.tabExt('album',()=>G.grp('Schatzsucher-Tagebuch')+G.row(true,G.swt('#a9783f'),'Dein Tagebuch','Alles, was du entdeckst, wird hier gezeichnet. Taste J öffnet es auch.',G.act('Öffnen','diary:open')));
  HOOK.shopAct.push((k)=>{if(k!=='diary')return false;if(G.state!=='play')G.setState('play');open();return true;});
  if(G.shared.album)G.shared.album.def('diary','Tagebuch geöffnet','#a9783f',false,'Besonderes');
  if(G.achDef)G.achDef('dy_50','Schatzsucher','Entdecke 50 Dinge im Tagebuch',()=>gotN>=50,3);
  G.shared.diary={open,close,chapters,data,sketch,get open_(){return!box.hidden;}};
});
