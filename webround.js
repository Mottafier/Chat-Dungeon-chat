/* Chat Dungeon: the WEBSITE ROULETTE on a stream page (Mott 2026-12-18). In a website round only enemies sent here count
   ("Website roulette!": only enemies sent at chatdungeon.io count this round), so a viewer who just came over from
   Twitch chat must see at once where to type one, before anything asks them to sign in:
     1. the bottom of the chat column (where "Connect with Twitch to chat" sits) becomes an orange "Type your enemy" box
        with the round's clock, a few tap-to-fill ideas and Send. Twitch isn't mentioned.
     2. Send, signed out: the enemy is HELD (this device) and only now comes "Continue with Twitch". Back from Twitch,
        the held enemy goes in by itself the moment the account is ready.
     3. In: a slim "You're in!" strip with the clock sits above the normal message box, until the round closes.
     4. Too late (the round closed first): "Just missed it", and the enemy can be saved for the next roulette, which
        sends it by itself when the next normal or website roulette opens.
   An entry goes in through the page (CDX.enter: a website line, and the viewer's own Twitch line when their chat is
   connected here; browser-chat.js makes the two one line in the game). In this page's chat every website entry of the
   round shows in its sender's chatbox look (custom.js's engine); other lines stay plain. Nothing pins.
   The round comes from the room's roulette_state ({phase, left, round, entries:[{name, text, look}]}), asked every 3 s.
   A database without round says nothing about one, and nothing here shows. ?webround=demo pretends. */
(function(){
  'use strict';
  var X=window.CDX; if(!X){ document.addEventListener('cdx',function(){ X=window.CDX; boot(); },{once:true}); } else setTimeout(boot,0);
  var DEMO=/[?&]webround=demo\b/.test(location.search);
  var HELD='cdWebHeld', NEXT='cdWebNext', HOLD_MS=10*60000, NEXT_MS=30*60000;
  var R={phase:'',left:0,round:'',entries:[],at:0}, openRound='', mine=null, sending=false, late=null, chips=null, roundId=0, askAt=0, wasOpen=false;
  var IDEAS=['a goose holding a knife','evil shopping cart','angry toaster','a wizard made entirely of bees','haunted vending machine','giant spoon that wants revenge','a crab with a lawyer','tax season in a trench coat'];
  function $(i){ return document.getElementById(i); }
  function esc(t){ return String(t==null?'':t).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function key(t){ return String(t||'').toLowerCase().replace(/['\u2019`]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim(); }
  function jget(k){ try{ return JSON.parse(localStorage.getItem(k)||'null'); }catch(e){ return null; } }
  function jset(k,v){ try{ if(v) localStorage.setItem(k,JSON.stringify(v)); else localStorage.removeItem(k); }catch(e){} }
  function signedIn(){ return DEMO?demo.signed:!!(X.account&&X.me&&!X.guest); }
  function left(){ return Math.max(0,(R.left|0)-Math.floor((Date.now()-R.at)/1000)); }
  function open(){ return R.phase==='open'&&left()>0; }
  function webOpen(){ return open()&&R.round==='web'; }
  function clock(){ var s=left(); return Math.floor(s/60)+':'+('0'+s%60).slice(-2); }
  function held(){ var h=jget(HELD); return h&&h.room===X.room&&Date.now()-h.at<HOLD_MS&&h.text?h:null; }
  function saved(){ var h=jget(NEXT); return h&&h.room===X.room&&Date.now()-h.at<NEXT_MS&&h.text?h:null; }
  function whoName(){ return String(X.channel||'the streamer'); }

  var css=document.createElement('style'); css.textContent=[
  '.wr{margin:6px;padding:12px;border:3px solid #ff9a2e;border-radius:10px;background:#1d1208;box-shadow:0 0 18px rgba(255,154,46,.45);display:flex;flex-direction:column;gap:9px;color:#fff3e2;font:14px/1.4 Inter,system-ui,sans-serif;animation:wrpop .3s cubic-bezier(.2,.9,.3,1.3) both}',
  '@keyframes wrpop{from{transform:scale(.92);opacity:0}to{transform:none;opacity:1}}',
  '.wr.tw{border-color:#9146ff;background:#170f2a;box-shadow:0 0 18px rgba(145,70,255,.5)}.wr.late{border-color:#8b6cff;background:#151028;box-shadow:none}',
  '.wr-h{display:flex;align-items:center;justify-content:space-between;gap:8px}.wr-h b{font:700 20px/1.1 "Courier New",monospace;color:#fff}.wr-h i{font:700 18px "Courier New",monospace;font-style:normal;color:#ffcf4a;background:#000;border-radius:5px;padding:2px 8px}',
  '.wr p{margin:0;color:#f0dcc4}.wr.tw p,.wr.late p{color:#dcd4f5}.wr p b{color:#fff}',
  '.wr textarea{height:58px;box-sizing:border-box;width:100%;resize:none;border-radius:7px;border:2px solid #ff9a2e;background:#0b0705;color:#fff;font:16px Inter,system-ui,sans-serif;padding:9px}.wr.late textarea{border-color:#8b6cff;background:#0b0817}',
  '.wr-c{display:flex;gap:6px;flex-wrap:wrap}.wr-c button{min-height:34px;padding:0 10px;border-radius:17px;border:1px solid #7a5a36;background:#2c1c0d;color:#fff3e2;font:13px Inter,system-ui,sans-serif;cursor:pointer}',
  '.wr-go{min-height:46px;border:0;border-radius:8px;background:#ff9a2e;color:#1a0f04;font:800 17px Inter,system-ui,sans-serif;cursor:pointer}.wr-go:disabled{opacity:.6;cursor:default}.wr.late .wr-go{background:#8b6cff;color:#fff}',
  '.wr-n{font-size:13px;color:#e8cfae;text-align:center}.wr-n b{color:#5ee08a}.wr.tw .wr-n{color:#cfc5ee}.wr-n.err{color:#ff8a7a}',
  '.wr-held{border:2px dashed #ff9a2e;border-radius:7px;padding:8px 10px;background:#0b0705}.wr-held small{display:block;font:700 11px Inter,system-ui,sans-serif;letter-spacing:.06em;color:#ffb866}.wr-held span{font-size:16px;color:#fff;overflow-wrap:anywhere}',
  '.wr .twbtn{width:100%;min-height:46px;justify-content:center}',
  '.wr-x{align-self:center;border:0;background:none;color:#a99bd0;font:13px Inter,system-ui,sans-serif;cursor:pointer;text-decoration:underline}',
  '.wr-in{margin:6px 8px 0;padding:8px 12px;border:2px solid #5ee08a;border-radius:8px;background:#0d1f14;display:flex;align-items:center;justify-content:space-between;gap:8px;animation:wrpop .3s cubic-bezier(.2,.9,.3,1.3) both}',
  '.wr-in b{font:700 18px "Courier New",monospace;color:#fff}.wr-in i{font:700 17px "Courier New",monospace;font-style:normal;color:#ffcf4a;background:#000;border-radius:5px;padding:2px 8px}',
  '.ol.wr-ent{padding:10px 8px}.ol.wr-ent .cz-box{display:inline-flex;margin:0 10px;max-width:calc(100% - 20px);box-sizing:border-box;font-size:15px;padding:9px 13px;min-height:38px;cursor:default}'
  ].join('\n'); document.head.appendChild(css);

  /* ---------------------------------------------------------------- the box */
  function osend(){ return $('osend'); }
  function boxEl(){ var b=$('wrbox'), f=osend(); if(!f) return null; if(!b){ b=document.createElement('div'); b.id='wrbox'; f.parentNode.insertBefore(b,f); } return b; }
  function stripEl(){ var s=$('wrin'), f=osend(); if(!f) return null; if(!s){ s=document.createElement('div'); s.id='wrin'; s.className='wr-in'; s.setAttribute('role','status'); s.innerHTML='<b>You\u2019re in!</b><i></i>'; f.parentNode.insertBefore(s,f); } return s; }
  function hideBox(){ var b=$('wrbox'); if(b) b.remove(); var f=osend(); if(f) f.style.display=''; }
  function hideStrip(){ var s=$('wrin'); if(s) s.remove(); }
  var shown='', shownKind='';
  function show(kind,html){ var b=boxEl(); if(!b) return; var f=osend(); if(f) f.style.display='none';
    if(shown===kind+html&&b.firstChild) return; var ta=b.querySelector('textarea'), typed=ta?ta.value:'', focus=ta&&document.activeElement===ta, had=b.firstChild&&shownKind===kind;
    shown=kind+html; shownKind=kind; b.innerHTML=html; var t2=b.querySelector('textarea'); if(t2&&typed) t2.value=typed; if(t2&&focus) t2.focus(); if(had&&b.firstChild) b.firstChild.style.animation='none'; }
  function count(){ var n=(R.entries||[]).length; return n?'<b>'+n+'</b> '+(n===1?'entry':'entries')+' so far. Send yours and it is 1 in '+(n+1):'<b>No</b> entries yet. Be the only one'; }
  var err='';
  function drawType(){
    if(!chips){ var a=IDEAS.slice(); for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)), t=a[i]; a[i]=a[j]; a[j]=t; } chips=a.slice(0,2); }
    show('type','<div class="wr"><div class="wr-h"><b>Type your enemy</b><i data-clock></i></div>'+
      '<p>It comes to life and attacks <b>'+esc(whoName())+'</b>. This round only enemies sent here count.</p>'+
      '<textarea maxlength="500" placeholder="a goose holding a knife" aria-label="Your enemy" enterkeyhint="send"></textarea>'+
      '<div class="wr-c">'+chips.map(function(c){ return '<button type="button" data-chip="'+esc(c)+'">'+esc(c)+'</button>'; }).join('')+'</div>'+
      '<button type="button" class="wr-go" data-go'+(sending?' disabled':'')+'>'+(sending?'Sending\u2026':'Send enemy')+'</button>'+
      '<div class="wr-n'+(err?' err':'')+'" data-n>'+(err?esc(err):'')+'</div></div>'); fill(); }
  /* the clock and the count change every second: filled in place, so the box itself (and what's typed in it) stays */
  function fill(){ var c=document.querySelector('#wrbox [data-clock]'); if(c) c.textContent=clock(); var n=document.querySelector('#wrbox [data-n]'); if(n&&!err&&n.innerHTML!==count()) n.innerHTML=count(); }
  function drawHeld(h){
    show('held','<div class="wr tw"><div class="wr-h"><b>Last step</b><i data-clock></i></div>'+
      '<div class="wr-held"><small>YOUR ENEMY, HELD FOR YOU</small><span>'+esc(h.text)+'</span></div>'+
      '<p>The game shows your Twitch name on your enemy.</p>'+
      '<button type="button" class="twbtn otw" data-tw>'+(X.twg||'')+'<span>Continue with Twitch</span></button>'+
      '<div class="wr-n">One tap. Your enemy is sent the moment you are back.</div></div>'); fill(); }
  function drawLate(){
    show('late','<div class="wr late"><div class="wr-h"><b>Just missed it</b><i style="color:#cfc5ee">closed</i></div>'+
      '<p>Type your enemy now and it goes into the <b>next roulette</b> on its own.</p>'+
      '<textarea maxlength="500" placeholder="a goose holding a knife" aria-label="Your enemy"></textarea>'+
      '<button type="button" class="wr-go" data-save>Save for the next roulette</button><button type="button" class="wr-x" data-x>No thanks</button></div>');
    var ta=$('wrbox').querySelector('textarea'); if(ta&&!ta.value&&late&&late.text) ta.value=late.text; }
  function drawSaved(h){
    show('saved','<div class="wr late"><div class="wr-h"><b>Saved</b><i style="color:#cfc5ee">next roulette</i></div>'+
      '<div class="wr-held" style="border-color:#8b6cff;background:#0b0817"><small style="color:#bfa9ff">GOES IN BY ITSELF</small><span>'+esc(h.text)+'</span></div>'+
      '<button type="button" class="wr-x" data-unsave>Take it back</button></div>'); }

  document.addEventListener('click',function(e){ var b=$('wrbox'); if(!b||!b.contains(e.target)) return;
    var c=e.target.closest('[data-chip]'); if(c){ var ta=b.querySelector('textarea'); if(ta){ ta.value=c.getAttribute('data-chip'); ta.focus(); } return; }
    if(e.target.closest('[data-go]')){ var t=(b.querySelector('textarea')||{}).value||''; send(t,e); return; }
    if(e.target.closest('[data-tw]')){ if(DEMO){ demo.signed=true; tick(); return; } X.twChat(e); return; }
    if(e.target.closest('[data-save]')){ var s=((b.querySelector('textarea')||{}).value||'').replace(/\s+/g,' ').trim(); if(!s) return;
      jset(NEXT,{room:X.room,text:s.slice(0,500),at:Date.now()}); jset(HELD,null); late=null; tick(); return; }
    if(e.target.closest('[data-x]')){ late=null; jset(HELD,null); hideBox(); shown=''; return; }
    if(e.target.closest('[data-unsave]')){ jset(NEXT,null); hideBox(); shown=''; return; } });
  document.addEventListener('keydown',function(e){ var b=$('wrbox'); if(!b||e.key!=='Enter'||e.shiftKey||!b.contains(e.target)||e.target.tagName!=='TEXTAREA') return;
    e.preventDefault(); var go=b.querySelector('[data-go],[data-save]'); if(go) go.click(); });

  /* Send: signed in, it goes in now; signed out, it's held and Twitch comes next */
  function send(t,ev){ t=String(t||'').replace(/\s+/g,' ').trim().slice(0,500); err='';
    if(!t){ err='Type an enemy first.'; drawType(); return; }
    if(!signedIn()){ jset(HELD,{room:X.room,text:t,at:Date.now(),round:roundId}); tick(); return; }
    go(t); }
  function go(t){ if(sending) return;
    /* (an entry counts only once the roulette is open, Mott 2026-12-24: "dont accept entries until the roulette starts";
       one sent before would be dropped by the game, so it is never sent then) */
    if(!DEMO&&!open()){ err='The roulette isn\u2019t open yet.'; drawType(); return; }
    sending=true; err=''; drawType();
    var p=DEMO?new Promise(function(r){ setTimeout(function(){ r(true); },400); }):X.enter(t);
    p.then(function(ok){ sending=false;
      if(ok===true){ mine={text:t,at:Date.now(),round:roundId}; jset(HELD,null); if(DEMO){ R.entries.push({name:'you',text:t}); }
        if(!X.twChatOn&&!DEMO) echo(t);   /* (not in Twitch chat from here: this page shows the entry itself) */
        setTimeout(function(){ ask(true); },2500); }
      else err=typeof ok==='string'&&ok?ok:'Couldn\u2019t send it. Try again.';   /* (why the site refused it, when it said: X.enter) */
      tick(); }); }
  /* the entry in this page's chat, for a viewer whose Twitch chat isn't connected here (no Twitch line of theirs comes) */
  function echo(t){ var L=document.querySelector('.olog'); if(!L) return; var d=document.createElement('div'); d.className='ol'; d.oc={login:String(X.me||'').toLowerCase(),name:X.me,text:t};
    L.appendChild(d); dress(d,{name:X.me,text:t,look:myLook()},true); L.scrollTop=L.scrollHeight; }
  function myLook(){ var me=String(X.twLogin||X.me||'').toLowerCase(), e=(R.entries||[]).filter(function(x){ return String(x.name||'').toLowerCase()===me&&x.look; })[0]; return e?e.look:null; }

  /* ---------------------------------------------------------------- entries in chatbox looks */
  function entryFor(login,text){ var k=key(text), l=String(login||'').toLowerCase();
    var e=(R.entries||[]).filter(function(x){ return String(x.name||'').toLowerCase()===l&&key(x.text)===k; })[0];
    if(e) return e; if(mine&&key(mine.text)===k&&l&&(l===String(X.twLogin||'').toLowerCase()||l===String(X.me||'').toLowerCase())) return {name:login,text:text,look:myLook()}; return null; }
  function dress(d,e,force){ if(!window.CDBOX||(!force&&d.classList.contains('wr-ent'))) return; d.classList.add('wr-ent');
    var L=e.look||{}, look={frame:L.frame||'default',bg:L.bg||'plain',effect:L.effect||'none'}, color=/^#[0-9a-f]{6}$/i.test(L.color||'')?L.color:'#bf94ff';
    mkBox(d,{name:(d.oc&&d.oc.name)||e.name,text:e.text,look:look,color:color}); }
  function rescan(){ var L=document.querySelector('.olog'); if(!L) return; var all=L.querySelectorAll('.ol'); for(var i=Math.max(0,all.length-80);i<all.length;i++){ var d=all[i], o=d.oc;
    if(o&&o.login&&!d.classList.contains('wr-ent')){ var e=entryFor(o.login,o.text); if(e) dress(d,e); } } }
  /* a chat line in a chatbox look, drawn with the site's own engine (custom.js CDBOX), as the Customize screen draws it */
  function mkBox(host,o){ var E=window.CDBOX, Z=3, M=E.M;
    host.innerHTML='<span class="cz-box"><canvas class="cz-back"></canvas><span class="cz-txt"><b></b><span></span></span><canvas class="cz-fx"></canvas></span>';
    var box=host.firstChild, back=box.querySelector('.cz-back'), fx=box.querySelector('.cz-fx'), st={look:o.look,color:o.color,dirty:true,B:null,F:null,G:null}, t0=0, last=0;
    [back,fx].forEach(function(c){ c.style.left=c.style.top=(-M*Z)+'px'; });
    box.querySelector('b').textContent=o.name; box.querySelector('.cz-txt span').textContent=': '+o.text;
    function size(){ var w=Math.ceil(box.offsetWidth/Z), h=Math.ceil(box.offsetHeight/Z); if(!w||!h) return; st.G={x:M,y:M,w:w,h:h};
      [back,fx].forEach(function(c){ c.width=w+2*M; c.height=h+2*M; c.style.width=c.width*Z+'px'; c.style.height=c.height*Z+'px'; }); st.B=new E.Buf(w+2*M,h+2*M); st.F=new E.Buf(w+2*M,h+2*M); st.dirty=true; }
    function put(cv,B){ var cx=cv.getContext('2d'), im=cx.createImageData(B.w,B.h); im.data.set(B.d); cx.putImageData(im,0,0); }
    function frame(now){ if(!box.isConnected) return; requestAnimationFrame(frame); if(now-last<80) return; last=now; if(!st.G) size(); if(!st.G) return; if(!t0) t0=now;
      var L=st.look, classic=L.frame==='default'&&L.bg==='plain'&&L.effect==='none', dflt=L.frame==='default';
      box.classList.toggle('cz-classic',classic); var T=E.tones(E.rgb(st.color));
      if(st.dirty){ st.B.clear(); E.paint(st.B,st.G,{frame:L.frame,bg:L.bg},T); put(back,st.B); st.dirty=false; box.querySelector('b').style.color=dflt?'#d9b8ff':E.hex(T.name); }
      if(!classic){ st.F.clear(); (E.FX[L.effect]||E.FX.none).draw(st.F,st.G,T,(now-t0)/1000+1.7); put(fx,st.F); } }
    requestAnimationFrame(frame); return box; }

  /* ---------------------------------------------------------------- the round */
  function stateIn(r){ if(!r||typeof r!=='object') return; var was=R.round+'|'+R.phase;
    R.phase=String(r.phase||''); R.left=r.left|0; R.round=String(r.round||''); R.at=Date.now(); R.entries=Array.isArray(r.entries)?r.entries.slice(0,40):[];
    if(was!==R.round+'|'+R.phase&&open()) roundId++; rescan(); tick(); }
  function ask(now){ if(DEMO||!X.room||document.hidden||(!now&&Date.now()-askAt<2800)) return; askAt=Date.now();
    X.rpc('roulette_state',{q_code:X.room}).then(stateIn,function(){}); }
  function tick(){
    var o=open(), web=webOpen(), h=held(), s=saved();
    if(o&&!wasOpen){ mine=null; chips=null; err=''; late=null; }   /* (a new roulette) */
    /* the enemy saved for the next roulette goes in by itself (a normal or website round: a sub or bit round can't take it) */
    if(o&&s&&signedIn()&&!sending&&(R.round==='web'||R.round===''||R.round==='chat')){ jset(NEXT,null); go(s.text); }
    if(web){
      if(mine){ hideBox(); shown=''; var st=stripEl(); if(st) st.querySelector('i').textContent=clock(); }
      else { hideStrip(); if(h&&signedIn()&&!sending) go(h.text); else if(h&&!sending) drawHeld(h); else drawType(); }
    } else {
      hideStrip();
      if(wasOpen&&openRound==='web'&&!mine){ var b=$('wrbox'), ta=b&&b.querySelector('textarea'), t=(h&&h.text)||(ta&&ta.value.trim())||''; if(t||h) late={text:t,at:Date.now()}; }
      if(h&&!wasOpen&&!late) late={text:h.text,at:Date.now()};   /* (back from Twitch after the round closed) */
      if(late&&Date.now()-late.at>120000) late=null;
      if(late) drawLate(); else if(s&&!o) drawSaved(s); else { hideBox(); shown=''; }
    }
    wasOpen=o; if(o) openRound=R.round; }
  /* ?webround=demo: a pretend website round (no database), signed out until Continue with Twitch */
  var demo={signed:false};
  function boot(){ X=window.CDX; if(!X) return;
    X.onChatMsg=function(d,login,text){ var e=entryFor(login,text); if(e) dress(d,e); };
    if(DEMO){ stateIn({phase:'open',left:60,round:'web',entries:[{name:'lilbean',text:'a wizard made entirely of bees',look:{frame:'gold',bg:'plain',effect:'none',color:'#f5c542'}}]});
      setTimeout(function(){ R.phase=''; R.left=0; tick(); },60000); }
    setInterval(function(){ ask(false); tick(); },500);
    document.addEventListener('visibilitychange',function(){ if(!document.hidden) ask(true); });
    ask(true); }
  window.CDWEB={state:function(){ return {R:R,mine:mine,held:held(),saved:saved(),late:late}; },_in:stateIn};
})();
