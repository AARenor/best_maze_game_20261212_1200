// Routes over the charted part of the garden, for the mouse: click a cell you have seen and the
// gardener walks there. The route avoids brambles when it can and never enters uncharted cells.

/** The directions to walk from the gardener to (tx, ty) over explored cells; [] when there is no route. */
function routeToCell(level, tx, ty) {
  const { maze, player } = level;
  if (!insideMaze(maze, tx, ty) || !isExplored(level, tx, ty)) return [];
  if (player.x === tx && player.y === ty) return [];
  const careful = searchDirections(level, tx, ty, true);
  return careful.length > 0 ? careful : searchDirections(level, tx, ty, false);
}

/** Breadth-first search; with `avoidThorns` a bramble cell is only entered as the final target. */
function searchDirections(level, tx, ty, avoidThorns) {
  const { maze, player } = level;
  const cameFrom = new Int32Array(maze.cols * maze.rows).fill(-2);
  const how = new Uint8Array(maze.cols * maze.rows);
  const startAt = cellIndex(maze, player.x, player.y);
  const targetAt = cellIndex(maze, tx, ty);
  const queue = [{ x: player.x, y: player.y }];
  cameFrom[startAt] = -1;
  for (let head = 0; head < queue.length && cameFrom[targetAt] === -2; head++) {
    const here = queue[head];
    for (const dir of openDirections(maze, here.x, here.y)) {
      const nx = here.x + DX[dir];
      const ny = here.y + DY[dir];
      const at = cellIndex(maze, nx, ny);
      if (cameFrom[at] !== -2 || !isExplored(level, nx, ny)) continue;
      if (isGateClosed(level, nx, ny)) continue;
      if (avoidThorns && level.thorns.has(at) && at !== targetAt) continue;
      cameFrom[at] = cellIndex(maze, here.x, here.y);
      how[at] = dir;
      queue.push({ x: nx, y: ny });
    }
  }
  if (cameFrom[targetAt] === -2) return [];
  const dirs = [];
  for (let at = targetAt; at !== startAt; at = cameFrom[at]) dirs.push(how[at]);
  return dirs.reverse();
}

/**
 * The true shortest route between two cells that can be walked right now: it never goes through
 * a gate that is still shut. Used by the screenshot scenes and the tests; a player sees only the
 * charted part, so the mouse uses routeToCell instead.
 */
function walkableRoute(level, from, to) {
  const { maze } = level;
  const blocked = level.gate !== null && !level.hasKey ? cellIndex(maze, level.gate.x, level.gate.y) : -1;
  const dist = distancesBlocking(maze, to, blocked);
  if (dist[cellIndex(maze, from.x, from.y)] < 0) return [];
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

/** The cell a route of directions ends on, starting from the gardener. */
function routeEnd(level, dirs) {
  let x = level.player.x;
  let y = level.player.y;
  for (const dir of dirs) {
    x += DX[dir];
    y += DY[dir];
  }
  return { x, y };
}

/**
 * Follows the corridor the gardener faces for up to eight lit cells and says what ends it:
 * a dead end, a bramble, a gem, the exit, a junction, or nothing yet seen.
 */
function peekAhead(level, dir) {
  const { maze, player } = level;
  let x = player.x;
  let y = player.y;
  let heading = dir;
  if (hasWall(maze, x, y, heading)) return { kind: 'wall', steps: 0 };
  for (let steps = 1; steps <= 8; steps++) {
    x += DX[heading];
    y += DY[heading];
    if (!isLit(level, x, y)) return { kind: 'open', steps };
    const at = cellIndex(maze, x, y);
    if (isGateClosed(level, x, y)) return { kind: 'gate', steps };
    if (level.thorns.has(at)) return { kind: 'bramble', steps };
    if (at === level.keyAt && !level.hasKey) return { kind: 'key', steps };
    if (level.gems.has(at)) return { kind: 'gem', steps };
    if (x === level.exit.x && y === level.exit.y) return { kind: 'exit', steps };
    const onward = openDirections(maze, x, y).filter((d) => d !== OPPOSITE[heading]);
    if (onward.length === 0) return { kind: 'deadend', steps, seen: level.visited[at] === 1 };
    if (onward.length > 1) return { kind: 'junction', steps };
    heading = onward[0];
  }
  return { kind: 'open', steps: 8 };
}

/** The direction of the dominant axis from the gardener to a point on the cell grid. */
function directionToward(level, tx, ty) {
  const dx = tx - level.player.x;
  const dy = ty - level.player.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? EAST : WEST;
  return dy >= 0 ? SOUTH : NORTH;
}
