// The simulation: tile movement, fog-of-war, pickups, keyed gates, oil, wisps, scoring and the
// three-floor win chain. Nothing here draws; the renderer only reads state.
import {
  BLACKOUT_PENALTY_SECONDS, FLOORS, FLARE_COST_OIL, FLARE_RADIUS, REVEAL_RADIUS,
  START_COMPASS, START_FLARES, WISP_PENALTY_SECONDS,
} from './config.js';
import { findPath, generateFloor, inBounds, isPassable, tileIndex } from './maze.js';
import { createRandom } from './random.js';

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/** One run of the survey. The seed fixes all floors, so a replay of a seed is the same maze. */
export function createWorld(seed) {
  const state = {
    seed,
    floorIndex: 0,
    floor: null,
    time: 0,
    steps: 0,
    score: 0,
    oil: 100,
    keys: 1,
    flares: START_FLARES,
    compass: START_COMPASS,
    shards: 0,
    totalShards: 0,
    gatesOpened: 0,
    hazards: 0,
    discovered: null,
    openGates: new Set(),
    pickups: [],
    wisps: [],
    flareSites: [],
    player: { x: 1, y: 1, px: 1, py: 1, dir: { x: 1, y: 0 } },
    compassTimer: 0,
    toast: { text: '', t: 0 },
    flash: 0,
    grace: 0,
    won: false,
    final: null,
    floorStartTime: 0,
    floorStartSteps: 0,
    floorScore: 0,
    rng: createRandom(seed ^ 0xa5a5a5a5),
  };

  function say(text, duration = 2.4) {
    state.toast.text = text;
    state.toast.t = duration;
  }

  function reveal(x, y, radius) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) + Math.abs(dy) > radius + 1) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (inBounds(state.floor, nx, ny)) state.discovered[tileIndex(state.floor, nx, ny)] = 1;
      }
    }
  }

  function loadFloor(index, isFirstFloor = false) {
    state.floorIndex = index;
    state.floor = generateFloor(index, seed);
    state.discovered = new Uint8Array(state.floor.width * state.floor.height);
    state.openGates = new Set();
    state.pickups = [];
    state.flareSites = [];
    state.shards = 0;
    if (!isFirstFloor) {
      state.keys += state.floor.def.keys - 1;
      state.oil = Math.min(100, state.oil + 18);
      state.flares = Math.min(5, state.flares + 1);
    }
    for (const item of state.floor.shards) state.pickups.push({ ...item, type: 'shard', taken: false });
    for (const item of state.floor.keys) state.pickups.push({ ...item, type: 'key', taken: false });
    for (const item of state.floor.oil) state.pickups.push({ ...item, type: 'oil', taken: false });
    for (const item of state.floor.caches) state.pickups.push({ ...item, type: 'cache', taken: false });
    state.wisps = state.floor.wisps.map((item) => ({ x: item.x, y: item.y, px: item.x, py: item.y, home: { ...item }, timer: 0.5 }));
    state.player.x = state.floor.start.x;
    state.player.y = state.floor.start.y;
    state.player.px = state.player.x;
    state.player.py = state.player.y;
    state.floorStartTime = state.time;
    state.floorStartSteps = state.steps;
    reveal(state.player.x, state.player.y, REVEAL_RADIUS + 2);
  }

  function resetRun() {
    state.time = 0;
    state.steps = 0;
    state.score = 0;
    state.oil = 100;
    state.keys = 1;
    state.flares = START_FLARES;
    state.compass = START_COMPASS;
    state.totalShards = 0;
    state.gatesOpened = 0;
    state.hazards = 0;
    state.flash = 0;
    state.grace = 0;
    state.compassTimer = 0;
    state.won = false;
    state.final = null;
    state.toast = { text: '', t: 0 };
    loadFloor(0, true);
  }

  function finishFloor() {
    const elapsed = state.time - state.floorStartTime;
    const walked = state.steps - state.floorStartSteps;
    const bonus = Math.max(250, Math.round(1100 - elapsed * 7 - walked * 2 + state.shards * 180 + state.oil * 2));
    state.floorScore = bonus;
    state.score += bonus;
    state.totalShards += state.shards;
    if (state.floorIndex + 1 >= FLOORS.length) {
      const par = FLOORS.reduce((sum, def) => sum + def.par, 0);
      state.won = true;
      state.final = {
        time: state.time,
        steps: state.steps,
        score: state.score,
        shards: state.totalShards,
        hazards: state.hazards,
        rank: state.time <= par * 0.72 ? 'LIGHTBEARER' : state.time <= par ? 'SURVEYOR' : 'PATHFINDER',
        par,
      };
      say('THE DEEP LAMP IS LIT', 8);
      return 'win';
    }
    loadFloor(state.floorIndex + 1);
    say(`SURVEY ${state.floorIndex + 1} — ${state.floor.def.name} · +${bonus}`, 4);
    return 'floor';
  }

  function collectAt(x, y) {
    for (const item of state.pickups) {
      if (item.taken || item.x !== x || item.y !== y) continue;
      item.taken = true;
      if (item.type === 'shard') {
        state.shards += 1;
        state.score += 200;
        say(state.shards === state.floor.def.shards ? 'ALL SHARDS HELD — EXIT OPEN' : `SHARD ${state.shards}/${state.floor.def.shards} · +200`);
      } else if (item.type === 'key') {
        state.keys += 1;
        say('BRASS KEY FOUND');
      } else if (item.type === 'oil') {
        state.oil = Math.min(100, state.oil + 30);
        say('GLOWMOSS · LAMP REFILLED');
      } else if (item.type === 'cache') {
        state.keys += 1;
        state.score += 120;
        say('SEALED CACHE · KEY + SCORE');
      }
    }
  }

  /** Attempt one tile step. Returns a short event name the caller turns into sound or animation. */
  function tryMove(dx, dy) {
    if (state.won) return 'none';
    state.player.dir = { x: dx, y: dy };
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    if (!isPassable(state.floor, nx, ny, state.openGates)) {
      const index = tileIndex(state.floor, nx, ny);
      if (state.floor.gates.has(index) && !state.openGates.has(index)) {
        if (state.keys > 0) {
          state.keys -= 1;
          state.openGates.add(index);
          state.gatesOpened += 1;
          state.score += 60;
          say('GATE UNSEALED');
          return 'gate';
        }
        say('SEALED — A BRASS KEY IS NEEDED');
        return 'locked';
      }
      return 'wall';
    }
    state.player.x = nx;
    state.player.y = ny;
    state.steps += 1;
    reveal(nx, ny, REVEAL_RADIUS);
    collectAt(nx, ny);
    if (nx === state.floor.exit.x && ny === state.floor.exit.y) {
      if (state.shards < state.floor.def.shards) {
        say(`EXIT SEALED — ${state.floor.def.shards - state.shards} SHARD(S) STILL HELD`, 3);
        return 'sealed';
      }
      return finishFloor();
    }
    return 'move';
  }

  function hitWisp(wisp) {
    if (state.grace > 0) return;
    state.hazards += 1;
    state.grace = 2.6;
    state.time += WISP_PENALTY_SECONDS;
    state.oil = Math.max(1, state.oil - 18);
    state.flash = 0.7;
    state.player.x = state.floor.start.x;
    state.player.y = state.floor.start.y;
    state.player.px = state.player.x;
    state.player.py = state.player.y;
    wisp.x = wisp.home.x;
    wisp.y = wisp.home.y;
    wisp.px = wisp.x;
    wisp.py = wisp.y;
    reveal(state.player.x, state.player.y, REVEAL_RADIUS + 2);
    say(`WISP STRIKE — ${WISP_PENALTY_SECONDS} SECONDS LOST`, 3.2);
  }

  function moveWisps(dt) {
    for (const wisp of state.wisps) {
      wisp.px += (wisp.x - wisp.px) * Math.min(1, dt * 9);
      wisp.py += (wisp.y - wisp.py) * Math.min(1, dt * 9);
      wisp.timer -= dt;
      if (wisp.timer > 0) continue;
      wisp.timer = 0.82 - state.floorIndex * 0.08;
      if (manhattan(wisp, state.player) > 8) continue;
      const stepX = Math.sign(state.player.x - wisp.x);
      const stepY = Math.sign(state.player.y - wisp.y);
      const options = Math.abs(state.player.x - wisp.x) >= Math.abs(state.player.y - wisp.y)
        ? [[stepX, 0], [0, stepY]] : [[0, stepY], [stepX, 0]];
      for (const [dx, dy] of options) {
        if (dx === 0 && dy === 0) continue;
        if (isPassable(state.floor, wisp.x + dx, wisp.y + dy, state.openGates)) {
          wisp.x += dx;
          wisp.y += dy;
          break;
        }
      }
      if (wisp.x === state.player.x && wisp.y === state.player.y) hitWisp(wisp);
    }
  }

  /** Fixed-step update: clock, lantern, wisps, animation and transient messages. */
  function step(dt) {
    if (state.won) {
      state.player.px += (state.player.x - state.player.px) * Math.min(1, dt * 12);
      state.player.py += (state.player.y - state.player.py) * Math.min(1, dt * 12);
      return;
    }
    state.time += dt;
    state.oil -= dt * (0.48 + state.floorIndex * 0.1);
    if (state.oil <= 0) {
      state.oil = 45;
      state.time += BLACKOUT_PENALTY_SECONDS;
      state.flash = 0.5;
      say(`LAMP WENT DARK — ${BLACKOUT_PENALTY_SECONDS} SECONDS LOST`, 3);
    }
    state.grace = Math.max(0, state.grace - dt);
    state.flash = Math.max(0, state.flash - dt);
    state.toast.t = Math.max(0, state.toast.t - dt);
    state.compassTimer = Math.max(0, state.compassTimer - dt);
    for (const site of state.flareSites) site.t -= dt;
    state.flareSites = state.flareSites.filter((site) => site.t > 0);
    state.player.px += (state.player.x - state.player.px) * Math.min(1, dt * 14);
    state.player.py += (state.player.y - state.player.py) * Math.min(1, dt * 14);
    moveWisps(dt);
  }

  /** A flare is a mouse-placed permanent reveal; it costs oil as well as one of three charges. */
  function dropFlare(x, y) {
    if (state.flares <= 0) {
      say('NO FLARES LEFT');
      return false;
    }
    if (state.oil < FLARE_COST_OIL) {
      say('NOT ENOUGH LAMP OIL TO LIGHT A FLARE');
      return false;
    }
    if (!inBounds(state.floor, x, y)) return false;
    state.flares -= 1;
    state.oil -= FLARE_COST_OIL;
    state.flareSites.push({ x, y, t: 6 });
    reveal(x, y, FLARE_RADIUS);
    say('FLARE BURNT — ROUTE CHARTED', 2.6);
    return true;
  }

  function useCompass() {
    if (state.compass <= 0) {
      say('COMPASS SPENT');
      return false;
    }
    if (state.compassTimer > 0) return false;
    state.compass -= 1;
    state.compassTimer = 5;
    const path = findPath(state.floor, state.player, state.floor.exit, state.openGates);
    say(path.length > 0 ? `EXIT BEARING — ${path.length} TILES` : 'EXIT BEARING — SHARDS FIRST', 3);
    return true;
  }

  function pathTo(target) {
    return findPath(state.floor, state.player, target, state.openGates);
  }

  function charted() {
    let seen = 0;
    for (let i = 0; i < state.discovered.length; i += 1) if (state.discovered[i]) seen += 1;
    return Math.round((seen / state.discovered.length) * 100);
  }

  resetRun();
  return { state, resetRun, loadFloor, step, tryMove, dropFlare, useCompass, reveal, pathTo, say, charted, finishFloor };
}
