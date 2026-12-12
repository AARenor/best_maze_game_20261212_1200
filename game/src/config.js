// Shared numbers and words for UNDERLIGHT: canvas geometry, panel boxes, colours and the three
// survey floors. Keeping every constant here makes the renderer and the world agree on layout.
export const VIEW = { width: 1280, height: 720 };

export const BOX = {
  field: { x: 20, y: 102, w: 848, h: 556 },
  map: { x: 884, y: 102, w: 376, h: 350 },
  log: { x: 884, y: 466, w: 376, h: 192 },
  legend: { x: 20, y: 672, w: 1240, h: 40 },
};

export const PALETTE = {
  backdrop: '#080e16',
  panel: '#0d1c28',
  panelEdge: '#2d5663',
  wallDark: '#16303d',
  wallLit: '#2a5b69',
  wallTop: '#4a8895',
  floorDark: '#0e202b',
  floorLit: '#1c4050',
  gold: '#ffc861',
  goldDim: '#8a6528',
  cyan: '#7ff2e0',
  cyanDim: '#2d8c8b',
  red: '#ff7c74',
  green: '#a9e887',
  violet: '#c49bff',
  text: '#e8f3ef',
  muted: '#8fb2b4',
};

export const FONT = '"Trebuchet MS", "DejaVu Sans", sans-serif';

// Each floor adds cells, another shard to find, another wisp and one more sealed gate: difficulty
// rises because the survey gets bigger and the routes get more contested, not because speed changes.
export const FLOORS = [
  { name: 'MOSS GATE', cols: 15, rows: 10, shards: 2, gates: 2, keys: 2, oil: 5, wisps: 1, par: 70 },
  { name: 'ECHO SHAFT', cols: 17, rows: 11, shards: 3, gates: 3, keys: 3, oil: 6, wisps: 2, par: 95 },
  { name: 'DEEP LAMP', cols: 19, rows: 13, shards: 3, gates: 4, keys: 3, oil: 7, wisps: 3, par: 120 },
];

export const MOVE_INTERVAL = 0.135;
export const STEP_SECONDS = 1 / 60;
export const MAX_FRAME = 0.25;
export const START_FLARES = 3;
export const START_COMPASS = 2;
export const FLARE_COST_OIL = 10;
export const WISP_PENALTY_SECONDS = 6;
export const BLACKOUT_PENALTY_SECONDS = 5;
export const REVEAL_RADIUS = 2;
export const FLARE_RADIUS = 5;
export const BEST_KEY = 'underlight-best-v1';
