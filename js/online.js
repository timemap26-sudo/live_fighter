// 連線對打的規則同步。房主那台負責算輸贏，朋友那台送出動作、收回結果。純邏輯，不碰網路和畫面。
// 兩邊看到的 fighters[0] 都是自己，[1] 是對方；房主送出前會先把左右對調。
import { Duel, HITS } from './duel.js';

export const VERSION = 1;
const PHASES = ['idle', 'fight', 'down', 'rest', 'over'], DODGE = ['', 'left', 'right', 'down'];
const EVENTS = ['bell', 'throw', 'hit', 'guarded', 'dodged', 'broken', 'down', 'count', 'getUp', 'up', 'roundEnd', 'over'];
const STATS = ['thrown', 'kicks', 'landed', 'blocked', 'dodged', 'bestCombo'];
const num = (v, lo, hi, d = 0) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const r2 = v => Math.round((v || 0) * 100) / 100;
const side = s => (s === 'R' ? 'R' : 'L'), who = w => (w === 1 ? 1 : 0);
const flip = w => (w === 0 || w === 1 ? 1 - w : w);

// ---------- 對方傳來的東西一律檢查過才用 ----------
export const packInput = o => ({ g: o.guard ? 1 : 0, d: o.dodge || '', l: r2(o.lean), u: r2(o.duck), h: o.hands ? ['L', 'R'].map(k => (o.hands[k] ? [r2(o.hands[k].x), r2(o.hands[k].y)] : 0)) : 0 });
export function readInput(m) {
  const hand = h => (Array.isArray(h) ? { x: num(h[0], -3, 3), y: num(h[1], -3, 3) } : null);
  return { guard: !!m?.g, dodge: DODGE.includes(m?.d) ? m.d : '', lean: num(m?.l, -2, 2), duck: num(m?.u, 0, 2), hands: Array.isArray(m?.h) ? { L: hand(m.h[0]), R: hand(m.h[1]) } : null };
}
export const readPunch = m => (Object.hasOwn(HITS, m?.type) ? { side: side(m.side), type: m.type, power: num(m.power, 0.3, 1.3, 1) } : null);

// ---------- 房主 → 朋友 ----------
export function snapshot(duel, events = []) {
  const one = i => {
    const f = duel.fighters[i];
    return { h: r2(f.hp), s: r2(f.stamina), d: f.downs, a: f.act ? [f.act.side, f.act.type, r2(f.act.t)] : 0, g: duel.guarding(i) ? 1 : 0, x: duel.stunned(i) ? 1 : 0, u: f.getUp };
  };
  const s = { t: 's', p: duel.phase, k: r2(duel.clock), q: r2(duel.phaseT), r: duel.round, w: flip(duel.downed), f: [one(1), one(0)], i: packInput(duel.fighters[0].input) };
  const ev = events.filter(e => EVENTS.includes(e.kind) && !(e.kind === 'throw' && e.who === 1));
  if (ev.length) s.e = ev.map(e => ({ ...e, ...('who' in e && { who: flip(e.who) }), ...('winner' in e && { winner: flip(e.winner) }) }));
  if (duel.result) { s.z = { winner: flip(duel.result.winner), by: duel.result.by }; s.c = [1, 0].map(i => STATS.map(k => duel.fighters[i].stats[k])); }
  return s;
}

// 朋友那台的比賽：自己不算輸贏，只把房主的結果播出來
export class RemoteDuel extends Duel {
  constructor(send) { super(); this.send = send; this.inbox = []; this.flags = [{}, {}]; this.sentAt = -1; this.sent = ''; }
  start() {}
  nextRound() {}
  guarding(i) { return this.phase === 'fight' && !!this.flags[i].g; }
  stunned(i) { return !!this.flags[i].x; }

  // 出手馬上有反應，不等網路；打不打得中由房主決定
  punch(i, { side, type, power = 1 }) {
    if (i !== 0 || this.phase === 'over' || this.phase === 'rest') return;
    this.send({ t: 'p', side, type, power: r2(power) });
    if (this.phase === 'fight' && !this.stunned(0)) this.emit('throw', { who: 0, side, type, tired: this.fighters[0].stamina < 10 });
  }

  receive(s) { this.inbox.push(s); }

  apply(s) {
    if (!PHASES.includes(s.p)) return;
    this.phase = s.p; this.clock = num(s.k, 0, 999); this.phaseT = num(s.q, 0, 999); this.round = num(s.r, 1, 9, 1); this.downed = s.w === 0 || s.w === 1 ? s.w : -1;
    this.fighters.forEach((f, i) => {
      const m = s.f?.[i] || {}, a = Array.isArray(m.a) && Object.hasOwn(HITS, m.a[1]) ? m.a : null;
      f.hp = num(m.h, 0, 100); f.stamina = num(m.s, 0, 100); f.downs = Math.round(num(m.d, 0, 3)); f.getUp = num(m.u, 0, 99); this.flags[i] = m;
      f.act = a ? { side: side(a[0]), type: a[1], t: num(a[2], 0, 2) } : null;
      if (s.c?.[i]) STATS.forEach((k, j) => (f.stats[k] = Math.round(num(s.c[i][j], 0, 9999))));
    });
    this.fighters[1].input = readInput(s.i);
    if (s.z) this.result = { winner: [0, 1].includes(s.z.winner) ? s.z.winner : -1, by: ['ko', 'tko', 'points'].includes(s.z.by) ? s.z.by : 'points' };
    for (const e of Array.isArray(s.e) ? s.e.slice(0, 40) : []) {
      if (!EVENTS.includes(e?.kind) || (e.kind === 'throw' && e.who === 0)) continue;
      if (e.type !== undefined && !Object.hasOwn(HITS, e.type)) continue;
      this.emit(e.kind, {
        who: who(e.who), side: side(e.side), type: e.type, dmg: num(e.dmg, 0, 100), counter: !!e.counter, open: !!e.open, tired: !!e.tired, final: !!e.final,
        combo: Math.round(num(e.combo, 0, 999)), n: Math.round(num(e.n, 0, 10)), left: Math.round(num(e.left, 0, 99)), round: Math.round(num(e.round, 1, 9, 1)), ...(e.kind === 'over' && this.result),
      });
    }
  }

  update(dt) {
    dt = Math.min(dt, 0.1); this.time += dt; this.phaseT += dt;
    if (this.phase === 'fight') this.clock = Math.max(0, this.clock - dt);
    for (const f of this.fighters) if (f.act) f.act.t += dt;
    for (const s of this.inbox.splice(0)) this.apply(s);
    // 防守和閃躲一變就送，其餘每 50 毫秒送一次
    const i = packInput(this.fighters[0].input), key = i.g + i.d;
    if (key !== this.sent || this.time - this.sentAt >= 0.05) { this.sent = key; this.sentAt = this.time; this.send({ t: 'i', ...i }); }
  }
}
