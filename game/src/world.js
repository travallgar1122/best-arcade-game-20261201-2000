// The simulation: player, spores, bullets, particles, waves, spawning, upgrades, collisions,
// scoring, combo, graze, lives and game over. It never draws and never plays sound: it pushes
// sound names onto w.sfx for main.js to drain.
import { W, H, PLAYER, ENEMIES, ENEMY_BULLET, SCORE, WAVE, UPGRADES, COLORS, waveSpec } from './config.js';

const TAU = Math.PI * 2;

export function createWorld(rng) {
  const w = { rng };
  resetWorld(w);
  return w;
}

export function resetWorld(w) {
  Object.assign(w, {
    t: 0,
    score: 0,
    wave: 1,
    lives: PLAYER.maxHull,
    combo: 0,
    comboTimer: 0,
    kills: 0,
    over: false,
    killedBy: '',
    phase: 'wave',
    stats: {
      fireRate: PLAYER.fireRate,
      damage: PLAYER.damage,
      speed: PLAYER.speed,
      maxHull: PLAYER.maxHull,
      multishot: PLAYER.multishot,
      dashCooldown: PLAYER.dashCooldown,
    },
    player: { x: W / 2, y: H / 2 + 60, vx: 0, vy: 0, angle: -Math.PI / 2, r: PLAYER.radius, inv: 0, dashT: 0, dashCd: 0, dashId: 0, dashX: 0, dashY: 0, fireCd: 0 },
    enemies: [],
    bullets: [],
    ebullets: [],
    particles: [],
    texts: [],
    spawnLeft: 0,
    spawnTimer: 0,
    bannerT: 0,
    shake: 0,
    flash: 0,
    choices: [],
    sfx: [],
  });
  startWave(w, 1);
}

export function startWave(w, n) {
  w.wave = n;
  w.spec = waveSpec(n);
  w.spawnLeft = w.spec.count;
  w.spawnTimer = WAVE.spawnDelay;
  w.bannerT = WAVE.bannerTime;
  w.phase = 'wave';
}

// ---------- spawning ----------

function pickType(w) {
  const mix = Object.entries(w.spec.mix).filter(([, v]) => v > 0);
  let roll = w.rng.next() * mix.reduce((s, [, v]) => s + v, 0);
  for (const [type, weight] of mix) {
    roll -= weight;
    if (roll <= 0) return type;
  }
  return 'chaser';
}

function edgePoint(w, margin = 40) {
  const side = w.rng.int(0, 3);
  if (side === 0) return { x: w.rng.range(0, W), y: -margin };
  if (side === 1) return { x: W + margin, y: w.rng.range(0, H) };
  if (side === 2) return { x: w.rng.range(0, W), y: H + margin };
  return { x: -margin, y: w.rng.range(0, H) };
}

export function spawnEnemy(w, type, x, y) {
  const d = ENEMIES[type];
  const spec = w.spec || waveSpec(w.wave);
  const hp = type === 'mini' ? d.hp : Math.round(d.hp * spec.hpMul);
  const e = {
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    r: d.r,
    hp,
    maxHp: hp,
    speed: d.speed * spec.speedMul * w.rng.range(0.9, 1.1),
    phase: w.rng.next() * TAU,
    spin: w.rng.range(-1.5, 1.5),
    fireCd: ENEMY_BULLET.fireEvery * w.rng.range(0.5, 1.3),
    hitT: 0,
    age: 0,
    dashHit: -1,
    dir: 0,
    dead: false,
  };
  if (type === 'weaver') e.dir = Math.atan2(w.rng.range(H * 0.25, H * 0.75) - y, w.rng.range(W * 0.25, W * 0.75) - x);
  w.enemies.push(e);
  return e;
}

function updateSpawning(w, dt) {
  if (w.phase !== 'wave' || w.spawnLeft <= 0) return;
  w.spawnTimer -= dt;
  if (w.spawnTimer > 0 || w.enemies.length >= w.spec.maxAlive) return;
  const group = Math.min(w.spawnLeft, 1 + (w.rng.chance(0.3) ? 1 : 0) + Math.floor(w.wave / 4));
  for (let i = 0; i < group; i++) {
    const p = edgePoint(w);
    spawnEnemy(w, pickType(w), p.x, p.y);
    w.spawnLeft--;
  }
  w.spawnTimer = w.spec.interval * group;
}

// ---------- effects ----------

export function burst(w, x, y, color, count, speed = 260, size = 3) {
  for (let i = 0; i < count && w.particles.length < 900; i++) {
    const a = w.rng.next() * TAU;
    const s = speed * (0.25 + w.rng.next() * 0.75);
    const life = 0.35 + w.rng.next() * 0.55;
    w.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, color, size: size * (0.5 + w.rng.next()) });
  }
}

export function floatText(w, x, y, text, color, size = 20, life = 1) {
  w.texts.push({ x, y, text, color, size, life, max: life });
}

function updateFx(w, dt) {
  for (const p of w.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 2.4 * dt;
    p.vy *= 1 - 2.4 * dt;
    p.life -= dt;
  }
  w.particles = w.particles.filter((p) => p.life > 0);
  for (const t of w.texts) {
    t.y -= 38 * dt;
    t.life -= dt;
  }
  w.texts = w.texts.filter((t) => t.life > 0);
  w.shake = Math.max(0, w.shake - dt * 40);
  w.flash = Math.max(0, w.flash - dt);
  w.bannerT = Math.max(0, w.bannerT - dt);
}

// ---------- player ----------

function updatePlayer(w, dt, intent) {
  const p = w.player;
  p.inv = Math.max(0, p.inv - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.fireCd -= dt;
  let mx = intent.mx;
  let my = intent.my;
  const len = Math.hypot(mx, my);
  if (len > 0) {
    mx /= len;
    my /= len;
  }
  p.angle = Math.atan2(intent.aimY - p.y, intent.aimX - p.x);

  if (intent.dash && p.dashCd <= 0 && p.dashT <= 0) {
    p.dashX = len > 0 ? mx : Math.cos(p.angle);
    p.dashY = len > 0 ? my : Math.sin(p.angle);
    p.dashT = PLAYER.dashTime;
    p.dashCd = w.stats.dashCooldown;
    p.dashId++;
    p.inv = Math.max(p.inv, PLAYER.dashTime + 0.12);
    w.sfx.push('dash');
  }
  if (p.dashT > 0) {
    p.dashT -= dt;
    p.vx = p.dashX * PLAYER.dashSpeed;
    p.vy = p.dashY * PLAYER.dashSpeed;
    burst(w, p.x, p.y, COLORS.cyan, 2, 60, 3);
  } else {
    const k = Math.min(1, dt * 14);
    p.vx += (mx * w.stats.speed - p.vx) * k;
    p.vy += (my * w.stats.speed - p.vy) * k;
  }
  p.x = Math.max(p.r, Math.min(W - p.r, p.x + p.vx * dt));
  p.y = Math.max(p.r, Math.min(H - p.r, p.y + p.vy * dt));

  if (intent.fire && p.fireCd <= 0) {
    p.fireCd = 1 / w.stats.fireRate;
    const n = w.stats.multishot;
    for (let i = 0; i < n; i++) {
      const a = p.angle + (i - (n - 1) / 2) * PLAYER.spread;
      w.bullets.push({
        x: p.x + Math.cos(a) * 18,
        y: p.y + Math.sin(a) * 18,
        vx: Math.cos(a) * PLAYER.bulletSpeed,
        vy: Math.sin(a) * PLAYER.bulletSpeed,
        life: PLAYER.bulletLife,
        dmg: w.stats.damage,
      });
    }
    w.sfx.push('shoot');
  }
}

// ---------- enemies ----------

function steer(e, tx, ty, rate, dt) {
  e.vx += (tx - e.vx) * Math.min(1, dt * rate);
  e.vy += (ty - e.vy) * Math.min(1, dt * rate);
}

function updateEnemies(w, dt) {
  const p = w.player;
  for (const e of w.enemies) {
    e.age += dt;
    e.hitT = Math.max(0, e.hitT - dt);
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (e.type === 'weaver') {
      e.phase += dt * 2.4;
      let diff = Math.atan2(dy, dx) - e.dir;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      e.dir += diff * dt * 0.35;
      const sway = Math.cos(e.phase) * e.speed * 1.4;
      e.vx = Math.cos(e.dir) * e.speed - Math.sin(e.dir) * sway;
      e.vy = Math.sin(e.dir) * e.speed + Math.cos(e.dir) * sway;
      const onScreen = e.x > 0 && e.x < W && e.y > 0 && e.y < H;
      if (w.spec.weaverShoots && onScreen && !w.over) {
        e.fireCd -= dt;
        if (e.fireCd <= 0) {
          e.fireCd = ENEMY_BULLET.fireEvery * w.rng.range(0.8, 1.3);
          const s = ENEMY_BULLET.speed * (1 + (w.wave - 2) * 0.04);
          w.ebullets.push({ x: e.x, y: e.y, vx: (dx / d) * s, vy: (dy / d) * s, r: ENEMY_BULLET.r, life: ENEMY_BULLET.life, near: false, grazed: false });
        }
      }
    } else {
      const rate = e.type === 'brute' ? 1 : e.type === 'splitter' ? 1.6 : 3;
      const wob = e.type === 'splitter' ? Math.sin(e.age * 3 + e.phase) * 0.5 : 0;
      const ux = dx / d - (dy / d) * wob;
      const uy = dy / d + (dx / d) * wob;
      steer(e, ux * e.speed, uy * e.speed, rate, dt);
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    // weavers that drift far away swing back in toward the player
    if (e.type === 'weaver' && e.age > 2 && (e.x < -120 || e.x > W + 120 || e.y < -120 || e.y > H + 120)) e.dir = Math.atan2(dy, dx);
  }
  // soft separation so spores swarm instead of stacking
  const list = w.enemies;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 < min * min) {
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.5;
        const wa = b.r / min;
        const wb = a.r / min;
        a.x -= (dx / d) * push * wa;
        a.y -= (dy / d) * push * wa;
        b.x += (dx / d) * push * wb;
        b.y += (dy / d) * push * wb;
      }
    }
  }
}

function updateBullets(w, dt) {
  for (const b of w.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  w.bullets = w.bullets.filter((b) => b.life > 0 && b.x > -20 && b.x < W + 20 && b.y > -20 && b.y < H + 20);
  for (const b of w.ebullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  w.ebullets = w.ebullets.filter((b) => b.life > 0 && b.x > -30 && b.x < W + 30 && b.y > -30 && b.y < H + 30);
}

// ---------- scoring and damage ----------

function killEnemy(w, e, how) {
  if (e.dead) return;
  e.dead = true;
  const d = ENEMIES[e.type];
  const p = w.player;
  w.combo = w.comboTimer > 0 ? w.combo + 1 : 1;
  w.comboTimer = SCORE.comboWindow;
  const mult = Math.min(w.combo, SCORE.comboMax);
  let pts = d.points;
  let label = '';
  if (Math.hypot(p.x - e.x, p.y - e.y) < SCORE.closeRange + e.r) {
    pts += Math.round(d.points * SCORE.closeBonus);
    label = 'CLOSE BONUS';
  }
  if (how === 'dash') {
    pts += SCORE.dashKill;
    label = 'DASH KILL';
  }
  pts *= mult;
  w.score += pts;
  w.kills++;
  floatText(w, e.x, e.y - e.r, `+${pts}`, mult > 1 ? COLORS.gold : COLORS.white, e.type === 'brute' ? 30 : 22, 0.9);
  if (label) floatText(w, e.x, e.y + e.r + 14, label, COLORS.cyan, 14, 0.9);
  burst(w, e.x, e.y, d.color, 10 + e.r, 120 + e.r * 9, 3.2);
  burst(w, e.x, e.y, COLORS.white, 6, 200, 2);
  if (e.type === 'splitter') {
    for (const s of [-1, 1]) {
      const m = spawnEnemy(w, 'mini', e.x + s * 10, e.y);
      const a = Math.atan2(p.y - e.y, p.x - e.x) + s * 1.4;
      m.vx = Math.cos(a) * 220;
      m.vy = Math.sin(a) * 220;
    }
  }
  w.shake = Math.max(w.shake, e.type === 'brute' ? 10 : 3);
  w.sfx.push('explode');
}

function damageEnemy(w, e, dmg, how) {
  e.hp -= dmg;
  e.hitT = 0.08;
  if (e.hp <= 0) killEnemy(w, e, how);
}

function hurtPlayer(w, source) {
  const p = w.player;
  w.lives--;
  p.inv = PLAYER.hitInvuln;
  w.shake = 16;
  w.flash = 0.45;
  w.killedBy = source;
  w.combo = 0;
  w.comboTimer = 0;
  floatText(w, p.x, p.y - 34, `HIT BY ${source}`, COLORS.red, 24, 1.4);
  burst(w, p.x, p.y, COLORS.red, 26, 320, 3);
  w.sfx.push('hit');
  if (w.lives <= 0) {
    w.lives = 0;
    w.over = true;
    burst(w, p.x, p.y, COLORS.magenta, 60, 460, 4);
    burst(w, p.x, p.y, COLORS.cyan, 40, 360, 3);
    w.sfx.push('gameOver');
  }
}

function collide(w) {
  const p = w.player;
  const dashing = p.dashT > 0;
  for (const b of w.bullets) {
    for (const e of w.enemies) {
      if (e.dead) continue;
      const rr = e.r + 4;
      if ((b.x - e.x) ** 2 + (b.y - e.y) ** 2 < rr * rr) {
        b.life = 0;
        burst(w, b.x, b.y, COLORS.cyan, 3, 140, 2);
        if (e.type !== 'brute') {
          e.vx += b.vx * 0.06;
          e.vy += b.vy * 0.06;
        }
        damageEnemy(w, e, b.dmg, 'shot');
        break;
      }
    }
  }
  for (const e of w.enemies) {
    if (e.dead || w.over) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (dashing && d < e.r + p.r + 4 && e.dashHit !== p.dashId) {
      e.dashHit = p.dashId;
      burst(w, e.x, e.y, COLORS.cyan, 8, 220, 2.5);
      damageEnemy(w, e, PLAYER.dashDamage, 'dash');
    } else if (p.inv <= 0 && d < e.r + p.r * 0.8) {
      hurtPlayer(w, ENEMIES[e.type].name);
      e.vx = (dx / d) * 320;
      e.vy = (dy / d) * 320;
    }
  }
  for (const b of w.ebullets) {
    if (w.over) break;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < b.r + p.r * 0.7) {
      if (p.inv <= 0) {
        b.life = 0;
        hurtPlayer(w, 'WEAVER SPORE');
      } else {
        // passed straight through an invulnerable player: that is not a near miss, so no graze
        b.grazed = true;
      }
    } else if (d < b.r + p.r + SCORE.grazeRadius) {
      b.near = true;
    } else if (b.near && !b.grazed) {
      b.grazed = true;
      w.score += SCORE.graze;
      floatText(w, p.x, p.y + 50, `GRAZE +${SCORE.graze}`, COLORS.violet, 15, 0.7);
      w.sfx.push('graze');
    }
  }
  w.enemies = w.enemies.filter((e) => !e.dead);
  w.bullets = w.bullets.filter((b) => b.life > 0);
  w.ebullets = w.ebullets.filter((b) => b.life > 0);
}

// ---------- upgrades ----------

// Fire rate grows by a flat 25% of the base per pick (not compounding) up to this many times the
// base, so RAPID BLOOM cannot snowball into a bullet hose that trivialises every later wave.
const FIRE_RATE_CAP = PLAYER.fireRate * 2.5;

function rollUpgrades(w) {
  const pool = UPGRADES.filter(
    (u) =>
      !(u.id === 'dash' && w.stats.dashCooldown <= 0.9) &&
      !(u.id === 'multi' && w.stats.multishot >= 5) &&
      !(u.id === 'rapid' && w.stats.fireRate >= FIRE_RATE_CAP - 1e-6),
  );
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(w.rng.next() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

export function applyUpgrade(w, index) {
  const u = w.choices[index];
  if (!u) return false;
  const s = w.stats;
  if (u.id === 'rapid') s.fireRate = Math.min(FIRE_RATE_CAP, s.fireRate + PLAYER.fireRate * 0.25);
  else if (u.id === 'damage') s.damage += 1;
  else if (u.id === 'speed') s.speed *= 1.15;
  else if (u.id === 'hull') {
    s.maxHull += 1;
    w.lives = Math.min(w.lives + 1, s.maxHull);
  } else if (u.id === 'multi') s.multishot += 1;
  else if (u.id === 'dash') s.dashCooldown = Math.max(0.9, s.dashCooldown - 0.4);
  w.choices = [];
  w.sfx.push('chime');
  w.player.inv = 1;
  startWave(w, w.wave + 1);
  return true;
}

// ---------- step ----------

/** One fixed step of live play. intent: { mx, my, aimX, aimY, fire, dash }. */
export function updateWorld(w, dt, intent) {
  w.t += dt;
  if (!w.over) updatePlayer(w, dt, intent);
  updateSpawning(w, dt);
  updateEnemies(w, dt);
  updateBullets(w, dt);
  collide(w);
  updateFx(w, dt);
  if (w.comboTimer > 0) {
    w.comboTimer -= dt;
    if (w.comboTimer <= 0) w.combo = 0;
  }
  if (w.phase === 'wave' && !w.over && w.spawnLeft === 0 && w.enemies.length === 0) {
    w.phase = 'cleared';
    const bonus = SCORE.waveClear * w.wave;
    w.score += bonus;
    w.ebullets = [];
    w.choices = rollUpgrades(w);
    floatText(w, W / 2, H / 2 - 150, `WAVE CLEAR +${bonus}`, COLORS.cyan, 30, 1.6);
    w.sfx.push('waveClear');
  }
}

/** Background motion only: particles, text, shake. Used under menus and overlays. */
export function updateAmbient(w, dt) {
  w.t += dt;
  updateFx(w, dt);
}

/** Title-screen drift: spores wander and wrap around the screen without hunting anyone. */
export function updateDrift(w, dt) {
  w.t += dt;
  for (const e of w.enemies) {
    e.age += dt;
    e.phase += dt;
    e.x += e.vx * dt;
    e.y += e.vy * dt + Math.sin(e.phase) * 8 * dt;
    if (e.x < -60) e.x = W + 60;
    if (e.x > W + 60) e.x = -60;
    if (e.y < -60) e.y = H + 60;
    if (e.y > H + 60) e.y = -60;
  }
  updateFx(w, dt);
}
