/* Musik (Etappe 4, neu): kurze Flöten-Melodien zum Mitsummen, für jede Welt eine eigene, dazu ein Lied für das Lager
   und eins für Höhlen, Turm und andere versteckte Orte. Alle Melodien sind eigene, für dieses Spiel geschrieben.
   Die Stimmung ist die einer kleinen Holzflöte mit Harfe darunter. Nachts ist es still.
   Schreibweise: jeder Schritt ist eine Achtelnote. „.“ hält den Ton davor, „-“ ist eine Pause.
   Bass: ein Ton pro Takt, gezupft wie eine Harfe (Grundton, dann Quinte). Für Tests: G.shared.music */
MVZ.mod('music',function(G){
  'use strict';
  const {HOOK,P}=G;
  const N={C:0,'C#':1,D:2,'D#':3,E:4,F:5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11};
  const hz=s=>{const m=/^([A-G]#?)(\d)$/.exec(s);return m?440*Math.pow(2,(N[m[1]]+12*(+m[2]+1)-69)/12):0;};
  // Noten in [Frequenz, Länge in Schritten]; 0 = Pause
  function seq(t){const tk=t.trim().split(/[\s|]+/),out=[];for(const x of tk){if(x==='.'){if(out.length)out[out.length-1][1]++;else out.push([0,1]);}else if(x==='-')out.push([0,1]);else out.push([hz(x),1]);}
    const steps=[];for(const n of out){steps.push(n);for(let k=1;k<n[1];k++)steps.push(null);}return steps;}
  const bassSeq=t=>t.trim().split(/\s+/).map(hz);
  /* step: Sekunden pro Achtel, bar: Achtel pro Takt, voice: flute (Holzflöte), bell (Glöckchen), reed (tiefe Rohrflöte) */
  const TRACKS={
    wiese:{name:'Wiesenlied',step:.19,bar:6,voice:'flute',
      mel:seq(`D5 . B4 . G4 . | C5 . A4 . F#4 . | G4 . A4 . B4 C5 | D5 . . . . - |
               E5 . D5 . C5 . | B4 . A4 . G4 . | A4 . B4 . A4 F#4 | G4 . . . . - |
               B4 . D5 . G5 . | F#5 . E5 . D5 . | C5 . E5 . A4 . | B4 . . . . - |
               C5 . B4 . A4 . | D5 . C5 . F#4 . | G4 . . B4 A4 . | G4 . . . . -`),
      bass:bassSeq('G2 C3 G2 D3 C3 G2 D3 G2 G2 D3 A2 G2 C3 D3 D3 G2')},
    stein:{name:'Steingänge',step:.2,bar:8,voice:'flute',
      mel:seq(`D4 . F4 . A4 . G4 F4 | E4 . . C4 D4 . - - | A4 . C5 . B4 . A4 G4 | A4 . . . - - - - |
               F4 . G4 . A4 . C5 . | B4 . G4 . E4 . F4 G4 | A4 . G4 F4 E4 . C4 . | D4 . . . - - - -`),
      bass:bassSeq('D2 C2 F2 A2 D2 G2 C2 D2')},
    see:{name:'Seeschimmer',step:.22,bar:6,voice:'flute',
      mel:seq(`C5 . . A4 . . | F4 . G4 A4 . . | A#4 . . A4 . G4 | A4 . . . . - |
               C5 . . D5 . C5 | A#4 . . G4 . . | A4 . . G4 . E4 | F4 . . . . -`),
      bass:bassSeq('F2 A#2 G2 F2 F2 G2 C3 F2')},
    feuer:{name:'Feuerberg',step:.19,bar:8,voice:'reed',drum:true,
      mel:seq(`E4 . F4 . E4 . . B3 | C4 . B3 . A3 . B3 . | E4 . G4 . F4 E4 D4 . | E4 . . . - - - - |
               G4 . F4 . E4 . F4 G4 | A4 . . G4 F4 . E4 . | D4 . F4 . E4 . D4 C4 | B3 . . . E4 . . .`),
      bass:bassSeq('E2 E2 C2 B1 E2 F2 D2 E2')},
    irr:{name:'Irrgarten',step:.26,bar:8,voice:'flute',
      mel:seq(`A4 . . E4 . . C5 . | B4 . . . G#4 . - - | A4 . . E4 . . D5 . | C5 . . . B4 . - - |
               E5 . . D5 C5 . B4 . | A4 . . F4 . . E4 . | D4 . F4 . G#4 . B4 . | A4 . . . . . - -`),
      bass:bassSeq('A2 E2 A2 E2 C3 F2 D2 A2')},
    lava:{name:'Lavainseln',step:.18,bar:8,voice:'reed',drum:true,
      mel:seq(`C4 . G4 . C5 . B4 C5 | D5 . C5 . G4 . . . | A#4 . A4 . G4 . F4 . | G4 . . . - - - - |
               D#5 . D5 . C5 . G4 . | G#4 . G4 . F4 . D#4 . | D4 . F4 . G4 . B4 . | C5 . . . - - - -`),
      bass:bassSeq('C2 C2 G#1 G1 G#1 F1 G1 C2')},
    frost:{name:'Frostglocken',step:.21,bar:6,voice:'bell',
      mel:seq(`F#5 . . E5 D5 . | C#5 . . . B4 . | D5 . . C#5 B4 . | A#4 . . . . - |
               B4 . D5 . F#5 . | G5 . F#5 . E5 . | D5 . C#5 . A#4 . | B4 . . . . -`),
      bass:bassSeq('B2 G2 E2 F#2 B2 E2 F#2 B2')},
    sumpf:{name:'Gruselsumpf',step:.24,bar:8,voice:'reed',
      mel:seq(`G3 . . A#3 . A3 G3 . | F#3 . . . D3 . - - | G3 . A#3 . D4 . C#4 . | D4 . . . - - - - |
               D#4 . D4 . C4 . A#3 . | A3 . C4 . F#3 . . . | G3 . A3 . A#3 . F#3 . | G3 . . . - - - -`),
      bass:bassSeq('G1 D2 G1 D2 C2 D2 C2 G1')},
    schloss:{name:'Schloss Berzom',step:.17,bar:8,voice:'flute',drum:true,
      mel:seq(`D4 . F#4 . A4 . . . | D5 . . . A4 . - - | B4 . A4 . G4 . F#4 . | E4 . . . - - - - |
               F#4 . A4 . D5 . . . | E5 . D5 . C#5 . B4 . | A4 . G4 . E4 . C#4 . | D4 . . . - - - -`),
      bass:bassSeq('D2 D2 G2 A2 D2 A2 A2 D2')},
    lager:{name:'Zuhause',step:.23,bar:6,voice:'flute',
      mel:seq(`E4 . G4 . C5 . | B4 . . A4 G4 . | A4 . F4 . D4 . | G4 . . . . - |
               E4 . G4 . C5 . | D5 . . E5 D5 . | C5 . G4 . E4 . | C5 . . . . -`),
      bass:bassSeq('C3 G2 F2 G2 C3 G2 F2 C3')},
    hoehle:{name:'Tief unten',step:.22,bar:8,voice:'reed',
      mel:seq(`E4 . - E4 G4 . F#4 . | E4 . - - B3 . - - | E4 . - E4 A4 . G4 . | F#4 . - - D#4 . - - |
               G4 . - G4 B4 . A4 . | G4 . F#4 . E4 . D#4 . | E4 . . . - - - - | - - - - - - - -`),
      bass:bassSeq('E2 E2 E2 B1 E2 A1 B1 E2')},
    /* Etappe 6 (neu, eigene Noten): Unterwasser und Masmia */
    berzom:{name:'Versunkenes Berzom',step:.27,bar:6,voice:'flute',      // ruhig und schwebend, E-Dur mit Ais für den Traum-Klang
      mel:seq(`B4 . . E5 . . | D#5 . C#5 . B4 . | G#4 . . A4 B4 . | F#4 . . . . - |
               E4 . G#4 . B4 . | C#5 . . B4 . A#4 | B4 . . F#4 . G#4 | E4 . . . . -`),
      bass:bassSeq('E2 C#3 A2 B2 E2 A2 B2 E2')},
    tiefsee:{name:'Tiefsee',step:.3,bar:8,voice:'bell',                  // tief und weit, wie Tropfen im dunklen Wasser
      mel:seq(`D4 . . . A4 . . . | G4 . F4 . E4 . . . | F4 . . . C5 . . . | A4 . . . - - - - |
               B4 . . . A4 . G4 . | F4 . . . E4 . D4 . | E4 . . . A3 . . . | D4 . . . - - - -`),
      bass:bassSeq('D2 G2 F2 A2 G2 D2 A1 D2')},
    masmia:{name:'Tempel Masmia',step:.26,bar:8,voice:'reed',            // geheimnisvoll
      mel:seq(`A3 . C4 . E4 . D#4 . | E4 . . . - - B3 . | C4 . E4 . G#4 . F4 . | E4 . . . - - - - |
               F4 . . E4 D#4 . E4 . | G#4 . . . F4 . E4 . | D4 . C4 . B3 . G#3 . | A3 . . . - - - -`),
      bass:bassSeq('A1 E2 A1 E2 F1 E2 D2 A1')},
    magier:{name:'Der Schwarze Magier',step:.15,bar:8,voice:'reed',drum:true,   // dramatisch, für den Endkampf
      mel:seq(`C4 C4 . G4 . F#4 G4 . | D#4 . D4 . C4 . . . | C4 C4 . G#4 . G4 G#4 . | B4 . . . G4 . . . |
               C5 . B4 . G#4 . G4 . | F4 . G4 . G#4 . D4 . | D#4 . F4 . D4 . B3 . | C4 . . . G3 . . .`),
      bass:bassSeq('C2 C2 G#1 G1 G#1 F1 G1 C2')}};
  const BY_WORLD=['wiese','stein','see','feuer','irr','lava'];
  function trackId(){const w=G.W,i=G.S.world;if(!w)return'wiese';
    try{const ms=G.shared.masmia;if(ms&&ms.fight&&ms.fight())return'magier';}catch(e){}
    if(w.uw)return w.uw===1?'berzom':w.uw>=8?'masmia':'tiefsee';     // Unterwasser: 1 Hub, 2 bis 7 U1 bis U6, 8 Masmia
    if(w.abyss==='abyss')return'tiefsee';
    if(i>=6&&!w.main)return'hoehle';
    if(G.inLager(P.x,P.z)&&!w.castle)return'lager';
    if(i<6)return BY_WORLD[i];
    if(w.castle)return'schloss';const n=(w.name||'').toLowerCase();if(n.includes('frost'))return'frost';if(n.includes('sumpf'))return'sumpf';return'wiese';}
  const data=()=>G.data('music',{on:true});
  let on=true,acc=0,i=0,cur='',quiet=0,btn=null,bus=null,echo=null,mv=null;
  const vol=()=>Math.max(0,Math.min(1,G.VOL?+G.VOL.music:1));   // Musik-Lautstärke (Regler in mods/qol.js)
  const night=()=>{const c=G.shared.clock;return !!(c&&(c.night||c.bloodMoon));};
  function label(){if(btn)btn.textContent='Musik: '+(on?'an':'aus');}
  // ---------- Klang ----------
  function out(){const AC=G.AC;if(!AC)return null;if(bus&&bus.context===AC)return bus;
    mv=AC.createGain();mv.gain.value=vol();mv.connect(AC.destination);
    bus=AC.createGain();bus.gain.value=1;bus.connect(mv);
    try{echo=AC.createDelay(1);echo.delayTime.value=.27;const fb=AC.createGain();fb.gain.value=.28;const wet=AC.createGain();wet.gain.value=.22;const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2200;
      bus.connect(echo);echo.connect(lp);lp.connect(fb);fb.connect(echo);lp.connect(wet);wet.connect(mv);}catch(e){}
    return bus;}
  function setVol(){if(mv){const v=vol();if(mv.gain.value!==v)mv.gain.value=v;}}
  function note(f,dur,voice,vol){const AC=G.AC,o0=out();if(!AC||!o0||!f)return;try{
    const t=AC.currentTime+.01,g=AC.createGain(),o=AC.createOscillator();
    if(voice==='bell'){o.type='sine';o.frequency.value=f;const o2=AC.createOscillator(),g2=AC.createGain();o2.type='sine';o2.frequency.value=f*2.76;g2.gain.value=.25;o2.connect(g2);g2.connect(g);o2.start(t);o2.stop(t+dur+.8);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0008,t+dur+.7);}
    else{const reed=voice==='reed';o.type=reed?'triangle':'sine';o.frequency.value=f;
      const h=AC.createOscillator(),hg=AC.createGain();h.type=reed?'square':'triangle';h.frequency.value=f*(reed?1:2);hg.gain.value=reed?.06:.12;h.connect(hg);hg.connect(g);h.start(t);h.stop(t+dur+.2);
      // Vibrato wie beim Blasen, setzt erst nach kurzer Zeit ein
      if(dur>.3){const l=AC.createOscillator(),lg=AC.createGain();l.frequency.value=5.2;lg.gain.setValueAtTime(0,t);lg.gain.linearRampToValueAtTime(f*.012,t+Math.min(.35,dur*.6));l.connect(lg);lg.connect(o.frequency);lg.connect(h.frequency);l.start(t);l.stop(t+dur+.2);}
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.045);g.gain.setValueAtTime(vol*.9,t+Math.max(.06,dur-.06));g.gain.linearRampToValueAtTime(0,t+dur+.12);}
    o.connect(g);g.connect(o0);o.start(t);o.stop(t+dur+.9);}catch(e){}}
  function pluck(f,dur,vol){const AC=G.AC,o0=out();if(!AC||!o0||!f)return;try{const t=AC.currentTime+.01,o=AC.createOscillator(),g=AC.createGain();o.type='triangle';o.frequency.value=f;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.006);g.gain.exponentialRampToValueAtTime(.0008,t+dur);o.connect(g);g.connect(o0);o.start(t);o.stop(t+dur+.05);}catch(e){}}
  const VOL={flute:.05,reed:.04,bell:.045};
  HOOK.start.push(()=>{
    on=data().on;
    if(!btn){const x=document.getElementById('btnXmas');
      if(x&&x.parentNode){btn=document.createElement('button');btn.type='button';btn.className='ghost';btn.id='btnMusic';x.parentNode.insertBefore(btn,x);
        btn.addEventListener('click',()=>{on=!on;data().on=on;label();G.save();});}}
    label();});
  HOOK.world.push(()=>{i=0;acc=0;quiet=1.5;});
  let last=[];
  HOOK.update.push(dt=>{
    if(!on||!G.S.sound||vol()<=0)return;setVol();
    if(night()&&!(G.W&&G.W.uw>=8)){quiet=3;i=0;return;}   // nachts keine Musik (im Tempel Masmia schon), am Morgen fängt das Lied von vorne an
    if(quiet>0){quiet-=dt;return;}
    const id=trackId(),t=TRACKS[id];if(cur!==id){cur=id;i=0;acc=0;quiet=.6;return;}
    acc+=Math.min(dt,.1);if(acc<t.step)return;acc-=t.step;
    const k=i%t.mel.length,n=t.mel[k];
    if(n&&n[0])note(n[0],n[1]*t.step*.96,t.voice,VOL[t.voice]);
    if(k%t.bar===0){const b=t.bass[(k/t.bar)%t.bass.length];if(b)pluck(b,t.step*t.bar*.9,.05);}
    else if(k%t.bar===Math.floor(t.bar/2)){const b=t.bass[Math.floor(k/t.bar)%t.bass.length];if(b)pluck(b*1.5,t.step*t.bar*.45,.03);}
    if(t.drum){const o=out();if(k%8===0)G.noise(.09,.05,160,o);else if(k%8===4)G.noise(.05,.03,320,o);}
    last=[id,k];
    i++;if(k===t.mel.length-1)quiet=1.2;              // kurze Atempause, bevor das Lied wieder beginnt
  });
  G.shared.music={TRACKS,BY_WORLD,trackId,note,get on(){return on;},set(v){on=!!v;data().on=on;label();},get pos(){return i;},get track(){return cur;},get last(){return last;},setVol,get vol(){return vol();},get gain(){return mv?mv.gain.value:null;}};
});
