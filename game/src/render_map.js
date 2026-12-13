// The survey map and the exit compass in the side panel. The map starts empty and fills in as
// the lantern charts cells: charted lawn, hedges as green lines, brambles, gems, your trail, the
// exit star once found. A click on a charted cell walks there.

/** Where the survey map sits inside its rectangle: cell size and top-left corner. */
function mapLayout(level, x, y, w, h) {
  const size = Math.min(Math.floor(w / level.maze.cols), Math.floor(h / level.maze.rows), 38);
  const mapW = size * level.maze.cols;
  const mapH = size * level.maze.rows;
  return { size, left: Math.round(x + (w - mapW) / 2), top: Math.round(y + (h - mapH) / 2), mapW, mapH };
}

/** The maze cell under a screen point on the survey map, or null when the point is off the map. */
function mapCellAt(level, layout, px, py) {
  const cx = Math.floor((px - layout.left) / layout.size);
  const cy = Math.floor((py - layout.top) / layout.size);
  return insideMaze(level.maze, cx, cy) ? { x: cx, y: cy } : null;
}

function drawSurveyMap(ctx, level, layout, nowMs) {
  const { size, left, top, mapW, mapH } = layout;
  const { maze } = level;
  ctx.fillStyle = '#0c1824';
  ctx.beginPath();
  ctx.roundRect(left - 8, top - 8, mapW + 16, mapH + 16, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const at = cellIndex(maze, x, y);
      const cx = left + x * size;
      const cy = top + y * size;
      if (!level.explored[at]) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#1b3347' : '#172d40';
        ctx.fillRect(cx, cy, size, size);
        continue;
      }
      ctx.fillStyle = level.lit[at] ? '#fff3c4' : '#d9c895';
      ctx.fillRect(cx, cy, size, size);
      if (level.visited[at]) {
        ctx.fillStyle = 'rgba(255, 120, 50, 0.38)';
        ctx.fillRect(cx, cy, size, size);
      }
    }
  }
  drawMapWalls(ctx, level, layout);
  drawMapMarks(ctx, level, layout, nowMs);
}

function drawMapWalls(ctx, level, layout) {
  const { size, left, top } = layout;
  const { maze } = level;
  ctx.strokeStyle = '#2dbd55';
  ctx.lineWidth = Math.max(2.5, size / 8);
  ctx.lineCap = 'square';
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!level.explored[cellIndex(maze, x, y)]) continue;
      const mask = maze.walls[cellIndex(maze, x, y)];
      const x0 = left + x * size;
      const y0 = top + y * size;
      if (mask & NORTH) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + size, y0); }
      if (mask & SOUTH) { ctx.moveTo(x0, y0 + size); ctx.lineTo(x0 + size, y0 + size); }
      if (mask & WEST) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + size); }
      if (mask & EAST) { ctx.moveTo(x0 + size, y0); ctx.lineTo(x0 + size, y0 + size); }
    }
  }
  ctx.stroke();
  ctx.lineCap = 'butt';
}

function drawMapMarks(ctx, level, layout, nowMs) {
  const { size, left, top } = layout;
  const { maze } = level;
  const at = (x, y) => ({ mx: left + x * size + size / 2, my: top + y * size + size / 2 });
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const idx = cellIndex(maze, x, y);
      if (!level.explored[idx]) continue;
      const { mx, my } = at(x, y);
      if (level.gate && level.gate.x === x && level.gate.y === y) drawMapGate(ctx, mx, my, size, level.hasKey);
      if (idx === level.keyAt && !level.hasKey) drawMapKey(ctx, mx, my, size);
      if (level.thorns.has(idx)) {
        ctx.fillStyle = COLORS.thorn;
        ctx.beginPath();
        ctx.arc(mx, my, size * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
      if (level.gems.has(idx)) {
        const r = size * 0.28;
        ctx.fillStyle = COLORS.gem;
        ctx.beginPath();
        ctx.moveTo(mx, my - r); ctx.lineTo(mx + r, my); ctx.lineTo(mx, my + r); ctx.lineTo(mx - r, my);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = COLORS.gemDark;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      if (level.deadEndMarks.has(idx)) {
        ctx.strokeStyle = COLORS.mark;
        ctx.lineWidth = 3;
        const r = size * 0.22;
        ctx.beginPath();
        ctx.moveTo(mx - r, my - r); ctx.lineTo(mx + r, my + r);
        ctx.moveTo(mx + r, my - r); ctx.lineTo(mx - r, my + r);
        ctx.stroke();
      }
      if (level.pebbles.has(idx)) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#6f6a5a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, size * 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  const s = at(level.start.x, level.start.y);
  ctx.strokeStyle = '#6a5427';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.mx, s.my, size * 0.32, 0, Math.PI * 2);
  ctx.stroke();
  if (isExplored(level, level.exit.x, level.exit.y)) {
    const e = at(level.exit.x, level.exit.y);
    const pulse = 0.5 + 0.5 * Math.sin(nowMs / 260);
    ctx.fillStyle = 'rgba(255, 201, 51, ' + (0.35 + 0.3 * pulse).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(e.mx, e.my, size * (0.55 + 0.15 * pulse), 0, Math.PI * 2);
    ctx.fill();
    drawStar(ctx, e.mx, e.my, size * 0.46, size * 0.2, '#b57a05');
  }
  const p = at(level.player.x, level.player.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(p.mx, p.my, size * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.arc(p.mx, p.my, size * 0.26, 0, Math.PI * 2);
  ctx.fill();
}

/** The locked gate on the survey map: a dark grille with a gold dot, a thin posts-only mark once open. */
function drawMapGate(ctx, mx, my, size, open) {
  const half = size * 0.38;
  ctx.fillStyle = open ? 'rgba(60, 70, 85, 0.5)' : '#3d4756';
  ctx.fillRect(mx - half, my - half, half * 2, half * 2);
  if (open) return;
  ctx.strokeStyle = '#aab6c6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(mx - half * 0.45, my - half); ctx.lineTo(mx - half * 0.45, my + half);
  ctx.moveTo(mx + half * 0.45, my - half); ctx.lineTo(mx + half * 0.45, my + half);
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.arc(mx, my, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
}

/** The brass key on the survey map: a gold ring and a short stem. */
function drawMapKey(ctx, mx, my, size) {
  ctx.strokeStyle = COLORS.goldDark;
  ctx.fillStyle = COLORS.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mx - size * 0.12, my, size * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(mx, my - size * 0.05, size * 0.3, size * 0.1);
}

/** A round compass whose arrow points at the exit, with a warm/cold word for how close it is. */
function drawCompass(ctx, level, cx, cy, nowMs) {
  const p = level.player;
  const dx = level.exit.x - p.x;
  const dy = level.exit.y - p.y;
  const angle = Math.atan2(dy, dx);
  const near = Math.abs(dx) + Math.abs(dy);
  ctx.fillStyle = '#0c1824';
  ctx.beginPath();
  ctx.arc(cx, cy, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.moveTo(26, 0); ctx.lineTo(-4, -14); ctx.lineTo(-9, 0); ctx.lineTo(-4, 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const word = near <= 3 ? 'HOT' : near <= 7 ? 'WARM' : 'COLD';
  const color = near <= 3 ? COLORS.bad : near <= 7 ? COLORS.gold : '#8fd0ff';
  drawLabel(ctx, 'EXIT ' + word, cx, cy + 56, 14, color, 'center', 'bold');
}
