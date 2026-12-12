/* Sammelobjekte mit Seltenheit und Glitzer-Varianten.
   - Vier Stufen wie bei den Begleitern: gewöhnlich (grau), selten (blau), episch (lila), legendär (gold).
   - Rüstung: Seltenheit nach Material, Farbrahmen im Inventar (Kern-Haken HOOK.armorIc). Jedes neu angezogene Teil
     hat eine kleine Chance auf die Glitzer-Version. Große Bosse bringen manchmal ein getragenes Teil zum Glitzern.
   - Begleiter (mods/companions.js): Beim Schlüpfen kleine Chance auf Glitzer. Beim Verschmelzen bleibt Glitzer erhalten.
   - Hund (mods/pets.js): einmal beim Bekommen ein Wurf auf Glitzer-Fell.
   - Glitzer funkelt an der Figur (Außenansicht) und am Tier. Abschalten im Sammelbuch.
   - Sammelbuch: unten im Reiter „Album“ mit Fortschritt. Sticker für Album und 100-%-Jagd (mods/mastery.js zählt
     normale Sticker mit, Glitzer-Sticker nicht, damit 100 % nicht vom Glück abhängt).
   Alle Chancen sind Vorschläge. Für Tests: G.shared.rarity */
MVZ.mod('rarity',function(G){
  'use strict';
  const {HOOK,P}=G;
  /* ---------- Werte (Vorschlag) ---------- */
  const CFG={
    armorGl:1/25,      // Chance auf Glitzer, wenn ein Rüstungsteil zum ersten Mal angezogen wird
    bossGl:.03,        // Chance nach einem großen Boss, dass ein getragenes Teil zu glitzern beginnt
    cmpGl:1/40,        // Chance auf einen Glitzer-Begleiter beim Schlüpfen
    dogGl:1/20,        // Chance auf Glitzer-Fell beim Hund
    sparkle:.12        // Sekunden zwischen zwei Funken
  };
  const RAR=[{name:'Gewöhnlich',col:'#aeb6bd'},{name:'Selten',col:'#5aa6ff'},{name:'Episch',col:'#bf7dff'},{name:'Legendär',col:'#f4c430'}];
  const ARMOR_RAR=[0,0,0,1,1,2,3];     // Material 1 bis 6: Leder, Ketten gewöhnlich, Eisen, Gold selten, Smaragd episch, Diamant legendär
  const DOG_RAR=1;                     // Hund: selten
  const SLOTS=4,MATS=6;

  const DEF={armSeen:{},armGl:{},cmpK:{},cmpGlK:{},dogRolled:false,dogGl:false,dogSeen:false,ids:[],init:false,show:true,best:0,gls:0};
  const data=()=>G.data('rarity',DEF);
  const rarArmor=t=>ARMOR_RAR[t|0]||0;
  const cmp=()=>G.shared.companions||null;
  const pets=()=>G.shared.pets||null;
  const album=()=>G.shared.album||null;

  /* ---------- Sticker (Album und 100-%-Jagd) ---------- */
  const STK=[['rar_1','Seltener Fund',RAR[1].col,false],['rar_2','Epischer Fund',RAR[2].col,false],['rar_3','Legendärer Fund',RAR[3].col,false],
    ['rar_gcmp','Glitzer-Begleiter','#ff9ad8',true],['rar_gdog','Glitzer-Hund','#ffd27a',true],['rar_garm','Glitzer-Rüstung','#9ae8ff',true]];
  if(album())for(const s of STK)album().def(s[0],s[1],s[2],s[3],s[3]?'Glitzer':'Besonderes');
  const sticker=id=>{const a=album();if(a&&!a.has(id))a.give(id);};

  function glitterNews(txt){
    const d=data();d.gls++;
    G.banner('Glitzer!');G.toast(txt);
    G.beep(1568,.12,'triangle',.05);setTimeout(()=>G.beep(2093,.14,'triangle',.05),120);setTimeout(()=>G.beep(2637,.2,'triangle',.04),250);
  }

  /* ---------- Rüstung ---------- */
  function armorPoll(){
    const S=G.S,d=data();if(!Array.isArray(S.armor))return;
    for(let sl=0;sl<SLOTS;sl++){const t=S.armor[sl]|0;if(!t)continue;const key=t+':'+sl;
      if(d.armSeen[key])continue;
      d.armSeen[key]=1;
      if(!d.armGl[key]&&Math.random()<CFG.armorGl){d.armGl[key]=1;glitterNews(armorName(t,sl)+' glitzert! Das ist eine seltene Glitzer-Version.');}
    }
  }
  const armorName=(t,sl)=>{try{return G.armorItem(t,sl).name;}catch(e){return'Rüstung';}};
  HOOK.kill.push((z,reward)=>{
    if(!reward||!z||!z.t||(z.t.size||1)<1.5)return;
    if(Math.random()>=CFG.bossGl)return;
    const S=G.S,d=data(),c=[];
    for(let sl=0;sl<SLOTS;sl++){const t=S.armor[sl]|0;if(t&&!d.armGl[t+':'+sl])c.push([t,sl]);}
    if(!c.length)return;
    const q=c[Math.floor(Math.random()*c.length)];d.armGl[q[0]+':'+q[1]]=1;d.armSeen[q[0]+':'+q[1]]=1;
    glitterNews('Der Boss-Sieg lässt dein Teil '+armorName(q[0],q[1])+' glitzern!');
  });
  /* Farbrahmen im Inventar (Reiter „Rüstung“) */
  if(HOOK.armorIc)HOOK.armorIc.push((h,t,sl)=>{
    const r=rarArmor(t),gl=!!data().armGl[t+':'+sl];
    return'<span class="rrFr rr'+r+(gl?' rrGl':'')+'" title="'+RAR[r].name+(gl?', Glitzer':'')+'">'+h+'</span>';
  });
  const wornGlitter=()=>{const S=G.S,d=data();for(let sl=0;sl<SLOTS;sl++){const t=S.armor[sl]|0;if(t&&d.armGl[t+':'+sl])return true;}return false;};

  /* ---------- Begleiter ---------- */
  let prev=new Map();   // id -> Begleiter beim letzten Blick
  function cmpPoll(){
    const C=cmp();if(!C)return;
    const d=data();let L;try{L=C.list;}catch(e){return;}if(!Array.isArray(L))return;
    const known=new Set(d.ids);
    if(!d.init){for(const p of L){known.add(p.id);d.cmpK[p.k]=1;if(p.gl)d.cmpGlK[p.k]=1;}d.ids=[...known];d.init=true;prev=new Map(L.map(p=>[p.id,p]));return;}
    const now=new Set(L.map(p=>p.id)),gone=[];
    for(const [id,p] of prev)if(!now.has(id))gone.push(p);
    let changed=false;
    for(const p of L){
      d.cmpK[p.k]=1;if(p.gl)d.cmpGlK[p.k]=1;
      if(known.has(p.id))continue;
      known.add(p.id);changed=true;
      const from=gone.filter(q=>q.k===p.k&&q.s<=p.s);
      if(p.s>0&&from.length){if(from.some(q=>q.gl)){p.gl=1;d.cmpGlK[p.k]=1;}}          // verschmolzen: Glitzer bleibt
      else if(!p.gl&&Math.random()<CFG.cmpGl){p.gl=1;d.cmpGlK[p.k]=1;
        const K=(C.KINDS||[]).find(k=>k.id===p.k);glitterNews((K?K.name:'Dein Begleiter')+' ist eine Glitzer-Variante!');}
    }
    if(changed||d.ids.length!==L.length)d.ids=L.map(p=>p.id);                       // Ids werden nie wieder vergeben
    prev=new Map(L.map(p=>[p.id,p]));
  }
  /* ---------- Hund ---------- */
  function dogPoll(){
    const Pt=pets();if(!Pt)return;let dog=null;try{dog=Pt.dog;}catch(e){}
    if(!dog)return;const d=data();d.dogSeen=true;
    if(!d.dogRolled){d.dogRolled=true;if(Math.random()<CFG.dogGl){d.dogGl=true;glitterNews('Dein Hund hat Glitzer-Fell! Das ist sehr selten.');}}
  }
  /* ---------- Sticker und Bestwert ---------- */
  function bestPoll(){
    const d=data();let best=0;
    for(const k in d.armSeen)best=Math.max(best,rarArmor(+k.split(':')[0]));
    const C=cmp();if(C&&C.KINDS)for(const K of C.KINDS)if(d.cmpK[K.id])best=Math.max(best,K.rar);
    if(d.dogSeen)best=Math.max(best,DOG_RAR);
    try{const lg=G.shared.legend;if(lg&&lg.ITEMS&&Object.keys(lg.ITEMS).some(id=>lg.has(id)))best=3;}catch(e){}
    d.best=best;
    for(let r=1;r<=best;r++)sticker('rar_'+r);
    if(Object.keys(d.cmpGlK).length)sticker('rar_gcmp');
    if(d.dogGl)sticker('rar_gdog');
    if(Object.keys(d.armGl).length)sticker('rar_garm');
  }

  let pollT=0,spT=0;
  HOOK.start.push(()=>{data();prev=new Map();pollT=0;});
  HOOK.update.push(dt=>{
    pollT-=dt;if(pollT<=0){pollT=.5;try{armorPoll();}catch(e){}try{cmpPoll();}catch(e){}try{dogPoll();}catch(e){}try{bestPoll();}catch(e){}}
    spT-=dt;if(spT>0||!data().show)return;spT=CFG.sparkle;
    sparkles();
  });

  /* ---------- Funkeln ---------- */
  const GLC=[[1,.95,.55],[1,1,1],[.7,.95,1],[1,.7,.95]];
  function spark(x,y,z,r,h){const a=Math.random()*6.283,rr=r*(.5+Math.random()*.5);
    G.parts.push({x:x+Math.cos(a)*rr,y:y+Math.random()*h,z:z+Math.sin(a)*rr,vx:0,vy:.5+Math.random()*.4,vz:0,life:.55,c:GLC[Math.floor(Math.random()*GLC.length)],s:.06});}
  function sparkles(){
    if(G.state!=='play')return;
    if(G.camMode&&wornGlitter())spark(P.x,P.y+(P.eyeUp||0)+.2,P.z,.55,1.9);
    const C=cmp();try{const a=C&&C.active;if(a&&a.gl){const c=C.pet;if(c&&!c.snap)spark(c.x,(c.y||0)+.1,c.z,.4,.7);}}catch(e){}
    const d=data();if(d.dogGl){try{const dog=pets()&&pets().dog;if(dog)spark(dog.x,(dog.y||0)+.1,dog.z,.45,.7);}catch(e){}}
  }

  /* ---------- Sammelbuch ---------- */
  G.css('.rrFr{display:inline-block;border-radius:6px;padding:2px;border:2px solid;line-height:0;flex:none}.rrFr .sw{margin:0}'+
    '.rr0{border-color:#aeb6bd}.rr1{border-color:#5aa6ff}.rr2{border-color:#bf7dff}.rr3{border-color:#f4c430;box-shadow:0 0 8px rgba(244,196,48,.6)}'+
    '.rrGl{position:relative;background:linear-gradient(120deg,#ffe58a,#ff9ad8,#9ae8ff,#ffe58a);background-size:300% 300%;animation:rrGl 3s ease infinite}'+
    '@keyframes rrGl{0%{background-position:0 50%}50%{background-position:100% 50%}100%{background-position:0 50%}}'+
    '.rrBook{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:6px;margin:4px 0 10px}'+
    '.rrBook .it{position:relative;border-radius:9px;border:3px solid #3a463e;background:#1b241e;padding:5px 3px 4px;text-align:center;font:600 10.5px system-ui,sans-serif;color:#e9e4d6;min-height:62px}'+
    '.rrBook .it i{display:block;width:34px;height:34px;margin:0 auto 3px;border-radius:6px;background-size:contain;background-position:center;background-repeat:no-repeat}'+
    '.rrBook .it.no{opacity:.4}.rrBook .it.no i{filter:grayscale(1) brightness(.5)}'+
    '.rrBook .it b{position:absolute;top:2px;right:4px;color:#ffe58a;font-size:12px}'+
    '.rrBook .it.r0{border-color:#aeb6bd}.rrBook .it.r1{border-color:#5aa6ff}.rrBook .it.r2{border-color:#bf7dff}.rrBook .it.r3{border-color:#f4c430}'+
    '.rrBook .it.gl{background:linear-gradient(120deg,#5b3a8a,#c48b1d,#2a7a8a,#8a2a6a);background-size:300% 300%;animation:rrGl 4s ease infinite}'+
    '.rrBar{display:block;height:12px;background:#0c100d;border:2px solid #0b0f0c;border-radius:6px;overflow:hidden;margin:3px 0;max-width:420px}.rrBar i{display:block;height:100%;background:linear-gradient(90deg,#5aa6ff,#bf7dff,#f4c430)}');
  function book(){
    const d=data(),out=[];
    const C=cmp();
    if(C&&C.KINDS){const it=[];for(const K of C.KINDS){it.push({n:K.name,r:K.rar,got:!!d.cmpK[K.id],ic:C.petUrl?C.petUrl(K.id):'',gl:false});}
      for(const K of C.KINDS)it.push({n:K.name,r:K.rar,got:!!d.cmpGlK[K.id],ic:C.petUrl?C.petUrl(K.id):'',gl:true});
      out.push({id:'cmp',name:'Begleiter',items:it});}
    if(pets())out.push({id:'dog',name:'Hund',items:[{n:'Hund',r:DOG_RAR,got:!!d.dogSeen,col:'#c9873a'},{n:'Hund',r:DOG_RAR,got:!!d.dogGl,col:'#c9873a',gl:true}]});
    const ar=[],ag=[];
    for(let t=1;t<=MATS;t++)for(let sl=0;sl<SLOTS;sl++){let a;try{a=G.armorItem(t,sl);}catch(e){continue;}
      ar.push({n:a.name,r:rarArmor(t),got:!!d.armSeen[t+':'+sl],col:a.col});ag.push({n:a.name,r:rarArmor(t),got:!!d.armGl[t+':'+sl],col:a.col,gl:true});}
    out.push({id:'arm',name:'Rüstung',items:ar.concat(ag)});
    return out;
  }
  function pct(){let n=0,g=0,gn=0,gg=0;for(const c of book())for(const i of c.items){if(i.gl){gn++;if(i.got)gg++;}else{n++;if(i.got)g++;}}
    return{n,g,gn,gg,p:n?Math.floor(g/n*100):0};}
  const ESC=s=>G.esc(String(s));
  function tile(i){
    const bg=i.ic?'background-image:url('+i.ic+')':'background:'+(i.col||'#555');
    return'<div class="it r'+i.r+(i.got?'':' no')+(i.gl&&i.got?' gl':'')+'" title="'+ESC(RAR[i.r].name+(i.gl?', Glitzer':''))+'"><i style="'+bg+'"></i>'+(i.got||!i.gl?ESC(i.n):'???')+(i.gl&&i.got?'<b>*</b>':'')+'</div>';
  }
  function section(){
    const d=data(),P0=pct();
    let h=G.grp('Sammelbuch · '+P0.p+' % · Glitzer '+P0.gg+' von '+P0.gn);
    h+=G.row(P0.p>=100,G.swt(RAR[Math.max(0,d.best)].col),'Seltenheiten sammeln','<span class="rrBar"><i style="width:'+P0.p+'%"></i></span>'
      +P0.g+' von '+P0.n+' gefunden. Rahmenfarben: '+RAR.map((r,i)=>'<b class="cmq'+i+'" style="color:'+r.col+'">'+r.name+'</b>').join(' · ')+'.',
      G.act(d.show?'Funkeln aus':'Funkeln an','rar:show'));
    for(const c of book()){
      const nor=c.items.filter(i=>!i.gl),gl=c.items.filter(i=>i.gl);
      h+=G.grp(c.name+' ('+nor.filter(i=>i.got).length+'/'+nor.length+') · Glitzer ('+gl.filter(i=>i.got).length+'/'+gl.length+')');
      h+='<div class="rrBook">'+nor.map(tile).join('')+'</div>';
      if(gl.some(i=>i.got))h+='<div class="rrBook">'+gl.filter(i=>i.got).map(tile).join('')+'</div>';
    }
    h+=G.row(false,G.swt('#ffe58a'),'So findest du Glitzer','Neues Rüstungsteil anziehen: 1 zu '+Math.round(1/CFG.armorGl)+' · großer Boss: '+Math.round(CFG.bossGl*100)+' % für ein getragenes Teil · Begleiter schlüpft: 1 zu '+Math.round(1/CFG.cmpGl)+' · Hund: 1 zu '+Math.round(1/CFG.dogGl)+'. Beim Verschmelzen bleibt Glitzer erhalten.','');
    return h;
  }
  if(!G.tabExt('album',section))G.invTab({id:'sammelbuch',label:'Sammelbuch',render:section});
  /* Glitzer-Begleiter im Reiter „Tiere“ zeigen */
  G.tabExt('ctiere',()=>{const C=cmp();if(!C)return'';let L=[];try{L=C.list.filter(p=>p.gl);}catch(e){}
    const d=data();let h='';
    if(L.length){h+=G.grp('Glitzer-Begleiter · sie funkeln, wenn sie mitkommen');
      for(const p of L){const K=(C.KINDS||[]).find(k=>k.id===p.k);if(!K)continue;
        h+=G.row(C.active===p,'<span class="rrFr rr'+K.rar+' rrGl">'+G.ic(C.petUrl(p.k))+'</span>',K.name+' (Glitzer)'+(p.s?' +'+p.s:''),RAR[K.rar].name+(C.active===p?' · ist dabei':''),'');}}
    if(d.dogGl&&pets()&&pets().dog)h+=G.grp('Glitzer-Hund')+G.row(true,'<span class="rrFr rr'+DOG_RAR+' rrGl">'+G.swt('#c9873a')+'</span>','Dein Hund hat Glitzer-Fell',RAR[DOG_RAR].name,'');
    return h;});
  HOOK.shopAct.push((k,a)=>{if(k!=='rar')return false;if(a[1]==='show'){const d=data();d.show=!d.show;}return true;});

  if(G.achDef){
    G.achDef('rar_gl1','Funkel-Fund','Finde deine erste Glitzer-Variante',()=>data().gls>0||Object.keys(data().armGl).length>0||Object.keys(data().cmpGlK).length>0||data().dogGl,2);
    G.achDef('rar_half','Halbes Sammelbuch','Fülle das Sammelbuch zur Hälfte',()=>pct().p>=50,3);
  }

  G.shared.rarity={CFG,RAR,ARMOR_RAR,data,book,pct,rarArmor,section,wornGlitter,
    poll(){armorPoll();cmpPoll();dogPoll();bestPoll();},
    /* für Tests: Glitzer direkt setzen */
    setArmorGlitter(t,sl,on){const d=data();if(on===false)delete d.armGl[t+':'+sl];else{d.armGl[t+':'+sl]=1;d.armSeen[t+':'+sl]=1;}return true;}};
});
