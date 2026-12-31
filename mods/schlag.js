/* Schlag-Update und bunte Münzen (Wunsch des Erfinders, WUENSCHE.md vom 21.12., Abschnitt 8, Foto 18748). Gilt im Abenteuer mit dem Schwert.
   - Zwei Schläge zum Auswählen (Inventar, Reiter „Schwerter“; Taste N; Handy-Knopf rechts über „Schlag“):
       Halbkreisschlag: ×1,25 Schaden, ×0,75 Schlag-Tempo, trifft bis zu 5 Zombies in einer Reihe oder im Halbkreis vor dir   (Erfinder)
       Normalo: alles wie bisher                                                                                         (Erfinder)
   - Schlag-Bewegung: verschiedene Schläge im Wechsel (Erfinder: waagrecht, schräg hoch, schräg runter, senkrecht; 22.12. dazu Rückhand, Stich und Faust-Schläge, auch in der Hardcore-Welt).
     Ego-Sicht und Außenansicht (Kern: G.SWING.hand / G.SWING.arm). Der Halbkreisschlag ist immer ein weiter waagrechter Schwung mit Bogen-Spur (Vorschlag).
   - Schaden als Zahl über dem Zombie und „82/100“-Leben-Balken: gibt es schon im Kern (floatText „−18 ♥“, Namensschilder #ztags).
   - Zombie mit dem Schwert besiegt: großer Stern und Schwert-Blitz (Erfinder). todfx.js zeigt dazu weiter sein Umfallen mit kleinen Kreisel-Sternchen;
     hier kommt nur der große Stern und der Blitz-Schnitt dazu, nichts doppelt.
   - Bunte Münzen von Zombies (nur Abenteuer, nicht Hardcore-Welt und nicht Party-Insel): Gelb 1, Blau 8, Rot 10, Grün 25, Lila 50 (Erfinder),
     Chance 55 / 35 / 13,5 / 5 / 1 auf 100 % umgerechnet (Vater: ja). Wert als Zuschlag auf die bisherige Münzzahl (Vorschlag, siehe CFG.BONUS).
     Kern: z.coinDrop {f,col,cls} geht an dropCoins, die Münze liegt in ihrer Farbe am Boden, Aufheben zeigt die Zahl in der Farbe.
   Zahlen ohne „Erfinder“ sind Vorschläge (CFG). Für Tests: G.shared.schlag */
MVZ.mod('schlag',function(G){
  'use strict';
  const {HOOK,MOD,P,M}=G,SH=G.shared;
  const err=e=>console.error('Mod-Fehler',e);

  /* ================= Werte ================= */
  const CFG={
    HALB:{dmg:1.25,spd:.75,n:5,cos:0,r:4},   // Erfinder: ×1,25 Schaden, ×0,75 Tempo, bis 5 Zombies. Halbkreis (cos 0 = 180°) und Reichweite 4: Vorschlag
    NORM:{n:3,cos:.55,r:3.3},                 // wie bisher im Kern
    KEY:'KeyN',                               // Vorschlag: Taste zum Umschalten
    /* Erfinder: Farbe, Wert, Chance in Prozent (55 oder 65 für Gelb: wir nehmen 55, Summe 109,5 wird auf 100 % umgerechnet) */
    COINS:[{id:'gelb',name:'Gelb',v:1,p:55,col:'#f4c430'},{id:'blau',name:'Blau',v:8,p:35,col:'#3d8ef5'},{id:'rot',name:'Rot',v:10,p:13.5,col:'#e8403a'},
           {id:'gruen',name:'Grün',v:25,p:5,col:'#38c24a'},{id:'lila',name:'Lila',v:50,p:1,col:'#a24ee6'}],
    /* Vorschlag Balance: die Farbe gibt einen Zuschlag auf die bisherige Münzzahl des Zombies: Faktor = 1 + (Wert − 1) × 2 %.
       Gelb ×1 (wie bisher), Blau ×1,14, Rot ×1,18, Grün ×1,48, Lila ×1,98. Im Mittel ×1,098 (knapp 10 % mehr Zombie-Münzen). */
    BONUS:.02,
    DARK:.72,                                 // 31.12. (Vater): Zombie-Münzen haben dieselben Farben wie die anderen Münzen, nur dunkler. Wie dunkel: Vorschlag
    STAR:.8,                                  // Vorschlag: so lange leuchten Stern und Schwert-Blitz
    FX_MAX:10                                 // Vorschlag: höchstens so viele Sterne gleichzeitig
  };
  const PSUM=CFG.COINS.reduce((a,c)=>a+c.p,0);
  const darkCol=c=>G.hex(c.col).map(v=>v*CFG.DARK);                                   // Farbe der Zombie-Münze (Boden)
  const cssCol=(c,k)=>'rgb('+G.hex(c.col).map(v=>Math.round(v*CFG.DARK*(k||1)*255)).join(',')+')';   // dieselbe Farbe für das Symbol im Inventar
  const coinF=c=>1+(c.v-1)*CFG.BONUS;
  const MEAN=CFG.COINS.reduce((a,c)=>a+c.p/PSUM*coinF(c),0);
  const DEF={mode:'normalo',hint:false,cc:{gelb:0,blau:0,rot:0,gruen:0,lila:0},stars:0};
  const D=()=>{const d=G.data('schlag',DEF);if(!d.cc)d.cc={};for(const c of CFG.COINS)if(!(d.cc[c.id]>=0))d.cc[c.id]=0;if(d.mode!=='halb')d.mode='normalo';return d;};
  const halb=()=>D().mode==='halb';
  const SW=G.SWING||null;
  const HW=()=>SH.hcwelt||null;
  const inHC=()=>{try{const h=HW();return !!(h&&h.inWorld());}catch(e){return false;}};
  const inParty=()=>{try{const p=SH.party;return !!(p&&p.idx!=null&&G.S.world===p.idx);}catch(e){return false;}};
  const swordIn=()=>G.sel==='sword'&&!G.S.disarmed;

  /* ================= Schlag wählen ================= */
  function setMode(m,quiet){const d=D();m=m==='halb'?'halb':'normalo';if(d.mode===m&&quiet)return m;d.mode=m;sig='';
    if(!quiet){G.toast(m==='halb'?'Halbkreisschlag: mehr Schaden, trifft bis zu 5 Zombies, aber langsamer.':'Normalo: dein normaler Schlag.');G.beep(m==='halb'?520:700,.08,'triangle',.04,m==='halb'?-200:200);}
    try{if(G.state==='inv'&&G.renderShop)G.renderShop();}catch(e){}
    return m;}
  const toggle=()=>setMode(halb()?'normalo':'halb');

  /* Stellschrauben jedes Bild (vor Spieler und Zombies) */
  HOOK.update.push(()=>{
    if(!SW)return;
    const on=halb()&&swordIn()&&!inHC();
    const c=on?CFG.HALB:CFG.NORM;SW.n=c.n;SW.cos=c.cos;SW.r=c.r;
    if(on){MOD.pDmg*=CFG.HALB.dmg;MOD.atkSpeed*=CFG.HALB.spd;}
  });

  /* ================= Schlag-Bewegung: verschiedene Schläge im Wechsel =================
     22.12. (Vater: „einseitig schlagen sieht langweilig aus“): Die Schläge wechseln sich ab, auch in der Hardcore-Welt.
     Arten: 0 waagrecht von rechts, 1 schräg hoch, 2 schräg runter, 3 senkrecht von oben, 4 Halbkreis, 5 Rückhand von links, 6 Stich nach vorn,
            7 Faust gerade, 8 Faust Haken, 9 Faust von unten.
     Reihenfolge je Waffe (Vorschlag; Schwert: die 4 Teile des Erfinders plus Rückhand und Stich). */
  const SEQ={
    sword:[0,5,1,2,3,6],       // waagrecht, Rückhand, schräg hoch, schräg runter, senkrecht, Stich
    messer:[0,5,6,2],          // kurz und schnell: hin, her, Stich, schräg
    stick:[0,5,3,1],
    axt:[3,0,5,2],             // Axt: gern von oben
    speer:[6,0,6,5],           // Speer: vor allem stechen
    hand:[7,8,7,9]             // Faust: gerade, Haken, gerade, von unten
  };
  const WPN={hcw_messer:'messer',hcw_stick:'stick',hcw_axt:'axt',hcw_speer:'speer',hcw_hand:'hand'};
  const curIt=()=>{try{return G.S.hot[G.S.sel];}catch(e){return null;}};
  const wpOf=it=>it==='sword'?'sword':WPN[it]||null;
  let phase=-1,kind=0,swingT=-1,seqKey='',lastSw=0;   // phase = Stelle in der Reihenfolge
  function pick(w){if(w!==seqKey){seqKey=w;phase=-1;}const q=SEQ[w]||SEQ.sword;phase=(phase+1)%q.length;kind=q[phase];return kind;}
  HOOK.attack.push(()=>{if(!swordIn())return;swingT=G.time;
    if(halb()&&!inHC()){kind=4;arc.t=0;arc.yaw=P.yaw;arc.on=true;}else pick('sword');});
  /* Hardcore-Waffen: neuer Schwung erkannt, wenn P.swing neu beginnt */
  HOOK.update.push(()=>{try{const s=P.swing||0,it=curIt(),w=wpOf(it);
    if(s>0&&(lastSw===0||s<lastSw)&&w&&w!=='sword')pick(w);lastSw=s;}catch(e){err(e);}});
  if(SW)SW.any=it=>!!WPN[it];
  const sm=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const lerpM=(a,b,w)=>{const o=new Array(16);for(let i=0;i<16;i++)o[i]=a[i]+(b[i]-a[i])*w;return o;};
  const env=p=>p<.14?p/.14:p>.8?Math.max(0,(1-p)/.2):1;
  function restHand(bob){let m=M.tr(.58,-.6+bob,-1.15);m=M.mul(m,M.ry(.2));m=M.mul(m,M.rx(-.62));return M.mul(m,M.rz(-.1));}
  function sweepHand(k,bob){
    if(kind===3){/* senkrecht: von oben nach unten */
      return M.mul(M.tr(.32,-.18-.5*k+bob,-1.02+.1*k),M.rx(.45-2.3*k));}
    if(kind===6){/* Stich: schnell nach vorn */const e=Math.min(1,k*1.7);
      return M.mul(M.mul(M.tr(.36-.12*e,-.5+bob,-.86-.55*e),M.ry(.1)),M.rx(-1.3));}
    if(kind===7){/* Faust gerade */const e=Math.min(1,k*1.6);return M.mul(M.tr(.36-.22*e,-.44+bob,-.86-.42*e),M.rx(-1.5));}
    if(kind===8){/* Faust Haken von rechts */return M.mul(M.mul(M.tr(.62-.55*k,-.44+bob,-.98-.12*k),M.ry(.95-1.4*k)),M.rx(-1.45));}
    if(kind===9){/* Faust von unten */return M.mul(M.tr(.3-.08*k,-.82+.5*k+bob,-.96-.1*k),M.rx(-.9-.85*k));}
    const back=kind===5,w=kind===4?1.55:1.1,tilt=kind===1?-.5:kind===2?.5:back?.22:0,
      hx=back?(-.45+.9*k):(kind===4?.62:.45)-(kind===4?1.24:.9)*k,th=back?(w-2*w*k):(-w+2*w*k);
    return M.mul(M.mul(M.mul(M.tr(.08,-.42+bob,-.98),M.rz(tilt)),M.tr(hx,0,0)),M.mul(M.ry(th),M.rx(-1.42)));
  }
  function handFn(p,bob){try{const k=sm(Math.min(1,p/.8)),w=env(p);return lerpM(restHand(bob),sweepHand(k,bob),w);}catch(e){err(e);return null;}}
  function armFn(base,p,fem){try{
    const k=sm(Math.min(1,p/.8)),sh=M.mul(base,M.tr(-(fem?.39:.41),1.42,0));
    if(kind===3)return M.mul(sh,M.rx(-3+2.55*k));   // senkrecht: Arm von oben nach vorn unten
    if(kind===6)return M.mul(sh,M.rx(-.9-.7*Math.min(1,k*1.7)));   // Stich
    if(kind===7)return M.mul(sh,M.rx(-.5-1.1*Math.min(1,k*1.6)));  // Faust gerade
    if(kind===9)return M.mul(sh,M.rx(-.2-2.3*k));                  // Faust von unten
    const back=kind===5,w=kind===4?1.6:kind===8?.75:1.15,tilt=kind===1?.5:kind===2?-.5:back?-.22:0,th=back?(w-2*w*k):(-w+2*w*k);
    return M.mul(M.mul(sh,M.rz(tilt)),M.mul(M.ry(th),M.mul(M.rx(-1.5),M.ry(Math.PI/2))));
  }catch(e){err(e);return null;}}
  if(SW){SW.hand=handFn;SW.arm=armFn;}

  /* ================= Stern und Schwert-Blitz ================= */
  const fx=[];
  const arc={t:9,yaw:0,on:false};
  HOOK.kill.push((z,reward)=>{
    try{
      if(!z||inHC()||z.net)return;
      /* Bunte Münzen (nur Abenteuer) */
      if(!inParty()&&z.t&&z.t.coins>0){const c=pickCoin();z.coinDrop={f:coinF(c),col:darkCol(c),cls:'mz'+c.id,id:c.id};D().cc[c.id]++;}
      /* Mit dem Schwert besiegt: Stern und Blitz */
      const bySword=reward&&(z._fxC==='schwert'||(swordIn()&&G.time===swingT));
      if(bySword&&Math.hypot(z.x-P.x,z.z-P.z)<40){const s=(z.t&&z.t.size)||1;
        fx.push({x:z.x,y:(z.y||0)+1*s,z:z.z,s,t:0,yaw:P.yaw,seed:Math.random()*6});if(fx.length>CFG.FX_MAX)fx.shift();D().stars++;
        G.beep(1320,.08,'triangle',.04,400);}
    }catch(e){err(e);}
  });
  function pickCoin(r){r=r==null?Math.random():r;let x=r*PSUM;for(const c of CFG.COINS){x-=c.p;if(x<0)return c;}return CFG.COINS[0];}
  HOOK.update.push(dt=>{for(let i=fx.length-1;i>=0;i--){fx[i].t+=dt;if(fx[i].t>=CFG.STAR)fx.splice(i,1);}if(arc.on){arc.t+=dt;if(arc.t>.32)arc.on=false;}});
  HOOK.world.push(()=>{fx.length=0;arc.on=false;});
  HOOK.render.push((dyn,dynT,camYaw)=>{
    try{
      for(const f of fx){const k=f.t/CFG.STAR,al=1-k;
        /* Schwert-Blitz: zwei helle Schnitte quer über den Körper, kurz */
        if(f.t<.35){const a=1-f.t/.35,b=M.mul(M.tr(f.x,f.y,f.z),M.ry(-camYaw));
          for(const r of[.75,-.6]){const m=M.mul(b,M.rz(r));dyn.box(m,-1*f.s,-.025,-.02,1*f.s,.025,.02,[1,1,.85]);if(dynT)dynT.box(m,-1.15*f.s,-.09,-.03,1.15*f.s,.09,.03,[.6,.85,1],.55*a);}}
        /* großer Stern oben links über dem Kopf, dreht sich und steigt */
        const sx=f.x+Math.cos(-camYaw+Math.PI)*.45,sz=f.z+Math.sin(-camYaw+Math.PI)*.45,sy=f.y+1.25*f.s+k*.7;
        const sb=M.mul(M.mul(M.tr(sx,sy,sz),M.ry(-camYaw)),M.rz(f.seed+f.t*4)),sc=(.3+.25*Math.min(1,f.t*6))*f.s;
        for(let i=0;i<5;i++){const m=M.mul(sb,M.rz(i*Math.PI*2/5));
          dyn.box(m,-.07*sc,0,-.02,.07*sc,1*sc,.02,[1,.86,.2]);dyn.box(m,-.13*sc,0,-.025,.13*sc,.45*sc,.025,[1,.95,.4]);}
        dyn.box(sb,-.2*sc,-.2*sc,-.03,.2*sc,.2*sc,.03,[1,1,.6]);
        if(dynT&&al>0)dynT.box(sb,-.6*sc,-.6*sc,-.01,.6*sc,.6*sc,.01,[1,.9,.3],.25*al);}
      /* Halbkreis: helle Bogen-Spur vor dir */
      if(arc.on&&dynT){const k=sm(Math.min(1,arc.t/.25)),n=18,R=CFG.HALB.r*.72,y=P.y+1.15,fx0=Math.sin(arc.yaw),fz0=-Math.cos(arc.yaw),rx=Math.cos(arc.yaw),rz=Math.sin(arc.yaw);
        const al=.7*(1-Math.max(0,arc.t-.2)/.12);
        for(let i=0;i<n;i++){const u=i/(n-1);if(u>k)break;const a=-Math.PI/2+Math.PI*u,x=P.x+(fx0*Math.cos(a)-rx*Math.sin(a))*R,z=P.z+(fz0*Math.cos(a)-rz*Math.sin(a))*R,e=.22,g=.07;
          dynT.box(null,x-e,y-g,z-e,x+e,y+g,z+e,[.85,.95,1],Math.max(0,al*(.4+.6*u)));}}
    }catch(e){err(e);}
  });

  /* ================= Inventar: Reiter „Schwerter“ ================= */
  const sw=c=>'<i class="swt" style="background:'+c+'"></i>';
  function invHtml(){const d=D(),h=halb();let o=G.grp('Dein Schlag (Taste N)');
    o+=G.row(h,sw('#9fd7ff'),'Halbkreisschlag','×1,25 Schaden, ×0,75 Tempo, trifft bis zu 5 Zombies vor dir',h?'<b class="schlagOn">gewählt</b>':G.act('Wählen','schlag:halb'));
    o+=G.row(!h,sw('#e9e4d8'),'Normalo','Alles wie immer',!h?'<b class="schlagOn">gewählt</b>':G.act('Wählen','schlag:normalo'));
    o+=G.grp('Bunte Münzen von Zombies');
    o+='<div class="schlagMz">'+CFG.COINS.map(c=>'<span><i style="background:'+cssCol(c)+';border-color:'+cssCol(c,.6)+'"></i>'+c.name+' '+c.v+' · '+(c.p/PSUM*100).toFixed(1).replace('.',',')+' % <em>('+G.fmt(d.cc[c.id]||0)+')</em></span>').join('')+'</div>';
    return o;}
  if(!G.tabExt('iswords',invHtml))G.invTab({id:'schlag',label:'Schlag',render:invHtml});
  HOOK.shopAct.push((k,a)=>{if(k!=='schlag')return false;setMode(a[1]);return true;});

  /* ================= Taste und Handy-Knopf ================= */
  document.addEventListener('keydown',e=>{if(e.code!==CFG.KEY||e.repeat||G.state!=='play')return;if(e.target&&e.target.tagName==='INPUT')return;if(inHC())return;toggle();});
  G.css(`
.fl.mzgelb{color:#ffd23a}.fl.mzblau{color:#5aa8ff}.fl.mzrot{color:#ff5a4e}.fl.mzgruen{color:#4fe060}.fl.mzlila{color:#c37bff;font-size:22px}
.schlagOn{color:#9be06a;font-size:12px}
.schlagMz{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12px;padding:2px 4px 6px}
.schlagMz span{white-space:nowrap}.schlagMz i{display:inline-block;width:11px;height:11px;border-radius:50%;border:2px solid #000;margin-right:4px;vertical-align:-1px}
.schlagMz em{opacity:.6;font-style:normal}
#touch #tSchlag{right:4px;bottom:118px;width:40px;height:56px;border-radius:10px;font-size:8.5px;line-height:1.15;display:none}
body.touch.schlag-sw #touch #tSchlag{display:block}
body.touch.hcw-on #touch #tSchlag{display:none}
#touch #tSchlag.halb{background:rgba(70,140,220,.65)}
`);
  const tb=document.createElement('button');tb.id='tSchlag';tb.type='button';tb.setAttribute('aria-label','Schlag wechseln');
  try{const t=document.getElementById('touch');if(t)t.appendChild(tb);}catch(e){}
  tb.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(G.state==='play')toggle();});
  let sig='';
  HOOK.hud.push(()=>{const h=halb(),s=(h?1:0)+'|'+(swordIn()?1:0);if(s===sig)return;sig=s;
    tb.innerHTML=h?'Halb-<br>kreis':'Nor-<br>malo';tb.classList.toggle('halb',h);document.body.classList.toggle('schlag-sw',swordIn());});
  HOOK.start.push(()=>{sig='';phase=-1;seqKey='';const d=D();
    if(!d.hint&&G.S.level>=2){d.hint=true;setTimeout(()=>{try{if(G.state==='play')G.toast('Neu: Halbkreisschlag! Wähle ihn im Inventar bei den Schwertern oder mit N.');}catch(e){}},9000);}});

  /* ================= Für Tests ================= */
  G.shared.schlag={CFG,PSUM,MEAN,data:D,setMode,toggle,pickCoin,coinF,darkCol,cssCol,get mode(){return D().mode;},get phase(){return phase;},get kind(){return kind;},SEQ,pick,get fx(){return fx;},arc,
    handFn,armFn};
});
