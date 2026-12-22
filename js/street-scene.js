// 街頭亂鬥的畫面：傍晚的老街、路人、被打飛的特效。
import * as THREE from '../vendor/three/three.module.js';
import { toon, outlined, damp, starShape } from './boxer.js';
import { Merger } from './lowpoly.js';
import { BLOCK, ROAD } from './street.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const INK = 0x1b1512, CREAM = 0xfff1d0, RED = 0xe5341d, TEAL = 0x1f8a7a, GOLD = 0xffc21a, BLUE = 0x1c5fa8;
const SKY = 0xf7a35c, N = 4;                         // N×N 個不同街區循環，隨玩家搬到最近的位置
const SIGNS = ['鍋貼', '滷肉飯', '茶行', '理髮', '五金', '麵店', '當舖', '冰果室', '藥局', '旅社', '書店', '豆花', '洗衣', '茶室', '米店', '金紙'];

// 固定種子，讓街道每次都長一樣
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

export class Street {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.peds = new Map(); this.pool = {}; this.shapes = {};
    this.solid = toon(0xffffff, { vertexColors: true });
    this.flat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    this.twinkles = [];
    this.build();
  }

  build() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(130, 130).rotateX(-Math.PI / 2), toon(0x3d6f69)); ground.receiveShadow = true;
    this.ground = ground; this.group.add(ground);
    // 夕陽跟著鏡頭走，永遠在遠方
    this.sky = new THREE.Group();
    const sun = new THREE.Mesh(new THREE.CircleGeometry(11, 48), new THREE.MeshBasicMaterial({ color: 0xffe2a0, fog: false })); sun.position.set(0, 13, -88);
    const cloud = new Merger();
    const r = seeded(77);
    for (let i = 0; i < 16; i++) { const a = r() * 6.28, y = 20 + r() * 24; for (let j = 0; j < 4; j++) cloud.ball(3 + r() * 3, 0xffc98f, [Math.cos(a + j * 0.05) * 86, y + r() * 1.5, Math.sin(a + j * 0.05) * 86], [1.5, 0.5, 1]); }
    this.sky.add(sun, new THREE.Mesh(cloud.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    this.group.add(this.sky);
    this.signMat = new THREE.MeshBasicMaterial({ map: this.signAtlas() });
    this.blocks = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) this.blocks.push(this.block(i, j));
  }

  // 16 塊直式招牌拼成一張貼圖
  signAtlas() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
    const g = c.getContext('2d'), bg = ['#e5341d', '#fff1d0', '#0f6b63', '#ffc21a'], fg = ['#fff1d0', '#e5341d', '#fff1d0', '#1b1512'];
    SIGNS.forEach((s, i) => {
      const x = (i % 8) * 128, y = Math.floor(i / 8) * 512, k = i % 4;
      g.fillStyle = '#1b1512'; g.fillRect(x, y, 128, 512);
      g.fillStyle = bg[k]; g.fillRect(x + 7, y + 7, 114, 498);
      g.fillStyle = fg[k]; g.textAlign = 'center'; g.textBaseline = 'middle';
      const size = s.length > 2 ? 100 : 108; g.font = `900 ${size}px "LF Display","PingFang TC","Noto Sans TC",sans-serif`;
      [...s].forEach((ch, n) => g.fillText(ch, x + 64, y + 256 + (n - (s.length - 1) / 2) * (s.length > 2 ? 150 : 190)));
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  block(i, j) {
    const r = seeded(1000 + i * 91 + j * 517), solid = new Merger(), ink = new Merger(), signs = new Merger();
    const pick = a => a[Math.floor(r() * a.length)];
    const H = BLOCK / 2 - ROAD;                       // 街區半寬
    solid.box(H * 2, 0.06, H * 2, 0xe9d9b4, [0, 0.03, 0]);
    solid.box(H * 2 + 0.24, 0.05, H * 2 + 0.24, 0xb9a06e, [0, 0.022, 0]);
    // 每一邊三間店面
    for (let side = 0; side < 4; side++) {
      const a = side * Math.PI / 2, cos = Math.cos(a), sin = Math.sin(a), face = H - 1.5;
      const at = (u, y, out) => [u * cos + out * sin, y, -u * sin + out * cos];     // u：沿著街，out：朝馬路
      const wide = [face * 2 / 3, face * 2 / 3, face * 2 / 3];
      let u = -face;
      wide.forEach(w => {
        const h = 4.2 + r() * 5.5, mid = u + w / 2, dep = 3.4, wall = pick([CREAM, 0xe98a5a, 0x2b9488, 0xf0b84a, 0xd9553c, 0x79b8a6, 0xf6dfae]);
        const box = (bw, bh, bd, c, p) => solid.box(bw, bh, bd, c, p, [0, a, 0]);
        const line = (bw, bh, bd, p, o = 0.05) => ink.box(bw + o * 2, bh + o * 2, bd + o * 2, INK, p, [0, a, 0]);
        box(w - 0.04, h, dep, wall, at(mid, h / 2, face - dep / 2)); line(w - 0.04, h, dep, at(mid, h / 2, face - dep / 2));
        box(w + 0.1, 0.25, dep + 0.2, 0xfff1d0, at(mid, h, face - dep / 2)); line(w + 0.1, 0.25, dep + 0.2, at(mid, h, face - dep / 2), 0.04);
        // 店門、窗戶
        box(w - 0.8, 2.3, 0.06, 0x23423f, at(mid, 1.2, face)); box(w - 1.1, 1.9, 0.08, pick([0xffd98a, 0xffe9b8, 0x3b2a22]), at(mid, 1.05, face + 0.01));
        for (let y = 4; y < h - 0.8; y += 1.75) for (const k of [-0.26, 0.26]) { box(1.05, 1.05, 0.06, 0x1b1512, at(mid + k * w, y, face)); box(0.9, 0.9, 0.08, r() < 0.55 ? 0xffe08a : 0x4b7f86, at(mid + k * w, y, face + 0.01)); }
        // 條紋雨棚
        const c1 = pick([RED, TEAL, BLUE, GOLD]), strips = 6, sw = (w - 0.3) / strips;
        for (let k = 0; k < strips; k++) solid.box(sw, 0.07, 1.25, k % 2 ? CREAM : c1, at(u + 0.15 + sw * (k + 0.5), 2.72, face + 0.55), [0.32, a, 0]);
        ink.box(w - 0.2, 0.15, 1.33, INK, at(mid, 2.72, face + 0.55), [0.32, a, 0]);
        // 直式招牌，伸出來給路上的人看
        const s = Math.floor(r() * SIGNS.length), uv = [(s % 8) / 8, 1 - (Math.floor(s / 8) + 1) / 2, 1 / 8, 1 / 2];
        const sp = at(u + 0.35, 4.35, face + 0.62), pl = new THREE.PlaneGeometry(0.72, 2.5);
        signs.add(pl, 0xffffff, [sp[0] + cos * 0.05, sp[1], sp[2] - sin * 0.05], [0, a + Math.PI / 2, 0], uv);
        signs.add(pl, 0xffffff, [sp[0] - cos * 0.05, sp[1], sp[2] + sin * 0.05], [0, a - Math.PI / 2, 0], uv);
        box(0.08, 2.5, 0.72, INK, sp); line(0.08, 2.5, 0.72, sp, 0.04);
        // 騎樓前的東西：機車、盆栽、攤車
        const what = r(), ou = face + 1.05;
        if (what < 0.36) this.scooter(solid, ink, at(mid, 0.06, ou), a + (r() - 0.5) * 0.4, pick([RED, TEAL, GOLD, CREAM, BLUE]));
        else if (what < 0.62) { solid.tube(0.24, 0.17, 0.4, 0xb5532f, at(mid - 0.8, 0.26, ou)); solid.ball(0.36, 0x2f7d4f, at(mid - 0.8, 0.78, ou), [1, 1.15, 1]); }
        else if (what < 0.8) {
          box(1.5, 0.8, 0.7, pick([RED, TEAL]), at(mid, 0.55, ou)); line(1.5, 0.8, 0.7, at(mid, 0.55, ou), 0.03); box(1.6, 0.06, 0.8, 0xd9d2bf, at(mid, 0.98, ou));
          for (const k of [-0.65, 0.65]) solid.tube(0.025, 0.025, 1.1, 0x5a4a3a, at(mid + k, 1.5, ou)); box(1.8, 0.07, 1, GOLD, at(mid, 2.08, ou));
          for (const k of [-0.4, 0, 0.4]) solid.tube(0.17, 0.17, 0.18, 0xc9c2ae, at(mid + k, 1.1, ou));
        }
        u += w;
      });
      // 路中央虛線、斑馬線
      for (let k = -2; k <= 2; k++) solid.box(0.16, 0.012, 1.7, 0xf3e3b8, at(k * 3.2, 0.01, H + ROAD), [0, a + Math.PI / 2, 0]);
      for (let k = 0; k < 6; k++) solid.box(0.42, 0.012, 1.7, CREAM, at(-H + 0.9, 0.012, H + 0.7 + k * 1.3), [0, a + Math.PI / 2, 0]);
      // 路燈
      const lp = at(-H + 0.4, 0, H - 0.35);
      solid.tube(0.05, 0.07, 4.2, 0x23423f, [lp[0], 2.1, lp[2]]); solid.ball(0.2, 0xfff0b0, [lp[0], 4.3, lp[2]]);
    }
    // 橫跨馬路的燈籠串
    for (const alongZ of [0, 1]) for (let k = 0; k < 7; k++) {
      const s = (k - 3) / 3, y = 4.9 - (1 - s * s) * 0.55, p = alongZ ? [H + ROAD + s * ROAD, y, -3] : [3, y, H + ROAD + s * ROAD];
      ink.ball(0.235, INK, p, [1, 0.85, 1]); solid.ball(0.21, k % 2 ? 0xf0492c : 0xffc85a, p, [1, 0.85, 1]);
    }
    const g = new THREE.Group(), body = new THREE.Mesh(solid.build(), this.solid);
    body.receiveShadow = true;
    g.add(body, new THREE.Mesh(ink.build(), this.ink), new THREE.Mesh(signs.build(), this.signMat));
    g.userData = { i, j }; this.group.add(g);
    return g;
  }

  scooter(m, ink, [x, y, z], rot, color) {
    const c = Math.cos(rot), s = Math.sin(rot), at = (u, h, v = 0) => [x + u * c + v * s, y + h, z - u * s + v * c], R = [0, rot, 0];
    for (const u of [-0.55, 0.55]) m.add(new THREE.TorusGeometry(0.2, 0.07, 8, 16), INK, at(u, 0.24), R);
    m.box(0.72, 0.28, 0.3, color, at(-0.32, 0.55), R).box(0.6, 0.09, 0.28, INK, at(-0.3, 0.75), R).box(0.45, 0.08, 0.28, color, at(0.15, 0.36), R)
      .box(0.1, 0.72, 0.3, color, at(0.45, 0.62), R).box(0.06, 0.05, 0.62, INK, at(0.42, 1.02), R).ball(0.075, 0xfff0b0, at(0.52, 0.88));
    ink.box(0.78, 0.34, 0.36, INK, at(-0.32, 0.55), R); ink.box(0.16, 0.78, 0.36, INK, at(0.45, 0.62), R);
  }

  // ---------- 路人 ----------
  shape(id) {
    if (this.shapes[id]) return this.shapes[id];
    const L = {
      office: { skin: 0xf0c298, top: 0xfffaf0, legs: 0x2c3550, shoe: INK, sleeve: 0xfffaf0 },
      tourist: { skin: 0xf3b48a, top: 0x3fa7a0, legs: 0xc9a36a, shoe: 0xffffff, shorts: true },
      hipster: { skin: 0xe0a878, top: 0xd99a2b, legs: 0x3a4a5e, shoe: 0x7a3b22, sleeve: 0xd99a2b },
      auntie: { skin: 0xf0b98a, top: 0xd8407a, legs: 0x4a3a66, shoe: 0xe5341d, wide: 1.12 },
      uncle: { skin: 0xd9965f, top: 0xfffaf0, legs: 0x3d6b8f, shoe: 0x2d7dd2, shorts: true, wide: 1.2 },
      big: { skin: 0xb8743f, top: 0x231f2b, legs: 0x5a5148, shoe: INK, wide: 1.5, tall: 1.13 },
    }[id], w = L.wide || 1, dark = 0x2a2320;
    const body = new Merger();
    body.ball(0.23, L.top, [0, 1.2, 0], [w, 1.15, 0.72 * w]).ball(0.21, L.top, [0, 0.99, 0.01], [w, 0.85, 0.78 * w]).ball(0.2, L.legs, [0, 0.84, 0], [1.02 * w, 0.62, 0.78 * w]).tube(0.06, 0.075, 0.14, L.skin, [0, 1.46, 0]);
    if (id === 'office') body.box(0.07, 0.34, 0.02, RED, [0, 1.2, 0.172], [-0.05, 0, 0]).ball(0.04, RED, [0, 1.385, 0.13]);
    if (id === 'tourist') body.box(0.17, 0.12, 0.09, INK, [0, 1.1, 0.2]).tube(0.045, 0.045, 0.07, 0x777777, [0, 1.1, 0.26], [Math.PI / 2, 0, 0]).box(0.02, 0.36, 0.02, INK, [-0.09, 1.31, 0.15], [0, 0, 0.35]).box(0.02, 0.36, 0.02, INK, [0.09, 1.31, 0.15], [0, 0, -0.35]).box(0.36, 0.42, 0.16, 0xe98a5a, [0, 1.2, -0.23]);
    if (id === 'auntie') for (const [x, y] of [[-0.12, 1.28], [0.1, 1.2], [-0.06, 1.08], [0.13, 1.03], [0.02, 1.33]]) body.ball(0.035, GOLD, [x, y, 0.165 + (y < 1.15 ? 0.02 : 0)], [1, 1, 0.4]);
    if (id === 'uncle') { body.ball(0.09, L.skin, [0, 1.385, 0.075], [1.1, 0.7, 0.8]); for (const s of [-1, 1]) body.ball(0.085, L.skin, [s * 0.235, 1.33, 0]); }
    if (id === 'big') body.box(0.2, 0.03, 0.02, GOLD, [0, 1.36, 0.225]).ball(0.045, GOLD, [0, 1.31, 0.245]);
    if (id === 'hipster') body.add(new THREE.TorusGeometry(0.1, 0.045, 8, 18), RED, [0, 1.42, 0.02], [Math.PI / 2, 0, 0]);

    const head = ko => {
      const m = new Merger();
      m.ball(0.165, L.skin, [0, 0.12, 0], [0.95, 1.06, 0.98]).ball(0.032, new THREE.Color(L.skin).multiplyScalar(0.86).getHex(), [0, 0.1, 0.165]);
      for (const s of [-1, 1]) {
        m.ball(0.034, L.skin, [s * 0.158, 0.11, 0], [0.6, 1, 0.8]);
        if (ko) for (const z of [0.8, -0.8]) m.box(0.075, 0.018, 0.02, INK, [s * 0.06, 0.155, 0.158], [0, s * 0.3, z]);
        else m.ball(0.036, 0xffffff, [s * 0.06, 0.15, 0.137], [1, 1.1, 0.5]).ball(0.018, INK, [s * 0.058, 0.15, 0.155], [1, 1.1, 0.5]);
        if (!ko || id !== 'big') m.box(0.075, 0.018, 0.02, dark, [s * 0.062, 0.215, 0.148], [0, s * 0.3, id === 'big' || id === 'uncle' ? s * 0.3 : -s * 0.1]);
      }
      m.ball(ko ? 0.045 : 0.03, 0x5a1712, [0, 0.03, 0.145], [1.2, ko ? 1.1 : 0.35, 0.4]);
      if (id === 'office') { m.add(new THREE.SphereGeometry(0.175, 18, 10, 0, 7, 0, 1.3), dark, [0, 0.13, -0.015], [-0.3, 0, 0]); for (const s of [-1, 1]) m.add(new THREE.TorusGeometry(0.046, 0.008, 6, 18), INK, [s * 0.062, 0.15, 0.17]); }
      if (id === 'tourist') m.tube(0.13, 0.17, 0.12, CREAM, [0, 0.27, 0]).tube(0.17, 0.27, 0.05, CREAM, [0, 0.2, 0]).tube(0.172, 0.174, 0.03, RED, [0, 0.235, 0]);
      if (id === 'hipster') m.add(new THREE.SphereGeometry(0.18, 18, 10, 0, 7, 0, 1.35), TEAL, [0, 0.14, -0.01], [-0.2, 0, 0]).ball(0.045, CREAM, [0, 0.335, -0.05]).ball(0.12, 0x6b3f22, [0, 0.0, 0.045], [1.05, 0.7, 0.9]).ball(0.035, 0x5a1712, [0, 0.035, 0.155], [1.1, 0.4, 0.4]);
      if (id === 'auntie') { for (let k = 0; k < 13; k++) { const a = k * 0.55; m.ball(0.075, 0x4b2a4a, [Math.cos(a) * 0.13, 0.22 + (k % 3) * 0.035, Math.sin(a) * 0.12 - 0.04]); } m.ball(0.12, 0x4b2a4a, [0, 0.27, -0.03]); for (const s of [-1, 1]) m.ball(0.022, GOLD, [s * 0.165, 0.05, 0.01]); }
      if (id === 'uncle') { for (const s of [-1, 1]) m.ball(0.05, 0x8a8078, [s * 0.145, 0.16, -0.03], [0.6, 1.1, 1.3]); m.ball(0.03, 0x8a8078, [-0.03, 0.062, 0.158], [1.4, 0.5, 0.6]).ball(0.03, 0x8a8078, [0.03, 0.062, 0.158], [1.4, 0.5, 0.6]); }
      if (id === 'big') { m.add(new THREE.SphereGeometry(0.172, 18, 10, 0, 7, 0, 0.95), dark, [0, 0.13, -0.01], [-0.15, 0, 0]); if (!ko) m.box(0.26, 0.062, 0.03, INK, [0, 0.15, 0.158]); }
      return m.build();
    };
    // 手臂朝下，支點在肩膀；腿的支點在髖部
    const arm = new Merger().tube(0.062 * Math.sqrt(w), 0.056, 0.28, L.sleeve || L.top, [0, -0.13, 0]).tube(0.05, 0.042, 0.28, L.sleeve || L.skin, [0, -0.38, 0]).ball(0.068, L.skin, [0, -0.55, 0.01]);
    if (id === 'uncle') arm.tube(0.066, 0.06, 0.28, L.skin, [0, -0.13, 0]);
    const leg = new Merger().tube(0.095, 0.08, 0.4, L.legs, [0, -0.17, 0]).tube(0.066, 0.052, 0.4, L.shorts ? L.skin : L.legs, [0, -0.52, 0]).ball(0.085, L.shoe, [0, -0.76, 0.05], [0.8, 0.6, 1.45]);
    return (this.shapes[id] = { body: body.build(), head: head(false), ouch: head(true), arm: arm.build(), leg: leg.build(), w, tall: L.tall || 1 });
  }

  makePed(id) {
    const s = this.shape(id), root = new THREE.Group(), tilt = new THREE.Group(), mk = g => outlined(g, this.solid);
    const p = { root, tilt, body: mk(s.body), head: mk(s.head), ouch: mk(s.ouch), arms: {}, legs: {}, id, wob: 0 };
    p.head.position.y = p.ouch.position.y = 1.52; p.ouch.visible = false;
    tilt.add(p.body, p.head, p.ouch);
    for (const k of [-1, 1]) {
      p.arms[k] = mk(s.arm); p.arms[k].position.set(k * 0.25 * s.w, 1.36, 0);
      p.legs[k] = mk(s.leg); p.legs[k].position.set(k * 0.105 * s.w, 0.82, 0);
      tilt.add(p.arms[k], p.legs[k]);
    }
    tilt.position.y = 0.95; tilt.children.forEach(c => (c.position.y -= 0.95));   // 飛起來時繞著腰轉
    root.add(tilt); root.scale.setScalar(s.tall);
    this.stars ||= starShape(5, 0.055, 0.024);
    p.stars = new THREE.Group();
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(this.starGeo ||= new THREE.ShapeGeometry(this.stars), this.starMat ||= new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide })); m.position.set(Math.cos(i * 1.57) * 0.26, 0, Math.sin(i * 1.57) * 0.26); p.stars.add(m); }
    p.stars.position.y = 0.98; tilt.add(p.stars);
    // 要出手時頭上冒驚嘆號
    p.mark = new THREE.Mesh(this.markGeo ||= new Merger().box(0.1, 0.26, 0.06, RED, [0, 0.17, 0]).ball(0.06, RED, [0, -0.06, 0]).build(), this.flat); p.mark.position.y = 2.12; root.add(p.mark);
    // 血條：打過才出現
    const bar = (w, h, c, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, fog: false })); m.position.z = z; return m; };
    p.bar = new THREE.Group(); p.fill = bar(0.38, 0.035, GOLD, 0.01); p.fill.geometry.translate(0.19, 0, 0); p.fill.position.x = -0.19;
    p.bar.add(bar(0.41, 0.065, INK, 0), p.fill); p.bar.position.y = 1.95; root.add(p.bar);
    return p;
  }

  enter(game) {
    this.game = game; this.group.visible = true;
    this.clear();
  }
  leave() { this.game = null; this.group.visible = false; this.clear(); }
  clear() {
    for (const m of this.peds.values()) this.release(m);
    this.peds.clear();
    this.twinkles.forEach(t => this.group.remove(t.m)); this.twinkles = [];
  }
  release(m) { this.group.remove(m.root); (this.pool[m.id] ||= []).push(m); }

  update(dt, t) {
    const g = this.game, P = BLOCK * N;
    for (const b of this.blocks) {
      const bx = (b.userData.i + 0.5) * BLOCK, bz = (b.userData.j + 0.5) * BLOCK;
      b.position.set(bx + P * Math.round((g.x - bx) / P), 0, bz + P * Math.round((g.z - bz) / P));
    }
    this.ground.position.set(g.x, 0, g.z); this.sky.position.set(g.x, 0, g.z);
    const live = new Set();
    for (const p of g.peds) {
      live.add(p.id);
      let m = this.peds.get(p.id);
      if (!m) {
        m = this.pool[p.type.id]?.pop() || this.makePed(p.type.id);
        m.tilt.rotation.set(0, 0, 0); m.wob = 0; m.fill.scale.x = 1; this.group.add(m.root); this.peds.set(p.id, m);
      }
      this.pose(m, p, g, dt, t);
    }
    for (const [id, m] of this.peds) if (!live.has(id)) { this.release(m); this.peds.delete(id); }
    this.twinkles = this.twinkles.filter(w => {
      w.t += dt; w.m.scale.setScalar(Math.sin(Math.min(1, w.t / 0.7) * Math.PI) * 5 + 0.01); w.m.rotation.z = w.t * 5;
      if (w.t < 0.7) return true; this.group.remove(w.m); return false;
    });
  }

  pose(m, p, g, dt, t) {
    const a = g.act?.ped === p ? g.act : null, ko = p.state === 'fly', dazed = p.dazed > g.time;
    m.head.visible = !ko && p.state !== 'hurt' && !dazed; m.ouch.visible = !m.head.visible;
    m.stars.visible = dazed; m.stars.rotation.y = t * 4;
    m.mark.visible = p.state === 'angry' && !dazed && Math.hypot(p.x - g.x, p.z - g.z) > 3.2; m.mark.position.y = 2.12 + Math.sin(t * 9) * 0.04; m.mark.rotation.y = -p.face + g.yaw;
    const hp = Math.max(0, p.hp / p.type.hp);
    m.bar.visible = !ko && hp < 1; m.bar.rotation.y = g.yaw - p.face; m.fill.scale.x = damp(m.fill.scale.x, Math.max(0.001, hp), 14, dt); m.fill.material.color.setHex(hp < 0.35 ? RED : GOLD);
    if (ko) {
      // 拋物線飛走，最後在天上閃一下
      const f = p.fly, s = p.t;
      m.root.position.set(f.x + f.vx * s, Math.max(0, f.vy * s - 3.2 * s * s) + 0.1, f.z + f.vz * s);
      m.root.scale.setScalar(Math.max(0.05, 1 - s * 0.42));
      m.tilt.rotation.x -= f.spin * dt; m.tilt.rotation.z += f.spin * 0.4 * dt;
      for (const k of [-1, 1]) { m.arms[k].rotation.set(Math.sin(t * 20 + k) * 0.6, 0, k * 2); m.legs[k].rotation.x = Math.sin(t * 18 + k * 2) * 0.9; }
      m.root.visible = s < 1.75;
      if (s > 1.7 && !p.gone) {
        p.gone = true;
        const w = new THREE.Mesh(this.starGeo, new THREE.MeshBasicMaterial({ color: 0xfff6d0, fog: false, side: THREE.DoubleSide }));
        w.position.copy(m.root.position).setY(Math.max(4, m.root.position.y)); w.quaternion.setFromEuler(new THREE.Euler(0, g.yaw, 0)); this.group.add(w); this.twinkles.push({ m: w, t: 0 });
      }
      return;
    }
    m.root.visible = true; m.root.scale.setScalar(this.shapes[m.id].tall);
    m.root.position.set(p.x, 0.02, p.z); m.root.rotation.y = p.face;
    const run = p.state === 'flee', w = t * (run ? 15 : 5.2 + p.pace * 2) + p.phase, stride = Math.min(1, p.speed / 0.8) * (run ? 0.95 : 0.55);
    const hurt = p.state === 'hurt' ? Math.max(0, 1 - p.t / 0.45) : 0, reel = p.state === 'hurt' ? Math.sin(p.t * 7) * 0.13 : 0, kick = a?.move === 'kick';
    m.tilt.position.y = 0.95 + Math.abs(Math.sin(w)) * 0.045 * stride - (p.state === 'tired' ? 0.05 : 0);
    m.tilt.rotation.x = damp(m.tilt.rotation.x, -hurt * 0.6 + (run ? 0.18 : p.state === 'tired' ? 0.45 : a?.stage === 'strike' ? (kick ? -0.35 : 0.22) : kick ? -0.2 : 0), 18, dt);
    m.tilt.rotation.z = damp(m.tilt.rotation.z, dazed ? Math.sin(t * 5) * 0.2 : hurt * 0.3 + reel, 14, dt);
    for (const k of [-1, 1]) {
      let lx = Math.sin(w) * k * stride, ly = 1;
      if (kick && k === -a.side) {       // 先抬腳，再往鏡頭踹
        const q = Math.min(1, a.t / (a.stage === 'windup' ? 0.35 : 0.12));
        if (a.stage === 'windup') lx = -1.2 * q; else { const out = a.t < 0.3 ? q : Math.max(0, 1 - (a.t - 0.3) * 5); lx = -2.15 * out; ly = 1 + 0.35 * out; }
      }
      const leg = m.legs[k]; leg.rotation.x = kick ? damp(leg.rotation.x, lx, 26, dt) : lx; leg.scale.y = damp(leg.scale.y, ly, 30, dt);
      let rx = -Math.sin(w) * k * stride, rz = k * 0.13, sy = 1;
      if (run) { rx = -2.8 + Math.sin(t * 22 + k) * 0.3; rz = k * 0.35; }
      else if (p.state === 'tired') rx = -0.5;
      else if (dazed) rz = k * 0.5;
      else if (p.state === 'angry') { rx = -1.9; rz = -k * 0.25; }
      if (a && !kick && k === a.side * -1) {      // 路人面向玩家，左右相反
        const q = Math.min(1, a.t / (a.stage === 'windup' ? 0.35 : 0.12));
        if (a.stage === 'windup') { rx = a.move === 'hook' ? -1.5 : 0.9 * q; rz = a.move === 'hook' ? k * 1.4 * q : k * 0.4; }
        else { rx = -1.6; rz = -k * 0.12; sy = 1 + 1.15 * (a.t < 0.3 ? q : Math.max(0, 1 - (a.t - 0.3) * 5)); }
      }
      const arm = m.arms[k];
      arm.rotation.x = damp(arm.rotation.x, rx, 22, dt); arm.rotation.z = damp(arm.rotation.z, rz, 22, dt); arm.scale.y = damp(arm.scale.y, sy, 30, dt);
      arm.rotation.y = 0;
    }
  }

  // 給手套和特效瞄準用：打得到的路人，沒有就瞄正前方
  aim(y, dist = 1.35) {
    const g = this.game, p = this.last && this.last.until > performance.now() ? this.last.p : g.act?.ped || g.target(2.5);
    if (p) return V(p.x, y * (this.shapes[p.type.id]?.tall || 1), p.z);
    return V(g.x - Math.sin(g.yaw) * dist, y, g.z - Math.cos(g.yaw) * dist);
  }
  hold(p) { this.last = { p: { ...p }, until: performance.now() + 160 }; }
}
export { SKY };
