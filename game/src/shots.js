// Frozen screenshot frames for ?shot=start|play|end. Each stages the world once from the seeded
// rng; main.js draws a single frame and sets window.__shotReady. Nothing here runs in normal play.
import { COLORS } from './config.js';
import { resetWorld, startWave, spawnEnemy, burst, floatText, updateAmbient } from './world.js';

export const SHOT_MODES = ['start', 'play', 'end'];

function place(w, list) {
  for (const [type, x, y, extra] of list) {
    const e = spawnEnemy(w, type, x, y);
    e.age = w.rng.range(0, 6);
    Object.assign(e, extra || {});
  }
}

function stageStart(w) {
  resetWorld(w);
  w.enemies = [];
  place(w, [
    ['chaser', 150, 260, { vx: 14, vy: 6 }],
    ['weaver', 1130, 210, { vx: -10, vy: 8 }],
    ['splitter', 190, 620, { vx: 8, vy: -10 }],
    ['brute', 1110, 600, { vx: -6, vy: -4 }],
    ['mini', 300, 450, { vx: 18, vy: 4 }],
    ['chaser', 990, 420, { vx: -12, vy: 10 }],
    ['mini', 1210, 380, { vx: -16, vy: -6 }],
  ]);
  w.t = 3.2;
  return 'title';
}

function stagePlay(w) {
  resetWorld(w);
  startWave(w, 3);
  w.bannerT = 0;
  w.spawnLeft = 9;
  w.stats.multishot = 2;
  w.stats.fireRate = 8.75;
  const p = w.player;
  p.x = 600;
  p.y = 470;
  const aimX = 930;
  const aimY = 250;
  p.angle = Math.atan2(aimY - p.y, aimX - p.x);
  p.dashCd = 1.3;
  place(w, [
    ['brute', 930, 240, { hp: 13 }],
    ['brute', 210, 190],
    ['weaver', 1060, 540],
    ['weaver', 390, 130],
    ['weaver', 820, 680],
    ['chaser', 760, 520],
    ['chaser', 470, 610],
    ['chaser', 300, 440],
    ['chaser', 1120, 330],
    ['chaser', 150, 690],
    ['splitter', 1000, 720],
    ['splitter', 640, 150],
    ['mini', 500, 330],
    ['mini', 470, 300],
  ]);
  for (const e of w.enemies) {
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    e.vx = Math.cos(a) * e.speed;
    e.vy = Math.sin(a) * e.speed;
  }
  // a volley in flight along the aim line
  for (let i = 0; i < 6; i++) {
    for (const s of [-1, 1]) {
      const a = p.angle + s * 0.065;
      const d = 40 + i * 52;
      w.bullets.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, vx: Math.cos(a) * 780, vy: Math.sin(a) * 780, life: 1, dmg: 1 });
    }
  }
  // weaver spores drifting toward the player, one sliding past for a graze
  const orbs = [
    [1000, 520],
    [960, 505],
    [430, 175],
    [470, 225],
    [800, 640],
    [640, 440],
  ];
  for (const [x, y] of orbs) {
    const a = Math.atan2(p.y - y, p.x - x);
    w.ebullets.push({ x, y, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, r: 6, life: 5, near: true, grazed: true });
  }
  // a fresh kill: debris, score popup and a bonus tag
  burst(w, 760, 360, COLORS.magenta, 34, 360, 3.4);
  burst(w, 760, 360, COLORS.white, 10, 260, 2);
  burst(w, 330, 300, COLORS.violet, 24, 300, 3);
  updateAmbient(w, 0.12);
  floatText(w, 760, 340, '+450', COLORS.gold, 24, 0.9);
  floatText(w, 760, 380, 'CLOSE BONUS', COLORS.cyan, 14, 0.9);
  floatText(w, 600, 522, 'GRAZE +25', COLORS.violet, 15, 0.6);
  floatText(w, 330, 285, '+300', COLORS.gold, 22, 0.7);
  w.score = 1250;
  w.lives = 2;
  w.combo = 3;
  w.comboTimer = 1.4;
  w.t = 14.6;
  return { aimX, aimY };
}

function stageEnd(w) {
  resetWorld(w);
  startWave(w, 5);
  w.bannerT = 0;
  place(w, [
    ['brute', 260, 230],
    ['weaver', 1060, 180],
    ['chaser', 980, 640],
    ['chaser', 220, 600],
    ['splitter', 1150, 460],
    ['mini', 120, 400],
  ]);
  const p = w.player;
  p.x = 640;
  p.y = 420;
  burst(w, p.x, p.y, COLORS.magenta, 70, 520, 4);
  burst(w, p.x, p.y, COLORS.cyan, 40, 420, 3);
  updateAmbient(w, 0.25);
  w.score = 2840;
  w.lives = 0;
  w.over = true;
  w.killedBy = 'BRUTE';
  w.t = 61.5;
  return 'gameover';
}

/** Stages the world for a shot mode; returns the state to draw, the BEST to show and the aim point. */
export function stageShot(mode, w, storedBest) {
  if (mode === 'start') return { state: stageStart(w), best: storedBest, aim: null };
  if (mode === 'play') return { state: 'playing', best: Math.max(storedBest, 4120), aim: stagePlay(w) };
  return { state: stageEnd(w), best: Math.max(storedBest, 2840), aim: null };
}

export function markShotReady() {
  window.__shotReady = true;
}
