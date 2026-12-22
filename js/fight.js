// 比賽規則與對手 AI。不碰畫面與聲音，只吐事件，方便用 Node 模擬對戰來調平衡。

// level 1~5；venue 對應 venues.js 的場景；look 對應 boxer.js 的造型
export const OPPONENTS = [
  {
    id: 'kun', name: '鍋貼阿坤', tag: '夜市擂台主', level: 1, venue: 'night',
    blurb: '出拳前會大大往後拉，看清楚再閃。適合第一場。',
    hp: 260, power: 0.85, tempo: 1.7, windup: 1.15, guard: 0.3, downs: 1, combo: 0.0,
    moves: { jab: 5, cross: 2, hook: 1 },
    look: { skin: 0xf0b98a, shorts: 0xf4c430, trim: 0xd8321f, glove: 0x1c5fa8, bulk: 1.18, hair: 'band' },
  },
  {
    id: 'zhu', name: '菜籃阿珠', tag: '菜市場女王', level: 1, venue: 'market',
    blurb: '愛用大勾拳橫掃，蹲下就躲得掉。',
    hp: 290, power: 0.9, tempo: 1.5, windup: 1.1, guard: 0.32, downs: 1, combo: 0.1,
    moves: { jab: 3, hook: 5 },
    look: { skin: 0xf3c09a, shorts: 0x4a3a86, trim: 0xffc21a, glove: 0x1f8a7a, bulk: 1.08, hair: 'perm', shirt: 0xe0467f },
  },
  {
    id: 'ma', name: '閃電小馬', tag: '河堤快拳手', level: 2, venue: 'river',
    blurb: '會連打。擋住前面的快拳，等重拳再閃。',
    hp: 340, power: 1.15, tempo: 1.0, windup: 0.88, guard: 0.45, downs: 1, combo: 0.45,
    moves: { jab: 5, cross: 2, hook: 2, upper: 1 },
    look: { skin: 0xc98654, shorts: 0x1f8a7a, trim: 0xfff1d0, glove: 0x1f8a7a, bulk: 0.92, hair: 'mohawk' },
  },
  {
    id: 'chen', name: '太極老陳', tag: '廟口老師傅', level: 2, venue: 'temple',
    blurb: '動作慢，防守很緊，但每一拳都很重。踢腿能撬開他。',
    hp: 300, power: 1.4, tempo: 1.5, windup: 1.2, guard: 0.75, downs: 1, combo: 0.0,
    moves: { cross: 4, upper: 3, hook: 1 },
    look: { skin: 0xe8b48c, shorts: 0x2b3a4a, trim: 0xe9d9b4, glove: 0xb5321f, bulk: 0.95, hair: 'sage', shirt: 0xf4ecd8 },
  },
  {
    id: 'lun', name: '泰拳阿倫', tag: '沙灘飛腿', level: 3, venue: 'beach',
    blurb: '會用腳！看到他抬腿就往旁邊閃。',
    hp: 350, power: 1.15, tempo: 1.05, windup: 0.95, guard: 0.45, downs: 1, combo: 0.35,
    moves: { jab: 3, cross: 1, kick: 5 },
    look: { skin: 0xa86a40, shorts: 0xe5341d, trim: 0xffc21a, glove: 0xff8a3c, bulk: 1.0, hair: 'mongkol' },
  },
  {
    id: 'kuai', name: '外送阿快', tag: '屋頂飛毛腿', level: 3, venue: 'roof',
    blurb: '全場最快，會一直連打。先穩穩擋住，抓空檔反擊。',
    hp: 310, power: 1.1, tempo: 0.62, windup: 0.74, guard: 0.4, downs: 1, combo: 0.6,
    moves: { jab: 8, hook: 2, cross: 1 },
    look: { skin: 0xf0c298, shorts: 0x2a2440, trim: 0x5fe0d8, glove: 0x6a3d8f, bulk: 0.9, hair: 'helmet', shirt: 0x19a7a0 },
  },
  {
    id: 'iron', name: '鐵山金剛', tag: '不敗冠軍', level: 4, venue: 'dome',
    blurb: '防守緊、拳頭重。直拳打不穿，用勾拳和上勾拳撬開。',
    hp: 390, power: 1.35, tempo: 0.85, windup: 0.76, guard: 0.6, downs: 2, combo: 0.4,
    moves: { jab: 3, cross: 3, hook: 3, upper: 2 },
    look: { skin: 0x9b5f3c, shorts: 0x2a2440, trim: 0xe0a526, glove: 0x2a2440, bulk: 1.3, hair: 'mask' },
  },
  {
    id: 'bear', name: '拳王黑熊', tag: '雪山之王', level: 5, venue: 'snow',
    blurb: '最後的王。拳腳都來，又快又重，每一下都要看清楚。',
    hp: 430, power: 1.5, tempo: 0.75, windup: 0.72, guard: 0.6, downs: 2, combo: 0.45,
    moves: { jab: 3, cross: 2, hook: 2, upper: 2, kick: 3 },
    look: { skin: 0xc98654, shorts: 0x3f6f9a, trim: 0xfff1d0, glove: 0xe5341d, bulk: 1.36, hair: 'bear', shirt: 0x3a3238, crescent: true },
  },
];

// answer：畫面上提示玩家的對策。heavy 的拳擋不乾淨，要閃
export const MOVES = {
  jab:   { dmg: 7,  windup: 0.8, heavy: false, answer: 'guard', dodge: ['left', 'right', 'down'] },
  cross: { dmg: 16, windup: 1.0, heavy: true,  answer: 'side',  dodge: ['left', 'right'] },
  hook:  { dmg: 17, windup: 1.05, heavy: true, answer: 'duck',  dodge: ['down'] },
  upper: { dmg: 19, windup: 1.1, heavy: true,  answer: 'side',  dodge: ['left', 'right'] },
  kick:  { dmg: 18, windup: 1.05, heavy: true, answer: 'side',  dodge: ['left', 'right'] },
};

const PUNCH = {
  straight: { dmg: 4.2, through: 0.25 },
  hook:     { dmg: 5.2, through: 0.6 },
  upper:    { dmg: 6.4, through: 0.8 },
  // 踢腿打身體，舉手防守擋不住，還能把蓄力踢斷；代價是慢、耗體力
  front:    { dmg: 8, through: 0.9, kick: true, cost: 22, stop: 0.6 },
  round:    { dmg: 9.5, through: 0.7, kick: true, cost: 25, stop: 0.35 },
};
export const isKick = type => !!PUNCH[type]?.kick;

export const ROUNDS = 3, ROUND_TIME = 60, REST_TIME = 12;
const STRIKE = 0.17, RECOVER = 0.5, GRACE = 0.1, TRAVEL = 0.07, KICK_TRAVEL = 0.13;

export class Fight {
  constructor(opp, { rng = Math.random, rounds = ROUNDS, roundTime = ROUND_TIME } = {}) {
    Object.assign(this, { opp, rng, rounds, roundTime });
    this.events = [];
    this.time = 0;
    this.round = 1;
    this.clock = roundTime;
    this.phase = 'idle';           // idle | fight | oppDown | playerDown | rest | over
    this.phaseT = 0;
    this.player = { hp: 100, max: 100, stamina: 100, downs: 0 };
    this.foe = { hp: opp.hp, max: opp.hp, downs: 0 };
    this.input = { guard: false, dodge: '' };
    this.seen = { guard: -9, left: -9, right: -9, down: -9 };
    this.act = null;               // 對手目前的動作
    this.nextAt = 1.6;
    this.guarding = false;
    this.guardUntil = 0;
    this.stunUntil = 0;
    this.queue = [];
    this.lastPunch = -9;
    this.combo = 0;
    this.lastHit = -9;
    this.stats = { thrown: 0, kicks: 0, landed: 0, blocked: 0, dodged: 0, taken: 0, dealt: 0, bestCombo: 0, counters: 0, downs: 0 };
  }

  emit(kind, data = {}) { this.events.push({ kind, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }
  get stunned() { return this.time < this.stunUntil; }

  start() { this.setPhase('fight'); this.emit('bell', { round: this.round }); this.nextAt = this.time + 1.6; }

  setPhase(p) { this.phase = p; this.phaseT = 0; this.act = null; this.queue = []; this.guarding = false; }

  update(dt) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    this.phaseT += dt;
    if (this.input.guard) this.seen.guard = this.time;
    if (this.input.dodge) this.seen[this.input.dodge] = this.time;
    const p = this.player;

    if (this.phase === 'fight') {
      this.clock -= dt;
      if (this.time - this.lastPunch > 0.45) p.stamina = Math.min(100, p.stamina + 30 * dt);
      if (this.combo && this.time - this.lastHit > 1.7) this.combo = 0;
      for (const q of this.queue.filter(q => this.time >= q.at)) this.land(q);
      this.queue = this.queue.filter(q => this.time < q.at);
      if (this.phase === 'fight') this.think(dt);
      if (this.phase === 'fight' && this.clock <= 0) this.endRound();
    } else if (this.phase === 'oppDown') {
      this.count();
      const stays = this.foe.downs > this.opp.downs;
      if (!stays && this.phaseT > 5 + this.foe.downs) {
        this.foe.hp = this.foe.max * (this.foe.downs === 1 ? 0.45 : 0.3);
        this.setPhase('fight');
        this.nextAt = this.time + 1.8;
        this.emit('oppUp');
      } else if (stays && this.phaseT >= 10.4) this.finish('win', 'ko');
    } else if (this.phase === 'playerDown') {
      this.count();
      if (this.getUp <= 0) {
        p.hp = Math.max(28, 52 - p.downs * 10); p.stamina = 100;
        this.setPhase('fight');
        this.nextAt = this.time + 2;
        this.emit('playerUp');
      } else if (this.phaseT >= 10.4) this.finish('lose', 'ko');
    } else if (this.phase === 'rest') {
      if (this.phaseT >= REST_TIME) this.nextRound();
    }
  }

  count() {
    const n = Math.min(10, Math.floor(this.phaseT));
    if (n > 0 && n !== this.counted) { this.counted = n; this.emit('count', { n }); }
  }

  nextRound() {
    if (this.phase !== 'rest') return;
    this.round++;
    this.clock = this.roundTime;
    this.start();
  }

  endRound() {
    this.clock = 0;
    this.combo = 0;
    this.emit('roundEnd', { round: this.round });
    if (this.round >= this.rounds) return this.finish(this.score() >= 0 ? 'win' : 'lose', 'points');
    this.player.hp = Math.min(100, this.player.hp + 25);
    this.player.stamina = 100;
    this.foe.hp = Math.min(this.foe.max, this.foe.hp + this.foe.max * 0.12);
    this.setPhase('rest');
  }

  // 判定：造成的傷害 vs 承受的傷害，擊倒另外加分
  score() {
    return this.stats.dealt / this.foe.max * 100 + this.foe.downs * 15 - this.stats.taken - this.player.downs * 15;
  }

  finish(result, by) { this.setPhase('over'); this.result = { result, by }; this.emit('over', { result, by }); }

  // ---------- 玩家出拳、踢腿 ----------
  punch({ side, type, power = 1 }) {
    if (this.phase === 'playerDown') {
      this.getUp--;
      this.emit('getUp', { left: Math.max(0, this.getUp) });
      return;
    }
    if (this.phase !== 'fight') { this.emit('air', { side, type }); return; }
    const p = this.player;
    const tired = p.stamina < 12;
    const energy = tired ? 0.45 : 1;
    const kick = isKick(type);
    p.stamina = Math.max(0, p.stamina - (PUNCH[type].cost || 8));
    this.stats.thrown++;
    if (kick) this.stats.kicks++;
    this.lastPunch = this.time;
    this.emit('throw', { side, type, tired });
    this.queue.push({ at: this.time + (kick ? KICK_TRAVEL : TRAVEL), side, type, power: power * energy });
  }

  land({ side, type, power }) {
    const spec = PUNCH[type], stun = this.stunned;
    // 對手剛被晃到或正在出重拳時不會防守
    const covered = this.guarding && !stun && !this.act;
    let dmg = spec.dmg * power * (stun ? 2 : 1) * (covered ? spec.through : 1);
    const counter = this.act && this.act.stage === 'windup';
    if (counter) dmg *= 1.25;
    this.combo = this.time - this.lastHit < 1.7 && !covered ? this.combo + 1 : covered ? this.combo : 1;
    this.lastHit = this.time;
    if (!covered) { dmg *= 1 + Math.min(this.combo - 1, 6) * 0.06; this.stats.landed++; }
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
    dmg = Math.min(dmg, this.foe.hp);
    this.foe.hp -= dmg;
    this.stats.dealt += dmg;
    this.emit(covered ? 'oppBlock' : 'hit', { side, type, dmg, stun, combo: this.combo, counter });

    // 快拳蓄力時被打中會中斷；重拳只有踢腿有機會踢斷，不然還是得閃
    const heavy = counter && MOVES[this.act.move].heavy;
    if (counter && !covered && this.rng() < (heavy ? spec.stop || 0 : spec.kick ? 1 : 0.55)) {
      this.stopAttack(0.5);
      if (spec.kick) this.emit('stopped');
    }
    // 連續挨打就把手舉起來
    if (!stun && !this.act && !this.guarding && this.rng() < this.opp.guard * (0.4 + this.combo * 0.12)) this.raiseGuard();
    if (this.foe.hp <= 0) {
      this.foe.downs++; this.stats.downs++;
      this.counted = 0; this.combo = 0; this.stunUntil = 0;
      this.setPhase('oppDown');
      this.emit('oppDown', { final: this.foe.downs > this.opp.downs });
    }
  }

  // ---------- 對手 AI ----------
  raiseGuard() { this.guarding = true; this.guardUntil = this.time + 0.8 + this.rng() * 1.1; }

  stopAttack(wait) { this.act = null; this.nextAt = this.time + wait + this.rng() * 0.5; }

  think() {
    if (this.guarding && this.time > this.guardUntil) this.guarding = false;
    if (this.stunned) return;
    const a = this.act;
    if (!a) {
      if (this.time >= this.nextAt) this.attack();
      else if (!this.guarding && this.rng() < this.opp.guard * 0.012) this.raiseGuard();
      return;
    }
    a.t = this.time - a.at;
    if (a.stage === 'windup' && a.t >= a.windup) { a.stage = 'strike'; a.at = this.time; a.t = 0; this.emit('swing', { move: a.move, side: a.side }); }
    else if (a.stage === 'strike' && !a.done && a.t >= STRIKE + GRACE) { a.done = true; this.resolve(a); }
    else if (a.stage === 'strike' && a.t >= STRIKE + RECOVER) this.stopAttack(this.opp.tempo * (0.7 + this.rng() * 0.6));
  }

  attack(chained) {
    const bag = Object.entries(this.opp.moves).flatMap(([m, n]) => Array(n).fill(m));
    const move = bag[Math.floor(this.rng() * bag.length)];
    const side = this.rng() < 0.5 ? -1 : 1;        // 從畫面的哪一側打過來
    // 後面回合會稍微加快
    const windup = MOVES[move].windup * this.opp.windup * (1 - (this.round - 1) * 0.05) * (chained ? 0.8 : 1);
    this.guarding = false;
    this.act = { move, side, windup: Math.max(windup, 0.5), stage: 'windup', at: this.time, t: 0 };
    this.emit('windup', { move, side, windup: this.act.windup, answer: MOVES[move].answer });
  }

  resolve(a) {
    const m = MOVES[a.move], p = this.player, now = this.time;
    const recent = (k, w) => now - this.seen[k] <= w;
    if (m.dodge.some(d => recent(d, 0.3))) {
      this.stats.dodged++;
      if (m.heavy) {
        this.stats.counters++;
        this.act = null;
        this.stunUntil = now + 2;
        this.nextAt = this.stunUntil + 0.5;
      }
      return this.emit('dodged', { move: a.move, heavy: m.heavy, side: a.side });
    }
    const blocked = recent('guard', 0.22);
    let dmg = m.dmg * this.opp.power * (blocked ? (m.heavy ? 0.5 : 0.12) : 1);
    dmg = Math.min(dmg, p.hp);
    p.hp -= dmg;
    this.stats.taken += dmg;
    if (blocked) this.stats.blocked++; else this.combo = 0;
    this.emit(blocked ? 'blocked' : 'hurt', { move: a.move, side: a.side, dmg, heavy: m.heavy });
    if (p.hp <= 0) {
      p.downs++;
      this.combo = 0;
      if (p.downs >= 3) return this.finish('lose', 'tko');
      this.counted = 0;
      this.setPhase('playerDown');
      this.getUp = this.getUpTotal = 6 + p.downs * 4;
      this.emit('playerDown');
    } else if (!m.heavy && this.rng() < this.opp.combo) this.attack(true);
  }
}
