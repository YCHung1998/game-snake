import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, setDirection, tick, isOpposite, placeFood,
  obstacleCountForScore, growObstacles, OBSTACLE_SCORE_STEP,
} from '../snake-logic.mjs';

function fixedRng(seq) {
  let i = 0;
  return () => seq[i++ % seq.length];
}

test('createInitialState builds a 3-segment snake moving right with food placed, no walls yet', () => {
  const state = createInitialState(10, fixedRng([0]));
  assert.equal(state.snake.length, 3);
  assert.equal(state.dir, 'right');
  assert.equal(state.score, 0);
  assert.ok(state.food);
  assert.deepEqual(state.obstacles, []);
  assert.equal(state.over, false);
});

test('tick moves the snake one cell forward without growing', () => {
  const state = createInitialState(10, fixedRng([0]));
  state.food = { x: -1, y: -1 }; // 移出可及範圍，本步一定吃不到
  const before = state.snake[0];
  const next = tick(state, fixedRng([0]));
  assert.equal(next.snake.length, 3);
  assert.deepEqual(next.snake[0], { x: before.x + 1, y: before.y });
  assert.equal(next.ate, false);
});

test('eating food grows the snake and increases score', () => {
  const state = createInitialState(10, fixedRng([0]));
  const head = state.snake[0];
  state.food = { x: head.x + 1, y: head.y }; // 剛好在下一步的位置
  const next = tick(state, fixedRng([0]));
  assert.equal(next.ate, true);
  assert.equal(next.score, 1);
  assert.equal(next.snake.length, 4);
});

test('crossing the border wraps around to the opposite side (穿透邊界)', () => {
  let state = createInitialState(6, fixedRng([0]));
  state = { ...state, snake: [{ x: 5, y: 2 }, { x: 4, y: 2 }, { x: 3, y: 2 }], dir: 'right', nextDir: 'right', food: { x: -1, y: -1 }, obstacles: [] };
  const next = tick(state);
  assert.equal(next.over, false);
  assert.deepEqual(next.snake[0], { x: 0, y: 2 });
});

test('running into own body ends the game', () => {
  // 蛇身繞成一個圈，頭往右走的下一格會撞進自己身體中段（非尾巴）
  const snake = [
    { x: 2, y: 2 }, { x: 1, y: 2 }, { x: 1, y: 1 }, { x: 2, y: 1 },
    { x: 3, y: 1 }, { x: 3, y: 2 }, { x: 3, y: 3 }, { x: 2, y: 3 }, { x: 1, y: 3 },
  ];
  const state = { size: 20, snake, dir: 'right', nextDir: 'right', food: { x: -1, y: -1 }, obstacles: [], score: 0, over: false };
  const next = tick(state);
  assert.equal(next.over, true);
});

test('running into an obstacle wall ends the game', () => {
  const state = {
    size: 10,
    snake: [{ x: 4, y: 4 }, { x: 3, y: 4 }, { x: 2, y: 4 }],
    dir: 'right', nextDir: 'right',
    food: { x: -1, y: -1 },
    obstacles: [{ x: 5, y: 4 }],
    score: 0, over: false,
  };
  const next = tick(state);
  assert.equal(next.over, true);
});

test('setDirection ignores a direct reversal', () => {
  const state = createInitialState(10, fixedRng([0])); // dir: right
  const reversed = setDirection(state, 'left');
  assert.equal(reversed.nextDir, 'right');
  const turned = setDirection(state, 'up');
  assert.equal(turned.nextDir, 'up');
});

test('isOpposite recognizes opposite pairs both ways', () => {
  assert.equal(isOpposite('left', 'right'), true);
  assert.equal(isOpposite('right', 'left'), true);
  assert.equal(isOpposite('up', 'down'), true);
  assert.equal(isOpposite('up', 'left'), false);
});

test('placeFood never lands on the snake body or existing obstacles', () => {
  const snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }];
  const obstacles = [{ x: 0, y: 1 }, { x: 1, y: 1 }];
  for (let i = 0; i < 50; i++) {
    const food = placeFood(3, snake, obstacles, Math.random);
    if (food) {
      assert.ok(!snake.some((s) => s.x === food.x && s.y === food.y));
      assert.ok(!obstacles.some((o) => o.x === food.x && o.y === food.y));
    }
  }
});

test('obstacleCountForScore increases every OBSTACLE_SCORE_STEP points and is capped', () => {
  assert.equal(obstacleCountForScore(0), 0);
  assert.equal(obstacleCountForScore(OBSTACLE_SCORE_STEP - 1), 0);
  assert.equal(obstacleCountForScore(OBSTACLE_SCORE_STEP), 1);
  assert.equal(obstacleCountForScore(OBSTACLE_SCORE_STEP * 3), 3);
  assert.equal(obstacleCountForScore(10000, OBSTACLE_SCORE_STEP, 5), 5);
});

test('eating enough food spawns a new wall on the board (難度提升)', () => {
  // 用較大的棋盤，確保連續吃 OBSTACLE_SCORE_STEP 次都不會撞到邊界穿透
  let state = createInitialState(20, fixedRng([0]));
  state = { ...state, obstacles: [] };
  for (let i = 0; i < OBSTACLE_SCORE_STEP; i++) {
    const head = state.snake[0];
    state = { ...state, food: { x: head.x + 1, y: head.y } };
    state = tick(state, fixedRng([0.99])); // 挑一個離蛇身較遠的格子放食物/牆
  }
  assert.equal(state.score, OBSTACLE_SCORE_STEP);
  assert.equal(state.obstacles.length, 1);
});

test('growObstacles never places a wall on the snake or food', () => {
  const snake = [{ x: 1, y: 1 }, { x: 1, y: 2 }];
  const food = { x: 2, y: 2 };
  const result = growObstacles(5, snake, food, [], 5, Math.random);
  result.forEach((o) => {
    assert.ok(!snake.some((s) => s.x === o.x && s.y === o.y));
    assert.ok(!(o.x === food.x && o.y === food.y));
  });
  assert.equal(result.length, 5);
});

test('tick after game over is a no-op', () => {
  const state = createInitialState(10, fixedRng([0]));
  state.over = true;
  const next = tick(state);
  assert.equal(next.over, true);
  assert.equal(next.ate, false);
});
