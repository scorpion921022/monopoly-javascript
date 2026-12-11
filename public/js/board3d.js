// Escena 3D del tablero con Three.js (servido localmente desde node_modules).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BOARD, TILE, CORNER, tileRect, tileAt, tokenSpot } from './layout.js';
import { makeBoardCanvas, makeDieFace, makeBadge, makeFeltCanvas, makeWoodCanvas } from './textures.js';

export const DICE_MS = 1100;
export const HOP_MS = 200;

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const BOARD_TOP = 0.16;
const MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;

function loadImage(src) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

export class Board3D {
  constructor(canvas, board) {
    this.canvas = canvas;
    this.board = board;
    this.pawns = new Map(); // playerId -> { group, body, badge, color, token, index }
    this.markers = new Map(); // index -> mesh
    this.tweens = [];
    this.particles = [];
    this.view = 0;
    this.idle = true;
    this.activeId = null;
    this.onTileClick = () => {};
    this.tokenImages = {};
  }

  static supported() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch { return false; }
  }

  async init(tokens) {
    await Promise.race([
      Promise.all([document.fonts.load("40px 'Kabel'"), document.fonts.load("20px 'KabelText'")]),
      new Promise((r) => setTimeout(r, 2500)),
    ]).catch(() => {});
    await Promise.all(tokens.map(async (t) => (this.tokenImages[t] = await loadImage(`/assets/tokens/${t}.png`))));

    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }));
    renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.75 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color('#07130e');
    scene.fog = new THREE.Fog('#07130e', 22, 46);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.camera.position.set(0, 13, 12);
    const controls = (this.controls = new OrbitControls(this.camera, this.canvas));
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 6;
    controls.maxDistance = 34;
    controls.maxPolarAngle = Math.PI * 0.43;
    controls.target.set(0, 0, 0.4);

    // Luces: cálida principal con sombras + relleno frío + ambiente
    scene.add(new THREE.HemisphereLight('#fff4e0', '#0d2a1d', 0.7));
    const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
    sun.position.set(-6, 14, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 4;
    scene.add(sun);
    const rim = new THREE.DirectionalLight('#8fc7ff', 0.6);
    rim.position.set(8, 6, -8);
    scene.add(rim);

    this.buildTable();
    this.buildBoard();
    this.buildDice();
    this.buildDecks();
    this.buildFx();

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.bindPointer();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.clock = new THREE.Clock();
    renderer.setAnimationLoop(() => this.frame());
  }

  texture(canvas, { repeat, srgb = true } = {}) {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = this.maxAniso;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
    return t;
  }

  buildTable() {
    const felt = this.texture(makeFeltCanvas(), { repeat: 10 });
    const table = new THREE.Mesh(
      new THREE.CircleGeometry(40, 64),
      new THREE.MeshStandardMaterial({ map: felt, roughness: 0.95, metalness: 0 }),
    );
    table.rotation.x = -Math.PI / 2;
    table.receiveShadow = true;
    this.scene.add(table);
    // Luz focal sobre la mesa (círculo luminoso suave)
    const glowCv = document.createElement('canvas');
    glowCv.width = glowCv.height = 256;
    const g = glowCv.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255,240,200,0.22)'); grad.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: this.texture(glowCv), transparent: true, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.005;
    this.scene.add(glow);
  }

  buildBoard() {
    const size = MOBILE ? 2048 : 4096;
    const top = this.texture(makeBoardCanvas(this.board, size));
    const wood = this.texture(makeWoodCanvas());
    const side = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55, metalness: 0.05 });
    const face = new THREE.MeshStandardMaterial({ map: top, roughness: 0.62, metalness: 0 });
    const geo = new RoundedBoxGeometry(BOARD + 0.3, BOARD_TOP * 2, BOARD + 0.3, 3, 0.08);
    const frame = new THREE.Mesh(geo, side);
    frame.castShadow = true;
    frame.receiveShadow = true;
    this.scene.add(frame);
    const surface = (this.surface = new THREE.Mesh(new THREE.PlaneGeometry(BOARD, BOARD), face));
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = BOARD_TOP + 0.002;
    surface.receiveShadow = true;
    this.scene.add(surface);
  }

  buildDice() {
    // Orden de caras en BoxGeometry: +x, -x, +y, -y, +z, -z
    this.FACE_VALUES = [2, 5, 1, 6, 3, 4];
    const mats = this.FACE_VALUES.map((v) => new THREE.MeshPhysicalMaterial({
      map: this.texture(makeDieFace(v)), roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.2,
    }));
    const geo = new RoundedBoxGeometry(0.62, 0.62, 0.62, 4, 0.1);
    this.dice = [0, 1].map((k) => {
      const m = new THREE.Mesh(geo, mats);
      m.castShadow = true;
      m.position.set(-0.5 + k, BOARD_TOP + 0.31, 0.2);
      m.quaternion.copy(this.faceQuat([3, 5][k], k * 0.6));
      this.scene.add(m);
      return m;
    });
  }

  faceQuat(value, yaw = 0) {
    const e = {
      1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [0, 0, Math.PI / 2], 5: [0, 0, -Math.PI / 2], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0],
    }[value];
    const qFace = new THREE.Quaternion().setFromEuler(new THREE.Euler(...e));
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    return qYaw.multiply(qFace);
  }

  buildDecks() {
    const deck = (cx, cz, rot, c1, c2) => {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 160;
      const g = cv.getContext('2d');
      for (let x = -160; x < 420; x += 24) { g.fillStyle = (x / 24) % 2 ? c1 : c2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 12, 0); g.lineTo(x + 12 - 160, 160); g.lineTo(x - 160, 160); g.fill(); }
      g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(5, 5, 246, 150);
      g.fillStyle = '#fff'; g.font = "90px 'Kabel', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 128, 84);
      const topMat = new THREE.MeshStandardMaterial({ map: this.texture(cv), roughness: 0.5 });
      const edge = new THREE.MeshStandardMaterial({ color: '#f4f0e4', roughness: 0.8 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.16, 0.9), [edge, edge, topMat, edge, edge, edge]);
      m.position.set(cx, BOARD_TOP + 0.08, cz);
      m.rotation.y = rot;
      m.castShadow = true;
      this.scene.add(m);
      return m;
    };
    this.decks = {
      chance: deck(-1.75, -1.75, Math.PI / 4 + Math.PI / 2, '#f28c28', '#f6a650'),
      chest: deck(1.75, 1.75, -Math.PI / 4 + Math.PI / 2, '#2a8bd8', '#57a9e8'),
    };
  }

  buildFx() {
    // Anillo dorado bajo la ficha activa
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.36, 48),
      new THREE.MeshBasicMaterial({ color: '#ffd66b', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);
    // Resplandor de casilla (al caer y al pasar el ratón)
    const glowMat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.landGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMat('#ffd66b'));
    this.hoverGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMat('#ffffff'));
    for (const m of [this.landGlow, this.hoverGlow]) { m.rotation.x = -Math.PI / 2; m.position.y = BOARD_TOP + 0.01; this.scene.add(m); }
    // Confeti
    const N = 220;
    this.confetti = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.09, 0.05),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }),
      N,
    );
    this.confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.confetti.frustumCulled = false;
    this.confetti.count = 0;
    this.scene.add(this.confetti);
    this.confettiData = [];
    this.dummy = new THREE.Object3D();
  }

  placeGlow(mesh, index) {
    const r = tileRect(index);
    mesh.position.x = r.cx;
    mesh.position.z = r.cz;
    mesh.scale.set(r.x1 - r.x0, r.z1 - r.z0, 1);
  }

  // ---------- Fichas
  makePawn(p) {
    const color = new THREE.Color(p.color);
    const pts = [
      [0, 0], [0.24, 0], [0.25, 0.03], [0.24, 0.07], [0.18, 0.1], [0.16, 0.14], [0.1, 0.22], [0.075, 0.34],
      [0.13, 0.37], [0.13, 0.4], [0.08, 0.42], [0.12, 0.47], [0.13, 0.53], [0.11, 0.6], [0.06, 0.64], [0, 0.65],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const body = new THREE.Mesh(
      new THREE.LatheGeometry(pts, 40),
      new THREE.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 }),
    );
    body.castShadow = true;
    const badgeTex = this.texture(makeBadge(this.tokenImages[p.token], p.color));
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, depthWrite: false }));
    badge.scale.set(0.5, 0.5, 1);
    badge.position.y = 0.95;
    badge.renderOrder = 5;
    const group = new THREE.Group();
    group.add(body, badge);
    this.scene.add(group);
    return { group, body, badge, color: p.color, token: p.token, index: 0 };
  }

  syncPlayers(players) {
    const ids = new Set(players.map((p) => p.id));
    for (const [id, pawn] of this.pawns) {
      if (!ids.has(id)) { this.scene.remove(pawn.group); this.pawns.delete(id); }
    }
    for (const p of players) {
      let pawn = this.pawns.get(p.id);
      if (pawn && (pawn.token !== p.token || pawn.color !== p.color)) { this.scene.remove(pawn.group); this.pawns.delete(p.id); pawn = null; }
      if (!pawn) { pawn = this.makePawn(p); pawn.index = p.position; this.pawns.set(p.id, pawn); this.placePawn(p.id, p.position, players); }
      pawn.group.visible = !p.bankrupt;
    }
  }

  spotFor(id, index, players) {
    const here = players.filter((p) => !p.bankrupt && (p.id === id ? index : p.position) === index);
    const slot = Math.max(0, here.findIndex((p) => p.id === id));
    return tokenSpot(index, slot, here.length);
  }

  placePawn(id, index, players) {
    const pawn = this.pawns.get(id);
    if (!pawn) return;
    const s = this.spotFor(id, index, players);
    pawn.index = index;
    pawn.group.position.set(s.x, BOARD_TOP, s.z);
  }

  snap(state) {
    this.syncPlayers(state.players);
    for (const p of state.players) {
      const pawn = this.pawns.get(p.id);
      if (!pawn) continue;
      const s = this.spotFor(p.id, p.position, state.players);
      pawn.index = p.position;
      const from = pawn.group.position.clone();
      const to = new THREE.Vector3(s.x, BOARD_TOP, s.z);
      if (from.distanceTo(to) > 0.01) this.tween(250, (k) => pawn.group.position.lerpVectors(from, to, easeOut(k)));
    }
    this.syncOwners(state);
    this.setActive(state.phase === 'turn' ? state.turn.playerId : null);
  }

  setActive(id) { this.activeId = id; }

  // ---------- Marcadores de propiedad
  syncOwners(state) {
    const colorOf = Object.fromEntries(state.players.map((p) => [p.id, p.color]));
    for (const [index, mesh] of this.markers) {
      if (!state.owners[index]) { this.scene.remove(mesh); this.markers.delete(index); }
    }
    for (const [i, owner] of Object.entries(state.owners)) {
      const index = Number(i);
      let m = this.markers.get(index);
      if (m && m.userData.owner !== owner) { this.scene.remove(m); this.markers.delete(index); m = null; }
      if (!m) this.addMarker(index, owner, colorOf[owner], false);
    }
  }

  addMarker(index, owner, color, animate) {
    const r = tileRect(index);
    const along = TILE * 0.78;
    const across = 0.16;
    const horiz = r.side === 0 || r.side === 2;
    const geo = new RoundedBoxGeometry(horiz ? along : across, 0.06, horiz ? across : along, 2, 0.025);
    const mat = new THREE.MeshPhysicalMaterial({ color, metalness: 0.3, roughness: 0.3, clearcoat: 1, emissive: color, emissiveIntensity: 0.25 });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    // franja en el borde exterior de la casilla
    const edge = CORNER / 2 - 0.12;
    const pos = { x: r.cx, z: r.cz };
    if (r.side === 0) pos.z = r.cz + edge; else if (r.side === 2) pos.z = r.cz - edge;
    else if (r.side === 1) pos.x = r.cx - edge; else if (r.side === 3) pos.x = r.cx + edge;
    m.position.set(pos.x, BOARD_TOP + 0.03, pos.z);
    m.userData.owner = owner;
    this.scene.add(m);
    this.markers.set(index, m);
    if (animate) {
      m.scale.setScalar(0.01);
      this.tween(500, (k) => {
        const s = k < 0.7 ? easeOut(k / 0.7) * 1.25 : 1.25 - 0.25 * ((k - 0.7) / 0.3);
        m.scale.setScalar(Math.max(0.01, s));
        m.position.y = BOARD_TOP + 0.03 + Math.sin(k * Math.PI) * 0.4;
      });
    }
    return m;
  }

  // ---------- Animaciones
  tween(dur, update, done) {
    return new Promise((resolve) => {
      this.tweens.push({ t0: performance.now(), dur, update, resolve: () => { if (done) done(); resolve(); } });
    });
  }

  rollDice(values) {
    const start = [new THREE.Vector3(-4.2, 2.6, 3.2), new THREE.Vector3(-3.6, 3, 4)];
    const end = [new THREE.Vector3(-0.45 + Math.random() * 0.2, BOARD_TOP + 0.31, 0.1 + Math.random() * 0.3), new THREE.Vector3(0.5 + Math.random() * 0.2, BOARD_TOP + 0.31, 0.5 + Math.random() * 0.3)];
    const spins = this.dice.map(() => new THREE.Vector3((2 + Math.floor(Math.random() * 2)) * Math.PI * 2, (1 + Math.floor(Math.random() * 2)) * Math.PI * 2, (2 + Math.floor(Math.random() * 2)) * Math.PI * 2));
    const targets = values.map((v) => this.faceQuat(v, (Math.random() - 0.5) * 0.9));
    return this.tween(DICE_MS, (k) => {
      this.dice.forEach((d, i) => {
        const t = Math.min(1, k * (1 + i * 0.06));
        const e = easeOut(t);
        d.position.lerpVectors(start[i], end[i], e);
        // rebotes que se apagan
        const bounce = Math.abs(Math.cos(t * Math.PI * 2.5)) * Math.pow(1 - t, 2) * 1.6;
        d.position.y = BOARD_TOP + 0.31 + bounce;
        const rest = Math.pow(1 - e, 2);
        const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(spins[i].x * rest, spins[i].y * rest, spins[i].z * rest));
        d.quaternion.copy(targets[i]).premultiply(spin);
      });
    });
  }

  async hop(id, from, steps, players, onPassGo) {
    const pawn = this.pawns.get(id);
    if (!pawn) return;
    let idx = from;
    for (let n = 0; n < steps; n++) {
      const next = (idx + 1) % 40;
      const a = pawn.group.position.clone();
      const last = n === steps - 1;
      const s = last ? this.spotFor(id, next, players) : tokenSpot(next);
      const b = new THREE.Vector3(s.x, BOARD_TOP, s.z);
      if (next === 0 && onPassGo) onPassGo();
      this.onHop && this.onHop();
      await this.tween(HOP_MS, (k) => {
        pawn.group.position.lerpVectors(a, b, k);
        pawn.group.position.y = BOARD_TOP + Math.sin(k * Math.PI) * 0.45;
        const squash = 1 - Math.sin(k * Math.PI) * 0.12;
        pawn.body.scale.set(1 / Math.sqrt(squash), squash < 1 ? 1 + (1 - squash) : 1, 1 / Math.sqrt(squash));
      });
      pawn.body.scale.set(1, 1, 1);
      idx = next;
    }
    pawn.index = idx;
    this.flashTile(idx);
    await this.tween(140, (k) => pawn.body.scale.set(1 + Math.sin(k * Math.PI) * 0.12, 1 - Math.sin(k * Math.PI) * 0.15, 1 + Math.sin(k * Math.PI) * 0.12));
  }

  async jump(id, to, players) {
    const pawn = this.pawns.get(id);
    if (!pawn) return;
    const a = pawn.group.position.clone();
    const s = this.spotFor(id, to, players);
    const b = new THREE.Vector3(s.x, BOARD_TOP, s.z);
    const h = 1.2 + a.distanceTo(b) * 0.25;
    await this.tween(750, (k) => {
      const e = easeInOut(k);
      pawn.group.position.lerpVectors(a, b, e);
      pawn.group.position.y = BOARD_TOP + Math.sin(e * Math.PI) * h;
      pawn.group.rotation.y = e * Math.PI * 2;
    });
    pawn.group.rotation.y = 0;
    pawn.index = to;
    this.flashTile(to);
  }

  flashTile(index) {
    this.placeGlow(this.landGlow, index);
    this.tween(900, (k) => (this.landGlow.material.opacity = Math.sin(k * Math.PI) * 0.45));
  }

  liftCard(deck) {
    const m = this.decks[deck];
    if (!m) return;
    const y0 = m.position.y;
    this.tween(700, (k) => { m.position.y = y0 + Math.sin(k * Math.PI) * 0.5; m.rotation.z = Math.sin(k * Math.PI) * 0.25; });
  }

  burst(at, colors, count = 120, power = 1) {
    const origin = at || new THREE.Vector3(0, 1, 0);
    const pal = colors.map((c) => new THREE.Color(c));
    for (let n = 0; n < count; n++) {
      if (this.confettiData.length >= 220) this.confettiData.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = (1.5 + Math.random() * 2.5) * power;
      this.confettiData.push({
        p: origin.clone(),
        v: new THREE.Vector3(Math.cos(a) * sp * 0.6, 3 + Math.random() * 3 * power, Math.sin(a) * sp * 0.6),
        r: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        w: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        c: pal[n % pal.length],
        life: 2.2 + Math.random(),
      });
    }
  }

  pawnPosition(id) {
    const pawn = this.pawns.get(id);
    return pawn ? pawn.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)) : new THREE.Vector3(0, 1, 0);
  }

  toScreen(v) {
    const p = v.clone().project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return { x: (p.x * 0.5 + 0.5) * rect.width, y: (-p.y * 0.5 + 0.5) * rect.height };
  }

  // ---------- Cámara
  setIdle(idle) {
    this.idle = idle;
    this.controls.enabled = !idle;
    this.resize();
    if (!idle) this.fitCamera(true);
  }

  cycleCamera() {
    this.view = (this.view + 1) % 3;
    this.fitCamera(true);
    return ['Perspectiva', 'Vista cenital', 'Seguir ficha'][this.view];
  }

  cameraGoal() {
    // Distancia para que el tablero (≈11 x 11 unidades con margen) quepa en la pantalla
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const portrait = this.camera.aspect < 1;
    const half = portrait ? 5.6 : 5.9;
    const dist = Math.max(half / Math.tan(hfov / 2), (half * (portrait ? 0.8 : 0.95)) / Math.tan(vfov / 2));
    if (this.view === 1) return { pos: new THREE.Vector3(0, dist * 1.05, 0.01), target: new THREE.Vector3(0, 0, 0) };
    if (this.view === 2 && this.activeId && this.pawns.has(this.activeId)) {
      const p = this.pawns.get(this.activeId).group.position;
      return { pos: new THREE.Vector3(p.x * 0.6, 7.5, p.z * 0.6 + 6.5), target: new THREE.Vector3(p.x, 0, p.z) };
    }
    const elev = THREE.MathUtils.degToRad(portrait ? 64 : 50);
    return {
      pos: new THREE.Vector3(0, Math.sin(elev) * dist * 1.08, Math.cos(elev) * dist * 1.08 + 0.4),
      target: new THREE.Vector3(0, 0, 0.4),
    };
  }

  fitCamera(animate) {
    const g = this.cameraGoal();
    if (!animate) { this.camera.position.copy(g.pos); this.controls.target.copy(g.target); return; }
    const p0 = this.camera.position.clone(), t0 = this.controls.target.clone();
    this.tween(900, (k) => {
      const e = easeInOut(k);
      this.camera.position.lerpVectors(p0, g.pos, e);
      this.controls.target.lerpVectors(t0, g.target, e);
    });
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // en móvil vertical, alejar la cámara para que el tablero quepa
    this.camera.fov = w < h ? 46 : 38;
    // centrar el tablero en el hueco que deja la interfaz (barra lateral o panel inferior)
    if (this.idle) this.camera.clearViewOffset();
    else if (w > 860) this.camera.setViewOffset(w, h, 162, 0, w, h);
    else this.camera.setViewOffset(w, h, 0, 70, w, h);
    this.camera.updateProjectionMatrix();
    if (!this.idle) this.fitCamera(false);
  }

  // ---------- Interacción
  bindPointer() {
    let down = null;
    const pick = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = this.raycaster.intersectObject(this.surface)[0];
      return hit ? tileAt(hit.point.x, hit.point.z) : -1;
    };
    this.canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
    this.canvas.addEventListener('pointerup', (e) => {
      if (!down || this.idle) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 8) return;
      const i = pick(e);
      if (i >= 0) this.onTileClick(i);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || this.idle) return;
      const i = pick(e);
      this.hoverIndex = i;
      this.canvas.style.cursor = i >= 0 && this.board[i].price && this.board[i].type !== 'tax' ? 'pointer' : '';
    });
  }

  // ---------- Bucle
  frame() {
    const now = performance.now();
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = now / 1000;
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      const k = Math.min(1, (now - tw.t0) / tw.dur);
      tw.update(k);
      if (k >= 1) { this.tweens.splice(i, 1); tw.resolve(); }
    }
    if (this.idle) {
      const r = 15, a = t * 0.08;
      this.camera.position.set(Math.sin(a) * r, 9.5, Math.cos(a) * r);
      this.controls.target.set(0, 0, 0);
      this.camera.lookAt(0, 0, 0);
    } else {
      if (this.view === 2 && this.activeId && !this.tweens.length) {
        const g = this.cameraGoal();
        this.controls.target.lerp(g.target, 0.04);
      }
      this.controls.update();
    }
    // Ficha activa: anillo pulsante e insignia flotante
    const active = this.activeId && this.pawns.get(this.activeId);
    this.ring.visible = !!active && active.group.visible;
    if (active) {
      this.ring.position.set(active.group.position.x, BOARD_TOP + 0.012, active.group.position.z);
      const s = 1 + Math.sin(t * 4) * 0.12;
      this.ring.scale.set(s, s, s);
      this.ring.material.opacity = 0.55 + Math.sin(t * 4) * 0.3;
    }
    for (const [id, pawn] of this.pawns) {
      pawn.badge.position.y = 0.95 + (id === this.activeId ? Math.sin(t * 3) * 0.06 + 0.06 : 0);
    }
    // Resplandor al pasar el ratón
    if (this.hoverIndex >= 0 && !this.idle) {
      this.placeGlow(this.hoverGlow, this.hoverIndex);
      this.hoverGlow.material.opacity = 0.12;
    } else this.hoverGlow.material.opacity = 0;
    // Confeti
    const cd = this.confettiData;
    for (let i = cd.length - 1; i >= 0; i--) {
      const c = cd[i];
      c.life -= dt;
      if (c.life <= 0) { cd.splice(i, 1); continue; }
      c.v.y -= 6 * dt;
      c.v.multiplyScalar(0.985);
      c.p.addScaledVector(c.v, dt);
      const floor = Math.abs(c.p.x) < BOARD / 2 + 0.15 && Math.abs(c.p.z) < BOARD / 2 + 0.15 ? BOARD_TOP + 0.01 : 0.01;
      if (c.p.y < floor) { c.p.y = floor; c.v.set(0, 0, 0); c.w.multiplyScalar(0.9); }
      c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
    }
    this.confetti.count = cd.length;
    cd.forEach((c, i) => {
      this.dummy.position.copy(c.p);
      this.dummy.rotation.copy(c.r);
      this.dummy.scale.setScalar(Math.min(1, c.life * 2));
      this.dummy.updateMatrix();
      this.confetti.setMatrixAt(i, this.dummy.matrix);
      this.confetti.setColorAt(i, c.c);
    });
    this.confetti.instanceMatrix.needsUpdate = true;
    if (this.confetti.instanceColor) this.confetti.instanceColor.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}

Board3D.prototype.screenOf = function (id) { return this.toScreen(this.pawnPosition(id)); };
