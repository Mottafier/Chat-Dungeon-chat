/* Builds a creature from its design's "parts" (the same cubes, spheres, cylinders and cones the game builds it from).
   The game is Unity (left-handed, y up, facing +z); here x is mirrored so the model keeps its left and right and faces +z. */
(function(root){
  function build(THREE,parts){ var g=new THREE.Group(), geo={cube:new THREE.BoxGeometry(1,1,1),sphere:new THREE.SphereGeometry(0.5,14,10),cylinder:new THREE.CylinderGeometry(0.5,0.5,2,14),cone:new THREE.ConeGeometry(0.5,1,14)}, D=Math.PI/180;
    (parts||[]).forEach(function(p){ var c=p.color||{r:1,g:1,b:1}, a=p.alpha==null?1:p.alpha, eye=p.role==='eye';
      var m=new THREE.Mesh(geo[p.shape]||geo.cube, eye?new THREE.MeshBasicMaterial({color:new THREE.Color(c.r,c.g,c.b)}):new THREE.MeshLambertMaterial({color:new THREE.Color(c.r,c.g,c.b),transparent:a<1,opacity:a}));
      var P=p.position||{}, R=p.rotation||{}, S=p.scale||{};
      m.position.set(-(P.x||0),P.y||0,P.z||0); m.rotation.set((R.x||0)*D,-(R.y||0)*D,-(R.z||0)*D,'YXZ'); m.scale.set(S.x==null?1:S.x,S.y==null?1:S.y,S.z==null?1:S.z); g.add(m); });
    var b=new THREE.Box3().setFromObject(g), sz=b.getSize(new THREE.Vector3()), ce=b.getCenter(new THREE.Vector3()), k=1/Math.max(sz.x,sz.y,sz.z,0.001);
    g.children.forEach(function(m){ m.position.x-=ce.x; m.position.y-=b.min.y; m.position.z-=ce.z; });
    var o=new THREE.Group(); o.add(g); g.scale.setScalar(k); o.userData={w:sz.x*k,h:sz.y*k,d:sz.z*k}; return o; }
  function lights(THREE,scene){ scene.add(new THREE.AmbientLight(0xffffff,0.62)); var d=new THREE.DirectionalLight(0xffffff,0.75); d.position.set(-1.5,2.5,3); scene.add(d); var r=new THREE.DirectionalLight(0xffb070,0.25); r.position.set(2,0.5,-2); scene.add(r); }
  /* a square orthographic view that fits the creature standing on y=0 */
  function camera(THREE,o,pad){ var u=o.userData, half=Math.max(u.h, Math.hypot(u.w,u.d))/2*(pad||1.12), c=new THREE.OrthographicCamera(-half,half,half,-half,0.1,50);
    c.position.set(0,u.h/2+1.1,6); c.lookAt(0,u.h/2,0); return c; }
  /* three.js, fetched once, the first time a page wants a creature */
  var lib=null;
  function ready(){ if(!lib) lib=root.THREE?Promise.resolve():new Promise(function(ok,no){ var s=document.createElement('script'); s.src='/three.min.js'; s.onload=function(){ root.THREE?ok():no(new Error('no three')); }; s.onerror=no; document.head.appendChild(s); });
    return lib; }
  function ok(parts){ return Array.isArray(parts)&&parts.length>0&&parts.length<=400&&parts.every(function(p){ return p&&typeof p==='object'; }); }
  /* The creature standing in a box (el), alive: it breathes gently and turns slowly on the spot. Call after ready().
     Answers a function that stops it, or null where 3D can't run (the caller keeps its picture then). */
  function stand(el,parts){ var T=root.THREE, cv=document.createElement('canvas'), r;
    try{ r=new T.WebGLRenderer({canvas:cv,alpha:true,antialias:true}); }catch(e){ return null; }
    var sc=new T.Scene(); lights(T,sc); var o=build(T,parts), u=o.userData, V=Math.max(u.h*1.2,Math.hypot(u.w,u.d)*1.12), cam=new T.OrthographicCamera(-V/2,V/2,V/2,-V/2,0.1,50);
    cam.position.set(0,u.h/2+1.2,6); cam.lookAt(0,u.h/2-0.02*V,0);
    var piv=new T.Group(); piv.add(o); sc.add(piv); cv.style.cssText='display:block;width:100%;height:100%'; el.appendChild(cv);
    function size(){ var s=Math.max(40,Math.min(el.clientWidth,el.clientHeight)); r.setPixelRatio(Math.min(2,root.devicePixelRatio||1)); r.setSize(s,s,false); cv.style.width=s+'px'; cv.style.height=s+'px'; }
    size(); root.addEventListener('resize',size);
    var t0=performance.now(), on=true;
    (function f(now){ if(!on) return; var t=(now-t0)/1000, b=Math.sin(t*1.9);
      piv.scale.set(1-0.012*b,1+0.022*b,1-0.012*b); piv.rotation.y=-0.5+t*0.45; r.render(sc,cam); requestAnimationFrame(f); })(t0);
    return function(){ on=false; root.removeEventListener('resize',size); try{ r.dispose(); if(r.forceContextLoss) r.forceContextLoss(); }catch(e){} cv.remove(); }; }
  root.CDMODEL={build:build,lights:lights,camera:camera,ready:ready,ok:ok,stand:stand};
})(window);
