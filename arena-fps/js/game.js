import * as THREE from "three";

/* ═══════════════════════════════════════════
   ARENA — 1v1 FPS
   ═══════════════════════════════════════════ */

const CONFIG = {
  arenaSize: 48,
  wallHeight: 8,
  playerSpeed: 11,
  playerSprint: 15,
  jumpForce: 9,
  gravity: 28,
  mouseSens: 0.0022,
  magSize: 12,
  fireCooldown: 0.18,
  reloadTime: 1.35,
  bulletSpeed: 85,
  bulletDamage: 22,
  playerMaxHp: 100,
  enemyMaxHp: 100,
  enemySpeed: 7.2,
  enemyFireCooldown: 0.55,
  enemyDamage: 14,
  killsToWin: 3,
  respawnInvuln: 1.2,
};

const state = {
  phase: "menu", // menu | playing | round | matchover
  scores: { player: 0, enemy: 0 },
  keys: Object.create(null),
  pointerLocked: false,
  yaw: 0,
  pitch: 0,
  playerHp: CONFIG.playerMaxHp,
  ammo: CONFIG.magSize,
  reloading: false,
  reloadTimer: 0,
  fireTimer: 0,
  grounded: true,
  velocityY: 0,
  invuln: 0,
  enemyHp: CONFIG.enemyMaxHp,
  enemyState: "patrol",
  enemyFireTimer: 0,
  enemyInvuln: 0,
  enemyTarget: new THREE.Vector3(),
  enemyPatrolIndex: 0,
  enemyThink: 0,
  lastHitFlash: 0,
};

/** @type {THREE.WebGLRenderer} */
let renderer;
/** @type {THREE.Scene} */
let scene;
/** @type {THREE.PerspectiveCamera} */
let camera;
/** @type {THREE.Clock} */
let clock;
/** @type {THREE.Mesh} */
let playerRig;
/** @type {THREE.Group} */
let enemy;
/** @type {THREE.Mesh} */
let enemyBody;
/** @type {THREE.Group} */
let weaponView;
const colliders = [];
const bullets = [];
const enemyBullets = [];
const decals = [];
const patrolPoints = [];

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const downRay = new THREE.Raycaster();

/* —— DOM —— */
const canvas = document.getElementById("game-canvas");
const overlay = document.getElementById("overlay");
const menuStart = document.getElementById("menu-start");
const menuEnd = document.getElementById("menu-end");
const hud = document.getElementById("hud");
const pointerHint = document.getElementById("pointer-hint");
const elScoreP = document.getElementById("score-player");
const elScoreE = document.getElementById("score-enemy");
const elHpFill = document.getElementById("player-health");
const elHpText = document.getElementById("player-health-text");
const elAmmo = document.getElementById("ammo-current");
const elAmmoWrap = document.querySelector(".ammo-count");
const elVignette = document.getElementById("damage-vignette");
const elHitMarker = document.getElementById("hit-marker");
const elCrosshair = document.getElementById("crosshair");
const elToast = document.getElementById("toast");
const elEndTitle = document.getElementById("end-title");
const elEndBlurb = document.getElementById("end-blurb");
const elEndScore = document.getElementById("end-score");

document.getElementById("btn-start").addEventListener("click", startMatch);
document.getElementById("btn-restart").addEventListener("click", startMatch);

/* ═══════════════════════════════════════════
   INIT
   ═══════════════════════════════════════════ */

function init() {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0c0e);
  scene.fog = new THREE.FogExp2(0x0a0c0e, 0.018);

  camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, 200);
  clock = new THREE.Clock();

  buildLights();
  buildArena();
  buildPlayer();
  buildEnemy();
  buildWeaponView();

  window.addEventListener("resize", onResize);
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mousedown", onMouseDown);
  document.addEventListener("pointerlockchange", onPointerLockChange);
  canvas.addEventListener("click", () => {
    if (state.phase === "playing" && !state.pointerLocked) {
      canvas.requestPointerLock();
    }
  });

  animate();
}

function buildLights() {
  const hemi = new THREE.HemisphereLight(0xb8c4d4, 0x2a2218, 0.55);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff0e0, 1.15);
  key.position.set(12, 28, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 70;
  const s = CONFIG.arenaSize * 0.55;
  key.shadow.camera.left = -s;
  key.shadow.camera.right = s;
  key.shadow.camera.top = s;
  key.shadow.camera.bottom = -s;
  key.shadow.bias = -0.0008;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0x4a6a8a, 0.35);
  fill.position.set(-18, 10, -12);
  scene.add(fill);

  // Arena flood lamps
  const lampPositions = [
    [18, 7.2, 18],
    [-18, 7.2, 18],
    [18, 7.2, -18],
    [-18, 7.2, -18],
    [0, 7.5, 0],
  ];
  for (const [x, y, z] of lampPositions) {
    const lamp = new THREE.PointLight(0xff9a3c, 1.4, 28, 2);
    lamp.position.set(x, y, z);
    scene.add(lamp);

    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.25, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x22262a, metalness: 0.7, roughness: 0.4 })
    );
    housing.position.set(x, y + 0.2, z);
    scene.add(housing);

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xff8c2a })
    );
    glow.position.set(x, y, z);
    scene.add(glow);
  }
}

function makeMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.85,
    metalness: opts.metalness ?? 0.05,
    ...opts,
  });
}

function addBox(w, h, d, x, y, z, mat, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (opts.collide !== false) {
    colliders.push({
      min: new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2),
      max: new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2),
      mesh,
    });
  }
  return mesh;
}

function buildArena() {
  const half = CONFIG.arenaSize / 2;
  const floorMat = makeMat(0x2c3036, { roughness: 0.92 });
  const wallMat = makeMat(0x3a4048, { roughness: 0.78, metalness: 0.15 });
  const accentMat = makeMat(0x4a3528, { roughness: 0.7 });
  const trimMat = makeMat(0xe85d04, { roughness: 0.45, metalness: 0.4, emissive: 0xe85d04, emissiveIntensity: 0.15 });

  // Floor with grid feel via repeated boxes / panels
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(CONFIG.arenaSize, CONFIG.arenaSize),
    floorMat
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Subtle floor stripes
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, CONFIG.arenaSize * 0.7),
      new THREE.MeshBasicMaterial({ color: 0xe85d04, transparent: true, opacity: 0.22 })
    );
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(i * 5.5, 0.015, 0);
    scene.add(stripe);
  }

  // Outer walls
  const t = 1.2;
  const H = CONFIG.wallHeight;
  addBox(CONFIG.arenaSize + t * 2, H, t, 0, H / 2, -half - t / 2, wallMat);
  addBox(CONFIG.arenaSize + t * 2, H, t, 0, H / 2, half + t / 2, wallMat);
  addBox(t, H, CONFIG.arenaSize, -half - t / 2, H / 2, 0, wallMat);
  addBox(t, H, CONFIG.arenaSize, half + t / 2, H / 2, 0, wallMat);

  // Trim line on walls
  for (const z of [-half + 0.05, half - 0.05]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(CONFIG.arenaSize - 2, 0.12, 0.08), trimMat);
    trim.position.set(0, 2.4, z);
    scene.add(trim);
  }

  // Cover pillars & crates
  const covers = [
    [8, 0, 8, 3.2, 2.4, 3.2],
    [-10, 0, 6, 2.6, 3.2, 2.6],
    [6, 0, -10, 4.0, 1.8, 2.2],
    [-8, 0, -8, 2.8, 2.8, 2.8],
    [0, 0, 12, 5.5, 1.5, 2.0],
    [0, 0, -14, 2.2, 3.6, 2.2],
    [14, 0, 0, 2.0, 2.2, 5.0],
    [-14, 0, -2, 2.0, 2.0, 4.0],
    [4, 0, 2, 1.6, 1.2, 1.6],
    [-4, 0, -3, 1.8, 1.4, 1.8],
  ];

  covers.forEach(([x, , z, w, h, d], i) => {
    const mat = i % 3 === 0 ? accentMat : wallMat;
    addBox(w, h, d, x, h / 2, z, mat);
  });

  // Center low barrier
  addBox(10, 1.1, 1.4, 0, 0.55, 0, trimMat);

  // Ceiling beams (visual only)
  const beamMat = makeMat(0x1e2226, { metalness: 0.6, roughness: 0.45 });
  for (let i = -2; i <= 2; i++) {
    addBox(CONFIG.arenaSize - 2, 0.4, 0.5, 0, H - 0.3, i * 8, beamMat, { collide: false, cast: false });
  }

  // Patrol waypoints for AI
  const pts = [
    [16, 16],
    [-16, 14],
    [-15, -15],
    [14, -14],
    [10, 0],
    [-10, 4],
    [0, 16],
    [0, -16],
  ];
  pts.forEach(([x, z]) => patrolPoints.push(new THREE.Vector3(x, 0, z)));
}

function buildPlayer() {
  playerRig = new THREE.Object3D();
  playerRig.position.set(0, 1.7, 16);
  scene.add(playerRig);
  playerRig.add(camera);
  camera.position.set(0, 0, 0);
}

function buildEnemy() {
  enemy = new THREE.Group();
  const bodyMat = makeMat(0x1e3a5f, { metalness: 0.35, roughness: 0.45 });
  const accent = makeMat(0x3d8bfd, { emissive: 0x3d8bfd, emissiveIntensity: 0.35, metalness: 0.5, roughness: 0.4 });
  const dark = makeMat(0x0f1419, { metalness: 0.4, roughness: 0.5 });

  enemyBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.1, 6, 12), bodyMat);
  enemyBody.position.y = 1.15;
  enemyBody.castShadow = true;
  enemy.add(enemyBody);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16), dark);
  head.position.y = 2.05;
  head.castShadow = true;
  enemy.add(head);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.12, 0.18),
    accent
  );
  visor.position.set(0, 2.08, 0.22);
  enemy.add(visor);

  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.7), dark);
  gun.position.set(0.35, 1.35, 0.35);
  enemy.add(gun);

  // Health bar above head
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.7, depthTest: false })
  );
  hpBg.position.y = 2.55;
  enemy.add(hpBg);

  const hpFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.96, 0.07),
    new THREE.MeshBasicMaterial({ color: 0x3d8bfd, depthTest: false })
  );
  hpFill.position.set(0, 2.55, 0.01);
  hpFill.name = "hpFill";
  enemy.add(hpFill);

  enemy.position.set(0, 0, -16);
  scene.add(enemy);
  state.enemyTarget.copy(patrolPoints[0]);
}

function buildWeaponView() {
  weaponView = new THREE.Group();
  camera.add(weaponView);
  weaponView.position.set(0.32, -0.28, -0.55);

  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, metalness: 0.7, roughness: 0.35 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x2a2e32, metalness: 0.3, roughness: 0.6 });
  const accent = new THREE.MeshStandardMaterial({
    color: 0xe85d04,
    emissive: 0xe85d04,
    emissiveIntensity: 0.25,
    metalness: 0.5,
    roughness: 0.4,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.45), dark);
  weaponView.add(body);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.38, 10), dark);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.38);
  weaponView.add(barrel);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.1), grip);
  handle.position.set(0, -0.14, 0.05);
  handle.rotation.x = 0.25;
  weaponView.add(handle);

  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.1), grip);
  mag.position.set(0, -0.12, -0.05);
  weaponView.add(mag);

  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.08), accent);
  sight.position.set(0, 0.1, -0.05);
  weaponView.add(sight);

  weaponView.visible = false;
}

/* ═══════════════════════════════════════════
   MATCH FLOW
   ═══════════════════════════════════════════ */

function startMatch() {
  state.scores.player = 0;
  state.scores.enemy = 0;
  state.phase = "playing";
  menuStart.classList.add("hidden");
  menuEnd.classList.add("hidden");
  overlay.classList.add("playing");
  hud.classList.remove("hidden");
  pointerHint.classList.remove("hidden");
  weaponView.visible = true;
  updateScoreboard();
  resetRound(true);
  canvas.requestPointerLock();
  showToast("FIGHT");
}

function resetRound(initial = false) {
  state.playerHp = CONFIG.playerMaxHp;
  state.enemyHp = CONFIG.enemyMaxHp;
  state.ammo = CONFIG.magSize;
  state.reloading = false;
  state.reloadTimer = 0;
  state.fireTimer = 0;
  state.velocityY = 0;
  state.grounded = true;
  state.invuln = CONFIG.respawnInvuln;
  state.enemyInvuln = CONFIG.respawnInvuln;
  state.enemyState = "patrol";
  state.enemyFireTimer = 0.8;
  state.enemyThink = 0;
  state.yaw = 0;
  state.pitch = 0;

  playerRig.position.set(0, 1.7, 16);
  enemy.position.set(0, 0, -16);
  enemy.rotation.y = Math.PI;
  state.enemyPatrolIndex = 0;
  state.enemyTarget.copy(patrolPoints[0]);

  clearProjectiles();
  updateHud();

  if (!initial) {
    state.phase = "playing";
  }
}

function clearProjectiles() {
  for (const b of bullets) scene.remove(b.mesh);
  for (const b of enemyBullets) scene.remove(b.mesh);
  bullets.length = 0;
  enemyBullets.length = 0;
}

function awardKill(who) {
  if (state.phase !== "playing") return;
  state.phase = "round";

  if (who === "player") {
    state.scores.player++;
    showToast("ELIMINATED");
  } else {
    state.scores.enemy++;
    showToast("YOU WERE DOWNED");
  }
  updateScoreboard();

  const p = state.scores.player;
  const e = state.scores.enemy;

  if (p >= CONFIG.killsToWin || e >= CONFIG.killsToWin) {
    setTimeout(() => endMatch(p > e), 1400);
  } else {
    setTimeout(() => {
      if (state.phase === "round") {
        resetRound();
        showToast("ROUND " + (p + e + 1));
      }
    }, 1800);
  }
}

function endMatch(playerWon) {
  state.phase = "matchover";
  document.exitPointerLock?.();
  weaponView.visible = false;
  hud.classList.add("hidden");
  pointerHint.classList.add("hidden");
  overlay.classList.remove("playing");
  menuStart.classList.add("hidden");
  menuEnd.classList.remove("hidden");
  elEndTitle.textContent = playerWon ? "Victory" : "Defeated";
  elEndBlurb.textContent = playerWon
    ? "You cleared the pit. The arena remembers."
    : "The opponent held the ground. Rematch?";
  elEndScore.textContent = `${state.scores.player} — ${state.scores.enemy}`;
}

/* ═══════════════════════════════════════════
   INPUT
   ═══════════════════════════════════════════ */

function onKeyDown(e) {
  state.keys[e.code] = true;
  if (e.code === "KeyR" && state.phase === "playing") startReload();
  if (e.code === "Space") e.preventDefault();
}

function onKeyUp(e) {
  state.keys[e.code] = false;
}

function onMouseMove(e) {
  if (!state.pointerLocked || state.phase !== "playing") return;
  state.yaw -= e.movementX * CONFIG.mouseSens;
  state.pitch -= e.movementY * CONFIG.mouseSens;
  state.pitch = Math.max(-1.45, Math.min(1.45, state.pitch));
}

function onMouseDown(e) {
  if (e.button !== 0) return;
  if (state.phase === "playing" && state.pointerLocked) {
    tryFire();
  }
}

function onPointerLockChange() {
  state.pointerLocked = document.pointerLockElement === canvas;
  pointerHint.classList.toggle("hidden", state.pointerLocked || state.phase !== "playing");
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

/* ═══════════════════════════════════════════
   PLAYER
   ═══════════════════════════════════════════ */

function updatePlayer(dt) {
  if (state.phase !== "playing" && state.phase !== "round") return;

  playerRig.rotation.y = state.yaw;
  camera.rotation.x = state.pitch;

  if (state.phase !== "playing") return;

  state.invuln = Math.max(0, state.invuln - dt);
  state.fireTimer = Math.max(0, state.fireTimer - dt);

  if (state.reloading) {
    state.reloadTimer -= dt;
    if (state.reloadTimer <= 0) {
      state.reloading = false;
      state.ammo = CONFIG.magSize;
      updateHud();
    }
  }

  const forward = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  const right = new THREE.Vector3(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
  const wish = new THREE.Vector3();

  if (state.keys["KeyW"]) wish.add(forward);
  if (state.keys["KeyS"]) wish.sub(forward);
  if (state.keys["KeyD"]) wish.add(right);
  if (state.keys["KeyA"]) wish.sub(right);

  const sprint = state.keys["ShiftLeft"] || state.keys["ShiftRight"];
  const speed = sprint ? CONFIG.playerSprint : CONFIG.playerSpeed;

  if (wish.lengthSq() > 0) {
    wish.normalize().multiplyScalar(speed * dt);
  }

  // Jump
  if (state.keys["Space"] && state.grounded) {
    state.velocityY = CONFIG.jumpForce;
    state.grounded = false;
  }

  state.velocityY -= CONFIG.gravity * dt;
  const next = playerRig.position.clone();
  next.x += wish.x;
  next.z += wish.z;
  next.y += state.velocityY * dt;

  // Floor
  if (next.y <= 1.7) {
    next.y = 1.7;
    state.velocityY = 0;
    state.grounded = true;
  }

  resolvePlayerCollision(next);
  playerRig.position.copy(next);

  // Weapon sway
  const t = clock.elapsedTime;
  const moving = wish.lengthSq() > 0 && state.grounded;
  const bob = moving ? Math.sin(t * 10) * 0.012 : 0;
  weaponView.position.y = -0.28 + bob;
  weaponView.position.x = 0.32 + (moving ? Math.cos(t * 5) * 0.008 : 0);
  weaponView.rotation.x = state.fireTimer > CONFIG.fireCooldown - 0.06 ? -0.08 : 0;
}

function resolvePlayerCollision(pos) {
  const radius = 0.4;
  const feet = pos.y - 1.7;
  const head = pos.y + 0.2;

  for (const c of colliders) {
    // Expand AABB by radius in XZ
    const minX = c.min.x - radius;
    const maxX = c.max.x + radius;
    const minZ = c.min.z - radius;
    const maxZ = c.max.z + radius;

    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      // Vertical overlap with collider?
      if (head > c.min.y && feet < c.max.y) {
        // Push out on smallest axis
        const dx = pos.x - (c.min.x + c.max.x) / 2;
        const dz = pos.z - (c.min.z + c.max.z) / 2;
        const px = (c.max.x - c.min.x) / 2 + radius - Math.abs(dx);
        const pz = (c.max.z - c.min.z) / 2 + radius - Math.abs(dz);
        if (px < pz) {
          pos.x += dx > 0 ? px : -px;
        } else {
          pos.z += dz > 0 ? pz : -pz;
        }
      }
    }
  }

  const lim = CONFIG.arenaSize / 2 - 0.6;
  pos.x = Math.max(-lim, Math.min(lim, pos.x));
  pos.z = Math.max(-lim, Math.min(lim, pos.z));
}

function tryFire() {
  if (state.phase !== "playing") return;
  if (state.reloading || state.fireTimer > 0) return;
  if (state.ammo <= 0) {
    startReload();
    return;
  }

  state.ammo--;
  state.fireTimer = CONFIG.fireCooldown;
  updateHud();

  // Muzzle flash
  const flash = new THREE.PointLight(0xffaa44, 2.5, 6);
  flash.position.set(0.32, -0.22, -1.1);
  camera.add(flash);
  setTimeout(() => camera.remove(flash), 40);

  spawnBullet(true);

  if (state.ammo <= 0) startReload();
}

function startReload() {
  if (state.reloading || state.ammo === CONFIG.magSize) return;
  state.reloading = true;
  state.reloadTimer = CONFIG.reloadTime;
  updateHud();
}

function spawnBullet(fromPlayer) {
  const origin = new THREE.Vector3();
  const dir = new THREE.Vector3();

  if (fromPlayer) {
    camera.getWorldPosition(origin);
    camera.getWorldDirection(dir);
    origin.addScaledVector(dir, 0.4);
  } else {
    enemy.getWorldPosition(origin);
    origin.y += 1.4;
    dir.copy(playerRig.position).sub(origin).normalize();
    // slight inaccuracy
    dir.x += (Math.random() - 0.5) * 0.08;
    dir.y += (Math.random() - 0.5) * 0.05;
    dir.z += (Math.random() - 0.5) * 0.08;
    dir.normalize();
  }

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 6, 6),
    new THREE.MeshBasicMaterial({ color: fromPlayer ? 0xffb347 : 0x6eb6ff })
  );
  mesh.position.copy(origin);
  scene.add(mesh);

  const trail = new THREE.PointLight(fromPlayer ? 0xff8c2a : 0x3d8bfd, 0.8, 4);
  mesh.add(trail);

  const bullet = {
    mesh,
    vel: dir.multiplyScalar(CONFIG.bulletSpeed),
    life: 1.8,
    fromPlayer,
  };

  if (fromPlayer) bullets.push(bullet);
  else enemyBullets.push(bullet);
}

function updateBullets(dt, list, hitPlayer) {
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i];
    b.life -= dt;
    const prev = b.mesh.position.clone();
    b.mesh.position.addScaledVector(b.vel, dt);

    let hit = false;

    // Wall / cover
    for (const c of colliders) {
      if (segmentHitsAABB(prev, b.mesh.position, c.min, c.max)) {
        hit = true;
        spawnImpact(b.mesh.position, b.fromPlayer);
        break;
      }
    }

    // Floor / ceiling
    if (!hit && (b.mesh.position.y < 0.05 || b.mesh.position.y > CONFIG.wallHeight)) {
      hit = true;
    }

    if (!hit && b.fromPlayer) {
      // Hit enemy
      const ep = enemy.position.clone();
      ep.y += 1.2;
      if (b.mesh.position.distanceTo(ep) < 0.85 && state.enemyInvuln <= 0 && state.phase === "playing") {
        hit = true;
        damageEnemy(CONFIG.bulletDamage);
        showHitMarker();
      }
    } else if (!hit && !b.fromPlayer) {
      const pp = playerRig.position.clone();
      if (b.mesh.position.distanceTo(pp) < 0.7 && state.invuln <= 0 && state.phase === "playing") {
        hit = true;
        damagePlayer(CONFIG.enemyDamage);
      }
    }

    if (hit || b.life <= 0) {
      scene.remove(b.mesh);
      list.splice(i, 1);
    }
  }
}

function segmentHitsAABB(a, b, min, max) {
  // Thickened AABB for bullets
  const pad = 0.05;
  const tmin = new THREE.Vector3(min.x - pad, min.y - pad, min.z - pad);
  const tmax = new THREE.Vector3(max.x + pad, max.y + pad, max.z + pad);

  const dir = tmpV.copy(b).sub(a);
  let t0 = 0;
  let t1 = 1;

  for (const axis of ["x", "y", "z"]) {
    const d = dir[axis];
    if (Math.abs(d) < 1e-8) {
      if (a[axis] < tmin[axis] || a[axis] > tmax[axis]) return false;
      continue;
    }
    let inv = 1 / d;
    let tNear = (tmin[axis] - a[axis]) * inv;
    let tFar = (tmax[axis] - a[axis]) * inv;
    if (tNear > tFar) [tNear, tFar] = [tFar, tNear];
    t0 = Math.max(t0, tNear);
    t1 = Math.min(t1, tFar);
    if (t0 > t1) return false;
  }
  return true;
}

function spawnImpact(pos, fromPlayer) {
  const p = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 6, 6),
    new THREE.MeshBasicMaterial({
      color: fromPlayer ? 0xffaa55 : 0x88bbff,
      transparent: true,
      opacity: 0.9,
    })
  );
  p.position.copy(pos);
  scene.add(p);
  decals.push({ mesh: p, life: 0.25 });
}

function updateDecals(dt) {
  for (let i = decals.length - 1; i >= 0; i--) {
    const d = decals[i];
    d.life -= dt;
    d.mesh.material.opacity = Math.max(0, d.life * 3);
    d.mesh.scale.multiplyScalar(1 + dt * 4);
    if (d.life <= 0) {
      scene.remove(d.mesh);
      decals.splice(i, 1);
    }
  }
}

/* ═══════════════════════════════════════════
   COMBAT / DAMAGE
   ═══════════════════════════════════════════ */

function damagePlayer(amount) {
  if (state.phase !== "playing" || state.invuln > 0) return;
  state.playerHp = Math.max(0, state.playerHp - amount);
  elVignette.style.opacity = "1";
  setTimeout(() => {
    elVignette.style.opacity = String(Math.max(0, 1 - state.playerHp / CONFIG.playerMaxHp) * 0.5);
  }, 120);
  updateHud();
  if (state.playerHp <= 0) awardKill("enemy");
}

function damageEnemy(amount) {
  if (state.phase !== "playing" || state.enemyInvuln > 0) return;
  state.enemyHp = Math.max(0, state.enemyHp - amount);
  state.enemyState = "chase";
  updateEnemyHpBar();
  // flash
  enemyBody.material.emissive = new THREE.Color(0xffffff);
  enemyBody.material.emissiveIntensity = 0.5;
  setTimeout(() => {
    enemyBody.material.emissive = new THREE.Color(0x000000);
    enemyBody.material.emissiveIntensity = 0;
  }, 80);
  if (state.enemyHp <= 0) awardKill("player");
}

function showHitMarker() {
  elHitMarker.classList.remove("show");
  void elHitMarker.offsetWidth;
  elHitMarker.classList.add("show");
  elCrosshair.classList.add("hit");
  setTimeout(() => elCrosshair.classList.remove("hit"), 120);
}

function showToast(msg) {
  elToast.textContent = msg;
  elToast.classList.remove("show");
  void elToast.offsetWidth;
  elToast.classList.add("show");
}

function updateHud() {
  const pct = state.playerHp / CONFIG.playerMaxHp;
  elHpFill.style.transform = `scaleX(${pct})`;
  elHpFill.classList.toggle("low", pct < 0.35);
  elHpText.textContent = String(Math.ceil(state.playerHp));
  elAmmo.textContent = String(state.ammo);
  elAmmoWrap.classList.toggle("reloading", state.reloading);
  elVignette.style.opacity = String((1 - pct) * 0.55);
}

function updateScoreboard() {
  elScoreP.textContent = String(state.scores.player);
  elScoreE.textContent = String(state.scores.enemy);
}

function updateEnemyHpBar() {
  const fill = enemy.getObjectByName("hpFill");
  if (!fill) return;
  const pct = Math.max(0, state.enemyHp / CONFIG.enemyMaxHp);
  fill.scale.x = pct;
  fill.position.x = -0.48 * (1 - pct);
}

/* ═══════════════════════════════════════════
   AI OPPONENT
   ═══════════════════════════════════════════ */

function updateEnemy(dt) {
  if (state.phase !== "playing") {
    // still face camera for hp bar billboard
    billboardEnemyHp();
    return;
  }

  state.enemyInvuln = Math.max(0, state.enemyInvuln - dt);
  state.enemyFireTimer = Math.max(0, state.enemyFireTimer - dt);
  state.enemyThink -= dt;

  const toPlayer = tmpV.copy(playerRig.position).sub(enemy.position);
  toPlayer.y = 0;
  const dist = toPlayer.length();
  const canSee = hasLineOfSight() && dist < 38;

  if (state.enemyThink <= 0) {
    state.enemyThink = 0.35 + Math.random() * 0.4;
    if (canSee && dist < 28) {
      state.enemyState = dist < 6 ? "strafe" : "chase";
    } else if (state.enemyHp < CONFIG.enemyMaxHp * 0.4 && canSee) {
      state.enemyState = "cover";
    } else {
      state.enemyState = "patrol";
    }
  }

  const move = tmpV2.set(0, 0, 0);

  if (state.enemyState === "patrol") {
    const target = state.enemyTarget;
    const dx = target.x - enemy.position.x;
    const dz = target.z - enemy.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.2) {
      state.enemyPatrolIndex = (state.enemyPatrolIndex + 1) % patrolPoints.length;
      state.enemyTarget.copy(patrolPoints[state.enemyPatrolIndex]);
    } else {
      move.set(dx / d, 0, dz / d);
    }
    // face movement
    if (move.lengthSq() > 0) {
      enemy.rotation.y = Math.atan2(move.x, move.z);
    }
  } else if (state.enemyState === "chase") {
    if (dist > 0.1) {
      move.copy(toPlayer).normalize();
      enemy.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
    }
  } else if (state.enemyState === "strafe") {
    enemy.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
    // circle
    const side = Math.sin(clock.elapsedTime * 1.5) > 0 ? 1 : -1;
    move.set(-toPlayer.z * side, 0, toPlayer.x * side).normalize();
    if (dist < 5) move.addScaledVector(toPlayer.normalize(), -0.5);
    else if (dist > 10) move.addScaledVector(toPlayer.normalize(), 0.4);
    move.normalize();
  } else if (state.enemyState === "cover") {
    // retreat toward nearest cover away from player
    let best = null;
    let bestScore = -Infinity;
    for (const c of colliders) {
      const cx = (c.min.x + c.max.x) / 2;
      const cz = (c.min.z + c.max.z) / 2;
      const away = Math.hypot(cx - playerRig.position.x, cz - playerRig.position.z);
      const near = Math.hypot(cx - enemy.position.x, cz - enemy.position.z);
      const score = away - near * 0.5;
      if (score > bestScore && near < 20) {
        bestScore = score;
        best = { x: cx, z: cz };
      }
    }
    if (best) {
      const dx = best.x - enemy.position.x;
      const dz = best.z - enemy.position.z;
      const d = Math.hypot(dx, dz) || 1;
      move.set(dx / d, 0, dz / d);
      enemy.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
    }
  }

  if (move.lengthSq() > 0) {
    const speed = state.enemyState === "chase" ? CONFIG.enemySpeed * 1.15 : CONFIG.enemySpeed;
    const next = enemy.position.clone();
    next.x += move.x * speed * dt;
    next.z += move.z * speed * dt;
    resolveEnemyCollision(next);
    enemy.position.copy(next);
  }

  // Shoot
  if (canSee && dist < 26 && dist > 3 && state.enemyFireTimer <= 0) {
    // Face player fully
    enemy.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
    spawnBullet(false);
    state.enemyFireTimer = CONFIG.enemyFireCooldown + Math.random() * 0.25;
  }

  billboardEnemyHp();
}

function resolveEnemyCollision(pos) {
  const radius = 0.5;
  for (const c of colliders) {
    const minX = c.min.x - radius;
    const maxX = c.max.x + radius;
    const minZ = c.min.z - radius;
    const maxZ = c.max.z + radius;
    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      // only if roughly body-height overlap
      if (c.max.y > 0.5) {
        const dx = pos.x - (c.min.x + c.max.x) / 2;
        const dz = pos.z - (c.min.z + c.max.z) / 2;
        const px = (c.max.x - c.min.x) / 2 + radius - Math.abs(dx);
        const pz = (c.max.z - c.min.z) / 2 + radius - Math.abs(dz);
        if (px < pz) pos.x += dx > 0 ? px : -px;
        else pos.z += dz > 0 ? pz : -pz;
      }
    }
  }
  const lim = CONFIG.arenaSize / 2 - 0.7;
  pos.x = Math.max(-lim, Math.min(lim, pos.x));
  pos.z = Math.max(-lim, Math.min(lim, pos.z));
}

function hasLineOfSight() {
  const origin = enemy.position.clone();
  origin.y = 1.5;
  const target = playerRig.position.clone();
  const dir = target.clone().sub(origin);
  const dist = dir.length();
  dir.normalize();
  raycaster.set(origin, dir);
  raycaster.far = dist;

  const meshes = colliders.map((c) => c.mesh);
  const hits = raycaster.intersectObjects(meshes, false);
  return hits.length === 0 || hits[0].distance >= dist - 0.5;
}

function billboardEnemyHp() {
  const fill = enemy.getObjectByName("hpFill");
  const bars = enemy.children.filter(
    (c) => c === fill || (c.isMesh && c.geometry?.type === "PlaneGeometry")
  );
  for (const b of enemy.children) {
    if (b.geometry && b.geometry.type === "PlaneGeometry") {
      b.quaternion.copy(camera.quaternion);
    }
  }
}

/* ═══════════════════════════════════════════
   LOOP
   ═══════════════════════════════════════════ */

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  updatePlayer(dt);
  updateEnemy(dt);
  updateBullets(dt, bullets);
  updateBullets(dt, enemyBullets);
  updateDecals(dt);

  renderer.render(scene, camera);
}

init();
