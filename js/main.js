import { Tracker } from './tracker.js';
import { PoseInterpreter, TUNING } from './gestures.js';
import { Fight, OPPONENTS, REST_TIME, isKick } from './fight.js';
import { Drill } from './drill.js';
import { StreetGame, START_TIME } from './street.js';
import { Duel, DUEL_REST } from './duel.js';
import { PlayerSlots } from './players.js';
import { Arena } from './scene.js';
import { VENUES } from './venues.js';
import * as THREE from '../vendor/three/three.module.js';
import { findFaces, faceCanvas, closeModel } from './face.js';
import { Sound } from './audio.js';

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

const sound = new Sound();
const tracker = new Tracker($('video'));
const pose = new PoseInterpreter(), pose2 = new PoseInterpreter(), slots = new PlayerSlots();
const arena = new Arena($('gl'));

let screen = 'menu', game = null, source = 'camera', want = 'fight';
let picked = Math.max(0, OPPONENTS.findIndex(o => o.id === store.get('foe', 'kun')));
let wins = store.get('wins', {});
let paused = false, countdown = null, lostFor = 0, seenFor = 0, dwell = 0, last = null, last2 = null, slow = 0;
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
    b.onclick = () => { sound.unlock(); picked = i; store.set('foe', o.id); drawPicker(); dress(); if (body.classList.contains('face-edit')) drawFaces(); };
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
  game = null; paused = false; countdown = null;
  tracker.closeCamera();
  releaseWake();
  body.classList.remove('camera', 'live', 'seen', 'touch', 'drill', 'street-mode', 'duo-mode');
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
  body.classList.toggle('duo-mode', duo); body.classList.remove('seen');
  sound.unlock();
  if (src === 'touch') { body.classList.add('touch'); return launch(); }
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
  if (o.events.some(e => e.kind === 'calibrated')) { sound.good(); return launch(); }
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
  const drill = want === 'drill', street = want === 'street', duo = want === 'duel';
  body.classList.toggle('drill', drill);
  body.classList.toggle('street-mode', street);
  game = drill ? new Drill() : street ? new StreetGame() : duo ? new Duel() : new Fight(OPPONENTS[picked]);
  if (street) arena.enterStreet(game); else arena.leaveStreet();
  arena.leaveDuel(); dress(drill ? 0 : picked); if (duo) { arena.setVenue(duelVenue()); arena.enterDuel(game); }
  arena.playerDown = false;
  $('lesson').hidden = !drill;
  $('pads').hidden = source !== 'touch' || duo; $('duo-pads').hidden = source !== 'touch' || !duo;
  $('downs-me').innerHTML = $('downs').innerHTML = '';
  $('me-name').textContent = street ? '分數' : duo ? '1P' : '你';
  $('foe-name').textContent = street ? '打飛' : duo ? '2P' : OPPONENTS[picked].name;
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
  paused = true;
  panel({ title: '暫停', text: '喘口氣，喝點水。', main: ['繼續', resume], alt: ['離開', toMenu], raise: true });
}
function resume() { paused = false; lostFor = 0; show('hud'); startCount(); }

function streetResults() {
  const s = game.stats, best = store.get('street', 0), top = game.score > best;
  if (top) store.set('street', game.score);
  panel({
    title: top ? '新紀錄' : '時間到', text: `${game.score.toLocaleString()} 分。${top ? '' : `最高紀錄 ${best.toLocaleString()} 分。`}被打飛的路人都平安落地了。`,
    stats: [['打飛', s.ko + ' 人'], ['最長連飛', s.bestChain], ['飛最遠', s.far + ' 公尺'], ['走了', Math.round(game.walked) + ' 公尺'], ['出拳', s.thrown - s.kicks], ['踢腿', s.kicks]],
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

// ---------- 比賽畫面 ----------
function pop(el, text, d = 0.9) {
  el.textContent = text; el.classList.remove('pop'); void el.offsetWidth;
  el.style.setProperty('--d', d + 's'); el.classList.add('pop');
}
const shout = (t, d) => pop($('shout'), t, d), note = (t, d) => pop($('note'), t, d);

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
  if (game instanceof Duel) return onDuel(e);
  switch (e.kind) {
    case 'bell': sound.bell(2); shout('開打', 0.9); arena.cheer(0.7); if (e.round === 1) note(VENUES[arena.venueId].name, 2); break;
    case 'throw': sound.whoosh(); arena.throwPunch(e.side, e.type); if (e.tired) note('體力不足，先防守'); break;
    case 'air': arena.throwPunch(e.side, e.type); break;
    case 'hit':
      if (game instanceof StreetGame) { if (isKick(e.type)) sound.kick(); else sound.hit(e.ko || e.type === 'upper'); arena.onStreetHit(e); break; }
      if (isKick(e.type)) sound.kick(); else sound.hit(e.stun || e.counter || e.type === 'upper'); arena.onHit(e);
      if (e.combo > 1) { $('combo').firstElementChild.textContent = e.combo; $('combo').classList.add('on'); }
      if (e.counter) note('迎擊', 0.6);
      break;
    case 'stopped': note('打斷他的攻擊', 0.9); break;
    case 'streetStart': sound.bell(1); shout('出發', 0.9); note('他們會一直過來，打就對了', 3); break;
    case 'ko': {
      sound.fly(); note(`${e.ped.type.name}飛了 ${e.far} 公尺`, 1.3);
      $('combo').firstElementChild.textContent = '×' + Math.min(5, e.chain); $('combo').classList.toggle('on', e.chain > 1);
      break;
    }
    case 'oppBlock': sound.block(); arena.onOppBlock(e); if (e.type === 'straight') note('被防住了，用勾拳或出腿', 0.8); break;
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
  if (screen === 'hud' && !paused && !countdown) for (const e of o.events) if (e.kind === 'punch' || e.kind === 'kick') game.punch(e); else if (e.kind === 'step') game.step?.();
  if (screen === 'hud' && countdown) for (const e of o.events) if (e.kind === 'punch' || e.kind === 'kick') arena.throwPunch(e.side, e.type);
}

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
  if (game instanceof Duel) return applyDuo();
  if (source === 'touch') {
    const d = ['left', 'right', 'down'].find(k => held.has(k)) || '';
    const i = { guard: held.has('guard'), dodge: d, lean: d === 'left' ? -1.4 : d === 'right' ? 1.4 : 0, duck: d === 'down' ? 1.5 : 0, hands: null };
    arena.input = i; if (game) game.input = i;
  } else if (last) {
    arena.input = last; if (game) game.input = last;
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
    paused = 'lost'; seenFor = 0;
    panel({ title: want === 'duel' ? `看不到 ${missing + 1}P` : '看不到你', text: '回到鏡頭前，讓頭和雙手都在畫面裡，比賽會自動繼續。', main: ['繼續', resume], alt: ['離開', toMenu] });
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
    for (const e of game.drain()) onEvent(e);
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
  arena.render(dt, game?.act, {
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
$('btn-duel').onclick = () => begin('duel', control);
$('btn-drill').onclick = () => begin('drill', control);
$('btn-face').onclick = () => openFaces(true);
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
document.querySelector('[data-back]').onclick = toMenu;
$('panel-main').onclick = () => { sound.unlock(); panelMain?.(); };
$('panel-alt').onclick = () => panelAlt?.();
$('btn-sound').onclick = () => { sound.unlock(); setSound(!sound.on); };
function setSound(v) { sound.setOn(v); store.set('sound', v); $('btn-sound').textContent = '音效：' + (v ? '開' : '關'); $('btn-sound').setAttribute('aria-pressed', v); }
setSound(store.get('sound', true));

const doPunch = (side, type) => { if (source === 'touch' && screen === 'hud' && !paused && !countdown) game?.punch({ side, type, power: 1 }); };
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
requestAnimationFrame(frame);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));

// 除錯與自動測試用
window.__lf = { get game() { return game; }, get screen() { return screen; }, get last() { return last; }, get last2() { return last2; }, tracker, pose, pose2, arena };
