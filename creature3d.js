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
  root.CDMODEL={build:build,lights:lights,camera:camera};
})(window);
