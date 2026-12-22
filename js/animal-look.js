// 動物的外型。站起來打架的卡通動物，零件和支點跟路人一樣，動作、傷勢才能共用。
import * as THREE from '../vendor/three/three.module.js';
import { Merger } from './lowpoly.js';

const INK = 0x1b1512, CREAM = 0xfff1d0, RED = 0xe5341d, GOLD = 0xffc21a, WHITE = 0xffffff, MOUTH = 0x5a1712, PINK = 0xf5a3a8, BEAK = 0xff9a2b;

// fur 毛色；belly 肚子；hand / foot 手腳；wide 胖瘦；tall 高矮；hs 頭的大小；snout 鼻子凸出多少；top 耳朵或角多高（血條要讓開）
// gait：hop 用跳的，waddle 搖搖擺擺；wing 手是翅膀；thin 鳥腳
export const LOOKS = {
  penguin: { fur: 0x2b3352, belly: WHITE, hand: 0x2b3352, foot: BEAK, wide: 1.25, tall: 0.86, hs: 1.3, snout: 0.03, gait: 'waddle', wing: true },
  rabbit: { fur: 0xf7ece0, belly: WHITE, hand: 0xf7ece0, foot: 0xf7ece0, tall: 0.9, hs: 1.3, snout: 0.02, top: 0.42, gait: 'hop' },
  rooster: { fur: 0xd9552b, belly: 0xf0923a, hand: 0x1f6b5a, foot: GOLD, legs: 0xf0923a, tall: 0.92, hs: 1.12, snout: 0.06, top: 0.12, wing: true, thin: true },
  cat: { fur: 0xf0953a, belly: 0xfff1d0, hand: CREAM, foot: CREAM, wide: 1.06, tall: 0.92, hs: 1.32, snout: 0.02, top: 0.08 },
  goose: { fur: 0xfffdf5, belly: 0xffffff, hand: 0xfffdf5, foot: BEAK, wide: 1.2, tall: 0.98, hs: 1.08, snout: 0.07, gait: 'waddle', wing: true, thin: true },
  dog: { fur: 0xdc8a42, belly: 0xfff1d0, hand: CREAM, foot: CREAM, wide: 1.1, tall: 0.95, hs: 1.28, snout: 0.06, top: 0.08 },
  monkey: { fur: 0x9a7350, belly: 0xe3c19a, hand: 0xe8a088, foot: 0xe8a088, tall: 0.96, hs: 1.22, snout: 0.03 },
  pig: { fur: 0x6a5148, belly: 0x86695c, hand: INK, foot: INK, wide: 1.4, hs: 1.28, snout: 0.08, top: 0.08 },
  panda: { fur: 0xfffaf0, belly: WHITE, hand: INK, foot: INK, legs: INK, sleeve: INK, wide: 1.42, tall: 1.04, hs: 1.34, snout: 0.04, top: 0.08 },
  croc: { fur: 0x4f9a4a, belly: 0xe9e2a0, hand: 0x4f9a4a, foot: 0x4f9a4a, wide: 1.25, tall: 1.06, hs: 1.12, snout: 0.2 },
  bull: { fur: 0x5b5a66, belly: 0x74727f, hand: INK, foot: INK, wide: 1.55, tall: 1.1, hs: 1.3, snout: 0.09, top: 0.12 },
  kangaroo: { fur: 0xc4824e, belly: 0xf1d3a8, hand: RED, foot: 0xc4824e, glove: true, wide: 1.12, tall: 1.12, hs: 1.12, snout: 0.09, top: 0.24, gait: 'hop', big: true },
  tiger: { fur: 0xf08a2a, belly: 0xfff6e6, hand: 0xf08a2a, foot: 0xf08a2a, wide: 1.36, tall: 1.12, hs: 1.28, snout: 0.05, top: 0.06 },
  bear: { fur: 0x2a2630, belly: 0x353040, hand: 0x2a2630, foot: 0x2a2630, wide: 1.55, tall: 1.16, hs: 1.28, snout: 0.07, top: 0.08 },
  gorilla: { fur: 0x3a3a46, belly: 0x5b5a68, hand: 0x24232c, foot: 0x24232c, wide: 1.72, tall: 1.14, hs: 1.24, snout: 0.03, top: 0.08, bulk: 1.35 },
  lion: { fur: 0xe5a94a, belly: 0xfbe3b0, hand: 0xe5a94a, foot: 0xe5a94a, wide: 1.4, tall: 1.13, hs: 1.24, snout: 0.05, top: 0.22 },
  elephant: { fur: 0x8f9fb2, belly: 0xa9b7c6, hand: 0x8f9fb2, foot: 0x8f9fb2, wide: 1.85, tall: 1.24, hs: 1.42, snout: 0.05, top: 0.06, bulk: 1.45 },
};

export function buildAnimal(id, lod = 0) {
  const L = LOOKS[id], w = L.wide || 1, sn = L.snout, legs = L.legs ?? L.fur, sleeve = L.sleeve ?? L.fur, bulk = L.bulk || 1;
  const both = f => { f(-1); f(1); };
  const tail = (m, c, tip, pts, r = 0.05) => pts.forEach((p, i) => m.ball(r, i === pts.length - 1 ? tip : c, p));

  // ---------- 身體 ----------
  const b = new Merger(lod);
  b.ball(0.23, sleeve === L.fur ? L.fur : sleeve, [0, 1.2, 0], [w, 1.15, 0.72 * w]).ball(0.21, L.fur, [0, 0.99, 0.01], [w, 0.85, 0.78 * w]).ball(0.2, legs, [0, 0.84, 0], [1.02 * w, 0.62, 0.78 * w]).tube(0.075, 0.1, 0.16, L.fur, [0, 1.46, 0]);
  b.ball(0.19, L.belly, [0, 1.08, 0.085 * w], [0.86 * w, 1.35, 0.68 * w]);
  if (id === 'bear') both(s => b.box(0.045, 0.2, 0.03, 0xfff6e0, [s * 0.062, 1.27, 0.19 * w], [-0.3, 0, -s * 0.72]));          // 胸口的白色 V
  if (id === 'kangaroo') b.ball(0.15, 0xdca873, [0, 0.95, 0.165], [1.05, 0.7, 0.6]).box(0.22, 0.022, 0.03, 0x7a4a2b, [0, 1.025, 0.245]);
  if (id === 'gorilla') both(s => b.ball(0.12, 0x74727f, [s * 0.12, 1.25, 0.2], [1.1, 0.8, 0.5]));
  if (id === 'tiger') for (let k = 0; k < 4; k++) both(s => b.box(0.13, 0.026, 0.05, INK, [s * 0.235, 1.34 - k * 0.11, 0.09], [0, s * 0.9, -s * 0.25]));
  if (id === 'croc') for (let k = 0; k < 5; k++) b.add(new THREE.ConeGeometry(0.06, 0.12, 6), 0x35743a, [0, 1.4 - k * 0.14, -0.2], [-Math.PI / 2, 0, 0]).box(0.2, 0.012, 0.02, 0xc9bf78, [0, 1.25 - k * 0.08, 0.255 - Math.abs(k - 2) * 0.008]);
  if (id === 'rooster') { b.ball(0.16, GOLD, [0, 1.36, 0.02], [1.15, 0.8, 1]); for (let k = 0; k < 5; k++) b.ball(0.09, [0x1f6b5a, 0x274a8f, RED, 0x1f6b5a, 0x274a8f][k], [(k - 2) * 0.09, 1.2 + (2 - Math.abs(k - 2)) * 0.06, -0.3], [0.5, 2.6, 0.9], [-0.5, 0, -(k - 2) * 0.25]); }
  if (id === 'goose' || id === 'penguin') b.ball(0.1, L.fur, [0, 0.92, -0.2], [0.9, 0.6, 1.4], [0.5, 0, 0]);
  if (id === 'rabbit') b.ball(0.085, WHITE, [0, 0.9, -0.2]);
  if (id === 'cat' || id === 'tiger' || id === 'monkey') tail(b, L.fur, id === 'monkey' ? L.fur : id === 'tiger' ? INK : CREAM, [[0.06, 0.86, -0.2], [0.13, 0.86, -0.27], [0.2, 0.9, -0.31], [0.26, 0.97, -0.32], [0.29, 1.05, -0.31], [0.3, 1.13, -0.29], [0.28, 1.2, -0.27]], 0.045);
  if (id === 'dog') tail(b, L.fur, CREAM, [[0, 0.95, -0.2], [0.04, 1.05, -0.26], [0.1, 1.12, -0.24], [0.13, 1.06, -0.2]], 0.065);
  if (id === 'lion') tail(b, L.fur, 0x8a4520, [[0.08, 0.86, -0.24], [0.18, 0.84, -0.3], [0.27, 0.88, -0.32], [0.34, 0.95, -0.32], [0.38, 1.04, -0.3]], 0.05);
  if (id === 'kangaroo' || id === 'croc') for (let k = 0; k < 7; k++) b.ball(0.13 - k * 0.013, L.fur, [k * 0.05, 0.8 - k * 0.095, -0.16 - k * 0.09]);
  if (id === 'bull' || id === 'elephant' || id === 'pig') tail(b, L.fur, INK, [[0, 0.95, -0.3], [0.03, 0.87, -0.34], [0.05, 0.79, -0.34]], 0.03);

  // ---------- 頭（ko：被打的表情）----------
  const head = ko => {
    const m = new Merger(lod), dome = (r, c, cut, tilt = 0) => m.add(new THREE.SphereGeometry(r, lod ? 9 : 18, lod ? 5 : 10, 0, 7, 0, cut), c, [0, 0.12, 0], [tilt, 0, 0]);
    const cone = (r, h, c, at, rot) => m.add(new THREE.ConeGeometry(r, h, lod ? 6 : 10), c, at, rot);
    const ear = (r, c, inner, x, y) => both(s => m.ball(r, c, [s * x, y, -0.01], [1, 1, 0.55]).ball(r * 0.6, inner, [s * x, y, r * 0.38], [1, 1, 0.4]));
    const point = (c, inner) => both(s => cone(0.062, 0.14, c, [s * 0.098, 0.3, -0.01], [0, 0, -s * 0.3]).add(new THREE.ConeGeometry(0.036, 0.09, 6), inner, [s * 0.096, 0.29, 0.035], [0, 0, -s * 0.3]));
    const muzzle = (c, wide = 0.08, high = 0.06) => m.ball(0.1, c, [0, 0.055, 0.1 + sn * 0.5], [wide * 10, high * 10, 0.62 + sn * 5]);
    const nose = (c, r = 0.028) => m.ball(r, c, [0, 0.09, 0.158 + sn], [1.3, 0.85, 0.8]);
    m.ball(0.165, L.fur, [0, 0.12, 0], [0.98, 1.02, 0.96]);
    let grin = true, brow = INK;
    // 毛色花紋要在眼睛底下，先畫
    if (id === 'panda') { both(s => m.ball(0.055, INK, [s * 0.064, 0.145, 0.118], [0.95, 1.2, 0.6], [0, 0, -s * 0.5])); ear(0.06, INK, INK, 0.125, 0.265); muzzle(WHITE, 0.07, 0.052); nose(INK); }
    if (id === 'penguin') { both(s => m.ball(0.085, WHITE, [s * 0.05, 0.13, 0.083], [0.85, 1.15, 0.85])); m.ball(0.09, WHITE, [0, 0.05, 0.075]); cone(0.04, 0.1, BEAK, [0, 0.085, 0.19], [Math.PI / 2, 0, 0]); grin = ko; }
    if (id === 'rabbit') { both(s => m.ball(0.052, L.fur, [s * 0.07, 0.42, -0.02], [0.85, 3.4, 0.6], [0, 0, -s * 0.16]).ball(0.034, PINK, [s * 0.07, 0.42, 0.006], [0.8, 3.7, 0.5], [0, 0, -s * 0.16])); muzzle(WHITE, 0.07, 0.045); nose(PINK, 0.022); m.box(0.036, 0.042, 0.014, WHITE, [0, 0.0, 0.158 + sn]); }
    if (id === 'rooster') {
      for (let k = 0; k < 4; k++) m.ball(0.05, RED, [0, 0.29 + (k === 1 || k === 2 ? 0.035 : 0), 0.09 - k * 0.055], [0.45, 1.2, 0.8]);
      both(s => m.ball(0.036, RED, [s * 0.028, -0.02, 0.15], [0.7, 1.5, 0.6])); cone(0.048, 0.13, GOLD, [0, 0.09, 0.21], [Math.PI / 2, 0, 0]); grin = false;
    }
    if (id === 'goose') { m.ball(0.06, BEAK, [0, 0.105, 0.17], [0.95, 0.75, 1.5]).ball(0.055, BEAK, [0, 0.06, 0.2], [1.05, 0.4, 1.5]).ball(0.05, 0xe07b1a, [0, 0.165, 0.145], [0.9, 0.9, 0.7]); if (ko) m.ball(0.05, BEAK, [0, 0.0, 0.17], [1, 0.4, 1.4], [0.5, 0, 0]); grin = false; }
    if (id === 'cat') {
      point(L.fur, PINK); muzzle(CREAM, 0.07, 0.045); nose(PINK, 0.02);
      for (const x of [-0.045, 0, 0.045]) m.box(0.018, 0.07, 0.02, 0xb85f1a, [x, 0.258, 0.095], [-0.75, 0, 0]);
      both(s => { for (const y of [0.05, 0.075]) m.box(0.12, 0.007, 0.007, INK, [s * 0.15, y, 0.12], [0, s * 0.4, s * (y - 0.06) * 6]); });
    }
    if (id === 'dog') { point(L.fur, CREAM); both(s => m.ball(0.075, CREAM, [s * 0.09, 0.055, 0.075]).ball(0.018, CREAM, [s * 0.06, 0.225, 0.125], [1.3, 0.9, 0.5])); muzzle(CREAM, 0.07, 0.055); nose(INK); if (!ko) m.ball(0.03, 0xf2707a, [0.012, -0.012, 0.14 + sn], [0.8, 1.2, 0.5]); brow = null; }
    if (id === 'monkey') { ear(0.058, L.fur, 0xf0b098, 0.17, 0.13); both(s => m.ball(0.075, 0xf0a890, [s * 0.05, 0.145, 0.088], [1, 1.05, 0.8])); muzzle(0xf0a890, 0.09, 0.065); both(s => m.ball(0.009, INK, [s * 0.016, 0.085, 0.163 + sn])); m.ball(0.07, L.fur, [0, 0.28, 0.03], [0.8, 0.8, 1]); }
    if (id === 'pig') {
      both(s => cone(0.058, 0.13, L.fur, [s * 0.12, 0.275, 0], [0.4, 0, -s * 0.6]).add(new THREE.ConeGeometry(0.018, 0.1, 8), WHITE, [s * 0.075, 0.05, 0.15 + sn * 0.6], [0, 0, -s * 0.35]));
      m.tube(0.062, 0.072, 0.13, 0xc98a80, [0, 0.08, 0.13 + sn * 0.6], [Math.PI / 2, 0, 0]); both(s => m.ball(0.015, MOUTH, [s * 0.024, 0.085, 0.196 + sn * 0.6], [0.8, 1.3, 0.5]));
      for (let k = 0; k < 5; k++) cone(0.035, 0.1, 0x2f2420, [0, 0.31 - Math.abs(k - 1) * 0.022, 0.06 - k * 0.05], [-0.3 - k * 0.15, 0, 0]);
    }
    if (id === 'croc') {
      m.box(0.19, 0.055, 0.28, L.fur, [0, 0.085, 0.24]).ball(0.095, L.fur, [0, 0.09, 0.37], [1, 0.36, 0.5]).box(0.17, 0.035, 0.26, 0x3f8040, [0, ko ? -0.03 : 0.02, 0.22], [ko ? 0.25 : 0.05, 0, 0]);
      both(s => { m.ball(0.022, 0x35743a, [s * 0.04, 0.122, 0.375]).ball(0.052, L.fur, [s * 0.06, 0.17, 0.095]); for (let k = 0; k < 5; k++) cone(0.014, 0.042, WHITE, [s * 0.086, 0.045, 0.17 + k * 0.047], [Math.PI, 0, 0]); });
      grin = false;
    }
    if (id === 'bull') {
      both(s => { m.ball(0.06, L.fur, [s * 0.19, 0.165, 0], [1.3, 0.6, 0.6], [0, 0, -s * 0.3]); for (let k = 0; k < 6; k++) m.ball(0.043 - k * 0.0055, 0xe9dfc6, [s * (0.12 + Math.sin(k * 0.42) * 0.17), 0.25 + (1 - Math.cos(k * 0.42)) * 0.13, 0]); });
      muzzle(0xa8a2a8, 0.09, 0.062); both(s => m.ball(0.016, INK, [s * 0.036, 0.085, 0.158 + sn])); m.add(new THREE.TorusGeometry(0.03, 0.009, 6, 14), GOLD, [0, 0.055, 0.172 + sn]).ball(0.07, 0x35333d, [0, 0.27, 0.06], [1, 0.7, 0.8]);
    }
    if (id === 'kangaroo') { both(s => m.ball(0.05, L.fur, [s * 0.09, 0.35, -0.02], [0.8, 2.3, 0.6], [0, 0, -s * 0.28]).ball(0.032, PINK, [s * 0.09, 0.35, 0.004], [0.8, 2.5, 0.5], [0, 0, -s * 0.28])); muzzle(0xe8b98a, 0.065, 0.055); nose(INK); m.add(new THREE.TorusGeometry(0.166, 0.018, 6, 20), RED, [0, 0.24, -0.01], [Math.PI / 2 - 0.2, 0, 0]); }
    if (id === 'lion') { for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; m.ball(0.085, k % 2 ? 0x9a4f22 : 0xb5642a, [Math.cos(a) * 0.175, 0.12 + Math.sin(a) * 0.18, -0.05], [1, 1, 1.1]); } ear(0.045, L.fur, 0xc98a5a, 0.115, 0.27); both(s => m.add(new THREE.ConeGeometry(0.024, 0.09, 4), GOLD, [s * 0.075, 0.35, 0.02])); m.add(new THREE.ConeGeometry(0.028, 0.12, 4), GOLD, [0, 0.365, 0.03]).tube(0.115, 0.105, 0.045, GOLD, [0, 0.295, 0.0]).ball(0.018, RED, [0, 0.298, 0.115]); }
    if (id === 'tiger') { ear(0.05, L.fur, PINK, 0.115, 0.265); m.box(0.075, 0.02, 0.02, INK, [0, 0.262, 0.1], [-0.7, 0, 0]).box(0.05, 0.018, 0.02, INK, [0, 0.232, 0.125], [-0.6, 0, 0]).box(0.02, 0.075, 0.02, INK, [0, 0.248, 0.112], [-0.7, 0, 0]); both(s => { for (const y of [0.05, 0.095, 0.2]) m.box(0.03, 0.02, 0.09, INK, [s * 0.153, y, 0.045], [0, s * 0.3, 0]); }); }
    if (id === 'tiger' || id === 'lion') { muzzle(0xfff6e6, 0.075, 0.05); nose(id === 'lion' ? 0x6b3320 : PINK, 0.026); both(s => cone(0.013, 0.045, WHITE, [s * 0.032, 0.0, 0.15 + sn], [Math.PI, 0, 0])); }
    if (id === 'bear') { ear(0.056, L.fur, 0x5a4a50, 0.12, 0.265); muzzle(0xb08a68, 0.072, 0.055); nose(INK, 0.032); brow = 0x6a606e; }
    if (id === 'gorilla') { m.ball(0.12, L.fur, [0, 0.27, -0.04], [0.8, 0.8, 1]); both(s => m.ball(0.07, 0x74727f, [s * 0.052, 0.145, 0.092], [1, 1, 0.8]).ball(0.034, 0x74727f, [s * 0.165, 0.12, 0], [0.6, 1, 0.8])); m.box(0.23, 0.036, 0.06, 0x2c2b35, [0, 0.212, 0.135]); muzzle(0x74727f, 0.1, 0.068); both(s => m.ball(0.016, INK, [s * 0.022, 0.095, 0.155 + sn])); brow = null; }
    if (id === 'elephant') {
      both(s => m.ball(0.15, L.fur, [s * 0.235, 0.14, -0.05], [0.95, 1.2, 0.2], [0, -s * 0.35, 0]).ball(0.11, 0xe0b0b4, [s * 0.232, 0.14, -0.02], [0.95, 1.2, 0.16], [0, -s * 0.35, 0]).add(new THREE.ConeGeometry(0.022, 0.16, 8), 0xfff6e0, [s * 0.082, -0.005, 0.165], [1.9, 0, s * 0.15]));
      const n = lod ? 5 : 9; for (let k = 0; k < n; k++) { const q = k / (n - 1); m.ball(0.052 - q * 0.02, L.fur, [0, 0.09 - q * 0.24, 0.155 + Math.sin(q * 2.4) * 0.07 + (q > 0.8 ? 0.03 : 0)]); }
      grin = false;
    }
    // 眼睛、眉毛、嘴巴
    both(s => {
      if (ko) for (const z of [0.8, -0.8]) m.box(0.08, 0.02, 0.02, id === 'panda' || id === 'gorilla' || id === 'bear' ? WHITE : INK, [s * 0.062, 0.155, 0.163], [0, s * 0.3, z]);
      else m.ball(0.036, WHITE, [s * 0.062, 0.15, 0.14], [1, 1.1, 0.5]).ball(0.019, INK, [s * 0.059, 0.15, 0.158], [1, 1.1, 0.5]);
      if (brow !== null) m.box(0.078, 0.02, 0.024, brow, [s * 0.063, 0.208, 0.148], [0, s * 0.3, s * 0.32]);
    });
    if (grin) m.ball(ko ? 0.042 : 0.028, MOUTH, [0, 0.022, 0.146 + sn], [1.2, ko ? 1 : 0.35, 0.5]);
    return m.build();
  };

  // ---------- 手腳：支點在肩膀和髖部 ----------
  const arm = new Merger(lod), thick = Math.sqrt(w) * bulk;
  if (L.wing) { arm.ball(0.1, L.hand, [0, -0.24, 0], [0.55, 2.7, 1.15]).ball(0.07, L.hand, [0, -0.47, 0.01], [0.6, 1.5, 1.05]); if (!lod) for (const z of [-0.06, 0, 0.06]) arm.ball(0.035, L.hand, [0, -0.58, z], [0.6, 1.5, 0.8]); }
  else {
    arm.tube(0.066 * thick, 0.06 * thick, 0.28, sleeve, [0, -0.13, 0]).tube(0.056 * thick, 0.05 * thick, 0.28, sleeve, [0, -0.38, 0]).ball(L.glove ? 0.115 : 0.08 * Math.sqrt(thick), L.hand, [0, -0.55, 0.01]);
    if (L.glove) arm.tube(0.07, 0.07, 0.06, CREAM, [0, -0.44, 0]);
    if (['tiger', 'lion', 'bear', 'croc'].includes(id)) for (const x of [-0.04, 0, 0.04]) arm.add(new THREE.ConeGeometry(0.013, 0.05, 6), WHITE, [x, -0.635, 0.03], [Math.PI, 0, 0]);
    if (id === 'tiger') for (const y of [-0.12, -0.24, -0.36]) arm.tube(0.071 * thick, 0.069 * thick, 0.028, INK, [0, y, 0]);
  }
  const leg = new Merger(lod);
  if (L.thin) { leg.ball(0.1, legs, [0, -0.1, 0], [0.9, 1.5, 0.9]).tube(0.026, 0.024, 0.55, L.foot, [0, -0.47, 0]); for (const a of [-0.45, 0, 0.45]) leg.ball(0.035, L.foot, [Math.sin(a) * 0.09, -0.775, 0.03 + Math.cos(a) * 0.09], [0.8, 0.5, 2.4], [0, a, 0]); }
  else {
    leg.tube(0.095 * thick, 0.082 * thick, 0.4, legs, [0, -0.17, 0]).tube(0.072 * thick, 0.06 * thick, 0.4, legs, [0, -0.52, 0]).ball(0.09 * Math.sqrt(bulk), L.foot, [0, -0.76, L.big ? 0.1 : 0.05], [0.9, 0.6, L.big || id === 'rabbit' ? 2.2 : 1.4]);
    if (id === 'tiger') for (const y of [-0.12, -0.28, -0.44]) leg.tube(0.1 * thick, 0.096 * thick, 0.028, INK, [0, y, 0]);
    if (id === 'elephant') for (const x of [-0.05, 0, 0.05]) leg.ball(0.022, CREAM, [x, -0.775, 0.19], [1, 0.8, 0.5]);
  }
  return { body: b.build(), head: head(false), ouch: head(true), arm: arm.build(), leg: leg.build(), w, tall: L.tall || 1, hs: L.hs, snout: sn, belly: 0.035 * w, top: L.top || 0, gait: L.gait };
}
