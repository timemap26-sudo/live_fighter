import test from 'node:test';
import assert from 'node:assert/strict';
import { StreetGame, PEDS, START_TIME, TURN, rivals } from '../js/street.js';
import { ANIMALS } from '../js/animals.js';
import { MOVES } from '../js/fight.js';

const type = id => PEDS.find(p => p.id === id);
// 空街道，正前方放一個人
function scene(id = 'office', d = 1.8, state = 'angry') {
  const g = new StreetGame({ count: 0, rng: () => 0.5 }); g.start();
  const p = { id: 1, type: type(id), x: 0, z: -d, dir: 0, face: 0, hp: type(id).hp, state, t: 0, pace: 0.8, phase: 0, speed: 0, slot: 0.5, wounds: [] };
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

test('一條路走到底：傾斜不會轉彎，踏步走比較快', () => {
  const go = steps => { const [g] = scene(); g.peds = []; run(g, 2, g => { g.input.lean = 1.6; if (steps) g.step(); }); assert.equal(g.x, 0); assert.equal(g.yaw, 0); assert.ok(g.z < -3); return g.walked; };
  assert.ok(go(true) > go(false) * 1.4);
});

test('轉頭又小又慢，免得頭暈', () => {
  const g = new StreetGame(); g.start(); let yaw = g.yaw, rate = 0;
  for (let i = 0; i < 60 * 50 && g.phase === 'fight'; i++) {
    if (i % 30 === 0) g.punch({ side: 'L', type: 'hook' });
    g.update(1 / 60); const d = (g.yaw - yaw) * 60; yaw = g.yaw;
    assert.ok(Math.abs(yaw) < TURN.max + 0.1); assert.ok(Math.abs(d) <= TURN.speed + 0.01); assert.ok(Math.abs(d - rate) < 0.06); rate = d;
  }
});

test('生氣的路人會還手：被打扣時間，閃過或擋下不扣，閃過重拳會暈', () => {
  const fight = (id, input) => { const [g, p] = scene(id, 1.7, 'angry'); g.nextAttack = 0; if (id === 'auntie') g.rng = () => 0; return [g, p, run(g, 1.6, g => Object.assign(g.input, input))]; };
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
  const kicker = () => { const [g, p] = scene('hipster', 1.7, 'angry'); g.nextAttack = 0; return [g, p]; };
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

test('打人時盯住他：身體晃動、旁人靠近都不會換人', () => {
  const [g, p] = scene('tourist'); p.hp = 999;
  const q = { ...scene('auntie', 1.5, 'angry')[1], id: 2, x: 1.6, z: -2 }; g.peds.push(q); g.nextAttack = 0;
  g.punch({ side: 'R', type: 'straight' }); run(g, 0.2);
  for (let i = 0; i < 8; i++) {
    g.input.lean = i % 2 ? 1.6 : -1.6; g.punch({ side: 'L', type: 'hook' }); run(g, 0.6);
    assert.ok(Math.abs(g.rel(p).a) < 0.35, `偏了 ${g.rel(p).a}`); assert.ok(g.rel(p).d < 2.4); assert.equal(g.locked, p);
  }
  assert.ok(p.hp < 999 - 8 * 5);
});

test('一直有人過來：不管打多快，面前很少沒人，而且越來越多', () => {
  const g = new StreetGame(); g.start(); g.clock = 1e9; let empty = 0, longest = 0, most = 0;
  run(g, 90, g => {
    if (Math.floor(g.time * 2.5) !== Math.floor((g.time - 1 / 60) * 2.5)) g.punch({ side: 'L', type: 'hook' });
    g.input.guard = true; empty = g.target() ? 0 : empty + 1 / 60; if (g.time > 4) longest = Math.max(longest, empty); most = Math.max(most, g.gang.length);
  });
  assert.ok(longest < 4, `空了 ${longest} 秒`); assert.ok(g.stats.ko > 25, `只打飛 ${g.stats.ko}`);
  assert.ok(most > rivals(0)); assert.ok(most <= rivals(90));
});

test('從旁邊過來的人，連打時會被帶到畫面中間', () => {
  const [g, p] = scene('big', 1.8); p.x = 1.5; p.hp = 999;
  run(g, 1.5, g => { if (!g.queue.length) g.punch({ side: 'L', type: 'hook' }); });
  assert.ok(Math.abs(g.rel(p).a) < 0.15, `偏 ${g.rel(p).a}`); assert.ok(Math.abs(g.yaw) < 0.2);
});

test('排隊的人在後面等，一次只有面前那位出手', () => {
  const g = new StreetGame(); g.start(); g.clock = 1e9;
  run(g, 20, g => { if (g.act) { assert.equal(g.act.ped, g.front); assert.ok(g.rel(g.act.ped).d < 2.4); } });
  assert.equal(g.peds.filter(p => g.rel(p).d < 2).length, 1);
});

test('時間到就結束，街上一直有人', () => {
  const g = new StreetGame(); g.start();
  const ev = run(g, START_TIME + 1, g => assert.ok(g.phase === 'over' || g.peds.length >= 60));
  assert.equal(g.phase, 'over'); assert.equal(ev.filter(e => e.kind === 'over').length, 1);
});

test('路上有警察、總統、市長、海軍上將、小販，每種都會出現', () => {
  for (const name of ['警察', '總統', '市長', '海軍上將', '小販']) assert.ok(PEDS.some(p => p.name === name), name);
  const g = new StreetGame(); g.start(); const seen = new Set();
  for (let i = 0; i < 1500; i++) { g.peds = []; seen.add(g.spawn(20).type.id); }
  assert.equal(seen.size, PEDS.length);
});

test('大人物同時最多一位，總統身邊有兩個保鑣', () => {
  const g = new StreetGame(); g.start(); g.peds = [];
  const boss = g.spawn(20, false, type('president')); assert.equal(g.peds.filter(p => p.type.id === 'bodyguard').length, 2);
  for (let i = 0; i < 300; i++) g.spawn(20);
  for (const id of ['president', 'mayor', 'admiral']) assert.ok(g.peds.filter(p => p.type.id === id).length <= 1, id);
  assert.ok(g.peds.includes(boss));
});

test('很能打的人會擋：直拳只剩一點傷害，上勾拳和踢腿打得穿', () => {
  const at = t => { const [g, p] = scene('police'); p.state = 'angry'; g.nextAttack = 1e9; p.guardAt = 1e9; p.guardUntil = 1e9; g.punch({ side: 'L', type: t }); return [p.type.hp, run(g, 0.4), p]; };
  const [full, ev, p] = at('straight'); assert.ok(ev.some(e => e.kind === 'oppBlock')); assert.ok(full - p.hp < 2);
  for (const t of ['upper', 'front']) { const [f, e, q] = at(t); assert.ok(e.some(x => x.kind === 'hit')); assert.ok(f - q.hp > 6, t); }
});

test('上勾拳：記下拳種給畫面用，打光時飛得比直拳高', () => {
  const fly = t => { const [g, p] = scene('office'); p.hp = 1; g.punch({ side: 'R', type: t }); run(g, 0.4); assert.equal(p.state, 'fly'); return p.fly; };
  assert.ok(fly('upper').vy > fly('straight').vy + 2);
  const [g, p] = scene('big'); g.punch({ side: 'R', type: 'upper' }); run(g, 0.3); assert.equal(p.hit.type, 'upper'); assert.equal(p.state, 'hurt');
});

test('動物大亂鬥：只有動物上場，每種都會出現，開場先來好對付的', () => {
  const g = new StreetGame({ cast: ANIMALS }); g.start(); const seen = new Set();
  assert.ok(g.gang.length === 4 && g.gang.every(p => !p.type.tough && !p.type.max));
  for (let i = 0; i < 2500; i++) { g.peds = []; seen.add(g.spawn(20).type); }
  assert.equal(seen.size, ANIMALS.length); assert.ok([...seen].every(t => ANIMALS.includes(t)));
  assert.ok(ANIMALS.every(a => a.moves.every(m => MOVES[m]) && a.cry.length && !PEDS.some(p => p.id === a.id)));
});

test('動物大亂鬥：打得飛、會還手，走到面前會叫', () => {
  const g = new StreetGame({ cast: ANIMALS }); g.start(); g.clock = 1e9;
  const ev = run(g, 60, g => { if (!g.queue.length && Math.floor(g.time * 2) !== Math.floor((g.time - 1 / 60) * 2)) g.punch({ side: 'L', type: 'hook' }); });
  for (const k of ['meet', 'ko', 'windup']) assert.ok(ev.some(e => e.kind === k && (!e.ped || ANIMALS.includes(e.ped.type))), k);
});
