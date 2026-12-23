/* Chat Dungeon: the PROMPTS tab and the ORIGINALS popup on the streamer page (2026-12-13, Mott's design; mockups
   https://claude.ai/artifact/Q6ZLgAHQp65QyBiU6KpNP2 round 2). They replace the Pets tab (team.js).
   - Prompts (a store tab beside Drops): your 4 quick prompts, each shown in full (Mott 2026-12-14: no Recent
     list, only the quick slots). While the roulette is open a tap enters it: the line goes into this stream's chat exactly as if typed.
     A prompt rests 20 minutes for everyone here after it WINS here (only then: Mott 2026-12-19, a prompt that lost a
     draw can be sent again at once): it greys with a timer and can't be tapped.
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
  function signedIn(){ return !!(X.account&&me()&&!X.guest); }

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
  /* My prompts in the site's popup (?lobby; Mott 2026-12-15: the quick prompts only existed on a live stream page, yet
     Copy prompt on the Enemies pages writes into them). The same panel, laid over the popup's page. No roulette here:
     a tap on a prompt edits it, and under the four are the streams that are live now, where they can be sent. */
  var LV={rows:null,at:0};
  function mine(){ var box=$('pqmine'); if(!box){ box=document.createElement('div'); box.id='pqmine'; box.className='pq-mine'; document.body.appendChild(box); }
    box.appendChild(panel); show(true);
    if(Date.now()-LV.at>30000){ LV.at=Date.now(); X.rpc('live_dungeons',{}).then(function(r){ LV.rows=(r||[]).filter(function(x){ return x&&x.twitch; }); draw(); },function(){ LV.rows=[]; draw(); }); } }
  function mineShut(){ var box=$('pqmine'); if(!box) return; show(false); S.edit=0; store.appendChild(panel); box.remove(); }
  function liveRow(){ if(!LV.rows) return ''; if(!LV.rows.length) return '<div class="pq-lv"><span>Nobody is live right now.</span></div>';
    return '<div class="pq-lv"><span>Send them here</span>'+LV.rows.slice(0,8).map(function(r){ return '<a target="_top" href="/live/'+encodeURIComponent(r.twitch)+'"><i></i>'+esc(r.twitch)+'</a>'; }).join('')+'</div>'; }

  function infoOf(x){ return x&&x.info||{}; }
  function restLeft(x){ var i=infoOf(x); return Math.max(0,(i.rest_left|0)-Math.floor((Date.now()-S.at)/1000)); }
  function phase(){ var r=S.roulette||{}, left=Math.max(0,(r.left|0)-Math.floor((Date.now()-S.at)/1000)); return left>0?{phase:r.phase,left:left}:{phase:'',left:0}; }
  function made(i,pic){ return i&&(i.owner||i.id)?'<span class="pq-k">'+K.sprite(i.sprite,pic||28,i.name||'')+'</span>':'<span class="pq-k q" title="Nobody has won with this yet">?</span>'; }
  function by(i){ var o=i&&i.owner; return o&&o!==me()?'<span class="pq-by" title="Made by '+esc(o)+'">'+ico('quill',2)+'<b>'+esc(o)+'</b></span>':''; }
  function item(x,lead,tail,cls){ var i=infoOf(x), r=restLeft(x), t=x.text;
    return '<div class="pq-it'+(r?' rest':'')+(S.sent&&K.key(S.sent)===K.key(t)&&Date.now()-S.sentAt<30000?' sent':'')+(cls?' '+cls:'')+'">'+(lead||'')+
      '<button type="button" class="pq-go" data-go="'+esc(t)+'"'+(r?' disabled aria-disabled="true" title="Resting: you can send it again in '+mmss(r)+'"':' title="'+esc(t)+'"')+'>'+made(i)+K.card(i.look,'',t,'sm')+'</button>'+by(i)+
      (r?'<span class="pq-rest" title="Resting">'+ico('clock',2,{d:'#231c30'})+mmss(r)+'</span>':'')+(tail||'')+'</div>'; }
  /* one quick prompt: its card, the same card it has everywhere (oranges, creature, name, the whole prompt, uses), as the
     button that enters the roulette. Only words with no creature at all show a blank, unmade card: an enemy that exists (info.id) but has no
     owner yet (made before Originals, or outside a roulette) is still shown as its card, in the classic look. */
  function slot(x,k){ var i=infoOf(x), r=restLeft(x), t=x.text, L=K.lookOf(i.look), made=!!(i&&(i.owner||i.id)), classic=!made||!L.color||(L.frame==='default'&&L.bg==='plain'&&L.effect==='none');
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
  /* draw() rebuilds the whole panel, and it runs every second (rest timers, the roulette's state) and after every poll.
     What is being typed in an open quick prompt box is carried over each time, with the caret where it was: before
     2026-12-15 the box was redrawn with the slot's saved words, so typing was wiped about once a second. */
  function draw(){ if(!S.shown) return;
    var was=panel.querySelector('.pq-edit input'), keep=was&&S.edit&&+was.parentNode.getAttribute('data-slot')===S.edit?{v:was.value,a:was.selectionStart,b:was.selectionEnd,f:document.activeElement===was}:null;
    if(!signedIn()){ panel.innerHTML='<div class="pq-out"><p>'+(X.lobby?'Sign in to keep four quick prompts.':'Your quick prompts and the prompts you sent show here. Tap one to enter the roulette.')+'</p><button type="button" class="twbtn" id="pqtw">'+(X.twg||'')+'<span>Sign in with Twitch</span></button></div>';
      var tw=$('pqtw'); if(tw) tw.addEventListener('click',function(){ X.twConnect(); }); return; }
    var q={}, n=S.quick.length, rows=''; S.quick.forEach(function(x){ q[x.slot]=x; });
    for(var k=1;k<=4;k++){ var x=q[k];
      if(S.edit===k) rows+='<form class="pq-it pq-edit" data-slot="'+k+'"><span class="pq-key">'+k+'</span><input maxlength="500" autocomplete="off" enterkeyhint="done" placeholder="Type an enemy" value="'+esc(x?x.text:'')+'" aria-label="Quick prompt '+k+'"><button type="submit" class="pq-btn go sm">Save</button></form>';
      else if(x) rows+=slot(x,k);
      else rows+='<div class="pq-it"><span class="pq-key off">'+k+'</span><button type="button" class="pq-slot0" data-edit="'+k+'">+ Add a prompt</button></div>'; }
    panel.innerHTML=(X.lobby?'':status())+'<div class="pq-grid"><div class="pq-hh">Quick prompts <b>'+n+'/4</b></div><div class="pq-qk">'+rows+'</div></div>'+(X.lobby?liveRow():'')+(S.err?'<p class="pq-err" role="status">'+esc(S.err)+'</p>':'');
    K.paint(panel);
    var f=panel.querySelector('.pq-edit input');
    if(f){ if(keep){ f.value=keep.v; if(keep.f){ f.focus(); try{ f.setSelectionRange(keep.a,keep.b); }catch(e){} } } else { f.focus(); f.setSelectionRange(f.value.length,f.value.length); } } }

  panel.addEventListener('click',function(e){ var t=e.target.closest('[data-go],[data-edit],[data-clear]'); if(!t||t.disabled) return;
    if(t.hasAttribute('data-go')){ if(X.lobby){ var cl=t.parentNode.querySelector('[data-clear]'); if(cl){ S.edit=+cl.getAttribute('data-clear'); draw(); } return; } enter(t.getAttribute('data-go')); return; }
    if(t.hasAttribute('data-edit')){ S.edit=+t.getAttribute('data-edit'); draw(); return; }
    if(t.hasAttribute('data-clear')){ setQuick(+t.getAttribute('data-clear'),''); return; } });
  panel.addEventListener('submit',function(e){ var f=e.target.closest('.pq-edit'); if(!f) return; e.preventDefault(); setQuick(+f.getAttribute('data-slot'),f.querySelector('input').value); });
  panel.addEventListener('keydown',function(e){ if(e.key==='Escape'&&S.edit){ S.edit=0; draw(); } });
  function setQuick(slot,t){ S.edit=0; S.err=''; t=String(t||'').replace(/\s+/g,' ').trim().slice(0,500);
    return api.quick(slot,t).then(function(j){ stateIn(j); },function(){ S.err='Couldn’t save that. Try again in a moment.'; draw(); }); }
  /* a full set of quick prompts: which one does it replace? (also the Originals' and the Enemies page's Copy) */
  function pickSlot(anchor,txt,done){ var old=document.querySelector('.pq-slots'); if(old) old.remove();
    var q={}; S.quick.forEach(function(x){ q[x.slot]=x; });
    var pop=document.createElement('div'); pop.className='pq-slots'; pop.setAttribute('role','dialog'); pop.setAttribute('aria-label','Save as a quick prompt');
    pop.innerHTML='<div class="pq-ttl">Save as a quick prompt</div>'+[1,2,3,4].map(function(k){ var x=q[k]; return '<button type="button" class="pq-sl'+(x?'':' e')+'" data-slot="'+k+'"><span class="pq-key'+(x?'':' off')+'">'+k+'</span><span>'+(x?esc(x.text):'Empty')+'</span></button>'; }).join('')+'<p>Replaces what was there.</p>';
    document.body.appendChild(pop);   /* (a centre-screen popup, prompts.css: it always fits, phones too. Mott 2026-12-15) */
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
    if(ok&&typeof ok.then==='function') ok.then(function(r){ if(r!==true){ S.err=typeof r==='string'&&r?r:'Couldn’t send it. Try again.'; S.sent=''; draw(); } });
    S.sent=t; S.sentAt=Date.now(); draw(); setTimeout(function(){ poll(true); },4000); }

  /* ---------------------------------------------------------------- polling */
  function stateIn(j){ if(!j||typeof j!=='object') return; S.on=!!j.on; S.at=Date.now(); S.quick=j.quick||[]; S.roulette=j.roulette||{phase:''}; S.rest_s=j.rest_s||1200; dot(); draw(); }
  function poll(now){ if(S.busy||document.hidden||(!signedIn()&&!DEMO)) return; if(!now&&Date.now()-S.at<2500) return; S.busy=true;
    api.state().then(stateIn,function(){}).then(function(){ S.busy=false; }); }
  /* the tab's dot: the roulette is open while you're on another tab (the room's phase, read cheaply) */
  var phaseAt=0;
  function dot(){ var p=phase(); bP.querySelector('.pq-dot').hidden=!(p.phase==='open'||p.phase==='warn')||S.shown; }
  function peek(now){ if(document.hidden||S.shown||!X.room||(!signedIn()&&!DEMO)||(!now&&Date.now()-phaseAt<4000)||Date.now()-phaseAt<900) return; phaseAt=Date.now();
    if(DEMO) return; X.rpc('roulette_state',{q_code:X.room}).then(function(r){ if(r&&typeof r==='object'){ S.roulette=r; S.at=Date.now(); dot(); trayTick(); } },function(){}); }
  setInterval(function(){ if(S.shown){ if(Date.now()-S.at>3000) poll(); else if(!S.edit) draw(); /* (nothing ticks under an open box) */ } else peek(); dot(); trayTick(); },1000);

  /* ---------------------------------------------------------------- the quick-pick tray
     (Mott 2026-12-15: "when a roulette starts (when the bot sends the roulette incoming message) maybe your 4 quick
     options can like slide up from the bottom of the screen, covering the bottom of the stream a bit? and it says
     'Pick one!'"; then: smaller, a little more room between the cards, no 1 2 3 labels, and "make them go away
     instantly once clicked, dont wait for the roulette to start".)
     When the roulette's warning starts, the quick prompts that are not resting slide up over the bottom of the stream.
     One click picks: the tray is gone at once, and the prompt is sent as the viewer's own chat line the moment the
     roulette opens (at once, if it is open already). No click: the tray stays through the open window and drops away
     when the roulette closes. The phase is the room's (roulette_state, asked every 4 s); a chat line from the bot asks
     at once, so the tray is up within a second of the warning. The line's words are never read. */
  var T={el:null,pick:'',gone:false,fresh:false,boot:false,idle:0,open:false};
  function trayHost(){ var s=$('stream'); return s&&!s.hidden&&s.offsetParent&&s.offsetHeight>120?s:null; }
  function trayCard(x){ var i=infoOf(x), t=x.text, L=K.lookOf(i.look), made=!!(i&&(i.owner||i.id)), classic=!made||!L.color||(L.frame==='default'&&L.bg==='plain'&&L.effect==='none');
    return '<button type="button" class="pcard pq-tF'+(classic?' classic':'')+(made?'':' pq-un')+'" data-pick="'+esc(t)+'" title="'+esc(t)+'"'+(made?' data-look="'+esc(JSON.stringify({color:L.color,frame:L.frame,bg:L.bg,effect:L.effect}))+'"':'')+'>'+
      (made?'<span class="pq-tp">'+K.stars(i.danger,2)+'</span><span class="pq-tsp">'+K.sprite(i.sprite,60,'')+'</span><span class="pq-tpl"><b><i class="pk">'+esc(i.name||'')+'</i></b></span>'
           :'<span class="pq-tsp"><span class="pq-unq">?</span></span><span class="pq-tpl"><span class="pq-tq">“'+esc(t)+'”</span></span>')+'</button>'; }
  function trayDown(now){ var e=T.el; if(!e) return; T.el=null; if(now){ e.remove(); return; } e.classList.remove('up'); setTimeout(function(){ e.remove(); },360); }
  function trayUp(h,list){ var e=document.createElement('div'); e.className='pq-tray'; e.setAttribute('role','group'); e.setAttribute('aria-label','Pick a quick prompt for the roulette');
    e.innerHTML='<div class="pq-trh"><b>Pick one!</b><span class="n"></span></div><div class="pq-trc">'+list.map(trayCard).join('')+'</div>'; h.appendChild(e); T.el=e; K.paint(e);
    e.addEventListener('click',function(ev){ var b=ev.target.closest('[data-pick]'); if(!b) return; T.pick=b.getAttribute('data-pick'); T.gone=true; trayDown(true); trayTick(); });
    void e.offsetWidth; e.classList.add('up'); }
  function trayTick(){ if(X.lobby) return; var p=phase(), live=p.phase==='warn'||p.phase==='open';
    /* (the quick prompts are read once when the page knows who is signed in, and again as each roulette's warning starts) */
    if(!T.boot&&signedIn()&&X.room){ T.boot=true; poll(true); }
    /* (between the warning's count reaching 0 and the next read saying "open" the phase is briefly unknown. That gap is the same
       roulette: a pick made in the warning is kept, and the tray stays away. Only a real pause of 12 s ends the roulette.) */
    if(!live){ if(!T.idle) T.idle=Date.now(); var gap=Date.now()-T.idle<12000;
      /* (a tray nobody picked from stays up through that gap too, with no number, until the roulette has opened and ended) */
      if(gap&&T.el&&!T.open){ var n0=T.el.querySelector('.n'); if(n0) n0.textContent=''; peek(true); return; }
      trayDown(); if(gap){ if(T.pick||T.gone||T.fresh) peek(true); return; }
      T.pick=''; T.gone=false; T.fresh=false; T.open=false; return; }
    T.idle=0; if(p.phase==='open') T.open=true;
    if(!T.fresh){ T.fresh=true; if(!S.shown) poll(true); }
    if(T.pick&&p.phase==='open'){ var t=T.pick; T.pick=''; enter(t); return; }
    if(T.gone||T.pick) return;
    var list=signedIn()&&!(S.sent&&Date.now()-S.sentAt<30000)?S.quick.filter(function(x){ return x&&x.text&&!restLeft(x); }).slice(0,4):[], h=list.length?trayHost():null;
    if(!h){ trayDown(); return; }
    if(T.el&&T.el.parentNode!==h) trayDown(true);
    if(!T.el) trayUp(h,list);
    var n=T.el.querySelector('.n'); if(n) n.textContent=p.left; }
  X.onChatLine=function(who){ if(String(who||'').toLowerCase()==='chatdungeonio') peek(true); };
  document.addEventListener('visibilitychange',function(){ if(!document.hidden&&S.shown) poll(true); });

  /* ---------------------------------------------------------------- Originals */
  var O={j:null,sort:'most',sel:'',view:'list',cust:null};
  /* want: a prompt (its key or its words) to open straight on its Customize card. In the site's Shop popup (X.lobby)
     Originals is the popup's whole page: closing it closes the popup. */
  function openOriginals(want){ shut(); wasMe=me(); want=typeof want==='string'?want.replace(/\s+/g,' ').trim().toLowerCase():''; var w=document.createElement('div'); w.className='pq-pop-w'; w.id='pqpop';
    w.innerHTML='<div class="pq-dim"></div><div class="pq-pop" role="dialog" aria-modal="true" aria-label="Originals"><div class="pq-hd"></div><div class="pq-bd"><p class="pq-none">Loading…</p></div></div>';
    document.body.appendChild(w); document.documentElement.classList.add('pq-open');
    w.querySelector('.pq-dim').addEventListener('click',closeOriginals);
    w.addEventListener('click',popClick); document.addEventListener('keydown',popKey);
    if(!signedIn()&&!DEMO){ drawHead(); w.querySelector('.pq-bd').innerHTML='<div class="pq-out"><p>Sign in with Twitch to see the enemies you made first.</p><button type="button" class="twbtn" id="pqtw2">'+(X.twg||'')+'<span>Sign in with Twitch</span></button></div>'; $('pqtw2').addEventListener('click',function(){ X.twConnect(); }); return; }
    O.view='list'; Promise.all([api.originals(),api.owned().catch(function(){ return null; })]).then(function(r){ var j=r[0], c=r[1]||{}; O.j=j; O.all=!!c.all; O.own={}; (c.owned||[]).forEach(function(k){ O.own[k]=1; });
      var hit=want&&(j&&j.list||[]).filter(function(x){ return String(x.key||'').toLowerCase()===want||String(x.text||'').replace(/\s+/g,' ').trim().toLowerCase()===want; })[0];
      if(hit) custOpen(hit.key); else drawPop(); },function(){ w.querySelector('.pq-bd').innerHTML='<p class="pq-none">Couldn’t load your originals. Try again in a moment.</p>'; }); }
  function shut(){ var w=$('pqpop'); if(w) w.remove(); document.documentElement.classList.remove('pq-open'); document.removeEventListener('keydown',popKey); clearInterval(ccT); }
  function closeOriginals(){ shut(); if(X.lobby) X.lobbyClose(); }
  function custOpen(key){ O.sel=key; var p=sel(); O.view='cust'; O.part=''; O.bslot=-1; O.cust=K.lookOf(p.look); O.cust.badges=(O.cust.badges||['','']).slice(); drawPop(); }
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
  function popClick(e){ var go=e.target.closest('[data-goto]');
    if(go){ e.preventDefault(); var where=go.getAttribute('data-goto'); if(X.lobby){ X.lobbyTab(where); return; }   /* (the popup's own tab; it puts Originals away) */
      closeOriginals(); if(where==='shop'){ var sb=$('shopbtn'); if(sb) sb.click(); } else if(X.sideTab) X.sideTab(where); return; }
    var t=e.target.closest('[data-close],[data-sort],[data-sel],[data-cust],[data-copy],[data-share],[data-back],[data-c],[data-part],[data-opt],[data-shut],[data-bslot],[data-badge]'); if(!t) return;
    if(t.hasAttribute('data-close')){ closeOriginals(); return; }
    if(t.hasAttribute('data-sort')){ O.sort=t.getAttribute('data-sort'); drawPop(); return; }
    if(t.hasAttribute('data-sel')){ custOpen(t.getAttribute('data-sel')); return; }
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

  /* ---------------------------------------------------------------- Customize card
     (Mott 2026-12-14, mockup https://claude.ai/artifact/T4xZ6HJLF2cdZdsRTizF8F) The card is huge, in the middle of the wall.
     Three stone buttons beside it hold just its frame, its background and its effect, each with an arm that reaches the
     part it changes. A button opens a tray with the options for that one part: only the looks the player owns (the same
     collection as their chatbox; the rest are hidden, nothing is locked), each shown as the part alone. A look goes on
     the card when it is clicked, never on hover. Colour is a row of chips under the card; a badge is changed by tapping
     its spot beside the name. */
  var PARTS=[['frame','Frame'],['bg','Background'],['effect','Effect']];
  function setOf(g){ var E=root.CDBOX; return g==='frame'?E.FRAMES:g==='bg'?E.BGS:E.FX; }
  function owns(g,id,set){ return !!(O.all||(set[id]&&set[id].free)||(O.own&&O.own[g+':'+id])); }
  function wornOf(L,g){ return L.color?L[g]:(g==='frame'?'default':g==='bg'?'plain':'none'); }
  var TICK='<svg width="12" height="10" viewBox="0 0 6 5" style="shape-rendering:crispEdges;vertical-align:-1px" aria-hidden="true"><path fill="currentColor" d="M5 0h1v1H5zM4 1h1v1H4zM3 2h1v1H3zM0 2h1v1H0zM1 3h1v1H1zM2 3h1v1H2z"/></svg>';
  /* the card being dressed: the standard card, big; its two badge spots are buttons (an empty one shows a +) */
  function ccBadge(L,i){ var id=(L.badges||[])[i]; return '<span class="pq-nb '+(i?'r':'l')+(O.part==='badge'&&O.bslot===i?' sel':'')+'" data-bslot="'+i+'" role="button" tabindex="0" aria-label="'+(i?'Right':'Left')+' badge" title="Badge">'+(id?K.mini(id):'<i class="cc-b0">+</i>')+'</span>'; }
  function ccCard(p,L){ var classic=!L.color||(L.frame==='default'&&L.bg==='plain'&&L.effect==='none');
    return '<div class="pcard pq-tF cc-big'+(classic?' classic':'')+'" data-look="'+esc(JSON.stringify({color:L.color,frame:L.frame,bg:L.bg,effect:L.effect}))+'">'+
      '<span class="pq-tp">'+K.stars(p.danger,3)+'</span><span class="pq-tsp">'+K.sprite(p.sprite,116,'')+'</span>'+
      '<span class="pq-tpl"><b class="hb">'+ccBadge(L,0)+'<i class="pk">'+esc(p.name||'')+'</i>'+ccBadge(L,1)+'</b><span class="pq-tq"><i class="pk">“'+esc(p.text)+'”</i></span></span><span class="pq-th">'+N(p.uses)+'<small>uses</small></span></div>'; }
  /* One part, drawn alone by the card engine. A frame sits on a blank: a dark, colourless card with the faint ghost of a
     creature and its name, so the frame is the only thing with colour. A background is the bare pattern. An effect plays
     round the same ghost card, thicker than on a real card so it reads at a glance (on its button: on the bare plate). */
  function partBuf(g,id,color,t,sm){ return K.part(g,id,color,t,sm); }   /* (the painter is cards.js's: the Shop shows the same pictures) */
  function blit(cv,o){ if(cv.width!==o.B.w||cv.height!==o.B.h){ cv.width=o.B.w; cv.height=o.B.h; cv.style.width=o.B.w*o.Z+'px'; cv.style.height=o.B.h*o.Z+'px'; } var cx=cv.getContext('2d'), im=cx.createImageData(o.B.w,o.B.h); im.data.set(o.B.d); cx.putImageData(im,0,0); }
  function ccRoot(){ return document.querySelector('#pqpop .cc'); }
  function ccParts(t){ var r=ccRoot(); if(!r||!O.cust) return; [].forEach.call(r.querySelectorAll('canvas.cc-pc'+(t==null?'':'.effect')),function(cv){ blit(cv,partBuf(cv.getAttribute('data-g'),cv.getAttribute('data-id'),O.cust.color,t,cv.classList.contains('sm'))); }); }
  /* the tray: the options for one part (or the badges this creature has earned, for one of its two badge spots) */
  function ccTray(){ var p=sel(), L=O.cust, g=O.part; if(!g||!p) return '';
    var X='<button type="button" class="pq-x" data-shut aria-label="Close">×</button>';
    if(g==='badge'){ var got=(p.badges||[]).filter(function(id){ return K.BADGES.some(function(q){ return q.id===id; }); });
      return '<div class="cc-th"><h2>'+(O.bslot?'Right':'Left')+' badge</h2><span>'+got.length+' earned</span>'+X+'</div><div class="cc-opts cc-bopts">'+
        (got.length?'<button type="button" class="cc-bd'+(L.badges[O.bslot]?'':' on')+'" data-badge=""><span class="cc-bn"><i class="cc-b0"></i></span><b>None</b><small>&nbsp;</small></button>':'')+
        got.map(function(id){ var b=K.BADGES.filter(function(q){ return q.id===id; })[0]; return '<button type="button" class="cc-bd'+(L.badges[O.bslot]===id?' on':'')+'" data-badge="'+id+'">'+K.badge(id,2)+'<b>'+esc(b.name)+'</b><small>'+esc(b.desc)+'</small></button>'; }).join('')+
        (got.length?'':'<p class="cc-more">This creature hasn’t earned a badge yet.</p>')+'</div>'; }
    var set=setOf(g), ids=Object.keys(set).filter(function(id){ return owns(g,id,set)||wornOf(L,g)===id; }), nm=PARTS.filter(function(P){ return P[0]===g; })[0][1];
    return '<div class="cc-th"><h2>'+nm+'</h2><span>'+ids.length+' in your collection</span>'+X+'</div><div class="cc-opts">'+
      ids.map(function(id){ var on=wornOf(L,g)===id; return '<button type="button" class="cc-opt'+(on?' on':'')+'" data-opt="'+g+':'+id+'"'+(on?' aria-pressed="true"':'')+'>'+(on?'<i class="on-chip">'+TICK+' Wearing</i>':'')+'<canvas class="cc-pc '+g+'" data-g="'+g+'" data-id="'+id+'"></canvas><span class="nm">'+esc(set[id].name||id)+'</span></button>'; }).join('')+
      '<p class="cc-more">Get more from <a href="#" data-goto="quests">Quests</a> and the <a href="#" data-goto="shop">Shop</a></p></div>'; }
  function drawCust(bd){ var p=sel(), L=O.cust, E=root.CDBOX;
    bd.innerHTML='<div class="cc-w"><div class="cc'+(O.part?' open':'')+'"><div class="cc-wall wall"><div class="cc-main"><div class="cc-cl"><svg class="cc-lines" aria-hidden="true"></svg>'+
      '<div class="cc-tags">'+PARTS.map(function(P){ var id=wornOf(L,P[0]); return '<button type="button" class="cc-tag'+(O.part===P[0]?' on':'')+'" data-part="'+P[0]+'" aria-label="'+P[1]+': '+esc(setOf(P[0])[id]&&setOf(P[0])[id].name||id)+'" title="'+P[1]+'"><span class="sm"><canvas class="cc-pc sm '+P[0]+'" data-g="'+P[0]+'" data-id="'+id+'"></canvas></span></button>'; }).join('')+'</div>'+
      '<div class="cc-cardw"><div id="ccbig">'+ccCard(p,L)+'</div></div></div>'+
      '<div class="cc-sw"><button type="button" class="cl'+(L.color?'':' on')+'" data-c="" title="Classic card" aria-label="Classic card"></button>'+E.BASICS.map(function(c){ return '<button type="button" style="background:'+c+'" class="'+(L.color===c?'on':'')+'" data-c="'+c+'" aria-label="Color '+c+'"></button>'; }).join('')+'</div>'+
      '</div><div class="cc-tray"><div class="cc-tin">'+ccTray()+'</div></div></div>'+
      '<div class="pq-ft"><button type="button" class="pq-btn" data-back>← Back</button><span class="pq-saved" id="pqsaved" role="status"></span><span class="pq-acts"><button type="button" class="pq-btn" data-copy="'+esc(p.text)+'">'+K.COPY+' Copy</button><button type="button" class="pq-btn" data-share="'+esc(p.text)+'" data-id="'+(p.id|0)+'">'+K.SHARE+' Share</button></span></div></div></div>';
    K.paint(bd); ccParts(); ccLines(); ccFx(); }
  /* the arms: from each button to the part of the card it changes */
  function ccLines(){ var r=ccRoot(); if(!r) return; var sv=r.querySelector('.cc-lines'), cl=r.querySelector('.cc-cl'), big=r.querySelector('.cc-big'); if(!sv||!big) return;
    var c=cl.getBoundingClientRect(), b=big.getBoundingClientRect(), phone=getComputedStyle(cl).flexDirection.indexOf('column')===0, h='';
    var at=phone?{frame:[.03,.985],bg:[.5,.9],effect:[1.05,.8]}:{frame:[.012,.1],bg:[.1,.5],effect:[-.035,.9]};
    [].forEach.call(r.querySelectorAll('.cc-tag'),function(t){ var q=t.getBoundingClientRect(), g=t.getAttribute('data-part'), a=at[g], x1, y1, x2=Math.round(b.left-c.left+b.width*a[0]), y2=Math.round(b.top-c.top+b.height*a[1]), d;
      if(phone){ x1=Math.round(q.left-c.left+q.width/2); y1=Math.round(q.top-c.top); d='M'+x1+' '+y1+'V'+(y1-10)+'H'+x2+'V'+y2; }
      else { x1=Math.round(q.right-c.left); y1=Math.round(q.top-c.top+q.height/2); d='M'+x1+' '+y1+'H'+Math.round(x1+(b.left-c.left-x1)*.45)+'V'+y2+'H'+x2; }
      h+='<g class="'+(O.part===g?'on':'')+'" data-g="'+g+'"><path class="o" d="'+d+'"/><path class="i" d="'+d+'"/><rect class="d" x="'+(x2-7)+'" y="'+(y2-7)+'" width="14" height="14"/></g>'; });
    sv.innerHTML=h; }
  var ccRz=0; root.addEventListener('resize',function(){ clearTimeout(ccRz); ccRz=setTimeout(ccLines,180); });
  /* effects move: the big card's (as in the game) and the ones in the buttons and the tray */
  var ccT=0;
  function ccFx(){ clearInterval(ccT); var r=ccRoot(), E=root.CDBOX; if(!r) return; var t0=Date.now(), list=[];
    [].forEach.call(r.querySelectorAll('.cc-big canvas.fx'),function(cv){ var L=JSON.parse(cv.parentNode.getAttribute('data-look')||'{}'), fx=E.FX[L.effect]; if(!fx) return;
      list.push({cv:cv,fx:fx,T:E.tones(E.rgb(L.color||'#9a4dff')),G:{x:E.M,y:E.M,w:cv.width-2*E.M,h:cv.height-2*E.M},cx:cv.getContext('2d')}); });
    ccT=setInterval(function(){ if(!r.isConnected){ clearInterval(ccT); return; } if(document.hidden) return; var t=2.3+(Date.now()-t0)/1000; ccParts(t);
      list.forEach(function(o){ if(!o.cv.isConnected) return; var B=new E.Buf(o.cv.width,o.cv.height); try{ o.fx.draw(B,o.G,o.T,t); }catch(e){ return; } var im=o.cx.createImageData(B.w,B.h); im.data.set(B.d); o.cx.putImageData(im,0,0); }); },90); }
  /* opening, closing or changing the tray never rebuilds the screen: the tray pushes in, the card and its buttons slide,
     lean into the move and settle; closing pulls it all back */
  var ccShut=0;
  function ccSet(g,bi){ var r=ccRoot(); if(!r) return; var was=O.part; O.part=g; O.bslot=g==='badge'?bi:-1; clearTimeout(ccShut);
    var tin=r.querySelector('.cc-tin'), cl=r.querySelector('.cc-cl');
    [].forEach.call(r.querySelectorAll('.cc-tag'),function(t){ t.classList.toggle('on',t.getAttribute('data-part')===g); });
    [].forEach.call(r.querySelectorAll('.cc-big .pq-nb'),function(n){ n.classList.toggle('sel',g==='badge'&&+n.getAttribute('data-bslot')===bi); });
    [].forEach.call(r.querySelectorAll('.cc-lines g'),function(n){ n.setAttribute('class',n.getAttribute('data-g')===g?'on':''); });
    function kick(el,c){ el.classList.remove('lean-l','lean-r','in','out','swapin'); void el.offsetWidth; el.classList.add(c); }
    if(g){ tin.innerHTML=ccTray(); ccParts(); if(!was){ r.classList.add('open'); kick(cl,'lean-l'); kick(tin,'in'); } else kick(tin,'swapin'); }
    else if(was){ r.classList.remove('open'); kick(cl,'lean-r'); kick(tin,'out'); ccShut=setTimeout(function(){ if(!O.part&&tin.isConnected) tin.innerHTML=''; },460); } }
  var saveT=0;
  function custClick(t){ var p=sel(), L=O.cust; if(!p||!L) return;
    if(t.hasAttribute('data-shut')){ ccSet('',-1); return; }
    if(t.hasAttribute('data-bslot')){ var bi=+t.getAttribute('data-bslot'); if(O.part==='badge'&&O.bslot===bi) ccSet('',-1); else ccSet('badge',bi); return; }
    if(t.hasAttribute('data-part')){ var g=t.getAttribute('data-part'); ccSet(O.part===g?'':g,-1); return; }
    var zap='';
    if(t.hasAttribute('data-c')){ var c=t.getAttribute('data-c'); L.color=c; if(!c){ L.frame='default'; L.bg='plain'; L.effect='none'; } else if(L.frame==='default') L.frame='plain'; }
    else if(t.hasAttribute('data-opt')){ var a=t.getAttribute('data-opt').split(':'); zap=a[0]; if(!L.color){ L.color='#ffb23a'; if(a[0]!=='frame') L.frame='plain'; } L[a[0]]=a[1]; if(a[0]==='frame'&&a[1]==='default'){ L.color=''; L.bg='plain'; L.effect='none'; } }
    else if(t.hasAttribute('data-badge')){ if(O.bslot<0) return; var id=t.getAttribute('data-badge'), b=L.badges; if(id&&b[1-O.bslot]===id) b[1-O.bslot]=''; b[O.bslot]=id; }
    else return;
    /* the look is on the card at once: it flashes and lands with a small pop, and the arm of the part that changed lights up */
    var sc=document.querySelector('#pqpop .cc-opts'), st=sc?[sc.scrollTop,sc.scrollLeft]:null;
    drawPop(); sc=document.querySelector('#pqpop .cc-opts'); if(sc&&st){ sc.scrollTop=st[0]; sc.scrollLeft=st[1]; }
    var bw=$('ccbig'); if(bw) bw.classList.add('swap'); if(zap){ var ln=document.querySelector('#pqpop .cc-lines g.on'); if(ln) ln.setAttribute('class','on zap'); }
    clearTimeout(saveT); var sv=$('pqsaved'); if(sv) sv.textContent='';
    saveT=setTimeout(function(){ api.card(p.key,L).then(function(row){ if(row&&row.key){ for(var i=0;i<O.j.list.length;i++) if(O.j.list[i].key===row.key) O.j.list[i]=row; } var s=$('pqsaved'); if(s) s.textContent='Saved'; },
      function(e){ var s=$('pqsaved'); if(s) s.textContent=String(e&&e.message||'')==='locked'?'You don’t own that look yet.':'Couldn’t save. Try again.'; }); },350); }

  /* the Enemies page and others can open a slot picker here too */
  root.CDPROMPTS={open:function(){ X.pTab('prompts'); show(true); },originals:openOriginals,shut:function(){ shut(); mineShut(); },pickSlot:pickSlot,mine:mine};
  /* signed in later (or out): start again */
  var wasMe=me(); setInterval(function(){ if(me()!==wasMe){ wasMe=me(); S.at=0; S.quick=[]; O.j=null; O.sel=''; if(S.shown) poll(true); } },1500);
  if(/[?&]tab=prompts\b/.test(location.search)) setTimeout(function(){ bP.click(); },800);
  if(DEMO) setTimeout(function(){ bP.click(); },600);
})(window);
