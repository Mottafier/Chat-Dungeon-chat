/* Chat Dungeon: the Challenges popup. One button in the top bar (where the daily present was) opens a board in the
   middle of the screen with two pages: Daily (three challenges that change every day, plus a chest for doing all
   three) and Quests (permanent ones that teach the game and pay out pets and chatbox looks).
   Loaded by the streamer page (404.html), which hands over its helpers as window.CDX.
   Nothing shows until the database answers quests_state with on:true, or the page is opened with ?quests=demo
   (pretend, nothing saved; &new=1 = a brand new visitor, &qtab=1 = the quests as a side tab instead, to compare).
   Database (not built yet, this is the shape the page expects):
     quests_state(q_name,q_token) -> {on, starter:bool, reset_in:seconds,
        daily:[{id,title,icon,n,of,state:'open'|'done'|'got',go, reward:{kind:'rubies',n}}], bonus:{n,state},
        quests:[{group, items:[{id,title,icon,n,of,state,go, reward:{kind:'rubies'|'egg'|'frame'|'bg'|'effect',n,id,name}}]}]}
     quest_claim(q_name,q_token,q_id) -> the same shape. Errors: 'not done', 'claimed', 'no account'.
   Every challenge checks something that happened in the game or on the site, never the words of a prompt. */
(function(root){
  'use strict';
  var SRC=document.currentScript&&document.currentScript.src||'/quests.js';
  if(!root.CDX){ document.addEventListener('cdx',function go(){ document.removeEventListener('cdx',go); var sc=document.createElement('script'); sc.src=SRC; document.head.appendChild(sc); }); return; }
  if(root.CDQUESTS) return;
  (function(){ var m=SRC.match(/[?&]v=([\w.-]+)/), l=document.createElement('link'); l.rel='stylesheet'; l.href=SRC.replace(/quests\.js.*$/,'')+'quests.css?v='+(m?m[1]:'1'); document.head.appendChild(l); })();

  var X=root.CDX, Q=location.search, DEMO=/[?&]quests=demo\b/.test(Q), NEW=/[?&]new=1\b/.test(Q), ASTAB=/[?&]qtab=1\b/.test(Q);
  var $=function(id){ return document.getElementById(id); };
  var esc=X.esc||function(s){ return String(s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };

  /* ---------- a few small pictures of its own (same palette letters as the page) ---------- */
  var PAL={k:'#0b0706',w:'#f4ecd8',a:'#ead9ae',A:'#b9a67c',b:'#5a2e08',e:'#5fcf4a',E:'#2f8f2f',y:'#ffc93a',Y:'#f08a12',v:'#8f6bd8',V:'#5b3aa6',t:'#f1c27d',T:'#c98f52',r:'#e8324a'};
  var ART={
    scroll:[12,'','.AAAAAAAAAA','.aaaaaaaaaa','..aaaaaaaa','..abbbbbba','..aaaaaaaa','..abbbaaea','..aaaeaeaa','..aaaaeaaa','.aaaaaaaaaa','.AAAAAAAAAA'],
    egg:[12,'','.....aa','....aaaa','...aaaaaa','...aayaaa','..aaaaaaaa','..aaaaayaa','..ayaaaaaa','..aaaaaaAA','...aaaaAA','....AAAA'],
    twitch:[12,'','..vvvvvvvv','..vwwwwwwv','..vwwVwVwv','..vwwVwVwv','..vwwwwwwv','..vwwwwwwv','..vvvvwvvv','.....vwv','.....vv'],
    paw:[12,'','..tt..tt','..tt..tt','tt......tt','tt.TTTT.tt','..tttttt','.tttttttt','.tttttttt','..tttttt']
  };
  var memo={};
  function pix(name,size){ var a=ART[name]; if(!a) return X.pix(name,size);
    var n=a[0], body=memo[name], x, y, s;
    if(!body){ var g=[]; for(y=0;y<n;y++){ s=a[y+1]||''; while(s.length<n) s+='.'; g.push(s.slice(0,n).split('')); }
      var out=g.map(function(r){ return r.slice(); });
      for(y=0;y<n;y++) for(x=0;x<n;x++) if(g[y][x]==='.'){ if((y>0&&g[y-1][x]!=='.')||(y<n-1&&g[y+1][x]!=='.')||(x>0&&g[y][x-1]!=='.')||(x<n-1&&g[y][x+1]!=='.')) out[y][x]='k'; }
      body=''; for(y=0;y<n;y++) for(x=0;x<n;x++) if(out[y][x]!=='.') body+='<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+(PAL[out[y][x]]||'#f0f')+'"/>';
      memo[name]=body; }
    return '<svg class="px" width="'+size+'" height="'+size+'" viewBox="0 0 '+n+' '+n+'" shape-rendering="crispEdges" aria-hidden="true">'+body+'</svg>'; }

  /* ---------- pretend data ---------- */
  function demoState(){
    if(NEW) return {on:true,starter:true,reset_in:0,
      daily:[{id:'s1',title:'Spend 50 Power',icon:'suns',n:50,of:50,state:'done',go:'instants',reward:{kind:'rubies',n:10}},
             {id:'s2',title:'Link your Twitch',icon:'twitch',n:0,of:1,state:'open',go:'account',reward:{kind:'egg'}},
             {id:'s3',title:'Hatch your first egg',icon:'egg',n:0,of:1,state:'shut',reward:{kind:'rubies',n:20}}],
      bonus:null,quests:[]};
    return {on:true,starter:false,reset_in:7*3600+12*60,
      daily:[{id:'d1',title:'Spend 100 Power',icon:'suns',n:60,of:100,state:'open',go:'instants',reward:{kind:'rubies',n:10}},
             {id:'d2',title:'Send a pet into the dungeon',icon:'paw',n:1,of:1,state:'done',reward:{kind:'rubies',n:10}},
             {id:'d3',title:'Hit the streamer',icon:'enemy',n:0,of:1,state:'open',reward:{kind:'rubies',n:15}}],
      bonus:{n:15,state:'open'},
      quests:[
        {group:'Pets',items:[
          {id:'p1',title:'Send a pet into the dungeon',icon:'paw',n:1,of:1,state:'got',reward:{kind:'rubies',n:15}},
          {id:'p2',title:'Evolve a pet',icon:'egg',n:1,of:1,state:'done',reward:{kind:'frame',id:'vines',name:'Vines frame'}},
          {id:'p3',title:'Own 3 pets',icon:'egg',n:1,of:3,state:'open',reward:{kind:'egg'}}]},
        {group:'Chaos',items:[
          {id:'c1',title:'Get picked by the roulette',icon:'chat',n:0,of:1,state:'open',reward:{kind:'effect',id:'sparkles',name:'Sparkles'}},
          {id:'c2',title:'Kill the streamer',icon:'enemy',n:1,of:1,state:'got',reward:{kind:'frame',id:'bone',name:'Bone frame'}},
          {id:'c3',title:'Kill the streamer 10 times',icon:'enemy',n:3,of:10,state:'open',reward:{kind:'frame',id:'gold',name:'Gold frame'}},
          {id:'c4',title:'Be alive at the Void Walk',icon:'event',n:0,of:1,state:'open',reward:{kind:'bg',id:'stars',name:'Stars'}}]},
        {group:'Explorer',items:[
          {id:'e1',title:'Change your chatbox color',icon:'palette',n:1,of:1,state:'got',reward:{kind:'rubies',n:10}},
          {id:'e2',title:'Watch 3 streamers',icon:'tv',n:1,of:3,state:'open',reward:{kind:'bg',id:'checker',name:'Checker'}},
          {id:'e3',title:'Help a streamer win',icon:'item',n:0,of:1,state:'open',reward:{kind:'effect',id:'hearts',name:'Hearts'}}]},
        {group:'Legend',items:[
          {id:'l1',title:'Finish every quest',icon:'scroll',n:4,of:11,state:'open',reward:{kind:'frame',id:'royal',name:'Royal frame'}}]}]};
  }

  var S={on:false,data:null,page:0,open:false,until:0}, el={}, boxes=[], raf=0;

  /* ---------- drawing ---------- */
  function rewardHtml(r){
    if(!r) return '';
    if(r.kind==='rubies') return '<span class="qz-rw"><span class="n"><b>+'+(r.n|0)+'</b>'+X.pix('ruby',24)+'</span></span>';
    if(r.kind==='egg') return '<span class="qz-rw cos">'+pix('egg',36)+'<small>Egg</small></span>';
    return '<span class="qz-rw cos"><canvas width="34" height="20" style="width:68px;height:40px" data-box="'+esc(r.kind)+':'+esc(r.id)+'"></canvas><small>'+esc(r.name||r.id)+'</small></span>';
  }
  function rowHtml(q){
    var pct=Math.max(0,Math.min(100,100*(q.n||0)/(q.of||1))), act='';
    if(q.state==='done') act='<span class="qz-act"><button type="button" class="plaque go" data-claim="'+esc(q.id)+'">Claim</button></span>';
    else if(q.state==='got') act='<span class="qz-act">'+X.pix('tick',32,'tick')+'</span>';
    else if(q.state==='shut') act='<span class="qz-act">'+X.pix('lock',28)+'</span>';
    else if(q.go) act='<span class="qz-act"><button type="button" class="plaque" data-go="'+esc(q.go)+'">Go</button></span>';
    return '<div class="qz-row '+esc(q.state)+'" data-id="'+esc(q.id)+'"><span class="qz-ic">'+pix(q.icon||'scroll',40)+'</span>'+
      '<span class="qz-mid"><span class="qz-t">'+esc(q.title)+'</span><span class="qz-bar"><i style="width:'+pct+'%"></i><b>'+(q.n|0)+' / '+(q.of|0)+'</b></span></span>'+
      rewardHtml(q.reward)+act+'</div>';
  }
  function clock(){ var s=Math.max(0,Math.round((S.until-Date.now())/1000)), h=Math.floor(s/3600), m=Math.floor(s%3600/60); return h?h+'h '+m+'m':m+'m'; }
  function dailyHtml(){ var d=S.data, h=d.daily.map(rowHtml).join('');
    if(d.bonus){ var got=d.daily.filter(function(q){ return q.state==='got'; }).length, n=d.daily.length, i, p='';
      for(i=0;i<n;i++) p+='<i class="'+(i<got?'on':'')+'"></i><u class="'+(i<got?'on':'')+'"></u>';
      var ready=got>=n&&d.bonus.state!=='got';
      h+='<div class="qz-bonus'+(ready?' ready':'')+'"><span class="qz-pips">'+p+'</span><span class="qz-chest">'+X.pix('chest',44)+rewardHtml({kind:'rubies',n:d.bonus.n})+'</span>'+
         (d.bonus.state==='got'?'<span class="qz-act">'+X.pix('tick',32,'tick')+'</span>':ready?'<span class="qz-act"><button type="button" class="plaque go" data-claim="bonus">Claim</button></span>':'')+'</div>'; }
    return h; }
  function questsHtml(){ var order={done:0,open:1,shut:2,got:3};
    return S.data.quests.map(function(g){ var its=g.items.slice().sort(function(a,b){ return order[a.state]-order[b.state]; });
      return '<h3 class="qz-h">'+esc(g.group)+'</h3>'+its.map(rowHtml).join(''); }).join(''); }
  function counts(){ var d=S.data, all=[], dn=0;
    d.quests.forEach(function(g){ all=all.concat(g.items); });
    return {claimD:d.daily.some(function(q){ return q.state==='done'; })||(d.bonus&&d.bonus.state!=='got'&&d.daily.every(function(q){ return q.state==='got'; })),
            claimQ:all.some(function(q){ return q.state==='done'; }), got:all.filter(function(q){ return q.state==='got'; }).length, of:all.length}; }

  /* chatbox rewards are drawn by the Customize tab's own engine, so a reward looks exactly like the thing you get */
  function paintBoxes(t){ var E=root.CDBOX; if(!E) return;
    boxes.forEach(function(b){ var B=b.B||(b.B=new E.Buf(34,20)), G={x:6,y:6,w:22,h:8}, T=E.tones(E.rgb(b.kind==='effect'?'#6b5a45':'#ffb23a')), st={frame:'plain',bg:'plain'};
      if(b.kind==='frame') st.frame=b.id; if(b.kind==='bg') st.bg=b.id;
      B.clear(); E.paint(B,G,st,T); if(b.kind==='effect'&&E.FX[b.id]) E.FX[b.id].draw(B,G,E.tones(E.rgb('#ffb23a')),t);
      var ctx=b.cv.getContext('2d'), im=ctx.createImageData(34,20); im.data.set(B.d); ctx.putImageData(im,0,0); }); }
  function findBoxes(scope){ boxes=[]; [].forEach.call(document.querySelectorAll('canvas[data-box]'),function(cv){ var a=cv.getAttribute('data-box').split(':'); boxes.push({cv:cv,kind:a[0],id:a[1]}); });
    paintBoxes(1.3); cancelAnimationFrame(raf); var t0=performance.now(), last=0;
    (function loop(now){ if(!S.open&&!sideOn()) return; if(now-last>80){ last=now; paintBoxes((now-t0)/1000); } raf=requestAnimationFrame(loop); })(t0); }
  function sideOn(){ return el.side&&!el.side.hidden; }

  function draw(){ var d=S.data; if(!d) return; var c=counts();
    el.btn.hidden=!S.on; el.dot.hidden=!(c.claimD||c.claimQ); el.btn.classList.toggle('ready',c.claimD||c.claimQ);
    if(el.side) el.side.innerHTML=questsHtml();
    if(el.pop){ el.t0.innerHTML=(d.starter?'First steps':'Daily')+(d.starter?'':'<small>'+clock()+'</small>')+(c.claimD?'<i class="dot"></i>':'');
      el.t1.innerHTML=(d.starter?X.pix('lock',20):'')+'Quests'+(d.starter?'':'<small>'+c.got+' / '+c.of+'</small>')+(c.claimQ&&!ASTAB?'<i class="dot"></i>':'');
      el.t1.disabled=!!d.starter; el.t1.hidden=ASTAB&&!d.starter;
      el.p0.innerHTML=dailyHtml(); el.p1.innerHTML=questsHtml(); fit(); }
    findBoxes(); }

  /* ---------- the board ---------- */
  function build(){
    var v=document.createElement('div'); v.className='qz-veil'; v.hidden=true;
    v.innerHTML='<div class="qz-pop" role="dialog" aria-label="Challenges"><button type="button" class="qz-x" aria-label="Close">x</button>'+
      '<div class="qz-tabs" role="tablist"><button type="button" role="tab" data-p="0" aria-selected="true"></button><button type="button" role="tab" data-p="1" aria-selected="false"></button></div>'+
      '<div class="qz-win"><div class="qz-rail"><div class="qz-page"></div><div class="qz-page"></div></div></div></div>';
    document.body.appendChild(v); el.veil=v; el.pop=v.firstChild; el.rail=v.querySelector('.qz-rail'); el.win=v.querySelector('.qz-win'); root.addEventListener('resize',fit);
    var t=v.querySelectorAll('.qz-tabs button'), p=v.querySelectorAll('.qz-page'); el.t0=t[0]; el.t1=t[1]; el.p0=p[0]; el.p1=p[1];
    v.addEventListener('click',function(e){ if(e.target===v||e.target.closest('.qz-x')){ close(); return; }
      var tb=e.target.closest('.qz-tabs button'); if(tb&&!tb.disabled){ page(+tb.getAttribute('data-p')); return; }
      click(e); });
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&S.open) close(); });
  }
  /* the board is as tall as the page it shows, and glides between the two heights */
  function fit(){ if(!el.pop) return; var p=S.page?el.p1:el.p0, room=Math.min(root.innerHeight-150,560), was=p.style.maxHeight; p.style.maxHeight='none'; var h=p.scrollHeight; p.style.maxHeight=was;
    el.win.style.height=Math.max(120,Math.min(h,room))+'px'; }
  function page(n){ S.page=n; fit(); el.rail.classList.toggle('p1',n===1); el.t0.setAttribute('aria-selected',n===0?'true':'false'); el.t1.setAttribute('aria-selected',n===1?'true':'false'); }
  function open(n){ if(!el.veil) build(); S.open=true; draw(); if(n!=null) page(n); el.veil.hidden=false; fit(); el.btn.setAttribute('aria-expanded','true');
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ el.veil.classList.add('in'); }); }); }
  function close(){ if(!S.open) return; S.open=false; el.veil.classList.remove('in'); el.btn.setAttribute('aria-expanded','false'); setTimeout(function(){ if(!S.open) el.veil.hidden=true; },260); }

  function click(e){ var c=e.target.closest('[data-claim]'), g=e.target.closest('[data-go]');
    if(g){ var w=g.getAttribute('data-go'); close(); if(w==='instants'){ if(X.pTab) X.pTab('spawn'); } else if(X.sideTab) X.sideTab(w,true); return; }
    if(c) claim(c.getAttribute('data-claim'),c); }
  function find(id){ var d=S.data, hit=null; d.daily.forEach(function(q){ if(q.id===id) hit=q; }); d.quests.forEach(function(gp){ gp.items.forEach(function(q){ if(q.id===id) hit=q; }); }); return hit; }
  function claim(id,btn){ var r=btn.getBoundingClientRect(), q=id==='bonus'?S.data.bonus:find(id); if(!q) return;
    var rw=id==='bonus'?{kind:'rubies',n:q.n}:q.reward;
    function done(){ q.state='got'; draw(); if(rw&&rw.kind==='rubies') fly(r,rw.n|0); }
    if(DEMO){ done(); return; }
    btn.disabled=true; X.rpc('quest_claim',X.withTok({q_name:X.me||'',q_id:id})).then(function(j){ stateIn(j,true); if(rw&&rw.kind==='rubies') fly(r,rw.n|0); }).catch(function(){ btn.disabled=false; }); }
  /* rubies leave the Claim button and land on your count */
  function fly(from,n){ var to=$('rbtn'); if(!to||to.hidden) return; var tr=to.getBoundingClientRect(), k=Math.min(6,Math.max(3,Math.round(n/5))), i;
    for(i=0;i<k;i++) (function(i){ var f=document.createElement('span'); f.className='qz-fly'; f.innerHTML=X.pix('ruby',24);
      f.style.left=(from.left+from.width/2-12)+'px'; f.style.top=(from.top+from.height/2-12)+'px'; document.body.appendChild(f);
      setTimeout(function(){ f.style.transform='translate('+(tr.left+12-from.left-from.width/2+12)+'px,'+(tr.top+tr.height/2-from.top-from.height/2)+'px) scale(.8)'; f.style.opacity='.9'; },30+i*70);
      setTimeout(function(){ f.remove(); if(i===k-1&&DEMO){ var b=$('rnum'); if(b){ b.textContent=(parseInt(b.textContent.replace(/\D/g,''),10)||0)+n; if(X.once) X.once(to,'pop',600); } } },780+i*70); })(i); }

  /* ---------- the database's answer ---------- */
  function stateIn(j,quiet){ j=j&&j.length?j[0]:j; S.on=!!(j&&j.on); document.documentElement.classList.toggle('qz-on',S.on); if(!S.on){ el.btn.hidden=true; return; }
    S.data=j; S.until=Date.now()+(j.reset_in|0)*1000; draw(); }
  function poll(){ if(DEMO){ if(!S.data) stateIn(demoState()); return; }
    X.rpc('quests_state',X.withTok({q_name:X.me||''})).then(stateIn).catch(function(){}); }

  /* ---------- the button, where the daily present was ---------- */
  (function(){ var old=$('dbtn'), b=document.createElement('button'); b.type='button'; b.className='tbb daily qz-btn'; b.id='qbtn'; b.hidden=true; b.title='Challenges'; b.setAttribute('aria-label','Challenges'); b.setAttribute('aria-haspopup','dialog'); b.setAttribute('aria-expanded','false');
    b.innerHTML=pix('scroll',24)+'<i class="dot" hidden></i>'; el.btn=b; el.dot=b.lastChild;
    if(old&&old.parentNode){ old.parentNode.insertBefore(b,old); } else { var tb=$('topbar'); if(tb) tb.appendChild(b); }
    b.addEventListener('click',function(e){ e.stopPropagation(); if(S.open) close(); else open(S.data&&!counts().claimD&&counts().claimQ&&!ASTAB?1:0); });
    /* the old daily present steps aside once challenges are on */
    var st=document.createElement('style'); st.textContent='html.qz-on #dbtn,html.qz-on #dpop{display:none!important}'; document.head.appendChild(st);
  })();
  if(ASTAB){ (function(){ var shop=document.querySelector('.stabs [data-side=shop]'), sv=document.querySelector('.sview[data-view=shop]'); if(!shop||!sv) return;
    var b=document.createElement('button'); b.type='button'; b.setAttribute('role','tab'); b.setAttribute('data-side','quests'); b.setAttribute('aria-selected','false'); b.title='Quests'; b.innerHTML=pix('scroll',24)+'Quests';
    shop.parentNode.insertBefore(b,shop.nextSibling); b.addEventListener('click',function(){ X.sideTab('quests',true); });
    var v=document.createElement('div'); v.className='sview questv'; v.setAttribute('data-view','quests'); v.hidden=true; sv.parentNode.insertBefore(v,sv.nextSibling); el.side=v; v.addEventListener('click',click);
    new MutationObserver(function(){ if(!v.hidden) findBoxes(); }).observe(v,{attributes:true,attributeFilter:['hidden']}); })(); }

  setInterval(function(){ if(S.open&&el.t0&&S.data&&!S.data.starter){ var sm=el.t0.querySelector('small'); if(sm) sm.textContent=clock(); } },20000);
  poll(); if(!DEMO) setInterval(poll,60000);
  root.CDQUESTS={S:S,open:open,close:close,page:page,stateIn:stateIn,poll:poll};
})(window);
