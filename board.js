/* Chat Dungeon: the Enemies pages' prompt side (Prompts and Originals, 2026-12-13; mockups
   https://claude.ai/artifact/Q6ZLgAHQp65QyBiU6KpNP2, Mott's picks: leaderboard, enemy page with spin-offs, maker page).
   - enemies.html: the leaderboard (#board): Most used / This week / Rising / Newest, and Top makers (?view=makers).
   - enemy.html: once enemies.js has drawn the enemy (event 'cd-enemy'), its prompt: the maker's card with its badges,
     rank, uses, people, dungeons, Copy prompt (into one of your 4 quick prompts), Share, who used it most, spin-offs.
   - maker.html?who=name: one maker's originals.
   Database (creations.sql "Prompts and Originals"): prompt_board, top_makers, prompt_page, maker_page, readable signed
   out; prompts_state + quick_prompt_set need the site sign-in (localStorage cdTokName / cdTok, as the streamer page).
   Before the database has these, the leaderboard stays hidden and the enemy page shows what it always did.
   Needs custom.js (window.CDBOX) and cards.js (window.CDCARDS) first. */
(function(){
  'use strict';
  var K=window.CDCARDS; if(!K) return;
  var DB='https://qxjrcdkiygobzhjvopvl.supabase.co/rest/v1/',
      KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4anJjZGtpeWdvYnpoanZvcHZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUxMDY1NDEsImV4cCI6MjExMDY4MjU0MX0.iWPbqh0sdKA3T2KXZHh9aWFy64pHz9Fl4K5EtjzIOBA';
  var $=function(id){ return document.getElementById(id); }, esc=K.esc, N=K.N;
  function rpc(fn,args){
    return fetch(DB+'rpc/'+fn,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'},body:JSON.stringify(args||{})})
      .then(function(r){ return r.json().then(function(j){ if(!r.ok) throw new Error(j&&j.message||('error '+r.status)); return j; }); });
  }
  function load(k){ try{ return localStorage.getItem(k)||''; }catch(e){ return ''; } }
  function signed(){ var n=load('cdTokName'), t=load('cdTok'); return n&&t?{q_name:n,q_token:t}:null; }
  function maker(w){ return '/maker.html?who='+encodeURIComponent(w||''); }
  function paintSoon(el){ K.paint(el); requestAnimationFrame(function(){ K.paint(el); }); }
  window.addEventListener('resize',function(){ K.paint(document); });

  /* ---------------------------------------------------------------- Copy into a quick slot, and Share */
  function popAt(anchor,html){ var old=document.querySelector('.pq-slots'); if(old) old.remove();
    var pop=document.createElement('div'); pop.className='pq-slots'; pop.setAttribute('role','dialog'); pop.innerHTML=html; document.body.appendChild(pop);
    var r=anchor.getBoundingClientRect(), w=320;
    pop.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';
    pop.style.top=(r.bottom+8+pop.offsetHeight>innerHeight?Math.max(8,r.top-pop.offsetHeight-8):r.bottom+8)+'px';
    function close(){ pop.remove(); document.removeEventListener('pointerdown',out,true); document.removeEventListener('keydown',key,true); removeEventListener('scroll',close,true); }
    function out(e){ if(!pop.contains(e.target)) close(); } function key(e){ if(e.key==='Escape') close(); }
    setTimeout(function(){ document.addEventListener('pointerdown',out,true); document.addEventListener('keydown',key,true); addEventListener('scroll',close,true); },0);
    pop.close=close; return pop; }
  function toast(anchor,msg){ var t=document.createElement('div'); t.className='bd-toast'; t.textContent=msg; document.body.appendChild(t);
    var r=anchor.getBoundingClientRect(); t.style.left=Math.max(8,Math.min(innerWidth-t.offsetWidth-8,r.left+r.width/2-t.offsetWidth/2))+'px'; t.style.top=Math.max(8,r.top-t.offsetHeight-8)+'px';
    setTimeout(function(){ t.remove(); },2200); }
  function copy(anchor,txt){
    var me=signed();
    if(!me){ var p0=popAt(anchor,'<div class="pq-ttl">Save as a quick prompt</div><p class="bd-p">Sign in with Twitch on the home page, then copy it into one of your 4 quick prompts.</p><a class="pq-btn go" href="/">Sign in</a>'); return; }
    var pop=popAt(anchor,'<div class="pq-ttl">Save as a quick prompt</div><p>Loading…</p>');
    rpc('prompts_state',{q_name:me.q_name,q_token:me.q_token,q_code:''}).then(function(j){
      if(!j||!j.on){ pop.innerHTML='<div class="pq-ttl">Save as a quick prompt</div><p class="bd-p">Sign in with Twitch on the home page first.</p><a class="pq-btn go" href="/">Sign in</a>'; return; }
      var q={}; (j.quick||[]).forEach(function(x){ q[x.slot]=x; });
      pop.innerHTML='<div class="pq-ttl">Save as a quick prompt</div>'+[1,2,3,4].map(function(k){ var x=q[k];
        return '<button type="button" class="pq-sl'+(x?'':' e')+'" data-slot="'+k+'"><span class="pq-key'+(x?'':' off')+'">'+k+'</span><span>'+(x?esc(x.text):'Empty')+'</span></button>'; }).join('')+'<p>Replaces what was there.</p>';
      pop.addEventListener('click',function(e){ var b=e.target.closest('[data-slot]'); if(!b) return; var k=+b.getAttribute('data-slot'); pop.close();
        rpc('quick_prompt_set',{q_name:me.q_name,q_token:me.q_token,q_slot:k,q_text:txt,q_code:''})
          .then(function(){ toast(anchor,'Saved as quick prompt '+k); },function(){ toast(anchor,'Couldn’t save it. Try again.'); }); });
    },function(){ pop.innerHTML='<div class="pq-ttl">Save as a quick prompt</div><p class="bd-p">That didn’t load. Try again in a moment.</p>'; });
  }
  function share(anchor,txt,id){ var url='https://chatdungeon.io/enemy.html?'+(id>0?'id='+id:'p='+encodeURIComponent(txt)),
      data={title:'Chat Dungeon',text:'Send this in a Chat Dungeon roulette: '+txt,url:url};
    if(navigator.share){ navigator.share(data).catch(function(){}); return; }
    (navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(function(){ toast(anchor,'Link copied'); },function(){ toast(anchor,url); }); }
  document.addEventListener('click',function(e){ var b=e.target.closest('[data-copy],[data-share]'); if(!b) return; e.preventDefault(); e.stopPropagation();
    if(b.hasAttribute('data-copy')) copy(b,b.getAttribute('data-copy')); else share(b,b.getAttribute('data-share'),+b.getAttribute('data-id')); });
  function copyBtn(t,big){ return '<button type="button" class="pq-btn'+(big?' go':' sm')+'" data-copy="'+esc(t)+'">'+K.COPY+(big?' Copy prompt':' Copy')+'</button>'; }
  function shareBtn(t,id){ return '<button type="button" class="pq-btn" data-share="'+esc(t)+'" data-id="'+(id|0)+'">'+K.SHARE+' Share</button>'; }
  function name(p){ return p.name||p.text; }
  /* The enemy's card look IS the box (Mott 2026-12-14: "it can all just be boxes made by the enemy's promptbox settings"):
     a leaderboard row or a maker's tile is painted whole in its prompt's colour, frame, background and effect, as the
     Originals tiles are. boxed(look): the rest of the element's class and its data-look; seals(look): its badges, small. */
  function boxed(look){ var L=K.lookOf(look), classic=!L.color||(L.frame==='default'&&L.bg==='plain'&&L.effect==='none');
    return ' pcard'+(classic?' classic':'')+'" data-look="'+esc(JSON.stringify({color:L.color,frame:L.frame,bg:L.bg,effect:L.effect}))+'"'; }
  function seal1(look,i){ var b=K.lookOf(look).badges||[]; return b[i]?K.mini(b[i]):''; }
  function seals(look){ var b=K.lookOf(look).badges||[]; return (b[0]?K.mini(b[0]):'')+(b[1]?K.mini(b[1]):''); }

  /* ---------------------------------------------------------------- the leaderboard */
  if($('board')){
    var B={sort:'most',view:/[?&]view=makers\b/.test(location.search)?'makers':'board',shown:0,busy:false}, PAGE=30, box=$('board');
    function row(p){ var r=p.rank|0, cls=r<=3&&B.sort!=='new'?' r'+r:'', n=B.sort==='week'||B.sort==='rising'?p.n:p.uses;
      return '<div class="bd-r'+cls+boxed(p.look)+'><span class="rk"><i class="pk">'+r+'</i></span><a class="pic" href="'+K.href(p)+'">'+K.sprite(p.sprite,60,'')+'</a>'+
        '<a class="nm" href="'+K.href(p)+'"><span class="n1"><b><i class="pk">'+esc(name(p))+'</i></b>'+K.stars(p.danger,2)+seals(p.look)+'</span><span class="q"><i class="pk">“'+esc(p.text)+'”</i></span><span class="by"><i class="pk">by '+esc(p.owner)+'</i><i class="pk mu">· '+N(n)+' uses</i></span></a>'+
        '<span class="ppl"><b><i class="pk">'+N(p.people)+'</i></b> <i class="pk">people</i></span>'+
        '<span class="us"><b><i class="pk">'+N(n)+'</i></b>'+(B.sort==='week'?' <i class="pk">this week</i>':B.sort==='rising'?' <i class="pk">in 2 days</i>':'')+'</span>'+
        copyBtn(p.text)+'</div>'; }
    function mrow(m){ var r=m.rank|0;
      return '<a class="bd-r bd-m'+(r<=3?' r'+r:'')+'" href="'+maker(m.who)+'"><span class="rk">'+r+'</span><span class="av">'+esc(String(m.who||'?').charAt(0).toUpperCase())+'</span>'+
        '<span class="nm"><span>'+esc(m.who)+'</span></span><span class="ppl"><b>'+N(m.originals)+'</b> originals</span><span class="us"><b>'+N(m.uses)+'</b> uses</span></a>'; }
    function more(on){ $('bmore').hidden=!on; }
    function fill(more2){ if(B.busy) return; B.busy=true; if(!more2){ B.shown=0; $('blist').innerHTML=''; } more(false);
      var q=B.view==='makers'?rpc('top_makers',{q_limit:PAGE,q_offset:B.shown}):rpc('prompt_board',{q_sort:B.sort,q_limit:PAGE,q_offset:B.shown});
      q.then(function(r){ r=Array.isArray(r)?r:[];
        if(!more2&&!r.length&&B.view==='board'&&B.sort==='most'){ box.hidden=true; return; }
        box.hidden=false; $('blist').insertAdjacentHTML('beforeend',r.map(B.view==='makers'?mrow:row).join('')); B.shown+=r.length;
        $('bnote').hidden=B.shown>0; $('bnote').textContent=B.sort==='rising'?'Nothing new is climbing yet.':'Nothing here yet.';
        more(r.length===PAGE); paintSoon($('blist'));
      },function(){ if(!more2) box.hidden=true; }).then(function(){ B.busy=false; }); }
    function chips(){ [].forEach.call(box.querySelectorAll('[data-bsort]'),function(x){ x.setAttribute('aria-pressed',B.view==='board'&&x.getAttribute('data-bsort')===B.sort?'true':'false'); });
      $('bmk').setAttribute('aria-pressed',B.view==='makers'?'true':'false'); $('bhead').textContent=B.view==='makers'?'Top makers':'Most used prompts'; }
    box.addEventListener('click',function(e){ var b=e.target.closest('[data-bsort],#bmk'); if(!b) return;
      if(b.id==='bmk'){ B.view=B.view==='makers'?'board':'makers'; history.replaceState(null,'',B.view==='makers'?'?view=makers':location.pathname); }
      else { B.view='board'; B.sort=b.getAttribute('data-bsort'); history.replaceState(null,'',location.pathname); }
      chips(); fill(false); });
    $('bmore').querySelector('button').addEventListener('click',function(){ fill(true); });
    chips(); fill(false);
  }

  /* ---------------------------------------------------------------- one enemy: its prompt */
  function feed(list,f){ return list.map(f).join(''); }
  document.addEventListener('cd-enemy',function(ev){ var e=ev.detail||{}, at=$('eprompt'); if(!at) return;
    rpc('prompt_page',{q_text:'',q_id:+e.id}).then(function(p){ if(!p||!p.key) return;
      var bub=document.querySelector('#enemy .bubble'), b=p.badges||[], h='';
      if(bub) bub.outerHTML='<div class="bd-card">'+K.card(p.look,p.owner,p.text,'lg wrap')+'</div>';
      h+='<p class="bd-by">made by <a href="'+maker(p.owner)+'">'+esc(p.owner)+'</a>'+(p.made_at?' on '+new Date(p.made_at).toLocaleDateString('en-US',{month:'long',day:'numeric'}):'')+'</p>'+
        '<div class="bd-tiles"><div><b>#'+N(p.rank)+'</b><span>most used</span></div><div><b>'+N(p.uses)+'</b><span>uses</span></div><div><b>'+N(p.people)+'</b><span>people</span></div><div><b>'+N(p.dungeons)+'</b><span>dungeons</span></div></div>';
      if(b.length) h+='<div class="bd-medals">'+b.map(function(id){ var x=K.BADGES.filter(function(q){ return q.id===id; })[0]; return '<span title="'+esc(x?x.name+': '+x.desc:id)+'">'+K.badge(id,2)+'</span>'; }).join('')+'</div>';
      h+='<div class="bd-acts">'+copyBtn(p.text,true)+shareBtn(p.text,p.id)+'</div>';
      var most=p.most||[], sp=p.spinoffs||[];
      if(most.length||sp.length) h+='<div class="bd-two"><div><div class="pq-sech">Used it most</div><div class="bd-list">'+(most.length?feed(most,function(m){ return '<div><span class="who">'+esc(m.who)+'</span><i>'+N(m.n)+'</i></div>'; }):'<p class="dim">No uses yet.</p>')+'</div></div>'+
        '<div><div class="pq-sech">Spin-offs</div><div class="bd-list">'+(sp.length?feed(sp,function(s){ return '<div><a href="/enemy.html?p='+encodeURIComponent(s.text)+'">'+esc(s.text)+'</a><i>'+N(s.uses)+'</i></div>'; }):'<p class="dim">None yet.</p>')+'</div></div></div>';
      at.innerHTML=h; at.hidden=false; paintSoon(document.querySelector('#enemy'));
    },function(){});
  });

  /* ---------------------------------------------------------------- one maker */
  if($('maker')){
    var who=new URLSearchParams(location.search).get('who')||'', mb=$('maker');
    function mfail(msg){ $('mcrumb').textContent='Not found'; $('mnote').innerHTML=msg+' <a href="/enemies.html?view=makers">See the top makers</a>.'; }
    if(!who){ mfail('There is no maker here.'); return; }
    rpc('maker_page',{q_who:who}).then(function(m){ if(!m||!m.who){ mfail('This maker hasn’t made an original yet.'); return; }
      document.title=m.who+' · Chat Dungeon maker'; $('mcrumb').textContent=m.who;
      var h='<div class="bd-mh"><span class="av big">'+esc(m.who.charAt(0).toUpperCase())+'</span><div class="bd-mn"><h1>'+esc(m.who)+'</h1>'+
        ((m.badges||[]).length?'<div class="bd-medals">'+m.badges.map(function(id){ var x=K.BADGES.filter(function(q){ return q.id===id; })[0]; return '<span title="'+esc(x?x.name:id)+'">'+K.badge(id,2)+'</span>'; }).join('')+'</div>':'')+'</div>'+
        '<div class="bd-tiles t3"><div><b>#'+N(m.rank)+'</b><span>top makers</span></div><div><b>'+N(m.originals)+'</b><span>originals</span></div><div><b>'+N(m.uses)+'</b><span>uses</span></div></div></div>'+
        '<div class="bd-g4">'+(m.list||[]).map(function(p){ return '<div class="pq-tF bd-t'+boxed(p.look)+'>'+
          '<span class="pq-tp">'+K.stars(p.danger,3)+'</span>'+
          '<a class="pq-tsp" href="'+K.href(p)+'">'+K.sprite(p.sprite,116,'')+'</a>'+
          '<a class="pq-tpl" href="'+K.href(p)+'"><b'+(seal1(p.look,0)?' class="hb"':'')+'>'+(seal1(p.look,0)?'<span class="pq-nb l">'+seal1(p.look,0)+'</span>':'')+'<i class="pk">'+esc(name(p))+'</i>'+(seal1(p.look,1)?'<span class="pq-nb r">'+seal1(p.look,1)+'</span>':'')+'</b><span class="pq-tq"><i class="pk">“'+esc(p.text)+'”</i></span></a><span class="pq-th">'+N(p.uses)+'<small>uses</small></span>'+
          '<span class="bd-tf">'+copyBtn(p.text)+'</span></div>'; }).join('')+'</div>';
      $('mnote').remove(); mb.insertAdjacentHTML('beforeend',h); paintSoon(mb);
    },function(){ $('mcrumb').textContent='…'; $('mnote').innerHTML='This maker could not be loaded. Try again in a moment.'; });
  }
})();
