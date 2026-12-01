// VOID BLOOM: game loop, state machine (title, playing, upgrade, paused, gameover) and wiring.
import { W, H, STEP, BEST_KEY } from './config.js';
import { makeRng } from './random.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, resetWorld, updateWorld, updateAmbient, updateDrift, applyUpgrade, spawnEnemy } from './world.js';
import { createBackdrop, drawWorld } from './render.js';
import { drawHud, drawTitle, drawUpgrade, drawPaused, drawGameOver, drawReticle, cardRects } from './hud.js';
import { SHOT_MODES, stageShot, markShotReady } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') ?? '1', 10) || 1;
const rng = makeRng(seed);
const world = createWorld(rng);
const backdrop = createBackdrop(seed);

let state = 'title';
let best = loadBest();
let stateAge = 0;
let aim = null;

function loadBest() {
  try {
    return Number.parseInt(localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest() {
  if (world.score <= best) return;
  best = world.score;
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // storage unavailable (private mode): BEST lasts for this session only
  }
}

function setState(next) {
  state = next;
  stateAge = 0;
  canvas.style.cursor = next === 'playing' ? 'none' : 'default';
}

/** Title backdrop: a few spores drifting around the panel. */
function setupTitle() {
  resetWorld(world);
  world.enemies = [];
  for (let i = 0; i < 7; i++) {
    const type = ['chaser', 'weaver', 'splitter', 'brute', 'mini', 'chaser', 'weaver'][i];
    const left = i % 2 === 0;
    const e = spawnEnemy(world, type, left ? rng.range(60, 260) : rng.range(1020, 1220), rng.range(120, 720));
    e.vx = rng.range(-18, 18);
    e.vy = rng.range(-10, 10);
  }
  setState('title');
}

function newGame() {
  resetWorld(world);
  setState('playing');
}

function draw(muted = false) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawWorld(ctx, world, backdrop, { hidePlayer: state === 'title' });
  const inPlay = state === 'playing' || state === 'paused' || state === 'upgrade';
  drawHud(ctx, world, best, muted, inPlay);
  if (state === 'title') drawTitle(ctx, world.t, best);
  else if (state === 'upgrade') drawUpgrade(ctx, world, hoverCard());
  else if (state === 'paused') drawPaused(ctx);
  else if (state === 'gameover') drawGameOver(ctx, world, best, world.t);
  if (state === 'playing') drawReticle(ctx, aim ?? input.mouse, world.t);
}

function publish() {
  window.__voidbloom = { score: world.score, wave: world.wave, lives: world.lives, state, t: Math.round(world.t * 100) / 100 };
}

// ---------- shot modes: draw once, never loop ----------

const shot = params.get('shot');
let input = { mouse: { x: W / 2, y: H / 2 } };

if (SHOT_MODES.includes(shot)) {
  const staged = stageShot(shot, world, best);
  state = staged.state;
  best = staged.best;
  aim = staged.aim ? { x: staged.aim.aimX, y: staged.aim.aimY } : null;
  draw();
  publish();
  markShotReady();
} else {
  const audio = createAudio();
  input = createInput(canvas, () => audio.unlock());
  let pendingDash = false;

  function drainSfx() {
    for (const name of new Set(world.sfx)) audio.play(name);
    world.sfx.length = 0;
  }

  function handleKeys() {
    if (input.take('KeyM')) audio.toggleMute();
    if (input.take('KeyR') && state !== 'title') return newGame();
    const click = input.takeClick();
    if (state === 'title') {
      if (input.take('Enter', 'NumpadEnter') || click) newGame();
    } else if (state === 'playing') {
      if (input.take('KeyP', 'Escape')) setState('paused');
      if (input.take('ShiftLeft', 'ShiftRight')) pendingDash = true;
    } else if (state === 'paused') {
      if (input.take('KeyP', 'Escape') || click) setState('playing');
    } else if (state === 'upgrade') {
      let pick = -1;
      if (input.take('Digit1', 'Numpad1')) pick = 0;
      else if (input.take('Digit2', 'Numpad2')) pick = 1;
      else if (input.take('Digit3', 'Numpad3')) pick = 2;
      else if (click && stateAge > 0.3) pick = hoverCard();
      if (pick >= 0 && applyUpgrade(world, pick)) setState('playing');
    } else if (state === 'gameover') {
      if ((click || input.take('Enter', 'NumpadEnter')) && stateAge > 0.6) newGame();
    }
  }

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    stateAge += dt;
    handleKeys();
    if (state === 'playing') {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 6) {
        const axes = input.axes();
        updateWorld(world, STEP, { mx: axes.x, my: axes.y, aimX: input.mouse.x, aimY: input.mouse.y, fire: input.firing(), dash: pendingDash });
        pendingDash = false;
        acc -= STEP;
        steps++;
      }
      if (world.over) {
        saveBest();
        setState('gameover');
      } else if (world.phase === 'cleared') setState('upgrade');
    } else {
      acc = 0;
      if (state === 'title') updateDrift(world, dt);
      else if (state === 'upgrade' || state === 'gameover') updateAmbient(world, dt);
    }
    drainSfx();
    draw(audio.muted);
    publish();
    input.endFrame();
    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') setState('paused');
  });

  setupTitle();
  publish();
  requestAnimationFrame(frame);
}

/** Index of the upgrade card under the mouse, or -1. */
function hoverCard() {
  const m = input.mouse;
  return cardRects().findIndex((r) => m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h);
}
