// 第一人稱擂台：場景、對手、玩家的手套、打擊特效。
import * as THREE from '../vendor/three/three.module.js';
import { Boxer, makeGlove, outlined, toon, damp, starShape } from './boxer.js';
import { MOVES, isKick } from './fight.js';
import { Street, SKY } from './street-scene.js';
import { VENUES, buildVenue, updateVenue } from './venues.js';
import { DuelScene } from './duel-scene.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const EYE = V(0, 1.6, 1.42);
const RED = 0xe5341d, CREAM = 0xfff1d0, TEAL = 0x0f6b63;

export class Arena {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b3f3c);
    this.scene.fog = new THREE.Fog(0x0b3f3c, 6, 15);
    this.cam = new THREE.PerspectiveCamera(58, 1, 0.05, 40);
    this.scene.add(this.cam);
    this.ring = new THREE.Group(); this.scene.add(this.ring);
    this.t = 0; this.shake = 0; this.freeze = 0; this.red = 0;
    this.view = { x: 0, y: 0, roll: 0 };
    this.input = { lean: 0, duck: 0, guard: false, hands: null };
    this.playerFall = 0; this.playerDown = false;
    this.orbit = 1;                 // 1 = 選單的繞場鏡頭，0 = 第一人稱
    this.menu = true;
    this.excite = 0;
    this.buildRing(); this.buildCrowd(); this.buildGloves(); this.buildLegs(); this.buildFx();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
  }

  resize() {
    const el = this.renderer.domElement.parentElement, w = el.clientWidth || 1, h = el.clientHeight || 1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * (this.quality || 1));
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.fov = w / h < 1 ? 74 : 58;   // 直拿時把視角放寬
    this.cam.updateProjectionMatrix();
  }

  // 跟不上 30fps 就降解析度
  setQuality(q) { if (q !== this.quality) { this.quality = q; this.resize(); } }

  buildRing() {
    const s = this.scene, ring = this.ring;
    this.hemi = new THREE.HemisphereLight(0xfff4dc, 0x2f6f68, 1.5); s.add(this.hemi);
    const key = new THREE.DirectionalLight(0xfff0d0, 2.6);
    key.position.set(1.8, 5, 3.2); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -2, near: 1, far: 11 });
    key.shadow.bias = -0.002; key.shadow.normalBias = 0.03;
    s.add(key, key.target); this.key = key;
    // 地板：中央印拳套標誌
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const g = c.getContext('2d');
    g.fillStyle = '#e9d9b4'; g.fillRect(0, 0, 1024, 1024);
    g.strokeStyle = '#d9452c'; g.lineWidth = 34; g.strokeRect(70, 70, 884, 884);
    g.beginPath(); g.arc(512, 512, 235, 0, 7); g.fillStyle = '#d9452c'; g.fill();
    g.beginPath(); g.arc(512, 512, 200, 0, 7); g.lineWidth = 9; g.strokeStyle = '#fff1d0'; g.stroke();
    g.fillStyle = '#fff1d0'; g.font = '900 250px "LF Display","PingFang TC","Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('拳', 512, 524);
    g.globalAlpha = 0.05; g.fillStyle = '#3a2412';
    for (let i = 0; i < 260; i++) { g.beginPath(); g.ellipse(Math.random() * 1024, Math.random() * 1024, 4 + Math.random() * 40, 2 + Math.random() * 12, Math.random() * 3, 0, 7); g.fill(); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4).rotateX(-Math.PI / 2), toon(0xffffff, { map: tex }));
    floor.receiveShadow = true;
    const apron = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1, 6.8), toon(RED)); apron.position.y = -0.51;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x072d2b })); ground.position.y = -1;
    ring.add(floor, apron, ground); Object.assign(this, { floor, apron, ground });
    // 角柱與圍繩
    const R = 2.95;
    [[-1, -1, RED], [1, -1, 0x1c5fa8], [1, 1, RED], [-1, 1, 0x1c5fa8]].forEach(([x, z, col]) => {
      const post = outlined(new THREE.CylinderGeometry(0.075, 0.075, 1.5, 16), toon(0x8b9490)); post.position.set(x * R, 0.75, z * R); ring.add(post);
      const pad = outlined(new THREE.BoxGeometry(0.2, 1.05, 0.2), toon(col)); pad.position.set(x * (R - 0.1), 0.82, z * (R - 0.1)); pad.rotation.y = Math.PI / 4; ring.add(pad);
    });
    [[0.45, RED], [0.82, CREAM], [1.19, 0x1c5fa8]].forEach(([y, col]) => {
      for (let i = 0; i < 4; i++) {
        const rope = outlined(new THREE.CylinderGeometry(0.024, 0.024, R * 2, 10), toon(col));
        rope.rotation.set(i % 2 ? Math.PI / 2 : 0, 0, i % 2 ? 0 : Math.PI / 2);
        rope.position.set(i === 1 ? R : i === 3 ? -R : 0, y, i === 0 ? -R : i === 2 ? R : 0); ring.add(rope);
      }
    });
    // 頂棚：一串串燈籠
    this.lanterns = [];
    const lg = new THREE.SphereGeometry(0.2, 18, 14).scale(1, 0.82, 1), cap = new THREE.CylinderGeometry(0.085, 0.085, 0.05, 14);
    const glow = this.glowTexture();
    for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 1.35, z = -3.6 - row * 1.8, y = 3.35 + row * 0.55 - Math.cos((i - 4) * 0.36) * 0.35;
      const m = new THREE.Group();
      const body = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: (i + row) % 3 ? 0xf0492c : 0xffc85a, fog: false }));
      m.add(body);
      for (const s2 of [-1, 1]) { const k = new THREE.Mesh(cap, new THREE.MeshBasicMaterial({ color: 0x3a1a10 })); k.position.y = s2 * 0.165; m.add(k); }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff8a4a, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.scale.setScalar(1.15); m.add(sp);
      m.position.set(x, y, z); m.userData.p = i * 0.8 + row; ring.add(m); this.lanterns.push(m);
    }
  }

  glowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), k = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(0.4, 'rgba(255,255,255,.35)'); k.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = k; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  buildCrowd() {
    const n = 230, geo = new THREE.CapsuleGeometry(0.2, 0.42, 4, 10), hg = new THREE.SphereGeometry(0.15, 14, 10);
    this.crowd = new THREE.InstancedMesh(geo, toon(0xffffff), n);
    this.heads = new THREE.InstancedMesh(hg, toon(0xffffff), n);
    const col = [0x1d837a, 0x15605a, 0x2b9488, 0xa8432f, 0x0f4e49, 0xc99a3e], skin = [0xb98158, 0x8c5c3e, 0xd49f75];
    this.seats = [];
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 46), a = -Math.PI * 1.02 + (i % 46) / 45 * Math.PI * 1.04, r = 4.6 + row * 0.85;
      this.seats.push({ x: Math.cos(a) * r + (row % 2) * 0.2, z: Math.sin(a) * r * 0.95, y: -0.25 + row * 0.42, p: Math.random() * 6, s: 0.9 + Math.random() * 0.25 });
      this.crowd.setColorAt(i, new THREE.Color(col[Math.floor(Math.random() * col.length)]).multiplyScalar(0.85));
      this.heads.setColorAt(i, new THREE.Color(skin[i % 3]).multiplyScalar(0.7));
    }
    this.crowd.frustumCulled = this.heads.frustumCulled = false;
    this.ring.add(this.crowd, this.heads);
    this.updateCrowd();
  }

  updateCrowd() {
    const m = this.m4 ||= new THREE.Matrix4(), e = Math.min(1, this.excite);
    this.seats.forEach((s, i) => {
      const y = s.y + Math.abs(Math.sin(this.t * (2 + e * 5) + s.p)) * (0.04 + e * 0.24);
      m.makeScale(s.s, s.s, s.s).setPosition(s.x, y, s.z); this.crowd.setMatrixAt(i, m);
      m.setPosition(s.x, y + 0.55 * s.s, s.z); this.heads.setMatrixAt(i, m);
    });
    this.crowd.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = true;
  }

  buildGloves() {
    this.gloves = {};
    for (const [side, s] of [['L', -1], ['R', 1]]) {
      const g = makeGlove(RED, CREAM), h = new THREE.Group();
      if (s > 0) g.scale.x = -1;
      g.rotation.y = Math.PI;                       // 拳面朝前 (-z)
      g.scale.x *= -1;
      const arm = outlined(new THREE.CylinderGeometry(0.05, 0.068, 0.5, 18).rotateX(-Math.PI / 2), toon(0xe9b48c)); arm.position.z = 0.4;
      h.add(g, arm); h.scale.setScalar(0.64);
      this.cam.add(h);
      this.gloves[side] = { h, s, pos: V(s * 0.24, -0.3, -0.6), t: 1, type: 'straight', on: 0 };
    }
  }

  // 第一人稱的腿：大腿和小腿一直線從畫面下方伸出去
  buildLegs() {
    this.kicks = {};
    for (const [side, s] of [['L', -1], ['R', 1]]) {
      const h = new THREE.Group();
      const shin = outlined(new THREE.CylinderGeometry(0.055, 0.075, 0.6, 18).rotateX(-Math.PI / 2), toon(0xe9b48c)); shin.position.z = 0.42;
      const shorts = outlined(new THREE.CylinderGeometry(0.1, 0.135, 0.42, 20).rotateX(-Math.PI / 2), toon(RED)); shorts.position.z = 0.86;
      const hem = outlined(new THREE.CylinderGeometry(0.104, 0.104, 0.05, 20).rotateX(-Math.PI / 2), toon(CREAM)); hem.position.z = 0.66;
      // 腳掌朝前，腳趾朝上
      const boot = new THREE.Group();
      const foot = outlined(new THREE.SphereGeometry(0.1, 24, 18).scale(0.72, 1.5, 0.62), toon(CREAM)); foot.position.y = 0.05;
      const cuff = outlined(new THREE.CylinderGeometry(0.074, 0.074, 0.2, 18).rotateX(-Math.PI / 2), toon(CREAM)); cuff.position.z = 0.1;
      const lace = outlined(new THREE.TorusGeometry(0.074, 0.014, 8, 22), toon(RED)); lace.position.z = 0.17;
      boot.add(foot, cuff, lace); h.add(boot, shin, shorts, hem);
      h.visible = false; this.cam.add(h);
      this.kicks[side] = { h, s, t: 9, type: 'front' };
    }
  }

  updateLegs(dt) {
    const b = this.boxer; if (!b) return;
    const aim = this.cam.worldToLocal(this.bellyPos()); aim.z += 0.2;
    for (const side of ['L', 'R']) {
      const k = this.kicks[side]; k.t += dt;
      k.h.visible = k.t < 0.52 && this.orbit < 0.3;
      if (!k.h.visible) continue;
      const q = k.t < 0.13 ? 1 - (1 - k.t / 0.13) ** 2 : k.t < 0.24 ? 1 : Math.max(0, 1 - ((k.t - 0.24) / 0.28) ** 1.6);
      const round = k.type === 'round';
      const from = V(k.s * (round ? 1.05 : 0.22), round ? -0.75 : -1.05, round ? -0.75 : -0.15);
      k.h.position.lerpVectors(from, aim, q);
      const root = V(k.s * (round ? 0.75 : 0.16), -0.95, 0.1);      // 髖部在畫面外
      const dir = root.sub(k.h.position).normalize();
      k.h.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
      if (round) k.h.rotateZ(k.s * 1.2);
    }
  }

  bellyPos() { if (this.inStreet) return this.street.aim(1.1); return this.boxer.body.localToWorld(V(0, 1.1, 0.12)); }

  buildFx() {
    this.fx = [];
    // 汗珠
    const n = this.sweatN = 60;
    this.sweat = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 6, 5), new THREE.MeshBasicMaterial({ color: 0xf4ffff }), n);
    this.sweat.frustumCulled = false;
    this.drops = Array.from({ length: n }, () => ({ p: V(0, -9, 0), v: V(0, 0, 0), life: 0 }));
    this.nextDrop = 0;
    this.scene.add(this.sweat);
    this.labels = {};
  }

  // 海報字「碰」「咚」爆炸框
  burst(text, pos, size, fill) {
    const key = text + fill;
    if (!this.labels[key]) {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d'); g.translate(128, 128);
      const star = (R, r, col, rot) => { g.beginPath(); for (let i = 0; i < 24; i++) { const q = (i % 2 ? r : R) * (0.9 + (i * 7 % 5) * 0.035), a = rot + i * Math.PI / 12; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = col; g.fill(); };
      star(126, 84, '#1b1512', 0); star(114, 76, fill, 0); star(92, 60, '#fff4dc', 0.1);
      g.fillStyle = '#1b1512'; g.font = `900 ${text.length > 1 ? 58 : 88}px "LF Display","PingFang TC","Noto Sans TC",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 5);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.labels[key] = t;
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.labels[key], transparent: true, depthTest: false, fog: false, rotation: (Math.random() - 0.5) * 0.6 }));
    s.position.copy(pos); s.renderOrder = 10; this.scene.add(s);
    this.fx.push({ s, t: 0, size });
  }

  spray(pos, dir, n) {
    for (let i = 0; i < n; i++) {
      const d = this.drops[this.nextDrop++ % this.sweatN];
      d.p.copy(pos); d.life = 0.7;
      d.v.set(dir.x * 2 + (Math.random() - 0.5) * 2.4, 1.2 + Math.random() * 1.8 + dir.y, dir.z * 1.5 + (Math.random() - 0.5) * 1.6);
    }
  }

  setOpponent(opp) {
    if (this.boxer) {
      this.ring.remove(this.boxer.root);
      this.boxer.root.traverse(o => { o.geometry?.dispose(); if (o.material && o.material.side !== THREE.BackSide) o.material.dispose(); });
    }
    this.boxer = new Boxer(opp.look);
    this.boxer.root.scale.setScalar(opp.look.bulk > 1.25 ? 1.05 : 1);
    this.ring.add(this.boxer.root);
    this.setVenue(opp.venue || 'night');
  }

  // ---------- 場景 ----------
  setVenue(id) {
    if (this.venueId === id) return;
    if (this.venue) this.ring.remove(this.venue);
    this.venueId = id; this.venue = buildVenue(id); this.ring.add(this.venue);
    const v = VENUES[id];
    this.floor.material.color.setHex(v.floor || 0xffffff); this.apron.material.color.setHex(v.apron || RED); this.ground.material.color.setHex(v.ground);
    this.lanterns.forEach(l => (l.visible = !!v.lanterns));
    this.crowd.count = this.heads.count = v.rows * 46; this.crowd.visible = this.heads.visible = v.rows > 0;
    if (!this.inStreet) this.setPlace(false);
  }

  // ---------- 雙人對打 ----------
  enterDuel(game) {
    this.duel ||= new DuelScene(this.ring);
    this.duelGame = game; this.duel.group.visible = true; this.boxer.root.visible = false; this.zoom = 0;
    for (const s of ['L', 'R']) { this.gloves[s].h.visible = false; this.kicks[s].h.visible = false; }
  }
  leaveDuel() {
    if (!this.duelGame) return;
    this.duelGame = null; this.duel.group.visible = false; this.boxer.root.visible = true;
    for (const s of ['L', 'R']) this.gloves[s].h.visible = true;
  }

  // who：出手的人
  onDuelHit(e, guarded) {
    const d = 1 - e.who, kick = isKick(e.type), p = kick ? this.duel.belly(d) : this.duel.head(d), s = d ? 1 : -1;
    const big = !guarded && (kick || e.counter || e.type === 'upper');
    p.z += 0.3; p.x -= s * 0.16; p.y += 0.06;
    if (guarded) this.duel.men[d].b.block(); else this.duel.men[d].b.hit(e.side, e.type, Math.min(1, e.dmg / 9));
    this.burst(guarded ? '防' : kick ? '踢' : e.type === 'upper' ? '轟' : e.type === 'hook' ? '碰' : '咚', p, guarded ? 0.3 : big ? 0.55 : 0.4, guarded ? '#1f8a7a' : big ? '#ffc21a' : e.who ? '#1c5fa8' : '#e5341d');
    if (!guarded) this.spray(p, { x: s, y: e.type === 'upper' ? 1.4 : 0.3, z: 0.2 }, big ? 16 : 8);
    this.shake = Math.max(this.shake, guarded ? 0.12 : big ? 0.6 : 0.3); this.freeze = guarded ? 0.02 : big ? 0.075 : 0.04;
    this.excite = Math.min(1.4, this.excite + (big ? 0.35 : 0.1));
  }

  renderDuel(dt) {
    const { cam } = this, g = this.duelGame, narrow = cam.aspect < 1;
    this.shake = Math.max(0, this.shake - dt * 3.2); this.red = 0; this.excite = Math.max(0, this.excite - dt * 0.35); this.orbit = damp(this.orbit, 0, 3.2, dt);
    this.zoom = damp(this.zoom, g.phase === 'down' || g.phase === 'over' ? 1 : 0, 2.5, dt);
    const sh = this.shake * 0.03, z = (narrow ? 2.7 : 2.62) - this.zoom * 0.3;
    cam.position.set(Math.sin(this.t * 0.4) * 0.12 + Math.sin(this.t * 71) * sh, 1.42 + Math.sin(this.t * 83) * sh, z);
    cam.lookAt(0, narrow ? 1.05 : 1.16, 0);
    this.duel.update(dt, g);
    this.lanterns.forEach(l => (l.rotation.z = Math.sin(this.t * 0.9 + l.userData.p) * 0.05));
    this.updateCrowd(); this.updateFx(dt);
    this.renderer.render(this.scene, cam);
  }

  // ---------- 街頭亂鬥 ----------
  enterStreet(game) {
    this.street ||= new Street(this.scene); this.street.camera = this.cam;
    this.street.enter(game); this.setPlace(true);
    this.streetYaw = game.yaw;
  }
  leaveStreet() { if (this.street?.game) { this.street.leave(); this.setPlace(false); } }
  setPlace(street) {
    this.ring.visible = !street;
    const v = VENUES[this.venueId || 'night'], sky = street ? SKY : v.sky, [hs, hg, hi] = (!street && v.hemi) || [0xfff4dc, 0x2f6f68, 1.5], [kc, ki] = (!street && v.key) || [0xfff0d0, 2.6];
    this.scene.background.setHex(sky); this.scene.fog.color.setHex(sky);
    [this.scene.fog.near, this.scene.fog.far] = street ? [24, 72] : v.fog;
    this.hemi.color.setHex(hs); this.hemi.groundColor.setHex(hg); this.hemi.intensity = hi; this.key.color.setHex(kc); this.key.intensity = ki;
    this.cam.far = street ? 130 : 90; this.cam.updateProjectionMatrix();
    const c = this.key.shadow.camera, r = street ? 8 : 2.5;
    Object.assign(c, { left: -r, right: r, top: street ? 8 : 3, bottom: street ? -8 : -2, near: 1, far: street ? 26 : 11 }); c.updateProjectionMatrix();
    if (!street) { this.key.position.set(1.8, 5, 3.2); this.key.target.position.set(0, 0, 0); }
    this.fx.forEach(f => this.scene.remove(f.s)); this.fx = [];
  }
  get inStreet() { return !!this.street?.game; }

  onStreetHit(e) {
    this.street.hold(e.ped);
    const kick = isKick(e.type), p = this.street.aim(kick ? 1.15 : 1.62), right = V(Math.cos(this.street.game.yaw), 0, -Math.sin(this.street.game.yaw));
    const toMe = V(this.cam.position.x - p.x, 0, this.cam.position.z - p.z).normalize();
    p.addScaledVector(toMe, 0.3).addScaledVector(right, (e.side === 'L' ? -1 : 1) * (kick ? 0.3 : 0.2)); p.y += 0.1;
    const upper = e.type === 'upper', big = e.ko || kick || upper;
    if (upper) p.y += 0.12;
    this.burst(kick ? '踢' : e.ko || e.type === 'upper' ? '轟' : e.type === 'hook' ? '碰' : '咚', p, big ? 0.34 : 0.22, big ? '#ffc21a' : '#e5341d');
    this.spray(p, { x: -toMe.x * (upper ? 0.4 : 1), y: upper ? 2.2 : 0.6, z: -toMe.z * (upper ? 0.4 : 1) }, big ? 14 : 6);
    this.shake = Math.max(this.shake, big ? 0.55 : 0.25); this.freeze = big ? 0.07 : 0.035;
  }

  renderStreet(dt) {
    const { cam, view, input } = this, g = this.street.game;
    this.shake = Math.max(0, this.shake - dt * 3.2); this.red = Math.max(0, this.red - dt * 2.4); this.orbit = damp(this.orbit, 0, 6, dt);
    const lean = THREE.MathUtils.clamp(input.lean || 0, -1.7, 1.7), k = g.act ? 0.8 : 0.1;      // 只有閃躲時身體才移動，轉彎時鏡頭保持水平
    view.x = damp(view.x, lean * 0.3 * k, 14, dt);
    view.y = damp(view.y, -THREE.MathUtils.clamp(input.duck || 0, 0, 1.7) * 0.3, 14, dt);
    view.roll = damp(view.roll, g.act ? -lean * 0.02 : 0, 6, dt);
    let d = g.yaw - this.streetYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.streetYaw += d * (1 - Math.exp(-dt * 14));
    const y = this.streetYaw, sh = this.shake * 0.014, bob = Math.sin(g.walked * 3.2) * 0.008 * Math.min(1, g.speed / 1.5);
    cam.position.set(g.x + Math.cos(y) * view.x + Math.sin(this.t * 71) * sh, 1.6 + view.y + bob + Math.sin(this.t * 83) * sh, g.z - Math.sin(y) * view.x);
    cam.rotation.set(-0.045, y, view.roll, 'YXZ');
    this.key.position.set(g.x + 5, 12, g.z + 5); this.key.target.position.set(g.x - Math.sin(y) * 4, 0, g.z - Math.cos(y) * 4);
    this.street.update(dt, this.t);
    cam.updateMatrixWorld();
    this.updateGloves(dt); this.updateLegs(dt); this.updateFx(dt);
    this.renderer.render(this.scene, cam);
  }

  headPos() { if (this.inStreet) return this.street.aim(1.62); return this.boxer.head.getWorldPosition(V(0, 0, 0)); }

  throwPunch(side, type) {
    if (isKick(type)) { Object.assign(this.kicks[side], { t: 0, type }); return; }
    const g = this.gloves[side]; g.t = 0; g.type = type;
  }

  onHit(e) {
    if (isKick(e.type)) return this.onKick(e);
    const p = this.headPos(); p.z += 0.2;
    const strong = e.stun || e.counter || e.type === 'upper';
    this.boxer.hit(e.side, e.type, Math.min(1, e.dmg / 12));
    p.x += (e.side === 'L' ? -0.16 : 0.16) * (e.type === 'straight' ? 0.7 : 1); p.y += 0.06 + Math.random() * 0.08;
    this.burst(e.type === 'upper' ? '轟' : strong || e.type === 'hook' ? '碰' : '咚', p, strong ? 0.52 : 0.38, strong ? '#ffc21a' : '#e5341d');
    this.spray(p, { x: e.side === 'L' ? 1 : -1, y: e.type === 'upper' ? 1.5 : 0, z: -0.6 }, strong ? 16 : 8);
    this.shake = Math.max(this.shake, strong ? 0.5 : 0.25); this.freeze = strong ? 0.075 : 0.04;
    this.excite = Math.min(1.4, this.excite + (strong ? 0.35 : 0.12));
  }
  onKick(e) {
    const p = this.bellyPos(); p.z += 0.22; p.y += 0.12;
    this.boxer.hit(e.side, e.type, Math.min(1, e.dmg / 12));
    const tag = p.clone(); tag.x += e.side === 'L' ? 0.27 : -0.27; tag.y += 0.2;      // 別蓋住腳
    this.burst('踢', tag, 0.46, '#ffc21a');
    this.spray(p, { x: e.side === 'L' ? 1 : -1, y: 0.4, z: -0.6 }, 16);
    this.shake = Math.max(this.shake, 0.6); this.freeze = 0.085;
    this.excite = Math.min(1.4, this.excite + 0.35);
  }
  onOppBlock(e) {
    if (this.inStreet) {
      this.street.hold(e.ped);
      const p = this.street.aim(1.55), k = V(this.cam.position.x - p.x, 0, this.cam.position.z - p.z).normalize();
      this.burst('防', p.addScaledVector(k, 0.42), 0.18, '#1f8a7a'); this.shake = Math.max(this.shake, 0.1); return;
    }
    this.boxer.block();
    const p = isKick(e.type) ? this.bellyPos() : this.headPos(); p.z += 0.32; p.x += e.side === 'L' ? -0.12 : 0.12;
    this.burst('防', p, 0.27, '#1f8a7a'); this.shake = Math.max(this.shake, 0.1);
  }
  onHurt(e, blocked) {
    this.shake = Math.max(this.shake, blocked ? (e.heavy ? 0.6 : 0.3) : 1.1); if (!blocked) this.red = 1;
    this.view.roll += (e.side || 1) * (blocked ? 0.03 : 0.12);
    this.freeze = blocked ? 0.03 : 0.07;
  }
  cheer(n = 1) { this.excite = Math.max(this.excite, n); }

  render(dt, act, state) {
    this.t += dt;
    if (this.freeze > 0) { this.freeze -= dt; dt *= 0.08; }
    if (this.inStreet) return this.renderStreet(dt);
    updateVenue(this.venue, this.t, dt);
    if (this.duelGame) return this.renderDuel(dt);
    const { cam, view, input } = this;
    this.shake = Math.max(0, this.shake - dt * 3.2); this.red = Math.max(0, this.red - dt * 2.4);
    this.excite = Math.max(0, this.excite - dt * 0.35);

    // 鏡頭跟著玩家的身體閃躲
    const live = !this.menu;
    this.orbit = damp(this.orbit, live ? 0 : 1, 3.2, dt);
    view.x = damp(view.x, live ? THREE.MathUtils.clamp(input.lean, -1.7, 1.7) * 0.27 : 0, 16, dt);
    view.y = damp(view.y, live ? -Math.max(0, Math.min(1.7, input.duck)) * 0.27 : 0, 16, dt);
    view.roll = damp(view.roll, live ? -Math.max(-1.5, Math.min(1.5, input.lean)) * 0.05 : 0, 10, dt);
    this.playerFall = damp(this.playerFall, this.playerDown ? 1 : 0, this.playerDown ? 5 : 3, dt);
    const o = this.orbit, a = (Math.sin(this.t * 0.25) * 0.32 + 0.12) * (1 - (this.near || 0) * 0.6), f = this.playerFall, sh = this.shake * 0.035;
    const portrait = cam.aspect < 1;
    const ox = Math.sin(a) * 2.5, oz = Math.cos(a) * 2.5;
    cam.position.set(
      (EYE.x + view.x) * (1 - o) + ox * o + Math.sin(this.t * 71) * sh,
      (EYE.y + view.y + Math.sin(this.t * 2.6) * 0.006) * (1 - o) + 1.5 * o - f * 1.15 + Math.sin(this.t * 83) * sh,
      EYE.z * (1 - o) + oz * o);
    // 選單時角色偏右，把左側讓給文字
    // 換臉時鏡頭靠近，看得清楚
    const near = this.near = damp(this.near || 0, this.closeup && !live ? 1 : 0, 5, dt);
    if (near > 0.001) { cam.position.x *= 1 - near * 0.44; cam.position.z *= 1 - near * 0.44; cam.position.y += near * 0.14; }
    const shift = o * (portrait ? 0 : -0.62 * (1 - near * 0.44));
    cam.lookAt(shift * Math.cos(a) + view.x * 0.35, 1.47 + near * (portrait ? 0.06 : 0.16) + (portrait ? -0.3 * o : 0) + view.y * 0.25 + f * 0.9, -shift * Math.sin(a) * o);
    cam.rotateZ(view.roll + f * 0.55);

    const b = this.boxer;
    if (b) {
      if (act) act.heavy = MOVES[act.move].heavy;
      Object.assign(b.pose, { action: act || null, guard: false, stunned: false, down: false, cheer: false, show: this.closeup && !live }, state);
      b.update(dt, EYE);
    }
    this.updateGloves(dt);
    this.updateLegs(dt);
    this.lanterns.forEach(l => (l.rotation.z = Math.sin(this.t * 0.9 + l.userData.p) * 0.05));
    this.updateCrowd();
    this.updateFx(dt);
    this.renderer.render(this.scene, cam);
  }

  updateGloves(dt) {
    const cam = this.cam, target = this.boxer ? cam.worldToLocal(this.headPos()) : V(0, 0, -1.4);
    const wide = Math.min(1, cam.aspect / 1.2);
    for (const side of ['L', 'R']) {
      const g = this.gloves[side], s = g.s, hand = this.input.hands?.[side];
      g.t += dt;
      // 待命位置跟著真實的手移動
      const rest = V(s * 0.25 * wide, -0.25, -0.6);
      if (hand) { rest.x += THREE.MathUtils.clamp(hand.x - s * 0.35, -0.7, 0.7) * 0.14; rest.y += THREE.MathUtils.clamp(hand.y + 0.1, -1.2, 0.9) * 0.16; }
      if (this.input.guard) { rest.x = rest.x * 0.62; rest.y += 0.045; rest.z = -0.52; }
      if (this.orbit > 0.05) rest.y -= this.orbit * 1.4;
      if (this.playerDown) rest.y -= 0.25;
      let rate = 18;
      const hit = target.clone(); hit.z += 0.17; hit.x += s * 0.05;
      if (g.t < 0.075) {
        rate = 48; const q = g.t / 0.075;
        if (g.type === 'hook') hit.x += s * 0.55 * (1 - q); else if (g.type === 'upper') hit.y -= 0.5 * (1 - q) + 0.07;
        rest.copy(hit);
      } else if (g.t < 0.13) { rest.copy(hit); rate = 60; }
      for (const k of 'xyz') g.pos[k] = damp(g.pos[k], rest[k], rate, dt);
      g.h.position.copy(g.pos);
      const out = THREE.MathUtils.clamp((-g.pos.z - 0.6) / 0.6, 0, 1);
      const yaw = g.type === 'hook' ? s * 1.05 * out : s * 0.12, pitch = g.type === 'upper' ? 0.95 * out : 0.35 * (1 - out);
      g.h.rotation.set(damp(g.h.rotation.x, pitch, 30, dt), damp(g.h.rotation.y, yaw + s * 0.16 * (1 - out), 30, dt), s * 0.25 * (1 - out));
    }
  }

  updateFx(dt) {
    this.fx = this.fx.filter(f => {
      f.t += dt; const k = Math.min(1, f.t / 0.07);
      f.s.scale.setScalar(f.size * (0.5 + 0.65 * k - Math.min(0.15, f.t * 0.6)));
      f.s.material.opacity = f.t < 0.24 ? 1 : Math.max(0, 1 - (f.t - 0.24) / 0.14);
      if (f.t < 0.38) return true;
      this.scene.remove(f.s); f.s.material.dispose(); return false;
    });
    const m = this.m4;
    this.drops.forEach((d, i) => {
      if (d.life > 0) { d.life -= dt; d.v.y -= 7 * dt; d.p.addScaledVector(d.v, dt); } else d.p.y = -9;
      m.makeScale(1, 1, 1).setPosition(d.p.x, d.p.y, d.p.z); this.sweat.setMatrixAt(i, m);
    });
    this.sweat.instanceMatrix.needsUpdate = true;
  }
}
