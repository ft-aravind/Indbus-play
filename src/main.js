import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import './style.css';

const app = document.querySelector('#app');
const loading = document.querySelector('#loading');
const hud = document.querySelector('#hud');
const speedReadout = document.querySelector('#speed');
const status = document.querySelector('#status');
const pauseScreen = document.querySelector('#pause-screen');
const errorScreen = document.querySelector('#error');

try {
  await RAPIER.init();
  startGame();
} catch (error) {
  document.querySelector('#error-message').textContent = error?.message || 'A required 3D component did not load.';
  errorScreen.classList.remove('hidden');
  loading.classList.add('hidden');
}

function startGame() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bc7d0);
  scene.fog = new THREE.Fog(0x9bc7d0, 75, 260);

  const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 500);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  app.prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xd8f2ff, 0x38523b, 2.0));
  const sun = new THREE.DirectionalLight(0xffedcf, 2.3);
  sun.position.set(-35, 65, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun);

  const mat = (color, roughness=0.9) => new THREE.MeshStandardMaterial({ color, roughness });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600,600), mat(0x47764b));
  ground.rotation.x = -Math.PI/2; ground.position.y = -0.16; ground.receiveShadow = true; scene.add(ground);

  // A broad two-lane road, dashed centre line and roadside shoulders.
  const road = new THREE.Mesh(new THREE.PlaneGeometry(15,420), mat(0x30383a));
  road.rotation.x = -Math.PI/2; road.position.y = -0.08; road.receiveShadow = true; scene.add(road);
  for (const x of [-7.8,7.8]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(.35,.12,420), mat(0xb9b7a8));
    edge.position.set(x,-.02,0); scene.add(edge);
  }
  for(let z=-200;z<210;z+=12){
    const dash = new THREE.Mesh(new THREE.BoxGeometry(.16,.035,5), mat(0xe6d9a4));
    dash.position.set(0,.015,z); scene.add(dash);
  }

  // Tropical roadside scenery built from lightweight primitives.
  const trunkMat=mat(0x725038), leafMat=mat(0x17613b), crownMat=mat(0x24764a);
  function palm(x,z,scale=1){
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16*scale,.25*scale,5.2*scale,7),trunkMat);
    trunk.position.set(x,2.5*scale,z); trunk.rotation.z=.08; trunk.castShadow=true; scene.add(trunk);
    const crown=new THREE.Group(); crown.position.set(x,5.1*scale,z);
    for(let i=0;i<9;i++){
      const a=i*Math.PI*2/9;
      const leaf=new THREE.Mesh(new THREE.ConeGeometry(.34*scale,3.5*scale,5),leafMat);
      leaf.position.set(Math.cos(a)*1.15*scale,-.15*scale,Math.sin(a)*1.15*scale);
      leaf.rotation.z=-Math.cos(a)*.9; leaf.rotation.x=Math.sin(a)*.9; crown.add(leaf);
    }
    const centre=new THREE.Mesh(new THREE.SphereGeometry(.55*scale,8,6),crownMat); crown.add(centre); scene.add(crown);
  }
  function house(x,z,color){
    const g=new THREE.Group();
    const body=new THREE.Mesh(new THREE.BoxGeometry(6,3.4,5),mat(color)); body.position.y=1.7; body.castShadow=true; g.add(body);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(4.4,1.8,4),mat(0x754336)); roof.position.y=4.1; roof.rotation.y=Math.PI/4; g.add(roof);
    const door=new THREE.Mesh(new THREE.BoxGeometry(.9,1.8,.08),mat(0x493329)); door.position.set(0,.9,2.55); g.add(door);
    g.position.set(x,0,z); scene.add(g);
  }
  for(let z=-190;z<200;z+=19){
    palm(-13-(Math.sin(z)*2),z,0.8+Math.abs(Math.sin(z*.1))*.35);
    palm(14+(Math.cos(z)*2),z+7,0.75+Math.abs(Math.cos(z*.12))*.4);
    if(z%38===0){house(-23,z,0xd6b88a);house(23,z-12,0xc8d4bd);}
  }

  // Rapier rigid-body chassis with a visual Indian intercity bus body.
  const world = new RAPIER.World({x:0,y:-9.81,z:0});
  const floorBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.03,0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(300,.1,300),floorBody);
  const chassis = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,.92,0).setLinearDamping(1.8).setAngularDamping(5).lockRotations());
  chassis.setEnabledTranslations(true,true,true);
  // Keep the chassis at a fixed ride height; the game controls horizontal motion directly.
  chassis.setGravityScale(0,true);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.18,.85,3.5).setMass(12500).setFriction(1.1),chassis);

  const bus = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.35,2.35,7),mat(0xe9e7dc,.48));
  body.position.y=1.45; body.castShadow=true; bus.add(body);
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.38,.48,7.02),mat(0x176b49,.55)); lower.position.y=.45; bus.add(lower);
  const windowMat=new THREE.MeshStandardMaterial({color:0x18313b,metalness:.2,roughness:.22});
  for(let z=-2.7;z<=2.71;z+=.92){
    const w=new THREE.Mesh(new THREE.BoxGeometry(2.365,1.05,.76),windowMat);
    w.position.set(0,2.12,z); bus.add(w);
  }
  const frontGlass=new THREE.Mesh(new THREE.BoxGeometry(2.1,.9,.05),windowMat); frontGlass.position.set(0,2.12,3.53); bus.add(frontGlass);
  const bumper=new THREE.Mesh(new THREE.BoxGeometry(2.4,.22,.18),mat(0x202728)); bumper.position.set(0,.35,3.55); bus.add(bumper);
  const headMat=new THREE.MeshStandardMaterial({color:0xffefbd,emissive:0x5c4a18});
  for(const x of [-.82,.82]){const lamp=new THREE.Mesh(new THREE.BoxGeometry(.34,.2,.08),headMat);lamp.position.set(x,.72,3.58);bus.add(lamp);}
  const wheelMat=mat(0x15191b);
  for(const x of [-1.18,1.18]) for(const z of [-2.25,2.25]){
    const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.25,16),wheelMat);
    wheel.rotation.z=Math.PI/2; wheel.position.set(x,.52,z); bus.add(wheel);
  }
  scene.add(bus);

  // Roadside boundary colliders keep the bus on the drivable road.
  for(const x of [-8.6,8.6]){
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,.5,0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(.25,.8,220),rb);
  }

  const keys={left:false,right:false,accelerate:false,brake:false,reverse:false};
  let paused=false, cockpit=false, steer=0, speed=0, heading=0;
  const setControl=(name,value)=>{keys[name]=value;};
  addEventListener('keydown',e=>{
    const map={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'accelerate',w:'accelerate',ArrowDown:'brake',s:'brake',x:'reverse'};
    if(map[e.key]){e.preventDefault();setControl(map[e.key],true);}
    if(e.key.toLowerCase()==='c')toggleCamera();
    if(e.key==='Escape')togglePause();
  });
  addEventListener('keyup',e=>{
    const map={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'accelerate',w:'accelerate',ArrowDown:'brake',s:'brake',x:'reverse'};
    if(map[e.key])setControl(map[e.key],false);
  });
  addEventListener('blur',()=>Object.keys(keys).forEach(name=>setControl(name,false)));
  document.querySelectorAll('[data-control]').forEach(button=>{
    const name=button.dataset.control;
    const down=e=>{e.preventDefault();button.setPointerCapture?.(e.pointerId);setControl(name,true);};
    const up=e=>{e.preventDefault();setControl(name,false);};
    button.addEventListener('pointerdown',down);
    button.addEventListener('pointerup',up);
    button.addEventListener('pointercancel',up);
    button.addEventListener('lostpointercapture',up);
    button.addEventListener('contextmenu',e=>e.preventDefault());
  });
  function toggleCamera(){cockpit=!cockpit;document.querySelector('#camera').textContent=cockpit?'CHASE':'COCKPIT';}
  function togglePause(){paused=!paused;pauseScreen.classList.toggle('hidden',!paused);status.textContent=paused?'GAME PAUSED':'FREE DRIVE';}
  document.querySelector('#camera').addEventListener('click',toggleCamera);
  document.querySelector('#pause').addEventListener('click',togglePause);
  document.querySelector('#resume').addEventListener('click',togglePause);

  const clock=new THREE.Clock();
  const forward=new THREE.Vector3();
  function frame(){
    requestAnimationFrame(frame);
    const dt=Math.min(clock.getDelta(),.04);
    if(!paused){
      const throttle=keys.accelerate?1:0;
      const braking=keys.brake?1:0;
      const reversing=keys.reverse?1:0;
      const velocity=chassis.linvel();
      if(braking) speed += (speed>0?-13: speed<0?13:0)*dt;
      else if(throttle) speed += (speed<0?18:7)*dt;
      else if(reversing) speed -= (speed>0?18:4.5)*dt;
      else speed *= Math.max(0,1-0.75*dt);
      speed=THREE.MathUtils.clamp(speed,-5,25);
      if(Math.abs(speed)<.08)speed=0;
      const steerInput=(keys.left?1:0)-(keys.right?1:0);
      steer=THREE.MathUtils.damp(steer,steerInput,5.5,dt);
      heading -= steer * Math.min(Math.abs(speed)/8,1) * 0.72 * dt * (speed>=0?1:-1);
      const forwardX=Math.sin(heading), forwardZ=-Math.cos(heading);
      chassis.setLinvel({x:forwardX*speed,y:0,z:forwardZ*speed},true);
      world.timestep=dt;world.step();
      const p=chassis.translation();
      const stableX=THREE.MathUtils.clamp(p.x,-6.7,6.7);
      chassis.setTranslation({x:stableX,y:.92,z:p.z},true);
      bus.position.set(stableX,-.06,p.z);
      bus.rotation.y=Math.PI-heading;
      forward.set(forwardX,0,forwardZ);
      if(cockpit){
        camera.position.set(p.x-forwardX*1.25,p.y+2.55,p.z-forwardZ*1.25);
        camera.lookAt(p.x+forwardX*18,p.y+1.9,p.z+forwardZ*18);
      }else{
        const desired=new THREE.Vector3(p.x-forwardX*12,p.y+6.8,p.z-forwardZ*12);
        camera.position.lerp(desired,.12);
        camera.lookAt(p.x+forwardX*7,p.y+1.1,p.z+forwardZ*7);
      }
      speedReadout.textContent=String(Math.round(Math.abs(speed)*3.6));
    }
    renderer.render(scene,camera);
  }
  function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));}
  addEventListener('resize',resize);
  loading.classList.add('hidden');hud.classList.remove('hidden');
  status.textContent='FREE DRIVE • KERALA ROUTE';
  frame();
}
