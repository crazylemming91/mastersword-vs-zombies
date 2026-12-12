/* house: Möbel im Haus, Schlafen im Bett, Getreidefeld im Lager und Küche (Mehl, Brot, Steak).
   Hängt sich nur über Hooks ein, siehe MODS.md. */
MVZ.mod('house',function(G){
  'use strict';
  const {HOOK,P}=G,hex=G.hex,clamp=G.clamp;

  /* ================= Werte (Vorschläge) ================= */
  const GROW_S=180;          // so viele Sekunden braucht ein Beet im Schnitt, bis es reif ist
  const GROW_VAR=.12;        // einzelne Beete sind bis zu 12 % schneller oder langsamer
  const PLOTS=12,COLS=6;     // 12 Beete in 2 Reihen
  const HARVEST_R=3.6;       // so weit reicht eine Ernte um den Spieler
  const MAHL=2;              // 2 Getreide ergeben 1 Mehl
  const START_G=[1,1,1,.8,.55,.3,1,1,1,.7,.45,.15]; // neues Spiel: 6 Beete sind schon reif
  const C_GETREIDE='#e8c33a',C_MEHL='#f3ecdc';
  const TOP=1.75;            // Möbel-Kollision höher als jeder Sprung, damit niemand in ein Möbel hineinspringt

  G.matDef('getreide','Getreide',C_GETREIDE,'vom Feld im Lager');
  G.matDef('mehl','Mehl',C_MEHL,'zum Brotbacken');

  /* ================= Feld ================= */
  const FIELD={x0:15.2,z0:74.75,x1:24.9,z1:78.75};
  const PW=1.35,PD=1.6;
  const plots=[];
  for(let i=0;i<PLOTS;i++){
    const c=i%COLS,r=Math.floor(i/COLS),x0=15.45+c*(PW+.22),z0=75+r*(PD+.3);
    plots.push({x0,z0,x1:x0+PW,z1:z0+PD,cx:x0+PW/2,cz:z0+PD/2,rate:1/(GROW_S*(1-GROW_VAR+2*GROW_VAR*G.hash(i+3,i*7+1)))});
  }
  const stage=g=>g>=1?4:Math.floor(clamp(g,0,.999)*4);   // 0 bis 3 wächst noch, 4 ist reif

  /* ================= Daten ================= */
  let d=null,ripeN=0;
  function data(){
    const S=G.S;
    if(!d||!S.mods||S.mods.house!==d){
      d=G.data('house',{g:null,n:0});
      if(!Array.isArray(d.g)||d.g.length!==PLOTS)d.g=START_G.slice();
      d.g=d.g.map(v=>typeof v==='number'&&isFinite(v)?clamp(v,0,1):0);
      if(typeof d.n!=='number')d.n=0;
    }
    return d;
  }
  const countRipe=()=>{const g=data().g;let n=0;for(let i=0;i<PLOTS;i++)if(g[i]>=1)n++;return n;};
  const inHouse=()=>P.x>3.4&&P.x<12.6&&P.z>55.4&&P.z<63.2;

  /* ================= Möbel: Kollision ================= */
  const BOXES=[
    [4.2,56,5.4,57.6],        // Kiste (steht schon im Kern, hatte aber keine Kollision)
    [5.6,55.5,6.8,57.77],     // Bett
    [7.3,55.5,9.2,56.4],      // Herd und Spülmaschine
    [10.3,55.5,12.5,57.45],   // Tisch mit den beiden Stühlen an der Wand
    [10.9,57.55,11.4,58.05],  // Stuhl vor dem Tisch
    [9.72,56.6,10.22,57.1],   // Stuhl links vom Tisch
    [3.5,58.7,4.5,61.1],      // Sofa
    [11.95,59.5,12.5,61.5]];  // Fernsehschrank
  const noL=()=>!!(G.W&&G.W.noLager); /* 5.12.: nicht auf der Party-Insel (kein Lager) */
  HOOK.solids.push(add=>{if(noL())return;for(const b of BOXES)add(b[0],b[1],b[2],b[3],TOP);});

  /* ================= Möbel und Acker: feste Geometrie ================= */
  HOOK.stat.push(m=>{if(noL())return;
    const B=(x0,y0,z0,x1,y1,z1,c)=>m.box(null,x0,y0,z0,x1,y1,z1,c);
    const dk=hex('#23262b'),sv=hex('#e3e7ea'),g1=hex('#b4babf'),g2=hex('#8d9296'),wh=[1,1,1];

    /* Bett, braun-orange, Kopf an der Nordwand */
    const bw=hex('#8f5a2a'),bd=hex('#6f4320'),bo=hex('#e8862e'),bo2=hex('#f6ad55');
    for(const x of[5.6,6.7])for(const z of[55.64,57.65])B(x,0,z,x+.1,.2,z+.1,bd);
    B(5.6,.2,55.62,6.8,.42,57.7,bw);
    B(5.66,.42,55.66,6.74,.55,57.7,hex('#f6ead0'));
    B(5.63,.47,56.35,6.77,.62,57.7,bo);
    B(5.62,.6,56.3,6.78,.66,56.55,bo2);
    B(5.85,.55,55.74,6.55,.69,56.18,wh);
    B(5.6,.2,55.5,6.8,1.15,55.62,bd);
    B(5.6,.2,57.7,6.8,.74,57.77,bd);

    /* Herd mit zwei Platten */
    B(7.3,0,55.5,8.25,.9,56.4,g1);
    B(7.3,.9,55.5,8.25,.95,56.4,dk);
    for(const x of[7.39,7.82]){B(x,.95,55.76,x+.36,.98,56.12,g2);B(x+.07,.98,55.83,x+.29,1,56.05,hex('#d9482f'));}
    B(7.46,1,55.83,7.68,1.15,56.05,hex('#4a4f55'));B(7.68,1.08,55.92,7.81,1.11,55.96,dk);   // Topf
    B(7.4,.2,56.4,8.15,.64,56.43,dk);
    B(7.42,.69,56.4,8.13,.73,56.47,sv);
    for(let i=0;i<4;i++)B(7.43+i*.2,.78,56.4,7.52+i*.2,.87,56.44,dk);
    B(7.3,.95,55.5,8.25,1.2,55.56,g2);
    B(7.3,2.05,55.5,8.25,2.3,56.25,g2);B(7.62,2.3,55.5,7.93,3.6,55.8,g1);   // Abzugshaube

    /* Spülmaschine */
    B(8.25,0,55.5,9.2,.9,56.38,hex('#d5dadd'));
    B(8.25,.9,55.5,9.2,.95,56.4,g2);
    B(8.32,.1,56.38,9.13,.7,56.41,hex('#c3cad0'));
    B(8.32,.73,56.38,9.13,.86,56.41,dk);
    B(8.45,.6,56.41,9,.64,56.47,sv);
    B(8.4,.77,56.41,8.47,.83,56.425,hex('#4fd06f'));B(8.53,.77,56.41,8.6,.83,56.425,hex('#5aa7e8'));
    B(8.42,.95,55.72,8.8,.98,56.1,wh);B(8.48,.98,55.78,8.74,1,56.04,hex('#dfe6ea'));     // Teller
    B(8.92,.95,55.84,9.05,1.09,55.97,hex('#5aa7e8'));                                    // Becher

    /* Tisch mit vier Stühlen */
    const t1=hex('#c59850'),t2=hex('#a9783f');
    B(10.3,.74,56.25,12,.82,57.45,t1);
    for(const x of[10.36,11.84])for(const z of[56.31,57.29])B(x,0,z,x+.1,.74,z+.1,t2);
    B(11,.82,56.7,11.3,.98,57,g2);B(11.05,.98,56.75,11.25,1.04,56.95,hex('#777c80'));    // Handmühle
    B(11.13,1.04,56.83,11.17,1.15,56.87,t2);B(11.13,1.12,56.83,11.32,1.15,56.87,t2);     // mit Kurbel
    B(11.5,.82,56.48,11.78,1.08,56.76,hex(C_MEHL));B(11.57,1.08,56.55,11.71,1.14,56.69,hex('#d9cfb6')); // Mehlsack
    B(10.52,.82,56.62,10.86,.92,56.86,hex('#c9873a'));                                   // ein Brot
    const chair=(x,z,dir)=>{   // dir: wo die Lehne ist. 0 Norden, 1 Osten, 2 Süden, 3 Westen
      const s=.46;
      for(const a of[.02,s-.08])for(const b of[.02,s-.08])B(x+a,0,z+b,x+a+.06,.42,z+b+.06,t2);
      B(x,.42,z,x+s,.48,z+s,t1);
      if(dir===0)B(x,.48,z,x+s,1,z+.06,t2);else if(dir===1)B(x+s-.06,.48,z,x+s,1,z+s,t2);else if(dir===2)B(x,.48,z+s-.06,x+s,1,z+s,t2);else B(x,.48,z,x+.06,1,z+s,t2);
    };
    chair(10.92,55.66,0);chair(12.02,56.62,1);chair(10.92,57.57,2);chair(9.74,56.62,3);

    /* Rotes Sofa an der Westwand */
    const r1=hex('#c8362e'),r2=hex('#e0453c'),r3=hex('#a82a24');
    for(const z of[58.76,60.94])for(const x of[3.6,4.34])B(x,0,z,x+.1,.12,z+.1,dk);
    B(3.55,.12,58.7,4.5,.42,61.1,r1);
    B(3.55,.42,58.7,3.84,1.02,61.1,r3);
    B(3.84,.42,58.7,4.5,.7,58.96,r1);B(3.84,.42,60.84,4.5,.7,61.1,r1);
    B(3.84,.42,58.98,4.47,.52,59.89,r2);B(3.84,.42,59.91,4.47,.52,60.82,r2);
    B(3.84,.52,59.02,4,.86,59.42,hex('#f4c430'));

    /* Rot-grauer Teppich, ohne Kollision */
    const RX0=9.3,RZ0=59.2,RX1=11.75,RZ1=61.8,bo3=.14,n=7,cw=(RX1-RX0-2*bo3)/n,cd=(RZ1-RZ0-2*bo3)/n,gr=hex('#a3a9ae');
    B(RX0,.04,RZ0,RX1,.085,RZ0+bo3,r3);B(RX0,.04,RZ1-bo3,RX1,.085,RZ1,r3);B(RX0,.04,RZ0+bo3,RX0+bo3,.085,RZ1-bo3,r3);B(RX1-bo3,.04,RZ0+bo3,RX1,.085,RZ1-bo3,r3);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=RX0+bo3+i*cw,z=RZ0+bo3+j*cd;B(x,.04,z,x+cw,.085,z+cd,(i+j)%2?gr:r2);}

    /* Fernseher auf einem Schrank an der Ostwand */
    B(11.95,0,59.5,12.5,.5,61.5,hex('#5b4a3a'));B(11.93,.5,59.48,12.5,.54,61.52,hex('#6b5846'));
    B(11.93,.08,59.6,11.95,.44,60.46,hex('#463a2e'));B(11.93,.08,60.54,11.95,.44,61.4,hex('#463a2e'));
    B(12.18,.54,60.28,12.42,.6,60.72,dk);B(12.27,.6,60.44,12.35,.7,60.56,dk);
    B(12.26,.68,59.7,12.36,1.54,61.3,dk);
    B(12.24,.98,59.78,12.26,1.47,61.22,hex('#4f9be6'));B(12.24,.75,59.78,12.26,.98,61.22,hex('#5fb03c'));   // Bild: Himmel und Wiese
    B(12.215,.98,60.33,12.24,1.3,60.65,hex('#66b54d'));                                                  // ein kleiner Zombie im Fernsehen
    B(12.2,1.16,60.39,12.215,1.23,60.46,dk);B(12.2,1.16,60.52,12.215,1.23,60.59,dk);B(12.2,1.05,60.42,12.215,1.09,60.56,hex('#2c5a22'));

    /* Acker: Erde mit Holzrahmen, die Pflanzen kommen in HOOK.render */
    const f=FIELD,pl=hex('#a9783f');
    B(f.x0,0,f.z0,f.x1,.1,f.z1,hex('#5a3a1f'));
    B(f.x0-.14,0,f.z0-.14,f.x1+.14,.22,f.z0,pl);B(f.x0-.14,0,f.z1,f.x1+.14,.22,f.z1+.14,pl);B(f.x0-.14,0,f.z0,f.x0,.22,f.z1,pl);B(f.x1,0,f.z0,f.x1+.14,.22,f.z1,pl);
    for(const p of plots)m.box(null,p.x0,.1,p.z0,p.x1,.16,p.z1,[.8,.72,.66],1,G.T_ERDE);
  });

  /* ================= Pflanzen zeichnen ================= */
  const ST_H=[.1,.32,.58,.8,.96];
  const sh=(c,k)=>[c[0]*k,c[1]*k,c[2]*k];
  const ST_C=[hex('#7fd65a'),hex('#5fb03c'),hex('#a6c63f'),[.98,.88,.3],[1.18,.9,.2]].map(c=>[sh(c,.9),c,sh(c,1.08)]);   // Werte über 1 gleichen die dunklen Seitenflächen aus
  const EAR_C=[null,null,null,[1.1,1.02,.55],[1.4,1.12,.3]];
  const CL=[],JIT=[];
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)CL.push([.12+c*.4,.22+r*.52]);
  for(let i=0;i<PLOTS*9;i++)JIT.push(.84+.3*G.hash(i,17));
  HOOK.render.push(dyn=>{if(noL())return;
    const dx=P.x-20.05,dz=P.z-76.75,dd=dx*dx+dz*dz;if(dd>80*80)return;
    const g=data().g,t=G.time,far=dd>26*26;
    for(let i=0;i<PLOTS;i++){
      const p=plots[i],s=stage(g[i]),h=ST_H[s],cs=ST_C[s],ear=EAR_C[s];
      if(far){   // aus der Ferne reicht ein Block je Beet
        dyn.box(null,p.x0+.12,.16,p.z0+.2,p.x1-.12,.16+h*.8,p.z1-.2,cs[1]);
        if(ear)dyn.box(null,p.x0+.1,.16+h*.8,p.z0+.18,p.x1-.1,.16+h,p.z1-.18,ear);
        continue;
      }
      for(let k=0;k<9;k++){
        const j=JIT[i*9+k],x=p.x0+CL[k][0],z=p.z0+CL[k][1],y=.16+h*j;
        dyn.box(null,x+.03,.16,z+.01,x+.27,y,z+.11,cs[k%3]);
        if(ear){const w=Math.sin(t*1.7+i*1.3+k*.9)*(s===4?.035:.02);dyn.box(null,x+.01+w,y-.24,z-.02,x+.29+w,y+.08,z+.14,ear);}
      }
    }
  });

  /* ================= Wachsen ================= */
  HOOK.update.push(dt=>{
    const g=data().g;let n=0;
    for(let i=0;i<PLOTS;i++){if(g[i]<1)g[i]=Math.min(1,g[i]+dt*plots[i].rate);if(g[i]>=1)n++;}
    ripeN=n;
    IT_FIELD.x=clamp(P.x,FIELD.x0,FIELD.x1);IT_FIELD.z=clamp(P.z,FIELD.z0,FIELD.z1);
  });
  HOOK.start.push(()=>{ripeN=countRipe();});
  HOOK.hud.push(st=>{if(ripeN>0&&G.inLager(P.x,P.z))st.push('Getreide reif: '+ripeN+' von '+PLOTS);});

  /* ================= Ernten ================= */
  function waitText(s){return s<50?'weniger als eine Minute':s<90?'etwa eine Minute':'etwa '+Math.round(s/60)+' Minuten';}
  function harvest(){
    const D=data(),g=D.g;let n=0,rest=0,wait=1e9;
    for(let i=0;i<PLOTS;i++){
      const p=plots[i];
      if(g[i]<1){wait=Math.min(wait,(1-g[i])/p.rate);continue;}
      if(Math.hypot(p.cx-P.x,p.cz-P.z)>HARVEST_R){rest++;continue;}
      g[i]=0;n++;G.puff(p.cx,.9,p.cz,[.95,.8,.25],4);
    }
    if(n){
      const first=!D.n;G.mat('getreide',n);D.n+=n;ripeN=rest;
      G.floatText(IT_FIELD.x,1.5,IT_FIELD.z,'+'+n+' Getreide','gain');G.SND.coin();
      G.toast('Du hast '+n+' Getreide geerntet.'+(first?' Am Tisch im Haus mahlst du daraus Mehl.':''));
      G.save();
    }else if(rest)G.toast('Hier ist nichts reif. Weiter hinten auf dem Feld steht reifes Getreide.');
    else G.toast('Das Getreide ist noch nicht reif. Es dauert noch '+waitText(wait)+'.');
    return n;
  }

  /* ================= Schlafen ================= */
  function sleep(){
    const c=G.shared.clock;
    if(c&&typeof c.sleep==='function'){try{c.sleep();}catch(e){console.error('Mod-Fehler',e);}return;}
    G.toast('Du bist gerade nicht müde.');
  }

  /* ================= Küche ================= */
  function slots(){   // der Kern gibt slotCount() nicht heraus: die gezeichnete Leiste hat genau so viele Slots, wie es gibt
    if(typeof G.slotCount==='function')return G.slotCount();
    const bar=G.$('hotbar'),n=bar?bar.children.length:0,S=G.S,l=S.level;
    return n>0?n:(l>=500?8:l>=200?7:l>=100?6:l>=50?5:4)+(S.slotPlus||0);
  }
  function room(id){   // so viele Stück davon passen noch in die Slots
    const S=G.S,f=G.FOODS[id];if(!f)return 0;
    if(S.hot.indexOf(id)<0){let free=false;for(let i=1;i<slots();i++)if(!S.hot[i]){free=true;break;}if(!free)return 0;}
    return Math.max(0,f.max-(S.food[id]||0));
  }
  const FOOD={brot:{from:'mehl',one:'Brot',many:'Brote',done:'gebacken',miss:'Dir fehlt Mehl. Mahle es am Tisch aus Getreide.'},
              steak:{from:'fleisch',one:'Steak',many:'Steaks',done:'gebraten',miss:'Dir fehlt rohes Fleisch.'}};
  function cook(what,all){
    if(!inHouse()){G.toast('Dafür musst du im Haus im Lager sein.');G.SND.no();return 0;}
    if(what==='mehl'){
      const have=G.matCount('getreide'),n=all?Math.floor(have/MAHL):1;
      if(have<MAHL){G.toast('Für 1 Mehl brauchst du '+MAHL+' Getreide. Ernte es auf dem Feld.');G.SND.no();return 0;}
      G.mat('getreide',-n*MAHL);G.mat('mehl',n);G.beep(300,.14,'triangle',.04,-90);
      G.toast(n+' Mehl gemahlen.');return n;
    }
    const r=FOOD[what];if(!r)return 0;
    const have=G.matCount(r.from);
    if(have<1){G.toast(r.miss);G.SND.no();return 0;}
    const want=all?have:1,got=G.giveFood(what,want,true);
    if(got<=0){
      G.toast(G.S.hot.indexOf(what)>=0?'Mehr als '+G.FOODS[what].max+' '+r.many+' passen nicht in einen Slot.':'Kein Platz in deinen Slots. Iss erst etwas auf.');
      G.SND.no();return 0;
    }
    G.mat(r.from,-got);G.SND.buy();
    G.toast((got===1?'1 '+r.one:got+' '+r.many)+' '+r.done+'.'+(got<want?' Mehr passt nicht in deine Slots.':''));
    return got;
  }
  function renderKitchen(){
    const S=G.S,inH=inHouse(),gt=G.matCount('getreide'),me=G.matCount('mehl'),fl=G.matCount('fleisch'),ripe=countRipe();
    const two=(k,verb,off)=>G.btn('1 '+verb,'house:'+k+':1',0,off)+G.btn('Alles '+verb,'house:'+k+':all',0,off);
    const full=id=>room(id)<=0?' · kein Platz in deinen Slots':'';
    const cnt=id=>{const n=S.food[id]||0;return n+' '+(n===1?FOOD[id].one:FOOD[id].many);};
    let h='';
    if(!inH)h+=G.row(false,'','Du bist gerade nicht im Haus.','Geh ins Haus im Lager. Am Tisch mahlst du Mehl, am Herd backst und brätst du.','');
    h+=G.grp('Am Tisch · aus '+MAHL+' Getreide wird 1 Mehl');
    h+=G.row(false,G.swt(C_MEHL),'Mehl mahlen','du hast '+gt+' Getreide und '+me+' Mehl',two('mehl','mahlen',!inH||gt<MAHL));
    h+=G.grp('Am Herd · das Essen kommt in deine Slots');
    h+=G.row(false,G.ic(G.foodIcon('brot')),'Brot backen','aus 1 Mehl · heilt '+G.fmt(G.FOODS.brot.heal)+' ♥ · du hast '+me+' Mehl und '+cnt('brot')+full('brot'),two('brot','backen',!inH||me<1));
    h+=G.row(false,G.ic(G.foodIcon('steak')),'Steak braten','aus 1 Fleisch · heilt '+G.fmt(G.FOODS.steak.heal)+' ♥ · du hast '+fl+' Fleisch und '+cnt('steak')+full('steak'),two('steak','braten',!inH||fl<1));
    h+=G.grp('Getreidefeld im Lager');
    h+=G.row(ripe>0,G.swt(C_GETREIDE),ripe+' von '+PLOTS+' Beeten '+(ripe===1?'ist':'sind')+' reif','Geh zum Feld und ernte. Jedes Beet gibt 1 Getreide und wächst in etwa '+Math.round(GROW_S/60)+' Minuten nach.','');
    return h;
  }
  G.invTab({id:'kueche',label:'Küche',render:renderKitchen});
  HOOK.shopAct.push((k,a)=>{if(k!=='house')return false;cook(a[1],a[2]==='all');return true;});
  const openKitchen=()=>G.openInv('kueche');

  /* ================= Benutzen ================= */
  const IT_BED={id:'house-bed',x:6.2,z:57.3,r:2,txt:'Rechtsklick: Schlafen',tt:'Antippen: Schlafen',use:sleep};
  const IT_STOVE={id:'house-stove',x:7.78,z:56,r:1.9,txt:'Rechtsklick: Herd benutzen',tt:'Antippen: Herd benutzen',use:openKitchen};
  const IT_TABLE={id:'house-table',x:11.1,z:56.9,r:2.3,txt:'Rechtsklick: Getreide mahlen',tt:'Antippen: Getreide mahlen',use:openKitchen};
  const IT_FIELD={id:'house-field',x:20,z:76.75,r:1.7,txt:'Rechtsklick: Getreide ernten',tt:'Antippen: Getreide ernten',use:harvest};
  /* ================= Sitzen: zwei Stühle am Tisch und zwei Plätze auf dem Sofa ================= */
  const SEATS=[[11.15,57.8,0],[9.97,56.85,Math.PI/2],[4.05,59.3,Math.PI/2],[4.05,60.5,Math.PI/2]];   // x, z, Blickrichtung
  const IT_SEATS=SEATS.map(s=>({id:'seat',x:s[0],z:s[1],r:s[0]<5?1.3:.95,txt:'Rechtsklick: Hinsetzen',tt:'Antippen: Hinsetzen',
    use(){P.sit={x:s[0],z:s[1],h:.5};P.yaw=s[2];P.pitch=0;G.toast(G.touch?'Du sitzt. Beweg dich, um wieder aufzustehen.':'Du sitzt. Lauf los oder spring, um wieder aufzustehen.');}}));
  HOOK.update.push(()=>{const hide=!!P.sit;for(let i=0;i<SEATS.length;i++)IT_SEATS[i].x=hide?-999:SEATS[i][0];});
  HOOK.hud.push(st=>{if(P.sit)st.push('Du sitzt');});
  HOOK.interact.push(()=>noL()?[]:[IT_BED,IT_STOVE,IT_TABLE,IT_FIELD].concat(IT_SEATS));

  /* ================= Für Tests und andere Mods ================= */
  G.shared.house={
    ripe:countRipe,
    growAll(){const g=data().g;for(let i=0;i<PLOTS;i++)g[i]=1;ripeN=PLOTS;},
    set(v){const g=data().g;for(let i=0;i<PLOTS;i++)g[i]=clamp(Array.isArray(v)?+v[i]||0:+v||0,0,1);ripeN=countRipe();},
    plots(){return data().g.slice();},
    stage,harvest,cook,inHouse,room,
    solids:BOXES,field:FIELD,centers:plots.map(p=>[p.cx,p.cz]),growSeconds:GROW_S
  };
});
