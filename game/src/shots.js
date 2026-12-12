// Deterministic screenshot scenes: each one drives the real world and renderer with a fixed seed,
// so the images are genuine renders of the game rather than painted mock-ups.
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { tileIndex } from './maze.js';

function walkTo(world, target, stopShort = 0) {
  const path = world.pathTo(target);
  for (let i = 1; i < path.length - stopShort; i += 1) {
    const dx = path[i].x - path[i - 1].x;
    const dy = path[i].y - path[i - 1].y;
    world.tryMove(dx, dy);
  }
  return path;
}

/** Cover: a partly charted chamber with one shard held and the exit beacon already in view. */
export function stagePlay(world) {
  const state = world.state;
  const shard = state.floor.shards[0];
  walkTo(world, shard);
  walkTo(world, state.floor.exit, 7);
  state.time = 41.8;
  state.oil = 73;
  state.flares = 2;
  state.compass = 1;
  state.score = 1840 + state.shards * 200;
  world.say('SHARD 1 / 2 HELD — KEEP CHARTING', 8);
  return { screen: SCREEN_PLAY };
}

/** Second shot: both shards held, a flare burning toward the exit and a live compass bearing. */
export function stageRoute(world) {
  const state = world.state;
  for (const shard of state.floor.shards) walkTo(world, shard);
  walkTo(world, state.floor.exit, 5);
  world.dropFlare(state.floor.exit.x, state.floor.exit.y);
  world.useCompass();
  state.time = 67.3;
  state.oil = 56;
  state.flares = 2;
  state.compass = 1;
  state.score = 3240;
  world.say('EXIT OPEN — FLARE AND BEARING IN PLAY', 8);
  return { screen: SCREEN_PLAY };
}

/** Third shot: the finish panel with all counts filled in and the last chamber fully charted. */
export function stageVictory(world) {
  const state = world.state;
  world.loadFloor(2);
  state.discovered.fill(1);
  state.player.x = state.floor.exit.x;
  state.player.y = state.floor.exit.y;
  state.player.px = state.player.x;
  state.player.py = state.player.y;
  state.openGates.add(tileIndex(state.floor, state.floor.exit.x, state.floor.exit.y));
  state.time = 112.6;
  state.steps = 342;
  state.score = 8640;
  state.oil = 42;
  state.flares = 2;
  state.compass = 1;
  state.totalShards = 8;
  state.gatesOpened = 7;
  state.hazards = 1;
  state.won = true;
  state.toast = { text: '', t: 0 };
  state.final = {
    time: state.time,
    steps: state.steps,
    score: state.score,
    shards: state.totalShards,
    hazards: state.hazards,
    rank: 'LIGHTBEARER',
    par: 285,
  };
  return { screen: SCREEN_PLAY };
}

export function stageShot(name, world) {
  if (name === 'play' || name === 'cover') return stagePlay(world);
  if (name === 'route' || name === 'tools') return stageRoute(world);
  if (name === 'win' || name === 'victory') return stageVictory(world);
  return { screen: SCREEN_TITLE };
}
