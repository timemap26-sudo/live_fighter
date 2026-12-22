// 全部即時合成，不需要音檔。
export class Sound {
  constructor() { this.on = true; }

  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      this.ctx = new C();
      this.out = this.ctx.createDynamicsCompressor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.on ? 0.9 : 0;
      this.out.connect(this.master).connect(this.ctx.destination);
      const n = this.ctx.sampleRate * 2, b = this.noiseBuf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.startCrowd();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  setOn(v) { this.on = v; if (this.master) this.master.gain.value = v ? 0.9 : 0; }

  tone(f0, f1, dur, vol, type = 'sine', at = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur, vol, freq, q = 0.8, type = 'bandpass', f1 = freq, at = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  startCrowd() {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    s.buffer = this.noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 0.55;
    this.crowdGain = this.ctx.createGain(); this.crowdGain.gain.value = 0.012;
    s.connect(f).connect(this.crowdGain).connect(this.out); s.start();
  }
  crowd(level) { this.crowdGain?.gain.setTargetAtTime(0.012 + Math.min(1.2, level) * 0.075, this.ctx.currentTime, 0.18); }

  whoosh() { this.noise(0.13, 0.22, 700, 1.1, 'bandpass', 2200); }
  hit(strong) {
    this.tone(strong ? 170 : 210, 48, strong ? 0.24 : 0.15, strong ? 0.95 : 0.65);
    this.noise(0.07, strong ? 0.75 : 0.5, 1900, 0.7);
    if (strong) this.noise(0.22, 0.4, 420, 0.8, 'lowpass', 120);
  }
  kick() { this.tone(120, 34, 0.34, 1); this.noise(0.1, 0.7, 1200, 0.6); this.noise(0.28, 0.5, 300, 0.8, 'lowpass', 80); }
  block() { this.tone(135, 70, 0.1, 0.45, 'triangle'); this.noise(0.05, 0.28, 800); }
  hurt() { this.tone(105, 36, 0.32, 1); this.noise(0.13, 0.65, 900, 0.6, 'lowpass', 200); }
  warn(heavy) { heavy ? (this.tone(330, 660, 0.2, 0.22, 'square'), this.tone(330, 660, 0.2, 0.18, 'square', 0.13)) : this.tone(620, 760, 0.09, 0.16, 'triangle'); }
  dodge() { this.noise(0.24, 0.32, 1800, 1.4, 'bandpass', 420); this.tone(660, 990, 0.12, 0.2, 'triangle', 0.05); }
  bell(n = 1) { for (let i = 0; i < n; i++) for (const [f, v] of [[830, 0.34], [1245, 0.2], [2090, 0.12]]) this.tone(f, f * 0.995, 1.3, v, 'sine', i * 0.33); }
  tick(final) { this.tone(final ? 880 : 440, final ? 880 : 440, final ? 0.35 : 0.12, 0.3, 'triangle'); }
  good() { [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.17, 0.24, 'triangle', i * 0.075)); }
  win() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, f, 0.3, 0.26, 'triangle', i * 0.14)); }
  lose() { [392, 349, 311, 262].forEach((f, i) => this.tone(f, f * 0.98, 0.42, 0.24, 'triangle', i * 0.24)); }
  count() { this.tone(300, 280, 0.16, 0.34, 'square'); }
}
