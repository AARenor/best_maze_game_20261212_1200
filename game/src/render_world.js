// The lantern view: the part of the garden around the gardener, drawn big. Lit cells are bright,
// charted cells you walked past are dimmer, unseen cells are blue fog. Everything here is drawn
// with canvas paths; there are no image files.

let fogPatternCache = null;

/** A tiny diagonal-hatch tile used for the fog, made once. */
function fogPattern(ctx) {
  if (fogPatternCache) return fogPatternCache;
  const tile = document.createElement('canvas');
  tile.width = 24;
  tile.height = 24;
  const g = tile.getContext('2d');
  g.fillStyle = COLORS.fog;
  g.fillRect(0, 0, 24, 24);
  g.strokeStyle = COLORS.fogHatch;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, 24); g.lineTo(24, 0);
  g.moveTo(-12, 24); g.lineTo(12, 0);
  g.moveTo(12, 24); g.lineTo(36, 0);
  g.stroke();
  fogPatternCache = ctx.createPattern(tile, 'repeat');
  return fogPatternCache;
}

/** Draws the whole lantern view into the left of the canvas. `cam` is the view centre in cell units. */
function drawGarden(ctx, level, cam, nowMs, hoverRoute) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, VIEW_H);
  ctx.clip();
  ctx.fillStyle = fogPattern(ctx);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const ox = VIEW_W / 2 - cam.x * TILE;
  const oy = VIEW_H / 2 - cam.y * TILE;
  const view = {
    ox, oy,
    x0: Math.max(0, Math.floor(-ox / TILE) - 1),
    x1: Math.min(level.maze.cols - 1, Math.ceil((VIEW_W - ox) / TILE)),
    y0: Math.max(0, Math.floor(-oy / TILE) - 1),
    y1: Math.min(level.maze.rows - 1, Math.ceil((VIEW_H - oy) / TILE)),
  };
  drawFloors(ctx, level, view);
  drawLanternGlow(ctx, level, view, nowMs);
  drawFloorMarks(ctx, level, view, nowMs);
  drawHedges(ctx, level, view);
  if (hoverRoute && hoverRoute.length > 0) drawRoutePreview(ctx, level, view, hoverRoute, nowMs);
  drawPulseRing(ctx, level, view);
  drawGardener(ctx, level, view, nowMs);
  ctx.restore();
}

function cellScreen(view, x, y) {
  return { sx: view.ox + x * TILE, sy: view.oy + y * TILE };
}

function eachVisibleCell(level, view, visit) {
  for (let y = view.y0; y <= view.y1; y++) {
    for (let x = view.x0; x <= view.x1; x++) {
      if (isExplored(level, x, y)) visit(x, y, isLit(level, x, y));
    }
  }
}

/** Lawn under every charted cell: bright when lit, dull when remembered. */
function drawFloors(ctx, level, view) {
  eachVisibleCell(level, view, (x, y, lit) => {
    const { sx, sy } = cellScreen(view, x, y);
    const checker = (x + y) % 2 === 0;
    ctx.fillStyle = lit ? (checker ? COLORS.lawn : COLORS.lawnChecker) : (checker ? COLORS.lawnDim : '#c3b183');
    ctx.fillRect(sx, sy, TILE, TILE);
  });
}

/** Gate, start ring, brambles, gems, pebbles and dead-end crosses sitting on the lawn. */
function drawFloorMarks(ctx, level, view, nowMs) {
  const { maze } = level;
  eachVisibleCell(level, view, (x, y, lit) => {
    const { sx, sy } = cellScreen(view, x, y);
    const cx = sx + TILE / 2;
    const cy = sy + TILE / 2;
    const at = cellIndex(maze, x, y);
    if (x === level.start.x && y === level.start.y) drawStartRing(ctx, cx, cy);
    if (x === level.exit.x && y === level.exit.y) drawExitGate(ctx, cx, cy, nowMs);
    if (level.gate && level.gate.x === x && level.gate.y === y) drawLockedGate(ctx, cx, cy, level.hasKey, lit);
    if (at === level.keyAt && !level.hasKey) drawBrassKey(ctx, cx, cy, nowMs, lit);
    if (level.deadEndMarks.has(at)) drawDeadEndCross(ctx, cx, cy);
    if (level.thorns.has(at)) drawBramble(ctx, cx, cy, lit);
    if (level.gems.has(at)) drawGem(ctx, cx, cy, nowMs, lit);
    if (level.pebbles.has(at)) drawPebbles(ctx, cx, cy);
  });
}

function drawStartRing(ctx, cx, cy) {
  ctx.strokeStyle = 'rgba(120, 90, 40, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  drawLabel(ctx, 'START', cx, cy + 38, 11, 'rgba(110, 80, 30, 0.9)', 'center');
}

/** The way out: a gold arch with a pulsing glow, visible as soon as it has been charted. */
function drawExitGate(ctx, cx, cy, nowMs) {
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 280);
  const glow = ctx.createRadialGradient(cx, cy, 6, cx, cy, TILE * (1.2 + 0.25 * pulse));
  glow.addColorStop(0, 'rgba(255, 233, 130, 0.95)');
  glow.addColorStop(1, 'rgba(255, 201, 51, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - TILE * 1.6, cy - TILE * 1.6, TILE * 3.2, TILE * 3.2);
  ctx.fillStyle = COLORS.goldDark;
  ctx.beginPath();
  ctx.roundRect(cx - 24, cy - 26, 48, 54, [24, 24, 4, 4]);
  ctx.fill();
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.roundRect(cx - 20, cy - 22, 40, 48, [20, 20, 3, 3]);
  ctx.fill();
  ctx.fillStyle = COLORS.goldLight;
  ctx.beginPath();
  ctx.roundRect(cx - 12, cy - 14, 24, 38, [12, 12, 2, 2]);
  ctx.fill();
  drawStar(ctx, cx, cy + 4, 11, 4.5, '#b57a05');
  drawLabel(ctx, 'EXIT', cx, cy + 46, 15, '#7a4f00', 'center');
}

function drawStar(ctx, cx, cy, outer, inner, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

/** An iron gate across a corridor: shut with a gold padlock until the brass key is found, then raised. */
function drawLockedGate(ctx, cx, cy, open, lit) {
  const iron = lit ? '#3d4756' : '#5a6572';
  if (open) {
    ctx.fillStyle = iron;
    ctx.fillRect(cx - 24, cy - 22, 6, 44);
    ctx.fillRect(cx + 18, cy - 22, 6, 44);
    ctx.fillStyle = COLORS.good;
    ctx.fillRect(cx - 24, cy - 26, 48, 4);
    return;
  }
  ctx.fillStyle = 'rgba(30, 36, 46, 0.35)';
  ctx.fillRect(cx - 24, cy - 20, 52, 46);
  ctx.fillStyle = iron;
  ctx.fillRect(cx - 26, cy - 26, 52, 6);
  ctx.fillRect(cx - 26, cy + 20, 52, 6);
  for (let i = 0; i < 5; i++) ctx.fillRect(cx - 24 + i * 11, cy - 24, 5, 48);
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.roundRect(cx - 10, cy - 8, 20, 16, 4);
  ctx.fill();
  ctx.strokeStyle = COLORS.goldDark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy - 9, 7, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = COLORS.goldDark;
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

/** The brass key that opens the gate: a ring, a shaft and two teeth, with a soft glow. */
function drawBrassKey(ctx, cx, cy, nowMs, lit) {
  const bob = Math.sin(nowMs / 300) * 2;
  const y = cy + bob;
  const glow = ctx.createRadialGradient(cx, y, 2, cx, y, 30);
  glow.addColorStop(0, lit ? 'rgba(255, 220, 90, 0.7)' : 'rgba(255, 220, 90, 0.35)');
  glow.addColorStop(1, 'rgba(255, 220, 90, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 32, y - 32, 64, 64);
  ctx.strokeStyle = COLORS.goldDark;
  ctx.fillStyle = COLORS.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx - 10, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.goldDark;
  ctx.beginPath();
  ctx.arc(cx - 10, y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(cx - 2, y - 3, 22, 6);
  ctx.strokeRect(cx - 2, y - 3, 22, 6);
  ctx.fillRect(cx + 11, y + 3, 5, 8);
  ctx.strokeRect(cx + 11, y + 3, 5, 8);
  ctx.fillRect(cx + 18, y + 3, 4, 6);
  ctx.strokeRect(cx + 18, y + 3, 4, 6);
}

function drawDeadEndCross(ctx, cx, cy) {
  ctx.strokeStyle = COLORS.mark;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy - 14); ctx.lineTo(cx + 14, cy + 14);
  ctx.moveTo(cx + 14, cy - 14); ctx.lineTo(cx - 14, cy + 14);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

/** A bramble patch: a ring of dark spikes with berries. Costs seconds when stepped on. */
function drawBramble(ctx, cx, cy, lit) {
  ctx.fillStyle = lit ? COLORS.thornDark : '#5a2a44';
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a - 0.22) * 9, cy + Math.sin(a - 0.22) * 9);
    ctx.lineTo(cx + Math.cos(a) * 27, cy + Math.sin(a) * 27);
    ctx.lineTo(cx + Math.cos(a + 0.22) * 9, cy + Math.sin(a + 0.22) * 9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = lit ? COLORS.thorn : '#a14a73';
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.arc(cx - 4, cy - 4, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

/** A gem sitting in a dead end: a cyan diamond that glints. */
function drawGem(ctx, cx, cy, nowMs, lit) {
  const bob = Math.sin(nowMs / 320 + cx) * 2;
  const y = cy + bob;
  ctx.fillStyle = lit ? COLORS.gemDark : '#2c8a98';
  ctx.beginPath();
  ctx.moveTo(cx, y - 19); ctx.lineTo(cx + 15, y - 3); ctx.lineTo(cx, y + 19); ctx.lineTo(cx - 15, y - 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lit ? COLORS.gem : '#52b4c2';
  ctx.beginPath();
  ctx.moveTo(cx, y - 15); ctx.lineTo(cx + 11, y - 3); ctx.lineTo(cx, y + 14); ctx.lineTo(cx - 11, y - 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.beginPath();
  ctx.moveTo(cx - 3, y - 11); ctx.lineTo(cx + 2, y - 4); ctx.lineTo(cx - 6, y - 3);
  ctx.closePath();
  ctx.fill();
}

function drawPebbles(ctx, cx, cy) {
  const spots = [[-9, 6, 5], [4, 9, 5.5], [10, -3, 4.5]];
  for (const [dx, dy, r] of spots) {
    ctx.fillStyle = 'rgba(70, 60, 40, 0.35)';
    ctx.beginPath(); ctx.arc(cx + dx + 1.5, cy + dy + 2, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.pebble;
    ctx.beginPath(); ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8b8575';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

/** Every hedge wall of every charted cell: a soft shadow pass first, then the hedges over it. */
function drawHedges(ctx, level, view) {
  const { maze } = level;
  const strips = [];
  eachVisibleCell(level, view, (x, y, lit) => {
    const { sx, sy } = cellScreen(view, x, y);
    const mask = maze.walls[cellIndex(maze, x, y)];
    const half = HEDGE / 2;
    if (mask & NORTH) strips.push({ x: sx - half, y: sy - half, w: TILE + HEDGE, h: HEDGE, lit });
    if (mask & WEST) strips.push({ x: sx - half, y: sy - half, w: HEDGE, h: TILE + HEDGE, lit });
    if (y === maze.rows - 1 && (mask & SOUTH)) strips.push({ x: sx - half, y: sy + TILE - half, w: TILE + HEDGE, h: HEDGE, lit });
    if (x === maze.cols - 1 && (mask & EAST)) strips.push({ x: sx + TILE - half, y: sy - half, w: HEDGE, h: TILE + HEDGE, lit });
    if (y < maze.rows - 1 && (mask & SOUTH)) strips.push({ x: sx - half, y: sy + TILE - half, w: TILE + HEDGE, h: HEDGE, lit });
    if (x < maze.cols - 1 && (mask & EAST)) strips.push({ x: sx + TILE - half, y: sy - half, w: HEDGE, h: TILE + HEDGE, lit });
  });
  ctx.fillStyle = 'rgba(40, 60, 30, 0.30)';
  for (const s of strips) ctx.fillRect(s.x + 3, s.y + 5, s.w, s.h);
  for (const s of strips) drawHedgeStrip(ctx, s);
}

function drawHedgeStrip(ctx, s) {
  const base = s.lit ? COLORS.hedge : COLORS.hedgeDim;
  const light = s.lit ? COLORS.hedgeLight : COLORS.hedgeDimLight;
  ctx.fillStyle = COLORS.hedgeDark;
  ctx.beginPath();
  ctx.roundRect(s.x - 2, s.y - 2, s.w + 4, s.h + 4, 7);
  ctx.fill();
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.roundRect(s.x, s.y, s.w, s.h, 5);
  ctx.fill();
  ctx.fillStyle = light;
  ctx.beginPath();
  if (s.w > s.h) ctx.roundRect(s.x + 4, s.y + 2, s.w - 8, s.h * 0.36, 3);
  else ctx.roundRect(s.x + 2, s.y + 4, s.w * 0.36, s.h - 8, 3);
  ctx.fill();
}

/** A warm radial glow around the gardener; the lantern is what makes the lit cells bright. */
function drawLanternGlow(ctx, level, view, nowMs) {
  const p = level.player;
  const t = Math.min(1, p.animMs / STEP_MS);
  const gx = view.ox + (p.fromX + (p.x - p.fromX) * t + 0.5) * TILE;
  const gy = view.oy + (p.fromY + (p.y - p.fromY) * t + 0.5) * TILE;
  const radius = TILE * (level.def.lightSteps + 0.6) + Math.sin(nowMs / 400) * 4;
  const glow = ctx.createRadialGradient(gx, gy, 10, gx, gy, radius);
  glow.addColorStop(0, 'rgba(255, 240, 180, 0.4)');
  glow.addColorStop(1, 'rgba(255, 240, 180, 0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow;
  ctx.fillRect(gx - radius, gy - radius, radius * 2, radius * 2);
  ctx.restore();
}

/** The route a click would walk, drawn as gold dots across the lawn. */
function drawRoutePreview(ctx, level, view, dirs, nowMs) {
  let x = level.player.x;
  let y = level.player.y;
  ctx.fillStyle = 'rgba(255, 140, 40, 0.9)';
  for (let i = 0; i < dirs.length; i++) {
    x += DX[dirs[i]];
    y += DY[dirs[i]];
    const { sx, sy } = cellScreen(view, x, y);
    const pulse = 4 + 1.5 * Math.sin(nowMs / 150 + i);
    ctx.beginPath();
    ctx.arc(sx + TILE / 2, sy + TILE / 2, i === dirs.length - 1 ? 9 : pulse, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A burst of gold and green sparks that fly out from the gardener when the golden gate is reached. */
function drawSparks(ctx, sparks) {
  for (const s of sparks) {
    const life = s.age / s.life;
    ctx.globalAlpha = Math.max(0, 1 - life);
    ctx.fillStyle = s.color;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.spin * s.age);
    ctx.fillRect(-s.size / 2, -s.size / 2, s.size, s.size * 0.6);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** The ring that sweeps outward when the lantern pulse charts the garden. */
function drawPulseRing(ctx, level, view) {
  if (level.pulseGlowMs <= 0) return;
  const p = level.player;
  const progress = 1 - level.pulseGlowMs / PULSE_GLOW_MS;
  const cx = view.ox + (p.x + 0.5) * TILE;
  const cy = view.oy + (p.y + 0.5) * TILE;
  ctx.strokeStyle = 'rgba(255, 226, 110, ' + (0.9 * (1 - progress)).toFixed(2) + ')';
  ctx.lineWidth = 8 * (1 - progress) + 2;
  ctx.beginPath();
  ctx.arc(cx, cy, (PULSE_RADIUS + 0.5) * TILE * progress + 20, 0, Math.PI * 2);
  ctx.stroke();
}

/** The gardener: a round orange body with a hat, eyes toward where it faces, and a glowing lantern. */
function drawGardener(ctx, level, view, nowMs) {
  const p = level.player;
  const t = Math.min(1, p.animMs / STEP_MS);
  const px = view.ox + (p.fromX + (p.x - p.fromX) * t + 0.5) * TILE;
  const py = view.oy + (p.fromY + (p.y - p.fromY) * t + 0.5) * TILE;
  const walking = t < 1;
  const bob = walking ? Math.sin(t * Math.PI) * -5 : Math.sin(nowMs / 500) * 1.2;
  const fx = DX[p.facing];
  const fy = DY[p.facing];
  ctx.fillStyle = 'rgba(40, 30, 10, 0.3)';
  ctx.beginPath();
  ctx.ellipse(px, py + 20, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const lx = px + (fx !== 0 ? fx * 24 : -fy * 0 + 20);
  const ly = py + bob + (fy !== 0 ? fy * 20 : 6);
  const lampGlow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 22);
  lampGlow.addColorStop(0, 'rgba(255, 246, 190, 0.95)');
  lampGlow.addColorStop(1, 'rgba(255, 220, 100, 0)');
  ctx.fillStyle = lampGlow;
  ctx.fillRect(lx - 24, ly - 24, 48, 48);
  ctx.fillStyle = COLORS.lantern;
  ctx.beginPath();
  ctx.arc(lx, ly, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a4f00';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = COLORS.playerDark;
  ctx.beginPath();
  ctx.arc(px, py + bob, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.arc(px, py + bob, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe2c9';
  ctx.beginPath();
  ctx.arc(px - 5 + fx * 3, py + bob - 2 + fy * 3, 5.5, 0, Math.PI * 2);
  ctx.arc(px + 5 + fx * 3, py + bob - 2 + fy * 3, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d1d1d';
  ctx.beginPath();
  ctx.arc(px - 5 + fx * 5, py + bob - 2 + fy * 5, 2.6, 0, Math.PI * 2);
  ctx.arc(px + 5 + fx * 5, py + bob - 2 + fy * 5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d7a3a';
  ctx.beginPath();
  ctx.ellipse(px, py + bob - 15, 15, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a5c28';
  ctx.beginPath();
  ctx.roundRect(px - 8, py + bob - 25, 16, 11, 4);
  ctx.fill();
}
