// HUD and screens: score top-centre, hull icons top-left, wave top-right, combo, dash bar,
// upgrade cards, title, pause and game-over panels.
import { W, H, COLORS, FONT, MONO, SCORE } from './config.js';
import { drawBloomship } from './render.js';

const TAU = Math.PI * 2;

function text(ctx, str, x, y, { size = 20, color = COLORS.white, align = 'center', weight = 'bold', font = FONT, glow = null, blur = 16 } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = blur;
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.shadowBlur = 0;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, edge = COLORS.violet) {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = 'rgba(6,8,34,0.82)';
  ctx.fill();
  ctx.shadowColor = edge;
  ctx.shadowBlur = 20;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function dim(ctx, a = 0.55) {
  ctx.fillStyle = `rgba(2,3,16,${a})`;
  ctx.fillRect(0, 0, W, H);
}

// ---------- in-play HUD ----------

export function drawHud(ctx, w, best, muted, inPlay = true) {
  // score, top-centre and big
  const score = String(w.score);
  text(ctx, score, W / 2, 44, { size: 50, font: MONO, weight: '900', glow: COLORS.magenta, blur: 18 });
  ctx.font = `900 50px ${MONO}`;
  const half = ctx.measureText(score).width / 2;
  const mult = Math.min(w.combo, SCORE.comboMax);
  if (mult >= 2) {
    const pop = 1 + Math.max(0, w.comboTimer - SCORE.comboWindow + 0.25) * 1.6;
    ctx.save();
    ctx.translate(W / 2 + half + 16, 46);
    ctx.scale(pop, pop);
    text(ctx, `x${mult}`, 0, 0, { size: 32, color: COLORS.gold, align: 'left', font: MONO, weight: '900', glow: COLORS.amber });
    ctx.restore();
    // combo timer: how long until the chain breaks
    ctx.fillStyle = 'rgba(255,213,107,0.25)';
    ctx.fillRect(W / 2 + half + 16, 68, 56, 4);
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(W / 2 + half + 16, 68, 56 * Math.max(0, w.comboTimer / SCORE.comboWindow), 4);
  }
  text(ctx, `BEST ${Math.max(best, w.score)}`, W / 2, 84, { size: 14, color: COLORS.dim, font: MONO });

  // hull, top-left: one bloomship icon per hull point
  text(ctx, 'HULL', 28, 26, { size: 13, color: COLORS.dim, align: 'left', font: MONO });
  for (let i = 0; i < w.stats.maxHull; i++) {
    const alive = i < w.lives;
    drawBloomship(ctx, 42 + i * 40, 56, -Math.PI / 2, alive ? w.t : 0, 0.72, alive ? 1 : 0.18);
  }

  // wave, top-right
  text(ctx, `WAVE ${w.wave}`, W - 28, 40, { size: 30, color: COLORS.cyan, align: 'right', weight: '900', glow: COLORS.cyan, blur: 12 });
  const left = w.spawnLeft + w.enemies.length;
  if (inPlay) text(ctx, `${left} SPORE${left === 1 ? '' : 'S'} LEFT`, W - 28, 70, { size: 13, color: COLORS.dim, align: 'right', font: MONO });
  if (muted) text(ctx, 'MUTED', W - 28, H - 24, { size: 13, color: COLORS.dim, align: 'right', font: MONO });

  // dash cooldown, a small bar under the ship
  const p = w.player;
  if (inPlay && !w.over) {
    const k = 1 - p.dashCd / w.stats.dashCooldown;
    const bw = 40;
    const x = p.x - bw / 2;
    const y = p.y + 28;
    ctx.fillStyle = 'rgba(10,14,50,0.85)';
    ctx.fillRect(x - 1, y - 1, bw + 2, 6);
    ctx.fillStyle = k >= 1 ? COLORS.cyan : COLORS.violet;
    ctx.fillRect(x, y, bw * k, 4);
  }
}

/** Aim reticle at the mouse while playing (the system cursor is hidden). */
export function drawReticle(ctx, m, t) {
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(t * 1.5);
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.arc(0, 0, 11, -0.5, 0.5);
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.white;
  ctx.fillRect(-1.5, -1.5, 3, 3);
  ctx.restore();
}

// ---------- upgrade cards ----------

const CARD = { w: 320, h: 230, gap: 40, y: 300 };

export function cardRects() {
  const x0 = (W - (CARD.w * 3 + CARD.gap * 2)) / 2;
  return [0, 1, 2].map((i) => ({ x: x0 + i * (CARD.w + CARD.gap), y: CARD.y, w: CARD.w, h: CARD.h }));
}

function glyph(ctx, kind, x, y, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = COLORS.cyan;
  ctx.fillStyle = COLORS.magenta;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  if (kind === 'rapid') {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-22, i * 12);
      ctx.lineTo(22, i * 12);
      ctx.stroke();
    }
  } else if (kind === 'damage') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + t;
      const r = i % 2 ? 10 : 26;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'speed') {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-24 + i * 14, -16);
      ctx.lineTo(-10 + i * 14, 0);
      ctx.lineTo(-24 + i * 14, 16);
      ctx.stroke();
    }
  } else if (kind === 'hull') {
    drawBloomship(ctx, 0, 0, -Math.PI / 2, t, 1.1);
    ctx.strokeStyle = COLORS.gold;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, TAU);
    ctx.stroke();
  } else if (kind === 'multi') {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.lineTo(i * 20, -22);
      ctx.stroke();
    }
  } else if (kind === 'dash') {
    ctx.beginPath();
    ctx.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + TAU * (0.65 + 0.1 * Math.sin(t * 3)));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, -10);
    ctx.lineTo(8, 0);
    ctx.lineTo(-8, 10);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawUpgrade(ctx, w, hover = -1) {
  dim(ctx, 0.6);
  text(ctx, `WAVE ${w.wave} CLEAR`, W / 2, 190, { size: 54, weight: '900', glow: COLORS.cyan, blur: 20 });
  text(ctx, 'CHOOSE ONE BLOOM  -  PRESS 1, 2 OR 3', W / 2, 246, { size: 20, color: COLORS.pink, font: MONO });
  cardRects().forEach((r, i) => {
    const u = w.choices[i];
    if (!u) return;
    const lift = hover === i ? -6 : 0;
    panel(ctx, r.x, r.y + lift, r.w, r.h, hover === i ? COLORS.cyan : COLORS.violet);
    roundRect(ctx, r.x + 16, r.y + 16 + lift, 40, 40, 8);
    ctx.fillStyle = COLORS.magenta;
    ctx.fill();
    text(ctx, String(i + 1), r.x + 36, r.y + 37 + lift, { size: 24, weight: '900', font: MONO });
    glyph(ctx, u.glyph, r.x + r.w / 2, r.y + 82 + lift, w.t);
    text(ctx, u.name, r.x + r.w / 2, r.y + 150 + lift, { size: 26, weight: '900', color: COLORS.white });
    text(ctx, u.effect, r.x + r.w / 2, r.y + 190 + lift, { size: 18, color: COLORS.cyan, font: MONO });
  });
  const s = w.stats;
  text(ctx, `FIRE ${s.fireRate.toFixed(1)}/s   DMG ${s.damage}   SPEED ${Math.round(s.speed)}   SHOTS ${s.multishot}   DASH ${s.dashCooldown.toFixed(1)}s   HULL ${w.lives}/${s.maxHull}`, W / 2, 590, {
    size: 15,
    color: COLORS.dim,
    font: MONO,
  });
}

// ---------- title ----------

export function drawTitle(ctx, t, best) {
  const px = W / 2 - 380;
  const py = 132;
  panel(ctx, px, py, 760, 560, COLORS.magenta);
  ctx.save();
  ctx.translate(W / 2, py + 100);
  const g = ctx.createLinearGradient(-300, 0, 300, 0);
  g.addColorStop(0, COLORS.magenta);
  g.addColorStop(0.5, COLORS.violet);
  g.addColorStop(1, COLORS.cyan);
  ctx.font = `900 92px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = COLORS.magenta;
  ctx.shadowBlur = 30;
  ctx.fillStyle = g;
  ctx.fillText('VOID BLOOM', 0, 0);
  ctx.shadowBlur = 0;
  ctx.restore();
  drawBloomship(ctx, W / 2, py + 196, -Math.PI / 2 + Math.sin(t) * 0.3, t, 1.6);
  text(ctx, 'Bloom in the dark. Burn every spore.', W / 2, py + 262, { size: 24, color: COLORS.pink, weight: 'italic bold' });
  const rows = [
    ['WASD / ARROWS', 'move'],
    ['MOUSE', 'aim'],
    ['CLICK / SPACE', 'fire (hold)'],
    ['SHIFT', 'dash: brief invulnerability'],
    ['P  M  R', 'pause  mute  restart'],
  ];
  rows.forEach(([k, v], i) => {
    const y = py + 312 + i * 30;
    text(ctx, k, W / 2 - 16, y, { size: 18, color: COLORS.cyan, align: 'right', font: MONO });
    text(ctx, v, W / 2 + 16, y, { size: 18, color: COLORS.white, align: 'left', weight: 'normal' });
  });
  text(ctx, 'Chain kills for combo x2 x3... Graze spores, kill close, dash through.', W / 2, py + 470, { size: 15, color: COLORS.dim, weight: 'normal' });
  const a = 0.6 + 0.4 * Math.sin(t * 4);
  ctx.globalAlpha = a;
  text(ctx, 'PRESS ENTER OR CLICK TO START', W / 2, py + 516, { size: 26, weight: '900', color: COLORS.gold, glow: COLORS.amber, blur: 14 });
  ctx.globalAlpha = 1;
  if (best > 0) text(ctx, `BEST ${best}`, W / 2, H - 30, { size: 16, color: COLORS.dim, font: MONO });
}

// ---------- pause and game over ----------

export function drawPaused(ctx) {
  dim(ctx, 0.5);
  text(ctx, 'PAUSED', W / 2, H / 2 - 20, { size: 72, weight: '900', glow: COLORS.violet, blur: 20 });
  text(ctx, 'PRESS P TO RESUME', W / 2, H / 2 + 40, { size: 20, color: COLORS.cyan, font: MONO });
}

export function drawGameOver(ctx, w, best, t) {
  dim(ctx, 0.55);
  const px = W / 2 - 340;
  const py = 150;
  panel(ctx, px, py, 680, 500, COLORS.red);
  text(ctx, 'GAME OVER', W / 2, py + 76, { size: 84, weight: '900', color: COLORS.red, glow: COLORS.magenta, blur: 26 });
  if (w.killedBy) text(ctx, `DESTROYED BY ${w.killedBy}`, W / 2, py + 136, { size: 18, color: COLORS.pink, font: MONO });
  text(ctx, 'FINAL SCORE', W / 2, py + 186, { size: 20, color: COLORS.dim, font: MONO });
  text(ctx, String(w.score), W / 2, py + 248, { size: 92, weight: '900', font: MONO, glow: COLORS.magenta, blur: 22 });
  text(ctx, `WAVE REACHED  ${w.wave}`, W / 2, py + 320, { size: 26, color: COLORS.cyan, weight: '900' });
  const isBest = w.score > 0 && w.score >= best;
  text(ctx, `BEST  ${best}${isBest ? '   NEW!' : ''}`, W / 2, py + 362, { size: 24, color: COLORS.gold, weight: '900' });
  ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
  text(ctx, 'PRESS R OR CLICK TO RESTART', W / 2, py + 440, { size: 26, weight: '900', color: COLORS.white, glow: COLORS.cyan, blur: 14 });
  ctx.globalAlpha = 1;
}
