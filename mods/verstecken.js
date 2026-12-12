/* Zombie-Verstecken (Idee des Erfinders, Fotos 17864 und 17865 vom 9.12.) als Party-Spiel Nr. 30.
   1 Sucher, 4 Verstecker. 15 s Vorsprung (der Sucher sieht nichts und steht still), dann 5:00 Suchzeit.
   Wer gefunden wird (der Sucher berührt oder schlägt ihn), sucht mit. Der Sucher hört Laufen und Rennen (Geräusch-Ringe),
   Schleichen ist leise. Der Sucher kann springen und sich teleportieren: 1 = Labyrinth am Wasser, 2 = Höhle.
   Wer in Lava, Wasser oder ins Nichts fällt, kommt zurück zum Startpunkt.
   Sicht: Übersicht (von oben) und Ich-Sicht umschaltbar (Knopf „Sicht“ oder Taste V). Der Sucher sieht in der Übersicht nur seine Umgebung.
   Die Karte (nach der Zeichnung): eigene Hochebene im Meer der Party-Insel (x 100 bis 164, z 8 bis 72), Erdgeschoss (EG) auf Höhe 4,
   darunter die Höhle (U1) auf Höhe 0 mit Höhleneingang (Rampe) unten in der Mitte. Ein Kästchen der Zeichnung = 2 mal 2 Blöcke (Vorschlag).
   Mitspieler: immer 5 Rollen. Die 4 Party-Plätze (echte Spieler und Bots) und ein Extra-Zombie. Alle Zahlen, die nicht vom Erfinder sind, sind Vorschläge.
   Für Tests: G.shared.verstecken (ganz unten). */
MVZ.mod('verstecken',function(G){
  'use strict';
  const {HOOK,M,P}=G,SH=G.shared,hyp=Math.hypot,clamp=G.clamp,rnd=G.rnd;
  const err=e=>console.error('Mod-Fehler',e);
  const PT=SH.party;if(!PT){console.warn('verstecken: Party-Insel fehlt');return;}

  /* ================= Werte ================= */
  const CFG={
    HIDE:15,SEEK:300,            // Erfinder: 15 s Vorsprung, 5:00 Suchzeit
    COINS:[1500,900,500,250],    // Erfinder: Belohnung fürs Nicht-gefunden-werden nach Platz (Platz nach Zeit bis gefunden)
    TP_CD:20,                    // Vorschlag: Teleport alle 20 s
    TOUCH:1.15,HIT:2.5,          // Vorschlag: Berühren bzw. Schlag-Reichweite des Suchers
    /* Lautstärke (11.12., Wunsch des Vaters „Verstecken ruhig sein, Schleichen soll auch beachtet werden“):
       0 still (stehen), 1 leise (schleichen), 2 mittel (gehen), 3 laut (rennen, springen, ins Wasser fallen) */
    HEAR:[0,3.5,11,20],          // Vorschlag: so weit hört der Sucher leise / mittel / laut
    PING:[0,1.1,.7,.35],         // Vorschlag: so oft macht leise / mittel / laut einen Geräusch-Ring
    V_SNEAK:.6,V_WALK:3.1,V_RUN:5.7,   // ab diesem Tempo gilt man als schleichend / gehend / rennend (Schleichen 2,3 ist leise)
    SNEAK:.5,                    // Vorschlag: Schleichen = halbes Tempo
    SEEK_COIN:250,PER_DAY:5,     // Vorschlag: Sucher 250 Münzen je Gefundenem, 5 belohnte Spiele am Tag
    PTS:{hid:400,find:75,all:100},// Vorschlag: Wertung für die Party-Plätze
    VIEW:{seek:9,hide:16},       // Vorschlag: Übersicht-Abstand (Sucher sieht nur seine Umgebung)
    /* Vorschlag: Sucher-Bots nach Gegner-Stufe leicht / mittel / schwer */
    SEEKB:[{sp:3.6,run:5.2,sight:7,hear:.55,think:1.1,tp:.3},{sp:4.2,run:6,sight:10,hear:.8,think:.7,tp:.6},{sp:4.8,run:6.8,sight:13,hear:1,think:.4,tp:1}],
    /* Vorschlag: Versteck-Bots: gute Verstecke wählen, weglaufen, wenn der Sucher nah ist */
    HIDEB:[{good:.25,flee:.25,fleeD:3.5,sneak:.2},{good:.6,flee:.55,fleeD:5,sneak:.6},{good:.9,flee:.8,fleeD:6.5,sneak:.9}],   // sneak: so oft schleicht ein Bot, wenn der Sucher nah ist
    SNEAK_BOT:2.2,SNEAK_NEAR:12  // Vorschlag: Bot-Schleichtempo, ab dieser Nähe zum Sucher schleicht er
  };
  const DK=t=>{try{return SH.diff?SH.diff.k(t):t[0];}catch(e){return t[0];}};

  /* ================= Karte ================= */
  const N=32,CS=2,X0=100,Z0=8,EGY=4,WH=3;
  /* EG (Erdgeschoss). Oben links Labyrinth mit Wasser (~), oben rechts Gebäude mit Räumen (H Wand, d Boden), rechts Büsche (b),
     Mitte Startplatz (S), unten links Ruine und Teich, unten Mitte Felsen (r) über der Höhle, Höhleneingang (v, Rampe mit Wänden R),
     unten rechts Lava (L) und das Nichts (Leerzeichen). K Kiste (draufspringen), 1 Teleport-Schild Labyrinth. */
  const EG=[
    '#############'+'................bbb',
    '#.....#.....#'+'..'+'HHHHHHHHHHHHH'+'.'+'bb.',
    '#.###.#.###.#'+'..'+'HdddHdddHdddH'+'.'+'b..',
    '#.#...#...#..'+'..'+'HKddHdddHddKH'+'.'+'bb.',
    '~.#.#####.#.#'+'K.'+'HHdHHHdHHHdHH'+'.'+'.b.',
    '~1..#...#...#'+'..'+'ddddddddddddd'+'.'+'..b',
    '###.#.#.###.#'+'..'+'HHdHHHdHHHdHH'+'.'+'b.b',
    '#...#.#.....#'+'..'+'HdddHdddHdddH'+'.'+'bb.',
    '#.###.#####.#'+'.b'+'HddKHdddHdddH'+'.'+'.bb',
    '#.#...#......'+'..'+'HdddHdKdHdddH'+'.'+'b.b',
    '~.#.###.###.#'+'..'+'HHHHHHdHHHHHH'+'.'+'bb.',
    '#...#.......#'+'..'+'.............'+'.'+'..b',
    '######.######'+'......b.....K......',
    '...b.....b...'+',,,,,,'+'.............',
    '..b.....b....'+',,S,,,'+'....b....b...',
    '.............'+',,,,,,'+'......K......',
    /* unten: links Ruine und Teich (11), Mitte Felsen über der Höhle mit Höhleneingang (12), rechts Lava und Nichts (9) */
    '.####.####.'+'............'+'.........',
    '.#..#.#..#.'+'..rrr...rrr.'+'.LLLLLL..',
    '.#K.#.#.b#.'+'...r.....r..'+'.LL..LLL.',
    '.#.......#.'+'...r..b..r..'+'.L..#.LL.',
    '.###.#.####'+'............'+'...##..L.',
    '.#...#...b.'+'.rrr....rrr.'+'.L....LL.',
    '.#.K.#.....'+'..r..rr..r..'+'..LLL.LL.',
    '.#####.###.'+'..r..rr..r..'+'...LLLL..',
    '..b......b.'+'............'+'........ ',
    '...bb......'+'....b..b....'+'..##.... ',
    '~~~...b....'+'............'+'..#..b.  ',
    '~~~~.......'+'...RvvR.....'+'.......  ',
    '~~~~...b...'+'...RvvR.....'+'..K.L... ',
    '~~~....bb..'+'...RvvR.....'+'...LLL...',
    '~~....b....'+'...RvvR.....'+'.........',
    '..b......b......................'
  ];
  if(EG.some(r=>r.length!==N))console.error('Mod-Fehler','verstecken: Kartenzeile hat nicht 32 Zeichen');
  /* U1 (Höhle) unter den Felsen, Spalte 11 bis 22, Zeile 16 bis 26. # Fels, . Boden, w Teich, c Kristall, K Kiste, 2 Teleport-Schild Höhle, v Rampe */
  const CMID=[
    '..#....#....',
    '.....#....#.',
    '.##..#..2...',
    '..#.....##..',
    '....ww......',
    '.#..ww..#.K.',
    '.#......#...',
    '...##.....#.',
    '.K.#..c.....',
    '..........#.',
    'c..........c'];
  const CV=[];for(let r=0;r<N;r++){let row='';for(let c=0;c<N;c++){let ch='#';if(r>=16&&r<=26&&c>=11&&c<=22)ch=CMID[r-16][c-11];else if(r>=27&&r<=30&&(c===15||c===16))ch='v';row+=ch;}CV.push(row);}
  const inMap=(c,r)=>c>=0&&r>=0&&c<N&&r<N;
  const eg=(c,r)=>inMap(c,r)?EG[r][c]:' ';
  const cv=(c,r)=>inMap(c,r)?CV[r][c]:'#';
  const cOf=x=>Math.floor((x-X0)/CS),rOf=z=>Math.floor((z-Z0)/CS);
  const cxc=c=>X0+c*CS+CS/2,czc=r=>Z0+r*CS+CS/2;
  const EGW=new Set('.,Sbd1'),EGWALL=new Set('#HrR'),HOLE=new Set('~L '),CVW=new Set('.2v');
  const RZ0=Z0+27*CS,RZ1=Z0+31*CS;
  const rampH=z=>clamp((z-RZ0)/(RZ1-RZ0)*EGY,0,EGY);
  const AREA={x0:X0,z0:Z0,x1:X0+N*CS,z1:Z0+N*CS};
  const START={x:cxc(15),z:czc(14),y:EGY};
  const TP=[{x:cxc(1),z:czc(5),y:EGY,name:'Labyrinth'},{x:cxc(19),z:czc(18),y:0,name:'Höhle'}];
  const onIsle=()=>G.S&&G.S.world===PT.idx;
  const inArea=(x,z)=>x>=AREA.x0-6&&x<=AREA.x1+6&&z>=AREA.z0-6&&z<=AREA.z1+6;

  /* Boden für den Spieler: EG auf Höhe 4 (Kisten 5), Höhle auf 0, Rampe dazwischen. Löcher (Wasser, Lava, Nichts) haben keinen Boden */
  function floorAt(x,z,y){const c=cOf(x),r=rOf(z);if(!inMap(c,r))return -Infinity;
    if(CV[r][c]==='v')return rampH(z);
    const e=EG[r][c];
    if(y>=EGY-.6&&(EGW.has(e)||EGWALL.has(e)||e==='K'))return e==='K'&&y>=EGY+.4?EGY+1:EGY;
    const k=CV[r][c];if(CVW.has(k)||k==='K')return k==='K'&&y>=.4?1:0;
    return -Infinity;}
  if(G.GROUNDX)G.GROUNDX.push((x,z,y)=>onIsle()&&inArea(x,z)?floorAt(x,z,y):-Infinity);
  /* Ist man gerade gefallen? '' = nein, sonst 'water' | 'lava' | 'void' */
  function fellKind(x,z,y){const c=cOf(x),r=rOf(z),ok=inMap(c,r);
    if(ok&&CV[r][c]==='v')return'';
    const e=ok?EG[r][c]:' ';
    if(y>2.9){if(y<EGY-.15&&(!ok||HOLE.has(e)))return !ok||e===' '?'void':e==='~'?'water':'lava';return'';}
    const k=ok?CV[r][c]:'#';
    if(CVW.has(k)||k==='K')return'';
    if(k==='w')return y<-.25?'water':'';
    return !ok||e===' '?'void':e==='~'?'water':e==='L'?'lava':'void';}
  const FELL={water:'Platsch! Ins Wasser gefallen. Zurück zum Start.',lava:'Heiß! In die Lava gefallen. Zurück zum Start.',void:'Ins Nichts gefallen! Zurück zum Start.'};

  /* ================= Wege (für die Bots) ================= */
  const NN=N*N,walk=new Uint8Array(2*NN);
  for(let r=0;r<N;r++)for(let c=0;c<N;c++){walk[r*N+c]=EGW.has(EG[r][c])?1:0;walk[NN+r*N+c]=CVW.has(CV[r][c])?1:0;}
  const D4=[[1,0],[-1,0],[0,1],[0,-1]];
  function nbrs(id,out){out.length=0;const lv=id>=NN?1:0,k=id-lv*NN,r=(k/N)|0,c=k%N;
    for(const d of D4){const c2=c+d[0],r2=r+d[1];if(inMap(c2,r2)&&walk[lv*NN+r2*N+c2])out.push(lv*NN+r2*N+c2);}
    if(lv===1&&r===30&&CV[30][c]==='v'&&walk[31*N+c])out.push(31*N+c);
    if(lv===0&&r===31&&CV[30][c]==='v')out.push(NN+30*N+c);
    return out;}
  const prev=new Int32Array(2*NN),seen=new Uint16Array(2*NN),Q=new Int32Array(2*NN),NB=[];let mark=0;
  function bfs(a,stop){mark=(mark+1)&65535;if(!mark){seen.fill(0);mark=1;}let h=0,t=0;Q[t++]=a;seen[a]=mark;prev[a]=-1;
    while(h<t){const u=Q[h++];if(stop&&stop(u))return u;for(const v of nbrs(u,NB))if(seen[v]!==mark){seen[v]=mark;prev[v]=u;Q[t++]=v;}}return -1;}
  function path(a,b){if(a<0||b<0)return null;if(a===b)return[];const e=bfs(a,u=>u===b);if(e<0)return null;const out=[];for(let u=b;u!==a;u=prev[u])out.push(u);return out.reverse();}
  function nodeOf(x,z,y){const c=cOf(x),r=rOf(z);if(!inMap(c,r))return -1;const lv=(CV[r][c]==='v'||y<2.5)?1:0,id=lv*NN+r*N+c;if(walk[id])return id;
    let best=-1,bd=9;for(const d of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){const c2=c+d[0],r2=r+d[1];if(!inMap(c2,r2))continue;const j=lv*NN+r2*N+c2;if(walk[j]){const dd=hyp(cxc(c2)-x,czc(r2)-z);if(dd<bd){bd=dd;best=j;}}}return best;}
  function nodePos(id){const lv=id>=NN?1:0,k=id-lv*NN,r=(k/N)|0,c=k%N,x=cxc(c),z=czc(r);return{x,z,y:lv?(CV[r][c]==='v'?rampH(z):0):EGY,lv};}
  const lvOf=y=>y<2.5?1:0;
  /* Sicht auf derselben Ebene: Wände, Felsen und Höhlenwände blocken */
  function blocks(c,r,lv){if(!inMap(c,r))return false;if(lv)return !(CVW.has(CV[r][c])||CV[r][c]==='w'||CV[r][c]==='K');return EGWALL.has(EG[r][c]);}
  function los(a,b){if(lvOf(a.y)!==lvOf(b.y))return false;const lv=lvOf(a.y),dx=b.x-a.x,dz=b.z-a.z,d=hyp(dx,dz),n=Math.ceil(d/.5);
    for(let i=1;i<n;i++){const x=a.x+dx*i/n,z=a.z+dz*i/n;if(blocks(cOf(x),rOf(z),lv))return false;}return true;}
  const inBush=q=>eg(cOf(q.x),rOf(q.z))==='b'&&q.y>3;
  /* Verstecke: begehbare Felder mit Wänden drumherum, Büsche, Räume, Höhle */
  const SPOTS=[];
  for(let lv=0;lv<2;lv++)for(let r=0;r<N;r++)for(let c=0;c<N;c++){const id=lv*NN+r*N+c;if(!walk[id])continue;const ch=lv?CV[r][c]:EG[r][c];
    if(ch==='v'||ch==='1'||ch==='2'||ch===','||ch==='S')continue;if(!lv&&hyp(c-15,r-14)<6)continue;
    let s=0;for(const d of D4)if(!inMap(c+d[0],r+d[1])||!walk[lv*NN+(r+d[1])*N+c+d[0]])s++;
    if(ch==='b')s+=2;if(lv)s+=1;if(ch==='d')s+=1;if(s>=2)SPOTS.push({id,s});}
  {const a=nodeOf(START.x,START.z,EGY);bfs(a,null);for(let i=SPOTS.length-1;i>=0;i--)if(seen[SPOTS[i].id]!==mark)SPOTS.splice(i,1);}
  SPOTS.sort((a,b)=>b.s-a.s);

  /* ================= Daten ================= */
  const DEF={games:0,hidden:0,found:0,seek:0,day:'',dayN:0,best:0};
  const D=()=>G.data('verstecken',DEF);
  const two=n=>(n<10?'0':'')+n;
  function today(){try{const p=SH.progress;if(p&&p.today){const t=String(p.today());if(/^\d{4}-\d\d-\d\d$/.test(t))return t;}}catch(e){}const n=new Date();return n.getFullYear()+'-'+two(n.getMonth()+1)+'-'+two(n.getDate());}
  const mmss=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+two(s%60);};

  /* ================= Rollen und Positionen ================= */
  const NR=5;  // 4 Party-Plätze + Extra-Zombie (Platz 4)
  const isB=(ctx,i)=>i===4||ctx.isBot(i);
  const nameOf=(ctx,i)=>i===4?(ctx.st.n4||'Zombie Grabsch'):(ctx.pl[i]?ctx.pl[i].name:'?');
  function posOf(ctx,i){if(isB(ctx,i))return ctx.s.p&&ctx.s.p[i]||null;const q=ctx.pos(i);return q?{x:q.x,z:q.z,y:q.y||0,yaw:q.yaw}:null;}
  const roleOf=(ctx,i)=>ctx.s.r?ctx.s.r[i]:(i===ctx.st.sk?'s':'h');
  function startSpot(ctx,i){if(i===ctx.st.sk)return{x:START.x,z:START.z,y:EGY,yaw:0};const k=[0,1,2,3,4].filter(j=>j!==ctx.st.sk).indexOf(i),a=k*Math.PI/2+.6;
    return{x:START.x+Math.sin(a)*2.2,z:START.z+Math.cos(a)*2.2,y:EGY,yaw:Math.PI};}
  const hidersLeft=ctx=>{let n=0;for(let i=0;i<NR;i++)if(roleOf(ctx,i)==='h')n++;return n;};

  /* ================= Bots (nur Gastgeber) ================= */
  function moveBot(o,X,sp,dt){if(!X.path||!X.path.length)return true;const q=nodePos(X.path[0]),dx=q.x-o.x,dz=q.z-o.z,d=hyp(dx,dz),st=sp*dt;
    if(d<=st+.05){o.x=q.x;o.z=q.z;X.path.shift();}else{o.x+=dx/d*st;o.z+=dz/d*st;}
    if(d>.01)o.yaw=Math.atan2(dx,dz);o.w=(o.w||0)+st*2.2;
    const c=cOf(o.x),r=rOf(o.z);o.y=q.lv?(inMap(c,r)&&CV[r][c]==='v'?rampH(o.z):0):EGY;return !X.path.length;}
  function goTo(ctx,i,id){const o=ctx.s.p[i],X=ctx.X.b[i];const p=path(nodeOf(o.x,o.z,o.y),id);X.path=p||[];return !!p;}
  function pickSpot(ctx,i,fromSeeker){const X=ctx.X,b=X.b[i],o=ctx.s.p[i],k=DK(CFG.HIDEB),taken=new Set();
    for(let j=0;j<NR;j++)if(j!==i&&X.b[j]&&X.b[j].spot!=null)taken.add(X.b[j].spot);
    const ok=SPOTS.filter(s=>!taken.has(s.id)&&(!fromSeeker||hyp(nodePos(s.id).x-fromSeeker.x,nodePos(s.id).z-fromSeeker.z)>12));
    if(!ok.length)return;
    const good=Math.random()<k.good,pool=good?ok.slice(0,Math.max(6,Math.floor(ok.length*.3))):ok;
    /* gute Bots: nicht zu weit (in 15 s erreichbar), schwache nehmen einfach irgendwas */
    let s=null;for(let t=0;t<12;t++){const c=pool[Math.floor(Math.random()*pool.length)],q=nodePos(c.id);if(!good||hyp(q.x-o.x,q.z-o.z)<44||t>8){s=c;break;}}
    if(!s)return;b.spot=s.id;goTo(ctx,i,s.id);}
  function hiderBot(ctx,i,dt,seek){const o=ctx.s.p[i],b=ctx.X.b[i];
    if(!seek){if(b.spot==null)pickSpot(ctx,i);moveBot(o,b,5.6,dt);return;}
    if(b.path&&b.path.length){
      /* Sucher in der Nähe: kluge Bots schleichen (leise) statt zu gehen */
      b.snT=(b.snT||0)-dt;if(b.snT<=0){b.snT=.5;let nd=1e9;for(let j=0;j<NR;j++){if(roleOf(ctx,j)!=='s')continue;const q=posOf(ctx,j);if(q&&lvOf(q.y)===lvOf(o.y))nd=Math.min(nd,hyp(q.x-o.x,q.z-o.z));}
        b.sneak=nd<CFG.SNEAK_NEAR&&Math.random()<DK(CFG.HIDEB).sneak;}
      moveBot(o,b,b.flee?5.9:b.sneak?CFG.SNEAK_BOT:3.6,dt);if(!b.path.length)b.flee=false;return;}
    b.chk-=dt;if(b.chk>0)return;b.chk=.3;
    const k=DK(CFG.HIDEB);let sk=null,sd=1e9;
    for(let j=0;j<NR;j++){if(roleOf(ctx,j)!=='s')continue;const q=posOf(ctx,j);if(!q)continue;const d=hyp(q.x-o.x,q.z-o.z);if(d<sd&&lvOf(q.y)===lvOf(o.y)){sd=d;sk=q;}}
    if(!sk||sd>k.fleeD||!los(sk,o)){b.met=false;return;}
    if(b.met)return;b.met=true;
    if(Math.random()<k.flee){b.flee=true;pickSpot(ctx,i,sk);}}
  function seekerBot(ctx,i,dt){const o=ctx.s.p[i],b=ctx.X.b[i],k=DK(CFG.SEEKB),X=ctx.X;
    b.tp=Math.max(0,(b.tp||0)-dt);b.think-=dt;
    if(b.think<=0){b.think=k.think*rnd(.7,1.3);
      /* sieht er jemanden? */
      let best=null,bd=1e9;
      for(let j=0;j<NR;j++){if(roleOf(ctx,j)!=='h')continue;const q=posOf(ctx,j);if(!q)continue;const d=hyp(q.x-o.x,q.z-o.z);
        const r=k.sight*(inBush(q)?.45:1)*(lvOf(q.y)?.75:1);if(d<r&&d<bd&&los(o,q)){bd=d;best=q;}}
      if(best){b.mode='chase';goTo(ctx,i,nodeOf(best.x,best.z,best.y));}
      else{/* hört er etwas? */
        let pg=null;for(const g of ctx.s.nz||[])if(g.n>(b.ping||0)&&hyp(g.x-o.x,g.z-o.z)<CFG.HEAR[g.k]*k.hear){pg=g;}
        if(pg){b.ping=pg.n;b.mode='noise';goTo(ctx,i,nodeOf(pg.x,pg.z,pg.y));}
        else if(!b.path||!b.path.length){b.mode='walk';
          /* nächstes Versteck, das das Sucher-Team noch nicht angeschaut hat */
          let c=null;for(let t=0;t<10;t++){const s=SPOTS[Math.floor(Math.random()*Math.min(SPOTS.length,t<5?60:SPOTS.length))];if(!X.look.has(s.id)){c=s;break;}}
          if(!c)c=SPOTS[Math.floor(Math.random()*SPOTS.length)];
          const tgt=nodePos(c.id),dHere=hyp(tgt.x-o.x,tgt.z-o.z);
          if(b.tp<=0&&dHere>30&&Math.random()<k.tp){let ti=-1,td=dHere-8;TP.forEach((t,q)=>{const d=hyp(tgt.x-t.x,tgt.z-t.z);if(d<td&&lvOf(t.y)===tgt.lv){td=d;ti=q;}});
            if(ti>=0){const t=TP[ti];ctx.fx({k:'tp',x:o.x,z:o.z,y:o.y,to:ti});o.x=t.x;o.z=t.z+1.2;o.y=t.y;b.tp=CFG.TP_CD;}}
          goTo(ctx,i,c.id);}}}
    const sp=b.mode==='walk'?k.sp:k.run;
    if(moveBot(o,b,sp,dt)&&b.mode!=='chase'){const n=nodeOf(o.x,o.z,o.y);X.look.add(n);b.mode='walk';}
    /* angeschaute Felder merken */
    const n=nodeOf(o.x,o.z,o.y);if(n>=0)X.look.add(n);}

  /* Ein Geräusch (k 1 leise, 2 mittel, 3 laut, w: 'j' Sprung, 'w' Wasser). Nur wenn ein Sucher es hören kann */
  function loud(ctx,q,k,w){const s=ctx.s;let near=false;
    for(let j=0;j<NR;j++){if(s.r[j]!=='s')continue;const o=posOf(ctx,j);if(o&&hyp(o.x-q.x,o.z-q.z,(o.y-q.y)*1.5)<CFG.HEAR[k]){near=true;break;}}
    if(near)(s.nz=s.nz||[]).push({x:+q.x.toFixed(1),z:+q.z.toFixed(1),y:+(q.y||0).toFixed(1),k,w:w||'',t:+ctx.t.toFixed(2),n:++ctx.X.nn});}

  /* ================= Gefunden ================= */
  function found(ctx,j,by){const s=ctx.s;if(s.r[j]!=='h')return;s.r[j]='s';s.f[j]=+Math.max(0,ctx.t-CFG.HIDE).toFixed(1);s.by[j]=by;s.fc++;
    if(ctx.X.b[j]){ctx.X.b[j].path=[];ctx.X.b[j].mode='walk';ctx.X.b[j].think=1.2;ctx.X.b[j].spot=null;}
    ctx.fx({k:'found',i:j,by});score(ctx);
    if(hidersLeft(ctx)===0)ctx.X.endT=1.6;}
  function score(ctx){const s=ctx.s,all=hidersLeft(ctx)===0,P_=CFG.PTS;
    s.sc=ctx.pl.map((p,i)=>i===ctx.st.sk?s.fc*P_.find+(all?P_.all:0):s.f[i]<0?P_.hid:s.f[i]);}

  /* ================= Lokal: Sicht, Schleichen, Teleport, HUD ================= */
  const L={view:'top',sneak:false,vk:'',tpT:0,lp:null,v:0,vT:0,lastN:0,hear:'',hearT:0,fellT:0,blind:false,ui:null,jg:true,loudT:0,vol:0};
  function myRole(ctx){return ctx.me>=0?roleOf(ctx,ctx.me):'x';}
  function alive(ctx){return()=>PT.ctx===ctx&&PT.phase!=='res'&&PT.phase!=='pod'&&onIsle();}
  function hTargets(ctx){const out=[];for(let i=0;i<NR;i++){if(roleOf(ctx,i)!=='h'||i===ctx.me)continue;const q=posOf(ctx,i);if(q)out.push(q);}return out;}
  function applyView(ctx,force){const cam=SH.cam;if(!cam||ctx.me<0)return;
    const cave=P.y<2.5,role=myRole(ctx),want=L.view==='top'?(cave?'chase':'top'):'ego',key=want+'|'+role;
    if(!force&&key===L.vk)return;L.vk=key;const own=['verstecken','party'];
    try{if(want==='top')cam.top({bounds:AREA,fit:false,edge:0,dist:role==='s'?CFG.VIEW.seek:CFG.VIEW.hide,pitch:1.0,followY:true,owner:own,alive:alive(ctx),targets:()=>role==='s'?hTargets(ctx):[],aimR:CFG.HIT});
      else if(want==='chase'){L.co={dist:3.4,pitch:.36,owner:own,alive:alive(ctx)};cam.chase(L.co);}
      else{cam.reset();cam.focus(true,{owner:own,noCross:false});}}catch(e){err(e);}
    drawHud(ctx,true);}
  /* Höhle: Schulterblick nicht in den Fels schieben (Kamera rückt näher ran) */
  function caveCam(){const o=L.co;if(!o||!SH.cam||SH.cam.mode!=='chase'||P.y>=2.5)return;const sx=-Math.sin(P.yaw),sz=Math.cos(P.yaw);let d=.6;
    for(;d<3.4;d+=.2){const x=P.x+sx*(d+.35)*.93,z=P.z+sz*(d+.35)*.93;if(!'.2vwK'.includes(cv(cOf(x),rOf(z))))break;}o.dist=Math.max(.6,Math.min(3.4,d));}
  function teleport(ctx,k){if(ctx.me<0)return;const t=TP[k];if(!t)return;
    if(myRole(ctx)!=='s'){G.toast('Nur der Sucher kann sich teleportieren.');return;}
    if(ctx.t<CFG.HIDE){G.toast('Erst nach dem Vorsprung.');return;}
    if(L.tpT>0){G.toast('Teleport geht wieder in '+Math.ceil(L.tpT)+' s.');return;}
    G.puff(P.x,P.y+1,P.z,[.6,.4,1],18);P.x=t.x;P.z=t.z+1.2;P.y=t.y;P.vy=0;P.kx=P.kz=0;P.yaw=Math.PI;L.tpT=CFG.TP_CD;
    G.puff(P.x,P.y+1,P.z,[.6,.4,1],18);G.beep(660,.12,'sine',.05,40);setTimeout(()=>G.beep(990,.15,'sine',.05),90);
    G.toast('Teleport: '+(k+1)+' = '+t.name);L.vk='';drawHud(ctx,true);}
  function toggleView(ctx){L.view=L.view==='top'?'ego':'top';L.vk='';applyView(ctx,true);G.toast(L.view==='top'?'Übersicht':'Ich-Sicht');}
  function toggleSneak(ctx){if(myRole(ctx)==='s'&&ctx.me>=0){L.sneak=false;}else L.sneak=!L.sneak;drawHud(ctx,true);if(L.sneak)G.toast('Schleichen: leise, aber langsam.');}

  /* HUD unten: Rolle, Zeit, Lautstärke, Knöpfe */
  const FRAME='<div class="vsP"><div class="vsT"><b data-k="role"></b><span data-k="time"></span><span data-k="left"></span></div><div class="vsN" data-k="noise"></div><div class="vsB">'+
    '<button type="button" data-pa="vw" data-k="vw"></button><button type="button" data-pa="sn" data-k="sn"></button>'+
    '<button type="button" data-pa="t1" data-k="t1"></button><button type="button" data-pa="t2" data-k="t2"></button></div></div>';
  function drawHud(ctx,force){const el=ctx.el;if(!el)return;if(!el.querySelector('.vsP')){ctx._ui='';ctx.ui(FRAME);force=true;}
    const role=myRole(ctx),t=ctx.t,hide=t<CFG.HIDE,pc=!G.touch;
    const set=(k,v,hid)=>{const e=el.querySelector('[data-k="'+k+'"]');if(!e)return;if(e._v!==v){e._v=v;e.innerHTML=v;}const h=!!hid;if(e.hidden!==h)e.hidden=h;};
    set('role',role==='s'?(ctx.me===ctx.st.sk?'Du bist der Sucher':'Gefunden: du suchst mit'):role==='h'?'Du versteckst dich':'Zuschauen');
    set('time',hide?(role==='s'?'Augen zu: ':'Verstecken: ')+Math.max(0,Math.ceil(CFG.HIDE-t))+' s':'Suchzeit '+mmss(ctx.T-t));
    set('left','Versteckt: '+hidersLeft(ctx)+' von 4');
    /* Eigene Lautstärke: kleine Anzeige mit 3 Balken (still, leise, mittel, laut) */
    const vl=L.vol,VT=['<i class="b">Still.</i>','<i class="g">Leise.</i>','<i class="y">Mittel: man hört dich laufen.</i>','<i class="r">Laut! Das hört man weit.</i>'];
    const nz=role==='h'&&!hide?'<span class="vm v'+vl+'"><u></u><u></u><u></u></span> '+VT[vl]:role==='s'&&L.hear?'<i class="y">'+L.hear+'</i>':'';
    set('noise',nz,!nz);
    set('vw',(L.view==='top'?'Ich-Sicht':'Übersicht')+(pc?' (V)':''));
    set('sn',(L.sneak?'Schleichen: an':'Schleichen')+(pc?' (C)':''),role!=='h');
    const cd=L.tpT>0?' '+Math.ceil(L.tpT)+' s':'';
    set('t1','1 Labyrinth'+(cd||(pc?' (1)':'')),role!=='s'||hide);set('t2','2 Höhle'+(cd||(pc?' (2)':'')),role!=='s'||hide);
    const s1=el.querySelector('[data-k="sn"]');if(s1)s1.classList.toggle('on',L.sneak);}
  let blindEl=null;
  function blind(on,txt){if(on&&!blindEl){blindEl=document.createElement('div');blindEl.id='vsBlind';document.body.appendChild(blindEl);}
    if(!blindEl)return;blindEl.hidden=!on;if(on&&blindEl._t!==txt){blindEl._t=txt;blindEl.innerHTML=txt;}}
  /* Geräusch-Richtung für den Sucher (links, rechts, vorn, hinten) */
  function dirTxt(x,z){const a=Math.atan2(x-P.x,-(z-P.z))-(G.CAMK&&G.CAMK.mv!=null?G.CAMK.mv:P.yaw),s=Math.atan2(Math.sin(a),Math.cos(a));
    return Math.abs(s)<.6?'vorn':Math.abs(s)>2.5?'hinten':s>0?'rechts':'links';}

  G.css(`
#ptOv .vsP{display:flex;flex-direction:column;align-items:center;gap:5px;pointer-events:none}
#ptOv .vsT{display:flex;gap:10px;align-items:center;background:rgba(20,14,32,.88);border:2px solid #0b0f0c;border-radius:12px;padding:3px 12px;font-size:14px;flex-wrap:wrap;justify-content:center}
#ptOv .vsT b{color:#ffd24a}
#ptOv .vsN{background:rgba(20,14,32,.8);border-radius:10px;padding:2px 10px;font-size:13.5px}
#ptOv .vsN i{font-style:normal}#ptOv .vsN .g{color:#9fe870}#ptOv .vsN .y{color:#ffd24a}#ptOv .vsN .r{color:#ff7a6a}#ptOv .vsN .b{color:#9fd0ff}
#ptOv .vsN .vm{display:inline-flex;gap:2px;align-items:flex-end;height:13px;vertical-align:-1px;margin-right:3px}
#ptOv .vsN .vm u{display:block;width:7px;background:rgba(255,255,255,.18);border-radius:2px;border:1px solid rgba(0,0,0,.5)}
#ptOv .vsN .vm u:nth-child(1){height:5px}#ptOv .vsN .vm u:nth-child(2){height:9px}#ptOv .vsN .vm u:nth-child(3){height:13px}
#ptOv .vsN .v1 u:nth-child(1){background:#9fe870}#ptOv .vsN .v2 u:nth-child(-n+2){background:#ffd24a}#ptOv .vsN .v3 u{background:#ff6b5e}
#ptOv .vsB{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
#ptOv .vsB button{pointer-events:auto;min-height:40px;padding:2px 12px;font-size:14px;background:#3a2d55}
#ptOv .vsB button.on{background:#58b368;color:#0d240f}
#ptOv .vsB button[data-k="t1"],#ptOv .vsB button[data-k="t2"]{background:#6a3fb0}
body.vs-on #ptOv .gm{pointer-events:none}
body.vs-on:not(.touch) #ptOv .gm{bottom:66px}
body.vs-on #ptOv .bar .tm{display:none}
body.vs-on #ptOv .hint{display:none!important}
body.vs-seek #mpTags{display:none}
#vsBlind{position:fixed;inset:0;z-index:39;background:#05040a;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font:700 22px var(--f-body,system-ui);text-align:center;pointer-events:none}
#vsBlind b{font:400 64px var(--f-display,system-ui);color:#ffd24a;margin-top:6px}
#vsBlind[hidden]{display:none}
body.touch #ptOv .vsT{font-size:12px;padding:2px 8px;gap:6px}body.touch #ptOv .vsN{font-size:12px}
body.touch.vs-on #ptOv .gm{left:auto;right:6px;transform:none;bottom:auto;top:30%;width:auto;max-width:44vw}
body.touch #ptOv .vsP{align-items:flex-end}
body.touch #ptOv .vsB{flex-direction:column;align-items:flex-end}
body.touch #ptOv .vsB button{min-height:38px;font-size:13px;padding:2px 10px}
`);

  /* ================= Zeichnen ================= */
  const C={grass:[.42,.66,.32],grass2:[.39,.62,.3],plaza:[.74,.71,.66],plaza2:[.68,.65,.6],wood:G.hex('#9a6a3c'),wood2:G.hex('#6b4526'),earth:[.5,.36,.24],
    stone:[.78,.78,.8],brick:[.78,.44,.34],rock:[.55,.5,.46],cave:[.32,.3,.34],cave2:[.27,.25,.3],leaf:[.2,.5,.22],leaf2:[.26,.58,.25],water:[.12,.3,.6],
    pad1:[.25,.55,1],pad2:[.95,.55,.2],crys:[.45,.95,1],torch:[1,.62,.15],red:[.95,.2,.15],white:[.96,.96,.94],dark:[.15,.13,.16]};
  const FONT={1:['.#.','##.','.#.','.#.','###'],2:['###','..#','###','#..','###']};
  function digit(m,ch,x,y,z,s,col){const f=FONT[ch];if(!f)return;for(let r=0;r<5;r++)for(let c=0;c<3;c++)if(f[r][c]==='#'){const px=x+(c-1)*s,py=y+(4-r)*s;
    m.box(null,px-s/2,py,z-.04,px+s/2,py+s,z+.04,col);}}
  function sign(m,x,y,z,ch,col){m.box(null,x-.08,y,z-.08,x+.08,y+2.6,z+.08,C.wood2);m.box(null,x-.75,y+1.6,z-.09,x+.75,y+2.9,z+.09,C.white);
    digit(m,ch,x,y+1.75,z-.1,.2,col);digit(m,ch,x,y+1.75,z+.1,.2,col);
    m.box(null,x-1,y,z+.6,x+1,y+.06,z+2.6,col);}
  function drawStatic(m,w){
    for(let r=0;r<N;r++)for(let c=0;c<N;c++){const x0=X0+c*CS,z0=Z0+r*CS,x1=x0+CS,z1=z0+CS,e=EG[r][c],k=CV[r][c],ch=((r+c)&1);
      const caveBelow=CVW.has(k)||k==='K'||k==='w'||k==='c';
      if(k==='v'){/* Rampe: Stufen */const zs=z0;for(let i=0;i<4;i++){const za=zs+i*.5,h=rampH(za+.25);m.box(null,x0,-.9,za,x1,h,za+.5,(i+r)&1?C.plaza:C.plaza2,1,G.T_STEIN);}continue;}
      if(HOLE.has(e)){if(e==='~'){m.box(null,x0,-.9,z0,x1,3.0,z1,C.water);w.box(null,x0,3.0,z0,x1,3.45,z1,[1,1,1],.8,G.T_WASSER);}
        else if(e==='L')m.box(null,x0,-.9,z0,x1,3.45,z1,[1,1,1],1,G.T_LAVA);
        continue;}
      /* Erde unter dem EG: nur sichtbare Seiten (Rand, neben Loch oder Rampe), sonst nur die Platte */
      let edge=false;for(const d of D4){const c2=c+d[0],r2=r+d[1];if(!inMap(c2,r2)||HOLE.has(EG[r2][c2])||CV[r2][c2]==='v'){edge=true;break;}}
      const fc=e===','||e==='S'?(ch?C.plaza:C.plaza2):e==='d'?(ch?C.wood:G.tint(C.wood,[0,0,0],.12)):e==='1'?C.pad1:(ch?C.grass:C.grass2);
      if(caveBelow){m.box(null,x0,3.6,z0,x1,3.88,z1,C.cave2,1,G.T_STEIN);m.box(null,x0,3.88,z0,x1,EGY,z1,fc,1,e===','||e==='S'?G.T_STEIN:undefined);}
      else{if(edge)m.box(null,x0,-.9,z0,x1,EGY-.25,z1,C.earth,1,G.T_ERDE);m.box(null,x0,edge?EGY-.25:3.6,z0,x1,EGY,z1,fc,1,e===','||e==='S'?G.T_STEIN:undefined);}
      /* Wände */
      if(e==='#')m.box(null,x0,EGY,z0,x1,EGY+WH,z1,C.stone,1,G.T_STEIN);
      else if(e==='H'){m.box(null,x0,EGY,z0,x1,EGY+WH,z1,C.brick,1,G.T_STEIN);m.box(null,x0-.02,EGY+WH-.25,z0-.02,x1+.02,EGY+WH,z1+.02,G.tint(C.brick,[0,0,0],.3));}
      else if(e==='r')m.box(null,x0+.15,EGY,z0+.15,x1-.15,EGY+2.6,z1-.15,C.rock,1,G.T_STEIN);
      else if(e==='R')m.box(null,x0,-.9,z0,x1,EGY+WH,z1,C.stone,1,G.T_STEIN);
      else if(e==='K'){m.box(null,x0+.15,EGY,z0+.15,x1-.15,EGY+1,z1-.15,C.wood);for(const y of[EGY+.1,EGY+.8])m.box(null,x0+.12,y,z0+.12,x1-.12,y+.1,z1-.12,C.wood2);}
      else if(e==='1')sign(m,x0+1,EGY,z0+.3,'1',C.pad1);
      else if(e==='S'){m.box(null,x0+.9,EGY,z0+.9,x0+1.1,EGY+3.2,z0+1.1,C.dark);m.box(null,x0+1.1,EGY+2.3,z0+.95,x0+2.1,EGY+3.1,z0+1.05,C.red);}
      /* Höhle */
      if(k==='v')continue;
      if(CVW.has(k)||k==='K'||k==='c'||k==='w'){
        if(k==='w'){w.box(null,x0,-.5,z0,x1,-.25,z1,[1,1,1],.8,G.T_WASSER);m.box(null,x0,-.9,z0,x1,-.5,z1,C.water);}
        else m.box(null,x0,-.9,z0,x1,0,z1,ch?C.cave:C.cave2,1,G.T_STEIN);
        if(k==='K'){m.box(null,x0+.15,0,z0+.15,x1-.15,1,z1-.15,C.wood);m.box(null,x0+.12,.45,z0+.12,x1-.12,.55,z1-.12,C.wood2);}
        if(k==='c'){m.box(null,x0+.3,0,z0+.3,x1-.3,2.2,z1-.3,C.crys);m.box(null,x0+.1,0,z0+.5,x0+.6,1.2,z1-.5,C.crys);}
        if(k==='2')sign(m,x0+1,0,z0+.3,'2',C.pad2);
      }else{/* Fels neben der Höhle */
        let near=false;for(let dz=-1;dz<=1&&!near;dz++)for(let dx=-1;dx<=1;dx++){const c2=c+dx,r2=r+dz;if(inMap(c2,r2)&&(CVW.has(CV[r2][c2])||CV[r2][c2]==='w'||CV[r2][c2]==='K'||CV[r2][c2]==='c')){near=true;break;}}
        if(near){m.box(null,x0,-.9,z0,x1,3.6,z1,ch?C.rock:G.tint(C.rock,[0,0,0],.15),1,G.T_STEIN);
          if(((r*7+c*3)%5)===0){m.box(null,x0+.85,1.6,z0-.12,x0+1.15,2.2,z0,C.torch);m.box(null,x0+.85,1.6,z1,x0+1.15,2.2,z1+.12,C.torch);}}}
    }
  }
  /* Büsche jedes Bild neu (der eigene Busch fehlt in der Ich-Sicht, sonst wäre alles grün) */
  const BUSH=[];for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(EG[r][c]==='b')BUSH.push([c,r]);
  function drawBushes(m){const ego=!(G.CAMK&&G.CAMK.ov),mc=cOf(P.x),mr=rOf(P.z);
    for(const b of BUSH){const [c,r]=b;if(ego&&c===mc&&r===mr&&P.y>3)continue;const x0=X0+c*CS,z0=Z0+r*CS;
      m.box(null,x0+.1,EGY,z0+.1,x0+1.9,EGY+1.3,z0+1.9,C.leaf);m.box(null,x0+.3,EGY+1.2,z0+.25,x0+1.4,EGY+1.95,z0+1.3,C.leaf2);m.box(null,x0+.8,EGY+1.1,z0+.8,x0+1.8,EGY+1.75,z0+1.8,C.leaf2);}}
  HOOK.stat.push((m,w,world)=>{if(world!==PT.idx)return;try{drawStatic(m,w);}catch(e){err(e);}});
  HOOK.solids.push((add,world)=>{if(world!==PT.idx)return;
    const op={opaque:true,bot:EGY-.1,vs:true};
    for(let r=0;r<N;r++){let c=0;while(c<N){const e=EG[r][c];
      if(e==='#'||e==='H'||e==='r'){let c2=c;while(c2+1<N&&EG[r][c2+1]===e)c2++;const p=e==='r'?.15:0;add(X0+c*CS+p,Z0+r*CS+p,X0+(c2+1)*CS-p,Z0+(r+1)*CS-p,EGY+(e==='r'?2.6:WH),op);c=c2+1;continue;}
      if(e==='R')add(X0+c*CS,Z0+r*CS,X0+(c+1)*CS,Z0+(r+1)*CS,EGY+WH,{opaque:true,vs:true});
      if(e==='K')add(X0+c*CS+.15,Z0+r*CS+.15,X0+(c+1)*CS-.15,Z0+(r+1)*CS-.15,EGY+1,{bot:EGY-.1,vs:true});
      c++;}}
    /* Höhle: Fels-Wände rund um die begehbaren Felder (oben drüber läuft man im EG), Kristalle, Kisten */
    for(let r=0;r<N;r++)for(let c=0;c<N;c++){const k=CV[r][c];
      if(k==='c')add(X0+c*CS+.1,Z0+r*CS+.1,X0+(c+1)*CS-.1,Z0+(r+1)*CS-.1,3.6,{opaque:true,vs:true});
      else if(k==='K')add(X0+c*CS+.15,Z0+r*CS+.15,X0+(c+1)*CS-.15,Z0+(r+1)*CS-.15,1,{vs:true});
      else if(k==='#'){let near=false;for(const d of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){const k2=cv(c+d[0],r+d[1]);if(CVW.has(k2)||k2==='w'||k2==='K'||k2==='c'){near=true;break;}}
        if(near)add(X0+c*CS,Z0+r*CS,X0+(c+1)*CS,Z0+(r+1)*CS,3.85,{opaque:true,vs:true});}}
  });

  /* ================= Das Party-Spiel ================= */
  const GAME={id:'zversteck',nr:30,name:'Zombie-Verstecken',col:'#5a7d3a',time:CFG.HIDE+CFG.SEEK,min:1,max:4,land:true,noRing:true,actName:'Fangen',
    short:'1 Sucher, 4 Verstecker, 5 Minuten. Wer gefunden wird, sucht mit.',
    goal:'Einer sucht, vier verstecken sich. Wer gefunden wird, sucht mit.',
    desc:'Der Sucher hat erst 15 Sekunden die Augen zu, dann sucht er 5 Minuten. Er hört dich: Rennen, Springen und Wasser sind laut, Gehen ist mittel, Schleichen ist leise, Stehen ist still. Wer in Lava, Wasser oder ins Nichts fällt, kommt zurück zum Start. Der Sucher kann sich teleportieren: 1 = Labyrinth, 2 = Höhle.',
    pc:'W A S D laufen, Shift rennen (laut), C oder X schleichen (leise), Leertaste springen (laut), V Sicht wechseln. Sucher: Klick fängt, 1 und 2 teleportieren.',
    touch:'Steuerkreuz laufen. Knöpfe: Schleichen, Sicht. Sucher: Schlag fängt, 1 und 2 teleportieren.',
    area:AREA,
    sight(){return null;},   /* Sicht macht das Spiel selbst (Übersicht / Ich-Sicht) */
    chip(v,i,ctx){const r=roleOf(ctx,i);if(i===ctx.st.sk)return'Sucher';return r==='h'?'versteckt':'gefunden';},
    fmt(v,i,ctx){if(!ctx||!ctx.s||!ctx.s.f)return String(v);if(i===ctx.st.sk)return'Sucher: '+ctx.s.fc+' gefunden';const f=ctx.s.f[i];return f<0?'nicht gefunden!':'nach '+mmss(f)+' gefunden';},
    startPos(ctx,i){return startSpot(ctx,i);},
    start(ctx){
      const SV=SH.verstecken,ns=SV&&SV.nextSeeker;let sk=ns!=null&&ns>=0&&ns<NR?ns:Math.floor(Math.random()*NR);if(SV)SV.nextSeeker=null;
      ctx.st.sk=sk;ctx.st.n4=sk===4?'Such-Zombie':'Zombie Grabsch';
      const s=ctx.s;s.r=[0,1,2,3,4].map(i=>i===sk?'s':'h');s.f=[-1,-1,-1,-1,-1];s.by=[-1,-1,-1,-1,-1];s.fc=0;s.nz=[];
      s.p=[0,1,2,3,4].map(i=>isB(ctx,i)?Object.assign({w:0},startSpot(ctx,i)):null);
      ctx.X={b:[0,1,2,3,4].map(()=>({path:[],spot:null,think:.5+Math.random(),chk:0,mode:'walk',tp:0})),look:new Set(),lp:[],v:[0,0,0,0,0],pt:[0,0,0,0,0],vT:0,nn:0,go:false,endT:0};
      score(ctx);},
    localAct(ctx,a,v){
      if(a==='a'){ctx.act('k',+P.yaw.toFixed(3));return true;}
      if(a==='vw'){toggleView(ctx);return true;}if(a==='sn'){toggleSneak(ctx);return true;}
      if(a==='t1'||a==='t2'){teleport(ctx,a==='t1'?0:1);return true;}},
    input(ctx,i,a,v,pos){
      /* Springen und Platschen sind laut (Geräusch an der Stelle) */
      if((a==='jp'||a==='wa')&&pos){if(ctx.t>=CFG.HIDE&&roleOf(ctx,i)==='h')loud(ctx,{x:+pos.x,z:+pos.z,y:+pos.y||0},3,a==='jp'?'j':'w');return;}
      if(a!=='k'||!pos||ctx.t<CFG.HIDE||roleOf(ctx,i)!=='s')return;
      const yaw=isFinite(+v)?+v:0,fx=Math.sin(yaw),fz=-Math.cos(yaw),me={x:+pos.x,z:+pos.z,y:+pos.y||0};
      for(let j=0;j<NR;j++){if(roleOf(ctx,j)!=='h')continue;const q=posOf(ctx,j);if(!q||lvOf(q.y)!==lvOf(me.y))continue;const dx=q.x-me.x,dz=q.z-me.z,d=hyp(dx,dz);
        if(d<CFG.HIT&&(d<1||(dx*fx+dz*fz)/d>.45)&&los(me,q))found(ctx,j,i);}},
    update(ctx,dt){
      const s=ctx.s,X=ctx.X,seek=ctx.t>=CFG.HIDE;
      if(seek&&!X.go){X.go=true;ctx.fx({k:'go'});}
      if(X.endT>0){X.endT-=dt;if(X.endT<=0)ctx.done=true;}
      for(let i=0;i<NR;i++){if(!isB(ctx,i)||!s.p[i])continue;try{if(s.r[i]==='h')hiderBot(ctx,i,dt,seek);else if(seek)seekerBot(ctx,i,dt);}catch(e){err(e);}}
      /* Geräusche: Tempo der Verstecker alle 0,25 s messen */
      X.vT-=dt;if(X.vT<=0){X.vT=.25;for(let i=0;i<NR;i++){const q=posOf(ctx,i);if(!q){X.lp[i]=null;continue;}const o=X.lp[i];X.v[i]=o?hyp(q.x-o.x,q.z-o.z)/.25:0;if(X.v[i]>9.5)X.v[i]=0;   /* Sprung durch Teleport oder Sturz zählt nicht */X.lp[i]={x:q.x,z:q.z};}}
      if(seek)for(let i=0;i<NR;i++){if(s.r[i]!=='h')continue;const v=X.v[i],k=v>CFG.V_RUN?3:v>CFG.V_WALK?2:v>CFG.V_SNEAK?1:0;X.pt[i]-=dt;if(!k){X.pt[i]=Math.min(X.pt[i],.3);continue;}X.pt[i]=Math.min(X.pt[i],CFG.PING[k]);if(X.pt[i]>0)continue;
        X.pt[i]=CFG.PING[k];const q=posOf(ctx,i);if(q)loud(ctx,q,k,'');}
      if(s.nz.length){const t0=ctx.t-1.5;while(s.nz.length&&(s.nz[0].t<t0||s.nz.length>10))s.nz.shift();}
      /* Berühren */
      if(seek)for(let j=0;j<NR;j++){if(s.r[j]!=='h')continue;const q=posOf(ctx,j);if(!q)continue;
        for(let k=0;k<NR;k++){if(s.r[k]!=='s')continue;const o=posOf(ctx,k);if(o&&lvOf(o.y)===lvOf(q.y)&&Math.abs(o.y-q.y)<1.6&&hyp(o.x-q.x,o.z-q.z)<CFG.TOUCH){found(ctx,j,k);break;}}}
    },
    enter(ctx){document.body.classList.add('vs-on');L.view='top';L.sneak=false;L.vk='';L.tpT=0;L.lp=null;L.v=0;L.lastN=0;L.hear='';L.fellT=0;
      if(ctx.me>=0&&!ctx.isBot(ctx.me))applyView(ctx,true);drawHud(ctx,true);},
    leave(ctx){document.body.classList.remove('vs-on','vs-seek');blind(false);L.vk='';},
    local(ctx,dt){
      if(ctx.me<0||ctx.isBot(ctx.me)){drawHud(ctx);return;}
      const role=myRole(ctx),hide=ctx.t<CFG.HIDE;
      document.body.classList.toggle('vs-seek',role==='s');
      /* Sucher im Vorsprung: Augen zu */
      if(role==='s'&&hide){P.root=Math.max(P.root||0,.2);blind(true,'Augen zu! Die anderen verstecken sich.<b>'+Math.max(1,Math.ceil(CFG.HIDE-ctx.t))+'</b>');}else blind(false);
      if(L.tpT>0)L.tpT=Math.max(0,L.tpT-dt);
      /* Gefallen? */
      if(L.fellT>0)L.fellT-=dt;
      const fk=fellKind(P.x,P.z,P.y);if(fk&&L.fellT<=0){if(fk==='water'&&role==='h'&&!hide){ctx.act('wa');L.loudT=.9;}   /* Platsch ist laut */
        L.fellT=.5;P.x=START.x+rnd(-1,1);P.z=START.z+rnd(-1,1);P.y=EGY;P.vy=0;P.kx=P.kz=0;G.toast(FELL[fk]);G.beep(fk==='lava'?180:300,.25,'sawtooth',.04,-80);}
      /* Schleichen */
      if(L.sneak&&role==='h'){G.MOD.pSpeed*=CFG.SNEAK;}else if(L.sneak&&role!=='h')L.sneak=false;
      /* eigenes Tempo (für die Laut-Anzeige) */
      L.vT-=dt;if(L.vT<=0){L.vT=.25;if(L.lp)L.v=hyp(P.x-L.lp.x,P.z-L.lp.z)/.25;if(L.v>9.5)L.v=0;L.lp={x:P.x,z:P.z};}
      /* Springen ist laut */
      if(role==='h'&&!hide&&L.jg&&!P.ground&&P.vy>4){ctx.act('jp');L.loudT=.9;}L.jg=!!P.ground;
      if(L.loudT>0)L.loudT-=dt;L.vol=L.loudT>0?3:L.v>CFG.V_RUN?3:L.v>CFG.V_WALK?2:L.v>CFG.V_SNEAK?1:0;
      /* Sucher hört Geräusche */
      if(role==='s'&&!hide){for(const g of ctx.s.nz||[]){if(g.n<=L.lastN)continue;L.lastN=g.n;const d=hyp(g.x-P.x,g.z-P.z,(g.y-P.y)*1.5);if(d>CFG.HEAR[g.k])continue;
          const v=clamp(1-d/CFG.HEAR[g.k],.15,1);G.noise(.06,.05*v,g.k===3?700:g.k===2?420:300);
          L.hear=(g.w==='j'?'Ein Sprung ':g.w==='w'?'Platsch! ':g.k===3?'Jemand rennt ':g.k===2?'Schritte ':'Leises Tapsen ')+dirTxt(g.x,g.z)+(d<6?' (ganz nah)':'');L.hearT=1.6;}}
      if(L.hearT>0){L.hearT-=dt;if(L.hearT<=0)L.hear='';}
      applyView(ctx);caveCam();drawHud(ctx);},
    onEv(ctx,ev){const R=SH.rahmen&&!SH.rahmen.quick?SH.rahmen:null;
      if(ev.k==='found'){const nm=nameOf(ctx,ev.i);
        if(ev.i===ctx.me){G.banner('Gefunden! Jetzt suchst du mit.');G.beep(330,.3,'sawtooth',.05,-60);L.vk='';L.sneak=false;}
        else{G.toast(nm+' wurde gefunden!');if(ev.by===ctx.me){if(R)R.pop('+1','gold');G.beep(880,.12,'square',.05);}}
        const q=posOf(ctx,ev.i);if(q)G.puff(q.x,q.y+1.2,q.z,[1,.85,.2],16);}
      else if(ev.k==='go'){const r=myRole(ctx);if(R)R.num(r==='s'?'Such!':'Psst!','go');else G.banner(r==='s'?'Such sie!':'Der Sucher kommt!');G.beep(520,.2,'square',.05);}
      else if(ev.k==='tp'){G.puff(ev.x,(ev.y||0)+1,ev.z,[.6,.4,1],14);}},
    where(ctx,i){const q=posOf(ctx,i);if(!q)return null;let hide=false;
      if(ctx.me>=0&&myRole(ctx)==='s'&&roleOf(ctx,i)==='h'){hide=!(hyp(q.x-P.x,q.z-P.z)<18&&los({x:P.x,z:P.z,y:P.y},q)&&!inBush(q));}
      return{x:q.x,y:q.y,z:q.z,hide};},
    end(ctx){score(ctx);return ctx.s.sc;},
    reward(ctx,res,me){try{if(ctx.me<0||PT.auto)return;const s=ctx.s,d=D(),sk=ctx.st.sk,day=today();d.games++;if(d.day!==day){d.day=day;d.dayN=0;}
      let c=0,txt='';
      if(me===sk){d.seek++;c=s.fc*CFG.SEEK_COIN;txt=s.fc?'Sucher: '+s.fc+' gefunden':'';}
      else{const mine=s.f[me]<0?1e9:s.f[me];/* Platz unter den 4 Versteckern nach Zeit bis gefunden */
        const others=[0,1,2,3,4].filter(i=>i!==sk&&i!==me).map(i=>s.f[i]<0?1e9:s.f[i]);const place=others.filter(v=>v>mine).length;
        c=CFG.COINS[Math.min(3,place)]||0;txt='Verstecker-Platz '+(place+1);if(s.f[me]<0){d.hidden++;}else d.found++;if(s.f[me]<0||s.f[me]>d.best)d.best=s.f[me]<0?CFG.SEEK:s.f[me];
        try{const A=SH.album;if(A&&s.f[me]<0)A.give('vs_hid');}catch(e){}}
      if(c>0&&d.dayN<CFG.PER_DAY){d.dayN++;const c0=G.S.coins;G.addCoins(c);const got=G.S.coins-c0;ctx.resExtra='<p class="rew">'+G.esc(txt)+': +'+G.fmt(c)+' Münzen'+(got<c?' (deine Tasche ist voll, nur '+G.fmt(Math.max(0,got))+' passten rein)':'')+'</p>';}
      else if(c>0)ctx.resExtra='<p class="rew" style="color:#ffd24a">'+G.esc(txt)+'. Heute gab es schon '+CFG.PER_DAY+'-mal Versteck-Münzen.</p>';
      G.save();}catch(e){err(e);}},
    render(ctx,m,mt){
      drawBushes(m);
      const s=ctx.s;if(!s.r)return;
      /* Teleport-Felder leuchten */
      const pu=.5+.5*Math.sin(G.time*3);for(let k=0;k<2;k++){const t=TP[k];mt.box(null,t.x-.9,t.y+.08,t.z+.4,t.x+.9,t.y+.1+pu*.3,t.z+2.6,k?C.pad2:C.pad1,.35);}
      for(let i=0;i<NR;i++){const q=s.p&&s.p[i];if(!q||!isB(ctx,i))continue;const sk=s.r[i]==='s',w=q.w||0;
        if(i===4)PT.drawZ(m,q.x,q.y,q.z,q.yaw,{walk:w,hat:sk?C.red:[.3,.3,.32]});
        else PT.drawBot(m,i,q.x,q.y,q.z,q.yaw,{walk:w,la:sk?-1.5:undefined,ra:sk?-1.5:undefined});}
      /* rote Markierung über allen Suchern (auch echten Mitspielern) */
      for(let i=0;i<NR;i++){if(s.r[i]!=='s'||(i===ctx.me&&!(G.CAMK&&G.CAMK.ov)))continue;const q=posOf(ctx,i);if(!q)continue;const h=q.y+2.65+Math.sin(G.time*4+i)*.08;
        m.box(null,q.x-.16,h,q.z-.16,q.x+.16,h+.32,q.z+.16,C.red);m.box(null,q.x-.06,h+.4,q.z-.06,q.x+.06,h+.52,q.z+.06,C.red);}
      /* Geräusch-Ringe: nur Sucher sehen sie, nur in ihrer Nähe */
      if(ctx.me>=0&&myRole(ctx)==='s')for(const g of s.nz||[]){const age=ctx.t-g.t;if(age<0||age>1)continue;if(hyp(g.x-P.x,g.z-P.z,(g.y-P.y)*1.5)>CFG.HEAR[g.k])continue;
        const col=g.k===3?[1,.45,.2]:g.k===2?[1,.9,.3]:[.75,.9,1];for(let k=0;k<2;k++){const r=.5+age*(g.k===3?3.2:g.k===2?2.2:1.4)+k*.7;
          for(const y of[g.y+.12,g.y+WH+.35])PT.ring(mt,g.x,g.z,r,col,y);}}}
  };
  PT.add(GAME);

  /* ================= Licht in der Höhle ================= */
  HOOK.update.push(()=>{if(!onIsle()||P.y>=2.5||!inArea(P.x,P.z))return;const Mo=G.MOD;for(let j=0;j<3;j++)Mo.light[j]*=.65;Mo.fog[0]=Math.min(Mo.fog[0],14);Mo.fog[1]=Math.min(Mo.fog[1],52);
    Mo.sky[0]*=.25;Mo.sky[1]*=.25;Mo.sky[2]*=.3;});
  /* Tasten: V Sicht, C Schleichen, 1 und 2 Teleport (nur in diesem Spiel; sonst sind 1 bis 9 Fähigkeiten) */
  document.addEventListener('keydown',e=>{const ctx=PT.ctx;if(!ctx||ctx.id!=='zversteck'||PT.phase!=='play'||G.state!=='play'||e.repeat)return;
    const a={KeyV:'vw',KeyC:'sn',KeyX:'sn',Digit1:'t1',Digit2:'t2'}[e.code];if(!a)return;e.preventDefault();e.stopPropagation();
    if(a==='vw')toggleView(ctx);else if(a==='sn')toggleSneak(ctx);else teleport(ctx,a==='t1'?0:1);},true);

  /* ================= Sticker und Erfolge ================= */
  try{const A=SH.album;if(A&&A.def){A.def('vs_hid','Unsichtbar','#5a7d3a',false,'Party');}}catch(e){err(e);}
  if(G.achDef){
    G.achDef('vs_hid1','Meister-Versteck','Bleib bei Zombie-Verstecken bis zum Schluss unentdeckt',()=>D().hidden>=1,2);
    G.achDef('vs_seek','Spürnase','Spiele 5-mal Zombie-Verstecken als Sucher',()=>D().seek>=5,2);
  }

  const cur=()=>{const c=PT.ctx;return c&&c.id==='zversteck'?c:null;};
  G.shared.verstecken={CFG,GAME,EG,CV,X0,Z0,CS,N,AREA,START,TP,SPOTS,data:D,floorAt,fellKind,path,nodeOf,nodePos,los,nextSeeker:null,
    get match(){return cur();},get local(){return L;},
    role(i){const c=cur();return c?roleOf(c,i):null;},pos(i){const c=cur();return c?posOf(c,i):null;},
    /* Test: Verstecker j als gefunden zählen */
    find(j,by){const c=cur();if(c&&c.host)found(c,j,by==null?c.st.sk:by);},
    walkable(lv,c,r){return !!walk[lv*NN+r*N+c];},
    reach(){const a=nodeOf(START.x,START.z,EGY);bfs(a,null);let n=0,tot=0;for(let i=0;i<2*NN;i++)if(walk[i]){tot++;if(seen[i]===mark)n++;}return{n,tot};},
    teleport(k){const c=cur();if(c)teleport(c,k);},toggleView(){const c=cur();if(c)toggleView(c);},toggleSneak(){const c=cur();if(c)toggleSneak(c);}};
});
