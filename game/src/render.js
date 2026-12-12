// Drawing only: a lit cave maze, a survey map that fills as it is discovered, a counted HUD and
// end panels. All art is canvas geometry and gradients, so the game ships no image or font files.
import { BOX, FLOORS, FONT, PALETTE, VIEW } from './config.js';
import { formatTime } from './world.js';
import { isCarved, tileIndex } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';

function panel(context, x, y, w, h, fill = PALETTE.panel, edge = PALETTE.panelEdge, radius = 12) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + w - radius, y);
  context.quadraticCurveTo(x + w, y, x + w, y + radius);
  context.lineTo(x + w, y + h - radius);
  context.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  context.lineTo(x + radius, y + h);
  context.quadraticCurveTo(x, y + h, x, y + h - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = edge;
  context.stroke();
}

function text(context, value, x, y, size, color, align = 'left', weight = '') {
  context.font = `${weight} ${size}px ${FONT}`.trim();
  context.textAlign = align;
  context.textBaseline = 'alphabetic';
  context.fillStyle = color;
  context.fillText(value, x, y);
}

function stat(context, label, value, x, y, color = PALETTE.text, size = 30) {
  text(context, label, x, y - 28, 13, PALETTE.muted, 'left', 'bold');
  text(context, value, x, y + 6, size, color, 'left', 'bold');
}

function hashTint(x, y) {
  return ((x * 37 + y * 91) % 13) / 13;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(VIEW.width * ratio);
    canvas.height = Math.round(VIEW.height * ratio);
    const cssScale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    view.scale = cssScale * ratio;
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
  }

  function drawBackdrop(state) {
    const sky = context.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, '#0a1723');
    sky.addColorStop(0.55, PALETTE.backdrop);
    sky.addColorStop(1, '#050910');
    context.fillStyle = sky;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    for (let i = 0; i < 54; i += 1) {
      const x = ((i * 197 + 83) % 1240);
      const y = ((i * 331 + 41) % 700);
      context.fillStyle = `rgba(120, 210, 200, ${0.035 + (i % 4) * 0.012})`;
      context.fillRect(x, y, 2, 2);
    }
    if (state.flash > 0) {
      context.fillStyle = `rgba(255, 80, 72, ${state.flash * 0.24})`;
      context.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  function geometry(state) {
    const floor = state.floor;
    const size = Math.min((BOX.field.w - 28) / floor.width, (BOX.field.h - 42) / floor.height);
    return {
      size,
      x: BOX.field.x + (BOX.field.w - floor.width * size) / 2,
      y: BOX.field.y + 34 + (BOX.field.h - 34 - floor.height * size) / 2,
    };
  }

  function drawTiles(state, geo) {
    const floor = state.floor;
    for (let y = 0; y < floor.height; y += 1) {
      for (let x = 0; x < floor.width; x += 1) {
        const index = tileIndex(floor, x, y);
        const seen = state.discovered[index] === 1;
        const wx = geo.x + x * geo.size;
        const wy = geo.y + y * geo.size;
        const wall = !isCarved(floor, x, y);
        if (wall) {
          context.fillStyle = seen ? PALETTE.wallLit : PALETTE.wallDark;
          context.fillRect(wx, wy, geo.size + 0.5, geo.size + 0.5);
          if (seen) {
            context.fillStyle = PALETTE.wallTop;
            context.fillRect(wx, wy, geo.size, Math.max(2, geo.size * 0.1));
            context.fillStyle = 'rgba(3, 10, 14, 0.45)';
            context.fillRect(wx, wy + geo.size - Math.max(2, geo.size * 0.13), geo.size, Math.max(2, geo.size * 0.13));
          } else {
            context.fillStyle = 'rgba(90, 140, 150, 0.05)';
            context.fillRect(wx + 1, wy + 1, geo.size - 2, geo.size - 2);
          }
        } else {
          context.fillStyle = seen ? PALETTE.floorLit : PALETTE.floorDark;
          context.fillRect(wx, wy, geo.size + 0.5, geo.size + 0.5);
          if (seen) {
            const t = hashTint(x, y);
            context.fillStyle = `rgba(140, 225, 210, ${0.035 + t * 0.045})`;
            context.fillRect(wx + geo.size * 0.2, wy + geo.size * 0.22, Math.max(1, geo.size * 0.09), Math.max(1, geo.size * 0.09));
          }
        }
      }
    }
  }

  function drawLight(state, geo) {
    const cx = geo.x + (state.player.px + 0.5) * geo.size;
    const cy = geo.y + (state.player.py + 0.5) * geo.size;
    const radius = geo.size * (state.oil < 25 ? 4 : 7);
    const glow = context.createRadialGradient(cx, cy, geo.size * 0.4, cx, cy, radius);
    glow.addColorStop(0, 'rgba(255, 202, 112, 0.30)');
    glow.addColorStop(0.45, 'rgba(255, 168, 80, 0.09)');
    glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
    context.fillStyle = glow;
    context.fillRect(geo.x, geo.y, state.floor.width * geo.size, state.floor.height * geo.size);
  }

  function center(geo, x, y) {
    return { x: geo.x + (x + 0.5) * geo.size, y: geo.y + (y + 0.5) * geo.size };
  }

  function drawExit(state, geo, clock) {
    const p = center(geo, state.floor.exit.x, state.floor.exit.y);
    const index = tileIndex(state.floor, state.floor.exit.x, state.floor.exit.y);
    const known = state.discovered[index] || state.compassTimer > 0;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 3);
    context.save();
    context.globalAlpha = known ? 1 : 0.42;
    context.fillStyle = PALETTE.gold;
    context.shadowColor = PALETTE.gold;
    context.shadowBlur = 16 + pulse * 12;
    context.beginPath();
    context.moveTo(p.x, p.y - geo.size * (0.28 + pulse * 0.05));
    context.lineTo(p.x + geo.size * 0.28, p.y);
    context.lineTo(p.x, p.y + geo.size * (0.28 + pulse * 0.05));
    context.lineTo(p.x - geo.size * 0.28, p.y);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = 'rgba(255, 200, 97, 0.65)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(p.x, p.y, geo.size * (0.42 + pulse * 0.1), 0, Math.PI * 2);
    context.stroke();
    context.restore();
    text(context, 'EXIT', p.x, p.y - geo.size * 0.52, Math.max(11, Math.min(15, geo.size * 0.42)), PALETTE.gold, 'center', 'bold');
  }

  function drawPickups(state, geo, clock) {
    for (const item of state.pickups) {
      if (item.taken) continue;
      const index = tileIndex(state.floor, item.x, item.y);
      if (!state.discovered[index] && item.type !== 'shard') continue;
      const p = center(geo, item.x, item.y);
      const bob = Math.sin(clock * 2.5 + item.x) * geo.size * 0.05;
      if (item.type === 'shard') {
        context.save();
        context.shadowColor = PALETTE.cyan;
        context.shadowBlur = 12;
        context.fillStyle = state.discovered[index] ? PALETTE.cyan : PALETTE.cyanDim;
        context.beginPath();
        context.moveTo(p.x, p.y - geo.size * 0.3 + bob);
        context.lineTo(p.x + geo.size * 0.22, p.y + bob);
        context.lineTo(p.x, p.y + geo.size * 0.3 + bob);
        context.lineTo(p.x - geo.size * 0.22, p.y + bob);
        context.closePath();
        context.fill();
        context.restore();
      } else if (item.type === 'key') {
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.arc(p.x - geo.size * 0.07, p.y + bob, geo.size * 0.12, 0, Math.PI * 2);
        context.fill();
        context.fillRect(p.x - geo.size * 0.02, p.y + bob - 1, geo.size * 0.26, geo.size * 0.07);
      } else {
        context.fillStyle = item.type === 'oil' ? PALETTE.green : PALETTE.violet;
        context.beginPath();
        context.arc(p.x, p.y + bob, geo.size * 0.14, 0, Math.PI * 2);
        context.fill();
      }
    }
    for (let y = 0; y < state.floor.height; y += 1) {
      for (let x = 0; x < state.floor.width; x += 1) {
        const index = tileIndex(state.floor, x, y);
        if (!state.floor.gates.has(index) || state.discovered[index] !== 1) continue;
        const p = center(geo, x, y);
        if (state.openGates.has(index)) {
          context.strokeStyle = 'rgba(160, 190, 180, 0.3)';
          context.lineWidth = 2;
          context.strokeRect(p.x - geo.size * 0.28, p.y - geo.size * 0.28, geo.size * 0.56, geo.size * 0.56);
        } else {
          context.fillStyle = '#8d6b42';
          context.fillRect(p.x - geo.size * 0.33, p.y - geo.size * 0.33, geo.size * 0.66, geo.size * 0.66);
          context.fillStyle = '#1c1410';
          for (let bar = -1; bar <= 1; bar += 1) context.fillRect(p.x + bar * geo.size * 0.17 - 1, p.y - geo.size * 0.28, 2, geo.size * 0.56);
          text(context, '◆', p.x, p.y + geo.size * 0.12, geo.size * 0.36, PALETTE.gold, 'center');
        }
      }
    }
  }

  function drawFlareSites(state, geo) {
    for (const site of state.flareSites) {
      const p = center(geo, site.x, site.y);
      const progress = 1 - site.t / 6;
      context.strokeStyle = `rgba(255, 210, 120, ${Math.max(0, 0.7 - progress * 0.7)})`;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(p.x, p.y, geo.size * (1 + progress * 4), 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = `rgba(255, 225, 160, ${Math.max(0, 0.9 - progress)})`;
      context.beginPath();
      context.arc(p.x, p.y, geo.size * 0.2, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawWisps(state, geo, clock) {
    for (const wisp of state.wisps) {
      const p = center(geo, wisp.px, wisp.py);
      const pulse = 0.5 + 0.5 * Math.sin(clock * 5 + wisp.x);
      context.save();
      context.shadowColor = PALETTE.red;
      context.shadowBlur = 15;
      context.fillStyle = `rgba(255, 124, 116, ${0.7 + pulse * 0.25})`;
      context.beginPath();
      context.arc(p.x, p.y, geo.size * 0.24, 0, Math.PI * 2);
      context.fill();
      context.restore();
      context.fillStyle = '#241016';
      context.fillRect(p.x - geo.size * 0.11, p.y - geo.size * 0.05, geo.size * 0.07, geo.size * 0.07);
      context.fillRect(p.x + geo.size * 0.04, p.y - geo.size * 0.05, geo.size * 0.07, geo.size * 0.07);
    }
  }

  function drawPlayer(state, geo, clock) {
    const p = center(geo, state.player.px, state.player.py);
    context.save();
    context.shadowColor = state.grace > 0 ? PALETTE.red : PALETTE.cyan;
    context.shadowBlur = 18;
    context.fillStyle = state.grace > 0 ? PALETTE.red : PALETTE.cyan;
    context.beginPath();
    context.arc(p.x, p.y, geo.size * 0.27, 0, Math.PI * 2);
    context.fill();
    context.restore();
    context.fillStyle = '#08222b';
    context.beginPath();
    context.arc(p.x, p.y, geo.size * 0.14, 0, Math.PI * 2);
    context.fill();
    const dx = state.player.dir.x * geo.size * 0.42;
    const dy = state.player.dir.y * geo.size * 0.42;
    context.strokeStyle = PALETTE.cyan;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(p.x + dx * 0.5, p.y + dy * 0.5);
    context.lineTo(p.x + dx, p.y + dy);
    context.stroke();
    if (state.compassTimer > 0) {
      context.strokeStyle = `rgba(255, 200, 97, ${0.4 + 0.3 * Math.sin(clock * 6)})`;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, geo.size * 0.55, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawField(state, clock) {
    panel(context, BOX.field.x, BOX.field.y, BOX.field.w, BOX.field.h);
    text(context, `CHAMBER ${state.floorIndex + 1} / ${FLOORS.length}  ·  ${state.floor.def.name}`, BOX.field.x + 16, BOX.field.y + 24, 15, PALETTE.muted, 'left', 'bold');
    const charted = Math.round(state.discovered.reduce((sum, value) => sum + value, 0) / state.discovered.length * 100);
    text(context, `${charted}% CHARTED`, BOX.field.x + BOX.field.w - 16, BOX.field.y + 24, 15, PALETTE.cyan, 'right', 'bold');
    const geo = geometry(state);
    context.save();
    context.beginPath();
    context.rect(geo.x, geo.y, state.floor.width * geo.size, state.floor.height * geo.size);
    context.clip();
    drawTiles(state, geo);
    drawLight(state, geo);
    drawFlareSites(state, geo);
    drawPickups(state, geo, clock);
    drawExit(state, geo, clock);
    drawWisps(state, geo, clock);
    drawPlayer(state, geo, clock);
    context.restore();
    return geo;
  }

  function drawSurveyMap(state) {
    const box = BOX.map;
    panel(context, box.x, box.y, box.w, box.h);
    text(context, 'SURVEY MAP', box.x + 16, box.y + 28, 16, PALETTE.text, 'left', 'bold');
    const seen = Math.round(state.discovered.reduce((sum, value) => sum + value, 0) / state.discovered.length * 100);
    text(context, `${seen}%`, box.x + box.w - 16, box.y + 28, 18, PALETTE.cyan, 'right', 'bold');
    const gridX = box.x + 16;
    const gridY = box.y + 42;
    const gridW = box.w - 32;
    const gridH = box.h - 58;
    const cell = Math.min(gridW / state.floor.width, gridH / state.floor.height);
    const ox = gridX + (gridW - state.floor.width * cell) / 2;
    const oy = gridY + (gridH - state.floor.height * cell) / 2;
    context.fillStyle = '#07121b';
    context.fillRect(ox, oy, state.floor.width * cell, state.floor.height * cell);
    for (let y = 0; y < state.floor.height; y += 1) {
      for (let x = 0; x < state.floor.width; x += 1) {
        const index = tileIndex(state.floor, x, y);
        if (!state.discovered[index]) continue;
        const wall = !isCarved(state.floor, x, y);
        context.fillStyle = wall ? '#3d7180' : '#9ed8c8';
        context.fillRect(ox + x * cell, oy + y * cell, Math.max(1, cell - (wall ? 0.2 : 0.8)), Math.max(1, cell - (wall ? 0.2 : 0.8)));
      }
    }
    const dot = (x, y, color, radius) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, radius, 0, Math.PI * 2);
      context.fill();
    };
    dot(state.floor.exit.x, state.floor.exit.y, PALETTE.gold, Math.max(2.5, cell * 0.8));
    for (const item of state.pickups) {
      if (item.taken || !state.discovered[tileIndex(state.floor, item.x, item.y)]) continue;
      dot(item.x, item.y, item.type === 'shard' ? PALETTE.cyan : item.type === 'key' ? PALETTE.gold : PALETTE.green, Math.max(1.6, cell * 0.5));
    }
    for (const wisp of state.wisps) dot(wisp.x, wisp.y, PALETTE.red, Math.max(1.8, cell * 0.55));
    dot(state.player.x, state.player.y, '#ffffff', Math.max(2.5, cell * 0.9));
  }

  function drawLog(state) {
    const box = BOX.log;
    panel(context, box.x, box.y, box.w, box.h);
    text(context, 'EXPEDITION LOG', box.x + 16, box.y + 26, 16, PALETTE.text, 'left', 'bold');
    text(context, `F${state.floorIndex + 1}`, box.x + box.w - 16, box.y + 26, 15, PALETTE.gold, 'right', 'bold');
    const need = state.floor.def.shards;
    text(context, `${state.shards >= need ? '✓' : '□'} SHARDS HELD`, box.x + 18, box.y + 55, 17, state.shards >= need ? PALETTE.cyan : PALETTE.muted);
    text(context, `${state.shards} / ${need}`, box.x + box.w - 18, box.y + 55, 17, PALETTE.cyan, 'right', 'bold');
    text(context, `${state.shards >= need ? '✓' : '□'} EXIT ${state.shards >= need ? 'OPEN' : 'SEALED'}`, box.x + 18, box.y + 79, 17, state.shards >= need ? PALETTE.gold : PALETTE.muted);
    text(context, `GATES ${state.gatesOpened} / ${state.floor.gates.size}`, box.x + 18, box.y + 103, 16, PALETTE.muted);
    text(context, `WISPS ${state.wisps.length} ADRIFT`, box.x + box.w - 18, box.y + 103, 16, PALETTE.red, 'right');
    context.fillStyle = 'rgba(140, 200, 200, 0.16)';
    context.fillRect(box.x + 18, box.y + 115, box.w - 36, 1);
    text(context, 'FIELD KIT', box.x + 18, box.y + 140, 14, PALETTE.muted, 'left', 'bold');
    text(context, `FLARE ${state.flares}   COMPASS ${state.compass}   KEY ${state.keys}`, box.x + box.w - 18, box.y + 140, 15, PALETTE.gold, 'right', 'bold');
    context.fillStyle = '#1c3540';
    context.fillRect(box.x + 18, box.y + 152, box.w - 36, 16);
    context.fillStyle = state.oil < 25 ? PALETTE.red : PALETTE.green;
    context.fillRect(box.x + 18, box.y + 152, (box.w - 36) * Math.max(0, Math.min(1, state.oil / 100)), 16);
    text(context, `LAMP OIL ${Math.max(0, Math.round(state.oil))}%`, box.x + 24, box.y + 165, 12, '#07131a', 'left', 'bold');
  }

  function drawHud(state) {
    context.fillStyle = 'rgba(9, 20, 29, 0.94)';
    context.fillRect(0, 0, VIEW.width, 88);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 86, VIEW.width, 2);
    text(context, 'UNDERLIGHT', 28, 43, 34, PALETTE.gold, 'left', 'bold');
    text(context, 'THE CAVE SURVEY', 30, 66, 13, PALETTE.muted, 'left', 'bold');
    stat(context, 'CHAMBER', `${state.floorIndex + 1} / ${FLOORS.length}  ${state.floor.def.name}`, 380, 48, PALETTE.text, 22);
    stat(context, 'TIME', formatTime(state.time), 650, 48, PALETTE.cyan, 34);
    stat(context, 'STEPS', String(state.steps), 830, 48, PALETTE.text, 30);
    stat(context, 'SHARDS', `${state.totalShards + state.shards}`, 985, 48, PALETTE.violet, 30);
    text(context, 'SCORE', 1138, 20, 13, PALETTE.muted, 'left', 'bold');
    text(context, state.score.toLocaleString('en-US'), 1252, 54, 28, PALETTE.gold, 'right', 'bold');
  }

  function drawLegend(state) {
    const box = BOX.legend;
    context.fillStyle = 'rgba(9, 20, 29, 0.94)';
    context.fillRect(0, box.y, VIEW.width, box.h);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, box.y, VIEW.width, 2);
    text(context, 'WASD / ARROWS  MOVE', 26, 698, 15, PALETTE.text, 'left', 'bold');
    text(context, 'CLICK A TILE  DROP FLARE', 285, 698, 15, PALETTE.gold, 'left', 'bold');
    text(context, 'C  COMPASS', 600, 698, 15, PALETTE.cyan, 'left', 'bold');
    text(context, 'M  SOUND', 770, 698, 15, PALETTE.muted, 'left', 'bold');
    text(context, 'P  PAUSE', 900, 698, 15, PALETTE.muted, 'left', 'bold');
    text(context, 'R  RESTART', 1020, 698, 15, PALETTE.muted, 'left', 'bold');
    text(context, `SEED ${state.seed}`, 1254, 698, 14, PALETTE.muted, 'right');
  }

  function drawToast(state) {
    if (state.toast.t <= 0 || !state.toast.text) return;
    const width = Math.min(700, state.toast.text.length * 10 + 48);
    const x = (VIEW.width - width) / 2;
    const y = 630;
    context.save();
    context.globalAlpha = Math.min(1, state.toast.t * 2);
    panel(context, x, y, width, 38, 'rgba(12, 30, 40, 0.96)', PALETTE.gold, 10);
    text(context, state.toast.text, VIEW.width / 2, y + 26, 16, PALETTE.gold, 'center', 'bold');
    context.restore();
  }

  function drawTitle(state) {
    context.fillStyle = 'rgba(4, 9, 14, 0.82)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(context, 210, 150, 860, 420, '#0c1e29', PALETTE.gold, 18);
    text(context, 'UNDERLIGHT', VIEW.width / 2, 272, 86, PALETTE.gold, 'center', 'bold');
    text(context, 'A CAVE SURVEY IN THREE CHAMBERS', VIEW.width / 2, 318, 22, PALETTE.cyan, 'center', 'bold');
    text(context, 'Chart the dark. Hold every shard. Light the way out.', VIEW.width / 2, 370, 20, PALETTE.text, 'center');
    text(context, 'Your lamp shows only what you have walked. Flares and the compass buy a better route.', VIEW.width / 2, 406, 17, PALETTE.muted, 'center');
    text(context, 'WASD / ARROWS to walk   ·   CLICK to flare   ·   C for compass', VIEW.width / 2, 456, 17, PALETTE.gold, 'center', 'bold');
    text(context, 'PRESS SPACE OR CLICK TO DESCEND', VIEW.width / 2, 520, 24, PALETTE.cyan, 'center', 'bold');
    void state;
  }

  function drawPaused() {
    context.fillStyle = 'rgba(4, 9, 14, 0.72)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(context, 430, 275, 420, 170, '#0c1e29', PALETTE.gold, 16);
    text(context, 'PAUSED', VIEW.width / 2, 345, 46, PALETTE.gold, 'center', 'bold');
    text(context, 'P or SPACE to resume', VIEW.width / 2, 395, 18, PALETTE.text, 'center');
  }

  function drawVictory(state) {
    const final = state.final;
    context.fillStyle = 'rgba(4, 9, 14, 0.79)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(context, 250, 128, 780, 464, '#0c1e29', PALETTE.gold, 18);
    text(context, 'THE DEEP LAMP IS LIT', VIEW.width / 2, 214, 48, PALETTE.gold, 'center', 'bold');
    text(context, 'All three chambers charted. The way out is yours.', VIEW.width / 2, 252, 18, PALETTE.cyan, 'center');
    const rows = [
      ['TIME', `${formatTime(final.time)}  /  PAR ${formatTime(final.par)}`],
      ['STEPS TAKEN', String(final.steps)],
      ['SURVEY SCORE', final.score.toLocaleString('en-US')],
      ['SHARDS RECOVERED', String(final.shards)],
      ['WISP STRIKES', String(final.hazards)],
    ];
    rows.forEach(([label, value], i) => {
      const y = 306 + i * 42;
      text(context, label, 320, y, 18, PALETTE.muted, 'left', 'bold');
      text(context, value, 960, y, 22, PALETTE.text, 'right', 'bold');
    });
    panel(context, 510, 516, 260, 42, '#183845', PALETTE.gold, 8);
    text(context, final.rank, 640, 544, 21, PALETTE.gold, 'center', 'bold');
    text(context, 'SPACE OR CLICK TO SURVEY AGAIN', VIEW.width / 2, 576, 17, PALETTE.cyan, 'center', 'bold');
  }

  /** Paint one full frame: backdrop, maze, side panels and whatever overlay the screen needs. */
  function draw(state, screen, clock) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#050910';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop(state);
    drawField(state, clock);
    drawSurveyMap(state);
    drawLog(state);
    drawHud(state);
    drawLegend(state);
    if (screen === SCREEN_TITLE) drawTitle(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (state.won) drawVictory(state);
    if (screen === SCREEN_PLAY) drawToast(state);
  }

  /** Map a real pointer position into the fixed 1280x720 drawing space, letterbox included. */
  function toGame(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const backingX = (clientX - rect.left) / rect.width * canvas.width;
    const backingY = (clientY - rect.top) / rect.height * canvas.height;
    return { x: (backingX - view.x) / view.scale, y: (backingY - view.y) / view.scale };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, geometry, resize, toGame };
}
