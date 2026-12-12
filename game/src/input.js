// Keyboard and mouse: arrows/WASD walk tile by tile with a short repeat; clicks drop flares on the
// tile under the pointer, right-click or C reads the compass, and the other keys drive the screens.
import { VIEW } from './config.js';

const KEY_DIRECTIONS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
};

/** Wire DOM events to game actions. `toGame` maps a client point into the 1280x720 drawing space. */
export function createInput(canvas, toGame, hooks) {
  const held = new Map();
  let pending = null;
  let pointer = { x: -1, y: -1 };

  window.addEventListener('keydown', (event) => {
    if (KEY_DIRECTIONS[event.code]) {
      event.preventDefault();
      if (!held.has(event.code)) {
        const [x, y] = KEY_DIRECTIONS[event.code];
        pending = { x, y };
      }
      held.set(event.code, KEY_DIRECTIONS[event.code]);
      return;
    }
    if (['Space', 'Enter', 'KeyC', 'KeyM', 'KeyP', 'KeyR', 'Escape'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'Space' || event.code === 'Enter') hooks.onConfirm();
    else if (event.code === 'KeyC') hooks.onCompass();
    else if (event.code === 'KeyM') hooks.onSound();
    else if (event.code === 'KeyP' || event.code === 'Escape') hooks.onPause();
    else if (event.code === 'KeyR') hooks.onRestart();
  });

  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    pointer = toGame(event.clientX, event.clientY);
  });

  canvas.addEventListener('mousedown', (event) => {
    event.preventDefault();
    const point = toGame(event.clientX, event.clientY);
    if (event.button === 2) {
      hooks.onCompass();
      return;
    }
    if (event.button !== 0) return;
    hooks.onClick(point);
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** A fresh tap survives a key-up that lands between two animation frames. */
    direction() {
      if (pending) return pending;
      const keys = [...held.keys()];
      if (keys.length === 0) return null;
      const code = keys[keys.length - 1];
      const [x, y] = held.get(code);
      return { x, y };
    },
    /** Clear the buffered tap after its step so holding a key uses the repeat timer. */
    takePress() {
      const value = pending !== null;
      pending = null;
      return value;
    },
    pointer() {
      return pointer;
    },
    inside(point) {
      return point.x >= 0 && point.y >= 0 && point.x <= VIEW.width && point.y <= VIEW.height;
    },
  };
}
