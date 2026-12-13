// The game loop and its states: title, play, clearing (the gate just opened), cleared (the
// garden card), finished (the run card) and paused. This file wires input to the rules and the
// rules to the sound and the drawing; it holds no maze logic of its own.

const game = {
  canvas: null,
  ctx: null,
  scale: 1,
  state: 'title',
  stateMs: 0,
  run: null,
  level: null,
  titleLevel: null,
  cam: { x: 0, y: 0 },
  floaters: [],
  autowalk: [],
  moveCooldown: 0,
  bannerMs: 0,
  shakeMs: 0,
  best: null,
  isNewBest: false,
  result: null,
  frozenNow: null,
  lastFrame: 0,
  heldDir: 0,
  heldMs: 0,
  sparks: [],
};

const SPARK_COLORS = ['#ffc933', '#fff1a6', '#6df08a', '#35d6e8', '#ff6b3d'];

const CLEAR_DELAY_MS = 1000;
const FLOATER_MS = 1400;

function bootGame() {
  game.canvas = document.getElementById('stage');
  game.ctx = game.canvas.getContext('2d');
  game.best = loadBestRun();
  game.titleLevel = buildTitleLevel();
  installInput(game.canvas);
  window.addEventListener('resize', fitCanvas);
  fitCanvas();
  const shot = new URLSearchParams(window.location.search).get('shot');
  if (shot) setupShot(shot);
  game.lastFrame = performance.now();
  requestAnimationFrame(frameLoop);
}

/** Sizes the canvas to the window at 16:9 and raises its pixel count on bigger or sharper screens. */
function fitCanvas() {
  const fit = Math.min(window.innerWidth / SCREEN_W, window.innerHeight / SCREEN_H);
  game.canvas.style.width = Math.floor(SCREEN_W * fit) + 'px';
  game.canvas.style.height = Math.floor(SCREEN_H * fit) + 'px';
  game.scale = Math.min(2, Math.max(1, fit * (window.devicePixelRatio || 1)));
  game.canvas.width = Math.round(SCREEN_W * game.scale);
  game.canvas.height = Math.round(SCREEN_H * game.scale);
}

/** A fully charted copy of garden two, panned across for the title screen's backdrop. */
function buildTitleLevel() {
  const level = createLevel(1);
  level.explored.fill(1);
  level.lit.fill(1);
  return level;
}

function frameLoop(now) {
  const dt = Math.min(50, now - game.lastFrame);
  game.lastFrame = now;
  if (game.frozenNow === null) updateGame(dt);
  renderGame(game.frozenNow !== null ? game.frozenNow : now);
  requestAnimationFrame(frameLoop);
}

function setState(state) {
  game.state = state;
  game.stateMs = 0;
  clearInput();
}

/** Starts a fresh run at garden one. */
function startRun() {
  unlockAudio();
  game.run = { results: [], restarts: 0 };
  loadLevel(0);
}

function loadLevel(index) {
  game.level = createLevel(index);
  game.cam.x = game.level.player.x + 0.5;
  game.cam.y = game.level.player.y + 0.5;
  game.floaters = [];
  game.autowalk = [];
  game.moveCooldown = 0;
  game.bannerMs = 0;
  setState('play');
}

function restartLevel() {
  game.run.restarts++;
  loadLevel(game.level.index);
}

/** Launches the finish burst from the middle of the lantern view, where the gardener stands. */
function spawnSparks() {
  for (let i = 0; i < 70; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.12 + Math.random() * 0.42;
    game.sparks.push({
      x: VIEW_W / 2, y: VIEW_H / 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.15,
      age: 0, life: 900 + Math.random() * 700, size: 7 + Math.random() * 8, spin: (Math.random() - 0.5) * 0.02,
      color: SPARK_COLORS[i % SPARK_COLORS.length],
    });
  }
}

function ageSparks(dt) {
  for (const s of game.sparks) {
    s.age += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 0.0006 * dt;
  }
  game.sparks = game.sparks.filter((s) => s.age < s.life);
}

function updateGame(dt) {
  game.stateMs += dt;
  game.shakeMs = Math.max(0, game.shakeMs - dt);
  ageSparks(dt);
  switch (game.state) {
    case 'title': updateTitle(dt); break;
    case 'play': updatePlay(dt); break;
    case 'clearing': updateClearing(dt); break;
    case 'cleared': updateCleared(); break;
    case 'finished': updateFinished(); break;
    case 'paused': updatePaused(); break;
    default: break;
  }
}

function confirmPressed() {
  const clicked = input.clicks.length > 0;
  input.clicks.length = 0;
  return wasPressed('Enter') || wasPressed('Space') || clicked;
}

function updateTitle(dt) {
  if (confirmPressed()) startRun();
  const level = game.titleLevel;
  const t = game.stateMs / 260;
  const at = Math.floor(t) % level.route.length;
  const next = (at + 1) % level.route.length;
  const mix = t - Math.floor(t);
  game.cam.x = level.route[at].x + 0.5 + (level.route[next].x - level.route[at].x) * mix;
  game.cam.y = level.route[at].y + 0.5 + (level.route[next].y - level.route[at].y) * mix;
}

function updatePlay(dt) {
  const level = game.level;
  game.bannerMs += dt;
  handlePlayKeys(level);
  handlePlayClicks(level);
  stepMovement(level, dt);
  advanceLevel(level, dt);
  drainEvents(level);
  followCamera(level, dt);
  ageFloaters(dt);
}

function handlePlayKeys(level) {
  if (wasPressed('KeyP') || wasPressed('Escape')) { setState('paused'); return; }
  if (wasPressed('KeyR')) { restartLevel(); return; }
  if (wasPressed('KeyM')) addFloater(level, level.player.x, level.player.y, toggleMute() ? 'sound off' : 'sound on', COLORS.gold);
  if (wasPressed('KeyE')) tryTool(level, 'shears', level.player.facing);
  if (wasPressed('KeyF')) tryTool(level, 'pulse', level.player.facing);
  if (wasPressed('Space')) tryTool(level, 'pebble', level.player.facing);
}

/** Uses a tool and shows a note when it cannot be used (none left, or no hedge to cut). */
function tryTool(level, tool, dir) {
  const p = level.player;
  let used = false;
  if (tool === 'shears') used = useShears(level, dir);
  if (tool === 'pulse') used = usePulse(level);
  if (tool === 'pebble') used = togglePebble(level);
  if (used) {
    level.started = true;
    return;
  }
  const reason = { shears: 'no shears, or no hedge to cut', pulse: 'no pulses left', pebble: 'no pebbles left' }[tool];
  addFloater(level, p.x, p.y, reason, COLORS.bad);
}

function handlePlayClicks(level) {
  const clicks = input.clicks.splice(0);
  for (const click of clicks) {
    if (click.x >= PANEL_X) {
      handlePanelClick(level, click);
      continue;
    }
    const cell = viewCellAt(click.x, click.y);
    if (!cell || !insideMaze(level.maze, cell.x, cell.y)) continue;
    game.autowalk = [];
    if (click.button === 2) {
      const sameCell = cell.x === level.player.x && cell.y === level.player.y;
      tryTool(level, 'shears', sameCell ? level.player.facing : directionToward(level, cell.x, cell.y));
    } else if (cell.x === level.player.x && cell.y === level.player.y) {
      tryTool(level, 'pebble', level.player.facing);
    } else {
      startAutowalk(level, cell);
    }
  }
}

function handlePanelClick(level, click) {
  for (const button of panelHits.buttons) {
    if (click.x >= button.x && click.x <= button.x + button.w && click.y >= button.y && click.y <= button.y + button.h) {
      tryTool(level, button.id, level.player.facing);
      return;
    }
  }
  if (panelHits.map) {
    const cell = mapCellAt(level, panelHits.map, click.x, click.y);
    if (cell) startAutowalk(level, cell);
  }
}

function startAutowalk(level, cell) {
  const dirs = routeToCell(level, cell.x, cell.y);
  if (dirs.length === 0) {
    if (!isExplored(level, cell.x, cell.y)) addFloater(level, cell.x, cell.y, 'not charted yet', COLORS.bad);
    return;
  }
  game.autowalk = dirs;
}

/** The maze cell under a point of the lantern view, from the camera. */
function viewCellAt(px, py) {
  if (px < 0 || px >= VIEW_W || py < 0 || py >= VIEW_H) return null;
  return {
    x: Math.floor((px - VIEW_W / 2) / TILE + game.cam.x),
    y: Math.floor((py - VIEW_H / 2) / TILE + game.cam.y),
  };
}

/**
 * One step when the cooldown allows. A key tap is queued and answers at once; a key held past
 * REPEAT_DELAY_MS keeps walking; otherwise a click-planned route walks on.
 */
function stepMovement(level, dt) {
  game.moveCooldown -= dt;
  const held = heldDirection();
  if (held !== game.heldDir) {
    game.heldDir = held;
    game.heldMs = 0;
  } else if (held) {
    game.heldMs += dt;
  }
  if (held || input.taps.length > 0) game.autowalk.length = 0;
  if (game.moveCooldown > 0 || level.done) return;
  const repeating = held !== 0 && game.heldMs >= REPEAT_DELAY_MS;
  const keyed = input.taps.shift() || (repeating ? held : 0);
  const dir = keyed || game.autowalk[0];
  if (!dir) return;
  if (tryMove(level, dir)) {
    game.moveCooldown = keyed ? STEP_MS : AUTOWALK_STEP_MS;
    if (!keyed) game.autowalk.shift();
  } else {
    game.moveCooldown = BUMP_COOLDOWN_MS;
    game.autowalk.length = 0;
  }
}

/** Turns the rule events of this frame into sound, floating text and screen shake. */
function drainEvents(level) {
  for (const event of level.events.splice(0)) {
    switch (event.type) {
      case 'step': playCue('step'); break;
      case 'bump': playCue('bump'); game.shakeMs = 110; break;
      case 'locked': playCue('bump'); game.shakeMs = 110; addFloater(level, event.x, event.y, event.text, '#c9d3e0'); break;
      case 'key': playCue('gem'); addFloater(level, event.x, event.y - 0.4, event.text, COLORS.gold); break;
      case 'penalty': playCue('penalty'); addFloater(level, event.x, event.y, event.text, COLORS.bad); break;
      case 'gem': playCue('gem'); addFloater(level, event.x, event.y - 0.4, event.text, COLORS.gem); break;
      case 'cut': playCue('cut'); addFloater(level, event.x, event.y, event.text, COLORS.gold); break;
      case 'pulse': playCue('pulse'); break;
      case 'pebble': playCue('pebble'); addFloater(level, event.x, event.y, event.text, '#ffffff'); break;
      case 'exit': playCue('exit'); spawnSparks(); setState('clearing'); break;
      default: break;
    }
  }
}

function addFloater(level, x, y, text, color) {
  game.floaters.push({ x, y, text, color, age: 0, duration: FLOATER_MS });
}

function ageFloaters(dt) {
  for (const f of game.floaters) f.age += dt;
  game.floaters = game.floaters.filter((f) => f.age < f.duration);
}

function followCamera(level, dt) {
  const p = level.player;
  const t = Math.min(1, p.animMs / STEP_MS);
  const tx = p.fromX + (p.x - p.fromX) * t + 0.5;
  const ty = p.fromY + (p.y - p.fromY) * t + 0.5;
  const ease = Math.min(1, dt * 0.014);
  game.cam.x += (tx - game.cam.x) * ease;
  game.cam.y += (ty - game.cam.y) * ease;
}

function updateClearing(dt) {
  const level = game.level;
  advanceLevel(level, dt);
  followCamera(level, dt);
  ageFloaters(dt);
  if (game.stateMs >= CLEAR_DELAY_MS) finishLevel();
}

/** Records the garden's result in the run and shows the cleared card (or the run card after the last). */
function finishLevel() {
  const level = game.level;
  const s = level.stats;
  game.result = {
    stars: starsFor(level), timeMs: Math.round(level.timeMs), steps: s.steps, penaltyS: s.penaltyS,
    gems: s.gemsTaken, gemsTotal: level.gemsTotal, deadEnds: s.deadEndsHit, thorns: s.thornsHit, bumps: s.bumps,
  };
  game.run.results[level.index] = game.result;
  playCue('clear');
  setState('cleared');
}

function updateCleared() {
  if (wasPressed('KeyR')) { restartLevel(); return; }
  if (!confirmPressed()) return;
  const next = game.level.index + 1;
  if (next < LEVELS.length) {
    loadLevel(next);
    return;
  }
  const saved = saveBestRun(game.run, game.best);
  game.best = saved.best;
  game.isNewBest = saved.isNewBest;
  setState('finished');
}

function updateFinished() {
  if (wasPressed('Escape')) { setState('title'); return; }
  if (confirmPressed()) startRun();
}

function updatePaused() {
  if (wasPressed('KeyP') || wasPressed('Escape')) setState('play');
}

/** The route a click on the hovered cell would walk, for the dotted preview; empty when none. */
function hoverRoute() {
  if (game.state !== 'play' || input.mouseX < 0) return [];
  const cell = viewCellAt(input.mouseX, input.mouseY);
  if (!cell || !insideMaze(game.level.maze, cell.x, cell.y)) return [];
  return routeToCell(game.level, cell.x, cell.y).slice(0, 60);
}

function renderGame(now) {
  const ctx = game.ctx;
  ctx.setTransform(game.scale, 0, 0, game.scale, 0, 0);
  const level = game.state === 'title' ? game.titleLevel : game.level;
  ctx.save();
  if (game.shakeMs > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
  drawGarden(ctx, level, game.cam, now, hoverRoute());
  ctx.restore();
  drawFloaters(ctx, game.floaters, game.cam);
  drawSparks(ctx, game.sparks);
  if (game.state !== 'title') {
    drawAheadWarning(ctx, level);
    drawViewHint(ctx, level, now);
  }
  if (game.state === 'title') {
    ctx.fillStyle = COLORS.panel;
    ctx.fillRect(PANEL_X, 0, PANEL_W, SCREEN_H);
  } else {
    drawPanel(ctx, game.run, level, now);
  }
  drawOverlay(ctx, now);
}

function drawOverlay(ctx, now) {
  switch (game.state) {
    case 'title': drawTitleScreen(ctx, game.best, now); break;
    case 'play': drawGardenBanner(ctx, game.level, game.bannerMs); break;
    case 'cleared': drawLevelComplete(ctx, game.level, game.result, game.level.index + 1 < LEVELS.length, game.stateMs); break;
    case 'finished': drawFinishScreen(ctx, game.run, game.best, game.isNewBest, now); break;
    case 'paused': drawPauseScreen(ctx); break;
    default: break;
  }
}

window.addEventListener('load', bootGame);
