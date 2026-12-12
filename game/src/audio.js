// Original procedural sound: short oscillator envelopes made at run time, so there is no audio
// file, no network request and no borrowed sample. Silent until the first real input.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      context = new AudioContextClass();
    } catch {
      return null;
    }
    return context;
  }

  function tone(frequency, duration, type, volume, delay = 0, slide = 0) {
    const audio = ensure();
    if (!audio || muted) return;
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const now = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, frequency + slide), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function play(event) {
    if (muted) return;
    if (event === 'move') tone(250, 0.05, 'triangle', 0.05, 0, 60);
    else if (event === 'wall' || event === 'locked') tone(105, 0.13, 'square', 0.035, 0, -30);
    else if (event === 'key' || event === 'oil' || event === 'cache') { tone(620, 0.1, 'sine', 0.09); tone(930, 0.12, 'sine', 0.07, 0.07); }
    else if (event === 'shard') { tone(760, 0.14, 'sine', 0.09); tone(1140, 0.16, 'sine', 0.08, 0.09); }
    else if (event === 'gate') { tone(180, 0.22, 'sawtooth', 0.06, 0, 140); tone(420, 0.2, 'triangle', 0.05, 0.12); }
    else if (event === 'flare') tone(520, 0.32, 'triangle', 0.07, 0, 700);
    else if (event === 'compass') tone(900, 0.17, 'sine', 0.06, 0, -250);
    else if (event === 'hazard') { tone(130, 0.3, 'sawtooth', 0.08, 0, -60); tone(90, 0.35, 'square', 0.05, 0.05); }
    else if (event === 'floor') { [523, 659, 784].forEach((freq, i) => tone(freq, 0.22, 'sine', 0.07, i * 0.1)); }
    else if (event === 'win') { [523, 659, 784, 1046, 784, 1046].forEach((freq, i) => tone(freq, 0.3, 'triangle', 0.08, i * 0.14)); }
    else if (event === 'sealed') tone(210, 0.25, 'square', 0.05, 0, -80);
  }

  return {
    play,
    toggle() {
      muted = !muted;
      if (!muted) tone(660, 0.09, 'sine', 0.06);
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
