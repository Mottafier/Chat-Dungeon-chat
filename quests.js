/* Chat Dungeon: challenges. Two places:
     - a button in the top bar (where the daily present was) opens a slab of wall in the middle of the screen with
       today's three daily challenges and nothing else. A brand new visitor sees the three first steps there instead.
     - the Quests side tab, next to Chat: the permanent ones, which teach the game and pay out pets and chatbox looks.
   Every challenge is drawn as a chatbox. Loaded by the streamer page (404.html), which hands over its helpers as window.CDX.
   Nothing shows until the database answers quests_state with on:true, or the page is opened with ?quests=demo
   (pretend, nothing saved; &new=1 = a brand new visitor).
   Database (not built yet, this is the shape the page expects):
     quests_state(q_name,q_token) -> {on, starter:bool, reset_in:seconds,
        daily:[{id,title,n,of,state:'open'|'done'|'got'|'shut', reward:{kind:'rubies',n}}],
        quests:[{id,group,title,n,of,state, reward:{kind:'rubies'|'egg'|'frame'|'bg'|'effect',n,id}}]}
     quest_claim(q_name,q_token,q_id) -> the same shape. Errors: 'not done', 'claimed', 'no account', 'egg prompt'.
     An EGG reward (Dropship I) is claimed with what it should hatch into (Mott 2026-12-04): a big "You got an Egg!" popup in
     the middle of the screen asks for it, and only that claims the quest: quest_claim_egg(q_name,q_token,q_id,q_text) ->
     {quests, team (team_state), card}. Closing the popup claims nothing. The egg then flies to the Pets tab (team.js).
   Every challenge checks something that happened in the game or on the site, never the words of a prompt. */
(function(root){
  'use strict';
  var SRC=document.currentScript&&document.currentScript.src||'/quests.js';
  if(!root.CDX){ document.addEventListener('cdx',function go(){ document.removeEventListener('cdx',go); var sc=document.createElement('script'); sc.src=SRC; document.head.appendChild(sc); }); return; }
  if(root.CDQUESTS) return;
  (function(){ var m=SRC.match(/[?&]v=([\w.-]+)/), l=document.createElement('link'); l.rel='stylesheet'; l.href=SRC.replace(/quests\.js.*$/,'')+'quests.css?v='+(m?m[1]:'1'); document.head.appendChild(l); })();

  var X=root.CDX, Q=location.search, DEMO=/[?&]quests=demo\b/.test(Q), NEW=/[?&]new=1\b/.test(Q);
  var $=function(id){ return document.getElementById(id); };
  var esc=X.esc||function(s){ return String(s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
  var view=document.querySelector('.sview[data-view="quests"]'), tab=document.querySelector('.stabs [data-side="quests"]');

  /* chatbox colours (the Customize tab's basics): the three dailies, and one per kind of quest */
  /* a quest's colour is its tier's (Mott 2026-12-03: "tier I is always the same color, and each tier has its own"): I green,
     II blue, III purple, IV orange, V red, VI gold, VII pink, VIII teal, IX white. The Owner Dashboard's Quests tab uses the same. */
  var DAY=['#3db8ff','#9a4dff','#ff5fc4'], TIER=['#2fbf4f','#3db8ff','#9a4dff','#ffb23a','#e8324a','#ffe14d','#ff5fc4','#19c7b0','#f0ead8'];
  function tierColor(q){ return TIER[Math.max(1,Math.min(9,(q.tier|0)||1))-1]; }

  /* ---------- small pictures of its own ---------- */
  var PAL={k:'#0b0706',w:'#f4ecd8',a:'#ead9ae',A:'#b9a67c',y:'#ffc93a',r:'#e8324a',R:'#b3122d',g:'#6f6a66',e:'#5fcf4a',E:'#16a83a'};
  var ART={
    cal:[12,'','..g....g','.rrrrrrrrrr','.rRRRRRRRRr','.wwwwwwwwww','.wwwwwwwEEw','.wwwwwwEEEw','.wEEwwEEEww','.wEEEEEEwww','.wwEEEEwwwa','.wwwEEwwaaa'],
    egg:[12,'','.....aa','....aaaa','...aaaaaa','...aayaaa','..aaaaaaaa','..aaaaayaa','..ayaaaaaa','..aaaaaaAA','...aaaaAA','....AAAA']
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

  /* the wall behind the boxes: cold dungeon stone, one coarse pixel = four screen pixels */
  (function(){ var c=document.createElement('canvas'), n=64, x, y; c.width=c.height=n; var g=c.getContext('2d'), im=g.createImageData(n,n), d=im.data;
    function h(a,b){ var v=Math.sin(a*127.1+b*311.7)*43758.5453; return v-Math.floor(v); }
    for(y=0;y<n;y++) for(x=0;x<n;x++){ var row=Math.floor(y/8), bx=(x+(row%2?8:0))%n, col=Math.floor(bx/16), mortar=(y%8===7)||(bx%16===15);
      var tone=h(col+row*7,row*3), v=mortar?13:30+Math.round(tone*12)+(h(x,y)<.14?-5:0)+(h(x+9,y+4)>.93?7:0)+((y%8===0||bx%16===0)?5:0), i=(y*n+x)*4;
      d[i]=v; d[i+1]=v+1; d[i+2]=v+6; d[i+3]=255; }
    g.putImageData(im,0,0); try{ document.documentElement.style.setProperty('--qz-stone','url('+c.toDataURL()+')'); }catch(e){} })();

  /* ---------- pretend data ---------- */
  function demoState(){
    if(NEW) return {on:true,starter:true,reset_in:0,
      daily:[{id:'s1',title:'Spend 50 Juice',n:50,of:50,state:'done',reward:{kind:'rubies',n:10}},
             {id:'s2',title:'Link your Twitch',n:0,of:1,state:'open',reward:{kind:'egg'}},
             {id:'s3',title:'Hatch your first egg',n:0,of:1,state:'shut',reward:{kind:'rubies',n:20}}],quests:[]};
    return {on:true,starter:false,reset_in:0,daily:[],
      quests:[
        {id:'dropship_1',tier:1,name:'Dropship I',title:'Spend 100 Juice on dropping packages for a streamer',n:100,of:100,state:'got',reward:{kind:'egg'}},
        {id:'dropship_2',tier:2,name:'Dropship II',title:'Spend 1000 power on dropping packages for a streamer',n:1000,of:1000,state:'done',reward:{kind:'rubies',n:30}},
        {id:'sniper_1',tier:1,name:'Stream Sniper I',title:'Land the finishing blow on a streamer with your creation',n:0,of:1,state:'open',reward:{kind:'frame',id:'bone'}},
        {id:'roulette_3',tier:3,name:'Roulette Player III',title:'Get picked 30 times',n:12,of:30,state:'open',reward:{kind:'rubies',n:40}},
        {id:'sniper_4',tier:4,name:'Stream Sniper IV',title:'Land the finishing blow on 50 different streamers',n:9,of:50,state:'open',reward:{}},
        {id:'t5',tier:5,name:'Tier V',title:'Shows tier V',n:0,of:1,state:'open',reward:{kind:'effect',id:'zap'}}]};
  }

  var S={on:false,data:null,open:false,until:0,hold:0,later:0,seen:{}}, el={}, boxes=[], raf=0;

  /* ---------- drawing ---------- */
  function rewardHtml(r,c){
    if(!r||!r.kind) return '';
    if(r.kind==='rubies') return '<span class="qz-rw"><b>+'+(r.n|0)+'</b>'+X.pix('ruby',24)+'</span>';
    if(r.kind==='egg') return '<span class="qz-rw">'+pix('egg',36)+'</span>';
    return '<span class="qz-rw"><canvas width="34" height="20" style="width:68px;height:40px" data-box="'+esc(r.kind)+':'+esc(r.id)+':'+esc(c)+'"></canvas></span>';
  }
  function rowHtml(q,c){
    var pct=Math.max(0,Math.min(100,100*(q.n||0)/(q.of||1))), many=(q.of|0)>1&&q.state!=='got', end='';
    if(q.state==='done') end='<span class="qz-end"><button type="button" class="qz-claim" data-claim="'+esc(q.id)+'">Claim</button></span>';
    else if(q.state==='got') end='<span class="qz-end">'+X.pix('tick',22,'tick')+'</span>';
    else if(q.state==='shut') end='<span class="qz-end">'+X.pix('lock',24)+'</span>';
    return '<div class="qz-row '+esc(q.state)+'" style="--c:'+esc(c)+'" data-id="'+esc(q.id)+'">'+
      '<span class="qz-mid"><span class="qz-t">'+esc(q.name||q.title)+(many?'<small>'+(q.n|0)+' / '+(q.of|0)+'</small>':'')+'</span>'+(q.name&&q.title?'<span class="qz-d">'+esc(q.title)+'</span>':'')+(many?'<span class="qz-bar"><i style="width:'+pct+'%"></i></span>':'')+'</span>'+
      rewardHtml(q.reward,c)+end+'</div>';
  }
  function clock(){ var s=Math.max(0,Math.round((S.until-Date.now())/1000)), h=Math.floor(s/3600), m=Math.floor(s%3600/60); return h?h+'h '+m+'m':m+'m'; }
  /* challenges need Twitch (Mott 2026-12-01): a guest sees them, with a Sign in with Twitch button on top, and can't claim */
  function guest(){ return !DEMO&&typeof X.twitchNeeded==='function'&&X.twitchNeeded(); }
  function twHtml(){ return guest()?'<button type="button" class="twbtn qz-tw">'+(X.twg||'')+'<span>Sign in with Twitch to do challenges</span></button>':''; }
  function dailyHtml(){ return twHtml()+S.data.daily.map(function(q,i){ return rowHtml(q,DAY[i%DAY.length]); }).join(''); }
  /* quests keep the list's own order: a finished one stays where it was */
  function questsHtml(){ return twHtml()+S.data.quests.map(function(q){ return rowHtml(q,tierColor(q)); }).join(''); }
  function can(list){ return list.some(function(q){ return q.state==='done'; }); }

  /* a chatbox reward is drawn by the Customize tab's own engine, so it looks exactly like the thing you get */
  function paintBoxes(t){ var E=root.CDBOX; if(!E) return;
    boxes.forEach(function(b){ if(!b.cv.isConnected) return; var B=b.B||(b.B=new E.Buf(34,20)), G={x:6,y:6,w:22,h:8}, T=E.tones(E.rgb(b.c)), st={frame:'plain',bg:'plain'};
      if(b.kind==='frame') st.frame=b.id; if(b.kind==='bg') st.bg=b.id;
      B.clear(); E.paint(B,G,st,T); if(b.kind==='effect'&&E.FX[b.id]) E.FX[b.id].draw(B,G,T,t);
      var ctx=b.cv.getContext('2d'), im=ctx.createImageData(34,20); im.data.set(B.d); ctx.putImageData(im,0,0); }); }
  function findBoxes(){ boxes=[]; [].forEach.call(document.querySelectorAll('canvas[data-box]'),function(cv){ var a=cv.getAttribute('data-box').split(':'); boxes.push({cv:cv,kind:a[0],id:a[1],c:a[2]}); });
    paintBoxes(1.3); cancelAnimationFrame(raf); if(!boxes.length) return; var t0=performance.now(), last=0;
    raf=requestAnimationFrame(function loop(now){ if(view&&view.hidden) return; if(now-last>80){ last=now; paintBoxes((now-t0)/1000); } raf=requestAnimationFrame(loop); }); }

  /* put a list on the page: nothing is touched when nothing changed, and a row that is new to the list walks in */
  function put(box,html,key){ if(!box||box._h===html) return; var had=S.seen[key], now={}; box._h=html; box.innerHTML=html;
    [].forEach.call(box.querySelectorAll('.qz-row'),function(r){ var id=r.getAttribute('data-id'); now[id]=1; if(had&&!had[id]) r.classList.add('new'); }); S.seen[key]=now; }
  function draw(){ var d=S.data; if(!d) return;
    /* a claim is playing: the lists are redrawn when it is over */
    if(Date.now()<S.hold){ clearTimeout(S.later); S.later=setTimeout(draw,S.hold-Date.now()+30); return; }
    var cd=can(d.daily), cq=can(d.quests);
    el.btn.hidden=!S.on||!d.daily.length; el.dot.hidden=!cd; el.btn.classList.toggle('ready',cd);
    if(tab){ tab.hidden=!S.on||!!d.starter; var dot=tab.querySelector('.dot'); if(cq&&!dot){ dot=document.createElement('i'); dot.className='dot'; tab.appendChild(dot); } else if(!cq&&dot) dot.remove(); }
    if(view){ if(!view.firstChild){ view.innerHTML='<div class="qz-list"></div>'; } put(view.firstChild,questsHtml(),'q'); }
    if(el.slab){ el.title.textContent=d.starter?'First steps':'Daily Challenges'; el.time.textContent=d.starter?'':clock(); put(el.list,dailyHtml(),'d'); }
    findBoxes(); }

  /* ---------- the slab ---------- */
  function build(){
    var v=document.createElement('div'); v.className='qz-veil'; v.hidden=true;
    v.innerHTML='<div class="qz-slab" role="dialog" aria-label="Daily challenges"><button type="button" class="qz-x" aria-label="Close">x</button>'+
      '<div class="qz-head"><b></b><small></small></div><div class="qz-list"></div></div>';
    document.body.appendChild(v); el.veil=v; el.slab=v.firstChild; el.title=v.querySelector('.qz-head b'); el.time=v.querySelector('.qz-head small'); el.list=v.querySelector('.qz-list');
    v.addEventListener('click',function(e){ if(e.target===v||e.target.closest('.qz-x')){ close(); return; } click(e); });
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&S.open) close(); });
  }
  function open(){ if(!S.data) return; if(!el.veil) build(); S.open=true; draw(); el.veil.hidden=false; el.btn.setAttribute('aria-expanded','true');
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ el.veil.classList.add('in'); }); }); }
  function close(){ if(!S.open) return; S.open=false; el.veil.classList.remove('in'); el.btn.setAttribute('aria-expanded','false'); setTimeout(function(){ if(!S.open) el.veil.hidden=true; },260); }

  function click(e){ if(e.target.closest('.qz-tw')){ if(X.twConnect) X.twConnect(); return; } var c=e.target.closest('[data-claim]'); if(c) claim(c.getAttribute('data-claim'),c); }
  function find(id){ var d=S.data, hit=null; d.daily.concat(d.quests).forEach(function(q){ if(q.id===id) hit=q; }); return hit; }
  function claim(id,btn){ var q=find(id); if(!q||btn.disabled) return; var rw=q.reward;
    if(guest()){ if(X.once) X.once(btn,'no',450); if(X.twNudge) X.twNudge(); return; }
    btn.disabled=true;
    if(rw&&rw.kind==='egg'){ eggAsk(q,btn); return; }
    if(DEMO){ q.state='got'; q.n=q.of; claimed(btn,rw); draw(); return; }
    X.rpc('quest_claim',X.withTok({q_name:X.me||'',q_id:id})).then(function(j){ claimed(btn,rw); stateIn(j); }).catch(function(){ btn.disabled=false; }); }
  /* the claim itself: the button bursts into sparks of the box's colour and a checkmark stamps down where it was,
     the reward leaves (rubies get the big ruby popup), and the box settles into its finished look in place. The lists
     are only redrawn once that has played (S.hold). */
  function claimed(btn,rw){ var row=btn.closest('.qz-row'), end=btn.parentNode, r=btn.getBoundingClientRect(); if(!row) return;
    S.hold=Date.now()+1150;
    row.classList.add('just'); end.innerHTML=X.pix('tick',22,'tick');
    sparks(r,getComputedStyle(row).getPropertyValue('--c').trim()||'#fff');
    /* rubies: the page's own big ruby popup, at once (it lands them on the count itself) */
    if(rw&&rw.kind==='rubies'&&typeof X.gainRubies==='function') X.gainRubies(rw.n|0,'Challenge complete!');
    setTimeout(function(){ row.classList.remove('done'); row.classList.add('got'); },420); }
  function sparks(from,c){ if(root.matchMedia&&root.matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    var cx=from.left+from.width/2, cy=from.top+from.height/2, n=14, i;
    for(i=0;i<n;i++) (function(i){ var f=document.createElement('i'), a=(i/n)*Math.PI*2+Math.random()*.5, d=34+Math.random()*38, z=(i%3===0?8:5);
      f.className='qz-spark'; f.style.cssText='left:'+(cx-z/2)+'px;top:'+(cy-z/2)+'px;width:'+z+'px;height:'+z+'px;background:'+(i%4===1?'#fff':c);
      document.body.appendChild(f);
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ f.style.transform='translate('+Math.round(Math.cos(a)*d)+'px,'+Math.round(Math.sin(a)*d*.8+10)+'px) scale(.3)'; f.style.opacity='0'; }); });
      setTimeout(function(){ f.remove(); },700); })(i); }
  /* ---------- an egg reward: "You got an Egg!" in the middle of the screen, asking what it should hatch into ----------
     Like the big ruby popup (the same glow and rays). The quest is claimed only when the answer goes in; the × (or Escape)
     leaves it unclaimed, ready to claim again. Once claimed the egg flies out of the popup to the Pets tab. */
  var EGG_ERR={'not allowed':'Those words aren\u2019t allowed. Try something else.','claimed':'You already got this egg.',
    'not done':'This quest isn\u2019t finished yet.','team off':'Pets aren\u2019t switched on yet.','no account':'Sign in with Twitch to claim it.'};
  var egg={el:null,busy:false};
  function eggAsk(q,btn){ if(egg.el) return; var max=typeof X.eggWordMax==='function'?X.eggWordMax():20;
    var v=document.createElement('div'); v.className='qe-veil'; v.setAttribute('role','dialog'); v.setAttribute('aria-label','You got an Egg!');
    var sp='', SP=[[-120,-150,0],[112,-128,.2],[-96,-40,.45],[124,-60,.1],[-20,-210,.3],[52,-190,.55]], i;
    for(i=0;i<SP.length;i++) sp+='<i class="rg-sp" style="left:'+SP[i][0]+'px;top:'+SP[i][1]+'px;animation-delay:'+SP[i][2]+'s"></i>';
    v.innerHTML='<div class="qe-fx" aria-hidden="true"><i class="rg-glow"></i><i class="rg-rays"></i>'+sp+'</div>'
      +'<div class="qe-box"><button type="button" class="qe-x" aria-label="Close">\u00d7</button>'
      +'<span class="qe-egg">'+(typeof X.eggSvg==='function'?X.eggSvg(6):pix('egg',140))+'</span>'
      +'<b class="qe-h">You got an Egg!</b>'
      +'<form class="qe-f" autocomplete="off"><label for="qeword">What should it hatch into?</label>'
      +'<div class="qe-row"><input id="qeword" maxlength="'+max+'" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"><button type="submit" class="qe-go">OK</button></div>'
      +'<p class="qe-err" role="status"></p></form></div>';
    document.body.appendChild(v); egg.el=v; egg.q=q; egg.btn=btn;
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ v.classList.add('in'); }); });
    v.querySelector('.qe-x').addEventListener('click',eggClose);
    v.querySelector('form').addEventListener('submit',function(e){ e.preventDefault(); eggSend(); });
    v.querySelector('input').addEventListener('input',function(){ v.querySelector('.qe-err').textContent=''; });
    setTimeout(function(){ var i=v.querySelector('input'); if(i&&egg.el===v) try{ i.focus({preventScroll:true}); }catch(e){} },350); }
  function eggClose(){ var v=egg.el; if(!v||egg.busy) return; egg.el=null; if(egg.btn) egg.btn.disabled=false;
    v.classList.remove('in'); setTimeout(function(){ v.remove(); },260); }
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&egg.el) eggClose(); });
  function eggSend(){ var v=egg.el; if(!v||egg.busy) return; var inp=v.querySelector('input'), go=v.querySelector('.qe-go'), er=v.querySelector('.qe-err');
    var t=inp.value.replace(/\s+/g,' ').trim(); if(!t){ if(X.once) X.once(inp.parentNode,'no',450); inp.focus(); return; }
    egg.busy=true; go.disabled=true; inp.readOnly=true; v.classList.add('busy'); var q=egg.q, btn=egg.btn;
    var done=function(j){ egg.busy=false; var from=v.querySelector('.qe-egg');
      claimed(btn,q.reward); if(j&&j.quests) stateIn(j.quests);
      if(j&&j.team&&typeof X.eggArrived==='function') X.eggArrived(j.team,j.card,from);
      egg.el=null; v.classList.add('gone'); v.classList.remove('in'); setTimeout(function(){ v.remove(); },420); if(S.open) close(); };
    if(DEMO){ q.state='got'; q.n=q.of; setTimeout(function(){ done(null); draw(); },300); return; }
    X.rpc('quest_claim_egg',X.withTok({q_name:X.me||'',q_id:q.id,q_text:t})).then(done).catch(function(e){ var m=String(e&&e.message||'');
      egg.busy=false; go.disabled=false; inp.readOnly=false; v.classList.remove('busy');
      er.textContent=EGG_ERR[m]||'Couldn\u2019t reach the server. Try again.'; if(X.once) X.once(inp.parentNode,'no',450);
      if(m==='claimed'||m==='not done'){ setTimeout(function(){ eggClose(); poll(); },1400); } else inp.focus(); }); }

  /* ---------- the database's answer ---------- */
  function stateIn(j){ j=j&&j.length?j[0]:j; S.got=true; S.on=!!(j&&j.on); document.documentElement.classList.toggle('qz-on',S.on);
    if(!S.on){ el.btn.hidden=true; if(tab) tab.hidden=true; if(X.sideNow==='quests') X.sideTab('chat'); return; }
    j.daily=j.daily||[]; j.quests=j.quests||[]; S.data=j; S.until=Date.now()+(j.reset_in|0)*1000; draw(); }
  function poll(){ if(DEMO){ if(!S.data) stateIn(demoState()); return; }
    X.rpc('quests_state',X.withTok({q_name:X.me||''})).then(stateIn).catch(function(){}); }

  /* ---------- the button, where the daily present was ---------- */
  (function(){ var old=$('rbtn'), b=document.createElement('button'); b.type='button'; b.className='tbb daily qz-btn'; b.id='qbtn'; b.hidden=true; b.title='Daily challenges'; b.setAttribute('aria-label','Daily challenges'); b.setAttribute('aria-haspopup','dialog'); b.setAttribute('aria-expanded','false');
    b.innerHTML=pix('cal',24)+'<i class="dot" hidden></i>'; el.btn=b; el.dot=b.lastChild;
    if(old&&old.parentNode) old.parentNode.insertBefore(b,old); else { var tb=$('topbar'); if(tb) tb.appendChild(b); }
    b.addEventListener('click',function(e){ e.stopPropagation(); if(S.open) close(); else open(); });
  })();
  if(view){ view.addEventListener('click',click); new MutationObserver(function(){ if(!view.hidden) findBoxes(); }).observe(view,{attributes:true,attributeFilter:['hidden']}); }

  setInterval(function(){ if(S.open&&S.data&&!S.data.starter) el.time.textContent=clock(); },20000);
  poll(); if(!DEMO) setInterval(poll,60000);
  root.CDQUESTS={S:S,open:open,close:close,stateIn:stateIn,poll:poll};
})(window);
