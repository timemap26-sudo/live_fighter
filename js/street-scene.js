// 街頭亂鬥的畫面：傍晚的老街、路人、被打飛的特效。
import * as THREE from '../vendor/three/three.module.js';
import { toon, ink, damp, starShape } from './boxer.js';
import { Merger, Batch } from './lowpoly.js';
import { LOOKS, buildAnimal } from './animal-look.js';
import { BLOCK, ROAD, GRID as N, PLAZAS } from './street.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const INK = 0x1b1512, CREAM = 0xfff1d0, RED = 0xe5341d, TEAL = 0x1f8a7a, GOLD = 0xffc21a, BLUE = 0x1c5fa8;
const SKY = 0xf7a35c;
const SIGNS = ['鍋貼', '滷肉飯', '茶行', '理髮', '五金', '麵店', '當舖', '冰果室', '藥局', '旅社', '書店', '豆花', '洗衣', '茶室', '米店', '金紙'];

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), tmp = V(0, 0, 0), ONE = V(1, 1, 1), ball = new THREE.Sphere();

// ---------- 卡通傷勢 ----------
const PURPLE = 0x6a3d8f, SORE = 0xf0604a, GAUZE = 0xfffaf0, TAPE = 0xf3c08a;
const cross = (m, c, s, z) => m.box(s, s * 0.34, 0.012, c, [0, 0, z], [0, 0, 0.7]).box(s, s * 0.34, 0.012, c, [0, 0, z + 0.002], [0, 0, -0.7]);
const WOUND_GEO = {
  // 黑眼圈：腫起來只剩一條縫
  eye: () => new Merger().ball(0.056, PURPLE, [0, 0, 0], [1.05, 1, 0.5]).ball(0.043, 0x9a62b8, [0, 0.006, 0.01], [1.05, 0.95, 0.5]).box(0.06, 0.012, 0.012, INK, [0, -0.004, 0.032]).build(),
  cheek: () => new Merger().ball(0.072, SORE, [0, 0, 0], [0.9, 0.95, 0.75]).ball(0.026, 0xffa08a, [0.01, 0.02, 0.045], [1, 0.7, 0.4]).build(),
  nose: () => new Merger().ball(0.056, 0xe8402c).ball(0.016, 0xffc0b0, [0.018, 0.02, 0.043]).build(),
  // 掉牙：咧開的嘴裡少一顆
  tooth: () => new Merger().ball(0.052, 0x5a1712, [0, 0, 0], [1.35, 0.8, 0.45]).box(0.026, 0.026, 0.012, 0xffffff, [-0.031, 0.02, 0.02]).box(0.024, 0.024, 0.012, 0xffffff, [0.034, 0.02, 0.02]).box(0.026, 0.02, 0.012, 0xffffff, [0.012, -0.026, 0.018]).build(),
  // 頭上的腫包，貼一個叉叉 OK 繃
  bump: () => cross(new Merger().ball(0.074, SORE, [0, 0.03, 0], [0.9, 1.35, 0.9]).ball(0.03, 0xffb0a0, [0.012, 0.1, 0.028], [1, 0.8, 0.7]), TAPE, 0.085, 0.066).build(),
  patch: () => cross(new Merger(), TAPE, 0.09, 0).build(),
  wrap: () => new Merger().add(new THREE.TorusGeometry(0.158, 0.03, 8, 22), GAUZE, [0, 0, 0], [Math.PI / 2, 0, 0]).ball(0.034, GAUZE, [0.15, 0, -0.07]).box(0.05, 0.12, 0.014, GAUZE, [0.17, -0.07, -0.08], [0, 0, 0.35]).ball(0.022, 0xe8402c, [0.055, 0.005, 0.172], [1, 0.8, 0.4]).build(),
  // 肚子上的鞋印
  foot: () => new Merger().ball(0.06, 0xb08d5a, [0, 0.055, 0], [0.95, 1.3, 0.18]).ball(0.045, 0xb08d5a, [0, -0.07, 0], [0.95, 0.9, 0.2]).box(0.09, 0.012, 0.014, INK, [0, 0.085, 0.012]).box(0.1, 0.012, 0.014, INK, [0, 0.05, 0.012]).box(0.08, 0.012, 0.014, INK, [0, 0.015, 0.012]).build(),
  belly: () => cross(new Merger(), GAUZE, 0.17, 0).build(),
  sling: () => new Merger().box(0.05, 0.5, 0.02, GAUZE, [0.02, 0.1, 0.012], [0, 0, 0.62]).box(0.3, 0.13, 0.05, GAUZE, [-0.02, -0.1, 0.03], [0, 0, 0.12]).build(),
};
// L = 玩家看過去的左邊
const WOUND = {
  eyeL: { geo: 'eye', at: [-0.06, 0.15, 0.142], rot: [0, -0.3, 0.15] }, eyeR: { geo: 'eye', at: [0.06, 0.15, 0.142], rot: [0, 0.3, -0.15] },
  cheekL: { geo: 'cheek', at: [-0.112, 0.055, 0.092] }, cheekR: { geo: 'cheek', at: [0.112, 0.055, 0.092] },
  nose: { geo: 'nose', at: [0, 0.1, 0.178], snout: true }, tooth: { geo: 'tooth', at: [0, 0.028, 0.148], snout: true },
  bump: { geo: 'bump', at: [-0.055, 0.285, 0.03], rot: [0.1, 0, 0.3], hat: true }, bump2: { geo: 'bump', at: [0.08, 0.265, 0.02], rot: [0.1, 0, -0.5], hat: true },
  patchL: { geo: 'patch', at: [-0.085, 0.235, 0.135], rot: [-0.45, -0.5, 0] }, patchR: { geo: 'patch', at: [0.085, 0.235, 0.135], rot: [-0.45, 0.5, 0] },
  wrap: { geo: 'wrap', at: [0, 0.2, 0], rot: [-0.1, 0, 0.14] },
  foot: { geo: 'foot', on: 'body', at: [0.05, 1.07, 0.178], rot: [0, 0, -0.35] }, belly: { geo: 'belly', on: 'body', at: [-0.09, 0.98, 0.166], rot: [0.15, -0.35, 0] },
  sling: { geo: 'sling', on: 'body', at: [0, 1.2, 0.185] },
};

const HATS = new Set(['tourist', 'hipster', 'courier', 'vendor', 'chef', 'worker', 'mayor', 'police', 'admiral']);

// 固定種子，讓街道每次都長一樣
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

export class Street {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.peds = new Map(); this.pool = {}; this.shapes = {}; this.batches = new Map(); this.frustum = new THREE.Frustum();
    this.solid = toon(0xffffff, { vertexColors: true });
    this.flat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    this.twinkles = [];
    this.build();
  }

  build() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 190).rotateX(-Math.PI / 2), toon(0x3d6f69)); ground.receiveShadow = true;
    this.ground = ground; this.group.add(ground);
    // 夕陽跟著鏡頭走，永遠在遠方
    this.sky = new THREE.Group();
    const sun = new THREE.Mesh(new THREE.CircleGeometry(11, 48), new THREE.MeshBasicMaterial({ color: 0xffe2a0, fog: false })); sun.position.set(0, 13, -88);
    const cloud = new Merger(1);
    const r = seeded(77);
    // 遠方的城市剪影和一棟摩天樓，讓世界看起來一直延伸出去
    for (let i = 0; i < 90; i++) { const a = i / 90 * 6.283, h = 7 + r() * 13; cloud.box(5 + r() * 3, h, 1, i % 2 ? 0xe58a4e : 0xdd7f49, [Math.sin(a) * 95, h / 2, Math.cos(a) * 95], [0, a, 0]); }
    for (let k = 0; k < 8; k++) cloud.tube(3.4, 2.5, 3.6, 0xcf6f45, [38, 11 + k * 3.7, -78]);
    cloud.box(6.5, 10, 6.5, 0xcf6f45, [38, 5, -78]).tube(0.25, 0.7, 7, 0xcf6f45, [38, 42.5, -78]);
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
    const r = seeded(1000 + i * 91 + j * 517), solid = new Merger(1), ink = new Merger(1), signs = new Merger(), plaza = PLAZAS[`${i},${j}`];
    const pick = a => a[Math.floor(r() * a.length)];
    const H = BLOCK / 2 - ROAD;                       // 街區半寬
    solid.box(H * 2, 0.06, H * 2, 0xe9d9b4, [0, 0.03, 0]);
    solid.box(H * 2 + 0.24, 0.05, H * 2 + 0.24, 0xb9a06e, [0, 0.022, 0]);
    if (plaza) this.plaza(plaza, solid, ink, H, r);
    // 每一邊四間店面
    for (let side = 0; side < 4; side++) {
      const a = side * Math.PI / 2, cos = Math.cos(a), sin = Math.sin(a), face = H - 1.5;
      const at = (u, y, out) => [u * cos + out * sin, y, -u * sin + out * cos];     // u：沿著街，out：朝馬路
      const wide = plaza ? [] : Array(4).fill(face / 2);
      let u = -face;
      wide.forEach(w => {
        const h = r() < 0.16 ? 11 + r() * 4 : 4.2 + r() * 5.5, mid = u + w / 2, dep = 3.4, wall = pick([CREAM, 0xe98a5a, 0x2b9488, 0xf0b84a, 0xd9553c, 0x79b8a6, 0xf6dfae]);
        const box = (bw, bh, bd, c, p) => solid.box(bw, bh, bd, c, p, [0, a, 0]);
        const line = (bw, bh, bd, p, o = 0.05) => ink.box(bw + o * 2, bh + o * 2, bd + o * 2, INK, p, [0, a, 0]);
        box(w - 0.04, h, dep, wall, at(mid, h / 2, face - dep / 2)); line(w - 0.04, h, dep, at(mid, h / 2, face - dep / 2));
        box(w + 0.1, 0.25, dep + 0.2, 0xfff1d0, at(mid, h, face - dep / 2)); line(w + 0.1, 0.25, dep + 0.2, at(mid, h, face - dep / 2), 0.04);
        // 屋頂水塔
        if (r() < 0.45) { const k = mid + (r() - 0.5) * 2; solid.tube(0.55, 0.55, 1.1, 0xd5dbd6, at(k, h + 0.95, face - 1.7)).tube(0.1, 0.55, 0.25, 0xb9c2bd, at(k, h + 1.62, face - 1.7)); ink.tube(0.6, 0.6, 1.2, INK, at(k, h + 0.95, face - 1.7)); }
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
      for (let k = -3; k <= 3; k++) solid.box(0.16, 0.012, 2, 0xf3e3b8, at(k * 3.4, 0.01, H + ROAD), [0, a + Math.PI / 2, 0]);
      for (let k = 0; k < 9; k++) solid.box(0.5, 0.012, 2.2, CREAM, at(-H + 1.2, 0.012, H + 0.8 + k * 1.3), [0, a + Math.PI / 2, 0]);
      // 路燈
      for (const u of [-H + 0.4, 0]) { const lp = at(u, 0, H - 0.35);
      solid.tube(0.05, 0.07, 4.2, 0x23423f, [lp[0], 2.1, lp[2]]); solid.ball(0.2, 0xfff0b0, [lp[0], 4.3, lp[2]]); }
    }
    // 橫跨馬路的燈籠串
    for (const alongZ of [0, 1]) for (const u of [-6, 5]) for (let k = 0; k < 9; k++) {
      const s = (k - 4) / 4, y = 5.1 - (1 - s * s) * 0.55, p = alongZ ? [H + ROAD + s * ROAD, y, u] : [u, y, H + ROAD + s * ROAD];
      ink.ball(0.235, INK, p, [1, 0.85, 1]); solid.ball(0.21, k % 2 ? 0xf0492c : 0xffc85a, p, [1, 0.85, 1]);
    }
    const g = new THREE.Group(), body = new THREE.Mesh(solid.build(), this.solid);
    body.receiveShadow = true;
    g.add(body, new THREE.Mesh(ink.build(), this.ink), new THREE.Mesh(signs.build(), this.signMat));
    g.userData = { i, j }; this.group.add(g);
    return g;
  }

  // 沿路的廣場：夜市、廟埕、公園
  plaza({ kind, solids }, m, ink, H, r) {
    const pick = a => a[Math.floor(r() * a.length)], corners = solids.slice(1);
    const tree = (x, z, h, s) => {
      m.tube(0.16 * s, 0.26 * s, h, 0x7a4a2b, [x, h / 2, z]);
      for (const [dx, dy, dz, q] of [[0, 0.5, 0, 1.25], [0.9, 0, 0.3, 0.9], [-0.8, 0.1, 0.5, 0.95], [0.1, 0, -0.9, 0.9]]) { m.ball(q * s, pick([0x2f7d4f, 0x3a8f58, 0x2a6f55]), [x + dx * s, h + dy * s, z + dz * s], [1, 0.85, 1]); ink.ball(q * s + 0.05, INK, [x + dx * s, h + dy * s, z + dz * s], [1, 0.85, 1]); }
    };
    if (kind === 'park') {
      m.box(H * 2 - 1.6, 0.03, H * 2 - 1.6, 0x5f9a5a, [0, 0.07, 0]);
      for (const a of [0, 1]) m.box(a ? 2.4 : H * 2, 0.03, a ? H * 2 : 2.4, 0xf0dfb4, [0, 0.085, 0]);
      m.tube(3.6, 3.6, 0.03, 0xf0dfb4, [0, 0.09, 0]);
      // 噴水池
      m.tube(2.3, 2.4, 0.55, CREAM, [0, 0.33, 0]).tube(2.05, 2.05, 0.05, 0x4fb3bf, [0, 0.6, 0]).tube(0.3, 0.45, 1.5, CREAM, [0, 1, 0]).tube(1, 0.35, 0.25, CREAM, [0, 1.8, 0]).ball(0.35, 0x9fdde0, [0, 2.1, 0], [1, 1.5, 1]);
      ink.tube(2.36, 2.46, 0.62, INK, [0, 0.33, 0]); ink.tube(1.05, 0.4, 0.32, INK, [0, 1.8, 0]);
      corners.forEach(([x, z]) => tree(x, z, 3.4, 1.5));
      for (let k = 0; k < 40; k++) { const x = (r() - 0.5) * 20, z = (r() - 0.5) * 20; if (Math.abs(x) > 1.8 && Math.abs(z) > 1.8 && Math.hypot(x, z) > 4) m.ball(0.1, pick([RED, GOLD, CREAM, 0xff9fb0]), [x, 0.13, z], [1, 0.6, 1]); }
    } else if (kind === 'temple') {
      m.box(H * 2 - 0.4, 0.03, H * 2 - 0.4, 0xd98b62, [0, 0.07, 0]);
      for (let k = -5; k <= 5; k++) { m.box(0.05, 0.01, H * 2 - 0.4, 0xb96b48, [k * 2.1, 0.09, 0]); m.box(H * 2 - 0.4, 0.01, 0.05, 0xb96b48, [0, 0.09, k * 2.1]); }
      m.box(9.2, 0.5, 9.2, 0xd9cdb0, [0, 0.3, 0]).box(7, 3.4, 7, 0xb5321f, [0, 2.2, 0]); ink.box(9.3, 0.6, 9.3, INK, [0, 0.3, 0]); ink.box(7.1, 3.4, 7.1, INK, [0, 2.2, 0]);
      for (const a of [0, 1, 2, 3]) {
        const c = Math.cos(a * Math.PI / 2), s = Math.sin(a * Math.PI / 2), at = (u, y, o) => [u * c + o * s, y, -u * s + o * c], R = [0, a * Math.PI / 2, 0];
        for (const u of [-4.1, -1.5, 1.5]) { m.tube(0.2, 0.2, 3.4, RED, at(u, 2.2, 4.1)).tube(0.23, 0.23, 0.2, GOLD, at(u, 3.75, 4.1)); ink.tube(0.24, 0.24, 3.4, INK, at(u, 2.2, 4.1)); }
        m.box(2.2, 2.5, 0.1, 0x5a1712, at(0, 1.8, 3.52), R).box(2.6, 0.6, 0.12, TEAL, at(0, 3.45, 3.55), R).box(1.9, 0.36, 0.14, GOLD, at(0, 3.45, 3.58), R);
        for (const u of [-2.6, 2.6]) { m.ball(0.34, RED, at(u, 3.2, 4.5), [1, 1.15, 1]); ink.ball(0.38, INK, at(u, 3.2, 4.5), [1, 1.15, 1]); }
      }
      // 兩層翹脊屋頂
      for (const [y, w] of [[4.2, 10.4], [5.9, 7]]) {
        m.box(w, 0.35, w, 0xe07b2a, [0, y, 0]).box(w - 1.4, 0.5, w - 1.4, 0xc9601f, [0, y + 0.4, 0]); ink.box(w + 0.1, 0.46, w + 0.1, INK, [0, y, 0]); ink.box(w - 1.3, 0.58, w - 1.3, INK, [0, y + 0.4, 0]);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(1.8, 0.22, 0.4, GOLD, [sx * w * 0.48, y + 0.45, sz * w * 0.48], [0, sx * sz * -Math.PI / 4, sx * 0.55]);
        if (y < 5) { m.box(5, 1.3, 5, 0xb5321f, [0, 5.2, 0]); ink.box(5.1, 1.3, 5.1, INK, [0, 5.2, 0]); }
      }
      m.box(6, 0.3, 0.4, TEAL, [0, 6.85, 0]); for (const s of [-1, 1]) m.box(1.6, 0.25, 0.35, GOLD, [s * 3.2, 7.1, 0], [0, 0, s * 0.6]);
      corners.forEach(([x, z]) => { m.tube(0.09, 0.12, 5.2, 0x5a1712, [x, 2.6, z]).tube(0.45, 0.55, 0.5, 0xd9cdb0, [x, 0.3, z]); for (const y of [2.6, 3.5, 4.4]) { m.ball(0.36, y === 3.5 ? 0xffc85a : 0xf0492c, [x, y, z], [1, 0.95, 1]); ink.ball(0.4, INK, [x, y, z], [1, 0.95, 1]); } });
    } else {
      m.box(H * 2 - 0.4, 0.03, H * 2 - 0.4, 0x6f8f86, [0, 0.07, 0]);
      // 中間是超大杯珍珠奶茶
      m.box(3.4, 0.4, 3.4, RED, [0, 0.25, 0]).tube(1.45, 1.1, 4, 0xe7b98a, [0, 2.4, 0]).tube(1.52, 1.52, 0.25, CREAM, [0, 4.45, 0]).tube(0.16, 0.16, 2.6, TEAL, [0.4, 5.5, 0], [0, 0, -0.2]).tube(1.39, 1.3, 1, CREAM, [0, 3, 0]);
      ink.box(3.5, 0.5, 3.5, INK, [0, 0.25, 0]); ink.tube(1.52, 1.17, 4, INK, [0, 2.4, 0]); ink.tube(1.6, 1.6, 0.33, INK, [0, 4.45, 0]);
      for (let k = 0; k < 34; k++) { const a = r() * 6.28, y = 0.6 + r() * 1.3; m.ball(0.17, 0x3a1d12, [Math.cos(a) * (1.1 + y * 0.08), y, Math.sin(a) * (1.1 + y * 0.08)]); }
      corners.forEach(([x, z], n) => {
        const c = [RED, GOLD, TEAL, BLUE][n];
        m.box(2.9, 1, 2.9, CREAM, [x, 0.55, z]).box(3, 0.12, 3, 0xb9a06e, [x, 1.1, z]).box(2.95, 0.35, 2.95, c, [x, 0.75, z]); ink.box(3, 1.1, 3, INK, [x, 0.55, z]);
        for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(0.09, 2, 0.09, 0x5a4a3a, [x + a * 1.35, 2.1, z + b * 1.35]);
        for (let k = 0; k < 6; k++) m.box(0.58, 0.16, 3.6, k % 2 ? CREAM : c, [x - 1.45 + k * 0.58, 3.15, z]);
        ink.box(3.6, 0.24, 3.7, INK, [x, 3.15, z]);
        for (let k = 0; k < 5; k++) m.tube(0.2, 0.2, 0.25, pick([0xc9c2ae, RED, 0xffd98a]), [x + (r() - 0.5) * 2.3, 1.28, z + (r() - 0.5) * 2.3]);
        m.ball(0.17, 0xfff0b0, [x, 2.85, z + 1.5]).ball(0.17, 0xfff0b0, [x, 2.85, z - 1.5]);
      });
    }
  }

  scooter(m, ink, [x, y, z], rot, color) {
    const c = Math.cos(rot), s = Math.sin(rot), at = (u, h, v = 0) => [x + u * c + v * s, y + h, z - u * s + v * c], R = [0, rot, 0];
    for (const u of [-0.55, 0.55]) m.add(new THREE.TorusGeometry(0.2, 0.07, 8, 16), INK, at(u, 0.24), R);
    m.box(0.72, 0.28, 0.3, color, at(-0.32, 0.55), R).box(0.6, 0.09, 0.28, INK, at(-0.3, 0.75), R).box(0.45, 0.08, 0.28, color, at(0.15, 0.36), R)
      .box(0.1, 0.72, 0.3, color, at(0.45, 0.62), R).box(0.06, 0.05, 0.62, INK, at(0.42, 1.02), R).ball(0.075, 0xfff0b0, at(0.52, 0.88));
    ink.box(0.78, 0.34, 0.36, INK, at(-0.32, 0.55), R); ink.box(0.16, 0.78, 0.36, INK, at(0.45, 0.62), R);
  }

  // ---------- 路人 ----------
  shape(id, lod = 0) {
    const key = id + lod;
    if (this.shapes[key]) return this.shapes[key];
    if (LOOKS[id]) return (this.shapes[key] = buildAnimal(id, lod));
    const L = {
      office: { skin: 0xf0c298, top: 0xfffaf0, legs: 0x2c3550, shoe: INK, sleeve: 0xfffaf0 },
      tourist: { skin: 0xf3b48a, top: 0x3fa7a0, legs: 0xc9a36a, shoe: 0xffffff, shorts: true },
      hipster: { skin: 0xe0a878, top: 0xd99a2b, legs: 0x3a4a5e, shoe: 0x7a3b22, sleeve: 0xd99a2b },
      auntie: { skin: 0xf0b98a, top: 0xd8407a, legs: 0x4a3a66, shoe: 0xe5341d, wide: 1.12 },
      uncle: { skin: 0xd9965f, top: 0xfffaf0, legs: 0x3d6b8f, shoe: 0x2d7dd2, shorts: true, wide: 1.2 },
      big: { skin: 0xb8743f, top: 0x231f2b, legs: 0x5a5148, shoe: INK, wide: 1.5, tall: 1.13 },
      runner: { skin: 0xd9965f, top: 0xff5a7a, legs: 0x2a2440, shoe: 0xffd23f, sleeve: 0xd9965f },
      courier: { skin: 0xf0c298, top: 0x19a7a0, legs: 0x2c3550, shoe: 0xffffff, sleeve: 0x19a7a0 },
      manager: { skin: 0xf3c8a4, top: 0x7a3b8f, legs: 0x2f2440, shoe: RED, sleeve: 0x7a3b8f },
      vendor: { skin: 0xb8743f, top: 0x4f9a78, legs: 0x5a4a3a, shoe: 0x2d7dd2, wide: 1.08 },
      chef: { skin: 0xf0b98a, top: 0xfffaf0, legs: 0x3a3a44, shoe: INK, sleeve: 0xfffaf0, wide: 1.3 },
      worker: { skin: 0xb8743f, top: 0xff7a2b, legs: 0x3d5a80, shoe: 0x8a5a2b, wide: 1.2, tall: 1.05 },
      mayor: { skin: 0xf3b48a, top: 0x6b5a48, legs: 0x6b5a48, shoe: INK, sleeve: 0x6b5a48, wide: 1.32 },
      president: { skin: 0xf0c298, top: 0x22335f, legs: 0x22335f, shoe: INK, sleeve: 0x22335f, tall: 1.04 },
      police: { skin: 0xe0a878, top: 0x2d5a9a, legs: 0x1b2a44, shoe: INK, sleeve: 0x2d5a9a, wide: 1.18, tall: 1.07 },
      bodyguard: { skin: 0xd9a27a, top: 0x1f1c26, legs: 0x1f1c26, shoe: INK, sleeve: 0x1f1c26, wide: 1.36, tall: 1.12 },
      master: { skin: 0xe0a878, top: 0xfffaf0, legs: 0xfffaf0, shoe: 0xe0a878, sleeve: 0xfffaf0, wide: 1.1, tall: 1.03 },
      champ: { skin: 0x9b5f3c, top: 0x9b5f3c, legs: RED, shoe: 0xfffaf0, shorts: true, wide: 1.32, tall: 1.08, fist: RED },
      admiral: { skin: 0xf0b98a, top: 0xffffff, legs: 0xffffff, shoe: 0xffffff, sleeve: 0xffffff, wide: 1.26, tall: 1.1 },
      wrestler: { skin: 0xd9965f, top: 0xd9965f, legs: 0x1c5fa8, shoe: GOLD, shorts: true, wide: 1.62, tall: 1.15 },
    }[id], w = L.wide || 1, dark = 0x2a2320; L.mad = ['big', 'uncle', 'police', 'bodyguard', 'master', 'champ', 'admiral', 'wrestler', 'worker'].includes(id);
    const body = new Merger(lod);
    body.ball(0.23, L.top, [0, 1.2, 0], [w, 1.15, 0.72 * w]).ball(0.21, L.top, [0, 0.99, 0.01], [w, 0.85, 0.78 * w]).ball(0.2, L.legs, [0, 0.84, 0], [1.02 * w, 0.62, 0.78 * w]).tube(0.06, 0.075, 0.14, L.skin, [0, 1.46, 0]);
    if (id === 'office') body.box(0.07, 0.34, 0.02, RED, [0, 1.2, 0.172], [-0.05, 0, 0]).ball(0.04, RED, [0, 1.385, 0.13]);
    if (id === 'tourist') body.box(0.17, 0.12, 0.09, INK, [0, 1.1, 0.2]).tube(0.045, 0.045, 0.07, 0x777777, [0, 1.1, 0.26], [Math.PI / 2, 0, 0]).box(0.02, 0.36, 0.02, INK, [-0.09, 1.31, 0.15], [0, 0, 0.35]).box(0.02, 0.36, 0.02, INK, [0.09, 1.31, 0.15], [0, 0, -0.35]).box(0.36, 0.42, 0.16, 0xe98a5a, [0, 1.2, -0.23]);
    if (id === 'auntie') for (const [x, y] of [[-0.12, 1.28], [0.1, 1.2], [-0.06, 1.08], [0.13, 1.03], [0.02, 1.33]]) body.ball(0.035, GOLD, [x, y, 0.165 + (y < 1.15 ? 0.02 : 0)], [1, 1, 0.4]);
    if (id === 'uncle') { body.ball(0.09, L.skin, [0, 1.385, 0.075], [1.1, 0.7, 0.8]); for (const s of [-1, 1]) body.ball(0.085, L.skin, [s * 0.235, 1.33, 0]); }
    if (id === 'big') body.box(0.2, 0.03, 0.02, GOLD, [0, 1.36, 0.225]).ball(0.045, GOLD, [0, 1.31, 0.245]);
    if (id === 'hipster') body.add(new THREE.TorusGeometry(0.1, 0.045, 8, 18), RED, [0, 1.42, 0.02], [Math.PI / 2, 0, 0]);

    // 西裝：白襯衫領口加領帶
    const suit = tie => body.box(0.13, 0.2, 0.02, CREAM, [0, 1.32, 0.155 * w], [-0.3, 0, 0]).box(0.045, 0.24, 0.024, tie, [0, 1.27, 0.172 * w], [-0.18, 0, 0]).ball(0.018, INK, [0, 1.06, 0.185 * w]);
    // 斜背的彩帶
    const sash = (c, edge) => { body.box(0.085, 0.56, 0.03, c, [0.0, 1.2, 0.163 * w], [-0.04, 0, 0.62]); for (const s of [-1, 1]) body.box(0.016, 0.56, 0.034, edge, [s * 0.044, 1.2 + s * 0.03, 0.163 * w], [-0.04, 0, 0.62]); };
    const belt = (c, buckle) => body.tube(0.212 * w, 0.212 * w, 0.055, c, [0, 0.925, 0]).box(0.09, 0.075, 0.04, buckle, [0, 0.925, 0.2 * w]);
    if (id === 'runner') body.box(0.17, 0.13, 0.015, CREAM, [0, 1.2, 0.17]).box(0.09, 0.02, 0.02, INK, [0, 1.2, 0.18]);
    if (id === 'courier') body.box(0.46, 0.46, 0.34, 0xffc21a, [0, 1.25, -0.33]).box(0.47, 0.05, 0.35, INK, [0, 1.36, -0.33]).box(0.05, 0.4, 0.03, INK, [-0.12, 1.26, 0.15]).box(0.05, 0.4, 0.03, INK, [0.12, 1.26, 0.15]);
    if (id === 'manager') { suit(0xfffaf0); for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.42; body.ball(0.017, 0xffffff, [Math.sin(a) * 0.085, 1.40 - Math.cos(a) * 0.035, 0.12 + Math.cos(a) * 0.03]); } }
    if (id === 'vendor') { for (let k = 0; k < 5; k++) body.box(0.062, 0.5, 0.03, k % 2 ? 0xfffaf0 : RED, [(k - 2) * 0.062, 1.06, 0.188]); body.box(0.33, 0.05, 0.05, INK, [0, 0.98, 0.18]).add(new THREE.TorusGeometry(0.1, 0.032, 8, 18), 0xfffaf0, [0, 1.42, 0.02], [Math.PI / 2, 0, 0]).box(0.07, 0.2, 0.03, 0xfffaf0, [0.1, 1.3, 0.15]); }
    if (id === 'chef') { for (const x of [-0.06, 0.06]) for (let k = 0; k < 3; k++) body.ball(0.018, INK, [x, 1.32 - k * 0.1, 0.205 + k * 0.012]); body.add(new THREE.TorusGeometry(0.09, 0.034, 8, 18), RED, [0, 1.43, 0.02], [Math.PI / 2, 0, 0]).box(0.08, 0.09, 0.03, RED, [0, 1.38, 0.15]); belt(RED, RED); }
    if (id === 'worker') { for (const x of [-0.12, 0.12]) body.box(0.05, 0.46, 0.03, 0xf4ff6a, [x, 1.18, 0.182]); body.box(0.42, 0.05, 0.03, 0xf4ff6a, [0, 1.08, 0.2]); belt(0x8a5a2b, GOLD); }
    if (id === 'mayor') { suit(RED); body.box(0.1, 0.05, 0.04, RED, [0, 1.39, 0.16]); for (let k = 0; k < 11; k++) { const a = (k - 5) * 0.27; body.ball(0.026, GOLD, [Math.sin(a) * 0.2, 1.34 - Math.cos(a) * 0.14, 0.225 - Math.abs(a) * 0.045]); } body.ball(0.055, GOLD, [0, 1.15, 0.24], [1, 1, 0.4]).ball(0.03, RED, [0, 1.15, 0.262], [1, 1, 0.4]); }
    if (id === 'president') { suit(BLUE); sash(RED, GOLD); body.ball(0.05, GOLD, [0.15, 1.02, 0.19], [1, 1, 0.4]).ball(0.026, 0xffffff, [0.15, 1.02, 0.21], [1, 1, 0.4]).box(0.05, 0.03, 0.02, GOLD, [-0.12, 1.33, 0.15]); }
    if (id === 'police') { belt(INK, GOLD); body.ball(0.042, GOLD, [0.11, 1.3, 0.175], [1, 1.2, 0.4]).box(0.06, 0.11, 0.05, INK, [-0.13, 1.33, 0.165]).box(0.012, 0.08, 0.012, INK, [-0.15, 1.42, 0.165]).box(0.13, 0.05, 0.03, 0x1b2a44, [0, 1.4, 0.12]).box(0.08, 0.14, 0.07, INK, [0.24, 0.87, 0.02]); for (const s of [-1, 1]) body.box(0.1, 0.025, 0.09, GOLD, [s * 0.2, 1.43, 0]); }
    if (id === 'bodyguard') { suit(INK); body.box(0.012, 0.12, 0.012, 0xffffff, [0.13, 1.45, 0.03]); }
    if (id === 'master') { belt(INK, INK); for (const s of [-1, 1]) body.box(0.05, 0.36, 0.03, 0xd9cdb0, [s * 0.05, 1.24, 0.168], [-0.05, 0, s * 0.42]).box(0.04, 0.2, 0.02, INK, [s * 0.05, 0.81, 0.18], [0, 0, s * 0.25]); }
    if (id === 'champ') { belt(GOLD, GOLD); body.ball(0.09, GOLD, [0, 0.93, 0.225], [1.2, 1, 0.35]).ball(0.045, RED, [0, 0.93, 0.255], [1, 1, 0.35]); for (const s of [-1, 1]) body.box(0.13, 0.012, 0.02, 0x5a3420, [s * 0.09, 1.2, 0.205], [0, 0, s * 0.16]); }
    if (id === 'admiral') {
      for (const s of [-1, 1]) { body.box(0.17, 0.045, 0.15, GOLD, [s * 0.25, 1.44, 0]); for (let k = 0; k < 4; k++) body.box(0.018, 0.075, 0.018, GOLD, [s * 0.335, 1.4, (k - 1.5) * 0.038]); for (let k = 0; k < 4; k++) body.ball(0.02, GOLD, [s * 0.065, 1.33 - k * 0.095, 0.2 + k * 0.01]); }
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) body.box(0.042, 0.026, 0.02, [RED, GOLD, BLUE, TEAL][(a + b * 2) % 4], [0.125 + a * 0.043, 1.33 - b * 0.028, 0.185 - a * 0.014]);
      body.ball(0.035, GOLD, [0.16, 1.2, 0.2], [1, 1, 0.4]).box(0.08, 0.05, 0.03, 0x22335f, [0, 1.43, 0.12]); belt(0xffffff, GOLD);
    }
    if (id === 'wrestler') { belt(GOLD, RED); for (const s of [-1, 1]) body.box(0.17, 0.014, 0.02, 0x9a5a35, [s * 0.12, 1.2, 0.25], [0, 0, s * 0.16]); body.box(0.5, 0.62, 0.04, RED, [0, 1.12, -0.29], [0.1, 0, 0]); }

    const head = ko => {
      const m = new Merger(lod);
      m.ball(0.165, L.skin, [0, 0.12, 0], [0.95, 1.06, 0.98]).ball(0.032, new THREE.Color(L.skin).multiplyScalar(0.86).getHex(), [0, 0.1, 0.165]);
      for (const s of [-1, 1]) {
        m.ball(0.034, L.skin, [s * 0.158, 0.11, 0], [0.6, 1, 0.8]);
        if (ko) for (const z of [0.8, -0.8]) m.box(0.075, 0.018, 0.02, INK, [s * 0.06, 0.155, 0.158], [0, s * 0.3, z]);
        else m.ball(0.036, 0xffffff, [s * 0.06, 0.15, 0.137], [1, 1.1, 0.5]).ball(0.018, INK, [s * 0.058, 0.15, 0.155], [1, 1.1, 0.5]);
        if (!ko || id !== 'big') m.box(0.075, 0.018, 0.02, dark, [s * 0.062, 0.215, 0.148], [0, s * 0.3, L.mad ? s * 0.3 : -s * 0.1]);
      }
      m.ball(ko ? 0.045 : 0.03, 0x5a1712, [0, 0.03, 0.145], [1.2, ko ? 1.1 : 0.35, 0.4]);
      if (id === 'office') { m.add(new THREE.SphereGeometry(0.175, lod ? 9 : 18, lod ? 5 : 10, 0, 7, 0, 1.3), dark, [0, 0.13, -0.015], [-0.3, 0, 0]); for (const s of [-1, 1]) m.add(new THREE.TorusGeometry(0.046, 0.008, 6, 18), INK, [s * 0.062, 0.15, 0.17]); }
      if (id === 'tourist') m.tube(0.13, 0.17, 0.12, CREAM, [0, 0.27, 0]).tube(0.17, 0.27, 0.05, CREAM, [0, 0.2, 0]).tube(0.172, 0.174, 0.03, RED, [0, 0.235, 0]);
      if (id === 'hipster') m.add(new THREE.SphereGeometry(0.18, lod ? 9 : 18, lod ? 5 : 10, 0, 7, 0, 1.35), TEAL, [0, 0.14, -0.01], [-0.2, 0, 0]).ball(0.045, CREAM, [0, 0.335, -0.05]).ball(0.12, 0x6b3f22, [0, 0.0, 0.045], [1.05, 0.7, 0.9]).ball(0.035, 0x5a1712, [0, 0.035, 0.155], [1.1, 0.4, 0.4]);
      if (id === 'auntie') { for (let k = 0; k < 13; k++) { const a = k * 0.55; m.ball(0.075, 0x4b2a4a, [Math.cos(a) * 0.13, 0.22 + (k % 3) * 0.035, Math.sin(a) * 0.12 - 0.04]); } m.ball(0.12, 0x4b2a4a, [0, 0.27, -0.03]); for (const s of [-1, 1]) m.ball(0.022, GOLD, [s * 0.165, 0.05, 0.01]); }
      if (id === 'uncle') { for (const s of [-1, 1]) m.ball(0.05, 0x8a8078, [s * 0.145, 0.16, -0.03], [0.6, 1.1, 1.3]); m.ball(0.03, 0x8a8078, [-0.03, 0.062, 0.158], [1.4, 0.5, 0.6]).ball(0.03, 0x8a8078, [0.03, 0.062, 0.158], [1.4, 0.5, 0.6]); }
      if (id === 'big') { m.add(new THREE.SphereGeometry(0.172, lod ? 9 : 18, lod ? 5 : 10, 0, 7, 0, 0.95), dark, [0, 0.13, -0.01], [-0.15, 0, 0]); if (!ko) m.box(0.26, 0.062, 0.03, INK, [0, 0.15, 0.158]); }
      // 頭髮：半球形髮帽；帽子共用幾個零件
      const hair = (c, cut = 1.25, tilt = -0.3, r = 0.175) => m.add(new THREE.SphereGeometry(r, lod ? 9 : 18, lod ? 5 : 10, 0, 7, 0, cut), c, [0, 0.13, -0.015], [tilt, 0, 0]);
      const cap = (top, band) => m.tube(0.215, 0.172, 0.075, top, [0, 0.315, -0.01], [0.1, 0, 0]).tube(0.172, 0.17, 0.05, band, [0, 0.262, 0]).box(0.2, 0.02, 0.11, INK, [0, 0.232, 0.175], [0.3, 0, 0]);
      const stache = c => { for (const s of [-1, 1]) m.ball(0.032, c, [s * 0.034, 0.062, 0.158], [1.4, 0.55, 0.6]); };
      if (id === 'runner') { hair(0x4b2a1e); m.add(new THREE.TorusGeometry(0.166, 0.02, 6, 20), CREAM, [0, 0.215, 0], [Math.PI / 2 - 0.1, 0, 0]).ball(0.07, 0x4b2a1e, [0, 0.27, -0.17]).ball(0.055, 0x4b2a1e, [0, 0.16, -0.24], [0.8, 1.7, 0.8]); }
      if (id === 'courier') { hair(0x19a7a0, 1.5, -0.2, 0.195); m.box(0.2, 0.025, 0.09, INK, [0, 0.235, 0.17], [0.25, 0, 0]).box(0.05, 0.12, 0.3, 0xffc21a, [0, 0.3, -0.03], [-0.1, 0, 0]); for (const s of [-1, 1]) m.box(0.016, 0.16, 0.02, INK, [s * 0.15, 0.04, 0.03], [0, 0, -s * 0.35]); }
      if (id === 'manager') { hair(0x2a2320, 1.35, -0.32); m.ball(0.085, 0x2a2320, [0, 0.31, -0.1]).ball(0.026, 0xd8203a, [0, 0.03, 0.152], [1.3, 0.6, 0.5]); for (const s of [-1, 1]) m.add(new THREE.TorusGeometry(0.048, 0.009, 6, 16), RED, [s * 0.062, 0.15, 0.17]).ball(0.018, GOLD, [s * 0.165, 0.05, 0.01]); }
      if (id === 'vendor') { m.add(new THREE.ConeGeometry(0.34, 0.2, lod ? 10 : 20), 0xe9c46a, [0, 0.31, 0]).tube(0.1, 0.18, 0.055, 0xc99a3e, [0, 0.33, 0]).tube(0.34, 0.34, 0.012, 0xc99a3e, [0, 0.21, 0]); stache(0x3a2a22); }
      if (id === 'chef') { m.tube(0.17, 0.165, 0.1, 0xffffff, [0, 0.27, 0]); for (let k = 0; k < 6; k++) { const a = k * 1.05; m.ball(0.095, 0xffffff, [Math.cos(a) * 0.11, 0.4, Math.sin(a) * 0.11]); } m.ball(0.12, 0xffffff, [0, 0.44, 0]); stache(dark); m.ball(0.035, 0xf08a7a, [-0.1, 0.075, 0.11]).ball(0.035, 0xf08a7a, [0.1, 0.075, 0.11]); }
      if (id === 'worker') { hair(0xffd23f, 1.45, -0.12, 0.195); m.tube(0.215, 0.225, 0.025, 0xffd23f, [0, 0.215, 0.02]).box(0.05, 0.05, 0.34, 0xffe88a, [0, 0.325, -0.01]).ball(0.13, 0x4a3a30, [0, 0.01, 0.03], [1.02, 0.6, 0.95]).ball(0.034, 0x5a1712, [0, 0.035, 0.155], [1.1, 0.4, 0.4]); }
      if (id === 'mayor') { m.tube(0.15, 0.15, 0.24, INK, [0, 0.375, -0.01]).tube(0.23, 0.23, 0.028, INK, [0, 0.255, -0.01]).tube(0.154, 0.154, 0.05, RED, [0, 0.29, -0.01]); for (const s of [-1, 1]) m.ball(0.055, 0xcfc8ba, [s * 0.148, 0.15, -0.03], [0.6, 1.1, 1.2]).ball(0.045, 0xcfc8ba, [s * 0.045, 0.055, 0.155], [1.5, 0.6, 0.6]); }
      if (id === 'president') { hair(0xd9d6cf, 1.2, -0.42, 0.182); m.ball(0.075, 0xd9d6cf, [0.06, 0.29, 0.06], [1.5, 0.6, 0.9]).ball(0.06, 0xd9d6cf, [-0.09, 0.27, 0.05], [1, 0.6, 0.9]); if (!ko) m.ball(0.036, 0xffffff, [0, 0.032, 0.15], [1.35, 0.42, 0.4]); }
      if (id === 'police') { hair(dark, 1.3); cap(0x2d5a9a, 0xffffff); m.ball(0.036, GOLD, [0, 0.31, 0.18], [1, 1.1, 0.5]); }
      if (id === 'bodyguard') { hair(dark, 1.0, -0.12); m.box(0.28, 0.05, 0.26, dark, [0, 0.29, -0.02]); if (!ko) m.box(0.28, 0.066, 0.03, INK, [0, 0.152, 0.158]); m.ball(0.02, 0xffffff, [0.165, 0.09, 0.02]); }
      if (id === 'master') { hair(0xe8e4d8, 1.15, -0.35); m.ball(0.06, 0xe8e4d8, [0, 0.33, -0.06]).add(new THREE.TorusGeometry(0.167, 0.018, 6, 20), RED, [0, 0.212, 0], [Math.PI / 2 - 0.08, 0, 0]).box(0.035, 0.17, 0.012, RED, [0.04, 0.14, -0.18], [0.2, 0, 0.3]).add(new THREE.ConeGeometry(0.055, 0.2, 10), 0xe8e4d8, [0, -0.075, 0.125], [Math.PI - 0.15, 0, 0]); stache(0xe8e4d8); }
      if (id === 'champ') { hair(dark, 1.0, -0.15); m.ball(0.05, dark, [0, 0.0, 0.125], [1.3, 0.8, 0.7]).box(0.06, 0.02, 0.02, GAUZE, [0.0, 0.135, 0.196]).box(0.05, 0.018, 0.02, TAPE, [0.085, 0.225, 0.14], [0, 0.4, 0.3]); }
      if (id === 'admiral') { hair(0xcfc8ba, 1.3); cap(0xffffff, 0x22335f); m.tube(0.175, 0.175, 0.014, GOLD, [0, 0.245, 0]).ball(0.034, GOLD, [0, 0.31, 0.185], [1.5, 1, 0.5]).ball(0.128, 0xe8e4d8, [0, -0.005, 0.035], [1.02, 0.68, 0.95]).ball(0.034, 0x5a1712, [0, 0.03, 0.157], [1.1, 0.4, 0.4]); stache(0xe8e4d8); }
      if (id === 'wrestler') { hair(RED, 1.75, -0.35, 0.174); m.ball(0.12, RED, [0, 0.0, 0.0], [1.15, 0.75, 1.05]); for (const s of [-1, 1]) m.ball(0.052, GOLD, [s * 0.062, 0.155, 0.123], [1.15, 1.05, 0.5]).ball(0.034, ko ? INK : 0xffffff, [s * 0.06, 0.15, 0.146], [1, ko ? 0.3 : 1, 0.5]).ball(0.016, INK, [s * 0.058, 0.15, 0.163], [1, 1, 0.5]); m.box(0.05, 0.17, 0.03, GOLD, [0, 0.27, 0.105], [-0.6, 0, 0]).ball(0.042, 0x5a1712, [0, 0.02, 0.13], [1.2, ko ? 1 : 0.45, 0.5]); }
      return m.build();
    };
    // 手臂朝下，支點在肩膀；腿的支點在髖部
    const arm = new Merger(lod).tube(0.062 * Math.sqrt(w), 0.056, 0.28, L.sleeve || L.top, [0, -0.13, 0]).tube(0.05, 0.042, 0.28, L.sleeve || L.skin, [0, -0.38, 0]).ball(L.fist ? 0.105 : 0.068, L.fist || L.skin, [0, -0.55, 0.01]);
    if (id === 'worker' || id === 'vendor') arm.tube(0.064, 0.06, 0.1, L.top, [0, -0.22, 0]);
    if (id === 'uncle') arm.tube(0.066, 0.06, 0.28, L.skin, [0, -0.13, 0]);
    const leg = new Merger(lod).tube(0.095, 0.08, 0.4, L.legs, [0, -0.17, 0]).tube(0.066, 0.052, 0.4, L.shorts ? L.skin : L.legs, [0, -0.52, 0]).ball(0.085, L.shoe, [0, -0.76, 0.05], [0.8, 0.6, 1.45]);
    return (this.shapes[key] = { body: body.build(), head: head(false), ouch: head(true), arm: arm.build(), leg: leg.build(), w, tall: L.tall || 1 });
  }

  makePed(id) {
    // 這些只是骨架，記錄位置；真正的繪製在 draw() 整批進行
    const s = this.shape(id), root = new THREE.Group(), tilt = new THREE.Group(), mk = () => new THREE.Object3D();
    const p = { root, tilt, body: mk(s.body), head: mk(s.head), ouch: mk(s.ouch), arms: {}, legs: {}, id, wob: 0 };
    p.head.position.y = p.ouch.position.y = 1.52; p.ouch.visible = false;
    p.head.scale.setScalar(s.hs || 1); p.ouch.scale.copy(p.head.scale);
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
    p.bar.add(bar(0.41, 0.065, INK, 0), p.fill); p.bar.position.y = 1.95 + (s.top || 0); root.add(p.bar);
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
    this.draw(g);
    this.twinkles = this.twinkles.filter(w => {
      w.t += dt; w.m.scale.setScalar(Math.sin(Math.min(1, w.t / 0.7) * Math.PI) * 5 + 0.01); w.m.rotation.z = w.t * 5;
      if (w.t < 0.7) return true; this.group.remove(w.m); return false;
    });
  }

  batch(key, geo, cap, shadow) {
    let b = this.batches.get(key);
    if (!b) this.batches.set(key, b = new Batch(this.group, geo(), this.solid, ink, cap, shadow));
    return b;
  }

  draw(g) {
    const cam = this.camera; cam.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const p of g.peds) {
      const m = this.peds.get(p.id), d = Math.hypot(p.x - g.x, p.z - g.z);
      if (!m || !m.root.visible) continue;
      ball.center.copy(m.root.position).setY(m.root.position.y + 1); ball.radius = d < 9 ? 3.5 : 1.4;      // 近的多留一點，影子才不會突然消失
      if (!this.frustum.intersectsSphere(ball)) continue;
      m.root.updateMatrixWorld(true);
      const lod = d > 8 ? 1 : 0, s = this.shape(m.id, lod), put = (part, o) => this.batch(m.id + lod + part, () => s[part], part === 'arm' || part === 'leg' ? 130 : 65, !lod).push(o.matrixWorld);
      put('body', m.body); if (m.head.visible) put('head', m.head); else put('ouch', m.ouch);
      for (const k of [-1, 1]) { put('arm', m.arms[k]); put('leg', m.legs[k]); }
      if (d < 26) for (const w of p.wounds || []) {
        const W = WOUND[w], o = W.on === 'body' ? m.body : m.head;
        // 傷勢貼在頭或身體上；胖的人肚子比較前面，戴帽子的腫包要高一點
        m4.compose(tmp.set((W.at[0]) * (W.on === 'body' ? s.w : 1), W.at[1] + (W.hat && HATS.has(m.id) ? 0.09 : 0), W.at[2] * (W.on === 'body' ? s.w : 1) + (W.on === 'body' ? s.belly || 0 : W.snout ? s.snout || 0 : 0)), q.setFromEuler(eu.set(...(W.rot || [0, 0, 0]))), ONE);
        this.batch('wound' + W.geo, () => WOUND_GEO[W.geo](), 80, false).push(m4.premultiply(o.matrixWorld));
      }
    }
    for (const b of this.batches.values()) b.flush();
  }

  pose(m, p, g, dt, t) {
    const a = g.act?.ped === p ? g.act : null, ko = p.state === 'fly', dazed = p.dazed > g.time;
    m.head.visible = !ko && p.state !== 'hurt' && !dazed && (p.state === 'angry' || p.hp > p.type.hp * 0.35); m.ouch.visible = !m.head.visible;
    m.stars.visible = dazed || (!ko && p.hp < p.type.hp * 0.3); m.stars.rotation.y = t * 4;
    m.mark.visible = p.state === 'angry' && !dazed && Math.hypot(p.x - g.x, p.z - g.z) > 3.2; m.mark.position.y = 2.12 + (this.shape(m.id).top || 0) + Math.sin(t * 9) * 0.04; m.mark.rotation.y = -p.face + g.yaw;
    const hp = Math.max(0, p.hp / p.type.hp);
    m.bar.visible = !ko && hp < 1 && Math.hypot(p.x - g.x, p.z - g.z) < 12; m.bar.rotation.y = g.yaw - p.face; m.fill.scale.x = damp(m.fill.scale.x, Math.max(0.001, hp), 14, dt); m.fill.material.color.setHex(hp < 0.35 ? RED : GOLD);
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
    m.root.visible = true; m.root.scale.setScalar(this.shape(m.id).tall);
    m.root.position.set(p.x, 0.02, p.z); m.root.rotation.y = p.face;
    const run = p.speed > 2.7, cheer = p.state === 'cheer', w = t * (run ? 13 : 5.2 + p.pace * 2) + p.phase, stride = Math.min(1, p.speed / 0.8) * (run ? 0.95 : 0.55);
    const weak = 1 - Math.max(0, p.hp) / p.type.hp;      // 傷越重越站不直，走路一跛一跛
    const hurt = p.state === 'hurt' ? Math.max(0, 1 - p.t / 0.45) : 0, reel = p.state === 'hurt' ? Math.sin(p.t * 7) * 0.13 : 0, kick = a?.move === 'kick';
    // 被打的樣子：依拳種不同。上勾拳整個人離地、頭往後仰；勾拳被打歪轉身；踢肚子會折起來
    const h = p.hit, since = h ? g.time - h.at : 9, S = h?.side === 'L' ? 1 : -1;      // S：身體被打往哪一邊
    const snap = since < 0.7 ? (1 - since / 0.7) * Math.min(1, since / 0.05) : 0, up = h?.type === 'upper' ? snap : 0, air = up ? Math.sin(Math.min(1, since / 0.44) * Math.PI) : 0;
    const side = h?.type === 'hook' || h?.type === 'round' ? snap * S : 0, bend = h?.type === 'front' ? snap : 0, back = h?.type === 'straight' ? snap : 0;
    const hx = -up * 1.15 - back * 0.55 + bend * 0.5, hz = -side * 0.75, hy = side * 0.75;
    m.head.rotation.set(damp(m.head.rotation.x, hx, 38, dt), damp(m.head.rotation.y, hy, 38, dt), damp(m.head.rotation.z, hz, 38, dt)); m.ouch.rotation.copy(m.head.rotation);
    m.root.position.y += air * 0.36; m.root.rotation.y += side * 0.55;
    m.tilt.position.y = 0.95 + Math.abs(Math.sin(w)) * 0.045 * stride + (cheer ? Math.abs(Math.sin(t * 7 + p.phase)) * 0.07 : 0);
    m.tilt.rotation.x = damp(m.tilt.rotation.x, -up * 0.62 - back * 0.42 + bend * 0.85 - (h ? 0 : hurt * 0.6) + (run ? 0.18 : weak > 0.5 && !a ? 0.2 : a?.stage === 'strike' ? (kick ? -0.35 : 0.22) : kick ? -0.2 : 0), 18, dt);
    m.tilt.rotation.z = damp(m.tilt.rotation.z, dazed && !up ? Math.sin(t * 5) * 0.2 : -side * 0.42 + reel + weak * 0.16 * Math.sin(w), 14, dt);
    // 兔子和袋鼠用跳的，企鵝和鵝走路左右搖
    const gait = this.shape(m.id).gait, hop = gait === 'hop' ? stride : 0;
    if (hop) m.root.position.y += Math.abs(Math.sin(w * 0.6)) * 0.3 * hop;
    if (gait === 'waddle') m.root.rotation.z = Math.sin(w) * 0.16 * stride;
    for (const k of [-1, 1]) {
      let lx = (hop ? -Math.abs(Math.sin(w * 0.6)) * 0.8 : Math.sin(w) * k) * stride + air * (k > 0 ? -0.75 : -0.35), ly = 1;
      if (kick && k === -a.side) {       // 先抬腳，再往鏡頭踹
        const q = Math.min(1, a.t / (a.stage === 'windup' ? 0.35 : 0.12));
        if (a.stage === 'windup') lx = -1.2 * q; else { const out = a.t < 0.3 ? q : Math.max(0, 1 - (a.t - 0.3) * 5); lx = -2.15 * out; ly = 1 + 0.35 * out; }
      }
      const leg = m.legs[k]; leg.rotation.x = kick ? damp(leg.rotation.x, lx, 26, dt) : lx; leg.scale.y = damp(leg.scale.y, ly, 30, dt);
      let rx = -Math.sin(w) * k * stride, rz = k * 0.13, sy = 1;
      if (cheer) { rx = -2.8 + Math.sin(t * 22 + k) * 0.3; rz = k * 0.35; }
      else if (up > 0.15) { rx = -0.7 - air * 1.1; rz = k * 1.25; }      // 雙手甩開
      else if (dazed) rz = k * 0.5;
      else if (g.guarding?.(p)) { rx = -2.05; rz = -k * 0.42; }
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
    if (p) return V(p.x, y * this.shape(p.type.id).tall, p.z);
    return V(g.x - Math.sin(g.yaw) * dist, y, g.z - Math.cos(g.yaw) * dist);
  }
  hold(p) { this.last = { p: { ...p }, until: performance.now() + 160 }; }
}
export { SKY };
