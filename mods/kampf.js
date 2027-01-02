/* Gemeinsames für Panzerschlacht (46) und Wasserpistole (56), Wunsch von teejay, Zettel vom 2.1. (wuensche-teejay-2-1/):
   Einstellungen (Teams, Herzen, Schaden, Spieler), Farben, Team-Wahl, Startplätze, Liste links mit den Herzen, Plätze, Ergebnis.
   Stand im Spiel (ctx.s): h Herzen, c Farbe, t Team (oder fehlt bei „Alle gegen alle“), k abgeschossen, o wann raus (-1 = noch drin).
   ctx.st.o = gewählte Einstellungen, ctx.st.sp = Startplatz je Spieler. Für Tests: G.shared.kampf */
MVZ.mod('kampf',function(G){
  'use strict';
  const SH=G.shared,hyp=Math.hypot,PT=SH.party;if(!PT)return;
  const COL=[['Lila','#9b4de0'],['Blau','#2f7de8'],['Grün','#3fb54a'],['Gelb','#f7d02c'],['Orange','#ff8a1f'],['Rot','#e23a34'],['Türkis','#25c9c3'],['Rosa','#ff86c0']];   // die ersten 6 vom Erfinder, Türkis und Rosa für Spieler 7 und 8 (Vorschlag)
  const RGB=COL.map(c=>G.hex(c[1]));
  const TEAMC={2:[5,1],3:[5,3,1],4:[5,3,1,2]};   // Rot gegen Blau, Rot gegen Gelb gegen Blau (Zettel), dazu Grün
  const DMG={a:[1.5,1,.5],b:[2,1.5,1],c:[1,.5,.5],d:[3,2,1],e:[3,2,1.5]};   // Mitte, daneben, Rand
  const herz=v=>String(v).replace('.',',')+(v===1?' Herz':' Herzen');
  const human=(ctx,i)=>{const p=ctx.pl[i];return !!p&&(!p.bot||!!p.sim);};
  const alive=(ctx,i)=>!!ctx.s.h&&ctx.s.h[i]>0;
  const foe=(ctx,i,j)=>i!==j&&(!ctx.s.t||ctx.s.t[i]!==ctx.s.t[j]);
  const mixed=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)),t=a[i];a[i]=a[j];a[j]=t;}return a;};
  const tc=(ctx,t)=>TEAMC[ctx.st.o.vs][t];
  const nT=ctx=>ctx.s.t?ctx.st.o.vs:0;

  /* Startplätze: cells = [{x,z}], gibt Nummern zurück. spread: möglichst weit auseinander. teams: jedes Team steht zusammen */
  function spread(cells,n,first){const out=first?first.slice():[0];while(out.length<n){let b=-1,bd=-1;cells.forEach((c,i)=>{if(out.includes(i))return;const d=Math.min(...out.map(j=>hyp(cells[j].x-c.x,cells[j].z-c.z)));if(d>bd+1e-6){bd=d;b=i;}});if(b<0)break;out.push(b);}return out;}
  function teamCells(cells,nt,size){let a=0;cells.forEach((c,i)=>{if(c.x+c.z<cells[a].x+cells[a].z)a=i;});const seed=spread(cells,nt,[a]),used=new Set(seed),T=seed.map(i=>[i]);
    for(let k=1;k<size;k++)for(let t=0;t<nt;t++){let b=-1,bd=1e9;cells.forEach((c,i)=>{if(used.has(i))return;const d=hyp(c.x-cells[seed[t]].x,c.z-cells[seed[t]].z);if(d<bd){bd=d;b=i;}});used.add(b);T[t].push(b);}
    return T;}
  /* Neues Spiel: Teams, Farben, Herzen, Startplätze. o = {tm,vs,hp}, size = Spieler je Team, ffa = Nummern der Plätze bei „Alle gegen alle“ */
  function setup(ctx,cells,size,ffa){const s=ctx.s,o=ctx.st.o,n=ctx.pl.length;
    s.h=ctx.pl.map(()=>o.hp);s.k=ctx.pl.map(()=>0);s.o=ctx.pl.map(()=>-1);
    if(o.tm){const free=Array(o.vs).fill(size);s.t=ctx.pl.map((p,i)=>{let t=-1;if(human(ctx,i))t=free.findIndex(v=>v>0);else{const m=Math.max(...free);t=free.indexOf(m);}free[t]--;return t;});   // echte Spieler zuerst zusammen in Rot, umsteigen geht durch Antippen
      s.c=s.t.map(t=>TEAMC[o.vs][t]);const T=mixed(teamCells(cells,o.vs,size)),k=Array(o.vs).fill(0);ctx.st.sp=s.t.map(t=>T[t][k[t]++]);}
    else{s.t=null;s.c=mixed([...Array(n>6?8:6).keys()]).slice(0,n);ctx.st.sp=mixed(ffa.slice()).slice(0,n);}
    ctx.X.pk=ctx.pl.map(()=>0);}
  /* Farbe oder Team wählen (Gastgeber). move(i) setzt jemanden auf seinen neuen Startplatz */
  function pick(ctx,i,a,v,move){if(ctx.ph!=='intro'&&ctx.ph!=='count')return;const s=ctx.s,X=ctx.X,c=+v;if(c%1)return;
    if(a==='c'){if(s.t||!(c>=0&&c<(ctx.pl.length>6?8:6)))return;if(s.c[i]===c){X.pk[i]=1;return;}const j=s.c.indexOf(c);
      if(j>=0){if(human(ctx,j)&&X.pk[j]){ctx.fx({k:'taken',i});return;}s.c[j]=s.c[i];}s.c[i]=c;X.pk[i]=1;}   // wer zuerst wählt, behält die Farbe; Bots tauschen
    else if(a==='t'){if(!s.t||!(c>=0&&c<ctx.st.o.vs)||s.t[i]===c)return;const j=s.t.findIndex((t,q)=>t===c&&!human(ctx,q));if(j<0){ctx.fx({k:'full',i});return;}
      s.t[j]=s.t[i];s.t[i]=c;s.c[j]=s.c[i];s.c[i]=tc(ctx,c);const q=ctx.st.sp[i];ctx.st.sp[i]=ctx.st.sp[j];ctx.st.sp[j]=q;move(i);move(j);}}

  /* raus, Plätze, Punkte */
  function out(ctx,j,by){const s=ctx.s;s.h[j]=0;s.o[j]=s.o.filter(v=>v>=0).length;if(by>=0&&by!==j)s.k[by]++;ctx.fx({k:'out',j,i:by});}
  function sides(ctx){const s=ctx.s;return s.t?new Set(s.t.filter((t,i)=>s.h[i]>0)).size:s.h.filter(v=>v>0).length;}
  const tVal=(ctx,t)=>{const s=ctx.s;let h=0,o=-1;s.t.forEach((q,i)=>{if(q!==t)return;h+=s.h[i];o=Math.max(o,s.o[i]);});return h>0?1000+h:o;};
  const teamVals=ctx=>Array.from({length:nT(ctx)},(_,t)=>tVal(ctx,t));
  function ranks(ctx){const s=ctx.s;if(s.t){const v=teamVals(ctx);return s.t.map(t=>v.filter(x=>x>v[t]).length);}
    const v=s.h.map((h,i)=>h>0?1000+h:s.o[i]);return v.map(x=>v.filter(y=>y>x).length);}
  function score(ctx){const s=ctx.s,r=ranks(ctx);s.sc=ctx.pl.map((p,i)=>s.h[i]>0?100+s.h[i]*10:(5-r[i])*10);}
  const fmt=(v,i,ctx)=>{const k=ctx&&ctx.s&&ctx.s.k?ctx.s.k[i]:0;return(v>=100?herz((v-100)/10)+' übrig':'Platz '+Math.round(6-v/10))+(k?' · '+k+' abgeschossen':'');};
  function resHtml(ctx,r){const s=ctx.s;if(!s.t)return'';const v=teamVals(ctx),mx=Math.max(...v),w=v.map((x,t)=>x===mx?t:-1).filter(t=>t>=0),me=ctx.me>=0?s.t[ctx.me]:-1,won=w.includes(me),size=ctx.pl.length/v.length;
    const ord=v.map((x,t)=>t).sort((a,b)=>v[b]-v[a]),best=s.k.indexOf(Math.max(...s.k));
    return'<h2>'+(w.length>1?'Unentschieden!':won?'Dein Team gewinnt!':'Team '+COL[tc(ctx,w[0])][0]+' gewinnt!')+'</h2><table>'+ord.map(t=>{const nm=ctx.pl.map((p,i)=>s.t[i]===t&&human(ctx,i)?(i===ctx.me?'Du':p.name):'').filter(Boolean),l=s.t.filter((q,i)=>q===t&&s.h[i]>0).length;
      return'<tr class="'+(v[t]===mx?'first':'')+(t===me?' me':'')+'"><td class="n">'+(v.filter(x=>x>v[t]).length+1)+'.</td><td><span class="chip" style="--c:'+COL[tc(ctx,t)][1]+'"><i></i>Team '+COL[tc(ctx,t)][0]+(nm.length?' ('+G.esc(nm.join(', '))+')':'')+'</span></td><td>'+(l?l+' von '+size+' übrig':'alle raus')+'</td></tr>';}).join('')+'</table>'+
      '<p class="ds">'+(ctx.me>=0?'Du hast '+s.k[ctx.me]+' abgeschossen. ':'')+(s.k[best]>0?'Am meisten: '+G.esc(best===ctx.me?'Du':nameOf(ctx,best))+' ('+s.k[best]+')':'')+'</p>';}
  const nameOf=(ctx,i)=>i===ctx.me?'du':human(ctx,i)?ctx.pl[i].name:ctx.s.t?ctx.pl[i].name.replace(/^Zombie /,''):COL[ctx.s.c[i]][0];

  /* Liste links wie auf dem Zettel: Name und Herzen, ab 7 Herzen kleinere Punkte. Ab 10 Spielern stehen die anderen Teams in je einer Zeile */
  const dots=(v,n,x)=>{let d='';for(let k=0;k<n;k++){const f=v-k;d+='<i class="'+(f>=1?'f':f>0?'v':'')+'"></i>';}return'<span class="'+(n>6?'s':'')+(x||'')+'">'+d+'</span>';};
  function list(ctx){const s=ctx.s,ph=ctx.ph,pk=ph==='intro'||ph==='count',hp=ctx.st.o.hp,key=G.touch?'':' (Taste 1 bis ';if(!s.h)return'';let h='';
    if(pk){if(s.t){h='<div class="pzL pick">'+(ctx.me>=0?'<div class="pzH">Dein Team'+(key&&key+ctx.st.o.vs+')')+'</div>':'');
        for(let t=0;t<ctx.st.o.vs;t++){const c=tc(ctx,t),me=s.t[ctx.me]===t,nm=ctx.pl.map((p,i)=>s.t[i]===t&&human(ctx,i)?(i===ctx.me?'du':G.esc(p.name)):'').filter(Boolean);
          h+='<button type="button" data-pa="t:'+t+'" class="pzR'+(me?' me':'')+'" style="--c:'+COL[c][1]+'"><b>'+(key?'<u>'+(t+1)+'</u> ':'')+COL[c][0]+(nm.length?': '+nm.join(', '):'')+'</b></button>';}}
      else{const n=ctx.pl.length>6?8:6;h='<div class="pzL pick'+(n>6?' p8':'')+'">'+(ctx.me>=0?'<div class="pzH">Deine Farbe'+(key&&key+n+')')+'</div>':'');
        for(let c=0;c<n;c++){const i=s.c.indexOf(c),me=i>=0&&i===ctx.me;h+='<button type="button" data-pa="c:'+c+'" class="pzR'+(me?' me':'')+'" style="--c:'+COL[c][1]+'"><b>'+(key?'<u>'+(c+1)+'</u> ':'')+COL[c][0]+(me?' = du':'')+'</b></button>';}}
      return h+'</div>';}
    const big=s.t&&ctx.pl.length>9,ord=ctx.pl.map((p,i)=>i);if(s.t)ord.sort((a,b)=>(s.t[a]!==s.t[ctx.me])-(s.t[b]!==s.t[ctx.me])||s.t[a]-s.t[b]||a-b);else ord.sort((a,b)=>s.c[a]-s.c[b]);
    h='<div class="pzL'+(ctx.pl.length>6?' many':'')+'">';
    for(const i of ord){if(big&&s.t[i]!==s.t[Math.max(0,ctx.me)])continue;const v=s.h[i];h+='<div class="pzR'+(i===ctx.me?' me':'')+(v<=0?' out':'')+'" style="--c:'+COL[s.c[i]][1]+'"><b>'+G.esc(nameOf(ctx,i))+'</b>'+dots(v,hp)+(v<=0?'<em>raus</em>':'')+'</div>';}
    if(big)for(let t=0;t<ctx.st.o.vs;t++){if(t===s.t[Math.max(0,ctx.me)])continue;const a=s.t.map((q,i)=>q===t?s.h[i]:null).filter(x=>x!=null),l=a.filter(x=>x>0).length,c=tc(ctx,t);
      h+='<div class="pzR'+(l?'':' out')+'" style="--c:'+COL[c][1]+'"><b>'+COL[c][0]+'</b>'+(l?'<span class="tx">noch '+l+' von '+a.length+'</span>':'<span class="tx">&nbsp;</span><em>raus</em>')+'</div>';}
    return h+'</div>';}
  /* Herz-Punkte über einem Gegner (b: Matrix zur Kamera gedreht) */
  function dots3(m,b,h,hp,c){const w=Math.min(.34,2.3/hp),r=w*.41;for(let k=0;k<hp;k++){const f=h-k,x=(k-(hp-1)/2)*w;m.box(b,x-r,-r,-.03,x+r,r,.03,[.13,.13,.15]);if(f>0)m.box(b,x-r*.78,-r*.78,.02,f>=1?x+r*.78:x,r*.78,.06,c);}}

  /* Bausteine für die Einstellungen */
  const H='<span class="hz"></span>';
  const OPT={
    time:{k:'tm0',n:'Rundendauer',d:180,v:[60,90,120,150,180,210,240,270,300].map(t=>[t,Math.floor(t/60)+':'+(t%60?'30':'00')])},
    teams:{k:'tm',n:'Wer gegen wen',d:0,v:[[0,'Alle gegen alle'],[1,'Teams']]},
    vs:(sz,l)=>({k:'vs',n:'Teams',d:2,show:o=>!!o.tm,v:l.map(n=>[n,Array(n).fill(sz).join(' gegen ')+(TEAMC[n]?' ('+TEAMC[n].map(c=>COL[c][0]).join(', ')+')':'')])}),
    size:l=>({k:'sz',n:'Karten-Größe',d:'n',v:l.map(k=>[k,{k:'Klein',n:'Normal',g:'Groß'}[k]])}),
    dmg:l=>({k:'dm',n:'Schaden je Treffer',d:'a',html:t=>t+H,v:l.map(k=>[k,{a:'0,5 bis 1,5',b:'1 bis 2',c:'0,5 bis 1',d:'1 bis 3',e:'1,5 bis 3'}[k]])}),
    hp:l=>({k:'hp',n:'Herzen',d:5,html:t=>t+H,v:l.map(k=>[k,String(k)])}),
    num:(l,d)=>({k:'n',n:'Spieler',d,show:o=>!o.tm,v:l.map(k=>[k,String(k)])})
  };
  /* kurze Zeile für die Anleitung, damit auch Gäste sehen, was gewählt ist */
  function optTxt(ctx){const o=ctx.st.o;if(!o)return'';return ctx.def.opts.filter(q=>!q.show||q.show(o)).map(q=>{const e=q.v.find(x=>x[0]===o[q.k]);if(!e)return'';return q.k==='hp'?e[1]+' Herzen':q.k==='dm'?'Schaden '+e[1]:q.k==='sz'?'Karte '+e[1]:q.k==='n'?e[1]+' Spieler':q.k==='tm'&&o.tm?'':q.k==='sk'?'Zombies: '+e[1]:e[1];}).filter(Boolean).join(' · ');}

  G.css(`
body.pz-on #ptOv .gm{left:0;right:0;top:0;bottom:0;width:auto;transform:none;pointer-events:none}
body.pz-on #ptOv .bar .chip,body.pz-on #ptOv .card .pls,body.pz-on #ptOv .hint{display:none}
body.pz-on #hotbar,body.pz-on #stam,body.pz-on #tSchlag,body.pz-on #tDL,body.pz-on #tDR{display:none!important}
body.pz-on:not(.wp-on) #tJump{display:none!important}
#ptOv .pzL{position:absolute;left:12px;top:64px;display:flex;flex-direction:column;gap:3px}
#ptOv .pzH{font-size:14px;color:#ffd24a;text-shadow:0 1px 3px #000;margin-bottom:2px}
#ptOv .pzR{position:relative;display:flex;align-items:center;gap:8px;min-height:0;padding:4px 9px;border-radius:9px;border:0;border-left:6px solid var(--c);background:rgba(20,14,32,.8);font:700 14px var(--f-body,system-ui);color:#fff;text-align:left}
#ptOv .pzR b{min-width:64px;max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ptOv .pzR span{display:flex;gap:4px}#ptOv .pzR span.s{gap:2px}
#ptOv .pzR i{width:14px;height:14px;border-radius:50%;border:2px solid var(--c);box-sizing:border-box}
#ptOv .pzR .s i{width:9px;height:9px;border-width:1.5px}
#ptOv .pzR i.f{background:var(--c)}#ptOv .pzR i.v{background:linear-gradient(90deg,var(--c) 50%,transparent 50%)}
#ptOv .pzR.me{outline:2px solid #fff;background:rgba(60,46,90,.94)}
#ptOv .pzR.out{opacity:.6}#ptOv .pzR em{position:absolute;right:12px;font-style:normal;color:#fff;background:#0b0f0c;border-radius:6px;padding:0 10px}
#ptOv .pick .pzR{pointer-events:auto;cursor:pointer;min-height:42px;font-size:15px}#ptOv .pick .pzR b{min-width:104px;max-width:190px}
#ptOv .pick .pzR u{opacity:.6;text-decoration:none}
#ptOv .pick .pzR{background:linear-gradient(90deg,var(--c) 0 26px,rgba(20,14,32,.88) 26px);border-left-width:0;padding-left:36px}
#ptOv .pzG{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);width:150px;height:12px;border-radius:7px;background:rgba(20,14,32,.8);border:2px solid #0b0f0c;overflow:hidden}
#ptOv .pzG i{display:block;height:100%;width:0;background:#ff8a1f}#ptOv .pzG.ok i{background:#8fe870}
#ptOv .pzO{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);background:rgba(20,14,32,.88);border-radius:10px;padding:6px 14px;font-size:15px}
body.touch #ptOv .pzL{left:8px;top:44px;gap:2px}body.touch #ptOv .pzL .pzR{padding:2px 7px;font-size:12px;gap:5px}body.touch #ptOv .pzL:not(.pick) .pzR b{min-width:46px;max-width:64px}
body.touch #ptOv .pzL:not(.pick) .pzR i{width:11px;height:11px}body.touch #ptOv .pzL:not(.pick) .pzR .s i{width:7px;height:7px;border-width:1px}
body.touch #ptOv .pzL.many .pzR{padding:0 7px;font-size:11.5px}
body.touch #ptOv .pick .pzR{min-height:38px;padding-left:34px;font-size:13.5px}body.touch #ptOv .pick .pzR b{min-width:92px;max-width:110px}
body.touch #ptOv .p8 .pzR{min-height:32px}
body.touch #ptOv .pzG{width:110px;bottom:14px}
#ptWin .hz{display:inline-block;width:11px;height:11px;border-radius:50%;background:#e23a34;border:1.5px solid rgba(0,0,0,.45);box-sizing:border-box;margin-left:5px;vertical-align:-1px}
@media (max-width:900px){body.pz-pick #ptOv .card{left:auto;right:10px;transform:translateY(-50%);width:min(560px,calc(100vw - 180px));box-sizing:border-box}}
@media (max-height:400px){body.touch #ptOv .pick .pzR{min-height:34px}body.touch #ptOv .p8 .pzR{min-height:31px}}
`);
  SH.kampf={COL,RGB,TEAMC,DMG,OPT,herz,human,alive,foe,mixed,spread,teamCells,setup,pick,out,sides,ranks,score,fmt,resHtml,nameOf,list,dots3,optTxt};
});
