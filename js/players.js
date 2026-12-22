// 從鏡頭裡的兩副骨架分出誰是 1P、誰是 2P：畫面左邊（鏡像後）永遠是 1P。
const mid = lm => 1 - (lm[11].x + lm[12].x + lm[23].x + lm[24].x) / 4;
const width = lm => Math.hypot(lm[11].x - lm[12].x, lm[11].y - lm[12].y);

export class PlayerSlots {
  constructor() { this.reset(); }
  reset() { this.at = [null, null]; }

  // people：MediaPipe 給的骨架陣列。回傳 [1P, 2P]，看不到的人是 null
  assign(people) {
    let p = (people || []).filter(lm => lm?.length > 24).map(lm => ({ lm, x: mid(lm), w: width(lm) }));
    // 同一個人偶爾會被認成兩副幾乎重疊的骨架
    if (p.length > 1) { p.sort((a, b) => b.w - a.w); p = p.filter((q, i) => !p.slice(0, i).some(o => Math.abs(o.x - q.x) < Math.max(0.05, o.w * 0.5))); }
    p = p.slice(0, 2).sort((a, b) => a.x - b.x);
    const out = [null, null];
    if (p.length === 2) { out[0] = p[0]; out[1] = p[1]; }
    else if (p.length === 1) {
      // 只看到一個人：離誰上次的位置近就是誰，不要因為另一個人被擋住就換人
      const [a, b] = this.at, x = p[0].x;
      out[a != null && b != null ? (Math.abs(x - a) <= Math.abs(x - b) ? 0 : 1) : x < 0.5 ? 0 : 1] = p[0];
    }
    out.forEach((q, i) => { if (q) this.at[i] = this.at[i] == null ? q.x : this.at[i] + (q.x - this.at[i]) * 0.3; });
    return out.map(q => q?.lm || null);
  }
}
