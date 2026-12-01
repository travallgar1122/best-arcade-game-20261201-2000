// Screenshot tool for VOID BLOOM (Node 22+, standard library only).
// Starts `node serve.ts` on port 8080, drives Playwright's Chromium over the DevTools protocol,
// captures every shot in shots.json at 1280x800 as a JPEG of at most 256 KiB into screenshots/,
// and runs a short live-play smoke test that reads window.__voidbloom and fails on console errors.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const PORT = 8080;
const BASE = `http://127.0.0.1:${PORT}/`;
const WIDTH = 1280;
const HEIGHT = 800;
const MAX_BYTES = 256 * 1024;
const QUALITIES = [85, 75, 65, 55, 45];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startProcess(cmd, args, opts, readyPattern, stream) {
  const child = spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error(`${cmd} did not start: ${buf.slice(-400)}`)), 20000);
    const onData = (d) => {
      buf += d.toString();
      const m = buf.match(readyPattern);
      if (m) {
        clearTimeout(timer);
        resolve({ child, match: m });
      }
    };
    child[stream].on('data', onData);
    child.on('exit', (code) => reject(new Error(`${cmd} exited early (${code}): ${buf.slice(-400)}`)));
  });
}

/** A minimal DevTools protocol client over the browser websocket, with flattened sessions. */
class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.pending = new Map();
    this.listeners = [];
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id !== undefined) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
        else p.resolve(msg.result);
      } else {
        for (const l of this.listeners) l(msg);
      }
    };
  }
  open() {
    return new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject, method }));
  }
  on(fn) {
    this.listeners.push(fn);
  }
}

async function openPage(cdp, url, errors) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (method, params) => cdp.send(method, params, sessionId);
  cdp.on((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.exceptionThrown') errors.push(`exception: ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`);
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(`log: ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`);
  });
  await s('Runtime.enable');
  await s('Log.enable');
  await s('Page.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  await s('Page.navigate', { url });
  const evaluate = async (expression) => {
    const r = await s('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`evaluate failed: ${r.exceptionDetails.text}`);
    return r.result.value;
  };
  const close = () => cdp.send('Target.closeTarget', { targetId });
  return { s, evaluate, close };
}

async function waitFor(evaluate, expression, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if (await evaluate(expression)) return true;
    } catch {
      // page still loading
    }
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${expression}`);
}

/** Width and height from a JPEG's SOF marker. */
function jpegSize(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error('not a JPEG');
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) throw new Error('bad JPEG marker');
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error('no SOF marker');
}

// Samples a 40x25 grid of the game canvas: distinct colours and the brightest pixel.
const BLANK_CHECK = `(() => {
  const c = document.getElementById('game');
  const g = c.getContext('2d');
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const seen = new Set();
  let maxLum = 0;
  for (let gy = 0; gy < 25; gy++) for (let gx = 0; gx < 40; gx++) {
    const x = Math.floor((gx + 0.5) * c.width / 40), y = Math.floor((gy + 0.5) * c.height / 25);
    const k = (y * c.width + x) * 4;
    seen.add((d[k] >> 3) + ',' + (d[k + 1] >> 3) + ',' + (d[k + 2] >> 3));
    maxLum = Math.max(maxLum, d[k] + d[k + 1] + d[k + 2]);
  }
  return { distinct: seen.size, maxLum, w: c.width, h: c.height };
})()`;

async function captureShot(cdp, shot) {
  const errors = [];
  const page = await openPage(cdp, BASE + shot.query, errors);
  await waitFor(page.evaluate, 'window.__shotReady === true');
  await sleep(1000);
  const sample = await page.evaluate(BLANK_CHECK);
  if (sample.distinct < 24 || sample.maxLum < 300) throw new Error(`${shot.name}: canvas looks blank (${JSON.stringify(sample)})`);
  let file = null;
  let quality = 0;
  for (const q of QUALITIES) {
    const { data } = await page.s('Page.captureScreenshot', { format: 'jpeg', quality: q, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: 1 }, captureBeyondViewport: false });
    file = Buffer.from(data, 'base64');
    quality = q;
    if (file.length <= MAX_BYTES) break;
  }
  if (file.length > MAX_BYTES) throw new Error(`${shot.name}: ${file.length} bytes even at quality ${quality}`);
  const size = jpegSize(file);
  if (size.width !== WIDTH || size.height !== HEIGHT) throw new Error(`${shot.name}: JPEG is ${size.width}x${size.height}`);
  writeFileSync(join(ROOT, 'screenshots', shot.name), file);
  await page.close();
  if (errors.length) throw new Error(`${shot.name}: console errors:\n  ${errors.join('\n  ')}`);
  console.log(`${shot.name}  ${file.length} bytes  ${size.width}x${size.height}  quality ${quality}  distinct ${sample.distinct}`);
}

/** Normal play (no shot mode): start, hold fire, sweep the aim, and watch __voidbloom change. */
async function playTest(cdp) {
  const errors = [];
  const page = await openPage(cdp, BASE, errors);
  await waitFor(page.evaluate, 'window.__voidbloom && window.__voidbloom.state === "title"');
  const key = (type, code, key, vk) => page.s('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk });
  await key('keyDown', 'Enter', 'Enter', 13);
  await key('keyUp', 'Enter', 'Enter', 13);
  await sleep(200);
  const before = await page.evaluate('({ ...window.__voidbloom })');
  await key('keyDown', 'Space', ' ', 32);
  const samples = [];
  for (let i = 0; i < 80; i++) {
    const a = i * 0.45;
    await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640 + Math.cos(a) * 300, y: 460 + Math.sin(a) * 260 });
    if (i % 20 === 10) {
      await key('keyDown', 'ShiftLeft', 'Shift', 16);
      await key('keyUp', 'ShiftLeft', 'Shift', 16);
    }
    await sleep(100);
    if (i % 20 === 19) samples.push(await page.evaluate('({ ...window.__voidbloom })'));
  }
  await key('keyUp', 'Space', ' ', 32);
  const after = await page.evaluate('({ ...window.__voidbloom })');
  await page.close();
  console.log('play before:', JSON.stringify(before));
  for (const s of samples) console.log('play sample:', JSON.stringify(s));
  console.log('play after: ', JSON.stringify(after));
  if (errors.length) throw new Error(`play: console errors:\n  ${errors.join('\n  ')}`);
  if (before.state !== 'playing') throw new Error(`play: Enter did not start the game (${before.state})`);
  if (!(after.t > before.t)) throw new Error('play: the loop is not advancing');
  if (after.score === before.score && after.lives === before.lives && after.wave === before.wave) throw new Error('play: score, wave and lives never changed');
  console.log('play: __voidbloom changed during normal play, no console errors');
}

async function main() {
  const shots = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));
  mkdirSync(join(ROOT, 'screenshots'), { recursive: true });
  const server = await startProcess(process.execPath, ['serve.ts', '--port', String(PORT)], { cwd: ROOT }, /localhost:\d+/, 'stdout');
  const profile = mkdtempSync(join(tmpdir(), 'voidbloom-chrome-'));
  let chrome;
  try {
    chrome = await startProcess(
      CHROME,
      ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--disable-gpu', `--window-size=${WIDTH},${HEIGHT}`, 'about:blank'],
      {},
      /DevTools listening on (ws:\/\/\S+)/,
      'stderr',
    );
    const cdp = new Cdp(chrome.match[1]);
    await cdp.open();
    for (const shot of shots) await captureShot(cdp, shot);
    if (!process.argv.includes('--no-play')) await playTest(cdp);
    await cdp.send('Browser.close').catch(() => {});
  } finally {
    chrome?.child.kill('SIGKILL');
    server.child.kill();
    rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
