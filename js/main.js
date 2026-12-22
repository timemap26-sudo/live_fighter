import { Tracker } from './tracker.js';
import { PoseInterpreter } from './gestures.js';
import { Fight, OPPONENTS, REST_TIME, isKick } from './fight.js';
import { Drill } from './drill.js';
import { StreetGame, START_TIME } from './street.js';
import { Arena } from './scene.js';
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
const pose = new PoseInterpreter();
const arena = new Arena($('gl'));

let screen = 'menu', game = null, source = 'camera', want = 'fight';
let picked = Math.min(store.get('picked', 0), OPPONENTS.length - 1);
let wins = store.get('wins', {});
let paused = false, countdown = null, lostFor = 0, seenFor = 0, dwell = 0, last = null, slow = 0;
let panelMain = null, panelAlt = null, panelRaise = false, handWasDown = false;
const held = new Set();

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
    const lv = [1, 2, 3].map(n => `<i class="${n <= o.level ? 'on' : ''}"></i>`).join('');
    b.innerHTML = `${o.name}<small>${wins[o.id] ? '已擊敗' : o.tag}</small><span class="lv" aria-label="難度 ${o.level}">${lv}</span>`;
    b.onclick = () => { sound.unlock(); picked = i; store.set('picked', i); drawPicker(); arena.setOpponent(OPPONENTS[i]); };
    return b;
  }));
  $('blurb').textContent = OPPONENTS[picked].blurb;
}

function toMenu() {
  game = null; paused = false; countdown = null;
  tracker.closeCamera();
  releaseWake();
  body.classList.remove('camera', 'live', 'seen', 'touch', 'drill', 'street-mode');
  arena.leaveStreet();
  arena.setOpponent(OPPONENTS[picked]);
  arena.playerDown = false;
  arena.input = { lean: 0, duck: 0, guard: false, hands: null };
  drawPicker();
  show('menu');
}

// ---------- 開始流程 ----------
async function begin(mode, src) {
  want = mode; source = src;
  sound.unlock();
  if (src === 'touch') { body.classList.add('touch'); return launch(); }
  show('setup');
  setupMsg('正在打開鏡頭', 0);
  try {
    await tracker.openCamera();
    if (screen !== 'setup') return tracker.closeCamera();
    body.classList.add('camera');
    setupMsg('正在載入動作辨識', 0);
    await tracker.loadModel(p => screen === 'setup' && setupMsg('正在載入動作辨識', p));
    if (screen !== 'setup') return;
    body.classList.add('live');
    pose.reset();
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

function launch() {
  const drill = want === 'drill', street = want === 'street';
  body.classList.toggle('drill', drill);
  body.classList.toggle('street-mode', street);
  game = drill ? new Drill() : street ? new StreetGame() : new Fight(OPPONENTS[picked]);
  if (street) arena.enterStreet(game); else arena.leaveStreet();
  arena.setOpponent(OPPONENTS[drill ? 0 : picked]);
  arena.playerDown = false;
  $('lesson').hidden = !drill;
  $('pads').hidden = source !== 'touch';
  $('me-name').textContent = street ? '分數' : '你';
  $('foe-name').textContent = street ? '打飛' : OPPONENTS[picked].name;
  if (street) $('round').textContent = '剩餘秒數';
  $('cue').hidden = true; $('combo').classList.remove('on');
  paused = false; lostFor = 0;
  if (drill) drawLesson();
  show('hud');
  startCount();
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

function results(e) {
  if (game instanceof StreetGame) return streetResults();
  const s = game.stats, win = e.result === 'win', opp = game.opp;
  if (win) { wins = { ...wins, [opp.id]: (wins[opp.id] || 0) + 1 }; store.set('wins', wins); }
  const next = win && picked < OPPONENTS.length - 1;
  const how = { ko: win ? '擊倒獲勝' : '沒能在十秒內站起來', tko: '被擊倒三次，裁判終止比賽', points: win ? '打滿三回合，判定獲勝' : '打滿三回合，判定落敗' }[e.by];
  panel({
    title: win ? '你贏了' : '再練練', text: `對上${opp.name}：${how}。`,
    stats: [['出拳', s.thrown - s.kicks], ['踢腿', s.kicks], ['命中', s.thrown ? Math.round(s.landed / s.thrown * 100) + '%' : '0%'], ['最長連擊', s.bestCombo], ['閃過', s.dodged], ['擋下', s.blocked]],
    main: next ? ['挑戰下一位', () => { picked++; store.set('picked', picked); launch(); }] : ['再打一場', launch],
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

function onEvent(e) {
  switch (e.kind) {
    case 'bell': sound.bell(2); shout('開打', 0.9); arena.cheer(0.7); break;
    case 'throw': sound.whoosh(); arena.throwPunch(e.side, e.type); if (e.tired) note('體力不足，先防守'); break;
    case 'air': arena.throwPunch(e.side, e.type); break;
    case 'hit':
      if (game instanceof StreetGame) { if (isKick(e.type)) sound.kick(); else sound.hit(e.ko || e.type === 'upper'); arena.onStreetHit(e); break; }
      if (isKick(e.type)) sound.kick(); else sound.hit(e.stun || e.counter || e.type === 'upper'); arena.onHit(e);
      if (e.combo > 1) { $('combo').firstElementChild.textContent = e.combo; $('combo').classList.add('on'); }
      if (e.counter) note('迎擊', 0.6);
      break;
    case 'stopped': note('打斷他的攻擊', 0.9); break;
    case 'streetStart': sound.bell(1); shout('出發', 0.9); note(source === 'touch' ? '左閃、右閃用來轉彎' : '身體傾斜轉彎，原地踏步走更快', 4); break;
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
  const s = game.stats;
  panel({ title: '休息', text: '', stats: [['出拳', s.thrown - s.kicks], ['踢腿', s.kicks], ['最長連擊', s.bestCombo], ['閃過', s.dodged]], main: [`直接開始第 ${game.round + 1} 回合`, () => { game.nextRound(); show('hud'); }], alt: ['離開', toMenu], raise: true });
}

// ---------- 輸入 ----------
function readCamera(now) {
  if (!tracker.poll(now)) return;
  const o = last = pose.update(tracker.landmarks, tracker.aspect, now);
  body.style.setProperty('--ar', tracker.aspect.toFixed(3));
  drawSkeleton(tracker.landmarks, o);
  if (screen === 'setup' && body.classList.contains('live')) return setupGuide(o);
  if (screen === 'hud' && !paused && !countdown) for (const e of o.events) if (e.kind === 'punch' || e.kind === 'kick') game.punch(e); else if (e.kind === 'step') game.step?.();
  if (screen === 'hud' && countdown) for (const e of o.events) if (e.kind === 'punch' || e.kind === 'kick') arena.throwPunch(e.side, e.type);
}

function applyInput() {
  if (source === 'touch') {
    const d = ['left', 'right', 'down'].find(k => held.has(k)) || '';
    const i = { guard: held.has('guard'), dodge: d, lean: d === 'left' ? -1.4 : d === 'right' ? 1.4 : 0, duck: d === 'down' ? 1.5 : 0, hands: null };
    arena.input = i; if (game) game.input = i;
  } else if (last) {
    arena.input = last; if (game) game.input = last;
  }
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawSkeleton(lm, o) {
  const c = $('skeleton'), v = $('video'), W = v.videoWidth, H = v.videoHeight;
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext('2d'); g.clearRect(0, 0, W, H);
  if (!lm) return;
  const ok = i => (lm[i].visibility ?? 1) > 0.4, u = H / 100;
  g.lineCap = 'round';
  for (const [w, col] of [[3.6 * u, '#1b1512'], [1.9 * u, '#fff1d0']]) {
    g.lineWidth = w; g.strokeStyle = col; g.beginPath();
    for (const [a, b] of BONES) if (ok(a) && ok(b)) { g.moveTo(lm[a].x * W, lm[a].y * H); g.lineTo(lm[b].x * W, lm[b].y * H); }
    g.stroke();
  }
  for (const i of [15, 16]) {
    if (!ok(i)) continue;
    g.beginPath(); g.arc(lm[i].x * W, lm[i].y * H, 4.2 * u, 0, 7); g.fillStyle = o.guard ? '#ffc21a' : '#e5341d'; g.fill(); g.lineWidth = 1.4 * u; g.strokeStyle = '#1b1512'; g.stroke();
  }
}

function watchPlayer(dt) {
  if (source !== 'camera' || screen !== 'hud' || paused || !tracker.stream || ['rest', 'over'].includes(game.phase)) return;
  const ok = last?.tracked && performance.now() - last.t < 1500;
  lostFor = ok ? 0 : lostFor + dt;
  if (lostFor > 1.3 && game.phase !== 'over') {
    paused = 'lost'; seenFor = 0;
    panel({ title: '看不到你', text: '回到鏡頭前，讓頭和雙手都在畫面裡，比賽會自動繼續。', main: ['繼續', resume], alt: ['離開', toMenu] });
  }
}

function handsFree(dt) {
  if (screen !== 'panel' || source !== 'camera') return;
  if (paused === 'lost') {
    seenFor = last?.tracked && performance.now() - last.t < 400 ? seenFor + dt : 0;
    if (seenFor > 0.8) resume();
    return;
  }
  if (!panelRaise) return;
  const up = last?.raise && performance.now() - last.t < 400;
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
      if (game.phase === 'rest' && screen === 'panel') $('panel-text').textContent = `深呼吸，${Math.max(0, Math.ceil(REST_TIME - game.phaseT))} 秒後開始下一回合。`;
      if (screen === 'hud') drawHud();
    }
  }

  const f = game instanceof Fight ? game : null;
  arena.render(dt, game?.act, {
    guard: !!f?.guarding, stunned: !!f?.stunned && f.phase === 'fight',
    down: f?.phase === 'oppDown' || (f?.phase === 'over' && f.result.result === 'win' && f.result.by === 'ko'),
    cheer: f?.phase === 'playerDown' || (f?.phase === 'over' && f.result.result === 'lose'),
  });
  $('flash').style.opacity = arena.red * 0.75;

  // 連續掉到 30fps 以下就降低解析度，優先保住動作反應
  slow += ((dt > 0.036 ? 1 : 0) - slow) * 0.01;
  if (slow > 0.6 && (arena.quality || 1) > 0.6) { arena.setQuality((arena.quality || 1) - 0.2); slow = 0; }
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
$('btn-drill').onclick = () => begin('drill', control);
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
addEventListener('keydown', e => {
  if (e.repeat || source !== 'touch' || screen !== 'hud') return;
  if (PRACTICE_KEYS[e.code]) doPunch(...PRACTICE_KEYS[e.code]);
  if (HOLD_KEYS[e.code]) { held.add(HOLD_KEYS[e.code]); e.preventDefault(); }
  if (e.code === 'Escape') pause();
});
addEventListener('keyup', e => HOLD_KEYS[e.code] && held.delete(HOLD_KEYS[e.code]));
addEventListener('blur', () => held.clear());
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());

toMenu();
requestAnimationFrame(frame);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));

// 除錯與自動測試用
window.__lf = { get game() { return game; }, get screen() { return screen; }, get last() { return last; }, tracker, pose, arena };
