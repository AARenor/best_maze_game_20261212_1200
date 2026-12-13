// What the lantern shows: cells within a few steps along open paths, plus long straight sight
// down open corridors. Lit cells are also charted onto the survey map for good.

/** Recomputes level.lit from the gardener's position and marks every lit cell as explored. */
function computeLight(level) {
  const { maze, player, def, lit, explored } = level;
  lit.fill(0);
  const queue = [{ x: player.x, y: player.y, steps: 0 }];
  lit[cellIndex(maze, player.x, player.y)] = 1;
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    if (here.steps >= def.lightSteps) continue;
    for (const dir of openDirections(maze, here.x, here.y)) {
      const nx = here.x + DX[dir];
      const ny = here.y + DY[dir];
      const at = cellIndex(maze, nx, ny);
      if (!lit[at]) {
        lit[at] = 1;
        queue.push({ x: nx, y: ny, steps: here.steps + 1 });
      }
    }
  }
  for (const dir of DIRS) {
    let x = player.x;
    let y = player.y;
    for (let reach = 0; reach < def.lineLight; reach++) {
      if (hasWall(maze, x, y, dir)) break;
      x += DX[dir];
      y += DY[dir];
      lit[cellIndex(maze, x, y)] = 1;
    }
  }
  for (let i = 0; i < lit.length; i++) {
    if (lit[i]) explored[i] = 1;
  }
}

/** Charts every cell within `radius` of a point, walls included, whether or not the lantern reaches. */
function revealSquare(level, cx, cy, radius) {
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (insideMaze(level.maze, x, y)) level.explored[cellIndex(level.maze, x, y)] = 1;
    }
  }
}

/** True when the cell is under the lantern right now. */
function isLit(level, x, y) {
  return level.lit[cellIndex(level.maze, x, y)] === 1;
}

/** True when the survey has charted the cell, now or earlier. */
function isExplored(level, x, y) {
  return level.explored[cellIndex(level.maze, x, y)] === 1;
}
