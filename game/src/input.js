// Keyboard and mouse. Events only record what happened; the main loop reads it once per frame,
// so every key and click is handled in a fixed place and order.

const input = {
  held: [],
  taps: [],
  pressed: new Set(),
  clicks: [],
  mouseX: -1,
  mouseY: -1,
};

const KEY_DIRECTIONS = {
  ArrowUp: NORTH, KeyW: NORTH,
  ArrowRight: EAST, KeyD: EAST,
  ArrowDown: SOUTH, KeyS: SOUTH,
  ArrowLeft: WEST, KeyA: WEST,
};

const PREVENTED_KEYS = new Set(['Space', 'Enter', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/** Turns a mouse event into canvas coordinates in the 1280 x 720 layout. */
function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) * SCREEN_W) / rect.width,
    y: ((event.clientY - rect.top) * SCREEN_H) / rect.height,
  };
}

function installInput(canvas) {
  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    unlockAudio();
    if (PREVENTED_KEYS.has(event.code)) event.preventDefault();
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) {
      if (!input.held.includes(dir)) input.held.push(dir);
      if (!event.repeat) {
        input.taps.push(dir);
        if (input.taps.length > TAP_QUEUE_LIMIT) input.taps.shift();
      }
      return;
    }
    if (!event.repeat) input.pressed.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) input.held = input.held.filter((held) => held !== dir);
  });
  window.addEventListener('blur', () => {
    input.held = [];
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(canvas, event);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });
  canvas.addEventListener('mouseleave', () => {
    input.mouseX = -1;
    input.mouseY = -1;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = canvasPoint(canvas, event);
    input.mouseX = p.x;
    input.mouseY = p.y;
    unlockAudio();
    input.clicks.push({ x: p.x, y: p.y, button: event.button });
    event.preventDefault();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

/** True once per key press: reading it clears it. */
function wasPressed(code) {
  if (!input.pressed.has(code)) return false;
  input.pressed.delete(code);
  return true;
}

/** The most recently pressed arrow or WASD direction that is still held, or 0. */
function heldDirection() {
  return input.held.length > 0 ? input.held[input.held.length - 1] : 0;
}

/** Empties pressed keys and clicks, for use when the screen changes. */
function clearInput() {
  input.pressed.clear();
  input.taps.length = 0;
  input.clicks.length = 0;
}
