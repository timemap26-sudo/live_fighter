// 鏡頭 + MediaPipe Pose。影像只在這台裝置上運算，不會上傳。
import { FilesetResolver, PoseLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';

const MODEL = new URL('../models/pose_landmarker_lite.task', import.meta.url).href;
const WASM = new URL('../vendor/mediapipe/wasm', import.meta.url).href;

export class Tracker {
  constructor(video) {
    this.video = video;
    this.fileset = null;
    this.landmarker = null;
    this.delegate = '';
    this.landmarks = null;      // 第一個人
    this.people = [];           // 所有人
    this.poses = 1;
    this.lastTime = -1;
    this.lastStamp = 0;
    this.fps = 0;
    this.cost = 0;
    this.failures = 0;
    this.samples = [];
  }

  // 先要鏡頭權限（必須在點擊當下呼叫，Safari 才會跳詢問）
  // wide：雙人用，左右要裝得下兩個人
  async openCamera(wide = this.poses > 1) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw Object.assign(new Error('no camera api'), { name: window.isSecureContext ? 'NotSupported' : 'Insecure' });
    }
    this.closeCamera();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: wide ? 1280 : 640 }, height: { ideal: wide ? 720 : 480 }, frameRate: { ideal: 30, max: 60 } },
    });
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play();
  }

  closeCamera() {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.landmarks = null; this.people = [];
  }

  // iPad 切到背景再回來，鏡頭常被系統收走
  get alive() {
    const t = this.stream?.getVideoTracks()[0];
    return !!t && t.readyState === 'live' && !t.muted;
  }

  async setPoses(n) {
    if (n === this.poses) return;
    this.poses = n; this.samples = [];
    await this.landmarker?.setOptions({ numPoses: n });
  }

  async loadModel(onProgress, preferred = 'GPU') {
    if (this.landmarker) return;
    this.modelData ||= await fetchWithProgress(MODEL, onProgress);
    this.fileset ||= await FilesetResolver.forVisionTasks(WASM);
    try {
      await this.create(preferred);
    } catch (e) {
      if (preferred === 'CPU') throw e;
      console.warn('GPU 模式無法啟動，改用 CPU', e);
      await this.create('CPU');
    }
  }

  async create(delegate) {
    this.landmarker?.close();
    this.landmarker = null;
    this.landmarker = await PoseLandmarker.createFromOptions(this.fileset, {
      baseOptions: { modelAssetBuffer: this.modelData.slice(), delegate },
      runningMode: 'VIDEO', numPoses: this.poses,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    this.delegate = delegate;
    this.samples = [];
  }

  // 有新影格才運算；回傳 true 代表 landmarks 已更新
  poll(now) {
    const v = this.video;
    if (!this.landmarker || v.readyState < 2 || !v.videoWidth || v.currentTime === this.lastTime) return false;
    this.lastTime = v.currentTime;
    const stamp = Math.max(now, this.lastStamp + 1);
    try {
      const t0 = performance.now();
      this.people = this.landmarker.detectForVideo(v, stamp).landmarks;
      this.landmarks = this.people[0] || null;
      const ms = performance.now() - t0;
      this.cost += (ms - this.cost) * 0.1;
      this.failures = 0;
      // 有些裝置的 GPU 模式反而慢：略過暖機後取樣，太慢就換 CPU 試一次
      if (this.delegate === 'GPU' && this.samples.push(ms) === 16) {
        const mid = this.samples.slice(6).sort((a, b) => a - b)[5];
        if (mid > 70 * this.poses) this.create('CPU').catch(e => console.error(e));
      }
    } catch (e) {
      console.error(e);
      if (++this.failures === 5 && this.delegate === 'GPU') {
        this.create('CPU').catch(err => console.error(err));
      }
      return false;
    }
    if (this.lastStamp) this.fps += (1000 / (stamp - this.lastStamp) - this.fps) * 0.05;
    this.lastStamp = stamp;
    return true;
  }

  get aspect() { return this.video.videoWidth / Math.max(1, this.video.videoHeight); }
}

async function fetchWithProgress(url, onProgress) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('模型下載失敗 ' + r.status);
  const total = 5777746, parts = [];
  if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const reader = r.body.getReader();
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    onProgress?.(Math.min(1, got / total));
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
