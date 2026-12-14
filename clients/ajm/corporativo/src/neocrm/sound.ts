// Sound and touch for the three hits (CORE-511 AC4). Small synthesised tones, no files; off until the reader turns it on.

export type Tone = { freq: number; end: number; ms: number; type: OscillatorType; gain: number };

/** What each hit sounds like: the stamp's thud, the glove's whack, the landing's two soft notes. */
export const HIT_TONES: ReadonlyArray<ReadonlyArray<Tone>> = [
  [{ freq: 130, end: 60, ms: 160, type: "triangle", gain: 0.5 }],
  [
    { freq: 220, end: 90, ms: 130, type: "square", gain: 0.25 },
    { freq: 90, end: 50, ms: 200, type: "triangle", gain: 0.4 },
  ],
  [
    { freq: 523, end: 523, ms: 140, type: "sine", gain: 0.3 },
    { freq: 784, end: 784, ms: 260, type: "sine", gain: 0.3 },
  ],
];

/** How long the phone buzzes on each hit, ms. */
export const HIT_BUZZ: ReadonlyArray<number> = [30, 45, 20];

export type Sound = { on(): boolean; toggle(): boolean; hit(i: number, reduced?: boolean): void };

/** The reader's sound switch: off at the start; the audio context is only made once it is turned on (a click, so the browser allows it). */
export function makeSound(env: { audio?: () => AudioContext | null; vibrate?: (ms: number) => unknown } = {}): Sound {
  let enabled = false;
  let ac: AudioContext | null = null;
  const audio = env.audio ?? (() => (typeof AudioContext === "function" ? new AudioContext() : null));
  const vibrate = env.vibrate ?? (typeof navigator !== "undefined" && typeof navigator.vibrate === "function" ? (ms: number) => navigator.vibrate(ms) : () => {});
  return {
    on: () => enabled,
    toggle() {
      enabled = !enabled;
      if (enabled && !ac) ac = audio();
      void ac?.resume?.();
      return enabled;
    },
    hit(i, reduced = false) {
      if (reduced) return;
      const buzz = HIT_BUZZ[i];
      if (buzz) vibrate(buzz);
      const tones = HIT_TONES[i];
      if (!enabled || !ac || !tones) return;
      const t0 = ac.currentTime;
      for (const t of tones) {
        const osc = ac.createOscillator();
        const amp = ac.createGain();
        osc.type = t.type;
        osc.frequency.setValueAtTime(t.freq, t0);
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, t.end), t0 + t.ms / 1000);
        amp.gain.setValueAtTime(t.gain, t0);
        amp.gain.exponentialRampToValueAtTime(0.001, t0 + t.ms / 1000);
        osc.connect(amp).connect(ac.destination);
        osc.start(t0);
        osc.stop(t0 + t.ms / 1000 + 0.02);
      }
    },
  };
}
