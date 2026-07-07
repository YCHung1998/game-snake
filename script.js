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

const BEST_KEY = 'snake-best-score';
const HISTORY_KEY = 'snake-history';
const SOUND_KEY = 'snake-sound-on';

const CELL = canvas.width / SIZE;
const START_INTERVAL = 150; // ms
const MIN_INTERVAL = 70;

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
  const cx = food.x * CELL + CELL / 2;
  const cy = food.y * CELL + CELL / 2;
  const pulse = 1 + Math.sin(performance.now() / 180) * 0.08;
  ctx.fillStyle = '#e64a3c';
  ctx.beginPath();
  ctx.arc(cx, cy, (CELL / 2 - 2) * pulse, 0, Math.PI * 2);
  ctx.fill();
}

function drawSnake(snake) {
  snake.forEach((seg, i) => {
    const isHead = i === 0;
    ctx.fillStyle = isHead ? '#8bd450' : '#4caf50';
    const pad = isHead ? 1 : 2;
    ctx.beginPath();
    const r = 5;
    const x = seg.x * CELL + pad, y = seg.y * CELL + pad, w = CELL - pad * 2, h = CELL - pad * 2;
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
    if (isHead) {
      ctx.fillStyle = '#0d1a0b';
      const eyeR = CELL * 0.08;
      const ex1 = seg.x * CELL + CELL * 0.32, ex2 = seg.x * CELL + CELL * 0.68;
      const ey = seg.y * CELL + CELL * 0.35;
      ctx.beginPath(); ctx.arc(ex1, ey, eyeR, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex2, ey, eyeR, 0, Math.PI * 2); ctx.fill();
    }
  });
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
      state = tick(state);
      if (state.ate) {
        sfxEat();
        particles.push({ x: prevHead.x, y: prevHead.y, start: ts, duration: 260 });
        interval = Math.max(MIN_INTERVAL, START_INTERVAL - state.score * 3);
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
