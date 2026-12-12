/* progress: Zombie-Lexikon (Sammelalbum), tägliche Truhe im Lager, Tagesaufgaben und Wiedergeburt.
   Alles hängt nur über Hooks am Kern, siehe MODS.md. Gespeichert wird in G.data('progress').
   Bezahlt wird nur mit Spielwährung. Für Tests und andere Mods: G.shared.progress (am Dateiende). */
MVZ.mod('progress',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G,fmt=G.fmt,clamp=G.clamp;

  /* ================= Werte ================= */
  /* vorgegeben */
  const STEPS=[10,100,1000],STEPS_ONCE=[1,3,10],ONCE={B1:1,KV:1,Z:1};   // Meilensteine je Sorte, für einmalige Gegner kleiner
  const STEP_COINS=[20,100,500],STEP_AP=[0,1,2];                        // Münzen (mal Münzen der Sorte) und Erfolgspunkte je Meilenstein
  const CORE=['N','E','M','G','T','Z'],FULL_AT=100,FULL_XP=.1;          // volles Lexikon: alle sechs je 100, dann +10 % XP
  const BIG_EVERY=7,BIG_MUL=3;                                          // jeder siebte Tag: große Truhe mit dreifachem Inhalt
  const REBIRTH_LV=100,STAR_MAX=10,STAR_DMG=.2,STAR_XP=.25,STAR_COINS=.1;
  const ALL_AP=1;                                                       // Bonus für alle drei Tagesaufgaben
  /* Vorschläge */
  const CX=19.5,CZ=63;                                                  // Platz der Truhe im Lager
  const HINT_R=2.3,HINT_LOOK=.7;                                        // Hinweis nur nah an der Truhe und nur, wenn man hinschaut
  const chestCoins=lv=>50+30*lv,CHEST_VAR=.2;                           // Münzen in der Truhe, 20 % mehr oder weniger
  const LOOT=[['brot',25],['steak',20],['pfeile',20],['rolle',15],['stein',12],['buch',4]];   // [Sorte, Gewicht]
  const FOOD_N=3,ARROW_N=20;
  const questXp=()=>Math.max(60,Math.round(G.xpNeed()*.25)),questCoins=()=>40+20*G.S.level;    // Belohnung je Tagesaufgabe
  const COIN_GOAL=[500,5000,15000,30000,50000,80000];                   // „Sammle Münzen“ je Welt
  const STRONG=['N','E','M','G','T','T'],PLURAL={N:'Normalozombies',E:'Neidzombies',M:'Mannfreds',G:'Geisterzombies',T:'Big Zombies'};
  const zeroCoins=t=>Math.max(5,Math.round((t.xp||0)/5));               // Meilenstein-Münzen für Sorten, die selbst keine Münzen geben

  const int=v=>Math.max(0,Math.floor(+v||0));
  const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const has=n=>!!G.shared[n];
  const modData=n=>(G.S.mods&&G.S.mods[n])||null;                       // fremde Daten nur lesen, nie über G.data holen
  const api={rng:Math.random};
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Lexikon: Texte ================= */
  const ORDER=['N','E','M','G','T','Z','O','S','P','K','B1','KV'];
  const INFO={
    N:{wo:'in Welt 1',b:'Er kann nichts Besonderes. Dafür kommen sehr viele von ihm.',t:'Ein Treffer am Kopf macht anderthalbmal so viel Schaden. Nur er lässt Zauberbücher fallen.'},
    E:{wo:'in Welt 2',b:'Er wirft dein Schwert weg. Dann kämpfst du nur noch mit deiner Stärke.',t:'Triff ihn mit dem Bogen, bevor er bei dir ist, oder weich aus. Dein Schwert liegt danach ganz in der Nähe.'},
    M:{wo:'in Welt 3',b:'Er erzählt einen Witz. Du lachst ein paar Sekunden und kannst nichts tun.',t:'Sein Witz wirkt nur 6 Blöcke weit und nicht durch Mauern. Bleib auf Abstand und nimm den Bogen.'},
    G:{wo:'in Welt 4',b:'Er wird immer wieder 10 Sekunden lang unsichtbar.',t:'Auch unsichtbar kannst du ihn treffen. Merk dir, wo er stand, und schlag einfach zu.'},
    T:{wo:'in Welt 5',b:'Er ist größer als die anderen und hält sehr viel aus.',t:'Er kann nichts Besonderes. Nimm deine stärkste Waffe und ziel auf den Kopf.'},
    Z:{wo:'in Welt 6',b:'Er ist dreimal so groß wie du und ruft Big Zombies zu Hilfe.',t:'Er ist langsam, und es helfen ihm höchstens drei Big Zombies. Besiege erst die Helfer, dann ihn.'},
    O:{wo:'Er taucht selten auf, in jeder Welt.',b:'Er trägt einen Geldsack und läuft vor dir weg. Nach 75 Sekunden ist er verschwunden.',t:'Er tut dir nichts, und jeder Treffer lässt Gold fallen. Mit dem Bogen erwischst du ihn auch von Weitem.',g:'In späteren Welten hält er mehr aus.'},
    S:{wo:'Er taucht plötzlich auf, in jeder Welt.',b:'Er rennt auf dich zu und schreit. Du kannst dich kurz nicht bewegen, und um dich herum erscheinen Zombies.',t:'Er hält wenig aus. Besiege ihn, bevor er bei dir ist, am besten mit dem Bogen.',g:'In späteren Welten ist er stärker.'},
    P:{wo:'bei den Zombie-Häusern',b:'Er hält Abstand und spuckt von Weitem.',t:'Mauern stoppen die Spucke, ein Schild blockt sie. Zerstöre das Zombie-Haus, dann kommen keine neuen.',g:'In späteren Welten ist er stärker.'},
    K:{wo:'nachts bei Zombie-Leichen',b:'Es steht nachts aus einer Zombie-Leiche auf und ist schneller als ein Zombie.',t:'Es hält weniger aus als der Zombie, aus dem es entstand. Am Morgen zerfällt es zu Staub.',g:'Die Werte gelten für ein Skelett aus einem Normalozombie.'},
    B1:{wo:'in Welt 2, wenn alle Spawner zerstört sind',b:'Der erste Bruder des Haupt-Zombies. Er wirft Leichen und macht später Giftwolken.',t:'Er ist sehr langsam. Bleib in Bewegung und geh aus den roten Kreisen und den Giftwolken.',g:'Er wird stärker, wenn du stärker wirst.'},
    KV:{wo:'Er kommt, wenn du 4 Zombie-Schriftrollen kombinierst.',b:'Er flieht dreimal im Nebel in eine andere Welt und ruft Zombies.',t:'Erst nach dem dritten Sprung kannst du ihn besiegen. Folge ihm durch die Portale.',g:'Er wird stärker, wenn du stärker wirst.'}};
  const INFO_X={wo:'irgendwo in den Welten',b:'Über diesen Gegner ist noch wenig bekannt.',t:'Probier aus, was gegen ihn hilft.'};
  const info=k=>INFO[k]||INFO_X;api.INFO=INFO;   // andere Mods tragen eigene Texte ein (mods/weltzombies.js)

  /* Werte der Sorten so, wie sie beim Laden sind. Manche Mods ändern sie später je Welt (Spucker) oder je Kampf (Butterbirne). */
  const BASE={};
  function base(k){
    if(BASE[k])return BASE[k];
    const t=G.ZT[k];if(!t)return null;
    return BASE[k]={name:t.name||k,hp:+t.hp||0,dmg:+t.dmg||0,xp:+t.xp||0,coins:+t.coins||0};
  }
  for(const k in G.ZT)base(k);
  function types(){const out=[];for(const k of ORDER)if(G.ZT[k])out.push(k);for(const k in G.ZT)if(out.indexOf(k)<0)out.push(k);return out;}
  const steps=k=>ONCE[k]?STEPS_ONCE:STEPS;
  const coinBase=k=>{const b=base(k);return b?(b.coins>0?b.coins:zeroCoins(b)):5;};
  const stepCoins=(k,i)=>Math.round(STEP_COINS[i]*coinBase(k));

  /* ================= Daten ================= */
  let cache=null;
  function data(){
    const S=G.S;
    if(cache&&S.mods&&S.mods.progress===cache)return cache;      // G.data legt jedes Mal ein neues Objekt an, deshalb merken
    const d=cache=G.data('progress',{});
    if(!isObj(d.kills))d.kills={};
    if(!isObj(d.got))d.got={};
    if(!isObj(d.chest))d.chest={};
    const c=d.chest;if(typeof c.last!=='string')c.last='';c.streak=int(c.streak);c.best=int(c.best);c.n=int(c.n);
    if(typeof d.day!=='string')d.day='';
    d.quests=Array.isArray(d.quests)?d.quests.filter(q=>isObj(q)&&QBY[q.id]):[];
    for(const q of d.quests){q.n=Math.max(1,+q.n||1);q.p=Math.max(0,+q.p||0);q.got=!!q.got;q.told=!!q.told;}
    d.bonus=!!d.bonus;
    d.stars=Math.min(STAR_MAX,int(d.stars));
    if(!isObj(d.stash))d.stash={};
    return d;
  }

  /* ================= Belohnungen geben ================= */
  const L={S:null};                                             // letzte Zählerstände für die Tagesaufgaben
  /* Gibt Münzen nur, wenn alle in die Tasche passen. Sonst bleibt alles, wie es war, und die Belohnung wartet. */
  function tryCoins(n){
    if(!(n>0))return true;
    const S=G.S,c=S.coins,e=S.earned;
    G.addCoins(n);
    if(S.coins-c>=n-.5){if(L.S===S)L.earned+=n;return true;}     // eigene Belohnungen zählen nicht für „Sammle Münzen“
    S.coins=c;S.earned=e;return false;
  }
  const bagFull=()=>{G.toast('Deine Tasche ist zu voll für diese Belohnung. Gib erst Münzen aus oder kauf im Shop eine größere Tasche.');G.SND.no();};
  const apTxt=n=>n+(n===1?' Erfolgspunkt':' Erfolgspunkte');
  function rewardTxt(coins,xp,ap){const p=[];if(coins>0)p.push(fmt(coins)+' Münzen');if(xp>0)p.push(fmt(xp)+' XP');if(ap>0)p.push(apTxt(ap));return p.length>1?p.slice(0,-1).join(', ')+' und '+p[p.length-1]:p[0]||'';}

  /* ================= Lexikon: zählen ================= */
  const pages=()=>{const d=data();let n=0;for(const k in G.ZT)if(d.kills[k]>0)n++;return n;};
  const fullCount=()=>{const d=data();let n=0;for(const k of CORE)if(d.kills[k]>=FULL_AT)n++;return n;};
  const isFull=()=>fullCount()>=CORE.length;
  function addKill(k,n){
    const d=data(),b=base(k),name=b?b.name:k,wasFull=isFull(),before=int(d.kills[k]),now=before+Math.max(1,int(n));
    d.kills[k]=now;
    if(before===0&&G.ZT[k])G.toast('Neue Seite im Lexikon: '+name+'!');
    const st=steps(k);
    for(let i=0;i<st.length;i++)if(before<st[i]&&now>=st[i]){G.toast('Lexikon: '+fmt(st[i])+'-mal '+name+' besiegt! Im Inventar wartet eine Belohnung.');G.SND.quest();}
    if(!wasFull&&isFull()){G.banner('Lexikon voll!');G.toast('Dein Lexikon ist voll! Du bekommst ab jetzt für immer 10 % mehr XP.');G.SND.level();}
    return now;
  }
  /* Nächster Meilenstein einer Sorte: i ist seine Nummer (3: alle abgeholt), ready: kann abgeholt werden */
  function stepOf(k){const d=data(),st=steps(k),i=Math.min(st.length,int(d.got[k])),have=int(d.kills[k]);return{i,have,need:st[i]||0,ready:i<st.length&&have>=st[i],coins:i<st.length?stepCoins(k,i):0,ap:i<st.length?STEP_AP[i]:0};}
  function reward(k){
    if(!G.ZT[k])return false;
    const d=data(),s=stepOf(k);
    if(!s.ready)return false;
    if(!tryCoins(s.coins)){bagFull();return false;}
    d.got[k]=s.i+1;if(s.ap)G.S.ap+=s.ap;
    G.SND.buy();G.toast('Lexikon-Belohnung: +'+rewardTxt(s.coins,0,s.ap)+'.');
    return{coins:s.coins,ap:s.ap,step:s.need};
  }
  HOOK.kill.push((z,won)=>{
    if(!won||!z||!z.t||!z.t.k)return;
    const k=z.t.k;
    if(k==='KV'&&!(z.t.xp>0)&&!(z.t.coins>0))return;              // Kevin ist nur geflohen, nicht besiegt
    addKill(k,1);
  });

  /* ================= Lexikon: Bilder ================= */
  const rgb=c=>'rgb('+Math.round(clamp(c[0],0,1)*255)+','+Math.round(clamp(c[1],0,1)*255)+','+Math.round(clamp(c[2],0,1)*255)+')';
  const K='#0d0d0d',WH='#f3f0e2',RED='#f0241c',GOLD='#f4c430',YEL='#f7e24c';
  /* Brustbild auf 24 mal 24 Pixeln: Kopf x 6 bis 17, y 2 bis 13. Jede Sorte malt Augen, Mund und ihr Erkennungszeichen. */
  const eyes=(p,c,y)=>{p(8,y||6,3,3,c);p(13,y||6,3,3,c);};
  const FACE={
    _(p){eyes(p,K);p(9,11,6,1,'#1f4a18');p(11,11,1,1,WH);},
    E(p){FACE._(p);p(15,2,3,3,YEL);p(6,10,2,4,YEL);p(5,18,4,3,YEL);p(14,20,5,3,YEL);p(1,19,3,2,YEL);},
    M(p){eyes(p,K,5);p(8,9,8,3,WH);p(8,10,8,1,K);const d='#24661f';p(6,2,3,3,d);p(16,10,2,4,d);p(5,17,4,4,d);p(13,20,6,3,d);p(20,18,3,2,d);},
    G(p){eyes(p,RED);p(10,11,4,1,'#1a4d2e');},
    T(p,c){p(5,1,14,13,rgb(c.head));p(3,15,18,9,rgb(c.body));p(0,16,3,8,rgb(c.arm));p(21,16,3,8,rgb(c.arm));p(7,5,4,4,K);p(13,5,4,4,K);p(8,11,8,1,'#1f4a18');p(11,11,2,1,WH);},
    Z(p){eyes(p,RED);p(8,11,8,2,'#0f240d');p(9,11,1,2,WH);p(11,11,1,2,WH);p(13,11,1,2,WH);p(15,11,1,1,WH);p(6,1,12,2,GOLD);p(6,0,2,1,GOLD);p(11,0,2,1,GOLD);p(16,0,2,1,GOLD);},
    O(p,c){p(3,5,3,3,rgb(c.arm));p(18,5,3,3,rgb(c.arm));eyes(p,YEL);p(9,7,1,2,K);p(14,7,1,2,K);p(9,11,6,1,K);p(18,14,5,6,'#b8904d');p(19,16,2,2,GOLD);},
    S(p){eyes(p,K,5);p(9,6,1,1,WH);p(14,6,1,1,WH);p(9,10,6,4,K);p(10,10,1,1,WH);p(13,10,1,1,WH);p(11,12,2,2,'#c7282f');p(6,1,12,2,'#241c33');p(7,18,10,1,'#dbe5e5');p(7,20,10,1,'#dbe5e5');},
    P(p){eyes(p,K);p(10,10,4,2,K);p(11,12,2,4,'#b8f52a');p(11,16,2,1,'#dcff7a');},
    K(p){p(7,5,4,4,K);p(13,5,4,4,K);p(11,9,2,2,K);p(8,11,8,2,K);for(let i=0;i<4;i++)p(8+i*2,11,1,2,WH);for(let i=0;i<3;i++)p(5,17+i*2,14,1,'#ebe6cf');p(11,16,2,8,'#ebe6cf');},
    B1(p){eyes(p,RED);p(9,7,1,1,YEL);p(14,7,1,1,YEL);p(7,5,4,1,'#21122e');p(13,5,4,1,'#21122e');p(8,11,8,2,K);p(9,10,1,2,WH);p(14,10,1,2,WH);const b='#e0d6b3';p(3,2,3,4,b);p(18,2,3,4,b);p(2,0,2,3,b);p(20,0,2,3,b);p(10,17,4,3,'#dba826');p(11,18,2,1,'#eb1a29');},
    KV(p){const c='#2157d9',c2='#14389c';p(6,1,12,3,c);p(5,4,14,1,c2);p(8,6,3,3,YEL);p(13,6,3,3,YEL);p(9,7,1,2,K);p(14,7,1,2,K);p(8,11,8,2,'#17330f');p(9,11,2,1,WH);p(13,11,2,1,WH);
      p(10,17,1,6,WH);p(11,19,1,2,WH);p(12,18,1,1,WH);p(13,17,1,1,WH);p(12,21,1,1,WH);p(13,22,1,1,WH);}};
  const imgCache={};
  function bust(k,known){
    const key=k+(known?'':'?');if(imgCache[key]!==undefined)return imgCache[key];
    let url='';
    try{
      const cv=document.createElement('canvas');cv.width=cv.height=24;const x=cv.getContext('2d');
      const p=(x0,y0,w,h,c)=>{x.fillStyle=c;x.fillRect(x0,y0,w,h);};
      if(known){
        const c=G.ZCOLS[k]||G.ZCOLS.N;
        if(k==='G')x.globalAlpha=.72;
        p(4,16,16,8,rgb(c.body));p(1,17,3,7,rgb(c.arm));p(20,17,3,7,rgb(c.arm));
        p(9,14,6,2,rgb([c.head[0]*.72,c.head[1]*.72,c.head[2]*.72]));
        p(6,2,12,12,rgb(c.head));
        x.globalAlpha=1;
        (FACE[k]||FACE._)(p,c);
      }else{
        const g1='#3a4540',g2='#4a5650',q='#8d978a';
        p(4,16,16,8,g1);p(1,17,3,7,g1);p(20,17,3,7,g1);p(9,14,6,2,g1);p(6,2,12,12,g2);
        p(9,4,6,2,q);p(13,6,2,2,q);p(11,8,3,2,q);p(11,11,2,2,q);                    // Fragezeichen
      }
      url=cv.toDataURL();
    }catch(e){url='';}
    return imgCache[key]=url;
  }
  const CHEST_ROWS=["........",".dddddd.","dWWWWWWd","dWwwwwWd","gggGGggg","dWWGGWWd","dWWWWWWd","dddddddd"];
  const chestIcon=big=>G.sprite(big?'pgChestBig':'pgChest',CHEST_ROWS,big?{d:'#8a6200',W:'#f4c430',w:'#d39f17',g:'#fff1a8',G:'#b03a2e'}:{d:'#5f3c1f',W:'#a9783f',w:'#8a5a2c',g:'#f4c430',G:'#fff1a8'});

  /* ================= Datum, Truhe und Serie ================= */
  const two=n=>String(n).padStart(2,'0');
  function deviceDay(){const n=new Date();return n.getFullYear()+'-'+two(n.getMonth()+1)+'-'+two(n.getDate());}
  api.today=deviceDay;                                            // Tests überschreiben das: G.shared.progress.today=()=>'2026-11-23'
  function today(){let t='';try{t=String(api.today());}catch(e){}return /^\d{4}-\d\d-\d\d$/.test(t)?t:deviceDay();}
  function dayNum(s){const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||'');return m?Math.round(Date.UTC(+m[1],+m[2]-1,+m[3])/864e5):NaN;}
  function dayStr(n){const t=new Date(n*864e5);return t.getUTCFullYear()+'-'+two(t.getUTCMonth()+1)+'-'+two(t.getUTCDate());}
  const dayDe=s=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||'');return m?(+m[3])+'.'+(+m[2])+'.'+m[1]:s;};
  /* Stand der Truhe: ready heute noch zu, streak laufende Serie, next Serie nach dem nächsten Öffnen, big nächste Truhe ist groß */
  function chest(){
    const c=data().chest,t=today(),gap=dayNum(t)-dayNum(c.last),ready=c.last!==t;
    const streak=gap===0||gap===1?c.streak:0,next=ready?(gap===1?c.streak+1:1):c.streak+1;
    return{ready,streak,next,big:ready&&next%BIG_EVERY===0,wasBig:!ready&&c.streak>0&&c.streak%BIG_EVERY===0,last:c.last,best:c.best,opened:c.n,today:t};
  }
  function lootChoices(){
    const S=G.S,out=[];
    for(const e of LOOT){
      if(e[0]==='pfeile'&&S.arrows[arrowKind()]>=999)continue;
      if(e[0]==='rolle'&&!(has('scrolls')&&G.shared.scrolls.add&&G.shared.scrolls.KINDS))continue;
      if(e[0]==='stein'&&!has('forge'))continue;
      if(e[0]==='buch'&&S.books.every(b=>b))continue;
      out.push(e);}
    return out;
  }
  const arrowKind=()=>reach()>=4?2:reach()>=2?1:0;                // Holz, ab Welt 3 Eisen, ab Welt 5 Diamant
  const ARROW_NAME=['Holzpfeile','Eisenpfeile','Diamantpfeile'],ARROW_COL=['#c9a36a','#d5dadd','#6fe6ee'];
  function rollLoot(mul){
    const list=lootChoices(),r=()=>clamp(+api.rng()||0,0,.999999);let sum=0;for(const e of list)sum+=e[1];
    let v=r()*sum,kind=list.length?list[list.length-1][0]:'';for(const e of list){v-=e[1];if(v<0){kind=e[0];break;}}
    const S=G.S;
    if(kind==='brot'||kind==='steak'){
      const n=FOOD_N*mul,got=G.giveFood(kind,n,true),f=G.FOODS[kind];
      for(let i=got;i<n;i++)G.dropItem(CX,CZ+1.5,{k:'food',id:kind});
      return{kind,n,icon:G.ic(G.foodIcon(kind)),txt:n+' × '+f.name,note:got<n?(got?'Nicht alles passt in deine Leiste. ':'In deiner Leiste ist kein Platz. ')+(n-got)+' × '+f.name+' liegt vor der Truhe.':''};}
    if(kind==='pfeile'){const a=arrowKind(),n=Math.min(ARROW_N*mul,999-S.arrows[a]);S.arrows[a]+=n;G.resetSig();return{kind,n,icon:G.swt(ARROW_COL[a]),txt:n+' '+ARROW_NAME[a],note:S.bow<0?'Einen Bogen dazu gibt es im Shop.':''};}
    if(kind==='rolle'){const ks=G.shared.scrolls.KINDS,k=ks[Math.floor(r()*ks.length)];G.shared.scrolls.add(k.id,1,mul);return{kind,n:mul,icon:G.swt(k.col),txt:mul+' × '+k.name,note:'Du benutzt sie im Inventar unter „Schriftrollen“.'};}
    if(kind==='stein'){const w=r()<.5,id=w?'wstein':'rstein';G.mat(id,mul);return{kind,n:mul,icon:G.swt(w?'#ff7a3c':'#4fc3f7'),txt:mul+' × '+(w?'Waffenstein':'Rüstungsstein'),note:'Damit verstärkst du im Inventar unter „Verstärken“.'};}
    if(kind==='buch'){const miss=[];S.books.forEach((b,i)=>{if(!b)miss.push(i);});const i=miss[Math.floor(r()*miss.length)],b=(G.BOOKS&&G.BOOKS[i])||{name:'Zauberbuch',t:''};S.books[i]=true;return{kind,n:1,icon:G.swt('#8a5cf0'),txt:b.name,note:b.t};}
    return null;
  }
  function openChest(){
    const d=data(),c=d.chest,st=chest();
    if(!st.ready){G.toast('Die Truhe ist für heute leer. Morgen liegt wieder etwas drin.');return false;}
    const big=st.big,mul=big?BIG_MUL:1;
    const coins=Math.max(5,Math.round(chestCoins(G.S.level)*(1-CHEST_VAR+2*CHEST_VAR*clamp(+api.rng()||0,0,1))/5)*5)*mul;
    if(!tryCoins(coins)){G.toast('In deiner Tasche ist kein Platz für die '+fmt(coins)+' Münzen aus der Truhe. Gib erst Münzen aus oder kauf im Shop eine größere Tasche.');G.SND.no();return false;}
    c.streak=st.next;c.last=st.today;c.n++;c.best=Math.max(c.best,c.streak);
    const item=rollLoot(mul),res={ok:true,big,coins,item,streak:c.streak};
    if(!(G.SND.chest&&G.SND.chest(big?2:1))){G.SND.quest();[660,880,1320].forEach((f,i)=>setTimeout(()=>G.beep(f,.16,'triangle',.05),120+i*110));}
    G.puff(CX,1.3,CZ,[1,.85,.3],big?34:16);
    sync();G.save();
    if(G.state==='play')showWin(res);else G.toast((big?'Große Truhe':'Truhe')+': +'+fmt(coins)+' Münzen'+(item?' und '+item.txt:'')+'.');
    return res;
  }

  /* ================= Fenster der Truhe ================= */
  let win=null,winOpen=false,winT=0;
  function showWin(r){
    if(!win){
      win=document.createElement('div');win.id='pgWin';win.className='overlay';win.hidden=true;
      win.innerHTML='<div class="panel"><div class="pgi" id="pgWinI"></div><h2 id="pgWinT"></h2><div class="pgl" id="pgWinL"></div><p class="sub" id="pgWinS"></p><div class="btns"><button type="button" class="big" id="pgWinOk">Weiter</button></div></div>';
      document.body.appendChild(win);
      win.querySelector('#pgWinOk').addEventListener('click',()=>{if(performance.now()-winT>250)closeWin();});
    }
    const left=BIG_EVERY-r.streak%BIG_EVERY;
    win.querySelector('#pgWinI').style.backgroundImage='url('+chestIcon(r.big)+')';
    win.querySelector('#pgWinT').textContent=r.big?'Große Truhe! Alles dreifach!':'Tägliche Truhe';
    win.querySelector('#pgWinL').innerHTML='<div><i class="coin">1</i><b>+'+fmt(r.coins)+' Münzen</b></div>'+(r.item?'<div>'+r.item.icon+'<b>+'+r.item.txt+'</b></div>'+(r.item.note?'<small>'+G.esc(r.item.note)+'</small>':''):'');
    win.querySelector('#pgWinS').textContent='Serie: Tag '+r.streak+'. '+(left===1?'Morgen gibt es die große Truhe!':(r.big?'Die nächste große Truhe gibt es in '+BIG_EVERY+' Tagen.':'Noch '+left+' Tage bis zur großen Truhe.')+' Komm morgen wieder.');
    win.hidden=false;winOpen=true;winT=performance.now();
    G.setState('modal');
  }
  function closeWin(){
    if(!winOpen)return false;
    winOpen=false;if(win)win.hidden=true;
    if(G.state==='modal')G.setState('play');
    return true;
  }
  document.addEventListener('keydown',e=>{
    if(!winOpen||e.repeat||performance.now()-winT<250)return;
    if(e.code==='Escape'||e.code==='Enter'||e.code==='Space'||e.code==='KeyE'||e.code==='KeyF'){e.preventDefault();closeWin();}
  });
  document.addEventListener('contextmenu',e=>{if(winOpen)e.preventDefault();});   // der Rechtsklick, der die Truhe öffnet, soll kein Browser-Menü aufklappen

  /* ================= Truhe im Lager ================= */
  let cs={ready:false,big:false,wasBig:false,streak:0};            // gemerkter Stand fürs Zeichnen und für den Hinweis
  let sparkT=0,helloT=-1;
  const IT={id:'progress-chest',x:-999,z:CZ,r:HINT_R,txt:'',tt:'',use(){if(cs.ready)openChest();else G.openInv('heute');}};
  let itSig='';
  function sync(){
    cs=chest();
    const sig=cs.ready+'|'+cs.big;
    if(sig!==itSig){itSig=sig;const t=cs.ready?(cs.big?'Große Truhe öffnen':'Truhe öffnen'):'Truhe ansehen';IT.txt='Rechtsklick: '+t;IT.tt='Antippen: '+t;}
  }
  HOOK.interact.push(()=>[IT]);
  /* Die Nachbarn im Lager: Shop (Kern), Zauberer und Signalhorn. Wahr, wenn der Kern für einen von ihnen gerade einen Hinweis zeigen würde
     (gleiche Regel wie im Kern: in Reichweite und entweder ganz nah oder im Blick). */
  const sees=(x,z,r,fx,fz)=>{const dx=x-P.x,dz=z-P.z,d=Math.hypot(dx,dz);return d<=r&&(d<=1.6||(dx*fx+dz*fz)/d>=.35);};
  function neighbour(fx,fz){
    if(sees(22,58.6,4.6,fx,fz))return true;
    const wz=G.shared.wizard;if(wz&&sees(wz.X===undefined?16:wz.X,wz.Z===undefined?60.6:wz.Z,3.2,fx,fz))return true;
    const df=G.shared.defense,h=df&&df.ROUNDS&&df.ROUNDS[G.S.world]?df.horn:null;if(h&&sees(h.x,h.z,h.r||3.4,fx,fz))return true;
    return false;
  }
  const noL=()=>!!(G.W&&G.W.noLager); /* 5.12.: nicht auf der Party-Insel (kein Lager) */
  HOOK.solids.push(add=>{if(!noL())add(CX-.8,CZ-.6,CX+.8,CZ+.6,1.75);});
  const hx=G.hex;
  HOOK.stat.push(m=>{if(noL())return;
    const B=(x0,y0,z0,x1,y1,z1,c)=>m.box(null,CX+x0,y0,CZ+z0,CX+x1,y1,CZ+z1,c);
    B(-1.15,0,-.95,1.15,.1,.95,hx('#5f6468'));B(-1,.1,-.8,1,.18,.8,hx('#a3a9ae'));                       // Sockel
    const po=hx('#7a4f2a'),po2=hx('#5f3c1f');
    for(const sx of[-1,1])for(const sz of[-1,1]){B(sx*.9-.07,.18,sz*.7-.07,sx*.9+.07,2.25,sz*.7+.07,po);B(sx*.9-.1,.18,sz*.7-.1,sx*.9+.1,.34,sz*.7+.1,po2);}
    B(-1.02,2.12,-.8,1.02,2.25,-.66,po2);B(-1.02,2.12,.66,1.02,2.25,.8,po2);
    const r1=hx('#7b4fc9'),r2=hx('#f4c430');                                                              // Dach, lila und gold gestreift
    for(let i=0;i<6;i++)B(-1.2+i*.4,2.25,-1,-1.2+(i+1)*.4,2.4,1,i%2?r2:r1);
    B(-.8,2.4,-.62,.8,2.55,.62,hx('#6a40b4'));B(-.4,2.55,-.3,.4,2.68,.3,r1);B(-.11,2.68,-.11,.11,2.9,.11,r2);
  });
  const lit=(c,k)=>{const Li=MOD.light,q=k||1;return[c[0]*q/Math.max(.35,Li[0]),c[1]*q/Math.max(.35,Li[1]),c[2]*q/Math.max(.35,Li[2])];};
  const WOOD=[.54,.35,.17],WOOD2=[.66,.47,.25],DARK=[.3,.19,.1],GOLD_C=[.96,.77,.19],GLOW=[1,.9,.42];
  HOOK.render.push((dyn,dynT)=>{
    const dx=P.x-CX,dz=P.z-CZ;if(dx*dx+dz*dz>8100||noL())return;
    const t=G.time,ready=cs.ready,big=ready?cs.big:cs.wasBig,s=big?1.22:1;
    let hop=0,rock=0;
    if(ready){const ph=t%2.2;if(ph<.75){const k=1-ph/.75;rock=Math.sin(ph*30)*.11*k;hop=Math.abs(Math.sin(ph*15))*.09*k;}}
    const m=M.mul(M.tr(CX,.18+hop,CZ),M.rz(rock));
    const body=big?[.93,.7,.16]:WOOD,lidC=big?[.99,.82,.3]:WOOD2,band=ready?lit(big?[1,.96,.7]:GOLD_C):(big?[1,.96,.7]:GOLD_C);
    const b=(mm,x0,y0,z0,x1,y1,z1,c)=>dyn.box(mm,x0*s,y0*s,z0*s,x1*s,y1*s,z1*s,c);
    b(m,-.55,0,-.36,.55,.48,.36,body);b(m,-.57,0,-.38,.57,.07,.38,DARK);
    for(const x of[-.4,.28])b(m,x,.07,-.375,x+.12,.48,.375,band);
    const lm=ready?M.mul(m,M.tr(0,.48*s,-.38*s)):M.mul(m,M.mul(M.tr(0,.48*s,-.38*s),M.rx(-1.9)));       // offen: Deckel nach hinten geklappt
    b(lm,-.57,0,0,.57,.2,.76,lidC);b(lm,-.5,.2,.07,.5,.29,.69,lidC);
    for(const x of[-.4,.28])b(lm,x,0,-.015,x+.12,.3,.775,band);
    if(ready){b(m,-.09,.33,.36,.09,.56,.42,band);b(m,-.025,.39,.42,.025,.47,.432,[.1,.08,.05]);}
    else b(m,-.5,.42,-.31,.5,.485,.31,[.1,.07,.05]);
    if(ready){
      const pu=.5+.5*Math.sin(t*4),g=lit(GLOW);
      dynT.box(null,CX-.72*s,.18,CZ-.52*s,CX+.72*s,.18+.95*s,CZ+.52*s,g,.1+.1*pu);
      dynT.box(null,CX-.07,2.9,CZ-.07,CX+.07,11,CZ+.07,g,.25+.2*pu);                          // Lichtstrahl über dem Dach: von Weitem zu sehen
    }
  });

  /* ================= Tagesaufgaben ================= */
  /* Bis in welche Welt der Spieler gerade kommt: sein Level muss reichen, und er muss schon einmal dort gewesen sein */
  function reach(){
    const S=G.S,lv=G.WORLD_LV||[1];let r=0;
    for(let i=1;i<lv.length;i++){if(S.level<lv[i]||!S['visited'+(i+1)])break;r=i;}
    return r;
  }
  const POOL=[
    {id:'kills',n:40,txt:q=>'Besiege '+q.n+' Zombies'},
    {id:'spawner',n:3,txt:q=>'Zerstöre '+q.n+' Spawner'},
    {id:'head',n:10,txt:q=>'Besiege '+q.n+' Zombies mit einem Kopftreffer',tip:'Ziel beim letzten Schlag auf den Kopf.'},
    {id:'coins',n:r=>COIN_GOAL[Math.min(r,COIN_GOAL.length-1)],txt:q=>'Sammle '+fmt(q.n)+' Münzen',tip:'Es zählt alles, was du aufsammelst und verdienst.'},
    {id:'combo',n:10,txt:q=>'Schaffe eine Serie von '+q.n,tip:'Besiege den nächsten Zombie immer innerhalb von 8 Sekunden.'},
    {id:'nohit',n:10,txt:q=>'Besiege '+q.n+' Zombies am Stück, ohne getroffen zu werden'},
    {id:'level',n:1,txt:()=>'Steige ein Level auf'},
    {id:'mini',n:3,txt:q=>'Erledige '+q.n+' kleine Aufgaben',tip:'Die kleine Aufgabe steht in der Aufgaben-Tafel.'},
    {id:'strong',n:15,ok:r=>r>=1,k:r=>STRONG[Math.min(r,STRONG.length-1)],txt:q=>'Besiege '+q.n+' '+(PLURAL[q.k]||'starke Zombies')},
    {id:'bow',n:10,ok:()=>G.S.bow>=0,txt:q=>'Besiege '+q.n+' Zombies mit dem Bogen'},
    {id:'skel',n:5,ok:()=>has('corpses'),txt:q=>'Besiege '+q.n+' Skelette',tip:'Skelette stehen nachts aus Zombie-Leichen auf.'},
    {id:'fish',n:5,ok:()=>{const m=modData('fishing');return has('fishing')&&!!m&&m.rod>=0;},txt:q=>'Fange '+q.n+' Fische',tip:'Mit der Angel am Wasser.'},
    {id:'block',n:10,ok:()=>{const m=modData('shield');return has('shield')&&!!m&&m.own>=0;},txt:q=>'Blocke '+q.n+' Angriffe mit dem Schild'},
    {id:'bake',n:3,ok:()=>has('house'),txt:q=>'Backe '+q.n+' Brote',tip:'Am Herd im Haus, aus Mehl.'},
    {id:'harvest',n:6,ok:()=>has('house'),txt:q=>'Ernte '+q.n+' Getreide',tip:'Auf dem Feld im Lager.'}];
  const QBY={};for(const q of POOL)QBY[q.id]=q;
  /* Fester Zufall aus dem Datum: Jede Aufgabe bekommt für den Tag eine Zahl, die drei kleinsten sind dran.
     Was gestern dran war, kommt heute nicht noch einmal, solange genug andere da sind. */
  function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}h^=h>>>15;h=Math.imul(h,2246822507);h^=h>>>13;h=Math.imul(h,3266489909);h^=h>>>16;return h>>>0;}
  function ranked(t,r){const l=[];for(const q of POOL){if(q.ok&&!q.ok(r))continue;l.push([hash(t+'|'+q.id),q]);}l.sort((a,b)=>a[0]-b[0]);return l.map(e=>e[1]);}
  function pick(t){
    const r=reach(),all=ranked(t,r),n=dayNum(t),old=isNaN(n)?[]:ranked(dayStr(n-1),r).slice(0,3);
    let list=all.filter(q=>old.indexOf(q)<0);if(list.length<3)list=all;
    return list.slice(0,3).map(q=>{const o={id:q.id,n:typeof q.n==='function'?q.n(r):q.n,p:0,got:false,told:false};if(q.k)o.k=q.k(r);return o;});
  }
  function roll(quiet){
    const d=data(),t=today();
    if(d.day===t&&d.quests.length)return d;
    const first=!d.day;d.day=t;d.bonus=false;d.quests=pick(t);
    if(!first&&!quiet&&G.state==='play')G.toast('Ein neuer Tag! Es gibt neue Tagesaufgaben und eine neue Truhe.');
    return d;
  }
  const qText=q=>{const def=QBY[q.id];return def?def.txt(q):'Aufgabe';};
  const qDone=q=>q.p>=q.n;
  /* Fortschritt melden: v dazuzählen, mit set gilt der höchste Stand. k ist die Zombie-Sorte für „Besiege 15 …“ */
  function prog(id,v,set,k){
    const qs=data().quests;
    for(let i=0;i<qs.length;i++){const q=qs[i];
      if(q.id!==id||qDone(q)||(k!==undefined&&q.k!==k))continue;
      q.p=set?Math.max(q.p,v):q.p+v;
      if(qDone(q)){q.p=q.n;if(!q.told){q.told=true;G.toast('Tagesaufgabe geschafft: '+qText(q)+'! Die Belohnung wartet im Inventar unter „Heute“.');G.SND.quest();}}}
  }
  function claim(i){
    const d=roll(true),q=d.quests[i];
    if(!q||q.got||!qDone(q))return false;
    const coins=questCoins(),xp=questXp();
    if(!tryCoins(coins)){bagFull();return false;}
    q.got=true;G.SND.buy();
    let ap=0;
    if(!d.bonus&&d.quests.length>=3&&d.quests.every(x=>x.got)){d.bonus=true;ap=ALL_AP;G.S.ap+=ap;}
    G.toast(ap?'Alle drei Tagesaufgaben erledigt! +'+rewardTxt(coins,xp,ap)+'.':'Tagesaufgabe: +'+rewardTxt(coins,xp,0)+'.');
    G.gainXp(xp);
    return{coins,xp,ap};
  }
  HOOK.kill.push((z,won,head)=>{
    if(!won||!z||!z.t)return;
    const k=z.t.k;
    prog('kills',1);if(head)prog('head',1);if(z.byBow)prog('bow',1);
    if(k==='K')prog('skel',1);
    prog('strong',1,false,k);
  });
  /* Zähler aus dem Kern und aus anderen Mods abfragen: nur lesen, nur der Zuwachs zählt */
  const cnt=(n,f)=>{const m=modData(n);return m?+m[f]||0:0;};
  function marks(){
    const S=G.S;L.S=S;L.sp=S.spawnersKilled||0;L.earned=S.earned||0;L.lv=S.level;L.mini=S.mini||null;
    L.fish=cnt('fishing','total');L.block=cnt('shield','blocks');L.grain=cnt('house','n');L.mehl=G.matCount('mehl');L.brot=(S.food&&S.food.brot)||0;
  }
  const grow=(key,v,id)=>{if(v>L[key])prog(id,v-L[key]);L[key]=v;};
  function poll(){
    const S=G.S;
    if(L.S!==S){marks();return;}
    grow('sp',S.spawnersKilled||0,'spawner');grow('earned',S.earned||0,'coins');grow('lv',S.level,'level');
    const mi=S.mini||null;if(mi!==L.mini){if(mi&&L.mini)prog('mini',1);L.mini=mi;}
    grow('fish',cnt('fishing','total'),'fish');grow('block',cnt('shield','blocks'),'block');grow('grain',cnt('house','n'),'harvest');
    const mehl=G.matCount('mehl'),brot=(S.food&&S.food.brot)||0;                // gebacken: Mehl wird weniger, Brot gleichzeitig mehr
    if(mehl<L.mehl&&brot>L.brot)prog('bake',Math.min(L.mehl-mehl,brot-L.brot));
    L.mehl=mehl;L.brot=brot;
    if(P.combo>1)prog('combo',P.combo,true);if(P.noHit>0)prog('nohit',P.noHit,true);
  }

  /* ================= Wiedergeburt ================= */
  const stars=()=>data().stars;
  const starTxt=n=>'★'.repeat(n);
  let clampT=0,armed='',starSig=-1,starEl=null,slotsWas=0,sayT=0,sayTxt='';
  function starCss(){
    const n=stars();if(n===starSig)return;starSig=n;
    if(!starEl){starEl=document.createElement('style');document.head.appendChild(starEl);}
    starEl.textContent=n?'#tName::after{content:" '+(n<=3?starTxt(n):'★'+n)+'";color:var(--gold)}':'';
  }
  /* Ohne Grund ist die Wiedergeburt erlaubt, sonst steht hier, was fehlt */
  function rebirthBlock(){
    const S=G.S,d=data();
    if(d.stars>=STAR_MAX)return 'Du hast schon alle '+STAR_MAX+' Sterne.';
    if(S.level<REBIRTH_LV)return 'Das geht ab Level '+REBIRTH_LV+'. Dir fehlen noch '+(REBIRTH_LV-S.level)+' Level.';
    if(S.world>=(G.WORLD_LV?G.WORLD_LV.length:1)||!G.inLager(P.x,P.z))return 'Geh dafür ins Lager.';
    if(G.shared.defense&&G.shared.defense.active)return 'Bring erst die Verteidigung des Lagers zu Ende.';
    return '';
  }
  /* Nach der Wiedergeburt hat die Leiste weniger Plätze. Bogen und Werkzeuge rücken nach vorn, Essen ohne Platz kommt in den Vorrat. */
  function fitHot(){
    const S=G.S,d=data(),n=G.slotCount(),hot=S.hot,over=[];let moved=0;
    for(let i=n;i<hot.length;i++)if(hot[i]){over.push(hot[i]);hot[i]=null;}
    const food=id=>!!G.FOODS[id],rank=id=>id==='sword'?0:id==='bow'?1:food(id)?3:2;
    const stash=id=>{const c=int(S.food[id]);if(c>0){d.stash[id]=int(d.stash[id])+c;moved+=c;}delete S.food[id];};
    over.sort((a,b)=>rank(a)-rank(b));
    for(const id of over){
      let j=-1;for(let i=id==='sword'?0:1;i<n;i++)if(!hot[i]){j=i;break;}
      if(j<0&&!food(id))for(let i=n-1;i>0;i--)if(hot[i]&&food(hot[i])){stash(hot[i]);j=i;break;}
      if(j>=0)hot[j]=id;else if(food(id))stash(id);
    }
    if(S.sel>=n||!hot[S.sel])S.sel=Math.max(0,hot.indexOf('sword'));
    G.resetSig();
    return moved;
  }
  function unstash(quiet){
    const d=data();let any=0;
    for(const id in d.stash){const c=int(d.stash[id]),f=G.FOODS[id];if(!f)continue;if(!c){delete d.stash[id];continue;}
      const got=G.giveFood(id,c,true);if(got>0){any+=got;if(c-got>0)d.stash[id]=c-got;else delete d.stash[id];}}
    if(any)G.toast('Aus deinem Vorrat ist wieder Essen in der Leiste.');
    else if(!quiet)G.toast('In deiner Leiste ist kein Platz frei.');
    return any;
  }
  const stashCount=()=>{const s=data().stash;let n=0;for(const id in s)n+=int(s[id]);return n;};
  function rebirth(){
    const S=G.S,d=data(),why=rebirthBlock();
    if(why){G.toast(why);G.SND.no();return false;}
    d.stars++;d.top=Math.max(int(d.top),S.level);
    S.level=1;S.xp=0;
    const moved=fitHot();
    if(S.mini){S.mini.rx=Math.max(60,Math.round(G.xpNeed()*.4));S.mini.rc=15+5*S.level;}   // die kleine Aufgabe belohnt wieder passend zu Level 1
    G.travel(0);
    const sp=G.LAGER_SPAWN||{x:16,z:67,yaw:Math.PI/2};P.x=sp.x;P.z=sp.z;P.y=0;P.vy=0;P.yaw=sp.yaw;P.pitch=0;
    S.hp=G.maxHp();P.stam=G.stamMax();clampT=3;slotsWas=G.slotCount();
    marks();starCss();
    G.banner('Wiedergeburt!');
    sayTxt='Du hast jetzt '+(d.stars===1?'einen Stern':d.stars+' Sterne')+': '+bonusTxt(d.stars)+'.'+(moved?' Essen, das nicht mehr in die Leiste passt, liegt im Vorrat (Inventar, „Wiedergeburt“).':'');
    G.toast(sayTxt);sayT=G.S.ach&&G.S.ach.pg_reborn?0:3.4;                      // beim ersten Mal kommt gleich die Erfolgs-Meldung darüber, deshalb danach noch einmal
    [392,523,659,784,1047].forEach((f,i)=>setTimeout(()=>G.beep(f,.2,'triangle',.06),i*120));
    G.puff(P.x,1.2,P.z,[1,.9,.4],30);
    G.save();G.updateHud();
    return true;
  }
  const pct=v=>Math.round(v*100)+' %';
  const bonusTxt=n=>'+'+pct(STAR_DMG*n)+' Schaden, +'+pct(STAR_XP*n)+' XP und +'+pct(STAR_COINS*n)+' Münzen';

  /* ================= Ablauf ================= */
  let secT=0;
  HOOK.start.push(()=>{cache=null;armed='';winOpen=false;if(win)win.hidden=true;roll(true);marks();sync();starCss();slotsWas=G.slotCount();helloT=cs.ready?3:-1;});
  HOOK.world.push(()=>{sync();});
  HOOK.update.push(dt=>{
    armed='';
    const d=data();
    if(d.stars>0){MOD.pDmg*=1+STAR_DMG*d.stars;MOD.xp*=1+STAR_XP*d.stars;MOD.coins*=1+STAR_COINS*d.stars;}
    if(isFull())MOD.xp*=1+FULL_XP;
    if(G.state!=='play')return;
    if(clampT>0){clampT-=dt;const mx=G.maxHp();if(G.S.hp>mx)G.S.hp=mx;}      // andere Mods rechnen ihr Zusatz-Leben erst kurz nach der Wiedergeburt neu
    if(sayT>0){sayT-=dt;if(sayT<=0)G.toast(sayTxt);}
    poll();
    /* Hinweis nur, wenn man die Truhe ansieht und kein Nachbar gerade seinen Hinweis zeigt. So verdrängt er keinen anderen. */
    const dx=CX-P.x,dz=CZ-P.z,dd=Math.hypot(dx,dz),fx=Math.sin(P.yaw),fz=-Math.cos(P.yaw);
    IT.x=dd<HINT_R&&dd>.01&&(dx*fx+dz*fz)/dd>=HINT_LOOK&&!neighbour(fx,fz)?CX:-999;
    if(cs.ready&&dd<40){sparkT-=dt;if(sparkT<=0){sparkT=.6;G.puff(CX+G.rnd(-.5,.5),1,CZ+G.rnd(-.35,.35),lit(GLOW),1);}}
    if(helloT>0){helloT-=dt;if(helloT<=0&&cs.ready)G.toast('Deine tägliche Truhe ist bereit. Sie steht im Lager neben dem Shop.');}
    secT-=dt;
    if(secT<=0){secT=1;roll();sync();starCss();
      const n=G.slotCount();if(n>slotsWas&&stashCount())unstash(true);slotsWas=n;}
  });
  function waiting(){
    const d=data();
    for(const q of d.quests)if(qDone(q)&&!q.got)return true;
    for(const k in G.ZT)if(d.kills[k]>0&&stepOf(k).ready)return true;
    return false;
  }
  HOOK.hud.push(st=>{
    if(winOpen&&G.state!=='modal'){winOpen=false;if(win)win.hidden=true;}
    poll();sync();
    const d=data();
    if(d.stars>0)st.push(starTxt(d.stars));
    if(cs.ready&&G.inLager(P.x,P.z))st.push(cs.big?'Große Truhe bereit':'Truhe bereit');
    if(waiting())st.push(G.touch?'Belohnung wartet':'Belohnung wartet im Inventar');
  });

  /* ================= Inventar ================= */
  G.css('.pgx{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}'
    +'.pgx.full{border:3px solid var(--gold);box-shadow:inset 0 0 0 3px #a87a00;padding:10px}'
    +'.pgc{background:var(--panel-2);padding:8px 10px;border-left:4px solid transparent;display:flex;flex-direction:column;gap:5px;font-size:14px;line-height:1.3;min-width:0}'
    +'.pgc.known{border-left-color:var(--gold)}.pgc.none{opacity:.8}'
    +'.pgc .hd{display:flex;gap:10px;align-items:center}'
    +'.pgc .im{width:66px;height:66px;flex:none;background:#141a16 center/60px 60px no-repeat;border:3px solid #0b0f0c;image-rendering:pixelated}'
    +'.pgc .ti{font-size:17px;font-weight:700;line-height:1.15;min-width:0}.pgc .ti small{display:block;font-weight:400;font-size:13px;color:var(--muted)}'
    +'.pgc p{margin:0;color:var(--muted)}.pgc p b{color:var(--paper);font-weight:600}'
    +'.pgc .va{display:grid;grid-template-columns:1fr 1fr;gap:0 10px;color:var(--paper);font-variant-numeric:tabular-nums}.pgc .va span{white-space:nowrap}'
    +'.pgc .ft{margin-top:auto;padding-top:3px;display:flex;flex-direction:column;gap:3px}.pgc .ft small{color:var(--muted);font-size:13px}'
    +'.pgc button{width:100%;font-size:14px;padding:6px 8px}'
    +'.pgms{display:flex;gap:4px}.pgms i{flex:1;font-style:normal;text-align:center;font-size:12px;padding:1px 0;border:2px solid var(--line);color:var(--muted)}'
    +'.pgms i.on{background:var(--gold);border-color:#a87a00;color:#3d2c00;font-weight:700}.pgms i.rdy{border-color:var(--grass);color:var(--paper)}'
    +'.pgbar{display:block;height:10px;background:#0c100d;border:2px solid var(--line);margin:3px 0 2px;max-width:360px}.pgbar i{display:block;height:100%;background:var(--stam)}.pgbar.done i{background:var(--gold)}'
    +'.pgpips{display:inline-flex;gap:3px;align-items:center}.pgpips i{width:14px;height:14px;border:2px solid var(--line);background:#0c100d}.pgpips i.on{background:var(--gold);border-color:#a87a00}.pgpips i.big{width:20px;height:20px;border-color:var(--gold)}'
    +'#pgWin{z-index:40}#pgWin .panel{width:min(430px,100%);text-align:center}#pgWin h2{color:var(--gold);margin:6px 0 10px}'
    +'#pgWin .pgi{width:80px;height:80px;margin:0 auto;background:center/contain no-repeat;image-rendering:pixelated}'
    +'#pgWin .pgl{display:flex;flex-direction:column;gap:6px;margin:0 0 10px}#pgWin .pgl div{background:var(--panel-2);padding:7px 10px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:19px}'
    +'#pgWin .pgl small{color:var(--muted);font-size:14px}#pgWin .pgl .ic{width:32px;height:32px;flex:none;background-size:32px 32px;image-rendering:pixelated}#pgWin .pgl .sw{width:26px;height:26px;flex:none;border:3px solid #0b0f0c}'
    +'#pgWin .sub{margin:0}#pgWin .btns{justify-content:center;margin-top:14px}'
    +'body.touch .pgx{grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:6px}body.touch .pgc{font-size:13px;padding:6px 8px}body.touch .pgc .im{width:54px;height:54px;background-size:48px 48px}'
    +'body.touch #pgWin .pgi{width:48px;height:48px}body.touch #pgWin h2{font-size:17px;margin:2px 0 6px}body.touch #pgWin .pgl div{font-size:16px;padding:4px 10px}body.touch #pgWin .btns{margin-top:8px}body.touch #pgWin .sub{font-size:13px}');

  const bar=(p,n)=>'<span class="pgbar'+(p>=n?' done':'')+'"><i style="width:'+clamp(p/n*100,0,100).toFixed(1)+'%"></i></span>';
  function card(k){
    const d=data(),b=base(k),n=int(d.kills[k]),inf=info(k);
    if(!n)return '<div class="pgc none"><div class="hd"><span class="im" style="background-image:url('+bust(k,false)+')"></span><span class="ti">???<small>noch nie besiegt</small></span></div>'
      +'<p>Besiege diesen Gegner, dann füllt sich die Seite.</p><p><b>Wo?</b> '+(/^[a-zäöü]/.test(inf.wo)?'Such '+inf.wo+'.':inf.wo)+'</p></div>';
    const st=steps(k),s=stepOf(k),v=x=>fmt(Math.round(x));
    let h='<div class="pgc known"><div class="hd"><span class="im" style="background-image:url('+bust(k,true)+')"></span><span class="ti">'+G.esc(b.name)+'<small>'+fmt(n)+'-mal besiegt</small></span></div>';
    h+='<div class="va"><span>Leben '+v(b.hp)+'</span><span>Schaden '+v(b.dmg)+'</span><span>XP '+v(b.xp)+'</span><span>Münzen '+(b.coins>0?v(b.coins):'–')+'</span></div>';
    h+='<p><b>Besonderheit:</b> '+inf.b+(inf.g?' '+inf.g:'')+'</p><p><b>Tipp:</b> '+inf.t+'</p>';
    h+='<div class="ft"><span class="pgms">'+st.map((m,i)=>'<i class="'+(i<s.i?'on':n>=m?'rdy':'')+'">'+fmt(m)+(i<s.i?' ✓':'')+'</i>').join('')+'</span>';
    if(s.i>=st.length)h+='<small>Alle Belohnungen abgeholt.</small>';
    else if(s.ready)h+='<button type="button" data-a="pg:lex:'+k+'">Abholen: '+rewardTxt(s.coins,0,s.ap)+'</button>';
    else h+=bar(n,s.need)+'<small>'+fmt(n)+' von '+fmt(s.need)+' · dann '+rewardTxt(s.coins,0,s.ap)+'</small>';
    return h+'</div></div>';
  }
  G.invTab({id:'lexikon',label:'Lexikon',render(){
    try{
      const ts=types(),full=isFull(),fc=fullCount();
      const head=G.grp('Zombie-Lexikon · '+pages()+' von '+ts.length+' Seiten gefüllt'+(G.touch?'':'. Jede besiegte Sorte füllt eine Seite. Für '+fmt(STEPS[0])+', '+fmt(STEPS[1])+' und '+fmt(STEPS[2])+' Besiegte gibt es Belohnungen.'));
      const all=G.row(full,G.swt(full?'#f4c430':'#2c3b31'),full?'Volles Lexikon: +'+pct(FULL_XP)+' XP für immer':'Volles Lexikon','Besiege von jeder der sechs Sorten aus Welt 1 bis 6 mindestens '+FULL_AT+'. Dann bekommst du für immer '+pct(FULL_XP)+' mehr XP und einen goldenen Rahmen.','<span class="pr">'+fc+' von '+CORE.length+'</span>');
      const cards='<div class="pgx'+(full?' full':'')+'">'+ts.map(card).join('')+'</div>';
      return G.touch?head+cards+all:head+all+cards;                 // am Handy ist wenig Platz: erst die Seiten
    }catch(e){err(e);return G.row(false,'','Hier ist etwas schiefgegangen.','','');}
  }});
  G.invTab({id:'heute',label:'Heute',render(){
    try{
      const d=roll(true),c=chest(),xp=questXp(),co=questCoins(),got=d.quests.filter(q=>q.got).length;
      let h=G.grp(G.touch?'Tagesaufgaben · jede bringt '+rewardTxt(co,xp,0):'Tagesaufgaben für den '+dayDe(d.day)+' · jede bringt '+rewardTxt(co,xp,0)+'. Um Mitternacht kommen neue.');
      d.quests.forEach((q,i)=>{const def=QBY[q.id],done=qDone(q),p=Math.min(q.n,Math.floor(q.p+1e-6));
        h+=G.row(q.got,G.swt(q.got?'#f4c430':done?'#5fb03c':'#2c3b31'),qText(q),bar(q.p,q.n)+fmt(p)+' von '+fmt(q.n)+(def.tip&&!done?' · '+def.tip:''),G.btn(q.got?'Abgeholt':done?'Abholen':'Läuft noch','pg:q:'+i,0,q.got||!done));});
      h+=G.row(d.bonus,G.swt(d.bonus?'#f4c430':'#7bd3ff'),'Bonus für alle drei Aufgaben',d.bonus?'Geschafft. Morgen gibt es ihn wieder.':got+' von 3 abgeholt','<span class="pr">'+apTxt(ALL_AP)+'</span>');
      h+=G.grp('Tägliche Truhe · sie steht im Lager neben dem Shop, in jeder Welt');
      h+=G.row(c.ready,G.ic(chestIcon(c.big||c.wasBig)),c.ready?(c.big?'Die große Truhe ist bereit!':'Die Truhe ist bereit'):'Heute schon geöffnet',c.ready?'Geh hin und öffne sie. Es gibt Münzen und dazu Essen, Pfeile oder etwas Seltenes.'+(c.big?' Heute ist alles dreifach.':''):'Morgen liegt wieder etwas drin.','<span class="pr">'+(c.ready?'bereit':'leer')+'</span>');
      const at=c.streak%BIG_EVERY,on=c.streak>0&&at===0&&!c.ready?BIG_EVERY:at;let pips='';
      for(let i=1;i<=BIG_EVERY;i++)pips+='<i class="'+(i<=on?'on':'')+(i===BIG_EVERY?' big':'')+'"></i>';
      h+=G.row(c.streak>0,G.swt('#f4c430'),c.streak>0?'Serie: '+c.streak+(c.streak===1?' Tag':' Tage')+' hintereinander':'Noch keine Serie','Jeden '+BIG_EVERY+'. Tag gibt es eine große Truhe mit dreifachem Inhalt. Wer einen Tag verpasst, fängt wieder bei Tag 1 an.'+(c.best>c.streak?' Deine längste Serie: '+c.best+' Tage.':''),'<span class="pgpips">'+pips+'</span>');
      return h;
    }catch(e){err(e);return G.row(false,'','Hier ist etwas schiefgegangen.','','');}
  }});
  G.invTab({id:'rebirth',label:'Wiedergeburt',render(){
    try{
      const S=G.S,d=data(),n=d.stars,why=rebirthBlock(),lv=S.level,sl=G.slotCount(),sl1=sl-(lv>=500?4:lv>=200?3:lv>=100?2:lv>=50?1:0);
      let h=G.grp('Wiedergeburt · du hast '+n+' von '+STAR_MAX+' Sternen'+(n?' '+starTxt(n)+' · jetzt '+bonusTxt(n):'')+(d.top?' · dein höchstes Level bisher: '+int(d.top):''));
      h+=G.row(false,G.swt('#f4c430'),'Was ist das?','Ab Level '+REBIRTH_LV+' kannst du freiwillig noch einmal bei Level 1 anfangen. Dafür bekommst du einen Stern an deinem Namen. Jeder Stern gibt dir für immer +'+pct(STAR_DMG)+' Schaden, +'+pct(STAR_XP)+' XP und +'+pct(STAR_COINS)+' Münzen. Es gibt höchstens '+STAR_MAX+' Sterne.','');
      h+=G.row(false,G.swt('#e5413c'),'Das verlierst du','Dein Level und deine XP: Du bist wieder Level 1 mit 0 XP. '+(lv>1?'Damit sinken Stärke (von '+fmt(G.strength())+' auf 5), Grundleben (von '+fmt(100+5*(lv-1))+' auf 100 ♥) und Ausdauer (von '+fmt(G.stamMax())+' auf 100).':'Damit sinken Stärke, Grundleben und Ausdauer auf die Startwerte.')+' Die Fähigkeiten und der Feuerblick kommen erst mit dem Level zurück'+(sl1<sl?', und deine Leiste hat nur noch '+sl1+' statt '+sl+' Plätze (ab Level 50 werden es wieder mehr)':'')+'. In die anderen Welten kommst du erst wieder, wenn dein Level reicht.','');
      h+=G.row(false,G.swt('#5fb03c'),'Das behältst du','Alles andere: Münzen, Schwerter, Bögen, Rüstung, Verstärkungen, Zauberbücher, Upgrades, VIP, Tiere, Erfolge, dein Lexikon und deine Sterne. Du reist dabei ins Lager von Welt 1.','');
      h+=G.row(n>0,G.swt('#7bd3ff'),n>=STAR_MAX?'Alle Sterne geschafft':'Stern '+(n+1)+' von '+STAR_MAX,n>=STAR_MAX?'Mehr geht nicht: '+bonusTxt(n)+'.':'Danach hast du '+bonusTxt(n+1)+'.'+(why?' '+why:''),
        n>=STAR_MAX?'':armed==='rb'&&!why?'<button type="button" class="danger" data-a="pg:rb">Wirklich? Zurück auf Level 1</button>':G.btn('Wiedergeburt','pg:rb',0,!!why));
      const kv=modData('kevin');
      if(kv&&kv.active&&!why)h+=G.row(false,G.swt('#e5413c'),'Achtung: Der Riesen-Kevin ist noch unterwegs','Er bleibt so stark, wie er jetzt ist, und kommt dir nach. Besiege ihn besser vorher.','');
      const sc=stashCount();
      if(sc){const s=d.stash,parts=[];for(const id in s)if(s[id]>0)parts.push(s[id]+' × '+(G.FOODS[id]?G.FOODS[id].name:id));
        h+=G.grp('Vorrat · Essen, das nach der Wiedergeburt nicht mehr in die Leiste gepasst hat');
        h+=G.row(false,G.swt('#c9873a'),parts.join(', '),'Es kommt von selbst zurück, wenn deine Leiste wieder mehr Plätze hat. Oder hol es dir, sobald ein Platz frei ist.',G.act('In die Leiste','pg:stash'));}
      return h;
    }catch(e){err(e);return G.row(false,'','Hier ist etwas schiefgegangen.','','');}
  }});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='pg')return false;
    if(a[1]==='rb'){
      if(rebirthBlock()){armed='';G.toast(rebirthBlock());}
      else if(armed!=='rb')armed='rb';                              // erster Klick fragt nach, zweiter Klick macht es
      else{armed='';if(rebirth())G.setState('play');}
      return true;}
    armed='';
    if(a[1]==='lex')reward(a[2]);
    else if(a[1]==='q')claim(+a[2]);
    else if(a[1]==='stash')unstash(false);
    return true;});

  /* ================= Erfolge ================= */
  if(G.achDef){
    G.achDef('pg_sammler','Sammler','Fülle 10 Seiten im Zombie-Lexikon',()=>pages()>=10,2);
    G.achDef('pg_forscher','Zombie-Forscher','Mach das Lexikon voll: 100 Besiegte von jeder Sorte aus Welt 1 bis 6',isFull,5);
    G.achDef('pg_fleissig','Fleißig','Öffne die tägliche Truhe 7 Tage hintereinander',()=>data().chest.best>=7,3);
    G.achDef('pg_reborn','Wiedergeboren','Schaffe deine erste Wiedergeburt',()=>data().stars>=1,5);
  }

  /* ================= Für Tests und andere Mods ================= */
  Object.defineProperties(api,Object.getOwnPropertyDescriptors({
    STEPS,STEPS_ONCE,STEP_COINS,STEP_AP,CORE,POOL,LOOT,CHEST:{x:CX,z:CZ,r:HINT_R},REBIRTH_LV,STAR_MAX,STAR_DMG,STAR_XP,STAR_COINS,
    get kills(){return data().kills;},                               // besiegte Zombies je Sorte
    get pages(){return pages();},get full(){return isFull();},       // gefüllte Seiten, volles Lexikon
    count(k,n){return addKill(k,n===undefined?1:n);},                // zählt wie ein Sieg des Spielers
    step:stepOf,reward,                                              // Meilenstein einer Sorte ansehen und abholen
    bust,types,
    get chest(){return chest();},openChest,closeWin,get winOpen(){return winOpen;},get hint(){return IT;},
    get quests(){return roll(true).quests;},get day(){return roll(true).day;},get bonus(){return data().bonus;},
    progress:prog,claim,pick,questXp,questCoins,chestCoins,reach,
    get stars(){return stars();},set stars(v){data().stars=Math.min(STAR_MAX,int(v));starCss();},
    rebirth,rebirthBlock,fitHot,unstash,get stash(){return data().stash;},
    data}));
  G.shared.progress=api;
});
