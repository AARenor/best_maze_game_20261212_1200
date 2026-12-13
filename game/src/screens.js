// Full-screen cards drawn over the garden: title, the garden banner, garden cleared, the finish
// of the run, and pause. They only draw; main.js decides which one is showing.

const BEST_KEY = 'hedgewick-best-run';

function dimBackdrop(ctx, alpha) {
  ctx.fillStyle = 'rgba(10, 22, 34, ' + alpha + ')';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
}

function drawCard(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 10, w, h, 22);
  ctx.fill();
  roundedBox(ctx, x, y, w, h, '#17304a', COLORS.gold, 22);
}

function drawTitleScreen(ctx, best, nowMs) {
  dimBackdrop(ctx, 0.35);
  drawCard(ctx, 190, 70, 900, 580);
  drawLabel(ctx, 'HEDGEWICK', 640, 170, 86, COLORS.gold, 'center', 'bold');
  drawLabel(ctx, 'a lantern labyrinth in three gardens, against one clock', 640, 214, 24, COLORS.panelText, 'center');
  const lines = [
    ['Walk', 'WASD or arrows. Click any charted cell to walk there.'],
    ['Chart', 'Your lantern fills the survey map. Find the golden gate.'],
    ['Clock', 'Dead ends +2s, brambles +3s. A gem in a dead end gives 3s back.'],
    ['Tools', 'E shears cut a hedge, F pulse charts an area, Space drops a pebble.'],
    ['Stars', 'Beat par for three stars a garden. Nine stars crowns you.'],
  ];
  for (let i = 0; i < lines.length; i++) {
    const y = 282 + i * 52;
    roundedBox(ctx, 240, y - 28, 130, 40, COLORS.gold, null, 12);
    drawLabel(ctx, lines[i][0].toUpperCase(), 305, y, 20, '#3b2a00', 'center', 'bold');
    drawLabel(ctx, lines[i][1], 388, y, 20, COLORS.panelText, 'left');
  }
  const pulse = 0.75 + 0.25 * Math.sin(nowMs / 300);
  drawPill(ctx, 640, 590, 'PRESS ENTER OR CLICK TO BEGIN', 'rgba(255, 201, 51, ' + pulse.toFixed(2) + ')', '#3b2a00', 24);
  if (best) drawLabel(ctx, 'Best run on this browser: ' + formatClock(best.timeMs) + '   ' + best.stars + ' of ' + (LEVELS.length * 3) + ' stars', 640, 636, 16, COLORS.panelDim, 'center');
}

/** The big banner that eases in over a new garden: its number, name and a hint at its twist. */
function drawGardenBanner(ctx, level, ageMs) {
  const fadeIn = Math.min(1, ageMs / 300);
  const fadeOut = Math.min(1, Math.max(0, (2400 - ageMs) / 500));
  const alpha = Math.min(fadeIn, fadeOut);
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  roundedBox(ctx, 130, 250, 600, 170, 'rgba(23, 48, 74, 0.94)', COLORS.gold, 20);
  drawLabel(ctx, 'GARDEN ' + (level.index + 1) + ' OF ' + LEVELS.length, 430, 296, 20, COLORS.panelDim, 'center', 'bold');
  drawLabel(ctx, level.def.name.toUpperCase(), 430, 356, 50, COLORS.gold, 'center', 'bold');
  drawLabel(ctx, level.def.blurb, 430, 396, 21, COLORS.panelText, 'center');
  ctx.globalAlpha = 1;
}

/** One stat row of a card: a label on the left, a value on the right, a note under it when given. */
function drawCardRow(ctx, x, y, w, label, value, note, valueColor) {
  drawLabel(ctx, label, x, y, 20, COLORS.panelDim, 'left', 'bold');
  drawLabel(ctx, value, x + w, y, 26, valueColor || COLORS.panelText, 'right', 'bold');
  if (note) drawLabel(ctx, note, x + w, y + 20, 14, COLORS.panelDim, 'right');
}

function drawStarRow(ctx, cx, cy, earned, popMs) {
  for (let i = 0; i < 3; i++) {
    const grow = Math.min(1, Math.max(0, (popMs - i * 260) / 260));
    const r = 40 * (0.4 + 0.6 * grow) * (1 + 0.15 * Math.sin(grow * Math.PI));
    drawStar(ctx, cx + (i - 1) * 100, cy, r, r * 0.42, i < earned ? COLORS.gold : '#42586d');
    if (i < earned) drawStar(ctx, cx + (i - 1) * 100, cy, r * 0.62, r * 0.26, COLORS.goldLight);
  }
}

function drawLevelComplete(ctx, level, result, hasNext, ageMs) {
  dimBackdrop(ctx, 0.62);
  drawCard(ctx, 330, 90, 620, 540);
  drawLabel(ctx, 'GARDEN CLEARED', 640, 150, 44, COLORS.gold, 'center', 'bold');
  drawLabel(ctx, level.def.name, 640, 184, 22, COLORS.panelText, 'center');
  drawStarRow(ctx, 640, 250, result.stars, ageMs);
  const x = 380;
  const w = 520;
  drawCardRow(ctx, x, 335, w, 'TIME', formatClock(result.timeMs), 'par ' + formatClock(level.parSeconds * 1000), result.stars === 3 ? COLORS.good : COLORS.panelText);
  drawCardRow(ctx, x, 392, w, 'STEPS', String(result.steps), 'shortest way is ' + (level.route.length - 1));
  drawCardRow(ctx, x, 449, w, 'PENALTIES', '+' + result.penaltyS + 's', result.deadEnds + ' dead ends, ' + result.thorns + ' brambles', result.penaltyS > 0 ? COLORS.bad : COLORS.good);
  drawCardRow(ctx, x, 506, w, 'GEMS', result.gems + ' of ' + result.gemsTotal, result.gems * GEM_BONUS_S + 's given back', COLORS.gem);
  const pulse = 0.75 + 0.25 * Math.sin(ageMs / 250);
  drawPill(ctx, 640, 580, hasNext ? 'ENTER: NEXT GARDEN    R: REPLAY' : 'ENTER: SEE YOUR RUN    R: REPLAY', 'rgba(255, 201, 51, ' + pulse.toFixed(2) + ')', '#3b2a00', 19);
}

/** Rank title for a star total, from RANK_TITLES. */
function rankTitleFor(stars) {
  for (const entry of RANK_TITLES) {
    if (stars >= entry.stars) return entry.title;
  }
  return RANK_TITLES[RANK_TITLES.length - 1].title;
}

function drawFinishScreen(ctx, run, best, isNewBest, nowMs) {
  dimBackdrop(ctx, 0.66);
  drawCard(ctx, 230, 50, 820, 620);
  const stars = runStars(run);
  drawLabel(ctx, 'YOU FOUND THE WAY OUT', 640, 118, 46, COLORS.gold, 'center', 'bold');
  drawLabel(ctx, rankTitleFor(stars).toUpperCase(), 640, 168, 32, COLORS.panelText, 'center', 'bold');
  drawLabel(ctx, formatClock(runTimeMs(run)), 640, 258, 84, COLORS.good, 'center', 'bold');
  drawLabel(ctx, 'TOTAL RUN TIME   ' + stars + ' OF ' + (LEVELS.length * 3) + ' STARS   ' + run.restarts + ' RESTARTS', 640, 292, 18, COLORS.panelDim, 'center', 'bold');
  for (let i = 0; i < run.results.length; i++) {
    const r = run.results[i];
    const y = 360 + i * 62;
    roundedBox(ctx, 290, y - 34, 700, 52, '#1d3348', COLORS.panelEdge, 12);
    drawLabel(ctx, (i + 1) + '  ' + LEVELS[i].name.toUpperCase(), 312, y, 22, COLORS.panelText, 'left', 'bold');
    for (let s = 0; s < 3; s++) drawStar(ctx, 640 + s * 30, y - 8, 12, 5, s < r.stars ? COLORS.gold : '#42586d');
    drawLabel(ctx, formatClock(r.timeMs), 800, y, 22, COLORS.panelText, 'right', 'bold');
    drawLabel(ctx, r.steps + ' steps  ' + r.gems + '/' + r.gemsTotal + ' gems', 970, y, 15, COLORS.panelDim, 'right');
  }
  if (best) {
    const note = isNewBest ? 'NEW BEST RUN FOR THIS BROWSER' : 'Best on this browser: ' + formatClock(best.timeMs) + ', ' + best.stars + ' stars';
    drawLabel(ctx, note, 640, 590, 18, isNewBest ? COLORS.good : COLORS.panelDim, 'center', 'bold');
  }
  const pulse = 0.75 + 0.25 * Math.sin(nowMs / 300);
  drawPill(ctx, 640, 632, 'ENTER: PLAY AGAIN', 'rgba(255, 201, 51, ' + pulse.toFixed(2) + ')', '#3b2a00', 19);
}

function drawPauseScreen(ctx) {
  dimBackdrop(ctx, 0.6);
  drawLabel(ctx, 'PAUSED', 640, 340, 72, COLORS.gold, 'center', 'bold');
  drawLabel(ctx, 'the clock is stopped    P or Esc to resume', 640, 388, 24, COLORS.panelText, 'center');
}

/** The finished run's totals, summed over the gardens cleared. */
function runTimeMs(run) {
  return run.results.reduce((sum, r) => sum + r.timeMs, 0);
}

function runStars(run) {
  return run.results.reduce((sum, r) => sum + r.stars, 0);
}

/** Best run kept in localStorage when the browser allows it: fewest-seconds among runs with the most stars. */
function loadBestRun() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

/** Saves the run when it beats the stored best (more stars, or the same stars and a faster clock). */
function saveBestRun(run, previous) {
  const candidate = { timeMs: runTimeMs(run), stars: runStars(run) };
  const better = !previous || candidate.stars > previous.stars ||
    (candidate.stars === previous.stars && candidate.timeMs < previous.timeMs);
  if (!better) return { best: previous, isNewBest: false };
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(candidate));
  } catch (error) {
    // Storage may be blocked; the best run then lasts only this page.
  }
  return { best: candidate, isNewBest: true };
}
