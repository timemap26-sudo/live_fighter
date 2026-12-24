import test from 'node:test';
import assert from 'node:assert/strict';
import { Taunts, FIGHTERS, speaker, GAP } from '../js/taunts.js';
import { OPPONENTS } from '../js/fight.js';
import { PEDS, StreetGame } from '../js/street.js';
import { ANIMALS } from '../js/animals.js';

const wait = (t, s) => { for (let i = 0; i < s * 60; i++) { const n = t.update(1 / 60); if (n) return n; } return null; };

test('每位對手每種時機都有話說', () => {
  for (const o of OPPONENTS) for (const k of ['start', 'hurt', 'dodged', 'blocked', 'guard', 'hit', 'low', 'down', 'up', 'idle', 'win', 'lose']) assert.ok(FIGHTERS[o.id].lines[k]?.length, `${o.name} ${k}`);
});

test('路人和動物走到面前都有自己的台詞，聲音在合理範圍', () => {
  const seen = new Set();
  for (const [cast, mode] of [[PEDS, 'street'], [ANIMALS, 'zoo']]) for (const p of cast) {
    const s = speaker(p, mode); seen.add(s.lines.meet[0]);
    assert.ok(s.voice[0] >= 0.4 && s.voice[0] <= 2, p.name);
    for (const k of ['hurt', 'dodged', 'blocked', 'guard', 'hit', 'ko']) assert.ok(s.lines[k].length);
  }
  assert.equal(seen.size, PEDS.length + ANIMALS.length);
});

test('不會一直講：兩句之間要隔一段時間，大場面例外', () => {
  const t = new Taunts(() => 0), kun = speaker(OPPONENTS[0], 'fight');
  assert.ok(t.on('hurt', kun)); assert.ok(wait(t, 1));
  assert.equal(t.on('hurt', kun), false);
  assert.ok(t.on('down', kun)); assert.equal(wait(t, 2).kind, 'down');
  wait(t, GAP + 0.1); assert.ok(t.on('hurt', kun));
});

test('同一句不會連著說', () => {
  const t = new Taunts(() => 0), kun = speaker(OPPONENTS[0], 'fight');
  t.on('start', kun); const a = wait(t, 2).text; t.on('start', kun);
  assert.notEqual(wait(t, 2).text, a);
});

test('還沒開口就被打飛，那句就不說了', () => {
  const t = new Taunts(() => 0), ped = {};
  t.on('meet', speaker(PEDS[0], 'street'), ped); t.cancel({}); assert.ok(t.next);
  t.cancel(ped); assert.equal(wait(t, 1), null);
});

test('街頭：沒有特別提示的路人走到面前也會通知', () => {
  const g = new StreetGame({ cast: [PEDS[0]] }); g.start(); let met = false;
  for (let i = 0; i < 600 && !met; i++) { g.update(1 / 60); met = g.drain().some(e => e.kind === 'meet'); }
  assert.ok(met);
});
