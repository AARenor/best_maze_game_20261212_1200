// A small seeded random generator, so a level is the same maze every time it is played.

/** Returns a function that gives the next float in [0, 1) for a 32-bit seed. */
function makeRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number from 0 up to, not including, `limit`. */
function randomInt(rng, limit) {
  return Math.floor(rng() * limit);
}

/** Shuffles an array in place, fairly, and returns it. */
function shuffleInPlace(rng, items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    const held = items[i];
    items[i] = items[j];
    items[j] = held;
  }
  return items;
}
