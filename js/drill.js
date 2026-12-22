// 暖身教學：一步一步確認鏡頭認得你的每個動作。介面與 Fight 相同（phase / act / events）。
import { isKick as kicked } from './fight.js';

const isKick = e => kicked(e.type);
const fist = e => e.type === 'straight' || e.type === 'hook';
export const STEPS = [
  { id: 'jab', title: '左直拳', text: '左拳往螢幕直直打出去，再收回下巴旁。', need: 3, test: e => e.side === 'L' && fist(e) },
  { id: 'cross', title: '右直拳', text: '換右拳，轉腰打出去。手肘要抬起來。', need: 3, test: e => e.side === 'R' && fist(e) },
  { id: 'hook', title: '勾拳', text: '手肘抬平，拳頭從外側往內橫掃。左右手都可以。', need: 2, test: fist },
  { id: 'upper', title: '上勾拳', text: '拳頭先沉到肚子前，再往上衝。', need: 2, test: e => e.type === 'upper' },
  { id: 'kick', title: '腿擊', text: '站穩，膝蓋抬高往螢幕踢出去。左右腳都可以。', need: 2, test: isKick },
  { id: 'guard', title: '防守', text: '黃色提示的快拳：雙拳貼住臉頰擋下來。', need: 2, attack: 'jab', ok: s => s.guard },
  { id: 'side', title: '側閃', text: '紅色左右箭頭的重拳：上半身往左或往右倒。', need: 2, attack: 'cross', ok: s => s.side },
  { id: 'duck', title: '蹲下', text: '紅色向下箭頭的勾拳：彎膝蓋把頭壓低。', need: 2, attack: 'hook', ok: s => s.duck },
];

const ANSWER = { jab: 'guard', cross: 'side', hook: 'duck' };

export class Drill {
  constructor() {
    this.events = []; this.time = 0; this.i = 0; this.done = 0; this.act = null; this.next = 1.2; this.phase = 'fight';
    this.input = { guard: false, dodge: '' };
    this.seen = { guard: -9, side: -9, duck: -9 };
    this.side = 1; this.pause = 0; this.misses = 0;
  }
  get step() { return STEPS[this.i]; }
  emit(kind, d = {}) { this.events.push({ kind, ...d }); }
  drain() { const e = this.events; this.events = []; return e; }

  punch(e) {
    this.emit('throw', e);
    this.emit('hit', { ...e, dmg: 4, combo: 0 });
    if (this.pause <= 0 && this.step?.test?.(e)) this.credit();
  }

  credit() {
    this.done++; this.misses = 0;
    this.emit('credit');
    if (this.done >= this.step.need) { this.pause = 1; this.act = null; this.emit('stepDone'); }
  }

  skip() { if (this.phase !== 'over') { this.act = null; this.advance(); } }

  advance() {
    this.pause = 0; this.i++; this.done = 0; this.misses = 0; this.next = this.time + 1.4;
    if (this.i >= STEPS.length) { this.phase = 'over'; this.emit('drillOver'); } else this.emit('step');
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    if (this.input.guard) this.seen.guard = t;
    if (this.input.dodge === 'left' || this.input.dodge === 'right') this.seen.side = t;
    if (this.input.dodge === 'down') this.seen.duck = t;
    if (this.phase === 'over') return;
    if (this.pause > 0) { this.pause -= dt; if (this.pause <= 0) this.advance(); return; }
    const m = this.step.attack;
    if (!m) return;
    const a = this.act;
    if (!a) {
      if (t < this.next) return;
      this.side *= -1;
      this.act = { move: m, side: this.side, windup: 1.6, stage: 'windup', at: t, t: 0 };
      this.emit('windup', { move: m, side: this.side, windup: 1.6, answer: ANSWER[m] });
      return;
    }
    a.t = t - a.at;
    if (a.stage === 'windup' && a.t >= a.windup) { a.stage = 'strike'; a.at = t; a.t = 0; this.emit('swing', { move: m }); }
    else if (a.stage === 'strike' && !a.done && a.t > 0.27) {
      a.done = true;
      const near = k => t - this.seen[k] < 0.32;
      if (this.step.ok({ guard: near('guard'), side: near('side'), duck: near('duck') })) {
        this.emit(m === 'jab' ? 'blocked' : 'dodged', { move: m, side: a.side, heavy: m !== 'jab' });
        this.credit();
      } else { this.misses++; this.emit('hurt', { move: m, side: a.side, dmg: 0 }); }
    } else if (a.stage === 'strike' && a.t > 0.7) { this.act = null; this.next = t + 0.8; }
  }
}
