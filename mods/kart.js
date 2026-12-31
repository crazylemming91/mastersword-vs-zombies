/* Party-Spiel Nr. 47: Knochen-Karts (Platzhalter-Name). Idee des Erfinders, Zettel vom 31.12. (Foto 47-kart.jpg).
   Vier Spielarten: Ballonschlacht, Bombenschlacht, Räuber und Gendarm, Diebstahl.
   Einstellungen vom Zettel: Rundendauer 3:00 (1:00 bis 5:00), Sachen auswählen, Fahrzeuge alle / nur Motorrad / nur Kart,
   Schwierigkeit Normal (Einfach bis Schwer), Rundenanzahl 4 (1 bis 10), Teams 7 gegen 7 oder 7 gegen 7 gegen 7 mit Namens-Listen.
   Räuber und Gendarm: Gefangene sitzen im Käfig auf der oberen Etage, der Schalter auf der unteren Etage befreit sie.
   Eigene Figuren, Sachen und Karten, nichts aus bekannten Spielen. Alle Zahlen, die nicht auf dem Zettel stehen, sind Vorschläge.
   Technik: eigene Karten in Höhe Y0 über der Party-Insel, nur gebaut, solange das Spiel läuft. Der Gastgeber rechnet Zombie-Fahrer,
   Geschosse, Treffer und Punkte. Jedes Gerät fährt sein eigenes Fahrzeug selbst und schickt die Lage („m“). Für Tests: G.shared.kart */
MVZ.mod('kart',function(G){
  'use strict';
  const {HOOK,M,P}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd;
  const err=e=>console.error('Mod-Fehler',e);
  const PT=SH.party;if(!PT){console.warn('kart: Party-Insel fehlt');return;}

  /* ================= Werte ================= */
  const CFG={
    TEAM:7,                                  // Zettel: 7 gegen 7 (gegen 7)
    RT:[60,300,30,180],RN:[1,10,1,4],        // Zettel: Rundendauer und Rundenanzahl (von, bis, Schritt, Standard)
    PAUSE:7,INTRO:180,                       // Pause zwischen Runden, so lange wartet die Einstellungs-Seite höchstens
    BAL:3,BALMAX:5,                          // Ballons am Anfang, höchstens
    SPIN:1.1,PROT:2.6,                       // Drehen nach einem Treffer, danach geschützt
    BOX_RE:5,SLOTS:2,TRAP_T:35,
    HEAD:5,SW_CD:7,COPV:.95,COPBOT:[.85,.9],COPREST:[4,3],COPBOX:[3,0],HERO:[.8,.3], // Räuber und Gendarm: Vorsprung, Schalter-Pause, Tempo der Gendarmen, Bot-Gendarmen langsamer und Pause nach einem Fang (2 Teams, 3 Teams), so viele Bot-Gendarmen holen zuerst Kisten, Mut zum Befreien
    GOLD_T:20,GOLD_MIN:5,GOLD_CD:1.2,CARV:.95, // Diebstahl: so lange halten, Rest nach Verlust, Klau-Pause, Tempo mit Schatz
    BOT:[{v:.8,aim:.5,use:2.6,think:.8},{v:.91,aim:.26,use:1.5,think:.5},{v:1,aim:.12,use:.8,think:.32}]
  };
  const VEH={k:{name:'Kart',v:13,acc:12,turn:2.15,spin:1},m:{name:'Motorrad',v:14,acc:15,turn:2.4,spin:1.3}};
  const TN=['Rot','Blau','Gelb'],TC=['#e0453c','#3f8fe0','#f4c430'],TR=TC.map(c=>G.hex(c));
  const MODES={ballon:{name:'Ballonschlacht',txt:'Triff die anderen Teams, dann platzt ein Ballon. Jeder Treffer ist ein Punkt.'},
    bombe:{name:'Bombenschlacht',txt:'Wie Ballonschlacht, aber es gibt nur Kürbis-Bomben.'},
    raub:{name:'Räuber und Gendarm',txt:'Gendarmen fangen Räuber durch Berühren. Räuber befreien ihre Freunde mit dem Schalter unter dem Käfig.'},
    dieb:{name:'Diebstahl',txt:'Schnapp dir den goldenen Knochen und behalte ihn 20 Sekunden. Berühren klaut ihn.'}};
  const MIDS=Object.keys(MODES);
  const ITEMS={m:{name:'Matschball',n:3,col:'#9a6a3a',txt:'3 Bälle, fliegen geradeaus'},b:{name:'Kürbis-Bombe',n:1,col:'#ff8a1f',txt:'Knallt und trifft alle in der Nähe'},
    g:{name:'Glibber-Pfütze',n:1,col:'#6ed24a',txt:'Liegt hinter dir, andere rutschen aus'},t:{name:'Turbo-Pfeffer',n:1,col:'#ff3b30',txt:'Volles Tempo, Rammen zählt als Treffer'},
    r:{name:'Such-Rabe',n:1,col:'#54586a',txt:'Fliegt zum nächsten Gegner'},s:{name:'Knochen-Schild',n:1,col:'#e9e4d0',txt:'Hält einen Treffer ab'},
    l:{name:'Geister-Laken',n:1,col:'#b9c8ff',txt:'5 Sekunden kann dich nichts treffen'}};
  const IIDS=Object.keys(ITEMS);
  const NAMES=['Glibber','Zappel','Knautsch','Wackel','Schlurf','Moder','Rülps','Matschke','Knirsch','Humpel','Schleim','Krümel','Grunz','Stinki','Wurmi','Klapper','Pampe','Zottel','Motte','Schnarch','Blubber','Knack','Fussel','Murks'];
  const DIFF=['Einfach','Normal','Schwer'],VSET={a:'Alle',m:'Nur Motorrad',k:'Nur Kart'};

  /* ================= Karten ================= */
  /* # Wand, P Hindernis, H obere Etage (unten fest), B Brücke (oben und unten fahren), C Käfig oben, Schalter unten,
     n s e w Rampe unten, N S E W Rampe oben (Buchstabe = Richtung, in die es hochgeht), x X Zombie-Kisten (X oben), ~ Schleim, p Turbo-Feld */
  const Y0=60,CS=4,NC=20,NR=18,X0=60,Z0=4,HI=3.2,NN=NC*NR;
  const E20='####################';
  const MAPS={
    fabrik:{name:'Rost-Fabrik',sky:[.86,.68,.5],fl:[[.5,.47,.45],[.46,.43,.41]],wall:[.55,.33,.24],deck:[.62,.5,.38],ramp:[.8,.62,.25],map:[E20,
      '#..................#',
      '#.x..............x.#',
      '#...##..x..x..##...#',
      '#...#....ss....#...#',
      '#........SS........#',
      '#.x..BBXHHHHXBB..x.#',
      '#....B........B....#',
      '#..eEH..xCCx..HWw..#',
      '#..eEH...CC...HWw..#',
      '#....B........B....#',
      '#.x..BBXHHHHXBB..x.#',
      '#........NN........#',
      '#...#....nn....#...#',
      '#...##..x..x..##...#',
      '#.x..............x.#',
      '#.......x..x.......#',E20]},
    friedhof:{name:'Kürbis-Friedhof',sky:[.45,.4,.62],fl:[[.33,.46,.3],[.3,.42,.28]],wall:[.42,.42,.48],deck:[.5,.48,.55],ramp:[.6,.55,.45],map:[E20,
      '#..................#',
      '#.x..............x.#',
      '#...P..~~..~~..P...#',
      '#......~~..~~......#',
      '#..P..x......x..P..#',
      '#.....##.PP.##.....#',
      '#.x...#......#...x.#',
      '#...P....CC....P...#',
      '#...P..x.CC.x..P...#',
      '#.x...#......#...x.#',
      '#.....##.PP.##.....#',
      '#..P..x......x..P..#',
      '#......~~..~~......#',
      '#...P..~~..~~..P...#',
      '#.x..............x.#',
      '#..................#',E20]},
    eis:{name:'Eis-Burg',sky:[.6,.82,.98],fl:[[.78,.88,.95],[.72,.84,.93]],wall:[.5,.68,.86],deck:[.86,.93,.98],ramp:[.6,.8,.95],map:[E20,
      '#HHHBB..x..x..BBHHH#',
      '#HXHBB........BBHXH#',
      '#BB......##......BB#',
      '#NN..x...##...x..NN#',
      '#nn......pp......nn#',
      '#....P........P....#',
      '#.......~~~~.......#',
      '#.x..p..xCCx..p..x.#',
      '#.x..p...CC...p..x.#',
      '#.......~~~~.......#',
      '#....P........P....#',
      '#ss......pp......ss#',
      '#SS..x...##...x..SS#',
      '#BB......##......BB#',
      '#HXHBB........BBHXH#',
      '#HHHBB..x..x..BBHHH#',E20]}
  };
  for(const id in MAPS){const m=MAPS[id];m.id=id;if(m.map.length!==NR||m.map.some(r=>r.length!==NC))console.error('Mod-Fehler','kart: Karte '+id+' hat falsche Maße');}
  const MAPIDS=Object.keys(MAPS);
  const AREA={x0:X0,z0:Z0,x1:X0+NC*CS,z1:Z0+NR*CS};
  const SPAWN=[{x:X0+3*CS,z:Z0+9*CS,yaw:Math.PI/2},{x:X0+17*CS,z:Z0+9*CS,yaw:-Math.PI/2},{x:X0+10*CS,z:Z0+2*CS,yaw:Math.PI}];
  const CAGE={x:X0+10*CS,z:Z0+9*CS};           // Mitte der vier C-Felder, der Schalter liegt genau darunter
  const cOf=x=>Math.floor((x-X0)/CS),rOf=z=>Math.floor((z-Z0)/CS),cxc=c=>X0+c*CS+CS/2,czc=r=>Z0+r*CS+CS/2;
  let MAP=null,BOX=[],PADS=[],ADJ=null;
  const at=(c,r)=>c<0||r<0||c>=NC||r>=NR?'#':MAP.map[r][c];
  const RAMP='nsewNSEW',UP='HXB';
  function rampH(ch,x,z,c,r){const fx=(x-X0)/CS-c,fz=(z-Z0)/CS-r,l=ch.toLowerCase(),t=clamp(l==='n'?1-fz:l==='s'?fz:l==='e'?fx:1-fx,0,1);return (ch===l?0:HI/2)+t*HI/2;}
  /* Bodenhöhe (ohne Y0) für jemanden, der bis zur Höhe y kommt. j: sitzt im Käfig */
  function floorAt(x,z,y,j){const c=cOf(x),r=rOf(z),ch=at(c,r);
    if(j)return ch==='C'?HI:99;
    if(ch==='#')return 99;
    if(ch==='P')return hyp(x-cxc(c),z-czc(r))<1.45?99:0;
    if(ch==='H'||ch==='X')return HI;if(ch==='B')return y>=HI?HI:0;
    if(RAMP.includes(ch))return rampH(ch,x,z,c,r);return 0;}
  const STEP=.9;
  function blockedAt(x,z,h,j,rad){const q=rad==null?.78:rad;for(const d of[[0,0],[q,0],[-q,0],[0,q],[0,-q]])if(floorAt(x+d[0],z+d[1],h+STEP,j)>h+STEP)return true;return false;}
  /* Wege-Netz: Feld i unten (auch Rampen), i+NN oben */
  function nodeH(n,x,z){const i=n%NN,c=i%NC,r=(i/NC)|0,ch=at(c,r);if(n>=NN)return HI;return RAMP.includes(ch)?rampH(ch,x,z,c,r):0;}
  function nodeOk(n){const i=n%NN,ch=at(i%NC,(i/NC)|0);return n>=NN?UP.includes(ch):!'#PHX'.includes(ch);}
  function buildNet(){ADJ=[];for(let n=0;n<NN*2;n++){ADJ[n]=[];if(!nodeOk(n))continue;const i=n%NN,c=i%NC,r=(i/NC)|0;
      for(const d of[[1,0],[-1,0],[0,1],[0,-1]]){const c2=c+d[0],r2=r+d[1];if(c2<0||r2<0||c2>=NC||r2>=NR)continue;const bx=cxc(c)+d[0]*1.98,bz=czc(r)+d[1]*1.98,h=nodeH(n,bx,bz);
        let best=-1,bh=-1;for(const m of[r2*NC+c2,r2*NC+c2+NN]){if(!nodeOk(m))continue;const h2=nodeH(m,cxc(c2)-d[0]*1.98,czc(r2)-d[1]*1.98);if(h2-h<.7&&h2>bh){bh=h2;best=m;}}
        if(best>=0)ADJ[n].push(best);}}}
  function nodeAt(x,z,h){let c=clamp(cOf(x),0,NC-1),r=clamp(rOf(z),0,NR-1);const f=n=>nodeOk(n)?n:-1;const i=r*NC+c;
    let n=h>HI*.6&&UP.includes(at(c,r))?i+NN:f(i);if(n>=0&&nodeOk(n))return n;
    let b=-1,bd=99;for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){const c2=c+dc,r2=r+dr;if(c2<0||r2<0||c2>=NC||r2>=NR)continue;const k=r2*NC+c2+(h>HI*.6&&UP.includes(at(c2,r2))?NN:0);if(!nodeOk(k))continue;const d=hyp(cxc(c2)-x,czc(r2)-z);if(d<bd){bd=d;b=k;}}
    return b;}
  const nPos=n=>{const i=n%NN;return{x:cxc(i%NC),z:czc((i/NC)|0),h:n>=NN?HI:nodeH(n,cxc(i%NC),czc((i/NC)|0))};};
  const prev=new Int32Array(NN*2),QQ=new Int32Array(NN*2);
  function path(a,b){if(a<0||b<0)return[];if(a===b)return[b];prev.fill(-2);let h=0,t=0;QQ[t++]=a;prev[a]=-1;
    while(h<t){const u=QQ[h++];if(u===b)break;for(const v of ADJ[u])if(prev[v]===-2){prev[v]=u;QQ[t++]=v;}}
    if(prev[b]===-2)return[];const o=[];for(let u=b;u!==-1;u=prev[u])o.push(u);o.reverse();o.shift();return o;}
  function useMap(id){MAP=MAPS[id]||MAPS.fabrik;BOX=[];PADS=[];for(let r=0;r<NR;r++)for(let c=0;c<NC;c++){const ch=MAP.map[r][c];if(ch==='x'||ch==='X')BOX.push({x:cxc(c),z:czc(r),h:ch==='X'?HI:0});if(ch==='p')PADS.push({x:cxc(c),z:czc(r)});}
    buildNet();mini=null;}
  let ON=false,mini=null;
  function setOn(on,id){const ch=on&&(!MAP||MAP.id!==id);if(ch)useMap(id);if(on===ON&&!(on&&ch))return;ON=on;try{G.refresh();}catch(e){err(e);}}
  HOOK.world.push(()=>{ON=false;});
  const onIsle=()=>G.S&&G.S.world===PT.idx;
  if(G.GROUNDX)G.GROUNDX.push((x,z,y)=>ON&&onIsle()&&y>Y0-20?Y0-2:-Infinity);

  /* Startplätze: Reihe aus 4 und 3 Fahrzeugen, Blick zur Mitte. Im Käfig: verteilt */
  function spawnPos(t,k){const s=SPAWN[t],fx=Math.sin(s.yaw),fz=-Math.cos(s.yaw),rx=-fz,rz=fx,row=k<4?0:1,o=row?(k-5)*2.5:(k-1.5)*2.5;
    return{x:s.x+fx*(row?-3:0)+rx*o,z:s.z+fz*(row?-3:0)+rz*o,y:Y0,yaw:s.yaw};}
  const cagePos=k=>({x:CAGE.x+((k%4)-1.5)*1.5,z:CAGE.z+((Math.floor(k/4)%4)-1.5)*1.5,y:Y0+HI,yaw:Math.PI});

  /* ================= Daten und Einstellungen ================= */
  const DEF={games:0,wins:0,hits:0,freed:0,gold:0,set:null,veh:'k'};
  const D=()=>G.data('kart',DEF);
  const SDEF=()=>({md:'ballon',map:'fabrik',rt:CFG.RT[3],rn:CFG.RN[3],vs:'a',lv:1,tm:2,it:IIDS.join('')});
  function cleanSet(o){const s=Object.assign(SDEF(),o||{});if(!MODES[s.md])s.md='ballon';if(s.map!=='R'&&!MAPS[s.map])s.map='fabrik';
    s.rt=clamp(Math.round((+s.rt||180)/30)*30,CFG.RT[0],CFG.RT[1]);s.rn=clamp(Math.round(+s.rn||4),CFG.RN[0],CFG.RN[1]);if(!VSET[s.vs])s.vs='a';s.lv=clamp(s.lv|0,0,2);s.tm=s.tm===3?3:2;
    s.it=IIDS.filter(i=>String(s.it).includes(i)).join('');return s;}
  const two=n=>(n<10?'0':'')+n,mmss=t=>{t=Math.max(0,Math.ceil(t));return Math.floor(t/60)+':'+two(t%60);};

  const R=.78,SIDE=[[1,0],[-1,0],[0,1],[0,-1]],free1=(x,z,h,j,ox,oz)=>floorAt(x,z,h+STEP,j)<=h+STEP&&floorAt(x+ox,z+oz,h+STEP,j)<=h+STEP;
  /* ================= Fahren (gleich für Spieler und Zombies) ================= */
  const newK=(p,vh)=>({x:p.x,z:p.z,y:p.y,yaw:p.yaw,v:0,vy:0,sp:0,bo:0,dr:0,dc:0,st:0,vh:vh||'k'});
  function drive(k,inp,dt,mul,jail){
    const V=VEH[k.vh]||VEH.k;let gas=inp.gas,st=clamp(inp.st,-1,1);
    if(k.sp>0){k.sp-=dt;gas=0;st=0;k.v*=Math.exp(-5*dt);k.bo=0;k.dr=0;k.dc=0;}
    if(k.bo>0){k.bo-=dt;gas=1;}
    k.st+=(st-k.st)*Math.min(1,dt*9);
    const ch=at(cOf(k.x),rOf(k.z)),slow=ch==='~'&&k.y<Y0+1&&k.bo<=0?.55:1;
    let top=V.v*(mul||1)*slow*(k.bo>0?1.45:1);if(k.dr)top*=.94;
    if(gas>0){if(k.v<top)k.v=Math.min(top,k.v+(k.bo>0?40:V.acc)*dt);else k.v=Math.max(top,k.v-14*dt);}
    else if(gas<0)k.v=Math.max(-top*.4,k.v-(k.v>0?26:10)*dt);
    else k.v*=Math.exp(-1.4*dt);
    /* Driften: halten und lenken, beim Loslassen kleiner Turbo */
    const can=inp.dr&&k.v>6&&Math.abs(st)>.3;
    if(can){if(!k.dr)k.dr=st>0?1:-1;k.dc+=dt;}else if(k.dr){if(k.dc>.8&&k.sp<=0){k.bo=Math.max(k.bo,k.dc>1.8?1.1:.6);k.mini=1;}k.dr=0;k.dc=0;}
    const f=clamp(Math.abs(k.v)/5,0,1);k.yaw+=(k.dr?k.st*1.35+k.dr*.25:k.st)*V.turn*f*(k.v<0?-1:1)*dt;
    const n=Math.max(1,Math.ceil(Math.abs(k.v)*dt/.4)),sx=Math.sin(k.yaw)*k.v*dt/n,sz=-Math.cos(k.yaw)*k.v*dt/n;
    for(let q=0;q<n;q++){const h=k.y-Y0;let hit=0;
      if(free1(k.x+sx,k.z,h,jail,sx>0?R:-R,0))k.x+=sx;else hit++;
      if(free1(k.x,k.z+sz,h,jail,0,sz>0?R:-R))k.z+=sz;else hit++;
      /* seitlich an Rampen und Ecken: sanft wegschieben statt hängen bleiben */
      for(const d of SIDE)if(!free1(k.x,k.z,h,jail,d[0]*R,d[1]*R)&&free1(k.x-d[0]*.05,k.z-d[1]*.05,h,jail,-d[0]*R,-d[1]*R)){k.x-=d[0]*.05;k.z-=d[1]*.05;}
      const g=floorAt(k.x,k.z,k.y-Y0+STEP,jail);
      if(g<50){const gy=Y0+g;if(k.y<=gy+.02||(k.y-gy<.35&&k.vy<=0)){k.y=gy;k.vy=0;}}
      if(hit){k.v*=hit>1?.8:.965;if(hit>1&&Math.abs(k.v)>4)k.bump=1;if(hit>1)break;}}
    const g=floorAt(k.x,k.z,k.y-Y0+STEP,jail);if(g<50){const gy=Y0+g;if(k.y>gy+.02){k.vy-=24*dt;k.y=Math.max(gy,k.y+k.vy*dt);if(k.y<=gy)k.vy=0;}}
    if(ch==='p'&&k.y<Y0+1&&k.sp<=0&&k.bo<.5)k.bo=.8;}
  /* aus anderen Fahrzeugen herausschieben (nur das eigene) */
  function push(k,o,jail){const dx=k.x-o.x,dz=k.z-o.z,d=hyp(dx,dz);if(d>=1.5||Math.abs(k.y-o.y)>1.4)return;const l=d||.01,m=(1.5-d)*.5,nx=k.x+(d?dx/l:1)*m,nz=k.z+(d?dz/l:0)*m;
    if(!blockedAt(nx,nz,k.y-Y0,jail)){k.x=nx;k.z=nz;}}
  function clear(ax,az,bx,bz,h){const d=hyp(bx-ax,bz-az),n=Math.ceil(d/1);for(let i=1;i<=n;i++){const x=ax+(bx-ax)*i/n,z=az+(bz-az)*i/n;const g=floorAt(x,z,h+STEP);if(g>h+STEP||blockedAt(x,z,g,0,.9))return false;h=g;}return true;}

  /* ================= Spiel-Logik (nur Gastgeber) =================
     ctx.s: set Einstellungen, mp Karte, n Fahrer, tm Teams, vh Fahrzeuge, nm Namen, hu Fahrer je echter Spieler, k Fahrer-Lage,
     rd Runde, rk Schlüssel (neu = alle an den Start), st 'go'|'pz', rl Rest-Zeit, ts Punkte der Runde je Team, w Siege, cop Gendarmen-Team */
  const F_SPIN=1,F_BOOST=2,F_SHIELD=4,F_GHOST=8,F_JAIL=16,F_PROT=32,F_DRIFT=64;
  const team=(s,d)=>+s.tm[d];
  const nTeams=s=>s.set.tm;
  const isCop=(s,d)=>s.set.md==='raub'&&team(s,d)===s.cop;
  const teamD=(s,t)=>{const o=[];for(let d=0;d<s.n;d++)if(team(s,d)===t)o.push(d);return o;};
  function human(ctx,d){return ctx.s.hu.indexOf(d);}
  const isBotD=(ctx,d)=>{const i=human(ctx,d);return i<0||ctx.isBot(i)||!!ctx.X.lost[i];};
  function buildTeams(ctx){const s=ctx.s,X=ctx.X,S=s.set;s.n=S.tm*CFG.TEAM;let tm='',vh='';const nm=[],names=X.names;s.hu=[];
    ctx.pl.forEach((p,i)=>{let t=X.wish[i]|0;if(t>=S.tm)t=0;s.hu[i]=t*CFG.TEAM+s.hu.filter(d=>Math.floor(d/CFG.TEAM)===t).length;});
    for(let d=0;d<s.n;d++){const i=s.hu.indexOf(d);tm+=Math.floor(d/CFG.TEAM);nm[d]=i>=0?ctx.pl[i].name:'Zombie '+names[d];
      vh+=S.vs!=='a'?S.vs:i>=0?(X.veh[i]||'k'):(d*7+3)%5<2?'m':'k';}
    s.tm=tm;s.vh=vh;s.nm=nm;s.w=[0,0,0].slice(0,S.tm);s.tt=new Array(s.n).fill(0);s.hist=[];}
  function setMap(ctx){const s=ctx.s;s.mp=s.set.map==='R'?MAPIDS[Math.floor(Math.random()*MAPIDS.length)]:s.set.map;if(ON||ctx.host)setOn(true,s.mp);}
  function startRound(ctx,rd){const s=ctx.s,X=ctx.X;s.rd=rd;s.rk=(s.rk|0)+1;s.st='go';s.rl=s.set.rt;s.ts=s.w.map(()=>0);s.cop=s.set.md==='raub'?rd%s.set.tm:-1;s.hd=s.set.md==='raub'?CFG.HEAD:0;
    if(s.set.map==='R'&&rd>0)setMap(ctx);
    s.k=[];X.b=[];X.d=[];X.lt=[];
    for(let d=0;d<s.n;d++){const p=spawnPos(team(s,d),d%CFG.TEAM);
      s.k[d]={x:p.x,z:p.z,y:p.y,yaw:p.yaw,b:s.set.md==='ballon'||s.set.md==='bombe'?CFG.BAL:0,p:0,f:0};
      X.b[d]={k:newK(p,s.vh[d]),path:[],th:Math.random()*.6,us:rnd(1,3),stuck:0,rev:0,lx:p.x,lz:p.z,brave:Math.random(),goal:-1};
      X.d[d]={it:[],prot:2,sh:0,gh:0,jail:0,bo:0,sp:0,tg:null};}
    s.bx='1'.repeat(BOX.length);X.bt=BOX.map(()=>0);s.pj=[];s.tr=[];X.pj=[];X.tr=[];s.sw=0;s.it=ctx.pl.map(()=>'');
    s.g=s.set.md==='dieb'?{x:CAGE.x,z:CAGE.z,y:Y0,c:-1}:null;X.gcd=0;s.cd=s.w.map(()=>CFG.GOLD_T);
    ctx.fx({k:'rs',rd});}
  const lagOf=(ctx,d)=>ctx.s.k[d];
  function addPt(ctx,d,v){const s=ctx.s;s.k[d].p+=v;s.tt[d]+=v;}
  function scoreRound(ctx){const s=ctx.s,md=s.set.md;
    if(md==='ballon'||md==='bombe'){const t=s.w.map(()=>0);for(let d=0;d<s.n;d++)t[team(s,d)]+=s.k[d].p;s.ts=t;}
    else if(md==='raub'){const t=s.w.map(()=>0);let j=0;for(let d=0;d<s.n;d++){if(isCop(s,d))continue;if(ctx.X.d[d].jail)j++;else t[team(s,d)]++;}t[s.cop]=j;s.ts=t;}
    else s.ts=s.cd.map(v=>Math.max(0,Math.ceil(v)));}
  function winners(s){const md=s.set.md;
    if(md==='raub'){const rb=s.ts.map((v,t)=>t===s.cop?-1:v),mx=Math.max(...rb);if(mx<=0)return[s.cop];return rb.map((v,t)=>v===mx?t:-1).filter(t=>t>=0);}
    const v=md==='dieb'?s.cd.map(x=>-x):s.ts,mx=Math.max(...v);return v.map((x,t)=>x===mx?t:-1).filter(t=>t>=0);}
  function endRound(ctx){const s=ctx.s;scoreRound(ctx);const w=winners(s);for(const t of w)s.w[t]++;s.hist.push(w.join(''));s.st='pz';s.fin=s.rd+1>=s.set.rn?1:0;s.pz=s.fin?4:CFG.PAUSE;ctx.fx({k:'re',w:w.join(''),fin:s.fin});}
  function protectedD(ctx,d){const x=ctx.X.d[d];return x.prot>0||x.gh>0||x.jail>0;}
  function tp(ctx,d,p,j){const s=ctx.s,b=ctx.X.b[d];Object.assign(b.k,newK(p,s.vh[d]));b.path=[];Object.assign(s.k[d],{x:p.x,z:p.z,y:p.y,yaw:p.yaw});ctx.X.d[d].tg=null;ctx.fx({k:'ktp',d,x:+p.x.toFixed(2),z:+p.z.toFixed(2),y:p.y,yaw:+p.yaw.toFixed(2),j:j?1:0});}
  /* Treffer: by = Fahrer oder -1 */
  function hit(ctx,d,by,kind){const s=ctx.s,x=ctx.X.d[d],k=s.k[d];if(!k||protectedD(ctx,d)||(by>=0&&team(s,by)===team(s,d)))return false;
    if(x.sh>0){x.sh=0;x.prot=1;ctx.fx({k:'sh',d});return true;}
    x.prot=CFG.PROT;x.sp=CFG.SPIN*VEH[s.vh[d]].spin;ctx.X.b[d].k.sp=x.sp;ctx.X.b[d].k.v*=.3;
    ctx.fx({k:'hit',d,by,w:kind,t:+x.sp.toFixed(2)});
    const md=s.set.md;
    if(md==='ballon'||md==='bombe'){k.b--;if(by>=0){addPt(ctx,by,1);if(kind==='t'&&s.k[by].b<CFG.BALMAX)s.k[by].b++;}
      if(k.b<=0){k.b=CFG.BAL;x.it=[];x.sp=0;ctx.X.b[d].k.sp=0;x.prot=3.5;ctx.fx({k:'out',d,by});tp(ctx,d,spawnPos(team(s,d),d%CFG.TEAM));}}
    if(s.g&&s.g.c===d)dropGold(ctx,d);
    return true;}
  function dropGold(ctx,d){const s=ctx.s,k=s.k[d],t=team(s,d);s.g.c=-1;s.g.x=k.x;s.g.z=k.z;s.g.y=k.y;ctx.X.gcd=.7;ctx.X.gl=d;s.cd[t]=Math.max(s.cd[t],CFG.GOLD_MIN);}
  function takeGold(ctx,d){const s=ctx.s,o=s.g.c;if(o>=0){const t=team(s,o);s.cd[t]=Math.max(s.cd[t],CFG.GOLD_MIN);}s.g.c=d;ctx.X.gcd=CFG.GOLD_CD;ctx.X.d[d].it=[];ctx.fx({k:'gold',d,o});}
  function giveItem(ctx,d){const s=ctx.s,x=ctx.X.d[d];if(x.it.length>=CFG.SLOTS)return false;if(s.g&&s.g.c===d)return false;
    let pool=s.set.md==='bombe'?['b']:s.set.it.split('');if(!pool.length)return false;const id=pool[Math.floor(Math.random()*pool.length)];x.it.push([id,ITEMS[id].n]);const i=human(ctx,d);if(i>=0)ctx.fx({k:'got',i,id});return true;}
  function slot(a){for(let i=0;i<a.length;i++)if(!a[i])return i;return a.length;}
  function useItem(ctx,d,back){const s=ctx.s,X=ctx.X,x=X.d[d],k=s.k[d];if(!x||!x.it.length||x.jail||x.sp>0||s.st!=='go'||(isCop(s,d)&&s.hd>0))return false;
    const q=x.it[0],id=q[0],yaw=back?k.yaw+Math.PI:k.yaw,fx=Math.sin(yaw),fz=-Math.cos(yaw);if(--q[1]<=0)x.it.shift();
    const v=Math.max(0,X.b[d].k.v||0);
    if(id==='m')X.pj[slot(X.pj)]={t:'m',x:k.x+fx*1.6,z:k.z+fz*1.6,y:k.y,yaw,sp:back?20:22+v*.3,l:2,by:d};
    else if(id==='r'){let best=-1,bs=1e9;for(let e=0;e<s.n;e++){if(team(s,e)===team(s,d)||protectedD(ctx,e))continue;const o=s.k[e],dx=o.x-k.x,dz=o.z-k.z,l=hyp(dx,dz),c=l>.1?(dx*fx+dz*fz)/l:1,sc=l*(1.6-c);if(sc<bs){bs=sc;best=e;}}
      X.pj[slot(X.pj)]={t:'r',x:k.x+fx*1.6,z:k.z+fz*1.6,y:k.y+1.2,yaw,sp:18,l:4.5,by:d,tg:best};}
    else if(id==='b')X.pj[slot(X.pj)]={t:'b',x:k.x+fx*1.6,z:k.z+fz*1.6,y:k.y+1.2,yaw,sp:back?5:11+v*.6,vy:7,l:1.5,by:d};
    else if(id==='g'){const n=slot(X.tr);X.tr[n]={x:k.x-Math.sin(k.yaw)*1.9,z:k.z+Math.cos(k.yaw)*1.9,y:k.y,l:CFG.TRAP_T,by:d};const g=floorAt(X.tr[n].x,X.tr[n].z,k.y-Y0+STEP);X.tr[n].y=Y0+(g<50?g:0);if(g>50){X.tr[n].x=k.x;X.tr[n].z=k.z;X.tr[n].y=k.y;}}
    else if(id==='t'){x.bo=1.6;X.b[d].k.bo=1.6;}
    else if(id==='s')x.sh=12;else if(id==='l')x.gh=5;
    ctx.fx({k:'use',d,id});return true;}
  function boom(ctx,p){const s=ctx.s;ctx.fx({k:'boom',x:+p.x.toFixed(1),z:+p.z.toFixed(1),y:+p.y.toFixed(1)});for(let e=0;e<s.n;e++){const o=s.k[e];if(hyp(o.x-p.x,o.z-p.z)<3.3&&Math.abs(o.y-p.y)<2)hit(ctx,e,p.by,'b');}}
  function shots(ctx,dt){const s=ctx.s,X=ctx.X;
    for(let i=0;i<X.pj.length;i++){const p=X.pj[i];if(!p)continue;p.l-=dt;let dead=p.l<=0;
      if(p.t==='r'){const o=s.k[p.tg];if(o&&!protectedD(ctx,p.tg)){let a=Math.atan2(o.x-p.x,-(o.z-p.z))-p.yaw;a=Math.atan2(Math.sin(a),Math.cos(a));p.yaw+=clamp(a,-4*dt,4*dt);p.y+=(o.y+.8-p.y)*Math.min(1,dt*4);}}
      const n=2;for(let q=0;q<n&&!dead;q++){const nx=p.x+Math.sin(p.yaw)*p.sp*dt/n,nz=p.z-Math.cos(p.yaw)*p.sp*dt/n;
        if(p.t==='r'){p.x=nx;p.z=nz;}
        else{const h=p.y-Y0,g=floorAt(nx,nz,h+STEP);if(g>h+STEP){if(p.t==='b')p.yaw+=Math.PI,p.sp*=.3;else dead=true;}else{p.x=nx;p.z=nz;
            if(p.t==='m')p.y=Math.max(Y0+g,p.y-9*dt/n);else{p.vy-=18*dt/n;p.y+=p.vy*dt/n;if(p.y<Y0+g+.3){p.y=Y0+g+.3;p.vy=Math.abs(p.vy)*.3;p.sp*=.6;}}}}
        for(let e=0;e<s.n&&!dead;e++){if(team(s,e)===team(s,p.by))continue;const o=s.k[e];if(hyp(o.x-p.x,o.z-p.z)<1.35&&Math.abs(o.y+.5-p.y)<1.6&&!X.d[e].jail){if(X.d[e].gh>0||X.d[e].prot>0){continue;}dead=true;if(p.t!=='b')hit(ctx,e,p.by,p.t);}}}
      if(dead){X.pj[i]=null;if(p.t==='b')boom(ctx,p);}}
    for(let i=0;i<X.tr.length;i++){const p=X.tr[i];if(!p)continue;p.l-=dt;if(p.l<=0){X.tr[i]=null;continue;}
      for(let e=0;e<s.n;e++){const o=s.k[e];if(team(s,e)!==team(s,p.by)&&hyp(o.x-p.x,o.z-p.z)<1.4&&Math.abs(o.y-p.y)<1&&!protectedD(ctx,e)){X.tr[i]=null;hit(ctx,e,p.by,'g');break;}}}
    while(X.pj.length&&!X.pj[X.pj.length-1])X.pj.pop();while(X.tr.length&&!X.tr[X.tr.length-1])X.tr.pop();
    s.pj=X.pj.map((p,i)=>{if(!p)return null;const o=s.pj[i]&&s.pj[i].t===p.t?s.pj[i]:{t:p.t};o.x=p.x;o.z=p.z;o.y=p.y;o.yaw=p.yaw;return o;});
    s.tr=X.tr.map(p=>p?[+p.x.toFixed(1),+p.z.toFixed(1),+p.y.toFixed(2),team(s,p.by)]:0);}

  /* ----- Zombie-Fahrer ----- */
  const dist=(a,b)=>hyp(a.x-b.x,a.z-b.z)+Math.abs(a.y-b.y)*1.5;
  function nearest(s,d,f){let b=-1,bd=1e9;const me=s.k[d];for(let e=0;e<s.n;e++){if(e===d||!f(e))continue;const q=dist(me,s.k[e]);if(q<bd){bd=q;b=e;}}return[b,bd];}
  function flee(ctx,d,list){const s=ctx.s,me=s.k[d];let best=null,bs=-1e9;for(let q=0;q<10;q++){let n;do n=Math.floor(Math.random()*NN*2);while(!nodeOk(n)||!ADJ[n].length);const p=nPos(n);p.y=Y0+p.h;let m=1e9;for(const e of list)m=Math.min(m,dist(p,s.k[e]));
      let dir=0;for(const e of list){const o=s.k[e],l=hyp(o.x-me.x,o.z-me.z);if(l<16){const a=hyp(p.x-me.x,p.z-me.z)||1;dir=Math.max(dir,((p.x-me.x)*(o.x-me.x)+(p.z-me.z)*(o.z-me.z))/(a*l||1));}}
      const sc=Math.min(m,34)-dist(p,me)*.25-dir*16;if(sc>bs){bs=sc;best=p;}}return best;}
  function boxGoal(ctx,d){const s=ctx.s,me=s.k[d];let b=null,bd=1e9;BOX.forEach((q,i)=>{if(s.bx[i]!=='1')return;const l=hyp(q.x-me.x,q.z-me.z)+Math.abs(q.h+Y0-me.y)*3+Math.random()*9;if(l<bd){bd=l;b=q;}});return b?{x:b.x,z:b.z,y:Y0+b.h}:null;}
  function think(ctx,d){const s=ctx.s,X=ctx.X,b=X.b[d],x=X.d[d],me=s.k[d],md=s.set.md,foe=e=>team(s,e)!==team(s,d)&&!X.d[e].jail;let g=null;b.tg=-1;
    const box=()=>x.it.length<1?boxGoal(ctx,d):null,at2=e=>{b.tg=e;const o=s.k[e];return{x:o.x,z:o.z,y:o.y};};
    if(md==='raub'){
      if(isCop(s,d)){const slotN=d%CFG.TEAM,jail=X.d.some(q=>q.jail);if(slotN===6&&jail&&s.set.lv>1){const a=G.time*.5;g={x:CAGE.x+Math.cos(a)*7,z:CAGE.z+Math.sin(a)*7,y:Y0};const n=nearest(s,d,e=>foe(e)&&hyp(s.k[e].x-CAGE.x,s.k[e].z-CAGE.z)<16);if(n[0]>=0)g=at2(n[0]);}
        else if(slotN>=7-CFG.COPBOX[s.set.tm-2]&&x.it.length<1)g=box();
        else{const taken={};for(let e=0;e<s.n;e++)if(e!==d&&isCop(s,e)&&X.b[e].tg>=0)taken[X.b[e].tg]=(taken[X.b[e].tg]||0)+1;let bt=-1,bs=1e9;for(let e=0;e<s.n;e++){if(!foe(e)||X.d[e].gh>0)continue;const q=dist(me,s.k[e])+(taken[e]||0)*14;if(q<bs){bs=q;bt=e;}}if(bt>=0)g=at2(bt);}}
      else{const cops=[];for(let e=0;e<s.n;e++)if(isCop(s,e))cops.push(e);const n=nearest(s,d,e=>isCop(s,e)),jail=X.d.filter(q=>q.jail).length;
        const hero=jail>0&&s.sw<=0&&b.brave<CFG.HERO[s.set.tm-2]+jail*.14;if(n[1]<(hero?s.set.tm===2?5:9:11+s.set.lv*2))g=flee(ctx,d,cops);else if(hero)g={x:CAGE.x,z:CAGE.z,y:Y0};else g=box()||flee(ctx,d,cops);}}
    else if(md==='dieb'){const c=s.g.c;
      if(c===d){const l=[];for(let e=0;e<s.n;e++)if(foe(e))l.push(e);g=flee(ctx,d,l);}
      else if(c<0)g={x:s.g.x,z:s.g.z,y:s.g.y};
      else if(team(s,c)===team(s,d)){const n=nearest(s,c,e=>team(s,e)!==team(s,c));g=box()||(n[0]>=0?at2(n[0]):null);}
      else{g=(b.brave<.35?box():null)||at2(c);}}
    else{g=box();if(!g){const n=nearest(s,d,e=>foe(e)&&X.d[e].prot<=0&&X.d[e].gh<=0);if(n[0]>=0)g=at2(n[0]);}}
    if(!g)g=boxGoal(ctx,d)||{x:SPAWN[0].x,z:SPAWN[0].z,y:Y0};
    b.g=g;b.path=path(nodeAt(me.x,me.z,me.y-Y0),nodeAt(g.x,g.z,g.y-Y0));}
  function bot(ctx,d,dt){const s=ctx.s,X=ctx.X,b=X.b[d],x=X.d[d],k=b.k,L=CFG.BOT[s.set.lv];
    if(x.jail){drive(k,{gas:.5,st:Math.sin(ctx.t*1.3+d)*.9,dr:false},dt,.3,true);return;}
    if(s.hd>0&&isCop(s,d)){k.v=0;return;}
    if(b.rest>0){b.rest-=dt;drive(k,{gas:0,st:0,dr:false},dt,1);return;}   /* Gendarm nach einem Fang: kurz verschnaufen */
    b.th-=dt;if(b.th<=0){b.th=L.think*rnd(.8,1.3);think(ctx,d);}
    const me=s.k[d];let tx,tz,h=k.y-Y0,g=b.g;
    if(b.tg>=0&&s.k[b.tg]){const o=s.k[b.tg];g={x:o.x,z:o.z,y:o.y};}
    if(g&&hyp(g.x-k.x,g.z-k.z)<16&&Math.abs(g.y-k.y)<1&&clear(k.x,k.z,g.x,g.z,h)){tx=g.x;tz=g.z;}
    else{while(b.path.length){const p=nPos(b.path[0]);if(hyp(p.x-k.x,p.z-k.z)<2.3)b.path.shift();else break;}
      if(b.path.length){let q=nPos(b.path[0]);if(b.path.length>1){const q2=nPos(b.path[1]);if(clear(k.x,k.z,q2.x,q2.z,h))q=q2;}tx=q.x;tz=q.z;}
      else if(g){tx=g.x;tz=g.z;b.th=Math.min(b.th,.15);}else{tx=k.x+1;tz=k.z;}}
    let a=Math.atan2(tx-k.x,-(tz-k.z))-k.yaw;a=Math.atan2(Math.sin(a),Math.cos(a));let gas=1,st=clamp(a*2.2,-1,1);const dd=hyp(tx-k.x,tz-k.z);
    if(Math.abs(a)>1.1&&k.v>6)gas=-1;else if(Math.abs(a)>1.5&&dd<5)gas=k.v>3.5?-1:.6;
    /* festgefahren: kurz zurück */
    b.stuck+=dt;if(b.stuck>.9){b.stuck=0;if(hyp(k.x-b.lx,k.z-b.lz)<1&&k.sp<=0){b.rev=.75;b.rs=Math.random()<.5?-1:1;}b.lx=k.x;b.lz=k.z;}
    if(b.rev>0){b.rev-=dt;gas=-1;st=b.rs;if(b.rev<=0)b.th=0;}
    const mul=L.v*(isCop(s,d)?CFG.COPV*CFG.COPBOT[s.set.tm-2]:1)*(s.g&&s.g.c===d?CFG.CARV:1);
    drive(k,{gas,st,dr:false},dt,mul);
    for(let e=0;e<s.n;e++)if(e!==d&&!X.d[e].jail)push(k,s.k[e]);
    /* Sachen benutzen */
    if(x.it.length&&k.sp<=0){b.us-=dt;if(b.us<=0){const id=x.it[0][0];let go=false,back=false;
        const n=nearest(s,d,e=>team(s,e)!==team(s,d)&&!protectedD(ctx,e)),o=n[0]>=0?s.k[n[0]]:null;
        if(id==='s'||id==='l')go=n[1]<14;else if(id==='t')go=o&&n[1]<13&&n[1]>3&&aimed(k,o)<.35;
        else if(id==='g')go=o&&(n[1]<14||Math.random()<.02);else if(id==='r')go=o&&n[1]<32;
        else if(o){const q=aimed(k,o);const r=id==='b'?13:17;if(Math.abs(o.y-k.y)<1.5&&n[1]<r){if(q<L.aim+.1)go=true;else if(q>Math.PI-L.aim&&n[1]<9){go=true;back=true;}}}
        if(go){useItem(ctx,d,back);b.us=L.use*rnd(.7,1.4);}else b.us=.12;}}}
  const aimed=(k,o)=>{let a=Math.atan2(o.x-k.x,-(o.z-k.z))-k.yaw;return Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));};

  function hostTick(ctx,dt){const s=ctx.s,X=ctx.X,md=s.set.md;
    if(s.st==='pz'){s.pz-=dt;if(s.pz<=0){if(s.fin){ctx.done=true;return;}startRound(ctx,s.rd+1);}return;}
    s.rl=Math.max(0,s.rl-dt);if(s.hd>0){s.hd=Math.max(0,s.hd-dt);if(s.hd===0)ctx.fx({k:'cops'});}
    if(s.sw>0)s.sw=Math.max(0,s.sw-dt);if(X.gcd>0)X.gcd-=dt;
    /* Lage aller Fahrer */
    ctx.pl.forEach((p,i)=>{if(p.bot||i===ctx.me)return;X.lt[i]=(X.lt[i]||0)+dt;const lost=X.lt[i]>5;if(lost!==!!X.lost[i]){X.lost[i]=lost;const d=s.hu[i];if(lost){const q=s.k[d];Object.assign(X.b[d].k,newK(q,s.vh[d]));}}});
    for(let d=0;d<s.n;d++){const x=X.d[d],q=s.k[d];for(const f of['prot','sh','gh','bo','sp'])if(x[f]>0)x[f]=Math.max(0,x[f]-dt);
      if(isBotD(ctx,d)){try{bot(ctx,d,dt);}catch(e){err(e);}const k=X.b[d].k;q.x=k.x;q.z=k.z;q.y=k.y;q.yaw=k.yaw;x.bo=Math.max(0,k.bo);}
      else{const i=human(ctx,d);if(i===ctx.me){const k=L.k;if(k&&L.rk===s.rk){q.x=k.x;q.z=k.z;q.y=k.y;q.yaw=k.yaw;x.dr=k.dr;X.b[d].k.v=k.v;if(k.bo>0)x.bo=k.bo;}}
        else if(x.tg){const f=Math.min(1,dt*14);q.x+=(x.tg[0]-q.x)*f;q.z+=(x.tg[1]-q.z)*f;q.y+=(x.tg[2]-q.y)*f;q.yaw+=(x.tg[3]-q.yaw)*f;X.b[d].k.v=x.tg[4];x.dr=x.tg[5]&F_DRIFT;}}
      q.f=(x.sp>0?F_SPIN:0)|(x.bo>0?F_BOOST:0)|(x.sh>0?F_SHIELD:0)|(x.gh>0?F_GHOST:0)|(x.jail?F_JAIL:0)|(x.prot>0?F_PROT:0)|(x.dr?F_DRIFT:0);}
    /* Zombie-Kisten */
    let bx=s.bx.split('');BOX.forEach((b,i)=>{if(bx[i]!=='1'){X.bt[i]-=dt;if(X.bt[i]<=0)bx[i]='1';return;}
      for(let d=0;d<s.n;d++){const q=s.k[d];if(X.d[d].jail||hyp(q.x-b.x,q.z-b.z)>1.8||Math.abs(q.y-Y0-b.h)>1.2)continue;if(X.d[d].it.length>=CFG.SLOTS)continue;giveItem(ctx,d);bx[i]='0';X.bt[i]=CFG.BOX_RE;break;}});s.bx=bx.join('');
    shots(ctx,dt);
    /* Rammen mit Turbo-Pfeffer */
    for(let d=0;d<s.n;d++){const x=X.d[d];if(!x.ram)continue;x.ram-=dt;if(x.ram<=0){x.ram=0;continue;}for(let e=0;e<s.n;e++)if(team(s,e)!==team(s,d)&&dist(s.k[d],s.k[e])<2.1)hit(ctx,e,d,'t');}
    if(md==='raub')raubTick(ctx);else if(md==='dieb'){diebTick(ctx,dt);if(s.st!=='go')return;}
    ctx.pl.forEach((p,i)=>{s.it[i]=X.d[s.hu[i]].it.map(q=>q[0]+q[1]).join(',');});
    scoreRound(ctx);
    if(s.rl<=0||(md==='raub'&&s.ts.every((v,t)=>t===s.cop||v===0)))endRound(ctx);}
  function raubTick(ctx){const s=ctx.s,X=ctx.X;
    if(s.hd<=0)for(let c=0;c<s.n;c++){if(!isCop(s,c)||X.d[c].sp>0)continue;for(let e=0;e<s.n;e++){if(isCop(s,e)||protectedD(ctx,e))continue;if(dist(s.k[c],s.k[e])<1.9){if(X.d[e].sh>0){X.d[e].sh=0;X.d[e].prot=1.5;ctx.fx({k:'sh',d:e});continue;}
          X.d[e].jail=1;X.d[e].it=[];X.d[e].sp=0;addPt(ctx,c,1);X.d[c].sp=1;X.b[c].rest=CFG.COPREST[s.set.tm-2];ctx.fx({k:'jail',d:e,by:c});tp(ctx,e,cagePos(e),1);}}}
    if(s.sw<=0&&X.d.some(x=>x.jail))for(let e=0;e<s.n;e++){if(isCop(s,e)||X.d[e].jail||X.d[e].sp>0)continue;const q=s.k[e];if(hyp(q.x-CAGE.x,q.z-CAGE.z)<1.7&&q.y<Y0+1){let n=0;X.d.forEach((x,d)=>{if(x.jail){x.jail=0;x.prot=3.5;n++;}});s.sw=CFG.SW_CD;addPt(ctx,e,n);ctx.fx({k:'free',d:e,c:n});break;}}}
  function diebTick(ctx,dt){const s=ctx.s,X=ctx.X,g=s.g;
    if(g.c>=0){const k=s.k[g.c],t=team(s,g.c);g.x=k.x;g.z=k.z;g.y=k.y;s.cd[t]=Math.max(0,s.cd[t]-dt);X.gs=(X.gs||0)+dt;if(X.gs>=1){X.gs-=1;addPt(ctx,g.c,1);}
      if(s.cd[t]<=0){endRound(ctx);return;}
      if(X.gcd<=0&&X.d[g.c].gh<=0){for(let e=0;e<s.n;e++)if(team(s,e)!==t&&X.d[e].sp<=0&&dist(k,s.k[e])<1.9){if(X.d[g.c].sh>0){X.d[g.c].sh=0;X.gcd=1;ctx.fx({k:'sh',d:g.c});}else takeGold(ctx,e);break;}}}
    else for(let e=0;e<s.n;e++)if(X.d[e].sp<=0&&(X.gcd<=0||e!==X.gl)&&dist(g,s.k[e])<2){takeGold(ctx,e);break;}}

  /* ================= Eigenes Fahrzeug, Kamera ================= */
  const L={k:null,rk:-1,sent:0,drift:false,useT:0,cy:0,msg:'',msgT:0,cam:null,mt:0,prot:0};
  const myD=ctx=>ctx.me>=0&&ctx.s.hu?ctx.s.hu[ctx.me]:-1;
  function say(t,s){L.msg=t;L.msgT=s||2.6;}
  function input(){const K=G.keys||{},J=G.touch?MVZ.joy:null;let gas=0,st=0;if(K.KeyW||K.ArrowUp)gas+=1;if(K.KeyS||K.ArrowDown)gas-=1;if(K.KeyA||K.ArrowLeft)st-=1;if(K.KeyD||K.ArrowRight)st+=1;
    let dr=!!(K.Space||K.ShiftLeft||K.ShiftRight||L.drift);if(J&&G.touch){if(!gas)gas=J.y>.62?-1:1;if(Math.abs(J.x)>.12)st=clamp(J.x*1.25,-1,1);}
    return{gas,st,dr,back:gas<0};}
  function localTick(ctx,dt){const s=ctx.s,d=myD(ctx);if(d<0||!s.k||!s.k[d])return;
    setOn(true,s.mp);
    if(L.rk!==s.rk){L.rk=s.rk;const p=spawnPos(team(s,d),d%CFG.TEAM);L.k=newK(p,s.vh[d]);L.cy=p.yaw;L.cam=null;L.prot=2;L.jail=0;}
    const k=L.k,inp=input(),fl=s.k[d].f,play=PT.phase==='play'&&s.st==='go',wait=s.hd>0&&isCop(s,d);
    L.back=inp.back;if(L.msgT>0)L.msgT-=dt;
    if(ctx.isBot(ctx.me)){const q=s.k[d];k.x=q.x;k.z=q.z;k.y=q.y;k.yaw=q.yaw;}
    else if(play&&!wait){k.bump=0;k.mini=0;const o={x:k.x,z:k.z,y:k.y};drive(k,inp,dt,(isCop(s,d)?CFG.COPV:1)*(s.g&&s.g.c===d?CFG.CARV:1),L.jail);
      if(!L.jail&&Math.hypot(o.x-k.x,o.z-k.z)<9)for(let e=0;e<s.n;e++)if(e!==d&&!(s.k[e].f&F_JAIL))push(k,s.k[e]);
      if(k.bump)G.noise(.08,.05,300);if(k.mini)G.beep(300,.18,'sawtooth',.03,420);
      if(!ctx.host){L.sent-=dt;if(L.sent<=0){L.sent=.09;ctx.act('m',[+k.x.toFixed(2),+k.z.toFixed(2),+k.y.toFixed(2),+k.yaw.toFixed(3),+k.v.toFixed(1),(k.dr?F_DRIFT:0)|(k.bo>0?F_BOOST:0),L.rk]);}}}
    else{k.v*=.9;if(!ctx.host){L.sent-=dt;if(L.sent<=0){L.sent=.5;ctx.act('m',[+k.x.toFixed(2),+k.z.toFixed(2),+k.y.toFixed(2),+k.yaw.toFixed(3),0,0,L.rk]);}}}
    void fl;}
  /* Die Spielfigur selbst fährt nicht: P folgt dem Fahrzeug, wird unsichtbar tief gezeichnet, kann nicht laufen */
  function pinP(){const k=L.k;if(!k)return;P.x=k.x;P.z=k.z;P.y=k.y;P.vy=0;P.kx=P.kz=0;P.yaw=k.yaw;P.pitch=0;P.root=Math.max(P.root||0,.3);P.eyeUp=-300;P.sit=null;}
  function camOv(){const k=L.k;if(!k)return null;const now=performance.now()/1000,dt=Math.min(.1,now-(L.ct||now));L.ct=now;
    let a=k.yaw+(k.dr?-k.dr*.12:0)-L.cy;L.cy+=a*Math.min(1,dt*(6+(k.dr?-1:0)));
    const h=k.y-Y0,near=at(cOf(k.x),rOf(k.z)),want=6.4+(k.bo>0?1:0),fx=Math.sin(L.cy),fz=-Math.cos(L.cy);
    let low=h<HI*.6&&!L.jail&&'BC'.includes(near);if(!low&&!L.jail&&h<HI*.6)for(let q=1;q<=want&&!low;q+=.7)low='BC'.includes(at(cOf(k.x-fx*q),rOf(k.z-fz*q)));   /* auch kurz nach der Bruecke tief bleiben, sonst klebt die Kamera am Fahrzeug */
    const up=low?2:3.3;let D0=1;
    for(let q=1;q<=want;q+=.35){const x=k.x-fx*q,z=k.z-fz*q,c=at(cOf(x),rOf(z)),g=c==='#'||c==='P'?(edge(cOf(x),rOf(z))?5:2.4):floorAt(x,z,h+STEP);const y=h+.9+(up-.9)*q/want;if(g>y-.2&&g<50)break;if(!low&&h<HI*.6&&'BC'.includes(c)&&y>HI-.8)break;D0=q;}
    const c=L.cam||(L.cam={d:D0,u:up,y:k.y});c.d+=(D0-c.d)*Math.min(1,dt*(D0<c.d?16:4));c.u+=(up*(.45+.55*c.d/want)-c.u)*Math.min(1,dt*7);c.y+=(k.y-c.y)*Math.min(1,dt*9);
    return L.eye={x:k.x-fx*c.d,y:c.y+Math.max(1.5,c.u),z:k.z-fz*c.d,yaw:L.cy,pitch:-.24};}
  /* Beim Ergebnis: langsamer Rundflug über die Karte */
  function camEnd(){const a=performance.now()/9000;return L.eye={x:CAGE.x+Math.sin(a)*34,y:Y0+22,z:CAGE.z-Math.cos(a)*30,yaw:a+Math.PI,pitch:-.55};}
  const edge=(c,r)=>c<=0||r<=0||c>=NC-1||r>=NR-1;

  /* ================= Zeichnen ================= */
  const C={dark:[.1,.1,.12],tire:[.13,.13,.15],white:[.95,.95,.92],bone:[.92,.89,.78],gold:[1,.8,.18],skin:[.46,.72,.38],glib:[.42,.85,.28],pump:[1,.52,.1],crow:[.2,.2,.26],iron:[.35,.36,.42],red:[.9,.15,.12],blue:[.2,.4,1]};
  function drawStatic(m,w){const T=MAP;
    m.box(null,AREA.x0-6,Y0-3,AREA.z0-6,AREA.x1+6,Y0-1,AREA.z1+6,[T.wall[0]*.5,T.wall[1]*.5,T.wall[2]*.5]);
    for(let r=0;r<NR;r++)for(let c=0;c<NC;c++){const ch=T.map[r][c],x0=X0+c*CS,z0=Z0+r*CS,x1=x0+CS,z1=z0+CS,k=(r+c)&1,fl=T.fl[k],dk=[T.deck[0]*(k?1:.94),T.deck[1]*(k?1:.94),T.deck[2]*(k?1:.94)];
      m.box(null,x0,Y0-1,z0,x1,Y0,z1,ch==='~'?(k?[.35,.66,.25]:[.31,.6,.22]):fl);
      if(ch==='~'){m.box(null,x0+.7,Y0,z0+.6,x0+1.5,Y0+.07,z0+1.4,[.6,.95,.45]);m.box(null,x0+2.3,Y0,z0+2.2,x0+2.8,Y0+.09,z0+2.8,[.6,.95,.45]);}
      if(ch==='#'){const e=edge(c,r),h=e?5:2.4;m.box(null,x0,Y0,z0,x1,Y0+h,z1,k?T.wall:[T.wall[0]*.9,T.wall[1]*.9,T.wall[2]*.9]);m.box(null,x0-.05,Y0+h,z0-.05,x1+.05,Y0+h+.25,z1+.05,[T.wall[0]*.7,T.wall[1]*.7,T.wall[2]*.7]);
        if(e){const t=[C.white,C.red][k];m.box(null,x0-.06,Y0,z0-.06,x1+.06,Y0+.7,z1+.06,t);}}
      else if(ch==='P'){const x=cxc(c),z=czc(r);if(T.id==='friedhof'){m.box(null,x-1.25,Y0,z-1.25,x+1.25,Y0+1.9,z+1.25,C.pump);m.box(null,x-1.4,Y0+.3,z-.9,x+1.4,Y0+1.6,z+.9,[.95,.46,.08]);m.box(null,x-.9,Y0+.3,z-1.4,x+.9,Y0+1.6,z+1.4,[.95,.46,.08]);m.box(null,x-.2,Y0+1.9,z-.2,x+.2,Y0+2.5,z+.2,[.3,.5,.2]);
          for(const s of[-1.42,1.38]){m.box(null,x-.6,Y0+1,z+s,x-.2,Y0+1.35,z+s+.04,C.dark);m.box(null,x+.2,Y0+1,z+s,x+.6,Y0+1.35,z+s+.04,C.dark);m.box(null,x-.5,Y0+.5,z+s,x+.5,Y0+.75,z+s+.04,C.dark);}}
        else{m.box(null,x-1.2,Y0,z-1.2,x+1.2,Y0+2.2,z+1.2,[.7,.88,1]);m.box(null,x-.8,Y0+2.2,z-.8,x+.8,Y0+3.2,z+.8,[.82,.94,1]);m.box(null,x-.4,Y0+3.2,z-.4,x+.4,Y0+4,z+.4,[.92,.98,1]);}}
      else if(ch==='H'||ch==='X'){m.box(null,x0,Y0,z0,x1,Y0+HI-.3,z1,[T.wall[0]*.85,T.wall[1]*.85,T.wall[2]*.85]);m.box(null,x0,Y0+HI-.3,z0,x1,Y0+HI,z1,dk);}
      else if(ch==='B'){m.box(null,x0,Y0+HI-.3,z0,x1,Y0+HI,z1,dk);for(const p of[[x0,z0],[x1-.3,z0],[x0,z1-.3],[x1-.3,z1-.3]])m.box(null,p[0],Y0,p[1],p[0]+.3,Y0+HI-.3,p[1]+.3,[T.wall[0]*.8,T.wall[1]*.8,T.wall[2]*.8]);}
      else if(ch==='C'){m.box(null,x0,Y0+HI-.2,z0,x1,Y0+HI-.02,z1,C.iron,1);}
      else if(RAMP.includes(ch)){const N=10,l=ch.toLowerCase(),b=ch===l?0:HI/2;for(let i=0;i<N;i++){const h=b+(i+.5)/N*HI/2,a=i/N*CS,e=(i+1)/N*CS,col=(i%5===4)?C.white:[T.ramp[0]*(i%2?1:.95),T.ramp[1]*(i%2?1:.95),T.ramp[2]*(i%2?1:.95)];
          if(l==='e')m.box(null,x0+a,Y0,z0,x0+e,Y0+h,z1,col);else if(l==='w')m.box(null,x1-e,Y0,z0,x1-a,Y0+h,z1,col);else if(l==='s')m.box(null,x0,Y0,z0+a,x1,Y0+h,z0+e,col);else m.box(null,x0,Y0,z1-e,x1,Y0+h,z1-a,col);}}
      else if(ch==='p'){m.box(null,x0+.5,Y0,z0+.5,x1-.5,Y0+.05,z1-.5,[1,.75,.1]);for(let i=0;i<3;i++)m.box(null,x0+1,Y0+.05,z0+.8+i*.95,x1-1,Y0+.08,z0+1.15+i*.95,C.red);}
      /* Kanten der oberen Etage: Streifen, damit man den Rand sieht */
      if('HXB'.includes(ch))for(const d of[[1,0],[-1,0],[0,1],[0,-1]]){const n=at(c+d[0],r+d[1]);if('HXB'.includes(n)||RAMP.includes(n)&&n===n.toUpperCase()||n==='#')continue;
        const a=d[0]>0?x1-.18:x0,b=d[0]<0?x0+.18:x1,e=d[1]>0?z1-.18:z0,f=d[1]<0?z0+.18:z1;m.box(null,a,Y0+HI,e,b,Y0+HI+.14,f,C.gold);}}
    /* Käfig oben, Schalter-Podest unten */
    const cx=CAGE.x,cz=CAGE.z;for(const dx of[-4,4])for(const dz of[-4,4])m.box(null,cx+dx-.2,Y0,cz+dz-.2,cx+dx+.2,Y0+HI+2.6,cz+dz+.2,C.iron);
    for(let i=-4;i<=4;i+=.8)for(const s of[-4,4]){m.box(null,cx+i-.05,Y0+HI,cz+s-.05,cx+i+.05,Y0+HI+2.5,cz+s+.05,C.iron);m.box(null,cx+s-.05,Y0+HI,cz+i-.05,cx+s+.05,Y0+HI+2.5,cz+i+.05,C.iron);}
    m.box(null,cx-4.1,Y0+HI+2.45,cz-4.1,cx+4.1,Y0+HI+2.6,cz-3.9,C.gold);m.box(null,cx-4.1,Y0+HI+2.45,cz+3.9,cx+4.1,Y0+HI+2.6,cz+4.1,C.gold);m.box(null,cx-4.1,Y0+HI+2.45,cz-4.1,cx-3.9,Y0+HI+2.6,cz+4.1,C.gold);m.box(null,cx+3.9,Y0+HI+2.45,cz-4.1,cx+4.1,Y0+HI+2.6,cz+4.1,C.gold);
    void w;}
  HOOK.stat.push((m,w,world)=>{if(world!==PT.idx||!ON||!MAP)return;try{drawStatic(m,w);}catch(e){err(e);}});
  const wrap=(b,f)=>M.mul(b,f);
  function drawKart(m,mt,ctx,d,q,own){const s=ctx.s,t=TR[team(s,d)],vh=s.vh[d],f=q.f,cop=isCop(s,d);
    const cam=L.eye,far=cam?hyp(q.x-cam.x,q.z-cam.z):0;
    if((f&F_PROT)&&!(f&(F_GHOST|F_JAIL))&&Math.floor(G.time*10)%2&&!(f&F_SPIN))return;
    const h=q.y-Y0,fx=Math.sin(q.yaw),fz=-Math.cos(q.yaw);let tilt=0;if(far<40){const a=floorAt(q.x+fx*.8,q.z+fz*.8,h+STEP,f&F_JAIL),b=floorAt(q.x-fx*.8,q.z-fz*.8,h+STEP,f&F_JAIL);if(a<50&&b<50&&Math.abs(a-b)<1.3&&Math.abs(h-(a+b)/2)<.4)tilt=Math.atan2(a-b,1.6);}
    const w=L.vis[d]||(L.vis[d]={y:q.yaw,st:0,wh:0,x:q.x,z:q.z});const mv=hyp(q.x-w.x,q.z-w.z);w.wh+=Math.min(1,mv)*3;const dy=q.yaw-w.y;w.st+=(clamp(dy*14,-1,1)-w.st)*.2;w.y=q.yaw;w.x=q.x;w.z=q.z;
    let yaw=q.yaw+(f&F_SPIN?G.time*13:0)+(f&F_DRIFT?clamp(w.st*2,-1,1)*.3:0);
    const near=!own&&cam&&far<3.4&&Math.abs(q.y+1-cam.y)<4,al=near?.22:f&F_GHOST?.35:1,   /* nah vor der Kamera durchsichtig, damit man etwas sieht */
      mm=al<1?mt:m;let b=M.mul(M.tr(q.x,q.y,q.z),M.mul(M.ry(Math.PI-yaw),M.rx(-tilt)));
    const box=(B,a,c,e,g,i,j,col)=>mm.box(B,a,c,e,g,i,j,col,al);
    if(vh==='m'){b=wrap(b,M.rz(w.st*.35));box(b,-.11,.02,.62,.11,.66,1.22,C.tire);box(b,-.11,.02,-1.1,.11,.66,-.5,C.tire);box(b,-.2,.42,-.75,.2,.8,.7,t);box(b,-.16,.8,-.7,.16,.92,0,C.dark);box(b,-.42,1.02,.6,.42,1.1,.7,C.iron);box(b,-.14,.75,.7,.14,1.05,.88,C.white);box(b,-.3,.3,-1.05,-.2,.45,-.2,C.iron);}
    else{box(b,-.6,.2,-1.05,.6,.48,1.1,t);box(b,-.42,.3,1.1,.42,.5,1.4,C.bone);box(b,-.62,.48,-1.05,-.45,.7,.2,t);box(b,.45,.48,-1.05,.62,.7,.2,t);box(b,-.5,.48,-1.05,.5,1.05,-.85,C.dark);
      box(b,-.12,.85,.45,.12,.95,.55,C.dark);box(b,-.04,.5,.55,.04,.9,.65,C.iron);for(const sx of[-1,1])for(const z of[-.72,.75])box(b,sx*.6-(sx<0?.24:0),0,z-.27,sx*.6+(sx>0?.24:0),.54,z+.27,C.tire);
      if(far<26)for(const sx of[-.35,.35])box(b,sx-.08,.35,-1.25,sx+.08,.5,-1.05,C.iron);}
    if(f&F_BOOST){const l=.5+Math.random()*.5;mt.box(b,-.3,.25,-1.2-l,.3,.55,-1.1,[1,.6,.1],.85);mt.box(b,-.15,.3,-1.3-l*1.5,.15,.5,-1.1,[1,.9,.4],.85);}
    else if((f&F_DRIFT)&&far<30)for(const sx of[-.55,.55])mt.box(b,sx-.12,.05,-1.3,sx+.12,.25,-1,own&&L.k&&L.k.dc>.8?[1,.5,.1]:[.6,.8,1],.8);
    /* Fahrer */
    const i=human(ctx,d),sy=vh==='m'?.22:-.2;
    if(i>=0&&!ctx.pl[i].bot){let look=null,arm=[0,0,0,0];if(i===ctx.me){try{look=G.myLook();}catch(e){}arm=G.S.armor;}else{const r=G.NET&&G.NET.remotes.find(r=>r.id===ctx.pl[i].id);if(r){look=r.look;arm=r.armor||arm;}}
      try{const p={ra:-1.15,la:-1.15};G.drawHero(m,{x:q.x+Math.sin(yaw)*-.35,y:q.y+sy,z:q.z-Math.cos(yaw)*-.35,yaw,walk:0,swing:0,item:null,sword:-1,bow:-1,armor:arm,look:look||G.skinLook(0),pose:p,sit:true,xmas:false});}catch(e){}}
    else{const y=.52+sy+.05;box(b,-.27,y,-.55,.27,y+.7,-.2,t);box(b,-.24,y+.7,-.6,.24,y+1.17,-.12,C.skin);if(far<30){box(b,-.17,y+.92,-.12,-.05,y+1.04,-.1,C.dark);box(b,.05,y+.92,-.12,.17,y+1.04,-.1,C.dark);box(b,-.12,y+.77,-.12,.12,y+.83,-.1,C.dark);
        box(b,-.38,y+.42,-.4,-.26,y+.56,.35,C.skin);box(b,.26,y+.42,-.4,.38,y+.56,.35,C.skin);}
      if(cop){box(b,-.28,y+1.12,-.64,.28,y+1.28,-.04,[.12,.18,.45]);box(b,-.28,y+1.1,-.04,.28,y+1.16,.12,C.dark);}else if(s.set.md==='raub')box(b,-.25,y+.9,-.125,.25,y+1.06,-.095,C.dark);else box(b,-.26,y+1.1,-.62,.26,y+1.3,-.1,t);}
    if(cop){const bl=Math.floor(G.time*5+d)%2;box(b,-.3,vh==='m'?.95:1.05,-1,-.02,vh==='m'?1.12:1.22,-.82,bl?C.red:[.4,.1,.1]);box(b,.02,vh==='m'?.95:1.05,-1,.3,vh==='m'?1.12:1.22,-.82,bl?[.1,.15,.4]:C.blue);}
    /* Ballons */
    if(q.b>0&&!near)for(let n=0;n<q.b;n++){const a=(n-(q.b-1)/2)*.5,by=2.35+Math.sin(G.time*3+n+d)*.07+(n%2)*.18;box(b,a-.2,by,-1.1,a+.2,by+.5,-.7,t);if(far<30){box(b,a-.12,by+.5,-1.02,a+.12,by+.58,-.78,t);box(b,a*.6-.01,.9,-.91,a*.6+.01,by,-.89,C.white);}}
    if(f&F_SHIELD){const a=G.time*4;for(let n=0;n<4;n++){const r=a+n*1.571;mm.box(M.mul(M.tr(q.x+Math.sin(r)*1.5,q.y+.8,q.z+Math.cos(r)*1.5),M.ry(r)),-.1,-.35,-.1,.1,.35,.1,C.bone);}}
    if(own&&!(f&F_GHOST))mt.box(null,q.x-.9,q.y+.04,q.z-.9,q.x+.9,q.y+.06,q.z+.9,[1,1,1],.22);}
  function render(ctx,m,mt){const s=ctx.s;if(!s.k||!ON)return;const me=myD(ctx),t=G.time;L.vis=L.vis||[];
    if(PT.phase==='res'&&G.CAMK&&!G.CAMK.ov)G.CAMK.ov=camEnd;
    for(let d=0;d<s.n;d++){let q=s.k[d];if(!q)continue;if(d===me&&L.k&&L.rk===s.rk&&!ctx.isBot(ctx.me))q={x:L.k.x,z:L.k.z,y:L.k.y,yaw:L.k.yaw,f:(q.f&~(F_BOOST|F_DRIFT|F_SPIN))|(L.k.bo>0?F_BOOST:0)|(L.k.dr?F_DRIFT:0)|(L.k.sp>0?F_SPIN:0),b:q.b};drawKart(m,mt,ctx,d,q,d===me);}
    BOX.forEach((b,i)=>{if(!s.bx||s.bx[i]!=='1')return;const B=M.mul(M.tr(b.x,Y0+b.h+1+Math.sin(t*2+i)*.12,b.z),M.ry(t*1.3+i));m.box(B,-.5,-.5,-.5,.5,.5,.5,[.45,.75,.35]);m.box(B,-.54,-.1,-.54,.54,.1,.54,[.5,.33,.16]);for(const z of[-.52,.5]){m.box(B,-.3,.12,z,-.08,.34,z+.02,C.dark);m.box(B,.08,.12,z,.3,.34,z+.02,C.dark);m.box(B,-.22,-.34,z,.22,-.18,z+.02,C.dark);}});
    for(const p of s.pj||[]){if(!p)continue;const B=M.mul(M.tr(p.x,p.y+.5,p.z),M.ry(Math.PI-p.yaw));
      if(p.t==='m')m.box(M.mul(B,M.rx(t*12)),-.32,-.32,-.32,.32,.32,.32,[.5,.33,.18]);
      else if(p.t==='b'){m.box(B,-.45,-.4,-.45,.45,.4,.45,Math.floor(t*10)%2?C.pump:[1,.75,.3]);m.box(B,-.1,.4,-.1,.1,.65,.1,[.3,.5,.2]);mt.box(B,-.12,.65,-.12,.12,.85,.12,[1,.9,.3],.9);}
      else{const w=Math.sin(t*18)*.5;m.box(B,-.16,-.12,-.4,.16,.16,.35,C.crow);m.box(B,-.1,0,.35,.1,.12,.6,C.gold);m.box(M.mul(B,M.rz(w)),.1,0,-.2,.85,.06,.2,C.crow);m.box(M.mul(B,M.rz(-w)),-.85,0,-.2,-.1,.06,.2,C.crow);}}
    for(const p of s.tr||[]){if(!p)continue;m.box(null,p[0]-1,p[2]+.01,p[1]-.7,p[0]+1,p[2]+.06,p[1]+.7,C.glib);m.box(null,p[0]-.7,p[2]+.01,p[1]-1,p[0]+.7,p[2]+.08,p[1]+1,C.glib);m.box(null,p[0]-.25,p[2]+.08,p[1]-.25,p[0]+.25,p[2]+.2,p[1]+.25,TR[p[3]]);}
    if(s.set&&s.set.md==='raub'){const on=s.sw<=0;m.box(null,CAGE.x-1.5,Y0,CAGE.z-1.5,CAGE.x+1.5,Y0+.1,CAGE.z+1.5,C.gold);m.box(null,CAGE.x-1.1,Y0+.1,CAGE.z-1.1,CAGE.x+1.1,Y0+(on?.3:.13),CAGE.z+1.1,on?[.2,.85,.3]:[.5,.5,.5]);if(on)mt.box(null,CAGE.x-.8,Y0+.3,CAGE.z-.8,CAGE.x+.8,Y0+HI-.3,CAGE.z+.8,[.3,1,.4],.16+.08*Math.sin(t*4));}
    if(s.g){const g=s.g,y=g.c>=0?g.y+2.5:g.y+1,B=M.mul(M.tr(g.x,y,g.z),M.mul(M.ry(t*2),M.rz(.5)));if(g.c>=0&&s.k[g.c]){B[12]=s.k[g.c].x;B[14]=s.k[g.c].z;}
      m.box(B,-.6,-.12,-.12,.6,.12,.12,C.gold);for(const x of[-.65,.65])for(const z of[-.15,.15])m.box(B,x-.18,-.18,z-.18,x+.18,.18,z+.18,C.gold);mt.box(null,g.x-.35,y+.6,g.z-.35,g.x+.35,Y0+30,g.z+.35,[1,.85,.2],.3);}}
  HOOK.render.unshift(()=>{hid.length=0;const c=PT.ctx;if(!c||c.id!=='kart'||!ON||!G.NET)return;for(const r of G.NET.remotes)if(c.pl.some(p=>p.id===r.id)){hid.push([r,r.y]);r.y-=400;}});
  HOOK.render.push(()=>{for(const h of hid)h[0].y=h[1];hid.length=0;});
  const hid=[];

  /* ================= Anzeige ================= */
  G.css(`
body.ka-on #ptOv .gm{pointer-events:none;left:0;right:0;top:0;bottom:0;width:auto;transform:none}
body.ka-on #top,body.ka-on #touch #tSchlag,body.ka-on #ptOv .bar,body.ka-on #ptOv .hint,body.ka-on #ptTags,body.ka-on #mpTags,body.ka-on #cross,body.ka-on #stam,body.ka-on #who,body.ka-on #hotbar,body.ka-on #tAtk,body.ka-on #tJump,body.ka-on #tDL,body.ka-on #tDR,body.ka-on #tEat,body.ka-on #tInv,body.ka-on #tCam,body.ka-on #prompt{display:none!important}
body.ka-set #ptOv .card{display:none!important}
#ptOv .kaS{position:absolute;inset:0;background:rgba(16,11,26,.72);pointer-events:auto;display:flex;align-items:center;justify-content:center;padding:6px}
#ptOv .kaW{width:min(980px,98vw);max-height:97vh;overflow:auto;background:#241b35;border:3px solid #0b0f0c;border-radius:16px;padding:10px 14px;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:6px 16px}
#ptOv .kaW h2{margin:0;font:400 24px var(--f-display,system-ui);color:#ffd24a}
#ptOv .kaH{grid-column:1/3;display:flex;align-items:center;gap:10px}#ptOv .kaH span{flex:1;font-size:13px;opacity:.85}
#ptOv .kaW button{min-height:38px;padding:3px 10px;font-size:14px;border-bottom-width:3px}
#ptOv .kaW button.on{background:#58b368;color:#0d240f}#ptOv .kaW button.go{background:#58b368;color:#0d240f;font-size:19px;min-height:48px;padding:4px 26px}#ptOv .kaW button.x{background:#7a2f2a}
#ptOv .kaR{display:grid;grid-template-columns:104px minmax(0,1fr);align-items:center;gap:6px;margin:5px 0}#ptOv .kaR>b{font-size:14px}#ptOv .kaR>div{display:flex;flex-wrap:wrap;gap:5px;align-items:center}#ptOv .kaR .v{min-width:52px;text-align:center;font-weight:800;font-size:17px}
#ptOv .kaR .ic{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;opacity:.5}#ptOv .kaR .ic.on{opacity:1}#ptOv .kaR .ic i{width:13px;height:13px;border-radius:4px;border:1.5px solid #0b0f0c}
#ptOv .kaD{font:500 13px var(--f-body,system-ui);opacity:.9;margin:2px 0 6px;min-height:32px}
#ptOv .kaTs{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px;align-content:start}
#ptOv .kaT{background:rgba(0,0,0,.3);border:2px solid var(--c);border-radius:10px;overflow:hidden;font-size:13px;pointer-events:auto;cursor:pointer}
#ptOv .kaT h3{margin:0;padding:4px 8px;background:var(--c);color:#111;font:800 15px var(--f-body,system-ui)}
#ptOv .kaT p{margin:0;padding:3px 8px;border-top:1px solid rgba(255,255,255,.14);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;gap:6px}#ptOv .kaT p b{margin-left:auto}#ptOv .kaT p span{overflow:hidden;text-overflow:ellipsis}#ptOv .kaT p.me{background:#ffd24a;color:#1b1300;font-weight:800}
#ptOv .kaTop{position:absolute;left:50%;top:6px;transform:translateX(-50%);display:flex;gap:8px;align-items:center;background:rgba(20,14,32,.86);border:2px solid #0b0f0c;border-radius:12px;padding:4px 10px;white-space:nowrap;font-size:14px}
#ptOv .kaTop .tm{font:800 21px var(--f-body,system-ui);min-width:52px;text-align:center}#ptOv .kaTop .sc{padding:2px 10px;border-radius:8px;background:var(--c);color:#111;font:800 17px var(--f-body,system-ui)}#ptOv .kaTop .sc.me{outline:3px solid #fff}#ptOv .kaTop small{opacity:.85}
#ptOv .kaTop button{pointer-events:auto;min-height:30px;padding:0 8px;font-size:12px;background:#7a2f2a;border-bottom-width:2px}
#ptOv .kaIt{position:absolute;right:18px;bottom:18px;display:flex;gap:8px;align-items:flex-end}
#ptOv .kaIt div{width:112px;min-height:66px;border-radius:12px;border:3px solid #0b0f0c;background:rgba(20,14,32,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:13px;text-align:center;gap:3px;padding:4px}#ptOv .kaIt div i{width:26px;height:26px;border-radius:8px;border:2px solid #0b0f0c}#ptOv .kaIt div.s2{width:80px;min-height:50px;opacity:.8;font-size:11px}#ptOv .kaIt div.s2 i{width:16px;height:16px}
#ptOv .kaMe{position:absolute;left:14px;bottom:18px;background:rgba(20,14,32,.85);border:2px solid #0b0f0c;border-radius:12px;padding:6px 12px;font-size:15px;max-width:44vw}
#ptOv .kaMsg{position:absolute;left:50%;top:21%;transform:translate(-50%,-50%);font:400 27px var(--f-display,system-ui);color:#ffd24a;text-shadow:0 3px 0 #0b0f0c,0 0 14px #000;text-align:center;max-width:82vw}
#ptOv .kaMap{position:absolute;right:12px;top:58px;width:150px;height:135px;border:2px solid #0b0f0c;border-radius:10px;opacity:.92}
#ptOv .kaB{display:none}
#ptOv .kaP{position:absolute;left:50%;top:52%;transform:translate(-50%,-50%);width:min(760px,96vw);background:rgba(36,27,53,.95);border:3px solid #0b0f0c;border-radius:16px;padding:10px 14px;text-align:center}#ptOv .kaP h2{margin:0 0 6px;font:400 26px var(--f-display,system-ui);color:#ffd24a}#ptOv .kaP .kaT{text-align:left}
#ptOv .card .kaTs{text-align:left;margin:6px 0}#ptOv .card:has(.kaTs){width:min(760px,96vw);max-height:96vh;overflow:auto}#ptOv .kaTs .kaT.w{box-shadow:0 0 0 3px #fff}
#ptOv [hidden]{display:none!important}
body.touch #ptOv .kaW{padding:4px 8px;gap:0 10px}body.touch #ptOv .kaW h2{font-size:18px}body.touch #ptOv .kaW button{min-height:36px;font-size:12px;padding:2px 7px}body.touch #ptOv .kaW button.go{min-height:40px;font-size:16px;padding:2px 18px}
body.touch #ptOv .kaR{margin:2px 0;gap:4px;grid-template-columns:78px minmax(0,1fr)}body.touch #ptOv .kaR>div{gap:3px}body.touch #ptOv .kaR>b{font-size:11.5px}body.touch #ptOv .kaR .ic{font-size:11px}body.touch #ptOv .kaR .v{min-width:38px;font-size:14px}body.touch #ptOv .kaD{font-size:11.5px;min-height:0;margin:1px 0 2px}body.touch #ptOv .kaH span{font-size:11px}
body.touch #ptOv .kaT{font-size:11.5px}body.touch #ptOv .kaT h3{font-size:12.5px;padding:2px 6px}body.touch #ptOv .kaT p{padding:1.5px 6px}
body.touch #ptOv .kaTop{top:4px;font-size:12px;gap:5px;padding:2px 6px}body.touch #ptOv .kaTop .tm{font-size:16px;min-width:40px}body.touch #ptOv .kaTop .sc{font-size:14px;padding:1px 7px}body.touch #ptOv .kaTop .mn{display:none}
body.touch #ptOv .kaIt{display:none}
body.touch #ptOv .kaMap{width:100px;height:90px;top:44px;right:8px}
body.touch #ptOv .kaMe{left:8px;bottom:auto;top:52px;font-size:12px;padding:3px 8px;max-width:30vw}
body.touch #ptOv .kaMsg{font-size:19px;top:26%;max-width:56vw}
body.touch #ptOv .kaB{display:block}body.touch #ptOv .kaB button{position:absolute;pointer-events:auto;border-radius:50%;padding:2px;line-height:1.1;touch-action:none;user-select:none;-webkit-user-select:none}
body.touch #ptOv .kaB .u{right:16px;bottom:18px;width:100px;height:100px;font-size:13px;background:#e06bd8;color:#1b0f22}body.touch #ptOv .kaB .u.no{background:#4a4458;color:#bbb}body.touch #ptOv .kaB .u small{display:block;font-size:10px;opacity:.8}body.touch #ptOv .kaB .dr{right:126px;bottom:14px;width:76px;height:76px;font-size:14px;background:#3f8fe0}
body.touch #ptOv .kaB .dr.on{background:#ffd24a;color:#1b1300}
body.touch #ptOv .kaP{padding:5px 10px}body.touch #ptOv .kaP h2{font-size:18px;margin:0 0 3px}
`);
  const set=(el,k,v)=>{const e=el.querySelector('[data-k="'+k+'"]');if(e&&e._v!==v){e._v=v;e.innerHTML=v;}return e;};
  function listHtml(ctx,pts,win){const s=ctx.s,me=myD(ctx);let h='<div class="kaTs">';
    for(let t=0;t<nTeams(s);t++){const ds=teamD(s,t);if(pts)ds.sort((a,b)=>pts[b]-pts[a]);
      h+='<div class="kaT'+(win&&win.includes(t)?' w':'')+'" style="--c:'+TC[t]+'" data-pa="team:'+t+'"><h3>Team '+TN[t]+(pts?' · '+s.w[t]+(s.w[t]===1?' Sieg':' Siege'):'')+'</h3>'+ds.map(d=>'<p class="'+(d===me?'me':'')+'">'+'<span>'+(d===me?'du':G.esc(s.nm[d]))+'</span>'+(pts?'<b>'+pts[d]+'</b>':(nTeams(s)>2?'':'<b style="opacity:.6;font-weight:500">'+VEH[s.vh[d]].name+'</b>'))+'</p>').join('')+'</div>';}
    return h+'</div>';}
  function setHtml(ctx){const s=ctx.s,S=s.set,ro=!ctx.host,btn=(k,v,t,on)=>'<button type="button" data-pa="set:'+k+':'+v+'" class="'+(on?'on':'')+'"'+(ro?' disabled':'')+'>'+t+'</button>';
    const num=(k,v)=>btn(k,'-','−',false)+'<span class="v">'+v+'</span>'+btn(k,'+','+',false);
    const mv=S.vs==='a'?'<span style="font-size:12.5px;opacity:.85">Du:</span>'+['k','m'].map(v=>'<button type="button" data-pa="veh:'+v+'" class="'+(s.vh[myD(ctx)]===v?'on':'')+'">'+VEH[v].name+'</button>').join(''):'';
    return'<div class="kaS"><div class="kaW"><div class="kaH"><h2>Knochen-Karts</h2><span>'+(ro?'Der Gastgeber stellt ein. Du kannst dein Team und dein Fahrzeug wählen.':'Tippe auf ein Team, um dort mitzufahren.')+'</span>'+(ro?'':'<button type="button" class="x" data-pt="quit">Zurück</button><button type="button" class="go" data-pt="go">Los!</button>')+'</div><div>'+
      '<div class="kaR"><b>Spielart</b><div>'+MIDS.map(m=>btn('md',m,MODES[m].name,S.md===m)).join('')+'</div></div><div class="kaD">'+MODES[S.md].txt+'</div>'+
      '<div class="kaR"><b>Karte</b><div>'+MAPIDS.map(m=>btn('map',m,MAPS[m].name,S.map===m)).join('')+btn('map','R','Zufall',S.map==='R')+'</div></div>'+
      '<div class="kaR"><b>Rundendauer</b><div>'+num('rt',mmss(S.rt))+'</div></div><div class="kaR"><b>Runden</b><div>'+num('rn',S.rn)+'</div></div>'+
      '<div class="kaR"><b>Teams</b><div>'+btn('tm','2','7 gegen 7',S.tm===2)+btn('tm','3','7 gegen 7 gegen 7',S.tm===3)+'</div></div>'+
      '<div class="kaR"><b>Fahrzeuge</b><div>'+['a','m','k'].map(v=>btn('vs',v,VSET[v],S.vs===v)).join('')+mv+'</div></div>'+
      '<div class="kaR"><b>Schwierigkeit</b><div>'+DIFF.map((t,i)=>btn('lv',i,t,S.lv===i)).join('')+'</div></div>'+
      '<div class="kaR"><b>Sachen</b><div>'+(S.md==='bombe'?'<span style="font-size:13px">Nur Kürbis-Bomben</span>':IIDS.map(i=>'<button type="button" class="ic'+(S.it.includes(i)?' on':'')+'" title="'+ITEMS[i].txt+'" data-pa="set:it:'+i+'"'+(ro?' disabled':'')+'><i style="background:'+ITEMS[i].col+'"></i>'+ITEMS[i].name+'</button>').join(''))+'</div></div></div>'+listHtml(ctx)+'</div></div>';}
  const HUD=()=>'<div class="kaTop"><small class="mn" data-k="mn"></small><small data-k="rd"></small><span class="tm" data-k="tm"></span><span data-k="sc" style="display:inline-flex;gap:5px"></span><button type="button" data-pt="quit" data-k="qt">'+(G.touch?'Stopp':'Abbrechen')+'</button></div><canvas class="kaMap" width="150" height="135"></canvas><div class="kaMe" data-k="me"></div><div class="kaMsg" data-k="msg"></div><div class="kaIt" data-k="it"></div><div class="kaP" data-k="pz" hidden></div>'+
    '<div class="kaB"><button type="button" class="dr" data-kd="1">Drift</button><button type="button" class="u no" data-pa="a" data-k="ub">Leer</button></div>';
  function drawMini(ctx,el){const cv=el.querySelector('.kaMap'),x=cv&&cv.getContext('2d');if(!x)return;const s=ctx.s,q=7.5;
    if(!mini){mini=document.createElement('canvas');mini.width=150;mini.height=135;const g=mini.getContext('2d');for(let r=0;r<NR;r++)for(let c=0;c<NC;c++){const ch=at(c,r);g.fillStyle=ch==='#'?'#120c1c':ch==='P'?'#4a4458':'HXB'.includes(ch)?'#b9a98a':RAMP.includes(ch)?'#93845f':ch==='~'?'#4b7a3a':ch==='C'?'#777':'#5d5670';g.fillRect(c*q,r*q,q+.5,q+.5);}}
    x.drawImage(mini,0,0);const f=q/CS;
    const dot=(p,col,r)=>{x.fillStyle=col;x.beginPath();x.arc((p.x-X0)*f,(p.z-Z0)*f,r,0,7);x.fill();};
    const me=myD(ctx);for(let d=0;d<s.n;d++)if(d!==me&&s.k[d]&&!(s.k[d].f&F_GHOST&&team(s,d)!==team(s,me)))dot(s.k[d],TC[team(s,d)],3);
    if(s.set.md==='raub')dot(CAGE,s.sw<=0?'#5cff7a':'#888',3.5);if(s.g)dot(s.g,'#fff',5),dot(s.g,'#ffb700',3.5);
    if(L.k){const k=L.k;x.save();x.translate((k.x-X0)*f,(k.z-Z0)*f);x.rotate(k.yaw);x.fillStyle='#fff';x.beginPath();x.moveTo(0,-7);x.lineTo(5,5);x.lineTo(-5,5);x.fill();x.fillStyle=TC[team(s,me)];x.beginPath();x.moveTo(0,-4);x.lineTo(3,3.5);x.lineTo(-3,3.5);x.fill();x.restore();}}
  function goalTxt(ctx){const s=ctx.s,d=myD(ctx),q=s.k[d],md=s.set.md;if(!q)return'';
    if(md==='raub'){if(isCop(s,d))return s.hd>0?'Du bist Gendarm. Los in '+Math.ceil(s.hd)+' s':'Du bist Gendarm: Berühre die Räuber!';if(q.f&F_JAIL)return'Gefangen! Ein Räuber muss über den Schalter fahren.';const j=s.k.filter(k=>k.f&F_JAIL).length;return'Du bist Räuber: '+(j?j+' gefangen. Fahr über den grünen Schalter!':'Lass dich nicht fangen!');}
    if(md==='dieb'){const c=s.g?s.g.c:-1;return c===d?'Du hast den Knochen! Noch '+s.ts[team(s,d)]+' s festhalten!':c<0?'Hol den goldenen Knochen!':team(s,c)===team(s,d)?'Dein Team hat den Knochen. Hilf mit!':'Team '+TN[team(s,c)]+' hat den Knochen. Klau ihn!';}
    return'Ballons: '+q.b+' · Deine Treffer: '+q.p;}
  function hud(ctx){const el=ctx.el,s=ctx.s;if(!el||!s.set||!s.k)return;const pre=PT.phase==='intro';
    if(document.body.classList.contains('ka-set')!==pre)document.body.classList.toggle('ka-set',pre);
    if(pre){const sc=el.querySelector('.kaW'),y=sc?sc.scrollTop:0,h=setHtml(ctx);if(h!==ctx._ui){ctx.ui(h);const n=el.querySelector('.kaW');if(n)n.scrollTop=y;}L.hf='';return;}
    if(L.hf!=='h'||!el.querySelector('.kaTop')){L.hf='h';ctx._ui='';ctx.ui(HUD());bindDrift(el);const q=el.querySelector('[data-k="qt"]');if(q)q.hidden=!ctx.host;}
    const d=myD(ctx),md=s.set.md;
    set(el,'mn',MODES[md].name);set(el,'rd','Runde '+(s.rd+1)+'/'+s.set.rn);set(el,'tm',mmss(s.rl));
    set(el,'sc',s.ts.map((v,t)=>'<span class="sc'+(team(s,d)===t?' me':'')+'" style="--c:'+TC[t]+'">'+(md==='dieb'?v+' s':md==='raub'?(t===s.cop?'G '+v:'R '+v):v)+'</span>').join(''));
    set(el,'me',goalTxt(ctx));set(el,'msg',L.msgT>0?L.msg:'');
    const it=(s.it&&s.it[ctx.me]||'').split(',').filter(Boolean),f=(q,k)=>{const I=q&&ITEMS[q[0]];return'<div class="s'+(k+1)+'">'+(I?'<i style="background:'+I.col+'"></i>'+I.name+(+q.slice(1)>1?' x'+q.slice(1):''):'<span style="opacity:.6">leer</span>')+'</div>';};
    set(el,'it',f(it[1],1)+f(it[0],0));
    const I=it[0]&&ITEMS[it[0][0]],ub=set(el,'ub',I?I.name.replace('-','-<br>')+(+it[0].slice(1)>1?' x'+it[0].slice(1):'')+(it[1]?'<small>+ '+ITEMS[it[1][0]].name+'</small>':''):'Leer');if(ub&&ub.classList.contains('no')===!!I)ub.classList.toggle('no',!I);
    const pz=el.querySelector('[data-k="pz"]'),on=s.st==='pz';if(pz){if(on){const w=(s.hist[s.hist.length-1]||'').split('').map(Number);const h='<h2>'+(w.length>1?'Runde '+(s.rd+1)+': Team '+w.map(t=>TN[t]).join(' und ')+' gewinnen':'Team '+TN[w[0]]+' gewinnt Runde '+(s.rd+1))+'!</h2>'+listHtml(ctx,s.tt,w)+(s.fin?'':'<p style="margin:6px 0 0">Nächste Runde in '+Math.ceil(s.pz)+' s'+(md==='raub'?'. Ein anderes Team ist dann Gendarm.':'')+'</p>');if(pz._v!==h){pz._v=h;pz.innerHTML=h;}}if(pz.hidden===on)pz.hidden=!on;}
    L.mt-=1;if(L.mt<=0){L.mt=4;drawMini(ctx,el);}}
  function bindDrift(el){const b=el.querySelector('[data-kd]');if(!b)return;const f=v=>e=>{e.preventDefault();e.stopPropagation();L.drift=v;b.classList.toggle('on',v);if(v)try{b.setPointerCapture(e.pointerId);}catch(_){}};b.addEventListener('pointerdown',f(true));for(const n of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,f(false));}

  /* ================= Das Party-Spiel ================= */
  const GAME={id:'kart',nr:47,name:'Knochen-Karts',col:'#ff7a2f',time:100000,min:1,max:4,land:true,noRing:true,noRandom:true,noEvening:true,anyPhase:true,actName:'Werfen',area:AREA,
    short:'7 gegen 7 mit Karts und Motorrädern. Ballons, Bomben, Räuber und Gendarm, Diebstahl.',
    goal:'Fahr mit deinem Team und gewinne die meisten Runden!',
    desc:'Vier Spielarten, drei Karten, sieben Sachen aus Zombie-Kisten. Spielart, Rundendauer, Runden, Teams, Fahrzeuge und Schwierigkeit stellst du vorher ein.',
    pc:'W A S D fahren, Leertaste halten = driften, Klick oder E = Sache benutzen, mit S nach hinten.',
    touch:'Fährt von selbst. Steuerkreuz lenkt, nach unten bremst. Knöpfe: Drift und Sache benutzen.',
    mkPl(l){return l.filter(p=>!p.bot);},
    sight(){return null;},where(){return{x:0,z:0,hide:true};},
    fmt(v){return v+' Punkte';},
    startPos(ctx,i){const d=ctx.s.hu?ctx.s.hu[i]:i,p=spawnPos(Math.floor(d/CFG.TEAM),d%CFG.TEAM);return p;},
    start(ctx){ctx.T=1e5;const s=ctx.s,X=ctx.X={wish:{},veh:{},lost:{},lt:[],b:[],d:[],pj:[],tr:[],names:NAMES.slice().sort(()=>Math.random()-.5)};
      s.set=cleanSet(D().set);if(ctx.me>=0){X.veh[ctx.me]=D().veh;const w=D().team|0;ctx.pl.forEach((p,i)=>{X.wish[i]=w;});}
      setMap(ctx);buildTeams(ctx);startRound(ctx,0);},
    enter(ctx){document.body.classList.add('ka-on');L.rk=-1;L.k=null;L.hf='';L.vis=[];L.drift=false;L.msgT=0;L.jail=0;
      const K=G.CAMK;if(K){K.free=!G.touch;try{if(document.pointerLockElement)document.exitPointerLock();}catch(e){}K.ov=camOv;}
      try{SH.cam.focus(true,{owner:['kart','party'],noCross:true,alive:()=>PT.ctx===ctx&&PT.phase!=='res'&&onIsle()});}catch(e){err(e);}
      try{const S=PT.session;if(ctx.host&&S&&S.ph==='intro')S.pt=Math.max(S.pt,CFG.INTRO);}catch(e){}
      if(!ctx.host&&ctx.me>=0)ctx.act('veh',D().veh);
      if(ctx.s.mp)setOn(true,ctx.s.mp);localTick(ctx,0);pinP();},
    leave(ctx){document.body.classList.remove('ka-on','ka-set');const K=G.CAMK;if(K){if(K.ov===camOv||K.ov===camEnd)K.ov=null;K.free=false;}try{SH.cam.focus(false);}catch(e){}P.eyeUp=0;P.root=0;L.k=null;L.rk=-1;L.drift=false;setOn(false);void ctx;},
    localAct(ctx,a,v){
      if(a==='a'){if(PT.phase!=='play')return true;const n=performance.now();if(n-L.useT<260)return true;L.useT=n;ctx.act('use',L.back?1:0);return true;}
      if(a==='set'){return !ctx.host||PT.phase!=='intro';}
      if(a==='veh'){const w=v==='m'?'m':'k';D().veh=w;G.save();return false;}
      if(a==='team'){if(PT.phase!=='intro')return true;if(ctx.host){D().team=+v|0;G.save();}return false;}},
    input(ctx,i,a,v){const s=ctx.s,X=ctx.X;if(!s.hu)return;const d=s.hu[i];
      if(ctx.ph==='intro'){
        if(a==='set'&&i===ctx.me){const q=String(v).split(':'),k=q[0],w=q[1],S=s.set,st=(c,o)=>clamp(o+(w==='+'?c[2]:-c[2]),c[0],c[1]);
          if(k==='rt')S.rt=st(CFG.RT,S.rt);else if(k==='rn')S.rn=st(CFG.RN,S.rn);else if(k==='tm')S.tm=+w;else if(k==='lv')S.lv=+w;else if(k==='it'){const n=S.it.includes(w)?S.it.replace(w,''):S.it+w;if(!n){G.toast('Eine Sache muss dabei sein.');return;}S.it=n;}else if(k==='md'||k==='map'||k==='vs')S[k]=w;
          s.set=cleanSet(S);D().set=Object.assign({},s.set);G.save();if(k==='map')setMap(ctx);buildTeams(ctx);startRound(ctx,0);return;}
        if(a==='veh'||a==='team'){if(a==='veh')X.veh[i]=v==='m'?'m':'k';else X.wish[i]=clamp(+v|0,0,s.set.tm-1);buildTeams(ctx);startRound(ctx,0);return;}}
      if(a==='m'&&Array.isArray(v)&&v.length>=7&&v.every(Number.isFinite)){X.lt[i]=0;if(v[6]!==s.rk)return;const q=s.k[d];if(X.d[d].jail?v[2]<Y0+2:false)return;X.d[d].tg=v;if(hyp(q.x-v[0],q.z-v[1])>6){q.x=v[0];q.z=v[1];q.y=v[2];q.yaw=v[3];}if(v[5]&F_BOOST&&X.d[d].bo<=0)X.d[d].bo=.2;return;}
      if(a==='use'&&ctx.ph==='play')useItem(ctx,d,!!+v);},
    update(ctx,dt){hostTick(ctx,dt);ctx.s.sc=ctx.pl.map((p,i)=>ctx.s.tt[ctx.s.hu[i]]||0);},
    local(){},
    onEv(ctx,ev){const s=ctx.s,me=myD(ctx),mine=ev.d===me&&!ctx.isBot(ctx.me),nm=d=>d===me?'Du':s.nm&&s.nm[d]||'Zombie',q=s.k&&s.k[ev.d],near=q&&L.k?hyp(q.x-L.k.x,q.z-L.k.z)<22:false;
      if(ev.k==='use'){if(ev.id==='t'){if(ctx.host)ctx.X.d[ev.d].ram=1.7;if(mine&&L.k)L.k.bo=1.6;if(near)G.beep(260,.3,'sawtooth',.03,500);}else if(near)G.beep(ev.id==='s'?700:ev.id==='l'?420:330,.12,'triangle',.035,ev.id==='l'?300:-120);}
      else if(ev.k==='hit'){if(q)G.puff(q.x,q.y+1,q.z,TR[team(s,ev.d)],14);if(near)G.noise(.18,.09,700);if(mine){if(L.k){L.k.sp=ev.t;L.k.v*=.3;}say(ev.by>=0?nm(ev.by)+' hat dich getroffen!':'Autsch!');}else if(ev.by===me){say('Treffer! '+nm(ev.d),1.6);G.beep(880,.1,'triangle',.05);}}
      else if(ev.k==='sh'){if(q)G.puff(q.x,q.y+1,q.z,C.bone,12);if(near)G.beep(950,.08,'square',.03);if(mine)say('Dein Schild hat gehalten!',1.6);}
      else if(ev.k==='ktp'){if(mine&&L.k){L.k=newK(ev,s.vh[ev.d]);L.cy=ev.yaw;L.cam=null;L.jail=ev.j;}if(L.vis)L.vis[ev.d]=null;}
      else if(ev.k==='out'){if(mine)say('Alle Ballons geplatzt! Neuer Versuch.',2.4);}
      else if(ev.k==='boom'){for(let i=0;i<3;i++)G.puff(ev.x,ev.y+.5+i*.4,ev.z,i%2?[1,.8,.2]:[1,.45,.1],12);if(L.k&&hyp(ev.x-L.k.x,ev.z-L.k.z)<26)G.noise(.35,.12,240);}
      else if(ev.k==='got'){if(ev.i===ctx.me)G.beep(660,.08,'triangle',.05,200);}
      else if(ev.k==='jail'){if(mine)say('Gefangen! Jemand muss den Schalter drücken.',3);else if(ev.by===me){say('Gefangen: '+nm(ev.d)+'!',1.8);G.beep(780,.12,'square',.04);}}
      else if(ev.k==='free'){if(L.jail){L.jail=0;say('Frei! Hau ab!',2);}else say((ev.d===me?'Du hast ':nm(ev.d)+' hat ')+ev.c+(ev.c===1?' Räuber':' Räuber')+' befreit!',2);G.beep(523,.12,'triangle',.05);setTimeout(()=>G.beep(784,.2,'triangle',.05),120);}
      else if(ev.k==='gold'){say(ev.d===me?'Du hast den Knochen! Hau ab!':nm(ev.d)+' (Team '+TN[team(s,ev.d)]+') hat den Knochen!',1.8);G.beep(ev.d===me?990:600,.12,'triangle',.05);}
      else if(ev.k==='cops')say(isCop(s,me)?'Los! Fang die Räuber!':'Die Gendarmen kommen!',2);
      else if(ev.k==='re'){const w=ev.w.split('').map(Number);G.beep(w.includes(team(s,me))?880:300,.3,'triangle',.06);}
      else if(ev.k==='rs'&&ev.rd>0){L.jail=0;say('Runde '+(ev.rd+1)+': Los!',2);G.beep(880,.25,'square',.05);}},
    render,
    end(ctx){return ctx.pl.map((p,i)=>ctx.s.tt[ctx.s.hu[i]]||0);},
    ranks(ctx){const s=ctx.s,v=teamVal(s);return ctx.pl.map((p,i)=>{const t=team(s,s.hu[i]);return v.filter(x=>x>v[t]).length;});},
    pay(ctx){return clamp(Math.round(ctx.t/120),1,5);},   // Vorschlag: lange Spiele zahlen mehr (je 2 Minuten einmal, höchstens 5-fach)
    resHtml(ctx,r){const s=ctx.s;if(!s.set||!s.tt)return'';const v=teamVal(s),mx=Math.max(...v),w=v.map((x,t)=>x===mx?t:-1).filter(t=>t>=0),me=ctx.me>=0?r.rk[ctx.me]:-1;
      return'<h2>'+(w.length>1?'Unentschieden!':me===0?'Dein Team gewinnt!':'Team '+TN[w[0]]+' gewinnt!')+'</h2><p style="margin:2px 0">'+MODES[s.set.md].name+' · '+s.set.rn+(s.set.rn===1?' Runde':' Runden')+' · '+s.w.map((x,t)=>TN[t]+' '+x).join(' : ')+'</p>'+listHtml(ctx,s.tt,w).replace(/ data-pa="[^"]*"/g,'');},
    reward(ctx,res,me){const s=ctx.s,d=D();d.games++;d.hits+=s.tt[s.hu[me]]||0;if(res.rk[me]===0){d.wins++;try{SH.album&&SH.album.give('pty_kart');}catch(e){}}}
  };
  /* Siege zählen zuerst, dann die Summe der Punkte */
  function teamVal(s){return s.w.map((w,t)=>w*1e5+teamD(s,t).reduce((a,d)=>a+(s.tt[d]||0),0));}
  PT.add(GAME);
  const cur=()=>{const c=PT.ctx;return c&&c.id==='kart'&&PT.phase!=='res'&&PT.phase!=='pod'?c:null;};
  /* Nach party.js: eigenes Fahrzeug, Kamera und Anzeige in jeder Phase */
  HOOK.update.push(dt=>{const c=cur();if(!c)return;try{localTick(c,Math.min(dt,.05));pinP();if(MAP){const M2=G.MOD;for(let i=0;i<3;i++)M2.sky[i]=MAP.sky[i];}if(!G.touch&&G.CAMK)G.CAMK.free=true;hud(c);}catch(e){err(e);}});
  try{const A=SH.album;if(A&&A.def)A.def('pty_kart','Kart-Knochen','#ff7a2f',true,'Party');}catch(e){}
  if(G.achDef){G.achDef('ptKart','Kart-Fahrer','Spiele einmal Knochen-Karts',()=>D().games>=1,1);G.achDef('ptKartW','Kart-Champion','Gewinne 5-mal bei den Knochen-Karts',()=>D().wins>=5,3);}
  SH.kart={CFG,VEH,MODES,MAPS,ITEMS,Y0,CAGE,SPAWN,useMap,floorAt,path,nodeAt,nPos,nodeOk,drive,newK,spawnPos,cleanSet,D,L,useItem,hit,takeGold,startRound,buildTeams,get adj(){return ADJ;},get box(){return BOX;},get on(){return ON;},teamVal,input};
});
