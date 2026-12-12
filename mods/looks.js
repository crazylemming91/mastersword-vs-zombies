/* Aussehen: Figuren-Editor für den eigenen Helden. Junge oder Mädchen, Haut, Augen, Haare, Kleidung, Kopfbedeckung und Extras.
   Grundsachen sind gratis, besondere Farben, Hüte und Extras kosten Münzen, ein paar gibt es nur als Belohnung.
   Öffnen: Inventar > Ausrüstung > Aussehen, Kleiderschrank im Haus, oder im Startmenü „Figur gestalten“.
   Alle Preise sind Vorschläge. Für Tests und Multiplayer: G.shared.looks */
MVZ.mod('looks',function(G){
  'use strict';
  const {HOOK,P,M,CAMK,MOD}=G;
  const HEX=/^#[0-9a-f]{6}$/;
  /* ---------- Auswahl ---------- [Farbe, Name, Grundpreis, Belohnung] */
  const SKINC=[['#fbe3cf','Sehr hell'],['#f7d2b0','Hell'],['#f0c08a','Pfirsich'],['#e0a877','Sonnig'],['#c68a5a','Karamell'],['#a8693f','Zimt'],['#8a5430','Kakao'],['#5e3a22','Dunkel']];
  const HAIRC=[['#2a2018','Schwarz'],['#6b4226','Braun'],['#9a5a34','Nussbraun'],['#e8c86a','Blond'],['#c0502a','Rot'],['#3fa64a','Grün'],['#b9762a','Kupfer'],['#d98a2b','Honig'],
    ['#eeeeee','Weiß',300],['#3f7fe0','Blau',500],['#ff7ab8','Pink',500],['#8a4fd0','Lila',500],['#3fd0c8','Türkis',800],['#f4c430','Gold',2000]];
  const EYEC=[['#141414','Schwarz'],['#4a2c14','Braun'],['#2f6fd0','Blau'],['#2f9d46','Grün'],['#7a8a96','Grau'],['#9a4fd0','Lila',200],['#d03030','Rot',400],['#f4c430','Gold',0,'goldeyes']];
  const COLS=[['#f4f4f0','Weiß'],['#8d9296','Grau'],['#2a2a2a','Schwarz'],['#5aa7e8','Hellblau'],['#3d4a7a','Jeansblau'],['#3fa64a','Grün'],['#e0453c','Rot'],['#e8588a','Rosa'],
    ['#f4c430','Gelb'],['#8a5a34','Braun'],['#f0c08a','Beige'],['#d98a2b','Orange'],['#f08a80','Lachs'],['#f2796b','Koralle'],
    ['#8a4fd0','Lila',300],['#3fd0c8','Türkis',300],['#ff7ab8','Pink',300],['#1f8a5a','Smaragd',600],['#20306a','Nachtblau',600],['#8a1f2a','Weinrot',600],
    ['#7fe3ff','Eisblau',1500],['#ff5a1f','Lava',1500],['#c0c8d0','Silber',2500],['#ffd24a','Gold',4000]];
  const HS=['Kurz','Lang','Zopf','Locken','Stacheln','Dutt'];
  const HATS=[[0,'Keine'],[1,'Kappe'],[4,'Stirnband'],[2,'Hut',400],[3,'Goldene Krone',0,'crown']];
  const EXTRAS=[{id:'brille',name:'Brille'},{id:'guertel',name:'Gürtel'},{id:'schal',name:'Schal',p:250},{id:'rucksack',name:'Rucksack',p:400},
    {id:'ohren',name:'Katzenohren',p:500},{id:'umhang',name:'Umhang',p:1000},{id:'fluegel',name:'Kleine Flügel',req:'wings'}];
  const XID=()=>EXTRAS.map(e=>e.id);   // als Funktion, damit Mods (z. B. xmas.js) Extras nachtragen können
  const REQ={
    crown:{txt:'Belohnung: Befreie die Prinzessin',ok:()=>!!(G.shared.castle&&G.shared.castle.won)},
    wings:{txt:'Belohnung: Sammle 25 Sticker',ok:()=>{const a=G.shared.album;return a?Object.keys(a.data().got||{}).length>=25:G.S.level>=100;}},
    goldeyes:{txt:'Belohnung: Besiege einen Zombieboss',ok:()=>(G.S.zbKills|0)>=1}};
  const TEMPL=[
    {name:'Abenteurer',l:{g:'m',skin:'#f0c08a',hair:'#6b4226',hs:0,eyes:'#4a2c14',shirt:'#3fa64a',pants:'#8a5a34',shoes:'#2a2a2a',dress:false,hat:0,hatc:'#e0453c',x:['guertel'],xc:'#e0453c'}},
    {name:'Waldläuferin',l:{g:'f',skin:'#e0a877',hair:'#c0502a',hs:2,eyes:'#2f9d46',shirt:'#3fa64a',pants:'#3d4a7a',shoes:'#8a5a34',dress:false,hat:4,hatc:'#f4c430',x:['guertel'],xc:'#f4c430'}},
    {name:'Sportler',l:{g:'m',skin:'#a8693f',hair:'#2a2018',hs:4,eyes:'#141414',shirt:'#e0453c',pants:'#f4f4f0',shoes:'#f4f4f0',dress:false,hat:1,hatc:'#5aa7e8',x:[],xc:'#5aa7e8'}},
    {name:'Sternchen',l:{g:'f',skin:'#fbe3cf',hair:'#e8c86a',hs:1,eyes:'#2f6fd0',shirt:'#e8588a',pants:'#f4f4f0',shoes:'#e8588a',dress:true,hat:0,hatc:'#e8588a',x:[],xc:'#e8588a'}},
    {name:'Lockenkopf',l:{g:'m',skin:'#8a5430',hair:'#2a2018',hs:3,eyes:'#4a2c14',shirt:'#f4c430',pants:'#3d4a7a',shoes:'#e0453c',dress:false,hat:0,hatc:'#e0453c',x:['brille'],xc:'#e0453c'}},
    {name:'Erfinderin',l:{g:'f',skin:'#c68a5a',hair:'#2a2018',hs:5,eyes:'#4a2c14',shirt:'#5aa7e8',pants:'#8d9296',shoes:'#2a2a2a',dress:false,hat:0,hatc:'#f4c430',x:['brille','guertel'],xc:'#f4c430'}}];
  const DEF=Object.assign({hand:'#f0c08a'},TEMPL[0].l);DEF.hand=DEF.skin;
  /* alte Skins: ihre Farben bleiben erlaubt und gratis */
  const LEGACY={};for(const sk of (G.SKINS||[]))for(const k in sk)if(typeof sk[k]==='string')LEGACY[sk[k].toLowerCase()]=1;LEGACY['#fbf3e6']=1;

  const data=()=>G.data('looks',{look:null,own:{},skinAt:-1,edits:0});
  const lvMul=()=>1+Math.max(0,G.S.level|0)/50;
  const cost=b=>b>0?(G.cp?G.cp(Math.round(b*lvMul()/10)*10):Math.round(b*lvMul()/10)*10):0;

  /* ---------- Teile, Besitz, Prüfen ---------- */
  function item(key){const i=key.indexOf(':'),k=key.slice(0,i),v=key.slice(i+1);let e;
    if(k==='hair'){e=HAIRC.find(c=>c[0]===v);return e?{name:'Haarfarbe '+e[1],p:e[2]|0,req:e[3]}:LEGACY[v]?{name:'',p:0}:null;}
    if(k==='eyes'){e=EYEC.find(c=>c[0]===v);return e?{name:'Augen '+e[1],p:e[2]|0,req:e[3]}:LEGACY[v]?{name:'',p:0}:null;}
    if(k==='col'){e=COLS.find(c=>c[0]===v);return e?{name:'Farbe '+e[1],p:e[2]|0,req:e[3]}:LEGACY[v]?{name:'',p:0}:null;}
    if(k==='skin'){return SKINC.some(c=>c[0]===v)||LEGACY[v]?{name:'',p:0}:null;}
    if(k==='hat'){e=HATS.find(h=>h[0]===+v);return e?{name:e[1],p:e[2]|0,req:e[3]}:null;}
    if(k==='x'){e=EXTRAS.find(x=>x.id===v);return e?{name:e.name,p:e.p|0,req:e.req}:null;}
    return null;}
  function has(key){const it=item(key);if(!it)return false;if(it.req)return REQ[it.req].ok()||!!data().own[key];return !it.p||!!data().own[key];}
  // welche Teile ein Aussehen braucht
  function keysOf(l){const k=['skin:'+l.skin,'hair:'+l.hair,'eyes:'+l.eyes,'col:'+l.shirt,'col:'+l.pants,'col:'+l.shoes,'hat:'+l.hat];
    if(l.hat===1||l.hat===2||l.hat===4||l.hs===2)k.push('col:'+l.hatc);
    for(const x of l.x){k.push('x:'+x);}if(l.x.some(x=>x==='umhang'||x==='schal'))k.push('col:'+l.xc);
    return k.filter((q,i)=>k.indexOf(q)===i);}
  const lockedOf=l=>keysOf(l).filter(k=>!has(k));
  const col=(v,d)=>typeof v==='string'&&HEX.test(v.toLowerCase())?v.toLowerCase():d;
  // macht aus irgendeinem Objekt ein gültiges, kleines Aussehen (ohne Besitz zu prüfen, auch für Mitspieler)
  function clean(l,base){base=base||DEF;l=l&&typeof l==='object'?l:{};
    const o={g:l.g==='f'||l.g==='m'?l.g:base.g,skin:col(l.skin,base.skin)};
    o.hand=col(l.hand,l.skin&&col(l.skin,'')?o.skin:(base.hand||o.skin));
    o.hair=col(l.hair,base.hair);const hs=Number(l.hs);o.hs=Number.isInteger(hs)&&hs>=0&&hs<=5?hs:base.hs|0;
    o.eyes=col(l.eyes,base.eyes||'#141414');o.shirt=col(l.shirt,base.shirt);o.pants=col(l.pants,base.pants);o.shoes=col(l.shoes,base.shoes);
    o.dress=typeof l.dress==='boolean'?l.dress:!!base.dress;const ht=Number(l.hat);o.hat=Number.isInteger(ht)&&HATS.some(h=>h[0]===ht)?ht:base.hat|0;
    o.hatc=col(l.hatc,base.hatc||'#e0453c');o.xc=col(l.xc,base.xc||'#e0453c');
    const xs=Array.isArray(l.x)?l.x:Array.isArray(base.x)?base.x:[];o.x=XID().filter(id=>xs.includes(id));
    return o;}
  const copy=l=>JSON.parse(JSON.stringify(l));
  // gesperrte Teile durch die von „alt“ ersetzen
  function stripLocked(l,old){const o=copy(l);old=old||DEF;
    const F={skin:'skin',hair:'hair',eyes:'eyes',hat:'hat'};
    for(const f in F)if(!has(F[f]+':'+o[f])){o[f]=old[f];if(f==='skin')o.hand=old.hand;}
    for(const f of['shirt','pants','shoes','hatc','xc'])if(!has('col:'+o[f]))o[f]=has('col:'+old[f])?old[f]:DEF[f];
    o.x=o.x.filter(x=>has('x:'+x));
    for(const f of['skin','hair','eyes'])if(!has(f+':'+o[f])){o[f]=DEF[f];if(f==='skin')o.hand=DEF.hand;}
    if(!has('hat:'+o.hat))o.hat=0;return o;}

  let mine=null,cur=null,on=false,pendingOpen=false;
  function legacy(){try{return clean(G.skinLook(G.S.skin));}catch(e){return clean(DEF);}}
  G.LOOK.fn=()=>on&&cur?cur:mine;

  HOOK.start.push(()=>{on=false;cur=null;const d=data();
    if(!d.own||typeof d.own!=='object')d.own={};
    if(!d.look||d.skinAt!==G.S.skin){   // noch nichts gespeichert, oder im Startmenü einen anderen alten Skin gewählt
      const had=!!d.look;d.look=legacy();d.skinAt=G.S.skin;if(had)G.toast('Du hast im Startmenü einen anderen Skin gewählt.');}
    mine=d.look=clean(d.look,legacy());
    try{const a=G.shared.album;if(a){a.def('looks1','Neuer Look','#e8588a',false,'Besonderes');a.def('looks2','Kleiderkönig','#ffd24a',true,'Besonderes');}}catch(e){}
  });

  function commit(l){const d=data();mine=d.look=l;d.skinAt=G.S.skin;}
  /* ---------- Schnittstelle für Multiplayer ---------- */
  function get(){return copy(mine||G.myLook());}
  function set(l){const before=mine||legacy(),c=clean(l,before),lk=lockedOf(c),s=stripLocked(c,before);commit(s);if(on)cur=copy(s);if(on)draw();return lk.length===0;}

  /* ---------- kaufen ---------- */
  function buy(key){const it=item(key);if(!it||has(key))return false;if(it.req){G.toast(REQ[it.req].txt+'.');G.SND&&G.SND.no&&G.SND.no();return false;}
    if(!G.pay(cost(it.p)))return false;const d=data();d.own[key]=1;
    const n=Object.keys(d.own).length;try{G.shared.album&&(G.shared.album.give('looks1'),n>=15&&G.shared.album.give('looks2'));}catch(e){}
    G.toast(it.name+' gehört jetzt dir!');return true;}
  function buyAll(){let ok=true;for(const k of lockedOf(cur||mine)){const it=item(k);if(it&&!it.req)ok=buy(k)&&ok;}return ok;}

  /* ---------- Extras an der Figur ---------- */
  const H=c=>G.hex(c),DK=[.16,.16,.16];
  HOOK.heroDraw.push((mesh,base,h)=>{const L=h.look;if(!L||!Array.isArray(L.x)||!L.x.length)return;
    const f=L.g==='f',bw=f?.27:.3,helm=h.armor&&h.armor[0],xc=H(L.xc&&HEX.test(L.xc)?L.xc:'#e0453c'),X=L.x,hasX=id=>X.indexOf(id)>=0;
    if(hasX('umhang')){const z=hasX('rucksack')?-.42:-.24;mesh.box(base,-bw-.03,.3,z,bw+.03,1.48,z+.06,xc);mesh.box(base,-bw-.03,1.4,z,bw+.03,1.52,-.1,G.tint(xc,[0,0,0],.25));}
    if(hasX('fluegel')){const fl=Math.sin(performance.now()/260)*.18,w=[.96,.96,.93],t=G.tint(xc,[1,1,1],.4);
      for(const sd of[-1,1]){const m=M.mul(base,M.mul(M.tr(sd*.1,1.28,-.2),M.ry(sd*(.55+fl))));
        mesh.box(m,sd<0?-.55:0,-.28,-.03,sd<0?0:.55,.2,0,w);mesh.box(m,sd<0?-.62:.4,.02,-.03,sd<0?-.4:.62,.3,0,w);mesh.box(m,sd<0?-.5:.2,-.4,-.03,sd<0?-.2:.5,-.26,0,t);}}
    if(hasX('rucksack')){const b=[.55,.35,.2];mesh.box(base,-.22,.82,-.36,.22,1.36,-.16,b);mesh.box(base,-.23,1.18,-.37,.23,1.38,-.2,G.tint(b,[0,0,0],.25));mesh.box(base,-.06,1.12,-.375,.06,1.18,-.36,[.95,.8,.3]);
      for(const sd of[-1,1])mesh.box(base,sd*.12-.035,.95,.16,sd*.12+.035,1.5,.18,G.tint(b,[0,0,0],.3));}
    if(hasX('guertel')){mesh.box(base,-bw-.012,.76,-.172,bw+.012,.86,.172,[.36,.23,.12]);mesh.box(base,-.06,.75,.17,.06,.87,.19,[.95,.78,.25]);}
    if(hasX('schal')){mesh.box(base,-.29,1.4,-.2,.29,1.55,.2,xc);mesh.box(base,.06,1.05,.17,.17,1.42,.22,xc);mesh.box(base,.06,1.05,.17,.17,1.1,.225,G.tint(xc,[1,1,1],.4));}
    if(hasX('brille')){const z0=.276,z1=.292;
      for(const sx of[-1,1]){const a=sx<0?-.2:.04,b=sx<0?-.04:.2;mesh.box(base,a,1.84,z0,b,1.875,z1,DK);mesh.box(base,a,1.705,z0,b,1.74,z1,DK);mesh.box(base,a,1.705,z0,a+.03,1.875,z1,DK);mesh.box(base,b-.03,1.705,z0,b,1.875,z1,DK);
        mesh.box(base,sx*.262-.01,1.8,-.05,sx*.262+.01,1.83,.29,DK);}
      mesh.box(base,-.04,1.79,z0,.04,1.815,z1,DK);}
    if(hasX('ohren')&&!helm&&L.hat!==2&&!h.xmas){const c=H(L.hair&&HEX.test(L.hair)?L.hair:'#6b4226'),y0=L.hat===1?2.14:L.hat===3?2.12:2.04;
      for(const sd of[-1,1]){mesh.box(base,sd<0?-.24:.1,y0,-.06,sd<0?-.1:.24,y0+.12,.04,c);mesh.box(base,sd<0?-.21:.13,y0+.12,-.05,sd<0?-.13:.21,y0+.2,.03,c);mesh.box(base,sd<0?-.21:.13,y0+.02,.04,sd<0?-.13:.21,y0+.11,.05,[1,.62,.72]);}}
  });

  /* ---------- Kleiderschrank im Haus (an der Westwand neben dem Sofa) ---------- */
  const WD={x0:3.5,z0:61.35,x1:4.3,z1:62.5};
  const mainW=w=>w<6||(G.WORLDS[w]&&G.WORLDS[w].main);
  HOOK.solids.push((add,w)=>{if(mainW(w))add(WD.x0,WD.z0,WD.x1,WD.z1,1.75,{});});
  HOOK.stat.push((m,w,world)=>{if(!mainW(world))return;const wd=[.55,.36,.2],dk=[.42,.27,.15],x0=WD.x0,x1=WD.x1,z0=WD.z0,z1=WD.z1;
    m.box(null,x0,0,z0,x1,2.35,z1,wd);m.box(null,x0,2.35,z0-.03,x1+.04,2.45,z1,dk);
    m.box(null,x1,.12,z0+.06,x1+.02,2.25,(z0+z1)/2-.02,dk);m.box(null,x1+.005,.25,z0+.12,x1+.025,2.1,(z0+z1)/2-.08,[.78,.9,.96]);   // Spiegeltür
    m.box(null,x1,.12,(z0+z1)/2+.02,x1+.02,2.25,z1-.06,dk);m.box(null,x1+.02,1.1,(z0+z1)/2+.06,x1+.06,1.3,(z0+z1)/2+.1,[.95,.8,.3]);});
  const IT={id:'looks-schrank',x:4.9,z:61.9,r:1.5,txt:'Rechtsklick: Figur gestalten',tt:'Antippen: Figur gestalten',use:()=>open()};
  HOOK.interact.push(w=>mainW(w)?[IT]:[]);   // die Liste baut der Kern beim Laden der Welt

  /* ---------- Fenster ---------- */
  G.css('#lkDrag{position:fixed;inset:0;z-index:40;touch-action:none;cursor:grab}#lkDrag[hidden],#lkBox[hidden]{display:none}'+
    '#lkBox{position:fixed;z-index:41;right:10px;top:10px;bottom:10px;width:min(540px,56vw);display:flex;flex-direction:column;gap:8px;background:#26313a;border:3px solid #10171c;border-radius:12px;padding:10px;color:#eef3f5;box-shadow:0 10px 40px #0008;font:14px system-ui,sans-serif}'+
    '#lkBox .hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap}#lkBox .hd b{font-size:18px;color:#f4c430}#lkBox .sp{flex:1}'+
    '#lkBox button{font:inherit;font-size:13px;padding:6px 10px;background:#3b4b57;border:2px solid #10171c;color:#fff;border-radius:7px;cursor:pointer}#lkBox button.on{background:#e0a020;color:#222}#lkBox button:disabled{opacity:.45}'+
    '#lkBox .secs{display:flex;gap:5px;flex-wrap:wrap}#lkBox .body{flex:1;overflow:auto;min-height:0;background:rgba(0,0,0,.2);border-radius:8px;padding:8px}'+
    '#lkBox h4{margin:8px 0 5px;font-size:13px;color:#f4c430}#lkBox h4:first-child{margin-top:0}#lkBox .opts{display:flex;flex-wrap:wrap;gap:6px}'+
    '#lkBox .opts button{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:58px;padding:4px 5px;font-size:11px;line-height:1.1;position:relative}'+
    '#lkBox .opts button i{display:block;width:28px;height:28px;border-radius:6px;border:2px solid #0006}#lkBox .opts button em{font-style:normal;font-size:10px;color:#f4c430}#lkBox .opts button.lk{opacity:.8}#lkBox .opts button.lk em{color:#ffd27a}'+
    '#lkBox .opts button.rw em{color:#9fd8ff}#lkBox .tpl{min-width:84px!important}.lkfg{display:inline-flex;flex-direction:column;align-items:center;justify-content:flex-end;width:30px;height:52px}'+
    '.lkfg s{display:block;text-decoration:none}.lkic{display:flex!important;align-items:center;justify-content:center;background:#26313a!important;overflow:hidden}.lkic .lkfg{transform:scale(.62)}#lkBox .ft{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:rgba(0,0,0,.25);border-radius:8px;padding:6px 8px;font-size:12px}'+
    '#lkBox .ft .pend{display:flex;flex-wrap:wrap;gap:6px;align-items:center;width:100%}#lkBox .ft .pend span{color:#ffd27a}'+
    'body.touch #lkBox{font-size:12px;padding:7px;gap:5px;width:min(520px,60vw)}body.touch #lkBox .opts button{min-width:48px}body.touch #lkBox .opts button i{width:24px;height:24px}body.touch #lkBox .hd b{font-size:15px}'+
    '@media (max-aspect-ratio:1/1){#lkBox{left:8px;right:8px;top:auto;width:auto;height:56vh}}'+
    '#lkMenu{display:block;margin:6px auto 0;font:inherit;font-weight:700;padding:7px 14px;border-radius:8px;border:2px solid #10171c;background:#e8588a;color:#fff;cursor:pointer}');
  const drag=document.createElement('div');drag.id='lkDrag';drag.hidden=true;document.body.appendChild(drag);
  const box=document.createElement('div');box.id='lkBox';box.hidden=true;document.body.appendChild(box);
  let sec='tpl',ang=0,showArm=false;
  const SECS=[['tpl','Vorlagen'],['body','Körper'],['hair','Haare'],['cloth','Kleidung'],['head','Kopf'],['extra','Extras']];
  const sw=(c,nm,act,onv,key,extra)=>{const it=key?item(key):null,own=!key||has(key);let em='';
    if(!own&&it)em=it.req?'<em>'+G.esc(REQ[it.req].lbl||'Belohnung')+'</em>':'<em>'+G.fmt(cost(it.p))+'</em>';
    return'<button data-a="'+act+'" class="'+(onv?'on':'')+(own?'':it&&it.req?' lk rw':' lk')+'" title="'+G.esc(own?nm:it&&it.req?REQ[it.req].txt:nm+': '+G.fmt(cost(it.p))+' Münzen')+'">'+(c?'<i style="background:'+c+'"></i>':'')+G.esc(nm)+em+(extra||'')+'</button>';};
  const mini=l=>'<span class="lkfg">'+(l.hat===1||l.hat===2?'<s style="width:24px;height:5px;background:'+l.hatc+'"></s>':'<s style="height:5px"></s>')+'<s style="width:20px;height:5px;background:'+l.hair+'"></s><s style="width:20px;height:11px;background:'+l.skin+'"></s>'+
    '<s style="width:22px;height:13px;background:'+l.shirt+'"></s><s style="width:'+(l.dress?22:16)+'px;height:11px;background:'+l.pants+'"></s><s style="width:18px;height:4px;background:'+l.shoes+'"></s></span>';
  function colors(field,list,pre){const v=cur[field];return'<div class="opts">'+list.map(c=>sw(c[0],c[1],'set:'+field+':'+c[0],v===c[0],pre+':'+c[0])).join('')+'</div>';}
  function draw(){if(!cur)return;const l=cur;let h='';
    if(sec==='tpl'){h+='<h4>Fertige Figuren (antippen, dann kannst du alles ändern)</h4><div class="opts">'+TEMPL.map((t,i)=>'<button class="tpl" data-a="tpl:'+i+'">'+mini(t.l)+G.esc(t.name)+'</button>').join('')+'</div>';
      h+='<h4>Zufall</h4><div class="opts"><button data-a="rnd">Würfeln</button></div>';}
    else if(sec==='body'){h+='<h4>Junge oder Mädchen</h4><div class="opts">'+sw('','Junge','g:m',l.g==='m')+sw('','Mädchen','g:f',l.g==='f')+'</div>';
      h+='<h4>Hautfarbe</h4>'+colors('skin',SKINC,'skin')+'<h4>Augenfarbe</h4>'+colors('eyes',EYEC,'eyes');}
    else if(sec==='hair'){h+='<h4>Frisur</h4><div class="opts">'+HS.map((n,i)=>sw('',n,'set:hs:'+i,l.hs===i)).join('')+'</div><h4>Haarfarbe</h4>'+colors('hair',HAIRC,'hair');}
    else if(sec==='cloth'){h+='<h4>Oberteil</h4>'+colors('shirt',COLS,'col')+'<h4>Unten</h4><div class="opts">'+sw('','Hose','set:dress:0',!l.dress)+sw('','Rock','set:dress:1',l.dress)+'</div>'+
      '<h4>Farbe für '+(l.dress?'den Rock':'die Hose')+'</h4>'+colors('pants',COLS,'col')+'<h4>Schuhe</h4>'+colors('shoes',COLS,'col');}
    else if(sec==='head'){h+='<h4>Kopfbedeckung</h4><div class="opts">'+HATS.map(t=>sw('',t[1],'set:hat:'+t[0],l.hat===t[0],'hat:'+t[0])).join('')+'</div>'+
      '<h4>Farbe für Mütze, Stirnband und Haarband</h4>'+colors('hatc',COLS,'col');}
    else if(sec==='extra'){h+='<h4>Extras (antippen zum An- und Ausziehen, alle zusammen gehen auch)</h4><div class="opts">'+EXTRAS.map(e=>sw('',e.name,'x:'+e.id,l.x.includes(e.id),'x:'+e.id)).join('')+'</div>'+
      '<h4>Farbe für Umhang, Schal und Flügelspitzen</h4>'+colors('xc',COLS,'col');}
    const lk=lockedOf(l),buyable=lk.filter(k=>!item(k).req),sum=buyable.reduce((s,k)=>s+cost(item(k).p),0);
    let ft='<div class="pend">';
    if(lk.length){ft+='<span>Zum Anprobieren:</span>'+lk.map(k=>{const it=item(k);return it.req?'<button disabled title="'+G.esc(REQ[it.req].txt)+'">'+G.esc(it.name)+' · '+G.esc(REQ[it.req].txt)+'</button>':'<button data-a="buy:'+k+'">'+G.esc(it.name)+' kaufen · '+G.fmt(cost(it.p))+'</button>';}).join('')+
      (buyable.length>1?'<button data-a="buyall">Alles kaufen · '+G.fmt(sum)+'</button>':'');}
    else ft+='<span style="color:#9fe39a">Alles passt. So sieht dich jeder.</span>';
    ft+='</div><button data-a="rot:-1">◀ Drehen</button><button data-a="rot:1">Drehen ▶</button><button data-a="arm" class="'+(showArm?'on':'')+'">Rüstung zeigen</button>';
    box.innerHTML='<div class="hd"><b>Figur gestalten</b><span>'+G.fmt(Math.floor(G.S.coins))+' Münzen</span><span class="sp"></span><button data-a="undo">Zurück wie vorher</button><button data-a="close">Fertig (Esc)</button></div>'+
      '<div class="secs">'+SECS.map(s=>'<button data-a="sec:'+s[0]+'" class="'+(s[0]===sec?'on':'')+'">'+s[1]+'</button>').join('')+'</div><div class="body">'+h+'</div><div class="ft">'+ft+'</div>';
  }
  const pick=a=>a[(Math.random()*a.length)|0];
  function randomLook(){const fr=a=>a.filter(c=>!c[2]&&!c[3]);const g=Math.random()<.5?'f':'m',s=pick(SKINC)[0];
    return clean({g,skin:s,hand:s,hair:pick(fr(HAIRC))[0],hs:g==='f'?pick([1,2,5,3]):pick([0,3,4]),eyes:pick(fr(EYEC))[0],shirt:pick(fr(COLS))[0],pants:pick(fr(COLS))[0],shoes:pick(fr(COLS))[0],
      dress:g==='f'&&Math.random()<.4,hat:pick([0,0,1,4]),hatc:pick(fr(COLS))[0],x:Math.random()<.4?[pick(['brille','guertel'])]:[],xc:pick(fr(COLS))[0]});}
  let saved=null;
  function act(a){const p=a.split(':');
    if(p[0]==='close')return close();
    if(p[0]==='sec')sec=p[1];
    else if(p[0]==='set'){const f=p[1];let v=p.slice(2).join(':');
      if(f==='hs'||f==='hat')cur[f]=+v;else if(f==='dress')cur.dress=v==='1';else{cur[f]=v;if(f==='skin')cur.hand=v;}}
    else if(p[0]==='g'){const g=p[1];if(g!==cur.g){if(g==='f'&&cur.hs===0)cur.hs=1;else if(g==='m'&&cur.hs===1)cur.hs=0;cur.g=g;}}
    else if(p[0]==='x'){const i=cur.x.indexOf(p[1]);if(i>=0)cur.x.splice(i,1);else{cur.x.push(p[1]);cur.x=XID().filter(id=>cur.x.includes(id));}}
    else if(p[0]==='tpl'){cur=clean(TEMPL[+p[1]].l);cur.hand=cur.skin;}
    else if(p[0]==='rnd')cur=randomLook();
    else if(p[0]==='undo')cur=copy(saved);
    else if(p[0]==='buy')buy(p.slice(1).join(':'));
    else if(p[0]==='buyall')buyAll();
    else if(p[0]==='rot')ang+=(+p[1])*.6;
    else if(p[0]==='arm')showArm=!showArm;
    if(on)draw();}
  box.addEventListener('click',e=>{const t=e.target.closest('[data-a]');if(!t||t.disabled)return;e.stopPropagation();act(t.dataset.a);});
  let dg=null;
  drag.addEventListener('pointerdown',e=>{dg=e.clientX;try{drag.setPointerCapture(e.pointerId);}catch(er){}});
  drag.addEventListener('pointermove',e=>{if(dg===null)return;ang+=(e.clientX-dg)*.012;dg=e.clientX;});
  drag.addEventListener('pointerup',()=>{dg=null;});drag.addEventListener('pointercancel',()=>{dg=null;});
  addEventListener('keydown',e=>{if(!on)return;if(e.code==='Escape'){close();e.preventDefault();}else if(e.code==='ArrowLeft')ang-=.3;else if(e.code==='ArrowRight')ang+=.3;});

  /* ---------- Vorschau: eine kleine Bühne hoch über dem Spieler, die Kamera schaut darauf ---------- */
  let ST=null,keepMOD=null,hudVis='';
  function stage(){const b=box.getBoundingClientRect(),W=innerWidth||1,Hh=innerHeight||1;
    let fx0=0,fy0=0,fx1=W,fy1=Hh;if(b.width&&b.left>W*.25)fx1=b.left;else if(b.height&&b.top>Hh*.2)fy1=b.top;
    const asp=W/Hh,tv=Math.tan(.61),th=tv*asp,cxn=(fx0+fx1)/W-1,cyn=1-(fy0+fy1)/Hh;
    const D=Math.max(2.5/(.62*((fy1-fy0)/Hh)*2*tv),1.7/(.75*((fx1-fx0)/W)*2*th));
    return{D,ox:cxn*th*D,oy:cyn*tv*D};}
  HOOK.render.push(dyn=>{if(!on||!cur)return;const sx=ST.x,sy=ST.y,sz=ST.z;
    if(!ST.v||ST.w!==innerWidth||ST.h!==innerHeight){ST.v=stage();ST.w=innerWidth;ST.h=innerHeight;}const v=ST.v;
    // Kamera schaut nach +z (rechts ist dort -x), so steht die Figur mitten im freien Bereich neben dem Fenster
    CAMK.ov={x:sx+v.ox,y:sy+1.1-v.oy,z:sz-v.D,yaw:Math.PI,pitch:0};
    dyn.box(null,sx-1.5,sy-.2,sz-1.5,sx+1.5,sy,sz+1.5,[.5,.78,.38]);dyn.box(null,sx-1.55,sy-.35,sz-1.55,sx+1.55,sy-.2,sz+1.55,[.45,.32,.2]);
    dyn.box(null,sx-30,sy-20,sz+3,sx+30,sy+25,sz+3.2,[.78,.88,.95]);
    const t=performance.now()/1000;
    G.drawHero(dyn,{x:sx,y:sy,z:sz,yaw:ang,walk:0,swing:0,item:null,sword:-1,bow:-1,armor:showArm?G.S.armor:null,look:cur,pose:{la:.08+Math.sin(t*1.6)*.05,ra:-.08-Math.sin(t*1.6)*.05,ll:0,rl:0,dy:0,spin:0},sit:false,xmas:false});});
  addEventListener('resize',()=>{if(ST)ST.v=null;});

  function open(){if(on)return true;if(G.state!=='play')return false;
    on=true;cur=copy(mine||legacy());saved=copy(cur);ang=.4;sec='tpl';showArm=false;
    ST={x:Math.max(4,Math.min(G.WX-4,P.x)),y:62,z:Math.max(4,Math.min(G.WZ-8,P.z)),v:null};
    keepMOD={light:MOD.light.slice(),fog:MOD.fog.slice()};MOD.light[0]=MOD.light[1]=MOD.light[2]=1;MOD.fog[0]=1e4;MOD.fog[1]=2e4;
    G.setState('modal');const hu=G.$('hud');if(hu){hudVis=hu.style.visibility;hu.style.visibility='hidden';}
    drag.hidden=false;box.hidden=false;draw();ST.v=null;return true;}
  function close(){if(!on)return;const lk=lockedOf(cur),s=stripLocked(cur,saved);commit(s);
    if(JSON.stringify(s)!==JSON.stringify(saved)){data().edits++;try{G.shared.album&&G.shared.album.give('looks1');}catch(e){}}
    on=false;cur=null;CAMK.ov=null;box.hidden=true;drag.hidden=true;
    if(keepMOD){for(let i=0;i<3;i++)MOD.light[i]=keepMOD.light[i];MOD.fog[0]=keepMOD.fog[0];MOD.fog[1]=keepMOD.fog[1];keepMOD=null;}
    const hu=G.$('hud');if(hu)hu.style.visibility=hudVis;
    if(G.state==='modal')G.setState('play');G.save&&G.save();
    if(lk.length)G.toast('Was du nicht gekauft hast, hast du wieder ausgezogen.');}
  HOOK.update.push(()=>{if(pendingOpen){pendingOpen=false;open();}});

  /* ---------- Inventar (Gruppe Ausrüstung, Reiter „Aussehen“) ---------- */
  G.invTab({id:'looks',label:'Aussehen',render(){const l=mine||G.myLook(),d=data(),n=Object.keys(d.own).length;
    let h=G.grp('Dein Aussehen. Jeder Spieler kann anders aussehen.');
    h+=G.row(true,'<span class="ic lkic">'+mini(l)+'</span>',
      (l.g==='f'?'Mädchen':'Junge')+' · '+HS[l.hs|0],(l.x&&l.x.length?'Extras: '+l.x.map(id=>EXTRAS.find(e=>e.id===id).name).join(', '):'Keine Extras')+' · '+n+' Sachen gekauft',G.act('Figur gestalten','looks:open'));
    h+=G.row(false,'','Den Editor findest du auch am Kleiderschrank im Haus.','Grundsachen sind gratis. Besondere Farben, Hüte und Extras kosten Münzen.','');
    return h;}});
  HOOK.shopAct.push((k,a)=>{if(k!=='looks')return false;G.setState('play');open();return true;});

  /* ---------- Startmenü: Knopf neben den Skins ---------- */
  try{const sk=document.getElementById('skins');if(sk&&!document.getElementById('lkMenu')){const b=document.createElement('button');b.type='button';b.id='lkMenu';b.textContent='Figur gestalten';
    sk.insertAdjacentElement('afterend',b);b.addEventListener('click',()=>{pendingOpen=true;const p=document.getElementById('btnPlay');if(p&&!p.disabled)p.click();});}}catch(e){}

  G.shared.looks={get,set,clean,has,buy,buyAll,open,close,lockedOf,cost,item,
    get isOpen(){return on;},get cur(){return cur;},act,TEMPL,SKINC,HAIRC,EYEC,COLS,HATS,EXTRAS,REQ,data,DEF};
});
