/* Chat Dungeon: an enemy's PROMPT CARD and its pixel bits, shared by the Prompts tab and Originals (prompts.js, on the
   streamer page) and the Enemies pages (enemies.js). Prompts and Originals, 2026-12-13 (creations.sql "Prompts and
   Originals"; mockups https://claude.ai/artifact/Q6ZLgAHQp65QyBiU6KpNP2 round 2).
   - card(look, name, text, cls, badges): a chat card in the look its maker picked, drawn by the Customize tab's own
     engine (custom.js, window.CDBOX) so the site and the game draw the same card (the game: ChatBoxArt.cs). A look with
     no colour is the classic purple card. Up to two badges float beside it, left and right, at the frame's pixel size.
     paint(root) draws every card put in the page since.
   - stars(danger, z, lime): the danger rating in oranges, 1 to 5, all the same plain orange (limes for friendly ones);
     only the ones it has, so a row ends at its last orange (on a tile: the top right corner).
   - badge(id, z): the big ornate medal (badge lists, enemy and maker pages); mini(id): the small one beside a card.
   Needs custom.js loaded first (for window.CDBOX). */
(function(root){
  'use strict';
  if(root.CDCARDS) return;
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function N(n){ return String(n|0).replace(/\B(?=(\d{3})+(?!\d))/g,','); }
  function svg(w,h,z,rects,style){ return '<svg class="pi" aria-hidden="true" style="display:inline-block;vertical-align:middle;shape-rendering:crispEdges;flex:none'+(style?';'+style:'')+'" width="'+w*z+'" height="'+h*z+'" viewBox="0 0 '+w+' '+h+'">'+rects+'</svg>'; }
  function R(x,y,c){ return '<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+c+'"/>'; }

  /* ---- danger in ORANGES (Mott 2026-12-14, in place of stars): 1 orange the weakest ... 5 oranges legendary. Oranges
     because sending costs orange juice: the same row can stand for what a send costs. Every orange is the same plain
     orange, no glow and no tier colours; only the ones it has are drawn. lime: true draws limes (a friendly creature's,
     once something says which are friendly). Players never see tier words. ---- */
  var STARS={harmless:0,weak:1,minor:1,normal:2,tough:3,deadly:4,god:5,legendary:5};
  function starN(d){ var k=STARS[String(d||'').toLowerCase()]; return k==null?2:k; }
  var ORANGE=['.....gg....','....og.....','..ooyyyoo..','.oyhhyyyyo.','oyhhyyyyyyo','oyhyyyyyydo','oyyyyyyyydo','oyyyyyyyddo','.oyyyyyddo.','..ooyddoo..','....ooo....'];
  var OPAL={orange:{o:'#4a1f00',y:'#ff8a1f',h:'#ffc878',d:'#d9620f',g:'#4fae3a'},lime:{o:'#0f2e0a',y:'#7ed13a',h:'#d8f7a0',d:'#4c9a22',g:'#2f7a2a'}};
  var orangeMemo={};
  function orange(z,lime){ var id=z+(lime?'l':'o'); if(orangeMemo[id]) return orangeMemo[id];
    var p=OPAL[lime?'lime':'orange'], s='', x, y; for(y=0;y<11;y++) for(x=0;x<11;x++){ var c=ORANGE[y][x]; if(c!=='.') s+=R(x,y,p[c]); }
    return (orangeMemo[id]=svg(11,11,z,s)); }
  function stars(d,z,lime){ var k=typeof d==='number'?d:starN(d), h, i; k=Math.max(0,Math.min(5,k|0)); z=z||2;
    h='<span class="ps k'+k+'" role="img" aria-label="'+k+' of 5 '+(lime?'limes':'oranges')+'">';
    for(i=0;i<k;i++) h+=orange(z,lime); return h+'</span>'; }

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
  /* a card's creature fills the room it has: its picture is cut down to the creature itself (the empty margin round it goes) */
  function trim(rootEl){ [].forEach.call((rootEl||document).querySelectorAll('.pq-tsp img.psp:not([data-tr]),.wk-dance img.psp:not([data-tr])'),function(im){ im.setAttribute('data-tr','1');
    function cut(){ try{ var w=im.naturalWidth, h=im.naturalHeight; if(!w||!h||w>512||h>512) return; var c=document.createElement('canvas'); c.width=w; c.height=h; var x=c.getContext('2d'); x.drawImage(im,0,0);
        var d=x.getImageData(0,0,w,h).data, x0=w, y0=h, x1=-1, y1=-1, i, j; for(j=0;j<h;j++) for(i=0;i<w;i++) if(d[(j*w+i)*4+3]>8){ if(i<x0) x0=i; if(i>x1) x1=i; if(j<y0) y0=j; if(j>y1) y1=j; }
        if(x1<x0||(x0===0&&y0===0&&x1===w-1&&y1===h-1)) return; var o=document.createElement('canvas'); o.width=x1-x0+1; o.height=y1-y0+1; o.getContext('2d').drawImage(c,x0,y0,o.width,o.height,0,0,o.width,o.height);
        im.removeAttribute('width'); im.removeAttribute('height'); im.src=o.toDataURL('image/png'); }catch(e){} }
    if(im.complete&&im.naturalWidth) cut(); else im.addEventListener('load',cut,{once:true}); }); }
  function paint(rootEl){ var E=root.CDBOX; if(!E) return; trim(rootEl); balance(rootEl); [].forEach.call((rootEl||document).querySelectorAll('.pcard:not(.classic)'),function(b){
    var L=JSON.parse(b.getAttribute('data-look')||'{}'), key=b.getAttribute('data-look')+'|'+b.offsetWidth+'x'+b.offsetHeight; if(b._k===key||!b.offsetWidth) return; b._k=key;
    [].forEach.call(b.querySelectorAll('canvas'),function(c){ c.remove(); });
    /* (a tile is drawn at 3 screen pixels per art pixel, not 2: a thicker frame and a bigger background pattern. Mott 2026-12-14) */
    var Z=+b.getAttribute('data-z')||b.classList.contains('pq-tF')?(+b.getAttribute('data-z')||0)||Math.max(3,Math.round(b.offsetWidth/52)):b.classList.contains('bd-r')?3:2,   /* (a card's zoom follows its width, so a big PC card has the same frame and pattern proportions as a small phone card: Mott 2026-12-14) */
         M=E.M, w=Math.ceil(b.offsetWidth/Z), h=Math.ceil(b.offsetHeight/Z), G={x:M,y:M,w:w,h:h}, T=E.tones(E.rgb(L.color||'#9a4dff')), nm=b.querySelector('b');
    if(nm) nm.style.color=E.hex(T.name);
    function layer(cls,fn){ var B=new E.Buf(w+2*M,h+2*M); try{ fn(B); }catch(e){ if(root.console) console.warn('card paint', e); } var c=document.createElement('canvas'); c.className=cls; c.width=B.w; c.height=B.h; c.style.width=B.w*Z+'px'; c.style.height=B.h*Z+'px'; c.style.left=(-Z*M)+'px'; c.style.top=(-Z*M)+'px';
      var cx=c.getContext('2d'), im=cx.createImageData(B.w,B.h); im.data.set(B.d); cx.putImageData(im,0,0); b.insertBefore(c,cls==='fx'?null:b.firstChild); return c; }
    /* (text laid straight on a painted background sits on a plate of that background's own darkest colour, so it reads
       as part of the background: Mott 2026-12-14. --pk is that colour; the page's CSS draws the plates) */
    var back=layer('bk',function(B){ E.paint(B,G,{frame:L.frame,bg:L.bg},T);
      var in0=8, x, y, i, lum, best=1e9, dk=null;
      for(y=M+in0;y<M+h-in0;y++) for(x=M+in0;x<M+w-in0;x++){ i=(y*B.w+x)*4; if(B.d[i+3]<200) continue;   /* (a background is painted at 95%) */
        lum=B.d[i]*0.3+B.d[i+1]*0.59+B.d[i+2]*0.11; if(lum<best){ best=lum; dk=[B.d[i],B.d[i+1],B.d[i+2]]; } }
      if(dk) b.style.setProperty('--pk','rgb('+dk.join(',')+')'); else b.style.removeProperty('--pk'); });
    back.style.filter='drop-shadow(0 0 8px rgba('+T.c.map(Math.round).join(',')+',.5))';
    if(L.effect&&L.effect!=='none'&&E.FX[L.effect]) layer('fx',function(B){ E.FX[L.effect].draw(B,G,T,2.3); }); }); plates(rootEl); }

  /* Text plates (Mott 2026-12-14): words laid on a painted card background sit on a plate of the background's darkest
     colour (--pk), and the plate ends exactly where the letters' ink ends: not a pixel past the top, bottom, left or
     right of the text itself. An inline background can't do that (it covers the font's whole line box), so every line
     of an i.pk is measured (canvas measureText gives the ink box) and gets its own plate, hung from the baseline. */
  var pkCx=null;
  function plates(rootEl){ if(!pkCx) pkCx=document.createElement('canvas').getContext('2d');
    [].forEach.call((rootEl||document).querySelectorAll('.pcard:not(.classic) .pk,.pcard .pq-tpl b .pk'),function(el){
      var par=el.parentNode; if(!par||!par.offsetWidth) return;
      if(el._t==null) el._t=el.textContent.replace(/\s+/g,' ').trim();
      var cs=getComputedStyle(el), font=cs.fontStyle+' '+cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily, key=el._t+'|'+par.clientWidth+'|'+font+'|'+cs.whiteSpace+'|'+(document.fonts?document.fonts.status:'');
      if(el._pk===key) return; el._pk=key;
      /* (a name's badges hang left and right of its first line: they are parked back beside the name while it is re-measured) */
      [].slice.call(el.querySelectorAll('.pq-nb')).forEach(function(n){ par.appendChild(n); });
      var words=el._t.split(' ').filter(Boolean); if(!words.length){ el.textContent=''; return; }
      /* where the browser breaks the lines */
      el.innerHTML=words.map(function(w){ return '<span>'+esc(w)+'</span>'; }).join(' ');
      var lines=[], top=null; [].forEach.call(el.children,function(sp,i){ var t=sp.offsetTop; if(top===null||Math.abs(t-top)>2){ lines.push([]); top=t; } lines[lines.length-1].push(words[i]); });
      var clampEl=par, clamp=0; while(clampEl&&clampEl!==document.body&&!clamp){ clamp=parseInt(getComputedStyle(clampEl).webkitLineClamp,10)||0; if(clampEl.classList&&clampEl.classList.contains('pcard')) break; clampEl=clampEl.parentNode; }
      if(clamp&&lines.length>clamp){ lines=lines.slice(0,clamp); var last=lines[clamp-1]; if(last.length>1) last.pop(); last[last.length-1]=last[last.length-1].replace(/[.,;:!?”"']+$/,'')+'…'; }
      pkCx.font=font; try{ pkCx.letterSpacing=cs.letterSpacing==='normal'?'0px':cs.letterSpacing; }catch(e){}
      var tt=cs.textTransform;
      el.innerHTML=lines.map(function(l){ var s=l.join(' '), ms=tt==='uppercase'?s.toUpperCase():tt==='lowercase'?s.toLowerCase():s, m=pkCx.measureText(ms);
        var a=m.actualBoundingBoxAscent, de=m.actualBoundingBoxDescent, x0=-m.actualBoundingBoxLeft, x1=m.actualBoundingBoxRight;
        return '<span class="pkl"><i class="pkb"><i style="left:'+x0.toFixed(2)+'px;top:'+(-a).toFixed(2)+'px;width:'+(x1-x0).toFixed(2)+'px;height:'+(a+de).toFixed(2)+'px"></i></i>'+esc(s)+'</span>'; }).join('<br>');
      var l1=el.querySelector('.pkl'); if(l1) [].slice.call(par.children).forEach(function(n){ if(n.classList.contains('pq-nb')) l1.appendChild(n); }); }); }
  if(root.document&&document.fonts){ if(document.fonts.ready) document.fonts.ready.then(function(){ plates(document); }); if(document.fonts.addEventListener) document.fonts.addEventListener('loadingdone',function(){ plates(document); }); }
  var pkT=0; if(root.addEventListener) root.addEventListener('resize',function(){ clearTimeout(pkT); pkT=setTimeout(function(){ balance(document); plates(document); },120); });

  /* Balanced rows (Mott 2026-12-14): a page of cards is always centred and its rows are evened out: one card sits in
     the middle, two sit side by side in the middle, five go 3 then 2 (never 4 then 1). The grid is a centred wrapping
     flex row; this narrows it (side padding) to the number of cards per row that keeps the rows even. */
  function balance(rootEl){ var r=rootEl||document, gs=[].slice.call(r.querySelectorAll('.pq-gF,.bd-cards')); if(r.matches&&r.matches('.pq-gF,.bd-cards')) gs.push(r);
    gs.forEach(function(g){ var n=0, first=null; [].forEach.call(g.children,function(c){ if(c.classList.contains('pq-tF')){ n++; first=first||c; } });
      g.style.paddingLeft=''; g.style.paddingRight=''; if(!first||!first.offsetWidth) return;
      var cs=getComputedStyle(g), pl=parseFloat(cs.paddingLeft)||0, pr=parseFloat(cs.paddingRight)||0, gap=parseFloat(cs.columnGap)||0, cw=first.offsetWidth, W=g.clientWidth-pl-pr;
      var max=Math.max(1,Math.floor((W+gap+0.5)/(cw+gap))), per=Math.ceil(n/Math.ceil(n/max)), extra=Math.floor((W-(per*cw+(per-1)*gap))/2)-1;
      if(extra>0){ g.style.paddingLeft=(pl+extra)+'px'; g.style.paddingRight=(pr+extra)+'px'; } }); }

  function spriteOk(s){ return typeof s==='string'&&s.length<60000&&/^[A-Za-z0-9+\/]+=*$/.test(s); }
  function sprite(s,size,alt){ return spriteOk(s)?'<img class="psp" width="'+size+'" height="'+size+'" alt="'+esc(alt||'')+'" src="data:image/png;base64,'+s+'">':'<span class="psp none" style="width:'+size+'px;height:'+size+'px">?</span>'; }
  function ago(t){ var s=(Date.now()-new Date(t).getTime())/1000; if(!(s>=0)) return ''; return s<3600?Math.max(1,Math.round(s/60))+'m':s<86400?Math.round(s/3600)+'h':Math.round(s/86400)+'d'; }
  var SHARE='<svg class="pi" aria-hidden="true" style="vertical-align:middle;shape-rendering:crispEdges" width="16" height="16" viewBox="0 0 8 8"><path fill="currentColor" d="M5 0h2v2H5zM0 3h2v2H0zM5 6h2v2H5zM2 2h1v1H2zM3 1h2v1H3zM2 5h1v1H2zM3 6h2v1H3z"/></svg>';
  var COPY='<svg class="pi" aria-hidden="true" style="vertical-align:middle;shape-rendering:crispEdges" width="16" height="16" viewBox="0 0 8 8"><path fill="currentColor" d="M2 0h6v6H2zM3 1v4h4V1zM0 2h1v5h5v1H0z"/></svg>';
  /* the words' key, as creations.sql prompt_key: case, spaces and punctuation ignored */
  function key(t){ return String(t||'').toLowerCase().replace(/['’`]/g,'').replace(/[!-\/:-@\[-`{-~]|\p{P}/gu,' ').split(/\s+/).filter(Boolean).join(' '); }
  /* a link to one prompt's page */
  function href(p){ return '/enemy.html?'+(p&&p.id?'id='+(+p.id):'p='+encodeURIComponent(p&&p.text||'')); }

  var EDIT='<svg class="pi" aria-hidden="true" style="vertical-align:middle;shape-rendering:crispEdges" width="16" height="16" viewBox="0 0 8 8"><path fill="currentColor" d="M6 0h1v1H6zM5 1h3v1H5zM4 2h3v1H4zM3 3h3v1H3zM2 4h3v1H2zM1 5h3v1H1zM0 6h2v1H0zM0 7h1v1H0z"/></svg>';
  /* One part of a card's look, drawn alone (the Customize trays in prompts.js and the Shop's tiles in 404.html):
     {B: the picture, Z: its zoom}. sm = the small one for a button. */
  var BLANK=[23,21,29], GHOST=[44,41,54], RIM=[72,68,86];
  function ghost(B,G){ var E=root.CDBOX, x, y, cx0=G.x+G.w/2, hy=G.y+G.h*.3, by=G.y+G.h*.5, ly=Math.round(G.y+G.h*.76);
    for(y=0;y<B.h;y++) for(x=0;x<B.w;x++) if(E.ringAt(x,y,G)===-1){ var i=(y*B.w+x)*4, dx=x+.5-cx0, dy=y+.5-hy, c=BLANK;
      if(dx*dx+dy*dy<G.w*G.w*.018||(y>=by-1&&y<by+G.h*.16&&Math.abs(dx)<G.w*.2-(y<by?1:0))) c=GHOST;
      if((y===ly&&Math.abs(dx)<G.w*.3)||(y===ly+2&&Math.abs(dx)<G.w*.2)) c=GHOST;
      B.d[i]=c[0]; B.d[i+1]=c[1]; B.d[i+2]=c[2]; B.d[i+3]=255; } }
  function part(g,id,color,t,sm){ var E=root.CDBOX, T=E.tones(E.rgb(color||'#ffb23a')), M=E.M, B, G, x, y, k;
    if(g==='frame'){ G={x:M,y:M,w:sm?18:20,h:sm?23:26}; B=new E.Buf(G.w+2*M,G.h+2*M); if(id==='default') T=E.tones(E.rgb('#9a4dff'));
      E.paint(B,G,{frame:id,bg:'plain'},T); ghost(B,G);
      var F=E.FRAMES[id]; if(F&&F.deco){ try{ F.deco(B,G,T); }catch(e){} } return {B:B,Z:sm?3:4}; }
    if(g==='bg'){ B=new E.Buf(sm?24:30,sm?30:38); var bg=E.BGS[id], c;
      for(y=0;y<B.h;y++) for(x=0;x<B.w;x++){ if(bg.pic){ B.put(x,y,bg.pic(x,y,B.w,B.h),1); continue; }
        k=bg.at(x,y); c=k>1?E.mix(E.mix(T.card,T.c,.62),T.hi,Math.min(1,k-1)):k?E.mix(T.card,T.c,k*.62):T.card; B.put(x,y,c,1); }
      return {B:B,Z:sm?3:4}; }
    G={x:M,y:M,w:sm?18:20,h:sm?23:26}; B=new E.Buf(G.w+2*M,G.h+2*M);
    if(!sm){ ghost(B,G); for(y=0;y<B.h;y++) for(x=0;x<B.w;x++){ var L=E.ringAt(x,y,G); if(L>=0&&L<=1) B.put(x,y,L?[10,8,14]:RIM,1); } }
    var tt=t==null?2.3:t; try{ for(k=0;k<3;k++){ E.FX[id].draw(B,G,T,tt+k*1.37); E.FX[id].draw(B,G,T,tt+k*1.37); } }catch(e){} return {B:B,Z:sm?3:4}; }
  root.CDCARDS={esc:esc,N:N,stars:stars,starN:starN,badge:badge,mini:mini,BADGES:BADGES,card:card,paint:paint,plates:plates,balance:balance,lookOf:lookOf,sprite:sprite,ago:ago,key:key,href:href,SHARE:SHARE,COPY:COPY,EDIT:EDIT,part:part};
})(window);
