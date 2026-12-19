/**
 * CORE-568: pure logic of the 404 jump game. The round character runs along a
 * broken bridge; gaps are the missing planks. No DOM, no timers, no randomness
 * of its own (the caller passes `rng`), so every rule is unit-testable.
 */
export interface Gap {
  /** World x where the gap starts. */
  start: number;
  width: number;
}

export type RunnerStatus = "idle" | "running" | "over";

export interface RunnerState {
  status: RunnerStatus;
  /** Distance run so far, in world pixels. */
  distance: number;
  /** Height above the bridge, 0 = standing on it. */
  height: number;
  /** Vertical speed, positive = up. */
  velocity: number;
  gaps: Gap[];
  /** Whole points, one per 10 px run. */
  score: number;
}

/** Screen x of the character; the world scrolls under it. */
export const PLAYER_X = 72;
export const GAP_MIN_WIDTH = 36;
export const GAP_MAX_WIDTH = 64;
const FIRST_GAP_AT = 360;
const JUMP_VELOCITY = 520;
const GRAVITY = 1700;
const BASE_SPEED = 210;
const MAX_SPEED = 380;
const SPEED_GROWTH = 4;
/** The character counts as over a gap when its centre is inside it. */
const GAP_LOOKAHEAD = 900;

export function createRunnerState(): RunnerState {
  return { status: "idle", distance: 0, height: 0, velocity: 0, gaps: [], score: 0 };
}

export function runnerSpeed(distance: number): number {
  return Math.min(MAX_SPEED, BASE_SPEED + (distance / 100) * SPEED_GROWTH * 10);
}

/** Space / tap: starts an idle or finished run, otherwise jumps when standing. */
export function press(state: RunnerState): RunnerState {
  if (state.status === "idle" || state.status === "over") {
    return { ...createRunnerState(), status: "running" };
  }
  if (state.height === 0) return { ...state, velocity: JUMP_VELOCITY };
  return state;
}

function nextGapStart(gaps: Gap[]): number {
  const last = gaps[gaps.length - 1];
  return last ? last.start + last.width : FIRST_GAP_AT - 180;
}

/** Keeps gaps generated far enough ahead; spacing grows with speed so every gap stays jumpable. */
function fillGaps(gaps: Gap[], distance: number, rng: () => number): Gap[] {
  const out = gaps.filter((g) => g.start + g.width > distance - 200);
  while (nextGapStart(out) < distance + GAP_LOOKAHEAD) {
    const from = nextGapStart(out);
    const width = GAP_MIN_WIDTH + Math.floor(rng() * (GAP_MAX_WIDTH - GAP_MIN_WIDTH));
    const spacing = 260 + Math.floor(rng() * 220) + (runnerSpeed(from) - BASE_SPEED);
    out.push({ start: from + spacing, width });
  }
  return out;
}

/** Whether the character stands over a missing plank. */
export function isOverGap(state: Pick<RunnerState, "distance" | "gaps">): boolean {
  const centre = state.distance + PLAYER_X;
  return state.gaps.some((g) => centre > g.start && centre < g.start + g.width);
}

export function step(state: RunnerState, dtSeconds: number, rng: () => number = Math.random): RunnerState {
  if (state.status !== "running") return state;
  const dt = Math.min(dtSeconds, 0.05);
  const distance = state.distance + runnerSpeed(state.distance) * dt;
  let velocity = state.velocity - GRAVITY * dt;
  let height = state.height + velocity * dt;
  if (height <= 0) {
    height = 0;
    velocity = 0;
  }
  const gaps = fillGaps(state.gaps, distance, rng);
  const next: RunnerState = { ...state, distance, height, velocity, gaps, score: Math.floor(distance / 10) };
  if (height === 0 && isOverGap(next)) return { ...next, status: "over" };
  return next;
}
