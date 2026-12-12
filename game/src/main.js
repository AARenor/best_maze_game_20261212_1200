// Boot, fixed-step clock, input actions and screen state. A ?shot=... query stages one of the
// real game scenes for a screenshot; ?seed=... makes any run or scene repeatable.
import { MAX_FRAME, MOVE_INTERVAL, STEP_SECONDS } from './config.js';
import { createWorld } from './world.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261212;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
let screen = SCREEN_TITLE;
let lastMoveAt = -1000;
let lastTime = performance.now();
let accumulator = 0;
let clock = 0;

function announce(message) {
  status.textContent = message;
}

function beginRun() {
  world.resetRun();
  screen = SCREEN_PLAY;
  lastMoveAt = -1000;
  accumulator = 0;
  announce('Survey begun. Find every shard and reach the exit.');
  audio.play('floor');
}

function togglePause() {
  if (screen === SCREEN_PLAY) {
    screen = SCREEN_PAUSED;
    announce('Paused.');
  } else if (screen === SCREEN_PAUSED) {
    screen = SCREEN_PLAY;
    announce('Playing.');
  }
}

const input = createInput(canvas, (clientX, clientY) => renderer.toGame(clientX, clientY), {
  onConfirm() {
    if (screen === SCREEN_TITLE || world.state.won) beginRun();
    else if (screen === SCREEN_PAUSED) togglePause();
  },
  onPause: togglePause,
  onRestart() {
    beginRun();
    announce('Survey restarted.');
  },
  onCompass() {
    if (screen !== SCREEN_PLAY || world.state.won) return;
    if (world.useCompass()) {
      audio.play('compass');
      announce(world.state.toast.text);
    }
  },
  onFlare(tile) {
    if (screen !== SCREEN_PLAY || world.state.won) return;
    if (world.dropFlare(tile.x, tile.y)) {
      audio.play('flare');
      announce('Flare lit. The chart fills around it.');
    }
  },
  onClick(point) {
    if (screen === SCREEN_TITLE || world.state.won) {
      beginRun();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      togglePause();
      return;
    }
    const geo = renderer.geometry(world.state);
    const x = Math.floor((point.x - geo.x) / geo.size);
    const y = Math.floor((point.y - geo.y) / geo.size);
    if (x >= 0 && y >= 0 && x < world.state.floor.width && y < world.state.floor.height) this.onFlare({ x, y });
  },
  onSound() {
    const muted = audio.toggle();
    announce(muted ? 'Sound off.' : 'Sound on.');
  },
});

function updateMovement(now) {
  if (screen !== SCREEN_PLAY || world.state.won) return;
  const direction = input.direction();
  if (!direction) return;
  const fresh = input.takePress();
  if (!fresh && now - lastMoveAt < MOVE_INTERVAL * 1000) return;
  lastMoveAt = now;
  const event = world.tryMove(direction.x, direction.y);
  audio.play(event);
  if (event === 'gate' || event === 'floor' || event === 'shard' || event === 'sealed' || event === 'locked') {
    announce(world.state.toast.text || event);
  }
}

function stepWorld(dt) {
  accumulator += Math.min(dt, MAX_FRAME);
  while (accumulator >= STEP_SECONDS) {
    world.step(STEP_SECONDS);
    accumulator -= STEP_SECONDS;
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, (now - lastTime) / 1000);
  lastTime = now;
  clock += dt;
  updateMovement(now);
  stepWorld(dt);
  renderer.draw(world.state, screen, clock);
}

function runShot() {
  const scene = stageShot(shot, world);
  let painted = 0;
  function paint(now) {
    clock = (now / 1000) % 100;
    renderer.draw(world.state, scene.screen, clock);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

window.__underlight = {
  world,
  renderer,
  input,
  audio,
  getScreen: () => screen,
  setScreen: (value) => { screen = value; },
  beginRun,
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === SCREEN_PLAY) togglePause();
});

announce('Underlight. Press Space or click to begin.');
if (shot) runShot();
else requestAnimationFrame(frame);
