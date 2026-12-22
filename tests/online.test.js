import test from 'node:test';
import assert from 'node:assert/strict';
import { Duel } from '../js/duel.js';
import { RemoteDuel, snapshot, readInput, readPunch, packInput } from '../js/online.js';

// 用 JSON 走一趟，和真的網路一樣；delay 是單程延遲（秒）
function link(delay = 0, opts = {}) {
  const host = new Duel(opts), wire = []; let t = 0;
  const guest = new RemoteDuel(m => wire.push([t + delay, 'host', JSON.stringify(m)]));
  host.start(); host.lag[1] = delay * 2;
  const log = { host: [], guest: [] };
  const step = (s, each) => {
    for (const end = t + s; t < end; t += 1 / 60) {
      each?.(host, guest);
      for (const [, to, raw] of wire.splice(0).filter(w => w[0] <= t || (wire.push(w), false))) {
        const m = JSON.parse(raw);
        if (to === 'guest') guest.receive(m); else if (m.t === 'p') { const p = readPunch(m); if (p) host.punch(1, p); } else host.fighters[1].input = readInput(m);
      }
      host.update(1 / 60); const ev = host.drain(); log.host.push(...ev); wire.push([t + delay, 'guest', JSON.stringify(snapshot(host, ev))]);
      guest.update(1 / 60); log.guest.push(...guest.drain());
    }
  };
  return { host, guest, step, log };
}
const P = (side, type) => ({ side, type, power: 1 });

test('兩邊看到的血量一樣，左右對調', () => {
  const { host, guest, step, log } = link();
  step(0.2); guest.punch(0, P('L', 'hook')); step(0.4); host.punch(0, P('R', 'front')); step(0.5);
  assert.ok(host.fighters[0].hp < 100 && host.fighters[1].hp < 100);
  assert.ok(Math.abs(guest.fighters[0].hp - host.fighters[1].hp) < 0.02); assert.ok(Math.abs(guest.fighters[1].hp - host.fighters[0].hp) < 0.02);
  const hits = l => l.filter(e => e.kind === 'hit').map(e => [e.who, e.type]);
  assert.deepEqual(hits(log.host), [[1, 'hook'], [0, 'front']]); assert.deepEqual(hits(log.guest), [[0, 'hook'], [1, 'front']]);
});

test('自己出拳馬上有反應，而且只出現一次', () => {
  const { guest, step, log } = link(0.1);
  step(0.5); guest.punch(0, P('L', 'straight')); step(1 / 60);
  assert.equal(log.guest.filter(e => e.kind === 'throw' && e.who === 0).length, 1); step(0.8);
  assert.equal(log.guest.filter(e => e.kind === 'throw' && e.who === 0).length, 1); assert.equal(log.guest.filter(e => e.kind === 'hit').length, 1);
});

test('朋友的防守和閃躲在有延遲時也算數', () => {
  for (const [input, kind] of [[{ guard: true, dodge: '' }, 'guarded'], [{ guard: false, dodge: 'left' }, 'dodged']]) {
    const { host, step, log } = link(0.08);
    step(0.6, (h, g) => (g.fighters[0].input = input)); host.punch(0, P('L', 'straight')); step(0.6);
    const e = log.guest.find(e => e.kind === kind); assert.ok(e, kind); assert.equal(e.who, kind === 'dodged' ? 0 : 1);
  }
});

test('看到對手出拳才閃，延遲 0.1 秒時和同一台一樣來得及', () => {
  const { host, step, log } = link(0.1);
  step(0.5); host.punch(0, P('L', 'straight'));
  let seen = 0; step(0.8, (h, g) => { if (g.fighters[1].act) seen++; g.fighters[0].input = { guard: false, dodge: seen > 3 ? 'left' : '' }; });
  assert.ok(log.host.some(e => e.kind === 'dodged' && e.who === 1));
});

test('倒地、爬起來、分出勝負，兩邊結果相反', () => {
  const { host, guest, step, log } = link(0.05);
  step(0.3); host.fighters[1].hp = 1; host.punch(0, P('L', 'hook')); step(0.6);
  assert.equal(guest.phase, 'down'); assert.equal(guest.downed, 0);
  for (let i = 0; i < 10; i++) { guest.punch(0, P('L', 'straight')); step(0.1); }
  step(0.3); assert.equal(guest.phase, 'fight'); assert.ok(guest.fighters[0].hp > 20);
  host.fighters[0].hp = 1; guest.punch(0, P('R', 'upper')); step(12);
  assert.deepEqual(host.result, { winner: 1, by: 'ko' }); assert.deepEqual(guest.result, { winner: 0, by: 'ko' });
  assert.equal(log.guest.find(e => e.kind === 'over').winner, 0); assert.equal(guest.fighters[0].stats.landed, host.fighters[1].stats.landed);
});

test('回合休息會同步到朋友那邊', () => {
  const { host, guest, step } = link(0.05, { roundTime: 1 });
  step(1.3); assert.equal(guest.phase, 'rest'); host.nextRound(); step(0.2); assert.equal(guest.round, 2); assert.equal(guest.phase, 'fight');
});

test('亂七八糟的資料不會弄壞比賽', () => {
  for (const m of [{}, { type: '__proto__' }, { type: 'constructor' }, { type: 5 }, null]) assert.equal(readPunch(m), null);
  assert.equal(readPunch({ type: 'hook', side: 'x', power: 1e9 }).power, 1.3);
  assert.deepEqual(readInput({ d: '<b>', l: 'x', u: NaN, h: [0, ['a', 9]] }), { guard: false, dodge: '', lean: 0, duck: 0, hands: { L: null, R: { x: 0, y: 3 } } });
  const g = new RemoteDuel(() => {});
  for (const s of [{ p: 'x' }, { p: 'fight' }, { p: 'fight', f: [{ h: 1e9, d: 1e9, a: ['L', '__proto__', 1] }], e: [{ kind: 'zap' }, { kind: 'hit', type: 'nope' }, null] }, { p: 'over', z: { winner: 7, by: 'x' }, c: [['a']] }]) { g.receive(s); g.update(1 / 60); }
  assert.ok(g.fighters[0].hp <= 100 && g.fighters[0].downs <= 3 && g.fighters[0].act === null); assert.deepEqual(g.result, { winner: -1, by: 'points' }); assert.deepEqual(g.drain(), []);
  assert.deepEqual(readInput(JSON.parse(JSON.stringify(packInput({ guard: true, dodge: 'left', lean: -1, duck: 0.5, hands: { L: { x: 1, y: 2 }, R: null } })))), { guard: true, dodge: 'left', lean: -1, duck: 0.5, hands: { L: { x: 1, y: 2 }, R: null } });
});
