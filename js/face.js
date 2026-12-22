// 從照片裡找出人臉，轉正、裁好，變成可以貼到拳手頭上的貼圖。全部在裝置上算，照片不會送出去。
import { FilesetResolver, FaceLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';

const MODEL = new URL('../models/face_landmarker.task', import.meta.url).href;
const WASM = new URL('../vendor/mediapipe/wasm', import.meta.url).href;
export const W = 320, H = 400;                       // 裁好的臉，剛好塞滿整張
const PAD = 0.03, EYE_R = 33, EYE_L = 263, NOSE = 1, SIDE_R = 234, SIDE_L = 454;
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const SKIN = [50, 280, 151, 205, 425];               // 兩頰和額頭，取膚色用

// ---------- 純計算 ----------
// pts：臉的特徵點（像素座標）。回傳怎麼把臉轉正、放進 W×H
export function faceBox(pts) {
  const a = Math.atan2(pts[EYE_L].y - pts[EYE_R].y, pts[EYE_L].x - pts[EYE_R].x), c = Math.cos(a), s = Math.sin(a);
  const rot = OVAL.map(i => ({ x: pts[i].x * c + pts[i].y * s, y: -pts[i].x * s + pts[i].y * c }));
  const xs = rot.map(p => p.x), ys = rot.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  const kx = W * (1 - PAD * 2) / w, ky = H * (1 - PAD * 2) / h;
  const q = pts[NOSE], n = q.x * c + q.y * s, r = pts[SIDE_R].x * c + pts[SIDE_R].y * s, l = pts[SIDE_L].x * c + pts[SIDE_L].y * s;
  return {
    angle: a, w, h, ratio: h / w,
    // canvas 的 transform：先轉正再縮放
    matrix: [c * kx, -s * ky, s * kx, c * ky, W * PAD - x0 * kx, H * PAD - y0 * ky],
    oval: rot.map(p => [+(((p.x - x0) * kx + W * PAD) / W).toFixed(4), +(((p.y - y0) * ky + H * PAD) / H).toFixed(4)]),
    side: Math.abs((n - r) / ((l - r) || 1) - 0.5) * 2,          // 0 正面，1 完全側面
  };
}

// 從中心往外看，(x, y) 在輪廓的幾成位置。1 = 剛好在邊上
export function ovalRadius(oval, x, y) {
  const dx = x - 0.5, dy = y - 0.5;
  if (Math.abs(dx) + Math.abs(dy) < 1e-6) return 0;
  for (let i = 0; i < oval.length; i++) {
    const ax = oval[i][0] - 0.5, ay = oval[i][1] - 0.5, b = oval[(i + 1) % oval.length], ex = b[0] - 0.5 - ax, ey = b[1] - 0.5 - ay;
    const d = dx * ey - dy * ex; if (Math.abs(d) < 1e-9) continue;
    const t = (ax * ey - ay * ex) / d, u = (ax * dy - ay * dx) / d;
    if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) return 1 / t;
  }
  return 2;
}

// 同一張臉在不同切塊裡會重複找到，留大的
export function dedupe(faces) {
  const keep = [];
  for (const f of [...faces].sort((a, b) => b.box.w - a.box.w)) if (!keep.some(k => Math.hypot(k.cx - f.cx, k.cy - f.cy) < k.box.w * 0.6)) keep.push(f);
  return keep;
}

// ---------- 找臉 ----------
let model;
const loadModel = () => (model ||= (async () => {
  const files = await FilesetResolver.forVisionTasks(WASM);
  return FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 6, minFaceDetectionConfidence: 0.5 });
})().catch(e => { model = null; throw e; }));
export function closeModel() { model?.then(m => m.close()).catch(() => {}); model = null; }

async function toCanvas(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 2600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

function detect(m, src, x, y, w, h, pad = 0) {
  const c = document.createElement('canvas'), k = Math.min(1, 900 / Math.max(w, h)), o = pad * Math.max(w, h);
  c.width = Math.round((w + o * 2) * k); c.height = Math.round((h + o * 2) * k);
  const g = c.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, x, y, w, h, o * k, o * k, w * k, h * k);
  return m.detect(c).faceLandmarks.map(l => {
    const pts = l.map(p => ({ x: p.x * c.width / k - o + x, y: p.y * c.height / k - o + y }));
    return { pts, box: faceBox(pts), cx: pts[NOSE].x, cy: pts[NOSE].y };
  });
}

// 回傳照片裡每張臉裁好的結果，由大到小
export async function findFaces(blob) {
  const src = await toCanvas(blob), m = await loadModel(), W0 = src.width, H0 = src.height;
  let found = detect(m, src, 0, 0, W0, H0);
  // 臉塞滿整張時加邊框再找；臉很小（團體照）時切塊放大找
  if (!found.length) found = detect(m, src, 0, 0, W0, H0, 0.35);
  if (Math.max(0, ...found.map(f => f.box.w)) < W0 * 0.16) for (const n of [2, 4]) {
    const s = Math.max(W0, H0) / n * 1.3, nx = Math.max(1, Math.ceil(W0 / s * 1.2)), ny = Math.max(1, Math.ceil(H0 / s * 1.2));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const w = Math.min(s, W0), h = Math.min(s, H0);
      found.push(...detect(m, src, nx > 1 ? (W0 - w) * i / (nx - 1) : 0, ny > 1 ? (H0 - h) * j / (ny - 1) : 0, w, h));
      await new Promise(r => setTimeout(r));
    }
  }
  return dedupe(found).filter(f => f.box.w >= 24).slice(0, 6).map(f => crop(src, f));
}

function crop(src, { pts, box }) {
  const g0 = src.getContext('2d'), px = [];
  for (const i of SKIN) {
    const r = Math.max(2, Math.round(box.w * 0.025)), x = Math.round(pts[i].x - r), y = Math.round(pts[i].y - r);
    if (x < 0 || y < 0 || x + r * 2 > src.width || y + r * 2 > src.height) continue;
    const d = g0.getImageData(x, y, r * 2, r * 2).data; for (let k = 0; k < d.length; k += 4) px.push([d[k], d[k + 1], d[k + 2]]);
  }
  px.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
  const skin = px.length ? px[px.length >> 1] : [214, 160, 124];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.fillStyle = `rgb(${skin})`; g.fillRect(0, 0, W, H);
  g.imageSmoothingQuality = 'high'; g.setTransform(...box.matrix); g.drawImage(src, 0, 0);
  return { src: c.toDataURL('image/jpeg', 0.86), oval: box.oval, ratio: +box.ratio.toFixed(3), skin: (skin[0] << 16) | (skin[1] << 8) | skin[2], side: +box.side.toFixed(2) };
}

// 沿著臉的輪廓淡出，邊緣才不會像貼紙
export async function faceCanvas(pic) {
  const img = new Image(); img.src = pic.src; await img.decode();
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H), a = d.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const q = Math.max(0, Math.min(1, (0.985 - ovalRadius(pic.oval, (x + 0.5) / W, (y + 0.5) / H)) / 0.13));
    a[(y * W + x) * 4 + 3] = 255 * q * q * (3 - 2 * q);
  }
  g.putImageData(d, 0, 0);
  return c;
}
