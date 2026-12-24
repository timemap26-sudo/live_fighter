// 兩台裝置直接連線（WebRTC）。公開的 PeerJS 服務只負責讓兩邊找到對方，之後動作資料直接互傳。
const LIB = new URL('../vendor/peerjs/peerjs.min.js', import.meta.url).href;
const PREFIX = 'lf-duel-1-', QUIET = 7000;          // 這麼久沒收到任何訊息就當作斷線

const rand = n => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(n)), v => a[v % a.length]).join(''); };
export const newCode = () => rand(12);
export const codeFrom = hash => /^#r=([a-z0-9]{8,20})$/.exec(hash)?.[1] || null;
// openExternalBrowser：在 LINE 裡點連結時，直接用 Safari 開，才能用鏡頭
export const linkFor = code => `${location.origin}${location.pathname}?openExternalBrowser=1#r=${code}`;

let lib;
const loadLib = () => (lib ||= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = LIB; s.onload = () => ok(window.peerjs.Peer); s.onerror = () => { lib = null; s.remove(); no(new Error('load')); }; document.head.append(s);
}));

// onState：waiting 等朋友｜searching 找房主｜open 連上了｜lost 斷了｜blocked 連不過去｜offline 沒網路｜full 房間滿了｜unsupported
export class Room {
  constructor(code, isHost, { onState, onMessage }) {
    Object.assign(this, { code, isHost, onState, onMessage, token: rand(16), rtt: 0, seen: 0, closed: false, state: '' });
    this.onShow = () => document.visibilityState === 'visible' && this.wake();
    document.addEventListener('visibilitychange', this.onShow); addEventListener('online', this.onShow);
    this.beat = setInterval(() => this.tick(), 1000);
    this.boot();
  }
  get open() { return !!this.conn?.open; }
  set(state) { if (!this.closed && state !== this.state) { this.state = state; this.onState(state); } }
  later(f, ms) { clearTimeout(this.timer); this.timer = setTimeout(() => !this.closed && f(), ms); }

  async boot() {
    if (this.closed) return;
    let Peer;
    try { Peer = await loadLib(); } catch { this.set('offline'); return this.later(() => this.boot(), 3000); }
    if (this.closed) return;
    if (!window.RTCPeerConnection) return this.set('unsupported');
    this.peer?.destroy();
    const p = this.peer = new Peer(PREFIX + (this.isHost ? this.code : rand(16)), { token: this.token, debug: 0 }), mine = f => (...a) => { if (p === this.peer && !this.closed) f(...a); };
    p.on('open', mine(() => { if (this.open) return; if (this.isHost) this.set('waiting'); else this.dial(); }));
    p.on('connection', mine(c => this.accept(c)));
    p.on('disconnected', mine(() => this.later(() => this.wake(), 1500)));
    p.on('error', mine(e => {
      if (e.type === 'browser-incompatible') return this.set('unsupported');
      if (e.type === 'peer-unavailable') { if (!this.open) { this.set('searching'); this.later(() => this.dial(), 2000); } return; }
      if (this.open || e.type === 'webrtc') return;
      if (e.type !== 'unavailable-id') this.set('offline');
      this.later(() => this.boot(), 3000);
    }));
  }

  // 從別的 App 切回來時，配對服務可能已經斷了
  wake() {
    if (this.closed || this.open) return;
    const p = this.peer;
    if (!p || p.destroyed) return this.boot();
    if (p.disconnected) { try { p.reconnect(); } catch { this.boot(); } return; }
    if (!this.isHost && p.open) this.dial();
  }

  dial() {
    if (this.closed || this.open || !this.peer?.open) return;
    if (this.state !== 'blocked') this.set('searching');
    this.trying?.close();
    const c = this.trying = this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json', metadata: { token: this.token } });
    if (!c) return this.later(() => this.wake(), 2000);
    this.attach(c);
    this.later(() => { if (!this.open) { this.set('blocked'); this.dial(); } }, 15000);
  }

  accept(c) {
    const token = c.metadata?.token, same = token && token === this.guest;
    if (this.open && !same && performance.now() - this.seen < QUIET) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 800); }); return; }
    this.attach(c, token);
  }

  attach(c, token) {
    c.on('open', () => {
      if (this.closed) return c.close();
      const old = this.conn; this.conn = c; this.guest = token; this.trying = null; this.seen = performance.now(); clearTimeout(this.timer);
      if (old && old !== c) old.close();
      this.state = ''; this.set('open');
    });
    c.on('data', m => {
      if (c !== this.conn || !m || typeof m !== 'object') return;
      this.seen = performance.now();
      if (m.t === 'ping') return this.send({ t: 'pong', n: m.n });
      if (m.t === 'pong') { const d = this.seen - m.n; if (d >= 0 && d < 5000) this.rtt = this.rtt ? this.rtt * 0.7 + d * 0.3 : d; return; }
      if (m.t === 'full') { this.set('full'); return this.close(); }
      this.onMessage(m);
    });
    c.on('close', () => this.drop(c)); c.on('error', () => this.drop(c));
  }

  drop(c) {
    if (c !== this.conn || this.closed) return;
    this.conn = null; this.rtt = 0; c.close(); this.set('lost');
    this.later(() => this.wake(), this.isHost ? 500 : 1200);
  }

  tick() {
    if (!this.open) return;
    this.send({ t: 'ping', n: performance.now() });
    if (performance.now() - this.seen > QUIET) this.drop(this.conn);
  }

  // 語音用同一組連線設定
  get config() { return this.peer?.options?.config; }

  send(m) { if (this.open) try { this.conn.send(m); } catch (e) { console.warn(e); } }

  close() {
    if (this.closed) return;
    this.closed = true; clearInterval(this.beat); clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.onShow); removeEventListener('online', this.onShow);
    // 先讓最後一句話送出去
    setTimeout(() => this.peer?.destroy(), 300);
  }
}
