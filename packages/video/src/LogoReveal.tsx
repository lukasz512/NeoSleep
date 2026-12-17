import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop } from "./Backdrop";
import { LOGO_PATHS, LOGO_VIEWBOX } from "./logoPaths";
import { c, fontFamily } from "./theme";

/** Reading order of the wordmark: N E (icon = the O) S L E E P. Indices into LOGO_PATHS. */
const ORDER = [0, 1, "icon", 2, 3, 4, 5, 6] as const;
const ICON_CX = 284;
const ICON_CY = 118;

export const LogoReveal = ({ tagline }: { tagline?: string }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();

  const logoWidth = Math.min(width * 0.62, 1300);
  const iconIn = spring({ frame: frame - 6, fps, config: { damping: 14, stiffness: 90 } });
  const ringT = interpolate(frame, [14, 60], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const sweepX = interpolate(frame, [70, 120], [100, 640], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const push = interpolate(frame, [0, 150], [1.0, 1.08], { extrapolateRight: "clamp" });
  const glow = 0.5 + 0.5 * Math.sin(frame / 12);
  const tag = spring({ frame: frame - 95, fps, config: { damping: 200 } });

  const letter = (i: number) => {
    const slot = ORDER.indexOf(i as never);
    const p = spring({ frame: frame - (22 + slot * 4), fps, config: { damping: 16, stiffness: 120 } });
    return p;
  };

  return (
    <AbsoluteFill>
      <Backdrop />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", transform: `scale(${push})` }}>
        <svg viewBox={LOGO_VIEWBOX} width={logoWidth} style={{ overflow: "visible" }}>
          <defs>
            <linearGradient id="sweep" gradientUnits="userSpaceOnUse" x1={sweepX - 90} y1="0" x2={sweepX + 90} y2="0">
              <stop offset="0" stopColor={c.white} />
              <stop offset="0.5" stopColor={c.mint} />
              <stop offset="1" stopColor={c.white} />
            </linearGradient>
            <filter id="softGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
          </defs>
          {/* shockwave rings from the icon */}
          {[0, 1].map((k) => {
            const tt = Math.max(0, ringT - k * 0.18);
            return (
              <circle
                key={k}
                cx={ICON_CX}
                cy={ICON_CY}
                r={20 + tt * 360}
                fill="none"
                stroke={c.teal}
                strokeWidth={2.5 * (1 - tt)}
                opacity={(1 - tt) * 0.8}
              />
            );
          })}
          {/* icon glow */}
          <g opacity={iconIn * (0.5 + 0.4 * glow)} filter="url(#softGlow)">
            <path d={LOGO_PATHS[7].d} fill={c.teal} />
          </g>
          {/* icon (the O): spins and settles */}
          <g
            transform={`translate(${ICON_CX} ${ICON_CY}) rotate(${(1 - iconIn) * -200}) scale(${0.3 + 0.7 * iconIn}) translate(${-ICON_CX} ${-ICON_CY})`}
            opacity={Math.min(1, iconIn * 1.5)}
          >
            <path d={LOGO_PATHS[7].d} fill={c.logoTeal} />
            <path d={LOGO_PATHS[8].d} fill={c.white} />
          </g>
          {/* letters rise in with blur */}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const p = letter(i);
            return (
              <path
                key={i}
                d={LOGO_PATHS[i].d}
                fill="url(#sweep)"
                opacity={p}
                transform={`translate(0 ${(1 - p) * 26})`}
                style={{ filter: `blur(${(1 - p) * 8}px)` }}
              />
            );
          })}
        </svg>
        {tagline ? (
          <div
            style={{
              position: "absolute",
              top: "58%",
              fontFamily,
              fontWeight: 400,
              fontSize: Math.round(width * 0.02),
              letterSpacing: "0.5em",
              textTransform: "uppercase",
              color: c.mint,
              opacity: tag,
              transform: `translateY(${(1 - tag) * 16}px)`,
            }}
          >
            {tagline}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
