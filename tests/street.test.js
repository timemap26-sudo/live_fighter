import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetGame, PEDS, ROAD, START_TIME, wrap } from '../js/street.js';

const type = id => PEDS.find(p => p.id === id);
// 空街道，正前方放一個人
function scene(id = 'office', d = 1.8, state = 'walk') {
  const g = new StreetGame({ count: 0, rng: () => 0.5 }); g.start(); g.lonely = 1e9;
  const p = { id: 1, type: type(id), x: 0, z: -d, dir: 0, face: 0, hp: type(id).hp, state, t: 0, pace: 0.8, phase: 0, speed: 0 };
  g.peds = [p]; return [g, p];
}
const run = (g, s, each) => { const ev = []; for (let t = 0; t < s; t += 1 / 60) { each?.(g); g.update(1 / 60); ev.push(...g.drain()); } return ev; };

test('打得到前方的人，打不到後面和太遠的人', () => {
  const [g] = scene(); g.punch({ side: 'L', type: 'straight' });
  assert.ok(run(g, 0.2).some(e => e.kind === 'hit'));
  for (const d of [-1.8, 6]) { const [h] = scene('office', d); h.punch({ side: 'L', type: 'straight' }); assert.ok(!run(h, 0.2).some(e => e.kind === 'hit')); }
});

test('打飛：加分、加時、會離場；連續打飛倍率上升', () => {
  const [g, p] = scene(); p.hp = 1; const before = g.clock;
  g.punch({ side: 'R', type: 'front' });
  const ko = run(g, 0.3).find(e => e.kind === 'ko');
  assert.equal(ko.pts, 100); assert.equal(p.state, 'fly'); assert.ok(g.clock > before + 2);
  const [, q] = scene(); q.id = 2; q.hp = 1; q.x = g.x; q.z = g.z - 1.8; g.yaw = 0; g.peds.push(q);
  g.punch({ side: 'L', type: 'hook' });
  assert.equal(run(g, 0.3).find(e => e.kind === 'ko').pts, 200);
  run(g, 3); assert.ok(!g.peds.includes(p));
});

test('傾斜轉彎的方向正確，踏步走比較快', () => {
  for (const [lean, sign] of [[1, -1], [-1, 1]]) { const [g] = scene(); g.peds = []; g.input.lean = lean; run(g, 0.5); assert.equal(Math.sign(g.yaw), sign); }
  const go = steps => { const [g] = scene(); g.peds = []; run(g, 2, g => steps && g.step()); return g.walked; };
  assert.ok(go(true) > go(false) * 1.4);
});

test('怎麼亂走都不會穿進店面', () => {
  const g = new StreetGame(); g.start(); let lean = 0;
  for (let i = 0; i < 60 * 50; i++) {
    if (i % 50 === 0) lean = [-1.5, 0, 1.5][Math.floor(Math.random() * 3)];
    g.input.lean = lean; g.step(); g.update(1 / 60);
    assert.ok(Math.abs(wrap(g.x)) <= ROAD || Math.abs(wrap(g.z)) <= ROAD);
  }
  assert.ok(g.walked > 20);
});

test('生氣的路人會還手：被打扣時間，閃過或擋下不扣，閃過重拳會暈', () => {
  const fight = (id, input) => { const [g, p] = scene(id, 1.7, 'angry'); p.mad = true; g.nextAttack = 0; if (id === 'auntie') g.rng = () => 0; return [g, p, run(g, 1.6, g => Object.assign(g.input, input))]; };
  assert.ok(fight('auntie', {})[2].some(e => e.kind === 'hurt' && e.lost === 4));
  assert.ok(fight('auntie', { guard: true })[2].some(e => e.kind === 'blocked'));
  const [g, p, ev] = fight('uncle', { dodge: 'left' });
  assert.ok(ev.some(e => e.kind === 'dodged')); assert.ok(p.dazed > g.time);
});

test('膽小的旁人看到會逃', () => {
  const [g] = scene(); g.rng = () => 0.3;
  const q = { ...scene('tourist')[1], id: 2, x: 2, z: -5 }; g.peds.push(q);
  g.punch({ side: 'L', type: 'straight' }); run(g, 0.2);
  assert.equal(q.state, 'flee');
});

test('時間到就結束，街上一直有人', () => {
  const g = new StreetGame(); g.start();
  const ev = run(g, START_TIME + 1, g => assert.ok(g.phase === 'over' || g.peds.length >= 20));
  assert.equal(g.phase, 'over'); assert.equal(ev.filter(e => e.kind === 'over').length, 1);
});
