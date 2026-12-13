// The maze itself: a grid of cells, each holding a bit mask of hedge walls. Generation is a
// depth-first carve, then some dead ends are braided into loops. No drawing and no game rules here.

/** Builds a maze with every wall up; `walls[y * cols + x]` is the cell's wall mask. */
function createClosedMaze(cols, rows) {
  const walls = new Uint8Array(cols * rows).fill(NORTH | EAST | SOUTH | WEST);
  return { cols, rows, walls };
}

function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

function insideMaze(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

/** True when a hedge stands on that side of the cell (the maze's outer rim always has one). */
function hasWall(maze, x, y, dir) {
  return (maze.walls[cellIndex(maze, x, y)] & dir) !== 0;
}

/** Removes the hedge between a cell and its neighbour in `dir`, on both sides. */
function carvePassage(maze, x, y, dir) {
  const nx = x + DX[dir];
  const ny = y + DY[dir];
  maze.walls[cellIndex(maze, x, y)] &= ~dir;
  maze.walls[cellIndex(maze, nx, ny)] &= ~OPPOSITE[dir];
}

/** The directions you can walk from a cell: no hedge in the way. */
function openDirections(maze, x, y) {
  const open = [];
  for (const dir of DIRS) {
    if (!hasWall(maze, x, y, dir)) open.push(dir);
  }
  return open;
}

/** Generates a perfect maze, then removes `braid` of its dead ends so loops appear. */
function generateMaze(cols, rows, seed, braid) {
  const maze = createClosedMaze(cols, rows);
  const rng = makeRng(seed);
  const seen = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  seen[cellIndex(maze, 0, rows - 1)] = 1;
  while (stack.length > 0) {
    const here = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = here.x + DX[dir];
      const ny = here.y + DY[dir];
      if (insideMaze(maze, nx, ny) && !seen[cellIndex(maze, nx, ny)]) options.push(dir);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[randomInt(rng, options.length)];
    carvePassage(maze, here.x, here.y, dir);
    const nx = here.x + DX[dir];
    const ny = here.y + DY[dir];
    seen[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
  braidDeadEnds(maze, rng, braid);
  return maze;
}

/** Opens a wall out of a share of the dead ends, so a wrong turn can be a loop, not only a stub. */
function braidDeadEnds(maze, rng, share) {
  if (share <= 0) return;
  const deadEnds = findDeadEnds(maze);
  shuffleInPlace(rng, deadEnds);
  for (const cell of deadEnds) {
    if (rng() > share) continue;
    if (openDirections(maze, cell.x, cell.y).length !== 1) continue;
    const walled = shuffleInPlace(rng, DIRS.filter((dir) => {
      const nx = cell.x + DX[dir];
      const ny = cell.y + DY[dir];
      return hasWall(maze, cell.x, cell.y, dir) && insideMaze(maze, nx, ny);
    }));
    if (walled.length > 0) carvePassage(maze, cell.x, cell.y, walled[0]);
  }
}

/** Every cell with exactly one way in: a stub of a corridor. */
function findDeadEnds(maze) {
  const found = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openDirections(maze, x, y).length === 1) found.push({ x, y });
    }
  }
  return found;
}

/** Steps from `from` to every cell through open passages; -1 for unreachable. */
function distancesFrom(maze, from) {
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
      if (dist[at] === -1) {
        dist[at] = base + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

/** The cell farthest from `from` by steps, with ties broken in reading order. */
function farthestCell(maze, from) {
  const dist = distancesFrom(maze, from);
  let best = from;
  let bestDist = 0;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return best;
}

/** The shortest walkable route as a list of cells from `from` to `to`, both included. */
function shortestRoute(maze, from, to) {
  const dist = distancesFrom(maze, to);
  const route = [{ x: from.x, y: from.y }];
  let here = from;
  while (here.x !== to.x || here.y !== to.y) {
    const base = dist[cellIndex(maze, here.x, here.y)];
    let next = null;
    for (const dir of openDirections(maze, here.x, here.y)) {
      const nx = here.x + DX[dir];
      const ny = here.y + DY[dir];
      if (dist[cellIndex(maze, nx, ny)] === base - 1) {
        next = { x: nx, y: ny };
        break;
      }
    }
    if (!next) return [];
    route.push(next);
    here = next;
  }
  return route;
}
