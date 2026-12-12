/* Truhen-Jingle (Idee des Erfinders): Beim Öffnen einer Truhe erst Spannung, dann ein Sieges-Akkord.
   Eigene Komposition: chromatisch aufsteigendes Zittern mit Trommelwirbel, dann ein heller Dur-Akkord mit Glitzer.
   G.SND.chest(1) normale Truhe (etwa 2 s), G.SND.chest(2) seltene oder legendäre Truhe (etwa 3,3 s, Tonart springt höher).
   Längen und Lautstärken sind Vorschläge. Für Tests: G.shared.jingle */
MVZ.mod('jingle',function(G){
  'use strict';
  const VOL=.05;                                                    // Vorschlag
  let last=-9,played=0;
  const dst=(A,OA)=>{if(OA||!G.sfxOut)return A.destination;try{return G.sfxOut()||A.destination;}catch(e){return A.destination;}};   // im Spiel über den Geräusche-Regler
  const hz=n=>440*Math.pow(2,(n-69)/12);                            // MIDI-Nummer zu Hertz
  function ctx(){if(!G.S.sound)return null;let A=G.AC;if(!A){try{G.beep(20,.01,'sine',.00001);}catch(e){}A=G.AC;}
    if(A&&A.state==='suspended')try{A.resume();}catch(e){}return A||null;}
  function tone(A,out,n,t,d,type,v,det){const o=A.createOscillator(),g=A.createGain();o.type=type;o.frequency.setValueAtTime(hz(n),t);if(det)o.detune.setValueAtTime(det,t);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+.015);g.gain.setValueAtTime(v,t+d*.4);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(g);g.connect(out);o.start(t);o.stop(t+d+.02);}
  function roll(A,out,t,d,v){const len=Math.floor(A.sampleRate*d),b=A.createBuffer(1,len,A.sampleRate),a=b.getChannelData(0);
    for(let i=0;i<len;i++){const p=i/len,beat=(Math.sin(i/A.sampleRate*Math.PI*2*(14+p*16))>0)?1:.35;a[i]=(Math.random()*2-1)*beat;}
    const s=A.createBufferSource(),f=A.createBiquadFilter(),g=A.createGain();s.buffer=b;f.type='lowpass';f.frequency.setValueAtTime(300,t);f.frequency.exponentialRampToValueAtTime(2400,t+d);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+d*.95);g.gain.exponentialRampToValueAtTime(.0001,t+d+.05);s.connect(f);f.connect(g);g.connect(out);s.start(t);s.stop(t+d+.06);}
  function play(lv,OA){
    const A=OA||ctx();if(!A)return false;
    if(!OA){if(G.time-last<.6)return false;last=G.time;played++;}
    const big=lv>=2,t0=A.currentTime+.03,out=A.createGain();out.gain.value=VOL/.05*.9;out.connect(dst(A,OA));
    /* 1. Spannung: zitternde Töne steigen Halbton für Halbton und werden schneller */
    const steps=big?10:6,base=big?55:55,up=big?1.55:.9;let t=t0;
    for(let i=0;i<steps;i++){const len=up/steps,reps=2+Math.floor(i*(big?.5:.6));
      for(let r=0;r<reps;r++){const tt=t+r*len/reps;const cr=.5+i/steps;tone(A,out,base+i,tt,len/reps*.9,'triangle',.09*cr);tone(A,out,base+i+(r%2?7:3),tt,len/reps*.8,'square',.022*cr);}
      t+=len;}
    roll(A,out,t0,up,big?.22:.16);
    /* 2. Kurze Pause, dann der Akkord */
    const hit=t+(big?.12:.07),root=big?74:72;                       // C-Dur, legendär eine Stufe höher (D-Dur)
    for(const n of[root-12,root,root+4,root+7,root+12,root+14])tone(A,out,n,hit,big?1.9:1.2,n<root?'triangle':'square',n<root?.07:.018,0);
    if(big)for(const n of[root,root+4,root+7])tone(A,out,n,hit,1.9,'sawtooth',.012,9),tone(A,out,n,hit,1.9,'sawtooth',.012,-9);
    /* Lauf nach oben und Glitzer */
    [root+4,root+7,root+12,root+16,root+19].forEach((n,i)=>tone(A,out,n,hit+.05+i*.06,.25,'triangle',.04));
    const gl=big?12:6;for(let i=0;i<gl;i++)tone(A,out,root+31-(i%6)*2-(i>=6?5:0),hit+.38+i*.075,.18,'sine',.035);
    tone(A,out,root+24,hit+.38+gl*.075,big?1.1:.7,'sine',.05);
    try{if(G.shared.music&&G.shared.music.duck)G.shared.music.duck(big?3.4:2.2);}catch(e){}
    return true;}
  G.SND.chest=lv=>{try{return play(lv||1);}catch(e){return false;}};
  /* Hinweis-Ruf: eine kleine Fee pfeift freundlich nach oben, dann klingeln drei Glöckchen und es glitzert (eigene Melodie, Vorschlag) */
  let lastHint=-99,hints=0;
  function hint(OA){const A=OA||ctx();if(!A)return false;if(!OA){if(G.time-lastHint<6)return false;lastHint=G.time;hints++;}
    const t=A.currentTime+.03,out=A.createGain();out.gain.value=.85;out.connect(dst(A,OA));
    // Pfiff: zweimal kurz nach oben gleiten, mit leichtem Flattern
    for(const[st,f0,f1,d]of[[0,hz(76),hz(83),.16],[.2,hz(79),hz(88),.24]]){const o=A.createOscillator(),g=A.createGain(),lf=A.createOscillator(),lg=A.createGain();
      o.type='sine';o.frequency.setValueAtTime(f0,t+st);o.frequency.exponentialRampToValueAtTime(f1,t+st+d*.7);lf.frequency.value=22;lg.gain.value=f1*.018;lf.connect(lg);lg.connect(o.frequency);
      g.gain.setValueAtTime(.0001,t+st);g.gain.exponentialRampToValueAtTime(.09,t+st+.03);g.gain.exponentialRampToValueAtTime(.0001,t+st+d);o.connect(g);g.connect(out);o.start(t+st);lf.start(t+st);o.stop(t+st+d+.02);lf.stop(t+st+d+.02);}
    // drei Glöckchen und Glitzer
    [[.5,88],[.62,84],[.74,91]].forEach(([st,n])=>{tone(A,out,n,t+st,.45,'sine',.05);tone(A,out,n+12,t+st,.2,'sine',.015);});
    for(let i=0;i<7;i++)tone(A,out,96-(i%3)*3+(i>3?2:0),t+.86+i*.045,.12,'sine',.022);
    return true;}
  /* Die Fee spricht „Psst, schau mal!“ mit der deutschen Stimme des Geräts (Web Speech, läuft ohne Internet, wenn das Gerät eine deutsche Stimme hat).
     Danach kommen Pfiff und Glöckchen. Ohne deutsche Stimme gibt es nur Pfiff und Glöckchen. Stimmhöhe und Tempo sind Vorschläge. */
  const SAY='Psst, schau mal!',PITCH=1.9,RATE=1.05;
  let voice=null;
  function pickVoice(){try{const vs=speechSynthesis.getVoices().filter(v=>/^de/i.test(v.lang));if(!vs.length)return null;
      return vs.find(v=>/female|frau|anna|petra|helena|katja|hedda|marlene|vicki|google deutsch/i.test(v.name))||vs[0];}catch(e){return null;}}
  try{if(window.speechSynthesis){voice=pickVoice();speechSynthesis.addEventListener&&speechSynthesis.addEventListener('voiceschanged',()=>{voice=pickVoice();});}}catch(e){}
  let spoken=0;
  function speak(after){try{if(!window.speechSynthesis||!G.S.sound)return false;voice=voice||pickVoice();if(!voice)return false;
      const u=new SpeechSynthesisUtterance(SAY);u.voice=voice;u.lang=voice.lang;u.pitch=PITCH;u.rate=RATE;u.volume=.9*Math.max(0,Math.min(1,G.VOL?+G.VOL.sfx:1));
      let done=false;const go=()=>{if(done)return;done=true;after();};u.onend=go;u.onerror=go;setTimeout(go,2200);
      speechSynthesis.cancel();speechSynthesis.speak(u);spoken++;return true;}catch(e){return false;}}
  G.SND.hint=()=>{try{if(G.time-lastHint<6)return false;if(speak(()=>{lastHint=-99;hint();}))return true;return hint();}catch(e){return false;}};
  /* Tipps, die mit „Psst“, „Tipp“ oder „Hinweis“ beginnen, bekommen den Ruf automatisch */
  const toast0=G.toast;G.toast=function(t){try{if(/^(Psst|Tipp|Hinweis)/.test(String(t)))G.SND.hint();}catch(e){}return toast0.apply(this,arguments);};
  /* Zum Anhören außerhalb des Spiels: als WAV-Daten (Base64) */
  async function render(lv){const sr=44100,O=new OfflineAudioContext(1,sr*(lv==='hint'?2:4),sr);if(lv==='hint')hint(O);else play(lv,O);const b=await O.startRendering(),d=b.getChannelData(0),n=d.length;
    const buf=new ArrayBuffer(44+n*2),v=new DataView(buf),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
    w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
    let peak=0;for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(d[i]));const k=peak>0?.9/peak:1;for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,d[i]*k))*32767,true);
    let s='';const u=new Uint8Array(buf);for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s);}
  G.shared.jingle={play:G.SND.chest,hint:G.SND.hint,render,get spoken(){return spoken;},get voice(){return voice?voice.name+' '+voice.lang:'';},get played(){return played;},get hints(){return hints;}};
});
