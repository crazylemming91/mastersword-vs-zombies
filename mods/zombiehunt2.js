/* Zombiehunt, Etappe B (11.12., Wunsch des Vaters „alles rein“): drei neue Karten neben dem Dorf.
   - Wald: dichte Bäume, Lichtungen, Bach mit drei Brücken, Hochsitze, Baumhaus, viele Büsche, liegende Stämme.
   - Stadt: Straßenblöcke, Gassen, Marktplatz mit Ständen und Brunnen, Hinterhöfe mit Kisten, Fässern und Containern, Kanal mit Brücken, Hafen, Park.
   - Burg: Mauern mit Zinnen, Wassergraben mit drei Brücken und Toren, Innenhof, vier Türme (Treppen hinauf), Palas mit Räumen,
     Gänge im Kellerhaus, Lager mit Kisten und Fässern, Brunnen, Holz-Wachturm vor der Burg.
   Jede Karte hat Verstecke (Büsche, Kisten, Fässer), Türen zum Zuschlagen (Häuser, Burgtore), Fallen-Plätze, Shop, Wasser und die Jäger-Hütte.
   Eigene Entwürfe. Alles läuft über G.shared.zombiehunt.addMap (mods/zombiehunt.js): Gitter füllen, Orte zurückgeben.
   Gebaut (gezeichnet, Hindernisse) wird eine Karte nur während des Spiels. Alle Zahlen sind Vorschläge. */
MVZ.mod('zombiehunt2',function(G){
  'use strict';
  const Z=G.shared.zombiehunt;if(!Z||!Z.addMap){console.warn('zombiehunt2: zombiehunt fehlt');return;}
  const hyp=Math.hypot;
  /* kleine Helfer auf dem Gitter */
  function tools(T){const K=T.K,GW=T.GW,GH=T.GH;
    const set=(x,z,k)=>{if(T.inG(x,z))T.GRID[T.gi(x,z)]=k;};
    const get=T.at;
    /* Rechteck füllen, aber bestimmte Arten nicht überschreiben */
    const rect=(x0,z0,x1,z1,k,keep)=>{for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){if(!T.inG(x,z))continue;if(keep&&keep.indexOf(get(x,z))>=0)continue;set(x,z,k);}};
    const border=()=>{rect(2,2,189,2,K.HE);rect(2,77,189,77,K.HE);rect(2,2,2,77,K.HE);rect(189,2,189,77,K.HE);};
    /* Innenwand eines Hauses (gehört zum Haus, damit sie in seiner Farbe gezeichnet wird) */
    const iwall=(h,x0,z0,x1,z1,gaps)=>{const id=T.HOUSES.indexOf(h);for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){if(gaps&&gaps.some(g=>g[0]===x&&g[1]===z))continue;set(x,z,K.WL);T.HID[T.gi(x,z)]=id;}};
    /* Theke in einem Haus (Shop) */
    const counter=(h,x0,z0,x1,z1)=>{const id=T.HOUSES.indexOf(h);for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){set(x,z,K.CT);T.HID[T.gi(x,z)]=id;}};
    /* zufällig verteilen: n Stück, Prüfung ok(x,z) */
    const scatter=(n,tries,x0,z0,x1,z1,ok,put)=>{let c=0;for(let t=0;t<tries&&c<n;t++){const x=x0+Math.floor(T.rand()*(x1-x0+1)),z=z0+Math.floor(T.rand()*(z1-z0+1));if(ok(x,z)){put(x,z);c++;}}return c;};
    return{K,GW,GH,set,get,rect,border,iwall,counter,scatter};}

  /* ================= Wald ================= */
  const streamX=z=>96+7*Math.sin(z/8)+3*Math.sin(z/3.1);
  Z.addMap({id:'wald',name:'Wald',col:'#3f8a3a',short:'Dichter Wald, Bach mit Brücken, Hochsitze und ein Baumhaus',seed:7311,
    shopTxt:'Waldladen auf der großen Lichtung im Westen',
    pal:{GR:[.3,.52,.24],PV:[.5,.39,.26],SA:[.45,.38,.26]},bank:[.4,.32,.2],leaf:[.13,.38,.13],hedge:[.12,.32,.12],stair:[.5,.34,.18],trapLook:'laub',
    hb:[1,.95,.95],
    build(T){const U=tools(T),K=U.K;U.border();
      /* Bach (3 bis 4 breit) mit Uferrand */
      for(let z=3;z<77;z++){const c=streamX(z+.5);for(let x=Math.floor(c-4);x<=c+4;x++){const d=Math.abs(x+.5-c);if(d<=1.7)U.set(x,z,K.WA);else if(d<=2.8&&U.get(x,z)===K.GR)U.set(x,z,K.SA);}}
      /* Teich im Südosten */
      T.ell(150,64,7,4.5,K.SA,1.35);T.ell(150,64,7,4.5,K.WA,1);
      /* Lichtungen (frei von Bäumen): [x, z, rx, rz] */
      const CL=[[60,27,12,8],[113,25,11,8],[25,58,10,7],[128,58,10,6],[170,22,9,7],[30,15,8,6]];
      const inCl=(x,z,f)=>CL.some(c=>((x+.5-c[0])/c[2])**2+((z+.5-c[1])/c[3])**2<=(f||1));
      /* Wege (Waldwege), Brücken über den Bach */
      const path=(x0,z0,x1,z1)=>U.rect(x0,z0,x1,z1,K.PV,[K.WA,K.SA]);
      path(4,39,188,40);path(40,4,41,75);path(150,4,151,57);path(41,15,150,16);path(20,63,143,64);path(174,24,175,38);path(113,31,114,38);
      for(const bz of[15,39,63]){for(let z=bz-1;z<=bz+1;z++){const c=streamX(z+.5);for(let x=Math.floor(c-3.5);x<=c+3.5;x++){const k=U.get(x,z);if(k===K.WA||k===K.SA)U.set(x,z,k===K.WA?K.BR:K.PV);}}}
      /* Shop (Waldladen) und Jäger-Hütte */
      const shop=T.house(54,21,66,30,'S',{col:[.62,.44,.26],roof:[.3,.45,.22],shop:true});U.counter(shop,56,25,64,25);
      const hut=T.house(108,19,118,28,'S',{col:[.36,.28,.22],roof:[.55,.12,.1],hut:true});
      /* Försterhaus und zwei Holzhütten (Türen zum Zuschlagen) */
      T.house(20,52,28,59,'E',{col:[.6,.45,.3],roof:[.35,.25,.15]});T.house(124,54,132,61,'N',{col:[.55,.42,.3],roof:[.3,.4,.2]});T.house(26,11,34,18,'E',{col:[.6,.48,.32],roof:[.45,.2,.15]});
      /* Hochsitze (Plattform auf Stelzen, Treppe) und Baumhaus um einen dicken Stamm */
      const HS=[[30,48,'S'],[140,44,'S'],[74,66,'S']],spots=[];
      for(const h of HS){T.plat(h[0],h[1],h[0]+2,h[1]+2,2.4);T.stairs(h[0]+1,h[1]+6,0,-1,4,2.4);spots.push({x:h[0]+1.5,z:h[1]+1.5,kind:'hoch'});}
      T.plat(168,18,172,22,3.4);T.put(170,20,K.TK);T.stairs(178,20,-1,0,6,3.4);spots.push({x:168.5,z:18.5,kind:'baumhaus'},{x:172.5,z:22.5,kind:'baumhaus'});
      /* liegende Stämme (drüberspringen) */
      const LG=[[48,32],[84,50],[124,9],[160,48],[66,72],[12,44],[178,60]];for(const l of LG){if(T.ok(l[0]+1,l[1],2)){for(let k=0;k<4;k++)T.put(l[0]+k,l[1],K.LG);spots.push({x:l[0]+1.5,z:l[1]-.5,kind:'stamm'});}}
      /* dichte Bäume (nicht auf Lichtungen, nie direkt nebeneinander, damit man durchkommt) */
      U.scatter(560,9000,4,4,187,75,(x,z)=>!inCl(x,z,1.15)&&T.ok(x,z,1),(x,z)=>T.put(x,z,K.TR));
      /* viele Büsche, gern in Gruppen */
      U.scatter(210,6000,4,4,187,75,(x,z)=>!inCl(x,z,.45)&&T.ok(x,z,1),(x,z)=>{T.put(x,z,K.BU);if(T.rand()<.6&&U.get(x+1,z)===K.GR)T.put(x+1,z,K.BU);if(T.rand()<.35&&U.get(x,z+1)===K.GR)T.put(x,z+1,K.BU);});
      /* Brücken-Verstecke: Ufer direkt neben jeder Brücke */
      for(const bz of[15,39,63])for(const dz of[-2,2]){const z=bz+dz,c=streamX(z+.5);for(const x of[Math.floor(c-2.6),Math.floor(c+2.6)])spots.push({x:x+.5,z:z+.5,kind:'bruecke'});}
      return{shop:{x:60.5,z:27.6},npc:{x:60.5,z:23.6},
        bench:[0,1,2,3,4,5,6,7].map(k=>({x:120.6+(k%2)*1.7,z:20.5+Math.floor(k/2)*1.8})),
        sS:[{x:40.5,z:30},{x:25,z:62},{x:60,z:39.5},{x:80,z:63.5},{x:160,z:39.5},{x:150.5,z:30}],
        hS:[{x:110.5,z:21.5},{x:115.5,z:21.5},{x:110.5,z:25.5},{x:115.5,z:25.5}],
        traps:[[40.5,9],[40.5,30],[40.5,55],[70,39.5],[125,39.5],[150.5,28],[60,63.5],[112,63.5],[80,15.5],[132,15.5],[170.5,30]],
        spots,labels:[['Waldladen',60,19],['Jäger-Hütte',113,17],['Baumhaus',170,14],['Bach',96,6],['Teich',150,57]]};},
    area(x,z){if(hyp(x-60.5,z-27.6)<10)return'beim Waldladen';if(x>=103&&x<=121&&z<=31)return'bei der Jäger-Hütte';
      if(Z.hAt(x,z)>1)return x>160?'oben im Baumhaus':'oben auf einem Hochsitz';
      if(Math.abs(x-streamX(z))<6)return'am Bach';if(hyp(x-150,z-64)<11)return'am Teich';if(hyp(x-170,z-20)<9)return'beim Baumhaus';
      if(hyp(x-60,z-27)<13)return'auf der großen Lichtung';return x<60?'im Westwald':x>125?'im Ostwald':'mitten im Wald';},
    draw(m,w,T,C){const Y=T.Y0;
      /* Baumhaus: kleine Hütte auf der Plattform, Schild am Waldladen */
      const B={x0:168,z0:18,x1:173,z1:23},y=Y+3.4,wd=[.55,.38,.2];
      m.box(null,B.x0,y,B.z0,B.x1,y+1.6,B.z0+.15,wd);m.box(null,B.x0,y,B.z0,B.x0+.15,y+1.6,B.z1-2.4,wd);m.box(null,B.x0-.3,y+1.6,B.z0-.3,B.x1+.3,y+1.85,B.z0+2.6,[.35,.25,.15]);
      for(const h of[[30,48],[140,44],[74,66]]){m.box(null,h[0]-.1,Y+3.5,h[1]-.1,h[0]+3.1,Y+3.7,h[1]+3.1,[.3,.42,.2]);for(const q of[[0,0],[3,0],[0,3],[3,3]])m.box(null,h[0]+q[0]-.08,Y+2.4,h[1]+q[1]-.08,h[0]+q[0]+.08,Y+3.5,h[1]+q[1]+.08,[.35,.24,.12]);}}});

  /* ================= Stadt ================= */
  Z.addMap({id:'stadt',name:'Stadt',col:'#6a7a96',short:'Straßen, Gassen, Marktplatz, Kanal und Hafen',seed:4242,
    shopTxt:'Eckladen im Westen, an der Straße',
    pal:{GR:[.4,.62,.3],PV:[.68,.67,.66],RD:[.27,.27,.3],SA:[.6,.6,.62],GA:[.62,.56,.5]},bank:[.5,.5,.53],hedge:[.42,.4,.4],stair:[.55,.55,.58],trapLook:'gitter',
    hb:[1.05,1,1],
    build(T){const U=tools(T),K=U.K;U.rect(3,3,188,76,K.PV);U.border();const spots=[];
      /* Straßen */
      U.rect(3,20,188,23,K.RD);U.rect(3,46,188,49,K.RD);for(const x of[34,70,118,154])U.rect(x,3,x+3,76,K.RD);
      /* Marktplatz (ohne Straße mittendurch) */
      U.rect(74,24,117,45,K.PV);U.rect(70,24,73,45,K.PV);
      /* Kanal mit Brücken */
      U.rect(3,66,188,68,K.WA);for(const x of[34,70,118,154])U.rect(x,66,x+3,68,K.BR);U.rect(94,66,95,68,K.BR);U.rect(12,66,13,68,K.BR);U.rect(176,66,177,68,K.BR);
      for(const x of[34,70,118,154,94,12,176])for(const z of[64,70])spots.push({x:x+(x===94||x===12||x===176?-.5:-1.5),z:z+.5,kind:'bruecke'});
      /* Brunnen auf dem Markt (Wasserstelle) */
      U.rect(94,33,97,36,K.WA);
      /* Marktstände: Theke, dahinter Kisten und Fässer */
      for(const s of[[79,29],[87,29],[103,29],[111,29],[79,40],[87,40],[103,40],[111,40]]){const up=s[1]<35;U.rect(s[0],s[1],s[0]+3,s[1],K.CT);
        const bz=up?s[1]-1:s[1]+1;T.put(s[0],bz,K.KI);T.put(s[0]+3,bz,K.FS);spots.push({x:s[0]+1.5,z:bz+.5,kind:'markt'});}
      /* Shop und Jäger-Hütte (Wache) */
      const shop=T.house(10,26,22,36,'E',{col:[.92,.42,.36],roof:[.75,.2,.16],shop:true});U.counter(shop,17,28,17,34);
      T.house(84,6,96,15,'S',{col:[.36,.32,.4],roof:[.55,.12,.1],hut:true});
      /* Häuserblöcke: Reihe oben mit Tür nach oben, Reihe unten mit Tür nach unten, dazwischen Hinterhof; zwischen den Häusern Gassen */
      const cols=[[.86,.74,.56],[.8,.62,.5],[.9,.84,.7],[.7,.72,.78],[.84,.66,.42],[.75,.5,.45],[.6,.68,.62]],roofs=[[.62,.25,.2],[.35,.3,.45],[.55,.38,.22],[.3,.45,.32],[.4,.4,.45]];
      let hc=0;const yard=[];
      const block=(x0,z0,x1,z1,rows)=>{/* Gehweg rundherum frei lassen */x0++;z0++;x1--;z1--;const dep=z1-z0+1;
        const hd=rows===2?Math.max(5,Math.floor((dep-4)/2)):Math.max(5,dep-3);
        let x=x0;while(x+7<=x1){const w=Math.min(9+((x*7+z0)%3),x1-x+1);if(w<7)break;
          T.house(x,z0,x+w-1,z0+hd-1,'N',{col:cols[hc%cols.length],roof:roofs[hc%roofs.length]});hc++;
          if(rows===2){T.house(x,z1-hd+1,x+w-1,z1,'S',{col:cols[hc%cols.length],roof:roofs[hc%roofs.length]});hc++;}
          spots.push({x:x+w+.5,z:(z0+z1)/2+.5,kind:'gasse'});x+=w+2;}
        if(rows===2)yard.push([x0,z0+hd,x1,z1-hd]);else yard.push([x0,z0+hd,x1,z1]);};
      block(3,3,33,19,2);block(38,3,69,19,2);block(122,3,153,19,2);block(158,3,188,19,2);
      block(38,24,69,45,2);block(122,24,153,45,2);block(158,24,188,45,2);block(3,38,33,45,1);
      block(3,50,33,65,2);block(38,50,69,65,2);block(74,50,117,65,2);block(122,50,153,65,2);
      U.rect(74,3,83,19,K.PV);U.rect(98,3,117,19,K.PV);T.house(100,4,116,13,'S',{col:[.78,.72,.6],roof:[.4,.3,.25]});
      /* Hinterhöfe: Kisten (Versteck), Fässer (Versteck), Kistenstapel, kurze Container. Nie direkt nebeneinander, damit man durchkommt */
      const free=(x,z)=>T.ok(x,z,1,[K.PV]);
      for(const y of yard){if(y[3]<y[1])continue;for(let x=y[0]+1;x<y[2];x+=2+(x%3)){const z=y[1]+((x*5)%Math.max(1,y[3]-y[1]+1));if(!free(x,z))continue;
        const r=(x*13+z*7)%7;T.put(x,z,r<2?K.KI:r<4?K.FS:r<6?K.BX:K.CN);}}
      /* Hafen im Süden: Container-Reihen, Kisten, Fässer. Park im Osten: Bäume und Büsche */
      for(let x=6;x<150;x+=9){if(x>=33&&x<=38||x>=69&&x<=74||x>=93&&x<=96||x>=117&&x<=122)continue;const z=71+((x/9|0)%2)*2;
        if(T.ok(x+1,z,1,[K.PV])&&T.ok(x+3,z,1,[K.PV]))for(let k=0;k<4;k++)T.put(x+k,z,K.CN);if(free(x+5,74))T.put(x+5,74,K.KI);if(free(x+6,70))T.put(x+6,70,K.FS);}
      U.rect(158,50,188,65,K.GR);U.rect(158,69,188,76,K.GR);
      U.scatter(34,2000,159,50,187,64,(x,z)=>T.ok(x,z,1),(x,z)=>T.put(x,z,K.TR));U.scatter(30,2000,159,50,187,75,(x,z)=>T.ok(x,z,1),(x,z)=>{T.put(x,z,K.BU);if(U.get(x+1,z)===K.GR)T.put(x+1,z,K.BU);});
      U.scatter(14,2000,159,69,187,75,(x,z)=>T.ok(x,z,1),(x,z)=>T.put(x,z,K.TR));
      /* Feuerleiter-Plattform am Hafen (oben ein Versteck) */
      T.plat(150,71,152,73,2.4);T.stairs(146,72,1,0,4,2.4);spots.push({x:151.5,z:72.5,kind:'hoch'});
      return{shop:{x:19.6,z:31.5},npc:{x:15.5,z:31.5},
        bench:[0,1,2,3,4,5,6,7].map(k=>({x:85.3+(k%4)*1.6+(k%4>1?5:0),z:17.2+Math.floor(k/4)*1.5})),
        sS:[{x:95.5,z:43},{x:80,z:26},{x:20,z:47.5},{x:60,z:47.5},{x:130,z:47.5},{x:170,z:21.5}],
        hS:[{x:86.5,z:8.5},{x:93.5,z:8.5},{x:86.5,z:12.5},{x:93.5,z:12.5}],
        traps:[[35.5,10],[71.5,10],[119.5,30],[155.5,40],[50,21.5],[140,21.5],[50,47.5],[140,47.5],[35.5,58],[155.5,58],[100,47.5],[10,47.5],[90,69.5]],
        spots,labels:[['Shop',16,25],['Wache (Jäger)',90,4.5],['Markt',96,27],['Kanal',60,65.5],['Hafen',40,75],['Park',172,57]]};},
    area(x,z){if(hyp(x-19.6,z-31.5)<9)return'beim Eckladen';if(x>=80&&x<=100&&z<=19)return'bei der Wache';if(Z.hAt(x,z)>1)return'oben auf der Feuerleiter';
      if(x>=70&&x<=117&&z>=24&&z<=45)return'auf dem Marktplatz';if(z>=64&&z<=70)return'am Kanal';if(z>70)return x>156?'im Park':'im Hafen';if(x>=158&&z>=50)return'im Park';
      const k=Z.cellAt(x,z);if(k===Z.K.RD)return'auf der Straße';return x<70?'in der Altstadt im Westen':x>118?'im Osten der Stadt':'mitten in der Stadt';},
    draw(m,w,T,C){const Y=T.Y0;
      /* Straßen-Markierung, Markisen der Stände, Brunnen-Rand, Laternen */
      for(let x=5;x<188;x+=4){if(x>=70&&x<=74)continue;m.box(null,x,Y,21.45,x+2,Y+.03,21.55,C.white);m.box(null,x,Y,47.45,x+2,Y+.03,47.55,C.white);}
      const aw=[[.9,.3,.25],[.25,.5,.85],[.95,.75,.2],[.3,.65,.35]];
      [[79,29],[87,29],[103,29],[111,29],[79,40],[87,40],[103,40],[111,40]].forEach((s,i)=>{const c=aw[i%4];for(const q of[[0,-.6],[4,-.6],[0,1.6],[4,1.6]])m.box(null,s[0]+q[0]-.06,Y,s[1]+q[1]-.06,s[0]+q[0]+.06,Y+2.4,s[1]+q[1]+.06,C.dark);
        for(let k=0;k<4;k++)m.box(null,s[0]+k,Y+2.4,s[1]-.7,s[0]+k+1,Y+2.6,s[1]+1.7,k%2?c:[.96,.96,.94]);});
      m.box(null,93.6,Y,32.6,98.4,Y+.6,33,C.stone,1,G.T_STEIN);m.box(null,93.6,Y,37,98.4,Y+.6,37.4,C.stone,1,G.T_STEIN);m.box(null,93.6,Y,33,94,Y+.6,37,C.stone,1,G.T_STEIN);m.box(null,98,Y,33,98.4,Y+.6,37,C.stone,1,G.T_STEIN);
      m.box(null,95.8,Y-.5,34.8,96.2,Y+1.8,35.2,C.stone,1,G.T_STEIN);
      for(let x=8;x<188;x+=18)for(const z of[19.5,24.5,45.5,50.5]){if(x>=70&&x<=118&&z>20&&z<50)continue;m.box(null,x-.07,Y,z-.07,x+.07,Y+3.2,z+.07,C.dark);m.box(null,x-.22,Y+3.2,z-.22,x+.22,Y+3.55,z+.22,[1,.9,.55]);}}});

  /* ================= Burg ================= */
  Z.addMap({id:'burg',name:'Burg',col:'#8c8c94',short:'Mauern, Türme, Wassergraben, Innenhof und Gänge',seed:1515,
    shopTxt:'Burgladen im Innenhof, Ostseite',
    pal:{GR:[.4,.62,.3],PV:[.58,.56,.52],SA:[.44,.56,.32],GA:[.5,.48,.45]},bank:[.36,.46,.26],wall:[.62,.61,.64],stair:[.6,.59,.62],trapLook:'klappe',
    hb:[1.02,.98,.98],
    build(T){const U=tools(T),K=U.K;U.border();const spots=[];
      /* Wassergraben (3 breit) rund um die Burg */
      for(let z=8;z<=71;z++)for(let x=64;x<=147;x++){if(x>=67&&x<=144&&z>=11&&z<=68)continue;U.set(x,z,K.WA);}
      /* Burgmauer (2 dick) und Innenhof */
      U.rect(70,14,141,65,K.MW);U.rect(72,16,139,63,K.PV);
      /* Tore mit Brücken (Tore kann man zuschlagen wie Haustüren) */
      T.gate([[70,39],[70,40],[71,39],[71,40]],'W');T.gate([[140,39],[140,40],[141,39],[141,40]],'E');T.gate([[105,14],[106,14],[105,15],[106,15]],'N');
      U.rect(48,39,69,40,K.PV);U.rect(142,39,160,40,K.PV);U.rect(105,3,106,13,K.PV);
      U.rect(64,39,66,40,K.BR);U.rect(145,39,147,40,K.BR);U.rect(105,8,106,10,K.BR);
      for(const p of[[63.5,38.5],[63.5,41.5],[148.5,38.5],[148.5,41.5],[104.5,7.5],[107.5,7.5]])spots.push({x:p[0],z:p[1],kind:'bruecke'});
      /* Südtor und kleine Stege über den Graben, damit der Weg zwischen Graben und Mauer keine Sackgasse ist */
      T.gate([[105,64],[106,64],[105,65],[106,65]],'S');U.rect(105,66,106,76,K.PV);U.rect(105,69,106,71,K.BR);
      for(const z of[22,23,56,57]){U.set(64,z,K.BR);U.set(65,z,K.BR);U.set(66,z,K.BR);U.set(145,z,K.BR);U.set(146,z,K.BR);U.set(147,z,K.BR);}
      for(const x of[82,83,128,129]){U.set(x,8,K.BR);U.set(x,9,K.BR);U.set(x,10,K.BR);U.set(x,69,K.BR);U.set(x,70,K.BR);U.set(x,71,K.BR);}
      /* vier Ecktürme (oben begehbar), Treppen vom Hof */
      const TH=3.6;for(const t of[[68,12],[138,12],[68,62],[138,62]]){T.plat(t[0],t[1],t[0]+5,t[1]+5,TH,K.TW);spots.push({x:t[0]+2.5,z:t[1]+2.5,kind:'turm'});}
      T.stairs(79,16,-1,0,6,TH,2);T.stairs(132,16,1,0,6,TH,2);T.stairs(79,62,-1,0,6,TH,2);T.stairs(132,62,1,0,6,TH,2);
      /* Palas mit drei Räumen */
      const stone=[.66,.64,.62],roofS=[.3,.32,.38];
      const pal=T.house(90,19,121,30,'S',{col:stone,roof:roofS});U.iwall(pal,100,20,100,29,[[100,23],[100,24]]);U.iwall(pal,111,20,111,29,[[111,26],[111,27]]);
      /* Kellerhaus mit Gängen (Labyrinth ohne Sackgassen-Fallen) */
      const kel=T.house(90,45,121,59,'N',{col:[.5,.48,.47],roof:[.25,.25,.3],noWin:true});
      U.iwall(kel,91,49,120,49,[[95,49],[96,49],[114,49],[115,49]]);U.iwall(kel,91,54,120,54,[[100,54],[101,54],[110,54],[111,54]]);
      U.iwall(kel,98,50,98,53,[[98,51]]);U.iwall(kel,113,50,113,53,[[113,52]]);U.iwall(kel,105,55,105,58,[[105,57]]);
      /* Hintertüren (immer offen): Gänge und Palas sind keine Falle */
      for(const q of[[98,59],[99,59],[116,59],[117,59],[94,19],[95,19],[116,30],[117,30]])U.set(q[0],q[1],K.DR);
      /* Shop (Burgladen) im Hof, Ostseite */
      const shop=T.house(126,44,136,56,'W',{col:[.72,.5,.32],roof:[.6,.2,.16],shop:true});U.counter(shop,129,46,129,54);
      /* Ställe und Lager: Kisten, Fässer (Verstecke), Kistenstapel; Brunnen; Holzstämme zum Üben */
      for(const p of[[76,46],[78,49],[80,46],[76,52],[82,52],[78,56],[84,58],[74,58]])T.put(p[0],p[1],(p[0]+p[1])%3?K.FS:K.KI);
      for(const p of[[128,21],[131,21],[134,24],[128,27],[134,30],[131,31],[125,24]])T.put(p[0],p[1],(p[0]*p[1])%4===0?K.BX:(p[0]+p[1])%2?K.KI:K.FS);
      for(const p of[[86,36],[124,36],[75,24],[136,40]])T.put(p[0],p[1],K.BX);
      U.rect(80,38,81,39,K.WA);
      for(let k=0;k<3;k++)T.put(122+k,62-0,K.LG);
      /* Draußen: Jäger-Hütte (Nordwesten), Wiese mit Bäumen und Büschen, Zelt-Lager mit Kisten, Holz-Wachturm im Osten */
      T.house(14,6,24,14,'S',{col:[.36,.28,.22],roof:[.55,.12,.1],hut:true});
      U.rect(19,15,20,38,K.PV);U.rect(20,38,48,39,K.PV);
      T.house(26,58,34,65,'N',{col:[.78,.7,.55],roof:[.6,.3,.2]});T.house(166,8,174,15,'S',{col:[.7,.66,.6],roof:[.35,.3,.45]});
      for(const p of[[40,60],[44,62],[48,58],[42,66],[36,70],[50,68]])T.put(p[0],p[1],(p[0]+p[1])%2?K.KI:K.FS);
      T.plat(170,38,172,40,2.4);T.stairs(171,44,0,-1,4,2.4);spots.push({x:171.5,z:39.5,kind:'hoch'});
      const outside=(x,z)=>(x<62||x>149||z<6||z>73)&&T.ok(x,z,1)&&!(x>=10&&x<=28&&z<=18);
      U.scatter(150,6000,4,4,187,75,outside,(x,z)=>T.put(x,z,K.TR));
      U.scatter(90,6000,4,4,187,75,outside,(x,z)=>{T.put(x,z,K.BU);if(U.get(x+1,z)===K.GR)T.put(x+1,z,K.BU);});
      /* Büsche auch im Burggarten (Innenhof Westseite) */
      for(const p of[[74,30],[74,33],[76,30],[84,22],[86,22],[118,36],[136,34]])if(U.get(p[0],p[1])===K.PV)T.put(p[0],p[1],K.BU);
      for(const p of[[71,27],[71,52],[140,27],[140,52],[88,15],[124,15],[88,64],[124,64]])spots.push({x:p[0]+(p[0]<100?1.5:-.5),z:p[1]+(p[1]<20?1.5:p[1]>60?-.5:.5),kind:'mauer'});
      return{shop:{x:127.6,z:50.5},npc:{x:131,z:50.5},
        bench:[0,1,2,3,4,5,6,7].map(k=>({x:13.3+(k%4)*1.6+(k%4>1?7.6:0),z:16.6+Math.floor(k/4)*1.6})),
        sS:[{x:85,z:34},{x:125,z:34},{x:105.5,z:37},{x:84,z:60},{x:160,z:28},{x:165,z:56}],
        hS:[{x:16.5,z:8.5},{x:22,z:8.5},{x:16.5,z:12},{x:22,z:12}],
        traps:[[57,39.5],[76,36],[88,42],[105.5,34],[120,42],[134,38],[152,39.5],[105.5,5],[105.5,18],[105.5,74],[20.5,30],[60,62],[160,62]],
        spots,labels:[['Jäger-Hütte',19,4.5],['Burghof',105,40],['Palas',105,17.4],['Burgladen',131,43],['Graben',64,6]]};},
    area(x,z){if(Z.hAt(x,z)>1)return x>160?'oben auf dem Wachturm':'oben auf einem Turm';
      if(hyp(x-127.6,z-50.5)<8)return'beim Burgladen';if(x>=10&&x<=28&&z<=19)return'bei der Jäger-Hütte';
      if(x>=90&&x<=121&&z>=19&&z<=30)return'im Palas';if(x>=90&&x<=121&&z>=45&&z<=59)return'in den Gängen';
      if(x>=72&&x<=139&&z>=16&&z<=63)return'im Burghof';if(x>=60&&x<=151&&z>=4&&z<=75)return'am Burggraben';
      return x<64?'vor der Burg im Westen':x>147?'vor der Burg im Osten':z<10?'vor der Burg im Norden':'vor der Burg im Süden';},
    draw(m,w,T,C){const Y=T.Y0;
      /* Brunnen im Hof, Fahnen auf den Türmen, Zelte */
      const st=[.62,.61,.64];m.box(null,79.6,Y,37.6,82.4,Y+.8,38,st,1,G.T_STEIN);m.box(null,79.6,Y,40,82.4,Y+.8,40.4,st,1,G.T_STEIN);m.box(null,79.6,Y,38,80,Y+.8,40,st,1,G.T_STEIN);m.box(null,82,Y,38,82.4,Y+.8,40,st,1,G.T_STEIN);
      m.box(null,79.8,Y+.8,38.9,80,Y+2.6,39.1,C.wood2);m.box(null,82,Y+.8,38.9,82.2,Y+2.6,39.1,C.wood2);m.box(null,79.6,Y+2.6,38.6,82.4,Y+2.8,39.4,C.wood);
      for(const t of[[68,12],[138,12],[68,62],[138,62]]){const x=t[0]+2.5,z=t[1]+2.5;m.box(null,x-.08,Y+3.6,z-.08,x+.08,Y+8,z+.08,C.dark);m.box(null,x+.08,Y+6.8,z-.04,x+1.9,Y+7.9,z+.04,[.85,.2,.2]);}
      for(const p of[[38,62],[46,70]]){m.box(null,p[0],Y,p[1],p[0]+3,Y+1.6,p[1]+.1,[.85,.8,.62]);m.box(null,p[0],Y+1.2,p[1],p[0]+3,Y+2.2,p[1]+2,[.9,.86,.7],1);}}});

  /* Neue Karten sind fertig: Prüfung im Test über G.shared.zombiehunt.check() nach useMap(id) */
});
