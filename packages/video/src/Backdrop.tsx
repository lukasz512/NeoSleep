import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { c } from "./theme";

const STARS = 90;

/** Deep teal night sky: drifting aurora blobs plus twinkling stars. Deterministic (seeded). */
export const Backdrop = ({ intensity = 1 }: { intensity?: number }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = frame / 30;

  return (
    <AbsoluteFill style={{ backgroundColor: c.bg, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: width * 0.9,
          height: width * 0.9,
          left: width * (0.05 + 0.08 * Math.sin(t * 0.5)),
          top: height * (-0.25 + 0.06 * Math.cos(t * 0.4)),
          borderRadius: "50%",
          background: `radial-gradient(circle, ${c.teal}66 0%, transparent 65%)`,
          filter: "blur(40px)",
          opacity: 0.55 * intensity,
        }}
      />
      <div
        style={{
          position: "absolute",
          width: width * 0.7,
          height: width * 0.7,
          right: width * (-0.15 + 0.07 * Math.cos(t * 0.35)),
          bottom: height * (-0.3 + 0.05 * Math.sin(t * 0.6)),
          borderRadius: "50%",
          background: `radial-gradient(circle, ${c.mint}55 0%, transparent 65%)`,
          filter: "blur(50px)",
          opacity: 0.35 * intensity,
        }}
      />
      {Array.from({ length: STARS }).map((_, i) => {
        const x = random(`x${i}`) * width;
        const baseY = random(`y${i}`) * height;
        const y = (baseY - t * (4 + random(`s${i}`) * 10) + height) % height;
        const size = 1.5 + random(`z${i}`) * 3;
        const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(t * (0.6 + random(`t${i}`)) + i));
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: size,
              height: size,
              borderRadius: "50%",
              background: c.white,
              opacity: twinkle * 0.7 * intensity,
              boxShadow: `0 0 ${size * 3}px ${c.mint}`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
