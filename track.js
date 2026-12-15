/* Site feature tracking (2026-12-15, Mott: "which pages users went to, which didn't get used, if ppl are using the
   features"). Counts only, never names: each click on a button, tab or link, each form sent and the seconds a page is
   visible, batched and sent to creations.sql site_use about every 5 minutes and when the tab is hidden or closed.
   A feature's name comes from the element itself, in this order (the Owner Dashboard's "Site use" report reads the
   live site's files and names features the same way, so features nobody used show up too):
     data-track="x"                  -> x            (give an element this to name it on purpose)
     data-shop / data-tab / data-side / data-pt / data-act / data-pack
                                     -> shop:x / tab:x / side:x / pt:x / act:x / pack:x
     id="x"                          -> #x
     a link on this site             -> link:/path   (/live/<anyone> is link:/live)
     a link elsewhere                -> out:host
     a button with nothing else      -> .firstclass
   Forms: submit:#id or submit:.firstclass. Code can also count something itself with window.cdTrack('name').
   Nothing typed, no text and no user names are ever sent. */
(function(){
  if(window.cdTrack) return;
  var KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4anJjZGtpeWdvYnpoanZvcHZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUxMDY1NDEsImV4cCI6MjExMDY4MjU0MX0.iWPbqh0sdKA3T2KXZHh9aWFy64pHz9Fl4K5EtjzIOBA',
      URL='https://qxjrcdkiygobzhjvopvl.supabase.co/rest/v1/rpc/site_use';
  var local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  /* the page, as the report groups it: same rules as page_view, plus the homepage's Shop popup (404.html ?lobby) */
  function pageKey(){
    var p=String(location.pathname||'/').toLowerCase().replace(/\.html$/,'');
    if(/[?&]lobby(=|&|$)/.test(location.search)) return '/popup';
    if(/^\/live(\/|$)/.test(p)) return '/live';
    if(p===''||p==='/index') return '/';
    return /^\/[a-z0-9_-]{0,30}$/.test(p)?p:'/other';
  }
  function clean(s){ return String(s||'').toLowerCase().replace(/[^a-z0-9_:.\/#-]+/g,'-').slice(0,48); }
  function linkKey(a){
    var h=a.getAttribute('href')||''; if(!h||h.charAt(0)==='#'||/^(javascript|mailto|tel):/i.test(h)) return '';
    try{ var u=new URL(h,location.href); }catch(e){ return ''; }
    if(u.host!==location.host) return 'out:'+u.host.replace(/^www\./,'');
    var p=u.pathname.toLowerCase().replace(/\.html$/,'').replace(/\/index$/,'/');
    if(/^\/live\//.test(p)) p='/live';
    return 'link:'+(p||'/')+(u.hash&&u.hash.length<12?u.hash.toLowerCase():'');
  }
  var ATTRS=[['data-shop','shop:'],['data-tab','tab:'],['data-side','side:'],['data-pt','pt:'],['data-act','act:'],['data-pack','pack:']];
  function keyOf(el){
    var t=el.getAttribute('data-track'); if(t) return clean(t);
    for(var i=0;i<ATTRS.length;i++){ var v=el.getAttribute(ATTRS[i][0]); if(v) return clean(ATTRS[i][1]+v); }
    if(el.id) return clean('#'+el.id);
    if(el.tagName==='A'){ var l=linkKey(el); if(l) return clean(l); }
    if(el.tagName==='BUTTON'||el.tagName==='FORM'){ var c=(el.getAttribute('class')||'').trim().split(/\s+/)[0]; if(c) return clean('.'+c); }
    return '';
  }

  /* time counts only while the page can be seen: a tab in front, and not a frame squeezed to 0x0 (the homepage keeps its
     closed Shop popup and its sign-in frame loaded, at 0 size or inside display:none) */
  function seen(){
    if(document.hidden||!(window.innerWidth>0&&window.innerHeight>0)) return false;
    try{ var f=window.frameElement; if(f&&!f.getClientRects().length) return false; }catch(e){}   /* (a frame inside something display:none keeps its size) */
    return true; }
  var page=pageKey(), q={}, n=0, shownAt=seen()?Date.now():0, secs=0;
  function tick(){ var now=Date.now(); if(shownAt) secs+=(now-shownAt)/1000; shownAt=seen()?now:0; }
  function count(name){ name=clean(name); if(!name) return; if(!q[name]){ if(n>=40) return; q[name]=0; n++; } if(q[name]<50) q[name]++; }
  window.cdTrack=count;

  function flush(){
    tick();
    var s=Math.min(3600,Math.round(secs));
    if(!n&&s<1) return;
    var body=JSON.stringify({q_page:page,q_uses:q,q_secs:s});
    q={}; n=0; secs=0;
    if(local) return;   /* (the local test server: nothing goes to the live counts) */
    try{ fetch(URL,{method:'POST',keepalive:true,headers:{'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+KEY},body:body}).catch(function(){}); }catch(e){}
  }

  document.addEventListener('click',function(ev){
    var el=ev.target&&ev.target.closest&&ev.target.closest('[data-track],button,a[href],[role=tab],[role=menuitem],[data-shop],[data-tab],[data-side]');
    if(!el) return;
    var k=keyOf(el); if(k) count(k);
  },true);
  document.addEventListener('submit',function(ev){ var f=ev.target; if(f&&f.tagName==='FORM'){ var k=keyOf(f); if(k) count('submit:'+k); } },true);
  document.addEventListener('visibilitychange',function(){ if(document.hidden) flush(); else tick(); });
  window.addEventListener('resize',tick);
  /* A frame's own timers are throttled once it is hidden, so it can't notice in time: the parent page tells it, at the
     moment its frame is closed (topbar.js 'cd-shop-close') or stops showing (an observer run by the parent page). */
  try{ var fe=window.frameElement, P=window.parent;
    if(fe&&P&&P!==window){
      P.document.addEventListener('cd-shop-close',function(){ tick(); if(shownAt){ shownAt=0; } });   /* (closing: stop now, even mid fade) */
      if(P.IntersectionObserver) new P.IntersectionObserver(function(){ tick(); }).observe(fe);
    } }catch(e){}
  setInterval(function(){ if(!shownAt!==!seen()) tick(); },5000);   /* (backup) */
  window.addEventListener('pagehide',flush);
  setInterval(function(){ if(!document.hidden) flush(); },300000);
})();
