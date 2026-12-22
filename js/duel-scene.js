// 雙人對打的畫面：從側面看兩個拳手面對面，各自跟著本人的動作。
import * as THREE from '../vendor/three/three.module.js';
import { Boxer, damp } from './boxer.js';
import { isKick } from './fight.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LOOKS = [
  { skin: 0xf0b98a, shorts: 0xe5341d, trim: 0xfff1d0, glove: 0xe5341d, bulk: 1.05, hair: 'band' },
  { skin: 0xc98654, shorts: 0x1c5fa8, trim: 0xffc21a, glove: 0x1c5fa8, bulk: 1.05, hair: 'mohawk' },
];
const GAP = 0.68, TURN = Math.PI / 2 - 0.3;       // 稍微轉向鏡頭，看得到臉

export class DuelScene {
  constructor(parent) {
    this.group = new THREE.Group(); parent.add(this.group);
    this.men = LOOKS.map((look, i) => {
      const s = i ? 1 : -1, hold = new THREE.Group(), b = new Boxer(look);
      hold.position.x = s * GAP; hold.rotation.y = -s * TURN; hold.add(b.root); this.group.add(hold);
      return { s, hold, b, step: 0 };
    });
  }

  head(i) { return this.men[i].b.head.getWorldPosition(V(0, 0, 0)); }
  belly(i) { return this.men[i].b.body.localToWorld(V(0, 1.08, 0.1)); }

  update(dt, game) {
    this.group.updateMatrixWorld(true);
    const heads = [this.head(0), this.head(1)], bellies = [this.belly(0), this.belly(1)];
    this.men.forEach((m, i) => {
      const f = game.fighters[i], a = f.act, kick = a && isKick(a.type), over = game.phase === 'over', o = f.input || {};
      const down = game.phase === 'down' ? game.downed === i : over && game.result.winner === 1 - i && game.result.by !== 'points';
      // 玩家的左手 = 拳手自己的左手（拳手面向 +z 時在 +x）
      const side = a?.side === 'L' ? 1 : -1;
      Object.assign(m.b.pose, {
        action: a && !kick ? { move: { straight: 'cross', hook: 'hook', upper: 'upper' }[a.type], side, stage: 'strike', t: a.t, windup: 0.5 } : null,
        leg: kick ? { side, type: a.type, t: a.t, at: m.hold.worldToLocal(bellies[1 - i].clone()) } : null,
        guard: game.guarding(i), stunned: game.stunned(i), down, cheer: over && game.result.winner === i,
        lean: down ? 0 : THREE.MathUtils.clamp(o.lean || 0, -1.6, 1.6), duck: down ? 0 : THREE.MathUtils.clamp(o.duck || 0, 0, 1.6),
        hands: game.phase === 'over' ? null : o.hands,
      });
      // 出手時往前踏一步
      m.step = damp(m.step, a ? (kick ? 0.12 : 0.24) : 0, a ? 20 : 7, dt);
      m.slide = damp(m.slide || 0, down ? 0.75 : 0, 4, dt);      // 倒下時往中間靠，才不會跌出畫面
      m.hold.position.x = m.s * (GAP - m.step * 0.8 - m.slide);
      m.b.update(dt, m.hold.worldToLocal(heads[1 - i].clone()));
    });
  }
}
