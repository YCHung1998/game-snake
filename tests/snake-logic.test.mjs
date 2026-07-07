import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, setDirection, tick, isOpposite, placeFood,
} from '../snake-logic.mjs';

function fixedRng(seq) {
  let i = 0;
  return () => seq[i++ % seq.length];
}

test('createInitialState builds a 3-segment snake moving right with food placed', () => {
  const state = createInitialState(10, fixedRng([0]));
  assert.equal(state.snake.length, 3);
  assert.equal(state.dir, 'right');
  assert.equal(state.score, 0);
  assert.ok(state.food);
  assert.equal(state.over, false);
});

test('tick moves the snake one cell forward without growing', () => {
  const state = createInitialState(10, fixedRng([0]));
  state.food = { x: -1, y: -1 }; // 移出邊界外，本步一定吃不到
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

test('hitting the wall ends the game', () => {
  let state = createInitialState(4, fixedRng([0]));
  state = { ...state, snake: [{ x: 3, y: 2 }, { x: 2, y: 2 }, { x: 1, y: 2 }], dir: 'right', nextDir: 'right', food: { x: -1, y: -1 } };
  const next = tick(state);
  assert.equal(next.over, true);
});

test('running into own body ends the game', () => {
  // 蛇身繞成一個圈，頭往右走的下一格會撞進自己身體中段（非尾巴）
  const snake = [
    { x: 2, y: 2 }, { x: 1, y: 2 }, { x: 1, y: 1 }, { x: 2, y: 1 },
    { x: 3, y: 1 }, { x: 3, y: 2 }, { x: 3, y: 3 }, { x: 2, y: 3 }, { x: 1, y: 3 },
  ];
  const state = { size: 20, snake, dir: 'right', nextDir: 'right', food: { x: -1, y: -1 }, score: 0, over: false };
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

test('placeFood never lands on the snake body', () => {
  const snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }];
  for (let i = 0; i < 50; i++) {
    const food = placeFood(3, snake, Math.random);
    if (food) assert.ok(!snake.some((s) => s.x === food.x && s.y === food.y));
  }
});

test('tick after game over is a no-op', () => {
  const state = createInitialState(10, fixedRng([0]));
  state.over = true;
  const next = tick(state);
  assert.equal(next.over, true);
  assert.equal(next.ate, false);
});
