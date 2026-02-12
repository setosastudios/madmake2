import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Water } from 'three/addons/objects/Water2.js';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SSAOEffect, DepthOfFieldEffect, SMAAEffect, BlendFunction, BrightnessContrastEffect, VignetteEffect } from 'postprocessing';
import * as CANNON from 'cannon-es';

const canvas = document.querySelector('#app');
const statsLabel = document.querySelector('#stats');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#bb7d44', 0.009);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 3000);
scene.add(camera);

const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -20, 0) });
world.defaultContactMaterial.friction = 0.6;
world.defaultContactMaterial.restitution = 0.1;

const ambient = new THREE.HemisphereLight(0xffcc99, 0x40210d, 0.6);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xffe3bf, 2.1);
sun.position.set(-200, 220, -120);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -180;
sun.shadow.camera.right = 180;
sun.shadow.camera.top = 180;
sun.shadow.camera.bottom = -180;
scene.add(sun);

const sky = new Sky();
sky.scale.setScalar(2000);
scene.add(sky);
const skyU = sky.material.uniforms;
skyU.turbidity.value = 10;
skyU.rayleigh.value = 3;
skyU.mieCoefficient.value = 0.005;
skyU.mieDirectionalG.value = 0.82;
const sunSphere = new THREE.Vector3();
const phi = THREE.MathUtils.degToRad(83);
const theta = THREE.MathUtils.degToRad(195);
sunSphere.setFromSphericalCoords(1, phi, theta);
sky.material.uniforms.sunPosition.value.copy(sunSphere);

const desertMat = new THREE.MeshStandardMaterial({ color: '#a06836', roughness: 0.95, metalness: 0.03 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 4000, 10, 300), desertMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const road = new THREE.Mesh(
  new THREE.PlaneGeometry(36, 4000, 1, 200),
  new THREE.MeshPhysicalMaterial({
    color: '#5f4b3b',
    roughness: 0.8,
    metalness: 0.1,
    clearcoat: 0.2,
    clearcoatRoughness: 0.4,
    sheen: 0.4,
    sheenColor: new THREE.Color('#a38a6f'),
    anisotropy: 0.7,
    ior: 1.48,
    reflectivity: 0.2,
    iridescence: 0.15,
    transmission: 0
  })
);
road.rotation.x = -Math.PI / 2;
road.position.y = 0.03;
scene.add(road);

const groundBody = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
world.addBody(groundBody);

const waterCanister = new Water(
  new THREE.PlaneGeometry(10, 10),
  {
    color: '#1f6b9e',
    flowDirection: new THREE.Vector2(1, 0.35),
    textureWidth: 512,
    textureHeight: 512,
    scale: 2
  }
);
waterCanister.rotation.x = -Math.PI / 2;
waterCanister.position.set(15, 0.2, -20);
scene.add(waterCanister);

const rig = new THREE.Group();
const chassis = new THREE.Mesh(
  new THREE.BoxGeometry(4, 1.2, 9),
  new THREE.MeshPhysicalMaterial({ color: '#31261e', roughness: 0.45, metalness: 0.75, clearcoat: 0.6, clearcoatRoughness: 0.2, anisotropy: 0.9, attenuationDistance: 20, attenuationColor: new THREE.Color('#c38f67') })
);
chassis.castShadow = true;
rig.add(chassis);

const cab = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.9, 2.8), new THREE.MeshPhysicalMaterial({ color: '#5c4538', roughness: 0.35, metalness: 0.68, transmission: 0.07, thickness: 0.5, ior: 1.45, dispersion: 0.3 }));
cab.position.set(0, 1.45, 1.8);
cab.castShadow = true;
rig.add(cab);

const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.2, 12), new THREE.MeshStandardMaterial({ color: '#232323', roughness: 0.45, metalness: 0.9 }));
turret.rotation.x = Math.PI / 2;
turret.position.set(0, 1.4, -1.4);
turret.castShadow = true;
rig.add(turret);

const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8), new THREE.MeshStandardMaterial({ color: '#1d1d1d', roughness: 0.25, metalness: 1 }));
gun.rotation.x = Math.PI / 2;
gun.position.set(0, 1.4, -2.4);
gun.castShadow = true;
rig.add(gun);

scene.add(rig);

const rigBody = new CANNON.Body({ mass: 2000, position: new CANNON.Vec3(0, 1.2, 0), shape: new CANNON.Box(new CANNON.Vec3(2, 0.6, 4.5)) });
rigBody.linearDamping = 0.2;
rigBody.angularDamping = 0.55;
world.addBody(rigBody);

const clothW = 12;
const clothH = 8;
const clothSpacing = 0.28;
const clothPts = [];
const clothGeom = new THREE.BufferGeometry();
const clothVerts = new Float32Array(clothW * clothH * 3);
for (let y = 0; y < clothH; y++) {
  for (let x = 0; x < clothW; x++) {
    const idx = y * clothW + x;
    const pos = new THREE.Vector3((x - clothW * 0.5) * clothSpacing, 2.3 - y * clothSpacing, 4.6);
    clothPts.push({ pos: pos.clone(), prev: pos.clone(), pin: y === 0 && (x < 2 || x > clothW - 3) });
    clothVerts[idx * 3] = pos.x;
    clothVerts[idx * 3 + 1] = pos.y;
    clothVerts[idx * 3 + 2] = pos.z;
  }
}
const indices = [];
for (let y = 0; y < clothH - 1; y++) {
  for (let x = 0; x < clothW - 1; x++) {
    const a = y * clothW + x;
    const b = a + 1;
    const c = a + clothW;
    const d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
}
clothGeom.setAttribute('position', new THREE.BufferAttribute(clothVerts, 3));
clothGeom.setIndex(indices);
clothGeom.computeVertexNormals();
const clothMesh = new THREE.Mesh(clothGeom, new THREE.MeshStandardMaterial({ color: '#7f1515', roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide }));
clothMesh.castShadow = true;
rig.add(clothMesh);

const enemies = [];
const enemyMaterial = new THREE.MeshStandardMaterial({ color: '#473326', roughness: 0.6, metalness: 0.5 });
const softSphereGeo = new THREE.IcosahedronGeometry(1, 3);
const enemySpawn = () => {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1, 4.3), enemyMaterial);
  body.castShadow = true;
  g.add(body);

  const soft = new THREE.Mesh(softSphereGeo.clone(), new THREE.MeshPhysicalMaterial({ color: '#111111', roughness: 0.3, metalness: 0.8, clearcoat: 0.4 }));
  soft.scale.set(0.7, 0.4, 0.9);
  soft.position.set(0, 1.3, -0.2);
  g.add(soft);

  scene.add(g);
  const b = new CANNON.Body({ mass: 600, shape: new CANNON.Box(new CANNON.Vec3(1.15, 0.5, 2.15)) });
  b.position.set((Math.random() > 0.5 ? -1 : 1) * (6 + Math.random() * 9), 1, rigBody.position.z - 120 - Math.random() * 80);
  b.linearDamping = 0.4;
  world.addBody(b);
  enemies.push({ g, b, hp: 3, squash: 0, soft });
};
for (let i = 0; i < 6; i++) enemySpawn();

const bulletGeo = new THREE.SphereGeometry(0.11, 8, 8);
const bulletMat = new THREE.MeshStandardMaterial({ color: '#ffcc88', emissive: '#ff7b11', emissiveIntensity: 1.8, roughness: 0.15, metalness: 0.8 });
const bullets = [];

const debrisGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
const debrisMat = new THREE.MeshStandardMaterial({ color: '#6d5038', roughness: 0.85, metalness: 0.2 });
const debrisCount = 500;
const debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, debrisCount);
debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(debrisMesh);
let debrisPtr = 0;
const debrisPool = Array.from({ length: debrisCount }, () => ({ pos: new THREE.Vector3(9999, -9999, 9999), vel: new THREE.Vector3(), life: 0 }));

function spawnDebris(origin, burst = 12) {
  for (let i = 0; i < burst; i++) {
    const d = debrisPool[debrisPtr++ % debrisCount];
    d.pos.copy(origin);
    d.vel.set((Math.random() - 0.5) * 12, Math.random() * 10, (Math.random() - 0.5) * 12);
    d.life = 1 + Math.random() * 1.5;
  }
}

const explosions = [];
function spawnExplosion(pos) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 14), new THREE.MeshBasicMaterial({ color: '#ff9c32', transparent: true, opacity: 0.8 }));
  mesh.position.copy(pos);
  scene.add(mesh);
  explosions.push({ mesh, t: 0 });
  spawnDebris(pos, 25);
  playBlast(pos);
}

const keys = {};
const mouse = new THREE.Vector2();
window.addEventListener('keydown', (e) => (keys[e.code] = true));
window.addEventListener('keyup', (e) => (keys[e.code] = false));
window.addEventListener('mousemove', (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
});
window.addEventListener('mousedown', (e) => {
  if (e.button === 0) shoot();
  if (audioCtx.state !== 'running') audioCtx.resume();
});

const clock = new THREE.Clock();
let score = 0;
let hull = 100;
let cooldown = 0;
let cameraPrev = new THREE.Vector3();

function shoot() {
  if (cooldown > 0) return;
  cooldown = 0.12;
  const mesh = new THREE.Mesh(bulletGeo, bulletMat);
  mesh.castShadow = true;
  scene.add(mesh);

  const body = new CANNON.Body({ mass: 0.3, shape: new CANNON.Sphere(0.11), position: new CANNON.Vec3().copy(rigBody.position) });
  const aim = new THREE.Vector3(mouse.x, mouse.y * 0.3, 0.2).unproject(camera).sub(camera.position).normalize();
  body.position.set(rigBody.position.x, rigBody.position.y + 1.4, rigBody.position.z - 2.7);
  body.velocity.set(aim.x * 100, aim.y * 100 + 2, aim.z * 100 - 35);
  body.linearDamping = 0;
  world.addBody(body);
  bullets.push({ mesh, body, ttl: 2.5 });
  playShot();
}

const listener = new THREE.AudioListener();
camera.add(listener);
const audioCtx = listener.context;

const music = new THREE.Audio(listener);
const musicGain = audioCtx.createGain();
musicGain.gain.value = 0.05;
musicGain.connect(audioCtx.destination);
const osc = audioCtx.createOscillator();
osc.type = 'sawtooth';
osc.frequency.value = 63;
const lfo = audioCtx.createOscillator();
const lfoGain = audioCtx.createGain();
lfo.frequency.value = 0.4;
lfoGain.gain.value = 6;
lfo.connect(lfoGain);
lfoGain.connect(osc.frequency);
osc.connect(musicGain);
osc.start();
lfo.start();

function playShot() {
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = 'square';
  o.frequency.value = 220;
  g.gain.value = 0.08;
  o.connect(g);
  g.connect(audioCtx.destination);
  o.start();
  o.frequency.exponentialRampToValueAtTime(90, audioCtx.currentTime + 0.08);
  g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.09);
  o.stop(audioCtx.currentTime + 0.1);
}

function playBlast(pos) {
  const sound = new THREE.PositionalAudio(listener);
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = 'triangle';
  o.frequency.value = 70;
  g.gain.value = 0.18;
  o.connect(g);
  sound.setNodeSource(g);
  sound.position.copy(pos);
  scene.add(sound);
  g.connect(sound.panner);
  sound.setRefDistance(6);
  sound.setRolloffFactor(1.8);
  o.start();
  o.frequency.exponentialRampToValueAtTime(28, audioCtx.currentTime + 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.4);
  o.stop(audioCtx.currentTime + 0.45);
  setTimeout(() => scene.remove(sound), 600);
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new BloomEffect({ intensity: 0.5, luminanceThreshold: 0.45, mipmapBlur: true });
const ssao = new SSAOEffect(camera, undefined, { blendFunction: BlendFunction.MULTIPLY, samples: 12, rings: 4, radius: 0.15, intensity: 18, luminanceInfluence: 0.4 });
const dof = new DepthOfFieldEffect(camera, { focusDistance: 0.012, focalLength: 0.06, bokehScale: 2.3, height: 720 });
const color = new BrightnessContrastEffect({ brightness: 0.01, contrast: 0.08 });
const vignette = new VignetteEffect({ darkness: 0.25, offset: 0.2 });
const smaa = new SMAAEffect();
composer.addPass(new EffectPass(camera, bloom, ssao, dof, color, vignette, smaa));

const temp = new THREE.Object3D();
function updateDebris(dt) {
  for (let i = 0; i < debrisCount; i++) {
    const d = debrisPool[i];
    if (d.life > 0) {
      d.life -= dt;
      d.vel.y -= 18 * dt;
      d.vel.multiplyScalar(0.99);
      d.pos.addScaledVector(d.vel, dt);
      if (d.pos.y < 0.08) {
        d.pos.y = 0.08;
        d.vel.y *= -0.3;
      }
      temp.position.copy(d.pos);
      temp.rotation.set(d.pos.x, d.pos.y * 2, d.pos.z);
      temp.scale.setScalar(1 - Math.max(0, 1 - d.life) * 0.8);
    } else {
      temp.position.set(9999, -9999, 9999);
      temp.scale.set(0.001, 0.001, 0.001);
    }
    temp.updateMatrix();
    debrisMesh.setMatrixAt(i, temp.matrix);
  }
  debrisMesh.instanceMatrix.needsUpdate = true;
}

function updateCloth(dt) {
  const wind = 7 + Math.sin(performance.now() * 0.001) * 3;
  for (const p of clothPts) {
    if (p.pin) continue;
    const vel = p.pos.clone().sub(p.prev).multiplyScalar(0.98);
    p.prev.copy(p.pos);
    p.pos.add(vel);
    p.pos.y -= 9 * dt * dt;
    p.pos.x += wind * dt * 0.04;
  }
  const solve = (a, b) => {
    const pa = clothPts[a];
    const pb = clothPts[b];
    const delta = pb.pos.clone().sub(pa.pos);
    const dist = delta.length() || 1;
    const diff = (dist - clothSpacing) / dist;
    if (!pa.pin) pa.pos.addScaledVector(delta, 0.5 * diff);
    if (!pb.pin) pb.pos.addScaledVector(delta, -0.5 * diff);
  };
  for (let k = 0; k < 3; k++) {
    for (let y = 0; y < clothH; y++) for (let x = 0; x < clothW - 1; x++) solve(y * clothW + x, y * clothW + x + 1);
    for (let y = 0; y < clothH - 1; y++) for (let x = 0; x < clothW; x++) solve(y * clothW + x, (y + 1) * clothW + x);
  }

  const v = clothGeom.attributes.position.array;
  for (let i = 0; i < clothPts.length; i++) {
    v[i * 3] = clothPts[i].pos.x;
    v[i * 3 + 1] = clothPts[i].pos.y;
    v[i * 3 + 2] = clothPts[i].pos.z;
  }
  clothGeom.attributes.position.needsUpdate = true;
  clothGeom.computeVertexNormals();
}

function loop() {
  const dt = Math.min(clock.getDelta(), 0.033);
  cooldown = Math.max(0, cooldown - dt);

  const accel = keys.ShiftLeft ? 85 : 65;
  const steering = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
  const throttle = keys.KeyW ? 1 : keys.KeyS ? -0.6 : 0.25;

  rigBody.applyLocalForce(new CANNON.Vec3(steering * 2200, 0, -accel * throttle), new CANNON.Vec3(0, 0, 0));
  rigBody.velocity.z -= 24 * dt;
  rigBody.position.x = THREE.MathUtils.clamp(rigBody.position.x, -15, 15);
  rigBody.position.y = 1.2;
  world.step(1 / 60, dt, 3);

  rig.position.copy(rigBody.position);
  rig.quaternion.copy(rigBody.quaternion);

  const camTarget = new THREE.Vector3(rig.position.x, rig.position.y + 3, rig.position.z + 12);
  camera.position.lerp(camTarget, 0.08);
  camera.lookAt(rig.position.x, rig.position.y + 1.4, rig.position.z - 12);

  const cameraVel = camera.position.distanceTo(cameraPrev) / Math.max(dt, 0.001);
  cameraPrev.copy(camera.position);
  bloom.intensity = 0.35 + cameraVel * 0.004; // motion-response bloom / pseudo motion blur

  const ray = new THREE.Raycaster();
  ray.setFromCamera(mouse, camera);
  const point = ray.ray.at(25, new THREE.Vector3());
  gun.lookAt(rig.worldToLocal(point.clone()));

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.ttl -= dt;
    b.mesh.position.copy(b.body.position);
    if (b.ttl <= 0 || b.body.position.y < -2) {
      world.removeBody(b.body);
      scene.remove(b.mesh);
      bullets.splice(i, 1);
      continue;
    }

    for (const e of enemies) {
      if (e.hp <= 0) continue;
      const d = b.body.position.vsub(e.b.position).length();
      if (d < 2.7) {
        e.hp -= 1;
        e.squash = 1;
        spawnDebris(new THREE.Vector3().copy(e.g.position));
        world.removeBody(b.body);
        scene.remove(b.mesh);
        bullets.splice(i, 1);
        if (e.hp <= 0) {
          spawnExplosion(e.g.position.clone());
          score += 100;
          e.b.position.set((Math.random() > 0.5 ? -1 : 1) * (7 + Math.random() * 7), 1, rigBody.position.z - 150 - Math.random() * 70);
          e.b.velocity.setZero();
          e.hp = 4;
        }
        break;
      }
    }
  }

  for (const e of enemies) {
    const targetOffset = rigBody.position.x + Math.sin(performance.now() * 0.001 + e.b.id) * 5;
    e.b.applyForce(new CANNON.Vec3((targetOffset - e.b.position.x) * 400, 0, -800), new CANNON.Vec3());
    e.b.velocity.z = THREE.MathUtils.lerp(e.b.velocity.z, rigBody.velocity.z + 8, 0.03);
    e.b.position.y = 1;

    e.g.position.copy(e.b.position);
    e.g.quaternion.copy(e.b.quaternion);
    if (e.squash > 0) {
      e.squash -= dt * 4;
      const s = 1 + e.squash * 0.6;
      e.soft.scale.set(0.7 * s, 0.4 / s, 0.9 * s);
    } else {
      e.soft.scale.set(0.7, 0.4, 0.9);
    }

    if (e.b.position.distanceTo(rigBody.position) < 5.2) {
      hull -= dt * 7;
      if (Math.random() < 0.04) spawnDebris(rig.position.clone(), 4);
    }

    if (e.b.position.z > rigBody.position.z + 20) e.b.position.z = rigBody.position.z - 170 - Math.random() * 80;
  }

  for (let i = explosions.length - 1; i >= 0; i--) {
    const ex = explosions[i];
    ex.t += dt;
    ex.mesh.scale.setScalar(1 + ex.t * 8);
    ex.mesh.material.opacity = Math.max(0, 0.8 - ex.t * 1.3);
    if (ex.t > 0.7) {
      scene.remove(ex.mesh);
      explosions.splice(i, 1);
    }
  }

  updateDebris(dt);
  updateCloth(dt);

  waterCanister.position.z = rig.position.z - 40;
  waterCanister.position.x = 12 + Math.sin(performance.now() * 0.0008) * 10;

  camera.rotation.z = Math.sin(performance.now() * 0.015) * 0.002;
  statsLabel.textContent = `Score: ${Math.floor(score)} | Hull: ${Math.max(0, Math.floor(hull))} | Pursuers: ${enemies.length}`;

  if (hull <= 0) {
    hull = 100;
    score = 0;
    rigBody.position.set(0, 1.2, 0);
    rigBody.velocity.setZero();
    for (const e of enemies) {
      e.b.position.set((Math.random() > 0.5 ? -1 : 1) * (8 + Math.random() * 8), 1, rigBody.position.z - 100 - Math.random() * 120);
      e.hp = 3;
    }
  }

  composer.render();
  requestAnimationFrame(loop);
}
loop();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
