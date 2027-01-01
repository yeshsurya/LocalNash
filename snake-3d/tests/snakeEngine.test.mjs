import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GRID_SIZE,
  CELL_SIZE,
  gridToWorld,
  DIRS,
  DIFFICULTIES,
  POINTS,
  BONUS_DURATION_MS,
  BONUS_EVERY_APPLES,
  CAMERA_MODES,
} from '../src/game/constants.js';
import { SnakeEngine } from '../src/game/snakeEngine.js';
import { SoundEngine } from '../src/game/audio.js';

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    _map: map,
  };
}

function segmentSet(segments) {
  return new Set(segments.map((s) => `${s.x},${s.z}`));
}

test('constants exports match required game contracts', () => {
  assert.equal(GRID_SIZE, 20);
  assert.equal(CELL_SIZE, 1.0);
  assert.deepEqual(gridToWorld(0, 0), { x: -9.5, z: -9.5 });
  assert.deepEqual(gridToWorld(19, 19), { x: 9.5, z: 9.5 });
  assert.deepEqual(DIRS.UP, { x: 0, z: -1, name: 'UP' });
  assert.deepEqual(DIRS.DOWN, { x: 0, z: 1, name: 'DOWN' });
  assert.deepEqual(DIRS.LEFT, { x: -1, z: 0, name: 'LEFT' });
  assert.deepEqual(DIRS.RIGHT, { x: 1, z: 0, name: 'RIGHT' });
  assert.equal(DIFFICULTIES.classic.baseTickMs, 145);
  assert.equal(DIFFICULTIES.zen.baseTickMs, 175);
  assert.equal(DIFFICULTIES.viper.baseTickMs, 112);
  assert.deepEqual(POINTS, { apple: 10, bonus: 35 });
  assert.equal(BONUS_DURATION_MS, 8500);
  assert.equal(BONUS_EVERY_APPLES, 4);
  assert.deepEqual([...CAMERA_MODES], ['cinematic', 'overhead', 'follow']);
});

test('initial state: centered length-4 snake facing RIGHT in menu status with valid food', () => {
  const engine = new SnakeEngine();

  assert.equal(engine.status, 'menu');
  assert.equal(engine.difficulty, 'classic');
  assert.equal(engine.length, 4);
  assert.equal(engine.direction.name, 'RIGHT');
  assert.equal(engine.score, 0);
  assert.equal(engine.bestScore, 0);
  assert.equal(engine.applesEaten, 0);
  assert.equal(engine.bonusFood, null);
  assert.equal(engine.deathReason, null);
  assert.equal(engine.tickMs, DIFFICULTIES.classic.baseTickMs);
  assert.equal(engine.speedMultiplier, 1);
  assert.equal(engine.tickAlpha, 0);

  // Segments ordered head -> tail, facing right
  for (let i = 0; i < engine.segments.length - 1; i++) {
    assert.equal(engine.segments[i].x, engine.segments[i + 1].x + 1);
    assert.equal(engine.segments[i].z, engine.segments[i + 1].z);
  }

  // Food spawned inside grid and not on snake
  assert.ok(engine.food);
  assert.equal(engine.food.type, 'apple');
  assert.ok(engine.food.x >= 0 && engine.food.x < GRID_SIZE);
  assert.ok(engine.food.z >= 0 && engine.food.z < GRID_SIZE);
  assert.equal(segmentSet(engine.segments).has(`${engine.food.x},${engine.food.z}`), false);
});

test('movement advances one grid cell per tick and respects pause/menu states', () => {
  const stateChanges = [];
  const engine = new SnakeEngine({
    callbacks: { onStateChange: ({ status }) => stateChanges.push(status) },
  });

  const initialHead = { ...engine.segments[0] };

  // Should not move while in menu
  engine.update(engine.tickMs * 3);
  assert.deepEqual(engine.segments[0], initialHead);

  engine.start('classic');
  // Place food out of the way so movement is pure non-eating
  engine.food = { x: 0, z: 0, type: 'apple' };

  // Half tick updates tickAlpha without moving segments
  engine.update(engine.tickMs / 2);
  assert.deepEqual(engine.segments[0], initialHead);
  assert.ok(Math.abs(engine.tickAlpha - 0.5) < 1e-6);

  // Complete the tick
  engine.update(engine.tickMs / 2);
  assert.deepEqual(engine.segments[0], { x: initialHead.x + 1, z: initialHead.z });
  assert.deepEqual(engine.prevSegments[0], initialHead);
  assert.equal(engine.length, 4);

  // Pause freezes updates
  engine.togglePause();
  assert.equal(engine.status, 'paused');
  engine.update(engine.tickMs * 5);
  assert.deepEqual(engine.segments[0], { x: initialHead.x + 1, z: initialHead.z });

  // Resume continues
  engine.togglePause();
  assert.equal(engine.status, 'playing');
  engine.update(engine.tickMs);
  assert.deepEqual(engine.segments[0], { x: initialHead.x + 2, z: initialHead.z });

  // Reset to menu
  engine.resetToMenu();
  assert.equal(engine.status, 'menu');
  assert.deepEqual(stateChanges, ['playing', 'paused', 'playing', 'menu']);
});

test('2-step turn buffer, duplicate rejection, and 180-degree reversal rejection', () => {
  const turns = [];
  const engine = new SnakeEngine({
    callbacks: { onTurn: ({ dir }) => turns.push(dir.name) },
  });
  engine.start('classic');
  engine.food = { x: 0, z: 0, type: 'apple' };

  const startHead = { ...engine.segments[0] };

  // Moving RIGHT: reject LEFT (180 deg) and RIGHT (duplicate)
  assert.equal(engine.queueDirection('LEFT'), false);
  assert.equal(engine.queueDirection('RIGHT'), false);

  // Queue UP then LEFT (classic quick U-turn in 2 ticks)
  assert.equal(engine.queueDirection('UP'), true);
  // Reject 180 deg relative to queued UP (DOWN) and duplicate UP
  assert.equal(engine.queueDirection('DOWN'), false);
  assert.equal(engine.queueDirection('UP'), false);

  assert.equal(engine.queueDirection('LEFT'), true);
  // Queue is now full (max 2)
  assert.equal(engine.queueDirection('DOWN'), false);

  // Tick 1: turns UP
  engine.update(engine.tickMs);
  assert.equal(engine.direction.name, 'UP');
  assert.deepEqual(engine.segments[0], { x: startHead.x, z: startHead.z - 1 });

  // Tick 2: turns LEFT (safe 180-degree U-turn across 2 rows!)
  engine.update(engine.tickMs);
  assert.equal(engine.direction.name, 'LEFT');
  assert.deepEqual(engine.segments[0], { x: startHead.x - 1, z: startHead.z - 1 });
  assert.equal(engine.status, 'playing');

  assert.deepEqual(turns, ['UP', 'LEFT']);
});

test('eating apple grows snake, updates score/bestScore, persists storage, and ramps speed', () => {
  const storage = createMockStorage();
  const eatEvents = [];
  const engine = new SnakeEngine({
    difficulty: 'classic',
    storage,
    callbacks: { onEat: (payload) => eatEvents.push(payload) },
  });
  engine.start();

  const head = engine.segments[0];
  const tailBefore = { ...engine.segments[engine.segments.length - 1] };
  const tickBefore = engine.tickMs;

  // Place apple directly ahead of head
  engine.food = { x: head.x + 1, z: head.z, type: 'apple' };

  engine.update(tickBefore);

  assert.equal(engine.length, 5);
  assert.equal(engine.score, POINTS.apple);
  assert.equal(engine.bestScore, POINTS.apple);
  assert.equal(engine.applesEaten, 1);
  assert.ok(engine.tickMs < tickBefore);
  assert.ok(engine.speedMultiplier > 1);

  // Tail remained in place during growth tick
  assert.deepEqual(engine.segments[engine.segments.length - 1], tailBefore);

  // New apple spawned off snake
  assert.ok(engine.food);
  assert.equal(segmentSet(engine.segments).has(`${engine.food.x},${engine.food.z}`), false);

  // Callback payload
  assert.equal(eatEvents.length, 1);
  assert.deepEqual(eatEvents[0], {
    food: { x: head.x + 1, z: head.z, type: 'apple' },
    score: POINTS.apple,
    length: 5,
    grew: true,
    isBonus: false,
  });

  // New engine using same storage loads persisted bestScore
  const engine2 = new SnakeEngine({ storage });
  assert.equal(engine2.bestScore, POINTS.apple);
});

test('tail-vacancy rule: moving into vacating tail cell on non-growing tick is valid', () => {
  const engine = new SnakeEngine();
  engine.start('classic');

  // Arrange a tight 2x2 clockwise loop:
  // head (5,5) -> (6,5) -> (6,6) -> tail (5,6), currently heading UP (wait: head at 5,5 came from 6,5 so heading LEFT, turn DOWN into 5,6!)
  engine.segments = [
    { x: 5, z: 5 }, // head
    { x: 6, z: 5 },
    { x: 6, z: 6 },
    { x: 5, z: 6 }, // tail directly below head
  ];
  engine.prevSegments = engine.segments.map((s) => ({ ...s }));
  engine.direction = DIRS.LEFT;
  engine.food = { x: 0, z: 0, type: 'apple' };

  assert.equal(engine.queueDirection('DOWN'), true);
  engine.update(engine.tickMs);

  assert.equal(engine.status, 'playing');
  assert.equal(engine.deathReason, null);
  assert.deepEqual(engine.segments, [
    { x: 5, z: 6 },
    { x: 5, z: 5 },
    { x: 6, z: 5 },
    { x: 6, z: 6 },
  ]);
});

test('wall collision triggers gameover with reason wall and keeps segments in bounds', () => {
  const deaths = [];
  const engine = new SnakeEngine({
    callbacks: { onDie: (info) => deaths.push(info) },
  });
  engine.start('viper');
  engine.food = { x: 0, z: 0, type: 'apple' };

  // Place head at right edge facing RIGHT
  engine.segments = [
    { x: GRID_SIZE - 1, z: 5 },
    { x: GRID_SIZE - 2, z: 5 },
    { x: GRID_SIZE - 3, z: 5 },
    { x: GRID_SIZE - 4, z: 5 },
  ];
  engine.prevSegments = engine.segments.map((s) => ({ ...s }));
  engine.direction = DIRS.RIGHT;

  engine.update(engine.tickMs);

  assert.equal(engine.status, 'gameover');
  assert.equal(engine.deathReason, 'wall');
  assert.equal(engine.segments[0].x, GRID_SIZE - 1);
  assert.equal(deaths.length, 1);
  assert.equal(deaths[0].reason, 'wall');
  assert.equal(deaths[0].length, 4);
});

test('self collision triggers gameover with reason self', () => {
  const deaths = [];
  const engine = new SnakeEngine({
    callbacks: { onDie: (info) => deaths.push(info) },
  });
  engine.start('classic');
  engine.food = { x: 0, z: 0, type: 'apple' };

  // 5-segment snake where turning DOWN hits non-tail body segment (5,6)
  engine.segments = [
    { x: 5, z: 5 }, // head
    { x: 6, z: 5 },
    { x: 6, z: 6 },
    { x: 5, z: 6 }, // non-tail body segment!
    { x: 4, z: 6 }, // tail
  ];
  engine.prevSegments = engine.segments.map((s) => ({ ...s }));
  engine.direction = DIRS.LEFT;

  assert.equal(engine.queueDirection('DOWN'), true);
  engine.update(engine.tickMs);

  assert.equal(engine.status, 'gameover');
  assert.equal(engine.deathReason, 'self');
  assert.equal(deaths.length, 1);
  assert.equal(deaths[0].reason, 'self');
});

test('bonus fruit spawns every BONUS_EVERY_APPLES apples, expires after BONUS_DURATION_MS, and awards bonus points when eaten', () => {
  const spawns = [];
  let expiredCount = 0;
  const eatEvents = [];

  const engine = new SnakeEngine({
    callbacks: {
      onBonusSpawn: ({ bonus }) => spawns.push(bonus),
      onBonusExpire: () => {
        expiredCount += 1;
      },
      onEat: (e) => eatEvents.push(e),
    },
  });
  engine.start('classic');

  // Feed 4 apples in a row (keeping snake safely away from walls)
  for (let i = 0; i < BONUS_EVERY_APPLES; i++) {
    const head = engine.segments[0];
    engine.food = { x: head.x + 1, z: head.z, type: 'apple' };
    engine.update(engine.tickMs);
  }

  assert.equal(engine.applesEaten, BONUS_EVERY_APPLES);
  assert.equal(spawns.length, 1);
  assert.ok(engine.bonusFood);
  assert.equal(engine.bonusFood.type, 'bonus');
  assert.equal(engine.bonusFood.remainingRatio, 1);

  // Bonus food never overlaps snake or regular apple
  const occupied = segmentSet(engine.segments);
  assert.equal(occupied.has(`${engine.bonusFood.x},${engine.bonusFood.z}`), false);
  assert.notEqual(
    `${engine.bonusFood.x},${engine.bonusFood.z}`,
    `${engine.food.x},${engine.food.z}`,
  );

  // Advance half the bonus duration (looping safely in center so we don't hit walls)
  engine.segments = [
    { x: 10, z: 10 },
    { x: 9, z: 10 },
    { x: 8, z: 10 },
    { x: 7, z: 10 },
  ];
  engine.prevSegments = engine.segments.map((s) => ({ ...s }));
  engine.direction = DIRS.RIGHT;
  engine.food = { x: 0, z: 0, type: 'apple' };

  // Test partial countdown without ticking into wall
  const halfStep = 50;
  engine.update(halfStep);
  assert.ok(engine.bonusFood.remainingRatio < 1);
  assert.ok(engine.bonusFood.remainingRatio > 0.99);

  // Let bonus expire by looping in a safe square
  let elapsed = halfStep;
  const squareDirs = ['DOWN', 'LEFT', 'UP', 'RIGHT'];
  let dirIdx = 0;
  while (elapsed < BONUS_DURATION_MS + 200 && engine.bonusFood !== null) {
    engine.queueDirection(squareDirs[dirIdx % 4]);
    dirIdx += 1;
    const step = engine.tickMs;
    engine.update(step);
    elapsed += step;
  }

  assert.equal(engine.bonusFood, null);
  assert.equal(expiredCount, 1);

  // Now feed 4 more apples to spawn a second bonus and eat it!
  engine.segments = [
    { x: 4, z: 10 },
    { x: 3, z: 10 },
    { x: 2, z: 10 },
    { x: 1, z: 10 },
  ];
  engine.prevSegments = engine.segments.map((s) => ({ ...s }));
  engine.direction = DIRS.RIGHT;

  for (let i = 0; i < BONUS_EVERY_APPLES; i++) {
    const head = engine.segments[0];
    engine.food = { x: head.x + 1, z: head.z, type: 'apple' };
    engine.update(engine.tickMs);
  }

  assert.ok(engine.bonusFood);
  const headBeforeBonus = engine.segments[0];
  const scoreBeforeBonus = engine.score;
  const lenBeforeBonus = engine.length;

  // Move bonus directly ahead of head and eat it
  engine._bonus.x = headBeforeBonus.x + 1;
  engine._bonus.z = headBeforeBonus.z;
  engine.food = { x: 0, z: 0, type: 'apple' };

  engine.update(engine.tickMs);

  assert.equal(engine.bonusFood, null);
  assert.equal(engine.score, scoreBeforeBonus + POINTS.bonus);
  assert.equal(engine.length, lenBeforeBonus + 1);
  const lastEat = eatEvents[eatEvents.length - 1];
  assert.equal(lastEat.isBonus, true);
  assert.equal(lastEat.grew, true);
});

test('getInterpolatedPoints() is continuous across normal and growing ticks', () => {
  const engine = new SnakeEngine();
  engine.start('classic');

  const startHead = { ...engine.segments[0] };
  engine.food = { x: 0, z: 0, type: 'apple' };

  // Normal tick: advance 1 tick then inspect alpha=0, 0.5, 0.999
  engine.update(engine.tickMs);
  const pts0 = engine.getInterpolatedPoints();
  assert.equal(pts0.length, engine.segments.length);
  assert.deepEqual(pts0[0], gridToWorld(startHead.x, startHead.z));

  engine.update(engine.tickMs * 0.5);
  const ptsMid = engine.getInterpolatedPoints();
  assert.equal(ptsMid.length, engine.segments.length);
  assert.ok(
    Math.abs(ptsMid[0].x - gridToWorld(startHead.x + 0.5, startHead.z).x) < 1e-6,
  );

  // Just before tick boundary -> across boundary continuity check
  engine.update(engine.tickMs * 0.499);
  const ptsAlmostEnd = engine.getInterpolatedPoints();
  engine.update(engine.tickMs * 0.001);
  const ptsNextStart = engine.getInterpolatedPoints();
  for (let i = 0; i < ptsAlmostEnd.length; i++) {
    const dx = ptsNextStart[i].x - ptsAlmostEnd[i].x;
    const dz = ptsNextStart[i].z - ptsAlmostEnd[i].z;
    assert.ok(Math.hypot(dx, dz) < 0.01, `segment ${i} jumped across tick boundary`);
  }

  // Growing tick continuity: place apple right ahead and trigger growth
  const headPreEat = { ...engine.segments[0] };
  const tailPreEat = { ...engine.segments[engine.segments.length - 1] };
  engine.food = { x: headPreEat.x + 1, z: headPreEat.z, type: 'apple' };
  engine.update(engine.tickMs);

  // Now segments.length === 5, prevSegments.length === 4, tickAlpha === 0
  assert.equal(engine.segments.length, 5);
  assert.equal(engine.prevSegments.length, 4);

  const growPtsStart = engine.getInterpolatedPoints();
  assert.equal(growPtsStart.length, 5);
  assert.deepEqual(growPtsStart[0], gridToWorld(headPreEat.x, headPreEat.z));
  assert.deepEqual(growPtsStart[4], gridToWorld(tailPreEat.x, tailPreEat.z));

  // Halfway through growing tick interpolation
  engine.update(engine.tickMs * 0.5);
  const growPtsMid = engine.getInterpolatedPoints();
  assert.equal(growPtsMid.length, 5);
  assert.ok(
    Math.abs(growPtsMid[0].x - gridToWorld(headPreEat.x + 0.5, headPreEat.z).x) < 1e-6,
  );
  // Tail stays anchored cleanly while body extends
  assert.deepEqual(growPtsMid[4], gridToWorld(tailPreEat.x, tailPreEat.z));

  // Snapshot returns serializable state
  const snap = engine.getSnapshot();
  assert.equal(snap.length, 5);
  assert.equal(snap.status, 'playing');
  assert.equal(snap.direction, 'RIGHT');
});

test('SoundEngine safely no-ops in headless/Node environments without AudioContext', () => {
  const sound = new SoundEngine();
  assert.equal(sound.isMuted(), false);
  assert.equal(sound.init(), false);

  // None of these should throw when AudioContext is unavailable
  sound.playEat(false);
  sound.playEat(true);
  sound.playTurn();
  sound.playBonusSpawn();
  sound.playDie();
  sound.updateSlither(0.6, true);

  sound.setMuted(true);
  assert.equal(sound.isMuted(), true);
  sound.playEat(false);
  sound.dispose();
});
