/* Chat Dungeon: the chatbox, and the screen where a viewer makes it their own. The chatbox is the card a viewer's line
   rides on in the dungeon: pinned on a door, in the roulette, building at the top of the screen, building an enemy.
   Loaded by the streamer page (404.html), which hands over its helpers as window.CDX. window.CDCUSTOM.open() shows the
   screen (the name menu's Customize; the site's popup opens it as tab 'custom'). ?custom=demo pretends (nothing saved;
   add &own=all to own everything).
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
        B.stamp(crown,pal,Math.round(G.x+G.w/2)-5,G.y-7); }},
    /* ---- second set (2026-12-06): ten more frames, the dungeon's own furniture ---- */
    stone:{name:'Stone',
      ring:function(L,x,y,G){ var hz=y<G.y+1||y>=G.y+G.h-1, s=(hz?x-G.x:y-G.y)+70, per=hz?7:5, c;
        if(L===2) return C('#19181b'); if(s%per===0) return C('#2b2a2e');
        c=L===1?(lit(x,y,G)?C('#c4c0b6'):C('#6f6c68')):C('#908d86'); return mix(c,BLACK,hash(Math.floor(s/per),hz?1:2)*.22); },
      deco:function(B,G){ var pal={k:C('#19181b'),l:C('#c4c0b6'),m:C('#908d86'),d:C('#5c5a57'),g:C('#4f9a3a'),G:C('#86dc5c')},
          blk=['kkkkkk','kllllk','klmmmk','klmmdk','kmmddk','kkkkkk'], x;
        B.stamp(blk,pal,G.x-3,G.y-3); B.stamp(blk,pal,G.x+G.w-3,G.y-3); B.stamp(blk,pal,G.x-3,G.y+G.h-3); B.stamp(blk,pal,G.x+G.w-3,G.y+G.h-3);
        B.stamp(['.g..G.','gGgGgg','.gGg.G'],pal,G.x-4,G.y+G.h-1);                                  /* moss on the low left stone */
        if(G.w>=40){ x=Math.round(G.x+G.w*.68); B.stamp(['G.g..G','gGgGgg'],pal,x,G.y-3); x=Math.round(G.x+G.w*.3); B.put(x,G.y-2,pal.k); B.put(x+1,G.y-1,pal.k); B.put(x+1,G.y,pal.k); B.put(x+2,G.y+1,pal.k,.7); } }},
    timber:{name:'Timber',
      ring:function(L,x,y,G){ var hz=y<G.y+1||y>=G.y+G.h-1, a=hz?x:y, b=hz?y:x, c;
        if(L===2) return C('#2a1608'); c=L===1?(lit(x,y,G)?C('#c98f4e'):C('#74441b')):C('#9c642c');
        return hash(Math.floor(a/3),b)>.66?mix(c,BLACK,.22):c; },
      deco:function(B,G){ var pal={k:C('#2a1608'),w:C('#9c642c'),W:C('#c98f4e'),d:C('#74441b'),n:C('#d9dee6'),N:C('#6c737d')},
          end=['.kkkkk.','kWWWWWk','kWnNwwk','kwNkwdk','kwwwddk','kwdddkk','.kkkkk.'], n=Math.max(1,Math.round(G.w/18)), i, x;
        for(i=1;i<n;i++){ x=Math.round(G.x+G.w*i/n); B.put(x,G.y-2,pal.k); B.put(x,G.y-1,pal.k); B.put(x,G.y,pal.k); B.put(x-2,G.y-1,pal.n); B.put(x+2,G.y-1,pal.n);
          B.put(x+3,G.y+G.h-1,pal.k); B.put(x+3,G.y+G.h,pal.k); B.put(x+3,G.y+G.h+1,pal.k); B.put(x+1,G.y+G.h,pal.n); B.put(x+5,G.y+G.h,pal.n); }
        B.stamp(end,pal,G.x-4,G.y-4); B.stamp(end,pal,G.x+G.w-3,G.y-4,true); B.stamp(end,pal,G.x-4,G.y+G.h-3,false,true); B.stamp(end,pal,G.x+G.w-3,G.y+G.h-3,true,true); }},
    chains:{name:'Chains',
      ring:function(L,x,y,G){ var hz=y<G.y+1||y>=G.y+G.h-1, m=((hz?x-G.x:y-G.y)+78)%6, li=lit(x,y,G);      /* a link lying flat, then one seen edge on */
        if(L===1) return m===0||m===4?(li?C('#e1e6ee'):C('#8a919c')):m===5?(li?C('#aeb5bf'):C('#6c737d')):C('#15171b');
        if(m>=1&&m<=3) return L===2?(li?C('#e1e6ee'):C('#8a919c')):C('#6c737d'); return L===0?C('#15171b'):null; },
      deco:function(B,G,T){ var pal={k:C('#15171b'),l:C('#e1e6ee'),m:C('#8a919c'),y:C('#f0b429'),Y:C('#c98a14'),o:C('#fff0a8'),u:T.c,U:T.hi},
          lock=['..kkkkk..','.kllllmk.','.klk.kmk.','kkkkkkkkk','kyoyyyyYk','kyyykyyYk','kyyykyYYk','kYYYYYYYk','.kkkkkkk.'],
          ring=['.kkk.','klmmk','km.mk','kmmmk','.kkk.'];
        B.stamp(ring,pal,G.x-3,G.y-3); B.stamp(ring,pal,G.x+G.w-2,G.y-3,true); B.stamp(ring,pal,G.x-3,G.y+G.h-2,false,true); B.stamp(ring,pal,G.x+G.w-2,G.y+G.h-2,true,true);
        B.stamp(lock,pal,Math.round(G.x+G.w/2)-4,G.y-7); }},
    torches:{name:'Torches',
      ring:function(L,x,y,G){ return L===2?C('#0f0d0c'):L===1?(lit(x,y,G)?C('#7a6654'):C('#3a3029')):C('#54463b'); },
      deco:function(B,G,T){ var pal={k:C('#0f0d0c'),b:C('#8a5a2a'),B:C('#54361a'),i:C('#7a6654'),w:mix(T.hi,WHITE,.7),U:T.hi,u:T.c,D:T.lo},
          torch=['...u...','..uU...','..UUu..','.uUwUu.','.UwwwU.','uUwwwUu','.uUwUu.','kiiiiik','.kbBbk.','..kBk..'],
          stud=['.kkk.','kiiik','kiDik','kiiik','.kkk.'];
        B.stamp(torch,pal,G.x-4,G.y-8); B.stamp(torch,pal,G.x+G.w-3,G.y-8,true);
        B.stamp(stud,pal,G.x-3,G.y+G.h-2); B.stamp(stud,pal,G.x+G.w-2,G.y+G.h-2);
        B.put(G.x-1,G.y-9,T.hi,.7); B.put(G.x+G.w+1,G.y-10,T.hi,.6); }},
    crystal:{name:'Crystal',
      ring:function(L,x,y,G,T){ var f=((x+y*2)%6+6)%6; return L===2?T.lo:L===1?(f<2?mix(T.hi,WHITE,.6):f<4?T.hi:T.c):(f<3?T.c:mix(T.c,BLACK,.3)); },
      deco:function(B,G,T){ var dk=mix(T.lo,BLACK,.6), w=mix(T.hi,WHITE,.8), top=G.y-3, bot=G.y+G.h+2, R=G.x+G.w;
        function shard(x,y,h,dy){ var j, yy;      /* one crystal, three wide: a lit face, a middle, a dark face, and a point */
          for(j=0;j<h;j++){ yy=y+dy*j; if(j>=h-1){ B.put(x+1,yy,w); B.put(x,yy,dk,.8); B.put(x+2,yy,dk,.8); continue; }
            B.put(x-1,yy,dk); B.put(x+3,yy,dk); B.put(x,yy,j===h-2?T.hi:w); B.put(x+1,yy,j>=h-3?w:T.hi); B.put(x+2,yy,j&1?T.c:T.lo); }
          B.put(x+1,y+dy*h,dk,.8); }
        shard(G.x+2,top,3,-1); shard(G.x-4,top+2,5,-1); shard(G.x-1,top,6,-1);
        shard(R-5,top,4,-1); shard(R,top+1,3,-1);
        shard(R-4,bot,3,1); shard(R+1,bot-2,5,1); shard(R-1,bot,5,1); shard(G.x-2,bot-1,3,1); shard(G.x+2,bot,2,1);
        if(G.w>=40){ shard(Math.round(G.x+G.w*.6),top,3,-1); shard(Math.round(G.x+G.w*.6)+3,top,5,-1); shard(Math.round(G.x+G.w*.32),bot,4,1); shard(Math.round(G.x+G.w*.32)+3,bot,2,1); } }},
    slime:{name:'Slime',
      ring:function(L,x,y,G,T){ return L===0?T.lo:L===2&&lit(x,y,G)&&hash(x,y)>.6?mix(T.hi,WHITE,.6):L===2?T.c:mix(T.c,T.hi,.35); },
      deco:function(B,G,T){ var n=Math.max(2,Math.round(G.w/5)), i, k, x, len, dk=mix(T.lo,BLACK,.35), sh=mix(T.hi,WHITE,.7);
        for(i=0;i<n;i++){ x=Math.round(G.x+1+(i+hash(i,71)*.8)*(G.w-3)/n); len=Math.floor(hash(i,72)*4.6); if(!len) continue;      /* drips off the bottom lip, a fat drop at each end */
          for(k=0;k<len;k++){ B.put(x,G.y+G.h+2+k,T.c); B.put(x+1,G.y+G.h+2+k,k<len-1||len>2?mix(T.c,T.lo,.5):T.c,k<len-1?1:len>2?1:0); }
          if(len>2){ B.put(x-1,G.y+G.h+len,T.c); B.put(x+2,G.y+G.h+len,T.lo); B.put(x,G.y+G.h+len,sh); }
          B.put(x,G.y+G.h+2+len,dk,.55); B.put(x-1,G.y+G.h+2,T.c); B.put(x+2,G.y+G.h+2,T.c); }
        for(i=0;i<n;i++){ x=Math.round(G.x+2+(i+hash(i,73))*(G.w-5)/n); if(hash(i,74)>.5) continue;                                   /* blobs sitting on the top lip */
          B.put(x,G.y-3,T.c); B.put(x+1,G.y-3,T.c); B.put(x+2,G.y-3,mix(T.c,T.lo,.4)); if(hash(i,75)>.5){ B.put(x,G.y-4,sh); B.put(x+1,G.y-4,T.c); } } }},
    ice:{name:'Ice',
      ring:function(L,x,y,G){ return L===2?C('#1f5580'):L===1?(lit(x,y,G)?C('#f2fbff'):C('#7cc4ee')):(((x+y)%5)===0?C('#f2fbff'):C('#a9defa')); },
      deco:function(B,G){ var n=Math.max(3,Math.round(G.w/4)), i, k, x, len, w=C('#f2fbff'), a=C('#a9defa'), b=C('#7cc4ee'), d=C('#1f5580');
        for(i=0;i<n;i++){ x=Math.round(G.x+(i+.2+hash(i,81)*.6)*(G.w-2)/n); len=1+Math.floor(hash(i,82)*hash(i,83)*6);                 /* icicles */
          for(k=0;k<len;k++){ B.put(x,G.y+G.h+2+k,k===0?w:a); if(k<len-1){ B.put(x+1,G.y+G.h+2+k,b); if(k<len-3) B.put(x-1,G.y+G.h+2+k,w); } }
          B.put(x,G.y+G.h+2+len,d,.5); }
        for(x=G.x-1;x<=G.x+G.w;x++){ k=hash(Math.floor((x+1)/4),84); len=k>.7?3:k>.3?2:1; if((x+1)%4===0||(x+1)%4===3) len--;        /* snow lying in drifts on the top lip */
          B.put(x,G.y-2,WHITE); for(i=0;i<len;i++) B.put(x,G.y-3-i,WHITE); B.put(x,G.y-1,a,.6); }
        B.put(G.x-2,G.y-2,WHITE); B.put(G.x+G.w+1,G.y-2,WHITE); B.put(G.x-2,G.y-1,WHITE); B.put(G.x+G.w+1,G.y-1,WHITE); B.put(G.x-3,G.y-1,a); B.put(G.x+G.w+2,G.y-1,a); }},
    cobweb:{name:'Cobweb',
      ring:function(L,x,y,G){ return L===2?C('#141017'):L===1?(lit(x,y,G)?C('#6a5f72'):C('#3a3340')):C('#4a4152'); },
      deco:function(B,G,T){ var w=C('#e9e4ef'), g=C('#a59db0'), i, pal={k:C('#141017'),s:C('#2a2230'),u:T.c,U:T.hi}, spider=['k.kkk.k','.ksssk.','kkusukk','.ksssk.','k.k.k.k'], cx=Math.round(G.x+G.w*.7);
        function web(ox,oy,sx,sy){ var r, q;      /* a web strung across the inside of a corner: three spokes, two sagging threads */
          B.line(ox,oy,ox+sx*5,oy+sy*5,w,.8); B.line(ox,oy,ox+sx*7,oy+sy*2,w,.75); B.line(ox,oy,ox+sx*2,oy+sy*7,w,.75);
          for(r=4;r<=8;r+=4){ q=Math.round(r*.5); B.line(ox+sx*r,oy,ox+sx*q,oy+sy*q,g,.8); B.line(ox+sx*q,oy+sy*q,ox,oy+sy*r,g,.8); } }
        web(G.x,G.y,1,1); web(G.x+G.w-1,G.y+G.h-1,-1,-1);
        B.line(G.x+G.w+1,G.y-2,G.x+G.w+4,G.y-5,w,.8); B.line(G.x+G.w+1,G.y-2,G.x+G.w+5,G.y-2,g,.7); B.line(G.x+G.w+1,G.y-2,G.x+G.w+1,G.y-6,g,.7); B.line(G.x+G.w+4,G.y-2,G.x+G.w+1,G.y-5,g,.7);      /* and a scrap of one off the far corner */
        B.put(cx+3,G.y+G.h+2,g,.9); B.stamp(spider,pal,cx,G.y+G.h+3); }},
    runes:{name:'Runes',
      ring:function(L,x,y,G){ return L===2?C('#0b0a12'):L===1?(lit(x,y,G)?C('#4a4266'):C('#211d30')):C('#2f2944'); },
      deco:function(B,G,T){ var GL=[['u.u','.u.','u.u'],['uuu','.u.','.u.'],['u..','uuu','u..'],['.u.','u.u','.u.'],['u.u','uuu','..u'],['uu.','.u.','.uu'],['u.u','u.u','.u.'],['.u.','uuu','.u.']],
          pal={u:T.hi,k:C('#0b0a12'),c:T.c,w:mix(T.hi,WHITE,.7),D:T.lo}, gem=['.kkk.','kwcck','kcccD','kccDD','.kDD.'], n=Math.max(1,Math.floor((G.w-8)/6)), m=Math.floor((G.h-6)/6), i, x0=Math.round(G.x+(G.w-n*6)/2)+1, y0=Math.round(G.y+(G.h-m*6)/2)+1;
        for(i=0;i<n;i++){ B.stamp(GL[Math.floor(hash(i,91)*8)],pal,x0+i*6,G.y-2); B.stamp(GL[Math.floor(hash(i,92)*8)],pal,x0+i*6,G.y+G.h-1); }
        for(i=0;i<m;i++){ B.stamp(GL[Math.floor(hash(i,93)*8)],pal,G.x-2,y0+i*6); B.stamp(GL[Math.floor(hash(i,94)*8)],pal,G.x+G.w-1,y0+i*6); }
        B.stamp(gem,pal,G.x-3,G.y-3); B.stamp(gem,pal,G.x+G.w-2,G.y-3,true); B.stamp(gem,pal,G.x-3,G.y+G.h-2,false,true); B.stamp(gem,pal,G.x+G.w-2,G.y+G.h-2,true,true); }},
    mimic:{name:'Mimic',
      ring:function(L,x,y,G){ var hz=y<G.y+1||y>=G.y+G.h-1; if(L===2) return C('#2a1608');
        if(L===1) return lit(x,y,G)?C('#ffd75e'):C('#c98a14'); return hash(Math.floor((hz?x:y)/3),hz?y:x)>.6?C('#74441b'):C('#9c642c'); },
      deco:function(B,G,T){ var pal={k:C('#2a1608'),w:C('#fbf5e3'),s:C('#cfc3a4'),y:C('#ffd75e'),Y:C('#c98a14'),u:T.c,U:T.hi,p:C('#ff6f9a'),P:C('#c93d6b')},
          eye=['..kkkkk..','.kwwwwwk.','kwwuuUwwk','kwwukuwwk','kwwuuuwwk','.kwwwwwk.','..kkkkk..'], band=['kkkkk','kyyyk','kyYyk','kyyYk','kkkkk'], tongue=['kpppk','kpPpk','kpPpk','.kpk.'],
          n=Math.max(2,Math.floor((G.w-10)/4)), x0=Math.round(G.x+(G.w-n*4)/2), i, x, cx=Math.round(G.x+G.w/2), mid;
        for(i=0;i<n;i++){ x=x0+i*4; mid=Math.abs(x+1-cx)<7;                                           /* teeth: up off the top lip, down off the bottom one */
          if(!mid){ B.put(x,G.y-3,pal.w); B.put(x+1,G.y-3,pal.w); B.put(x+2,G.y-3,pal.s); B.put(x+1,G.y-4,pal.w); B.put(x+1,G.y-5,pal.w,hash(i,95)>.5?1:0); }
          if(!(G.w>=40&&Math.abs(x+1-cx)<4)){ B.put(x,G.y+G.h+2,pal.w); B.put(x+1,G.y+G.h+2,pal.w); B.put(x+2,G.y+G.h+2,pal.s); B.put(x+1,G.y+G.h+3,pal.s); } }
        B.stamp(band,pal,G.x-3,G.y-3); B.stamp(band,pal,G.x+G.w-2,G.y-3,true); B.stamp(band,pal,G.x-3,G.y+G.h-2,false,true); B.stamp(band,pal,G.x+G.w-2,G.y+G.h-2,true,true);
        B.stamp(eye,pal,cx-4,G.y-8); if(G.w>=40) B.stamp(tongue,pal,cx-2,G.y+G.h+2); }}
  };

  /* ---------------------------------------------------------------- backgrounds: how much of the colour shows at (x,y) inside the card, 0..1 */
  var BGS={
    plain:{name:'Plain',free:true,at:function(){ return 0; }},
    bricks:{name:'Bricks',at:function(x,y){ var row=Math.floor(y/4), xo=x+(row&1?4:0); return (y%4===0||xo%8===0)?.04:.2+hash(row,Math.floor(xo/8))*.14; }},
    stripes:{name:'Stripes',at:function(x,y){ return ((x+y)%8)<4?.3:.08; }},
    checker:{name:'Checks',at:function(x,y){ return ((Math.floor(x/4)+Math.floor(y/4))&1)?.28:.08; }},
    stars:{name:'Stars',at:function(x,y){ var cx=Math.floor(x/7), cy=Math.floor(y/6), sx=cx*7+1+Math.floor(hash(cx,cy)*5), sy=cy*6+1+Math.floor(hash(cy+9,cx)*4), big=hash(cx+3,cy+5)>.5, dx=Math.abs(x-sx), dy=Math.abs(y-sy);
      return dx+dy===0?.95:(big&&dx+dy===1)?.45:.05; }},
    scales:{name:'Scales',at:function(x,y){ var row=Math.floor(y/4), xo=x+(row&1?4:0), lx=(xo%8)-3.5, ly=(y%4)+.5, d=Math.hypot(lx,ly); return Math.abs(d-4.1)<.62?.05:.14+(1-ly/4)*.22; }},
    /* ---- second set (2026-12-06). A value over 1 is a glint: the colour at full strength, lifted towards its highlight by the part over 1. ---- */
    cobble:{name:'Cobble',at:function(x,y){ var row=Math.floor(y/5), xo=x+Math.floor(hash(row,31)*6), col=Math.floor(xo/6), lx=xo%6, ly=y%5;
      if(lx===5||ly===4||((lx===0||lx===4)&&(ly===0||ly===3))) return .03; return (lx<=1&&ly===0?.1:0)+.15+hash(row,col)*.2; }},
    boards:{name:'Boards',at:function(x,y){ var col=Math.floor(x/6), lx=x%6, cut=3+Math.floor(hash(col,32)*9);
      if(lx===5||(y+cut)%13===0) return .03; if((y+cut)%13===1&&(lx===0||lx===4)) return .5;
      return .17+hash(col,Math.floor((y+cut)/13))*.1-(hash(col*6+lx,Math.floor(y/3)+col)>.72?.07:0); }},
    diamonds:{name:'Diamonds',at:function(x,y){ var s=Math.abs((x%8)-3.5)+Math.abs((y%8)-3.5); return s<=1?.5:s<=3?.3:s===4?.03:.13; }},
    waves:{name:'Waves',at:function(x,y){ var m=(((y+Math.round(Math.sin(x*Math.PI/8)*1.7))%6)+6)%6; return m===0?.55:m<3?.24:.07; }},
    glyphs:{name:'Glyphs',at:function(x,y){ var GL=[23213,29257,31012,11114,23421,25750,21650,9362,29671,31689], cx=Math.floor(x/5), cy=Math.floor(y/7), lx=x%5-1, ly=y%7-1, h=hash(cx,cy+33);
      if(h<.22||lx<0||lx>2||ly<0||ly>4) return .05; return (GL[Math.floor(hash(cx+7,cy)*10)]>>(14-(ly*3+lx)))&1?(h>.9?1.35:.5):.05; }},
    skulls:{name:'Skulls',at:function(x,y){ var SK=['.#####.','#######','#..#..#','###.###','.#####.','.#.#.#.'], row=Math.floor(y/8), xo=x+(row&1?5:0), lx=xo%10-1, ly=y%8-1;
      if(lx<0||lx>6||ly<0||ly>5) return .06; return SK[ly].charAt(lx)==='#'?.33:(ly===2?.0:.06); }},
    magma:{name:'Magma',at:function(x,y){ var cx=Math.floor(x/7), cy=Math.floor(y/7), a=99, b=99, i, j, d, px, py;
      for(j=-1;j<=1;j++) for(i=-1;i<=1;i++){ px=(cx+i)*7+1+hash(cx+i,cy+j+34)*5; py=(cy+j)*7+1+hash(cy+j,cx+i+35)*5; d=Math.hypot(x+.5-px,y+.5-py); if(d<a){ b=a; a=d; } else if(d<b) b=d; }
      d=b-a; return d<.7?1.3:d<1.5?.5:d<2.4?.2:.05+hash(x,y)*.06; }},
    zigzag:{name:'Zigzag',at:function(x,y){ var m=(y+Math.abs((x%8)-4))%6; return m<2?.34:m===2?.03:.13; }},
    maze:{name:'Maze',at:function(x,y){ var cx=Math.floor(x/4), cy=Math.floor(y/4), lx=x%4, ly=y%4, h=hash(cx,cy+36)>.5;
      return (lx===0&&ly===0)||(h&&ly===0)||(!h&&lx===0)?.44:.07; }},
    drips:{name:'Drips',at:function(x,y){ var col=Math.floor(x/5), lx=x%5, len=2+Math.floor(hash(col,37)*hash(col,38)*14), fat=hash(col,39)>.4;
      if(y<2) return y===0?.5:.36; if(lx===4||(lx===3&&!fat)||(lx===0&&!fat&&y>2)) return .06;
      if(y<len) return lx===1&&y<len-1?.5:.36; if(y===len&&lx>=1&&lx<=2) return .36; return .06; }},
    /* ---- exclusives: never sold, never a quest reward, hidden from the tab unless you own one (Mott gives them by hand).
       A picture background: pic(x,y,w,h) gives the card's own colours, whatever colour you picked; deco(B,G) draws over
       the frame, so a sticker can sit on the rim and poke out of the card; padR is how many coarse pixels of room the card
       keeps free on its right for the sticker, so the words never run under it. ---- */
    dealdo:{name:'Deal Do Inc.',excl:true,padR:21,at:function(){ return 0; },
      pic:function(x,y,w,h){ var n=hash(x,y), g=17+n*7, c, fx=x%37, sy=Math.floor(h/2);      /* a black poster, folded in squares, scuffed white */
        if(fx===36||y===sy) g=29+n*6; else if(fx===0||y===sy+1) g=13;
        c=hash(Math.floor(x/9)+71,Math.floor(y/7)+13);                                            /* scuffs come in clumps */
        if(c>.72&&hash(x*3+1,y*5+2)>(c>.9?.62:.84)) g=Math.max(g,70+hash(x+5,y+9)*90);
        if(hash(x+101,y+57)>.993) g=200;
        return [g,g,g*1.02]; },
      deco:function(B,G){ var P=DD, ox=G.x+G.w-20, oy=G.y+G.h+2-P.pig.length, hx=ox+18, hy=oy+8, y, top=G.y-1;
        for(y=hy-1;y>=top;y--){ B.put(hx+((hy-y)&1),y,P.pal.c); B.put(hx+1-((hy-y)&1),y,(hy-y)%4<2?P.pal.C:P.pal.k,.55); }      /* the chain, up from the handle */
        B.stamp(P.bal,P.pal,hx-12,top-6); B.stamp(P.bal,P.pal,hx-1,top-7); B.stamp(P.bal,P.pal,hx-6,top-5);
        B.stamp(P.pig,P.pal,ox,oy); }}
  };
  /* the Deal Do Inc. poster's pig on his throne, pulling the chain of his money balloons */
  var DD={pal:{k:C('#160e10'),p:C('#f6acb4'),P:C('#ffcdd0'),d:C('#ec8c98'),e:C('#faf0d6'),t:C('#faf0d6'),s:C('#e27076'),n:C('#782830'),
      w:C('#f0f1f4'),g:C('#b0b6c0'),G:C('#707884'),h:C('#54302c'),b:C('#3a96ff'),B:C('#1c5cc8'),c:C('#cdd0d4'),C:C('#787c82'),
      y:C('#ffc83a'),Y:C('#ffe27a'),o:C('#e8921e'),r:C('#7a4310'),m:C('#48d85a'),M:C('#1e8a34')},
    pig:['....kk......kk', '...kppk....kppk', '.ggkkpkkkkkkpkkgg', '.wkppeepppeeppkw', '.wkpekkesekkepkw', '.wkpekkesekkepkw', '.wkppeessseeppkw', '.wkpppsnsnspppkw', '.wkptpsssssptpkw..kk', '.gkdtkkkkkkktdkg.kbbk', '..kdddddddddddkkkkbbk', '.kpPPPPPPPPPppppphbbk', 'kpkpPPPPPPPPppkkkkbBk', 'kppkpPPPPPPpppk..kBBk', '.kkkpppkppkpppkk..kk', 'khppppkhhkpppphk', '.kkkkkkkkkkkkkkk', '.gwwwwwwwwwwwwwg', '..gwwwwwwwwwwwg', '...gGGGGGGGGGg'],
    bal:['..kkkk..','.kyYYyk.','kyryyryk','kyryyryk','kyyyyyok','krrrrrrk','.kommok.','..kmMk..','...mM...']};

  /* ---------------------------------------------------------------- the card itself */
  function paint(B,G,st,T){ var F=FRAMES[st.frame]||FRAMES.plain, bg=BGS[st.bg]||BGS.plain, x, y, L, c, k;
    for(y=0;y<B.h;y++) for(x=0;x<B.w;x++){ L=ringAt(x,y,G); if(L>4) continue;
      if(L===-1&&bg.pic) B.put(x,y,bg.pic(x-G.x,y-G.y,G.w,G.h),.97);
      else if(L===-1){ k=bg.at(x-G.x,y-G.y); B.put(x,y,k>1?mix(mix(F.card||T.card,T.c,.62),T.hi,Math.min(1,k-1)):k?mix(F.card||T.card,T.c,k*.62):F.card||T.card,.95); }
      else if(L>=3) B.put(x,y,F.glow||T.c,L===3?.5:.2);
      else { c=F.ring(L,x,y,G,T); if(c) B.put(x,y,c); } }
    if(F.deco) F.deco(B,G,T); if(bg.deco) bg.deco(B,G,T); }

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
        if(fr<3){ for(k=0;k<2;k++){ p=pts[k?pts.length-1:0]; B.put(p.x-1,p.y,WHITE,a); B.put(p.x+1,p.y,WHITE,a); B.put(p.x,p.y-1,WHITE,a); B.put(p.x,p.y+1,WHITE,a); B.put(p.x-2,p.y,T.hi,a*.7); B.put(p.x+2,p.y,T.hi,a*.7); B.put(p.x,p.y-2,T.hi,a*.7); B.put(p.x,p.y+2,T.hi,a*.7); B.put(p.x,p.y,WHITE,1); } } } }},
    /* ---- second set (2026-12-06) ---- */
    bubbles:{name:'Bubbles',draw:function(B,G,T,t){ var n=Math.round(G.w/11)+2, i, k, pal={o:T.hi,w:WHITE,f:T.c}, D4=[[1,0],[-1,0],[0,1],[0,-1]],
        BS=['.oo.','ow.o','o..o','.oo.'], BM=['.ooo.','ow..o','o...o','o...o','.ooo.'], BL=['..ooo..','.oww.o.','ow....o','ow....o','o.....o','.o...o.','..ooo..'],
        FM=['.....','.fff.','.fff.','.fff.','.....'], FL=['.......','..fff..','.fffff.','.fffff.','.fffff.','..fff..','.......'];
      for(i=0;i<n;i++){ var per=2.4+hash(i,20)*2, ph=t/per+hash(i,21), cy=Math.floor(ph), f=ph-cy, sz=hash(i,cy+22), half=sz<.25?2:sz<.6?2:3, top=G.y-M+3+hash(i,cy+23)*4,
          x=Math.round(G.x+2+hash(i,cy*3.7+24)*(G.w-4)+Math.sin(f*7+i)*1.5), y=Math.round(G.y+G.h+4-f/.9*(G.y+G.h+4-top)), a=Math.min(1,f*8)*.9;
        a*=.26+.74*Math.max(0,Math.min(1,Math.max((G.y+1-y)/3,(y-(G.y+G.h-2))/3)));      /* faint while it crosses the words, full once it clears the box */
        if(f>.9){ var o=half+1, pa=(1-f)/.1; for(k=0;k<4;k++){ B.put(x+D4[k][0]*o,y+D4[k][1]*o,WHITE,pa); B.put(x+D4[k][0]*(o+1),y+D4[k][1]*(o+1),T.hi,pa*.7); }      /* pop */
          B.put(x+o-1,y-o+1,T.hi,pa); B.put(x-o+1,y+o-1,T.hi,pa); B.put(x-o+1,y-o+1,T.hi,pa); B.put(x+o-1,y+o-1,T.hi,pa); continue; }
        if(sz>=.6){ B.stamp(FL,pal,x-3,y-3,false,false,a*.2); B.stamp(BL,pal,x-3,y-3,false,false,a); }
        else if(sz>=.25){ B.stamp(FM,pal,x-2,y-2,false,false,a*.2); B.stamp(BM,pal,x-2,y-2,false,false,a); }
        else B.stamp(BS,pal,x-2,y-2,false,false,a); } }},
    fireflies:{name:'Fireflies',draw:function(B,G,T,t){ var P=2*(G.w+G.h), n=Math.round(P/34)+3, i, core=C('#f6ffb0'), halo=C('#b6f24a');
      for(i=0;i<n;i++){ var p=rim(hash(i,25)*P+Math.sin(t*.35+i*1.9)*11+t*(hash(i,26)-.5)*5,G), off=3.2+Math.sin(t*.8+i*2.3)*3, x=Math.round(p.x+p.nx*off), y=Math.round(p.y+p.ny*off+Math.sin(t*1.7+i)*.8),
          a=Math.max(0,Math.sin(t*(1.1+hash(i,27)*1.2)+i*5)); a=a*a; if(a<.04) continue;
        B.put(x,y,core,Math.min(1,.25+a)); B.put(x-1,y,halo,a*.6); B.put(x+1,y,halo,a*.6); B.put(x,y-1,halo,a*.6); B.put(x,y+1,halo,a*.6);
        if(a>.6){ B.put(x-1,y-1,halo,a*.25); B.put(x+1,y-1,halo,a*.25); B.put(x-1,y+1,halo,a*.25); B.put(x+1,y+1,halo,a*.25); } } }},
    rain:{name:'Rain',draw:function(B,G,T,t){ var n=Math.round(B.w/3), i, k, drop=C('#a9d4ff'), lite=C('#e6f3ff');
      for(i=0;i<n;i++){ var per=.55+hash(i,28)*.5, ph=t/per+hash(i,29), cy=Math.floor(ph), f=ph-cy, x0=hash(i,cy*1.7+30)*(B.w+6), x=x0-f*6, y=-3+f*(B.h+4), a=.35+hash(i,41)*.4;
        for(k=0;k<3;k++) B.put(x+k*.45,y-k,k?drop:lite,a*(1-k*.25)); }
      n=Math.round(G.w/9)+2;      /* splashes on the top lip */
      for(i=0;i<n;i++){ var sp=.5+hash(i,42)*.5, sph=t/sp+hash(i,43), sc=Math.floor(sph), sf=(sph-sc)/.5; if(sf>=1) continue;
        var sx=Math.round(G.x-1+hash(i,sc*2.9+44)*(G.w+2)), sy=G.y-3, sa=1-sf, r=sf<.35?1:2;
        B.put(sx-r,sy-(sf<.7?1:0),lite,sa); B.put(sx+r,sy-(sf<.7?1:0),lite,sa); if(sf<.5) B.put(sx,sy-1-r,lite,sa*.8); if(sf<.3) B.put(sx,sy,lite,sa); } }},
    bats:{name:'Bats',draw:function(B,G,T,t){ var n=G.w>=40?3:2, i, r, q, front={b:C('#9a78d6'),d:C('#5d3f9a'),e:mix(T.hi,WHITE,.5)}, back={b:C('#5d3f9a'),d:C('#3a2566'),e:T.c},
        UP=['bb.......bb','dbb.b.b.bbd','.dbbbbbbbd.','..dbebebd..','....d.d....'], DN=['....b.b....','..bbbbbbb..','.dbbebebbd.','dbd.....dbd','d.........d'], GL=['....b.b....','dbbbbbbbbbd','..dbebebd..'];
      /* each bat flies a tilted ring round the box: low across the front of it, round the corners still in front, and back along the top behind it, where only the part that clears the frame shows */
      for(i=0;i<n;i++){ var dir=i&1?-1:1, th=dir*t*(1.7+hash(i,45)*.5)+i*2.4, z=Math.cos(th), tilt=1,
          x=Math.round(G.x+G.w/2+Math.sin(th)*(G.w/2+3))-5, y=Math.round(G.y+G.h/2+tilt*z*(G.h/2+4)+Math.sin(t*5+i*2))-2, fl=Math.floor(t*9+i*1.7)%4, S=fl===0?UP:fl===2?DN:GL, pal=z>=-.3?front:back, oy=S.length<5?1:0;
        for(r=0;r<S.length;r++) for(q=0;q<11;q++){ var ch=S[r].charAt(q); if(ch==='.') continue; if(z<-.3&&ringAt(x+q,y+oy+r,G)<=2) continue; B.put(x+q,y+oy+r,pal[ch]); } } }},
    blaze:{name:'Blaze',draw:function(B,G,T,t){ var tk=Math.floor(t*14), x, j, hot=mix(T.hi,WHITE,.75), i, n=Math.round(G.w/9)+2;
      for(x=G.x-1;x<=G.x+G.w;x++){ var w1=Math.sin(x*.9+t*8.5+hash(x,49)*6.28), w2=Math.sin(x*.31-t*3.1), h=1.2+(.5+.5*w1)*(.55+.45*w2)*5.2+hash(x,tk)*1.3, lean=Math.sin(t*2.3+x*.2)*.5;
        if(x<G.x+1||x>G.x+G.w-2) h*=.55;
        if(x>=G.x+2&&x<=G.x+G.w-3){ var heat=.5+.5*w1; B.put(x,G.y-2,T.hi,.5+.45*heat); B.put(x,G.y-1,T.hi,.2+.5*heat); B.put(x,G.y,T.hi,.3*heat); if(heat>.75) B.put(x,G.y+1,T.c,.25); }      /* the top lip itself is alight: the fire grows out of the frame */
        for(j=0;j<h;j++){ var q=j/h; B.put(x+Math.round(lean*j*.5),G.y-3-j,h>4.2&&q<.34?hot:q<.5?T.hi:q<.82?T.c:T.lo,q<.62?1:1-(q-.62)*1.6); } }
      for(i=0;i<n;i++){ var per=.7+hash(i,50)*.8, ph=t/per+hash(i,51), cy=Math.floor(ph), f=ph-cy; B.put(G.x+hash(i,cy*3.3+52)*G.w+Math.sin(f*8+i)*1.2,G.y-5-f*(M-2),f<.4?hot:T.hi,1-f); } }},
    shine:{name:'Shine',draw:function(B,G,T,t){ var per=2.8, ph=t/per, cy=Math.floor(ph), f=(ph-cy)/.42, x, y, u, d, P=2*(G.w+G.h), i, p;
      if(f<1){ var pos=-10+f*(G.w+G.h*.7+22);
        for(y=G.y-2;y<G.y+G.h+2;y++) for(x=G.x-2;x<G.x+G.w+2;x++){ if(ringAt(x,y,G)>2) continue; u=x-G.x+(G.y+G.h-y)*.7; d=u-pos;
          var edge=ringAt(x,y,G)>=0, a=Math.abs(d)<1.5?(edge?.95:.42):Math.abs(d)<3.5?(edge?.5:.17):(d>-9&&d<-6)?(edge?.6:.2):0; if(a) B.put(x,y,WHITE,a); } }
      for(i=0;i<3;i++){ var sp=per, sph=t/sp+.18+i*.11, sf=(sph-Math.floor(sph))/.2; if(sf>=1) continue;      /* a glint left on the rim as the gleam passes */
        p=rim((hash(i,Math.floor(sph)*5.1+53))*P,G); var s=1-Math.abs(2*sf-1), gx=p.x+p.nx, gy=p.y+p.ny;
        B.put(gx,gy,WHITE,Math.min(1,.3+s)); if(s>.3){ B.put(gx-1,gy,WHITE,s); B.put(gx+1,gy,WHITE,s); B.put(gx,gy-1,WHITE,s); B.put(gx,gy+1,WHITE,s); }
        if(s>.75){ B.put(gx-2,gy,T.hi,.8); B.put(gx+2,gy,T.hi,.8); B.put(gx,gy-2,T.hi,.8); B.put(gx,gy+2,T.hi,.8); } } }},
    ghosts:{name:'Ghosts',draw:function(B,G,T,t){ var n=Math.round(G.w/32)+1, i, pal={w:mix(T.hi,WHITE,.8),s:T.hi,k:INK}, A=['.www.','wwwws','wkwks','wwwws','wwwss','w.w.s'], Z=['.www.','wwwws','wkwks','wwwws','wwwss','.w.s.'];
      for(i=0;i<n;i++){ var per=3.6, ph=t/per+(i+hash(i,55)*.3)/n, cy=Math.floor(ph), f=ph-cy, lane=(i*(n%2?2:n%3?3:5))%n,      /* one at a time, each in its own stretch of the lip: they never bunch up */
          x=G.x-2+(lane+.15+hash(i,cy*4.3+56)*.7)*(G.w-1)/n+Math.sin(f*6+i*2)*2.4, y=G.y-3-f*(M-4), a=f<.2?f/.2:f>.65?(1-f)/.35:1;
        B.stamp(Math.floor(t*4+i)&1?A:Z,pal,Math.round(x),Math.round(y),Math.sin(f*6+i*2+1.57)<0,false,a*.92); } }},
    confetti:{name:'Confetti',draw:function(B,G,T,t){ var COL=[C('#ff5f7a'),C('#ffd75e'),C('#5fe08a'),C('#5fc8ff'),C('#c58bff'),WHITE], n=Math.round(G.w/3)+8, i, per=2.6;
      for(i=0;i<n;i++){ var side=i&1, ph=t/per+(side?.5:0), cy=Math.floor(ph), f=(ph-cy)/.85; if(f>=1) continue;      /* a popper at each top corner, turn about */
        var sp=.25+hash(i,cy+57)*.75, A=3+hash(i,cy+58)*5, x0=side?G.x+G.w+1:G.x-2, dir=side?-1:1, up=.22,
            x=x0+dir*sp*(G.w*.62+4)*(1-Math.pow(1-f,2.2))+Math.sin(f*14+i)*1.1, y=f<up?G.y-2-A*(1-Math.pow(1-f/up,2)):G.y-2-A+(A+G.h+9)*Math.pow((f-up)/(1-up),1.7)*(.55+hash(i,cy+59)*.45),
            c=COL[Math.floor(hash(i,cy+60)*6)], tw=Math.floor(t*7+i*1.3)&1, a=f>.8?(1-f)/.2:1;
        B.put(x,y,c,a); if(tw) B.put(x+1,y,c,a*.9); else B.put(x,y+1,c,a*.9); }
      for(i=0;i<2;i++){ var bp=t/per+(i?.5:0), bf=(bp-Math.floor(bp))/.08; if(bf<1){ var bx=i?G.x+G.w+1:G.x-2, by=G.y-2, r=Math.round(1+bf*2); B.put(bx,by,WHITE,1-bf); B.put(bx-r,by-r,WHITE,1-bf); B.put(bx+r,by-r,WHITE,1-bf); B.put(bx-r,by+r,WHITE,1-bf); B.put(bx+r,by+r,WHITE,1-bf); } } }},
    eyes:{name:'Eyes',draw:function(B,G,T,t){ var P=2*(G.w+G.h), n=Math.round(P/38)+2, i, w=mix(T.hi,WHITE,.85);
      for(i=0;i<n;i++){ var per=2.6+hash(i,61)*2, ph=t/per+hash(i,62), cy=Math.floor(ph), f=(ph-cy)/.8; if(f>=1) continue;      /* something in the dark opens its eyes, looks about, blinks, and is gone */
        var p=rim(hash(i,cy*6.1+63)*P,G), off=4+hash(i,cy+64)*2, x=Math.round(p.x+p.nx*off)-2, y=Math.round(p.y+p.ny*off), look=f<.35?0:f<.6?1:f<.8?-1:0,
            shut=f<.07||f>.93||(f>.47&&f<.53), a=f<.07?f/.07:f>.93?(1-f)/.07:1, e, ex;
        for(e=0;e<2;e++){ ex=x+e*4;
          if(shut){ B.put(ex,y,T.c,a); B.put(ex+1,y,T.c,a); continue; }
          B.put(ex,y-1,T.c,a*.8); B.put(ex+1,y-1,T.c,a*.8); B.put(ex,y,w,a); B.put(ex+1,y,w,a); B.put(ex,y+1,T.c,a*.8); B.put(ex+1,y+1,T.c,a*.8); B.put(ex-1,y,T.c,a*.5); B.put(ex+2,y,T.c,a*.5);
          B.put(ex+(look>0?1:look<0?0:e),y,INK,a); } } }},
    pulse:{name:'Pulse',draw:function(B,G,T,t){ var per=1.9, i, x, y, L;
      for(i=0;i<2;i++){ var ph=t/per+i*.5, f=ph-Math.floor(ph), d=3+Math.floor(f*6), a=(1-f)*(1-f);
        for(y=0;y<B.h;y++) for(x=0;x<B.w;x++){ L=ringAt(x,y,G); if(L===d) B.put(x,y,f<.25?mix(T.hi,WHITE,.6):T.hi,a*.95); else if(L===d-1&&d>3) B.put(x,y,T.c,a*.45); } }
      var bt=t/per, bf=(bt-Math.floor(bt))/.16; if(bf<1){ var P=2*(G.w+G.h), k, p; for(k=0;k<P;k++){ p=rim(k,G); B.put(p.x,p.y,WHITE,(1-bf)*.75); } } }}
  };

  var BASICS=['#e8324a','#ff7a1a','#ffb23a','#ffe14d','#9be22a','#2fbf4f','#19c7b0','#3db8ff','#4f74ff','#9a4dff','#ff5fc4','#f0ead8'];
  var ENGINE={M:M,Buf:Buf,paint:paint,ringAt:ringAt,FRAMES:FRAMES,BGS:BGS,FX:FX,BASICS:BASICS,tones:tones,rgb:rgb,hex:hex,mix:mix,hash:hash};
  if(typeof module!=='undefined'&&module.exports){ module.exports=ENGINE; }
  root.CDBOX=ENGINE;                         /* the challenges draw their chatbox rewards with the same engine */
  if(typeof document==='undefined') return;

  /* ================================================================ THE SCREEN
     (Mott 2026-12-16: players customize their chatbox on the site again, on the big Customize screen the enemy cards
     have, mockup https://claude.ai/artifact/T4xZ6HJLF2cdZdsRTizF8F, "except it needs to show a big chat instead".)
     A big chat, in the middle of the wall, exactly as the dungeon draws it. Three stone buttons in a row over it hold just its
     frame, its background and its effect, each with an arm that reaches the part it changes. A button opens a tray with
     the options for that one part: only the looks the player owns (nothing is locked), each shown as the part alone.
     A look goes on the chat when it is clicked, never on hover. Colour is a row of chips under the chat. Tapping the
     chat shows another line. The layout and the motion are the Customize card's own (prompts.css, .cc-*); what is
     the chatbox's alone is in custom.css (.cz-*).
     It is a popup of its own on a stream page (the name menu's Customize) and the whole page of the site's popup
     (404.html ?lobby, tab 'custom'). */
  var SRC=document.currentScript&&document.currentScript.src||'/custom.js';
  if(!root.CDX){ document.addEventListener('cdx',function go(){ document.removeEventListener('cdx',go); var sc=document.createElement('script'); sc.src=SRC; document.head.appendChild(sc); }); return; }
  if(root.CDCUSTOM) return;
  (function(){ var m=SRC.match(/[?&]v=([\w.-]+)/), l=document.createElement('link'); l.rel='stylesheet'; l.href=SRC.replace(/custom\.js.*$/,'')+'custom.css?v='+(m?m[1]:'1'); document.head.appendChild(l); })();

  var X=root.CDX, Q=location.search, DEMO=/[?&]custom=demo\b/.test(Q), OWNALL=/[?&]own=all\b/.test(Q);
  var still=root.matchMedia('(prefers-reduced-motion:reduce)').matches, PXS=4;        /* one coarse pixel of the big chat = 4 screen pixels */
  var LINES=['a goose with a gun','a wizard made of soup','ten thousand bees','a very polite dragon','the moon, but angry'];
  /* Every pick changes only its own thing (Mott 2026-12-03). Default with nothing else on it is the game's own chat
     card (CSS, .cz-classic); with a background or an effect it is the ENGINE's 'default' pixel frame: purple card and
     lilac light, pattern and effect in your colour. The one pick that still moves a frame: a colour on the bare old
     card, which has no colour to show, puts you on Glow. */
  var CLASSIC={glow:[191,140,255],name:'#d9b8ff'};
  var PARTS=[['frame','Frame',FRAMES],['bg','Background',BGS],['effect','Effect',FX]];
  var S={on:false,got:false,color:'#ffb23a',frame:'default',bg:'plain',effect:'none',owned:{},all:false,line:0,shown:null,shownT:null,part:''};
  function $(id){ return document.getElementById(id); }
  function me(){ return X.me||''; }
  function signedIn(){ return !!(X.account&&me()&&!X.guest); }   /* (a guest has a name and a token too, but no chatbox of their own) */
  function startColor(name){ var n=0, i; name=String(name||'you').toLowerCase(); for(i=0;i<name.length;i++) n=(n*31+name.charCodeAt(i))>>>0; return BASICS[n%BASICS.length]; }
  function setOf(g){ return g==='frame'?FRAMES:g==='bg'?BGS:FX; }
  function owns(g,id){ var set=setOf(g); return !!(S.all||(set[id]&&set[id].free)||S.owned[g+':'+id]); }
  function look(){ var L={frame:S.frame,bg:S.bg,effect:S.effect}; L.classic=L.frame==='default'&&L.bg==='plain'&&L.effect==='none'; return L; }

  var demo={color:'',frame:'default',bg:'plain',effect:'none'};
  var api={
    state:function(){ if(DEMO){ if(!demo.color) demo.color=startColor(me()); return Promise.resolve({on:true,color:demo.color,frame:demo.frame,bg:demo.bg,effect:demo.effect,owned:[],all:OWNALL}); }
      return X.rpc('chatbox_state',X.withTok({q_name:me()})); },
    set:function(){ if(DEMO){ demo={color:S.color,frame:S.frame,bg:S.bg,effect:S.effect}; return Promise.resolve(null); }
      return X.rpc('chatbox_set',X.withTok({q_name:me(),q_color:S.color,q_frame:S.frame,q_effect:S.effect,q_bg:S.bg})); }
  };

  /* ---------- one part, drawn alone: {B: the picture, Z: its zoom}; sm = the small one for a button ----------
     A frame sits on a blank: a dark, colourless chatbox with the faint ghost of a name and a line, so the frame is the
     only thing with colour. A background is the bare pattern. An effect plays round the same ghost chatbox, thicker
     than on a real one so it reads at a glance (on its button: on the bare plate). */
  var BLANK=[23,21,29], GHOST=[44,41,54], RIM=[72,68,86];
  function ghost(B,G){ var x, y, y1=G.y+Math.round(G.h*.5)-2, y2=y1+3, i, c;
    for(y=0;y<B.h;y++) for(x=0;x<B.w;x++) if(ringAt(x,y,G)===-1){ i=(y*B.w+x)*4; c=BLANK;
      if(y===y1&&x>=G.x+3&&x<G.x+G.w-3&&x!==G.x+3+Math.round(G.w*.28)) c=GHOST;
      if(y===y2&&x>=G.x+3&&x<G.x+Math.round(G.w*.62)) c=GHOST;
      B.d[i]=c[0]; B.d[i+1]=c[1]; B.d[i+2]=c[2]; B.d[i+3]=255; } }
  function part(g,id,color,t,sm){ var T=tones(rgb(color||'#ffb23a')), B, G, x, y, k, c;
    if(g==='bg'){ B=new Buf(sm?24:36,sm?12:15); var bg=BGS[id];
      for(y=0;y<B.h;y++) for(x=0;x<B.w;x++){ if(bg.pic){ B.put(x,y,bg.pic(x,y,B.w,B.h),1); continue; }
        k=bg.at(x,y); c=k>1?mix(mix(T.card,T.c,.62),T.hi,Math.min(1,k-1)):k?mix(T.card,T.c,k*.62):T.card; B.put(x,y,c,1); }
      if(bg.pic&&bg.deco){ try{ bg.deco(B,{x:-1,y:B.h-7,w:B.w,h:B.h-11},T); }catch(e){} }
      return {B:B,Z:sm?3:4}; }
    G={x:M,y:M,w:sm?22:34,h:sm?11:14}; B=new Buf(G.w+2*M,G.h+2*M);
    if(g==='frame'){ paint(B,G,{frame:id,bg:'plain'},T); ghost(B,G);
      var F=FRAMES[id]; if(F&&F.deco){ try{ F.deco(B,G,T); }catch(e){} } return {B:B,Z:3}; }
    if(!sm){ ghost(B,G); for(y=0;y<B.h;y++) for(x=0;x<B.w;x++){ var L=ringAt(x,y,G); if(L>=0&&L<=1) B.put(x,y,L?[10,8,14]:RIM,1); } }
    var tt=t==null?2.3:t; try{ for(k=0;k<3;k++){ FX[id].draw(B,G,T,tt+k*1.37); FX[id].draw(B,G,T,tt+k*1.37); } }catch(e){} return {B:B,Z:3}; }
  function blit(cv,o){ if(cv.width!==o.B.w||cv.height!==o.B.h){ cv.width=o.B.w; cv.height=o.B.h; cv.style.width=o.B.w*o.Z+'px'; cv.style.height=o.B.h*o.Z+'px'; } var cx=cv.getContext('2d'), im=cx.createImageData(o.B.w,o.B.h); im.data.set(o.B.d); cx.putImageData(im,0,0); }
  function parts(t){ var r=scr(); if(!r) return; [].forEach.call(r.querySelectorAll('canvas.cc-pc'+(t==null?'':'.effect')),function(cv){ blit(cv,part(cv.getAttribute('data-g'),cv.getAttribute('data-id'),S.color,t,cv.classList.contains('sm'))); }); }

  /* ---------- the popup ---------- */
  function Layer(cv){ this.cv=cv; this.ctx=cv.getContext('2d'); this.B=null; this.img=null; }
  Layer.prototype.size=function(w,h){ if(this.B&&this.B.w===w&&this.B.h===h) return; this.cv.width=w; this.cv.height=h; this.cv.style.width=w*PXS+'px'; this.cv.style.height=h*PXS+'px'; this.B=new Buf(w,h); this.img=this.ctx.createImageData(w,h); };
  Layer.prototype.show=function(){ this.img.data.set(this.B.d); this.ctx.putImageData(this.img,0,0); };
  var el={}, sample={G:null,back:null,fx:null,dirty:true}, raf=0, t0=0, partsAt=0, failed=false;
  function pop(){ return $('czpop'); }
  function scr(){ return document.querySelector('#czpop .cc'); }
  var TICK='<svg width="12" height="10" viewBox="0 0 6 5" style="shape-rendering:crispEdges;vertical-align:-1px" aria-hidden="true"><path fill="currentColor" d="M5 0h1v1H5zM4 1h1v1H4zM3 2h1v1H3zM0 2h1v1H0zM1 3h1v1H1zM2 3h1v1H2z"/></svg>';

  function open(){ if(pop()) return; if(root.CDPROMPTS&&root.CDPROMPTS.shut) root.CDPROMPTS.shut();
    var w=document.createElement('div'); w.className='pq-pop-w'; w.id='czpop'; S.part=''; failed=false;
    w.innerHTML='<div class="pq-dim"></div><div class="pq-pop" role="dialog" aria-modal="true" aria-label="Your chatbox"><div class="pq-hd"><h1>'+X.pix('palette',24)+'Your chatbox</h1><span class="pq-saved" id="czsaved" role="status"></span><button type="button" class="pq-x" data-close aria-label="Close">×</button></div><div class="pq-bd"></div></div>';
    document.body.appendChild(w); document.documentElement.classList.add('pq-open');
    w.querySelector('.pq-dim').addEventListener('click',close);
    w.addEventListener('click',click); document.addEventListener('keydown',key);
    draw(); if(signedIn()||DEMO) poll(); }
  function shut(){ var w=pop(); if(!w) return; w.remove(); document.documentElement.classList.remove('pq-open'); document.removeEventListener('keydown',key); if(raf){ cancelAnimationFrame(raf); raf=0; } el={}; sample.G=null; }
  function close(){ shut(); if(X.lobby) X.lobbyClose(); }
  function key(e){ if(e.key!=='Escape') return; if(S.part) setPart(''); else close(); }

  function tray(){ var g=S.part; if(!g) return '';
    var set=setOf(g), ids=Object.keys(set).filter(function(id){ return owns(g,id)||S[g]===id; }), nm=PARTS.filter(function(P){ return P[0]===g; })[0][1];
    return '<div class="cc-th"><h2>'+nm+'</h2><span>'+ids.length+' in your collection</span><button type="button" class="pq-x" data-shut aria-label="Close">×</button></div><div class="cc-opts">'+
      ids.map(function(id){ var on=S[g]===id; return '<button type="button" class="cc-opt'+(on?' on':'')+'" data-opt="'+g+':'+id+'"'+(on?' aria-pressed="true"':'')+'>'+(on?'<i class="on-chip">'+TICK+' Wearing</i>':'')+'<canvas class="cc-pc '+g+'" data-g="'+g+'" data-id="'+id+'"></canvas><span class="nm">'+X.esc(set[id].name||id)+'</span></button>'; }).join('')+
      '<p class="cc-more">Get more from <a href="#" data-goto="quests">Quests</a> and the <a href="#" data-goto="shop">Shop</a></p></div>'; }
  function tagHtml(P){ var id=S[P[0]]; return '<button type="button" class="cc-tag'+(S.part===P[0]?' on':'')+'" data-part="'+P[0]+'" aria-label="'+P[1]+': '+X.esc(P[2][id]&&P[2][id].name||id)+'" title="'+P[1]+'"><span class="sm"><canvas class="cc-pc sm '+P[0]+'" data-g="'+P[0]+'" data-id="'+id+'"></canvas></span></button>'; }
  function draw(){ var w=pop(); if(!w) return; var bd=w.querySelector('.pq-bd');
    if(!signedIn()&&!DEMO){ bd.innerHTML='<div class="pq-out"><p>Sign in with Twitch to make your chatbox your own.</p><button type="button" class="twbtn" id="cztw">'+(X.twg||'')+'<span>Sign in with Twitch</span></button></div>'; $('cztw').addEventListener('click',function(){ X.twConnect(); }); return; }
    if(!S.on){ bd.innerHTML='<p class="pq-none cz-wait">'+(failed||S.got?'Couldn’t load your chatbox. Try again in a moment.':'Loading…')+'</p>'; return; }
    bd.innerHTML='<div class="cc-w"><div class="cc cz'+(S.part?' open':'')+'"><div class="cc-wall wall"><div class="cc-main"><div class="cc-cl"><svg class="cc-lines" aria-hidden="true"></svg>'+
      '<div class="cc-tags">'+PARTS.map(tagHtml).join('')+'</div>'+
      '<div class="cc-cardw"><div id="czbig"><button type="button" class="cz-box" aria-label="Your chatbox. Show another line"><canvas class="cz-back" aria-hidden="true"></canvas><span class="cz-txt"><b></b><span></span></span><canvas class="cz-fx" aria-hidden="true"></canvas></button></div></div></div>'+
      '<div class="cc-sw" role="radiogroup" aria-label="Color">'+BASICS.map(function(c){ return '<button type="button" role="radio" style="background:'+c+'" data-c="'+c+'" aria-label="Color '+c+'"></button>'; }).join('')+'</div>'+
      '</div><div class="cc-tray"><div class="cc-tin">'+tray()+'</div></div></div></div></div>';
    el.box=bd.querySelector('.cz-box'); el.name=el.box.querySelector('b'); el.said=el.box.querySelector('.cz-txt span');
    sample.back=new Layer(bd.querySelector('.cz-back')); sample.fx=new Layer(bd.querySelector('.cz-fx')); sample.G=null; S.shown=null; S.shownT=null;
    marks(); words(); parts(); lines(); run(); }

  /* the arms: the three buttons sit in a row over the chat, on every size (Mott 2026-12-16: "why not put the clickable
     boxes on top for both views? more efficient"), and each arm drops to the part of the chat it changes: the frame's
     to the top edge, the background's into the chat's own margin (clear of its words), the effect's to the air off
     the top right corner */
  function lines(){ var r=scr(); if(!r||!el.box) return; var sv=r.querySelector('.cc-lines'), cl=r.querySelector('.cc-cl');
    var c=cl.getBoundingClientRect(), b=el.box.getBoundingClientRect(), h='', at={frame:[.06,0],bg:[.5,0],effect:[.97,0]}, dy={frame:0,bg:15,effect:-20};
    [].forEach.call(r.querySelectorAll('.cc-tag'),function(t){ var q=t.getBoundingClientRect(), g=t.getAttribute('data-part'), x1=Math.round(q.left-c.left+q.width/2), y1=Math.round(q.bottom-c.top)+5,
        x2=Math.round(b.left-c.left+b.width*at[g][0]), y2=Math.round(b.top-c.top)+dy[g], ym=Math.round(y1+(Math.round(b.top-c.top)-20-y1)*.5), d='M'+x1+' '+y1+'V'+ym+'H'+x2+'V'+y2;
      h+='<g class="'+(S.part===g?'on':'')+'" data-g="'+g+'"><path class="o" d="'+d+'"/><path class="i" d="'+d+'"/><rect class="d" x="'+(x2-7)+'" y="'+(y2-7)+'" width="14" height="14"/></g>'; });
    sv.innerHTML=h; }
  var rz=0; root.addEventListener('resize',function(){ clearTimeout(rz); rz=setTimeout(function(){ if(scr()){ fit(); lines(); } },180); });

  /* opening, closing or changing the tray never rebuilds the screen: the tray pushes in, the chat and its buttons
     slide, lean into the move and settle; closing pulls it all back */
  var shutT=0;
  function kick(e,c){ e.classList.remove('lean-l','lean-r','in','out','swapin'); void e.offsetWidth; e.classList.add(c); }
  function setPart(g){ var r=scr(); if(!r) return; var was=S.part; S.part=g; clearTimeout(shutT);
    var tin=r.querySelector('.cc-tin'), cl=r.querySelector('.cc-cl');
    [].forEach.call(r.querySelectorAll('.cc-tag'),function(t){ t.classList.toggle('on',t.getAttribute('data-part')===g); });
    [].forEach.call(r.querySelectorAll('.cc-lines g'),function(n){ n.setAttribute('class',n.getAttribute('data-g')===g?'on':''); });
    if(g){ tin.innerHTML=tray(); parts(); if(!was){ r.classList.add('open'); kick(cl,'lean-l'); kick(tin,'in'); } else kick(tin,'swapin'); }
    else if(was){ r.classList.remove('open'); kick(cl,'lean-r'); kick(tin,'out'); shutT=setTimeout(function(){ if(!S.part&&tin.isConnected) tin.innerHTML=''; },460); } }

  /* ---------- picking ---------- */
  function click(e){ var go=e.target.closest('[data-goto]');
    if(go){ e.preventDefault(); var where=go.getAttribute('data-goto'); if(X.lobby){ X.lobbyTab(where); return; }   /* (the popup's own tab; it puts this screen away) */
      shut(); if(where==='shop'){ var sb=$('shopbtn'); if(sb) sb.click(); } else if(X.sideTab) X.sideTab(where,true); return; }
    var t=e.target.closest('[data-close],[data-shut],[data-part],[data-opt],[data-c],.cz-box'); if(!t) return;
    if(t.hasAttribute('data-close')){ close(); return; }
    if(t.hasAttribute('data-shut')){ setPart(''); return; }
    if(t.hasAttribute('data-part')){ var g=t.getAttribute('data-part'); setPart(S.part===g?'':g); return; }
    if(t.hasAttribute('data-c')){ setColor(t.getAttribute('data-c')); return; }
    if(t.hasAttribute('data-opt')){ var a=t.getAttribute('data-opt').split(':'); if(S[a[0]]===a[1]||!owns(a[0],a[1])) return; S[a[0]]=a[1]; worn(a[0]); save(); return; }
    S.line=(S.line+1)%LINES.length; words(); swap(); }
  function setColor(hx){ var L=look(); if(S.color===hx&&!L.classic) return; S.color=hx; if(L.classic) S.frame='plain'; worn(''); save(); }
  /* the look is on the chat at once: it flashes and lands with a small pop, and the arm of the part that changed lights up */
  function swap(){ sample.dirty=true; var b=$('czbig'); if(b&&!still){ b.classList.remove('swap'); void b.offsetWidth; b.classList.add('swap'); } }
  function worn(g){ var r=scr(); if(!r) return;
    PARTS.forEach(function(P){ var t=r.querySelector('.cc-tag[data-part="'+P[0]+'"]'), cv=t&&t.querySelector('canvas'), id=S[P[0]]; if(!cv) return; cv.setAttribute('data-id',id); t.setAttribute('aria-label',P[1]+': '+(P[2][id]&&P[2][id].name||id)); });
    if(S.part){ var sc=r.querySelector('.cc-opts'), st=sc?[sc.scrollTop,sc.scrollLeft]:null; r.querySelector('.cc-tin').innerHTML=tray(); sc=r.querySelector('.cc-opts'); if(sc&&st){ sc.scrollTop=st[0]; sc.scrollLeft=st[1]; } }
    marks(); parts(); swap();
    if(g){ var ln=r.querySelector('.cc-lines g[data-g="'+g+'"]'); if(ln){ ln.setAttribute('class',(S.part===g?'on ':'')+'zap'); setTimeout(function(){ if(ln.isConnected) ln.setAttribute('class',S.part===g?'on':''); },480); } } }
  var saveT=0;
  function said(t){ var s=$('czsaved'); if(s) s.textContent=t; }
  function save(){ clearTimeout(saveT); said(''); saveT=setTimeout(function(){ saveT=0; if(!DEMO&&typeof X.needAccount==='function'&&!X.account){ X.needAccount(save); return; }
    api.set().then(function(r){ if(saveT) return; if(r&&r.on!==undefined) stateIn(r,true); said('Saved'); }).catch(unsaved); },500); }
  /* a save the database refused must never look saved: the chat goes back to what is really stored */
  function unsaved(e){ said(String(e&&e.message||'')==='locked'?'You don’t own that look yet.':'Couldn’t save. Try again.');
    api.state().then(function(r){ if(!saveT) stateIn(r,false); }).catch(function(){}); }

  function marks(){ var r=scr(); if(!r||!el.box) return; var L=look();
    [].forEach.call(r.querySelectorAll('.cc-sw button'),function(b){ var on=!L.classic&&b.getAttribute('data-c')===S.color; b.classList.toggle('on',on); b.setAttribute('aria-checked',on?'true':'false'); });
    el.box.classList.toggle('cz-classic',L.classic);
    var pr=((BGS[L.bg]&&BGS[L.bg].padR)||0)*PXS+'px'; if(el.box.style.getPropertyValue('--padr')!==pr){ el.box.style.setProperty('--padr',pr); fit(); lines(); }
    sample.dirty=true; }
  function words(){ if(!el.box) return; el.name.textContent=me()||'you'; el.said.textContent=': '+LINES[S.line]; fit(); }

  /* ---------- drawing the big chat ---------- */
  function fit(){ if(!el.box) return; var w=Math.ceil(el.box.offsetWidth/PXS), h=Math.ceil(el.box.offsetHeight/PXS); if(!w||!h) return;
    sample.G={x:M,y:M,w:w,h:h}; sample.back.size(w+2*M,h+2*M); sample.fx.size(w+2*M,h+2*M); sample.dirty=true; }
  function run(){ if(raf||!el.box) return; raf=requestAnimationFrame(frame); }
  function frame(now){ raf=0; if(!el.box||!el.box.isConnected) return; if(!t0) t0=now; var t=still?1.7:(now-t0)/1000, L=look(), dflt=L.frame==='default', target=dflt?CLASSIC.glow:rgb(S.color), mine=rgb(S.color), moving=false, i, d;
    if(!sample.G) fit();
    if(!S.shown) S.shown=target.slice(); if(!S.shownT) S.shownT=mine.slice();
    for(i=0;i<3;i++){ d=target[i]-S.shown[i]; if(Math.abs(d)>1){ S.shown[i]+=d*(still?1:.22); moving=true; } else S.shown[i]=target[i]; }
    for(i=0;i<3;i++){ d=mine[i]-S.shownT[i]; if(Math.abs(d)>1){ S.shownT[i]+=d*(still?1:.22); moving=true; } else S.shownT[i]=mine[i]; }
    var T=tones(S.shown), TT=tones(S.shownT);   /* T: the chat's glow (lilac on Default); TT: always your colour */
    if(sample.G){
      if(moving||sample.dirty){ var B=sample.back.B; B.clear(); paint(B,sample.G,{frame:L.frame,bg:L.bg},dflt?TT:T); sample.back.show(); sample.dirty=false;
        el.name.style.color=dflt?CLASSIC.name:hex(T.name); sample.back.cv.style.filter='drop-shadow(0 0 16px rgba('+Math.round(T.c[0])+','+Math.round(T.c[1])+','+Math.round(T.c[2])+',.55))'; }
      var F=sample.fx.B; F.clear(); if(!L.classic) (FX[L.effect]||FX.none).draw(F,sample.G,dflt?TT:T,t); sample.fx.show(); }
    if(!still&&now-partsAt>90&&!document.hidden){ partsAt=now; parts(2.3+t); }   /* (the effects in the buttons and the tray move too) */
    if(!still||moving) run(); }

  /* ---------- the database's answer ---------- */
  function stateIn(r,quiet){ r=r&&r.length?r[0]:r; var was=S.on; S.on=!!(r&&r.on); S.got=true;
    if(!S.on){ draw(); return; }
    if(!quiet||!was){ if(/^#[0-9a-f]{6}$/i.test(r.color||'')) S.color=r.color.toLowerCase(); S.frame=FRAMES[r.frame]?r.frame:'default'; S.bg=BGS[r.bg]?r.bg:'plain'; S.effect=FX[r.effect]?r.effect:'none'; }
    S.all=!!r.all; S.owned={}; (r.owned||[]).forEach(function(k){ S.owned[k]=1; });
    if(!pop()) return;
    if(!scr()) draw(); else if(!quiet||!was) worn(''); }
  function poll(){ if(saveT) return; api.state().then(function(r){ failed=false; stateIn(r,S.on); }).catch(function(){ failed=true; if(pop()&&!S.on) draw(); }); }

  /* put on a look you just got (the free box: Mott 2026-12-19, new players took a look and never wore it). Only that
     part changes; the rest of your chatbox stays as stored. */
  function wear(item){ var a=String(item||'').split(':'), g=a[0], id=a[1]||'';
    if(!/^(frame|bg|effect)$/.test(g)||!setOf(g)[id]) return Promise.resolve(null);
    S.owned[g+':'+id]=1; clearTimeout(saveT); saveT=0;
    return api.state().then(function(r){ stateIn(r,false); if(!S.on) return null; S.owned[g+':'+id]=1; S[g]=id; return api.set(); })
      .then(function(r){ if(r&&r.on!==undefined) stateIn(r,false); else if(pop()&&scr()) worn(g); return r; }); }
  root.CDCUSTOM={S:S,poll:poll,open:open,shut:shut,wear:wear,ENGINE:ENGINE};
  poll(); setInterval(function(){ if(!document.hidden&&(!S.on||!pop())) poll(); },90000);
  function who(){ return me()+'|'+signedIn(); }
  var wasMe=who(), early=0; setInterval(function(){ var n=who(); if(n!==wasMe){ wasMe=n; early=0; S.on=false; S.got=false; S.shown=null; S.shownT=null; if(pop()) draw(); poll(); } else if(signedIn()&&!S.on&&early<6&&!document.hidden){ early++; poll(); } },5000);
})(typeof window!=='undefined'?window:this);
