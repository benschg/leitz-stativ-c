"use client";
/** A few small sounds, made on the spot. */
let ac: AudioContext | null = null;

function tone(freq: number, length: number, gain: number, to = freq, type: OscillatorType = "sine", delay = 0) {
  if (!ac || !sound.on) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + length + 0.02);
}

export const sound = {
  on: true,
  /** Browsers only allow sound after a click or key press. */
  wake() { ac ??= new AudioContext(); void ac.resume(); },
  /** Rising steps while the ring closes. */
  step: (p: number) => tone(420 + 420 * p, 0.09, 0.035),
  /** A glass bell for a find. */
  find() { tone(1318, 1.3, 0.09); tone(1976, 0.9, 0.05, 1976, "sine", 0.07); tone(2637, 0.7, 0.03, 2637, "sine", 0.14); },
  /** The nosepiece clicking home. */
  click() { tone(1900, 0.025, 0.06, 700, "square"); tone(240, 0.05, 0.05, 160, "triangle", 0.03); },
  /** The bell animal's stalk. */
  snap: () => tone(900, 0.16, 0.05, 180, "triangle"),
  end(all: boolean) { (all ? [660, 880, 1318] : [440, 370, 294]).forEach((f, i) => tone(f, 0.5, 0.07, f, "sine", i * 0.17)); },
};
