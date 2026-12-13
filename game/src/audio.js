// Sound made with Web Audio: short synthesized cues, no audio files. The audio context is only
// created after the first key or click, as browsers require.

const audioState = { context: null, muted: false };

function unlockAudio() {
  if (audioState.context) {
    if (audioState.context.state === 'suspended') audioState.context.resume();
    return;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (Ctor) audioState.context = new Ctor();
}

function toggleMute() {
  audioState.muted = !audioState.muted;
  return audioState.muted;
}

/** One enveloped tone; `slideTo` glides the pitch, `delayMs` queues it after now. */
function playTone(freq, ms, type, volume, slideTo, delayMs) {
  const ctx = audioState.context;
  if (!ctx || audioState.muted) return;
  const start = ctx.currentTime + (delayMs || 0) / 1000;
  const end = start + ms / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, end);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(end + 0.02);
}

let stepToggle = 0;

/** Plays the named cue: step, bump, penalty, gem, cut, pulse, pebble, exit, clear. */
function playCue(name) {
  switch (name) {
    case 'step':
      stepToggle ^= 1;
      playTone(stepToggle ? 190 : 165, 55, 'triangle', 0.07);
      break;
    case 'bump':
      playTone(95, 110, 'sawtooth', 0.12, 60);
      break;
    case 'penalty':
      playTone(330, 260, 'square', 0.08, 110);
      break;
    case 'gem':
      playTone(660, 120, 'sine', 0.12);
      playTone(880, 120, 'sine', 0.12, 0, 90);
      playTone(1320, 220, 'sine', 0.12, 0, 180);
      break;
    case 'cut':
      playTone(620, 90, 'square', 0.08, 260);
      playTone(340, 90, 'square', 0.08, 150, 70);
      break;
    case 'pulse':
      playTone(280, 520, 'sine', 0.14, 1100);
      break;
    case 'pebble':
      playTone(1100, 45, 'sine', 0.09, 800);
      break;
    case 'exit':
      [523, 659, 784, 1047].forEach((f, i) => playTone(f, 260, 'triangle', 0.14, 0, i * 110));
      break;
    case 'clear':
      [784, 988, 1175, 1568].forEach((f, i) => playTone(f, 320, 'sine', 0.12, 0, i * 130));
      break;
    default:
      break;
  }
}
