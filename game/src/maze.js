// Maze construction: a seeded recursive-backtracker carve, a light braiding pass for loops, then
// distance-aware placement of the exit, shard seals, keyed caches, oil and wandering wisps.
// The grid uses odd cells for rooms and even tiles for the walls between them.
import { FLOORS } from './config.js';
import { createRandom, randomInt, shuffle } from './random.js';

export const TILE_WALL = 1;
export const TILE_FLOOR = 0;
const DIRECTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function tileIndex(floor, x, y) {
  return y * floor.width + x;
}

export function inBounds(floor, x, y) {
  return x >= 0 && y >= 0 && x < floor.width && y < floor.height;
}

export function isCarved(floor, x, y) {
  return inBounds(floor, x, y) && floor.grid[tileIndex(floor, x, y)] === TILE_FLOOR;
}

export function isPassable(floor, x, y, openGates) {
  if (!isCarved(floor, x, y)) return false;
  return !floor.gates.has(tileIndex(floor, x, y)) || openGates.has(tileIndex(floor, x, y));
}

export function neighbors(floor, x, y) {
  const found = [];
  for (const [dx, dy] of DIRECTIONS) {
    const nx = x + dx;
    const ny = y + dy;
    if (isCarved(floor, nx, ny)) found.push([nx, ny]);
  }
  return found;
}

/** Distances and previous-tile links from a start tile over carved corridors. */
export function flood(floor, sx, sy, openGates = null) {
  const total = floor.width * floor.height;
  const distance = new Int32Array(total).fill(-1);
  const previous = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const origin = tileIndex(floor, sx, sy);
  distance[origin] = 0;
  queue[tail++] = origin;
  while (head < tail) {
    const current = queue[head++];
    const x = current % floor.width;
    const y = Math.floor(current / floor.width);
    for (const [nx, ny] of neighbors(floor, x, y)) {
      const next = tileIndex(floor, nx, ny);
      if (distance[next] !== -1) continue;
      if (openGates && floor.gates.has(next) && !openGates.has(next)) continue;
      distance[next] = distance[current] + 1;
      previous[next] = current;
      queue[tail++] = next;
    }
  }
  return { distance, previous };
}

/** Shortest corridor path between two tiles, used by the compass and the staged screenshots. */
export function findPath(floor, from, to, openGates = null) {
  const { previous, distance } = flood(floor, from.x, from.y, openGates);
  const goal = tileIndex(floor, to.x, to.y);
  if (distance[goal] < 0) return [];
  const path = [];
  let cursor = goal;
  while (cursor !== -1) {
    path.push({ x: cursor % floor.width, y: Math.floor(cursor / floor.width) });
    cursor = previous[cursor];
  }
  return path.reverse();
}

function carveRooms(floor, rng) {
  const stack = [[1, 1]];
  floor.grid[tileIndex(floor, 1, 1)] = TILE_FLOOR;
  while (stack.length > 0) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRECTIONS) {
      const nx = x + dx * 2;
      const ny = y + dy * 2;
      if (nx > 0 && ny > 0 && nx < floor.width - 1 && ny < floor.height - 1 && floor.grid[tileIndex(floor, nx, ny)] === TILE_WALL) {
        options.push([nx, ny, x + dx, y + dy]);
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [nx, ny, wx, wy] = options[Math.floor(rng() * options.length)];
    floor.grid[tileIndex(floor, wx, wy)] = TILE_FLOOR;
    floor.grid[tileIndex(floor, nx, ny)] = TILE_FLOOR;
    stack.push([nx, ny]);
  }
  // A few broken walls make loops: the player can choose a route instead of following one thread.
  for (let y = 1; y < floor.height - 1; y += 2) {
    for (let x = 1; x < floor.width - 1; x += 2) {
      const sides = shuffle(rng, DIRECTIONS);
      for (const [dx, dy] of sides) {
        const wx = x + dx;
        const wy = y + dy;
        const nx = x + dx * 2;
        const ny = y + dy * 2;
        if (!isCarved(floor, wx, wy) && isCarved(floor, nx, ny) && rng() < 0.17) {
          floor.grid[tileIndex(floor, wx, wy)] = TILE_FLOOR;
        }
      }
    }
  }
}

function deadEnds(floor, distance, minDistance) {
  const found = [];
  for (let y = 1; y < floor.height - 1; y += 2) {
    for (let x = 1; x < floor.width - 1; x += 2) {
      const index = tileIndex(floor, x, y);
      if (distance[index] < minDistance) continue;
      if (neighbors(floor, x, y).length === 1) found.push({ x, y, index, distance: distance[index] });
    }
  }
  return found;
}

function farApart(candidate, chosen, gap) {
  return chosen.every((item) => Math.abs(item.x - candidate.x) + Math.abs(item.y - candidate.y) >= gap);
}

function pickAlongPath(floor, path, fraction, used) {
  for (let attempt = 0; attempt < path.length; attempt += 1) {
    const pos = Math.min(path.length - 2, Math.max(1, Math.round((fraction + attempt * 0.013) * (path.length - 1))));
    const tile = path[pos];
    const index = tileIndex(floor, tile.x, tile.y);
    if (!used.has(index)) {
      used.add(index);
      return tile;
    }
  }
  return path[1];
}

/** Build one floor: every returned position is a corridor tile and every requirement is placed. */
export function generateFloor(floorIndex, seed) {
  const def = FLOORS[floorIndex];
  const width = def.cols * 2 + 1;
  const height = def.rows * 2 + 1;
  const rng = createRandom((seed ^ (floorIndex * 0x9e3779b9) ^ 0x5bd1e995) >>> 0);
  const floor = {
    index: floorIndex,
    def,
    width,
    height,
    grid: new Uint8Array(width * height).fill(TILE_WALL),
    gates: new Set(),
    start: { x: 1, y: 1 },
    exit: { x: 1, y: 1 },
    shards: [],
    keys: [],
    oil: [],
    wisps: [],
    caches: [],
    longest: 0,
    distance: null,
  };

  carveRooms(floor, rng);
  const { distance } = flood(floor, floor.start.x, floor.start.y);
  floor.distance = distance;
  let farthest = tileIndex(floor, floor.start.x, floor.start.y);
  for (let i = 0; i < distance.length; i += 1) {
    if (distance[i] > distance[farthest]) farthest = i;
  }
  floor.exit = { x: farthest % width, y: Math.floor(farthest / width) };
  floor.longest = distance[farthest];
  const path = findPath(floor, floor.start, floor.exit);
  const used = new Set([tileIndex(floor, floor.start.x, floor.start.y), farthest]);

  const ends = shuffle(rng, deadEnds(floor, distance, Math.floor(floor.longest * 0.38)))
    .sort((a, b) => b.distance - a.distance);
  const shardEnds = [];
  for (const end of ends) {
    if (shardEnds.length >= def.shards) break;
    if (!farApart(end, shardEnds, 7)) continue;
    shardEnds.push(end);
    used.add(end.index);
    floor.shards.push({ x: end.x, y: end.y });
  }
  // On a small floor there may not be enough distant dead ends; fall back to the longest corridor.
  while (floor.shards.length < def.shards) {
    const candidate = pickAlongPath(floor, path, 0.4 + floor.shards.length * 0.25, used);
    floor.shards.push({ x: candidate.x, y: candidate.y });
  }

  for (const end of ends) {
    if (floor.gates.size >= def.gates) break;
    if (used.has(end.index)) continue;
    used.add(end.index);
    floor.gates.add(end.index);
    floor.caches.push({ x: end.x, y: end.y, type: rng() < 0.5 ? 'oil' : 'key' });
  }

  for (let i = 0; i < def.keys; i += 1) {
    const tile = i < def.keys - 1 ? pickAlongPath(floor, path, 0.18 + i * 0.3, used) : pickAlongPath(floor, path, 0.78, used);
    floor.keys.push({ x: tile.x, y: tile.y });
  }
  for (let i = 0; i < def.oil; i += 1) {
    const tile = pickAlongPath(floor, path, 0.28 + i * 0.13, used);
    floor.oil.push({ x: tile.x, y: tile.y });
  }

  const wispCandidates = shuffle(rng, ends.filter((end) => !used.has(end.index) && end.distance > floor.longest * 0.3));
  for (const candidate of wispCandidates) {
    if (floor.wisps.length >= def.wisps) break;
    if (!farApart(candidate, floor.wisps, 8)) continue;
    floor.wisps.push({ x: candidate.x, y: candidate.y });
  }
  while (floor.wisps.length < def.wisps) {
    const tile = pickAlongPath(floor, path, 0.55 + floor.wisps.length * 0.14, used);
    floor.wisps.push({ x: tile.x, y: tile.y });
  }
  return floor;
}
