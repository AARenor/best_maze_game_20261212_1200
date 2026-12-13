// The side panel and the on-view notes: clock, par and stars, stats, the survey map, the tool
// buttons, floating "+2s" texts, and the warning that a dead end or bramble is coming up.

const FONT = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** Screen rectangles the panel drew this frame that react to a click: tool buttons and the map. */
const panelHits = { buttons: [], map: null };

function drawLabel(ctx, text, x, y, size, color, align, weight) {
  ctx.font = (weight || 'normal') + ' ' + size + 'px ' + FONT;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

/** Minutes, seconds and tenths: 1:07.4. */
function formatClock(ms) {
  const total = Math.max(0, Math.round(ms / 100));
  const tenths = total % 10;
  const seconds = Math.floor(total / 10) % 60;
  const minutes = Math.floor(total / 600);
  return minutes + ':' + String(seconds).padStart(2, '0') + '.' + tenths;
}

function roundedBox(ctx, x, y, w, h, fill, edge, radius) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius || 10);
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/** The whole right-hand panel for the current garden. */
function drawPanel(ctx, run, level, nowMs) {
  panelHits.buttons.length = 0;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(PANEL_X, 0, PANEL_W, SCREEN_H);
  ctx.fillStyle = COLORS.panelEdge;
  ctx.fillRect(PANEL_X, 0, 3, SCREEN_H);
  const x0 = PANEL_X + 24;
  drawLabel(ctx, 'GARDEN ' + (level.index + 1) + ' OF ' + LEVELS.length + '   ' + level.def.cols + ' x ' + level.def.rows, x0, 30, 14, COLORS.panelDim, 'left', 'bold');
  drawLabel(ctx, level.def.name.toUpperCase(), x0, 62, 28, COLORS.gold, 'left', 'bold');
  const stars = liveStars(level);
  const timeColor = stars === 3 ? COLORS.good : stars === 2 ? COLORS.gold : COLORS.bad;
  drawLabel(ctx, formatClock(level.timeMs), x0, 128, 60, timeColor, 'left', 'bold');
  drawCompass(ctx, level, PANEL_X + PANEL_W - 62, 98, nowMs);
  const par = 'PAR ' + formatClock(level.parSeconds * 1000);
  drawLabel(ctx, par, x0, 158, 17, COLORS.panelText, 'left', 'bold');
  for (let i = 0; i < 3; i++) drawStar(ctx, x0 + 122 + i * 26, 152, 11, 4.5, i < stars ? COLORS.gold : '#3b5368');
  drawLabel(ctx, level.stats.penaltyS > 0 ? '+' + level.stats.penaltyS + 's in penalties (dead ends, brambles, pulses)' : 'no penalties yet', x0, 182, 14, level.stats.penaltyS > 0 ? COLORS.bad : COLORS.panelDim, 'left', 'bold');
  const pct = Math.round(exploredShare(level) * 100);
  drawLabel(ctx, 'SURVEY MAP  ' + pct + '% charted', x0, 212, 14, COLORS.panelDim, 'left', 'bold');
  const layout = mapLayout(level, PANEL_X + 20, 220, PANEL_W - 40, 308);
  drawSurveyMap(ctx, level, layout, nowMs);
  panelHits.map = layout;
  drawChips(ctx, level, x0, 548);
  drawToolButtons(ctx, level, x0, 628);
}

/** The stars the clock would earn right now: they only ever drop as the garden takes longer. */
function liveStars(level) {
  return starsFor(level);
}

function drawChips(ctx, level, x0, y0) {
  const s = level.stats;
  const chips = [
    ['STEPS', String(s.steps)],
    ['GEMS', s.gemsTaken + '/' + (s.gemsTaken + level.gems.size)],
    ['DEAD ENDS', String(s.deadEndsHit)],
    ['BRASS KEY', level.gate ? (level.hasKey ? 'FOUND' : 'LOCKED') : 'none'],
  ];
  const w = 87;
  for (let i = 0; i < chips.length; i++) {
    const x = x0 + i * (w + 8);
    roundedBox(ctx, x, y0, w, 62, '#1d3348', COLORS.panelEdge, 9);
    const keyChip = chips[i][0] === 'BRASS KEY';
    const valueColor = keyChip && level.gate ? (level.hasKey ? COLORS.good : COLORS.gold) : COLORS.panelText;
    drawLabel(ctx, chips[i][1], x + w / 2, y0 + 33, keyChip ? 17 : 27, valueColor, 'center', 'bold');
    drawLabel(ctx, chips[i][0], x + w / 2, y0 + 53, 11, COLORS.panelDim, 'center', 'bold');
  }
}

function drawToolButtons(ctx, level, x0, y0) {
  const s = level.stats;
  const tools = [
    { id: 'shears', key: 'E', name: 'SHEARS', count: s.shearsLeft, note: 'cut a hedge' },
    { id: 'pulse', key: 'F', name: 'PULSE', count: s.pulsesLeft, note: '+' + PULSE_PENALTY_S + 's, charts area' },
    { id: 'pebble', key: 'SPACE', name: 'PEBBLE', count: s.pebblesLeft, note: 'mark the trail' },
  ];
  const w = 124;
  for (let i = 0; i < tools.length; i++) {
    const t = tools[i];
    const x = x0 + i * (w + 8);
    const enabled = t.count > 0;
    roundedBox(ctx, x, y0, w, 74, enabled ? '#27445f' : '#1a2b3b', enabled ? COLORS.gold : COLORS.panelEdge, 10);
    drawLabel(ctx, t.name, x + 10, y0 + 26, 17, enabled ? COLORS.panelText : '#5f7790', 'left', 'bold');
    drawLabel(ctx, 'x' + t.count, x + w - 10, y0 + 26, 20, enabled ? COLORS.gold : '#5f7790', 'right', 'bold');
    drawLabel(ctx, t.note, x + 10, y0 + 46, 11.5, COLORS.panelDim, 'left');
    roundedBox(ctx, x + 10, y0 + 53, t.key.length > 1 ? 52 : 24, 16, '#0c1824', null, 4);
    drawLabel(ctx, t.key, x + 10 + (t.key.length > 1 ? 26 : 12), y0 + 65, 11, COLORS.panelText, 'center', 'bold');
    panelHits.buttons.push({ id: t.id, x, y: y0, w, h: 74 });
  }
}

/** The bottom bar of the lantern view: controls, and a note when the clock has not started. */
function drawViewHint(ctx, level, nowMs) {
  ctx.fillStyle = 'rgba(12, 24, 36, 0.78)';
  ctx.fillRect(0, VIEW_H - 34, VIEW_W, 34);
  drawLabel(ctx, 'WASD / arrows walk   click a charted cell to walk there   right-click a hedge to cut   R restart   M sound', VIEW_W / 2, VIEW_H - 12, 14, '#e6eef5', 'center', 'bold');
  if (!level.started && !level.done) {
    const pulse = 0.65 + 0.35 * Math.sin(nowMs / 300);
    drawPill(ctx, VIEW_W / 2, 40, 'Find the golden gate. The clock starts when you move.', 'rgba(255, 201, 51, ' + pulse.toFixed(2) + ')', '#3b2a00', 20);
  }
}

function drawPill(ctx, cx, cy, text, fill, textColor, size) {
  ctx.font = 'bold ' + size + 'px ' + FONT;
  const w = ctx.measureText(text).width + 36;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - size, w, size * 2, size);
  ctx.fill();
  drawLabel(ctx, text, cx, cy + size * 0.33, size, textColor, 'center', 'bold');
}

/** Looks ahead along the corridor the gardener faces and returns a short warning, or null. */
function aheadWarning(level) {
  const peek = peekAhead(level, level.player.facing);
  if (peek.kind === 'deadend') {
    const where = 'Dead end ' + peek.steps + (peek.steps === 1 ? ' step' : ' steps') + ' ahead';
    return { text: peek.seen ? where + '  (you were here)' : where + '  (+' + DEAD_END_PENALTY_S + 's)', fill: '#ff6b6b', color: '#3a0505' };
  }
  if (peek.kind === 'bramble') return { text: 'Bramble ahead (+' + THORN_PENALTY_S + 's): cut round it?', fill: '#ff77b0', color: '#3a0520' };
  if (peek.kind === 'gem') return { text: 'Gem ahead  (-' + GEM_BONUS_S + 's)', fill: '#6fe6f2', color: '#03333a' };
  if (peek.kind === 'gate') return { text: 'Locked gate ' + peek.steps + (peek.steps === 1 ? ' step' : ' steps') + ' ahead: find the brass key', fill: '#c9d3e0', color: '#1b2430' };
  if (peek.kind === 'key') return { text: 'The brass key is ' + peek.steps + (peek.steps === 1 ? ' step' : ' steps') + ' ahead!', fill: COLORS.gold, color: '#3b2a00' };
  if (peek.kind === 'exit') return { text: 'The golden gate is ' + peek.steps + (peek.steps === 1 ? ' step' : ' steps') + ' ahead!', fill: COLORS.gold, color: '#3b2a00' };
  return null;
}

function drawAheadWarning(ctx, level) {
  const warning = aheadWarning(level);
  if (!warning || level.done) return;
  drawPill(ctx, VIEW_W / 2, VIEW_H - 76, warning.text, warning.fill, warning.color, 19);
}

/** Floating "+2s dead end" style texts rise from where they happened and fade. */
function drawFloaters(ctx, floaters, cam) {
  for (const f of floaters) {
    const life = f.age / f.duration;
    const sx = VIEW_W / 2 + (f.x + 0.5 - cam.x) * TILE;
    const sy = VIEW_H / 2 + (f.y - cam.y) * TILE - 18 - life * 46;
    ctx.globalAlpha = Math.max(0, 1 - life * life);
    ctx.font = 'bold 22px ' + FONT;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(15, 25, 35, 0.9)';
    ctx.textAlign = 'center';
    ctx.strokeText(f.text, sx, sy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, sx, sy);
    ctx.globalAlpha = 1;
  }
}
