// 連線對打時開麥克風講話。聲音用 WebRTC 直接傳給朋友；怎麼接通，靠已經連上的對戰通道互相告知。
// 每個人的麥克風各走一條單向連線：誰開麥誰撥出，兩邊互不影響，也不會搶著撥。
// 訊息 { t: 'mic', k, id, d }：offer / ice / off 由說話的人送，answer / back 由聽的人回
const ASK = { video: false, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };

export class Talk {
  // play(stream)：播放朋友的聲音，null 是停止；onChange：開關狀態變了
  constructor({ send, config = () => undefined, play, onChange = () => {} }) {
    Object.assign(this, { send, config, play, onChange });
    this.stream = null; this.busy = false; this.linked = false; this.closed = false; this.ids = 0;
    this.out = null; this.in = null;      // { id, pc, line }；line 讓收到的訊息照順序處理
  }
  get on() { return !!this.stream; }
  get hearing() { return !!this.in; }

  // 要在點擊當下呼叫，瀏覽器才會跳詢問
  async start() {
    if (this.on || this.busy || this.closed) return;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no mic api'), { name: 'NotSupported' });
    this.busy = true;
    try {
      const s = await navigator.mediaDevices.getUserMedia(ASK);
      if (this.closed) return s.getTracks().forEach(t => t.stop());
      this.stream = s;
      for (const t of s.getAudioTracks()) t.onended = () => this.stream === s && this.stop();      // 被系統收走
    } finally { this.busy = false; }
    this.onChange(); this.offer();
  }

  // 關麥就真的停止收音，不是只有靜音
  stop() {
    if (!this.on) return;
    this.stream.getTracks().forEach(t => t.stop()); this.stream = null;
    if (this.out) this.send({ t: 'mic', k: 'off', id: this.out.id });
    this.hangUp('out'); this.onChange();
  }

  // 切到別的 App 時先不傳聲音
  hold(v) { this.stream?.getAudioTracks().forEach(t => (t.enabled = !v)); }

  // 對戰通道接通或斷掉
  link(open) {
    this.linked = open; clearTimeout(this.retry);
    if (open) return this.offer();
    this.hangUp('out'); if (this.in) { this.hangUp('in'); this.onChange(); }
  }

  close() { if (this.closed) return; this.stop(); this.link(false); this.closed = true; }

  hangUp(way) { const c = this[way]; this[way] = null; if (!c) return; c.pc.onicecandidate = c.pc.ontrack = c.pc.onconnectionstatechange = null; c.pc.close(); if (way === 'in') this.play(null); }

  make(way, id) {
    this.hangUp(way);
    const c = this[way] = { id, pc: new RTCPeerConnection(this.config()), line: Promise.resolve() };
    c.pc.onicecandidate = e => e.candidate && this.send({ t: 'mic', k: way === 'out' ? 'ice' : 'back', id, d: e.candidate.toJSON() });
    return c;
  }
  // 照順序做；中途掛斷的就不管了
  then(way, c, f) { c.line = c.line.then(() => this[way] === c && f(c.pc)).catch(e => this[way] === c && console.warn(e)); return c.line; }

  offer() {
    if (!this.on || !this.linked || this.closed) return;
    const c = this.make('out', ++this.ids);
    for (const t of this.stream.getAudioTracks()) c.pc.addTrack(t, this.stream);
    c.pc.onconnectionstatechange = () => { if (c.pc.connectionState === 'failed') { clearTimeout(this.retry); this.retry = setTimeout(() => this.out === c && this.offer(), 2000); } };
    return this.then('out', c, async pc => { await pc.setLocalDescription(await pc.createOffer()); if (this.out === c) this.send({ t: 'mic', k: 'offer', id: c.id, d: pc.localDescription.sdp }); });
  }

  receive({ k, id, d }) {
    if (this.closed || !this.linked) return;
    const sdp = typeof d === 'string' && d.length < 16000, mine = this.out?.id === id ? this.out : null, theirs = this.in?.id === id ? this.in : null;
    if (k === 'offer' && sdp) {
      const c = this.make('in', id);
      c.pc.ontrack = e => { if (e.track.kind === 'audio') this.play(new MediaStream([e.track])); };
      this.onChange();
      return this.then('in', c, async pc => {
        await pc.setRemoteDescription({ type: 'offer', sdp: d }); await pc.setLocalDescription(await pc.createAnswer());
        if (this.in === c) this.send({ t: 'mic', k: 'answer', id, d: pc.localDescription.sdp });
      });
    }
    if (k === 'answer' && sdp && mine) return this.then('out', mine, pc => pc.setRemoteDescription({ type: 'answer', sdp: d }));
    if (k === 'back' && mine) return this.then('out', mine, pc => pc.addIceCandidate(d));
    if (k === 'ice' && theirs) return this.then('in', theirs, pc => pc.addIceCandidate(d));
    if (k === 'off' && theirs) { this.hangUp('in'); this.onChange(); }
  }
}
