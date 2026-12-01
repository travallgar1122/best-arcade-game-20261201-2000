// Drawing for the play field: parallax starfield, nebula blobs, the bloomship, spores, bullets,
// particles, floating text, wave banner, hit flash. Everything is canvas paths, no images.
import { W, H, COLORS, ENEMIES, FONT, WAVE } from './config.js';
import { mulberry32 } from './random.js';

const TAU = Math.PI * 2;

// ---------- backdrop ----------

export function createBackdrop(seed) {
  const r = mulberry32(seed ^ 0x5bd1e995);
  const layers = [0.15, 0.35, 0.7].map((depth, i) => ({
    depth,
    stars: Array.from({ length: [140, 80, 40][i] }, () => ({ x: r() * W, y: r() * H, s: (0.5 + r()) * (i + 1) * 0.6, tw: r() * TAU })),
  }));
  const tints = [COLORS.magenta, COLORS.violet, COLORS.cyan, '#3b2bff', COLORS.pink];
  const nebula = Array.from({ length: 7 }, (_, i) => ({
    x: r() * W,
    y: r() * H,
    rad: 220 + r() * 260,
    color: tints[i % tints.length],
    vx: (r() - 0.5) * 10,
    vy: (r() - 0.5) * 6,
    alpha: 0.07 + r() * 0.08,
  }));
  return { layers, nebula };
}

const glowCache = new Map();
/** A soft radial glow sprite, cached per colour. */
function glow(color) {
  let c = glowCache.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, color + '66');
    grad.addColorStop(1, color + '00');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    glowCache.set(color, c);
  }
  return c;
}

function drawGlow(ctx, x, y, radius, color, alpha = 1) {
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.drawImage(glow(color), x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = prev;
}

const wrap = (v, m) => ((v % m) + m) % m;

export function drawBackdrop(ctx, bd, t, px, py) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, COLORS.space0);
  g.addColorStop(1, COLORS.space1);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.globalCompositeOperation = 'lighter';
  for (const n of bd.nebula) {
    const x = wrap(n.x + n.vx * t + 300, W + 600) - 300 - (px - W / 2) * 0.03;
    const y = wrap(n.y + n.vy * t + 300, H + 600) - 300 - (py - H / 2) * 0.03;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, n.rad);
    rg.addColorStop(0, n.color);
    rg.addColorStop(1, n.color + '00');
    ctx.globalAlpha = n.alpha;
    ctx.fillStyle = rg;
    ctx.fillRect(x - n.rad, y - n.rad, n.rad * 2, n.rad * 2);
  }
  ctx.globalAlpha = 1;
  for (const layer of bd.layers) {
    const ox = -(px - W / 2) * layer.depth * 0.25;
    const oy = t * 14 * layer.depth - (py - H / 2) * layer.depth * 0.25;
    for (const s of layer.stars) {
      const x = wrap(s.x + ox, W);
      const y = wrap(s.y + oy, H);
      ctx.globalAlpha = 0.45 + 0.4 * Math.sin(t * 2 + s.tw);
      ctx.fillStyle = layer.depth > 0.5 ? COLORS.white : '#b9c4ff';
      ctx.fillRect(x, y, s.s, s.s);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

// ---------- the bloomship ----------

function petal(ctx, len, width) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.3, -width, len * 0.8, -width * 0.6, len, 0);
  ctx.bezierCurveTo(len * 0.8, width * 0.6, len * 0.3, width, 0, 0);
  ctx.closePath();
}

/** The bloomship at (x, y) aiming along angle; scale 1 is the in-game size. */
export function drawBloomship(ctx, x, y, angle, t, scale = 1, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, 0, 0, 46, COLORS.magenta, 0.55);
  ctx.globalCompositeOperation = 'source-over';
  ctx.rotate(angle);
  const pulse = 1 + Math.sin(t * 6) * 0.05;
  // back petals fan out behind the nose petal
  for (let i = 1; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * TAU) / 5 + Math.sin(t * 3 + i) * 0.06);
    const grad = ctx.createLinearGradient(0, 0, 20, 0);
    grad.addColorStop(0, COLORS.violet);
    grad.addColorStop(1, COLORS.magenta);
    ctx.fillStyle = grad;
    petal(ctx, 19 * pulse, 8);
    ctx.fill();
    ctx.strokeStyle = '#ffc6fb';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
  const nose = ctx.createLinearGradient(0, 0, 28, 0);
  nose.addColorStop(0, COLORS.violet);
  nose.addColorStop(1, COLORS.cyan);
  ctx.fillStyle = nose;
  petal(ctx, 28, 7);
  ctx.fill();
  ctx.strokeStyle = '#d8fdff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // core
  ctx.fillStyle = COLORS.white;
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = COLORS.cyan;
  ctx.beginPath();
  ctx.arc(1.5, 0, 2.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, w) {
  const p = w.player;
  if (w.over) return;
  const blinking = p.inv > 0 && p.dashT <= 0 && Math.floor(w.t * 18) % 2 === 0;
  if (p.dashT > 0) {
    for (let i = 1; i <= 4; i++) drawBloomship(ctx, p.x - p.vx * 0.012 * i, p.y - p.vy * 0.012 * i, p.angle, w.t, 1, 0.22 / i);
  }
  drawBloomship(ctx, p.x, p.y, p.angle, w.t, 1, blinking ? 0.35 : 1);
}

// ---------- spores ----------

function spiky(ctx, r, points, inner, rot) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points;
    const rr = i % 2 === 0 ? r : r * inner;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
}

function drawEnemy(ctx, e, t) {
  const d = ENEMIES[e.type];
  const flash = e.hitT > 0;
  const body = flash ? COLORS.white : d.color;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, 0, 0, e.r * 2.6, d.color, 0.5);
  ctx.globalCompositeOperation = 'source-over';
  const rot = e.age * e.spin + e.phase;
  if (e.type === 'chaser' || e.type === 'mini') {
    spiky(ctx, e.r * (1 + Math.sin(t * 8 + e.phase) * 0.08), e.type === 'mini' ? 6 : 8, 0.55, rot);
    ctx.fillStyle = flash ? COLORS.white : '#4a0a52';
    ctx.fill();
    ctx.strokeStyle = body;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 0.32, 0, TAU);
    ctx.fill();
  } else if (e.type === 'splitter') {
    const split = 4 + Math.sin(t * 4 + e.phase) * 2;
    ctx.rotate(rot * 0.3);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * split, 0, e.r * 0.75, 0, TAU);
      ctx.fillStyle = flash ? COLORS.white : '#2a1460';
      ctx.fill();
      ctx.strokeStyle = body;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = COLORS.pink;
      ctx.beginPath();
      ctx.arc(s * split, 0, e.r * 0.22, 0, TAU);
      ctx.fill();
    }
  } else if (e.type === 'weaver') {
    const heading = Math.atan2(e.vy, e.vx);
    ctx.strokeStyle = body;
    ctx.lineWidth = 2;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        const back = e.r + i * 3.2;
        const side = k * 6 + Math.sin(t * 7 + i * 0.7 + k) * (2 + i * 0.6);
        const x = -Math.cos(heading) * back - Math.sin(heading) * side;
        const y = -Math.sin(heading) * back + Math.cos(heading) * side;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.globalAlpha = 0.7;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(0, 0, e.r, 0, TAU);
    ctx.fillStyle = flash ? COLORS.white : '#06343f';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 0.5, rot, rot + Math.PI * 1.3);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = COLORS.white;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, TAU);
    ctx.fill();
  } else if (e.type === 'brute') {
    ctx.rotate(rot * 0.25);
    spiky(ctx, e.r, 7, 0.82, 0);
    ctx.fillStyle = flash ? COLORS.white : '#3d1a08';
    ctx.fill();
    ctx.strokeStyle = body;
    ctx.lineWidth = 3;
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * e.r * 0.45, Math.sin(a) * e.r * 0.45);
      ctx.lineTo(Math.cos(a) * e.r * 0.75, Math.sin(a) * e.r * 0.75);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = COLORS.red;
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 0.3 * (1 + Math.sin(t * 5) * 0.1), 0, TAU);
    ctx.fill();
    ctx.rotate(-rot * 0.25);
    if (e.hp < e.maxHp) {
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 7, -Math.PI / 2, -Math.PI / 2 + TAU * (e.hp / e.maxHp));
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---------- bullets, particles, text ----------

function drawBullets(ctx, w) {
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const b of w.bullets) {
    drawGlow(ctx, b.x, b.y, 14, COLORS.cyan, 0.6);
    ctx.strokeStyle = '#e9feff';
    ctx.lineWidth = 3 + Math.min(3, b.dmg - 1);
    ctx.beginPath();
    ctx.moveTo(b.x - b.vx * 0.018, b.y - b.vy * 0.018);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const b of w.ebullets) {
    const pr = b.r * (1 + Math.sin(w.t * 12 + b.x * 0.05) * 0.15);
    drawGlow(ctx, b.x, b.y, pr * 3.2, COLORS.red, 0.8);
    ctx.fillStyle = '#ffd2e0';
    ctx.beginPath();
    ctx.arc(b.x, b.y, pr * 0.6, 0, TAU);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineCap = 'butt';
}

function drawParticles(ctx, w) {
  ctx.globalCompositeOperation = 'lighter';
  for (const p of w.particles) {
    const k = p.life / p.max;
    ctx.globalAlpha = k;
    ctx.fillStyle = p.color;
    const s = p.size * (0.4 + k * 0.6);
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function drawTexts(ctx, w) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const t of w.texts) {
    ctx.globalAlpha = Math.min(1, (t.life / t.max) * 2);
    ctx.font = `bold ${t.size}px ${FONT}`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(3,4,26,0.85)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

const WAVE_NOTES = { 2: 'WEAVERS ARMED', 3: 'BRUTES INCOMING' };

function drawBanner(ctx, w) {
  if (w.bannerT <= 0) return;
  const k = w.bannerT / WAVE.bannerTime; // 1 → 0
  const a = Math.min(1, (1 - k) * 6, k * 4);
  const zoom = 1 + (1 - k) * 0.12;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(W / 2, H / 2 - 60);
  ctx.scale(zoom, zoom);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 88px ${FONT}`;
  ctx.shadowColor = COLORS.cyan;
  ctx.shadowBlur = 24;
  ctx.fillStyle = COLORS.white;
  ctx.fillText(`WAVE ${w.wave}`, 0, 0);
  ctx.shadowBlur = 0;
  const note = WAVE_NOTES[w.wave] ?? (w.wave > 3 ? 'THE VOID GROWS' : 'BURN EVERY SPORE');
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillStyle = COLORS.magenta;
  ctx.fillText(note, 0, 62);
  ctx.restore();
}

function drawFlash(ctx, w) {
  if (w.flash <= 0) return;
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, W * 0.7);
  g.addColorStop(0, 'rgba(255,59,92,0.08)');
  g.addColorStop(1, 'rgba(255,59,92,0.75)');
  ctx.globalAlpha = Math.min(1, w.flash / 0.45);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
}

/** Screen-shake offset from the world's shake amount; sin-based, so it never touches the game's rng. */
export function shakeOffset(w) {
  if (w.shake <= 0) return { x: 0, y: 0 };
  return { x: Math.sin(w.t * 97) * w.shake * 0.6, y: Math.cos(w.t * 83) * w.shake * 0.6 };
}

/** The whole play field (no HUD). */
export function drawWorld(ctx, w, bd, opts = {}) {
  const p = w.player;
  const s = shakeOffset(w);
  ctx.save();
  ctx.translate(s.x, s.y);
  drawBackdrop(ctx, bd, w.t, p.x, p.y);
  for (const e of w.enemies) drawEnemy(ctx, e, w.t);
  drawBullets(ctx, w);
  if (!opts.hidePlayer) drawPlayer(ctx, w);
  drawParticles(ctx, w);
  drawTexts(ctx, w);
  ctx.restore();
  drawBanner(ctx, w);
  drawFlash(ctx, w);
}
