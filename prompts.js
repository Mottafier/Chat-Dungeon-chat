/* Chat Dungeon: the PROMPTS tab and the ORIGINALS popup on the streamer page (2026-12-13, Mott's design; mockups
   https://claude.ai/artifact/Q6ZLgAHQp65QyBiU6KpNP2 round 2). They replace the Pets tab (team.js).
   - Prompts (a store tab beside Drops): your 4 quick prompts, each shown in full (Mott 2026-12-14: no Recent
     list, only the quick slots). While the roulette is open a tap enters it: the line goes into this stream's chat exactly as if typed.
     A prompt you sent rests 20 minutes for you (every stream), and 20 minutes for everyone here after it wins here: it
     greys with a timer and can't be tapped.
   - Originals (opens over the page): every prompt you were first to win a roulette with. Its uses, people, dungeons,
     latest uses, badges, Customize card (colour, frame, background, effect: the looks the player owns, the same collection as their chatbox; 2 badges beside the card),
     Copy prompt (into a quick prompt slot) and Share.
   Loaded by the streamer page (404.html), which hands over its helpers as window.CDX; draws with cards.js (CDCARDS) and
   custom.js (CDBOX). Database (creations.sql "Prompts and Originals"): prompts_state, quick_prompt_set, originals_state,
   prompt_card_set, prompt_page. Open the page with ?prompts=demo for pretend data (no calls). */
(function(root){
  'use strict';
  var SRC=document.currentScript&&document.currentScript.src||'/prompts.js';
  var X=root.CDX; if(!X){ document.addEventListener('cdx',function go(){ document.removeEventListener('cdx',go); var sc=document.createElement('script'); sc.src=SRC; document.head.appendChild(sc); }); return; }
  if(root.CDPROMPTS) return;
  var K=root.CDCARDS; if(!K){ var tries=(root._cdpTries=(root._cdpTries||0)+1); if(tries<40) setTimeout(function(){ var sc=document.createElement('script'); sc.src=SRC; document.head.appendChild(sc); },250); return; }
  root.CDPROMPTS=true;
  (function(){ var m=SRC.match(/[?&]v=([\w.-]+)/), l=document.createElement('link'); l.rel='stylesheet'; l.href=SRC.replace(/prompts\.js.*$/,'')+'prompts.css?v='+(m?m[1]:'1'); document.head.appendChild(l); })();
  var DEMO=/[?&]prompts=demo\b/.test(location.search);
  var esc=K.esc, N=K.N, $=function(id){ return document.getElementById(id); };
  var tabs=$('ptabs'), store=$('pstore'); if(!tabs||!store) return;
  function me(){ return String(X.me||'').toLowerCase(); }
  function signedIn(){ return !!(X.account&&me()&&!(X.pts&&X.pts.guest)); }

  /* ---------------------------------------------------------------- pixel icons */
  var ICO={clock:['..wwwww..','.wdddddw.','wdddwdddw','wdddwdddw','wdddwwwdw','wdddddddw','wdddddddw','.wdddddw.','..wwwww..'],
    crown:['y...y...y','yy.yyy.yy','yyyyyyyyy','yoyyoyyoy','yyyyyyyyy','ooooooooo'],
    fire:['...o...','..oo...','..oyo..','.ooyoo.','.oyyyo.','.oyyyo.','..ooo..'],
    quill:['......ww','....wwpw','...wppw.','..wppw..','.wwpw...','.w.w....','w.......'],
    pen:['......ww.','.....wyyw','....wyyw.','...wyyw..','..wyyw...','.wyyw....','wwyw.....','www......']};
  var PAL={w:'#f5e3cb',d:'#17121f',y:'#ffd24a',o:'#c9781a',p:'#c9a4ff'};
  function ico(n,z,pal){ var R=ICO[n], w=0, s='', y, x; z=z||2; R.forEach(function(r){ w=Math.max(w,r.length); });
    for(y=0;y<R.length;y++) for(x=0;x<R[y].length;x++){ var c=R[y][x]; if(c==='.') continue; s+='<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+((pal&&pal[c])||PAL[c])+'"/>'; }
    return '<svg class="pi" aria-hidden="true" width="'+w*z+'" height="'+R.length*z+'" viewBox="0 0 '+w+' '+R.length+'">'+s+'</svg>'; }
  function mmss(s){ s=Math.max(0,s|0); return Math.floor(s/60)+':'+(s%60<10?'0':'')+s%60; }

  /* ---------------------------------------------------------------- the database (or pretend) */
  var demo=DEMO?(function(){ var L={color:'#e8324a',frame:'mimic',bg:'scales',effect:'embers',badges:['viral','first_blood']};
    var info=function(t,o,u,lk,rest){ return {key:K.key(t),owner:o,uses:u,look:lk||null,name:t.split(' ').slice(0,2).join(' '),danger:'tough',sprite:null,rest_left:rest||0}; };
    var S={on:true,rest_s:1200,roulette:{phase:'open',left:8},
      quick:[{slot:1,text:'demon king with red scales',info:info('demon king with red scales','you',212,L)},{slot:2,text:'super baby dragon tsar bomb spitter',info:info('super baby dragon tsar bomb spitter','grimbo',3180,{color:'#9a4dff',frame:'crystal',bg:'glyphs',effect:'zap'})},{slot:3,text:'a goose with a gun',info:info('a goose with a gun','',0)}]};
    var O={on:true,me:'you',total:221,list:[{key:'demon king with red scales',text:'demon king with red scales',owner:'you',uses:212,people:87,dungeons:31,look:L,badges:['first_blood','copied','viral'],name:'Demon King',danger:'tough',sprite:null,made_at:new Date().toISOString()},
      {key:'toast with keys',text:'toast with keys',owner:'you',uses:9,people:4,dungeons:3,look:{color:'#ff7a1a',frame:'plain',bg:'plain',effect:'none',badges:['','']},badges:[],name:'Toasty',danger:'weak',sprite:null,made_at:new Date().toISOString()}],
      badges:K.BADGES};
    return {state:function(){ return Promise.resolve(JSON.parse(JSON.stringify(S))); },quick:function(slot,t){ S.quick=S.quick.filter(function(q){ return q.slot!==slot; }); if(t) S.quick.push({slot:slot,text:t,info:info(t,'',0)}); S.quick.sort(function(a,b){ return a.slot-b.slot; }); return this.state(); },
      originals:function(){ return Promise.resolve(JSON.parse(JSON.stringify(O))); },card:function(k,L2){ var p=O.list.filter(function(x){ return x.key===k; })[0]; p.look=L2; return Promise.resolve(p); }}; })():null;
  var api={
    state:function(){ if(demo) return demo.state(); return X.rpc('prompts_state',X.withTok({q_name:X.me||'',q_code:X.room||''})); },
    quick:function(slot,t){ if(demo) return demo.quick(slot,t); return X.rpc('quick_prompt_set',X.withTok({q_name:X.me||'',q_slot:slot,q_text:t||'',q_code:X.room||''})); },
    originals:function(){ if(demo) return demo.originals(); return X.rpc('originals_state',X.withTok({q_name:X.me||''})); },
    /* the looks this player owns: one collection for their chatbox and every card (Mott 2026-12-14) */
    owned:function(){ if(demo) return Promise.resolve({owned:['frame:mimic','bg:scales','effect:embers','frame:gold','bg:stars'],all:false}); return X.rpc('chatbox_state',X.withTok({q_name:X.me||''})); },
    card:function(k,L){ if(demo) return demo.card(k,L); var b=L.badges||['',''];
      return X.rpc('prompt_card_set',X.withTok({q_name:X.me||'',q_key:k,q_color:L.color||'',q_frame:L.frame,q_bg:L.bg,q_effect:L.effect,q_badge_l:b[0]||'',q_badge_r:b[1]||''})); }
  };

  /* ---------------------------------------------------------------- the two tab buttons and the panel */
  var bP=document.createElement('button'); bP.type='button'; bP.setAttribute('role','tab'); bP.setAttribute('data-pt','prompts'); bP.setAttribute('aria-selected','false');
  bP.innerHTML=ico('quill',2)+'<span>Prompts</span><i class="pq-dot" hidden></i>';
  var bO=document.createElement('button'); bO.type='button'; bO.className='pq-obtn'; bO.innerHTML=ico('crown',2)+'<span>Originals</span><b class="pq-on" hidden></b>';
  var first=tabs.querySelector('[data-pt=spawn]'); tabs.insertBefore(bO,first?first.nextSibling:null); tabs.insertBefore(bP,bO);
  var panel=document.createElement('div'); panel.className='pq-panel'; panel.id='pprompts'; panel.hidden=true; store.appendChild(panel);
  document.documentElement.classList.add('has-prompts');
  bP.addEventListener('click',function(){ X.pTab('prompts'); show(true); });
  bO.addEventListener('click',function(){ openOriginals(); });
  /* the page's own tabs hide everything they know; the Prompts panel hides when another tab is picked */
  new MutationObserver(function(){ var on=bP.getAttribute('aria-selected')==='true'; if(!on&&!panel.hidden) show(false); }).observe(bP,{attributes:true,attributeFilter:['aria-selected']});

  var S={on:false,quick:[],roulette:{phase:''},rest_s:1200,at:0,busy:false,shown:false,sent:'',sentAt:0,edit:0,err:''};
  function show(on){ S.shown=on; panel.hidden=!on; if(on){ draw(); poll(true); } }

  function infoOf(x){ return x&&x.info||{}; }
  function restLeft(x){ var i=infoOf(x); return Math.max(0,(i.rest_left|0)-Math.floor((Date.now()-S.at)/1000)); }
  function phase(){ var r=S.roulette||{}, left=Math.max(0,(r.left|0)-Math.floor((Date.now()-S.at)/1000)); return left>0?{phase:r.phase,left:left}:{phase:'',left:0}; }
  function made(i,pic){ return i&&i.owner?'<span class="pq-k">'+K.sprite(i.sprite,pic||28,i.name||'')+'</span>':'<span class="pq-k q" title="Nobody has won with this yet">?</span>'; }
  function by(i){ var o=i&&i.owner; return o&&o!==me()?'<span class="pq-by" title="Made by '+esc(o)+'">'+ico('quill',2)+'<b>'+esc(o)+'</b></span>':''; }
  function item(x,lead,tail,cls){ var i=infoOf(x), r=restLeft(x), t=x.text;
    return '<div class="pq-it'+(r?' rest':'')+(S.sent&&K.key(S.sent)===K.key(t)&&Date.now()-S.sentAt<30000?' sent':'')+(cls?' '+cls:'')+'">'+(lead||'')+
      '<button type="button" class="pq-go" data-go="'+esc(t)+'"'+(r?' disabled aria-disabled="true" title="Resting: you can send it again in '+mmss(r)+'"':' title="'+esc(t)+'"')+'>'+made(i)+K.card(i.look,'',t,'sm')+'</button>'+by(i)+
      (r?'<span class="pq-rest" title="Resting">'+ico('clock',2,{d:'#231c30'})+mmss(r)+'</span>':'')+(tail||'')+'</div>'; }
  /* one quick prompt: its card, the same card it has everywhere (oranges, creature, name, the whole prompt, uses), as the
     button that enters the roulette. A prompt nobody has won with yet has no creature: it shows a blank, unmade card. */
  function slot(x,k){ var i=infoOf(x), r=restLeft(x), t=x.text, L=K.lookOf(i.look), made=!!(i&&i.owner), classic=!made||!L.color||(L.frame==='default'&&L.bg==='plain'&&L.effect==='none');
    var face=made?'<span class="pq-tp">'+K.stars(i.danger,3)+'</span><span class="pq-tsp">'+K.sprite(i.sprite,116,'')+'</span>'+
        '<span class="pq-tpl"><b'+(nb(L,0)||nb(L,1)?' class="hb"':'')+'>'+nb(L,0)+'<i class="pk">'+esc(i.name||'')+'</i>'+nb(L,1)+'</b><span class="pq-tq"><i class="pk">“'+esc(t)+'”</i></span></span><span class="pq-th">'+N(i.uses)+'<small>uses</small></span>'
      :'<span class="pq-tp"><i class="pq-unl">Not made yet</i></span><span class="pq-tsp"><span class="pq-unq">?</span></span><span class="pq-tpl"><span class="pq-tq">“'+esc(t)+'”</span></span>';
    return '<div class="pq-it pq-col'+(r?' rest':'')+(S.sent&&K.key(S.sent)===K.key(t)&&Date.now()-S.sentAt<30000?' sent':'')+'"><span class="pq-key">'+k+'</span>'+
      '<button type="button" class="pq-pin x" data-clear="'+k+'" title="Remove" aria-label="Remove quick prompt '+k+'">×</button>'+
      '<button type="button" class="pcard pq-tF'+(classic?' classic':'')+(made?'':' pq-un')+'" data-go="'+esc(t)+'"'+(made?' data-look="'+esc(JSON.stringify({color:L.color,frame:L.frame,bg:L.bg,effect:L.effect}))+'"':'')+
        (r?' disabled aria-disabled="true" title="Resting: you can send it again in '+mmss(r)+'"':' title="'+esc(t)+'"')+'>'+face+'</button>'+
      (r?'<span class="pq-rest" title="Resting">'+ico('clock',2,{d:'#231c30'})+mmss(r)+'</span>':'')+by(i)+'</div>'; }
  function status(){ var p=phase();
    if(p.phase==='open') return '<div class="pq-stat open">'+ico('fire',2)+'<span>Roulette is open. Tap one to enter.</span><span class="pq-fz"><i style="width:'+Math.min(100,p.left*10)+'%"></i></span><b class="n">'+p.left+'</b></div>';
    if(p.phase==='warn') return '<div class="pq-stat warn">'+ico('fire',2)+'<span>Roulette opens in '+p.left+'…</span></div>';
    return '<div class="pq-stat">'+ico('clock',2)+'<span>'+(X.roomOpen===false?'The game isn’t live right now':'Next roulette soon')+'</span></div>'; }
  function draw(){ if(!S.shown) return;
    if(!signedIn()){ panel.innerHTML='<div class="pq-out"><p>Your quick prompts and the prompts you sent show here. Tap one to enter the roulette.</p><button type="button" class="twbtn" id="pqtw">'+(X.twg||'')+'<span>Sign in with Twitch</span></button></div>';
      var tw=$('pqtw'); if(tw) tw.addEventListener('click',function(){ X.twConnect(); }); return; }
    var q={}, n=S.quick.length, rows=''; S.quick.forEach(function(x){ q[x.slot]=x; });
    for(var k=1;k<=4;k++){ var x=q[k];
      if(S.edit===k) rows+='<form class="pq-it pq-edit" data-slot="'+k+'"><span class="pq-key">'+k+'</span><input maxlength="100" autocomplete="off" enterkeyhint="done" placeholder="Type an enemy" value="'+esc(x?x.text:'')+'" aria-label="Quick prompt '+k+'"><button type="submit" class="pq-btn go sm">Save</button></form>';
      else if(x) rows+=slot(x,k);
      else rows+='<div class="pq-it"><span class="pq-key off">'+k+'</span><button type="button" class="pq-slot0" data-edit="'+k+'">+ Add a prompt</button></div>'; }
    panel.innerHTML=status()+'<div class="pq-grid"><div class="pq-hh">Quick prompts <b>'+n+'/4</b></div><div class="pq-qk">'+rows+'</div></div>'+(S.err?'<p class="pq-err" role="status">'+esc(S.err)+'</p>':'');
    K.paint(panel);
    var f=panel.querySelector('.pq-edit input'); if(f){ f.focus(); f.setSelectionRange(f.value.length,f.value.length); } }

  panel.addEventListener('click',function(e){ var t=e.target.closest('[data-go],[data-edit],[data-clear]'); if(!t||t.disabled) return;
    if(t.hasAttribute('data-go')){ enter(t.getAttribute('data-go')); return; }
    if(t.hasAttribute('data-edit')){ S.edit=+t.getAttribute('data-edit'); draw(); return; }
    if(t.hasAttribute('data-clear')){ setQuick(+t.getAttribute('data-clear'),''); return; } });
  panel.addEventListener('submit',function(e){ var f=e.target.closest('.pq-edit'); if(!f) return; e.preventDefault(); setQuick(+f.getAttribute('data-slot'),f.querySelector('input').value); });
  panel.addEventListener('keydown',function(e){ if(e.key==='Escape'&&S.edit){ S.edit=0; draw(); } });
  function setQuick(slot,t){ S.edit=0; S.err=''; t=String(t||'').replace(/\s+/g,' ').trim().slice(0,100);
    return api.quick(slot,t).then(function(j){ stateIn(j); },function(){ S.err='Couldn’t save that. Try again in a moment.'; draw(); }); }
  /* a full set of quick prompts: which one does it replace? (also the Originals' and the Enemies page's Copy) */
  function pickSlot(anchor,txt,done){ var old=document.querySelector('.pq-slots'); if(old) old.remove();
    var q={}; S.quick.forEach(function(x){ q[x.slot]=x; });
    var pop=document.createElement('div'); pop.className='pq-slots'; pop.setAttribute('role','dialog'); pop.setAttribute('aria-label','Save as a quick prompt');
    pop.innerHTML='<div class="pq-ttl">Save as a quick prompt</div>'+[1,2,3,4].map(function(k){ var x=q[k]; return '<button type="button" class="pq-sl'+(x?'':' e')+'" data-slot="'+k+'"><span class="pq-key'+(x?'':' off')+'">'+k+'</span><span>'+(x?esc(x.text):'Empty')+'</span></button>'; }).join('')+'<p>Replaces what was there.</p>';
    document.body.appendChild(pop); var r=anchor.getBoundingClientRect(), w=320;
    pop.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px'; pop.style.top=(r.bottom+8+pop.offsetHeight>innerHeight?Math.max(8,r.top-pop.offsetHeight-8):r.bottom+8)+'px';
    function close(){ pop.remove(); document.removeEventListener('pointerdown',out,true); document.removeEventListener('keydown',esc0,true); }
    function out(e){ if(!pop.contains(e.target)) close(); } function esc0(e){ if(e.key==='Escape') close(); }
    setTimeout(function(){ document.addEventListener('pointerdown',out,true); document.addEventListener('keydown',esc0,true); },0);
    pop.addEventListener('click',function(e){ var b=e.target.closest('[data-slot]'); if(!b) return; close(); setQuick(+b.getAttribute('data-slot'),txt).then(function(){ if(done) done(+b.getAttribute('data-slot')); }); }); }

  /* a tap: the line goes into this stream's chat, as typed (the Twitch chat box when it's connected) */
  function enter(t){ var p=phase(); S.err='';
    if(p.phase!=='open'){ S.err=p.phase==='warn'?'Almost: the roulette opens in a moment.':'Wait for the roulette to open, then tap it.'; draw(); return; }
    if(S.sent&&Date.now()-S.sentAt<15000){ S.err='You’re already in this roulette.'; draw(); return; }
    var ok=typeof X.say==='function'&&X.say(t);
    if(ok===false){ S.err='Connect Twitch chat first.'; draw(); return; }
    if(ok&&typeof ok.then==='function') ok.then(function(r){ if(r===false){ S.err='Couldn’t send it. Try again.'; S.sent=''; draw(); } });
    S.sent=t; S.sentAt=Date.now(); draw(); setTimeout(function(){ poll(true); },4000); }

  /* ---------------------------------------------------------------- polling */
  function stateIn(j){ if(!j||typeof j!=='object') return; S.on=!!j.on; S.at=Date.now(); S.quick=j.quick||[]; S.roulette=j.roulette||{phase:''}; S.rest_s=j.rest_s||1200; dot(); draw(); }
  function poll(now){ if(S.busy||document.hidden||(!signedIn()&&!DEMO)) return; if(!now&&Date.now()-S.at<2500) return; S.busy=true;
    api.state().then(stateIn,function(){}).then(function(){ S.busy=false; }); }
  /* the tab's dot: the roulette is open while you're on another tab (the room's phase, read cheaply) */
  var phaseAt=0;
  function dot(){ var p=phase(); bP.querySelector('.pq-dot').hidden=!(p.phase==='open'||p.phase==='warn')||S.shown; }
  function peek(){ if(document.hidden||S.shown||!X.room||(!signedIn()&&!DEMO)||Date.now()-phaseAt<6000) return; phaseAt=Date.now();
    if(DEMO) return; X.rpc('roulette_state',{q_code:X.room}).then(function(r){ if(r&&typeof r==='object'){ S.roulette=r; S.at=Date.now(); dot(); } },function(){}); }
  setInterval(function(){ if(S.shown){ if(Date.now()-S.at>3000) poll(); else draw(); } else peek(); dot(); },1000);
  document.addEventListener('visibilitychange',function(){ if(!document.hidden&&S.shown) poll(true); });

  /* ---------------------------------------------------------------- Originals */
  var O={j:null,sort:'most',sel:'',view:'list',cust:null};
  function openOriginals(){ closeOriginals(); var w=document.createElement('div'); w.className='pq-pop-w'; w.id='pqpop';
    w.innerHTML='<div class="pq-dim"></div><div class="pq-pop" role="dialog" aria-modal="true" aria-label="Originals"><div class="pq-hd"></div><div class="pq-bd"><p class="pq-none">Loading…</p></div></div>';
    document.body.appendChild(w); document.documentElement.classList.add('pq-open');
    w.querySelector('.pq-dim').addEventListener('click',closeOriginals);
    w.addEventListener('click',popClick); document.addEventListener('keydown',popKey);
    if(!signedIn()&&!DEMO){ drawHead(); w.querySelector('.pq-bd').innerHTML='<div class="pq-out"><p>Sign in with Twitch to see the enemies you made first.</p><button type="button" class="twbtn" id="pqtw2">'+(X.twg||'')+'<span>Sign in with Twitch</span></button></div>'; $('pqtw2').addEventListener('click',function(){ X.twConnect(); }); return; }
    O.view='list'; Promise.all([api.originals(),api.owned().catch(function(){ return null; })]).then(function(r){ var j=r[0], c=r[1]||{}; O.j=j; O.all=!!c.all; O.own={}; (c.owned||[]).forEach(function(k){ O.own[k]=1; }); drawPop(); },function(){ w.querySelector('.pq-bd').innerHTML='<p class="pq-none">Couldn’t load your originals. Try again in a moment.</p>'; }); }
  function closeOriginals(){ var w=$('pqpop'); if(w) w.remove(); document.documentElement.classList.remove('pq-open'); document.removeEventListener('keydown',popKey); }
  function popKey(e){ if(e.key==='Escape'){ if(O.view==='cust'){ O.view='list'; drawPop(); } else closeOriginals(); } }
  function sel(){ var l=O.j&&O.j.list||[]; for(var i=0;i<l.length;i++) if(l[i].key===O.sel) return l[i]; return l[0]||null; }
  function drawHead(){ var h=document.querySelector('#pqpop .pq-hd'); if(!h) return; var p=sel();
    h.innerHTML='<h1>'+ico('crown',3)+'Originals</h1>'+(O.view==='cust'&&p?'<span class="pq-hpic">'+K.sprite(p.sprite,36,'')+'</span><b class="pq-hnm">'+esc(p.name||'')+'</b><span class="pq-uses">'+N(p.uses)+'<small>uses</small></span>'
      :O.j&&O.j.on?'<span class="pq-by">Total uses</span><b class="n pq-tot">'+N(O.j.total)+'</b>':'')+'<button type="button" class="pq-x" data-close aria-label="Close">×</button>'; }
  function drawPop(){ drawHead(); var bd=document.querySelector('#pqpop .pq-bd'); if(!bd||!O.j) return; var l=(O.j.list||[]).slice();
    if(!l.length){ bd.innerHTML='<div class="pq-out"><p><b>No originals yet.</b></p><p>When a prompt nobody has used before wins a roulette, it’s yours: its card shows your name every time anyone sends it, and you can dress it up here.</p></div>'; return; }
    if(O.view==='cust'){ drawCust(bd); return; }
    if(O.sort==='new') l.sort(function(a,b){ return new Date(b.made_at)-new Date(a.made_at); });
    bd.innerHTML='<div class="pq-gal"><div class="pq-bar"><button type="button" class="pq-chip'+(O.sort==='most'?' on':'')+'" data-sort="most">Most used</button><button type="button" class="pq-chip'+(O.sort==='new'?' on':'')+'" data-sort="new">Newest</button></div><div class="pq-gF">'+l.map(tileHtml).join('')+'</div></div>';
    K.paint(bd); }
  /* one original: a tile painted in its own card look (Mott 2026-12-13, round 3 "A": the name and prompt straight on the tile) */
  /* (a card's badge, to hang left (0) or right (1) of the first line of its name) */
  function nb(L,i){ var m=(L.badges||[])[i]?K.mini(L.badges[i]):''; return m?'<span class="pq-nb '+(i?'r':'l')+'">'+m+'</span>':''; }
  function tileHtml(x){ var L=K.lookOf(x.look), classic=!L.color||(L.frame==='default'&&L.bg==='plain'&&L.effect==='none');
    return '<button type="button" class="pcard pq-tF'+(classic?' classic':'')+'" data-sel="'+esc(x.key)+'" data-look="'+esc(JSON.stringify({color:L.color,frame:L.frame,bg:L.bg,effect:L.effect}))+'" aria-label="'+esc((x.name||x.text)+', '+N(x.uses)+' uses: customize its card')+'">'+
      '<span class="pq-tp">'+K.stars(x.danger,3)+'</span><span class="pq-tsp">'+K.sprite(x.sprite,116,'')+'</span>'+
      '<span class="pq-tpl"><b'+(nb(L,0)||nb(L,1)?' class="hb"':'')+'>'+nb(L,0)+'<i class="pk">'+esc(x.name||'')+'</i>'+nb(L,1)+'</b><span class="pq-tq"><i class="pk">“'+esc(x.text)+'”</i></span></span><span class="pq-th">'+N(x.uses)+'<small>uses</small></span></button>'; }
  /* Customize shows the card being dressed as the card itself (an enemy is always shown in card form: Mott 2026-12-14) */
  function preview(p,L,b){ var Lb={color:L.color,frame:L.frame,bg:L.bg,effect:L.effect,badges:b||L.badges||['','']}, classic=!L.color||(L.frame==='default'&&L.bg==='plain'&&L.effect==='none');
    return '<div class="pcard pq-tF pq-pv'+(classic?' classic':'')+'" data-look="'+esc(JSON.stringify({color:L.color,frame:L.frame,bg:L.bg,effect:L.effect}))+'">'+
      '<span class="pq-tp">'+K.stars(p.danger,3)+'</span><span class="pq-tsp">'+K.sprite(p.sprite,116,'')+'</span>'+
      '<span class="pq-tpl"><b'+(nb(Lb,0)||nb(Lb,1)?' class="hb"':'')+'>'+nb(Lb,0)+'<i class="pk">'+esc(p.name||'')+'</i>'+nb(Lb,1)+'</b><span class="pq-tq"><i class="pk">“'+esc(p.text)+'”</i></span></span><span class="pq-th">'+N(p.uses)+'<small>uses</small></span></div>'; }
  function partName(g,id){ var E=root.CDBOX, set=g==='frame'?E.FRAMES:g==='bg'?E.BGS:E.FX; return set&&set[id]&&set[id].name||id; }
  function popClick(e){ var t=e.target.closest('[data-close],[data-sort],[data-sel],[data-cust],[data-copy],[data-share],[data-back],[data-c],[data-part],[data-badge]'); if(!t) return;
    if(t.hasAttribute('data-close')){ closeOriginals(); return; }
    if(t.hasAttribute('data-sort')){ O.sort=t.getAttribute('data-sort'); drawPop(); return; }
    if(t.hasAttribute('data-sel')){ O.sel=t.getAttribute('data-sel'); var p=sel(); O.view='cust'; O.tryOn={}; O.cust=K.lookOf(p.look); O.cust.badges=(O.cust.badges||['','']).slice(); drawPop(); return; }
    if(t.hasAttribute('data-back')){ O.view='list'; drawPop(); return; }
    if(t.hasAttribute('data-copy')){ copyTo(t,t.getAttribute('data-copy')); return; }
    if(t.hasAttribute('data-share')){ share(t,t.getAttribute('data-share'),+t.getAttribute('data-id')); return; }
    if(O.view==='cust') custClick(t); }
  function copyTo(anchor,txt){ var go=function(){ pickSlot(anchor,txt,function(k){ say(anchor,'Saved as quick prompt '+k); }); };
    if(S.at) go(); else api.state().then(function(j){ stateIn(j); go(); },go); }
  function say(anchor,msg){ var s=document.createElement('span'); s.className='pq-said'; s.textContent=msg; anchor.parentNode.appendChild(s); setTimeout(function(){ s.remove(); },2200); }
  function share(anchor,txt,id){ var url='https://chatdungeon.io/enemy.html?'+(id>0?'id='+id:'p='+encodeURIComponent(txt)), data={title:'Chat Dungeon',text:'Send this in a Chat Dungeon roulette: '+txt,url:url};
    if(navigator.share){ navigator.share(data).catch(function(){}); return; }
    try{ navigator.clipboard.writeText(txt+' '+url).then(function(){ say(anchor,'Link copied'); },function(){ say(anchor,url); }); }catch(e){ say(anchor,url); } }

  /* ---------------------------------------------------------------- Customize card */
  var GROUPS=[['frame','Frame'],['bg','Background'],['effect','Effect']];
  function owns(g,id,set){ return !!(O.all||(set[id]&&set[id].free)||(O.own&&O.own[g+':'+id])); }
  function drawCust(bd){ var p=sel(), L=O.cust, E=root.CDBOX, got={}; (p.badges||[]).forEach(function(b){ got[b]=1; });
    var setOf=function(g){ return g==='frame'?E.FRAMES:g==='bg'?E.BGS:E.FX; };
    var T=O.tryOn||{}, wornOf=function(g){ return L.color?L[g]:(g==='frame'?'default':g==='bg'?'plain':'none'); };
    var tile=function(g,id){ var set=setOf(g), own=owns(g,id,set)||(!T[g]&&wornOf(g)===id), on=(T[g]||wornOf(g))===id;
      if(!own&&set[id].excl) return ''; var s={color:L.color||'#ffb23a',frame:'plain',bg:'plain',effect:'none'}; s[g]=id; if(g==='frame'&&id==='default') s={color:'',frame:'default',bg:'plain',effect:'none'};
      return '<button type="button" class="pq-tl'+(on?' on':'')+(own?'':' locked')+'" data-part="'+g+':'+id+'"'+(own?'':' title="You don’t own this look yet"')+'>'+K.card(s,'','Aa','xs',['',''])+'<span>'+esc(partName(g,id))+'</span>'+(own?'':'<span class="pq-lk">'+X.pix('lock',24)+'</span>')+'</button>'; };
    var b=L.badges||['',''], pinned=(b[0]?1:0)+(b[1]?1:0);
    bd.innerHTML='<div class="pq-cuL"><div class="pq-stage wall cu">'+preview(p,(T.frame||T.bg||T.effect)?{color:L.color||'#ffb23a',frame:T.frame||(L.color?L.frame:'plain'),bg:T.bg||L.bg,effect:T.effect||L.effect}:L,b)+'</div><div class="pq-cuI">'+((T.frame||T.bg||T.effect)?'<div class="pq-try"><b>Trying it on.</b> You don’t own this look yet. Looks come from Quests and the Shop, and work on every card and your chatbox.</div>':'')+'</div><div class="pq-ft"><button type="button" class="pq-btn" data-back>← Back</button><span class="pq-saved" id="pqsaved" role="status"></span><span class="pq-acts"><button type="button" class="pq-btn" data-copy="'+esc(p.text)+'">'+K.COPY+' Copy</button><button type="button" class="pq-btn" data-share="'+esc(p.text)+'" data-id="'+(p.id|0)+'">'+K.SHARE+' Share</button></span></div></div>'+
      '<div class="pq-cuR"><div><div class="pq-sech">Color</div><div class="pq-sw"><button type="button" class="pq-cl'+(L.color?'':' on')+'" data-c="" title="Classic card" aria-label="Classic card"></button>'+E.BASICS.map(function(c){ return '<button type="button" style="background:'+c+'" class="'+(L.color===c?'on':'')+'" data-c="'+c+'" aria-label="Color '+c+'"></button>'; }).join('')+'</div></div>'+
      GROUPS.map(function(G){ return '<div><div class="pq-sech">'+G[1]+'</div><div class="pq-tg">'+Object.keys(setOf(G[0])).map(function(id){ return tile(G[0],id); }).join('')+'</div></div>'; }).join('')+
      '<div><div class="pq-sech">Badges on the card <small>'+pinned+' of 2</small></div><div class="pq-bs">'+K.BADGES.map(function(x){ var side=b[0]===x.id?'L':b[1]===x.id?'R':'';
        return '<button type="button" class="pq-bslot'+(side?' on':'')+(got[x.id]?'':' off')+'" data-badge="'+x.id+'"'+(got[x.id]?' title="'+esc(x.name+': '+x.desc)+'"':' aria-disabled="true" title="'+esc(x.name+': '+x.desc)+' (not earned yet)"')+'>'+(side?'<b class="pq-sd">'+side+'</b>':'')+K.badge(x.id,2,!got[x.id])+'</button>'; }).join('')+'</div></div></div>';
    K.paint(bd); }
  var saveT=0;
  function custClick(t){ var p=sel(), L=O.cust; if(!p||!L) return;
    if(t.hasAttribute('data-c')){ var c=t.getAttribute('data-c'); L.color=c; if(!c){ L.frame='default'; L.bg='plain'; L.effect='none'; } else if(L.frame==='default') L.frame='plain'; }
    else if(t.hasAttribute('data-part')){ var a=t.getAttribute('data-part').split(':'); O.tryOn=O.tryOn||{};
      if(t.classList.contains('locked')){ O.tryOn[a[0]]=a[1]; drawPop(); return; } delete O.tryOn[a[0]]; if(!L.color){ L.color='#ffb23a'; if(a[0]!=='frame') L.frame='plain'; } L[a[0]]=a[1]; if(a[0]==='frame'&&a[1]==='default'){ L.color=''; L.bg='plain'; L.effect='none'; } }
    else if(t.hasAttribute('data-badge')){ if(t.getAttribute('aria-disabled')) return; var id=t.getAttribute('data-badge'), b=L.badges;
      if(b[0]===id) b[0]=''; else if(b[1]===id) b[1]=''; else if(!b[0]) b[0]=id; else if(!b[1]) b[1]=id; else b[1]=id; }
    else return;
    drawPop(); clearTimeout(saveT); var sv=$('pqsaved'); if(sv) sv.textContent='';
    saveT=setTimeout(function(){ api.card(p.key,L).then(function(row){ if(row&&row.key){ for(var i=0;i<O.j.list.length;i++) if(O.j.list[i].key===row.key) O.j.list[i]=row; } var s=$('pqsaved'); if(s) s.textContent='Saved'; },
      function(e){ var s=$('pqsaved'); if(s) s.textContent=String(e&&e.message||'')==='locked'?'You don’t own that look yet.':'Couldn’t save. Try again.'; }); },350); }

  /* the Enemies page and others can open a slot picker here too */
  root.CDPROMPTS={open:function(){ X.pTab('prompts'); show(true); },originals:openOriginals,pickSlot:pickSlot};
  /* signed in later (or out): start again */
  var wasMe=me(); setInterval(function(){ if(me()!==wasMe){ wasMe=me(); S.at=0; S.quick=[]; O.j=null; O.sel=''; if(S.shown) poll(true); } },1500);
  if(/[?&]tab=prompts\b/.test(location.search)) setTimeout(function(){ bP.click(); },800);
  if(DEMO) setTimeout(function(){ bP.click(); },600);
})(window);
