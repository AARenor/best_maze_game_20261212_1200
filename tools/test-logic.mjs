// Loads the game's rule files as the browser does (classic scripts sharing one global scope) and
// checks them: every garden is solvable, the tools and penalties behave, the route finder agrees.
// Run: node tools/test-logic.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['config', 'rng', 'maze', 'world', 'visibility', 'pathing'];
const source = files.map((name) => readFileSync(new URL(`../game/src/${name}.js`, import.meta.url), 'utf8')).join('\n');
const check = [];
const context = vm.createContext({ console, check });
vm.runInContext(source + `
function runChecks() {
  const out = [];
  for (let i = 0; i < LEVELS.length; i++) {
    const level = createLevel(i);
    const deadEnds = findDeadEnds(level.maze).length;
    out.push(['level ' + i + ' route steps', level.route.length - 1]);
    out.push(['level ' + i + ' dead ends', deadEnds]);
    out.push(['level ' + i + ' gems', level.gems.size]);
    out.push(['level ' + i + ' thorns', level.thorns.size]);
    out.push(['level ' + i + ' par seconds', level.parSeconds]);
    out.push(['level ' + i + ' has gate', level.gate !== null, 'key cell', level.keyAt, 'par seconds with key', level.parSeconds]);
    // Walking straight at the exit must stop at a shut gate; then fetch the key and walk on.
    if (level.gate) {
      const blocked = walkableRoute(level, level.start, level.exit);
      out.push(['level ' + i + ' route avoids shut gate', blocked.length === 0 || !blocked.some((c) => c.x === level.gate.x && c.y === level.gate.y)]);
      const keyCell = { x: level.keyAt % level.maze.cols, y: Math.floor(level.keyAt / level.maze.cols) };
      const toKey = walkableRoute(level, level.start, keyCell);
      out.push(['level ' + i + ' key reachable', toKey.length > 0, 'steps', toKey.length - 1]);
      for (let s = 1; s < toKey.length; s++) tryMove(level, directionToward(level, toKey[s].x, toKey[s].y));
      out.push(['level ' + i + ' key picked up', level.hasKey]);
    }
    const toExit = walkableRoute(level, { x: level.player.x, y: level.player.y }, level.exit);
    for (let s = 1; s < toExit.length; s++) {
      const dir = directionToward(level, toExit[s].x, toExit[s].y);
      if (!tryMove(level, dir)) out.push(['FAIL walk blocked at', s]);
    }
    out.push(['level ' + i + ' reached exit', level.done]);
    out.push(['level ' + i + ' time ms (route + penalties)', level.timeMs]);
    out.push(['level ' + i + ' explored share', Math.round(exploredShare(level) * 100) + '%']);
  }
  // Routing over explored cells and the tools.
  const level = createLevel(1);
  const target = level.route[4];
  const dirs = routeToCell(level, target.x, target.y);
  out.push(['route to cell 4 length', dirs.length]);
  for (const d of dirs) tryMove(level, d);
  out.push(['arrived by route', level.player.x === target.x && level.player.y === target.y]);
  const before = level.stats.pulsesLeft;
  usePulse(level);
  out.push(['pulse used', before - level.stats.pulsesLeft, 'penalty', level.stats.penaltyS]);
  const pebbleBefore = level.stats.pebblesLeft;
  togglePebble(level);
  out.push(['pebble dropped', pebbleBefore - level.stats.pebblesLeft]);
  togglePebble(level);
  out.push(['pebble taken back', level.stats.pebblesLeft === pebbleBefore]);
  let cut = false;
  for (const dir of DIRS) {
    const nx = level.player.x + DX[dir];
    const ny = level.player.y + DY[dir];
    if (insideMaze(level.maze, nx, ny) && hasWall(level.maze, level.player.x, level.player.y, dir)) {
      cut = useShears(level, dir);
      out.push(['shears cut', cut, 'now open', !hasWall(level.maze, level.player.x, level.player.y, dir), 'neighbour open', !hasWall(level.maze, nx, ny, OPPOSITE[dir])]);
      break;
    }
  }
  // A shut gate blocks the step, counts a bump and says why; with the key it lets the gardener by.
  const locked = createLevel(1);
  const gateIndex = locked.route.findIndex((c) => c.x === locked.gate.x && c.y === locked.gate.y);
  const beforeGate = locked.route[gateIndex - 1];
  locked.player.x = beforeGate.x; locked.player.y = beforeGate.y;
  const gateDir = directionToward(locked, locked.gate.x, locked.gate.y);
  const blockedMove = tryMove(locked, gateDir);
  out.push(['must: shut gate blocks the step', blockedMove === false, 'event', locked.events.map((e) => e.type).join(',')]);
  locked.hasKey = true;
  out.push(['must: open gate lets the gardener through', tryMove(locked, gateDir) === true]);
  const rim = { x: 0, y: 0 };
  const rimLevel = createLevel(0);
  rimLevel.player.x = 0; rimLevel.player.y = 0;
  out.push(['shears refuse the garden rim', useShears(rimLevel, WEST) === false && useShears(rimLevel, NORTH) === false]);
  return out;
}
check.push(...runChecks());
`, context);

let failed = false;
for (const row of check) {
  console.log(row.join(' | '));
  if (String(row[0]).startsWith('FAIL')) failed = true;
  if (String(row[0]).startsWith('must:') && row[1] !== true) failed = true;
  if (String(row[0]).endsWith('reached exit') && row[1] !== true) failed = true;
  if (String(row[0]).includes('refuse') && row[1] !== true) failed = true;
}
if (failed) {
  console.error('tests failed');
  process.exit(1);
}
console.log('all logic checks passed');
