import { describe, expect, it, vi } from "vitest";
import { HIT_BUZZ, HIT_TONES, makeSound } from "./sound";
import { playDuration, playScroll } from "./trail";

function fakeAudio() {
  const made: string[] = [];
  const node = () => ({
    connect: (n: unknown) => n,
    start() {
      made.push("start");
    },
    stop() {},
    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    type: "",
  });
  const ctx = { currentTime: 0, destination: {}, resume: async () => {}, createOscillator: node, createGain: node } as unknown as AudioContext;
  return { ctx, made };
}

describe("neocrm page › sound and touch on the three hits (CORE-511)", () => {
  it("@CORE-511 AC4 sound is off at the start and the toggle turns it on and off", () => {
    const { ctx, made } = fakeAudio();
    const audio = vi.fn(() => ctx);
    const s = makeSound({ audio, vibrate: () => {} });
    expect(s.on()).toBe(false);
    expect(audio).not.toHaveBeenCalled();
    s.hit(0);
    expect(made).toHaveLength(0);
    expect(s.toggle()).toBe(true);
    s.hit(1);
    expect(made.length).toBe(HIT_TONES[1]?.length);
    expect(s.toggle()).toBe(false);
    made.length = 0;
    s.hit(2);
    expect(made).toHaveLength(0);
  });
  it("@CORE-511 AC4 a phone buzzes briefly on each of the three hits, sound on or off", () => {
    const buzz = vi.fn();
    const s = makeSound({ audio: () => null, vibrate: buzz });
    [0, 1, 2].forEach((i) => s.hit(i));
    expect(buzz.mock.calls.map((c) => c[0])).toEqual([...HIT_BUZZ]);
    expect(Math.max(...HIT_BUZZ)).toBeLessThanOrEqual(60);
    // a hit that is not one of the three does nothing
    s.hit(7);
    expect(buzz).toHaveBeenCalledTimes(3);
  });
  it("@CORE-511 AC7 reduced motion: no sound, no buzz", () => {
    const buzz = vi.fn();
    const { ctx, made } = fakeAudio();
    const s = makeSound({ audio: () => ctx, vibrate: buzz });
    s.toggle();
    s.hit(0, true);
    expect(buzz).not.toHaveBeenCalled();
    expect(made).toHaveLength(0);
  });
  it("@CORE-511 AC6 the play walk starts at the top, ends exactly on the demo button and only moves forward", () => {
    expect(playScroll(0, 0, 9000, 30000)).toBe(0);
    expect(playScroll(30000, 0, 9000, 30000)).toBe(9000);
    expect(playScroll(99999, 0, 9000, 30000)).toBe(9000);
    let prev = -1;
    for (let t = 0; t <= 30000; t += 500) {
      const y = playScroll(t, 0, 9000, 30000);
      expect(y).toBeGreaterThanOrEqual(prev);
      prev = y;
    }
    expect(playDuration(100)).toBe(20000);
    expect(playDuration(1e6)).toBe(60000);
  });
});
