/* Chat Dungeon: the site's one set of links, the same in every top bar (Mott 2026-12-15: "ensuring that everything is
   easy to get to and intuitive to get to from every screen, not requiring you to be in a stream").
   The homepage, every text page and the stream page each hold a <nav class="gnav"> in their top bar and load this
   file right after the bar. It writes the links (Play, Live, Enemies, How to play, Streamers, News) and runs two
   things:
   - Live: a button with the number of open dungeons. It opens the list of who is live, busiest first, and a search
     that also finds streamers who are not live right now. Before this, live streams were only listed at the bottom
     of the homepage.
   - The menu button: where the links do not fit (phones; the stream page's crowded bar below 1280 px, set by the
     nav's data-fold) they fold into one button that opens them as a list.
   The nav's own links in the page's HTML are what shows without scripts. Styles are written here, so the three kinds
   of page need nothing else. */
(function(root){
  'use strict';
  if(root.CDNAV) return; root.CDNAV=true;
  if(/[?&]lobby\b/.test(location.search)) return;   /* (the Shop popup's page has no bar) */
  var nav=document.querySelector('nav.gnav'); if(!nav) return;
  var DB='https://qxjrcdkiygobzhjvopvl.supabase.co',
      KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4anJjZGtpeWdvYnpoanZvcHZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUxMDY1NDEsImV4cCI6MjExMDY4MjU0MX0.iWPbqh0sdKA3T2KXZHh9aWFy64pHz9Fl4K5EtjzIOBA';
  function rpc(name,args){
    return fetch(DB+'/rest/v1/rpc/'+name,{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+KEY},body:JSON.stringify(args||{})}).then(function(r){
      if(!r.ok) throw new Error('error '+r.status); return r.json(); }); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

  /* ---------- styles ---------- */
  var fold=Math.max(760,parseInt(nav.getAttribute('data-fold'),10)||760);
  var FOLDED=
    '.gnav.cdn{display:none!important;position:fixed;left:0;right:0;top:var(--cdn-top,48px);z-index:45;margin:0;flex-direction:column;align-items:stretch;gap:2px;padding:8px;max-height:calc(100dvh - var(--cdn-top,48px));overflow:auto;background:#100c17;border-bottom:2px solid #000;box-shadow:0 2px 0 var(--mortar,#2a2033),0 16px 30px rgba(0,0,0,.6)}'+
    '.gnav.cdn.open{display:flex!important}'+
    '.gnav.cdn>a,.gnav.cdn .cdn-lv{height:44px;padding:0 12px;font-size:17px;justify-content:flex-start}'+
    '.gnav.cdn .cdn-lw{display:flex;flex-direction:column}'+
    '.gnav.cdn .cdn-lm{position:static;width:auto;margin:4px 0 6px;box-shadow:none;border-color:var(--mortar,#2a2033)}'+
    '.cdn-mb{display:inline-flex}';
  var css=
    '.gnav.cdn{display:flex;align-items:center;gap:2px;margin-left:14px;min-width:0}'+
    '.gnav.cdn>a,.gnav.cdn .cdn-lv{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px;background:none;border:0;border-radius:3px;font-family:var(--display,monospace);font-size:16px;line-height:1;color:var(--parch-dim,#b8a890);text-decoration:none;white-space:nowrap;cursor:pointer;box-shadow:none}'+
    '.gnav.cdn>a:hover,.gnav.cdn .cdn-lv:hover,.gnav.cdn .cdn-lw.open .cdn-lv{color:var(--parch,#f0e6d0);background:var(--slab-hi,#231b2e)}'+
    '.gnav.cdn>a.on{color:var(--sign,#ffe9a6);background:var(--slab-hi,#231b2e);box-shadow:inset 0 -2px 0 var(--flame,#ffb23a)}'+
    '.gnav.cdn>a.cdn-play{color:var(--flame,#ffb23a)}'+
    '.cdn-lw{position:relative;display:flex}'+
    '.cdn-ld{width:8px;height:8px;border-radius:50%;background:#5a5262;flex:none}'+
    '.cdn-lw.some .cdn-ld{background:#ff3b3b;box-shadow:0 0 0 2px rgba(255,59,59,.25);animation:cdnpulse 2s ease-in-out infinite}'+
    '.cdn-ln{font-family:"Jersey 15",var(--display,monospace);font-size:18px;line-height:1;color:#fff;font-style:normal}'+
    '.cdn-ln[hidden]{display:none}'+
    '@keyframes cdnpulse{50%{box-shadow:0 0 0 5px rgba(255,59,59,0)}}'+
    '.cdn-lm{position:absolute;left:0;top:calc(100% + 9px);z-index:46;width:340px;display:flex;flex-direction:column;background:#17121f;border:2px solid #000;border-radius:4px;box-shadow:0 0 0 2px var(--mortar,#2a2033),0 12px 28px rgba(0,0,0,.65);overflow:hidden}'+
    '.cdn-lm[hidden]{display:none}'+
    '.cdn-lm input{margin:8px;height:36px;padding:0 10px;background:#0c0911;border:2px solid var(--mortar,#2a2033);border-radius:3px;font-family:var(--display,monospace);font-size:15px;color:var(--parch,#f0e6d0);outline:0;min-width:0}'+
    '.cdn-lm input:focus{border-color:var(--flame,#ffb23a)}'+
    '.cdn-ls{display:flex;flex-direction:column;max-height:min(420px,60dvh);overflow:auto;padding:0 5px 5px}'+
    '.cdn-r{display:flex;align-items:center;gap:10px;min-height:54px;padding:5px 7px;border-radius:3px;text-decoration:none;color:var(--parch,#f0e6d0);font-family:var(--display,monospace)}'+
    'a.cdn-r:hover,a.cdn-r:focus-visible{background:var(--slab-hi,#231b2e);outline:0}'+
    '.cdn-r .pic{flex:none;width:72px;height:41px;background:#0c0911 center/cover;border:2px solid #000;border-radius:2px;display:flex;align-items:center;justify-content:center;font-size:10px;letter-spacing:.06em;color:#6d6477}'+
    '.cdn-r .tx{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}'+
    '.cdn-r b{font-weight:500;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
    '.cdn-r small{font-family:var(--body,system-ui,sans-serif);font-size:12px;color:var(--parch-dim,#b8a890);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
    '.cdn-r .lv{flex:none;font-size:11px;letter-spacing:.06em;color:#fff;background:#e0242b;padding:2px 5px;border-radius:2px}'+
    '.cdn-r.off b{color:var(--parch-dim,#b8a890)}'+
    '.cdn-no{padding:14px 10px 16px;text-align:center;font-family:var(--display,monospace);font-size:15px;color:var(--parch-dim,#b8a890)}'+
    '.cdn-mb{display:none;flex:none;align-items:center;justify-content:center;width:38px;height:34px;padding:0;background:var(--slab,#17121f);border:2px solid var(--mortar,#2a2033);border-radius:3px;cursor:pointer}'+
    '.cdn-mb i{display:block;width:16px;height:2px;background:var(--parch,#f0e6d0);box-shadow:0 -5px 0 var(--parch,#f0e6d0),0 5px 0 var(--parch,#f0e6d0)}'+
    '.cdn-mb[aria-expanded=true]{border-color:var(--flame,#ffb23a)}'+
    '@media (max-width:'+fold+'px){'+FOLDED+'}'+
    '@media (prefers-reduced-motion:reduce){ .cdn-lw.some .cdn-ld{animation:none} }';
  var st=document.createElement('style'); st.textContent=css; document.head.appendChild(st);

  /* ---------- the links ---------- */
  var path=location.pathname.replace(/\/index\.html$/,'/'), home=path==='/';
  var LINKS=[['/enemies.html','Enemies'],['/how-to-play.html','How to play'],['/guides.html','Guides'],['/streamers.html','Streamers'],['/news.html','News']];
  function on(h){ return path===h||(h==='/enemies.html'&&/^\/(enemy|maker)\.html$|^\/enemies\//.test(path))||(h==='/guides.html'&&/^\/(guides\/|items\.html)/.test(path)); }   /* (Guides 2026-12-17: the guides and the item encyclopedia) */
  nav.classList.add('cdn'); nav.setAttribute('aria-label','Site');
  nav.innerHTML='<a class="cdn-play'+(home?' on':'')+'" href="/"'+(home?' aria-current="page"':'')+'>Play</a>'+
    '<span class="cdn-lw" id="cdnlw"><button type="button" class="cdn-lv" id="cdnlv" aria-haspopup="true" aria-expanded="false"><i class="cdn-ld"></i>Live<i class="cdn-ln" id="cdnln" hidden></i></button>'+
      '<div class="cdn-lm" id="cdnlm" hidden><input id="cdnq" type="search" maxlength="25" autocomplete="off" spellcheck="false" placeholder="Find a streamer" aria-label="Find a streamer"><div class="cdn-ls" id="cdnls"></div></div></span>'+
    LINKS.map(function(l){ return '<a href="'+l[0]+'"'+(on(l[0])?' class="on" aria-current="page"':'')+'>'+l[1]+'</a>'; }).join('');
  var mb=document.createElement('button'); mb.type='button'; mb.className='cdn-mb'; mb.setAttribute('aria-label','Menu'); mb.setAttribute('aria-expanded','false'); mb.innerHTML='<i></i>';
  nav.parentNode.insertBefore(mb,nav);
  function $(id){ return document.getElementById(id); }
  var lw=$('cdnlw'), lv=$('cdnlv'), lm=$('cdnlm'), ls=$('cdnls'), q=$('cdnq');

  /* ---------- who is live ---------- */
  var rooms=[], loaded=false, found={q:'',rows:[]}, findT=0, shownHtml=null;
  function preview(ch){ return 'https://static-cdn.jtvnw.net/previews-ttv/live_user_'+encodeURIComponent(String(ch).toLowerCase())+'-144x82.jpg?t='+Math.floor(Date.now()/300000); }
  function ago(sec){ sec=Math.max(0,sec|0); var m=Math.floor(sec/60), h=Math.floor(m/60), d=Math.floor(h/24);
    return d>=60?'a while ago':d>=1?d+(d===1?' day ago':' days ago'):h>=1?h+(h===1?' hour ago':' hours ago'):m>=1?m+(m===1?' minute ago':' minutes ago'):'just now'; }
  function findQ(){ return String(q.value||'').replace(/[^A-Za-z0-9_]/g,'').toLowerCase(); }
  function count(){ var n=rooms.length; lw.classList.toggle('some',n>0); $('cdnln').hidden=!n; $('cdnln').textContent=n; lv.title=n?n+(n===1?' dungeon is live':' dungeons are live'):'Nobody is live right now'; }
  function draw(){ count(); if(lm.hidden) return; var s=findQ(), list=rooms, off=[], h='';
    if(s){ list=rooms.filter(function(r){ return String(r.twitch).toLowerCase().indexOf(s)>=0; });
      if(found.q===s) off=found.rows.filter(function(r){ return !rooms.some(function(x){ return String(x.twitch).toLowerCase()===String(r.twitch).toLowerCase(); }); }); }
    h=list.map(function(r){ var sub=r.last_name?esc(r.last_name)+(r.last_by?' by '+esc(r.last_by):''):r.spawns_hour?(r.spawns_hour|0)+((r.spawns_hour|0)===1?' spawn':' spawns')+' in the last hour':'';
        return '<a class="cdn-r" href="/live/'+encodeURIComponent(r.twitch)+'"><span class="pic" style="background-image:url('+preview(r.twitch)+')"></span><span class="tx"><b>'+esc(r.twitch)+'</b>'+(sub?'<small>'+sub+'</small>':'')+'</span><span class="lv">LIVE</span></a>'; }).join('')+
      off.map(function(r){ return '<div class="cdn-r off"><span class="pic">OFFLINE</span><span class="tx"><b>'+esc(r.twitch)+'</b><small>Played '+ago(r.ago)+'</small></span></div>'; }).join('');
    if(!h) h=s?(found.q===s||s.length<2?'<div class="cdn-no">Nobody by that name.</div>':''):loaded?'<div class="cdn-no">Nobody is live right now.</div>':'';
    if(h!==shownHtml){ shownHtml=h; ls.innerHTML=h; } }
  function refresh(){ if(document.hidden&&loaded) return;
    rpc('live_dungeons').then(function(r){ rooms=(r||[]).filter(function(x){ return x&&x.twitch; }); },function(){}).then(function(){ loaded=true; draw(); }); }
  q.addEventListener('input',function(){ clearTimeout(findT); var s=findQ(); draw(); if(s.length<2||found.q===s) return;
    findT=setTimeout(function(){ rpc('find_streamers',{q:s}).then(function(r){ return (r||[]).filter(function(x){ return x&&x.twitch&&!x.live; }); },function(){ return []; })
      .then(function(rows){ if(findQ()!==s) return; found={q:s,rows:rows}; draw(); }); },250); });
  q.addEventListener('keydown',function(e){ if(e.key==='Enter'){ var a=ls.querySelector('a.cdn-r'); if(a){ e.preventDefault(); location.href=a.href; } } });

  /* ---------- opening and closing ---------- */
  function folded(){ return root.matchMedia('(max-width:'+fold+'px)').matches; }
  function liveOpen(on){ lm.hidden=!on; lw.classList.toggle('open',on); lv.setAttribute('aria-expanded',on?'true':'false'); if(on){ shownHtml=null; draw(); refresh(); if(!folded()) setTimeout(function(){ try{ q.focus(); }catch(e){} },0); } }
  function menuOpen(on){ if(on){ var bar=nav.parentNode.getBoundingClientRect(); nav.style.setProperty('--cdn-top',Math.round(bar.bottom)+'px'); }
    nav.classList.toggle('open',on); mb.setAttribute('aria-expanded',on?'true':'false'); if(!on) liveOpen(false); }
  lv.addEventListener('click',function(e){ e.stopPropagation(); liveOpen(lm.hidden); });
  mb.addEventListener('click',function(e){ e.stopPropagation(); menuOpen(!nav.classList.contains('open')); });
  document.addEventListener('mousedown',function(e){ if(!lw.contains(e.target)&&!lm.hidden) liveOpen(false); if(!nav.contains(e.target)&&!mb.contains(e.target)&&nav.classList.contains('open')) menuOpen(false); });
  document.addEventListener('keydown',function(e){ if(e.key!=='Escape') return; if(!lm.hidden){ liveOpen(false); lv.focus(); } else if(nav.classList.contains('open')){ menuOpen(false); mb.focus(); } });
  root.addEventListener('resize',function(){ if(!folded()&&nav.classList.contains('open')) menuOpen(false); });

  refresh(); setInterval(refresh,60000);
  document.addEventListener('visibilitychange',function(){ if(!document.hidden) refresh(); });
})(window);
