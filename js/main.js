import { Tracker } from './tracker.js';
import { PoseInterpreter, TUNING } from './gestures.js';
import { Fight, OPPONENTS, REST_TIME, isKick } from './fight.js';
import { Drill } from './drill.js';
import { StreetGame, START_TIME } from './street.js';
import { ANIMALS } from './animals.js';
import { Duel, DUEL_REST } from './duel.js';
import { RemoteDuel, VERSION, snapshot, readInput, readPunch } from './online.js';
import { Room, newCode, codeFrom, linkFor } from './net.js';
import { Talk } from './talk.js';
import { PlayerSlots } from './players.js';
import { Arena } from './scene.js';
import { VENUES } from './venues.js';
import * as THREE from '../vendor/three/three.module.js';
import { findFaces, faceCanvas, closeModel } from './face.js';
import { Sound } from './audio.js';
import { Voice } from './voice.js';
import { Taunts, speaker, holdFor, IDLE } from './taunts.js';

const $ = id => document.getElementById(id);
const body = document.body;
const PRACTICE_KEYS = { KeyF: ['L', 'straight'], KeyJ: ['R', 'straight'], KeyD: ['L', 'hook'], KeyK: ['R', 'hook'], KeyS: ['L', 'upper'], KeyL: ['R', 'upper'], KeyV: ['L', 'front'], KeyN: ['R', 'front'] };
const HOLD_KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', Space: 'guard' };

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('lf.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('lf.' + k, JSON.stringify(v)); } catch { /* 私密瀏覽時存不了，不影響遊玩 */ } },
};

// 地板和特效的字是畫在貼圖上的，要先等字體
await Promise.race([document.fonts.load('900 40px "LF Display"', '拳'), new Promise(r => setTimeout(r, 2500))]).catch(() => {});

const sound = new Sound(), voice = new Voice(), taunts = new Taunts();
const tracker = new Tracker($('video'));
const pose = new PoseInterpreter(), pose2 = new PoseInterpreter(), slots = new PlayerSlots();
const arena = new Arena($('gl'));

let screen = 'menu', game = null, source = 'camera', want = 'fight';
let picked = Math.max(0, OPPONENTS.findIndex(o => o.id === store.get('foe', 'kun')));
let wins = store.get('wins', {});
let paused = false, countdown = null, lostFor = 0, seenFor = 0, dwell = 0, last = null, last2 = null, slow = 0;
const TAUNT_TEXT = { voice: '語音和文字', text: '只有文字', off: '關' };
let tauntMode = Object.hasOwn(TAUNT_TEXT, store.get('taunt', 'voice')) ? store.get('taunt', 'voice') : 'voice';
let panelMain = null, panelAlt = null, panelRaise = false, handWasDown = false;
const held = new Set(), duoHeld = [new Set(), new Set()];
// 目前鏡頭前應該要有的人
const players = () => want === 'duel' ? [last, last2] : [last];
const fresh = (o, ms) => o?.tracked && performance.now() - o.t < ms;

function show(name) {
  screen = name;
  body.dataset.screen = name;
  arena.menu = name === 'menu' || (name === 'setup');
}

// ---------- 主選單 ----------
function drawPicker() {
  $('picker').replaceChildren(...OPPONENTS.map((o, i) => {
    const b = document.createElement('button');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', i === picked);
    const lv = [1, 2, 3, 4, 5].map(n => `<i class="${n <= o.level ? 'on' : ''}"></i>`).join('');
    b.innerHTML = `${o.name}<small>${wins[o.id] ? '已擊敗' : o.tag}</small><span class="lv" aria-label="難度 ${o.level}">${lv}</span>`;
    b.onclick = () => { sound.unlock(); picked = i; store.set('foe', o.id); drawPicker(); dress(); if (body.classList.contains('face-edit')) drawFaces(); if (net) { net.say({ t: 'who', who: o.id }); drawNet(); } };
    return b;
  }));
  $('blurb').textContent = OPPONENTS[picked].blurb;
}

// ---------- 照片換臉 ----------
let pics = store.get('pics', []), faceOf = store.get('faceOf', {});      // pics：裁好的臉；faceOf：哪位對手用哪張
const faces = new Map();                                                 // 編號 → { canvas, texture, ratio, skin }
const saveFaces = () => { store.set('pics', pics); store.set('faceOf', faceOf); };
async function loadFace(p) {
  const canvas = await faceCanvas(p), texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  faces.set(p.id, { canvas, texture, ratio: p.ratio, skin: p.skin });
}
// 讓第 i 位對手上場，有貼照片就換上那張臉和膚色
function dress(i = picked) {
  const o = OPPONENTS[i], face = faces.get(faceOf[o.id]);
  arena.setOpponent(face ? { ...o, look: { ...o.look, skin: face.skin, face } } : o);
}
const faceMsg = t => ($('face-msg').textContent = t);
function drawFaces() {
  const id = OPPONENTS[picked].id, now = faces.has(faceOf[id]) ? faceOf[id] : '';
  const cell = (pid, inner, label) => {
    const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', pid === now); b.setAttribute('aria-label', label); b.append(inner);
    b.onclick = () => { if (pid) faceOf[id] = pid; else delete faceOf[id]; saveFaces(); dress(); drawFaces(); faceMsg(pid ? `${OPPONENTS[picked].name}換上這張臉了` : '換回原本的臉'); };
    return b;
  };
  $('face-list').replaceChildren(cell('', '原本', '原本的臉'), ...pics.filter(p => faces.has(p.id)).map((p, i) => {
    const c = document.createElement('canvas'); c.width = 160; c.height = 200; c.getContext('2d').drawImage(faces.get(p.id).canvas, 0, 0, 160, 200);
    return cell(p.id, c, `第 ${i + 1} 張臉`);
  }));
  $('face-all').hidden = $('face-del').hidden = !now;
}
function openFaces(on) {
  body.classList.toggle('face-edit', on); arena.closeup = on;
  if (on) { drawFaces(); faceMsg('選一張看得到正面的照片，會自動抓出臉。'); } else closeModel();
}
let faceBusy = false;
async function addPhoto(blob) {
  if (faceBusy) return;
  faceBusy = true; body.classList.add('busy'); faceMsg('正在找臉');
  try {
    const found = await findFaces(blob);
    if (!found.length) return faceMsg('這張找不到臉。換一張正面、亮一點、臉大一點的照片。');
    for (const [i, f] of found.entries()) { f.id = Date.now().toString(36) + i; await loadFace(f); }
    pics = [...found, ...pics];
    for (const old of pics.splice(10)) dropFace(old.id);                 // 最多留十張，舊的先丟
    faceOf[OPPONENTS[picked].id] = found[0].id;
    saveFaces(); dress(); drawFaces();
    const saved = store.get('pics', []).length === pics.length;
    faceMsg(found.length > 1 ? `找到 ${found.length} 張臉，點選要用哪一張。` : found[0].side > 0.55 ? '貼好了。這張有點側面，正面的照片會更像。' : '貼好了，右邊就是成果。');
    if (!saved) faceMsg('貼好了，但這台裝置存不下，關掉後要重新貼。');
  } catch (e) {
    console.warn(e); faceMsg('這張照片打不開，換一張試試。');
  } finally { faceBusy = false; body.classList.remove('busy'); }
}
function dropFace(id) {
  faces.get(id)?.texture.dispose(); faces.delete(id);
  for (const k of Object.keys(faceOf)) if (faceOf[k] === id) delete faceOf[k];
}

function toMenu() {
  hushTaunt();
  game = null; paused = false; countdown = null;
  tracker.closeCamera();
  releaseWake();
  body.classList.remove('camera', 'live', 'seen', 'touch', 'drill', 'street-mode', 'duo-mode', 'online');
  arena.leaveStreet(); arena.leaveDuel();
  dress();
  arena.playerDown = false;
  arena.input = { lean: 0, duck: 0, guard: false, hands: null };
  drawPicker();
  show('menu');
}

// ---------- 開始流程 ----------
async function begin(mode, src) {
  want = mode; source = src;
  const duo = mode === 'duel';
  body.classList.toggle('duo-mode', duo); body.classList.toggle('online', mode === 'online'); body.classList.remove('seen');
  sound.unlock(); voice.unlock();
  if (src === 'touch') { body.classList.add('touch'); return go(); }
  show('setup');
  setupMsg('正在打開鏡頭', 0);
  try {
    const camera = tracker.openCamera(duo);      // 要在點擊當下呼叫
    await camera;
    if (screen !== 'setup') return tracker.closeCamera();
    body.classList.add('camera');
    setupMsg('正在載入動作辨識', 0);
    await tracker.loadModel(p => screen === 'setup' && setupMsg('正在載入動作辨識', p));
    await tracker.setPoses(duo ? 2 : 1);
    if (screen !== 'setup') return;
    body.classList.add('live');
    pose.k.far = pose2.k.far = duo ? 0.05 : TUNING.far;      // 兩個人入鏡要站遠一點
    pose.reset(); pose2.reset(); slots.reset(); last = last2 = null;
    keepAwake();
  } catch (e) {
    console.error(e);
    if (screen === 'setup') cameraProblem(e);
  }
}

// 就位了：連線對打要等朋友也好，其他模式直接開始
function go() { if (want === 'online') netReady(); else launch(); }

function setupMsg(text, p) { $('setup-msg').textContent = text; $('setup-bar').style.width = Math.min(1, p) * 100 + '%'; }

function cameraProblem(e) {
  const [t, m] = {
    NotAllowedError: ['鏡頭沒有開放', '請點網址列的頁面選單，打開「網站設定」，把相機改成「允許」，再試一次。'],
    NotFoundError: ['找不到鏡頭', '這台裝置沒有可用的鏡頭。可以先用觸控玩。'],
    NotReadableError: ['鏡頭被占用', '有其他 App 正在用鏡頭。把它關掉後再試一次。'],
    Insecure: ['需要安全連線', '瀏覽器只允許 https 網址使用鏡頭。請改用 https 開啟這個頁面。'],
    NotSupported: ['瀏覽器不支援', '請用 Safari 開啟，並把 iPadOS 更新到最新版。'],
  }[e.name] || ['動作辨識載入失敗', '請確認網路連線後再試一次。第一次開啟需要下載約 20 MB。'];
  panel({ title: t, text: m, main: ['再試一次', () => begin(want, 'camera')], alt: ['用觸控玩', () => { control = 'touch'; drawControl(); tracker.closeCamera(); body.classList.remove('camera'); begin(want, 'touch'); }] });
}

function setupGuide(o) {
  if (o.events.some(e => e.kind === 'calibrated')) { sound.good(); return go(); }
  const msg = { none: '讓鏡頭看到你的上半身', far: '太遠了，往前一步', near: '太近了，往後退', high: '頭快出鏡了，後退一點' }[o.hint];
  body.classList.toggle('seen', o.tracked);      // 看到人就收起說明，別擋住畫面
  $('legs').textContent = o.tracked ? (o.legs ? '看得到膝蓋，可以踢腿' : '還看不到膝蓋，再後退才能踢腿') : '';
  $('legs').classList.toggle('ok', o.legs);
  setupMsg(msg || (o.calibration > 0 ? '很好，保持不動' : '雙拳舉到下巴旁邊'), o.calibration);
}

// 兩個人都就位才開始；先好的那位可以先等著
function duoGuide(os) {
  const done = [pose.calibrated, pose2.calibrated];
  if (os.some(o => o.events.some(e => e.kind === 'calibrated'))) sound.good();
  if (done[0] && done[1]) return launch();
  body.classList.toggle('seen', os.every(o => o.tracked));
  document.querySelectorAll('#ready p').forEach((p, i) => {
    const o = os[i], msg = { none: '還沒看到人', far: '往前一步', near: '往後退', high: '頭出鏡了，後退' }[o.hint];
    p.classList.toggle('ok', done[i]);
    const text = done[i] ? '準備好了' : msg || (o.calibration > 0 ? '保持不動' : '雙拳舉到下巴旁');
    if (p.lastElementChild.textContent !== text) p.lastElementChild.textContent = text;
  });
  const p = os.map((o, i) => done[i] ? 1 : o.calibration);
  setupMsg(tracker.aspect < 1 ? '請把 iPad 橫放' : done[0] || done[1] ? '等另一位就位' : '兩個人都要入鏡', (p[0] + p[1]) / 2);
}

function launch() {
  hushTaunt(); taunts.reset();
  const drill = want === 'drill', zoo = want === 'zoo', street = zoo || want === 'street', duo = want === 'duel', online = want === 'online';
  body.classList.toggle('drill', drill);
  body.classList.toggle('street-mode', street);
  game = drill ? new Drill() : street ? new StreetGame(zoo ? { cast: ANIMALS } : {}) : duo ? new Duel() : online ? (net.host ? new Duel() : new RemoteDuel(net.say)) : new Fight(OPPONENTS[picked]);
  if (street) arena.enterStreet(game); else arena.leaveStreet();
  arena.leaveDuel(); dress(drill ? 0 : online ? net.foe : picked); if (online) arena.setVenue(net.venue); if (duo) { arena.setVenue(duelVenue()); arena.enterDuel(game); }
  arena.playerDown = false;
  $('lesson').hidden = !drill;
  $('pads').hidden = source !== 'touch' || duo; $('duo-pads').hidden = source !== 'touch' || !duo;
  $('downs-me').innerHTML = $('downs').innerHTML = '';
  $('me-name').textContent = street ? '分數' : duo ? '1P' : '你';
  $('foe-name').textContent = street ? '打飛' : duo ? '2P' : online ? '朋友' : OPPONENTS[picked].name;
  if (street) $('round').textContent = '剩餘秒數';
  $('cue').hidden = true; $('combo').classList.remove('on');
  paused = false; lostFor = 0;
  if (drill) drawLesson();
  show('hud');
  startCount();
}

// 雙人對打每場換一個地方
function duelVenue() {
  const all = Object.keys(VENUES).filter(k => k !== arena.lastDuel);
  return (arena.lastDuel = all[Math.floor(Math.random() * all.length)]);
}

function startCount() { countdown = { t: 0, n: 4 }; }

// ---------- 面板 ----------
function panel({ title, text = '', stats = [], main, alt, raise = false, hint = '' }) {
  if (paused) hushTaunt();
  $('panel-title').textContent = title; $('panel-text').textContent = text;
  $('panel-stats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('panel-main').lastElementChild.textContent = main[0]; panelMain = main[1];
  $('panel-alt').hidden = !alt; if (alt) { $('panel-alt').textContent = alt[0]; panelAlt = alt[1]; }
  panelRaise = raise && source === 'camera'; dwell = 0; handWasDown = false; $('dwell').style.transform = '';
  $('panel-hint').textContent = panelRaise ? '不用走過來：單手高舉過頭 1.5 秒，就等於按下按鈕。' : hint;
  show('panel');
}

function pause() {
  if (!game || paused || screen !== 'hud' || ['rest', 'over'].includes(game.phase)) return;
  paused = true; tellPause(true);
  panel({ title: '暫停', text: '喘口氣，喝點水。', main: ['繼續', resume], alt: ['離開', quit], raise: true });
}
function resume() {
  if (paused === true || paused === 'lost') tellPause(false);
  if (want === 'online' && net?.foePaused) return foePause();
  paused = false; lostFor = 0; show('hud'); startCount();
}

function streetResults() {
  const zoo = want === 'zoo', key = zoo ? 'zoo' : 'street', s = game.stats, best = store.get(key, 0), top = game.score > best;
  if (top) store.set(key, game.score);
  panel({
    title: top ? '新紀錄' : '時間到', text: `${game.score.toLocaleString()} 分。${top ? '' : `最高紀錄 ${best.toLocaleString()} 分。`}被打飛的${zoo ? '動物' : '路人'}都平安落地了。`,
    stats: [['打飛', s.ko + (zoo ? ' 隻' : ' 人')], ['最長連飛', s.bestChain], ['飛最遠', s.far + ' 公尺'], ['走了', Math.round(game.walked) + ' 公尺'], ['出拳', s.thrown - s.kicks], ['踢腿', s.kicks]],
    main: ['再走一次', launch], alt: ['回選單', toMenu], raise: true,
  });
}

function duelResults({ winner, by }) {
  const [a, b] = game.fighters.map(f => f.stats);
  const row = (k, f) => [k, `${f(a)}<small> 比 </small>${f(b)}`];
  panel({
    title: winner < 0 ? '平手' : `${winner + 1}P 獲勝`,
    text: { ko: '擊倒獲勝，對手沒能在十秒內站起來。', tko: '擊倒對手三次，裁判終止比賽。', points: winner < 0 ? '打滿三回合，不分上下。' : '打滿三回合，判定獲勝。' }[by] + '下面左邊是 1P，右邊是 2P。',
    stats: [row('出拳', s => s.thrown - s.kicks), row('踢腿', s => s.kicks), row('命中', s => s.landed), row('最長連擊', s => s.bestCombo), row('閃過', s => s.dodged), row('擋下', s => s.blocked)],
    main: ['再打一場', launch], alt: ['回選單', toMenu], raise: true,
  });
}

function results(e) {
  if (want === 'online') return onlineResults(e);
  if (game instanceof Duel) return duelResults(e);
  if (game instanceof StreetGame) return streetResults();
  const s = game.stats, win = e.result === 'win', opp = game.opp;
  if (win) { wins = { ...wins, [opp.id]: (wins[opp.id] || 0) + 1 }; store.set('wins', wins); }
  const next = win && picked < OPPONENTS.length - 1;
  const how = { ko: win ? '擊倒獲勝' : '沒能在十秒內站起來', tko: '被擊倒三次，裁判終止比賽', points: win ? '打滿三回合，判定獲勝' : '打滿三回合，判定落敗' }[e.by];
  panel({
    title: win ? '你贏了' : '再練練', text: `對上${opp.name}：${how}。`,
    stats: [['出拳', s.thrown - s.kicks], ['踢腿', s.kicks], ['命中', s.thrown ? Math.round(s.landed / s.thrown * 100) + '%' : '0%'], ['最長連擊', s.bestCombo], ['閃過', s.dodged], ['擋下', s.blocked]],
    main: next ? ['挑戰下一位', () => { picked++; store.set('foe', OPPONENTS[picked].id); launch(); }] : ['再打一場', launch],
    alt: ['回選單', toMenu], raise: true,
  });
}

// ---------- 連線對打 ----------
// net：host 是不是房主；foe 朋友選的角色；gid 目前這場的編號；mine / foeReady 準備好了沒
let net = null;
const NET_TEXT = {
  start: '正在準備連結', waiting: '把連結傳給朋友，他點開就會連進來。', searching: '正在找你的朋友。他要留在遊戲畫面才找得到。',
  lost: '連線斷了，正在重新連線。', blocked: '兩邊的網路連不起來，還在試。換成同一個 Wi‑Fi，或其中一人改用手機熱點。',
  offline: '連不上網路，正在重試。', full: '這個房間已經有兩個人了。請朋友重新開一個連結。', unsupported: '這個瀏覽器不能連線對打，請用 Safari 開。', old: '兩邊的遊戲版本不同，都重新整理一次再試。',
};
function openNet(code) {
  body.classList.remove('face-edit'); arena.closeup = false;
  const host = !code; code ||= newCode();
  const n = net = { host, code, foe: null, gid: '', venue: 'night', mine: false, foeReady: false, foePaused: false, skips: [false, false], sentAt: 0, say: m => n.room.send(m), state: 'start' };
  n.room = new Room(code, host, { onState: s => net === n && onNetState(s), onMessage: m => net === n && onNet(m) });
  n.talk = new Talk({ send: n.say, config: () => n.room.config, play: playFriend, onChange: () => net === n && onTalk() });
  body.classList.add('net-edit'); keepAwake(); drawNet(); drawMic();
}
function closeNet() {
  net?.talk.close(); sound.duck(false); net?.say({ t: 'bye' }); net?.room.close(); net = null;
  body.classList.remove('net-edit'); releaseWake();
  if (location.hash) history.replaceState(null, '', location.pathname);
}

// ---------- 麥克風 ----------
// 沒開麥的人，瀏覽器可能要他先點一下畫面才肯播聲音
function playFriend(stream) {
  const a = $('friend-voice'); a.srcObject = stream;
  if (stream) a.play().catch(e => { if (e.name === 'NotAllowedError') micSay('朋友在講話，點一下畫面就聽得到'); });
}
addEventListener('pointerup', () => { const a = $('friend-voice'); if (a.srcObject && a.paused) a.play().catch(() => {}); });
const micSay = t => { if (screen === 'menu') $('net-msg').textContent = t; else note(t, 1.8); };
function drawMic() {
  const on = !!net?.talk.on;
  $('net-mic').textContent = '麥克風：' + (on ? '開' : '關');
  for (const id of ['net-mic', 'btn-mic']) $(id).setAttribute('aria-pressed', on);
}
let heard = false;
function onTalk() {
  drawMic(); drawNet(); sound.duck(net.talk.hearing);
  if (net.talk.hearing !== heard) { heard = net.talk.hearing; if (net.state === 'open') micSay(heard ? '朋友開麥克風了' : '朋友關麥克風了'); }
}
async function toggleMic() {
  sound.unlock();
  const talk = net?.talk;
  if (!talk || talk.busy) return;
  if (talk.on) { talk.stop(); return micSay('麥克風關了'); }
  try {
    await talk.start(); sound.unlock();
    if (net?.talk === talk && talk.on) micSay(net.state === 'open' ? '麥克風開了，直接講話' : '麥克風開了，連上就能講話');
  } catch (e) {
    console.warn(e);
    if (net?.talk === talk) micSay({ NotAllowedError: '麥克風沒有開放，請到網站設定改成允許', NotFoundError: '這台裝置找不到麥克風', NotSupported: '這個瀏覽器不能用麥克風' }[e.name] || '麥克風打不開，再試一次');
  }
}

function drawNet() {
  if (!net) return;
  const on = net.state === 'open', foe = net.foe !== null;
  $('net-msg').textContent = on ? (!foe ? '連上了' : net.foeReady ? '朋友準備好了，就等你。' : '連上了！選好角色，按準備。') : NET_TEXT[net.state];
  $('net-me').textContent = OPPONENTS[picked].name; $('net-foe').textContent = foe ? OPPONENTS[net.foe].name : '還沒來';
  $('net-foe').parentElement.classList.toggle('ok', foe);
  $('net-share').hidden = $('net-copy').hidden = !net.host || on; $('net-ready').hidden = !on || !foe;
}
function onNetState(s) {
  if (s === 'open') net.left = false;
  net.state = s === 'lost' && net.left ? (net.host ? 'waiting' : 'searching') : s;
  net.talk.link(s === 'open');
  if (s === 'open') net.say({ t: 'hello', v: VERSION, who: OPPONENTS[picked].id, g: net.gid });
  if (s === 'lost') {
    net.foe = game ? net.foe : null; net.foeReady = net.foePaused = false;
    if (game && game.phase !== 'over') { paused = 'net'; panel({ title: '連線斷了', text: '正在重新連線，連上會自動繼續。', main: ['離開', quit] }); }
  }
  drawNet();
}
function onNet(m) {
  const foe = OPPONENTS.findIndex(o => o.id === m.who);
  switch (m.t) {
    case 'hello':
      if (m.v !== VERSION) { net.state = 'old'; net.foe = null; if (game) toLobby(); return drawNet(); }
      net.foe = Math.max(0, foe); sound.good();
      if (net.mine) net.say({ t: 'ready', on: true });
      if (paused === 'net') { if (m.g === net.gid) resume(); else toLobby(); }
      return drawNet();
    case 'who': if (foe >= 0) net.foe = foe; return drawNet();
    case 'ready': net.foeReady = !!m.on; if (m.on && !net.mine) sound.good(); drawNet(); return maybeStart();
    case 'go': if (!net.host && net.mine && Object.hasOwn(VENUES, m.venue)) startOnline(String(m.g).slice(0, 20), m.venue); return;
    case 'p': { const p = readPunch(m); if (p && net.host && inMatch() && !paused && !countdown) game.punch(1, p); return; }
    case 'i': if (net.host && inMatch()) game.fighters[1].input = readInput(m); return;
    case 's': if (!net.host && inMatch()) game.receive(m); return;
    case 'pause':
      net.foePaused = !!m.on;
      if (m.on && inMatch() && screen === 'hud' && !paused) foePause(); else if (!m.on && paused === 'foe') resume();
      return;
    case 'mic': return void net.talk.receive(m);
    case 'skip': net.skips[1] = true; return trySkip();
    case 'lobby': net.foeReady = net.foePaused = false; if (inMatch() || net.mine) { friendLeft('朋友回到等待室了'); } return drawNet();
    case 'bye': net.left = true; net.state = net.host ? 'waiting' : 'searching'; net.foe = null; net.foeReady = net.foePaused = false; if (inMatch() || net.mine) friendLeft('朋友離開了'); return drawNet();
  }
}
const inMatch = () => want === 'online' && game instanceof Duel;
const tellPause = on => { if (want === 'online') net?.say({ t: 'pause', on }); };
function foePause() { paused = 'foe'; panel({ title: '朋友暫停了', text: '等他回來，比賽會自動繼續。', main: ['離開', quit] }); }
function friendLeft(title) { net.mine = false; paused = true; panel({ title, text: '可以回等待室再約一場。', main: ['回等待室', () => toLobby()] }); }

function netReady() {
  if (!net) return toMenu();
  net.mine = true; net.say({ t: 'ready', on: true });
  panel({ title: '準備好了', text: '等朋友就位，兩邊都好了就自動開打。', main: ['離開', quit] });
  maybeStart();
}
function maybeStart() {
  if (!net.host || !net.mine || !net.foeReady || !net.room.open || net.foe === null) return;
  const venue = duelVenue(), g = newCode();
  net.say({ t: 'go', g, venue }); startOnline(g, venue);
}
function startOnline(gid, venue) { Object.assign(net, { gid, venue, mine: false, foeReady: false, foePaused: false, skips: [false, false] }); want = 'online'; launch(); }
function toLobby() {
  const told = net && (net.mine || inMatch() || screen === 'setup');
  if (net) net.mine = net.foeReady = false, net.gid = '';
  want = 'fight'; toMenu(); if (!net) return;
  body.classList.add('net-edit'); keepAwake(); if (told) net.say({ t: 'lobby' }); drawNet();
}
function quit() { if (want === 'online' && net) toLobby(); else toMenu(); }
function netSkip() { if (net.skips[0]) return; net.skips[0] = true; net.say({ t: 'skip' }); $('panel-main').lastElementChild.textContent = '等朋友'; panelRaise = false; trySkip(); }
function trySkip() { if (net.host && inMatch() && net.skips[0] && net.skips[1]) game.nextRound(); }

function syncGuest(events, now) {
  game.lag[1] = Math.min(0.2, net.room.rtt / 1000);
  if (!events.length && now - net.sentAt < 40) return;
  net.sentAt = now; net.say(snapshot(game, events));
}

// 朋友的動作 → 對面那個拳手
function friendPose() {
  const f = game.fighters[1], a = f.act, i = f.input, over = game.phase === 'over', down = game.phase === 'down' ? game.downed === 1 : over && game.result.winner === 0 && game.result.by !== 'points';
  const act = a && { move: isKick(a.type) ? 'kick' : { straight: 'cross', hook: 'hook', upper: 'upper' }[a.type], side: a.side === 'L' ? 1 : -1, stage: 'strike', t: a.t, windup: 0.5 };
  const lim = (v, lo, hi) => Math.max(lo, Math.min(hi, v || 0));
  return [act, { guard: game.guarding(1), stunned: game.stunned(1), down, cheer: over && game.result.winner === 1, lean: down ? 0 : lim(i.lean, -1.6, 1.6), duck: down ? 0 : lim(i.duck, 0, 1.6), hands: over ? null : i.hands }];
}

function onOnline(e) {
  const me = e.who === 0, s = e.side === 'L' ? 1 : -1;
  switch (e.kind) {
    case 'bell': net.skips = [false, false]; if (!paused) show('hud'); sound.bell(2); shout('開打', 0.9); arena.cheer(0.7); if (e.round === 1) note(VENUES[arena.venueId].name, 2); break;
    case 'air': if (me) arena.throwPunch(e.side, e.type); break;
    case 'throw': sound.whoosh(); if (me) { arena.throwPunch(e.side, e.type); if (e.tired) note('體力不足，先防守'); } break;
    case 'hit':
      if (isKick(e.type)) sound.kick(); else if (me) sound.hit(e.counter || e.open || e.type === 'upper'); else sound.hurt();
      if (!me) { arena.onHurt({ side: s, heavy: true }, false); $('combo').classList.remove('on'); break; }
      arena.onHit({ ...e, stun: e.open }); if (e.counter) note('反擊', 0.6);
      if (e.combo > 1) { $('combo').firstElementChild.textContent = e.combo; $('combo').classList.add('on'); }
      break;
    case 'guarded': sound.block(); if (me) { arena.onOppBlock(e); note('被防住了，用腳踢', 0.8); } else { arena.onHurt({ side: s }, true); note('防住了', 0.6); } break;
    case 'dodged': sound.dodge(); arena.cheer(0.5); note(me ? '閃過！快反擊' : '被閃過了', 1); break;
    case 'broken': sound.hurt(); arena.cheer(1); note(me ? '防守被打破' : '破防了！快打', 1.4); break;
    case 'down': sound.bell(1); arena.cheer(1.4); shout(me ? '倒地' : e.final ? '擊倒' : '倒地', 1.1); if (me) arena.playerDown = true; $('combo').classList.remove('on'); break;
    case 'count': sound.count(); shout(e.n, 0.85); if (me && e.n === 1) note(`快出拳！打 ${game.fighters[0].getUp} 下站起來`, 2.2); break;
    case 'getUp': if (me) { sound.whoosh(); note(e.left ? `再 ${e.left} 拳站起來` : '站起來了', 1.2); } break;
    case 'up': sound.good(); if (me) arena.playerDown = false; else note('他站起來了', 1.2); break;
    case 'roundEnd': sound.bell(3); break;
    case 'over': {
      const g = game; sound.bell(3); arena.cheer(1.4);
      setTimeout(() => { if (game === g && screen === 'hud') { if (e.winner === 1) sound.lose(); else sound.win(); results(e); } }, 1600);
    }
  }
}

function onlineResults({ winner, by }) {
  const [a, b] = game.fighters.map(f => f.stats), row = (k, f) => [k, `${f(a)}<small> 比 </small>${f(b)}`], win = winner === 0;
  panel({
    title: winner < 0 ? '平手' : win ? '你贏了' : '朋友贏了',
    text: { ko: win ? '朋友沒能在十秒內站起來。' : '你沒能在十秒內站起來。', tko: win ? '你擊倒朋友三次。' : '你被擊倒三次。', points: winner < 0 ? '打滿三回合，不分上下。' : '打滿三回合，判定分出勝負。' }[by] + '下面左邊是你，右邊是朋友。',
    stats: [row('出拳', s => s.thrown - s.kicks), row('踢腿', s => s.kicks), row('命中', s => s.landed), row('最長連擊', s => s.bestCombo), row('閃過', s => s.dodged), row('擋下', s => s.blocked)],
    main: ['再打一場', netReady], alt: ['回等待室', quit], raise: true,
  });
}

// ---------- 比賽畫面 ----------
function pop(el, text, d = 0.9) {
  el.textContent = text; el.classList.remove('pop'); void el.offsetWidth;
  el.style.setProperty('--d', d + 's'); el.classList.add('pop');
}
const shout = (t, d) => pop($('shout'), t, d), note = (t, d) => pop($('note'), t, d);

// ---------- 對手嗆聲 ----------
// 事件 → 嗆聲的時機。雙人和連線的對手是真人，讓他們自己嗆
const TAUNT_ON = { hurt: 'hurt', dodged: 'dodged', blocked: 'blocked', oppBlock: 'guard', hit: 'hit', playerDown: 'down', oppUp: 'up', meet: 'meet', ko: 'ko' };
const canTaunt = () => tauntMode !== 'off' && ['fight', 'street', 'zoo'].includes(want);
let taunter = null;                 // 泡泡現在是誰說的
function hushTaunt(owner) {
  taunts.cancel(owner);
  if (owner && taunter !== owner) return;
  taunter = null; voice.hush(); $('taunt').classList.remove('pop');
}
function tauntFor(e) {
  if (!canTaunt()) return;
  if (want === 'fight') {
    if (e.kind === 'oppDown') return hushTaunt();
    const f = game.foe, kind = e.kind === 'bell' ? (e.round === 1 ? 'start' : '') : e.kind === 'over' ? (e.result === 'win' ? 'lose' : 'win') : e.kind === 'hit' && f.hp < f.max * 0.25 ? 'low' : TAUNT_ON[e.kind];
    if (kind) taunts.on(kind, speaker(game.opp, want));
    return;
  }
  if (e.kind === 'over') return hushTaunt();
  const ped = e.ped || game.act?.ped || game.front;
  if (e.kind === 'ko') hushTaunt(ped);
  if (ped && TAUNT_ON[e.kind] && !e.ko) taunts.on(TAUNT_ON[e.kind], speaker(ped.type, want), ped);
}
function runTaunts(dt) {
  if (!canTaunt()) return;
  if (want === 'fight' && game.phase === 'fight' && !game.act && taunts.quiet > IDLE) taunts.on('idle', speaker(game.opp, want));
  const t = taunts.update(dt);
  if (!t) return;
  taunter = t.owner; pop($('taunt'), t.text, holdFor(t.text));
  if (tauntMode === 'voice' && sound.on) voice.say(t.text, t.voice);
}

const CUES = {
  guard: ['防守', 'M50 6 88 20v28c0 24-16 39-38 47C28 87 12 72 12 48V20z'],
  side: ['側閃', 'M38 20v18h24V20l34 30-34 30V62H38v18L4 50z'],
  duck: ['蹲下', 'M35 6h30v40h22L50 94 13 46h22z'],
};

function drawLesson() {
  const s = game.step; if (!s) return;
  lessonLegs = null; $('lesson-title').textContent = s.title; $('lesson-text').textContent = s.text;
  $('pips').innerHTML = Array.from({ length: s.need }, (_, i) => `<i class="${i < game.done ? 'on' : ''}"></i>`).join('');
}

const say = (who, t, d = 0.8) => pop($('say' + (who + 1)), t, d);
function onDuel(e) {
  switch (e.kind) {
    case 'bell': sound.bell(2); shout('開打', 0.9); arena.cheer(0.7); if (e.round === 1) note(VENUES[arena.venueId].name, 2); break;
    case 'throw': sound.whoosh(); if (e.tired) say(e.who, '沒力了'); break;
    case 'hit':
      if (isKick(e.type)) sound.kick(); else sound.hit(e.counter || e.open || e.type === 'upper');
      arena.onDuelHit(e, false); if (e.counter) say(e.who, '反擊'); else if (e.combo > 2) say(e.who, e.combo + ' 連擊'); break;
    case 'guarded': sound.block(); arena.onDuelHit(e, true); break;
    case 'dodged': sound.dodge(); say(e.who, '閃過'); arena.cheer(0.5); break;
    case 'broken': sound.hurt(); say(e.who, '防守被打破', 1.4); arena.cheer(1); break;
    case 'down': sound.bell(1); shout('倒地', 1.1); arena.cheer(1.4); break;
    case 'count': sound.count(); shout(e.n, 0.85); if (e.n % 3 === 1) say(e.who, '快出拳站起來', 1.8); break;
    case 'getUp': sound.whoosh(); say(e.who, e.left ? `再 ${e.left} 拳` : '站起來了'); break;
    case 'up': sound.good(); break;
    case 'roundEnd': sound.bell(3); break;
    case 'over': {
      const g = game; sound.bell(3); arena.cheer(1.4);
      setTimeout(() => { if (game === g && screen === 'hud') { sound.win(); results(e); } }, 1900);
    }
  }
}

function onEvent(e) {
  if (game instanceof Duel) return want === 'online' ? onOnline(e) : onDuel(e);
  switch (e.kind) {
    case 'bell': sound.bell(2); shout('開打', 0.9); arena.cheer(0.7); if (e.round === 1) note(VENUES[arena.venueId].name, 2); break;
    case 'throw': sound.whoosh(); arena.throwPunch(e.side, e.type); if (e.tired) note('體力不足，先防守'); break;
    case 'air': arena.throwPunch(e.side, e.type); break;
    case 'hit':
      if (game instanceof StreetGame) { if (isKick(e.type)) sound.kick(); else sound.hit(e.ko || e.type === 'upper'); arena.onStreetHit(e); if (e.broke) note('上勾拳破防！', 0.9); break; }
      if (isKick(e.type)) sound.kick(); else sound.hit(e.stun || e.counter || e.type === 'upper'); arena.onHit(e);
      if (e.combo > 1) { $('combo').firstElementChild.textContent = e.combo; $('combo').classList.add('on'); }
      if (e.counter) note('迎擊', 0.6);
      break;
    case 'stopped': note('打斷他的攻擊', 0.9); break;
    case 'streetStart': sound.bell(1); shout('出發', 0.9); note(want === 'zoo' ? '動物都跑出來了，打就對了' : '他們會一直過來，打就對了', 3); break;
    case 'ko': {
      sound.fly(); sound.cry(e.ped.type.cry); note(`${e.ped.type.name}飛了 ${e.far} 公尺`, 1.3);
      $('combo').firstElementChild.textContent = '×' + Math.min(5, e.chain); $('combo').classList.toggle('on', e.chain > 1);
      break;
    }
    case 'meet': if (e.ped.type.say) note(e.ped.type.say, 1.6); sound.cry(e.ped.type.cry); if (e.ped.type.tough) sound.warn(true); break;
    case 'oppBlock': sound.block(); arena.onOppBlock(e); if (game instanceof StreetGame) note(want === 'zoo' ? '牠擋住了，用上勾拳或踢腿' : '他擋住了，用上勾拳或踢腿', 0.8); else if (e.type === 'straight') note('被防住了，用勾拳或出腿', 0.8); break;
    case 'windup': {
      const [t, path] = CUES[e.answer], c = $('cue');
      c.hidden = false; c.className = e.answer; $('cue-text').textContent = t; $('cue-path').setAttribute('d', path);
      sound.warn(e.answer !== 'guard'); break;
    }
    case 'dodged': sound.dodge(); arena.cheer(0.6); note(e.heavy ? '破綻！快反擊' : '閃過', 1.1); break;
    case 'blocked': sound.block(); arena.onHurt(e, true); note(e.heavy ? '重拳防不住，要閃' : '防住了', 0.7); break;
    case 'hurt': sound.hurt(); arena.onHurt(e, false); if (e.lost) note(`被打到，少 ${e.lost} 秒`, 1.1); if (game instanceof Drill && game.misses > 1) note({ guard: '拳頭再靠近臉一點', side: '頭再往旁邊倒多一點', duck: '再蹲低一點' }[game.step?.id] || ''); break;
    case 'oppDown': sound.bell(1); shout(e.final ? '擊倒' : '倒地', 1.3); arena.cheer(1.4); break;
    case 'oppUp': note('他站起來了', 1.2); break;
    case 'playerDown': arena.playerDown = true; sound.hurt(); shout('倒地', 1); break;
    case 'getUp': sound.whoosh(); note(e.left ? `再 ${e.left} 拳站起來` : '站起來了', 1.2); break;
    case 'playerUp': arena.playerDown = false; sound.good(); break;
    case 'count': sound.count(); shout(e.n, 0.85); if (game.phase === 'playerDown' && e.n === 1) note(`快出拳！打 ${game.getUp} 下站起來`, 2.2); break;
    case 'roundEnd': sound.bell(3); break;
    case 'over':
      $('cue').hidden = true; sound.bell(3);
      setTimeout(() => { if (game && screen === 'hud') { (e.result === 'win' ? sound.win() : sound.lose()); results(e); } }, e.by === 'points' ? 900 : 1300);
      break;
    case 'credit': sound.tick(true); drawLesson(); break;
    case 'stepDone': sound.good(); note('學會了', 0.9); break;
    case 'step': drawLesson(); break;
    case 'drillOver':
      sound.win();
      panel({ title: '暖身完成', text: '八個動作都練過了，上場試試看。', main: ['開打', () => { want = 'fight'; launch(); }], alt: ['回選單', toMenu], raise: true });
  }
}

let lessonLegs = null;
function drawHud() {
  // 練踢腿時如果膝蓋沒入鏡，直接說該怎麼做
  if (game instanceof Drill && game.step?.id === 'kick' && source === 'camera' && last && last.legs !== lessonLegs) {
    lessonLegs = last.legs;
    $('lesson-text').textContent = last.legs ? game.step.text : '鏡頭看不到你的膝蓋，再後退一步。';
  }
  if (game instanceof Fight) {
    const { player: p, foe: f } = game;
    $('hp-me').style.width = p.hp / p.max * 100 + '%'; $('hp-foe').style.width = f.hp / f.max * 100 + '%';
    $('stamina').style.width = p.stamina + '%'; $('stamina').parentElement.classList.toggle('low', p.stamina < 25);
    const c = String(Math.max(0, Math.ceil(game.clock))), r = `第 ${game.round} 回合`;
    if ($('clock').textContent !== c) { $('clock').textContent = c; if (+c <= 5 && +c > 0 && game.phase === 'fight') sound.tick(); }
    if ($('round').textContent !== r) $('round').textContent = r;
    if ($('downs').childElementCount !== f.downs) $('downs').innerHTML = '<i></i>'.repeat(f.downs);
    if (!game.combo) $('combo').classList.remove('on');
  }
  if (game instanceof Duel) {
    const [a, b] = game.fighters, c = String(Math.max(0, Math.ceil(game.clock))), r = `第 ${game.round} 回合`;
    for (const [f, hp, st, dn] of [[a, 'hp-me', 'stamina', 'downs-me'], [b, 'hp-foe', 'stamina2', 'downs']]) {
      $(hp).style.width = f.hp + '%'; $(st).style.width = Math.max(0, f.stamina) + '%'; $(st).parentElement.classList.toggle('low', f.stamina < 25);
      if ($(dn).childElementCount !== f.downs) $(dn).innerHTML = '<i></i>'.repeat(f.downs);
    }
    if ($('clock').textContent !== c) { $('clock').textContent = c; if (+c <= 5 && +c > 0 && game.phase === 'fight') sound.tick(); }
    if ($('round').textContent !== r) $('round').textContent = r;
    return;
  }
  if (game instanceof StreetGame) {
    const c = String(Math.ceil(game.clock)), s = game.score.toLocaleString(), f = String(game.stats.ko);
    if ($('clock').textContent !== c) { $('clock').textContent = c; if (+c <= 5 && +c > 0 && +c < START_TIME) sound.tick(); }
    if ($('score').textContent !== s) $('score').textContent = s;
    if ($('flown').textContent !== f) $('flown').textContent = f;
    if (!game.chain) $('combo').classList.remove('on');
  }
  const a = game.act;
  if (!a || a.stage !== 'windup') { if (!a || a.done) $('cue').hidden = true; } 
  if (a) $('fuse').style.transform = `scaleX(${a.stage === 'windup' ? Math.max(0, 1 - a.t / a.windup) : 0})`;
}

function restPanel() {
  if (want === 'online') {
    const [a, b] = game.fighters;
    return panel({ title: '休息', stats: [['你的血量', Math.round(a.hp)], ['朋友的血量', Math.round(b.hp)]], main: ['我休息好了', netSkip], alt: ['離開', quit], raise: true });
  }
  if (game instanceof Duel) {
    const [a, b] = game.fighters;
    return panel({ title: '休息', stats: [['1P 血量', Math.round(a.hp)], ['2P 血量', Math.round(b.hp)]], main: [`直接開始第 ${game.round + 1} 回合`, () => { game.nextRound(); show('hud'); }], alt: ['離開', toMenu], raise: true });
  }
  const s = game.stats;
  panel({ title: '休息', text: '', stats: [['出拳', s.thrown - s.kicks], ['踢腿', s.kicks], ['最長連擊', s.bestCombo], ['閃過', s.dodged]], main: [`直接開始第 ${game.round + 1} 回合`, () => { game.nextRound(); show('hud'); }], alt: ['離開', toMenu], raise: true });
}

// ---------- 輸入 ----------
function readCamera(now) {
  if (!tracker.poll(now)) return;
  if (want === 'duel') return readDuo(now);
  const o = last = pose.update(tracker.landmarks, tracker.aspect, now);
  body.style.setProperty('--ar', tracker.aspect.toFixed(3));
  drawSkeleton([[tracker.landmarks, o]]);
  if (screen === 'setup' && body.classList.contains('live')) return setupGuide(o);
  if (screen === 'hud' && !paused && !countdown) for (const e of o.events) if (e.kind === 'punch' || e.kind === 'kick') punch(e); else if (e.kind === 'step') game.step?.();
  if (screen === 'hud' && countdown) for (const e of o.events) if (e.kind === 'punch' || e.kind === 'kick') arena.throwPunch(e.side, e.type);
}

const punch = e => (game instanceof Duel ? game.punch(0, e) : game?.punch(e));

function readDuo(now) {
  const lms = slots.assign(tracker.people);
  const os = [pose.update(lms[0], tracker.aspect, now), pose2.update(lms[1], tracker.aspect, now)];
  [last, last2] = os;
  body.style.setProperty('--ar', tracker.aspect.toFixed(3));
  drawSkeleton([[lms[0], os[0], '#e5341d'], [lms[1], os[1], '#3f8fe0']]);
  if (screen === 'setup' && body.classList.contains('live')) return duoGuide(os);
  if (screen === 'hud' && !paused && game) os.forEach((o, i) => { for (const e of o.events) if (e.kind === 'punch' || e.kind === 'kick') game.punch(i, e); });
}

function applyDuo() {
  game.fighters.forEach((f, i) => {
    const h = duoHeld[i];
    if (source === 'touch') f.input = { guard: h.has('guard'), dodge: h.has('left') ? 'left' : h.has('down') ? 'down' : '', lean: h.has('left') ? -1.4 : 0, duck: h.has('down') ? 1.5 : 0, hands: null };
    else { const o = [last, last2][i]; if (fresh(o, 400)) f.input = o; else f.input = { guard: false, dodge: '', lean: 0, duck: 0, hands: null }; }
  });
}

function applyInput() {
  if (want === 'duel' && game) return applyDuo();
  const give = i => { arena.input = i; if (game instanceof Duel) game.fighters[0].input = i; else if (game) game.input = i; };
  if (source === 'touch') {
    const d = ['left', 'right', 'down'].find(k => held.has(k)) || '';
    const i = { guard: held.has('guard'), dodge: d, lean: d === 'left' ? -1.4 : d === 'right' ? 1.4 : 0, duck: d === 'down' ? 1.5 : 0, hands: null };
    give(i);
  } else if (last) {
    give(last);
  }
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawSkeleton(list) {
  const c = $('skeleton'), v = $('video'), W = v.videoWidth, H = v.videoHeight;
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext('2d'); g.clearRect(0, 0, W, H);
  for (const [lm, o, col] of list) if (lm) drawBody(g, lm, o, W, H, col);
}
function drawBody(g, lm, o, W, H, fist = '#e5341d') {
  const ok = i => (lm[i].visibility ?? 1) > 0.4, u = H / 100;
  g.lineCap = 'round';
  for (const [w, col] of [[3.6 * u, '#1b1512'], [1.9 * u, '#fff1d0']]) {
    g.lineWidth = w; g.strokeStyle = col; g.beginPath();
    for (const [a, b] of BONES) if (ok(a) && ok(b)) { g.moveTo(lm[a].x * W, lm[a].y * H); g.lineTo(lm[b].x * W, lm[b].y * H); }
    g.stroke();
  }
  for (const i of [15, 16]) {
    if (!ok(i)) continue;
    g.beginPath(); g.arc(lm[i].x * W, lm[i].y * H, 4.2 * u, 0, 7); g.fillStyle = o.guard ? '#ffc21a' : fist; g.fill(); g.lineWidth = 1.4 * u; g.strokeStyle = '#1b1512'; g.stroke();
  }
}

function watchPlayer(dt) {
  if (source !== 'camera' || screen !== 'hud' || paused || !tracker.stream || ['rest', 'over'].includes(game.phase)) return;
  const missing = players().findIndex(o => !fresh(o, 1500)), ok = missing < 0;
  lostFor = ok ? 0 : lostFor + dt;
  if (lostFor > (want === 'duel' ? 2 : 1.3) && game.phase !== 'over') {
    paused = 'lost'; seenFor = 0; tellPause(true);
    panel({ title: want === 'duel' ? `看不到 ${missing + 1}P` : '看不到你', text: '回到鏡頭前，讓頭和雙手都在畫面裡，比賽會自動繼續。', main: ['繼續', resume], alt: ['離開', quit] });
  }
}

function handsFree(dt) {
  if (screen !== 'panel' || source !== 'camera') return;
  if (paused === 'lost') {
    seenFor = players().every(o => fresh(o, 400)) ? seenFor + dt : 0;
    if (seenFor > 0.8) resume();
    return;
  }
  if (!panelRaise) return;
  const up = players().some(o => fresh(o, 400) && o.raise);
  if (!up) handWasDown = true;      // 贏了舉手慶祝不算，要先放下再舉
  dwell = Math.max(0, Math.min(1, dwell + (up && handWasDown ? dt / 1.5 : -dt * 2)));
  $('dwell').style.transform = `scaleX(${dwell})`;
  if (dwell >= 1) { dwell = 0; panelMain?.(); }
}

// ---------- 主迴圈 ----------
let prev = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0.001, (now - prev) / 1000)); prev = now;
  if (source === 'camera') readCamera(now);
  applyInput();
  watchPlayer(dt);
  handsFree(dt);

  if (countdown && screen === 'hud') {
    countdown.t -= dt;
    if (countdown.t <= 0) {
      if (--countdown.n > 0) { countdown.t = 0.8; shout(countdown.n, 0.75); sound.tick(); }
      else { countdown = null; if (game.phase === 'idle') game.start(); else sound.tick(true); }
    }
  } else if (game && !paused && screen !== 'menu') {
    const was = game.phase;
    game.update(dt);
    const happened = game.drain();
    for (const e of happened) { onEvent(e); if (game) tauntFor(e); }
    if (game) runTaunts(dt);
    if (want === 'online' && net?.host && game) syncGuest(happened, now);
    if (game) {
      if (game.phase === 'rest' && was !== 'rest') setTimeout(() => game?.phase === 'rest' && restPanel(), 700);
      if (was === 'rest' && game.phase === 'fight') show('hud');
      if (game.phase === 'rest' && screen === 'panel') $('panel-text').textContent = `深呼吸，${Math.max(0, Math.ceil((game instanceof Duel ? DUEL_REST : REST_TIME) - game.phaseT))} 秒後開始下一回合。`;
      if (screen === 'hud') drawHud();
    }
  }

  // 連續掉到 30fps 以下就降低解析度，優先保住動作反應。要在繪製之前改，不然會閃一格空白
  slow += ((dt > 0.036 ? 1 : 0) - slow) * 0.01;
  if (slow > 0.6 && (arena.quality || 1) > 0.6) { arena.setQuality((arena.quality || 1) - 0.2); slow = 0; }

  const f = game instanceof Fight ? game : null;
  if (want === 'online' && game) arena.render(dt, ...friendPose()); else arena.render(dt, game?.act, {
    guard: !!f?.guarding, stunned: !!f?.stunned && f.phase === 'fight',
    down: f?.phase === 'oppDown' || (f?.phase === 'over' && f.result.result === 'win' && f.result.by === 'ko'),
    cheer: f?.phase === 'playerDown' || (f?.phase === 'over' && f.result.result === 'lose'),
  });
  $('flash').style.opacity = arena.red * 0.75;

}

// ---------- 螢幕常亮、切換 App ----------
let wake = null;
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* 省電模式會拒絕 */ } }
function releaseWake() { wake?.release().catch(() => {}); wake = null; }
document.addEventListener('visibilitychange', async () => {
  net?.talk.hold(document.hidden);
  if (document.hidden) return pause();
  sound.unlock();
  if (source !== 'camera' || !tracker.stream) return;
  keepAwake();
  if (tracker.alive) { $('video').play().catch(() => {}); return; }
  try { await tracker.openCamera(); } catch (e) { cameraProblem(e); }
});

// ---------- 綁定 ----------
let control = store.get('control', 'camera');
const drawControl = () => { $('btn-touch').textContent = '操控：' + (control === 'touch' ? '觸控' : '鏡頭'); $('btn-touch').setAttribute('aria-pressed', control === 'touch'); };
$('btn-touch').onclick = () => { control = control === 'touch' ? 'camera' : 'touch'; store.set('control', control); drawControl(); };
drawControl();
$('btn-fight').onclick = () => begin('fight', control);
$('btn-street').onclick = () => begin('street', control);
$('btn-zoo').onclick = () => begin('zoo', control);
$('btn-duel').onclick = () => begin('duel', control);
$('btn-drill').onclick = () => begin('drill', control);
$('btn-face').onclick = () => openFaces(true);
$('btn-online').onclick = () => { sound.unlock(); openNet(); };
$('net-leave').onclick = () => { closeNet(); toMenu(); };
$('net-mic').onclick = $('btn-mic').onclick = toggleMic;
$('net-ready').onclick = () => begin('online', control);
const netLink = () => linkFor(net.code);
async function copyLink() { try { await navigator.clipboard.writeText(netLink()); $('net-msg').textContent = '連結複製好了，貼給朋友，然後回來這裡等他。'; } catch { prompt('複製這個連結傳給朋友', netLink()); } }
$('net-copy').onclick = copyLink;
$('net-share').onclick = async () => {
  if (!navigator.share) return copyLink();
  try { await navigator.share({ title: '隔空拳王', text: '來跟我隔空打一場拳擊！', url: netLink() }); } catch (e) { if (e.name !== 'AbortError') copyLink(); }
};
addEventListener('pagehide', () => net?.say({ t: 'bye' }));
const joinFromLink = () => { const c = codeFrom(location.hash); if (c && c !== net?.code) { if (net) closeNet(); toMenu(); openNet(c); } };
addEventListener('hashchange', joinFromLink);
$('face-done').onclick = () => openFaces(false);
$('face-file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) addPhoto(f); };
$('face-paste').onclick = async () => {
  try {
    for (const it of await navigator.clipboard.read()) { const t = it.types.find(t => t.startsWith('image/')); if (t) return addPhoto(await it.getType(t)); }
    faceMsg('剪貼簿裡沒有照片。先在「照片」裡長按照片，選拷貝。');
  } catch { faceMsg('沒辦法讀取剪貼簿。請允許貼上，或改用「選照片」。'); }
};
addEventListener('paste', e => {
  const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
  if (f && screen === 'menu') { e.preventDefault(); if (!body.classList.contains('face-edit')) openFaces(true); addPhoto(f); }
});
addEventListener('dragover', e => { if (screen === 'menu') e.preventDefault(); });
addEventListener('drop', e => {
  if (screen !== 'menu') return;
  e.preventDefault();
  const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/'));
  if (f) { if (!body.classList.contains('face-edit')) openFaces(true); addPhoto(f); }
});
$('face-all').onclick = () => { const id = faceOf[OPPONENTS[picked].id]; for (const o of OPPONENTS) faceOf[o.id] = id; saveFaces(); faceMsg('八位對手都換上這張臉了。'); };
$('face-del').onclick = () => { const id = faceOf[OPPONENTS[picked].id]; pics = pics.filter(p => p.id !== id); dropFace(id); saveFaces(); dress(); drawFaces(); faceMsg('照片刪掉了。'); };
Promise.all(pics.map(p => loadFace(p).catch(() => {}))).then(() => { if (faces.size && screen === 'menu') dress(); });
$('btn-pause').onclick = pause;
$('btn-skip').onclick = () => game?.skip?.();
document.querySelector('[data-back]').onclick = () => quit();
$('panel-main').onclick = () => { sound.unlock(); panelMain?.(); };
$('panel-alt').onclick = () => panelAlt?.();
$('btn-sound').onclick = () => { sound.unlock(); setSound(!sound.on); };
function setSound(v) { sound.setOn(v); if (!v) voice.hush(); store.set('sound', v); $('btn-sound').textContent = '音效：' + (v ? '開' : '關'); $('btn-sound').setAttribute('aria-pressed', v); }
setSound(store.get('sound', true));
// 嗆聲三段切換：語音和文字 → 只有文字 → 關
$('btn-taunt').onclick = () => {
  const all = Object.keys(TAUNT_TEXT); setTaunt(all[(all.indexOf(tauntMode) + 1) % all.length]); voice.unlock();
  if (tauntMode === 'voice' && sound.on) { const s = speaker(OPPONENTS[picked], 'fight'); voice.say(s.lines.start[0], s.voice); }      // 先讓你聽聽看
};
function setTaunt(v) { tauntMode = v; store.set('taunt', v); $('btn-taunt').textContent = '嗆聲：' + TAUNT_TEXT[v]; if (v !== 'voice') voice.hush(); }
setTaunt(tauntMode);

const doPunch = (side, type) => { if (source === 'touch' && screen === 'hud' && !paused && !countdown) punch({ side, type, power: 1 }); };
for (const b of document.querySelectorAll('[data-punch]')) b.addEventListener('pointerdown', e => { e.preventDefault(); doPunch(...b.dataset.punch.split(',')); });
for (const b of document.querySelectorAll('[data-hold]')) {
  const k = b.dataset.hold, off = () => { held.delete(k); b.classList.remove('held'); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held.add(k); b.classList.add('held'); });
  b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
}
// 雙人觸控：每人一組按鍵，左右手自動輪流
const duoSide = ['L', 'L'];
function duoPress(i, k) {
  if (source !== 'touch' || screen !== 'hud' || paused || !(game instanceof Duel)) return;
  if (['guard', 'left', 'down'].includes(k)) return duoHeld[i].add(k);
  duoSide[i] = duoSide[i] === 'L' ? 'R' : 'L'; game.punch(i, { side: duoSide[i], type: k, power: 1 });
}
for (const b of document.querySelectorAll('[data-duo]')) {
  const i = +b.parentElement.dataset.who, k = b.dataset.duo, off = () => { duoHeld[i].delete(k); b.classList.remove('held'); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('held'); duoPress(i, k); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
}
const DUO_KEYS = { KeyF: [0, 'straight'], KeyD: [0, 'hook'], KeyV: [0, 'front'], KeyG: [0, 'guard'], KeyS: [0, 'left'], KeyX: [0, 'down'], KeyJ: [1, 'straight'], KeyK: [1, 'hook'], KeyN: [1, 'front'], KeyH: [1, 'guard'], KeyL: [1, 'left'], KeyM: [1, 'down'] };
addEventListener('keydown', e => {
  if (want === 'duel') { if (!e.repeat && DUO_KEYS[e.code]) duoPress(...DUO_KEYS[e.code]); if (e.code === 'Escape' && source === 'touch') pause(); return; }
  if (e.repeat || source !== 'touch' || screen !== 'hud') return;
  if (PRACTICE_KEYS[e.code]) doPunch(...PRACTICE_KEYS[e.code]);
  if (HOLD_KEYS[e.code]) { held.add(HOLD_KEYS[e.code]); e.preventDefault(); }
  if (e.code === 'Escape') pause();
});
addEventListener('keyup', e => { const k = DUO_KEYS[e.code]; if (k) duoHeld[k[0]].delete(k[1]); });
addEventListener('keyup', e => HOLD_KEYS[e.code] && held.delete(HOLD_KEYS[e.code]));
addEventListener('blur', () => { held.clear(); duoHeld.forEach(h => h.clear()); });
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());

toMenu();
joinFromLink();
requestAnimationFrame(frame);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));

// 除錯與自動測試用
window.__lf = { get game() { return game; }, get screen() { return screen; }, get last() { return last; }, get last2() { return last2; }, tracker, pose, pose2, arena, get net() { return net; } };
