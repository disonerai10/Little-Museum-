/* secret.js: hidden puzzle. Press the four glowing wall buttons (one at each corner, near the
   pillars) with E. When all four are pressed, a staircase opens in the centre of the room and
   leads down to an empty, lit basement.

   Hook-up (in script.js):
     1. After the museum is built:   Secret.build(S, {halfW: w/2, halfD: d/2});  (done)
     2. Every frame:                 Secret.update(pos.x, pos.z, dt);            (done)
     3. Where the player's height is set: pos.y = Secret.groundAt(pos.x, pos.z); (done)
     4. In the E-key handler:        if (Secret.press(pos.x, pos.z)) {}          (done)
   Needs globals: THREE, toast(). */
const Secret=(()=>{
  const C={pillarH:3.2,stairW:2.2,steps:8,riser:.4,tread:.5,basementDepth:3.2,btnH:1.4,btnR:.28,reach:2.2};
  let root=null,halfW=6,halfD=6,buttons=[],pressedCount=0,opened=false;
  let stairs=null,basement=null,hatch=null,sign=null,signT=0,roomFloor=null,holeMeshes=[];

  const stairLen=()=>C.steps*C.tread;
  // Basement centre sits just past the bottom step, so the stairs lead straight into it.
  const basementZ=()=>stairLen()/2+halfD;

  function makeSignMaterial(text){
    const c=document.createElement('canvas');c.width=512;c.height=128;
    const g=c.getContext('2d');
    g.fillStyle='rgba(255,250,247,.95)';g.beginPath();g.roundRect(8,8,496,112,30);g.fill();
    g.font='600 40px Quicksand, sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='#d9668f';g.fillText(text,256,64,480);
    return new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false});
  }
  function showSign(text,x,z,ms=2600){
    if(!sign)return;
    if(sign.material.map)sign.material.map.dispose();
    sign.material=makeSignMaterial(text);
    sign.position.set(x,C.pillarH*.8,z);sign.visible=true;signT=ms/1000;
  }

  function build(scene,size){
    if(root)scene.remove(root);
    halfW=size.halfW;halfD=size.halfD;pressedCount=0;opened=false;buttons=[];roomFloor=size.floor||null;holeMeshes=[];
    root=new THREE.Group();scene.add(root);

    const stone=new THREE.MeshLambertMaterial({color:0xeadbe3});
    const pillarGeo=new THREE.CylinderGeometry(.35,.4,C.pillarH,12);
    const btnGeo=new THREE.SphereGeometry(C.btnR,16,12);
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];

    corners.forEach(([sx,sz])=>{
      const px=sx*(halfW-1.2),pz=sz*(halfD-1.2);
      const pillar=new THREE.Mesh(pillarGeo,stone);
      pillar.position.set(px,C.pillarH/2,pz);root.add(pillar);

      // Button on the wall beside the pillar, glowing pink until pressed.
      const bx=sx*(halfW-1.9),bz=sz*(halfD-1.9);
      const mat=new THREE.MeshBasicMaterial({color:0xff7fb0});
      const mesh=new THREE.Mesh(btnGeo,mat);
      mesh.position.set(bx,C.btnH,bz);root.add(mesh);
      buttons.push({x:bx,z:bz,mesh,mat,done:false});
    });

    // Staircase: slabs descending toward +z, hidden until the puzzle is solved.
    const L=stairLen();
    stairs=new THREE.Group();stairs.visible=false;root.add(stairs);
    const slabGeo=new THREE.BoxGeometry(C.stairW,.1,C.tread);
    const slabMat=new THREE.MeshLambertMaterial({color:0xb08a6a});
    for(let k=0;k<C.steps;k++){
      const slab=new THREE.Mesh(slabGeo,slabMat);
      slab.position.set(0,-(k+1)*C.riser,-L/2+k*C.tread+C.tread/2);
      stairs.add(slab);
    }

    // Basement: same size as the room, empty, with warm lights.
    const BZ=basementZ();
    basement=new THREE.Group();basement.visible=false;root.add(basement);
    const bFloor=new THREE.Mesh(new THREE.PlaneGeometry(halfW*2,halfD*2),new THREE.MeshLambertMaterial({color:0x8a6a55}));
    bFloor.rotation.x=-Math.PI/2;bFloor.position.set(0,-C.basementDepth,BZ);basement.add(bFloor);
    const ceilingMat=new THREE.MeshBasicMaterial({color:0xfff1c9});
    for(const [x,z] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]]){
      const lx=x*halfW,lz=BZ+z*halfD*2;
      const panel=new THREE.Mesh(new THREE.PlaneGeometry(2,2),ceilingMat);
      panel.rotation.x=Math.PI/2;panel.position.set(lx,-C.basementDepth+3,lz);basement.add(panel);
      const pl=new THREE.PointLight(0xffe2b0,1.1,halfW*1.2);
      pl.position.set(lx,-C.basementDepth+2.5,lz);basement.add(pl);
    }

    // Hatch: looks like floor until solved, then disappears to reveal the stairs.
    hatch=new THREE.Mesh(new THREE.PlaneGeometry(C.stairW,L),new THREE.MeshLambertMaterial({color:0xc9955f}));
    hatch.rotation.x=-Math.PI/2;hatch.position.set(0,.03,0);root.add(hatch);

    sign=new THREE.Sprite(makeSignMaterial(''));
    sign.scale.set(2.4,.6,1);sign.visible=false;root.add(sign);
  }

  // Replace the solid room floor with pieces that leave an opening for the stairs and the basement.
  function cutFloor(){
    if(!roomFloor||!root)return;
    roomFloor.visible=false;
    const L=stairLen(),sw=C.stairW/2,mat=roomFloor.material;
    const piece=(x0,x1,z0,z1)=>{
      const m=new THREE.Mesh(new THREE.PlaneGeometry(x1-x0,z1-z0),mat);
      m.rotation.x=-Math.PI/2;m.position.set((x0+x1)/2,0,(z0+z1)/2);
      root.add(m);holeMeshes.push(m);
    };
    piece(-halfW,halfW,-halfD,-L/2);      // back of the room, behind the stairs
    piece(-halfW,-sw,-L/2,L/2);           // left of the stairs
    piece(sw,halfW,-L/2,L/2);             // right of the stairs
  }

  // Furthest z the player may walk to once the basement is open.
  function maxZ(){return basementZ()+halfD-.8}

  function open(){
    opened=true;
    if(hatch)hatch.visible=false;
    cutFloor();
    if(stairs)stairs.visible=true;
    if(basement)basement.visible=true;
    toast('The floor is opening... a staircase appeared 🕯️');
    showSign('A hidden way down ✨',0,0,4000);
  }

  // Call when the player presses E. Returns true if a button was pressed, so other E actions are skipped.
  function press(x,z){
    if(opened)return false;
    let best=null,bd=C.reach;
    buttons.forEach(b=>{
      if(b.done)return;
      const d=Math.hypot(x-b.x,z-b.z);
      if(d<bd){bd=d;best=b}
    });
    if(!best)return false;
    best.done=true;pressedCount++;
    best.mat.color.set(0xffffff);
    showSign(`${pressedCount} of 4 ✨`,best.x,best.z);
    toast(`Button ${pressedCount} of 4 pressed 💗`);
    if(pressedCount===4)open();
    return true;
  }

  // Called every frame: only handles the message timer now.
  function update(x,z,dt){
    if(signT>0){signT-=dt;if(signT<=0&&sign)sign.visible=false}
  }

  // Ground height at a point: 0 on the floor, down the steps, and -basementDepth in the basement.
  function inBasement(x,z){
    return Math.abs(x)<halfW&&Math.abs(z-basementZ())<halfD;
  }
  function groundAt(x,z){
    if(!opened)return 0;
    const L=stairLen();
    if(Math.abs(x)>C.stairW/2)return inBasement(x,z)?-C.basementDepth:0;
    if(z>=-L/2&&z<L/2){
      const k=Math.min(C.steps-1,Math.floor((z+L/2)/C.tread));
      return -(k+1)*C.riser;
    }
    if(inBasement(x,z))return -C.basementDepth;
    return 0;
  }

  function holeRect(){
    const L=stairLen();
    return {x0:-C.stairW/2,x1:C.stairW/2,z0:-L/2,z1:L/2};
  }

  return{build,update,press,groundAt,inBasement,holeRect,maxZ,get opened(){return opened}};
})();
