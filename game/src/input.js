// Keyboard and mouse state. Held keys for movement and fire, one-shot presses for dash,
// pause, mute, restart, start and upgrade picks.
import { W, H } from './config.js';

const BLOCKED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

export function createInput(canvas, onGesture) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: W / 2 + 200, y: H / 2 - 120, down: false };
  let clicked = false;

  addEventListener('keydown', (e) => {
    if (BLOCKED.has(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
    onGesture();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => {
    keys.clear();
    mouse.down = false;
  });

  const locate = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) * W) / r.width;
    mouse.y = ((e.clientY - r.top) * H) / r.height;
  };
  canvas.addEventListener('pointermove', locate);
  canvas.addEventListener('pointerdown', (e) => {
    locate(e);
    mouse.down = true;
    clicked = true;
    onGesture();
  });
  addEventListener('pointerup', () => (mouse.down = false));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const held = (...codes) => codes.some((c) => keys.has(c));

  return {
    mouse,
    /** Movement axes from WASD or arrows, each -1, 0 or 1. */
    axes() {
      return {
        x: (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0),
        y: (held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0),
      };
    },
    firing: () => mouse.down || keys.has('Space'),
    /** True once per press: the press is consumed. */
    take(...codes) {
      for (const c of codes) {
        if (pressed.has(c)) {
          pressed.delete(c);
          return true;
        }
      }
      return false;
    },
    takeClick() {
      const c = clicked;
      clicked = false;
      return c;
    },
    /** Drops presses nobody consumed this frame, so a stale key never fires later. */
    endFrame() {
      pressed.clear();
      clicked = false;
    },
  };
}
