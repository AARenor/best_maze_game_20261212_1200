// Plays the game in a real headless Chrome the way a person does: dispatches key and mouse
// events at the page, follows each garden's true route with the arrow keys, clicks to auto-walk,
// uses the tools, and checks the game reaches the cleared card three times and the run card.
// Run: node tools/play-check.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const gamePort = 42000 + Math.floor(Math.random() * 1500);
const debugPort = 44000 + Math.floor(Math.random() * 1500);
const server = spawn('node', ['serve.ts', '--port', String(gamePort)], { cwd: here, stdio: 'ignore' });
const chrome = spawn('google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'hedgewick-'))}`, '--window-size=1280,720', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const TAP_HOLD_MS = 60;
const TAP_GAP_MS = 75;
let socket;
let nextId = 1;
const waiting = new Map();
const errors = [];

async function connect() {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
      const tab = tabs.find((t) => t.type === 'page');
      if (tab) {
        socket = new WebSocket(tab.webSocketDebuggerUrl);
        await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
        socket.onmessage = (event) => {
          const message = JSON.parse(event.data);
          if (message.id && waiting.has(message.id)) waiting.get(message.id)(message);
          if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text + ' ' + (message.params.exceptionDetails.exception?.description ?? ''));
          if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map((a) => a.value ?? a.description).join(' '));
        };
        return;
      }
    } catch { /* chrome not ready */ }
    await sleep(250);
  }
  throw new Error('could not reach chrome');
}

function send(method, params = {}) {
  const id = nextId++;
  return new Promise((done) => {
    waiting.set(id, done);
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function run(expression) {
  const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (reply.result.exceptionDetails) throw new Error(JSON.stringify(reply.result.exceptionDetails.exception?.description ?? reply.result.exceptionDetails));
  return reply.result.result.value;
}

/** One key tap: down, a short hold, up, then a gap so taps stay slower than the step cooldown. */
const pressKey = (code) => run(`(async () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', bubbles: true }));
  await new Promise((r) => setTimeout(r, ${TAP_HOLD_MS}));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: '${code}', bubbles: true }));
  await new Promise((r) => setTimeout(r, ${TAP_GAP_MS}));
})()`);

const KEY_FOR = { 1: 'ArrowUp', 2: 'ArrowRight', 4: 'ArrowDown', 8: 'ArrowLeft' };
const failures = [];
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label} ${detail}`);
  if (!ok) failures.push(label);
};

/** The arrow-key directions along the true shortest route from the gardener (or start) to a cell. */
const routeKeys = (target) => run(`(() => {
  const l = game.level;
  const r = walkableRoute(l, { x: l.player.x, y: l.player.y }, ${target});
  const d = [];
  for (let i = 1; i < r.length; i++) d.push(directionToward({ player: r[i - 1] }, r[i].x, r[i].y));
  return d;
})()`);

async function walkKeys(dirs) {
  for (const dir of dirs) await pressKey(KEY_FOR[dir]);
}

/** Walks to the brass key when the current garden has one, and checks it was picked up. */
async function fetchKey(label) {
  const keyAt = await run('game.level.keyAt');
  if (keyAt < 0) return;
  await walkKeys(await routeKeys('{ x: game.level.keyAt % game.level.maze.cols, y: Math.floor(game.level.keyAt / game.level.maze.cols) }'));
  check(label, (await run('game.level.hasKey')) === true);
}

try {
  await connect();
  await send('Runtime.enable');
  await send('Page.navigate', { url: `http://localhost:${gamePort}/index.html` });
  await sleep(1500);
  check('title shows first', (await run('game.state')) === 'title');
  await pressKey('Enter');
  await sleep(200);
  check('enter starts garden 1', (await run('game.state + ":" + game.level.index')) === 'play:0');

  // Garden 1: arrow keys along the true route.
  await walkKeys(await routeKeys('game.level.exit'));
  await sleep(1500);
  check('garden 1 cleared by keys', (await run('game.state')) === 'cleared', await run('JSON.stringify(game.result)'));

  // Garden 2: a wrong turn, the tools, then clicks (survey map and lantern view) walk by themselves.
  await pressKey('Enter');
  await sleep(300);
  check('enter starts garden 2', (await run('game.level.index')) === 1);
  await walkKeys(await routeKeys(`(() => { const l = game.level; return findDeadEnds(l.maze).find((c) => !l.gems.has(cellIndex(l.maze, c.x, c.y)) && !(c.x === l.exit.x && c.y === l.exit.y) && !(c.x === l.start.x && c.y === l.start.y)); })()`));
  const deadEnd = JSON.parse(await run('JSON.stringify({ penalty: game.level.stats.penaltyS, dead: game.level.stats.deadEndsHit, marks: game.level.deadEndMarks.size })'));
  check('a dead end costs seconds and leaves a cross', deadEnd.dead >= 1 && deadEnd.penalty >= 2, JSON.stringify(deadEnd));
  await pressKey('Space');
  await pressKey('KeyF');
  const tools = JSON.parse(await run('JSON.stringify({ pebbles: game.level.pebbles.size, pulses: game.level.stats.pulsesLeft })'));
  check('pebble dropped and pulse used', tools.pebbles === 1 && tools.pulses === 0, JSON.stringify(tools));
  const mapClick = await run(`(async () => {
    const l = game.level;
    const rect = game.canvas.getBoundingClientRect();
    const m = panelHits.map;
    const sx = (m.left + l.start.x * m.size + m.size / 2) * rect.width / SCREEN_W + rect.left;
    const sy = (m.top + l.start.y * m.size + m.size / 2) * rect.height / SCREEN_H + rect.top;
    game.canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: sx, clientY: sy, button: 0, bubbles: true }));
    for (let i = 0; i < 400 && !(l.player.x === l.start.x && l.player.y === l.start.y); i++) await new Promise((ok) => setTimeout(ok, 50));
    return l.player.x === l.start.x && l.player.y === l.start.y;
  })()`);
  check('clicking the survey map walks to that cell', mapClick === true);
  await fetchKey('garden 2 brass key picked up');
  await walkKeys(await routeKeys('game.level.route[3]'));
  const viewClick = await run(`(async () => {
    const l = game.level;
    const target = l.route[0];
    const rect = game.canvas.getBoundingClientRect();
    const sx = (VIEW_W / 2 + (target.x + 0.5 - game.cam.x) * TILE) * rect.width / SCREEN_W + rect.left;
    const sy = (VIEW_H / 2 + (target.y + 0.5 - game.cam.y) * TILE) * rect.height / SCREEN_H + rect.top;
    game.canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: sx, clientY: sy, button: 0, bubbles: true }));
    for (let i = 0; i < 200 && !(l.player.x === target.x && l.player.y === target.y); i++) await new Promise((ok) => setTimeout(ok, 50));
    return l.player.x === target.x && l.player.y === target.y;
  })()`);
  check('clicking the lantern view walks to that cell', viewClick === true);
  await walkKeys(await routeKeys('game.level.exit'));
  await sleep(1500);
  check('garden 2 cleared', (await run('game.state')) === 'cleared', await run('JSON.stringify(game.result)'));

  // Garden 3 straight through, then the run card.
  await pressKey('Enter');
  await sleep(300);
  check('enter starts garden 3', (await run('game.level.index')) === 2);
  await fetchKey('garden 3 brass key picked up');
  await walkKeys(await routeKeys('game.level.exit'));
  await sleep(1500);
  check('garden 3 cleared', (await run('game.state')) === 'cleared', await run('JSON.stringify(game.result)'));
  await pressKey('Enter');
  await sleep(300);
  check('run card shown', (await run('game.state')) === 'finished', await run('JSON.stringify({ stars: runStars(game.run), ms: runTimeMs(game.run) })'));
  await pressKey('Enter');
  await sleep(300);
  check('enter plays again from garden 1', (await run('game.state + ":" + game.level.index')) === 'play:0');
  check('no script errors', errors.length === 0, errors.join(' | '));
} finally {
  chrome.kill();
  server.kill();
}
if (failures.length > 0) {
  console.error('play check failed:', failures.join(', '));
  process.exit(1);
}
console.log('play check passed');
