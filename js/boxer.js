// 對手拳擊手：全程式建模的卡通角色 + 雙骨 IK 手臂。面向 +z（鏡頭）。
import * as THREE from '../vendor/three/three.module.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
export const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const ease = t => 1 - (1 - t) ** 3;

let ramp;
export function toon(color, extra = {}) {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([95, 170, 255, 255]), 4, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  return new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extra });
}

export const ink = new THREE.MeshBasicMaterial({ color: 0x1b1512, side: THREE.BackSide });
ink.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.011;');
};
// 加上墨線外框，讓角色像海報印刷
export function outlined(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  const o = new THREE.Mesh(geo, ink);
  o.raycast = () => {};
  m.add(o);
  return m;
}
const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 28, 20).scale(sx, sy, sz);

export function makeGlove(color, trim = 0xfff1d0) {
  const g = new THREE.Group();
  const mat = toon(color);
  const fist = outlined(ball(0.125, 1, 0.98, 1.12), mat); fist.position.z = 0.03;
  const thumb = outlined(ball(0.052, 0.95, 0.9, 1.6), mat); thumb.position.set(0.098, 0.035, 0.03);
  const cuff = outlined(new THREE.CylinderGeometry(0.082, 0.092, 0.11, 24).rotateX(Math.PI / 2), toon(trim)); cuff.position.z = -0.12;
  const shine = new THREE.Mesh(ball(0.03, 1.5, 0.6, 0.4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
  shine.position.set(-0.035, 0.092, 0.09); shine.rotation.x = -0.75;
  g.add(fist, thumb, cuff, shine);
  g.userData.mat = mat;
  return g;
}

// 圓柱段：從 a 連到 b
function limb(r0, r1, mat) {
  const m = outlined(new THREE.CylinderGeometry(r1, r0, 1, 18, 1), mat);
  m.userData.set = (a, b) => {
    const d = b.clone().sub(a), len = d.length();
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.y = Math.max(0.001, len);
    m.quaternion.setFromUnitVectors(UP, d.divideScalar(len || 1));
  };
  return m;
}

function elbowOf(s, t, a, b, pole) {
  const d = t.clone().sub(s), len = Math.min(d.length(), (a + b) * 0.999);
  d.normalize();
  const x = (a * a - b * b + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return s.clone().addScaledVector(d, x).addScaledVector(p, h);
}

const WAIST = 0.88;       // 腰的高度，上半身從這裡彎

export class Boxer {
  constructor(look) {
    this.look = look;
    this.root = new THREE.Group();
    this.body = new THREE.Group();        // 腰部以上，跟著扭腰
    this.t = Math.random() * 10;
    this.kick = V(0, 0, 0); this.kickV = V(0, 0, 0);
    this.headRot = V(0, 0, 0); this.headRotV = V(0, 0, 0);
    this.push = V(0, 0, 0); this.pushV = V(0, 0, 0); this.fold = 0;   // 被踢：整個人往後滑、身體對折
    this.lean = 0; this.duck = 0; this.legOut = { [-1]: 0, 1: 0 };
    this.fall = 0; this.dizzy = 0; this.hurtT = 0; this.flash = 0;
    this.pose = { action: null, guard: false, stunned: false, down: false, cheer: false };
    this.g = { [-1]: V(-0.17, 1.42, 0.36), 1: V(0.17, 1.4, 0.42) };
    this.build();
  }

  build() {
    const { skin, shorts, trim, glove, bulk, hair } = this.look, b = bulk;
    const S = this.skin = toon(skin), P = toon(shorts), T = toon(trim), C = this.look.shirt ? toon(this.look.shirt) : S;
    // 軀幹
    const chest = outlined(ball(0.25, 1.02 * b, 0.95, 0.68 * b), C); chest.position.y = 1.29;
    const belly = outlined(ball(0.215, 1.0 * b, 1.0, 0.75 * b), C); belly.position.y = 1.06;
    const belt = outlined(new THREE.CylinderGeometry(0.212 * b, 0.218 * b, 0.085, 30).scale(1, 1, 0.8), T); belt.position.y = 0.93;
    const line = (x, y, w, h, r = 0) => {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(h, w, 4, 8).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1b1512, transparent: true, opacity: 0.32 }));
      m.position.set(x, y, 0); m.rotation.z = r;
      // 貼到胸口表面
      const k = 1 - (x / (0.25 * b)) ** 2 - ((y - 1.29) / 0.24) ** 2;
      m.position.z = 0.17 * b * Math.sqrt(Math.max(0.05, k)) + 0.004;
      return m;
    };
    this.body.add(chest, belly, belt);
    if (C === S) this.body.add(line(-0.085 * b, 1.215, 0.09 * b, 0.005, 0.18), line(0.085 * b, 1.215, 0.09 * b, 0.005, -0.18));
    if (this.look.crescent) for (const s of [-1, 1]) { const v = outlined(new THREE.CapsuleGeometry(0.024, 0.13, 4, 10), toon(0xfff1d0)); v.position.set(s * 0.065, 1.33, 0.176 * b); v.rotation.set(-0.25, s * 0.25, -s * 0.85); this.body.add(v); }
    this.shoulders = {};
    this.arms = {};
    for (const s of [-1, 1]) {
      const cap = outlined(ball(0.102 * (0.7 + b * 0.3), 1, 1, 1), C);
      cap.position.set(s * 0.255 * b, 1.385, 0); this.body.add(cap);
      this.shoulders[s] = cap.position;
      const up = limb(0.078 * b, 0.066 * b, C), fore = limb(0.068 * b, 0.05, S), elbow = outlined(ball(0.067 * b), S);
      const gl = makeGlove(glove, trim); gl.scale.setScalar(1.12); if (s > 0) gl.scale.x *= -1;
      this.arms[s] = { up, fore, elbow, gl };
      this.root.add(up, fore, elbow, gl);
    }
    // 頭
    const head = this.head = new THREE.Group();
    head.position.y = 1.67;
    const neck = outlined(new THREE.CylinderGeometry(0.075 * b, 0.1 * b, 0.16, 18), S); neck.position.y = 1.5; this.body.add(neck);
    const skull = outlined(ball(0.165, 0.95, 1.08, 0.98), S);
    const jaw = outlined(ball(0.118, 1.05, 0.75, 0.95), S); jaw.position.set(0, -0.1, 0.035);
    const nose = outlined(ball(0.034, 1.05, 0.85, 1), toon(new THREE.Color(skin).multiplyScalar(0.92))); nose.position.set(0, -0.018, 0.17);
    head.add(skull, jaw, nose);
    for (const s of [-1, 1]) { const ear = outlined(ball(0.035, 0.6, 1, 0.8), S); ear.position.set(s * 0.158, -0.01, 0); head.add(ear); }
    const dark = new THREE.MeshBasicMaterial({ color: 0x1b1512 });
    this.eyes = []; this.brows = []; this.xs = [];
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      const white = new THREE.Mesh(ball(0.034, 1, 1.05, 0.45), new THREE.MeshBasicMaterial({ color: 0xfffaf0 }));
      const pupil = new THREE.Mesh(ball(0.016, 1, 1.15, 0.5), dark); pupil.position.set(-s * 0.006, 0, 0.012);
      eye.add(white, pupil); eye.position.set(s * 0.06, 0.03, 0.146); eye.rotation.y = s * 0.3; head.add(eye); this.eyes.push(eye);
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.055, 4, 10).rotateZ(Math.PI / 2), dark);
      brow.position.set(s * 0.062, 0.084, 0.151); brow.userData.s = s; head.add(brow); this.brows.push(brow);
      const x = new THREE.Group();
      for (const r of [0.8, -0.8]) { const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.05, 4, 8), dark); l.rotation.z = r; x.add(l); }
      x.position.set(s * 0.06, 0.03, 0.168); x.rotation.y = s * 0.3; x.visible = false; head.add(x); this.xs.push(x);
    }
    this.mouth = new THREE.Mesh(ball(0.04, 1.1, 0.28, 0.35), new THREE.MeshBasicMaterial({ color: 0x5a1712 }));
    this.mouth.position.set(0, -0.098, 0.143); head.add(this.mouth);
    this.addHair(hair, head, trim);
    if (this.look.face) this.addFace(head, this.look.face);
    this.body.add(head);
    this.root.add(this.body);
    // 腿
    const hip = outlined(ball(0.215, 1.02 * b, 0.62, 0.82 * b), P); hip.position.y = 0.85; this.root.add(hip); this.hip = hip;
    this.legs = {};
    for (const s of [-1, 1]) {
      const short = limb(0.135 * b, 0.118 * b, P), hem = limb(0.139 * b, 0.137 * b, T), shin = limb(0.05, 0.062 * b, S), knee = outlined(ball(0.072 * b), S);
      const boot = new THREE.Group();
      const shoe = toon(0xfff1d0), foot = outlined(ball(0.085, 0.85, 0.62, 1.55), shoe); foot.position.set(0, 0.05, 0.045);
      const shaft = outlined(new THREE.CylinderGeometry(0.066, 0.062, 0.18, 18), shoe); shaft.position.y = 0.14;
      boot.add(foot, shaft); boot.position.set(s * 0.21, 0, s * 0.13); boot.rotation.y = s * 0.3;
      this.legs[s] = { shoe, short, hem, shin, knee, boot };
      this.root.add(short, hem, shin, knee, boot);
    }
    // 暈眩時繞頭的星星
    this.stars = new THREE.Group();
    const star = new THREE.ShapeGeometry(starShape(5, 0.045, 0.02));
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(star, new THREE.MeshBasicMaterial({ color: 0xffc21a, side: THREE.DoubleSide }));
      m.position.set(Math.cos(i * 1.257) * 0.25, 0, Math.sin(i * 1.257) * 0.25); this.stars.add(m);
    }
    this.stars.position.y = 0.26; this.stars.visible = false; head.add(this.stars);
  }

  // 貼上照片的臉：順著頭的弧度鋪一片，原本的五官拿掉
  addFace(head, { texture, ratio }) {
    for (const o of [...head.children]) if (o.position.z > 0.09 && o.position.y < 0.1 && Math.abs(o.position.x) < 0.15) head.remove(o);
    const w = 0.305, h = clamp(w * ratio, 0.35, 0.42), top = 0.135, g = new THREE.PlaneGeometry(w, h, 26, 32), p = g.attributes.position;
    const dome = (x, y, a, b, c) => c * Math.sqrt(Math.max(0, 1 - (x / a) ** 2 - (y / b) ** 2));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i) + top - h / 2;
      const skull = dome(x, y, 0.157, 0.178, 0.162), jaw = dome(x, y + 0.1, 0.124, 0.0885, 0.112) + 0.035, hull = dome(x, y + 0.03, 0.168, 0.225, 0.168);
      p.setXYZ(i, x, y, Math.max(skull, jaw, hull) + 0.008 + 0.022 * Math.exp(-((x / 0.03) ** 2) - ((y + 0.03) / 0.045) ** 2));   // 鼻子稍微凸起
    }
    g.computeVertexNormals();
    this.face = new THREE.Mesh(g, toon(0xffffff, { map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    // 打光和皮膚一樣，但用平滑的法線，臉上才不會有一條一條的陰影
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, p.getX(i) * 1.2, 0.35, 0.93);
    head.add(this.face); head.scale.setScalar(1.24); head.position.y += 0.04;          // 頭放大一點，才看得清楚是誰
  }

  addHair(kind, head, trim) {
    const black = toon(0x2a2320), T = toon(trim);
    if (kind === 'band') {
      const cap = outlined(new THREE.SphereGeometry(0.172, 28, 14, 0, 7, 0, 1.25).scale(0.97, 1.08, 1), black); cap.position.set(0, 0.012, -0.018); cap.rotation.x = -0.22;
      const band = outlined(new THREE.TorusGeometry(0.157, 0.02, 10, 36).rotateX(Math.PI / 2).scale(1, 1.4, 1.02), T); band.position.y = 0.1; band.rotation.x = -0.12;
      const knot = outlined(ball(0.03, 1.2, 0.8, 0.8), T); knot.position.set(0.05, 0.12, 0.155);
      const tail = outlined(ball(0.028, 0.6, 1.6, 0.5), T); tail.position.set(0.085, 0.09, 0.15); tail.rotation.z = 0.7;
      const stache = [-1, 1].map(s => { const m = outlined(ball(0.03, 1.4, 0.55, 0.6), black); m.position.set(s * 0.033, -0.064, 0.158); m.rotation.z = -s * 0.25; return m; });
      head.add(cap, band, knot, tail, ...stache);
    } else if (kind === 'mohawk') {
      for (let i = 0; i < 7; i++) {
        const a = -0.55 + i * 0.36, c = outlined(new THREE.ConeGeometry(0.04, 0.14, 10), T);
        c.position.set(0, Math.cos(a) * 0.215, -Math.sin(a) * 0.2); c.rotation.x = -a; head.add(c);
      }
      const plaster = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.022, 0.01), new THREE.MeshBasicMaterial({ color: 0xfff1d0 }));
      plaster.position.set(0, 0.002, 0.196); plaster.rotation.x = -0.4; head.add(plaster);
    } else if (kind === 'perm') {
      // 捲捲頭、耳環、口紅
      const P = toon(0x5a2f5c);
      for (let i = 0; i < 17; i++) { const a = i * 2.4, y = 0.2 - i * 0.0125, q = Math.sqrt(Math.max(0, 1 - ((y - 0.02) / 0.2) ** 2)) * 0.165; const c = outlined(ball(0.066), P); c.position.set(Math.cos(a) * q, y + 0.03, Math.sin(a) * q - 0.05); if (c.position.z < 0.1 || y > 0.11) head.add(c); }
      for (const s of [-1, 1]) { const e = outlined(new THREE.TorusGeometry(0.026, 0.008, 8, 18), T); e.position.set(s * 0.168, -0.07, 0); e.rotation.y = 0.6; head.add(e); const k = new THREE.Mesh(ball(0.028, 1.2, 0.7, 0.3), new THREE.MeshBasicMaterial({ color: 0xff8f8f, transparent: true, opacity: 0.6 })); k.position.set(s * 0.1, -0.035, 0.132); head.add(k); }
      this.mouth.material.color.setHex(0xd8203a); this.mouth.scale.x = 0.8;
    } else if (kind === 'sage') {
      // 光頭、白眉、長鬍子
      const W = toon(0xf4f1e6);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) { const c = outlined(ball(0.05), W); c.position.set(s * 0.148, 0.05 - i * 0.045, -0.04 - i * 0.02); head.add(c); }
        const m = outlined(ball(0.032, 1.5, 0.5, 0.6), W); m.position.set(s * 0.042, -0.068, 0.158); m.rotation.z = -s * 0.5; head.add(m);
        const t = outlined(ball(0.018, 0.8, 2, 0.6), W); t.position.set(s * 0.1, 0.055, 0.148); t.rotation.z = s * 0.35; head.add(t);
      }
      const beard = outlined(new THREE.ConeGeometry(0.075, 0.27, 14).rotateX(Math.PI), W); beard.position.set(0, -0.255, 0.115); beard.rotation.x = -0.22; head.add(beard);
      this.brows.forEach(b => { b.material = W; b.scale.set(1.2, 1.7, 1.6); });
    } else if (kind === 'mongkol') {
      // 泰拳頭環，後面有流蘇
      const cap = outlined(new THREE.SphereGeometry(0.17, 28, 14, 0, 7, 0, 1.15).scale(0.97, 1.06, 1), black); cap.position.set(0, 0.012, -0.018); cap.rotation.x = -0.25;
      const band = outlined(new THREE.TorusGeometry(0.166, 0.026, 10, 36).rotateX(Math.PI / 2), T); band.position.y = 0.105; band.rotation.x = -0.18; head.add(cap, band);
      for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(ball(0.014), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xe5341d : 0x1f8a7a })); const a = (i - 4) * 0.33; d.position.set(Math.sin(a) * 0.19, 0.105 + Math.cos(a) * 0.034, Math.cos(a) * 0.187); head.add(d); }
      const tail = outlined(ball(0.03, 0.8, 3, 0.8), toon(0xe5341d)); tail.position.set(0.05, 0.02, -0.205); head.add(tail);
    } else if (kind === 'helmet') {
      const H = toon(this.look.shirt || 0x19a7a0);
      const shell = outlined(new THREE.SphereGeometry(0.2, 30, 16, 0, 7, 0, 1.5).scale(0.98, 1.08, 1.05), H); shell.position.set(0, 0.022, -0.02); shell.rotation.x = -0.2;
      const strip = outlined(new THREE.TorusGeometry(0.205, 0.016, 8, 30, Math.PI * 0.8).rotateY(Math.PI / 2), toon(0xfff1d0)); strip.position.set(0, 0.03, -0.015); strip.rotation.x = 0.1;
      const goggle = outlined(new THREE.TorusGeometry(0.2, 0.03, 8, 30, Math.PI).rotateX(Math.PI / 2).scale(1, 1.3, 1), black); goggle.position.set(0, 0.125, -0.015); goggle.rotation.x = -0.1;
      const lens = outlined(ball(0.1, 1.15, 0.42, 0.32), T); lens.position.set(0, 0.15, 0.18); lens.rotation.x = -0.35;
      const strap = outlined(new THREE.TorusGeometry(0.158, 0.011, 8, 26, Math.PI), black); strap.rotation.z = Math.PI; strap.position.set(0, -0.02, 0.02); head.add(shell, strip, goggle, lens, strap);
    } else if (kind === 'bear') {
      // 黑熊帽和落腮鬍
      const F = toon(0x3a3238), I = toon(0xb98a62);
      const hood = outlined(new THREE.SphereGeometry(0.198, 30, 18, 0, 7, 0, 1.45).scale(1, 1.06, 1.02), F); hood.position.set(0, 0.018, -0.022); hood.rotation.x = -0.32; head.add(hood);
      for (const s of [-1, 1]) { const e = outlined(ball(0.064, 1, 1, 0.6), F); e.position.set(s * 0.14, 0.2, -0.02); const n = new THREE.Mesh(ball(0.036, 1, 1, 0.5), I); n.position.set(s * 0.14, 0.2, 0.016); const f = outlined(ball(0.07, 0.6, 1.7, 0.9), F); f.position.set(s * 0.17, -0.09, -0.01); const eye = new THREE.Mesh(ball(0.015), new THREE.MeshBasicMaterial({ color: 0xffffff })); eye.position.set(s * 0.05, 0.19, 0.125); head.add(e, n, f, eye); }
      const snout = outlined(ball(0.055, 1.2, 0.75, 0.8), I); snout.position.set(0, 0.148, 0.165); const tip = new THREE.Mesh(ball(0.02, 1.3, 0.9, 0.8), new THREE.MeshBasicMaterial({ color: 0x1b1512 })); tip.position.set(0, 0.168, 0.208);
      const beard = outlined(ball(0.112, 1.05, 0.6, 0.8), black); beard.position.set(0, -0.155, 0.05); head.add(snout, tip, beard);
    } else {
      // 摔角面具式頭套
      const m = outlined(new THREE.SphereGeometry(0.171, 28, 16, 0, 7, 0, 1.38).scale(0.97, 1.08, 1), toon(0x2a2440)); m.position.set(0, 0.004, -0.008); m.rotation.x = -0.16; head.add(m);
      const crest = outlined(new THREE.TorusGeometry(0.172, 0.018, 10, 30, Math.PI * 0.85).rotateY(Math.PI / 2), T); crest.position.y = 0.012; crest.rotation.x = 0.35; head.add(crest);
      const beard = outlined(ball(0.1, 1.05, 0.55, 0.8), black); beard.position.set(0, -0.155, 0.055); head.add(beard);
    }
  }

  // 被打：dir 是頭被推的方向
  hit(side, type, strength) {
    const s = side === 'L' ? 1 : -1;     // 玩家左拳從畫面左邊來，把頭往右推
    const k = 0.7 + strength;
    if (type === 'front') { this.pushV.z -= 4.2 * k; this.fold = 1; this.headRotV.x += 9 * k; }
    else if (type === 'round') { this.pushV.x += s * 3.4 * k; this.pushV.z -= 1.2 * k; this.fold = 0.55; this.headRotV.z += s * 9 * k; }
    else if (type === 'hook') { this.kickV.x += s * 3.4 * k; this.headRotV.z -= s * 13 * k; this.headRotV.y += s * 12 * k; }
    else if (type === 'upper') { this.kickV.y += 2.4 * k; this.headRotV.x -= 19 * k; this.kickV.z -= 1.3 * k; this.launch = 1; this.launchK = Math.min(1.2, k); }
    else { this.kickV.z -= 3 * k; this.headRotV.x -= 9 * k; this.headRotV.y += s * 5 * k; }
    this.hurtT = 0.28; this.flash = 1;
  }
  block() { this.kickV.z -= 1.3; }

  update(dt, target) {
    this.t += dt;
    const p = this.pose, a = p.action, t = this.t;
    // 彈簧
    for (const [x, v, k, c] of [[this.kick, this.kickV, 170, 17], [this.headRot, this.headRotV, 150, 13], [this.push, this.pushV, 60, 9]]) {
      v.addScaledVector(x, -k * dt).multiplyScalar(Math.exp(-c * dt)); x.addScaledVector(v, dt);
    }
    this.fold = Math.max(0, this.fold - dt * 2.6);
    this.launch = Math.max(0, (this.launch || 0) - dt / 0.6);      // 吃到上勾拳：整個人離地、身體後仰、雙手甩開
    this.hurtT -= dt; this.flash = Math.max(0, this.flash - dt * 7);
    this.dizzy = damp(this.dizzy, p.stunned ? 1 : 0, 9, dt);
    this.fall = p.down ? Math.min(1, this.fall + dt * 1.9) : Math.max(0, this.fall - dt * 1.1);

    // 各拳的蓄力與擊出
    const goal = { [-1]: V(-0.16, 1.4, 0.36), 1: V(0.17, 1.37, 0.42) };
    const bob = Math.sin(t * 5.2) * 0.022, sway = Math.sin(t * 1.7) * 0.055;
    let twist = 0, lean = 0, crouch = 0, rate = 13;
    for (const s of [-1, 1]) goal[s].y += Math.sin(t * 5.2 + s) * 0.012;
    // 雙人對打：拳頭跟著本人的手
    if (p.hands) for (const [k, s] of [['L', 1], ['R', -1]]) {
      const w = p.hands[k]; if (!w) continue;
      goal[s].set(clamp(-w.x * 0.36, -0.55, 0.55), clamp(1.4 + w.y * 0.34, 0.85, 2.05), 0.34);
    }
    if (this.face && !p.guard && !a) { goal[-1].y -= 0.1; goal[1].y -= 0.1; goal[-1].x -= 0.03; goal[1].x += 0.03; }     // 別擋住照片的臉
    if (p.show) { goal[-1].set(-0.3, 1.12, 0.3); goal[1].set(0.3, 1.1, 0.34); }
    if (this.launch > 0.35 && !a) { goal[-1].set(-0.55, 1.5, 0.12); goal[1].set(0.55, 1.45, 0.12); rate = 20; }
    else if (p.guard) { goal[-1].set(-0.095, 1.62, 0.33); goal[1].set(0.095, 1.6, 0.35); crouch = 0.05; }
    if (p.stunned) { goal[-1].set(-0.34, 1.02, 0.16 + Math.sin(t * 7) * 0.05); goal[1].set(0.34, 1.0, 0.16 + Math.cos(t * 7) * 0.05); }
    if (p.cheer) { goal[-1].set(-0.3, 2.05 + bob * 2, 0.1); goal[1].set(0.3, 2.05 - bob * 2, 0.1); }
    if (a?.move === 'kick') { twist = a.side * 0.3; crouch = a.stage === 'windup' ? 0.04 : 0; }
    else if (a) {
      const s = a.side, g = goal[s];
      if (a.stage === 'windup') {
        const w = ease(Math.min(1, a.t / Math.min(a.windup, 0.5))), shake = Math.sin(t * 46) * 0.008 * (a.t / a.windup);
        const W = { jab: V(s * 0.23, 1.46, 0.12), cross: V(s * 0.42, 1.5, -0.22), hook: V(s * 0.68, 1.44, 0.02), upper: V(s * 0.32, 0.86, 0.08) }[a.move];
        g.lerp(W, w); g.x += shake; g.y += shake;
        twist = -s * w * { jab: 0.15, cross: 0.6, hook: 0.7, upper: 0.4 }[a.move];
        crouch = a.move === 'upper' ? 0.17 * w : crouch; rate = 20;
      } else {
        const q = a.t / 0.17, out = q < 1 ? ease(q) : Math.max(0, 1 - (q - 1) * 0.5), T = target;
        const end = V(T.x + s * 0.02, T.y - 0.03, T.z - 0.34);
        if (a.move === 'hook') end.x += s * 0.36 * (1 - Math.min(1, q)) - s * 0.05;
        if (a.move === 'upper') end.y -= 0.42 * (1 - Math.min(1, q));
        if (q < 1.9) { g.copy(end); rate = q < 1 ? 26 : 40; } else g.lerp(end, out * 0.4);
        twist = s * 0.55 * out; lean = 0.2 * out;
      }
    }
    for (const s of [-1, 1]) for (const k of 'xyz') this.g[s][k] = damp(this.g[s][k], goal[s][k], rate, dt);

    // 身體
    const wob = this.dizzy;
    this.lean = damp(this.lean, p.lean || 0, 16, dt); this.duck = damp(this.duck, p.duck || 0, 16, dt);
    crouch += this.duck * 0.24;
    this.body.rotation.y = damp(this.body.rotation.y, twist, 16, dt);
    this.body.rotation.x = damp(this.body.rotation.x, lean + this.fold * 0.55 + (p.stunned ? 0.12 : 0) + this.duck * 0.2 - (p.leg ? 0.28 : a?.move === 'kick' ? (a.stage === 'windup' ? 0.14 : 0.3) : 0), 14, dt);
    this.body.rotation.z = this.lean * 0.22;
    // 繞著腰彎，不是繞著地面：腰的位置由 at 決定，臀部和腿跟著 at 走，上下半身才不會分開
    const at = V(sway - this.lean * 0.2 + this.kick.x * 0.35 + Math.sin(t * 4) * 0.06 * wob, bob - crouch, this.kick.z * 0.4), waist = V(0, WAIST, 0);
    this.body.position.copy(at).add(waist).sub(waist.clone().applyEuler(this.body.rotation));
    const h = this.head;
    h.position.set(this.kick.x, 1.67 + this.kick.y - crouch * 0.3, this.kick.z + (p.guard ? -0.03 : 0.02));
    h.rotation.set(this.headRot.x + Math.sin(t * 5) * 0.12 * wob, this.headRot.y - this.body.rotation.y * 0.75, this.headRot.z + Math.sin(t * 4) * 0.28 * wob);
    this.root.updateMatrixWorld();

    for (const s of [-1, 1]) {
      const { up, fore, elbow, gl } = this.arms[s];
      const sh = this.shoulders[s].clone().applyEuler(this.body.rotation).add(this.body.position);
      const g = this.g[s].clone(); g.x += at.x * 0.8; g.y += at.y * 0.6;
      const d = g.distanceTo(sh), len = Math.max(0.31, d * 0.515);
      const e = elbowOf(sh, g, len, len, a && a.side === s && a.move === 'hook' ? V(s, 0.35, -0.4) : V(s * 0.75, -1, -0.15));
      const wrist = g.clone().add(e.clone().sub(g).normalize().multiplyScalar(0.12));
      up.userData.set(sh, e); fore.userData.set(e, wrist); elbow.position.copy(e);
      gl.position.copy(g);
      const dir = g.clone().sub(e).normalize();
      gl.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
      const hot = a && a.side === s && a.stage === 'windup';
      gl.userData.mat.emissive.setHex(hot ? (a.heavy ? 0xff2a10 : 0xffa000) : 0).multiplyScalar(hot ? 0.45 + 0.35 * Math.sin(t * 26) : 0);
      const base = hot && a.heavy ? 1.12 + 0.3 * Math.min(1, a.t / a.windup) : 1.12;
      gl.scale.set(s > 0 ? -base : base, base, base);
    }
    this.hip.position.set(at.x, 0.85 + at.y, at.z);
    for (const s of [-1, 1]) {
      const { short, hem, shin, knee, boot } = this.legs[s];
      const hp = V(s * 0.105 + this.hip.position.x, 0.83 + at.y, at.z);
      // 踢腿：腳從地上抬到對方肚子，腳底朝前
      const L = p.leg?.side === s ? p.leg : null, on = L ? (L.t < 0.19 ? ease(L.t / 0.19) : L.t < 0.3 ? 1 : Math.max(0, 1 - (L.t - 0.3) / 0.2)) : 0;
      // 對手踢你：先抬膝蓄力（腳會發紅光），再往鏡頭踹
      const K = a?.move === 'kick' && a.side === s ? a : null, load = K?.stage === 'windup';
      const kq = !K ? 0 : load ? ease(Math.min(1, K.t / 0.35)) : K.t < 0.32 ? 1 : Math.max(0, 1 - (K.t - 0.32) / 0.22);
      const q = this.legOut[s] = damp(this.legOut[s], K ? kq : on, K ? 24 : 40, dt);
      this.legs[s].shoe.emissive.setHex(load ? 0xff2a10 : 0).multiplyScalar(load ? 0.45 + 0.35 * Math.sin(t * 26) : 0);
      boot.position.set(s * 0.21, 0, s * 0.13); boot.rotation.set(0, s * 0.3, 0);
      if (q > 0.01) {
        if (L) this.legAt = V(L.at.x + (L.type === 'round' ? s * 0.12 : 0), L.at.y, L.at.z - 0.3);
        if (K) { const to = load ? V(s * 0.24, 0.74, 0.34) : V(target.x + s * 0.1, target.y - 0.42, target.z - 0.46); this.legAt = load || !this.legAt ? to : this.legAt.lerp(to, 1 - Math.exp(-30 * dt)); }
        const swing = L?.type === 'round' ? s * 0.7 * Math.sin(q * Math.PI) : 0;
        boot.position.lerp(this.legAt, q); boot.position.x += swing;
        boot.rotation.set((load ? -0.35 : -1.45) * q, s * 0.3 * (1 - q), L?.type === 'round' ? s * 1.1 * q : 0);
      }
      const ft = boot.position.clone().add(V(0, 0.2, 0).applyEuler(boot.rotation)), len = Math.max(0.35, hp.distanceTo(ft) * 0.51);
      const kn = elbowOf(hp, ft, len, Math.max(0.34, len), V(s * 0.35, q * 0.8, 1));
      const mid = hp.clone().lerp(kn, 0.86);
      short.userData.set(hp, mid); hem.userData.set(mid, hp.clone().lerp(kn, 0.95)); shin.userData.set(kn, ft); knee.position.copy(kn);
    }

    // 表情
    const out = p.down || p.stunned, hurt = this.hurtT > 0, angry = !!a;
    this.eyes.forEach(e => { e.visible = !out; e.scale.y = hurt ? 0.2 : angry ? 0.8 : (t % 3.4 < 0.12 ? 0.1 : 1); });
    this.xs.forEach(x => (x.visible = out));
    this.brows.forEach(b => { const s = b.userData.s; b.rotation.z = damp(b.rotation.z, angry ? s * 0.5 : hurt || out ? -s * 0.45 : s * 0.16, 20, dt); b.position.y = damp(b.position.y, angry ? 0.07 : 0.086, 20, dt); });
    this.mouth.scale.y = damp(this.mouth.scale.y, hurt || out ? 2.8 : angry ? 1.9 : p.cheer ? 2.4 : 1, 20, dt);
    this.stars.visible = p.stunned || p.down; this.stars.rotation.y = t * 4;
    this.skin.emissive.setRGB(0.55, 0.12, 0.08).multiplyScalar(this.flash * 0.7);

    // 倒地
    const f = this.fall * this.fall * (3 - 2 * this.fall);
    const air = this.launch ? Math.sin(Math.min(1, (1 - this.launch) / 0.8) * Math.PI) * this.launchK * (1 - f) : 0;
    this.root.rotation.x = -f * 1.45 - air * 0.2;
    this.root.position.x = this.push.x; this.root.position.z = this.push.z;
    this.root.position.y = Math.sin(f * Math.PI) * 0.12 + f * 0.17 + air * 0.24;
  }
}

export function starShape(n, R, r) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const a = Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
  }
  s.closePath();
  return s;
}
