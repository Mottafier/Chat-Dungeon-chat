/* Chat Dungeon: the top bar's right side and the Shop popup, one copy for the homepage and every text page
   (How to play, Enemies, an enemy, a maker, Streamers, News, About...). It used to live inside index.html, and the
   text pages had only a Shop link and Play (Mott 2026-12-15: "what happened to the icons and other options and my
   profile?").
   - The page's header holds an empty <span class="tbr" id="tbr"> and loads this file right after the header, so the
     bar is whole on the first paint. Styles: topbar.css.
   - Signed out: Shop and one Sign in with Twitch button. Signed in: Shop with your Bloobs in it (one button: they
     were two that opened the same Shop), and your name with its menu of everything that is yours (Customize,
     My enemies, My prompts, Quests, Settings, Sign out; Mott 2026-12-15, the navigation pass). A red dot on the name
     says a quest is waiting. Customize is your chatbox (back since 2026-12-16, on the big screen in custom.js); the
     same looks dress a maker's enemy cards, from My enemies.
   - The buttons open the site's own panels in a popup: the stream page in its ?lobby mode (404.html) in a frame, kept
     loaded once opened. The popup's own top row has its tabs (Shop, Customize, My prompts, Quests, Settings), so you move between
     your things without closing it. Anything on the page with data-shop="shop|custom|prompts|quests|account|originals"
     opens it too.
   - Sign in with Twitch goes straight to Twitch in a small window. Twitch always comes back to the site's root, whose
     first script saves the token, tells this page ('twdone') and closes. The popup page then loads out of sight to
     turn the token into the site account. That frame is 0 px while it does it (its parent is hidden): nothing in
     ?lobby may depend on having a size (2026-12-15: a wall drawn at 0 px threw and nobody new could sign in).
   window.CDBAR = { open(tab,{connect,card}), close(), signIn(), name() }. The page hears 'cd-account' on document when
   the signed-in name changes, and 'cd-shop-close' when the popup closes. */
(function(root){
  'use strict';
  if(root.CDBAR) return;
  var host=document.getElementById('tbr'); if(!host) return;
  var DB='https://qxjrcdkiygobzhjvopvl.supabase.co',
      KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4anJjZGtpeWdvYnpoanZvcHZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUxMDY1NDEsImV4cCI6MjExMDY4MjU0MX0.iWPbqh0sdKA3T2KXZHh9aWFy64pHz9Fl4K5EtjzIOBA';
  function $(id){ return document.getElementById(id); }
  function load(k){ try{ return localStorage.getItem(k)||''; }catch(e){ return ''; } }
  function save(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
  function drop(k){ try{ localStorage.removeItem(k); }catch(e){} }
  function rpc(name,args){
    return fetch(DB+'/rest/v1/rpc/'+name,{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+KEY},body:JSON.stringify(args||{})}).then(function(r){
      return r.text().then(function(t){ var j=null; try{ j=t?JSON.parse(t):null; }catch(e){}
        if(!r.ok){ var e2=new Error((j&&j.message)||('error '+r.status)); e2.status=r.status; throw e2; } return j; }); });
  }
  function tell(name){ try{ document.dispatchEvent(new Event(name)); }catch(e){} }

  /* ---------- the site's pixel icons (the same art and outline as the homepage's) ---------- */
  var PAL={k:'#0b0706',w:'#f4ecd8',r:'#e8324a',y:'#ffc93a',Y:'#f08a12',b:'#5a2e08',B:'#b9a67c',g:'#6f6a66',G:'#47423e',l:'#a8a29a',
    u:'#4aa3ff',v:'#8f6bd8',e:'#5fcf4a',t:'#f1c27d',T:'#c98f52',a:'#ead9ae',A:'#c9a9a0'};
  var ART={
    scroll:['','.BBBBBBBBBB','.aaaaaaaaaa','..aaaaaaaa','..abbbbbba','..aaaaaaaa','..abbbbaaa','..aaaaaaaa','..abbbbbba','.aaaaaaaaaa','.BBBBBBBBBB'],
    cart:['','','.ww','..wwwwwwwww','...wywywyw','...wwwwwww','....wywyw','....wwwww','...w','...wwwwwww','....ll..ll'],
    skull:['','...wwwwww','..wwwwwwww','..wkkwwkkw','..wkrwwkrw','..wwwwwwww','...wwkkww','...wkwkww','....wwww'],
    gear:['','.....ll','..l.llll.l','..llllllll','...llGGll','.lllG..Glll','.lllG..Glll','...llGGll','..llllllgg','..l.llgg.g','.....gg'],
    lock:['','','....gggg','...gg..gg','...g....g','..yyyyyyyy','..yyykkyyY','..yyykkyyY','..yyyykyYY','..yYYYYYYY'],
    palette:['','....tttttt','..ttrrtttyt','.tttrrttyyt','.tttttttttT','.tuuttttvvT','.tuutt.tvvT','..tteetttT','...teeTTT','....TTT'],
    quill:['','','........ww','......wwvw','.....wvvw','....wvvw','...wwvw','...w.w','..w'],
    user:['','','....aaaa','...aaaaaa','...aaaaaA','...aaaaAA','....aAAA','..aaaaaaaa','.aaaaaaaaaA','.aaaaaaaAAA']};
  function pix(name,size){ var a=ART[name], n=12, g=[], x, y, s, body='';
    for(y=0;y<n;y++){ s=a[y]||''; while(s.length<n) s+='.'; g.push(s.slice(0,n).split('')); }
    var out=g.map(function(r){ return r.slice(); });
    for(y=0;y<n;y++) for(x=0;x<n;x++) if(g[y][x]==='.'){
      if((y>0&&g[y-1][x]!=='.')||(y<n-1&&g[y+1][x]!=='.')||(x>0&&g[y][x-1]!=='.')||(x<n-1&&g[y][x+1]!=='.')) out[y][x]='k'; }
    for(y=0;y<n;y++){ x=0; while(x<n){ var c=out[y][x]; if(c==='.'){ x++; continue; } var x0=x; while(x<n&&out[y][x]===c) x++;
      body+='<rect x="'+x0+'" y="'+y+'" width="'+(x-x0)+'" height="1" fill="'+(PAL[c]||'#f0f')+'"/>'; } }
    return '<svg class="px" width="'+size+'" height="'+size+'" viewBox="0 0 '+n+' '+n+'" shape-rendering="crispEdges" aria-hidden="true">'+body+'</svg>'; }
  /* the item box: the Drops tab's own picture (inv.js ART.daily), so the welcome box is the box the site already has (Mott 2026-12-15) */
  function boxImg(n){ return '<img class="gbox" alt="" width="'+n+'" height="'+n+'" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACQElEQVR4AexVzyulURh+59b8aKZmpjsLi2mahRozs5qmzHqQsmDjH7CxkJJiR2IhlNgId2EhSYlkISn5UURdEhbkV1FuEm6R3xs8x3d4z/nOcb97dbG4t57vfZ/3fd5znvud+o6PnvmXMJB4A4k38PLewIe3b67iCf2zo7wBbDxal00clbXtJMHrD+VSj6jrsAc3oRhAY31tiwZH5u8wG5yi/t5Oamutv6vxvim3zTR1TWELBS4DSvcJSMwGqjpriCNWrzEboM0O2h4qERioy6dYfy4DgaENGl0K32O4j1ZX5ikc3r2v3fSx4c+8fQQBLzNbB+dCyx+KgZOLy1dzoVMqyEqm9N/+W2Tm0o+UP+T3J91yp15eNkzFGVfU2rFH04sXSi/dMPP9yzvC2tjDaoA3IuWvfd+II5Le1vfZGhu7pwTwPrgXmGZ4jedWA8lJ7wngYvCi0h16CNDoM3qN960GuIjnC5OH1B0IGlFd0cylnvKoDchVG8b+iVSPohjFw2pAnjVfCzXJS9OCItUj10AADiA3wWoA5wbwIZ3znsx1DTgg+3q0GtCFkgd6iml8ucWI0NGMlHmOURvISZ2g/78K6evHVEKuw/POjtBqAOcGODoRwIG10Ax9+lwtvhPgOoTYecieQ13BagDnBvAJcOBvSqP4RiA3wTTDazy3GuCieOZGA8qNaLkNldvv5nZUuGHGdBPij7kM4LbCrSVxdrxPErIWKUo9ItdibWzK4TKAJoTxANbWYTSgix7DI81eAwAA//9jDx73AAAABklEQVQDAIscMl+PohhUAAAAAElFTkSuQmCC">'; }
  var TWG='<svg class="twg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/></svg>';

  /* ---------- the buttons ---------- */
  host.innerHTML=
    '<a class="ib gift" id="gpill" hidden title="A free box is waiting" aria-label="A free box is waiting" href="/#shop" data-shop="gift">'+boxImg(32)+'<i class="dot"></i></a>'+
    '<a class="pill shopb" id="shpill" title="Open the Shop" href="/#shop" data-shop="shop">'+pix('cart',18)+'<span class="lbl">Shop</span><span class="rb" id="rpill" hidden><img class="pom" id="rpom" src="/berry/whole.png" width="22" height="22" alt=""><span class="num" id="rnum">0</span></span></a>'+
    '<div class="am" id="am" hidden>'+
      '<button type="button" class="pill acct" id="apill" aria-haspopup="menu" aria-expanded="false" title="Your account">'+pix('user',18)+'<span class="lbl" id="aname"></span><span class="car" aria-hidden="true">&#9662;</span><i class="dot" id="qdot" hidden></i></button>'+
      '<div class="amenu" id="amenu" role="menu" hidden>'+
        '<a role="menuitem" href="/#shop" data-shop="custom">'+pix('palette',18)+'Customize</a>'+
        '<a role="menuitem" href="/enemies.html" id="mmine">'+pix('skull',18)+'My enemies</a>'+
        '<a role="menuitem" href="/#shop" data-shop="prompts">'+pix('quill',18)+'My prompts</a>'+
        '<a role="menuitem" href="/#shop" data-shop="quests" id="mquests" hidden>'+pix('scroll',18)+'Quests<i class="dot" id="mqdot" hidden></i></a>'+
        '<a role="menuitem" href="/#shop" data-shop="account">'+pix('gear',18)+'Settings</a>'+
        '<button type="button" role="menuitem" id="mout">'+pix('lock',18)+'Sign out</button>'+
      '</div>'+
    '</div>'+
    '<a class="pill twin" id="twin" href="/#shop" title="Sign in with Twitch">'+TWG+'<span class="lbl">Sign in with Twitch</span></a>';
  var box=document.createElement('div'); box.className='shop'; box.id='shop'; box.hidden=true;
  box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true'); box.setAttribute('aria-label','Shop');
  box.innerHTML='<div class="sc"><div class="sh"><div class="stb" id="stb" role="tablist" aria-label="Your things">'+
      '<button type="button" role="tab" data-tab="shop">'+pix('cart',18)+'<span>Shop</span></button>'+
      '<button type="button" role="tab" data-tab="custom" hidden>'+pix('palette',18)+'<span>Customize</span></button>'+
      '<button type="button" role="tab" data-tab="prompts" hidden>'+pix('quill',18)+'<span>My prompts</span></button>'+
      '<button type="button" role="tab" data-tab="quests" hidden>'+pix('scroll',18)+'<span>Quests</span><i class="dot" id="tqdot" hidden></i></button>'+
            '<button type="button" role="tab" data-tab="account">'+pix('gear',18)+'<span>Settings</span></button></div>'+
    '<span class="sp"></span><span class="pill ruby" id="srub" hidden><img class="pom" src="/berry/whole.png" width="22" height="22" alt=""><span class="num" id="srnum">0</span></span><button type="button" class="sx" id="sx" aria-label="Close">&times;</button></div>'+
    '<div class="sw" aria-hidden="true"><i></i><i></i><i></i></div></div>';
  document.body.appendChild(box);

  /* ---------- who is signed in, their Bloobs, their quests ---------- */
  var lastPoms=null, nameNow=null, questsOn=false, giftOn=false, giftLock=false, giftAsked=false, tabNow='shop';
  /* the popup's tabs: Customize and My prompts for someone signed in, Quests once they're on; the lit one is the panel showing */
  function tabsDraw(){ var n=name(); [].forEach.call(document.querySelectorAll('#stb [data-tab]'),function(b){ var k=b.getAttribute('data-tab');
      if(k==='prompts'||k==='custom') b.hidden=!n; if(k==='quests') b.hidden=!(n&&questsOn); b.setAttribute('aria-selected',k===tabNow?'true':'false'); }); }
  function name(){ var n=load('cdTokName'); return n&&load('cdTok')&&!load('cdGuest')?n:''; }
  function pomAnim(c){ var e=$('rpom'); e.classList.remove('pom-nudge','pom-got'); void e.offsetWidth; e.classList.add('pom-'+c); }
  function setPoms(n){ n=n|0; $('rnum').textContent=n.toLocaleString('en-US'); if(lastPoms!=null&&n>lastPoms) pomAnim('got'); lastPoms=n; }
  function closeMenu(){ $('amenu').hidden=true; $('am').classList.remove('open'); $('apill').setAttribute('aria-expanded','false'); }
  /* the bar as this browser's saved sign-in says, at once (no call): the first paint is already right */
  function draw(){ var n=name();
    $('aname').textContent=n; $('am').hidden=!n; $('twin').hidden=!!n; $('mmine').href='/maker.html?who='+encodeURIComponent(n);
    if(!n){ $('rpill').hidden=true; $('qdot').hidden=true; $('srub').hidden=true; lastPoms=null; questsOn=false; closeMenu(); }
    tabsDraw();
    if(n!==nameNow){ var first=nameNow===null; nameNow=n; if(!first) tell('cd-account'); } }
  /* The welcome box (Mott 2026-12-15: "when you navigate to the site, you automatically have a free item box waiting
     to be claimed, but it requires you to sign up with twitch to claim"): a free look, pick one of three. The box
     shows to a visitor who is signed out and to an account that has not opened its box, and only once the database
     has the box (welcome_box_state; until then the call fails and nothing shows). It opens the popup's Free look page. */
  function gift(){ var n=name();
    rpc('welcome_box_state',{q_name:n,q_token:n?load('cdTok'):''}).then(function(j){ if(name()!==n) return; giftOn=!!(j&&j.on&&!j.claimed); },function(){ giftOn=false; })
      .then(function(){ $('gpill').hidden=!giftOn;
        /* signed in with the box unopened: it comes up by itself, once a visit (never over a game being played) */
        if(giftOn&&n&&!giftAsked&&box.hidden&&!document.pointerLockElement){ giftAsked=true; var seen=''; try{ seen=sessionStorage.getItem('cdGiftSeen')||''; }catch(e){} if(seen!==n){ try{ sessionStorage.setItem('cdGiftSeen',n); }catch(e){} open('gift'); } } }); }
  function refresh(){ draw(); gift(); var n=name(), t=load('cdTok'); if(!n) return;
    rpc('my_points',{q_name:n,q_token:t,q_code:''}).then(function(r){ var x=r&&r[0]; if(!x||!x.account||name()!==n) return;
      setPoms(x.rubies); $('rpill').hidden=false; }).catch(function(){});
    /* Quests shows only once they're on in the database (quests_state.on), with a red dot while a finished quest waits
       to be claimed (an egg reward can't be claimed any more: pets are gone, 2026-12-13) */
    rpc('quests_state',{q_name:n,q_token:t}).then(function(j){ if(name()!==n) return;
      var on=!!(j&&j.on), rdy=on&&[].concat(j.daily||[],j.quests||[]).some(function(q){ return q&&q.state==='done'&&!(q.reward&&q.reward.kind==='egg'); });
      questsOn=on; $('mquests').hidden=!on; $('qdot').hidden=!rdy; $('mqdot').hidden=!rdy; $('tqdot').hidden=!rdy; tabsDraw(); }).catch(function(){}); }
  $('apill').addEventListener('click',function(e){ e.stopPropagation(); var was=$('amenu').hidden; closeMenu();
    if(was){ $('amenu').hidden=false; $('am').classList.add('open'); this.setAttribute('aria-expanded','true'); } });
  document.addEventListener('mousedown',function(e){ if(!$('am').contains(e.target)) closeMenu(); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&!$('amenu').hidden){ closeMenu(); $('apill').focus(); } });
  $('amenu').addEventListener('click',function(e){ if(e.target.closest('a')) closeMenu(); });
  /* signing out starts the page over, like the stream page does: the database forgets the token first (at most 2.5 s) */
  $('mout').addEventListener('click',function(){ var t=load('cdTok'); closeMenu();
    ['cdTok','cdTokName','cdName','cdGuest','cdTwTok','cdTwLogin','cdTwChat'].forEach(drop);
    var go=function(){ location.reload(); }; if(!t){ go(); return; }
    Promise.race([rpc('logout_name',{q_token:t}).catch(function(){}),new Promise(function(r){ setTimeout(r,2500); })]).then(go); });
  /* the blueberry in the counter stirs a little now and then (Mott: very subtle) */
  setInterval(function(){ if(!$('rpill').hidden&&!document.hidden&&Math.random()<.5) pomAnim('nudge'); },9000);
  /* signed in or out in another tab */
  root.addEventListener('storage',function(e){ if(e.key==='cdTok'||e.key==='cdTokName'||e.key==='cdGuest') refresh(); });

  /* a short line under the top bar about Twitch sign-in (the account frame is hidden while it signs in) */
  function note(t,bad){ var n=$('twnote'); if(!t){ if(n) n.hidden=true; return; }
    if(!n){ n=document.createElement('div'); n.id='twnote'; n.setAttribute('role','status');
      n.style.cssText='position:fixed;top:56px;right:12px;z-index:210;max-width:min(360px,calc(100vw - 24px));padding:9px 12px;background:var(--slab);border:2px solid var(--mortar);border-radius:3px;box-shadow:0 2px 0 #000;font-family:var(--display);font-size:14px;line-height:1.3;color:var(--parch);cursor:pointer';
      n.addEventListener('click',function(){ n.hidden=true; }); document.body.appendChild(n); }
    n.textContent=t; n.style.borderColor=bad?'#c0453a':''; n.hidden=false; clearTimeout(note.t); note.t=setTimeout(function(){ n.hidden=true; },bad?12000:6000); }

  /* ---------- the popup ---------- */
  var TABS=/^(shop|custom|collection|prompts|quests|account|originals|gift)$/, sc=box.querySelector('.sc'), fr=null, lastFocus=null, cardNow='';
  /* (one size for every tab, so the box never jumps as you move between them; only the two Customize screens, your chatbox's and a card's, grow it) */
  /* (the welcome box is no tab: the popup goes bare for it, a see-through page with only the box, in the middle of the screen) */
  function size(tab){ box.classList.toggle('wide',tab==='originals'||tab==='custom'); box.classList.toggle('bare',tab==='gift'); if(tab!=='gift') giftLock=false; tabsDraw(); }
  /* a fresh frame on a tab. card: the prompt Originals should open on its Customize card (tab 'originals') */
  function frame(tab,card,connect){ if(fr) fr.remove(); box.classList.remove('ready'); fr=document.createElement('iframe'); fr.title='Shop'; fr.setAttribute('allow','payment *');
    fr.src='/404.html?lobby&tab='+tab+(card?'&card='+encodeURIComponent(card):'')+(connect?'&connect':'')+(connect==='bot'?'&allowbot':'');
    fr.addEventListener('load',function(){ box.classList.add('ready'); }); sc.appendChild(fr); }
  function shown(){ return !box.hidden&&box.classList.contains('on'); }
  function open(tab,opt){ opt=opt||{}; tab=TABS.test(tab)?tab:'shop'; var card=tab==='originals'?String(opt.card||''):''; if(!shown()) lastFocus=document.activeElement;
    try{ document.exitPointerLock(); }catch(e){}
    if(!fr||opt.connect) frame(tab,card,opt.connect);
    else { try{ fr.contentWindow.postMessage({cd:'tab',tab:tab,card:card},location.origin); }catch(e){} }
    tabNow=tab; cardNow=card; size(tab);
    if(!box.hidden&&box.classList.contains('on')) return;   /* (a tab picked inside the open popup) */
    box.hidden=false; void box.offsetWidth; box.classList.add('on'); document.documentElement.style.overflow='hidden';
    setTimeout(function(){ try{ fr.focus(); }catch(e){} },60); }
  function close(){ if(box.hidden||giftLock) return; box.classList.remove('on'); document.documentElement.style.overflow='';
    setTimeout(function(){ if(!box.classList.contains('on')) box.hidden=true; },170); refresh(); tell('cd-shop-close');
    try{ if(lastFocus&&lastFocus.focus) lastFocus.focus(); }catch(e){} }
  $('sx').addEventListener('click',close);
  $('stb').addEventListener('click',function(e){ var b=e.target.closest('[data-tab]'); if(b) open(b.getAttribute('data-tab')); });
  box.addEventListener('mousedown',function(e){ if(e.target===box) close(); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&!box.hidden) close(); });
  root.addEventListener('message',function(e){ if(e.origin!==location.origin||!fr||e.source!==fr.contentWindow) return; var d=e.data||{};
    if(d.cd==='giftlock'){ giftLock=!!d.on&&tabNow==='gift'; return; }   /* (the box is open: nothing closes it until a look is picked) */
    if(d.cd==='close'){ giftLock=false; close(); return; }
    /* Originals opened or closed inside the popup: the box grows for it, and goes back */
    if(d.cd==='big'){ box.classList.toggle('wide',!!d.on); return; }   /* (the class is 'wide': the text pages' site.css has a .big of its own, which held the popup at 340 px) */
    /* the frame moved to another panel by itself (a link inside it) */
    if(d.cd==='at'){ if(TABS.test(String(d.tab||''))){ tabNow=String(d.tab); box.classList.toggle('bare',tabNow==='gift'); tabsDraw(); } return; }   /* (the free box hands over to Customize: the popup is no longer bare) */
    /* a look bought in the popup flies to the name menu, where My enemies lives (Mott 2026-12-06) */
    if(d.cd==='got'){ var to=$('apill'), fq=fr.getBoundingClientRect(); if(!to.offsetParent||!/^data:image\/png/.test(String(d.art||''))||matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      var tq=to.getBoundingClientRect(), z=document.createElement('img'); z.alt=''; z.src=d.art;
      z.style.cssText='position:fixed;left:0;top:0;z-index:200;width:48px;height:60px;image-rendering:pixelated;pointer-events:none;filter:drop-shadow(0 3px 0 #000);transition:transform .7s cubic-bezier(.5,-.3,.6,1);transform:translate('+(fq.left+(+d.x||0)-24)+'px,'+(fq.top+(+d.y||0)-30)+'px)';
      document.body.appendChild(z); setTimeout(function(){ z.style.transform='translate('+(tq.left+tq.width/2-24)+'px,'+(tq.top+tq.height/2-30)+'px) scale(.5)'; },30);
      setTimeout(function(){ z.remove(); try{ to.animate([{transform:'translateY(0)'},{transform:'translateY(-5px)'},{transform:'translateY(0)'}],{duration:320}); }catch(e){} },760); return; }
    if(d.cd==='twmsg'){ note(String(d.t||''),d.cls==='err'); return; }
    if(d.cd!=='lobby') return;
    if(d.known){ $('srnum').textContent=(d.rubies|0).toLocaleString('en-US'); $('srub').hidden=!d.name; if(d.name) setPoms(d.rubies); }
    refresh(); });
  document.addEventListener('click',function(e){ var a=e.target.closest&&e.target.closest('[data-shop]'); if(!a) return;
    e.preventDefault(); open(a.getAttribute('data-shop'),{card:a.getAttribute('data-card')||''}); });

  /* ---------- Sign in with Twitch (2026-12-12, Mott): straight to Twitch in a small window of its own, no Account box
     first, and the page (a running game, on the homepage) stays as it is. A blocked window falls back to the old way:
     the popup, then the whole page goes to Twitch and back. ---------- */
  var twClient='cu4ztzvpizrtunp4lzxpj4iyyautp2';
  rpc('twitch_app',{}).then(function(c){ if(typeof c==='string'&&/^[a-z0-9]{20,40}$/.test(c)) twClient=c; }).catch(function(){});
  var twDone='', twWin=null, twGot=false;
  /* (2026-12-18, Mott: minimum permissions) a sign-in asks Twitch for nothing; chat 'chat' / 'emotes' / 'bot' adds its one
     permission, and the ones this browser's token already has go along again. Same as 404.html twScopes(). */
  function twScopes(need){ var held=String(load('cdTwScopes')||'').split(' '), keep=['user:write:chat','user:read:emotes']; if(load('cdStreamer')==='1') keep.push('channel:bot');
    var want={chat:'user:write:chat user:read:emotes',emotes:'user:write:chat user:read:emotes',bot:'channel:bot'}[need]||'', out=[];
    want.split(' ').concat(held.filter(function(x){ return keep.indexOf(x)>=0; })).forEach(function(x){ if(x&&out.indexOf(x)<0) out.push(x); }); return out.join(' '); }
  function signIn(chat){ var st=''; try{ var a=new Uint8Array(16); crypto.getRandomValues(a); st=[].map.call(a,function(b){ return ('0'+b.toString(16)).slice(-2); }).join(''); }catch(e){ st=String(Math.random()).slice(2)+Date.now(); }
    var red=/(^|\.)chatdungeon\.io$/.test(location.hostname)?'https://chatdungeon.io':location.origin;
    var url='https://id.twitch.tv/oauth2/authorize?client_id='+encodeURIComponent(twClient)+'&redirect_uri='+encodeURIComponent(red)+'&response_type=token&scope='+encodeURIComponent(twScopes(chat===true?'chat':chat==='emotes'||chat==='bot'?chat:''))+'&state='+st+'&force_verify=false';
    var w=Math.min(520,screen.availWidth), h=Math.min(760,screen.availHeight), x=Math.round((screen.availWidth-w)/2), y=Math.round((screen.availHeight-h)/2);
    save('cdTwState',st); save('cdTwBack','/'); save('cdTwPopup','1');
    try{ document.exitPointerLock(); }catch(e){}
    var win=null; try{ win=root.open(url,'cdtwitch','popup,width='+w+',height='+h+',left='+x+',top='+y); }catch(e){}
    if(!win){ drop('cdTwPopup'); open('account',{connect:true}); return; }
    twWin=win; twGot=false; note('');
    try{ win.focus(); }catch(e){} }
  /* the popup page, loaded to turn the Twitch token into the site account: out of sight, unless the popup is open
     (then it comes back on the tab it was showing) */
  function quietLoad(){ if(shown()) frame(tabNow,cardNow); else frame('account',''); }
  /* Finishing the sign-in never depends on the small window's message alone (2026-12-15: a new Twitch account's window
     came back without it and the viewer stayed signed out). Any of these finishes it, once per token: the window's
     message, the token showing up in this browser's storage (written by the window, whatever page it opened from),
     or a token still waiting when this page loads. The account frame says any error here (twmsg). */
  function twFinish(){ var t=load('cdTwTok'); if(load('cdTwErr')){ twGot=true; quietLoad(); return; }
    if(!t||t===twDone) return; twDone=t; twGot=true; note(''); quietLoad(); }
  root.addEventListener('message',function(e){ if(e.origin!==location.origin||!e.data||e.data.cd!=='twdone') return; twFinish(); });
  root.addEventListener('storage',function(e){ if((e.key==='cdTwTok'||e.key==='cdTwErr')&&e.newValue) setTimeout(twFinish,300); });
  if((load('cdTwTok')&&!load('cdTwLinked')&&(!load('cdTok')||load('cdGuest')))||load('cdTwErr')) setTimeout(twFinish,0);
  /* the small window was closed without a sign-in: say so once the viewer is back on this page */
  root.addEventListener('focus',function(){ var w=twWin; if(!w) return; var shut=true; try{ shut=w.closed; }catch(e){} if(!shut) return;
    setTimeout(function(){ if(twWin!==w) return; twWin=null; if(!twGot&&!name()) note('Twitch sign-in didn\'t finish. Press Sign in with Twitch to try again.',true); },2500); });
  $('twin').addEventListener('click',function(e){ e.preventDefault(); if(root.__codeLink&&root.__codeLink()) return; signIn(); });   /* (the homepage's chat code link, while ?codelink is on) */

  root.CDBAR={open:open,close:close,signIn:signIn,name:name};
  /* (the names the play page and the popup page call) */
  root.__shop=function(tab,connect){ open(tab,{connect:connect}); };
  root.__twSignIn=signIn;

  if(location.pathname==='/'||/\/index\.html$/.test(location.pathname)){
    /* an old link to /#shop */
    if(location.hash==='#shop'){ try{ history.replaceState(null,'',location.pathname+location.search); }catch(e){} setTimeout(function(){ open('shop'); },0); }
    /* back from Twitch's sign-in that started inside the popup (the blocked-window way) */
    var back=load('cdLobbyBack'); if(back){ drop('cdLobbyBack'); setTimeout(function(){ open(back); },0); }
  }
  refresh();
})(window);
