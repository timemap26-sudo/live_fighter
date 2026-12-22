import test from 'node:test';
import assert from 'node:assert/strict';
import { faceBox, ovalRadius, dedupe, W, H } from '../js/face.js';

// 假的臉：橢圓輪廓，roll 是歪頭角度，turn 是側轉
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const face = ({ x = 500, y = 400, w = 200, h = 260, roll = 0, turn = 0 } = {}) => {
  const c = Math.cos(roll), s = Math.sin(roll), at = (u, v) => ({ x: x + u * c - v * s, y: y + u * s + v * c }), pts = Array.from({ length: 478 }, () => at(0, 0));
  OVAL.forEach((i, k) => { const a = k / OVAL.length * Math.PI * 2; pts[i] = at(Math.sin(a) * w / 2, -Math.cos(a) * h / 2); });
  pts[33] = at(-w * 0.22, -h * 0.1); pts[263] = at(w * 0.22, -h * 0.1); pts[1] = at(turn * w / 2, 0);
  return pts;
};
const apply = ([a, b, c, d, e, f], p) => [a * p.x + c * p.y + e, b * p.x + d * p.y + f];

test('歪著的臉會轉正，剛好放滿整張', () => {
  for (const roll of [0, 0.6, -0.9]) {
    const pts = face({ roll }), b = faceBox(pts);
    assert.ok(Math.abs(b.angle - roll) < 1e-6); assert.ok(Math.abs(b.ratio - 1.3) < 0.02);
    const [tx, ty] = apply(b.matrix, pts[10]), [bx, by] = apply(b.matrix, pts[152]);
    assert.ok(Math.abs(tx - W / 2) < 3 && Math.abs(bx - W / 2) < 3 && ty < H * 0.05 && by > H * 0.95);
    const eyes = [apply(b.matrix, pts[33]), apply(b.matrix, pts[263])];
    assert.ok(eyes[0][0] < eyes[1][0] && Math.abs(eyes[0][1] - eyes[1][1]) < 0.01);
  }
});

test('分得出正面和側面', () => {
  assert.ok(faceBox(face()).side < 0.05); assert.ok(faceBox(face({ turn: 0.7 })).side > 0.6);
});

test('輪廓遮罩：中間保留、角落去掉', () => {
  const { oval } = faceBox(face());
  assert.equal(ovalRadius(oval, 0.5, 0.5), 0); assert.ok(ovalRadius(oval, 0.3, 0.5) < 0.6);
  assert.ok(ovalRadius(oval, 0.02, 0.02) > 1.2); assert.ok(Math.abs(ovalRadius(oval, 0.5, 0.03) - 1) < 0.03);
});

test('同一張臉重複找到只留一張，不同人都留著', () => {
  const f = (cx, w) => ({ cx, cy: 0, box: { w } });
  assert.deepEqual(dedupe([f(100, 50), f(104, 60), f(300, 55)]).map(k => k.box.w), [60, 55]);
});
