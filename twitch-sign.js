/* Sign in with Twitch in a small window over the page (2026-12-10, Mott: "Link chat with Twitch" mid-run opened a blank
   Shop popup, then sent the WHOLE page off to Twitch, and coming back reloaded the site: the run was gone).

   CDTw.pop(client) opens Twitch's own sign-in in a small window centred over this one; the page under it keeps running.
   Twitch only ever sends people back to https://chatdungeon.io (the app's one redirect), so the root page's first script
   (index.html) sees the token, keeps it in localStorage (cdTwTok) and, because cdTwPop says this sign-in came from a
   window, goes to twitch-done.html, which closes the window. Every page of the site still open (this one, the Shop
   frame, a stream page in another tab) hears the new token through the 'storage' event and links the account in place.
   pop() answers null where a small window doesn't fit (phones, or a browser that refused it): the caller then sends the
   whole page to Twitch as before. Must be called inside the click, or the browser blocks the window. */
(function(){
  var SCOPE='chat:read chat:edit channel:bot';
  function set(k,v){ try{ if(v==null) localStorage.removeItem(k); else localStorage.setItem(k,v); }catch(e){} }
  function state(){ try{ var a=new Uint8Array(16); crypto.getRandomValues(a); return [].map.call(a,function(b){ return ('0'+b.toString(16)).slice(-2); }).join(''); }
    catch(e){ return String(Math.random()).slice(2)+Date.now(); } }
  function redirect(){ return /(^|\.)chatdungeon\.io$/.test(location.hostname)?'https://chatdungeon.io':location.origin; }
  function url(client,st){ return 'https://id.twitch.tv/oauth2/authorize?client_id='+encodeURIComponent(client)+'&redirect_uri='+encodeURIComponent(redirect())+
    '&response_type=token&scope='+encodeURIComponent(SCOPE)+'&state='+st; }
  function touch(){ try{ var ua=navigator.userAgent||'';
    return (matchMedia('(pointer:coarse)').matches&&!matchMedia('(pointer:fine)').matches)||/Android|iPad|iPhone|iPod|Mobile|Silk|Kindle/i.test(ua); }catch(e){ return false; } }
  window.CDTw={
    scope:SCOPE, url:url, state:state, redirect:redirect,
    pop:function(client){ if(!client||touch()) return null;
      var st=state(), w=500, h=760, top=window.top||window, sx=top.screenX||0, sy=top.screenY||0, ow=top.outerWidth||screen.width, oh=top.outerHeight||screen.height,
        x=Math.max(0,Math.round(sx+(ow-w)/2)), y=Math.max(0,Math.round(sy+(oh-h)/2)), win=null;
      set('cdTwState',st); set('cdTwPop',st);
      try{ win=window.open(url(client,st),'cdtw','popup=yes,width='+w+',height='+h+',left='+x+',top='+y); }catch(e){}
      if(!win){ set('cdTwPop',null); return null; }
      try{ win.focus(); }catch(e){}
      return win; }
  };
})();
