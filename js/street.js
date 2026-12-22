// 街頭亂鬥：一條路走到底，路人一個接一個過來找你打。純邏輯，不碰畫面。
// 座標：玩家永遠在 x = 0，往 -z 前進；yaw 只用來稍微轉頭看對手。路人的 face 為面向 +z 起算的角度。
import { MOVES, isKick } from './fight.js';

export const BLOCK = 36;            // 一個街區的週期（含馬路）
export const ROAD = 6;              // 馬路中心到騎樓邊的距離
export const GRID = 4;              // GRID×GRID 個不同街區，走到底會接回來
export const START_TIME = 60;
// 沿路會經過的廣場（其他街區都是店面）。solids：[x, z, 半寬]，中間的主角和四個角落的東西
const CORNERS = d => [[-d, -d], [d, -d], [-d, d], [d, d]];
export const PLAZAS = {
  '3,3': { kind: 'market', solids: [[0, 0, 1.8], ...CORNERS(7.5).map(c => [...c, 1.7])] },
  '0,2': { kind: 'temple', solids: [[0, 0, 4.6], ...CORNERS(9.5).map(c => [...c, 0.5])] },
  '3,1': { kind: 'park', solids: [[0, 0, 2.4], ...CORNERS(8).map(c => [...c, 0.6])] },
  '0,0': { kind: 'park', solids: [[0, 0, 2.4], ...CORNERS(8).map(c => [...c, 0.6])] },
};
export const LOCK = 2.2;            // 打到人後盯住他多久
// 同時有幾個人圍上來：一開始四個，越打越多
export const rivals = time => Math.min(8, 4 + Math.floor(time / 20));
const REACH = 2.45, KICK_REACH = 2.8, STOP = 1.65, STRIKE = 0.17, GRACE = 0.1;

const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// n：出現的比重；tough：很能打，會擋拳、會連續出手；max：路上同時最多幾個；say：走到面前時的提示
export const PEDS = [
  { id: 'office', name: '上班族', hp: 20, pts: 200, n: 4, moves: ['jab', 'kick'] },
  { id: 'tourist', name: '觀光客', hp: 20, pts: 200, n: 4, moves: ['jab'] },
  { id: 'hipster', name: '文青', hp: 25, pts: 250, n: 3, moves: ['kick'] },
  { id: 'runner', name: '慢跑姐', hp: 22, pts: 250, n: 3, moves: ['kick', 'jab'] },
  { id: 'courier', name: '外送員', hp: 24, pts: 250, n: 3, moves: ['jab', 'cross'] },
  { id: 'manager', name: '女主管', hp: 26, pts: 300, n: 3, moves: ['jab', 'hook'] },
  { id: 'vendor', name: '小販', hp: 28, pts: 350, n: 4, moves: ['jab', 'hook'], say: '小販來了' },
  { id: 'auntie', name: '菜市場阿姨', hp: 29, pts: 400, n: 3, moves: ['jab', 'hook', 'kick'] },
  { id: 'uncle', name: '吊嘎阿伯', hp: 33, pts: 400, n: 3, moves: ['jab', 'cross', 'kick'] },
  { id: 'chef', name: '總舖師', hp: 36, pts: 450, n: 3, moves: ['cross', 'hook'] },
  { id: 'worker', name: '工地大哥', hp: 38, pts: 500, n: 3, moves: ['cross', 'hook', 'jab'] },
  { id: 'mayor', name: '市長', hp: 32, pts: 1500, n: 2, max: 1, moves: ['jab', 'hook'], say: '市長來了' },
  { id: 'president', name: '總統', hp: 30, pts: 3000, n: 1.6, max: 1, moves: ['jab', 'cross'], escort: 'bodyguard', say: '總統來了，小心保鑣' },
  { id: 'big', name: '大隻佬', hp: 60, pts: 800, n: 1.5, moves: ['cross', 'hook', 'kick'] },
  { id: 'police', name: '警察', hp: 46, pts: 900, n: 2.6, max: 3, tough: true, moves: ['cross', 'hook', 'kick'], say: '警察來了，很能打' },
  { id: 'bodyguard', name: '保鑣', hp: 48, pts: 900, n: 0.6, max: 4, tough: true, moves: ['cross', 'hook', 'upper'], say: '保鑣來了，很能打' },
  { id: 'master', name: '武館師傅', hp: 44, pts: 1000, n: 1.5, max: 2, tough: true, moves: ['kick', 'kick', 'cross'], say: '武館師傅來了，小心腳' },
  { id: 'champ', name: '退休拳王', hp: 52, pts: 1200, n: 1.2, max: 1, tough: true, moves: ['cross', 'hook', 'upper'], say: '退休拳王來了，很能打' },
  { id: 'admiral', name: '海軍上將', hp: 58, pts: 2000, n: 1.6, max: 1, tough: true, moves: ['cross', 'hook', 'upper', 'kick'], say: '海軍上將來了，很能打' },
  { id: 'wrestler', name: '摔角手', hp: 70, pts: 1500, n: 1, max: 1, tough: true, moves: ['cross', 'hook', 'kick'], say: '摔角手來了，超能打' },
];
// 轉頭的速度與幅度上限（弧度）。第一人稱轉太快會頭暈，寧可慢而平穩
export const TURN = { max: 0.4, speed: 0.5, smooth: 3.5 };
const CHAIN = 11;                   // 幾秒內再打飛一個就算連飛
const DMG = { straight: 4.2, hook: 5.2, upper: 6.6, front: 9, round: 10 };

// 每挨一下就多一處傷，依打到的位置挑。L/R 是玩家看過去的左右
const other = { L: 'R', R: 'L' };
const WOUNDS = {
  straight: s => ['eye' + s, 'nose', 'tooth', 'eye' + other[s], 'patch' + s, 'bump'],
  hook: s => ['cheek' + s, 'patch' + s, 'eye' + s, 'tooth', 'wrap', 'cheek' + other[s]],
  upper: s => ['tooth', 'bump', 'nose', 'wrap', 'cheek' + s, 'bump2'],
  front: () => ['foot', 'belly', 'sling', 'bump', 'wrap', 'nose'],
  round: s => ['sling', 'foot', 'belly', 'cheek' + s, 'wrap', 'bump2'],
};

export class StreetGame {
  // cast：上場的名單，預設是路人，動物大亂鬥會換成動物
  constructor({ rng = Math.random, count = 60, cast = PEDS } = {}) {
    Object.assign(this, { rng, count, cast });
    this.events = []; this.time = 0; this.clock = START_TIME; this.phase = 'idle';
    this.x = 0; this.z = 0; this.yaw = 0; this.speed = 0; this.turn = 0; this.lock = null; this.recruitAt = 0; this.runUntil = -9; this.walked = 0;
    this.input = { guard: false, dodge: '', lean: 0 };
    this.seen = { guard: -9, left: -9, right: -9, down: -9 };
    this.act = null; this.queue = []; this.nextAttack = 3;
    this.score = 0; this.chain = 0; this.lastKo = -9; this.ids = 0;
    this.stats = { thrown: 0, kicks: 0, landed: 0, ko: 0, bestChain: 0, dodged: 0, blocked: 0, far: 0 };
    this.peds = [];
    for (let i = 0; i < count; i++) this.spawn(-6 + this.rng() * 72);
    for (const [i, d] of [4.5, 6.5, 8.5, 11].entries()) if (i < count) this.challenge(this.spawn(d, true));
  }

  emit(kind, d = {}) { this.events.push({ kind, ...d }); }
  drain() { const e = this.events; this.events = []; return e; }
  start() { this.phase = 'fight'; this.emit('streetStart'); }
  step() { this.runUntil = this.time + 0.85; }        // 原地踏步一下，就快走一小段
  get running() { return this.time < this.runUntil; }

  // 在前方 ahead 公尺的路邊放一個人，多半迎面走來
  // easy：開場先來好對付的
  pick(easy) {
    const bag = this.cast.filter(t => !(easy && (t.tough || t.max)) && !(t.max && this.peds.filter(p => p.type === t && p.state !== 'fly').length >= t.max));
    let k = this.rng() * bag.reduce((a, t) => a + t.n, 0);
    return bag.find(t => (k -= t.n) < 0) || bag[0];
  }

  spawn(ahead, easy = false, type = this.pick(easy)) {
    const r = this.rng, dir = r() < 0.75 ? 0 : Math.PI;
    const p = { id: ++this.ids, type, x: (r() < 0.5 ? -1 : 1) * (3.4 + r() * 2.4), z: this.z - ahead, dir, face: dir, state: 'walk', t: 0, pace: 0.6 + r() * 0.6, phase: r() * 6, speed: 0, nosy: r() < 0.6, wounds: [] };
    p.hp = p.type.hp; p.guardAt = 0; p.guardUntil = -9; this.peds.push(p);
    // 大人物有人護著走在兩旁
    if (type.escort) for (const s of [-1, 1]) { const g = this.spawn(ahead + 1, false, this.cast.find(t => t.id === type.escort)); Object.assign(g, { x: Math.sign(p.x) * Math.max(3.4, Math.abs(p.x) + s), dir: p.dir, face: p.dir, pace: p.pace }); }
    return p;
  }

  // 走過來找你打；slot 是排隊時站的角度，輪流站左右
  challenge(p) { this.set(p, 'angry'); p.slot = (p.id % 2 ? 1 : -1) * (0.32 + this.rng() * 0.36); p.back = 2.9 + this.rng() * 1.6; }
  get gang() { return this.peds.filter(p => p.state === 'angry' || p.state === 'hurt'); }

  // 正對面的那個人：正在打的優先，不然就是最近的
  get front() {
    if (this.locked) return this.locked;
    let best = null, near = 1e9;
    for (const p of this.gang) { const { d } = this.rel(p); if (d < near) { near = d; best = p; } }
    return best;
  }

  // 人手不夠就從前方路邊找最近的一位過來
  recruit() {
    if (this.time < this.recruitAt || !this.count || this.gang.length >= rivals(this.time)) return;
    let best = null, near = 48;
    for (const p of this.peds) { const d = this.z - p.z; if ((p.state === 'walk' || p.state === 'cheer') && d > 5 && d < near) { near = d; best = p; } }
    if (best) { this.challenge(best); this.recruitAt = this.time + 0.35; }
  }

  update(dt) {
    dt = Math.min(dt, 0.1);
    if (this.phase !== 'fight') return;
    this.time += dt; this.clock -= dt;
    const i = this.input, now = this.time;
    if (i.guard) this.seen.guard = now;
    if (i.dodge) this.seen[i.dodge] = now;
    if (this.chain && now - this.lastKo > CHAIN) this.chain = 0;
    this.recruit();
    this.walk(dt);
    const front = this.front;
    for (const p of this.peds) this.move(p, dt, front);
    for (const q of this.queue.filter(q => now >= q.at)) this.land(q);
    this.queue = this.queue.filter(q => now < q.at);
    this.fight();
    // 走遠的換成新的人，從霧裡走出來
    this.peds = this.peds.filter(p => p.state === 'fly' ? p.t < 2.6 : p.z < this.z + 9 && p.z > this.z - 78);
    while (this.peds.length < this.count) this.spawn(34 + this.rng() * 38);
    if (this.clock <= 0) { this.clock = 0; this.act = null; this.phase = 'over'; this.emit('over', { result: 'win', by: 'points' }); }
  }

  rel(p) {
    const dx = p.x - this.x, dz = p.z - this.z;
    return { d: Math.hypot(dx, dz), a: angle(Math.atan2(-dx, -dz) - this.yaw) };
  }

  // 正在打的那個人；打飛、停手太久或離太遠就放開
  get locked() {
    const l = this.lock;
    if (l && (this.time > l.until || l.p.state === 'fly' || this.rel(l.p).d > 5)) this.lock = null;
    return this.lock?.p || null;
  }

  // 前方打得到的人；沒有就是 null
  target(reach = REACH) {
    const l = this.locked;
    if (l) { const { d, a } = this.rel(l); if (d < reach + 0.25 && Math.abs(a) < 1.2) return l; }      // 旁邊有人更近也不換
    let best = null, score = 1e9;
    for (const p of this.peds) {
      if (p.state === 'fly') continue;
      const { d, a } = this.rel(p);
      if (d < reach && Math.abs(a) < 0.95 && d + Math.abs(a) < score) { best = p; score = d + Math.abs(a); }
    }
    return best;
  }

  walk(dt) {
    const f = this.front, { d, a } = f ? this.rel(f) : { d: 99, a: 0 };
    const want = this.act || d < STOP ? 0 : this.running ? 4.4 : 2.4;
    this.speed += (want - this.speed) * (1 - Math.exp(-dt * (want ? 5 : 12)));
    this.z -= this.speed * dt; this.walked += this.speed * dt;
    // 頭稍微轉向對手，沒人就看正前方
    const look = d < 7 ? clamp(this.yaw + a, -TURN.max, TURN.max) : 0, off = look - this.yaw;
    const turn = Math.abs(off) < 0.04 ? 0 : clamp(off * 1.2, -TURN.speed, TURN.speed);
    this.turn += (turn - this.turn) * (1 - Math.exp(-dt * TURN.smooth));
    this.yaw += this.turn * dt;
  }

  move(p, dt, front) {
    p.t += dt;
    if (p.state === 'fly') return;
    const { d } = this.rel(p), toMe = Math.atan2(this.x - p.x, this.z - p.z);
    let want = 0, face = p.dir, h = p.dir;
    if (p.state === 'walk') { want = p.pace; if (p.nosy && d < 8 && p.z < this.z - 1) this.set(p, 'cheer'); }
    else if (p.state === 'cheer') { face = toMe; if (d > 10 || p.z > this.z) this.set(p, 'walk'); }
    else if (p.state === 'hurt') { face = toMe; if (p.t > (p.hit?.type === 'upper' ? 0.62 : 0.45)) this.set(p, 'angry'); }
    else {
      // 第一位走到面前，其他人在後面圍半圈等著
      const first = p === front, side = first ? clamp(Math.atan2(p.x - this.x, this.z - p.z), -0.06, 0.06) : p.slot, r = first ? STOP - 0.1 : p.back ?? 3.1;
      const dx = this.x + Math.sin(side) * r - p.x, dz = this.z - Math.cos(side) * r - p.z, e = Math.hypot(dx, dz);
      h = Math.atan2(dx, dz); want = e < 0.12 ? 0 : Math.min(d > 6 ? 3.6 : first ? 2.6 : 2, e * 4) * (0.55 + 0.45 * p.hp / p.type.hp);
      face = d < 5 ? toMe : h;
    }
    p.face = angle(p.face + clamp(angle(face - p.face), -7 * dt, 7 * dt));
    p.speed += (want - p.speed) * (1 - Math.exp(-dt * 8));
    p.x += Math.sin(h) * p.speed * dt; p.z += Math.cos(h) * p.speed * dt;
    if (p.push > 0.05) { p.z -= p.push * dt; p.push *= Math.exp(-dt * 8); }
    if (p === front && d < 3.5) p.x += (this.x - p.x) * (1 - Math.exp(-dt * 4));      // 連打時也會被帶到正前方
    // 不要疊在玩家或別人身上
    if (d < 1.05 && d > 0.01) { p.x += (p.x - this.x) / d * (1.05 - d); p.z += (p.z - this.z) / d * (1.05 - d); }
    if (p === front) return;
    for (const q of this.peds) {
      if (q === p || q.state === 'fly') continue;
      const dx = p.x - q.x, dz = p.z - q.z, e = Math.hypot(dx, dz);
      if (e < 0.9 && e > 0.01) { p.x += dx / e * dt * 1.6; p.z += dz / e * dt * 1.6; }
    }
    if (p.state === 'walk' || p.state === 'cheer') p.x = Math.sign(p.x) * clamp(Math.abs(p.x), 3.2, 5.9);
  }

  set(p, s) { p.state = s; p.t = 0; }

  guarding(p) { return this.time < p.guardUntil && this.act?.ped !== p && p.state === 'angry' && !(p.dazed > this.time); }

  punch({ side, type, power = 1 }) {
    if (this.phase !== 'fight') { this.emit('air', { side, type }); return; }
    this.stats.thrown++;
    const kick = isKick(type); if (kick) this.stats.kicks++;
    this.emit('throw', { side, type });
    this.queue.push({ at: this.time + (kick ? 0.13 : 0.07), side, type, power });
  }

  land({ side, type, power }) {
    const kick = isKick(type), p = this.target(kick ? KICK_REACH : REACH);
    if (!p) return;
    const mad = this.act?.ped === p, upper = type === 'upper', guard = this.guarding(p);
    this.lock = { p, until: this.time + LOCK };
    if (guard && !kick && !upper) {
      // 很能打的人會擋：直拳、勾拳只剩一點傷害，要用上勾拳或踢腿
      const dmg = DMG[type] * power * 0.35;
      p.hp -= dmg; p.push = 1; this.stats.landed++;
      this.emit('oppBlock', { side, type, dmg, ped: p });
      if (p.hp <= 0) this.ko(p, side, type, power);
      return;
    }
    const dmg = DMG[type] * power * (p.dazed > this.time ? 2 : 1) * (guard ? 1.4 : 1);
    if (guard) { p.guardUntil = -9; p.guardAt = this.time + 2.5; if (upper) p.dazed = this.time + 1.4; }
    p.hp -= dmg; this.stats.landed++; p.hit = { type, side, at: this.time };
    p.push = kick ? 4.6 : upper ? 3.4 : 2.6;      // 往後退一步，邊打邊往前推進
    this.injure(p, side, type); if (kick || p.hp < p.type.hp * 0.3) this.injure(p, side, type);
    if (mad && this.act.stage === 'windup' && (kick || upper || !MOVES[this.act.move].heavy)) this.endAttack();
    const ko = p.hp <= 0;
    this.emit('hit', { side, type, dmg, ped: p, ko, combo: 0, broke: guard && upper });
    if (ko) this.ko(p, side, type, power); else if (this.act?.ped !== p) this.set(p, 'hurt');
  }

  injure(p, side, type) {
    const w = WOUNDS[type](side).find(k => !(p.wounds ??= []).includes(k));
    if (w) p.wounds.push(w);
  }

  ko(p, side, type, power) {
    if (this.act?.ped === p) this.endAttack();
    this.lock = null;
    this.set(p, 'fly');
    this.chain = this.time - this.lastKo < CHAIN ? Math.min(this.chain + 1, 9) : 1;
    this.lastKo = this.time;
    const pts = p.type.pts * Math.min(5, this.chain), far = Math.round((isKick(type) ? 34 : type === 'upper' ? 28 : 16) * power * (0.8 + this.rng() * 0.6));
    const s = side === 'L' ? -1 : 1, a = this.yaw + (type === 'hook' || type === 'round' ? -s * 0.26 : -s * 0.06);
    p.fly = { vx: -Math.sin(a) * (9 + far * 0.2) * (type === 'upper' ? 0.7 : 1), vz: -Math.cos(a) * (9 + far * 0.2) * (type === 'upper' ? 0.7 : 1), vy: 5.2 + far * 0.09 + (type === 'upper' ? 2.6 : 0), x: p.x, z: p.z, spin: (this.rng() < 0.5 ? -1 : 1) * (7 + this.rng() * 6) };
    this.score += pts;
    const bonus = clamp(5 - this.time / 30, 0.7, 4.5) * (0.6 + p.type.hp / 60);        // 越後面加時越少，總會結束；越耐打的加越多
    this.clock = Math.min(99, this.clock + bonus);
    const st = this.stats; st.ko++; st.bestChain = Math.max(st.bestChain, this.chain); st.far = Math.max(st.far, far);
    this.emit('ko', { ped: p, pts, far, chain: this.chain, type });
  }

  // ---------- 路人還手：一次只有一個人出手 ----------
  endAttack(more = false) { this.act = null; this.nextAttack = more ? this.time + 0.3 : this.time + Math.max(0.5, 1 - this.time / 150) + this.rng() * 1.1; }

  fight() {
    const now = this.time, a = this.act, f = this.front;
    if (f && !f.met && this.rel(f).d < 4.5) { f.met = true; if (f.type.say || f.type.cry) this.emit('meet', { ped: f }); }
    if (f?.type.tough && f !== a?.ped && now > f.guardAt && this.rel(f).d < STOP + 0.6) { f.guardUntil = now + 0.9; f.guardAt = now + 2.2 + this.rng() * 1.4; }
    if (!a) {
      if (now < this.nextAttack) return;
      const p = this.front;
      if (!p || p.state !== 'angry' || p.dazed > now || this.rel(p).d > STOP + 0.5) return;
      const ms = p.type.moves || ['jab'], move = ms[Math.floor(this.rng() * ms.length)], windup = MOVES[move].windup * (p.type.tough ? 0.9 : 1.05);
      this.act = { ped: p, move, side: this.rng() < 0.5 ? -1 : 1, windup, stage: 'windup', at: now, t: 0 };
      this.emit('windup', { move, side: this.act.side, windup, answer: MOVES[move].answer });
      return;
    }
    a.t = now - a.at;
    if (a.stage === 'windup' && a.t >= a.windup) { a.stage = 'strike'; a.at = now; a.t = 0; this.emit('swing', { move: a.move }); }
    else if (a.stage === 'strike' && !a.done && a.t >= STRIKE + GRACE) { a.done = true; this.resolve(a); }
    else if (a.stage === 'strike' && a.t >= 0.55) this.endAttack(!!a.ped.type.tough && !(a.ped.dazed > now) && this.rng() < 0.4);
  }

  resolve(a) {
    const m = MOVES[a.move], recent = (k, w) => this.time - this.seen[k] <= w;
    if (m.dodge.some(d => recent(d, 0.3))) {
      this.stats.dodged++; if (m.heavy) a.ped.dazed = this.time + 2;
      this.emit('dodged', { heavy: m.heavy, side: a.side });
    } else if (recent('guard', 0.22) && !m.heavy) { this.stats.blocked++; this.emit('blocked', { side: a.side }); }
    else {
      const lost = (recent('guard', 0.22) ? 2 : 4) + (a.ped.type.tough ? 1 : 0);
      this.clock = Math.max(0.01, this.clock - lost); this.chain = 0;
      this.emit('hurt', { move: a.move, side: a.side, dmg: 0, lost });
    }
  }
}
