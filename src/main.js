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
  scene.fog = new THREE.Fog(0x9bc7d0, 120, 520);

  const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 1000);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  app.prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xd8efff, 0x40523a, 1.65));
  const sun = new THREE.DirectionalLight(0xffe5bd, 2.8);
  sun.position.set(-42, 72, 32);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.camera.left = -42; sun.shadow.camera.right = 42;
  sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 150;
  sun.shadow.bias = -0.00025;
  scene.add(sun);

  // Fine surface grain is shared across solid scenery materials for a less plastic finish.
  function makeSurfaceGrain(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    const pixels=ctx.createImageData(256,256);
    let seed=941;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<pixels.data.length;i+=4){
      const value=105+Math.floor(rand()*115);
      pixels.data[i]=value;pixels.data[i+1]=value;pixels.data[i+2]=value;pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    const texture=new THREE.CanvasTexture(canvas);
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.repeat.set(2,2);
    texture.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),4);
    return texture;
  }
  const surfaceGrain=makeSurfaceGrain();
  const mat = (color, roughness=0.9) => new THREE.MeshStandardMaterial({ color, roughness, bumpMap:surfaceGrain, bumpScale:0.035 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900,900), mat(0x557b4d));
  ground.rotation.x = -Math.PI/2; ground.position.y = -0.16; ground.receiveShadow = true; scene.add(ground);

  // Lightweight world-space collision proxies must exist before map scenery is created.
  const sceneryObstacles=[];
  const addObstacle=(x,z,radius)=>sceneryObstacles.push({x,z,radius});

  // Layered green hill silhouettes give the route a Kerala countryside horizon.
  const hillMatA = mat(0x426b4b), hillMatB = mat(0x527b55);
  for (let i=0;i<18;i++) {
    const side = i%2===0 ? -1 : 1;
    const z = -205 + Math.floor(i/2)*24;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1,18,12), i%3===0?hillMatA:hillMatB);
    hill.scale.set(18+(i%4)*4, 10+(i%3)*3, 30+(i%5)*5);
    hill.position.set(side*(43+(i%3)*8), -2, z);
    hill.receiveShadow = true; scene.add(hill);
    addObstacle(hill.position.x,z,Math.max(hill.scale.x,hill.scale.z)*.78);
  }

  const trunkMat=mat(0x725038), leafMat=mat(0x17613b), crownMat=mat(0x24764a);

  // Reusable procedural surface textures keep the road and soil from looking flat.
  function speckleTexture(base, fleck, count=1800) {
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d'); ctx.fillStyle=base; ctx.fillRect(0,0,256,256);
    let seed=173;
    const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<count;i++){
      ctx.globalAlpha=.08+rand()*.2; ctx.fillStyle=fleck;
      const s=.5+rand()*2.2; ctx.fillRect(rand()*256,rand()*256,s,s);
    }
    ctx.globalAlpha=1;
    const tex=new THREE.CanvasTexture(canvas);
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.colorSpace=THREE.SRGBColorSpace;
    tex.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
    return tex;
  }
  const asphalt = new THREE.MeshStandardMaterial({color:0x777b7b,map:speckleTexture('#343a3b','#a3a5a0',2600),roughness:1,bumpMap:surfaceGrain,bumpScale:.045});
  const soil = new THREE.MeshStandardMaterial({color:0x8b8b67,map:speckleTexture('#647a4e','#c1a875',1300),roughness:1,bumpMap:surfaceGrain,bumpScale:.06});

  // A broad two-lane road, dashed centre line and roadside shoulders.
  const road = new THREE.Mesh(new THREE.PlaneGeometry(15,800), asphalt);
  road.rotation.x = -Math.PI/2; road.position.y = -0.075; road.receiveShadow = true; scene.add(road);
  for (const x of [-8.05,8.05]) {
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(1.1,.1,800), soil);
    shoulder.position.set(x,-.105,0); shoulder.receiveShadow=true; scene.add(shoulder);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(.22,.12,800), mat(0xd4d0bd));
    edge.position.set(x,-.015,0); edge.castShadow=true; scene.add(edge);
    const line = new THREE.Mesh(new THREE.BoxGeometry(.12,.025,800), mat(0xf0ead1));
    line.position.set(x+(x<0?.62:-.62),-.005,0); scene.add(line);
  }
  for(let z=-395;z<405;z+=12){
    const dash = new THREE.Mesh(new THREE.BoxGeometry(.16,.04,5.5), mat(0xf0dfaa));
    dash.position.set(0,.012,z); scene.add(dash);
  }
  // Connected side roads and town junctions turn the straight demo route into a small driveable network.
  const junctions=[-132,-48,52,148];
  for(const z of junctions){
    const sideRoad=new THREE.Mesh(new THREE.PlaneGeometry(86,10),asphalt);
    sideRoad.rotation.x=-Math.PI/2;sideRoad.position.set(0,-.068,z);sideRoad.receiveShadow=true;scene.add(sideRoad);
    for(const x of [-41,-31,-21,-11,11,21,31,41]){
      const edgeDash=new THREE.Mesh(new THREE.BoxGeometry(5,.025,.13),mat(0xe9e3cf));
      edgeDash.position.set(x,-.005,z);scene.add(edgeDash);
    }
    const junctionMark=new THREE.Mesh(new THREE.BoxGeometry(15,.026,.16),mat(0xe9e3cf));
    junctionMark.position.set(0,.004,z+5.4);scene.add(junctionMark);
    // Broad paved shoulders make the junction transitions read as connected asphalt.
    for(const side of [-1,1]){
      const verge=new THREE.Mesh(new THREE.BoxGeometry(86,.08,1.1),soil);
      verge.position.set(0,-.11,z+side*5.65);scene.add(verge);
    }
  }
  // Small town square and connecting loop road around the central junction.
  const townLoop=new THREE.Mesh(new THREE.PlaneGeometry(54,34),asphalt);
  townLoop.rotation.x=-Math.PI/2;townLoop.position.set(25,-.064,52);townLoop.receiveShadow=true;scene.add(townLoop);
  for(const x of [1,49]){
    const curb=new THREE.Mesh(new THREE.BoxGeometry(.35,.16,34),mat(0xbab8aa));
    curb.position.set(x,-.015,52);scene.add(curb);
  }
  // Lane guides on the branch roads.
  for(const z of junctions){
    for(let x=-39;x<40;x+=13){
      const dash=new THREE.Mesh(new THREE.BoxGeometry(5,.025,.12),mat(0xe9dfbd));
      dash.position.set(x,.006,z);scene.add(dash);
    }
  }

  // Expanded town network: parallel collector roads and additional cross-streets.
  // These roads create a larger connected district on both sides of the central highway.
  const collectorXs=[-30,30];
  for(const x of collectorXs){
    const collector=new THREE.Mesh(new THREE.PlaneGeometry(10,800),asphalt);
    collector.rotation.x=-Math.PI/2;collector.position.set(x,-.068,0);collector.receiveShadow=true;scene.add(collector);
    for(const side of [-1,1]){
      const edge=new THREE.Mesh(new THREE.BoxGeometry(.14,.025,800),mat(0xe8e1ca));
      edge.position.set(x+side*4.35,.006,0);scene.add(edge);
    }
    for(let z=-390;z<400;z+=18){
      const dash=new THREE.Mesh(new THREE.BoxGeometry(.13,.025,7),mat(0xe8dfc6));
      dash.position.set(x,.008,z);scene.add(dash);
    }
  }
  // New links join the collectors to the existing main-road cross streets.
  const extendedCrossStreets=[-190,-100,0,100,190];
  for(const z of extendedCrossStreets){
    const cross=new THREE.Mesh(new THREE.PlaneGeometry(70,9),asphalt);
    cross.rotation.x=-Math.PI/2;cross.position.set(0,-.067,z);cross.receiveShadow=true;scene.add(cross);
    for(const side of [-1,1]){
      const verge=new THREE.Mesh(new THREE.BoxGeometry(70,.07,.9),soil);
      verge.position.set(0,-.115,z+side*4.95);scene.add(verge);
    }
    for(let x=-32;x<=32;x+=12){
      const dash=new THREE.Mesh(new THREE.BoxGeometry(5,.025,.12),mat(0xe9e3cf));
      dash.position.set(x,.008,z);scene.add(dash);
    }
  }
  // Connected residential lanes branch from the collector roads to widen the driveable district.
  const residentialLinks=[-150,-70,30,120];
  for(const z of residentialLinks){
    for(const side of [-1,1]){
      const link=new THREE.Mesh(new THREE.PlaneGeometry(24,7),asphalt);
      link.rotation.x=-Math.PI/2;link.position.set(side*42,-.066,z);link.receiveShadow=true;scene.add(link);
      const verge=new THREE.Mesh(new THREE.BoxGeometry(24,.07,.8),soil);
      verge.position.set(side*42,-.115,z+4);scene.add(verge);
    }
  }
  // Extend the town fabric with clustered homes, shops, palms and utility poles.
  const townPalette=[0xd7b995,0xc6d2b9,0xd8c8a5,0xb9c9c5,0xe0bca1];
  for(let z=-185;z<=185;z+=37){
    house(-46,z,townPalette[(z+185)/37%townPalette.length|0],z%74===0);
    house(46,z+16,townPalette[(z+185)/37%townPalette.length|0],z%74!==0);
    palm(-56,z+12,.8);
    palm(56,z-8,.85);
    if(z%74===0){streetLight(-37,z+9);streetLight(37,z-9);powerPole(-52,z-15);powerPole(52,z+20);}
  }
  // A larger open green and market square gives the central town a recognizable landmark.
  const marketSquare=new THREE.Mesh(new THREE.PlaneGeometry(24,18),mat(0x879078));
  marketSquare.rotation.x=-Math.PI/2;marketSquare.position.set(43,-.055,52);marketSquare.receiveShadow=true;scene.add(marketSquare);
  for(const x of [34,52]) for(const z of [44,60]){
    const treeTrunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.24,2.4,7),trunkMat);
    treeTrunk.position.set(x,1.15,z);scene.add(treeTrunk);
    const treeTop=new THREE.Mesh(new THREE.SphereGeometry(1.5,10,8),crownMat);
    treeTop.position.set(x,2.9,z);treeTop.castShadow=true;scene.add(treeTop);
    addObstacle(x,z,1.25);
  }

  // Large outer map: a connected grid of town avenues and district roads.
  const outerRoadXs=[-250,-180,-110,110,180,250];
  const outerRoadZs=[-330,-250,-170,170,250,330];
  for(const x of outerRoadXs){
    const avenue=new THREE.Mesh(new THREE.PlaneGeometry(10,720),asphalt);
    avenue.rotation.x=-Math.PI/2;avenue.position.set(x,-.069,0);avenue.receiveShadow=true;scene.add(avenue);
    for(const side of [-1,1]){
      const line=new THREE.Mesh(new THREE.BoxGeometry(.13,.025,720),mat(0xe6dfca));
      line.position.set(x+side*4.3,.006,0);scene.add(line);
    }
  }
  for(const z of outerRoadZs){
    const avenue=new THREE.Mesh(new THREE.PlaneGeometry(520,10),asphalt);
    avenue.rotation.x=-Math.PI/2;avenue.position.set(0,-.069,z);avenue.receiveShadow=true;scene.add(avenue);
    for(const side of [-1,1]){
      const line=new THREE.Mesh(new THREE.BoxGeometry(520,.025,.13),mat(0xe6dfca));
      line.position.set(0,.006,z+side*4.3);scene.add(line);
    }
    for(let x=-250;x<=250;x+=28){
      const dash=new THREE.Mesh(new THREE.BoxGeometry(8,.025,.13),mat(0xe9dfbd));
      dash.position.set(x,.008,z);scene.add(dash);
    }
  }
  // District blocks: houses, local shops and coconut groves between the new avenues.
  const outerPalette=[0xd9c09a,0xc7d6c2,0xd7b7a0,0xc4c9b8,0xe0d0ad];
  let outerIndex=0;
  for(let x=-285;x<=285;x+=70){
    if(Math.abs(x)<75) continue;
    for(let z=-300;z<=300;z+=76){
      if(Math.abs(z)<120) continue;
      const offset=(outerIndex%3)*9;
      house(x+offset,z+12,outerPalette[outerIndex%outerPalette.length],outerIndex%4===0);
      house(x-offset,z-18,outerPalette[(outerIndex+2)%outerPalette.length],outerIndex%5===0);
      palm(x+18,z+34,.72+(outerIndex%3)*.08);
      palm(x-18,z-35,.78);
      if(outerIndex%3===0) streetLight(x+27,z+4);
      if(outerIndex%4===0) powerPole(x-27,z-4);
      outerIndex++;
    }
  }
  // A broad river-green belt and scattered trees make the outskirts feel less urban.
  const greenBeltMat=mat(0x47734a);
  for(const side of [-1,1]){
    const belt=new THREE.Mesh(new THREE.PlaneGeometry(42,680),greenBeltMat);
    belt.rotation.x=-Math.PI/2;belt.position.set(side*300,-.145,0);belt.receiveShadow=true;scene.add(belt);
    for(let z=-320;z<=320;z+=22) palm(side*(300+(z%2?8:-8)),z,.85);
  }

  // River corridor and a series of bridge crossings connect the outer districts.
  const riverMat = new THREE.MeshStandardMaterial({color:0x347f91,roughness:.22,metalness:.12});
  const river = new THREE.Mesh(new THREE.PlaneGeometry(900,34),riverMat);
  river.rotation.x=-Math.PI/2; river.position.set(0,-.27,-285); scene.add(river);
  const riverBed = new THREE.Mesh(new THREE.PlaneGeometry(900,48),mat(0x536d52));
  riverBed.rotation.x=-Math.PI/2; riverBed.position.set(0,-.34,-285); scene.add(riverBed);
  for(const side of [-1,1]){
    const bank = new THREE.Mesh(new THREE.BoxGeometry(900,.45,5),mat(0x786e50));
    bank.position.set(0,-.05,-285+side*19.5); scene.add(bank);
    for(let x=-420;x<=420;x+=18){
      const reed = new THREE.Mesh(new THREE.ConeGeometry(.13,1.1,5),mat(0x557442));
      reed.position.set(x,-.05,-285+side*(17+(x%3)*.3)); reed.rotation.z=.12; scene.add(reed);
    }
  }
  // Bridge decks align with every north-south avenue crossing the river.
  for(const x of outerRoadXs){
    const deck = new THREE.Mesh(new THREE.BoxGeometry(11,.34,42),mat(0x777c7b,.72));
    deck.position.set(x,.02,-285); deck.receiveShadow=true; scene.add(deck);
    for(const side of [-1,1]){
      const rail = new THREE.Mesh(new THREE.BoxGeometry(.18,.72,42),mat(0xd4d1c3,.55));
      rail.position.set(x+side*5.25,.48,-285); rail.castShadow=true; scene.add(rail);
      for(let z=-303;z<=-267;z+=9){
        const post = new THREE.Mesh(new THREE.BoxGeometry(.22,.9,.22),mat(0xb9b8ad,.6));
        post.position.set(x+side*5.25,.5,z); scene.add(post);
      }
      const pier = new THREE.Mesh(new THREE.BoxGeometry(.75,2.1,.8),mat(0x777b76));
      pier.position.set(x+side*3.7,-.9,-285); scene.add(pier);
    }
  }
  // Curving rural roads branch beyond the planned town grid into greener villages.
  const ruralRoadMat = asphalt.clone();
  const ruralRoutes = [
    [[-250,-330],[-315,-365],[-355,-420],[-405,-455]],
    [[250,-170],[315,-145],[360,-95],[405,-65]],
    [[-250,170],[-310,205],[-355,255],[-405,300]],
    [[250,250],[310,275],[350,330],[405,375]]
  ];
  for(const route of ruralRoutes){
    for(let i=0;i<route.length-1;i++){
      const [ax,az]=route[i], [bx,bz]=route[i+1];
      const dx=bx-ax,dz=bz-az, len=Math.hypot(dx,dz), angle=Math.atan2(dx,dz);
      const segment=new THREE.Mesh(new THREE.PlaneGeometry(8.5,len+2),ruralRoadMat);
      segment.rotation.x=-Math.PI/2; segment.rotation.z=-angle;
      segment.position.set((ax+bx)/2,-.07,(az+bz)/2); segment.receiveShadow=true; scene.add(segment);
      for(const side of [-1,1]){
        const shoulder=new THREE.Mesh(new THREE.BoxGeometry(.7,.07,len),soil);
        shoulder.position.set((ax+bx)/2+side*4.6,-.11,(az+bz)/2);
        shoulder.rotation.y=angle; scene.add(shoulder);
      }
    }
    for(let i=0;i<route.length;i++){
      const [x,z]=route[i];
      palm(x+10,z+8,.9); palm(x-12,z-10,.8);
      if(i%2===0) house(x+17,z-14,0xd7c19b,true);
    }
  }
  // Paddy fields, ponds and tree clusters mark the transition from town to countryside.
  const fieldMat=[mat(0x78945a),mat(0x8a9b5d),mat(0x6f8950)];
  for(let i=0;i<26;i++){
    const side=i%2===0?-1:1;
    const x=side*(330+(i%4)*24);
    const z=-360+Math.floor(i/2)*28;
    const field=new THREE.Mesh(new THREE.PlaneGeometry(18+(i%3)*5,20+(i%4)*4),fieldMat[i%3]);
    field.rotation.x=-Math.PI/2; field.position.set(x,-.13,z); scene.add(field);
    for(let k=0;k<3;k++) palm(x+side*(8+k*3),z-7+k*7,.62+(k%2)*.08);
  }
  const pond=new THREE.Mesh(new THREE.CircleGeometry(13,32),riverMat);
  pond.rotation.x=-Math.PI/2; pond.position.set(-365,-.22,80); scene.add(pond);
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6;
    palm(-365+Math.cos(angle)*17,80+Math.sin(angle)*17,.72);
  }

  // Small drainage channels and concrete culvert markers along the road.
  for(const x of [-9.1,9.1]){
    const drain=new THREE.Mesh(new THREE.BoxGeometry(.55,.18,800),mat(0x777d70));
    drain.position.set(x,-.18,0); scene.add(drain);
  }

  // Tropical roadside scenery built from lightweight primitives.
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
    addObstacle(x,z,.72*scale);
  }
  function house(x,z,color,shop=false){
    const g=new THREE.Group();
    const wallMat=mat(color,.86), roofMat=mat(shop?0x52636a:0x754336,.82);
    const body=new THREE.Mesh(new THREE.BoxGeometry(6.5,3.5,5.4),wallMat);
    body.position.y=1.75; body.castShadow=true; body.receiveShadow=true; g.add(body);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(4.8,1.65,4),roofMat);
    roof.position.y=4.25; roof.rotation.y=Math.PI/4; roof.castShadow=true; g.add(roof);
    const door=new THREE.Mesh(new THREE.BoxGeometry(.95,1.9,.09),mat(0x493329));
    door.position.set(0,.95,2.76); g.add(door);
    for(const wx of [-1.9,1.9]){
      const frame=new THREE.Mesh(new THREE.BoxGeometry(1.15,1.05,.12),mat(0xe7ddc5));
      frame.position.set(wx,2.15,2.77); g.add(frame);
      const glass=new THREE.Mesh(new THREE.BoxGeometry(.94,.84,.14),new THREE.MeshStandardMaterial({color:0x527b83,roughness:.28,metalness:.12}));
      glass.position.set(wx,2.15,2.82); g.add(glass);
    }
    const porch=new THREE.Mesh(new THREE.BoxGeometry(3.1,.16,1.35),mat(0x8b8a78));
    porch.position.set(0,1.05,3.35); g.add(porch);
    if(shop){
      const awning=new THREE.Mesh(new THREE.BoxGeometry(6.8,.22,1.2),mat(0x9b3d32));
      awning.position.set(0,3.05,3.1); g.add(awning);
      const sign=new THREE.Mesh(new THREE.BoxGeometry(3.4,.55,.12),mat(0xf0d69b));
      sign.position.set(0,3.65,2.82); g.add(sign);
    }
    g.position.set(x,0,z); scene.add(g);
    addObstacle(x,z,4.05);
  }
  function streetLight(x,z){
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.11,6,8),mat(0x59615d));
    pole.position.set(x,3,z); pole.castShadow=true; scene.add(pole);
    const arm=new THREE.Mesh(new THREE.BoxGeometry(.85,.09,.09),mat(0x59615d));
    arm.position.set(x+(x<0?.38:-.38),5.85,z); scene.add(arm);
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(.42,.16,.25),mat(0xe8e2c8));
    lamp.position.set(x+(x<0?.75:-.75),5.78,z); scene.add(lamp);
  }
  function powerPole(x,z){
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.1,.14,8,8),mat(0x765c43));
    pole.position.set(x,4,z); pole.castShadow=true; scene.add(pole);
    const cross=new THREE.Mesh(new THREE.BoxGeometry(2.1,.13,.16),mat(0x604c39));
    cross.position.set(x,7.3,z); scene.add(cross);
    for(const dx of [-.75,0,.75]){
      const ins=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.3,8),mat(0xddd7c4));
      ins.position.set(x+dx,7.5,z); scene.add(ins);
    }
  }
  function roadsideStop(x,z){
    const g=new THREE.Group();
    const base=new THREE.Mesh(new THREE.BoxGeometry(5,.22,2.1),mat(0x9a9b8d));base.position.y=.12;g.add(base);
    const roof=new THREE.Mesh(new THREE.BoxGeometry(5.5,.2,2.6),mat(0x176b49));roof.position.y=3.1;roof.castShadow=true;g.add(roof);
    for(const dx of [-2.2,2.2]){
      const post=new THREE.Mesh(new THREE.BoxGeometry(.16,3,.16),mat(0xddd4bd));post.position.set(dx,1.55,0);g.add(post);
    }
    const back=new THREE.Mesh(new THREE.BoxGeometry(4.3,1.1,.12),mat(0xd8d0b8));back.position.set(0,1.65,-.8);g.add(back);
    g.position.set(x,0,z);scene.add(g);
  }
  for(let z=-190;z<200;z+=19){
    palm(-13-(Math.sin(z)*2),z,0.8+Math.abs(Math.sin(z*.1))*.35);
    palm(14+(Math.cos(z)*2),z+7,0.75+Math.abs(Math.cos(z*.12))*.4);
    if(z%38===0){house(-23,z,0xd6b88a,z%76===0);house(23,z-12,0xc8d4bd,z%76!==0);}
    if(z%57===0){streetLight(-10.5,z+8);streetLight(10.5,z-8);powerPole(30,z);}
  }
  roadsideStop(-11,24);

  // Layered shrubs add scale and break up the repeated palm silhouettes.
  const shrubMat=[mat(0x2d663e),mat(0x3d7848),mat(0x527e4a)];
  for(let i=0;i<110;i++){
    const side=i%2===0?-1:1, z=-200+(i*37)%400;
    const shrub=new THREE.Mesh(new THREE.SphereGeometry(.8+(i%4)*.18,8,6),shrubMat[i%3]);
    shrub.scale.y=.65; shrub.position.set(side*(10.5+(i%5)*1.3),.55,z); shrub.castShadow=true;scene.add(shrub);
    addObstacle(shrub.position.x,z,.8+(i%4)*.18);
  }

  // Rapier rigid-body chassis with a visual Indian intercity bus body.
  const world = new RAPIER.World({x:0,y:-9.81,z:0});
  const floorBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-.03,0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(300,.1,300),floorBody);
  // Kinematic chassis: deterministic position updates avoid solver jitter on mobile.
  const chassis = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,.92,0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.18,.85,3.5),chassis);
  let busX=0, busZ=0;

  const bus = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({color:0xe9e7dc,roughness:.78,metalness:.04,bumpMap:surfaceGrain,bumpScale:.018});
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.35,2.35,7),shellMat);
  body.position.y=1.45; body.castShadow=true; body.receiveShadow=true; bus.add(body);
  // Deep green lower skirt, bumpers and layered exterior trim.
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.39,.48,7.04),mat(0x126342,.76));
  lower.position.y=.45; lower.castShadow=true; bus.add(lower);
  const beltline=new THREE.Mesh(new THREE.BoxGeometry(2.39,.13,7.06),mat(0xd5b94f,.68));
  beltline.position.set(0,1.08,0);bus.add(beltline);
  const sill=new THREE.Mesh(new THREE.BoxGeometry(2.37,.09,6.85),mat(0xc5c4b8,.72));
  sill.position.set(0,.82,0);bus.add(sill);
  const windowMat=new THREE.MeshPhysicalMaterial({color:0x18313b,metalness:.16,roughness:.12,clearcoat:1,clearcoatRoughness:.08});
  const glassTrim=mat(0xd5d6ce,.32);
  // Individual side windows sit on both sides of the coach instead of across its body.
  for(const side of [-1,1]){
    for(let z=-2.65;z<=2.66;z+=.91){
      const trim=new THREE.Mesh(new THREE.BoxGeometry(.055,1.16,.82),glassTrim);
      trim.position.set(side*1.185,2.08,z);bus.add(trim);
      const pane=new THREE.Mesh(new THREE.BoxGeometry(.065,1.02,.69),windowMat);
      pane.position.set(side*1.218,2.08,z);bus.add(pane);
      const divider=new THREE.Mesh(new THREE.BoxGeometry(.07,1.04,.045),mat(0x28383a,.4));
      divider.position.set(side*1.255,2.08,z);bus.add(divider);
    }
    // Continuous lower side rub rail and small luggage-bay panels.
    const rub=new THREE.Mesh(new THREE.BoxGeometry(.055,.07,6.75),mat(0x263638,.5));
    rub.position.set(side*1.205,.68,0);bus.add(rub);
    for(const z of [-1.65,-.15,1.35]){
      const hatch=new THREE.Mesh(new THREE.BoxGeometry(.035,.32,.82),mat(0xd0d0c6,.5));
      hatch.position.set(side*1.205,.34,z);bus.add(hatch);
    }
  }
  // Panoramic split windscreen, destination board and detailed front fascia.
  const frontFrame=new THREE.Mesh(new THREE.BoxGeometry(2.18,1.12,.07),glassTrim);
  frontFrame.position.set(0,2.1,3.535);bus.add(frontFrame);
  const frontGlass=new THREE.Mesh(new THREE.BoxGeometry(2.02,.94,.045),windowMat);
  frontGlass.position.set(0,2.12,3.58);bus.add(frontGlass);
  const windDivider=new THREE.Mesh(new THREE.BoxGeometry(.035,.94,.055),mat(0x263638,.4));
  windDivider.position.set(0,2.12,3.61);bus.add(windDivider);
  const destination=new THREE.Mesh(new THREE.BoxGeometry(1.55,.32,.08),mat(0x152523,.4));
  destination.position.set(0,2.77,3.55);bus.add(destination);
  const destinationText=new THREE.Mesh(new THREE.BoxGeometry(1.2,.08,.025),mat(0xe5d99a,.4));
  destinationText.position.set(0,2.77,3.6);bus.add(destinationText);
  const bumper=new THREE.Mesh(new THREE.BoxGeometry(2.4,.23,.2),mat(0x202728,.48));
  bumper.position.set(0,.32,3.58);bus.add(bumper);
  const grille=new THREE.Mesh(new THREE.BoxGeometry(.92,.38,.08),mat(0x263337,.55));
  grille.position.set(0,.65,3.59);bus.add(grille);
  for(let i=0;i<5;i++){
    const slat=new THREE.Mesh(new THREE.BoxGeometry(.78,.025,.035),mat(0x89918d,.4));
    slat.position.set(0,.52+i*.065,3.64);bus.add(slat);
  }
  const headMat=new THREE.MeshPhysicalMaterial({color:0xfff0c7,emissive:0x8b6b28,emissiveIntensity:.35,roughness:.2});
  const indicatorMat=new THREE.MeshStandardMaterial({color:0xffa33a,emissive:0x8b3c08});
  for(const x of [-.88,.88]){
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(.34,.22,.09),headMat);lamp.position.set(x,.78,3.6);bus.add(lamp);
    const indicator=new THREE.Mesh(new THREE.BoxGeometry(.2,.1,.08),indicatorMat);indicator.position.set(x,.55,3.61);bus.add(indicator);
    const wiper=new THREE.Mesh(new THREE.BoxGeometry(.78,.035,.035),mat(0x202829,.5));
    wiper.position.set(x*.43,1.67,3.62);wiper.rotation.z=x<0?-.12:.12;bus.add(wiper);
  }
  // Rear glass and tail-light clusters.
  const rearGlass=new THREE.Mesh(new THREE.BoxGeometry(1.95,.95,.05),windowMat);
  rearGlass.position.set(0,2.1,-3.56);bus.add(rearGlass);
  const rearBumper=new THREE.Mesh(new THREE.BoxGeometry(2.4,.22,.18),mat(0x202728,.48));
  rearBumper.position.set(0,.34,-3.58);bus.add(rearBumper);
  const tailMat=new THREE.MeshStandardMaterial({color:0xc52e27,emissive:0x3c0805});
  for(const x of [-.92,.92]){
    const tail=new THREE.Mesh(new THREE.BoxGeometry(.22,.62,.1),tailMat);tail.position.set(x,.9,-3.6);bus.add(tail);
  }
  // Mirrors, roof-mounted air-conditioning pod and roof details.
  const mirrorMat=mat(0x252d2e,.28);
  for(const x of [-1.3,1.3]){
    const arm=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,.72),mirrorMat);arm.position.set(x,2.18,2.95);bus.add(arm);
    const mirror=new THREE.Mesh(new THREE.BoxGeometry(.2,.42,.3),mirrorMat);mirror.position.set(x*1.06,2.18,3.23);bus.add(mirror);
  }
  const acBase=new THREE.Mesh(new THREE.BoxGeometry(1.45,.16,1.55),mat(0x9b9f98,.48));
  acBase.position.set(0,2.66,-.65);bus.add(acBase);
  const acTop=new THREE.Mesh(new THREE.BoxGeometry(1.25,.2,1.32),mat(0xd2d4cd,.42));
  acTop.position.set(0,2.82,-.65);bus.add(acTop);
  for(let i=0;i<5;i++){
    const vent=new THREE.Mesh(new THREE.BoxGeometry(.78,.025,.045),mat(0x59645e,.55));
    vent.position.set(0,2.93,-1.12+i*.22);bus.add(vent);
  }
  for(let z=-2.9;z<=2.9;z+=.58){
    const rib=new THREE.Mesh(new THREE.BoxGeometry(2.22,.035,.045),mat(0xd1d0c6,.5));
    rib.position.set(0,2.635,z);bus.add(rib);
  }
  // Rubber tyres, metallic hubs and visible wheel-arch trim.
  const wheelMat=mat(0x15191b,.98), hubMat=mat(0xaeb6b2,.32);
  for(const x of [-1.18,1.18]) for(const z of [-2.25,2.25]){
    const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.49,.49,.27,32),wheelMat);
    wheel.rotation.z=Math.PI/2;wheel.position.set(x,.52,z);wheel.castShadow=true;bus.add(wheel);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.23,.23,.29,24),hubMat);
    hub.rotation.z=Math.PI/2;hub.position.set(x*1.01,.52,z);bus.add(hub);
    for(let bolt=0;bolt<8;bolt++){
      const a=bolt*Math.PI/4;
      const stud=new THREE.Mesh(new THREE.SphereGeometry(.025,8,6),mat(0x333b3b,.35));
      stud.position.set(x*1.14,.52+Math.sin(a)*.16,z+Math.cos(a)*.16);bus.add(stud);
    }
    for(const side of [-1,1]){
      const arch=new THREE.Mesh(new THREE.TorusGeometry(.58,.055,8,24,Math.PI),mat(0x26302e,.55));
      arch.rotation.y=Math.PI/2;arch.position.set(side*1.205,.52,z);bus.add(arch);
    }
  }
  // Custom Bombay / Dark Raptor inspired side livery, drawn as a crisp texture.
  function makeRaptorLivery(){
    const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=320;
    const c=canvas.getContext('2d');
    c.fillStyle='#080a0d';c.fillRect(0,0,1536,320);
    const glow=c.createLinearGradient(0,0,0,320);
    glow.addColorStop(0,'#ffb52b');glow.addColorStop(.08,'#ff4a08');glow.addColorStop(.5,'#090a0d');glow.addColorStop(.92,'#ff4a08');glow.addColorStop(1,'#ffd04a');
    c.fillStyle=glow;c.fillRect(0,0,1536,10);c.fillRect(0,310,1536,10);
    c.save();c.shadowColor='#ff4b08';c.shadowBlur=34;
    const flame=(pts,color)=>{c.beginPath();c.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0],pts[i][1]);c.closePath();c.fillStyle=color;c.fill();};
    flame([[0,245],[145,185],[245,95],[370,155],[510,70],[650,150],[800,75],[950,150],[1120,55],[1280,150],[1536,85],[1536,265],[1320,230],[1170,285],[980,225],[800,295],[620,230],[430,292],[240,225],[0,300]],'#b9150b');
    flame([[0,258],[170,205],[270,125],[390,180],[525,105],[680,182],[815,112],[960,185],[1125,92],[1290,175],[1536,125],[1536,205],[1300,195],[1130,250],[950,195],[780,255],[600,205],[410,265],[225,205],[0,285]],'#ff4a08');
    flame([[90,280],[250,205],[345,155],[430,195],[560,125],[680,200],[840,135],[970,200],[1120,120],[1270,195],[1450,150],[1320,225],[1150,270],[980,220],[800,285],[620,230],[440,290],[260,235]],'#ff9b1c');
    c.restore();
    c.textAlign='center';c.textBaseline='middle';
    c.font='900 italic 126px Arial Black, Impact, sans-serif';
    c.lineWidth=12;c.strokeStyle='#17212b';c.strokeText('BOMBAY',770,165);
    c.fillStyle='#f3f4f0';c.shadowColor='#ff7a16';c.shadowBlur=18;c.fillText('BOMBAY',770,165);c.shadowBlur=0;
    c.font='900 italic 34px Arial, sans-serif';c.fillStyle='#ff4b24';c.fillText('THE 3RD DEGREE',770,242);
    c.textAlign='left';c.font='900 34px Arial, sans-serif';c.fillStyle='#f1f3f0';c.fillText('DARK',72,58);
    c.fillStyle='#ff5427';c.fillText('RAPTOR',180,58);
    const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);return tex;
  }
  const liveryTexture=makeRaptorLivery();
  for(const side of [-1,1]){
    const decalMat=new THREE.MeshBasicMaterial({map:liveryTexture,side:THREE.DoubleSide});
    // Place the vinyl on the outer skin, clear of the window panes and trim.
    const decal=new THREE.Mesh(new THREE.PlaneGeometry(6.62,.98),decalMat);
    decal.position.set(side*1.285,1.12,0);
    decal.rotation.y=side*Math.PI/2;
    decal.renderOrder=5;
    bus.add(decal);
  }
  // Front and rear receive matching narrow flame accents.
  const accentMat=new THREE.MeshStandardMaterial({color:0xd92b12,emissive:0x571000,roughness:.45});
  for(const z of [-3.59,3.59]){
    const accent=new THREE.Mesh(new THREE.BoxGeometry(1.8,.12,.035),accentMat);
    accent.position.set(0,1.32,z);bus.add(accent);
  }
  scene.add(bus);

  // Main-road edge barriers are split around junctions so the bus can turn into side streets.
  const gaps=[[-195,-185],[-139,-125],[-105,-95],[-55,-41],[-5,5],[45,59],[95,105],[141,155],[185,195]];
  for(const x of [-8.6,8.6]){
    let start=-210;
    for(const [a,b] of gaps){
      if(a>start){
        const length=a-start;
        const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,.5,(start+a)/2));
        world.createCollider(RAPIER.ColliderDesc.cuboid(.25,.8,length/2),rb);
      }
      start=b;
    }
    if(start<210){
      const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,.5,(start+210)/2));
      world.createCollider(RAPIER.ColliderDesc.cuboid(.25,.8,(210-start)/2),rb);
    }
  }

  // Cross-street barriers leave clear openings at the main road and both collector roads.
  for(const z of junctions){
    for(const side of [-1,1]){
      for(const [cx,half] of [[-39,4],[-15,10],[15,10],[39,4]]){
        const edgeBody=world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed().setTranslation(cx,.5,z+side*5.8)
        );
        world.createCollider(RAPIER.ColliderDesc.cuboid(half,.8,.25),edgeBody);
      }
    }
  }

  // Collector-road edge barriers are interrupted at every cross street to preserve junction access.
  const collectorGaps=[[-195,-185],[-155,-145],[-139,-125],[-105,-95],[-75,-65],[-55,-41],[-5,5],[25,35],[45,59],[95,105],[115,125],[141,155],[185,195]];
  for(const x of [-35.8,-24.2,24.2,35.8]){
    let start=-210;
    for(const [a,b] of collectorGaps){
      if(a>start){
        const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,.5,(start+a)/2));
        world.createCollider(RAPIER.ColliderDesc.cuboid(.22,.8,(a-start)/2),rb);
      }
      start=b;
    }
    if(start<210){
      const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,.5,(start+210)/2));
      world.createCollider(RAPIER.ColliderDesc.cuboid(.22,.8,(210-start)/2),rb);
    }
  }
  const keys={left:false,right:false,accelerate:false,brake:false,reverse:false};
  let paused=false, cockpit=false, steer=0, speed=0, heading=0;
  let wheelRotation=0, wheelActive=false, wheelPointerAngle=0;
  const steeringWheel=document.querySelector('#steering-wheel');
  const setControl=(name,value)=>{keys[name]=value;};
  const pointerAngle=e=>{const r=steeringWheel.getBoundingClientRect();return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2));};
  steeringWheel.addEventListener('pointerdown',e=>{
    e.preventDefault();wheelActive=true;wheelPointerAngle=pointerAngle(e);
    steeringWheel.setPointerCapture(e.pointerId);
  });
  steeringWheel.addEventListener('pointermove',e=>{
    if(!wheelActive)return;
    e.preventDefault();
    const nextAngle=pointerAngle(e);
    let delta=nextAngle-wheelPointerAngle;
    if(delta>Math.PI)delta-=Math.PI*2;
    if(delta<-Math.PI)delta+=Math.PI*2;
    wheelRotation=THREE.MathUtils.clamp(wheelRotation+delta*180/Math.PI,-165,165);
    wheelPointerAngle=nextAngle;
  });
  const releaseWheel=()=>{wheelActive=false;};
  steeringWheel.addEventListener('pointerup',releaseWheel);
  steeringWheel.addEventListener('pointercancel',releaseWheel);
  steeringWheel.addEventListener('lostpointercapture',releaseWheel);
  steeringWheel.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();wheelRotation=THREE.MathUtils.clamp(wheelRotation+(e.key==='ArrowLeft'?-18:18),-165,165);}
    if(e.key==='Home'){wheelRotation=0;}
  });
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
  const fullscreenButton=document.querySelector('#fullscreen');
  async function enterDrivingView(){
    try{
      if(!document.fullscreenElement){
        const target=app;
        if(target.requestFullscreen) await target.requestFullscreen({navigationUI:'hide'});
        else if(target.webkitRequestFullscreen) target.webkitRequestFullscreen();
      }else{
        await document.exitFullscreen();
      }
      try{await screen.orientation?.lock?.('landscape');}catch(_){/* Some mobile browsers only allow manual rotation. */}
      fullscreenButton.textContent=document.fullscreenElement?'EXIT':'FULL';
      resize();
    }catch(_){
      status.textContent='FULLSCREEN NOT ALLOWED BY THIS BROWSER';
    }
  }
  fullscreenButton.addEventListener('click',enterDrivingView);
  document.addEventListener('fullscreenchange',()=>{
    fullscreenButton.textContent=document.fullscreenElement?'EXIT':'FULL';
    resize();
    if(!document.fullscreenElement){
      try{screen.orientation?.unlock?.();}catch(_){}
    }
  });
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
      if(braking) speed += (speed>0?-13: speed<0?13:0)*dt;
      else if(throttle) speed += (speed<0?18:7)*dt;
      else if(reversing) speed -= (speed>0?18:4.5)*dt;
      else speed *= Math.max(0,1-0.75*dt);
      speed=THREE.MathUtils.clamp(speed,-5,25);
      if(Math.abs(speed)<.08)speed=0;
      if(!wheelActive)wheelRotation=THREE.MathUtils.damp(wheelRotation,0,4.2,dt);
      const steerInput=THREE.MathUtils.clamp(wheelRotation/135,-1,1);
      steer=THREE.MathUtils.damp(steer,steerInput,7.5,dt);
      steeringWheel.style.setProperty('--wheel-rotation',wheelRotation+'deg');
      steeringWheel.setAttribute('aria-valuenow',String(Math.round(steer*100)));
      heading -= steer * Math.min(Math.abs(speed)/8,1) * 0.72 * dt * (speed>=0?1:-1);
      const forwardX=Math.sin(heading), forwardZ=-Math.cos(heading);
      const nextX=THREE.MathUtils.clamp(busX+forwardX*speed*dt,-430,430);
      const nextZ=THREE.MathUtils.clamp(busZ+forwardZ*speed*dt,-430,430);
      // Test the bus footprint against nearby scenery using a rotated rectangle vs circle.
      const halfLength=3.75, halfWidth=1.42;
      let blocked=false;
      for(const obstacle of sceneryObstacles){
        const dx=nextX-obstacle.x,dz=nextZ-obstacle.z;
        if(Math.abs(dx)>halfLength+obstacle.radius+2 || Math.abs(dz)>halfLength+obstacle.radius+2) continue;
        const localForward=dx*forwardX+dz*forwardZ;
        const localSide=dx*Math.cos(heading)+dz*Math.sin(heading);
        const nearForward=THREE.MathUtils.clamp(localForward,-halfLength,halfLength);
        const nearSide=THREE.MathUtils.clamp(localSide,-halfWidth,halfWidth);
        const hitForward=localForward-nearForward,hitSide=localSide-nearSide;
        if(hitForward*hitForward+hitSide*hitSide<obstacle.radius*obstacle.radius){
          blocked=true;break;
        }
      }
      if(!blocked){busX=nextX;busZ=nextZ;}
      else speed=0;
      chassis.setNextKinematicTranslation({x:busX,y:.92,z:busZ});
      world.timestep=dt;world.step();
      const p=chassis.translation();
      bus.position.set(busX,-.06,busZ);
      bus.rotation.y=Math.PI-heading;
      forward.set(forwardX,0,forwardZ);
      if(cockpit){
        camera.position.set(busX-forwardX*1.25,2.55,busZ-forwardZ*1.25);
        camera.lookAt(busX+forwardX*18,1.9,busZ+forwardZ*18);
      }else{
        const desired=new THREE.Vector3(busX-forwardX*12,7.72,busZ-forwardZ*12);
        camera.position.lerp(desired,.12);
        camera.lookAt(busX+forwardX*7,1.1,busZ+forwardZ*7);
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
