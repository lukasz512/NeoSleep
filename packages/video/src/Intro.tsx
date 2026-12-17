import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { brandColors } from "../../brand/colors";

export const INTRO_FPS = 30;
export const INTRO_DURATION = 150;

export const Intro = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoIn = spring({ frame, fps, config: { damping: 200 } });
  const glow = interpolate(frame, [0, INTRO_DURATION], [0.2, 0.6], { extrapolateRight: "clamp" });
  const fadeOut = interpolate(frame, [INTRO_DURATION - 15, INTRO_DURATION], [1, 0], {
    extrapolateLeft: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: brandColors.primaryDark,
        justifyContent: "center",
        alignItems: "center",
        opacity: fadeOut,
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 900,
          height: 900,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${brandColors.primaryOnDark} 0%, transparent 70%)`,
          opacity: glow,
          transform: `scale(${0.8 + logoIn * 0.4})`,
        }}
      />
      <Img
        src={staticFile("logo.svg")}
        style={{
          width: 640,
          opacity: logoIn,
          transform: `translateY(${(1 - logoIn) * 40}px)`,
        }}
      />
    </AbsoluteFill>
  );
};
