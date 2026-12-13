// One garden: the maze plus everything the rules track in it (the gardener, gems, brambles,
// pebbles, charges for the tools, the clock). Rules only: drawing lives in the render files.
// Every rule that happens pushes an event to level.events, which the main loop drains for
// sound and floating text.

/** Builds level `index` from LEVELS: maze, start, exit, gems, brambles, and an empty survey. */
function createLevel(index) {
  const def = LEVELS[index];
  const maze = generateMaze(def.cols, def.rows, def.seed, def.braid);
  const start = { x: 0, y: def.rows - 1 };
  const exit = farthestCell(maze, start);
  const route = shortestRoute(maze, start, exit);
  const size = def.cols * def.rows;
  const level = {
    index, def, maze, start, exit, route,
    parSeconds: 0,
    gate: null,
    keyAt: -1,
    hasKey: false,
    player: { x: start.x, y: start.y, fromX: start.x, fromY: start.y, animMs: STEP_MS, facing: NORTH },
    explored: new Uint8Array(size),
    lit: new Uint8Array(size),
    visited: new Uint8Array(size),
    gems: new Set(),
    thorns: new Set(),
    pebbles: new Set(),
    deadEndMarks: new Set(),
    events: [],
    timeMs: 0,
    pulseGlowMs: 0,
    started: false,
    done: false,
    stats: {
      steps: 0, bumps: 0, penaltyS: 0, bonusS: 0, gemsTaken: 0, thornsHit: 0, deadEndsHit: 0,
      shearsLeft: def.shears, pulsesLeft: def.pulses, pebblesLeft: PEBBLE_LIMIT, cuts: 0,
    },
  };
  placeGems(level);
  level.gemsTotal = level.gems.size;
  if (def.lock) placeLock(level);
  placeThorns(level);
  level.parSeconds = parSecondsFor(level);
  level.visited[cellIndex(maze, start.x, start.y)] = 1;
  computeLight(level);
  return level;
}

/** Gems go in dead ends: a detour that pays back the time it costs. */
function placeGems(level) {
  const rng = makeRng(level.def.seed + 17);
  const { maze, start, exit, def } = level;
  const pool = shuffleInPlace(rng, findDeadEnds(maze).filter((c) =>
    !(c.x === start.x && c.y === start.y) && !(c.x === exit.x && c.y === exit.y)));
  const spare = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) spare.push({ x, y });
  }
  shuffleInPlace(rng, spare);
  for (const cell of pool.concat(spare)) {
    if (level.gems.size >= def.gems) break;
    const at = cellIndex(maze, cell.x, cell.y);
    const isStart = cell.x === start.x && cell.y === start.y;
    const isExit = cell.x === exit.x && cell.y === exit.y;
    if (!isStart && !isExit) level.gems.add(at);
  }
}

/**
 * A locked gate on the short route and the brass key in a branch reachable without passing it:
 * a wrong guess about where the key is costs a long walk back.
 */
function placeLock(level) {
  const { maze, route, start, exit } = level;
  const corridor = (c) => openDirections(maze, c.x, c.y).length === 2;
  const from = Math.floor(route.length * 0.55);
  for (let offset = 0; offset < route.length && !level.gate; offset++) {
    const cell = route[Math.min(route.length - 2, Math.max(2, from + offset))];
    if (corridor(cell) && !level.gems.has(cellIndex(maze, cell.x, cell.y))) level.gate = { x: cell.x, y: cell.y };
  }
  if (!level.gate) return;
  const gateAt = cellIndex(maze, level.gate.x, level.gate.y);
  const dist = distancesBlocking(maze, start, gateAt);
  const onRoute = new Set(route.map((c) => cellIndex(maze, c.x, c.y)));
  const target = route.length * 0.4;
  let best = -1;
  let bestScore = -Infinity;
  for (let at = 0; at < dist.length; at++) {
    if (dist[at] < 3 || level.gems.has(at)) continue;
    const x = at % maze.cols;
    const y = Math.floor(at / maze.cols);
    if ((x === exit.x && y === exit.y) || at === gateAt) continue;
    const deadEnd = openDirections(maze, x, y).length === 1;
    const score = (deadEnd ? 60 : 0) + (onRoute.has(at) ? 0 : 30) - Math.abs(dist[at] - target);
    if (score > bestScore) {
      bestScore = score;
      best = at;
    }
  }
  if (best < 0) level.gate = null;
  else level.keyAt = best;
}

/** Steps from `from` with one cell walled off as impassable; -1 for cells not reachable that way. */
function distancesBlocking(maze, from, blockedAt) {
  const dist = new Int16Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[cellIndex(maze, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    const base = dist[cellIndex(maze, here.x, here.y)];
    for (const dir of openDirections(maze, here.x, here.y)) {
      const nx = here.x + DX[dir];
      const ny = here.y + DY[dir];
      const at = cellIndex(maze, nx, ny);
      if (dist[at] === -1 && at !== blockedAt) {
        dist[at] = base + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

/** Par seconds: a base plus half a second a step along the best route (through the key, when there is one). */
function parSecondsFor(level) {
  const { maze, start, exit } = level;
  let steps = level.route.length - 1;
  if (level.keyAt >= 0) {
    const key = { x: level.keyAt % maze.cols, y: Math.floor(level.keyAt / maze.cols) };
    steps = shortestRoute(maze, start, key).length - 1 + shortestRoute(maze, key, exit).length - 1;
  }
  return Math.round(PAR_BASE_S + steps * PAR_PER_STEP_S);
}

/** True while the gate stands shut on (x, y): the gardener cannot step there without the key. */
function isGateClosed(level, x, y) {
  return level.gate !== null && !level.hasKey && level.gate.x === x && level.gate.y === y;
}

/** Brambles sit on the short way (so the shortcut has a price) and a few off it (so guessing has one). */
function placeThorns(level) {
  const rng = makeRng(level.def.seed + 91);
  const { maze, route, def } = level;
  const corridor = (c) => openDirections(maze, c.x, c.y).length === 2;
  const onRoute = new Set(route.map((c) => cellIndex(maze, c.x, c.y)));
  for (let k = 1; k <= def.thorns; k++) {
    const target = Math.floor((route.length * k) / (def.thorns + 1));
    for (let offset = 0; offset < route.length; offset++) {
      const cell = route[Math.min(route.length - 2, Math.max(2, target + offset))];
      const at = cellIndex(maze, cell.x, cell.y);
      if (corridor(cell) && !level.thorns.has(at) && !level.gems.has(at) && at !== level.keyAt && !isGateCell(level, cell)) {
        level.thorns.add(at);
        break;
      }
    }
  }
  const extra = Math.floor(def.thorns / 2);
  for (let tries = 0; tries < 400 && level.thorns.size < def.thorns + extra; tries++) {
    const cell = { x: randomInt(rng, maze.cols), y: randomInt(rng, maze.rows) };
    const at = cellIndex(maze, cell.x, cell.y);
    const protectedCell = (cell.x === level.start.x && cell.y === level.start.y) ||
      (cell.x === level.exit.x && cell.y === level.exit.y);
    if (!protectedCell && !onRoute.has(at) && corridor(cell) && !level.gems.has(at) && at !== level.keyAt) level.thorns.add(at);
  }
}

function isGateCell(level, cell) {
  return level.gate !== null && level.gate.x === cell.x && level.gate.y === cell.y;
}

function pushEvent(level, type, x, y, text) {
  level.events.push({ type, x, y, text: text || '' });
}

/** Adds seconds to the run clock for a wrong turn, thorn or pulse, and counts it. */
function addPenalty(level, seconds, x, y, text) {
  level.timeMs += seconds * 1000;
  level.stats.penaltyS += seconds;
  pushEvent(level, 'penalty', x, y, text);
}

/** Moves the gardener one cell if no hedge is in the way; returns true when it moved. */
function tryMove(level, dir) {
  const p = level.player;
  p.facing = dir;
  if (level.done) return false;
  if (hasWall(level.maze, p.x, p.y, dir)) {
    level.stats.bumps++;
    pushEvent(level, 'bump', p.x, p.y, '');
    return false;
  }
  if (isGateClosed(level, p.x + DX[dir], p.y + DY[dir])) {
    level.stats.bumps++;
    pushEvent(level, 'locked', p.x, p.y, 'locked: find the brass key');
    return false;
  }
  level.started = true;
  p.fromX = p.x;
  p.fromY = p.y;
  p.animMs = 0;
  p.x += DX[dir];
  p.y += DY[dir];
  level.stats.steps++;
  pushEvent(level, 'step', p.x, p.y, '');
  enterCell(level, p.x, p.y);
  computeLight(level);
  return true;
}

/** What happens on arriving in a cell: brambles, gems, dead ends, the exit. */
function enterCell(level, x, y) {
  const { maze, stats } = level;
  const at = cellIndex(maze, x, y);
  const firstVisit = !level.visited[at];
  level.visited[at] = 1;
  if (level.thorns.has(at)) {
    stats.thornsHit++;
    addPenalty(level, THORN_PENALTY_S, x, y, '+' + THORN_PENALTY_S + 's bramble');
  }
  const hadKey = at === level.keyAt && !level.hasKey;
  if (hadKey) {
    level.hasKey = true;
    pushEvent(level, 'key', x, y, 'brass key! the gate opens');
  }
  const hadGem = level.gems.has(at);
  if (hadGem) {
    level.gems.delete(at);
    stats.gemsTaken++;
    stats.bonusS += GEM_BONUS_S;
    level.timeMs = Math.max(0, level.timeMs - GEM_BONUS_S * 1000);
    pushEvent(level, 'gem', x, y, '-' + GEM_BONUS_S + 's gem');
  }
  const atExit = x === level.exit.x && y === level.exit.y;
  const atStart = x === level.start.x && y === level.start.y;
  if (!atExit && !atStart && !hadGem && !hadKey && openDirections(maze, x, y).length === 1) {
    if (firstVisit) {
      stats.deadEndsHit++;
      addPenalty(level, DEAD_END_PENALTY_S, x, y, '+' + DEAD_END_PENALTY_S + 's dead end');
    }
    level.deadEndMarks.add(at);
  }
  if (atExit) {
    level.done = true;
    pushEvent(level, 'exit', x, y, '');
  }
}

/** Shears: cut the hedge in front of the gardener, if one is left and it is not the garden's rim. */
function useShears(level, dir) {
  const p = level.player;
  const nx = p.x + DX[dir];
  const ny = p.y + DY[dir];
  if (level.done || level.stats.shearsLeft <= 0) return false;
  if (!insideMaze(level.maze, nx, ny) || !hasWall(level.maze, p.x, p.y, dir)) return false;
  carvePassage(level.maze, p.x, p.y, dir);
  level.stats.shearsLeft--;
  level.stats.cuts++;
  p.facing = dir;
  pushEvent(level, 'cut', p.x, p.y, 'snip! new path');
  computeLight(level);
  return true;
}

/** Lantern pulse: charts a square of the garden around the gardener for a few seconds of clock. */
function usePulse(level) {
  const p = level.player;
  if (level.done || level.stats.pulsesLeft <= 0) return false;
  level.stats.pulsesLeft--;
  revealSquare(level, p.x, p.y, PULSE_RADIUS);
  level.pulseGlowMs = PULSE_GLOW_MS;
  addPenalty(level, PULSE_PENALTY_S, p.x, p.y, '+' + PULSE_PENALTY_S + 's pulse');
  pushEvent(level, 'pulse', p.x, p.y, '');
  return true;
}

/** Drops a pebble on the gardener's cell, or picks the one that is there up again. */
function togglePebble(level) {
  const p = level.player;
  const at = cellIndex(level.maze, p.x, p.y);
  if (level.pebbles.has(at)) {
    level.pebbles.delete(at);
    level.stats.pebblesLeft++;
    pushEvent(level, 'pebble', p.x, p.y, 'pebble up');
    return true;
  }
  if (level.stats.pebblesLeft <= 0) return false;
  level.pebbles.add(at);
  level.stats.pebblesLeft--;
  pushEvent(level, 'pebble', p.x, p.y, 'pebble down');
  return true;
}

/** Moves the clocks forward: the run clock while the garden is unfinished, plus the animations. */
function advanceLevel(level, dtMs) {
  if (level.started && !level.done) level.timeMs += dtMs;
  level.player.animMs = Math.min(STEP_MS, level.player.animMs + dtMs);
  level.pulseGlowMs = Math.max(0, level.pulseGlowMs - dtMs);
}

/** Stars for a finished garden: three within par, two within one and a half, otherwise one. */
function starsFor(level) {
  const seconds = level.timeMs / 1000;
  if (seconds <= level.parSeconds * THREE_STAR_FACTOR) return 3;
  if (seconds <= level.parSeconds * TWO_STAR_FACTOR) return 2;
  return 1;
}

/** How much of the garden the survey has charted, 0 to 1. */
function exploredShare(level) {
  let count = 0;
  for (let i = 0; i < level.explored.length; i++) count += level.explored[i];
  return count / level.explored.length;
}
