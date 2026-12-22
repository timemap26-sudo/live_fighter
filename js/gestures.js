// 把 MediaPipe 的骨架點轉成拳擊動作。純運算、不碰 DOM，可以在 Node 裡直接測。
//
// 為什麼主要看「手肘」而不是「手往前伸」：
// 單鏡頭估出來的深度 z 在直拳時幾乎不動，不可靠。但拳頭朝鏡頭打出去時，
// 手肘在畫面上一定會被抬到接近肩膀的高度，這個訊號又大又乾淨。
// 上勾拳是例外（手肘不抬），改看手腕「先沉下去、再快速往上衝」。
//
// 踢腿同理：腿朝鏡頭踢出去時，膝蓋會被抬到接近髖部的高度。蹲下時兩膝一起變，用「只有一腳」分開。
//
// 所有長度都以肩寬 (sw) 為單位，所以站遠站近都適用。x 已左右鏡像：往右 = 玩家的右邊。

const IDX = { nose: 0, L: { sh: 11, el: 13, wr: 15, hip: 23, knee: 25, ankle: 27 }, R: { sh: 12, el: 14, wr: 16, hip: 24, knee: 26, ankle: 28 } };

export const TUNING = {
  punchRise: 0.4,        // 手肘抬起比例（0 = 防守位置，1 = 與肩同高）達到多少算出拳
  punchLead: 0.14,       // 要比另一隻手肘多抬多少（兩手一起抬是護頭，不是出拳）
  riseWindow: 170,       // ms，抬手肘必須在這段時間內完成
  riseMin: 0.24,         // 在 riseWindow 內至少要抬多少
  rearm: 0.27,           // 手肘回到多低才能再出下一拳
  cooldown: 230,         // ms，同一隻手的最短間隔
  crossLock: 115,        // ms，一手出拳後另一手的鎖定時間（轉腰會連帶晃動另一隻手）
  settle: 45,            // ms，觸發後等多久再判斷拳種
  upperDip: -0.5,        // 上勾拳：手腕要先低於肩膀多少
  upperRise: 0.5,        // 上勾拳：手腕要往上衝多少
  upperSpeed: 3.5,       // 上勾拳：往上的速度 (肩寬/秒)
  scoopDip: -0.3,        // 帶手肘的上勾拳：手沉到這麼低，再往上衝 scoopRise 就算
  scoopRise: 0.55,
  scoopWait: 130,        // ms，手還在往上衝時最多等多久再判斷
  dipSpeed: 14,          // 上勾拳：沉手比這還快就當成雜訊
  kickRise: 0.55,        // 膝蓋抬起比例（0 = 站立，1 = 與髖同高）達到多少算踢腿
  kickLead: 0.35,        // 要比另一腳多抬多少
  stepRise: 0.13,        // 原地踏步：膝蓋抬到多高算一步（左右腳要輪流）
  kickWindow: 300,       // ms，抬腿必須在這段時間內完成
  kickRearm: 0.3,        // 腳放到多低才能再踢
  kickCooldown: 450,     // ms，同一隻腳的最短間隔
  maxSpeed: 30,          // 超過這速度視為骨架點跳動，不採用
  leanAt: 0.38,          // 頭部側移多少算閃躲
  far: 0.095,            // 肩寬占畫面多少以下算站太遠
  duckAt: 0.36,          // 頭部下沉多少算蹲下
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

class Arm {
  constructor() {
    this.hist = [];
    this.base = -0.78;     // 防守時手肘相對肩膀的高度
    this.armed = true;
    this.lastPunch = -1e9;
    this.lastHigh = -1e9;
    this.pending = null;
    this.rise = 0;
    this.up = -0.1;
    this.x = 0;
  }
  since(t, ms) { return this.hist.filter(h => t - h.t <= ms); }
}

class Leg {
  constructor() { this.hist = []; this.base = -1.25; this.armed = true; this.last = -1e9; this.pending = null; this.rise = 0; }
}

export class PoseInterpreter {
  constructor(tuning = {}) {
    this.k = { ...TUNING, ...tuning };
    this.reset();
  }

  reset() {
    this.calibrated = false;
    this.resetCalibration();
    this.arms = { L: new Arm(), R: new Arm() };
    this.legs = { L: new Leg(), R: new Leg() };
    this.lastKick = -1e9;
    this.stepSide = '';
    this.prev = {};
    this.skips = {};
    this.lastSeen = -1e9;
    this.lastT = 0;
    this.sw = 0;
    this.neutral = { x: 0, y: 0 };
    this.head = { x: 0, y: 0 };
    this.dodge = '';
  }

  resetCalibration() { this.cal = []; }

  // lm: 33 個 {x,y,visibility}（0..1，未鏡像）；aspect: 影像寬/高；t: 毫秒
  update(lm, aspect, t) {
    const out = {
      t, tracked: false, hint: '', guard: false, lean: 0, duck: 0, dodge: '', raise: false, legs: false,
      calibration: 0, hands: { L: { x: -0.4, y: -0.1 }, R: { x: 0.4, y: -0.1 } }, events: [],
    };
    const dt = clamp(t - this.lastT, 1, 200);
    this.lastT = t;
    this.frameMs = dt;
    if (!lm || !lm.length) { this.lost(t); out.hint = 'none'; return out; }

    const need = [0, 11, 12];
    if (need.some(i => (lm[i].visibility ?? 1) < 0.5)) { this.lost(t); out.hint = 'none'; return out; }

    const pt = i => this.point(i, lm[i], aspect, t);
    const nose = pt(IDX.nose), ls = pt(11), rs = pt(12);
    const rawSw = dist(ls, rs);
    const wasLost = t - this.lastSeen > 700;
    this.lastSeen = t;
    if (!this.sw) this.sw = rawSw;
    if (wasLost) for (const s of 'LR') { this.arms[s].hist = []; this.arms[s].pending = null; this.legs[s].hist = []; this.legs[s].pending = null; }

    const inFrame = rawSw / aspect;
    if (inFrame < this.k.far) out.hint = 'far';
    else if (inFrame > 0.44) out.hint = 'near';
    else if (nose.y < 0.05) out.hint = 'high';
    out.tracked = true;

    const sw = this.sw, mid = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
    const raw = {};
    for (const side of ['L', 'R']) {
      const sh = side === 'L' ? ls : rs, el = pt(IDX[side].el), wr = pt(IDX[side].wr);
      const arm = this.arms[side];
      const s = {
        t, el: -(el.y - sh.y) / sw, up: -(wr.y - sh.y) / sw, x: (wr.x - mid.x) / sw,
        nx: (wr.x - nose.x) / sw, ny: -(wr.y - nose.y) / sw,
        fx: (wr.x - el.x) / sw, fy: -(wr.y - el.y) / sw, wx: wr.x / sw, wy: wr.y / sw,
      };
      s.rise = (s.el - arm.base) / Math.max(0.4, -arm.base);
      arm.hist.push(s);
      while (arm.hist.length && t - arm.hist[0].t > 900) arm.hist.shift();
      arm.rise = s.rise; arm.up = s.up; arm.x = s.x;
      raw[side] = s;
      out.hands[side] = { x: s.x, y: s.up };
    }

    const legs = this.readLegs(lm, pt, sw, t);
    out.legs = legs.seen;

    // 兩拳都在臉旁邊 = 防守
    const nearFace = s => s.up > -0.42 && s.up < 0.75 && Math.abs(s.nx) < 1.0;
    const punching = ['L', 'R'].some(s => this.arms[s].pending || t - this.arms[s].lastPunch < 160);
    const hands = nearFace(raw.L) && nearFace(raw.R);
    out.guard = hands && !punching;
    out.raise = (raw.L.ny > 0.55) !== (raw.R.ny > 0.55);

    if (!this.calibrated) {
      this.calibrate(out, raw, nose, rawSw, hands, t, legs);
      return out;
    }

    for (const side of ['L', 'R']) this.detectKick(side, side === 'L' ? 'R' : 'L', legs[side], t, out.events);
    for (const [s, o] of [['L', 'R'], ['R', 'L']]) {
      if (legs[s] && legs[o] && this.stepSide !== s && legs[s].rise > this.k.stepRise && legs[s].rise - legs[o].rise > this.k.stepRise * 0.8) {
        this.stepSide = s;
        out.events.push({ kind: 'step', side: s, t });
      }
    }
    // 踢腿時手會跟著甩、身體會後仰，這段時間不判斷出拳和閃躲
    const kicking = t - this.lastKick < 380 || Math.abs(this.legs.L.rise - this.legs.R.rise) > this.k.kickLead;
    if (kicking) for (const s of 'LR') this.arms[s].pending = null;
    else for (const side of ['L', 'R']) this.detect(side, side === 'L' ? 'R' : 'L', raw[side], t, out.events);

    // 閃躲：頭相對中立位置的位移。中立點會慢慢跟著人走，站位跑掉也不會一直判定成閃躲
    const hx = (nose.x - this.neutral.x) / sw, hy = (nose.y - this.neutral.y) / sw;
    out.lean = hx / this.k.leanAt;
    out.duck = hy / this.k.duckAt;
    const calm = Math.abs(hx) < 0.22 && Math.abs(hy) < 0.2;
    const a = 1 - Math.exp(-dt / (calm ? 2500 : 6000));
    this.neutral.x += (nose.x - this.neutral.x) * a;
    this.neutral.y += (nose.y - this.neutral.y) * a;
    const d = kicking ? '' : out.duck > 1 ? 'down' : out.lean < -1 ? 'left' : out.lean > 1 ? 'right' : '';
    if (d && d !== this.dodge) out.events.push({ kind: 'dodge', dir: d, t });
    if (d || (Math.abs(out.lean) < 0.7 && out.duck < 0.7)) this.dodge = d;
    out.dodge = this.dodge;

    // 防守站穩時，微調肩寬與手肘基準（玩家前後移動也能跟上）
    if (out.guard && calm) {
      const b = 1 - Math.exp(-dt / 3000);
      this.sw += (Math.max(rawSw, this.sw * 0.8) - this.sw) * b;
      for (const s of ['L', 'R']) if (raw[s].rise < 0.25) {
        this.arms[s].base += (clamp(raw[s].el, -1.15, -0.5) - this.arms[s].base) * b;
        if (legs[s] && legs[s].rise < 0.2) this.legs[s].base += (clamp(legs[s].up, -1.7, -0.9) - this.legs[s].base) * b;
      }
    }
    return out;
  }

  lost(t) {
    if (!this.calibrated && t - this.lastSeen > 500) this.resetCalibration();
    for (const s of 'LR') { this.arms[s].pending = null; this.legs[s].pending = null; }
  }

  // 膝蓋沒入鏡時模型會用猜的，所以要求真的在畫面裡
  readLegs(lm, pt, sw, t) {
    const out = { L: null, R: null, seen: false };
    for (const s of ['L', 'R']) {
      const leg = this.legs[s], { hip, knee, ankle } = IDX[s];
      const ok = i => lm[i] && (lm[i].visibility ?? 1) > 0.5 && lm[i].y < 1.02;
      if (!ok(hip) || !ok(knee)) { leg.rise = 0; leg.hist = []; continue; }
      const h = pt(hip), k = pt(knee), a = pt(ankle);
      const r = { t, up: -(k.y - h.y) / sw, sx: (a.x - k.x) / sw, sy: -(a.y - k.y) / sw };
      r.rise = leg.rise = (r.up - leg.base) / -leg.base;
      leg.hist.push(r);
      while (t - leg.hist[0].t > this.k.kickWindow) leg.hist.shift();
      out[s] = r;
    }
    out.seen = !!(out.L && out.R);
    return out;
  }

  detectKick(side, other, s, t, events) {
    const k = this.k, leg = this.legs[side];
    if (leg.pending) {
      if (t - leg.pending.t < k.settle) return;
      const { power } = leg.pending; leg.pending = null;
      // 小腿打橫往內掃 = 迴旋踢，其餘（含膝撞）都算前踢
      const inward = s ? (side === 'L' ? s.sx : -s.sx) : 0;
      events.push({ kind: 'kick', side, type: inward > 0.55 && inward > Math.abs(s.sy) ? 'round' : 'front', power, t });
      return;
    }
    if (!s) return;
    if (!leg.armed && s.rise < k.kickRearm) leg.armed = true;
    if (!leg.armed || t - this.lastKick < k.kickCooldown) return;
    const lo = Math.min(...leg.hist.map(h => h.rise));
    if (s.rise > k.kickRise && s.rise - lo > 0.35 && s.rise - this.legs[other].rise > k.kickLead) {
      leg.pending = { t, power: clamp(0.75 + (s.rise - lo) * 0.35, 0.8, 1.3) };
      leg.armed = false;
      leg.last = this.lastKick = t;
    }
  }

  // 單點過濾：瞬間跳太遠的點先沿用上一個位置，連續三格都在新位置才接受
  point(i, p, aspect, t) {
    const q = { x: (1 - p.x) * aspect, y: p.y, t };
    const o = this.prev[i];
    if (o && this.sw && t - o.t < 250) {
      // 時間用單格間隔，不能用「距離上次採用多久」，否則第二格起速度會被攤平而放行
      const v = dist(q, o) / this.sw / Math.max(0.012, Math.min(t - o.t, Math.max(45, this.frameMs)) / 1000);
      if (v > this.k.maxSpeed && (this.skips[i] = (this.skips[i] || 0) + 1) < 4) return o;
    }
    this.skips[i] = 0;
    return (this.prev[i] = q);
  }

  calibrate(out, raw, nose, rawSw, hands, t, legs) {
    const bent = raw.L.el < -0.35 && raw.R.el < -0.35;
    if (!hands || !bent || out.hint) {
      if (this.cal.length && t - this.cal[this.cal.length - 1].t > 350) this.cal = [];
      this.sw = rawSw;
      out.calibration = this.cal.length ? (this.cal[this.cal.length - 1].t - this.cal[0].t) / 1400 : 0;
      return;
    }
    this.sw = rawSw;
    this.cal.push({ t, sw: rawSw, x: nose.x, y: nose.y, L: raw.L.el, R: raw.R.el, kL: legs.L?.up, kR: legs.R?.up });
    out.calibration = clamp((t - this.cal[0].t) / 1400, 0, 1);
    if (out.calibration < 1 || this.cal.length < 8) return;
    const med = f => { const a = this.cal.map(f).sort((p, q) => p - q); return a[a.length >> 1]; };
    this.sw = med(c => c.sw);
    this.neutral = { x: med(c => c.x), y: med(c => c.y) };
    for (const s of ['L', 'R']) {
      this.arms[s] = new Arm();
      this.arms[s].base = clamp(med(c => c[s]), -1.15, -0.5);
      this.legs[s] = new Leg();
      const knee = this.cal.map(c => c['k' + s]).filter(v => v != null).sort((p, q) => p - q);
      if (knee.length > 4) this.legs[s].base = clamp(knee[knee.length >> 1], -1.7, -0.9);
    }
    this.calibrated = true;
    out.events.push({ kind: 'calibrated', t });
  }

  detect(side, other, s, t, events) {
    const k = this.k, arm = this.arms[side], opp = this.arms[other];
    const recent = arm.since(t, k.riseWindow);
    const lo = Math.min(...recent.map(h => h.rise));
    if (s.up > -0.42) arm.lastHigh = t;

    if (arm.pending) {
      const p = arm.pending;
      p.peak = Math.max(p.peak, s.rise);
      // 從低處往上衝到一半還分不出是直拳還是上勾拳，多等一下
      const scoop = p.type ? null : this.scoop(arm, p.t, t);
      if (scoop && !scoop.done && scoop.rising && t - p.t < k.scoopWait) return;
      if (t - p.t >= k.settle) {
        if (scoop?.done) p.type = 'upper';
        arm.pending = null;
        events.push({ kind: 'punch', side, type: this.classify(side, s, p.type), power: p.power, t });
      }
      return;
    }
    if (!arm.armed && (s.rise < k.rearm || t - arm.lastPunch > 1200)) arm.armed = true;
    if (t - arm.lastPunch < k.cooldown || t - opp.lastPunch < k.crossLock) return;

    // 直拳／勾拳：手肘快速抬起，而且明顯高過另一隻手
    if (arm.armed && s.rise > k.punchRise && s.rise - lo > k.riseMin && s.rise - opp.rise > k.punchLead) {
      return this.fire(arm, s, t, '', (s.rise - lo) / k.riseWindow * 1000 / 4);
    }

    // 上勾拳：手腕沉下去再往上衝。出拳前手要在防守位置過，免得把「舉手回防」當成出拳
    const win = arm.since(t, 380).filter(h => h.t > arm.lastPunch);
    if (!win.length) return;
    let low = win[0];
    for (const h of win) if (h.up <= low.up) low = h;
    // 人沉手沒那麼快；瞬間掉下去的是骨架點跳動（暗、太遠時常見）
    const glitch = arm.hist.some((h, i, a) => i && h.t <= low.t && t - h.t < 450 && (a[i - 1].up - h.up) / Math.max(0.012, (h.t - a[i - 1].t) / 1000) > k.dipSpeed);
    const secs = (t - low.t) / 1000;
    const wasHigh = arm.hist.some(h => h.t < low.t && h.up > -0.42);
    if (wasHigh && !glitch && secs > 0.02 && low.up < k.upperDip && s.up - low.up > k.upperRise &&
        s.up > -0.35 && (s.up - low.up) / secs > k.upperSpeed) {
      return this.fire(arm, s, t, 'upper', (s.up - low.up) / secs / 8);
    }
  }

  // 手的路徑：觸發前先沉下去、再往上衝了多少
  scoop(arm, from, t) {
    const win = arm.hist.filter(h => from - h.t <= 380 && h.t > (arm.prevPunch ?? -1e9) + 120);
    if (win.length < 2) return null;
    let low = win[0];
    for (const h of win) if (h.up <= low.up) low = h;
    if (low.up > this.k.scoopDip || low.t >= t) return null;
    const now = win[win.length - 1], before = win[win.length - 2];
    const upright = now.fy > 0.12 && now.fy > Math.abs(now.fx) * 0.8;      // 前臂朝上；打橫的是勾拳
    return { done: upright && now.up - low.up > this.k.scoopRise && now.up > -0.25, rising: now.up - before.up > 0.03 };
  }

  fire(arm, s, t, type, power) {
    arm.prevPunch = arm.lastPunch;
    arm.pending = { t, type, peak: s.rise, power: clamp(0.7 + power * 0.4, 0.75, 1.3) };
    arm.lastPunch = t;
    arm.armed = false;
  }

  // 勾拳：前臂在畫面上是橫的、而且往內掃；直拳朝鏡頭打，前臂會縮短或朝上
  classify(side, s, type) {
    const inward = side === 'L' ? s.fx : -s.fx;
    const flat = inward > 0.52 && inward > Math.abs(s.fy) * 1.15;
    if (type) return flat && s.rise > 0.5 ? 'hook' : type;   // 手肘抬高又打橫，其實是勾拳
    return flat ? 'hook' : 'straight';
  }
}
