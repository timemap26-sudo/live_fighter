import test from 'node:test';
import assert from 'node:assert/strict';
import { Fight, OPPONENTS, MOVES } from '../js/fight.js';
import { VENUES } from '../js/venues.js';
import { Drill, STEPS } from '../js/drill.js';

const make = (move, i = 0) => {
  const f = new Fight({ ...OPPONENTS[i], moves: { [move]: 1 }, combo: 0 }, { rng: () => 0.9 });
  f.start(); return f;
};
const run = (f, s, each) => { const ev = []; for (let t = 0; t < s; t += 1 / 60) { each?.(f); f.update(1 / 60); ev.push(...f.drain()); } return ev; };
const kinds = ev => ev.map(e => e.kind);
const until = (f, kind, each, max = 20) => { for (let t = 0; t < max; t += 1 / 60) { each?.(f); f.update(1 / 60); const e = f.drain().find(e => e.kind === kind); if (e) return e; } assert.fail('等不到 ' + kind); };

test('不防守會受傷；舉手防守傷害小很多', () => {
  const a = make('jab'); const hurt = until(a, 'hurt');
  const b = make('jab'); const blocked = until(b, 'blocked', f => (f.input.guard = true));
  assert.ok(blocked.dmg < hurt.dmg * 0.2);
});

test('每種重拳只有正確方向躲得掉，躲掉後對手露出破綻', () => {
  for (const move of ['cross', 'hook', 'upper']) for (const dir of ['left', 'right', 'down']) {
    const f = make(move), right = MOVES[move].dodge.includes(dir);
    until(f, right ? 'dodged' : 'hurt', f => (f.input.dodge = dir));
    assert.equal(f.stunned, right, `${move}/${dir}`);
  }
});

test('破綻時傷害加倍；對手防守時勾拳比直拳有效', () => {
  const dmg = (type, set) => { const f = make('jab'); f.nextAt = 99; set(f); f.punch({ side: 'L', type }); return run(f, 0.2).find(e => e.dmg).dmg; };
  const plain = dmg('straight', () => {});
  assert.ok(Math.abs(dmg('straight', f => (f.stunUntil = 9)) - plain * 2) < 0.01);
  const g = f => { f.guarding = true; f.guardUntil = 99; };
  assert.ok(dmg('hook', g) > dmg('straight', g) * 2);
});

test('擊倒：數十秒後 KO，沒到次數上限會站起來', () => {
  const f = make('jab'); f.nextAt = 99; f.foe.hp = 1; f.punch({ side: 'L', type: 'hook' });
  assert.ok(kinds(run(f, 8)).includes('oppUp'));
  f.nextAt = 99; f.guarding = false; f.foe.hp = 1; f.punch({ side: 'L', type: 'hook' });
  const ev = run(f, 11);
  assert.ok(ev.some(e => e.kind === 'count' && e.n === 10));
  assert.deepEqual(f.result, { result: 'win', by: 'ko' });
});

test('玩家倒地：快速出拳可以站起來，不動就輸', () => {
  const f = make('jab'); f.player.hp = 1; until(f, 'playerDown');
  for (let i = 0; i < f.getUpTotal; i++) f.punch({ side: 'L', type: 'straight' });
  assert.ok(kinds(run(f, 0.1)).includes('playerUp')); assert.ok(f.player.hp > 0);
  const g = make('jab'); g.player.hp = 1; until(g, 'playerDown'); run(g, 11);
  assert.equal(g.result.result, 'lose');
});

test('三回合打完會有判定，休息可以跳過', () => {
  const f = new Fight({ ...OPPONENTS[0], moves: { jab: 1 } }, { roundTime: 2 }); f.start();
  run(f, 2.2); assert.equal(f.phase, 'rest');
  f.nextRound(); assert.equal(f.round, 2); assert.equal(f.phase, 'fight');
  run(f, 2.2 + 12.2); assert.equal(f.round, 3);
  run(f, 2.4); assert.equal(f.phase, 'over'); assert.equal(f.result.by, 'points');
});

test('難度：會防守閃躲的人能打贏冠軍，站著亂揮不行', () => {
  const play = (react, guard, n = 40) => {
    let w = 0;
    for (let i = 0; i < n; i++) {
      const f = new Fight(OPPONENTS.find(o => o.id === 'iron')); f.start(); let plan = '', next = 0;
      while (f.phase !== 'over' && f.time < 600) {
        for (const e of f.drain()) if (e.kind === 'windup') plan = Math.random() < react ? e.answer : '';
        const a = f.act, threat = a && (a.stage === 'strike' || a.windup - a.t < 0.25);
        f.input.dodge = threat ? { side: 'left', duck: 'down' }[plan] || '' : '';
        f.input.guard = guard && !f.input.dodge && f.time - f.lastPunch > 0.25;
        if (f.time > next && !(guard && threat)) { f.punch({ side: 'L', type: ['straight', 'hook', 'upper'][Math.random() * 3 | 0] }); next = f.time + 0.5; }
        f.update(1 / 60);
      }
      if (f.result?.result === 'win') w++;
    }
    return w / n;
  };
  assert.ok(play(0.6, true) > 0.8); assert.ok(play(0, false) < 0.2);
});

test('教學：每一步都能完成，也都能跳過', () => {
  const d = new Drill();
  const did = [];
  for (let t = 0; t < 120 && d.phase !== 'over'; t += 1 / 60) {
    const s = d.step;
    d.input = { guard: s.id === 'guard', dodge: { side: 'left', duck: 'down' }[s.id] || '' };
    if (Math.round(t * 60) % 30 === 0 && s.test) d.punch({ side: s.id === 'cross' ? 'R' : 'L', type: s.id === 'kick' ? 'front' : s.id === 'upper' ? 'upper' : s.id === 'hook' ? 'hook' : 'straight' });
    d.update(1 / 60); did.push(...d.drain().filter(e => e.kind === 'stepDone'));
  }
  assert.equal(d.phase, 'over'); assert.equal(did.length, STEPS.length);
  const e = new Drill(); STEPS.forEach(() => e.skip()); assert.equal(e.phase, 'over');
});

test('踢腿：舉手防守擋不住、能踢斷重拳蓄力、比出拳耗體力', () => {
  const g = make('jab'); g.nextAt = 99; g.guarding = true; g.guardUntil = 99;
  g.punch({ side: 'L', type: 'front' }); assert.ok(run(g, 0.3).find(e => e.kind === 'oppBlock').dmg > 6);
  const f = new Fight({ ...OPPONENTS[0], moves: { cross: 1 } }, { rng: () => 0.3 }); f.start();
  until(f, 'windup'); f.punch({ side: 'L', type: 'front' });
  assert.ok(kinds(run(f, 0.3)).includes('stopped')); assert.equal(f.act, null);
  assert.equal(f.stats.kicks, 1);
  const a = make('jab'), b = make('jab'); a.punch({ side: 'L', type: 'front' }); b.punch({ side: 'L', type: 'straight' });
  assert.ok(a.player.stamina < b.player.stamina - 10);
});

test('每位對手都有自己的場景、編號不重複、難度由低到高', () => {
  assert.ok(OPPONENTS.length >= 8);
  assert.equal(new Set(OPPONENTS.map(o => o.id)).size, OPPONENTS.length);
  assert.equal(new Set(OPPONENTS.map(o => o.venue)).size, OPPONENTS.length);
  for (const o of OPPONENTS) { assert.ok(VENUES[o.venue], o.venue); for (const m of Object.keys(o.moves)) assert.ok(MOVES[m], m); }
  OPPONENTS.reduce((a, o) => (assert.ok(o.level >= a), o.level), 1);
});

test('對手踢腿：往旁邊閃得掉，蹲下躲不掉', () => {
  const a = make('kick'); until(a, 'dodged', f => (f.input.dodge = 'left')); assert.ok(a.stunned);
  const b = make('kick'); assert.ok(until(b, 'hurt', f => (f.input.dodge = 'down')).dmg > 10);
});
