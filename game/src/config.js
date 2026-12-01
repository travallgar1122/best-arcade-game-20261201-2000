// VOID BLOOM constants: sizes, speeds, points, colours and the wave table.

export const W = 1280;
export const H = 800;
export const STEP = 1 / 60;

export const COLORS = {
  space0: '#03041a',
  space1: '#0a0f3a',
  magenta: '#ff3df2',
  cyan: '#3ff6ff',
  violet: '#9b5cff',
  pink: '#ff7ab8',
  gold: '#ffd56b',
  amber: '#ffaa4d',
  red: '#ff3b5c',
  white: '#f4f0ff',
  dim: '#8a86c9',
};

export const FONT = '"Trebuchet MS", "Segoe UI", "DejaVu Sans", system-ui, sans-serif';
export const MONO = 'ui-monospace, "DejaVu Sans Mono", Menlo, Consolas, monospace';

export const PLAYER = {
  radius: 14,
  speed: 300,
  fireRate: 7, // shots per second
  damage: 1,
  bulletSpeed: 780,
  bulletLife: 1.1,
  multishot: 1,
  spread: 0.13, // radians between multishot petals
  dashSpeed: 1000,
  dashTime: 0.17,
  dashCooldown: 2.5,
  dashDamage: 3,
  hitInvuln: 1.6,
  maxHull: 3,
};

export const ENEMIES = {
  chaser: { name: 'CHASER', r: 13, hp: 2, speed: 120, points: 100, color: '#ff3df2' },
  mini: { name: 'SPORELING', r: 8, hp: 1, speed: 168, points: 60, color: '#ff7ab8' },
  splitter: { name: 'SPLITTER', r: 19, hp: 4, speed: 84, points: 150, color: '#9b5cff' },
  weaver: { name: 'WEAVER', r: 16, hp: 3, speed: 80, points: 300, color: '#3ff6ff' },
  brute: { name: 'BRUTE', r: 32, hp: 18, speed: 52, points: 600, color: '#ffaa4d' },
};

export const ENEMY_BULLET = { speed: 175, r: 6, fireEvery: 2.4, life: 7 };

export const SCORE = {
  comboWindow: 2, // seconds to chain the next kill
  comboMax: 9,
  graze: 25,
  grazeRadius: 30, // extra distance beyond contact that counts as a graze
  dashKill: 150,
  closeRange: 150, // kill this close for the close-range bonus
  closeBonus: 0.5, // fraction of base points added
  waveClear: 100, // times the wave number
};

export const WAVE = { bannerTime: 1.5, spawnDelay: 0.9 };

/** Spawn plan for wave n: how many spores, how fast, how often, and the type mix. */
export function waveSpec(n) {
  return {
    count: Math.min(8 + n * 4, 64),
    speedMul: Math.min(1 + (n - 1) * 0.07, 1.8),
    hpMul: 1 + (n - 1) * 0.08,
    interval: Math.max(0.28, 1.05 - n * 0.08),
    maxAlive: 10 + n * 3,
    weaverShoots: n >= 2,
    mix: {
      chaser: 5,
      splitter: n >= 2 ? 2 + n * 0.2 : 1,
      weaver: 1 + n * 0.4,
      brute: n >= 3 ? 0.7 + (n - 3) * 0.25 : 0,
    },
  };
}

export const UPGRADES = [
  { id: 'rapid', name: 'RAPID BLOOM', effect: '+25% fire rate', glyph: 'rapid' },
  { id: 'damage', name: 'HEAVY PETALS', effect: '+1 bullet damage', glyph: 'damage' },
  { id: 'speed', name: 'SOLAR WIND', effect: '+15% move speed', glyph: 'speed' },
  { id: 'hull', name: 'THICK SHELL', effect: '+1 max hull, repair 1', glyph: 'hull' },
  { id: 'multi', name: 'TWIN STAMEN', effect: '+1 shot per volley', glyph: 'multi' },
  { id: 'dash', name: 'QUICK PHASE', effect: '-0.4 s dash cooldown', glyph: 'dash' },
];

export const BEST_KEY = 'voidbloom.best';
