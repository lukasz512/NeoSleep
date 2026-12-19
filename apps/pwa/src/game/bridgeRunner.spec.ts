import { describe, it, expect } from "vitest";
import { createRunnerState, press, step, isOverGap, runnerSpeed, PLAYER_X, GAP_MAX_WIDTH, type RunnerState } from "./bridgeRunner";

const rng = () => 0.5;

function run(state: RunnerState, seconds: number, pressAt: (t: number, s: RunnerState) => boolean = () => false): RunnerState {
  let s = state;
  for (let t = 0; t < seconds; t += 1 / 60) {
    if (pressAt(t, s)) s = press(s);
    s = step(s, 1 / 60, rng);
  }
  return s;
}

describe("bridge runner @CORE-568 AC2", () => {
  it("does not move until the first press", () => {
    const s = step(createRunnerState(), 1, rng);
    expect(s.status).toBe("idle");
    expect(s.distance).toBe(0);
  });

  it("a press starts the run and the score counts up", () => {
    let s = press(createRunnerState());
    expect(s.status).toBe("running");
    s = step(s, 0.5, rng);
    expect(s.score).toBeGreaterThan(0);
  });

  it("a press while standing jumps, and the character lands again", () => {
    let s = step(press(createRunnerState()), 1 / 60, rng);
    s = press(s);
    s = step(s, 1 / 60, rng);
    expect(s.height).toBeGreaterThan(0);
    s = run(s, 1.5);
    expect(s.height === 0 || s.status === "over").toBe(true);
  });

  it("cannot double jump in the air", () => {
    let s = step(press(createRunnerState()), 1 / 60, rng);
    s = step(press(s), 1 / 60, rng);
    const before = s.velocity;
    expect(press(s).velocity).toBe(before);
  });

  it("speeds up but never past the cap", () => {
    expect(runnerSpeed(100000)).toBeLessThanOrEqual(380);
    expect(runnerSpeed(2000)).toBeGreaterThan(runnerSpeed(0));
  });

  it("every gap can be jumped at the top speed", () => {
    const airtime = (2 * 520) / 1700;
    expect(GAP_MAX_WIDTH + 24).toBeLessThan(380 * airtime);
  });
});

describe("falling @CORE-568 AC3", () => {
  it("running without jumping ends in a gap", () => {
    const s = run(press(createRunnerState()), 6);
    expect(s.status).toBe("over");
    expect(isOverGap(s)).toBe(true);
  });

  it("a timed jump clears the first gap", () => {
    const s = run(press(createRunnerState()), 3.2, (_t, st) => {
      const next = st.gaps.find((g) => g.start + g.width > st.distance + PLAYER_X);
      return !!next && st.height === 0 && next.start - (st.distance + PLAYER_X) < 70;
    });
    expect(s.status).toBe("running");
    expect(s.gaps.length).toBeGreaterThan(0);
  });

  it("a press after game over starts a fresh run from zero", () => {
    const over = run(press(createRunnerState()), 6);
    const again = press(over);
    expect(again.status).toBe("running");
    expect(again.distance).toBe(0);
    expect(again.score).toBe(0);
  });
});
