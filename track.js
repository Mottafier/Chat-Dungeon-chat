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
   Nothing typed, no text and no user names are ever sent.
   DEVICES (2026-12-19, Mott: "yes, record device type"): once per page load the page also sends its device type (phone /
   tablet / pc), browser family and OS family to creations.sql site_device, worked out here (cdDevice below). The user
   agent itself, the screen and the address are never sent. A signed-in page sends its login token with it, so the report can
   count signed-in people by device (the server keeps only a hash of the account). A database without site_device yet just
   answers 404 and the page carries on. */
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

  /* phone / tablet / pc, the browser and the OS, by family only. An iPad asking for the desktop site says "Macintosh" but has
     a touch screen (maxTouchPoints > 1): a tablet on iOS. Android without "Mobile" is a tablet. */
  function device(ua,touch,mobileHint){
    ua=String(ua||'');
    var ipad=/iPad/.test(ua)||(/Macintosh/.test(ua)&&touch>1), ios=ipad||/iPhone|iPod/.test(ua), android=/Android/.test(ua);
    var type=ipad||(android&&!/Mobile/.test(ua))||/Tablet|Silk|Kindle|PlayBook/.test(ua)?'tablet'
           :(/iPhone|iPod/.test(ua)||android||mobileHint===true||/Mobi|Windows Phone/.test(ua))?'phone':'pc';
    var os=ios?'ios':android?'android':/CrOS/.test(ua)?'chromeos':/Windows/.test(ua)?'windows':/Mac OS X|Macintosh/.test(ua)?'mac':/Linux/.test(ua)?'linux':'other';
    var br=/Twitch/i.test(ua)?'twitch app':/Edg(e|A|iOS)?\//.test(ua)?'edge':/OPR\/|Opera|OPX\//.test(ua)?'opera':/SamsungBrowser/.test(ua)?'samsung'
          :/Firefox\/|FxiOS/.test(ua)?'firefox':/CriOS|Chrome\//.test(ua)?'chrome':/Safari\//.test(ua)&&/Version\//.test(ua)?'safari':'other';
    return {device:type,browser:br,os:os};
  }
  window.cdDevice=device;
  function sendDevice(){
    if(local) return;
    try{
      var nav=navigator, d=device(nav.userAgent,nav.maxTouchPoints|0,nav.userAgentData&&nav.userAgentData.mobile), tok='', name='';
      try{ tok=localStorage.getItem('cdTok')||''; name=localStorage.getItem('cdTokName')||''; }catch(e){}
      fetch(URL.replace(/site_use$/,'site_device'),{method:'POST',keepalive:true,headers:{'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+KEY},
        body:JSON.stringify({q_device:d.device,q_browser:d.browser,q_os:d.os,q_name:tok&&name?name:'',q_token:tok&&name?tok:''})}).catch(function(){});
    }catch(e){}
  }
  if(window.top===window) setTimeout(sendDevice,1500);   /* (once per page: never from a frame such as the Shop popup or the sign-in frame) */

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
