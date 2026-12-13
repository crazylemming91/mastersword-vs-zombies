/* Mod „tageswerk“ (4.12., Wunsch des Erfinders: „dailys Quest“): Jeden Tag drei kleine Handwerks-Aufgaben.
   Eine zum Abbauen, eine zum Herstellen, eine bunte. Jede bringt Münzen und Handwerks-XP, alle drei zusammen einen Bonus
   (Runenerz und ein Edelstein). Wer an mehreren Tagen hintereinander alle drei schafft, baut eine Serie auf:
   Am 3. Tag gibt es ein Extra, am 7. Tag eine große Belohnung, danach beginnt die Woche von vorn (die Serie zählt weiter).
   Eigener Bereich im Reiter „Heute“ (unter den Tagesaufgaben aus mods/progress.js), kurz im Drei-Punkte-Menü.
   Getrennt von Tagesaufgaben (progress), Kapitel-Aufgaben (kapitel) und dem Gemeinschaftsziel (community).
   Startet, sobald man eine Spitzhacke hat. Alle Zahlen sind Vorschläge. Für Tests: G.shared.tageswerk */
MVZ.mod('tageswerk',function(G){
  'use strict';
  const {HOOK,P}=G,fmt=G.fmt;
  let nowFn=()=>new Date();
  const two=n=>String(n).padStart(2,'0');
  const dayOf=t=>t.getFullYear()+'-'+two(t.getMonth()+1)+'-'+two(t.getDate());
  const today=()=>dayOf(nowFn());
  const yesterday=()=>{const t=nowFn();return dayOf(new Date(t.getFullYear(),t.getMonth(),t.getDate()-1));};
  const MN=()=>G.shared.mining,HW=()=>G.shared.handwerk;
  const pick=()=>{try{const d=G.S.mods&&G.S.mods.mining;return d?d.pick:-1;}catch(e){return -1;}};

  /* ================= Aufgaben (Vorschlag) ================= */
  /* slot: 0 Abbauen, 1 Herstellen, 2 bunt. n darf eine Funktion der Spitzhacke sein */
  const POOL=[
    {id:'mine',slot:0,n:6,txt:'Baue {n} Erzbrocken ab'},
    {id:'rare',slot:0,n:2,ok:()=>pick()>=1,txt:'Baue {n} Gold- oder Kristallbrocken ab',tip:'Die wertvollen Brocken stehen weit weg vom Lager.'},
    {id:'find',slot:0,n:1,txt:'Finde {n} Fundstück beim Abbauen',tip:'Fundstücke gibt es mit etwas Glück bei jedem Brocken.'},
    {id:'craft',slot:1,n:5,txt:'Stelle {n} Dinge an der Werkbank her'},
    {id:'smelt',slot:1,n:3,txt:'Schmelze {n} Barren im Schmelzofen',tip:'Der Schmelzofen steht neben der Werkbank.'},
    {id:'place',slot:1,n:8,txt:'Setze {n} Steinblöcke',tip:'Bau-Modus: Taste G oder Knopf „Bauen“.'},
    {id:'pickkill',slot:2,n:5,txt:'Besiege {n} Zombies mit der Spitzhacke',tip:'Nimm die Spitzhacke in die Hand und schlag zu.'},
    {id:'scroll',slot:2,n:1,ok:()=>!!G.shared.scrolls&&!!HW()&&HW().level()>=2,txt:'Stelle {n} Schriftrolle an der Werkbank her'},
    {id:'wool',slot:2,n:2,ok:()=>!!G.shared.eggs&&(G.matCount('wolle')>0||!!(G.S.mods&&G.S.mods.handwerk&&G.S.mods.handwerk.seen&&G.S.mods.handwerk.seen.wolle)),txt:'Sammle {n} Wolle',tip:'Wolle gibt es von Schafen.'},
    {id:'cook',slot:2,n:1,ok:()=>!!G.shared.cookbook,txt:'Koche {n} Gericht am Herd im Haus'}];
  const BY={};for(const q of POOL)BY[q.id]=q;
  const REW={k:1,hx:10,bonusK:2,s3:1,s7:5};          // Münzen: k mal (40 + 20 mal Level), Handwerks-XP pro Aufgabe
  const coinsFor=k=>Math.round(k*(40+20*Math.max(1,G.S.level|0)));

  /* ================= Daten ================= */
  const DEF={day:'',qs:[],bonus:false,streak:0,best:0,last:'',total:0};
  function data(){const d=G.data('tageswerk',DEF);if(!Array.isArray(d.qs))d.qs=[];return d;}
  function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}h^=h>>>13;h=Math.imul(h,1274126177);h^=h>>>16;return h>>>0;}
  function choose(t){
    const out=[];
    for(let s=0;s<3;s++){
      const l=POOL.filter(q=>q.slot===s&&(!q.ok||q.ok()));
      if(!l.length)continue;
      l.sort((a,b)=>hash(t+'|'+a.id)-hash(t+'|'+b.id));
      out.push({id:l[0].id,n:l[0].n,p:0,got:false,told:false});
    }
    return out;
  }
  const active=()=>pick()>=0;
  function roll(){
    const d=data(),t=today();
    if(!active())return d;
    if(d.day!==t||!d.qs.length){
      const first=!d.day;d.day=t;d.qs=choose(t);d.bonus=false;
      if(!first&&G.state==='play')setTimeout(()=>G.toast('Neues Tageswerk! Drei neue Handwerks-Aufgaben im Inventar unter „Heute“.'),2500);
    }
    return d;
  }
  /* Serie: zählt Tage hintereinander, an denen alle drei geschafft wurden. Ein verpasster Tag setzt sie zurück. */
  function streakNow(){const d=data();return d.last===today()||d.last===yesterday()?d.streak:0;}
  const qText=q=>{const def=BY[q.id];return def?def.txt.replace('{n}',fmt(q.n)):'Aufgabe';};
  const done=q=>q.p>=q.n;

  /* ================= Zählen ================= */
  /* 13.12. Mehrspieler (mods/mp.js): Alle haben am selben Tag dieselben Aufgaben. Was ein Mitspieler in derselben Welt schafft, zählt bei allen mit.
     Die Belohnung holt sich jeder selbst im Inventar unter „Heute“. */
  let fromMp=false;
  (G.mpChans=G.mpChans||{}).tw=(x,from)=>{if(!x||x.day!==today()||!(x.n>0)||!BY[x.id])return;fromMp=true;try{count(x.id,Math.min(1e6,+x.n));}finally{fromMp=false;}};
  function count(id,n){
    if(!(n>0)||G.state==='menu')return;
    const d=roll();if(!active()||d.day!==today())return;
    if(!fromMp)try{const m=G.shared.mp;if(m&&m.online&&m.online())m.send('tw',{id,n,day:d.day});}catch(e){}
    for(const q of d.qs){
      if(q.id!==id||done(q))continue;
      q.p=Math.min(q.n,q.p+n);
      if(done(q)&&!q.told){q.told=true;G.SND.quest();G.toast('Tageswerk geschafft: '+qText(q)+'! Hol die Belohnung im Inventar unter „Heute“.');}
    }
  }
  /* Wolle und Kochen: nur der Zuwachs zählt */
  const L={S:null,w:0,c:0};
  const cooked=()=>{try{const c=G.shared.cookbook;const d=c&&c.data?c.data():null;let s=0;if(d&&d.cooked)for(const k in d.cooked)s+=+d.cooked[k]||0;return s;}catch(e){return 0;}};
  function poll(){
    if(L.S!==G.S){L.S=G.S;L.w=G.matCount('wolle');L.c=cooked();return;}
    const w=G.matCount('wolle');if(w>L.w)count('wool',w-L.w);L.w=w;
    const c=cooked();if(c>L.c)count('cook',c-L.c);L.c=c;
  }

  /* ================= Belohnung ================= */
  function gems(){const h=HW();return h?h.GEMS:[];}
  function claim(i){
    const d=roll(),q=d.qs[i];
    if(!q||q.got||!done(q))return false;
    const c=coinsFor(REW.k);
    if(G.S.coins+c>G.bagCap()+1e-6){G.toast('Deine Tasche ist zu voll. Gib erst Münzen aus.');G.SND.no();return false;}
    q.got=true;d.total=(d.total|0)+1;G.addCoins(c);
    if(HW())HW().addXp(REW.hx);
    let msg='Tageswerk: +'+fmt(c)+' Münzen'+(HW()?' und +'+REW.hx+' Handwerks-XP':'')+'.';
    if(!d.bonus&&d.qs.length>=3&&d.qs.every(x=>x.got)){d.bonus=true;msg=bonus(d);}
    G.SND.buy();G.toast(msg);
    return true;
  }
  function bonus(d){
    const t=today();
    d.streak=d.last===yesterday()?d.streak+1:d.last===t?d.streak:1;d.last=t;d.best=Math.max(d.best|0,d.streak);
    const parts=[],c=coinsFor(REW.bonusK);
    G.addCoins(c);parts.push(fmt(c)+' Münzen');
    G.mat('runenerz',1);parts.push('1 Runenerz');
    const gs=gems();if(gs.length){const g=gs[Math.floor(Math.random()*gs.length)];G.mat(g.id,1);parts.push('1 '+g.name);}
    const day=((d.streak-1)%7)+1;
    if(day===3){G.mat('runenerz',REW.s3);parts.push(REW.s3+' Runenerz extra (3. Tag)');}
    if(day===7){
      if(G.shared.forge){const w=Math.random()<.5?'wstein':'rstein';G.mat(w,1);parts.push('1 '+(w==='wstein'?'Waffenstein':'Rüstungsstein'));}
      else{const c7=coinsFor(REW.s7);G.addCoins(c7);parts.push(fmt(c7)+' Münzen extra');}
      try{const h=HW();if(h){const r=h.give('fossil');if(r)parts.push(r.name);}}catch(e){}
      G.banner('7 Tage Tageswerk!');
    }else G.banner('Tageswerk geschafft!');
    return'Alle drei geschafft! Bonus: '+parts.join(', ')+'. Serie: '+d.streak+(d.streak===1?' Tag':' Tage')+'.';
  }

  /* ================= Anzeige im Reiter „Heute“ ================= */
  G.css('.twBar{display:block;height:8px;max-width:300px;margin:4px 0 2px;background:#0c100d;border:2px solid #0b0f0c;border-radius:6px;overflow:hidden}.twBar i{display:block;height:100%;background:linear-gradient(90deg,#c98a3a,#f4c430)}'+
    '.twPips{display:flex;gap:4px}.twPips i{width:16px;height:16px;border-radius:5px;background:#2c3b31;border:2px solid #0b0f0c;display:flex;align-items:center;justify-content:center;font:700 10px var(--f-body);font-style:normal;color:#8d9a90}'+
    '.twPips i.on{background:#c98a3a;color:#10240a}.twPips i.big{width:22px}.twPips i.big.on{background:#f4c430}'+
    'body.touch .twPips i{width:13px;height:13px;font-size:9px}body.touch .twPips i.big{width:18px}');
  const bar=(p,n)=>'<span class="twBar"><i style="width:'+Math.round(Math.min(1,p/n)*100)+'%"></i></span>';
  function html(){
    try{
      const d=roll();
      let h=G.grp('Tageswerk · drei Handwerks-Aufgaben'+(G.touch?'':' · jede bringt '+fmt(coinsFor(REW.k))+' Münzen und '+REW.hx+' Handwerks-XP'));
      if(!active())return h+G.row(false,G.swt('#c98a3a'),'Das Tageswerk beginnt mit deiner ersten Spitzhacke','Die Spitzhacke gibt es an der Werkbank im Lager. Dann warten hier jeden Tag drei neue Aufgaben zum Abbauen und Herstellen.','');
      d.qs.forEach((q,i)=>{const def=BY[q.id]||{},ok=done(q);
        h+=G.row(q.got,G.swt(q.got?'#f4c430':ok?'#5fb03c':'#c98a3a'),qText(q),bar(q.p,q.n)+fmt(Math.floor(q.p))+' von '+fmt(q.n)+(def.tip&&!ok?' · '+def.tip:''),
          G.btn(q.got?'Abgeholt':ok?'Abholen':'Läuft noch','tw:q:'+i,0,q.got||!ok));});
      const got=d.qs.filter(q=>q.got).length,st=streakNow(),at=d.bonus?((st-1)%7)+1:(st%7);
      let pips='';for(let i=1;i<=7;i++)pips+='<i class="'+(i<=at?'on':'')+(i===3||i===7?' big':'')+'">'+(i===3||i===7?i:'')+'</i>';
      h+=G.row(d.bonus,G.swt(d.bonus?'#f4c430':'#8a5cf0'),'Bonus für alle drei: Runenerz und ein Edelstein',d.bonus?'Geschafft. Morgen gibt es neue Aufgaben.':got+' von 3 abgeholt','');
      h+=G.row(st>0,G.swt('#c98a3a'),st>0?'Serie: '+st+(st===1?' Tag':' Tage')+' hintereinander':'Noch keine Serie','Am 3. Tag gibt es Runenerz extra, am 7. Tag einen Verstärkungsstein und ein Fossil. Wer einen Tag auslässt, fängt wieder bei Tag 1 an.'+((d.best|0)>st?' Längste Serie: '+d.best+' Tage.':''),'<span class="twPips">'+pips+'</span>');
      return h;
    }catch(e){console.error('Mod-Fehler',e);return'';}
  }
  const where=G.tabExt('heute',html)?'heute':(G.invTab({id:'tageswerk',label:'Tageswerk',render:html}),'tageswerk');
  HOOK.shopAct.push((k,a)=>{if(k!=='tw')return false;if(a[1]==='q')claim(+a[2]);return true;});
  function menuLabel(){const d=roll();if(!active())return'Tageswerk';const w=d.qs.filter(q=>done(q)&&!q.got).length,g=d.qs.filter(q=>q.got).length;
    return w?'Tageswerk: '+w+' abholen':'Tageswerk '+g+' von '+d.qs.length;}
  (G.shared.uiMenuItems=G.shared.uiMenuItems||[]).push({id:'tageswerk',get label(){try{return menuLabel();}catch(e){return'Tageswerk';}},show:()=>active(),run(){G.openInv(where);}});

  /* ================= Zuhören ================= */
  try{const m=MN();if(m&&m.listen)m.listen((ev,a,b)=>{
    if(ev==='mine'){count('mine',1);if(a&&(a.kind==='gold'||a.kind==='kristall'))count('rare',1);}
    else if(ev==='place')count('place',1);
    else if(ev==='craft'){count('craft',b);if(a.grp==='ofen')count('smelt',b);if(a.grp==='rollen')count('scroll',b);}});}catch(e){}
  HOOK.kill.push((z,reward)=>{if(reward&&G.sel==='pick')count('pickkill',1);});
  let pollT=0;
  HOOK.start.push(()=>{L.S=null;roll();poll();});
  HOOK.update.push(dt=>{pollT-=dt;if(pollT<=0){pollT=1;roll();poll();}});

  if(G.achDef){
    G.achDef('tw_serie7','Fleißige Hände','Schaffe 7 Tage hintereinander das ganze Tageswerk',()=>(data().best|0)>=7,3);
    G.achDef('tw_30','Tagwerker','Hol 30 Tageswerk-Belohnungen ab',()=>(data().total|0)>=30,2);
  }

  G.shared.tageswerk={POOL,REW,data,roll,count,claim,html,choose,streakNow,coinsFor,where,
    setNow(f){nowFn=f||(()=>new Date());},get quests(){return roll().qs;},get day(){return roll().day;}};
});
