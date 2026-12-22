// 把很多小零件合併成單一網格（用頂點色上色），一位路人只要幾次繪製，iPad 才跑得動。
import * as THREE from '../vendor/three/three.module.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);

export class Merger {
  // lod = 1：遠處用的粗略版，三角形少很多
  constructor(lod = 0) { this.seg = lod ? [8, 6, 7] : [14, 10, 12]; this.pos = []; this.nor = []; this.col = []; this.uv = []; this.hasUv = false; }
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
  ball(r, color, at, s = [1, 1, 1], rot) { return this.add(new THREE.SphereGeometry(r, this.seg[0], this.seg[1]).scale(...s), color, at, rot); }
  tube(r1, r0, h, color, at, rot) { return this.add(new THREE.CylinderGeometry(r1, r0, h, this.seg[2]), color, at, rot); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.hasUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

// 同一種零件一次畫完：路人再多，繪製次數也不會增加
export class Batch {
  constructor(parent, geo, mat, inkMat, cap, shadow = true) {
    this.n = 0; this.cap = cap;
    this.body = new THREE.InstancedMesh(geo, mat, cap);
    this.edge = new THREE.InstancedMesh(geo, inkMat, cap);
    this.edge.instanceMatrix = this.body.instanceMatrix;       // 外框共用同一份位置
    this.body.castShadow = shadow;
    for (const m of [this.body, this.edge]) { m.frustumCulled = false; m.count = 0; parent.add(m); }
    this.body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  push(matrix) { if (this.n < this.cap) matrix.toArray(this.body.instanceMatrix.array, this.n++ * 16); }
  flush() {
    this.body.count = this.edge.count = this.n; this.body.visible = this.edge.visible = this.n > 0;
    if (this.n) { this.body.instanceMatrix.clearUpdateRanges(); this.body.instanceMatrix.addUpdateRange(0, this.n * 16); this.body.instanceMatrix.needsUpdate = true; }
    this.n = 0;
  }
}
