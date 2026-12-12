/* Wetter zum Mitspielen (Etappe 4). Braucht mods/weather.js, mods/elements.js und mods/house.js.
   - Gewitter: Wer das Blitz-Schwert trägt, lädt seine Fähigkeiten doppelt so schnell auf. Dazu springt der Blitz auf einen Zombie mehr über.
   - Regen (auch Gewitter und Hagel mit Regen): Die Felder im Lager wachsen doppelt so schnell.
   - Schnee: Getreide wächst nur halb so schnell (Vorschlag, damit Wetter auch mal stört).
   Alle Zahlen sind Vorschläge. Für Tests: G.shared.weatherplay */
MVZ.mod('weatherplay',function(G){
  'use strict';
  const {HOOK,P}=G;
  const STORM_ABIL=2;   // Fähigkeiten laden im Gewitter so viel schneller auf (mit Blitz-Schwert)
  const STORM_CHAIN=1;  // so viele Zombies mehr trifft der überspringende Blitz
  const RAIN_GROW=2;    // Felder wachsen bei Regen so viel schneller
  const SNOW_GROW=.5;   // und bei Schnee so viel langsamer
  const W=()=>G.shared.weather,EL=()=>G.shared.elements,HS=()=>G.shared.house;
  const blitzOn=()=>{const e=EL();return !!(e&&e.on==='blitz');};
  const storm=()=>{const w=W();return !!(w&&w.storm);};
  const charged=()=>storm()&&blitzOn();
  function growMul(){const w=W();if(!w)return 1;if(w.rain)return RAIN_GROW;if(w.snow)return SNOW_GROW;return 1;}
  let chainBase=null,told='';
  HOOK.update.push(dt=>{
    // Fähigkeiten: der Kern zieht dt schon ab, wir ziehen den Rest dazu ab
    if(charged()&&P.acd)for(let i=0;i<P.acd.length;i++)if(P.acd[i]>0)P.acd[i]=Math.max(0,P.acd[i]-dt*(STORM_ABIL-1));
    // überspringender Blitz
    const e=EL();if(e&&e.CFG&&'chain' in e.CFG){if(chainBase===null)chainBase=e.CFG.chain;e.CFG.chain=chainBase+(charged()?STORM_CHAIN:0);}
    // Felder im Lager
    const h=HS(),m=growMul();
    if(h&&m!==1){const g=G.data('house').g,rate=1/(h.growSeconds||180);if(g)for(let i=0;i<g.length;i++)if(g[i]<1)g[i]=Math.max(0,Math.min(1,g[i]+dt*rate*(m-1)));}
    // kurze Meldung beim Wechsel
    const k=charged()?'storm':(h&&G.inLager(P.x,P.z)&&m>1)?'rain':'';
    if(k!==told){told=k;if(k==='storm')G.toast('Gewitter! Dein Blitz-Schwert lädt die Fähigkeiten doppelt so schnell auf.');else if(k==='rain')G.toast('Es regnet: Die Felder wachsen doppelt so schnell.');}
  });
  HOOK.hud.push(st=>{if(charged())st.push('Blitz-Schwert geladen: Fähigkeiten 2× schneller');else if(G.inLager(P.x,P.z)&&growMul()>1&&HS())st.push('Regen: Felder wachsen 2× schneller');});
  G.shared.weatherplay={STORM_ABIL,STORM_CHAIN,RAIN_GROW,SNOW_GROW,charged,growMul};
});
