/* Nach und nach freischalten: Viele Reiter und Orte kommen erst mit dem Level dazu, jeweils mit einer Meldung „Neu: …“.
   Der Kern fragt über G.setLock(fn) nach: fn('tab:<id>') bzw. fn('it:<id>') gibt einen Text zurück, wenn es noch gesperrt ist.
   Was man schon einmal hatte (Level erreicht oder ein Mod öffnet den Reiter von selbst), bleibt für immer offen.
   Alle Level-Grenzen sind Vorschläge. */
MVZ.mod('unlock',function(G){
  'use strict';
  const {HOOK}=G;
  // id, Level, Name für die Meldung, Hinweis wo, Reiter, Orte
  const LIST=[
    {id:'kueche',lv:3,name:'Küche',where:'Im Inventar unter „Küche“. Im Haus kannst du backen.',tabs:['kueche']},
    {id:'pets',lv:3,name:'Tiere',where:'Im Shop unter „Tiere“ gibt es einen Hund.',tabs:['pets']},
    {id:'maker',lv:3,name:'Zombie-Baukasten',where:'Im Inventar unter „Baukasten“ baust du eigene Zombies.',tabs:['maker']},
    {id:'zoo',lv:6,name:'Zoo und Tier-Tricks',where:'Im Inventar unter „Zoo“. Füttere dein Tier, dann lernt es Tricks (Taste T).',tabs:['zoo']},
    {id:'lexikon',lv:5,name:'Zombie-Lexikon',where:'Im Inventar unter „Lexikon“.',tabs:['lexikon']},
    {id:'perks',lv:5,name:'Erfolgspunkte',where:'Im Shop unter „Erfolgspunkte“ tauschst du sie ein.',tabs:['perks']},
    {id:'kochbuch',lv:8,name:'Kochbuch',where:'Im Inventar unter „Küche“. Sammle Zutaten in den Welten und koch im Haus.'},
    {id:'classes',lv:8,name:'Helden',where:'Im Shop unter „Held“ wählst du deinen Helden.',tabs:['classes']},
    {id:'mining',lv:10,name:'Werkbank',where:'Die Werkbank steht im Lager vor dem Haus.',its:['mining-bench']},
    {id:'modes',lv:10,name:'Spielmodi',where:'Im Inventar unter „Modi“. Zuerst gibt es „Nur Bambus“. Unten bei den Rekorden spielt ihr gegeneinander.',tabs:['modes']},
    {id:'pass',lv:10,name:'Abenteuerpass',where:'Im Inventar unter „Pass“ und „Kapitel“.',tabs:['pass','kapitel']},
    {id:'fishing',lv:12,name:'Angeln',where:'Im Shop unter „Angeln“ gibt es eine Angel.',tabs:['rods','fish']},
    {id:'eggs',lv:12,name:'Eier',where:'Im Shop unter „Eier“. Ausbrüten kannst du sie im Haus.',tabs:['eggs','aufzucht']},
    {id:'arena',lv:15,name:'Arena',where:'Das Arena-Tor steht im Lager.',its:['arena']},
    {id:'forge',lv:15,name:'Verstärken',where:'Im Inventar unter „Verstärken“.',tabs:['forge']},
    {id:'shields',lv:15,name:'Schilde',where:'Im Shop unter „Schilde“.',tabs:['shields']},
    {id:'elements',lv:18,name:'Elemente',where:'Im Shop unter „Elemente“ bekommt dein Schwert Feuer, Eis oder Blitz.',tabs:['elements']},
    {id:'dungeon',lv:20,name:'Verliese',where:'In Welt 1, 2 und 3 gibt es je einen Höhleneingang, weit weg vom Lager.',its:['dungeon']},
    {id:'camp',lv:20,name:'Lager ausbauen',where:'Im Shop unter „Lager“.',tabs:['camp']},
    {id:'companions',lv:25,name:'Begleiter',where:'Im Shop unter „Begleiter“ gibt es Eier für Begleiter.',tabs:['companions','ctiere','mount']},
    {id:'kevin',lv:30,name:'Riesen-Kevin',where:'Im Inventar unter „Kevin“.',tabs:['kevin']},
    {id:'tower',lv:150,name:'Turm der Prüfungen',where:'Der Turm steht im Lager links vom Arena-Tor.',its:['tower']},
    {id:'rebirth',lv:100,name:'Wiedergeburt',where:'Im Inventar unter „Wiedergeburt“.',tabs:['rebirth']}];
  const byKey={};
  for(const f of LIST){for(const t of f.tabs||[])byKey['tab:'+t]=f;for(const i of f.its||[])byKey['it:'+i]=f;}
  const data=()=>G.data('unlock',{seen:{},fresh:{},on:true});
  const isOpen=f=>{const d=data();return !d.on||!!d.seen[f.id]||G.S.level>=f.lv;};
  const FRESH_T=240; // Sekunden, so lange zeigt die Hilfe „Neu: …“ (Vorschlag)
  let queue=[],qT=0,lastLv=-1,started=false;

  G.setLock(k=>{const f=byKey[k];if(!f||isOpen(f))return'';return f.name+': ab Level '+f.lv;},
    k=>{const f=byKey[k];if(f&&!data().seen[f.id]){data().seen[f.id]=true;}});

  function mark(silent){
    const d=data(),lv=G.S.level;
    for(const f of LIST){if(d.seen[f.id]||lv<f.lv)continue;d.seen[f.id]=true;
      if(!silent){d.fresh[f.id]=FRESH_T;queue.push(f);}}
  }
  HOOK.start.push(()=>{queue=[];qT=1.5;mark(true);lastLv=G.S.level;started=true;});
  HOOK.update.push(dt=>{
    if(!started)return;
    if(G.S.level!==lastLv){if(G.S.level>lastLv)mark(false);else mark(true);lastLv=G.S.level;}
    if(queue.length){qT-=dt;if(qT<=0){const f=queue.shift();qT=3.4;G.toast('Neu: '+f.name+'! '+f.where);G.beep(880,.12,'triangle',.05);setTimeout(()=>G.beep(1320,.18,'triangle',.05),120);}}
    {const d=data();for(const id in d.fresh){d.fresh[id]-=dt;if(d.fresh[id]<=0)delete d.fresh[id];}
      const it=G.state==='play'&&G.getInteract();if(it){const f=byKey['it:'+it.id];if(f)delete d.fresh[f.id];}}
  });
  // Reiter als gesehen merken, sobald man ihn öffnet (hud läuft auch im Shop)
  HOOK.hud.push(()=>{if(G.state!=='shop')return;const on=document.querySelector('#tabs .on');if(on){const f=byKey['tab:'+on.dataset.tab],d=data();if(f&&d.fresh[f.id]!==undefined)delete d.fresh[f.id];}});

  /* Für die „Was jetzt?“-Hilfe und Tests */
  G.shared.unlock={LIST,isOpen:id=>{const f=LIST.find(x=>x.id===id);return !f||isOpen(f);},
    fresh(){const d=data(),out=[];for(const f of LIST)if(d.fresh[f.id]!==undefined)out.push(f);return out;},
    seen(id){const d=data();delete d.fresh[id];},
    next(){const lv=G.S.level;return LIST.filter(f=>!isOpen(f)).sort((a,b)=>a.lv-b.lv)[0]||null;},
    setOn(v){data().on=!!v;},get on(){return data().on;}};
});
