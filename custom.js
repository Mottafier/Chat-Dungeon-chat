/* Chat Dungeon: the Customize side tab. A viewer picks how their chatbox looks in the dungeon (the card their line
   rides on: pinned on a door, building at the top of the screen, building an enemy with the orb).
   Loaded by the streamer page (404.html), which hands over its helpers as window.CDX.
   Nothing shows until the database answers chatbox_state with on:true, or the page is opened with ?custom=demo
   (pretend, nothing saved; add &own=all to own everything).
   Database: chatbox_state(q_name,q_token) -> {on, color:'#rrggbb', frame, effect, bg, owned:['frame:gold',...], all:bool}
             chatbox_set(q_name,q_token,q_color,q_frame,q_effect,q_bg) -> the same shape. Errors: 'locked', 'bad color', 'no account'.
   Every look is drawn in code, one coarse pixel at a time, by the ENGINE below. The engine touches no page: the game's
   sprites are made from the same functions, so the site and the dungeon cannot drift apart. */
(function(root){
  'use strict';

  /* ================================================================ ENGINE (no page needed) */
  var M=8;                                   /* coarse pixels of air around the card: glow, crown, sparks */
  function hash(a,b){ var v=Math.sin(a*127.1+b*311.7)*43758.5453; return v-Math.floor(v); }
  function rgb(hex){ var n=parseInt(String(hex).replace('#',''),16); return [(n>>16)&255,(n>>8)&255,n&255]; }
  function hex(c){ return '#'+((1<<24)|(Math.round(c[0])<<16)|(Math.round(c[1])<<8)|Math.round(c[2])).toString(16).slice(1); }
  function mix(a,b,k){ return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k]; }
  var WHITE=[255,255,255], BLACK=[0,0,0], INK=[11,7,6];
  /* everything a look needs from the one colour the viewer picked */
  function tones(c){ return {c:c, hi:mix(c,WHITE,.5), lo:mix(c,BLACK,.55), card:mix([12,10,10],c,.07), name:mix(c,WHITE,(c[0]*.3+c[1]*.59+c[2]*.11)<110?.5:.28)}; }

  /* A pixel buffer with alpha-over drawing. */
  function Buf(w,h){ this.w=w; this.h=h; this.d=new Uint8ClampedArray(w*h*4); }
  Buf.prototype.clear=function(){ this.d.fill(0); };
  Buf.prototype.put=function(x,y,c,a){ x=Math.round(x); y=Math.round(y); if(x<0||y<0||x>=this.w||y>=this.h) return; a=a==null?1:a; if(a<=0) return;
    var i=(y*this.w+x)*4, d=this.d, da=d[i+3]/255, oa=a+da*(1-a); if(oa<=0) return;
    d[i]=(c[0]*a+d[i]*da*(1-a))/oa; d[i+1]=(c[1]*a+d[i+1]*da*(1-a))/oa; d[i+2]=(c[2]*a+d[i+2]*da*(1-a))/oa; d[i+3]=oa*255; };
  Buf.prototype.line=function(x0,y0,x1,y1,c,a){ x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);
    var dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1,e=dx+dy;
    for(;;){ this.put(x0,y0,c,a); if(x0===x1&&y0===y1) break; var e2=2*e; if(e2>=dy){e+=dy;x0+=sx;} if(e2<=dx){e+=dx;y0+=sy;} } };
  /* a little picture from rows of letters; pal maps letter -> colour */
  Buf.prototype.stamp=function(rows,pal,x,y,fx,fy,a){ var h=rows.length, w=0, r, q; for(r=0;r<h;r++) w=Math.max(w,rows[r].length);
    for(r=0;r<h;r++) for(q=0;q<rows[r].length;q++){ var ch=rows[r][q]; if(ch==='.'||!pal[ch]) continue; this.put(x+(fx?w-1-q:q),y+(fy?h-1-r:r),pal[ch],a); } };

  /* The card is a rounded box G={x,y,w,h}. Every pixel gets a ring number: -1 inside, 0 the card's own edge,
     1 and 2 the rim outside it, 3 and 4 the glow. */
  function sd(px,py,hw,hh,r){ var qx=Math.abs(px)-hw+r, qy=Math.abs(py)-hh+r; return Math.min(Math.max(qx,qy),0)+Math.hypot(Math.max(qx,0),Math.max(qy,0))-r; }
  function ringAt(x,y,G){ var d=sd(x+.5-(G.x+G.w/2),y+.5-(G.y+G.h/2),G.w/2,G.h/2,3); return d<=-1?-1:Math.ceil(d)+0; }
  /* light falls from the top left: is this rim pixel on a lit side? */
  function lit(x,y,G){ return y<G.y+1||x<G.x+1; }
  /* a point s coarse pixels along the rim (clockwise from the top left), with its outward direction */
  function rim(s,G){ var P=2*(G.w+G.h); s=((s%P)+P)%P;
    if(s<G.w) return {x:G.x+s,y:G.y-1,nx:0,ny:-1,tx:1,ty:0}; s-=G.w;
    if(s<G.h) return {x:G.x+G.w,y:G.y+s,nx:1,ny:0,tx:0,ty:1}; s-=G.h;
    if(s<G.w) return {x:G.x+G.w-1-s,y:G.y+G.h,nx:0,ny:1,tx:-1,ty:0}; s-=G.w;
    return {x:G.x-1,y:G.y+G.h-1-s,nx:-1,ny:0,tx:0,ty:-1}; }

  function C(h){ return rgb(h); }
  var K=C('#0b0706');

  /* ---------------------------------------------------------------- frames
     ring(L,x,y,G,T) gives the colour of rim pixel L (0,1,2), or null to leave it to the glow. deco() stamps the ornaments. */
  var FRAMES={
    /* "Default": the game's own chat card (deep purple, lilac rim and glow: the game's ChatTheme.Default), the one every
       chatter has until they pick something. With nothing else on it the page and the game draw the old card itself; with
       a background or an effect it is this pixel frame: the purple card and its lilac rim stay, the pattern and the effect
       come in your colour. card/glow override the colour's own card and glow. */
    'default':{name:'Default',free:true,card:[33,15,64],glow:[191,140,255],
      ring:function(L){ return L===0?[191,140,255]:L===1?[146,104,208]:[96,62,150]; }},
    plain:{name:'Glow',free:true,
      ring:function(L,x,y,G,T){ return L===0?T.lo:T.c; }},
    iron:{name:'Iron',
      ring:function(L,x,y,G){ return L===2?C('#14161a'):L===1?(lit(x,y,G)?C('#b4bbc4'):C('#4f555e')):C('#7d848e'); },
      deco:function(B,G){ var pal={k:C('#14161a'),m:C('#6c737d'),l:C('#e6ebf0'),d:C('#3a3f47')}, plate=['.kkkk.','kmmmmk','kmlmmk','kmmdmk','kmmmmk','.kkkk.'], x, n=Math.max(1,Math.round(G.w/14)), i;
        B.stamp(plate,pal,G.x-3,G.y-3); B.stamp(plate,pal,G.x+G.w-3,G.y-3); B.stamp(plate,pal,G.x-3,G.y+G.h-3); B.stamp(plate,pal,G.x+G.w-3,G.y+G.h-3);
        for(i=1;i<n;i++){ x=Math.round(G.x+G.w*i/n); B.put(x,G.y-1,pal.l); B.put(x+1,G.y,pal.d); B.put(x,G.y+G.h,pal.l); B.put(x+1,G.y+G.h+1,pal.k); } }},
    gold:{name:'Gold',
      ring:function(L,x,y,G){ return L===2?C('#5a3608'):L===1?(lit(x,y,G)?C('#fff0a8'):C('#c98a14')):C('#f0b429'); },
      deco:function(B,G,T){ var pal={k:C('#3d2405'),y:C('#ffd75e'),Y:C('#c98a14'),o:C('#fff0a8'),U:T.hi,u:T.c,D:T.lo},
          gem=['..kkk..','.kyyyk.','kyoUuyk','kyUuDyk','kyuDDYk','.kyYYk.','..kkk..'], tip=['.kyk.','kyoYk','.kYk.'], cx=Math.round(G.x+G.w/2)-2;
        B.stamp(gem,pal,G.x-4,G.y-4); B.stamp(gem,pal,G.x+G.w-3,G.y-4,true); B.stamp(gem,pal,G.x-4,G.y+G.h-3,false,true); B.stamp(gem,pal,G.x+G.w-3,G.y+G.h-3,true,true);
        if(G.w>=40){ B.stamp(tip,pal,cx,G.y-2); B.stamp(tip,pal,cx,G.y+G.h-1); } }},
    bone:{name:'Bone',
      ring:function(L,x,y,G){ return L===2?C('#231a12'):L===1?(lit(x,y,G)?C('#fbf5e3'):C('#b3a684')):C('#e2d8bd'); },
      deco:function(B,G,T){ var pal={k:C('#231a12'),w:C('#fbf5e3'),s:C('#cfc3a4'),u:T.c,U:T.hi},
          knob=['.kkk.','kwwwk','kwwsk','kwssk','.kkk.'], skull=['..kkkkk..','.kwwwwwk.','kwwwwwwsk','kwuUwuUsk','kwwwkwwsk','.kwwwwsk.','.kwkwksk.','..kkkkk..'], i, n=Math.max(2,Math.round(G.w/16)), x;
        for(i=1;i<n;i++){ x=Math.round(G.x+G.w*i/n); if(Math.abs(x-(G.x+G.w/2))<8) continue;      /* joints: a dark gap with a bump either side */
          B.put(x,G.y-1,pal.k); B.put(x,G.y,pal.k); B.put(x-1,G.y-2,pal.w); B.put(x+1,G.y-2,pal.w); B.put(x-1,G.y-3,pal.k); B.put(x+1,G.y-3,pal.k);
          B.put(x,G.y+G.h,pal.k); B.put(x,G.y+G.h-1,pal.k); B.put(x-1,G.y+G.h+1,pal.s); B.put(x+1,G.y+G.h+1,pal.s); B.put(x-1,G.y+G.h+2,pal.k); B.put(x+1,G.y+G.h+2,pal.k); }
        B.stamp(knob,pal,G.x-3,G.y-3); B.stamp(knob,pal,G.x+G.w-2,G.y-3,true); B.stamp(knob,pal,G.x-3,G.y+G.h-2,false,true); B.stamp(knob,pal,G.x+G.w-2,G.y+G.h-2,true,true);
        B.stamp(skull,pal,Math.round(G.x+G.w/2)-4,G.y-6); }},
    vines:{name:'Vines',
      ring:function(L,x,y,G){ return L===2?C('#12300f'):L===1?(((x+y)&3)<2?C('#58b54a'):C('#2f7d32')):C('#1c4a1e'); },
      deco:function(B,G,T){ var P=2*(G.w+G.h), n=Math.round(P/7), i, p, L=C('#86dc5c'), l=C('#3f9a3a'), o, pal={u:T.c,U:T.hi,y:C('#ffe14d'),k:C('#12300f')},
          flower=['.kUk.','kUuUk','UuyuU','kUuUk','.kUk.'];
        for(i=0;i<n;i++){ p=rim((i+.5)*P/n,G); o=(i&1)?1:-1;                                      /* leaves, turn about: out, in */
          var bx=p.x+p.nx*(o>0?2:-2), by=p.y+p.ny*(o>0?2:-2); B.put(bx,by,L); B.put(bx+p.tx,by+p.ty,l); B.put(bx+p.nx*o+p.tx,by+p.ny*o+p.ty,L); }
        B.stamp(flower,pal,G.x-3,G.y-3); B.stamp(flower,pal,G.x+G.w-3,G.y+G.h-3); if(G.w>=40) B.stamp(flower,pal,Math.round(G.x+G.w*.72),G.y-4); }},
    royal:{name:'Royal',
      ring:function(L,x,y,G){ return L===2?(lit(x,y,G)?C('#ffe58a'):C('#c98a14')):L===1?(lit(x,y,G)?C('#8f55e6'):C('#4a2386')):C('#a8700f'); },
      deco:function(B,G,T){ var pal={k:C('#2a1505'),y:C('#ffd75e'),Y:C('#c98a14'),o:C('#fff0a8'),u:T.c,U:T.hi,D:T.lo},
          crown=['.k...k...k.','kok.kok.kok','kyykyoykyyk','kyyyyyyyyyk','kyuyyUyyuyk','kYYYYYYYYYk','.kkkkkkkkk.'], gem=['.kkk.','kUuuk','kuuDk','kuDDk','.kkk.'];
        B.stamp(gem,pal,G.x-3,G.y-3); B.stamp(gem,pal,G.x+G.w-2,G.y-3,true); B.stamp(gem,pal,G.x-3,G.y+G.h-2,false,true); B.stamp(gem,pal,G.x+G.w-2,G.y+G.h-2,true,true);
        B.stamp(crown,pal,Math.round(G.x+G.w/2)-5,G.y-7); }}
  };

  /* ---------------------------------------------------------------- backgrounds: how much of the colour shows at (x,y) inside the card, 0..1 */
  var BGS={
    plain:{name:'Plain',free:true,at:function(){ return 0; }},
    bricks:{name:'Bricks',at:function(x,y){ var row=Math.floor(y/4), xo=x+(row&1?4:0); return (y%4===0||xo%8===0)?.04:.2+hash(row,Math.floor(xo/8))*.14; }},
    stripes:{name:'Stripes',at:function(x,y){ return ((x+y)%8)<4?.3:.08; }},
    checker:{name:'Checks',at:function(x,y){ return ((Math.floor(x/4)+Math.floor(y/4))&1)?.28:.08; }},
    stars:{name:'Stars',at:function(x,y){ var cx=Math.floor(x/7), cy=Math.floor(y/6), sx=cx*7+1+Math.floor(hash(cx,cy)*5), sy=cy*6+1+Math.floor(hash(cy+9,cx)*4), big=hash(cx+3,cy+5)>.5, dx=Math.abs(x-sx), dy=Math.abs(y-sy);
      return dx+dy===0?.95:(big&&dx+dy===1)?.45:.05; }},
    scales:{name:'Scales',at:function(x,y){ var row=Math.floor(y/4), xo=x+(row&1?4:0), lx=(xo%8)-3.5, ly=(y%4)+.5, d=Math.hypot(lx,ly); return Math.abs(d-4.1)<.62?.05:.14+(1-ly/4)*.22; }}
  };

  /* ---------------------------------------------------------------- the card itself */
  function paint(B,G,st,T){ var F=FRAMES[st.frame]||FRAMES.plain, bg=BGS[st.bg]||BGS.plain, x, y, L, c, k;
    for(y=0;y<B.h;y++) for(x=0;x<B.w;x++){ L=ringAt(x,y,G); if(L>4) continue;
      if(L===-1){ k=bg.at(x-G.x,y-G.y); B.put(x,y,k?mix(F.card||T.card,T.c,k*.62):F.card||T.card,.95); }
      else if(L>=3) B.put(x,y,F.glow||T.c,L===3?.5:.2);
      else { c=F.ring(L,x,y,G,T); if(c) B.put(x,y,c); } }
    if(F.deco) F.deco(B,G,T); }

  /* ---------------------------------------------------------------- effects: fx(B,G,T,t), t in seconds. No memory: every spark is worked out from the clock. */
  var HEART=['.r.r.','rPrrr','rrrrr','.rrr.','..r..'];
  var FX={
    none:{name:'None',free:true,draw:function(){}},
    sparkles:{name:'Sparkles',draw:function(B,G,T,t){ var P=2*(G.w+G.h), n=Math.round(P/36)+3, i;
      for(i=0;i<n;i++){ var per=1.1+hash(i,1)*1.3, ph=t/per+hash(i,2), cy=Math.floor(ph), f=(ph-cy)/.62; if(f>=1) continue;
        var p=rim(hash(i,cy*7.3+3)*P,G), off=(hash(i,cy+11)-.45)*7, x=Math.round(p.x+p.nx*off), y=Math.round(p.y+p.ny*off), s=1-Math.abs(2*f-1);
        if(s>.25){ B.put(x-1,y,T.hi,.9); B.put(x+1,y,T.hi,.9); B.put(x,y-1,T.hi,.9); B.put(x,y+1,T.hi,.9); }
        if(s>.7){ B.put(x-2,y,T.hi,.6); B.put(x+2,y,T.hi,.6); B.put(x,y-2,T.hi,.6); B.put(x,y+2,T.hi,.6); }
        B.put(x,y,WHITE,Math.min(1,.4+s)); } }},
    embers:{name:'Embers',draw:function(B,G,T,t){ var n=Math.round(G.w/7)+3, i, hot=C('#fff1a8'), mid=C('#ffb23a'), cold=C('#e2531b');
      for(i=0;i<n;i++){ var per=1.2+hash(i,4)*1.4, ph=t/per+hash(i,5), cy=Math.floor(ph), f=ph-cy, low=i%3===0,
          x=G.x+hash(i,cy*3.1+6)*G.w+Math.sin(f*6+i)*1.4+(hash(i,cy+2)-.5)*5*f, y=low?G.y+G.h+2-f*7:G.y+1-f*(M+2);
        B.put(x,y,f<.3?hot:f<.62?mid:cold,1-f*f); if(f<.25) B.put(x,y+1,mid,.5); } }},
    hearts:{name:'Hearts',draw:function(B,G,T,t){ var n=Math.round(G.w/26)+2, i, pal={r:C('#ff5f9e'),P:C('#ffd0e2')};
      for(i=0;i<n;i++){ var per=2+hash(i,7)*1.2, ph=t/per+hash(i,8), cy=Math.floor(ph), f=ph-cy,
          x=G.x-2+hash(i,cy*5.7+9)*(G.w-1)+Math.sin(f*5+i*2)*1.6, y=G.y+2-f*(M+3);
        B.stamp(HEART,pal,Math.round(x),Math.round(y),false,false,f<.15?f/.15:f>.7?(1-f)/.3:1); } }},
    snow:{name:'Snow',draw:function(B,G,T,t){ var n=Math.round(B.w/5), i;
      for(i=0;i<n;i++){ var per=2.4+hash(i,10)*2.2, ph=t/per+hash(i,11), cy=Math.floor(ph), f=ph-cy,
          x=hash(i,cy*2.3+12)*B.w+Math.sin(t*1.3+i)*1.5, y=-1+f*(B.h+1), a=.55+hash(i,13)*.4;
        B.put(x,y,WHITE,a); if(hash(i,14)>.7) B.put(x+1,y,WHITE,a*.6); } }},
    zap:{name:'Zap',draw:function(B,G,T,t){ var P=2*(G.w+G.h), big=P>200, n=big?2:1, i, k, p, q;
      /* two sparks race round the rim, each dragging a crackling tail */
      var tick=Math.floor(t*20), tail=big?16:8;
      for(i=0;i<2;i++){ var head=t*(big?95:45)+i*P/2; for(k=tail;k>=0;k--){ p=rim(head-k,G); var jit=k<2?0:Math.round((hash(k+i*9,tick)-.5)*3.2), fade=1-k/(tail+1);
          B.put(p.x+p.nx*jit,p.y+p.ny*jit,k<3?WHITE:T.hi,k<3?1:fade*.9); if(k<3) B.put(p.x+p.nx,p.y+p.ny,T.hi,.9); } }
      /* static: specks jumping about the rim */
      for(i=0;i<(big?5:2);i++){ if(hash(i+40,tick)>.55) continue; p=rim(hash(i+50,tick*1.3)*P,G); var so=1+hash(i+60,tick)*4; B.put(p.x+p.nx*so,p.y+p.ny*so,hash(i,tick)>.5?WHITE:T.hi,.9); }
      /* strikes: a fat bolt leaps off the rim and the whole frame flashes; redrawn four times as it dies */
      for(i=0;i<n;i++){ var per=1.1+hash(i,15)*.7, ph=t/per+hash(i,16), cy=Math.floor(ph), f=(ph-cy)/.3; if(f>=1) continue;
        var fr=Math.floor(f*4), seed=cy*4.7+fr*13.1+i*3, s=hash(i,cy*4.1+17)*P, dir=hash(i,cy+18)>.5?1:-1, steps=(big?10:5)+Math.floor(hash(i,cy+19)*(big?7:2)),
            a=fr===0?1:fr===1?.95:fr===2?.7:.4, core=fr<3?WHITE:T.hi, pts=[];
        if(fr<2){ for(k=0;k<P;k++){ p=rim(k,G); B.put(p.x,p.y,WHITE,fr?.3:.6); B.put(p.x+p.nx,p.y+p.ny,T.hi,fr?.25:.5); } }
        for(k=0;k<=steps;k++){ p=rim(s+dir*k*3,G); var mid=Math.sin(Math.PI*k/steps), o=k===0||k===steps?0:Math.max(-1,Math.min(M-2,1+mid*(hash(k,seed)*9-2.5))); pts.push({x:p.x+p.nx*o,y:p.y+p.ny*o,nx:p.nx,ny:p.ny,tx:p.tx*dir,ty:p.ty*dir}); }
        for(k=1;k<pts.length;k++){ p=pts[k-1]; q=pts[k]; B.line(p.x+p.nx,p.y+p.ny,q.x+q.nx,q.y+q.ny,T.c,a*.7); B.line(p.x-p.nx,p.y-p.ny,q.x-q.nx,q.y-q.ny,T.c,a*.7); B.line(p.x+p.tx,p.y+p.ty,q.x+q.tx,q.y+q.ty,T.hi,a*.8); }
        for(k=1;k<pts.length;k++){ p=pts[k-1]; q=pts[k]; B.line(p.x,p.y,q.x,q.y,core,a); }
        for(k=2;k<pts.length-1;k+=2){ if(hash(k+7,seed)>.55) continue; p=pts[k]; var len=3+Math.floor(hash(k,seed+1)*(big?4:2)), bx=p.x, by=p.y, m;      /* a fork, out and along */
          for(m=0;m<len;m++){ var along=hash(m,seed+k)>.45?1:0, nx2=bx+p.nx+p.tx*along, ny2=by+p.ny+p.ty*along; B.line(bx,by,nx2,ny2,m<2?core:T.hi,a*.9); bx=nx2; by=ny2; } }
        if(fr<3){ for(k=0;k<2;k++){ p=pts[k?pts.length-1:0]; B.put(p.x-1,p.y,WHITE,a); B.put(p.x+1,p.y,WHITE,a); B.put(p.x,p.y-1,WHITE,a); B.put(p.x,p.y+1,WHITE,a); B.put(p.x-2,p.y,T.hi,a*.7); B.put(p.x+2,p.y,T.hi,a*.7); B.put(p.x,p.y-2,T.hi,a*.7); B.put(p.x,p.y+2,T.hi,a*.7); B.put(p.x,p.y,WHITE,1); } } } }}
  };

  var BASICS=['#e8324a','#ff7a1a','#ffb23a','#ffe14d','#9be22a','#2fbf4f','#19c7b0','#3db8ff','#4f74ff','#9a4dff','#ff5fc4','#f0ead8'];
  var ENGINE={M:M,Buf:Buf,paint:paint,FRAMES:FRAMES,BGS:BGS,FX:FX,BASICS:BASICS,tones:tones,rgb:rgb,hex:hex,mix:mix,hash:hash};
  if(typeof module!=='undefined'&&module.exports){ module.exports=ENGINE; }
  root.CDBOX=ENGINE;                         /* the challenges draw their chatbox rewards with the same engine */
  if(typeof document==='undefined') return;

  /* ================================================================ THE TAB */
  var SRC=document.currentScript&&document.currentScript.src||'/custom.js';
  if(!root.CDX){ document.addEventListener('cdx',function go(){ document.removeEventListener('cdx',go); var sc=document.createElement('script'); sc.src=SRC; document.head.appendChild(sc); }); return; }
  if(root.CDCUSTOM) return;
  (function(){ var m=SRC.match(/[?&]v=([\w.-]+)/), l=document.createElement('link'); l.rel='stylesheet'; l.href=SRC.replace(/custom\.js.*$/,'')+'custom.css?v='+(m?m[1]:'1'); document.head.appendChild(l); })();

  var X=root.CDX, Q=location.search, DEMO=/[?&]custom=demo\b/.test(Q), OWNALL=/[?&]own=all\b/.test(Q);
  var still=root.matchMedia('(prefers-reduced-motion:reduce)').matches, PXS=2;        /* one coarse pixel = 2 screen pixels */
  var view=document.querySelector('.sview[data-view="custom"]'), tab=document.querySelector('.stabs [data-side="custom"]');
  if(!view||!tab) return;
  /* a red dot on the tab until it's first opened (Mott 2026-12-01: it draws new players to it, so they find they can
     change their look). Remembered in this browser; a browser that keeps nothing shows no dot. */
  var SEEN='cdCustSeen';
  function seen(){ try{ return !!localStorage.getItem(SEEN); }catch(e){ return true; } }
  function dotSync(){ var d=tab.querySelector('.cz-new');
    if(!tab.hidden&&view.hidden&&!seen()){ if(!d){ d=document.createElement('i'); d.className='dot tnew cz-new'; d.setAttribute('aria-hidden','true'); tab.appendChild(d); } }
    else if(d) d.remove(); }
  new MutationObserver(function(){ if(!view.hidden){ try{ localStorage.setItem(SEEN,'1'); }catch(e){} } dotSync(); }).observe(view,{attributes:true,attributeFilter:['hidden']});
  var LINES=['a goose with a gun','a wizard made of soup','ten thousand bees','a very polite dragon','the moon, but angry'];
  /* Every pick changes only its own thing (Mott 2026-12-03: picking the Default frame used to wipe your background and
     effect). Default with nothing else on it is the old card itself (CSS, .cz-classic); with a background or an effect
     it is the ENGINE's 'default' pixel frame: purple card and lilac light, pattern and effect in your colour. The one
     pick that still moves a frame: a colour on the bare old card, which has no colour to show, puts you on Glow. */
  var CLASSIC={card:[33,15,64],rim:[191,140,255],glow:[191,140,255],name:'#d9b8ff'};
  var TFRAMES=FRAMES;
  var GROUPS=[['frame','Frame',TFRAMES],['bg','Background',BGS],['effect','Effect',FX]];
  var S={on:false,color:'#ffb23a',frame:'default',bg:'plain',effect:'none',owned:{},all:false,tryOn:{},line:0,shown:null,built:false};
  function me(){ return X.me||''; }
  function startColor(name){ var n=0, i; name=String(name||'you').toLowerCase(); for(i=0;i<name.length;i++) n=(n*31+name.charCodeAt(i))>>>0; return BASICS[n%BASICS.length]; }
  function owns(g,id){ var set=g==='frame'?TFRAMES:g==='bg'?BGS:FX; return !!(S.all||(set[id]&&set[id].free)||S.owned[g+':'+id]); }
  function look(){ var L={frame:S.tryOn.frame||S.frame,bg:S.tryOn.bg||S.bg,effect:S.tryOn.effect||S.effect};
    L.classic=L.frame==='default'&&L.bg==='plain'&&L.effect==='none'; L.box=L.frame; return L; }

  var demo={color:'',frame:'default',bg:'plain',effect:'none'};
  var api={
    state:function(){ if(DEMO){ if(!demo.color) demo.color=startColor(me()); return Promise.resolve({on:true,color:demo.color,frame:demo.frame,bg:demo.bg,effect:demo.effect,owned:[],all:OWNALL}); }
      return X.rpc('chatbox_state',X.withTok({q_name:me()})); },
    set:function(){ if(DEMO){ demo={color:S.color,frame:S.frame,bg:S.bg,effect:S.effect}; return Promise.resolve(null); }
      return X.rpc('chatbox_set',X.withTok({q_name:me(),q_color:S.color,q_frame:S.frame,q_effect:S.effect,q_bg:S.bg})); }
  };

  /* ---------- canvases ---------- */
  function Layer(cv){ this.cv=cv; this.ctx=cv.getContext('2d'); this.B=null; this.img=null; }
  Layer.prototype.size=function(w,h,z){ if(this.B&&this.B.w===w&&this.B.h===h) return; z=z||PXS; this.cv.width=w; this.cv.height=h; this.cv.style.width=w*z+'px'; this.cv.style.height=h*z+'px'; this.B=new Buf(w,h); this.img=this.ctx.createImageData(w,h); };
  Layer.prototype.show=function(){ this.img.data.set(this.B.d); this.ctx.putImageData(this.img,0,0); };

  var el={}, sample={G:null,back:null,fx:null,dirty:true}, minis=[], wall={cv:null,ctx:null,img:null,w:0,h:0,base:null,next:0};

  function build(){ if(S.built) return; S.built=true;
    var h='<div class="cz-stage"><canvas class="cz-wall" aria-hidden="true"></canvas>'+
      '<button type="button" class="cz-box" aria-label="Your chatbox"><canvas class="cz-back" aria-hidden="true"></canvas><span class="cz-txt"><b></b><span></span></span><canvas class="cz-fx" aria-hidden="true"></canvas></button>'+
      '</div>';
    h+='<h3>Color</h3><div class="cz-sw" role="radiogroup" aria-label="Color">';
    BASICS.forEach(function(c){ h+='<button type="button" role="radio" class="cz-c" data-c="'+c+'" style="--c:'+c+'" aria-label="'+c+'"></button>'; });
    h+='</div>';
    GROUPS.forEach(function(g){ h+='<h3>'+g[1]+'</h3><div class="cz-grid" data-g="'+g[0]+'">';
      Object.keys(g[2]).forEach(function(id){ h+='<button type="button" class="cz-t" data-id="'+id+'"><canvas aria-hidden="true"></canvas><span class="cz-n">'+X.esc(g[2][id].name)+'</span><span class="cz-k">'+X.pix('lock',24)+'</span></button>'; });
      h+='</div>'; });
    view.innerHTML=h;
    el.stage=view.querySelector('.cz-stage'); el.box=view.querySelector('.cz-box'); el.name=el.box.querySelector('b'); el.said=el.box.querySelector('.cz-txt span'); 
    sample.back=new Layer(view.querySelector('.cz-back')); sample.fx=new Layer(view.querySelector('.cz-fx'));
    wall.cv=view.querySelector('.cz-wall'); wall.ctx=wall.cv.getContext('2d');
    /* the tiles are drawn three times life size, and each kind shows only what it changes: a frame on a stub of a box,
       a background as a whole swatch of the pattern, an effect at full strength on the ghost of a box */
    [].forEach.call(view.querySelectorAll('.cz-t'),function(b){ var g=b.parentNode.getAttribute('data-g'), L=new Layer(b.querySelector('canvas'));
      L.size(34,g==='bg'?16:20,3); b.classList.add('cz-'+g);
      minis.push({g:g,id:b.getAttribute('data-id'),btn:b,L:L,G:g==='frame'?{x:6,y:9,w:22,h:7}:{x:7,y:8,w:20,h:6},back:new Buf(L.B.w,L.B.h),dirty:true}); });
    view.addEventListener('click',click);
    root.addEventListener('resize',function(){ fit(); });
    new MutationObserver(function(){ if(!view.hidden){ words(); run(); } else leave(); }).observe(view,{attributes:true,attributeFilter:['hidden']});
  }

  /* ---------- picking ---------- */
  function click(e){ var c=e.target.closest('.cz-c'), t=e.target.closest('.cz-t');
    if(c){ setColor(c.getAttribute('data-c')); return; }
    if(t){ var g=t.parentNode.getAttribute('data-g'), id=t.getAttribute('data-id');
      if(owns(g,id)){ delete S.tryOn[g]; if(S[g]!==id){ S[g]=id; save(); } }
      else { S.tryOn[g]=id; X.once(t.querySelector('.cz-k'),'cz-shake',400); }
      marks(); pop(); return; }
    if(e.target.closest('.cz-box')){ S.line=(S.line+1)%LINES.length; words(); pop(); } }
  function setColor(hx){ var L=look(); if(S.color===hx&&!L.classic) return; S.color=hx; if(L.classic&&!S.tryOn.frame) S.frame='plain'; minis.forEach(function(m){ m.dirty=true; }); marks(); pop(); save(); }
  function pop(){ sample.dirty=true; if(!still) X.once(el.box,'cz-pop',320); }
  var saveT=0;
  function save(){ clearTimeout(saveT); saveT=setTimeout(function(){ if(!DEMO&&typeof X.needAccount==='function'&&!X.account){ X.needAccount(save); return; }
    api.set().then(function(r){ if(r&&r.on!==undefined&&!saveT) stateIn(r,true); }).catch(unsaved); saveT=0; },500); }
  /* a save the database refused must never look saved: the sample goes back to what is really stored */
  function unsaved(){ if(!S.built) return;
    api.state().then(function(r){ if(!saveT) stateIn(r,false); }).catch(function(){}); }

  function marks(){ var L=look();
    [].forEach.call(view.querySelectorAll('.cz-c'),function(b){ b.setAttribute('aria-checked',!L.classic&&b.getAttribute('data-c')===S.color?'true':'false'); });
    el.box.classList.toggle('cz-classic',L.classic);
    minis.forEach(function(m){ var own=owns(m.g,m.id), on=(m.g==='frame'?(L.classic?'default':L.box):L[m.g])===m.id; m.btn.classList.toggle('on',on); m.btn.classList.toggle('locked',!own); m.btn.setAttribute('aria-pressed',on?'true':'false'); });
    sample.dirty=true; }
  function words(){ el.name.textContent=(X.pts&&X.pts.guest?'Guest':me())||'you'; el.said.textContent=': '+LINES[S.line]; fit(); }

  /* ---------- drawing ---------- */
  function fit(){ if(!S.built||view.hidden) return; var w=Math.ceil(el.box.offsetWidth/PXS), h=Math.ceil(el.box.offsetHeight/PXS); if(!w||!h) return;
    sample.G={x:M,y:M,w:w,h:h}; sample.back.size(w+2*M,h+2*M); sample.fx.size(w+2*M,h+2*M); sample.dirty=true;
    var sw=Math.ceil(el.stage.clientWidth/4), sh=Math.ceil(el.stage.clientHeight/4); if(sw!==wall.w||sh!==wall.h) bricks(sw,sh); }
  /* the stage wall: the house bricks, lit only by the chatbox's own glow */
  var STONES=[[156,134,96],[143,122,86],[163,141,102],[134,114,79],[150,128,90],[128,110,80]], MORTAR=[52,43,30];
  function bricks(w,h){ wall.w=w; wall.h=h; wall.cv.width=w; wall.cv.height=h; wall.img=wall.ctx.createImageData(w,h); wall.base=new Uint8ClampedArray(w*h*3); var BW=12, BH=6, x, y;
    for(y=0;y<h;y++) for(x=0;x<w;x++){ var row=Math.floor(y/BH), xo=x+(row&1?BW/2:0), col=Math.floor(xo/BW), edge=(y%BH===BH-1)||(xo%BW===BW-1), c=edge?MORTAR:STONES[Math.floor(hash(row,col)*STONES.length)], n=edge?1:.9+hash(x,y)*.2, i=(y*w+x)*3;
      wall.base[i]=c[0]*n; wall.base[i+1]=c[1]*n; wall.base[i+2]=c[2]*n; } wall.next=0; }
  function lightWall(c,t){ if(!wall.img) return; var w=wall.w, h=wall.h, d=wall.img.data, b=wall.base, cx=w/2, cy=h/2+Math.sin(t*1.6)*.75, fl=1+(still?0:Math.sin(t*9.1)*.03+Math.sin(t*23)*.02), x, y;
    for(y=0;y<h;y++) for(x=0;x<w;x++){ var dx=(x-cx)/(w*.5), dy=(y-cy)/(h*.62), q=dx*dx+dy*dy, g=Math.max(0,1-q), k=Math.floor(g*g*fl*6)/6, i=(y*w+x)*3, o=(y*w+x)*4, a=.13+k*.2;
      d[o]=b[i]*(a+k*.72*c[0]/255); d[o+1]=b[i+1]*(a+k*.72*c[1]/255); d[o+2]=b[i+2]*(a+k*.72*c[2]/255); d[o+3]=255; }
    wall.ctx.putImageData(wall.img,0,0); }

  var raf=0, t0=0;
  function run(){ if(raf||view.hidden||!S.built) return; raf=requestAnimationFrame(frame); }
  function leave(){ if(raf){ cancelAnimationFrame(raf); raf=0; } if(Object.keys(S.tryOn).length){ S.tryOn={}; marks(); } }
  function frame(now){ raf=0; if(view.hidden) return; if(!t0) t0=now; var t=still?1.7:(now-t0)/1000, L=look(), dflt=L.frame==='default', target=dflt?CLASSIC.glow:rgb(S.color), moving=false, i;
    if(!S.shown) S.shown=target.slice();
    for(i=0;i<3;i++){ var dlt=target[i]-S.shown[i]; if(Math.abs(dlt)>1){ S.shown[i]+=dlt*(still?1:.22); moving=true; } else S.shown[i]=target[i]; }
    var mine=rgb(S.color); if(!S.shownT) S.shownT=mine.slice();
    for(i=0;i<3;i++){ var d2=mine[i]-S.shownT[i]; if(Math.abs(d2)>1){ S.shownT[i]+=d2*(still?1:.22); moving=true; } else S.shownT[i]=mine[i]; }
    var T=tones(S.shown), TT=tones(S.shownT);   /* T: the sample's glow and the wall's light (lilac on Default); TT: always your colour */
    if(moving||sample.dirty){ if(sample.G){ var B=sample.back.B; B.clear(); paint(B,sample.G,{frame:L.box,bg:L.bg},dflt?TT:T); sample.back.show(); sample.dirty=false; }
      el.name.style.color=dflt?CLASSIC.name:hex(T.name); sample.back.cv.style.filter='drop-shadow(0 0 9px rgba('+Math.round(T.c[0])+','+Math.round(T.c[1])+','+Math.round(T.c[2])+',.55))'; }
    if(sample.G){ var F=sample.fx.B; F.clear(); if(!L.classic) (FX[L.effect]||FX.none).draw(F,sample.G,dflt?TT:T,t); sample.fx.show(); }
    if(now>=wall.next||moving){ lightWall(T.c,t); wall.next=now+66; }
    minis.forEach(function(m){ var B=m.back, x, y, k;
      if(moving||m.dirty){ B.clear();
        if(m.id==='default'&&m.g==='frame'){ var g=m.G;      /* the old card: deep purple with a soft lilac glow, round corners */
          for(y=g.y-1;y<=g.y+g.h;y++) for(x=g.x-1;x<=g.x+g.w;x++){ var ex=(x===g.x-1||x===g.x+g.w), ey=(y===g.y-1||y===g.y+g.h); if(ex&&ey) continue;
            B.put(x,y,(ex||ey||((x===g.x||x===g.x+g.w-1)&&(y===g.y||y===g.y+g.h-1)))?CLASSIC.rim:CLASSIC.card); } }
        else if(m.g==='frame'){ var F=FRAMES[m.id], dim=tones(mix(TT.c,[38,33,28],.82)), L, c;      /* the frame itself in full colour, on a dim ghost of a box (no glow in your colour behind it) */
          paint(B,m.G,{frame:'plain',bg:'plain'},dim);
          for(y=0;y<B.h;y++) for(x=0;x<B.w;x++){ L=ringAt(x,y,m.G); if(L>=0&&L<=2){ c=F.ring(L,x,y,m.G,TT); if(c) B.put(x,y,c); } }
          if(F.deco) F.deco(B,m.G,TT); }
        else if(m.g==='bg'){ for(y=0;y<B.h;y++) for(x=0;x<B.w;x++){ k=BGS[m.id].at(x,y); B.put(x,y,k?mix(TT.card,TT.c,Math.min(1,k*.8)):TT.card); } }
        else paint(B,m.G,{frame:'plain',bg:'plain'},tones(mix(TT.c,[38,33,28],.82)));
        m.dirty=false; if(m.g!=='effect'){ m.L.B.d.set(B.d); m.L.show(); } }
      if(m.g==='effect'){ m.L.B.d.set(B.d); FX[m.id].draw(m.L.B,m.G,TT,t+m.G.w); m.L.show(); } });
    if(!still||moving) run(); }

  /* ---------- the database's answer ---------- */
  function stateIn(r,quiet){ r=r&&r.length?r[0]:r; var was=S.on; S.on=!!(r&&r.on); tab.hidden=!S.on; dotSync();
    if(!S.on){ if(X.sideNow==='custom') X.sideTab('chat'); return; }
    if(!quiet||!was){ if(/^#[0-9a-f]{6}$/i.test(r.color||'')) S.color=r.color.toLowerCase(); S.frame=TFRAMES[r.frame]?r.frame:'default'; S.bg=BGS[r.bg]?r.bg:'plain'; S.effect=FX[r.effect]?r.effect:'none'; }
    S.all=!!r.all; S.owned={}; (r.owned||[]).forEach(function(k){ S.owned[k]=1; });
    build(); words(); marks(); minis.forEach(function(m){ m.dirty=true; }); if(!view.hidden){ fit(); run(); } }
  function poll(){ if(saveT) return; api.state().then(function(r){ stateIn(r,S.on); }).catch(function(){ if(!S.on) tab.hidden=true; }); }

  root.CDCUSTOM={S:S,poll:poll,ENGINE:ENGINE};
  poll(); setInterval(function(){ if(!document.hidden&&(!S.on||view.hidden)) poll(); },90000);
  var wasMe=me(), early=0; setInterval(function(){ var n=me(); if(n!==wasMe){ wasMe=n; early=0; S.on=false; S.shown=null; S.shownT=null; poll(); } else if(n&&!S.on&&early<6&&!document.hidden){ early++; poll(); } },5000);
})(typeof window!=='undefined'?window:this);
