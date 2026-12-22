// 把很多小零件合併成單一網格（用頂點色上色），一位路人只要幾次繪製，iPad 才跑得動。
import * as THREE from '../vendor/three/three.module.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);

export class Merger {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.hasUv = false; }
  add(geo, color, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], uv) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), ONE));
    const c = new THREE.Color(color), n = g.attributes.position.count;
    // 用迴圈：展開運算子遇到大陣列會爆堆疊
    for (const v of g.attributes.position.array) this.pos.push(v);
    for (const v of g.attributes.normal.array) this.nor.push(v);
    for (let i = 0; i < n; i++) this.col.push(c.r, c.g, c.b);
    if (uv) { this.hasUv = true; const a = g.attributes.uv.array; for (let i = 0; i < n; i++) this.uv.push(uv[0] + a[i * 2] * uv[2], uv[1] + a[i * 2 + 1] * uv[3]); }
    g.dispose();
    return this;
  }
  box(w, h, d, color, at, rot) { return this.add(new THREE.BoxGeometry(w, h, d), color, at, rot); }
  ball(r, color, at, s = [1, 1, 1], rot) { return this.add(new THREE.SphereGeometry(r, 14, 10).scale(...s), color, at, rot); }
  tube(r1, r0, h, color, at, rot) { return this.add(new THREE.CylinderGeometry(r1, r0, h, 14), color, at, rot); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.hasUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}
