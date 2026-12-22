// 擂台外面的場景：每位對手有自己的主場。擂台本身共用，換的是天空、燈光、觀眾和遠景。
import * as THREE from '../vendor/three/three.module.js';
import { toon } from './boxer.js';
import { Merger } from './lowpoly.js';

const INK = 0x1b1512, CREAM = 0xfff1d0, RED = 0xe5341d, TEAL = 0x1f8a7a, GOLD = 0xffc21a, BLUE = 0x1c5fa8;
const G = -1;                                        // 擂台外的地面高度
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

// 同時加上零件和它的墨線外框
class Props {
  constructor() { this.m = new Merger(1); this.k = new Merger(1); this.glow = new Merger(1); }
  box(w, h, d, c, at, rot, o = 0.07) { this.m.box(w, h, d, c, at, rot); this.k.box(w + o, h + o, d + o, INK, at, rot); return this; }
  ball(r, c, at, s = [1, 1, 1], o = 0.045) { this.m.ball(r, c, at, s); this.k.ball(r + o, INK, at, s); return this; }
  tube(a, b, h, c, at, rot, o = 0.04) { this.m.tube(a, b, h, c, at, rot); this.k.tube(a + o, b + o, h + o, INK, at, rot); return this; }
}
// 繞著擂台後方排一圈：t 從 -1（左）到 1（右）
const arc = (t, r) => { const a = t * Math.PI * 0.55; return [Math.sin(a) * r, -Math.cos(a) * r, -a]; };

// 棚子：先轉向、再往前傾
const tilt = a => { const e = new THREE.Euler(0.3, a, 0, 'YXZ').reorder('XYZ'); return [e.x, e.y, e.z]; };
const stripes = (p, x, z, a, w, c, y) => { for (let k = 0; k < 6; k++) { const u = (k - 2.5) * w / 6; p.m.box(w / 6, 0.09, 1.7, k % 2 ? CREAM : c, [x + Math.cos(a) * u, y, z - Math.sin(a) * u], tilt(a)); } p.k.box(w + 0.08, 0.17, 1.78, INK, [x, y, z], tilt(a)); };
const palm = (p, x, z, h, lean) => {
  for (let k = 0; k < 6; k++) p.tube(0.13 - k * 0.01, 0.16 - k * 0.01, h / 6 + 0.05, k % 2 ? 0x9a6a3c : 0x85582f, [x + lean * (k / 6) ** 2, G + h * (k + 0.5) / 6, z], [0, 0, -lean * 0.12 * k / 3]);
  for (let k = 0; k < 7; k++) { const a = k * 0.9; p.ball(0.95, k % 2 ? 0x2f8f56 : 0x3aa565, [x + lean + Math.cos(a) * 0.85, G + h + 0.05 - Math.abs(Math.cos(a)) * 0.12, z + Math.sin(a) * 0.85], [Math.abs(Math.cos(a)) * 0.8 + 0.22, 0.13, Math.abs(Math.sin(a)) * 0.8 + 0.22], 0.05); }
  for (const s of [-0.14, 0.14]) p.ball(0.13, 0x6b3f22, [x + lean + s, G + h - 0.12, z + 0.1]);
};
const pine = (p, x, z, h) => { p.tube(0.12, 0.16, 0.8, 0x6b4a30, [x, G + 0.4, z]); for (let k = 0; k < 3; k++) { p.tube(0.02, (1.05 - k * 0.25) * h / 3.4, h * 0.42, 0x1f5a52, [x, G + 0.8 + h * (0.18 + k * 0.24), z]); p.m.tube(0.015, (0.62 - k * 0.15) * h / 3.4, h * 0.25, 0xf4fbff, [x, G + 0.83 + h * (0.275 + k * 0.24), z]); } };
const roofs = (p, w, y, z, c) => { p.box(w, 0.4, w * 0.5, c, [0, y, z]); p.box(w - 1.4, 0.55, w * 0.42, 0xc9601f, [0, y + 0.45, z]); for (const s of [-1, 1]) { p.box(2, 0.26, 0.5, GOLD, [s * w * 0.5, y + 0.45, z + w * 0.24], [0, 0, s * 0.5]); p.box(1.5, 0.24, 0.4, GOLD, [s * (w * 0.5 - 1.2), y + 1, z], [0, 0, s * 0.6]); } };

export const VENUES = {
  night: { name: '夜市擂台', sky: 0x0b3f3c, ground: 0x072d2b, fog: [6, 15], rows: 5, lanterns: true },

  market: {
    name: '早晨菜市場', sky: 0xf8dfa6, ground: 0x7f9d92, fog: [14, 40], rows: 1, floor: 0xfff6e0, apron: TEAL, hemi: [0xfff6e0, 0x9a8a5a, 1.8],
    build(p, r) {
      const pick = a => a[Math.floor(r() * a.length)];
      p.m.box(60, 11, 0.4, 0xeec98a, [0, 4, -17]);
      for (let k = -14; k <= 14; k++) p.m.box(0.08, 11, 0.42, 0xd9ab66, [k * 2, 4, -16.95]);
      for (let k = -9; k <= 9; k++) p.box(1.1, 1.1, 0.2, k % 2 ? 0x5f9a94 : 0xffe9b8, [k * 3, 5.6, -16.7]);
      for (let i = 0; i < 9; i++) {
        const [x, z, a] = arc((i - 4) / 4, 7.6 + (i % 2) * 0.7), c = [RED, TEAL, GOLD, BLUE][i % 4], cos = Math.cos(a), sin = Math.sin(a);
        p.box(2.7, 1.15, 1, pick([0xb5794a, 0x9a6238]), [x, G + 0.57, z], [0, a, 0]);
        stripes(p, x, z, a, 3, c, G + 3.35);
        for (const s of [-1.3, 1.3]) p.tube(0.05, 0.05, 3.2, 0x5a4a3a, [x + cos * s, G + 1.6, z - sin * s]);
        // 青菜水果堆成小山
        const fruit = [[0xe5341d, 0.15], [0xff9a2b, 0.16], [0x4f9a45, 0.2], [0xf4e9c8, 0.17], [0x7a3b8f, 0.14], [0xffd23f, 0.15]];
        for (let b = 0; b < 3; b++) { const [fc, fr] = pick(fruit); for (let k = 0; k < 8; k++) { const u = (b - 1) * 0.86 + (r() - 0.5) * 0.55; p.ball(fr, fc, [x + cos * u + sin * 0.2, G + 1.25 + r() * 0.3, z - sin * u + cos * (r() * 0.6 - 0.1)], [1, 1, 1], 0.025); } }
        // 紅色塑膠燈罩
        p.m.tube(0.012, 0.012, 1, INK, [x, G + 3.05, z + 0.4]); p.tube(0.06, 0.3, 0.26, RED, [x, G + 2.55, z + 0.4]); p.glow.ball(0.11, 0xfff3b8, [x, G + 2.4, z + 0.4]);
      }
    },
  },

  river: {
    name: '河堤夕陽', sky: 0xf58a5b, ground: 0x4f7f55, fog: [22, 62], rows: 1, floor: 0xffe6c4, apron: BLUE, hemi: [0xffe0b8, 0x7a5a6a, 1.6], key: [0xffd09a, 2.7],
    build(p, r) {
      p.glow.ball(5.2, 0xffe6a6, [-9, 4.4, -52], [1, 1, 0.05]);
      p.m.box(120, 0.05, 34, 0x3f6f9a, [0, G + 0.03, -29]);
      for (let k = 0; k < 46; k++) p.glow.box(1.5 + r() * 3, 0.03, 0.16, r() < 0.5 ? 0xffc98a : 0x6fa3c4, [-9 + (r() - 0.5) * (18 + k), G + 0.08, -14 - k * 0.65]);
      // 斜張橋
      p.box(90, 0.55, 1.6, CREAM, [0, 2.3, -30], undefined, 0.15);
      for (const x of [-17, 11]) {
        p.box(0.9, 13, 0.9, RED, [x, 5, -30], undefined, 0.15);
        for (let k = 1; k < 7; k++) for (const s of [-1, 1]) { const dx = k * 1.9, h = 8.6 - k * 0.2, len = Math.hypot(dx, h); p.m.box(0.09, len, 0.09, 0x7a2a1c, [x + s * dx / 2, 2.5 + h / 2, -30], [0, 0, s * Math.atan2(dx, h)]); }
      }
      for (let k = 0; k < 26; k++) { const h = 3 + r() * 8; p.m.box(3 + r() * 2, h, 1, k % 2 ? 0xc96a5a : 0xb85c58, [(k - 13) * 4, h / 2 + G, -47]); }
      // 堤岸的草、腳踏車道、路燈
      p.m.box(120, 0.06, 2.2, 0xd98a5a, [0, G + 0.04, -9.4]);
      for (let k = 0; k < 60; k++) { const [x, z] = arc(r() * 2 - 1, 6.5 + r() * 5); p.m.tube(0.01, 0.12, 0.5 + r() * 0.4, r() < 0.5 ? 0x6fa35f : 0x3f6f48, [x, G + 0.2, z]); }
      for (const x of [-11, -5.5, 5.5, 11]) { p.tube(0.07, 0.09, 4.6, 0x3a2f45, [x, G + 2.3, -10.8]); p.glow.ball(0.24, 0xfff0b0, [x, G + 4.7, -10.8]); }
    },
  },

  temple: {
    name: '廟口清晨', sky: 0xa9d9cd, ground: 0xd49a72, fog: [18, 50], rows: 1, lanterns: true, floor: 0xfff4dc, apron: 0xb5321f, hemi: [0xf4fff6, 0xa87a58, 1.8],
    build(p) {
      for (let k = -12; k <= 12; k++) { p.m.box(0.06, 0.02, 40, 0xb97c58, [k * 1.8, G + 0.02, -14]); p.m.box(44, 0.02, 0.06, 0xb97c58, [0, G + 0.02, -3 - (k + 12) * 1.6]); }
      p.box(21, 0.8, 8, 0xd9cdb0, [0, G + 0.4, -15]).box(18, 5, 5, 0xb5321f, [0, G + 3.2, -16]);
      for (let k = 0; k < 8; k++) { const x = (k - 3.5) * 2.6; p.tube(0.3, 0.3, 4.6, RED, [x, G + 3.1, -11.8]); for (let j = 0; j < 5; j++) p.m.add(new THREE.TorusGeometry(0.33, 0.07, 5, 10), GOLD, [x, G + 1.4 + j * 0.8, -11.8], [Math.PI / 2 + 0.4, 0, 0]); }
      for (const x of [-5.2, 0, 5.2]) p.box(2.6, 3.4, 0.2, 0x5a1712, [x, G + 2.5, -13.4]).box(2.8, 0.7, 0.2, TEAL, [x, G + 4.7, -13.3]).box(1.8, 0.4, 0.2, GOLD, [x, G + 4.7, -13.2]);
      roofs(p, 22, 5, -15, 0xe07b2a); p.box(11, 1.6, 4, 0xb5321f, [0, 6.6, -15]); roofs(p, 14, 7.8, -15, 0xe07b2a);
      for (const s of [-1, 1]) {
        // 石獅子、樹、旗桿
        p.box(1.1, 0.9, 1.1, 0xb9b3a0, [s * 6.4, G + 0.45, -9]).ball(0.5, 0xd3ccb6, [s * 6.4, G + 1.4, -9], [0.9, 1.1, 0.9]).ball(0.42, 0xd3ccb6, [s * 6.4, G + 2.1, -8.8]);
        for (let k = 0; k < 7; k++) p.m.ball(0.17, 0xb9b3a0, [s * 6.4 + Math.cos(k) * 0.38, G + 2.15 + Math.sin(k) * 0.38, -8.95]);
        p.tube(0.3, 0.45, 4, 0x7a4a2b, [s * 13, G + 2, -11]); for (const [dx, dy, q] of [[0, 1, 2.1], [1.4, 0, 1.6], [-1.4, 0.2, 1.7]]) p.ball(q, dy ? 0x3a8f58 : 0x2f7d4f, [s * 13 + dx, G + 4.6 + dy, -11], [1, 0.8, 1]);
      }
      // 香爐和煙
      p.tube(0.95, 0.6, 0.8, 0xa8752a, [3.9, G + 0.9, -7.6]).tube(1.05, 1.05, 0.16, GOLD, [3.9, G + 1.35, -7.6]);
      for (let k = 0; k < 7; k++) { p.m.tube(0.02, 0.02, 0.7, RED, [3.6 + k * 0.1, G + 1.7, -7.6 + (k % 3) * 0.1]); p.m.ball(0.14 + k * 0.07, 0xe9f3ea, [3.9 + Math.sin(k * 1.3) * 0.25, G + 2.3 + k * 0.4, -7.7], [1, 0.8, 1]); }
    },
  },

  beach: {
    name: '艷陽沙灘', sky: 0x74cbe0, ground: 0xf3d898, fog: [30, 75], rows: 1, floor: 0xfffbe8, apron: 0xff8a3c, hemi: [0xffffff, 0xd9b878, 1.9], key: [0xfff6d8, 2.9],
    build(p, r) {
      p.glow.ball(2.6, 0xfff6c8, [13, 12, -50], [1, 1, 0.05]);
      p.m.box(140, 0.05, 50, 0x2f9fbd, [0, G + 0.03, -37]).box(140, 0.06, 2.4, 0x8fdfe0, [0, G + 0.04, -12.6]).box(140, 0.07, 0.5, 0xffffff, [0, G + 0.05, -11.5]);
      for (let k = 0; k < 40; k++) p.m.box(1 + r() * 2.5, 0.03, 0.14, 0xbfeef0, [(r() - 0.5) * 60, G + 0.08, -15 - r() * 26]);
      for (const [x, w, h] of [[-19, 9, 5], [-12, 6, 3.2], [22, 11, 6]]) { p.ball(1, 0x4f9a78, [x, G, -46], [w, h, 2], 0.03); }
      for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) p.m.ball(1.6 + r(), 0xffffff, [(i - 2.5) * 13 + k * 1.8, 11 + (i % 3) * 3 + r(), -55], [1.3, 0.6, 0.5]);
      palm(p, -7.2, -7, 5.6, 1.1); palm(p, -10, -9, 6.6, -0.8); palm(p, 7.6, -7.6, 6, -1.2); palm(p, 11, -9.4, 5.2, 0.9);
      for (const [x, z, c] of [[-4.6, -9.6, RED], [4.4, -10, GOLD], [9, -6.6, TEAL]]) {
        p.tube(0.05, 0.05, 2.5, CREAM, [x, G + 1.25, z]);
        for (let k = 0; k < 8; k++) p.m.add(new THREE.ConeGeometry(1.35, 0.65, 3, 1, false, k * Math.PI / 4, Math.PI / 4), k % 2 ? CREAM : c, [x, G + 2.6, z]);
        p.k.add(new THREE.ConeGeometry(1.42, 0.72, 16), INK, [x, G + 2.6, z]); p.box(0.7, 0.14, 1.7, c, [x + 1.1, G + 0.3, z], [0.1, 0.4, 0]);
      }
      p.box(3.4, 0.7, 1, RED, [-3, G + 0.4, -20]).tube(0.06, 0.06, 4.6, CREAM, [-3, G + 2.8, -20]); p.m.add(new THREE.ConeGeometry(1.5, 3.8, 3).scale(1, 1, 0.05), CREAM, [-2.3, G + 3.1, -20]);
    },
  },

  roof: {
    name: '屋頂夜景', sky: 0x2a2458, ground: 0x4a4a72, fog: [18, 60], rows: 1, floor: 0xe4dcf4, apron: 0x6a3d8f, hemi: [0xc9c4ff, 0x3a2f6a, 1.5], key: [0xffe0c0, 2.5],
    build(p, r) {
      const pick = a => a[Math.floor(r() * a.length)];
      p.glow.ball(2.4, 0xfff3c4, [12, 14, -52], [1, 1, 0.05]);
      for (let k = 0; k < 70; k++) p.glow.ball(0.07 + r() * 0.07, 0xffffff, [(r() - 0.5) * 80, 6 + r() * 26, -54]);
      // 三層大樓，窗戶亮著
      for (const [z, n, base, c] of [[-46, 18, 11, 0x3a3470], [-30, 12, 7, 0x453d86], [-20, 9, 3.6, 0x574c9c]]) for (let i = 0; i < n; i++) {
        const w = -z / n * 1.9, x = (i - (n - 1) / 2) * w * 1.06, h = base * (0.5 + r()), W = w * 0.92;
        p.m.box(W, h + 12, 2, c, [x, h - (h + 12) / 2, z]);
        for (let a = 0; a < 4; a++) for (let b = 0; b < h / 1.1; b++) if (r() < 0.55) p.glow.box(W * 0.13, 0.42, 0.05, pick([0xffd76a, 0xffe9a8, 0x8fe3e0, 0xff9a6a]), [x + (a - 1.5) * W * 0.22, h - 0.8 - b * 1.1, z + 1.05]);
      }
      for (let k = 0; k < 7; k++) p.m.tube(1.9, 1.35, 2.3, 0x4f8f9a, [-8, 4 + k * 2.2, -40]); p.m.tube(0.1, 0.4, 5, 0x4f8f9a, [-8, 20.6, -40]); p.glow.ball(0.3, RED, [-8, 23.2, -40]);
      // 女兒牆、水塔、天線、霓虹招牌
      p.box(40, 0.9, 0.4, 0x7a74a8, [0, G + 0.45, -11.5]).box(0.4, 0.9, 24, 0x7a74a8, [-13, G + 0.45, -2]).box(0.4, 0.9, 24, 0x7a74a8, [13, G + 0.45, -2]);
      for (const [x, z] of [[-7.4, -8.4], [-9.4, -7.4], [8.4, -8.8]]) { for (const s of [-0.5, 0.5]) p.tube(0.05, 0.05, 1.2, 0x8a86a8, [x + s, G + 0.6, z]); p.tube(0.85, 0.85, 1.9, 0xc9d3dc, [x, G + 2.1, z]).tube(0.1, 0.85, 0.4, 0xa9b6c4, [x, G + 3.25, z]); }
      p.box(3.6, 1.9, 0.25, INK, [5, G + 3.4, -10.6]); for (const s of [-1.4, 1.4]) p.tube(0.06, 0.06, 2.6, 0x8a86a8, [5 + s, G + 1.3, -10.6]);
      for (const [y, c, w] of [[4.05, 0xff5a8a, 3], [3.4, 0xffd23f, 2.2], [2.8, 0x5fe0d8, 2.7]]) p.glow.box(w, 0.17, 0.06, c, [5, G + y, -10.44]);
      for (const x of [-4.4, 11]) { p.tube(0.04, 0.04, 3.4, 0x8a86a8, [x, G + 1.7, -10]); for (let k = 0; k < 4; k++) p.m.box(1.4 - k * 0.25, 0.05, 0.05, 0xb9b6d0, [x, G + 2.3 + k * 0.3, -10]); }
    },
  },

  dome: {
    name: '冠軍體育館', sky: 0x2a0f14, ground: 0x1c0a0e, fog: [9, 34], rows: 5, floor: 0xffffff, apron: 0x2a2440, hemi: [0xffe6c8, 0x5a1f24, 1.45], key: [0xfff6e0, 3],
    build(p, r) {
      // 看台、布條、燈架
      for (let k = 0; k < 6; k++) for (let i = 0; i < 15; i++) { const [x, z, a] = arc((i - 7) / 7, 9.4 + k * 1.5); p.m.box(3.2 + k * 0.4, 0.8, 1.5, k % 2 ? 0x5a1a20 : 0x451318, [x, 1.1 + k * 0.75, z], [0, a, 0]); }
      for (let k = 0; k < 150; k++) { const [x, z] = arc(r() * 2 - 1, 9.5 + r() * 8); p.glow.ball(0.05, r() < 0.6 ? 0xfff3c4 : 0xffb35a, [x, 1.8 + (Math.hypot(x, z) - 9.5) * 0.5 + r() * 0.3, z]); }
      for (let i = 0; i < 7; i++) { const [x, z, a] = arc((i - 3) / 3.6, 12.5); p.box(1.5, 3.2, 0.1, i % 2 ? GOLD : RED, [x, 6.2, z], [0, a, 0]); p.m.box(0.8, 0.8, 0.12, i % 2 ? RED : GOLD, [x, 6.4, z + 0.05], [0, a, Math.PI / 4]); }
      for (const z of [-3.6, -7]) { p.box(16, 0.18, 0.18, 0xb9a06e, [0, 5.4, z]).box(16, 0.18, 0.18, 0xb9a06e, [0, 4.8, z]); for (let k = -8; k <= 8; k++) p.m.box(0.08, 0.8, 0.08, 0xb9a06e, [k * 0.95, 5.1, z], [0, 0, k % 2 ? 0.7 : -0.7]); for (let k = -3; k <= 3; k++) { p.tube(0.2, 0.3, 0.45, INK, [k * 2.1, 4.5, z], [-0.35, 0, 0]); p.glow.ball(0.24, 0xfff6d0, [k * 2.1, 4.28, z + 0.07], [1, 0.5, 1]); } }
    },
    beams: true,
  },

  snow: {
    name: '雪山之頂', sky: 0x23456f, ground: 0xe4eff5, fog: [20, 66], rows: 0, floor: 0xf2f8ff, apron: 0x3f6f9a, hemi: [0xdcecff, 0x7a94b8, 1.7], key: [0xfff0dc, 2.4], snow: true,
    build(p, r) {
      for (let k = 0; k < 60; k++) p.glow.ball(0.06 + r() * 0.07, 0xffffff, [(r() - 0.5) * 90, 9 + r() * 24, -58]);
      // 極光
      for (let k = 0; k < 46; k++) p.glow.box(1.5, 4.5 + Math.sin(k * 0.7) * 1.6, 0.05, k % 3 ? 0x3f9a8f : 0x4fb59a, [(k - 23) * 1.7, 15 + Math.sin(k * 0.28) * 2.6, -57], [0, 0, 0.12]);
      for (const [x, z, w, h, c] of [[-24, -48, 15, 19, 0x4a6f98], [0, -52, 19, 25, 0x3f6490], [25, -47, 16, 17, 0x4a6f98], [-11, -38, 11, 11, 0x5f86ac], [14, -37, 12, 12, 0x5f86ac]]) {
        p.m.add(new THREE.ConeGeometry(w, h, 6), c, [x, h / 2 + G - 0.5, z], [0, x, 0]); p.m.add(new THREE.ConeGeometry(w * 0.42, h * 0.42, 6), 0xf6fbff, [x, h * 0.795 + G - 0.42, z], [0, x, 0]);
      }
      for (let i = 0; i < 18; i++) { const [x, z] = arc((i - 8.5) / 8.5, 11 + (i * 7 % 5) * 1.3); pine(p, x, z, 3.6 + r() * 2.2); }
      for (let i = 0; i < 14; i++) { const [x, z] = arc(r() * 2 - 1, 8 + r() * 6); p.m.ball(0.9 + r(), 0xf6fbff, [x, G - 0.25, z], [1.5, 0.5, 1]); }
      // 黑熊觀眾，胸口有白色 V
      for (let i = 0; i < 9; i++) {
        const [x, z, a] = arc((i - 4) / 4.4, 6.1 + (i % 2) * 0.9), f = [-Math.sin(a) * -1, Math.cos(a)], at = (u, y, d) => [x + Math.cos(a) * u + f[0] * d, G + y, z - Math.sin(a) * u + f[1] * d], fur = 0x3a3238;
        p.ball(0.62, fur, at(0, 0.62, 0), [1, 1.1, 0.95]).ball(0.42, fur, at(0, 1.55, 0.05)); for (const s of [-1, 1]) { p.ball(0.15, fur, at(s * 0.3, 1.92, 0)).ball(0.2, fur, at(s * 0.58, 0.85, 0.3), [1, 1.5, 1]); p.m.ball(0.055, 0xffffff, at(s * 0.15, 1.64, 0.41)).ball(0.03, INK, at(s * 0.15, 1.64, 0.455)).box(0.38, 0.1, 0.06, CREAM, at(s * 0.16, 1.0, 0.57), [0, a, s * 0.65]); }
        p.m.ball(0.19, 0xb98a62, at(0, 1.45, 0.37), [1, 0.75, 0.8]).ball(0.07, INK, at(0, 1.53, 0.53));
      }
      // 營火
      for (const x of [-5, 5.2]) { for (const s of [-0.6, 0.6]) p.tube(0.09, 0.09, 1, 0x6b4a30, [x, G + 0.15, -5.4], [Math.PI / 2, 0, s]); p.glow.add(new THREE.ConeGeometry(0.33, 0.95, 7), 0xff7a2b, [x, G + 0.65, -5.4]).add(new THREE.ConeGeometry(0.18, 0.6, 7), 0xffd76a, [x, G + 0.52, -5.2]); }
    },
  },
};

// 第一次用到才蓋，之後留著
const cache = {};
export function buildVenue(id) {
  if (cache[id]) return cache[id];
  const v = VENUES[id], g = new THREE.Group(), r = seeded(4242);
  if (v.build) {
    const p = new Props(); v.build(p, r);
    const add = (m, mat) => { if (m.pos.length) { const o = new THREE.Mesh(m.build(), mat); o.frustumCulled = false; g.add(o); } };
    add(p.m, toon(0xffffff, { vertexColors: true })); add(p.k, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); add(p.glow, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  }
  if (v.beams) for (let k = -2; k <= 2; k++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.5, 6.4, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    b.position.set(k * 2.1, 1.7, -4.3); b.rotation.z = k * 0.1; b.userData.k = k; g.add(b); (g.userData.beams ||= []).push(b);
  }
  if (v.snow) {
    const n = 260, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([(r() - 0.5) * 14, r() * 7 - 1, -9 + r() * 10], i * 3);
    const pts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.055 })); pts.frustumCulled = false; g.add(pts); g.userData.flakes = pts;
  }
  return (cache[id] = g);
}

export function updateVenue(g, t, dt) {
  g.userData.beams?.forEach(b => (b.rotation.z = b.userData.k * 0.1 + Math.sin(t * 0.7 + b.userData.k) * 0.16));
  const f = g.userData.flakes; if (!f) return;
  const a = f.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * (0.5 + (i % 5) * 0.1); if (y < -1) y += 7; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t + i) * dt * 0.15); }
  a.needsUpdate = true;
}
