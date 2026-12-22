import test from 'node:test';
import assert from 'node:assert/strict';
import { PoseInterpreter } from '../js/gestures.js';

// 合成骨架：以肩寬為單位描述姿勢，再換算成 MediaPipe 的 0..1 座標（未鏡像）
const SW = 0.13, ASPECT = 4 / 3;
const GUARD = { x: 0, y: 0, L: { el: [0.75, 0.78], wr: [0.28, 0.1] }, R: { el: [0.75, 0.78], wr: [0.28, 0.1] },
  legL: { knee: [0.32, 2.85], ankle: [0.35, 4] }, legR: { knee: [0.32, 2.85], ankle: [0.35, 4] } };
function body(p, seeLegs = true) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
  const put = (i, x, y) => { lm[i] = { x: 0.5 - x * SW, y: 0.25 + y * SW * ASPECT, visibility: 1 }; };
  // x 為玩家視角（正 = 玩家右側）；肘腕以「往外側」為正
  put(0, p.x, -0.75 + p.y);
  put(11, -0.5 + p.x * 0.6, p.y); put(12, 0.5 + p.x * 0.6, p.y);
  for (const [s, k, el, wr] of [['L', -1, 13, 15], ['R', 1, 14, 16]]) {
    put(el, p.x * 0.6 + k * p[s].el[0], p.y + p[s].el[1]);
    put(wr, p.x * 0.6 + k * p[s].wr[0], p.y + p[s].wr[1]);
  }
  for (const [s, k, hip, knee, ankle] of [['legL', -1, 23, 25, 27], ['legR', 1, 24, 26, 28]]) {
    put(hip, p.x * 0.3 + k * 0.3, 1.6 + p.y);
    put(knee, p.x * 0.3 + k * p[s].knee[0], p[s].knee[1]); put(ankle, p.x * 0.3 + k * p[s].ankle[0], p[s].ankle[1]);
    if (!seeLegs) for (const i of [knee, ankle]) lm[i].visibility = 0.1;
    else for (const i of [knee, ankle]) lm[i].y = Math.min(lm[i].y, 1.01);
  }
  return lm;
}
const mix = (a, b, t) => Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : typeof a === 'object'
  ? Object.fromEntries(Object.keys(a).map(k => [k, mix(a[k], b[k], t)])) : a + (b - a) * t;

class Player {
  constructor(fps = 30, legs = true) { this.legs = legs; this.p = new PoseInterpreter(); this.dt = 1000 / fps; this.t = 0; this.pose = GUARD; this.events = []; this.last = null; }
  step(pose) { this.t += this.dt; this.last = this.p.update(body(pose, this.legs), ASPECT, this.t); this.events.push(...this.last.events); }
  hold(ms) { for (let e = this.t + ms; this.t < e;) this.step(this.pose); return this; }
  to(pose, ms) { const a = this.pose, n = Math.max(1, Math.round(ms / this.dt)); for (let i = 1; i <= n; i++) this.step(mix(a, pose, i / n)); this.pose = pose; return this; }
  ready() { this.hold(2000); assert.ok(this.p.calibrated); this.events = []; return this; }
  punches() { return this.events.filter(e => e.kind === 'punch').map(e => e.side + ':' + e.type); }
  kicks() { return this.events.filter(e => e.kind === 'kick').map(e => e.side + ':' + e.type); }
  dodges() { return this.events.filter(e => e.kind === 'dodge').map(e => e.dir); }
}
const arm = (s, a) => ({ ...GUARD, [s]: a });
const STRAIGHT = { el: [0.5, 0.12], wr: [0.42, 0.02] };      // 整條手臂朝鏡頭，投影縮成一小段
const HOOK = { el: [0.85, 0.05], wr: [-0.05, -0.05] };       // 前臂打橫、往內掃
const DIP = { el: [0.7, 0.85], wr: [0.45, 0.95] }, RISE = { el: [0.5, 0.6], wr: [0.15, -0.3] };

for (const fps of [15, 30, 60]) {
  test(`直拳與勾拳：左右手與拳種都正確 (${fps}fps)`, () => {
    for (const s of ['L', 'R']) {
      assert.deepEqual(new Player(fps).ready().to(arm(s, STRAIGHT), 120).hold(70).to(GUARD, 150).hold(400).punches(), [s + ':straight']);
      assert.deepEqual(new Player(fps).ready().to(arm(s, HOOK), 130).hold(70).to(GUARD, 150).hold(400).punches(), [s + ':hook']);
    }
  });
  test(`上勾拳 (${fps}fps)`, () => {
    for (const s of ['L', 'R']) {
      assert.deepEqual(new Player(fps).ready().to(arm(s, DIP), 140).to(arm(s, RISE), 130).hold(70).to(GUARD, 160).hold(400).punches(), [s + ':upper']);
    }
  });
}

test('各種上勾拳都認得：沉得淺、手肘帶高、往前伸、慢動作', () => {
  const ways = [[{ el: [0.74, 0.85], wr: [0.36, 0.36] }, { el: [0.5, 0.4], wr: [0.1, -0.5] }], [{ el: [0.7, 0.9], wr: [0.4, 0.8] }, { el: [0.45, -0.05], wr: [0.1, -0.85] }],
    [{ el: [0.65, 0.95], wr: [0.4, 0.75] }, { el: [0.45, 0.25], wr: [0.15, -0.2] }], [{ el: [0.8, 0.95], wr: [0.7, 1.6] }, { el: [0.45, 0.2], wr: [0.1, -0.6] }]];
  for (const fps of [15, 30]) for (const s of ['L', 'R']) for (const ms of [110, 180]) ways.forEach(([dip, rise], i) =>
    assert.deepEqual(new Player(fps).ready().to(arm(s, dip), ms).to(arm(s, rise), ms).hold(80).to(GUARD, 170).hold(400).punches(), [s + ':upper'], `第 ${i} 種 ${fps}fps ${ms}ms`));
});

test('從低一點的地方打直拳，不會變成上勾拳', () => {
  for (const fps of [15, 30]) assert.deepEqual(new Player(fps).ready().to(arm('R', { el: [0.75, 0.9], wr: [0.4, 0.4] }), 120).to(arm('R', STRAIGHT), 120).hold(80).to(GUARD, 170).hold(400).punches(), ['R:straight']);
});

test('一二連打算兩拳', () => {
  const p = new Player().ready().to(arm('L', STRAIGHT), 100).to({ ...GUARD, R: STRAIGHT }, 170).to(GUARD, 150).hold(300);
  assert.deepEqual(p.punches(), ['L:straight', 'R:straight']);
});

test('出拳後手停在空中，不會重複計算', () => {
  assert.equal(new Player().ready().to(arm('L', STRAIGHT), 100).hold(900).punches().length, 1);
});

test('兩手一起抬高護頭、慢慢放下再舉起，都不是出拳', () => {
  const up = { el: [0.6, 0.35], wr: [0.25, -0.5] }, down = { el: [0.6, 1.1], wr: [0.6, 1.9] };
  assert.deepEqual(new Player().ready().to({ ...GUARD, L: up, R: up }, 120).hold(300).to(GUARD, 200).hold(300).punches(), []);
  assert.deepEqual(new Player().ready().to({ ...GUARD, L: down, R: down }, 400).hold(800).to(GUARD, 450).hold(300).punches(), []);
});

test('防守：拳在臉旁為真，出拳或放下手為假', () => {
  const p = new Player().ready().hold(200);
  assert.equal(p.last.guard, true);
  p.to(arm('L', STRAIGHT), 100); assert.equal(p.last.guard, false);
  p.to(GUARD, 150).hold(300); assert.equal(p.last.guard, true);
  const down = { el: [0.6, 1.1], wr: [0.6, 1.9] };
  p.to({ ...GUARD, L: down, R: down }, 300); assert.equal(p.last.guard, false);
});

test('閃躲方向以玩家視角為準，而且不會誤判成出拳', () => {
  for (const [pose, dir] of [[{ x: -0.6 }, 'left'], [{ x: 0.6 }, 'right'], [{ y: 0.6 }, 'down']]) {
    const p = new Player().ready().to({ ...GUARD, ...pose }, 200).hold(150);
    assert.equal(p.last.dodge, dir);
    p.to(GUARD, 200).hold(200);
    assert.equal(p.last.dodge, '');
    assert.deepEqual(p.dodges(), [dir]); assert.deepEqual(p.punches(), []);
  }
});

test('走到旁邊站定後，不會一直算閃躲', () => {
  const p = new Player().ready().to({ ...GUARD, x: 0.6 }, 400).hold(9000);
  assert.equal(p.last.dodge, '');
});

test('骨架點瞬間跳走又回來，不會觸發出拳', () => {
  const p = new Player().ready();
  for (let i = 0; i < 6; i++) { p.step(arm('L', { el: [0.7, 0.8], wr: [0.6, 1.9] })); p.step(arm('L', { el: [0.7, 0.8], wr: [0.6, 1.9] })); p.pose = GUARD; p.hold(400); }
  assert.deepEqual(p.punches(), []);
});

test('單手高舉可當按鈕，雙手高舉不算', () => {
  const up = { el: [0.6, -0.5], wr: [0.5, -1.6] };
  const p = new Player().ready().to(arm('R', up), 300).hold(200);
  assert.equal(p.last.raise, true);
  p.to({ ...GUARD, L: up, R: up }, 200).hold(100); assert.equal(p.last.raise, false);
});

test('沒看到人、離開畫面時不會出錯', () => {
  const p = new PoseInterpreter();
  assert.equal(p.update(null, ASPECT, 0).tracked, false);
  assert.equal(p.update([], ASPECT, 30).hint, 'none');
  const hidden = body(GUARD).map(l => ({ ...l, visibility: 0.1 }));
  assert.equal(p.update(hidden, ASPECT, 60).tracked, false);
});

const FRONT = { knee: [0.3, 1.5], ankle: [0.3, 2.0] };       // 腿朝鏡頭，投影縮短
const ROUND = { knee: [0.6, 1.6], ankle: [-0.4, 1.5] };      // 小腿打橫、往內掃

for (const fps of [15, 30, 60]) {
  test(`踢腿：左右腳與踢法都正確，不會同時算成出拳或閃躲 (${fps}fps)`, () => {
    for (const s of ['L', 'R']) for (const [leg, type] of [[FRONT, 'front'], [ROUND, 'round']]) {
      const p = new Player(fps).ready().to({ ...GUARD, x: 0.5, ['leg' + s]: leg }, 180).hold(100).to(GUARD, 220).hold(500);
      assert.deepEqual(p.kicks(), [s + ':' + type]); assert.deepEqual(p.punches(), []); assert.deepEqual(p.dodges(), []);
    }
  });
}

test('蹲下、小碎步都不是踢腿', () => {
  const p = new Player().ready().to({ ...GUARD, y: 0.7 }, 200).hold(300).to(GUARD, 200).hold(300);
  assert.deepEqual(p.kicks(), []); assert.deepEqual(p.dodges(), ['down']);
  const step = { knee: [0.32, 2.5], ankle: [0.35, 3.6] };
  const w = new Player().ready();
  for (let i = 0; i < 5; i++) w.to({ ...GUARD, legL: step }, 150).to({ ...GUARD, legR: step }, 200);
  assert.deepEqual(w.kicks(), []);
});

test('原地踏步：左右輪流才算步，出拳和蹲下不算', () => {
  const step = { knee: [0.32, 2.5], ankle: [0.35, 3.6] }, count = p => p.events.filter(e => e.kind === 'step').length;
  const w = new Player().ready();
  for (let i = 0; i < 4; i++) w.to({ ...GUARD, legL: step }, 150).to(GUARD, 150).to({ ...GUARD, legR: step }, 150).to(GUARD, 150);
  assert.equal(count(w), 8);
  assert.equal(count(new Player().ready().to(arm('L', STRAIGHT), 120).to(GUARD, 150).to({ ...GUARD, y: 0.7 }, 200).to(GUARD, 200)), 0);
});

test('腿一直抬著只算一次，放下再踢才算下一次', () => {
  const p = new Player().ready().to({ ...GUARD, legL: FRONT }, 150).hold(1500);
  assert.equal(p.kicks().length, 1);
  p.to(GUARD, 200).hold(400).to({ ...GUARD, legL: FRONT }, 150).hold(200);
  assert.equal(p.kicks().length, 2);
});

test('膝蓋沒入鏡：不判斷踢腿，出拳照常', () => {
  const p = new Player(30, false).ready();
  assert.equal(p.last.legs, false);
  p.to({ ...GUARD, legL: FRONT }, 150).hold(100).to(GUARD, 200).hold(400).to(arm('L', STRAIGHT), 120).hold(70).to(GUARD, 150);
  assert.deepEqual(p.kicks(), []); assert.deepEqual(p.punches(), ['L:straight']);
});
