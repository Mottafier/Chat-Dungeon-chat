/* Chat Dungeon: the Drops tab (Mott 2026-11-30). Every Drop is a jar of your own: clicks pour Power in (hold to keep
   pouring), and when YOUR jar is full you are shown three things and send one of them into the dungeon.
   For the Enemy jar those are three enemies other people made (their sprite, the words they were made from, who made
   them): one Weak, one Normal, one Tough, and nothing says which is which.
   Loaded by the streamer page (404.html), which hands over its helpers as window.CDX and passes every jar answer on
   (CDDROPS.take). Nothing changes until the database answers with solo:true (its "Drops" section), or the page is
   opened with ?drops=demo (pretend, nothing saved): until then the page's older shared jars stay.
   Database (all answers are meter_status's json):
     meter_status / meter_chip -> {solo:true, chip, meters:{<action>:{pool,goal}}, offers:{<action>:<offer id>}, points, ...}
                                  meter_chip adds offer:{action,id,cards:[...]} when the click filled the jar
     drop_offer(q_code,q_name,q_token,q_action) -> {action,id,cards:[{sprite,text,by} | {name,text,icon,sprite?}]}
     drop_pick(q_code,q_name,q_token,q_action,q_offer,q_pick) -> meter_status's json + request (the row to follow)
   A card never carries its tier. */
(function(root){
  'use strict';
  var SRC=document.currentScript&&document.currentScript.src||'/drops.js';
  if(!root.CDX){ document.addEventListener('cdx',function go(){ document.removeEventListener('cdx',go); var sc=document.createElement('script'); sc.src=SRC; document.head.appendChild(sc); }); return; }
  if(root.CDDROPS) return;
  var VER=(SRC.match(/[?&]v=([\w.-]+)/)||[0,'1'])[1], BASE=SRC.replace(/drops\.js.*$/,'');
  (function(){ var l=document.createElement('link'); l.rel='stylesheet'; l.href=BASE+'drops.css?v='+VER; document.head.appendChild(l); })();

  var X=root.CDX, DEMO=/[?&]drops=demo\b/.test(location.search);
  var still=root.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var pacts=document.getElementById('pacts'), pstore=document.getElementById('pstore'); if(!pacts||!pstore) return;
  var KINDS=[['random_enemy','enemy','Enemy'],['random_item','item','Item']];
  var S={on:false,chip:5,m:{},offers:{},cards:{},q:{},out:null,pick:null,busy:false,z:3,shown:{}};
  var el={root:null,jars:null,pick:null,j:{}};
  function esc(t){ return X.esc(t); }
  function anim(n,frames,opt){ if(!n) return Promise.resolve(); if(still||!n.animate){ return Promise.resolve(); } try{ var a=n.animate(frames,opt); return a.finished?a.finished.catch(function(){}):new Promise(function(r){ setTimeout(r,(opt.duration||0)+(opt.delay||0)); }); }catch(e){ return Promise.resolve(); } }
  function wait(ms){ return new Promise(function(r){ setTimeout(r,still?0:ms); }); }

  /* ================================================================ the jar, one coarse pixel at a time
     26 x 31 coarse pixels. SPAN[y] = the first and last column of the glass on that row (the cork is its own piece). */
  var JW=26, JH=31, SPAN=[null,null,null,null,[6,19],[6,19],[7,18],[5,20],[3,22],[2,23]], y;
  for(y=10;y<=28;y++) SPAN[y]=[1,24]; SPAN[29]=[2,23]; SPAN[30]=[3,22];
  function glass(x,y){ var s=SPAN[y]; return !!s&&x>=s[0]&&x<=s[1]; }
  function edge(x,y){ return glass(x,y)&&!(glass(x-1,y)&&glass(x+1,y)&&glass(x,y-1)&&glass(x,y+1)); }
  var TOP=7, BOT=29;                               /* the liquid lives on rows TOP..BOT */
  function Jar(a){ this.a=a; this.level=0; this.shown=0; this.v=0; this.t=Math.random()*9; this.kick=0; this.drops=[]; this.bub=[]; this.hot=0; }
  Jar.prototype.paint=function(dt){ var g=this.g, x, y2, i, J=this;
    /* the level settles like a liquid: a spring with a little overshoot */
    if(still){ this.shown=this.level; this.v=0; } else { this.v+=(this.level-this.shown)*60*dt; this.v*=Math.pow(.0009,dt); this.shown+=this.v*dt; }
    this.t+=dt; this.kick*=Math.pow(.02,dt); this.hot*=Math.pow(.05,dt);
    var f=Math.max(0,Math.min(1.04,this.shown)), rows=(BOT-TOP+1)*f, surf=BOT+1-rows, amp=.55+this.kick*2.2;
    g.clearRect(0,0,JW,JH);
    for(y2=4;y2<JH;y2++) for(x=0;x<JW;x++){ if(!glass(x,y2)||edge(x,y2)) continue;
      var wave=f<=0?99:surf+Math.sin(x*.55+this.t*3.1)*amp*.5+Math.sin(x*.21-this.t*1.9)*amp*.5, d=y2-wave;
      if(y2>=TOP&&d>=0){ var k=(y2-TOP)/(BOT-TOP), c=d<1?'#fff6c2':d<2?'#ffe07a':k<.45?'#ffc93a':k<.75?'#f6a623':'#e2780f';
        if(this.hot>.05) c=d<1?'#ffffff':'#fff0a8'; g.fillStyle=c; }
      else g.fillStyle=y2<TOP?'rgba(150,200,230,.10)':'rgba(120,170,205,.13)';
      g.fillRect(x,y2,1,1); }
    /* bubbles rising in the liquid, drops falling in from the mouth */
    if(!still&&f>.08&&Math.random()<dt*(1.2+this.kick*10)) this.bub.push({x:4+Math.random()*18,y:BOT-1,s:5+Math.random()*6});
    for(i=this.bub.length-1;i>=0;i--){ var b=this.bub[i]; b.y-=b.s*dt; if(b.y<surf+1||!glass(Math.round(b.x),Math.round(b.y))){ this.bub.splice(i,1); continue; } g.fillStyle='rgba(255,250,210,.85)'; g.fillRect(Math.round(b.x),Math.round(b.y),1,1); }
    for(i=this.drops.length-1;i>=0;i--){ var p=this.drops[i]; p.v+=90*dt; p.y+=p.v*dt; if(p.y>=Math.max(TOP,surf)){ this.drops.splice(i,1); this.kick=Math.min(1,this.kick+.5); continue; } g.fillStyle='#ffe07a'; g.fillRect(p.x,Math.round(p.y),1,2); g.fillStyle='#fff6c2'; g.fillRect(p.x,Math.round(p.y),1,1); }
    return Math.abs(this.level-this.shown)>.002||Math.abs(this.v)>.01||this.kick>.02||this.hot>.05||this.drops.length>0||(f>.08&&!still);
  };
  /* the glass in front of everything in the jar: the black outline, the lit rim, two streaks of shine */
  function frontArt(){ var c=document.createElement('canvas'), g, x, y2; c.width=JW; c.height=JH; g=c.getContext('2d');
    for(y2=4;y2<JH;y2++) for(x=0;x<JW;x++){ if(!glass(x,y2)) continue;
      if(edge(x,y2)){ g.fillStyle='#0b0706'; g.fillRect(x,y2,1,1); continue; }
      var in1=edge(x-1,y2)||edge(x+1,y2)||edge(x,y2-1)||edge(x,y2+1);
      if(y2<=5){ g.fillStyle=y2===4?'rgba(225,245,255,.75)':'rgba(170,205,230,.5)'; g.fillRect(x,y2,1,1); }
      else if(in1&&(x<JW/2||y2<8)){ g.fillStyle='rgba(215,240,255,.45)'; g.fillRect(x,y2,1,1); }
      else if(in1){ g.fillStyle='rgba(0,0,0,.28)'; g.fillRect(x,y2,1,1); } }
    g.fillStyle='rgba(255,255,255,.7)'; g.fillRect(4,11,1,8); g.fillRect(5,10,1,3); g.fillStyle='rgba(255,255,255,.4)'; g.fillRect(4,21,1,3); g.fillRect(21,24,1,3);
    return c.toDataURL(); }
  function corkArt(){ var c=document.createElement('canvas'), g, x, y2, rows=[[10,15],[9,16],[9,16],[9,16],[8,17]]; c.width=JW; c.height=5; g=c.getContext('2d');
    for(y2=0;y2<5;y2++) for(x=rows[y2][0];x<=rows[y2][1];x++){ var out=x===rows[y2][0]||x===rows[y2][1]||y2===0;
      g.fillStyle=out?'#0b0706':y2===1?'#d9a066':(x+y2)%4===0?'#8a5a2b':'#b07a3c'; g.fillRect(x,y2,1,1); }
    return c.toDataURL(); }

  /* ================================================================ the page */
  function build(){ if(el.root) return;
    var d=document.createElement('div'); d.className='drops'; d.id='drops'; d.hidden=pacts.hidden;
    var h='<div class="dj-row">', front=frontArt(), cork=corkArt();
    KINDS.forEach(function(k){ h+='<button type="button" class="dj k-'+k[1]+'" data-a="'+k[0]+'" aria-label="'+k[2]+'">'
      +'<span class="dj-jar"><canvas class="dj-liq" width="'+JW+'" height="'+JH+'" aria-hidden="true"></canvas><span class="dj-ico">'+X.pix(k[1],40)+'</span>'
      +'<img class="dj-glass" alt="" src="'+front+'"><img class="dj-cork" alt="" src="'+cork+'"></span>'
      +'<span class="dj-tag"><b class="dj-n">'+k[2]+'</b><span class="dj-c">'+X.sun+'<i>0</i><em>/0</em></span></span></button>'; });
    h+='</div><div class="dp" hidden></div>';
    d.innerHTML=h; pacts.parentNode.insertBefore(d,pacts.nextSibling);
    el.root=d; el.jars=d.querySelector('.dj-row'); el.pick=d.querySelector('.dp');
    [].forEach.call(d.querySelectorAll('.dj'),function(b){ var a=b.getAttribute('data-a'), J=new Jar(a); J.b=b; J.cv=b.querySelector('.dj-liq'); J.g=J.cv.getContext('2d'); J.n=b.querySelector('.dj-c i'); J.of=b.querySelector('.dj-c em'); el.j[a]=J; hold(b,a); });
    el.pick.addEventListener('click',function(e){ var c=e.target.closest&&e.target.closest('.dp-c'); if(c) choose(+c.getAttribute('data-i')); });
    /* the old buttons' place is ours: shown exactly when they would be */
    new MutationObserver(function(){ d.hidden=pacts.hidden; if(!d.hidden){ size(); run(); } }).observe(pacts,{attributes:true,attributeFilter:['hidden']});
    root.addEventListener('resize',size); if(root.ResizeObserver) new ResizeObserver(size).observe(d);
    size(); }
  /* the jars are drawn at a whole number of screen pixels per coarse pixel: as big as the room allows */
  function availH(){ var pts=el.root.closest('.points'); if(!pts) return 0; var cs=getComputedStyle(pts), used=0, n=0;
    /* wide layout (tabs and the Juice bar share one row, the store's children sit straight in the panel's grid): measure
       what is above and below us instead of adding every child, which counted that shared row twice and shrank the jars */
    if(cs.display==='grid'){ var pt=parseFloat(cs.paddingTop)||0, pb=parseFloat(cs.paddingBottom)||0, pl=pts.querySelector('.pline'),
      top=el.root.getBoundingClientRect().top-pts.getBoundingClientRect().top-pts.clientTop-pt, bot=pl&&pl.offsetHeight&&getComputedStyle(pl).position!=='absolute'?pl.offsetHeight+(parseFloat(cs.rowGap)||0):0;
      return pts.clientHeight-pt-pb-Math.max(0,top)-bot; }
    [].forEach.call(pts.children,function(c){ var st=getComputedStyle(c); if(c.hidden||st.display==='none'||st.position==='absolute') return; n++;
      if(c===pstore){ var n2=0; [].forEach.call(c.children,function(d){ if(d.hidden||getComputedStyle(d).display==='none') return; n2++; if(d!==el.root) used+=d.offsetHeight; }); used+=(parseFloat(st.rowGap)||0)*Math.max(0,n2-1); }
      else used+=c.offsetHeight; });
    used+=(parseFloat(cs.rowGap)||0)*Math.max(0,n-1);
    return pts.clientHeight-(parseFloat(cs.paddingTop)||0)-(parseFloat(cs.paddingBottom)||0)-used; }
  function size(){ if(!el.root||el.root.hidden) return; var phone=X.phone(), fixed=!phone&&root.matchMedia('(min-width:1000px)').matches&&!!el.root.closest('.points'), h, w=el.root.clientWidth, z;
    el.root.classList.toggle('fixed',fixed); h=fixed?Math.max(112,Math.min(320,availH()-2)):0; el.root.style.height=fixed?h+'px':''; if(!fixed) h=el.root.clientHeight;
    if(phone) z=3; else { z=Math.floor((h-44)/JH); z=Math.max(2,Math.min(4,z,Math.floor((w/4-24)/JW))); }
    if(z!==S.z||!el.root.style.getPropertyValue('--z')){ S.z=z; el.root.style.setProperty('--z',z); } }
  /* click = one pour; hold = keep pouring */
  function hold(b,a){ var t=0, iv=0, held=false;
    function stop(){ clearTimeout(t); clearInterval(iv); t=iv=0; }
    b.addEventListener('pointerdown',function(e){ if(e.button) return; held=false; stop(); t=setTimeout(function(){ held=true; pour(a); iv=setInterval(function(){ if(!pour(a)) stop(); },110); },320); });
    ['pointerup','pointerleave','pointercancel','blur'].forEach(function(n){ b.addEventListener(n,stop); });
    b.addEventListener('click',function(){ if(held){ held=false; return; } pour(a); }); }

  var raf=0, last=0;
  function run(){ if(raf||!el.root||el.root.hidden||!S.on) return; last=0; raf=requestAnimationFrame(frame); }
  function frame(now){ raf=0; if(!el.root||el.root.hidden||document.hidden) return; var dt=last?Math.min(.05,(now-last)/1000):.016, more=false, a; last=now;
    if(el.pick.hidden||el.root.classList.contains('swap')) for(a in el.j) if(el.j[a].paint(dt)) more=true;
    if(more) raf=requestAnimationFrame(frame); }

  function draw(){ if(!el.root) return; var poor=X.account&&X.pts.n<S.chip;
    KINDS.forEach(function(k){ var a=k[0], J=el.j[a], m=S.m[a]||{pool:0,goal:0}, full=!!S.offers[a];
      J.level=full?1:m.goal?Math.min(1,m.pool/m.goal):0;
      if(J.n.textContent!==String(m.pool)){ J.n.textContent=m.pool; } J.of.textContent='/'+m.goal;
      J.b.classList.toggle('poor',!!poor&&!full); J.b.classList.toggle('full',full); J.b.classList.toggle('some',m.pool>0); });
    run(); }

  /* ================================================================ pouring */
  function waiting(){ var n=0, a; for(a in S.q) n+=S.q[a]; return n; }
  function pour(a){ var J=el.j[a], m=S.m[a]; if(!J||!m||S.busy) return false;
    if(S.offers[a]){ open(a); return false; }
    if(!DEMO&&!X.account){ X.needAccount(function(){ pour(a); }); return false; }
    if(X.pts.n<S.chip){ X.once(J.b,'no',450); X.once(document.getElementById('dpmeter'),'shake',450); if(X.outOfPower) X.outOfPower(); return false; }
    var room=m.goal-m.pool-(0); if(m.goal&&room<=0) return false;
    S.q[a]=(S.q[a]||0)+1; if(X.meters) X.meters.stamp++;
    X.pts.n-=S.chip; m.pool+=S.chip; X.drawPoints(); draw();
    J.kick=Math.min(1,J.kick+.35); J.drops.push({x:10+Math.floor(Math.random()*6),y:5,v:10}); X.once(J.b,'pour',300); X.once(J.n.parentNode,'tick',300);
    if(!still&&X.fly){ if(X.phone()) X.burst(X.sun,J.b.querySelector('.dj-jar'),2); else X.fly(X.sun,document.getElementById('dpico'),J.b.querySelector('.dj-cork'),2); }
    flush(); return m.pool<m.goal; }
  function flush(){ if(S.out) return; var a=null, k; for(k in S.q) if(S.q[k]>0){ a=k; break; } if(!a) return;
    var n=Math.min(20,S.q[a]); S.q[a]-=n; S.out={a:a,n:n}; if(X.meters) X.meters.out=S.out;
    var again=function(ms){ S.out=null; if(X.meters) X.meters.out=null; S.q[a]=(S.q[a]||0)+n; setTimeout(flush,ms); };
    api.chip(a,n).then(function(r){ S.out=null; if(X.meters){ X.meters.out=null; X.meters.stamp++; }
      var left=r&&r.took!=null?Math.max(0,n-(r.took|0)):0; if(r&&r.offer) S.q[a]=0;
      if(X.meterIn&&!DEMO) X.meterIn(r,true); else take(r,true);
      if(r&&r.offer){ S.cards[a]=r.offer; filled(a); }
      setTimeout(flush,0); })
    .catch(function(err){ var e=String(err&&err.message||'');
      if(e==='slow down'){ again(200); return; }
      S.out=null; if(X.meters) X.meters.out=null; S.q={}; X.once(el.j[a].b,'no',450);
      if(e==='not enough points'&&X.outOfPower) X.outOfPower(); else X.pmsg(X.spendErr?X.spendErr(err):e,'bad');
      if(X.meterPoll) X.meterPoll(); X.myPoints(); }); }

  /* the page hands every jar answer here (CDDROPS.take): the jars as the server has them, with the clicks still on
     their way put back on top */
  function take(j,mine){ if(!j||typeof j!=='object'||!j.meters) return; if(!j.solo){ if(S.on){ S.on=false; mode(); } return; }
    var was=S.on; S.on=true; S.chip=(j.chip|0)||5; build();
    KINDS.forEach(function(k){ var m=j.meters[k[0]]; if(m) S.m[k[0]]={pool:m.pool|0,goal:m.goal|0}; });
    var a, n; for(a in S.q){ n=S.q[a]*S.chip; if(S.m[a]&&n){ S.m[a].pool+=n; X.pts.n=Math.max(0,X.pts.n-n); } }
    var of=j.offers||{}; KINDS.forEach(function(k){ var a2=k[0]; if(of[a2]){ if(S.offers[a2]!==of[a2]){ S.offers[a2]=of[a2]; if(S.cards[a2]&&S.cards[a2].id!==of[a2]) delete S.cards[a2]; } } else if(!(S.pick&&S.pick.a===a2&&S.busy)){ delete S.offers[a2]; delete S.cards[a2]; } });
    if(j.offer&&j.offer.action){ S.offers[j.offer.action]=j.offer.id; S.cards[j.offer.action]=j.offer; }
    if(!was) mode(); if(waiting()) X.drawPoints(); draw();
    /* a jar that was already full when the page opened: its three are waiting */
    if(!S.pick&&!S.busy&&!S.out) for(a in S.offers){ if(!S.shown[S.offers[a]]){ open(a); break; } } }
  function mode(){ document.documentElement.classList.toggle('dropson',S.on); if(S.on){ size(); run(); } }

  /* ================================================================ a full jar: the cork pops, the three come out */
  function filled(a){ var J=el.j[a]; S.busy=true; J.level=1; J.hot=1; J.kick=1; draw();
    var cork=J.b.querySelector('.dj-cork'); J.b.classList.add('pop');
    anim(J.b.querySelector('.dj-jar'),[{transform:'none'},{transform:'translateX(-3px) rotate(-2deg)'},{transform:'translateX(3px) rotate(2deg)'},{transform:'translateX(-2px) rotate(-1deg)'},{transform:'translateY(4px) scale(1.06,.92)'},{transform:'none'}],{duration:420});
    wait(330).then(function(){ if(!still&&X.burst) X.burst(X.sun,cork,6);
      return anim(cork,[{transform:'none',opacity:1},{transform:'translate(14px,-64px) rotate(160deg)',opacity:1,offset:.6},{transform:'translate(26px,-40px) rotate(300deg)',opacity:0}],{duration:520,easing:'cubic-bezier(.2,.7,.4,1)',fill:'forwards'}); })
    .then(function(){ S.busy=false; open(a); }); }
  function open(a){ if(S.pick||S.busy) return; var id=S.offers[a]; if(!id) return;
    if(S.cards[a]&&S.cards[a].cards){ show(a); return; }
    S.busy=true; api.offer(a).then(function(o){ S.busy=false; if(o&&o.cards&&o.cards.length){ S.cards[a]=o; S.offers[a]=o.id; show(a); } else { delete S.offers[a]; draw(); } })
      .catch(function(){ S.busy=false; }); }

    function show(a){ var o=S.cards[a], k=KINDS.filter(function(x){ return x[0]===a; })[0], h=''; if(!o||!k) return; S.pick={a:a,id:o.id}; S.shown[o.id]=1;
    h+='<h3 class="dp-h k-'+k[1]+'"><span>'+X.pix(k[1],24)+'Send one in</span></h3><div class="dp-row">';
    o.cards.slice(0,3).forEach(function(c,i){ var enemy=c.by!=null||(c.sprite!=null&&c.name==null), pic=c.sprite!=null&&!enemy; /* (a Gift card may carry its item's sprite too: drawn like an enemy's art, captioned like a thing) */
      h+='<button type="button" class="dp-c k-'+k[1]+(enemy?'':' thing')+(pic?' dp-pic':'')+'" data-i="'+i+'" style="--i:'+i+'">'
        +'<span class="dp-art"><span class="dp-sh"></span>'+(enemy?X.cardArt({sprite:c.sprite,name:c.text},96):pic?X.cardArt({sprite:c.sprite,name:c.name},96):'<span class="dp-ico">'+X.pix(c.icon||k[1],60)+'</span>')+'</span>'
        +(enemy?'<span class="dp-cap" style="--who:'+nameCol(c.by)+'"><b>'+esc(c.by||'chat')+'</b><span>'+esc(c.text||'')+'</span></span>'
               :'<span class="dp-cap thing'+(pic?' dp-pic':'')+'"><b>'+esc(c.name||'')+'</b><span>'+esc(c.text||'')+'</span></span>')
        +'<span class="dp-lid"><span class="dp-label"><span class="dp-li">'+X.pix(k[1],24)+'</span><small>FROM</small><b>'+esc(X.pts&&X.pts.guest?'Guest':(X.me||'you'))+'</b><i></i></span></span></button>'; });
    h+='</div>'; el.pick.innerHTML=h; el.pick.hidden=false; el.root.classList.add('swap','picking');
    [].forEach.call(el.pick.querySelectorAll('.dp-art .cspr'),trim);
    [].forEach.call(el.pick.querySelectorAll('.dp-cap.dp-pic span'),fitWords);
    anim(el.jars,[{transform:'none',opacity:1},{transform:'translateY(18px)',opacity:0}],{duration:200,easing:'ease-in',fill:'forwards'}).then(function(){ el.root.classList.remove('swap'); });
    [].forEach.call(el.pick.querySelectorAll('.dp-c'),function(c,i){ anim(c,[{transform:'translateY(-46px) scale(.9)',opacity:0},{transform:'translateY(5px) scale(1.03,.97)',opacity:1,offset:.7},{transform:'none',opacity:1}],{duration:360,delay:140+i*90,easing:'ease-out',fill:'backwards'}); });
    anim(el.pick.querySelector('.dp-h'),[{opacity:0},{opacity:1}],{duration:260,fill:'backwards'}); run(); }

  /* the maker's name is written in their chat colour (the one their name works out to); the sprite loses the empty
     pixels round it, so what is drawn fills the card */
  function nameCol(name){ var E=root.CDCUSTOM&&root.CDCUSTOM.ENGINE, n=0, i; if(!E) return '#ffb23a'; name=String(name||'you').toLowerCase(); for(i=0;i<name.length;i++) n=(n*31+name.charCodeAt(i))>>>0;
    try{ return E.hex(E.tones(E.rgb(E.BASICS[n%E.BASICS.length])).name); }catch(e){ return '#ffb23a'; } }
  /* a Gift item's whole description, never cut short: its words shrink until they fit the card */
  function fitWords(sp){ var f=parseFloat(getComputedStyle(sp).fontSize)||13; sp.style.fontSize=''; while(sp.scrollHeight>sp.clientHeight+1&&f>8){ f-=.5; sp.style.fontSize=f+'px'; } }
  function trim(img){ function go(){ try{ var w=img.naturalWidth, h=img.naturalHeight; if(!w||!h||w>256||h>256) return; var cv=document.createElement('canvas'); cv.width=w; cv.height=h; var g=cv.getContext('2d'); g.drawImage(img,0,0);
      var d=g.getImageData(0,0,w,h).data, x0=w, y0=h, x1=-1, y1=-1, x, y; for(y=0;y<h;y++) for(x=0;x<w;x++) if(d[(y*w+x)*4+3]>16){ if(x<x0) x0=x; if(x>x1) x1=x; if(y<y0) y0=y; if(y>y1) y1=y; }
      if(x1<0||(x0===0&&y0===0&&x1===w-1&&y1===h-1)) return; var c2=document.createElement('canvas'); c2.width=x1-x0+1; c2.height=y1-y0+1; c2.getContext('2d').drawImage(cv,x0,y0,c2.width,c2.height,0,0,c2.width,c2.height);
      img.removeAttribute('width'); img.removeAttribute('height'); img.src=c2.toDataURL(); }catch(e){} }
    if(img.dataset.trim) return; img.dataset.trim='1'; if(img.complete&&img.naturalWidth) go(); else img.addEventListener('load',go,{once:true}); }

  /* the one that is picked squeezes in from both sides until it is as wide as it is tall: a square crate for the lid to
     slam on. Its neighbours don't move (the room it gives up becomes margin), and the words are let go of first. */
  function crate(c){ var w=c.offsetWidth, h=c.offsetHeight, cap=c.querySelector('.dp-cap'), row=c.parentNode, m; if(!(w>h+8)) return; c.style.height=h+'px';
    if(cap){ cap.style.flex='0 0 '+cap.offsetWidth+'px'; }
    var across=getComputedStyle(row).flexDirection==='row'; c.style.width=w+'px'; if(across){ c.style.flex='0 0 auto'; c.style.marginLeft=c.style.marginRight='0px'; }
    void c.offsetWidth; c.classList.add('crate'); m=(w-h)/2; c.style.width=h+'px'; c.style.paddingRight='4px'; if(across){ c.style.marginLeft=m+'px'; c.style.marginRight=m+'px'; } }
  function uncrate(c){ var cap=c.querySelector('.dp-cap'); c.classList.remove('crate'); ['width','height','flex','marginLeft','marginRight','paddingRight'].forEach(function(k){ c.style[k]=''; }); if(cap) cap.style.flex=''; }

  /* ================================================================ the pick: the lid slams on it and it ships */
  function choose(i){ var p=S.pick; if(!p||S.busy) return; var o=S.cards[p.a], cs=[].slice.call(el.pick.querySelectorAll('.dp-c')), c=cs[i]; if(!c||!o) return;
    S.busy=true; el.root.classList.add('sent'); c.classList.add('on');
    var call=api.pick(p.a,p.id,i), lid=c.querySelector('.dp-lid'), lab=c.querySelector('.dp-label');
    crate(c);
    cs.forEach(function(x,k){ if(k!==i) anim(x,[{transform:'none',opacity:1},{transform:'translateY(26px) rotate('+(k<i?-4:4)+'deg)',opacity:0}],{duration:260,easing:'ease-in',fill:'forwards'}); });
    anim(el.pick.querySelector('.dp-h'),[{opacity:1},{opacity:0}],{duration:200,fill:'forwards'});
    var shut=anim(lid,[{transform:'scaleY(0)'},{transform:'scaleY(1.04)',offset:.75},{transform:'scaleY(1)'}],{duration:230,delay:240,easing:'cubic-bezier(.4,0,.9,.5)',fill:'forwards'})
      .then(function(){ c.classList.add('shut'); anim(c,[{transform:'translateY(6px) scale(1.04,.94)'},{transform:'translateY(-3px)'},{transform:'none'}],{duration:210,easing:'ease-out'});
        return anim(lab,[{transform:'rotate(-4deg) scale(1.7)',opacity:0},{transform:'rotate(-4deg) scale(.94)',opacity:1,offset:.7},{transform:'rotate(-4deg)',opacity:1}],{duration:200,delay:110,fill:'both'}); });
    Promise.all([call.then(function(r){ return {ok:r}; },function(e){ return {err:e}; }),shut]).then(function(v){ var r=v[0];
      if(r.err){ /* it couldn't go: the lid comes back off and the three are still there */
        var e=String(r.err&&r.err.message||''); c.classList.remove('shut','on'); uncrate(c); el.root.classList.remove('sent');
        anim(lid,[{transform:'scaleY(1)'},{transform:'scaleY(0)'}],{duration:180,fill:'forwards'}); cs.forEach(function(x,k){ if(k!==i) anim(x,[{transform:'translateY(26px)',opacity:0},{transform:'none',opacity:1}],{duration:240,fill:'forwards'}); });
        anim(el.pick.querySelector('.dp-h'),[{opacity:0},{opacity:1}],{duration:200,fill:'forwards'}); X.once(c,'no',450);
        X.pmsg(e==='room closed'?'The streamer\'s game isn\'t running right now. Your three will wait for you.':(X.spendErr?X.spendErr(r.err):e),'bad'); S.busy=false;
        if(e==='no offer'){ delete S.offers[p.a]; delete S.cards[p.a]; close(); if(X.meterPoll) X.meterPoll(); }
        return; }
      var card=o.cards[i]||{}, text=card.text&&card.by!=null?card.text:(card.name||'');
      if(X.spent&&r.ok&&r.ok.request) X.spent(r.ok.request,text,'drop');
      X.pmsg('"'+text+'" is on its way. Watch the stream!','ok');
      var rc=c.getBoundingClientRect(), up=Math.round(rc.bottom+80);
      anim(c,[{transform:'none',easing:'ease-out'},{transform:'translateY(7px) scale(1.06,.9)',offset:.22,easing:'cubic-bezier(.5,0,.9,.4)'},{transform:'translateY(-'+up+'px) rotate(7deg) scale(.96,1.04)'}],{duration:640,delay:260,fill:'forwards'})
      .then(function(){ delete S.offers[p.a]; delete S.cards[p.a]; if(S.m[p.a]) S.m[p.a].pool=0; el.j[p.a].shown=0; el.j[p.a].level=0; S.busy=false; close();
        if(X.meterIn&&!DEMO) X.meterIn(r.ok,true); else take(r.ok,true); }); }); }
  function close(){ S.pick=null; el.pick.hidden=true; el.pick.innerHTML=''; el.root.classList.remove('picking','sent');
    [].forEach.call(el.root.querySelectorAll('.dj.pop'),function(b){ b.classList.remove('pop'); var ck=b.querySelector('.dj-cork'); if(ck.getAnimations) ck.getAnimations().forEach(function(a){ a.cancel(); }); anim(ck,[{transform:'translateY(-30px)',opacity:0},{transform:'translateY(2px)',opacity:1,offset:.7},{transform:'none',opacity:1}],{duration:260}); });
    if(el.jars.getAnimations) el.jars.getAnimations().forEach(function(a){ a.cancel(); });
    anim(el.jars,[{transform:'translateY(18px)',opacity:0},{transform:'none',opacity:1}],{duration:240,easing:'ease-out'}); draw();
    /* another jar may have filled meanwhile */
    setTimeout(function(){ var a; if(!S.pick&&!S.busy) for(a in S.offers){ open(a); break; } },500); }

  /* ================================================================ the database (or the pretend one) */
  var api={
    chip:function(a,n){ if(DEMO) return demo.chip(a,n); var args={q_code:X.room,q_name:X.me,q_action:a,q_n:n}; return X.rpc('meter_chip',X.withTok(args)); },
    offer:function(a){ if(DEMO) return demo.offer(a); return X.rpc('drop_offer',X.withTok({q_code:X.room,q_name:X.me,q_action:a})); },
    pick:function(a,id,i){ if(DEMO) return demo.pick(a,id,i); return X.rpc('drop_pick',X.withTok({q_code:X.room,q_name:X.me,q_action:a,q_offer:id,q_pick:i})); }
  };
  var demo={m:{random_enemy:{pool:15,goal:30},random_item:{pool:0,goal:20}},offers:{},id:1,data:null,
    json:function(extra){ var j={solo:true,chip:5,poll:3,passive:20,cap:1000,live:true,meters:JSON.parse(JSON.stringify(demo.m)),offers:{},points:X.pts.n,spawns:[]}, a; for(a in demo.offers) j.offers[a]=demo.offers[a].id; if(extra) for(a in extra) j[a]=extra[a]; return j; },
    make:function(a){ var D=demo.data||{}, list=(D[a]||[]).slice(), out=[], i; for(i=0;i<3&&list.length;i++) out.push(list.splice(Math.floor(Math.random()*list.length),1)[0]); return {action:a,id:demo.id++,cards:out}; },
    chip:function(a,n){ return new Promise(function(res){ setTimeout(function(){ var m=demo.m[a], took=Math.min(n,Math.ceil((m.goal-m.pool)/5)); m.pool+=took*5; var ex={took:took,points:X.pts.n+(n-took)*5+waiting()*5};
      if(m.pool>=m.goal){ demo.offers[a]=demo.make(a); ex.offer=demo.offers[a]; } res(demo.json(ex)); },120); }); },
    offer:function(a){ return Promise.resolve(demo.offers[a]||null); },
    pick:function(a,id,i){ return new Promise(function(res){ setTimeout(function(){ delete demo.offers[a]; demo.m[a].pool=0; res(demo.json({request:0})); },250); }); }
  };

  root.CDDROPS={take:DEMO?function(){}:take,draw:draw,S:S,get on(){ return S.on; }};
  if(DEMO){ var sc=document.createElement('script'); sc.src=BASE+'drops-demo.js?v='+VER; sc.onload=function(){ demo.data=root.CDDROPS_DEMO||{}; var go=function(){ if(!X.pts||!X.pts.known){ setTimeout(go,300); return; } take(demo.json()); var w=/[?&]full=(\w+)/.exec(location.search); if(w){ var a='random_'+w[1]; if(demo.m[a]){ demo.m[a].pool=demo.m[a].goal; demo.offers[a]=demo.make(a); take(demo.json()); } } }; go(); }; document.head.appendChild(sc); }
})(typeof window!=='undefined'?window:this);
