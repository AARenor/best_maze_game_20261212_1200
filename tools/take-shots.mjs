// Takes the game's screenshots with a real headless Chrome: serves game/ on a free port, opens
// ?shot=<scene> for each scene, and saves the browser's own JPEG capture at 1280 x 720 to
// screenshots/<name>.jpg. Nothing is edited afterwards. Run: node tools/take-shots.mjs [outputDir]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const outDir = resolve(process.argv[2] ?? `${here}screenshots`);
const gamePort = 41000 + Math.floor(Math.random() * 1000);
const debugPort = 43000 + Math.floor(Math.random() * 1000);
const scenes = [
  ['1-cover', 'cover'],
  ['2-depth', 'depth'],
  ['3-title-and-rules', 'title'],
  ['4-run-finished', 'finish'],
];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

mkdirSync(outDir, { recursive: true });
const server = spawn('node', ['serve.ts', '--port', String(gamePort)], { cwd: here, stdio: 'ignore' });
const chrome = spawn('google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'hedgewick-shots-'))}`,
  '--window-size=1280,720', '--force-device-scale-factor=1', 'about:blank',
], { stdio: 'ignore' });

let socket;
let nextId = 1;
const waiting = new Map();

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
        };
        return;
      }
    } catch { /* chrome not ready yet */ }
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

try {
  await sleep(800);
  const probe = await fetch(`http://localhost:${gamePort}/src/main.js`).then((r) => r.text()).catch(() => '');
  if (!probe.includes('The game loop')) throw new Error(`port ${gamePort} is not serving game/`);
  await connect();
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  for (const [name, scene] of scenes) {
    await send('Page.navigate', { url: `http://localhost:${gamePort}/index.html?shot=${scene}` });
    await sleep(1500);
    const reply = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
    writeFileSync(`${outDir}/${name}.jpg`, Buffer.from(reply.result.data, 'base64'));
    console.log(`wrote ${outDir}/${name}.jpg`);
  }
} finally {
  chrome.kill();
  server.kill();
}
