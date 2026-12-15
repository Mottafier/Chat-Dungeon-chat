/* The enemy gallery (enemies.html) and one enemy's page (enemy.html?id=N), read straight from the public creations table
   with the site's public key (creations.sql: anyone may read what isn't hidden). Readable signed out. 2026-12-08.
   Players see stars, never tier words (Mott 2026-12-03): harmless 0, weak 1, normal 2, tough 3, deadly 4, legendary 5. */
(function(){
  var DB='https://qxjrcdkiygobzhjvopvl.supabase.co/rest/v1/',
      KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4anJjZGtpeWdvYnpoanZvcHZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUxMDY1NDEsImV4cCI6MjExMDY4MjU0MX0.iWPbqh0sdKA3T2KXZHh9aWFy64pHz9Fl4K5EtjzIOBA',
      STARS={harmless:0,weak:1,minor:1,normal:2,tough:3,deadly:4,god:5},
      CARD='id,name,request,creator,streamer,danger,sprite,created_at',
      BASE='type=eq.enemy&sprite=not.is.null&no_idea=is.false',
      PAGE=24;
  var $=function(id){ return document.getElementById(id); };
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function get(q){
    return fetch(DB+q,{headers:{apikey:KEY,Authorization:'Bearer '+KEY}}).then(function(r){
      if(!r.ok) throw new Error('error '+r.status); return r.json(); });
  }
  /* (no_idea is a newer column: if the live database doesn't have it yet, ask again without it) */
  function rows(q){ return get(q).catch(function(){ return get(q.replace('&no_idea=is.false','')); }); }
  function stars(d){ if(window.CDCARDS&&STARS[String(d||'').toLowerCase()]!=null) return window.CDCARDS.stars(STARS[String(d||'').toLowerCase()],2);
    var k=STARS[String(d||'').toLowerCase()], h='', i; if(k==null) return '';
    for(i=0;i<5;i++) h+=i<k?'★':'<i>★</i>'; return '<span class="stars" role="img" aria-label="'+k+' of 5 stars">'+h+'</span>'; }
  function sprite(s,size,alt){ return typeof s==='string'&&s.length<60000&&/^[A-Za-z0-9+\/]+=*$/.test(s)
    ?'<img width="'+size+'" height="'+size+'" alt="'+esc(alt||'')+'" src="data:image/png;base64,'+s+'">':''; }
  function day(t){ var d=new Date(t); return isNaN(d)?'':d.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}); }
  function who(s){ return s?esc(s)+'’s dungeon':'the dungeon'; }
  function card(e){
    return '<a class="en" href="/enemy.html?id='+(+e.id)+'"><span class="pic">'+sprite(e.sprite,128,'')+'</span><span class="tx">'+
      '<span class="nm"><span>'+esc(e.name)+'</span>'+stars(e.danger)+'</span>'+
      '<span class="say"><b>'+esc(e.creator||'chat')+':</b> '+esc(e.request)+'</span>'+
      '<span class="in">in '+who(e.streamer)+'</span></span></a>';
  }

  /* ---------- gallery ---------- */
  if($('gal')){
    var sort='new', shown=0, busy=false;
    var ORDER={new:'&order=created_at.desc,id.desc', liked:'&order=thumbs_up.desc,created_at.desc', strong:'&danger=in.(god,deadly)&order=created_at.desc,id.desc'};
    function load(more){
      if(busy) return; busy=true;
      if(!more){ shown=0; $('gal').innerHTML=''; $('gnote').textContent='Loading enemies…'; $('gnote').hidden=false; }
      $('gmore').hidden=true;
      rows('creations?select='+CARD+'&'+BASE+ORDER[sort]+'&limit='+PAGE+'&offset='+shown).then(function(r){
        $('gal').insertAdjacentHTML('beforeend',r.map(card).join('')); shown+=r.length;
        $('gnote').hidden=shown>0; if(!shown) $('gnote').textContent='No enemies yet.';
        $('gmore').hidden=r.length<PAGE;
      }).catch(function(){ $('gnote').hidden=false; $('gnote').textContent='The enemies could not be loaded. Try again in a moment.'; })
        .then(function(){ busy=false; });
    }
    [].forEach.call(document.querySelectorAll('.chip[data-sort]'),function(b){ b.addEventListener('click',function(){
      if(sort===b.getAttribute('data-sort')) return; sort=b.getAttribute('data-sort');
      [].forEach.call(document.querySelectorAll('.chip[data-sort]'),function(x){ x.setAttribute('aria-pressed',x===b?'true':'false'); });
      load(false); }); });
    $('gmore').querySelector('button').addEventListener('click',function(){ load(true); });
    load(false);
  }

  /* ---------- one enemy ---------- */
  if($('enemy')){
    var sp=new URLSearchParams(location.search), id=parseInt(sp.get('id'),10), box=$('enemy');
    function fail(msg){ $('ecrumb').textContent='Not found'; $('enote').innerHTML=msg+' <a href="/enemies.html">Back to the gallery</a>.'; }
    /* ?p=words: a prompt's page by its words (Prompts and Originals: the creature it made, board.js) */
    if(!(id>0)&&sp.get('p')){
      fetch(DB+'rpc/prompt_page',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'},body:JSON.stringify({q_text:sp.get('p')})})
        .then(function(r){ return r.ok?r.json():null; }).then(function(p){ if(p&&p.id>0) location.replace('/enemy.html?id='+(+p.id)); else fail('No enemy has been made from those words yet.'); },
          function(){ fail('The enemy could not be loaded.'); });
      return;
    }
    if(!(id>0)){ fail('There is no enemy here.'); return; }
    /* The creature's real look is its 3D body (creature3d.js). Fetch three.js now, alongside the enemy, so the body is the
       first thing shown; the old pixel picture only comes in where 3D can't run (Mott 2026-12-15: no backup look first). */
    var M=window.CDMODEL, lib=M?M.ready():null; if(lib) lib.catch(function(){});
    var F='id,name,request,creator,streamer,danger,danger_reason,sprite,created_at,abilities:design->abilities,canon:design->>canon,parts:design->parts';
    get('creations?select='+F+'&id=eq.'+id+'&type=eq.enemy&limit=1').then(function(r){
      var e=r&&r[0]; if(!e){ fail('This enemy is gone, or it never existed.'); return; }
      document.title=e.name+' · Chat Dungeon enemy';
      var md=document.querySelector('meta[name="description"]'); if(md) md.setAttribute('content',(e.creator||'Chat')+' typed “'+String(e.request).slice(0,120)+'” in Chat Dungeon, and this is the enemy it made.');
      var cl=document.createElement('link'); cl.rel='canonical'; cl.href='https://chatdungeon.io/enemy.html?id='+(+e.id); document.head.appendChild(cl);
      $('ecrumb').textContent=e.name;
      var seen={}, moves=(Array.isArray(e.abilities)?e.abilities:[]).filter(function(a){
        if(!a||typeof a.name!=='string'||typeof a.description!=='string'||!a.description.trim()) return false;
        var k=a.name.toLowerCase(); if(seen[k]) return false; seen[k]=1; return true; }).slice(0,9);
      var live=!!(lib&&M.ok(e.parts));
      var h='<div class="one"><div class="big">'+(live?'':sprite(e.sprite,256,e.name))+'</div><div>'+
        '<h1><span>'+esc(e.name)+'</span>'+stars(e.danger)+'</h1>'+
        '<div class="bubble"><b>'+esc(e.creator||'chat')+':</b> '+esc(e.request)+'</div>'+
        '<div id="eprompt" class="bd-pr" hidden></div><p class="dim" style="font-size:14px">Typed in '+who(e.streamer)+(day(e.created_at)?' on '+day(e.created_at):'')+'</p>';
      if(e.canon) h+='<h2>Based on</h2><p>'+esc(e.canon)+'</p>';
      if(e.danger_reason) h+='<h2>How dangerous it is</h2><p>'+esc(e.danger_reason)+'</p>';
      if(moves.length) h+='<h2>Moves</h2><div class="moves">'+moves.map(function(a){ return '<div class="step"><h3>'+esc(a.name)+'</h3><p>'+esc(a.description)+'</p></div>'; }).join('')+'</div>';
      h+='<p class="dim" style="font-size:14px;margin-top:22px">Should this enemy not be here? <a href="mailto:mottafier@gmail.com?subject='+encodeURIComponent('Report enemy '+e.id)+'">Report it</a>.</p></div></div>'+
        '<h2 style="margin-top:40px" id="mhead" hidden>More from this stream</h2><div class="rowgal" id="mgal"></div>';
      box.insertAdjacentHTML('beforeend',h); $('enote').remove();
      document.dispatchEvent(new CustomEvent('cd-enemy',{detail:e}));
      /* the creature itself, built from its design's parts, breathing and slowly turning (creature3d.js).
         Only if that can't run (no WebGL, three.js didn't load) does the pixel picture go in its place */
      var bigEl=box.querySelector('.big');
      if(live&&bigEl){ var pic=function(){ if(!bigEl.firstChild) bigEl.innerHTML=sprite(e.sprite,256,e.name); };
        lib.then(function(){ var stop=null; try{ stop=M.stand(bigEl,e.parts); }catch(x){ stop=null; } if(!stop) pic(); },pic); }
      var same=e.streamer?'&streamer=eq.'+encodeURIComponent(e.streamer):'';
      rows('creations?select='+CARD+'&'+BASE+same+'&id=neq.'+(+e.id)+'&order=created_at.desc&limit=4').then(function(m){
        if(!m.length) return; $('mhead').textContent=e.streamer?'More from this stream':'More enemies'; $('mhead').hidden=false;
        $('mgal').innerHTML=m.map(card).join(''); }).catch(function(){});
    }).catch(function(){ $('ecrumb').textContent='…'; $('enote').innerHTML='The enemy could not be loaded. Try again in a moment. <a href="/enemies.html">Back to the gallery</a>.'; });
  }
})();
