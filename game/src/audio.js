// All sound is synthesised here with the Web Audio API — no audio files, no network.
// The context is created lazily on the first user gesture (browsers forbid it before
// one), so the title screen stays silent until the player starts. M toggles mute.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  /** One short tone: a frequency that slides to `to` over `seconds`, with a quick fade. */
  function tone(from, to, seconds, type, volume, delay = 0) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    /** Call from any gesture handler so later sounds are allowed to play. */
    unlock() {
      const ctx = ensure();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Two quick gobbles when the turkey grabs a corn cob. */
    corn() {
      tone(520, 380, 0.09, 'square', 0.12);
      tone(620, 440, 0.09, 'square', 0.12, 0.1);
    },
    /** A low thud when a knife or oven hits the turkey. */
    hit() {
      tone(180, 55, 0.28, 'sine', 0.3);
      tone(90, 40, 0.2, 'triangle', 0.2, 0.02);
    },
    /** A rising whoosh for the flap-dash. */
    dash() {
      tone(300, 900, 0.18, 'sine', 0.1);
    },
    /** A bright arpeggio for reaching the forest. */
    escape() {
      [523, 659, 784, 1047].forEach((freq, index) => tone(freq, freq, 0.22, 'triangle', 0.16, index * 0.13));
    },
    /** A slow descending slide for being caught. */
    caught() {
      tone(392, 370, 0.3, 'sawtooth', 0.1);
      tone(370, 349, 0.3, 'sawtooth', 0.1, 0.3);
      tone(349, 311, 0.5, 'sawtooth', 0.1, 0.6);
    },
    /** A short chirp when the game starts. */
    start() {
      tone(440, 660, 0.12, 'triangle', 0.12);
    },
  };
}
