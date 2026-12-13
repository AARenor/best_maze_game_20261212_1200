// Screenshot scenes behind ?shot=cover|depth|clear|finish|title. Each plays the real rules
// forward with scripted moves on the real mazes (the same tryMove, shears and pebbles a player
// uses), then freezes the clock so the frame is the same every time. Nothing here is drawn by
// hand: the pictures are the game's own render of these states.

const SHOT_CLOCK_MS = 1800;

/** Walks the gardener along the true shortest route to `target`, one real step at a time. */
function scriptWalkTo(level, target) {
  const here = { x: level.player.x, y: level.player.y };
  const route = walkableRoute(level, here, target);
  for (let i = 1; i < route.length; i++) {
    tryMove(level, directionToward(level, route[i].x, route[i].y));
    drainEvents(level);
  }
}

/** Walks only the first `count` steps of the shortest route to the exit. */
function scriptWalkTowardExit(level, count) {
  const here = { x: level.player.x, y: level.player.y };
  const route = walkableRoute(level, here, level.exit);
  for (let i = 1; i <= Math.min(count, route.length - 1); i++) {
    tryMove(level, directionToward(level, route[i].x, route[i].y));
    drainEvents(level);
  }
}

/** Walks the true route toward the exit until the lantern lights the gate (or the gardener arrives). */
function scriptWalkUntilExitLit(level) {
  const here = { x: level.player.x, y: level.player.y };
  const route = walkableRoute(level, here, level.exit);
  for (let i = 1; i < route.length && !isLit(level, level.exit.x, level.exit.y); i++) {
    tryMove(level, directionToward(level, route[i].x, route[i].y));
    drainEvents(level);
  }
}

/** Walks up to the shut gate and tries to go through it, as a player who has not found the key yet would. */
function scriptWalkToShutGate(level) {
  if (!level.gate) return;
  const index = level.route.findIndex((c) => c.x === level.gate.x && c.y === level.gate.y);
  scriptWalkTo(level, level.route[Math.max(0, index - 1)]);
  togglePebble(level);
  tryMove(level, directionToward(level, level.gate.x, level.gate.y));
  drainEvents(level);
}

/** Fetches the brass key when the garden has one, walking the real route to it. */
function scriptFetchKey(level) {
  if (level.keyAt < 0) return;
  scriptWalkTo(level, { x: level.keyAt % level.maze.cols, y: Math.floor(level.keyAt / level.maze.cols) });
}

function gemCells(level) {
  return [...level.gems].map((at) => ({ x: at % level.maze.cols, y: Math.floor(at / level.maze.cols) }));
}

/** A dead end with no gem in it, nearest the gardener, for the "wrong turn" the shot shows. */
function emptyDeadEnd(level, skip) {
  const here = { x: level.player.x, y: level.player.y };
  const dist = distancesFrom(level.maze, here);
  const options = findDeadEnds(level.maze).filter((c) => {
    const at = cellIndex(level.maze, c.x, c.y);
    const protectedCell = (c.x === level.exit.x && c.y === level.exit.y) || (c.x === level.start.x && c.y === level.start.y);
    return !protectedCell && !level.gems.has(at) && !level.visited[at];
  });
  options.sort((a, b) => dist[cellIndex(level.maze, a.x, a.y)] - dist[cellIndex(level.maze, b.x, b.y)]);
  return options[skip || 0];
}

function setClockToPace(level, secondsPerStep) {
  level.timeMs += level.stats.steps * secondsPerStep * 1000;
}

/** Keeps only the newest floating texts, aged a little, as if they had just appeared. */
function freshenFloaters(count) {
  game.floaters = game.floaters.slice(-count);
  for (const f of game.floaters) f.age = 260;
}

function freezeShot(level) {
  game.cam.x = level.player.x + 0.5;
  game.cam.y = level.player.y + 0.5;
  level.player.animMs = STEP_MS;
  game.frozenNow = SHOT_CLOCK_MS;
  game.autowalk = [];
}

/** Garden two, near the gate: a gem fetched, a wrong turn made, a bramble crossed, the exit in view. */
function shotCover() {
  game.run = { results: [], restarts: 0 };
  game.level = createLevel(1);
  const level = game.level;
  const gems = gemCells(level);
  if (gems.length > 0) scriptWalkTo(level, gems[0]);
  const wrongTurn = emptyDeadEnd(level, 0);
  if (wrongTurn) scriptWalkTo(level, wrongTurn);
  scriptFetchKey(level);
  scriptWalkUntilExitLit(level);
  setClockToPace(level, 0.2);
  freshenFloaters(1);
  game.bannerMs = 5000;
  game.state = 'play';
  freezeShot(level);
}

/** Garden three, half way: shears used, pebbles down, the map only partly charted. */
function shotDepth() {
  game.run = { results: [], restarts: 0 };
  game.level = createLevel(2);
  const level = game.level;
  scriptWalkTowardExit(level, 9);
  togglePebble(level);
  drainEvents(level);
  const gems = gemCells(level);
  if (gems.length > 0) scriptWalkTo(level, gems[0]);
  const wrongTurn = emptyDeadEnd(level, 0);
  if (wrongTurn) scriptWalkTo(level, wrongTurn);
  for (const dir of DIRS) {
    if (useShears(level, dir)) break;
  }
  drainEvents(level);
  scriptWalkToShutGate(level);
  setClockToPace(level, 0.55);
  freshenFloaters(1);
  game.bannerMs = 5000;
  game.state = 'play';
  freezeShot(level);
}

/** Garden one finished with par beaten: the cleared card with three stars. */
function shotClear() {
  game.run = { results: [], restarts: 0 };
  game.level = createLevel(0);
  const level = game.level;
  const gems = gemCells(level);
  if (gems.length > 0) scriptWalkTo(level, gems[0]);
  scriptFetchKey(level);
  scriptWalkTo(level, level.exit);
  setClockToPace(level, 0.42);
  level.timeMs = Math.min(level.timeMs, level.parSeconds * 1000 * 0.97);
  level.events.length = 0;
  game.floaters = [];
  freezeShot(level);
  finishLevel();
  game.stateMs = 3200;
}

/** The end of a run: three cleared gardens, total time, stars and a rank. */
function shotFinish() {
  game.run = { results: [], restarts: 0 };
  const picks = [[0, 0.9], [1, 0.95], [2, 1.2]];
  for (const [index, factor] of picks) {
    const level = createLevel(index);
    const gems = gemCells(level);
    if (gems.length > 0) scriptWalkTo(level, gems[0]);
    scriptFetchKey(level);
    scriptWalkTo(level, level.exit);
    level.timeMs = level.parSeconds * 1000 * factor;
    level.events.length = 0;
    game.level = level;
    finishLevel();
  }
  game.floaters = [];
  freezeShot(game.level);
  const saved = saveBestRun(game.run, null);
  game.best = saved.best;
  game.isNewBest = true;
  setState('finished');
}

function shotTitle() {
  game.frozenNow = SHOT_CLOCK_MS;
  game.stateMs = 5200;
  updateTitle(0);
  game.state = 'title';
}

/** Chooses the scene named in the page address; an unknown name leaves the normal title screen. */
function setupShot(name) {
  const scenes = { cover: shotCover, depth: shotDepth, clear: shotClear, finish: shotFinish, title: shotTitle };
  if (scenes[name]) scenes[name]();
}
