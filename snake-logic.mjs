// 貪吃蛇核心邏輯（純函式，無 DOM 依賴，可在瀏覽器與 Node 測試中共用）

export const SIZE = 20;

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

export function isOpposite(a, b) {
  return OPPOSITE[a] === b;
}

function step(pos, dir) {
  switch (dir) {
    case 'up': return { x: pos.x, y: pos.y - 1 };
    case 'down': return { x: pos.x, y: pos.y + 1 };
    case 'left': return { x: pos.x - 1, y: pos.y };
    case 'right': return { x: pos.x + 1, y: pos.y };
    default: return pos;
  }
}

function sameCell(a, b) { return a.x === b.x && a.y === b.y; }

/**
 * 在不與蛇身重疊的格子隨機放食物。
 * @param {number} size
 * @param {{x:number,y:number}[]} snake
 * @param {() => number} rng
 */
export function placeFood(size, snake, rng = Math.random) {
  const free = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!snake.some((s) => s.x === x && s.y === y)) free.push({ x, y });
    }
  }
  if (free.length === 0) return null;
  return free[Math.floor(rng() * free.length)];
}

/**
 * 建立初始狀態。
 * @param {number} size
 * @param {() => number} rng
 */
export function createInitialState(size = SIZE, rng = Math.random) {
  const mid = Math.floor(size / 2);
  const snake = [
    { x: mid, y: mid },
    { x: mid - 1, y: mid },
    { x: mid - 2, y: mid },
  ];
  return {
    size,
    snake,
    dir: 'right',
    nextDir: 'right',
    food: placeFood(size, snake, rng),
    score: 0,
    over: false,
  };
}

/**
 * 要求改變方向（會忽略直接反向，避免自撞方向鍵誤觸自殺）。
 */
export function setDirection(state, dir) {
  if (!['up', 'down', 'left', 'right'].includes(dir)) return state;
  if (isOpposite(dir, state.dir)) return state;
  return { ...state, nextDir: dir };
}

/**
 * 走一步。回傳新的 state，並附上 ate（本次是否吃到食物）方便播音效/特效。
 * @param {object} state
 * @param {() => number} rng
 */
export function tick(state, rng = Math.random) {
  if (state.over) return { ...state, ate: false };

  const dir = state.nextDir;
  const head = step(state.snake[0], dir);
  const size = state.size;

  const hitWall = head.x < 0 || head.x >= size || head.y < 0 || head.y >= size;
  const willEat = state.food && sameCell(head, state.food);
  const bodyToCheck = willEat ? state.snake : state.snake.slice(0, -1);
  const hitSelf = bodyToCheck.some((s) => sameCell(s, head));

  if (hitWall || hitSelf) {
    return { ...state, dir, over: true, ate: false };
  }

  const newSnake = [head, ...state.snake];
  if (!willEat) newSnake.pop();

  const newState = {
    ...state,
    snake: newSnake,
    dir,
    score: willEat ? state.score + 1 : state.score,
    over: false,
    ate: willEat,
  };

  if (willEat) {
    newState.food = placeFood(size, newSnake, rng);
  }

  return newState;
}
