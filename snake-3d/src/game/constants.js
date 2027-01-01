export const GRID_SIZE = 20;
export const CELL_SIZE = 1.0;

/**
 * Convert integer grid coordinates (0..GRID_SIZE-1) to centered world-space coordinates.
 * @param {number} gx
 * @param {number} gz
 * @returns {{ x: number, z: number }}
 */
export function gridToWorld(gx, gz) {
  return {
    x: (gx - (GRID_SIZE - 1) / 2) * CELL_SIZE,
    z: (gz - (GRID_SIZE - 1) / 2) * CELL_SIZE,
  };
}

export const DIRS = Object.freeze({
  UP: Object.freeze({ x: 0, z: -1, name: 'UP' }),
  DOWN: Object.freeze({ x: 0, z: 1, name: 'DOWN' }),
  LEFT: Object.freeze({ x: -1, z: 0, name: 'LEFT' }),
  RIGHT: Object.freeze({ x: 1, z: 0, name: 'RIGHT' }),
});

export const DIFFICULTIES = Object.freeze({
  classic: Object.freeze({
    label: 'Classic',
    baseTickMs: 145,
    minTickMs: 72,
    speedStepMs: 2.2,
  }),
  zen: Object.freeze({
    label: 'Zen',
    baseTickMs: 175,
    minTickMs: 105,
    speedStepMs: 1.4,
  }),
  viper: Object.freeze({
    label: 'Viper',
    baseTickMs: 112,
    minTickMs: 56,
    speedStepMs: 2.6,
  }),
});

export const POINTS = Object.freeze({
  apple: 10,
  bonus: 35,
});

export const BONUS_DURATION_MS = 8500;
export const BONUS_EVERY_APPLES = 4;

export const CAMERA_MODES = Object.freeze(['cinematic', 'overhead', 'follow']);
