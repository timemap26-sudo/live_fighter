// 街頭亂鬥：在無限延伸的棋盤街道上自由走動，把路人打飛。純邏輯，不碰畫面。
// 座標：玩家 yaw = 0 面向 -z；路人的 face 為面向 +z 起算的角度。
import { MOVES as BOXING, isKick } from './fight.js';

export const BLOCK = 36;            // 一個街區的週期（含馬路）
export const ROAD = 6;              // 馬路中心到騎樓邊的距離
export const GRID = 4;              // GRID×GRID 個不同街區，走到底會接回來
export const START_TIME = 60;
// 可以走進去的廣場（其他街區都是店面）。solids：[x, z, 半寬]，走不過去的東西
const CORNERS = d => [[-d, -d], [d, -d], [-d, d], [d, d]];
export const PLAZAS = {
  '3,3': { kind: 'market', solids: [[0, 0, 1.8], ...CORNERS(7.5).map(c => [...c, 1.7])] },
  '0,2': { kind: 'temple', solids: [[0, 0, 4.6], ...CORNERS(9.5).map(c => [...c, 0.5])] },
  '2,1': { kind: 'park', solids: [[0, 0, 2.4], ...CORNERS(8).map(c => [...c, 0.6])] },
  '1,3': { kind: 'park', solids: [[0, 0, 2.4], ...CORNERS(8).map(c => [...c, 0.6])] },
};
// 路人除了拳擊動作還會踢人：往旁邊閃，或在他抬腳時先踢回去
export const MOVES = { ...BOXING, kick: { windup: 1.05, heavy: true, answer: 'side', dodge: ['left', 'right'] } };
export const LOCK = 2.2;            // 打到人後鎖定他多久：這段時間不會轉走，他也跑不掉
const MAD_MAX = 4;                  // 同時最多幾個人圍上來
const REACH = 2.45, KICK_REACH = 2.8, STOP = 1.65, STRIKE = 0.17, GRACE = 0.1;

export const wrap = v => v - BLOCK * Math.round(v / BLOCK);
const mod = v => ((v % GRID) + GRID) % GRID;
const PLAZA = Array.from({ length: GRID * GRID }, (_, n) => PLAZAS[`${Math.floor(n / GRID)},${n % GRID}`]);
// m = ROAD 是身體剛好貼到牆，越小離牆越遠
export function open(x, z, m = ROAD) {
  if (Math.abs(wrap(x)) <= m || Math.abs(wrap(z)) <= m) return true;
  const i = Math.floor(x / BLOCK), j = Math.floor(z / BLOCK), plaza = PLAZA[mod(i) * GRID + mod(j)];
  if (!plaza) return false;
  const lx = x - (i + 0.5) * BLOCK, lz = z - (j + 0.5) * BLOCK, gap = 0.35 + ROAD - m;
  return plaza.solids.every(([sx, sz, h]) => Math.abs(lx - sx) > h + gap || Math.abs(lz - sz) > h + gap);
}
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// brave：被惹到時還手的機率
export const PEDS = [
  { id: 'office', name: '上班族', hp: 20, pts: 200, brave: 0.2, n: 3, moves: ['jab', 'kick'] },
  { id: 'tourist', name: '觀光客', hp: 20, pts: 200, brave: 0, n: 3 },
  { id: 'hipster', name: '文青', hp: 25, pts: 250, brave: 0.35, n: 2, moves: ['kick'] },
  { id: 'auntie', name: '菜市場阿姨', hp: 29, pts: 400, brave: 0.7, n: 2, moves: ['jab', 'hook', 'kick'] },
  { id: 'uncle', name: '吊嘎阿伯', hp: 33, pts: 400, brave: 0.8, n: 2, moves: ['jab', 'cross', 'kick'] },
  { id: 'big', name: '大隻佬', hp: 60, pts: 800, brave: 1, n: 1, moves: ['cross', 'hook', 'kick'] },
];
// 轉速上限（弧度/秒）。第一人稱轉太快、忽快忽慢都會讓人頭暈，寧可慢而平穩
export const TURN = { steer: 0.62, aim: 0.5, wall: 0.85, smooth: 3.5 };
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
  constructor({ rng = Math.random, count = 60 } = {}) {
    Object.assign(this, { rng, count });
    this.events = []; this.time = 0; this.clock = START_TIME; this.phase = 'idle';
    this.x = 0; this.z = 0; this.yaw = 0; this.speed = 0; this.turn = 0; this.focus = null; this.lock = null; this.runUntil = -9; this.walked = 0;
    this.input = { guard: false, dodge: '', lean: 0 };
    this.seen = { guard: -9, left: -9, right: -9, down: -9 };
    this.act = null; this.queue = []; this.nextAttack = 3;
    this.score = 0; this.chain = 0; this.lastKo = -9; this.ids = 0;
    this.stats = { thrown: 0, kicks: 0, landed: 0, ko: 0, bestChain: 0, dodged: 0, blocked: 0, far: 0 };
    this.peds = [];
    for (let i = 0; i < count; i++) this.spawn(i < 5 ? 4 + i * 3 : 0, true);
  }

  emit(kind, d = {}) { this.events.push({ kind, ...d }); }
  drain() { const e = this.events; this.events = []; return e; }
  start() { this.phase = 'fight'; this.emit('streetStart'); }
  step() { this.runUntil = this.time + 0.85; }        // 原地踏步一下，就快走一小段
  get running() { return this.time < this.runUntil; }

  // ahead > 0：放在正前方這個距離；否則隨機放在周圍的街上
  spawn(ahead = 0, first = false) {
    const r = this.rng, bag = PEDS.flatMap(t => Array(t.n).fill(t));
    let x = 0, z = 0;
    for (let i = 0; i < 30; i++) {
      // 多半出現在前方，才不會走半天沒人
      const d = ahead || (first ? 6 : 15) + r() * 24, a = this.yaw + (ahead ? (r() - 0.5) * 0.5 : (r() - 0.5) * (r() < 0.7 ? 1.7 : 6.28));
      x = this.x - Math.sin(a) * d; z = this.z - Math.cos(a) * d;
      if (open(x, z, ROAD - 0.6)) break;
      // 落在建築裡就推到最近的馬路
      if (Math.abs(wrap(x)) < Math.abs(wrap(z))) x += clamp(wrap(x), 1.4 - ROAD, ROAD - 1.4) - wrap(x); else z += clamp(wrap(z), 1.4 - ROAD, ROAD - 1.4) - wrap(z);
      if (Math.hypot(x - this.x, z - this.z) > 8) break;
    }
    const alongX = Math.abs(wrap(z)) < Math.abs(wrap(x));
    const type = ahead ? PEDS[Math.floor(r() * 3)] : bag[Math.floor(r() * bag.length)];
    const dir = (alongX ? Math.PI / 2 : 0) + (r() < 0.5 ? Math.PI : 0);
    const p = { id: ++this.ids, type, x, z, dir, face: dir, hp: type.hp, state: 'walk', t: 0, pace: 0.6 + r() * 0.6, phase: r() * 6, speed: 0, nosy: r() < 0.3, wounds: [] };
    this.peds.push(p);
    return p;
  }

  update(dt) {
    dt = Math.min(dt, 0.1);
    if (this.phase !== 'fight') return;
    this.time += dt; this.clock -= dt;
    const i = this.input, now = this.time;
    if (i.guard) this.seen.guard = now;
    if (i.dodge) this.seen[i.dodge] = now;
    if (this.chain && now - this.lastKo > CHAIN) this.chain = 0;
    this.walk(dt);
    for (const p of this.peds) this.move(p, dt);
    for (const q of this.queue.filter(q => now >= q.at)) this.land(q);
    this.queue = this.queue.filter(q => now < q.at);
    this.fight();
    this.peds = this.peds.filter(p => p.state === 'fly' ? p.t < 2.6 : Math.hypot(p.x - this.x, p.z - this.z) < (Math.abs(this.rel(p).a) > 1.8 ? 18 : 42));
    while (this.peds.length < this.count) this.spawn();
    // 太久沒遇到人，就讓一位從前面走過來
    if (this.target(4)) this.lonely = now;
    else if (now - (this.lonely ?? 0) > 3) { this.lonely = now - 1; const p = this.spawn(6.5); p.dir = p.face = angle(this.yaw); }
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
    const locked = this.locked, near = locked || (this.act ? this.act.ped : this.target(3));
    const lean = this.act || locked ? 0 : this.input.lean || 0;       // 正在打人、或有人要打你時，身體晃動不算轉彎
    let turn = 0;
    const steering = Math.abs(lean) > 0.55;
    if (steering) { turn = -Math.sign(lean) * Math.min(TURN.steer, 0.15 + (Math.abs(lean) - 0.55) * 0.7); this.focus = null; }
    else {
      // 沒在轉彎時幫忙對準：先看近的路人，沒有人就順著街道走
      // 盯住同一個人，不要在幾個人之間甩來甩去
      const f = this.focus, r = f && f.state !== 'fly' && this.peds.includes(f) ? this.rel(f) : null;
      if (!r || r.d > 13 || Math.abs(r.a) > 1.2) this.focus = null;
      let aim = this.focus ? r.a : null, best = this.focus ? 0 : 13;
      for (const p of this.peds) {
        if (p.state === 'fly') continue;
        const { d, a } = this.rel(p);
        if (Math.abs(a) < (d < 3 ? 1.7 : 0.8) && d < best) { best = d; aim = a; this.focus = p; }
      }
      if (locked || this.act) { this.focus = locked || this.act.ped; aim = this.rel(this.focus).a; }
      if (aim != null) turn = Math.abs(aim) < 0.06 ? 0 : clamp(aim * 1.1, -TURN.aim, TURN.aim);
      else {
        const quarter = Math.PI / 2;
        turn = clamp(angle(Math.round(this.yaw / quarter) * quarter - this.yaw) * 0.8, -TURN.aim, TURN.aim);
      }
    }
    const blocked = !steering && near &&      // 傾斜時可以從旁邊擠過去
      this.rel(near).d < STOP && Math.abs(this.rel(near).a) < (locked ? 2 : 0.75);
    const want = this.act || blocked ? 0 : (this.running ? 4.4 : 2.4) * (steering ? 0.65 : 1);      // 轉彎時放慢，才彎得過路口
    this.speed += (want - this.speed) * (1 - Math.exp(-dt * (want ? 5 : 12)));
    const mx = -Math.sin(this.yaw) * this.speed * dt, mz = -Math.cos(this.yaw) * this.speed * dt, ox = this.x, oz = this.z;
    const hitX = !open(this.x + mx, this.z, ROAD); if (!hitX) this.x += mx;
    const hitZ = !open(this.x, this.z + mz, ROAD); if (!hitZ) this.z += mz;
    if (hitX || hitZ) {
      // 撞到店面就貼著走，並轉向街道的方向
      const along = hitX ? (Math.cos(this.yaw) >= 0 ? 0 : Math.PI) : (Math.sin(this.yaw) >= 0 ? Math.PI / 2 : -Math.PI / 2);
      turn = clamp(angle(along - this.yaw) * 2, -TURN.wall, TURN.wall);
    }
    // 慢慢加速、慢慢停，不要瞬間起轉或急停
    this.turn += (turn - this.turn) * (1 - Math.exp(-dt * TURN.smooth));
    this.yaw = angle(this.yaw + this.turn * dt);
    this.walked += Math.hypot(this.x - ox, this.z - oz);
  }

  move(p, dt) {
    p.t += dt;
    if (p.state === 'fly') return;
    const { d, a } = this.rel(p), toMe = Math.atan2(this.x - p.x, this.z - p.z);
    let want = 0, face = p.dir;
    if (p.state === 'walk') {
      // 有些人走到玩家面前會停下來看
      const facing = p.nosy && d < 2.6 && Math.abs(a) < 1;
      want = facing ? 0 : p.pace; if (facing) face = toMe;
    } else if (p.state === 'flee') {
      p.dir = this.away(p); face = p.dir; want = 1.3 + 1.4 * p.hp / p.type.hp;      // 傷越重跑越慢
      if (p.t > 3) this.set(p, 'tired');
    } else if (p.state === 'tired') { face = d < 5 ? toMe : p.dir; if (p.t > 2.5) this.set(p, d < 9 ? 'flee' : 'walk'); }
    else if (p.state === 'angry') { face = toMe; want = d > STOP + 0.15 ? 2 : 0; if (d > 16) this.set(p, 'walk'); }
    else if (p.state === 'hurt') { face = toMe; if (p.mad ? p.t > 0.45 : this.locked !== p && p.t > 0.45) this.set(p, p.mad ? 'angry' : 'flee'); }
    p.face = angle(p.face + clamp(angle(face - p.face), -7 * dt, 7 * dt));
    p.speed += (want - p.speed) * (1 - Math.exp(-dt * 8));
    const h = p.state === 'angry' ? toMe : p.dir, mx = Math.sin(h) * p.speed * dt, mz = Math.cos(h) * p.speed * dt;
    if (open(p.x + mx, p.z + mz, ROAD - 0.3)) { p.x += mx; p.z += mz; }
    else if (p.state !== 'angry') p.dir = angle(p.dir + (this.rng() < 0.5 ? 1 : -1) * Math.PI / 2);
    else { p.x += clamp(this.x - p.x, -1, 1) * dt; p.z += clamp(this.z - p.z, -1, 1) * dt; }
    // 路口隨機轉彎
    const mid = Math.abs(wrap(p.x)) < 0.6 && Math.abs(wrap(p.z)) < 0.6;
    if (mid && !p.mid && p.state === 'walk' && this.rng() < 0.5) p.dir = angle(p.dir + (this.rng() < 0.5 ? 1 : -1) * Math.PI / 2);
    p.mid = mid;
    // 不要疊在玩家或別人身上
    if (d < 1.05 && d > 0.01) { p.x += (p.x - this.x) / d * (1.05 - d); p.z += (p.z - this.z) / d * (1.05 - d); }
    for (const q of this.peds) {
      if (q === p || q.state === 'fly') continue;
      const dx = p.x - q.x, dz = p.z - q.z, e = Math.hypot(dx, dz);
      if (e < 0.8 && e > 0.01) { p.x += dx / e * dt * 1.2; p.z += dz / e * dt * 1.2; }
    }
  }

  set(p, s) { p.state = s; p.t = 0; }

  // 四個方向裡，離玩家最遠又走得通的
  away(p) {
    let best = p.dir, far = -1;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, x = p.x + Math.sin(a) * 1.2, z = p.z + Math.cos(a) * 1.2;
      const s = open(x, z, ROAD - 0.4) ? Math.hypot(x - this.x, z - this.z) + (Math.abs(angle(a - p.dir)) < 0.1 ? 0.5 : 0) : -1;
      if (s > far) { far = s; best = a; }
    }
    return best;
  }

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
    const mad = this.act?.ped === p, dmg = DMG[type] * power * (p.dazed > this.time ? 2 : 1);
    p.hp -= dmg; this.stats.landed++; this.lock = { p, until: this.time + LOCK };
    this.injure(p, side, type); if (kick || p.hp < p.type.hp * 0.3) this.injure(p, side, type);
    if (mad && this.act.stage === 'windup' && (kick || !MOVES[this.act.move].heavy)) this.endAttack();
    const ko = p.hp <= 0;
    this.emit('hit', { side, type, dmg, ped: p, ko, combo: 0 });
    if (ko) this.ko(p, side, type, power); else { if (this.act?.ped !== p) this.set(p, 'hurt'); p.mad ??= this.rng() < p.type.brave; }
    // 旁邊的人看到了：膽小的跑，帶種的圍過來
    for (const q of this.peds) {
      if (q === p || q.state !== 'walk' || Math.hypot(q.x - p.x, q.z - p.z) > 7) continue;
      q.mad ??= this.rng() < q.type.brave * 0.7;
      if (q.mad) { if (this.peds.filter(o => o.state === 'angry').length < MAD_MAX) this.set(q, 'angry'); } else if (this.rng() < 0.35) this.set(q, 'flee');
    }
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
    p.fly = { vx: -Math.sin(a) * (9 + far * 0.2), vz: -Math.cos(a) * (9 + far * 0.2), vy: 5.2 + far * 0.09, x: p.x, z: p.z, spin: (this.rng() < 0.5 ? -1 : 1) * (7 + this.rng() * 6) };
    this.score += pts;
    const bonus = clamp(6.5 - this.time / 25, 1, 6);        // 越後面加時越少，總會結束
    this.clock = Math.min(99, this.clock + bonus);
    const st = this.stats; st.ko++; st.bestChain = Math.max(st.bestChain, this.chain); st.far = Math.max(st.far, far);
    this.emit('ko', { ped: p, pts, far, chain: this.chain, type });
  }

  // ---------- 路人還手：一次只有一個人出手 ----------
  endAttack() { this.act = null; this.nextAttack = this.time + 0.9 + this.rng() * 1.3; }

  fight() {
    const now = this.time, a = this.act;
    if (!a) {
      if (now < this.nextAttack) return;
      // 鎖定某人時，只有他或同樣在正前方的人能出手，鏡頭才不會被拉走
      const l = this.locked, wide = l ? 0.45 : 1.2;
      const p = this.peds.find(q => q.state === 'angry' && !(q.dazed > now) && this.rel(q).d < STOP + 0.5 && (q === l || Math.abs(this.rel(q).a) < wide));
      if (!p) return;
      const ms = p.type.moves || ['jab'], move = ms[Math.floor(this.rng() * ms.length)], windup = MOVES[move].windup * 1.05;
      this.act = { ped: p, move, side: this.rng() < 0.5 ? -1 : 1, windup, stage: 'windup', at: now, t: 0 };
      this.emit('windup', { move, side: this.act.side, windup, answer: MOVES[move].answer });
      return;
    }
    a.t = now - a.at;
    if (a.stage === 'windup' && a.t >= a.windup) { a.stage = 'strike'; a.at = now; a.t = 0; this.emit('swing', { move: a.move }); }
    else if (a.stage === 'strike' && !a.done && a.t >= STRIKE + GRACE) { a.done = true; this.resolve(a); }
    else if (a.stage === 'strike' && a.t >= 0.55) this.endAttack();
  }

  resolve(a) {
    const m = MOVES[a.move], recent = (k, w) => this.time - this.seen[k] <= w;
    if (m.dodge.some(d => recent(d, 0.3))) {
      this.stats.dodged++; if (m.heavy) a.ped.dazed = this.time + 2;
      this.emit('dodged', { heavy: m.heavy, side: a.side });
    } else if (recent('guard', 0.22) && !m.heavy) { this.stats.blocked++; this.emit('blocked', { side: a.side }); }
    else {
      const lost = recent('guard', 0.22) ? 2 : 4;
      this.clock = Math.max(0.01, this.clock - lost); this.chain = 0;
      this.emit('hurt', { move: a.move, side: a.side, dmg: 0, lost });
    }
  }
}
