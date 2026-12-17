/** JS twin of the --menu-* CSS tokens (apps/pwa theme.scss), for motion-driven transitions.
 *  motionSystem.spec.ts fails when the two drift apart. */
export const MOTION = {
  durationIn: 0.42,
  durationOut: 0.18,
  easeOut: [0.22, 1, 0.36, 1],
  /** Overshoot of the soft spring, the twin of --menu-spring. */
  bounce: 0.2,
  /** How small a surface starts when it grows from its button. */
  fromScale: 0.6,
  /** How small it is when it is gone. */
  toScale: 0.9,
} as const;
