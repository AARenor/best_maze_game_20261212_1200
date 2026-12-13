// Hedgewick: every number the game is tuned by, in one place. Plain classic script: its
// top-level names are shared with the other files, which load after it in index.html.

/** Screen layout: the lantern view on the left, the survey panel on the right. */
const SCREEN_W = 1280;
const SCREEN_H = 720;
const VIEW_W = 860;
const VIEW_H = 720;
const PANEL_X = 860;
const PANEL_W = 420;

/** One maze cell is TILE pixels on the lantern view. */
const TILE = 54;
const HEDGE = 11;

/** Milliseconds to walk one cell, and the pause before a held key repeats. */
const STEP_MS = 100;
const BUMP_COOLDOWN_MS = 140;
const REPEAT_DELAY_MS = 150;
const TAP_QUEUE_LIMIT = 2;
const AUTOWALK_STEP_MS = 85;

/** Directions as bits of a cell's wall mask: a set bit is a hedge on that side. */
const NORTH = 1;
const EAST = 2;
const SOUTH = 4;
const WEST = 8;
const DIRS = [NORTH, EAST, SOUTH, WEST];
const DX = { 1: 0, 2: 1, 4: 0, 8: -1 };
const DY = { 1: -1, 2: 0, 4: 1, 8: 0 };
const OPPOSITE = { 1: 4, 2: 8, 4: 1, 8: 2 };
const DIR_NAME = { 1: 'north', 2: 'east', 4: 'south', 8: 'west' };

/** What a wrong turn, a thorn and a lantern pulse cost, in seconds added to the run clock. */
const DEAD_END_PENALTY_S = 2;
const THORN_PENALTY_S = 3;
const PULSE_PENALTY_S = 4;
const GEM_BONUS_S = 3;
const PEBBLE_LIMIT = 8;
const PULSE_RADIUS = 4;
const PULSE_GLOW_MS = 1800;

/** The three gardens, each bigger and braided with a reason to hesitate. */
const LEVELS = [
  {
    name: 'Garden Gate', blurb: 'One long lawn of hedges. Learn the lantern.',
    cols: 8, rows: 8, seed: 124, braid: 0.0, thorns: 0, gems: 2, lock: false,
    shears: 1, pulses: 1, lightSteps: 5, lineLight: 7,
  },
  {
    name: 'Thorn Walk', blurb: 'Brambles and a locked gate guard the short way.',
    cols: 11, rows: 11, seed: 345, braid: 0.25, thorns: 3, gems: 3, lock: true,
    shears: 2, pulses: 1, lightSteps: 5, lineLight: 6,
  },
  {
    name: 'The Heartwood', blurb: 'A locked gate, brambles and a dim lantern.',
    cols: 14, rows: 14, seed: 548, braid: 0.4, thorns: 5, gems: 4, lock: true,
    shears: 2, pulses: 2, lightSteps: 4, lineLight: 6,
  },
];

/** Par seconds = PAR_BASE_S + shortest route steps * PAR_PER_STEP_S; stars by multiples of par. */
const PAR_BASE_S = 6;
const PAR_PER_STEP_S = 0.5;
const THREE_STAR_FACTOR = 1.0;
const TWO_STAR_FACTOR = 1.5;

/** Bright palette: warm lawn, green hedges, gold exit, deep-blue fog and panel. */
const COLORS = {
  fog: '#2f5b73',
  fogDeep: '#244a60',
  fogHatch: '#3a6b86',
  lawn: '#f7e8b9',
  lawnDim: '#cdbb8c',
  lawnChecker: '#f0dca6',
  hedge: '#2f9a4f',
  hedgeLight: '#5fd06f',
  hedgeDark: '#16602f',
  hedgeDim: '#3b7a52',
  hedgeDimLight: '#5a9a6d',
  thorn: '#e0286c',
  thornDark: '#7d0f3d',
  gem: '#35d6e8',
  gemDark: '#0c7f91',
  gold: '#ffc933',
  goldLight: '#fff1a6',
  goldDark: '#b57a05',
  player: '#ff6b3d',
  playerDark: '#a2260a',
  lantern: '#fff6c9',
  pebble: '#ffffff',
  mark: '#d83a3a',
  panel: '#142536',
  panelEdge: '#2e4f6b',
  panelText: '#f2f7fb',
  panelDim: '#9fb6c9',
  good: '#6df08a',
  bad: '#ff7a7a',
};

/** Rank titles for the finish screen, best first, by total stars out of nine. */
const RANK_TITLES = [
  { stars: 9, title: 'Hedge Sovereign' },
  { stars: 7, title: 'Lantern Warden' },
  { stars: 5, title: 'Path Finder' },
  { stars: 3, title: 'Garden Wanderer' },
  { stars: 0, title: 'Lost Lamb' },
];
