/* Endgame nach der Befreiung der Prinzessin (Reiter „Modi“). Alle Zahlen und Namen sind Vorschläge.
   - Neues Spiel plus (Stufe 1 bis 5): Alle Welten noch einmal mit stärkeren Zombies und goldenen Zombies. Ausrüstung,
     Begleiter und alles andere bleiben. Wer König Kohlrabius auf einer Stufe besiegt, schaltet die nächste frei.
   - Rache der Brüder: Jede Woche kehrt ein anderer Bruder stärker zurück und hat einen neuen Trick. Einmal pro Woche gibt es eine große Belohnung.
   - Ruhmeshalle: Im Thronsaal von Schloss Berzom steht für jeden Erfolg ein Pokal.
   Für Tests: G.shared.endgame */
MVZ.mod('endgame',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G;
  const CFG={ngHp:1,ngDmg:.5,ngLoot:.5,goldChance:.08,goldHp:2,goldCoins:4,maxNg:5,
    revHp:3,revDmg:1.5,revTrick:9,revMinions:4};
  const data=()=>G.data('endgame',{ng:0,ngMax:0,golden:0,rev:{},revWins:0});
  const castle=()=>G.shared.castle;
  const won=()=>!!(castle()&&castle().won);
  const mainW=()=>{const w=G.S.world;return w<6||(G.WORLDS[w]&&G.WORLDS[w].main);};
  const album=id=>{try{G.shared.album&&G.shared.album.give(id);}catch(e){}};
  if(G.shared.album){G.shared.album.def('eg_gold','Goldener Zombie','#ffd54f',true);for(let i=1;i<=5;i++)G.shared.album.def('eg_ng'+i,'Neues Spiel plus '+i,'#ffb300',i===5,'Besonderes');
    G.shared.album.def('eg_rev','Rache abgewehrt','#8e24aa',true);}

  /* ---------- Neues Spiel plus ---------- */
  const GOLD={leg:[.78,.6,.12],arm:[.95,.78,.2],body:[1,.84,.25],head:[1,.9,.45]};
  HOOK.update.push(()=>{const n=data().ng;if(n>0&&mainW()){MOD.zDmg*=1+CFG.ngDmg*n;MOD.coins*=1+CFG.ngLoot*n;MOD.xp*=1+CFG.ngLoot*n;MOD.drop*=1+.2*n;}});
  HOOK.zombie.push(z=>{if(z._eg)return;z._eg=1;const n=data().ng;if(n<=0||!mainW())return;
    z.hp*=1+CFG.ngHp*n;z.max*=1+CFG.ngHp*n;
    if(!z.home.free&&(z.t.size||1)<1.5&&!z.dg&&Math.random()<CFG.goldChance){z.gold=true;z.col=GOLD;z.hp*=CFG.goldHp;z.max*=CFG.goldHp;z.mul=(z.mul||1)*CFG.goldCoins;}});
  HOOK.kill.push((z,reward)=>{if(!reward)return;const d=data();
    if(z.gold){d.golden++;album('eg_gold');G.floatText(z.x,2.6,z.z,'Goldener Zombie!','gain');}
    const c=castle();if(c&&G.W.castle&&(z.t.size||1)>=3.5&&d.ng>=d.ngMax&&d.ng<CFG.maxNg){d.ngMax=d.ng+1;setTimeout(()=>G.toast('Neues Spiel plus Stufe '+d.ngMax+' ist frei! Wähl sie im Inventar unter „Modi“.'),4000);}
    if(c&&G.W.castle&&(z.t.size||1)>=3.5&&d.ng>0)album('eg_ng'+d.ng);});
  function setNg(n){const d=data();n=G.clamp(n|0,0,CFG.maxNg);if(!won()){G.toast('Neues Spiel plus gibt es, wenn die Prinzessin befreit ist.');return false;}
    if(n>Math.max(1,d.ngMax)){G.toast('Diese Stufe ist noch nicht frei.');return false;}d.ng=n;
    G.toast(n?'Neues Spiel plus Stufe '+n+': Alle Zombies sind stärker, manche sind golden. Dafür gibt es mehr Beute.':'Neues Spiel plus ist aus.');return true;}

  /* ---------- Rache der Brüder ---------- */
  const BRO=()=>G.shared.brothers;
  function weekKey(){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+3-(d.getDay()+6)%7);const w1=new Date(d.getFullYear(),0,4);return d.getFullYear()+'-'+(1+Math.round(((d-w1)/864e5-3+(w1.getDay()+6)%7)/7));}
  const TRICKS=[{id:'ruf',name:'Zombie-Ruf',t:'ruft kleine Helfer'},{id:'sprung',name:'Schattensprung',t:'springt plötzlich hinter dich'},{id:'ring',name:'Feuerring',t:'macht einen Ring, der wächst'},{id:'schrei',name:'Wutschrei',t:'wird kurz schneller und stärker'}];
  function revenge(){const b=BRO();if(!b)return null;const L=b.list;if(!L||!L.length)return null;const wk=weekKey(),h=wk.split('').reduce((a,c)=>a*31+c.charCodeAt(0)|0,7)>>>0;
    const e=L[h%L.length];return{...e,week:wk,trick:TRICKS[(h>>>3)%TRICKS.length]};}
  let rev=null,revT=0,ring=null,rage=0;
  function challenge(){const r=revenge(),b=BRO();if(!r||!b){G.toast('Die Brüder sind noch nicht da.');return false;}
    if(!won()){G.toast('Die Rache der Brüder beginnt, wenn die Prinzessin befreit ist.');return false;}
    if(b.active){G.toast('Ein Bruder ist schon unterwegs!');return false;}
    if(G.S.world!==r.world){G.toast('Der Bruder wartet in Welt '+r.welt+'. Reise dorthin und versuch es dann noch einmal.');return false;}
    if(G.inLager(P.x,P.z)){G.toast('Geh erst aus dem Lager heraus.');return false;}
    const z=b.spawn();if(!z){G.toast('Hier ist kein Platz. Geh ein Stück weiter.');return false;}
    z.hp*=CFG.revHp;z.max*=CFG.revHp;z.rev=true;rev={z,r};revT=4;G.setState('play');
    G.banner('Rache!');G.toast(r.name+' ist zurück und stärker als vorher! Neuer Trick: '+r.trick.name+' ('+r.trick.t+').');return true;}
  HOOK.update.push(dt=>{
    if(!rev)return;const z=rev.z;if(z.dead||z.dying>0||!G.zombies.includes(z)){rev=null;ring=null;return;}
    if(rage>0){rage-=dt;z.speed=(z._sp||(z._sp=z.speed))*1.5;}else if(z._sp)z.speed=z._sp;
    if(ring){ring.r+=dt*7;if(Math.abs(Math.hypot(P.x-ring.x,P.z-ring.z)-ring.r)<.7&&P.y<.8&&!ring.hit&&P.protect<=0){ring.hit=true;G.damagePlayer(G.maxHp()*.15,false,z);}if(ring.r>16)ring=null;}
    if(G.state!=='play')return;revT-=dt;if(revT>0)return;revT=CFG.revTrick;
    const id=rev.r.trick.id;
    if(id==='ruf'){for(let i=0;i<CFG.revMinions;i++){const a=i/CFG.revMinions*6.28,x=z.x+Math.cos(a)*3,zz=z.z+Math.sin(a)*3;if(G.tileAt(x,zz)==='W')continue;const m=G.spawnFree('N',x,zz,Math.max(1,G.damage()/40),{aggro:true});m.revMin=true;G.puff(x,.8,zz,[.5,.2,.6],8);}G.toast(rev.r.name+' ruft Helfer!');}
    else if(id==='sprung'){const x=P.x-Math.sin(P.yaw)*2.5,zz=P.z+Math.cos(P.yaw)*2.5;if(G.tileAt(x,zz)!=='W'&&!G.inLager(x,zz)){G.puff(z.x,1.5,z.z,[.2,.1,.3],14);z.x=x;z.z=zz;G.puff(x,1.5,zz,[.2,.1,.3],14);G.toast('Schattensprung! Dreh dich um!');}}
    else if(id==='ring'){ring={x:z.x,z:z.z,r:1,hit:false};G.toast('Ein Feuerring! Spring darüber!');}
    else if(id==='schrei'){rage=4;G.toast(rev.r.name+' ist wütend!');G.beep(90,.8,'sawtooth',.07,60);}
  });
  HOOK.incoming.push((d,raw,src)=>{if(rev&&src&&(src===rev.z||src.revMin))return d*(src===rev.z?CFG.revDmg*(rage>0?1.3:1):1);});
  HOOK.render.push(dyn=>{if(!ring)return;const n=36,I=M.tr(0,0,0);for(let i=0;i<n;i++){const a=i/n*6.283,x=ring.x+Math.cos(a)*ring.r,z=ring.z+Math.sin(a)*ring.r;dyn.box(I,x-.2,.05,z-.2,x+.2,.5+.2*Math.sin(G.time*20+i),z+.2,[1.4,.5,.1]);}});
  HOOK.kill.push((z,reward)=>{if(!z.rev||!rev)return;const d=data(),wk=rev.r.week;rev=null;ring=null;
    if(d.rev[wk]){G.toast('Gut gemacht! Die große Belohnung gab es diese Woche schon.');return;}d.rev[wk]=1;d.revWins++;
    const c=Math.round(200*Math.pow(G.S.level,1.4));G.dropCoins(z.x,z.z,c);if(G.mat)G.mat('wstein',3),G.mat('rstein',3);
    try{const L=G.shared.legend;if(L&&L.ITEMS&&Math.random()<.35){const ids=Object.keys(L.ITEMS).filter(i=>!L.has(i));if(ids.length)L.give(ids[Math.floor(Math.random()*ids.length)]);}}catch(e){}
    album('eg_rev');setTimeout(()=>G.toast('Rache abgewehrt! Große Belohnung: Münzen und Verstärkungssteine.'),3500);});

  /* ---------- Ruhmeshalle im Thronsaal ---------- */
  const HALLC=()=>castle()&&castle().HALL;
  HOOK.render.push(dyn=>{
    if(!G.W.castle||!won())return;const H=HALLC();if(!H)return;if(P.x<H.x0-30||P.x>H.x1+30)return;
    const got=G.ACH.filter(a=>G.S.ach&&G.S.ach[a[0]]);const slots=[];
    for(let z=H.z0+4;z<=H.z1-2;z+=1.4){slots.push([H.x0+1,z]);slots.push([H.x1-1,z]);}
    for(let x=H.x0+4;x<=H.x1-4;x+=1.6)slots.push([x,H.z0+1.2]);
    const I=M.tr(0,0,0),t=G.time;
    got.slice(0,slots.length).forEach((a,i)=>{const[x,z]=slots[i],pts=a[4]||1,c=pts>=5?[1.2,.95,.3]:pts>=2?[.85,.88,.95]:[.85,.5,.25];
      dyn.box(I,x-.3,0,z-.3,x+.3,.8,z+.3,[.35,.3,.4]);const b=M.mul(M.tr(x,.8,z),M.ry(t*.6+i));
      dyn.box(b,-.08,0,-.08,.08,.25,.08,c);dyn.box(b,-.22,.25,-.22,.22,.6,.22,c);dyn.box(b,-.3,.55,-.05,-.2,.65,.05,c);dyn.box(b,.2,.55,-.05,.3,.65,.05,c);});
  });
  const IT_HALL={id:'ruhm',x:-999,z:-999,r:2.5,txt:'Rechtsklick: Ruhmeshalle',tt:'Antippen: Ruhmeshalle',use(){const n=G.ACH.filter(a=>G.S.ach&&G.S.ach[a[0]]).length;G.toast('Die Ruhmeshalle: '+n+' von '+G.ACH.length+' Pokalen stehen hier. Jeder Erfolg bringt einen neuen Pokal.');}};
  HOOK.interact.push(()=>{const H=HALLC();if(G.W.castle&&H&&won()){IT_HALL.x=H.x0+1.6;IT_HALL.z=H.z0+5;}else IT_HALL.x=IT_HALL.z=-999;return[IT_HALL];});

  /* ---------- Reiter „Modi“ ---------- */
  G.tabExt('modes',()=>{const d=data(),w=won();let h=G.grp('Endgame');
    if(!w)return h+G.row(false,G.swt('#3a3a3a'),'Noch verschlossen','Befreie zuerst die Prinzessin in Schloss Berzom (Welt 9).','');
    let btn='';for(let i=0;i<=Math.min(CFG.maxNg,Math.max(1,d.ngMax));i++)btn+=G.act((d.ng===i?'✓ ':'')+(i?'Stufe '+i:'Aus'),'eg:ng:'+i);
    h+=G.row(d.ng>0,G.swt('#ffb300'),'Neues Spiel plus'+(d.ng?' (Stufe '+d.ng+')':''),'Alle Welten mit stärkeren und goldenen Zombies. Mehr Beute. Besiege den König, dann wird die nächste Stufe frei. Goldene Zombies besiegt: '+d.golden,btn);
    const r=revenge();if(r){const done=!!d.rev[r.week];h+=G.row(done,G.swt('#8e24aa'),'Rache der Brüder: '+G.esc(r.name),'Diese Woche in Welt '+r.welt+'. Neuer Trick: '+r.trick.name+' ('+r.trick.t+'). '+(done?'Diese Woche schon geschafft.':'Große Belohnung einmal pro Woche.'),G.act('Herausfordern','eg:rev'));}
    h+=G.row(false,G.swt('#c9a227'),'Ruhmeshalle','Im Thronsaal von Schloss Berzom steht für jeden Erfolg ein Pokal.','');
    return h;});
  HOOK.shopAct.push((k,a)=>{if(k!=='eg')return false;if(a[1]==='ng')setNg(+a[2]);else if(a[1]==='rev'){if(challenge())return true;}return true;});
  if(G.achDef){G.achDef('eg_ng1','Noch einmal!','Spiel Neues Spiel plus',()=>data().ng>0||data().ngMax>1,2);G.achDef('eg_gold10','Goldgräber','Besiege 10 goldene Zombies',()=>data().golden>=10,2);
    G.achDef('eg_rev','Rache abgewehrt','Besiege einen Bruder bei der Rache der Brüder',()=>data().revWins>=1,3);}
  G.shared.endgame={CFG,data,setNg,revenge,challenge,get rev(){return rev;},get ring(){return ring;}};
});
