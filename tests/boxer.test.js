import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import { Boxer } from '../js/boxer.js';

const LOOK = { skin: 0xf0b98a, shorts: 0xe5341d, trim: 0xfff1d0, glove: 0xe5341d, bulk: 1.05, hair: 'band' };
const V = (x, y, z) => new THREE.Vector3(x, y, z), target = V(0, 1.67, 1.3);
// 腰帶底部離短褲多遠，跑一段動作取最大值
function gap(pose, hit) {
  const b = new Boxer(LOOK); let most = 0; b.t = 0;
  const step = (n, t0 = 0) => { for (let i = 0; i < n; i++) {
    const p = typeof pose === 'function' ? pose(t0 + i / 60) : pose; Object.assign(b.pose, p); b.update(1 / 60, target); b.root.updateMatrixWorld(true);
    most = Math.max(most, b.body.localToWorld(V(0, 0.88, 0)).distanceTo(b.hip.localToWorld(V(0, 0.03, 0))));
  } };
  step(30); if (hit) b.hit('L', hit, 1); step(60, 0.5); return most;
}

test('上半身和下半身永遠連在一起：閃躲、蹲下、出招、被打都一樣', () => {
  const act = move => t => ({ action: { move, side: 1, stage: 'strike', t: t % 0.5, windup: 0.5 } });
  const kick = type => t => ({ leg: { side: 1, type, t: t % 0.5, at: V(0, 1.08, 1.2) } });
  const cases = { 站著: [{}], 左閃: [{ lean: -1.6 }], 右閃: [{ lean: 1.6 }], 蹲下: [{ duck: 1.6 }], 又蹲又閃: [{ duck: 1.6, lean: 1.6, guard: true }], 暈: [{ stunned: true }], 倒地: [{ down: true }] };
  for (const m of ['cross', 'hook', 'upper', 'kick']) cases['出' + m] = [act(m)];
  for (const m of ['front', 'round']) cases['踢' + m] = [kick(m)];
  for (const m of ['straight', 'hook', 'upper', 'front', 'round']) { cases['被打' + m] = [{}, m]; cases['蹲著被打' + m] = [{ duck: 1.6, lean: -1.6 }, m]; }
  const bad = Object.entries(cases).map(([k, a]) => [k, gap(...a)]).filter(([, d]) => d > 0.03).map(([k, d]) => `${k} ${(d * 100).toFixed(0)}cm`);
  assert.deepEqual(bad, []);
});
