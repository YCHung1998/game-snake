// 貪吃蛇核心邏輯（純函式，無 DOM 依賴，可在瀏覽器與 Node 測試中共用）

export const SIZE = 20;

// 每吃到這麼多分，棋盤上就會多長出一面牆（難度隨分數提升）
export const OBSTACLE_SCORE_STEP = 5;
// 牆壁數量上限，避免高分後棋盤被塞滿無法遊玩
export const MAX_OBSTACLES = 18;

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

export function isOpposite(a, b) {
  return OPPOSITE[a] === b;
}

function wrap(v, size) { return ((v % size) + size) % size; }

// 邊界可穿透：走出邊界會從另一側出現
function step(pos, dir, size) {
  switch (dir) {
    case 'up': return { x: pos.x, y: wrap(pos.y - 1, size) };
    case 'down': return { x: pos.x, y: wrap(pos.y + 1, size) };
    case 'left': return { x: wrap(pos.x - 1, size), y: pos.y };
    case 'right': return { x: wrap(pos.x + 1, size), y: pos.y };
    default: return pos;
  }
}

function sameCell(a, b) { return a.x === b.x && a.y === b.y; }
function occupied(cells, pos) { return cells.some((c) => sameCell(c, pos)); }

/**
 * 目前分數應該存在的牆壁數量（每 OBSTACLE_SCORE_STEP 分多一面牆，上限 MAX_OBSTACLES）。
 */
export function obstacleCountForScore(score, step = OBSTACLE_SCORE_STEP, max = MAX_OBSTACLES) {
  return Math.min(max, Math.floor(score / step));
}

/**
 * 在不與蛇身/牆壁重疊的格子隨機放食物。
 */
export function placeFood(size, snake, obstacles = [], rng = Math.random) {
  const blocked = [...snake, ...obstacles];
  const free = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!occupied(blocked, { x, y })) free.push({ x, y });
    }
  }
  if (free.length === 0) return null;
  return free[Math.floor(rng() * free.length)];
}

/**
 * 補齊牆壁數量到 targetCount（用於難度隨分數提升時新增牆壁）。
 * 不會放在蛇身、食物或既有牆壁上。
 */
export function growObstacles(size, snake, food, obstacles, targetCount, rng = Math.random) {
  const result = obstacles.slice();
  let guard = size * size; // 避免棋盤太滿時無窮迴圈
  while (result.length < targetCount && guard-- > 0) {
    const blocked = [...snake, ...result, ...(food ? [food] : [])];
    const free = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!occupied(blocked, { x, y })) free.push({ x, y });
      }
    }
    if (free.length === 0) break;
    result.push(free[Math.floor(rng() * free.length)]);
  }
  return result;
}

/**
 * 建立初始狀態。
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
    food: placeFood(size, snake, [], rng),
    obstacles: [],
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
 */
export function tick(state, rng = Math.random) {
  if (state.over) return { ...state, ate: false };

  const dir = state.nextDir;
  const size = state.size;
  const obstacles = state.obstacles || [];
  const head = step(state.snake[0], dir, size);

  const willEat = state.food && sameCell(head, state.food);
  const bodyToCheck = willEat ? state.snake : state.snake.slice(0, -1);
  const hitSelf = occupied(bodyToCheck, head);
  const hitWall = occupied(obstacles, head);

  if (hitSelf || hitWall) {
    return { ...state, dir, over: true, ate: false };
  }

  const newSnake = [head, ...state.snake];
  if (!willEat) newSnake.pop();

  const newScore = willEat ? state.score + 1 : state.score;
  let newObstacles = obstacles;
  let newFood = state.food;

  if (willEat) {
    const target = obstacleCountForScore(newScore);
    newObstacles = target > obstacles.length
      ? growObstacles(size, newSnake, state.food, obstacles, target, rng)
      : obstacles;
    newFood = placeFood(size, newSnake, newObstacles, rng);
  }

  return {
    ...state,
    snake: newSnake,
    dir,
    score: newScore,
    obstacles: newObstacles,
    food: newFood,
    over: false,
    ate: willEat,
  };
}
