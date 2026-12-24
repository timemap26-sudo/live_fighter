import test from 'node:test';
import assert from 'node:assert/strict';
import { Talk } from '../js/talk.js';

// 假的麥克風和連線，只記錄發生了什麼事
const tracks = [];
const mic = () => { const t = { kind: 'audio', enabled: true, stopped: false, stop() { this.stopped = true; } }; tracks.push(t); return { getTracks: () => [t], getAudioTracks: () => [t] }; };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: async () => mic() } } });
globalThis.MediaStream = class { constructor(t) { this.tracks = t; } };
globalThis.RTCPeerConnection = class {
  constructor() { this.ice = []; }
  addTrack(t) { this.track = t; }
  async createOffer() { return { sdp: 'offer' }; }
  async createAnswer() { return { sdp: 'answer' }; }
  async setLocalDescription(d) { this.localDescription = d; }
  async setRemoteDescription(d) { this.remote = d; if (d.type === 'offer') this.ontrack?.({ track: { kind: 'video' } }), this.ontrack?.({ track: { kind: 'audio' } }); }
  async addIceCandidate(c) { assert.ok(this.remote, '要先有對方的描述'); this.ice.push(c); }
  close() { this.closed = true; }
};
const settle = () => new Promise(r => setTimeout(r, 5));
function pair() {
  const heard = [null, null], sent = [], ends = [];
  for (const i of [0, 1]) ends[i] = new Talk({ send: m => { sent.push(m); const c = JSON.parse(JSON.stringify(m)); queueMicrotask(() => ends[1 - i].receive(c)); }, play: s => (heard[i] = s) });
  ends.forEach(e => e.link(true));
  return { ends, heard, sent };
}

test('沒按開就不收音；一個人開麥，只有對方聽得到', async () => {
  const n = tracks.length, { ends: [a, b], heard } = pair(); await settle();
  assert.equal(tracks.length, n); assert.equal(a.on, false);
  await a.start(); await settle();
  assert.ok(a.on && b.hearing && heard[1]); assert.ok(!b.on && !a.hearing && !heard[0]);
  assert.equal(a.out.pc.remote.sdp, 'answer');
});

test('同時開麥也接得通，各關各的', async () => {
  const { ends: [a, b], heard } = pair();
  await Promise.all([a.start(), b.start()]); await settle();
  assert.ok(heard[0] && heard[1]);
  a.stop(); await settle();
  assert.equal(heard[1], null); assert.ok(heard[0] && b.on && a.hearing); assert.equal(tracks.at(-2).stopped || tracks.at(-1).stopped, true);
});

test('等待朋友時先開麥，連上才撥；斷線重連會自動接回', async () => {
  const { ends: [a, b], heard, sent } = pair();
  a.link(false); b.link(false); await a.start(); await settle(); assert.equal(sent.length, 0);
  a.link(true); b.link(true); a.offer(); await settle(); assert.ok(heard[1]);
  a.link(false); b.link(false); assert.equal(heard[1], null); assert.ok(a.on);
  b.link(true); a.link(true); await settle(); assert.ok(heard[1]);
});

test('太長、過期、亂寫的訊息都不理', async () => {
  const { ends: [a, b] } = pair(); await a.start(); await settle();
  const pc = b.in.pc;
  for (const m of [{ k: 'offer', id: 9, d: 'x'.repeat(20000) }, { k: 'offer', id: 9, d: {} }, { k: 'off', id: 99 }, { k: 'ice', id: 99, d: {} }, { k: 'nope' }, {}]) b.receive(m);
  await settle(); assert.equal(b.in.pc, pc); assert.ok(!pc.closed);
});

test('離開時停止收音；還在問權限就離開，也不會偷偷開著', async () => {
  const { ends: [a, b] } = pair(); await a.start(); a.close(); assert.ok(tracks.at(-1).stopped);
  const p = b.start(); b.close(); await p; assert.ok(tracks.at(-1).stopped); assert.equal(b.on, false);
});
