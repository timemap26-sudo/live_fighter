// 雙人對打的規則。fighters[0] 是畫面左邊的 1P，[1] 是右邊的 2P。純邏輯，不碰畫面。
import { isKick } from './fight.js';

export const DUEL_ROUNDS = 3, DUEL_TIME = 45, DUEL_REST = 10;
// guard：被擋住時還剩多少傷害（踢腿打身體，舉手擋不住）；dodge：往哪邊躲得掉
export const HITS = {
  straight: { dmg: 3.2, guard: 0.2, cost: 7, dodge: ['left', 'right', 'down'] },
  hook: { dmg: 4.2, guard: 0.4, cost: 9, dodge: ['down'] },
  upper: { dmg: 5.2, guard: 0.55, cost: 11, dodge: ['left', 'right'] },
  front: { dmg: 6.4, cost: 20, dodge: ['left', 'right'] },
  round: { dmg: 7.2, cost: 22, dodge: ['down'] },
};
const TRAVEL = 0.13, KICK_TRAVEL = 0.19;       // 出手到打中的時間，太快就沒人閃得掉
const COUNTER = 1.3, BREAK = 1.8;

const fighter = () => ({
  hp: 100, max: 100, stamina: 100, downs: 0, act: null, input: { guard: false, dodge: '', lean: 0, duck: 0, hands: null },
  seen: { guard: -9, left: -9, right: -9, down: -9 }, combo: 0, lastHit: -9, lastThrow: -9, counterUntil: -9, stunUntil: -9, getUp: 0,
  stats: { thrown: 0, kicks: 0, landed: 0, blocked: 0, dodged: 0, dealt: 0, bestCombo: 0 },
});

export class Duel {
  constructor({ rounds = DUEL_ROUNDS, roundTime = DUEL_TIME } = {}) {
    Object.assign(this, { rounds, roundTime });
    this.fighters = [fighter(), fighter()];
    this.events = []; this.queue = []; this.time = 0; this.phaseT = 0; this.phase = 'idle';      // idle | fight | down | rest | over
    this.round = 1; this.clock = roundTime; this.downed = -1;
    this.lag = [0, 0];                                 // 連線對打：對方晚多少秒才看得到出手，就多給他多少時間閃
  }

  emit(kind, d = {}) { this.events.push({ kind, ...d }); }
  drain() { const e = this.events; this.events = []; return e; }
  setPhase(p) { this.phase = p; this.phaseT = 0; this.queue = []; for (const f of this.fighters) { f.act = null; f.combo = 0; f.stunUntil = -9; } }
  start() { this.setPhase('fight'); this.emit('bell', { round: this.round }); }
  stunned(i) { return this.time < this.fighters[i].stunUntil; }
  guarding(i) { return this.phase === 'fight' && !this.stunned(i) && this.time - this.fighters[i].seen.guard <= 0.2; }

  update(dt) {
    dt = Math.min(dt, 0.1);
    this.time += dt; this.phaseT += dt;
    for (const f of this.fighters) {
      if (f.input.guard) f.seen.guard = this.time;
      if (f.input.dodge) f.seen[f.input.dodge] = this.time;
      if (f.act && (f.act.t += dt) > (isKick(f.act.type) ? 0.5 : 0.36)) f.act = null;
    }
    if (this.phase === 'fight') {
      this.clock -= dt;
      for (const f of this.fighters) {
        if (this.time - f.lastThrow > 0.5) f.stamina = Math.min(100, f.stamina + 28 * dt);
        if (f.combo && this.time - f.lastHit > 1.6) f.combo = 0;
      }
      const due = this.queue.filter(q => this.time >= q.at);
      this.queue = this.queue.filter(q => this.time < q.at);
      for (const q of due) if (this.phase === 'fight') this.land(q);
      if (this.phase === 'fight' && this.clock <= 0) this.endRound();
    } else if (this.phase === 'down') {
      const n = Math.min(10, Math.floor(this.phaseT)), f = this.fighters[this.downed];
      if (n > 0 && n !== this.counted) { this.counted = n; this.emit('count', { n, who: this.downed }); }
      if (f.getUp <= 0) {
        const who = this.downed;
        f.hp = 60 - f.downs * 12; f.stamina = 100; this.downed = -1;
        this.setPhase('fight'); this.emit('up', { who });
      } else if (this.phaseT >= 10.4) this.finish(1 - this.downed, 'ko');
    } else if (this.phase === 'rest' && this.phaseT >= DUEL_REST) this.nextRound();
  }

  nextRound() {
    if (this.phase !== 'rest') return;
    this.round++; this.clock = this.roundTime; this.start();
  }

  endRound() {
    this.clock = 0; this.emit('roundEnd', { round: this.round });
    if (this.round >= this.rounds) {
      const d = this.points(0) - this.points(1);
      return this.finish(Math.abs(d) < 1 ? -1 : d > 0 ? 0 : 1, 'points');
    }
    for (const f of this.fighters) { f.hp = Math.min(100, f.hp + 25); f.stamina = 100; }
    this.setPhase('rest');
  }

  points(i) { return this.fighters[i].stats.dealt + this.fighters[1 - i].downs * 15; }
  finish(winner, by) { this.setPhase('over'); this.result = { winner, by }; this.emit('over', { winner, by }); }

  punch(who, { side, type, power = 1 }) {
    const f = this.fighters[who];
    if (this.phase === 'down') {
      if (who === this.downed) { f.getUp--; this.emit('getUp', { who, left: Math.max(0, f.getUp) }); }
      return;
    }
    if (this.phase === 'over' || this.phase === 'rest' || this.stunned(who)) return;
    f.act = { side, type, t: 0 };
    if (this.phase !== 'fight') return this.emit('air', { who, side, type });      // 倒數時可以先揮著玩
    const tired = f.stamina < 10, kick = isKick(type);
    f.stamina = Math.max(0, f.stamina - HITS[type].cost); f.lastThrow = this.time;
    f.stats.thrown++; if (kick) f.stats.kicks++;
    this.emit('throw', { who, side, type, tired });
    this.queue.push({ at: this.time + (kick ? KICK_TRAVEL : TRAVEL) + this.lag[1 - who], who, side, type, power: power * (tired ? 0.45 : 1) });
  }

  land({ who, side, type, power }) {
    const a = this.fighters[who], d = this.fighters[1 - who], h = HITS[type], now = this.time, open = this.stunned(1 - who);
    if (!open && h.dodge.some(k => now - d.seen[k] <= 0.22)) {
      d.stats.dodged++; d.counterUntil = now + COUNTER; a.combo = 0;
      return this.emit('dodged', { who: 1 - who, type });
    }
    const guard = !isKick(type) && this.guarding(1 - who), counter = now < a.counterUntil;
    let dmg = h.dmg * power * (open ? 1.5 : 1) * (counter ? 1.5 : 1) * (guard ? h.guard : 1);
    a.counterUntil = -9;
    if (guard) {
      // 一直縮著不還手，防守會被打破
      d.stats.blocked++; d.stamina -= h.dmg * 4; a.combo = 0;
      if (d.stamina <= 0) { d.stamina = 40; d.stunUntil = now + BREAK; this.emit('broken', { who: 1 - who }); }
    } else {
      a.combo++; a.lastHit = now; a.stats.landed++; a.stats.bestCombo = Math.max(a.stats.bestCombo, a.combo);
      dmg *= 1 + Math.min(a.combo - 1, 5) * 0.06; d.combo = 0;
    }
    dmg = Math.min(dmg, d.hp); d.hp -= dmg; a.stats.dealt += dmg;
    this.emit(guard ? 'guarded' : 'hit', { who, side, type, dmg, counter, open, combo: a.combo });
    if (d.hp > 0) return;
    d.downs++;
    const final = d.downs >= 3;
    this.setPhase('down'); this.downed = 1 - who; this.counted = 0; d.getUp = 6 + d.downs * 4;
    this.emit('down', { who: 1 - who, final });
    if (final) this.finish(who, 'tko');
  }
}
