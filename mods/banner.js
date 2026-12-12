/* Eigenes Wappen: Im Lager steht ein Fahnenmast. Antippen öffnet einen Pixel-Maler (12 × 12 Felder, 12 Farben).
   Die Fahne weht dann im Lager jeder Welt. Farben, Größe und Vorlagen sind Vorschläge. Für Tests: G.shared.banner */
MVZ.mod('banner',function(G){
  'use strict';
  const {HOOK,M,P}=G;
  const N=12;
  const PAL=['#f4f4f4','#1d1d1d','#d63a2f','#f08a24','#f4c430','#58b03c','#1f7a3a','#3f7fd8','#1b3f8a','#8e44ad','#8a5a2c','#e78fb3'];
  const rgb=PAL.map(h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255));
  const blank=()=>'7'.repeat(N*N);
  // Vorlagen (eigene einfache Formen): Zeichen = Farbnummer in hex, '.' = Hintergrund
  const TPL={
    Schwert:['......0.....','.....000....','.....000....','.....000....','.....000....','.....000....','.....000....','...4444444..','......a.....','......a.....','.....444....','............'],
    Herz:['............','..22....22..','.2222..2222.','.2222222222.','.2222222222.','.2222222222.','..22222222..','...222222...','....2222....','.....22.....','............','............'],
    Stern:['............','.....44.....','.....44.....','....4444....','44444444444.','.444444444..','..4444444...','..444..444..','.444....444.','.44......44.','............','............'],
    Schild:['............','.0000000000.','.0222222220.','.0222442220.','.0224444220.','.0222442220.','.0222442220.','..02222220..','...022220...','....0220....','.....00.....','............']};
  const data=()=>G.data('banner',{px:blank(),bg:7,painted:false});
  const pix=()=>{let s=data().px;if(typeof s!=='string'||s.length!==N*N)s=data().px=blank();return s;};
  let spot=null;
  const CANDS=[[25.5,64.5],[25.5,75.5],[23.5,62.5],[22.5,77.5],[20,60],[12,60],[6,62]];
  HOOK.solids.push((add,w)=>{spot=null;if(w>=6&&!(G.WORLDS[w]&&G.WORLDS[w].main))return;
    const freeAt=(x,z)=>{if(!G.inLager(x,z))return false;for(const s of G.solids){if(s.dead||s.top<.5)continue;if(x>s.x0-1.3&&x<s.x1+1.3&&z>s.z0-1.3&&z<s.z1+1.3)return false;}
      return Math.hypot(x-G.LAGER_SPAWN.x,z-G.LAGER_SPAWN.z)>2.5&&G.tileAt(x,z)!=='W';};
    let p=CANDS.find(c=>freeAt(c[0],c[1]));
    if(!p)for(let x=3;x<27&&!p;x+=1.5)for(let z=54;z<82&&!p;z+=1.5)if(freeAt(x,z))p=[x,z];
    if(!p)return;spot={x:p[0],z:p[1]};add(spot.x-.15,spot.z-.15,spot.x+.15,spot.z+.15,5.2,{});});
  const IT={id:'banner',x:-999,z:-999,r:1.8,txt:'Rechtsklick: Wappen malen',tt:'Antippen: Wappen malen',use(){open();}};
  HOOK.interact.push(()=>{if(spot){IT.x=spot.x;IT.z=spot.z;}else IT.x=IT.z=-999;return[IT];});

  /* ---------- Fahne zeichnen ---------- */
  HOOK.render.push(dyn=>{
    if(!spot||Math.abs(P.x-spot.x)>70||Math.abs(P.z-spot.z)>70)return;
    const y0=G.groundAt?G.groundAt(spot.x,spot.z):0,b=M.tr(spot.x,y0,spot.z);
    dyn.box(b,-.08,0,-.08,.08,5.3,.08,[.55,.38,.2]);dyn.box(b,-.14,5.3,-.14,.14,5.55,.14,[.95,.8,.25]);
    const s=pix(),c=.16,t=performance.now()/1000,top=5.2;
    for(let i=0;i<N;i++){const wv=Math.sin(t*3-i*.55)*.06*i/N;
      for(let j=0;j<N;j++){const k=parseInt(s[j*N+i],16),col=rgb[isNaN(k)?7:k];
        const x0=.08+i*c,y1=top-j*c;
        dyn.box(b,x0,y1-c,wv-.03,x0+c,y1,wv+.03,col);}}
  });

  /* ---------- Maler ---------- */
  G.css('#bnBox{position:fixed;inset:0;z-index:45;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center}'+
    '#bnBox .pn{background:#24302a;color:#fff;border-radius:14px;padding:14px;max-width:96vw;max-height:96vh;overflow:auto;font:600 14px system-ui,sans-serif}'+
    '#bnGrid{display:grid;grid-template-columns:repeat('+N+',1fr);width:min(72vw,360px);aspect-ratio:1;touch-action:none;border:3px solid #111;margin:8px auto}'+
    '#bnGrid div{border:1px solid rgba(0,0,0,.12)}#bnPal{display:flex;flex-wrap:wrap;gap:5px;justify-content:center;margin:6px 0}'+
    '#bnPal button{width:30px;height:30px;border-radius:50%;border:3px solid #333;cursor:pointer}#bnPal button.on{border-color:#fff;transform:scale(1.15)}'+
    '#bnBox .row{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:6px}#bnBox .row button{font:700 13px system-ui,sans-serif;padding:7px 10px;border-radius:8px;border:0;background:#3c4a3c;color:#fff;cursor:pointer}'+
    '#bnBox .row button.on{background:#e0a020;color:#222}#bnBox h3{margin:0 0 4px;text-align:center}');
  const box=document.createElement('div');box.id='bnBox';box.hidden=true;document.body.appendChild(box);
  let col=2,tool='pen',cells=[],down=false,isOpen=false,undo=null;
  function build(){
    box.innerHTML='<div class="pn"><h3>Dein Wappen</h3><div id="bnPal">'+PAL.map((h,i)=>'<button data-c="'+i+'" style="background:'+h+'"'+(i===col?' class="on"':'')+'></button>').join('')+'</div>'+
      '<div id="bnGrid"></div><div class="row"><button data-t="pen" class="on">Stift</button><button data-t="fill">Eimer</button><button data-a="undo">Zurück</button><button data-a="clear">Alles in dieser Farbe</button></div>'+
      '<div class="row">'+Object.keys(TPL).map(k=>'<button data-tpl="'+k+'">'+k+'</button>').join('')+'</div>'+
      '<div class="row"><button data-a="ok">Fertig</button></div></div>';
    const g=box.querySelector('#bnGrid');cells=[];for(let i=0;i<N*N;i++){const d=document.createElement('div');d.dataset.i=i;g.appendChild(d);cells.push(d);}
    paintAll();
    const at=e=>{const r=g.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)/r.width*N),y=Math.floor((e.clientY-r.top)/r.height*N);return(x<0||y<0||x>=N||y>=N)?-1:y*N+x;};
    g.addEventListener('pointerdown',e=>{const i=at(e);if(i<0)return;undo=pix();down=true;g.setPointerCapture(e.pointerId);if(tool==='fill')fill(i);else set(i);});
    g.addEventListener('pointermove',e=>{if(!down||tool!=='pen')return;const i=at(e);if(i>=0)set(i);});
    g.addEventListener('pointerup',()=>{down=false;});
  }
  function paintAll(){const s=pix();for(let i=0;i<N*N;i++){const k=parseInt(s[i],16);cells[i].style.background=PAL[isNaN(k)?7:k];}}
  function put(s){const d=data();d.px=s;d.painted=true;paintAll();}
  function set(i){const s=pix();if(parseInt(s[i],16)===col)return;put(s.slice(0,i)+col.toString(16)+s.slice(i+1));}
  function fill(i){const s=pix().split(''),from=s[i],to=col.toString(16);if(from===to)return;const st=[i];
    while(st.length){const k=st.pop();if(s[k]!==from)continue;s[k]=to;const x=k%N,y=(k-x)/N;if(x>0)st.push(k-1);if(x<N-1)st.push(k+1);if(y>0)st.push(k-N);if(y<N-1)st.push(k+N);}put(s.join(''));}
  box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
    if(b.dataset.c!==undefined){col=+b.dataset.c;box.querySelectorAll('#bnPal button').forEach(x=>x.classList.toggle('on',x===b));}
    else if(b.dataset.t){tool=b.dataset.t;box.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('on',x===b));}
    else if(b.dataset.tpl){undo=pix();const T=TPL[b.dataset.tpl],bgc=parseInt(pix()[0],16);let s='';for(const row of T)for(const ch of row)s+=ch==='.'?(isNaN(bgc)?'7':bgc.toString(16)):ch;put(s);}
    else if(b.dataset.a==='undo'){if(undo){const u=undo;undo=null;put(u);}}
    else if(b.dataset.a==='clear'){undo=pix();put(col.toString(16).repeat(N*N));}
    else if(b.dataset.a==='ok')close();});
  function open(){if(isOpen)return;isOpen=true;build();box.hidden=false;if(G.state==='play')G.setState('modal');}
  function close(){if(!isOpen)return;isOpen=false;box.hidden=true;G.save();if(G.state==='modal')G.setState('play');G.toast('Deine Fahne weht jetzt im Lager.');}
  addEventListener('keydown',e=>{if(isOpen&&e.code==='Escape'){close();e.preventDefault();}});
  if(G.achDef)G.achDef('bn_paint','Wappenmaler','Mal dein eigenes Wappen für die Fahne im Lager',()=>data().painted,1);
  G.shared.banner={N,PAL,TPL,data,open,close,get spot(){return spot;},get isOpen(){return isOpen;},
    dataURL(sz){const c=document.createElement('canvas');sz=sz||48;c.width=c.height=sz;const x=c.getContext('2d'),s=pix(),q=sz/N;
      for(let i=0;i<N*N;i++){const k=parseInt(s[i],16);x.fillStyle=PAL[isNaN(k)?7:k];x.fillRect((i%N)*q,Math.floor(i/N)*q,q+.5,q+.5);}return c.toDataURL();}};
});
