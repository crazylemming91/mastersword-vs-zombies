/* Dauerhafte Verbesserungen, die man mit Erfolgspunkten kauft. */
MVZ.mod('perks',function(G){
  'use strict';
  const {HOOK,MOD}=G;
  const MAX=5;
  // [id, Name, Text pro Stufe, Zuwachs pro Stufe] (Vorschlag)
  const PERKS=[
    ['atk','Angriffstempo','schneller zuschlagen und den Bogen spannen',.06],
    ['move','Bewegungstempo','schneller gehen und rennen',.04],
    ['swim','Schwimmtempo','schneller durchs Wasser',.15],
    ['dmg','Schaden','mehr Schaden mit Schwert und Bogen',.05],
    ['hp','Leben','mehr maximale ♥, gerechnet auf dein Grundleben',.05],
    ['coins','Münzen','mehr Münzen beim Aufsammeln',.05],
    ['xp','XP','mehr XP für besiegte Zombies',.05]];
  const data=()=>G.data('perks',{atk:0,move:0,swim:0,dmg:0,hp:0,coins:0,xp:0,hpGiven:0,slots:0});
  const SLOT_MAX=4,slotCost=n=>n+2;          // Vorschlag: 4 zusätzliche Slots für 2, 3, 4 und 5 Punkte
  const cost=lv=>lv+1;                       // Stufe 1 kostet 1 Punkt, Stufe 2 kostet 2 und so weiter
  const pct=v=>Math.round(v*100)+' %';
  function applyHp(){const d=data(),S=G.S,want=Math.round((100+5*(S.level-1))*d.hp*.05);if(want!==d.hpGiven){S.hpPlus=(S.hpPlus||0)+want-d.hpGiven;d.hpGiven=want;}}
  let hpT=0;
  HOOK.start.push(applyHp);
  HOOK.update.push(dt=>{
    const d=data();
    MOD.atkSpeed*=1+d.atk*.06;MOD.pSpeed*=1+d.move*.04;MOD.swim*=1+d.swim*.15;MOD.pDmg*=1+d.dmg*.05;MOD.coins*=1+d.coins*.05;MOD.xp*=1+d.xp*.05;
    hpT-=dt;if(hpT<=0){hpT=1;applyHp();}
  });
  G.shopTab({id:'perks',label:'Erfolgspunkte',render(){
    const d=data();let h=G.grp('Du hast '+G.S.ap+' Erfolgspunkte. Was du hier kaufst, bleibt für immer. Punkte gibt es für Erfolge (Inventar, Tab „Erfolge").');
    for(const p of PERKS){const lv=d[p[0]],full=lv>=MAX,c=cost(lv);
      h+=G.row(lv>0,G.swt(full?'#f4c430':'#7bd3ff'),p[1]+' · Stufe '+lv+' von '+MAX,(lv>0?'jetzt +'+pct(lv*p[3])+' · ':'')+(full?'voll ausgebaut':'nächste Stufe +'+pct((lv+1)*p[3])+' · '+p[2]),
        full?'':'<span class="pr">'+c+(c>1?' Punkte':' Punkt')+'</span>'+G.act('Kaufen','perk:'+p[0],G.S.ap<c));}
    const sl=d.slots,sf=sl>=SLOT_MAX,sc=slotCost(sl);
    h+=G.grp('Inventar-Erweiterung');
    h+=G.row(sl>0,G.swt(sf?'#f4c430':'#7bd3ff'),'Zusätzlicher Slot · '+sl+' von '+SLOT_MAX,sf?'voll ausgebaut':'ein Platz mehr in deiner Leiste für Essen und Bogen',
      sf?'':'<span class="pr">'+sc+' Punkte</span>'+G.act('Kaufen','perk:slot',G.S.ap<sc));
    return h;}});
  HOOK.shopAct.push((k,a)=>{
    if(k!=='perk')return false;
    if(a[1]==='slot'){const d=data(),c=slotCost(d.slots);if(d.slots>=SLOT_MAX)return true;
      if(G.S.ap<c){G.toast('Dir fehlen '+(c-G.S.ap)+' Erfolgspunkte.');G.SND.no();return true;}
      G.S.ap-=c;d.slots++;G.S.slotPlus=(G.S.slotPlus||0)+1;G.SND.buy();G.toast('Du hast jetzt einen Slot mehr.');return true;}
    const d=data(),p=PERKS.find(q=>q[0]===a[1]);if(!p)return true;
    const lv=d[p[0]],c=cost(lv);if(lv>=MAX)return true;
    if(G.S.ap<c){G.toast('Dir fehlen '+(c-G.S.ap)+' Erfolgspunkte.');G.SND.no();return true;}
    G.S.ap-=c;d[p[0]]=lv+1;G.SND.buy();applyHp();G.toast(p[1]+' ist jetzt auf Stufe '+(lv+1)+'.');
    return true;});
  G.shared.perks={PERKS,data};
});
