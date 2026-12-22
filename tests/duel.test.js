import test from 'node:test';
import assert from 'node:assert/strict';
import { Duel, HITS, DUEL_TIME, DUEL_REST } from '../js/duel.js';
import { PlayerSlots } from '../js/players.js';

const make = o => { const g = new Duel(o); g.start(); g.drain(); return g; };
const run = (g, s, each) => { const ev = []; for (let t = 0; t < s; t += 1 / 60) { each?.(g); g.update(1 / 60); ev.push(...g.drain()); } return ev; };
const hit = (g, who, type = 'straight', power = 1) => { g.punch(who, { side: 'L', type, power }); return run(g, 0.3); };

test('兩邊都能打到對方，規則一樣', () => {
  for (const who of [0, 1]) {
    const g = make(), ev = hit(g, who, 'hook');
    assert.ok(ev.some(e => e.kind === 'hit' && e.who === who));
    assert.ok(Math.abs(100 - g.fighters[1 - who].hp - HITS.hook.dmg) < 1e-9); assert.equal(g.fighters[who].hp, 100);
  }
});

test('踢腿打身體，舉手擋不住', () => {
  const g = make(); g.fighters[1].input.guard = true;
  assert.ok(hit(g, 0, 'front').some(e => e.kind === 'hit')); assert.ok(g.fighters[1].hp < 94);
});

test('同時出手兩個都會中', () => {
  const g = make(); g.punch(0, { side: 'L', type: 'straight' }); g.punch(1, { side: 'R', type: 'straight' });
  assert.equal(run(g, 0.3).filter(e => e.kind === 'hit').length, 2);
});

test('防守大幅減傷，一直縮著會被打破', () => {
  const g = make(); let ev = [];
  g.fighters[1].input.guard = true;
  ev = hit(g, 0); assert.ok(ev.some(e => e.kind === 'guarded')); assert.ok(g.fighters[1].hp > 99);
  for (let i = 0; i < 40 && !ev.some(e => e.kind === 'broken'); i++) { g.fighters[0].stamina = 100; ev = hit(g, 0, 'upper'); }
  assert.ok(ev.some(e => e.kind === 'broken' && e.who === 1)); assert.ok(g.stunned(1));
});

test('閃躲方向要對；閃過後反擊比較痛', () => {
  for (const [type, h] of Object.entries(HITS)) for (const dir of ['left', 'right', 'down']) {
    const g = make(); g.fighters[1].input.dodge = dir;
    assert.equal(hit(g, 0, type).some(e => e.kind === 'dodged' && e.who === 1), h.dodge.includes(dir), type + dir);
  }
  const g = make(); g.fighters[1].input.dodge = 'left'; hit(g, 0); g.fighters[1].input.dodge = '';
  const e = hit(g, 1).find(e => e.kind === 'hit'); assert.ok(e.counter); assert.ok(e.dmg > HITS.straight.dmg * 1.4);
});

test('倒地要自己出拳才站得起來；只有倒地的人算數；三次就輸', () => {
  const g = make(), f = g.fighters[1];
  for (let n = 1; n <= 3; n++) {
    f.hp = 1; const ev = hit(g, 0); assert.ok(ev.some(e => e.kind === 'down' && e.who === 1));
    if (n === 3) break;
    assert.equal(g.phase, 'down'); const need = f.getUp;
    for (let i = 0; i < 30; i++) g.punch(0, { side: 'L', type: 'straight' });
    assert.equal(f.getUp, need);
    for (let i = 0; i < need; i++) g.punch(1, { side: 'L', type: 'straight' });
    run(g, 0.1); assert.equal(g.phase, 'fight'); assert.ok(f.hp > 20);
  }
  assert.deepEqual(g.result, { winner: 0, by: 'tko' });
  const k = make(); k.fighters[0].hp = 1; hit(k, 1); run(k, 11); assert.deepEqual(k.result, { winner: 1, by: 'ko' });
});

test('打滿三回合看分數；都沒打就平手', () => {
  const g = make(); hit(g, 1); const ev = run(g, DUEL_TIME * 3 + DUEL_REST * 2 + 2);
  assert.equal(ev.filter(e => e.kind === 'roundEnd').length, 3); assert.deepEqual(g.result, { winner: 1, by: 'points' });
  const d = make({ rounds: 1 }); run(d, DUEL_TIME + 1); assert.equal(d.result.winner, -1);
});

test('亂揮會沒力，兩個普通玩家打得完一場', () => {
  const g = make(); let n = 0;
  while (g.phase === 'fight' && g.fighters[0].stamina >= 10 && n < 60) { g.fighters[1].hp = 100; hit(g, 0); n++; }
  assert.ok(n < 40);
  const h = make(); let next = [0, 0];
  run(h, 220, h => { for (const i of [0, 1]) if (h.time > next[i]) { h.punch(i, { side: 'L', type: ['straight', 'hook', 'front'][Math.floor(Math.random() * 3)] }); next[i] = h.time + 0.4 + Math.random() * 0.7; h.fighters[i].input.guard = Math.random() < 0.5; } });
  assert.equal(h.phase, 'over');
});

// x 是未鏡像座標：鏡頭裡靠右的人，在鏡像畫面上是左邊
const body = (x, w = 0.12) => { const lm = Array.from({ length: 33 }, () => ({ x, y: 0.5, visibility: 1 })); lm[11] = { x: x + w / 2, y: 0.3 }; lm[12] = { x: x - w / 2, y: 0.3 }; return lm; };
test('分人：鏡像後左邊是 1P，順序顛倒也不會換', () => {
  const s = new PlayerSlots(), a = body(0.75), b = body(0.25);
  assert.deepEqual(s.assign([a, b]), [a, b]); assert.deepEqual(s.assign([b, a]), [a, b]);
});
test('分人：一個人暫時消失，另一個不會被換邊', () => {
  const s = new PlayerSlots(); s.assign([body(0.7), body(0.42)]);
  const b = body(0.46); assert.deepEqual(s.assign([b]), [null, b]);
  const a = body(0.66); assert.deepEqual(s.assign([a]), [a, null]); assert.deepEqual(s.assign([]), [null, null]);
});
test('分人：同一個人被認成兩副骨架時只留一副', () => {
  const s = new PlayerSlots(), a = body(0.75), dup = body(0.74, 0.11);
  assert.deepEqual(s.assign([dup, a]), [a, null]);
});
