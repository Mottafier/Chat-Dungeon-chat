/* The card wheel (maker page): a maker's cards ride a wheel seen from outside. One card faces you, its neighbours
   turn away on either side, and the wheel goes round for ever (the last card meets the first).
     - Turn it: swipe, drag with the mouse, the arrows, or the arrow keys.
     - Copy and Share float under the card in front and belong to it: they leave with it and arrive with the next.
     - Tap the card in front: it lifts off the wheel, turns over and grows. Its back has the numbers, the moves and
       the badges, and the creature itself dances beside it (below it on a phone).
   The creature is built from its design's parts (creature3d.js, with three.js): both load the first time a card is
   turned over. Until then, and wherever that can't run, the card's own picture does the dance.
   Needs custom.js (window.CDBOX) and cards.js (window.CDCARDS). board.js mounts it:
     CDWHEEL.mount(host, list, {design: function(id) -> Promise of {abilities, parts}})
   Copy and Share buttons carry data-copy / data-share (board.js answers those clicks anywhere on the page). */
(function(root){
  'use strict';
  var K=root.CDCARDS; if(!K) return;
  var esc=K.esc, N=K.N;
  var ARROW_L='<svg viewBox="0 0 7 11" aria-hidden="true"><path fill="currentColor" d="M5 0h2v2H5zM3 2h2v2H3zM1 4h2v3H1zM3 7h2v2H3zM5 9h2v2H5z"/></svg>',
      ARROW_R='<svg viewBox="0 0 7 11" aria-hidden="true"><path fill="currentColor" d="M0 0h2v2H0zM2 2h2v2H2zM4 4h2v3H4zM2 7h2v2H2zM0 9h2v2H0z"/></svg>';
  function nb(L,i){ var m=(L.badges||[])[i]?K.mini(L.badges[i]):''; return m?'<span class="pq-nb '+(i?'r':'l')+'">'+m+'</span>':''; }
  function name(p){ return p.name||p.text; }
  function tile(p){ var L=K.lookOf(p.look), classic=!L.color||(L.frame==='default'&&L.bg==='plain'&&L.effect==='none');
    return '<div class="pcard pq-tF'+(classic?' classic':'')+'" data-look="'+esc(JSON.stringify({color:L.color,frame:L.frame,bg:L.bg,effect:L.effect}))+'">'+
      '<span class="pq-tp">'+K.stars(p.danger,3)+'</span><span class="pq-tsp">'+K.sprite(p.sprite,116,'')+'</span>'+
      '<span class="pq-tpl"><b'+(nb(L,0)||nb(L,1)?' class="hb"':'')+'>'+nb(L,0)+'<i class="pk">'+esc(name(p))+'</i>'+nb(L,1)+'</b><span class="pq-tq"><i class="pk">“'+esc(p.text)+'”</i></span></span>'+
      '<span class="pq-th">'+N(p.uses)+'<small>uses</small></span></div>'; }

  /* three.js and the creature builder, fetched once, the first time a card is turned over */
  var libs=null;
  function script(src){ return new Promise(function(ok,no){ var s=document.createElement('script'); s.src=src; s.onload=ok; s.onerror=no; document.head.appendChild(s); }); }
  function need3d(){ if(!libs) libs=(root.CDMODEL?Promise.resolve():script('/creature3d.js?v=17')).then(function(){ return root.CDMODEL.ready(); });
    return libs; }
  function moves(a){ var seen={}; return (Array.isArray(a)?a:[]).filter(function(m){
      if(!m||typeof m.name!=='string'||typeof m.description!=='string'||!m.description.trim()) return false;
      var k=m.name.toLowerCase(); if(seen[k]) return false; seen[k]=1; return true; }).slice(0,6); }
  function okParts(a){ return Array.isArray(a)&&a.length>0&&a.length<=400&&a.every(function(p){ return p&&typeof p==='object'; }); }

  /* the creature itself, built from its design's parts and dancing: hop, rock side to side, and a spin every fourth beat */
  function dance(cv,parts,dz){ var T=root.THREE, px=Math.min(2,root.devicePixelRatio||1), S=Math.round(dz*1.25), r;
    try{ r=new T.WebGLRenderer({canvas:cv,alpha:true,antialias:true}); }catch(e){ return null; }
    r.setPixelRatio(px); r.setSize(S,S,false); cv.style.cssText='position:absolute;left:'+(-(S-dz)/2)+'px;top:'+(dz-0.92*S)+'px;width:'+S+'px;height:'+S+'px';
    var sc=new T.Scene(); root.CDMODEL.lights(T,sc); var o=root.CDMODEL.build(T,parts), u=o.userData, V=Math.max(u.h*1.32,Math.hypot(u.w,u.d)*1.12), cam=new T.OrthographicCamera(-V/2,V/2,V/2,-V/2,0.1,50);
    cam.position.set(0,0.42*V+0.9,6); cam.lookAt(0,0.42*V,0);
    var piv=new T.Group(); piv.add(o); sc.add(piv); var t0=performance.now(), on=true, beat=0.46;
    (function f(now){ if(!on) return; var t=(now-t0)/1000, b=t/beat, ph=b%1, n=Math.floor(b), hop=Math.sin(ph*Math.PI), side=(n%2?1:-1);
      piv.position.y=hop*u.h*0.2; piv.rotation.z=side*0.16*(0.4+0.6*hop); piv.scale.set(1+0.07*(1-hop),1-0.09*(1-hop),1+0.07*(1-hop));
      var spin=(n%4===3)?ph*Math.PI*2:0; piv.rotation.y=-0.35*side*(1-hop*0.3)+spin; r.render(sc,cam); requestAnimationFrame(f); })(t0);
    return function(){ on=false; try{ r.dispose(); if(r.forceContextLoss) r.forceContextLoss(); }catch(e){} }; }

  function mount(host,list,opt){
    opt=opt||{}; list=(list||[]).slice(); if(!list.length) return null;
    var NN=list.length, ring=NN>=3&&NN<=40, loop=ring?list.concat(list,list):list;   /* three turns of the same cards, so the wheel never ends */
    host.innerHTML='<div class="wk-stage'+(NN<2?' one':'')+'"><div class="wk-bg"></div><div class="wk-wheel" tabindex="0" aria-label="Cards. Arrow keys turn the wheel, Enter flips the card."><div class="wk-pad"></div>'+
      loop.map(function(p,i){ return '<div class="wk-slot" data-i="'+i+'"><div class="wk-card" style="--fd:'+(-(i*1.37%4.6)).toFixed(2)+'s">'+tile(p)+'</div></div>'; }).join('')+'<div class="wk-pad"></div></div>'+
      '<div class="wk-floor"><div class="wk-plates'+(opt.own?' three':'')+'"><button type="button" class="wk-plate go" data-copy="">'+K.COPY+'<span>Copy</span></button><button type="button" class="wk-plate" data-share="" data-id="0">'+K.SHARE+'<span>Share</span></button>'+
        /* on your own page (opt.own, or own(true) later): the card in front opens on its Customize card, in the site's popup
           (topbar.js answers data-shop). The plate is there only while the row is .three. */
        '<button type="button" class="wk-plate" data-shop="originals" data-card="">'+K.EDIT+'<span>Customize</span></button></div></div>'+
      '<button class="wk-arrow l" type="button" aria-label="Previous card">'+ARROW_L+'</button><button class="wk-arrow r" type="button" aria-label="Next card">'+ARROW_R+'</button></div>'+
      '<div class="wk-under"><div class="wk-count"></div><div class="wk-hint">'+(NN>1?'Drag to turn the wheel · tap the card to flip it':'Tap the card to flip it')+'</div></div>';
    var stage=host.firstChild, wh=stage.querySelector('.wk-wheel'), ub=stage.querySelector('.wk-plates'), bc=ub.firstChild, bs=bc.nextSibling, bz=ub.querySelector('[data-card]'), count=host.querySelector('.wk-count');
    var slots=[].slice.call(wh.querySelectorAll('.wk-slot')), cur=0, shown=-1, lsT=0, lsX=0, spd=0;
    function lay(){ var sw=slots[0].offsetWidth, best=1e9; if(!sw) return;
      slots.forEach(function(s,i){ var c=s.firstChild, d=(s.offsetLeft+sw/2-wh.scrollLeft-wh.clientWidth/2)/sw, a=Math.abs(d);
        if(a<best){ best=a; cur=i; }
        if(a>4.5){ if(c.style.visibility!=='hidden') c.style.visibility='hidden'; return; }
        /* a drum seen from outside: every card faces outward, so the side cards turn away and their far edges recede */
        var P=1100, Rr=sw*3.2, an0=Math.max(-1.5,Math.min(1.5,d*0.5)), z=Rr*(Math.cos(an0)-1), f=P/(P-z), br=1-Math.min(a,1.8)*0.3;
        c.style.visibility=''; c.style.transform='translateX('+(Rr*Math.sin(an0)*f-d*sw)+'px) perspective('+P+'px) translateZ('+z+'px) rotateY('+(an0*180/Math.PI)+'deg)';
        c.style.filter=br<0.999?'brightness('+br.toFixed(3)+')':''; s.style.zIndex=String(100-Math.round(a*10)); });
      if(cur!==shown){ shown=cur; var p=loop[cur]; count.textContent=NN>1?(cur%NN+1)+' of '+NN:''; bc.setAttribute('data-copy',p.text||''); bs.setAttribute('data-share',p.text||''); bs.setAttribute('data-id',String(p.id|0)); if(bz) bz.setAttribute('data-card',p.text||''); }
      /* Copy and Share belong to the card in front: they ride along with it as it leaves and fade with the distance, then arrive
         with the next card. The fade is tied to the wheel's own motion; a fast spin past several cards keeps them hidden until it slows on one */
      var dc=(slots[cur].offsetLeft+sw/2-wh.scrollLeft-wh.clientWidth/2)/sw, now=performance.now(), dt=Math.max(8,now-lsT), sp=dt>120?0:Math.abs(wh.scrollLeft-lsX)/sw/dt*1000; lsT=now; lsX=wh.scrollLeft;
      spd=dt>120?0:sp>spd?sp:spd+(sp-spd)*0.25;
      var u=Math.max(0,Math.min(1,(best-0.03)/0.3)), op=1-u*u*(3-2*u), v=Math.max(0,Math.min(1,(spd-2.2)/1.6)); op*=1-v; if(an&&tgt>=0&&Math.abs(cur-tgt)>1) op=0;
      ub.style.opacity=op.toFixed(3); ub.style.transform='translate('+(dc*sw*0.7).toFixed(1)+'px,'+((1-op)*10).toFixed(1)+'px) scale('+(0.94+0.06*op).toFixed(3)+')'; ub.classList.toggle('away',op<0.6); }
    var stT=0;
    function recentre(){ if(!ring) return; var sw=slots[0].offsetWidth; if(cur<NN){ wh.scrollLeft+=NN*sw; lsX=wh.scrollLeft; lsT=0; lay(); } else if(cur>=2*NN){ wh.scrollLeft-=NN*sw; lsX=wh.scrollLeft; lsT=0; lay(); } }
    wh.addEventListener('scroll',function(){ requestAnimationFrame(lay); clearTimeout(stT); stT=setTimeout(function(){ if(!an&&!dg) recentre(); lay(); },140); },{passive:true});
    root.addEventListener('resize',function(){ if(!fl) lay(); });
    /* one clean glide to a card (our own easing: the browser's smooth scroll fights the snap and stutters); presses made mid-glide just move the target on */
    var an=null, tgt=-1;
    function go(i){ i=Math.max(0,Math.min(loop.length-1,i)); tgt=i; var s=slots[i], to=s.offsetLeft+s.offsetWidth/2-wh.clientWidth/2, from=wh.scrollLeft, t0=performance.now(), dur=Math.min(520,260+Math.abs(to-from)*0.35);
      wh.style.scrollSnapType='none'; var me=an={};
      (function step(now){ if(an!==me) return; var k=Math.min(1,(now-t0)/dur), e=1-Math.pow(1-k,3); wh.scrollLeft=from+(to-from)*e; lay();
        if(k<1) requestAnimationFrame(step); else { an=null; tgt=-1; recentre(); requestAnimationFrame(function(){ if(!an&&!dg) wh.style.scrollSnapType=''; }); } })(t0); }
    function nudge(d){ go((tgt>=0?tgt:cur)+d); }
    stage.querySelector('.wk-arrow.l').onclick=function(){ nudge(-1); }; stage.querySelector('.wk-arrow.r').onclick=function(){ nudge(1); };
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'){ unflip(); return; }
      if(fl||/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test((e.target&&e.target.tagName)||'')||document.querySelector('.pq-slots')) return;
      if(e.key==='ArrowLeft'){ nudge(-1); e.preventDefault(); } else if(e.key==='ArrowRight'){ nudge(1); e.preventDefault(); } else if(e.key==='Enter'&&document.activeElement===wh) flip(cur); });
    /* mouse: grab the wheel and drag it round (touch already swipes it) */
    var dg=null, dragged=false;
    wh.addEventListener('pointerdown',function(e){ if(e.pointerType!=='mouse'||e.button!==0) return; an=null; tgt=-1; dg={x:e.clientX,s:wh.scrollLeft,moved:false}; dragged=false; e.preventDefault(); wh.focus({preventScroll:true}); });
    root.addEventListener('pointermove',function(e){ if(!dg) return; var dx=e.clientX-dg.x; if(!dg.moved&&Math.abs(dx)>5){ dg.moved=true; dragged=true; wh.style.scrollSnapType='none'; document.body.classList.add('wk-grab'); }
      if(dg.moved){ wh.scrollLeft=dg.s-dx*1.15; } });
    function drop(){ if(!dg) return; var m=dg.moved; dg=null; document.body.classList.remove('wk-grab'); if(m){ lay(); go(cur); } }
    root.addEventListener('pointerup',drop); root.addEventListener('pointercancel',drop);
    wh.addEventListener('click',function(e){ if(dragged){ dragged=false; return; } var s=e.target.closest('.wk-slot'); if(!s) return; var i=+s.getAttribute('data-i'); if(i===cur) flip(i); else go(i); });

    /* the flip: the card lifts off the wheel, turns over and grows; its back holds everything about the enemy */
    var fl=null;
    function design(p){ if(!p._d) p._d=(p.id>0&&opt.design?opt.design(+p.id):Promise.reject()).then(function(d){ return d||{}; },function(){ return {}; }); return p._d; }
    function flip(i){ if(fl) return; var p=loop[i], src=slots[i].querySelector('.pcard'), L=K.lookOf(p.look), cw=src.offsetWidth, ch=src.offsetHeight;
      var vw=root.innerWidth, vh=root.innerHeight, wide=vw>=760, W=Math.min(vw-(wide?24:52),430), H, x, y, dz, dx, dy;
      /* the back sits to the right and the creature dances on the left (on a phone: the back above, the creature below) */
      if(wide){ H=Math.min(vh-24,640); x=(vw-W)/2+Math.min(200,(vw-W)/2-20); y=(vh-H)/2; dz=Math.min(320,x-40,vh*0.45); dx=Math.max(x/2,x-dz*0.5-50)-dz/2; dy=vh/2-dz/2+10; }
      else { dz=Math.min(150,vh*0.18); H=Math.min(vh-dz-50,640); x=(vw-W)/2; y=12+Math.max(0,(vh-dz-50-H)/2); dx=vw/2-dz/2; dy=y+H+22; }
      var col=L.color||'#9a6bff', bd=p.badges||[], classic=src.classList.contains('classic'), Zb=Math.max(3,Math.round(W/52));
      var st=[['uses',p.uses],['people',p.people],['dungeons',p.dungeons]]; if(p.kills!=null) st.push(['kills',p.kills]);
      var w=document.createElement('div'); w.className='wk-flip';
      /* the back is the same card turned over: its own frame, background and effect, with each thing on its own dark plate
         (who it is, its numbers, its moves, its badges) */
      w.innerHTML='<div class="wk-fl" style="width:'+W+'px;height:'+H+'px"><div class="wk-ff">'+tile(p)+'</div>'+
        '<div class="wk-fb" style="--cl:'+esc(col)+';--pad:'+(classic?18:Zb*4+6)+'px"><div class="pcard wk-bk'+(classic?' classic':'')+'" data-z="'+Zb+'" data-look="'+esc(src.getAttribute('data-look')||'{}')+'"></div>'+
        '<button class="wk-x" type="button" aria-label="Flip back">×</button><div class="wk-bc">'+
        '<div class="wk-sec wk-id"><span class="wk-or">'+K.stars(p.danger,3)+'</span><b class="wk-nm">'+esc(name(p))+'</b><span class="wk-q">“'+esc(p.text)+'”</span>'+
          '<span class="wk-by">by <i>'+esc(p.owner||'')+'</i>'+(p.made_at?' · '+new Date(p.made_at).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'')+'</span></div>'+
        '<div class="wk-st">'+st.map(function(s){ return '<div><b>'+N(s[1]||0)+'</b><span>'+s[0]+'</span></div>'; }).join('')+'</div>'+
        '<div class="wk-sec" data-mh hidden><h3>Moves</h3><div class="wk-mv" data-mv></div></div>'+
        (bd.length?'<div class="wk-sec"><h3>Badges</h3><div class="wk-bd">'+bd.map(function(id){ var b=K.BADGES.filter(function(q){ return q.id===id; })[0]; return '<span>'+K.badge(id,3)+'<i>'+esc(b?b.name:id)+'</i></span>'; }).join('')+'</div></div>':'')+
        '<div class="wk-btns"><button class="wk-btn" type="button" data-copy="'+esc(p.text)+'">'+K.COPY+'Copy</button><button class="wk-btn alt" type="button" data-share="'+esc(p.text)+'" data-id="'+(p.id|0)+'">'+K.SHARE+'Share</button>'+
        '<a class="wk-btn alt" href="'+K.href(p)+'">Page</a></div></div></div></div>'+
        '<div class="wk-dance" style="left:'+dx+'px;top:'+dy+'px;width:'+dz+'px;height:'+dz+'px;--gl:'+esc(col)+'66"><i></i>'+K.sprite(p.sprite,dz,'')+'</div>';
      document.body.appendChild(w); var box=w.firstChild, ff=box.querySelector('.wk-ff>.pcard'), dn=w.lastChild, me={w:w,box:box,src:src,stop:null};
      ff.style.width=cw+'px'; ff.style.height=ch+'px'; ff.style.transform='scale('+(W/cw)+','+(H/ch)+')'; K.paint(w);
      /* the box turns about its centre, so the start has to be given by centres too (else the card comes home beside its slot and jumps) */
      me.home=function(){ var q=src.getBoundingClientRect(); return 'translate('+(q.left+q.width/2-W/2)+'px,'+(q.top+q.height/2-H/2)+'px) scale('+(q.width/W)+','+(q.height/H)+')'; };
      src.style.animationPlayState='paused'; box.style.transition='none'; box.style.transform=me.home(); src.style.visibility='hidden'; box.offsetWidth; box.style.transition='';
      requestAnimationFrame(function(){ w.classList.add('open'); box.style.transform='translate('+x+'px,'+y+'px) rotateY(180deg)'; });
      document.body.classList.add('wk-flipped'); fl=me;
      design(p).then(function(d){ if(fl!==me) return; var mv=moves(d.abilities);
        if(mv.length){ w.querySelector('[data-mh]').hidden=false; w.querySelector('[data-mv]').innerHTML=mv.slice(0,3).map(function(m){ return '<div><b>'+esc(m.name)+'</b><span>'+esc(m.description)+'</span></div>'; }).join(''); }
        if(!okParts(d.parts)) return;
        need3d().then(function(){ if(fl!==me) return; var cv=document.createElement('canvas'), stop=null; try{ stop=dance(cv,d.parts,dz); }catch(e){ stop=null; }
          if(!stop) return; var im=dn.querySelector('.psp'); if(im) im.remove(); dn.appendChild(cv); me.stop=stop; },function(){}); });
      w.addEventListener('click',function(e){ if(e.target.closest('.wk-x')||!e.target.closest('.wk-fb')) unflip(); }); }
    function unflip(){ if(!fl) return; var f=fl; fl=null; setTimeout(function(){ if(f.stop) f.stop(); },700); f.w.classList.remove('open'); f.box.style.transform=f.home();
      setTimeout(function(){ f.src.style.visibility=''; f.src.style.animationPlayState=''; f.w.remove(); if(!fl) document.body.classList.remove('wk-flipped'); },720); }

    /* start on the first card (of the middle turn), once the cards have their size */
    function start(){ K.paint(host); var i=ring?NN:0, s=slots[i]; wh.style.scrollSnapType='none'; wh.scrollLeft=s.offsetLeft+s.offsetWidth/2-wh.clientWidth/2; lsX=wh.scrollLeft; lsT=0; lay();
      requestAnimationFrame(function(){ wh.style.scrollSnapType=''; K.paint(host); }); }
    start();
    /* the same cards with new looks (their maker just changed one in Customize): repainted where they stand */
    function update(l2){ if(!l2||l2.length!==NN) return false; list=l2.slice(); loop=ring?list.concat(list,list):list;
      slots.forEach(function(s,i){ s.firstChild.innerHTML=tile(loop[i]); }); K.paint(host); shown=-1; lay(); return true; }
    return {flip:flip,unflip:unflip,go:go,nudge:nudge,cur:function(){ return cur; },update:update,own:function(on){ ub.classList.toggle('three',!!on); }};
  }
  root.CDWHEEL={mount:mount};
})(window);
