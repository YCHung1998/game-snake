import { createInitialState, setDirection, tick, SIZE } from './snake-logic.mjs';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const pauseBtn = document.getElementById('pause');
const restartBtn = document.getElementById('restart');
const overlayRestartBtn = document.getElementById('overlay-restart');
const soundBtn = document.getElementById('sound-toggle');
const overlayEl = document.getElementById('overlay');
const overlayMsgEl = document.getElementById('overlay-msg');
const historyLink = document.getElementById('history-link');
const historyModal = document.getElementById('history-modal');
const historyClose = document.getElementById('history-close');
const historyList = document.getElementById('history-list');
const headStyleSel = document.getElementById('head-style');
const skinSel = document.getElementById('skin');

const BEST_KEY = 'snake-best-score';
const HISTORY_KEY = 'snake-history';
const SOUND_KEY = 'snake-sound-on';
const HEAD_STYLE_KEY = 'snake-head-style';
const SKIN_KEY = 'snake-skin';

const CELL = canvas.width / SIZE;
const START_INTERVAL = 150; // ms
const MIN_INTERVAL = 70;

// ---------- 皮膚（固定配色組合） ----------
const SKINS = {
  forest: { head: '#8bd450', body: '#4caf50', tail: '#2e7031', food: '#e64a3c', eye: '#0d1a0b' },
  ocean: { head: '#4fc3f7', body: '#0288d1', tail: '#01579b', food: '#ffca28', eye: '#00202b' },
  sunset: { head: '#ffab73', body: '#e64a19', tail: '#8f2c0e', food: '#7e57c2', eye: '#2b0d00' },
  galaxy: { head: '#ce93d8', body: '#8e24aa', tail: '#4a0072', food: '#ffee58', eye: '#1a0022' },
};

let headStyle = localStorage.getItem(HEAD_STYLE_KEY) || 'classic';
let skinName = localStorage.getItem(SKIN_KEY) || 'forest';
headStyleSel.value = headStyle;
skinSel.value = skinName;

headStyleSel.addEventListener('change', () => {
  headStyle = headStyleSel.value;
  localStorage.setItem(HEAD_STYLE_KEY, headStyle);
});
skinSel.addEventListener('change', () => {
  skinName = skinSel.value;
  localStorage.setItem(SKIN_KEY, skinName);
});

let state = createInitialState(SIZE);
let best = Number(localStorage.getItem(BEST_KEY) || 0);
let soundOn = localStorage.getItem(SOUND_KEY) !== 'off';
let paused = false;
let particles = []; // 吃到食物的視覺特效
let lastTick = 0;
let interval = START_INTERVAL;
let rafId = null;

bestEl.textContent = best;
soundBtn.textContent = soundOn ? '🔊' : '🔇';

// ---------- 音效（Web Audio API 合成） ----------
let audioCtx = null;
function ctxA() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}
function beep({ freq = 440, duration = 0.09, type = 'sine', gain = 0.06, glideTo = null }) {
  if (!soundOn) return;
  const c = ctxA();
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, c.currentTime);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, c.currentTime + duration);
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
  osc.connect(g).connect(c.destination);
  osc.start();
  osc.stop(c.currentTime + duration);
}
function sfxEat() { beep({ freq: 520, duration: 0.1, type: 'square', gain: 0.06, glideTo: 900 }); }
function sfxGameOver() { beep({ freq: 300, duration: 0.45, type: 'sawtooth', gain: 0.07, glideTo: 60 }); }
function sfxTurn() { beep({ freq: 180, duration: 0.03, type: 'triangle', gain: 0.015 }); }
function sfxWallSpawn() { beep({ freq: 200, duration: 0.2, type: 'square', gain: 0.05, glideTo: 140 }); }

soundBtn.addEventListener('click', () => {
  soundOn = !soundOn;
  localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off');
  soundBtn.textContent = soundOn ? '🔊' : '🔇';
});

// ---------- 繪圖 ----------
function drawGrid() {
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let i = 1; i < SIZE; i++) {
    ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, canvas.height); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * CELL); ctx.lineTo(canvas.width, i * CELL); ctx.stroke();
  }
}

function drawFood(food) {
  if (!food) return;
  const skin = SKINS[skinName];
  const cx = food.x * CELL + CELL / 2;
  const cy = food.y * CELL + CELL / 2;
  const pulse = 1 + Math.sin(performance.now() / 180) * 0.08;
  ctx.fillStyle = skin.food;
  ctx.beginPath();
  ctx.arc(cx, cy, (CELL / 2 - 2) * pulse, 0, Math.PI * 2);
  ctx.fill();
}

function drawObstacles(obstacles) {
  obstacles.forEach((o) => {
    const x = o.x * CELL, y = o.y * CELL;
    ctx.fillStyle = '#5a5a5a';
    ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
    ctx.strokeStyle = '#2e2e2e';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2);
    // 簡單磚紋
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 1, y + CELL / 2);
    ctx.lineTo(x + CELL - 1, y + CELL / 2);
    ctx.stroke();
  });
}

function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHead(seg, dir, skin) {
  const x = seg.x * CELL, y = seg.y * CELL;
  const cx = x + CELL / 2, cy = y + CELL / 2;
  ctx.fillStyle = skin.head;

  if (headStyle === 'round') {
    ctx.beginPath();
    ctx.arc(cx, cy, CELL / 2 - 1, 0, Math.PI * 2);
    ctx.fill();
  } else if (headStyle === 'fierce') {
    // 六角形/鑽石造型，較尖銳
    ctx.beginPath();
    ctx.moveTo(cx, y + 1);
    ctx.lineTo(x + CELL - 1, cy - CELL * 0.15);
    ctx.lineTo(x + CELL - 1, cy + CELL * 0.15);
    ctx.lineTo(cx, y + CELL - 1);
    ctx.lineTo(x + 1, cy + CELL * 0.15);
    ctx.lineTo(x + 1, cy - CELL * 0.15);
    ctx.closePath();
    ctx.fill();
  } else if (headStyle === 'cyber') {
    roundedRect(x + 1, y + 1, CELL - 2, CELL - 2, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(x + CELL * 0.15, y + CELL * 0.4, CELL * 0.7, CELL * 0.14);
  } else {
    roundedRect(x + 1, y + 1, CELL - 2, CELL - 2, 5);
    ctx.fill();
  }

  if (headStyle !== 'cyber') {
    ctx.fillStyle = skin.eye;
    const eyeR = CELL * 0.09;
    let e1, e2;
    if (dir === 'left' || dir === 'right') {
      const dx = dir === 'right' ? CELL * 0.22 : -CELL * 0.22;
      e1 = { x: cx + dx, y: cy - CELL * 0.18 };
      e2 = { x: cx + dx, y: cy + CELL * 0.18 };
    } else {
      const dy = dir === 'down' ? CELL * 0.22 : -CELL * 0.22;
      e1 = { x: cx - CELL * 0.18, y: cy + dy };
      e2 = { x: cx + CELL * 0.18, y: cy + dy };
    }
    ctx.beginPath(); ctx.arc(e1.x, e1.y, eyeR, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(e2.x, e2.y, eyeR, 0, Math.PI * 2); ctx.fill();
  }
}

// 身軀由頭到尾漸漸變細；最後一節畫成尖尖的尾巴
function drawBody(snake, skin) {
  const len = snake.length;
  for (let i = 1; i < len; i++) {
    const seg = snake[i];
    const isTail = i === len - 1;
    const t = (i - 1) / Math.max(1, len - 2); // 0(緊接頭部) ~ 1(尾巴)
    const widthFactor = Math.max(0.32, 1 - t * 0.68);
    const size = CELL * widthFactor;
    const cx = seg.x * CELL + CELL / 2, cy = seg.y * CELL + CELL / 2;
    const colorMix = t; // 越靠近尾巴顏色越深
    ctx.fillStyle = mixColor(skin.body, skin.tail, colorMix);

    if (isTail) {
      // 尾巴：畫成朝向前一節反方向的三角形，視覺上像收尖
      const prev = snake[i - 1];
      let dx = seg.x - prev.x, dy = seg.y - prev.y;
      // 邊界穿透時位移會突然變成一整個棋盤寬，換算成方向 -1/0/1
      if (dx > 1) dx = -1; else if (dx < -1) dx = 1;
      if (dy > 1) dy = -1; else if (dy < -1) dy = 1;
      const tipX = cx + dx * CELL * 0.45;
      const tipY = cy + dy * CELL * 0.45;
      const perpX = -dy, perpY = dx;
      const half = size / 2;
      ctx.beginPath();
      ctx.moveTo(cx - perpX * half, cy - perpY * half);
      ctx.lineTo(cx + perpX * half, cy + perpY * half);
      ctx.lineTo(tipX, tipY);
      ctx.closePath();
      ctx.fill();
    } else {
      roundedRect(cx - size / 2, cy - size / 2, size, size, size * 0.35);
      ctx.fill();
    }
  }
}

function mixColor(c1, c2, t) {
  const a = hexToRgb(c1), b = hexToRgb(c2);
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `rgb(${r},${g},${bl})`;
}
function hexToRgb(hex) {
  const v = hex.replace('#', '');
  return {
    r: parseInt(v.substring(0, 2), 16),
    g: parseInt(v.substring(2, 4), 16),
    b: parseInt(v.substring(4, 6), 16),
  };
}

function drawSnake(snake) {
  const skin = SKINS[skinName];
  drawBody(snake, skin);
  drawHead(snake[0], state.dir, skin);
}

function drawParticles() {
  const now = performance.now();
  particles = particles.filter((p) => now - p.start < p.duration);
  particles.forEach((p) => {
    const t = (now - p.start) / p.duration;
    const radius = CELL * 0.4 + t * CELL * 1.2;
    ctx.strokeStyle = `rgba(139,212,80,${1 - t})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x * CELL + CELL / 2, p.y * CELL + CELL / 2, radius, 0, Math.PI * 2);
    ctx.stroke();
  });
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  drawObstacles(state.obstacles || []);
  drawFood(state.food);
  drawSnake(state.snake);
  drawParticles();
  scoreEl.textContent = state.score;
}

// ---------- 遊戲迴圈 ----------
function loop(ts) {
  if (!paused && !state.over) {
    if (ts - lastTick >= interval) {
      lastTick = ts;
      const prevHead = state.snake[0];
      const prevObstacleCount = (state.obstacles || []).length;
      state = tick(state);
      if (state.ate) {
        sfxEat();
        particles.push({ x: prevHead.x, y: prevHead.y, start: ts, duration: 260 });
        interval = Math.max(MIN_INTERVAL, START_INTERVAL - state.score * 3);
        if ((state.obstacles || []).length > prevObstacleCount) sfxWallSpawn();
      }
      if (state.over) {
        updateBest();
        saveHistoryEntry();
        sfxGameOver();
        showOverlay('💀 遊戲結束');
      }
    }
  }
  render();
  rafId = requestAnimationFrame(loop);
}

function updateBest() {
  if (state.score > best) {
    best = state.score;
    localStorage.setItem(BEST_KEY, String(best));
    bestEl.textContent = best;
  }
}

function saveHistoryEntry() {
  const list = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  const isNewBest = state.score >= best && state.score > 0;
  list.unshift({ date: new Date().toISOString(), score: state.score, newBest: isNewBest });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 20)));
}

function showOverlay(msg) {
  overlayMsgEl.textContent = `${msg}（分數 ${state.score}）`;
  overlayEl.classList.remove('hidden');
}
function hideOverlay() { overlayEl.classList.add('hidden'); }

function newGame() {
  state = createInitialState(SIZE);
  particles = [];
  interval = START_INTERVAL;
  paused = false;
  pauseBtn.textContent = '暫停';
  hideOverlay();
}

// ---------- 輸入 ----------
const KEY_DIRS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  a: 'left', d: 'right', w: 'up', s: 'down',
};
document.addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); togglePause(); return; }
  const dir = KEY_DIRS[e.key];
  if (!dir || state.over || paused) return;
  e.preventDefault();
  const before = state.nextDir;
  state = setDirection(state, dir);
  if (state.nextDir !== before) sfxTurn();
});

let touchStart = null;
canvas.addEventListener('touchstart', (e) => {
  const t = e.changedTouches[0];
  touchStart = { x: t.clientX, y: t.clientY };
}, { passive: true });
canvas.addEventListener('touchend', (e) => {
  if (!touchStart || state.over || paused) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStart.x;
  const dy = t.clientY - touchStart.y;
  touchStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  state = setDirection(state, dir);
}, { passive: true });

function togglePause() {
  if (state.over) return;
  paused = !paused;
  pauseBtn.textContent = paused ? '繼續' : '暫停';
}

pauseBtn.addEventListener('click', togglePause);
restartBtn.addEventListener('click', newGame);
overlayRestartBtn.addEventListener('click', newGame);

// ---------- 歷史紀錄面板 ----------
function renderHistory() {
  const list = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  if (list.length === 0) {
    historyList.innerHTML = '<div id="history-empty">還沒有紀錄，玩一場試試看！</div>';
    return;
  }
  historyList.innerHTML = list.map((item) => {
    const d = new Date(item.date);
    const dateStr = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const badge = item.newBest ? '<span class="result-new-best">🏆 破紀錄</span>' : '';
    return `<div class="history-row"><span>${dateStr}</span><span>${item.score} 分</span>${badge}</div>`;
  }).join('');
}

historyLink.addEventListener('click', (e) => {
  e.preventDefault();
  renderHistory();
  historyModal.classList.remove('hidden');
});
historyClose.addEventListener('click', () => historyModal.classList.add('hidden'));
historyModal.addEventListener('click', (e) => {
  if (e.target === historyModal) historyModal.classList.add('hidden');
});

rafId = requestAnimationFrame(loop);
