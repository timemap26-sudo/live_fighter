import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetGame, PEDS, START_TIME, LOCK, GRID, BLOCK, PLAZAS, open } from '../js/street.js';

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
  assert.equal(ko.pts, 200); assert.equal(p.state, 'fly'); assert.ok(g.clock > before + 2);
  const [, q] = scene(); q.id = 2; q.hp = 1; q.x = g.x; q.z = g.z - 1.8; g.yaw = 0; g.peds.push(q);
  g.punch({ side: 'L', type: 'hook' });
  assert.equal(run(g, 0.3).find(e => e.kind === 'ko').pts, 400);
  run(g, 3); assert.ok(!g.peds.includes(p));
});

test('傾斜轉彎的方向正確，踏步走比較快', () => {
  for (const [lean, sign] of [[1, -1], [-1, 1]]) { const [g] = scene(); g.peds = []; g.input.lean = lean; run(g, 0.5); assert.equal(Math.sign(g.yaw), sign); }
  const go = steps => { const [g] = scene(); g.peds = []; run(g, 2, g => steps && g.step()); return g.walked; };
  assert.ok(go(true) > go(false) * 1.4);
});

test('轉彎平穩：不超速、不瞬間起轉，免得頭暈', () => {
  const g = new StreetGame(); g.start(); let yaw = g.yaw, rate = 0, lean = 0;
  for (let i = 0; i < 60 * 40; i++) {
    if (i % 60 === 0) lean = [-1.7, 0, 1.7][Math.floor(Math.random() * 3)];
    if (i % 40 === 0) g.punch({ side: 'L', type: 'hook' });
    g.input.lean = lean; g.update(1 / 60);
    const d = Math.atan2(Math.sin(g.yaw - yaw), Math.cos(g.yaw - yaw)) * 60; yaw = g.yaw;
    assert.ok(Math.abs(d) < 0.87, `轉速 ${d}`); assert.ok(Math.abs(d - rate) < 0.12, `急轉 ${d - rate}`); rate = d;
  }
});

test('傾斜時可以繞過擋路的人', () => {
  const [g] = scene('office', 1.4); g.input.lean = 1.2; run(g, 4); assert.ok(g.walked > 2);
});

test('怎麼亂走都不會穿進店面', () => {
  const g = new StreetGame(); g.start(); let lean = 0;
  for (let i = 0; i < 60 * 50; i++) {
    if (i % 50 === 0) lean = [-1.5, 0, 1.5][Math.floor(Math.random() * 3)];
    g.input.lean = lean; g.step(); g.update(1 / 60);
    assert.ok(open(g.x, g.z));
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

test('路人耐打：上班族要五拳或三腳，中間不會跑掉', () => {
  for (const [type, need] of [['straight', 5], ['front', 3]]) {
    const [g, p] = scene(); g.rng = () => 0.9; let n = 0;
    while (p.state !== 'fly' && n < 20) { g.punch({ side: 'L', type }); n++; run(g, 0.7); }
    assert.equal(n, need, type);
  }
});

test('路人會踢人：閃開沒事，抬腳時可以踢回去打斷', () => {
  const kicker = () => { const [g, p] = scene('hipster', 1.7, 'angry'); p.mad = true; g.nextAttack = 0; return [g, p]; };
  const [a] = kicker(); assert.ok(run(a, 1.6).some(e => e.kind === 'hurt' && e.move === 'kick'));
  const [b] = kicker(); assert.ok(run(b, 1.6, g => { g.input.dodge = 'right'; }).some(e => e.kind === 'dodged'));
  const [c] = kicker(); run(c, 0.4); assert.equal(c.act.move, 'kick'); c.punch({ side: 'L', type: 'front' }); run(c, 0.25); assert.equal(c.act, null);
});

test('每挨一下就多一處傷，不會重複，打光才飛', () => {
  const [g, p] = scene('big'); g.rng = () => 0.9; let last = 0;
  for (const type of ['straight', 'hook', 'upper', 'front', 'straight', 'hook']) {
    g.punch({ side: 'L', type }); run(g, 0.6);
    assert.ok(p.wounds.length > last, type); last = p.wounds.length; assert.notEqual(p.state, 'fly');
  }
  assert.equal(new Set(p.wounds).size, p.wounds.length);
  assert.ok(p.wounds.includes('eyeL') && p.wounds.includes('cheekL') && p.wounds.includes('foot'));
});

test('打人時鎖定他：身體晃動不轉走，旁人不搶鏡頭，他也不會跑；停手才放開', () => {
  const [g, p] = scene('tourist'); p.hp = 999;
  const q = { ...scene('auntie', 1.5, 'angry')[1], id: 2, x: 1.6, z: -0.3, mad: true }; g.peds.push(q); g.nextAttack = 0;
  g.punch({ side: 'R', type: 'straight' }); run(g, 0.2);
  for (let i = 0; i < 8; i++) {
    g.input.lean = i % 2 ? 1.6 : -1.6; g.punch({ side: 'L', type: 'hook' }); run(g, 0.6);
    assert.ok(Math.abs(g.rel(p).a) < 0.35, `偏了 ${g.rel(p).a}`); assert.ok(g.rel(p).d < 2.4); assert.equal(g.locked, p);
  }
  assert.ok(p.hp < 999 - 8 * 5);
  g.peds = [p]; g.act = null; const yaw = g.yaw; g.input.lean = 1.6; run(g, LOCK + 1.5);
  assert.equal(g.locked, null); assert.ok(Math.abs(g.yaw - yaw) > 0.3);
});

test('廣場走得進去，中間的東西走不過去', () => {
  for (const [key, { solids }] of Object.entries(PLAZAS)) {
    const [i, j] = key.split(',').map(Number), cx = (i + 0.5) * BLOCK, cz = (j + 0.5) * BLOCK;
    assert.ok(open(cx + 5.8, cz)); assert.ok(open(cx + 5.8 - GRID * BLOCK, cz + GRID * BLOCK));
    for (const [x, z] of solids) assert.ok(!open(cx + x, cz + z));
  }
  assert.ok(!open(BLOCK / 2, BLOCK / 2));
});

test('膽小的旁人看到會逃', () => {
  const [g] = scene(); g.rng = () => 0.3;
  const q = { ...scene('tourist')[1], id: 2, x: 2, z: -5 }; g.peds.push(q);
  g.punch({ side: 'L', type: 'straight' }); run(g, 0.2);
  assert.equal(q.state, 'flee');
});

test('時間到就結束，街上一直有人', () => {
  const g = new StreetGame(); g.start();
  const ev = run(g, START_TIME + 1, g => assert.ok(g.phase === 'over' || g.peds.length >= 60));
  assert.equal(g.phase, 'over'); assert.equal(ev.filter(e => e.kind === 'over').length, 1);
});
