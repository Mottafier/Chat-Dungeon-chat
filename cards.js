/* Chat Dungeon: an enemy's PROMPT CARD and its pixel bits, shared by the Prompts tab and Originals (prompts.js, on the
   streamer page) and the Enemies pages (enemies.js). Prompts and Originals, 2026-12-13 (creations.sql "Prompts and
   Originals"; mockups https://claude.ai/artifact/Q6ZLgAHQp65QyBiU6KpNP2 round 2).
   - card(look, name, text, cls, badges): a chat card in the look its maker picked, drawn by the Customize tab's own
     engine (custom.js, window.CDBOX) so the site and the game draw the same card (the game: ChatBoxArt.cs). A look with
     no colour is the classic purple card. Up to two badges float beside it, left and right, at the frame's pixel size.
     paint(root) draws every card put in the page since.
   - stars(danger, z): power stars on Mott's rarity scale: plain yellow 1, light blue 2, green 3, purple 4, gold + aura 5 (players see stars, never tier words). Only
     the stars it has, no empty ones (Mott 2026-12-14): a row ends where its last star is (on a tile: the top right corner).
   - badge(id, z): the big ornate medal (badge lists, enemy and maker pages); mini(id): the small one beside a card.
   Needs custom.js loaded first (for window.CDBOX). */
(function(root){
  'use strict';
  if(root.CDCARDS) return;
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function N(n){ return String(n|0).replace(/\B(?=(\d{3})+(?!\d))/g,','); }
  function svg(w,h,z,rects,style){ return '<svg class="pi" aria-hidden="true" style="display:inline-block;vertical-align:middle;shape-rendering:crispEdges;flex:none'+(style?';'+style:'')+'" width="'+w*z+'" height="'+h*z+'" viewBox="0 0 '+w+' '+h+'">'+rects+'</svg>'; }
  function R(x,y,c){ return '<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+c+'"/>'; }

  /* ---- power stars: Mott's rarity scale (2026-12-14), each rating its own star: 1 a plain flat yellow, 2 light blue, 3 green,
     4 purple with rays and a glow, 5 gold with rays, sparks and an aura. 15 px art (the 9 px star, a 1 px outline, room
     for rays); every star in a row wears that row's look ---- */
  var STARS={harmless:0,weak:1,minor:1,normal:2,tough:3,deadly:4,god:5,legendary:5};
  function starN(d){ var k=STARS[String(d||'').toLowerCase()]; return k==null?2:k; }
  var STAR=['....y....','....y....','...yhy...','yyyyhhyyy','.yyhhhyy.','..yhhhy..','..yyyyy..','.yyy.yyy.','.y.....y.'];
  var ST2=[null,
    {f:'#cdb45a',h:'#cdb45a',d:'#9c873d',o:'#000'},
    {f:'#6fd0ff',h:'#d4f3ff',d:'#2f8fd0',o:'#000'},
    {f:'#4be05a',h:'#d2ffc8',d:'#1f9a3a',o:'#000',glint:1},
    {f:'#b266ff',h:'#ecd4ff',d:'#6a2fd0',o:'#24083f',core:'#f6e6ff',rays:'#c98aff',glow:'drop-shadow(0 0 3px rgba(170,90,255,.95))'},
    {f:'#ffd23f',h:'#ffffff',d:'#ff9a1f',o:'#a85a00',core:'#ffffff',rays:'#ffe58a',sparks:'#fff3b0',ring:'#5a2a00',glow:'drop-shadow(0 0 2px #ffd23f) drop-shadow(0 0 7px rgba(255,170,30,.95))'}];
  var starMemo={};
  function star(k,z){ var id=k+':'+z; if(starMemo[id]) return starMemo[id];
    var p=ST2[k], o=3, s='', x, y;
    function on(x,y){ return y>=0&&y<9&&x>=0&&x<9&&STAR[y][x]!=='.'; }
    function nb(x,y,r){ for(var a=-r;a<=r;a++) for(var b=-r;b<=r;b++) if(Math.abs(a)+Math.abs(b)<=r&&on(x+a,y+b)) return 1; return 0; }
    for(y=-3;y<12;y++) for(x=-3;x<12;x++){ var c=null;
      if(on(x,y)){ var t=x+y; c=t<=6?p.h:t>=11?p.d:p.f; if(k<3&&t<=6) c=(t<=5&&k===2)?p.h:p.f; if(p.core&&Math.abs(x-4)+Math.abs(y-4.5)<=1.6) c=p.core; }
      else if(nb(x,y,1)) c=p.o;
      else if(p.ring&&nb(x,y,2)) c=p.ring;
      if(c) s+=R(x+o,y+o,c); }
    if(p.glint) s+=R(o+3,o+3,'#fff')+R(o+2,o+4,'#fff');
    if(p.rays) [[4,-3],[4,-2],[-2,3],[10,3],[0,10],[8,10]].forEach(function(q){ s+=R(q[0]+o,q[1]+o,p.rays); });
    if(p.sparks) [[0,-1],[9,0],[-3,6],[11,7],[4,11],[-2,0],[10,-2]].forEach(function(q){ s+=R(q[0]+o,q[1]+o,p.sparks); });
    return (starMemo[id]=svg(15,15,z,s,'margin:0 -'+(z*2)+'px'+(p.glow?';filter:'+p.glow:''))); }
  function stars(d,z){ var k=typeof d==='number'?d:starN(d), h, i; k=Math.max(0,Math.min(5,k|0)); z=z||2;
    h='<span class="ps k'+k+'" role="img" aria-label="'+k+' of 5 stars"'+(k?' style="padding:0 '+(z*2)+'px"':'')+'>';
    for(i=0;i<k;i++) h+=star(k,z); return h+'</span>'; }

  /* ---- badges (the same list as creations.sql private.prompt_badge_list) ---- */
  var BADGES=[
    {id:'first_blood',name:'First Blood',desc:'Killed the streamer',tier:'bronze',icon:'skull'},
    {id:'copied',name:'Copied',desc:'10 people used it',tier:'bronze',icon:'people'},
    {id:'traveller',name:'Traveller',desc:'Seen in 25 dungeons',tier:'silver',icon:'boot'},
    {id:'viral',name:'Viral',desc:'100 people used it',tier:'silver',icon:'fire'},
    {id:'slayer',name:'Slayer',desc:'Killed the streamer 100 times',tier:'gold',icon:'sword'},
    {id:'fan_favourite',name:'Fan Favourite',desc:'In a week’s top 10',tier:'gold',icon:'heart'},
    {id:'legend',name:'Legend',desc:'1,000 people used it',tier:'gold',icon:'crown'},
    {id:'number_one',name:'Number One',desc:'Reached #1',tier:'void',icon:'one'}];
  var BY={}; BADGES.forEach(function(b){ BY[b.id]=b; });
  var MET={bronze:['#d18a55','#7a4526','#f6c9a0','#3a2015','#a8452e'],silver:['#c9d2e0','#6f7a8c','#ffffff','#1d2532','#3d6ea8'],gold:['#ffd24a','#a8700c','#fff6c2','#3a2906','#b3202e'],void:['#ff6fb0','#7a1650','#ffe0f0','#24082e','#6a2fd0']};
  var RANK={bronze:0,silver:1,gold:2,void:3};
  var BICO={skull:['.wwwww.','wwwwwww','wkwwwkw','wkwwwkw','wwwkwww','.wwwww.','.wkwkw.'],
    people:['.wwwww..','.w...w..','.w.wwwww','.w.w...w','.www...w','...w...w','...wwwww'],
    fire:['...w...','..ww...','..www..','.wwwww.','.wwkww.','.wkkkw.','..www..'],
    crown:['w..w..w','ww.w.ww','wwwwwww','wkwwwkw','wwwwwww'],
    boot:['.www...','.www...','.www...','.wwww..','.wwwwww','wwwwwww'],
    heart:['.ww.ww.','wwwwwww','wwwwwww','.wwwww.','..www..','...w...'],
    one:['..ww.','.www.','..ww.','..ww.','..ww.','.wwww'],
    sword:['.....ww','....www','...www.','w.www..','.www...','.ww....','w..w...']};
  /* the big ornate medal: 27x31 art. off: greyed (not earned yet) */
  function badge(id,z,off){ var b=BY[id]; if(!b) return ''; var m=MET[b.tier], W=27,H=31,cx=13,cy=13, s='', x,y, rank=RANK[b.tier];
    for(y=20;y<30;y++) for(x=0;x<W;x++){ var l=(x>=6&&x<=11), r=(x>=15&&x<=20); if((l||r)&&!(y>=28&&((l&&(x===8||x===9))||(r&&(x===17||x===18))))&&!(y===29&&((l&&(x===7||x===10))||(r&&(x===16||x===19))))) s+=R(x,y,(x===6||x===11||x===15||x===20)?'#000':(x%2?m[4]:m[4]+'cc')); }
    for(y=0;y<27;y++) for(x=0;x<W;x++){ var dx=x-cx, dy=y-cy, d=Math.sqrt(dx*dx+dy*dy), a=Math.atan2(dy,dx), lit=(dx+dy)<0, c=null;
      var n=rank>=3?16:rank>=2?12:rank>=1?8:0, spike=n?Math.abs(((a/(2*Math.PI)*n)%1+1)%1-.5):0;
      if(d<=7.2) c=m[3]; else if(d<=8.3) c=lit?m[0]:m[1]; else if(d<=9.4) c=lit?m[2]:m[0]; else if(d<=10.4) c='#000';
      if(n&&d>9.4&&d<=12.6-(spike<.34?0:9)&&spike>=.34){ c=d>11.6?'#000':(lit?m[2]:m[0]); }
      if(n&&d>9.4&&d<=13.2&&spike>=.42){ c=d>12.2?'#000':(lit?m[2]:m[0]); }
      if(c) s+=R(x,y,c); }
    var k, st=rank>=2?8:4; for(k=0;k<st;k++){ var an=k/st*2*Math.PI+Math.PI/4; s+=R(Math.round(cx+Math.cos(an)*8.7),Math.round(cy+Math.sin(an)*8.7),rank>=3?'#ffffff':m[4]); }
    var I=BICO[b.icon], iw=0; I.forEach(function(r){ iw=Math.max(iw,r.length); }); var ox=Math.round(cx-iw/2+.5), oy=Math.round(cy-I.length/2+.5);
    for(y=0;y<I.length;y++) for(x=0;x<I[y].length;x++){ var ch=I[y][x]; if(ch==='.') continue; s+=R(ox+x,oy+y,ch==='w'?m[2]:m[3]); }
    var glow=off?'filter:grayscale(1) brightness(.4)':rank>=3?'filter:drop-shadow(0 0 6px #ff4fa0)':rank>=2?'filter:drop-shadow(0 0 4px rgba(255,190,60,.6))':'';
    return '<span class="bdgi" title="'+esc(b.name+': '+b.desc)+'">'+svg(W,H,z||2,s,glow)+'</span>'; }
  /* the small one beside a card: 17 px art at 2x, the frame's own pixel size */
  function mini(id){ var b=BY[id]; if(!b) return ''; var m=MET[b.tier], W=17,c=8,s='',x,y,rank=RANK[b.tier];
    for(y=0;y<W;y++) for(x=0;x<W;x++){ var dx=x-c,dy=y-c,d=Math.sqrt(dx*dx+dy*dy),lit=(dx+dy)<0,col=null;
      if(d<=5.3) col=m[3]; else if(d<=6.4) col=lit?m[2]:m[0]; else if(d<=7.5) col=lit?m[0]:m[1]; else if(d<=8.5) col='#000';
      if(col) s+=R(x,y,col); }
    if(rank>=1) [[8,1],[8,15],[1,8],[15,8]].forEach(function(p){ s+=R(p[0],p[1],m[2]); });
    if(rank>=2) [[3,3],[13,3],[3,13],[13,13]].forEach(function(p){ s+=R(p[0],p[1],m[2]); });
    var I=BICO[b.icon], iw=0; I.forEach(function(r){ iw=Math.max(iw,r.length); }); var ox=Math.round(c-iw/2+.5), oy=Math.round(c-I.length/2+.5);
    for(y=0;y<I.length;y++) for(x=0;x<I[y].length;x++){ var ch=I[y][x]; if(ch!=='.') s+=R(ox+x,oy+y,ch==='w'?m[2]:m[3]); }
    var glow=rank>=3?'drop-shadow(0 0 4px #ff4fa0)':rank>=2?'drop-shadow(0 0 3px rgba(255,190,60,.6))':'drop-shadow(0 2px 0 rgba(0,0,0,.5))';
    return '<span title="'+esc(b.name)+'">'+svg(W,W,2,s,'filter:'+glow)+'</span>'; }

  /* ---- the card ---- */
  function lookOf(l){ l=l||{}; var c=/^#[0-9a-f]{6}$/i.test(l.color||'')?l.color.toLowerCase():'';
    return {color:c,frame:c?(l.frame||'plain'):'default',bg:c?(l.bg||'plain'):'plain',effect:c?(l.effect||'none'):'none',badges:Array.isArray(l.badges)?l.badges:['','']}; }
  function classic(L){ return !L.color||(L.frame==='default'&&L.bg==='plain'&&L.effect==='none'); }
  function card(look,name,text,cls,badges){ var L=lookOf(look), b=badges||L.badges||['',''];
    var h='<span class="pcard '+(classic(L)?'classic ':'')+(cls||'')+'" data-look="'+esc(JSON.stringify({color:L.color,frame:L.frame,bg:L.bg,effect:L.effect}))+'"><span class="t">'+(name?'<b>'+esc(name)+'</b>: ':'')+esc(text)+'</span></span>';
    if(!b[0]&&!b[1]) return h;
    return '<span class="pseal">'+(b[0]?'<i class="fl l">'+mini(b[0])+'</i>':'')+h+(b[1]?'<i class="fl r">'+mini(b[1])+'</i>':'')+'</span>'; }
  /* draws the cards (a card measured while hidden is drawn the next time paint finds it shown) */
  function paint(rootEl){ var E=root.CDBOX; if(!E) return; [].forEach.call((rootEl||document).querySelectorAll('.pcard:not(.classic)'),function(b){
    var L=JSON.parse(b.getAttribute('data-look')||'{}'), key=b.getAttribute('data-look')+'|'+b.offsetWidth+'x'+b.offsetHeight; if(b._k===key||!b.offsetWidth) return; b._k=key;
    [].forEach.call(b.querySelectorAll('canvas'),function(c){ c.remove(); });
    var M=E.M, w=Math.ceil(b.offsetWidth/2), h=Math.ceil(b.offsetHeight/2), G={x:M,y:M,w:w,h:h}, T=E.tones(E.rgb(L.color||'#9a4dff')), nm=b.querySelector('b');
    if(nm) nm.style.color=E.hex(T.name);
    function layer(cls,fn){ var B=new E.Buf(w+2*M,h+2*M); try{ fn(B); }catch(e){} var c=document.createElement('canvas'); c.className=cls; c.width=B.w; c.height=B.h; c.style.width=B.w*2+'px'; c.style.height=B.h*2+'px'; c.style.left=(-2*M)+'px'; c.style.top=(-2*M)+'px';
      var cx=c.getContext('2d'), im=cx.createImageData(B.w,B.h); im.data.set(B.d); cx.putImageData(im,0,0); b.insertBefore(c,cls==='fx'?null:b.firstChild); return c; }
    var back=layer('bk',function(B){ E.paint(B,G,{frame:L.frame,bg:L.bg},T); });
    back.style.filter='drop-shadow(0 0 8px rgba('+T.c.map(Math.round).join(',')+',.5))';
    if(L.effect&&L.effect!=='none'&&E.FX[L.effect]) layer('fx',function(B){ E.FX[L.effect].draw(B,G,T,2.3); }); }); }

  function spriteOk(s){ return typeof s==='string'&&s.length<60000&&/^[A-Za-z0-9+\/]+=*$/.test(s); }
  function sprite(s,size,alt){ return spriteOk(s)?'<img class="psp" width="'+size+'" height="'+size+'" alt="'+esc(alt||'')+'" src="data:image/png;base64,'+s+'">':'<span class="psp none" style="width:'+size+'px;height:'+size+'px">?</span>'; }
  function ago(t){ var s=(Date.now()-new Date(t).getTime())/1000; if(!(s>=0)) return ''; return s<3600?Math.max(1,Math.round(s/60))+'m':s<86400?Math.round(s/3600)+'h':Math.round(s/86400)+'d'; }
  var SHARE='<svg class="pi" aria-hidden="true" style="vertical-align:middle;shape-rendering:crispEdges" width="16" height="16" viewBox="0 0 8 8"><path fill="currentColor" d="M5 0h2v2H5zM0 3h2v2H0zM5 6h2v2H5zM2 2h1v1H2zM3 1h2v1H3zM2 5h1v1H2zM3 6h2v1H3z"/></svg>';
  var COPY='<svg class="pi" aria-hidden="true" style="vertical-align:middle;shape-rendering:crispEdges" width="16" height="16" viewBox="0 0 8 8"><path fill="currentColor" d="M2 0h6v6H2zM3 1v4h4V1zM0 2h1v5h5v1H0z"/></svg>';
  /* the words' key, as creations.sql prompt_key: case, spaces and punctuation ignored */
  function key(t){ return String(t||'').toLowerCase().replace(/['’`]/g,'').replace(/[!-\/:-@\[-`{-~]|\p{P}/gu,' ').split(/\s+/).filter(Boolean).join(' '); }
  /* a link to one prompt's page */
  function href(p){ return '/enemy.html?'+(p&&p.id?'id='+(+p.id):'p='+encodeURIComponent(p&&p.text||'')); }

  root.CDCARDS={esc:esc,N:N,stars:stars,starN:starN,badge:badge,mini:mini,BADGES:BADGES,card:card,paint:paint,lookOf:lookOf,sprite:sprite,ago:ago,key:key,href:href,SHARE:SHARE,COPY:COPY};
})(window);
