import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop } from "./Backdrop";
import { c, fontFamily } from "./theme";

/** Weekly apnea-hypopnea index (events per hour) of an example patient on therapy. */
const AHI = [34, 31, 27, 22, 17, 12, 9, 7, 5, 4, 3, 3];
const W = 1100;
const H = 520;
const MAX = 40;

const x = (i: number) => (i / (AHI.length - 1)) * W;
const y = (v: number) => H - (v / MAX) * H;

const severity = (v: number) => (v >= 30 ? "Severe" : v >= 15 ? "Moderate" : v >= 5 ? "Mild" : "Normal");
const color = (v: number) => (v >= 30 ? c.alert : v >= 15 ? c.warn : v >= 5 ? "#E8D44D" : c.teal);

export const AhuScene = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const words = ["Diagnose.", "Treat.", "Follow."];
  const draw = interpolate(frame, [40, 140], [0, 1], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const idx = draw * (AHI.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.min(AHI.length - 1, lo + 1);
  const value = AHI[lo] + (AHI[hi] - AHI[lo]) * (idx - lo);
  const line = AHI.map((v, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(v)}`).join(" ");
  const area = `${line} L${W},${H} L0,${H} Z`;
  const done = spring({ frame: frame - 140, fps, config: { damping: 12 } });

  return (
    <AbsoluteFill>
      <Backdrop intensity={0.7} />
      <AbsoluteFill style={{ fontFamily, color: c.white, padding: "90px 140px", flexDirection: "row", alignItems: "center", gap: 100 }}>
        <div style={{ width: 560 }}>
          {words.map((w, i) => {
            const p = spring({ frame: frame - i * 10, fps, config: { damping: 18, stiffness: 110 } });
            return (
              <div key={w} style={{ overflow: "hidden", height: 118 }}>
                <div
                  style={{
                    fontSize: 104,
                    fontWeight: 800,
                    letterSpacing: "-0.03em",
                    transform: `translateY(${(1 - p) * 120}%)`,
                    color: i === 1 ? c.teal : c.white,
                  }}
                >
                  {w}
                </div>
              </div>
            );
          })}
          <div style={{ marginTop: 28, fontSize: 30, color: c.mint, opacity: interpolate(frame, [30, 50], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
            Every step of sleep apnea care, in one place.
          </div>
        </div>

        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 24, marginBottom: 16 }}>
            <div style={{ fontSize: 190, fontWeight: 800, lineHeight: 1, color: color(value), fontVariantNumeric: "tabular-nums" }}>
              {Math.round(value)}
            </div>
            <div style={{ fontSize: 30, color: c.mint }}>events / hour</div>
            <div
              style={{
                marginLeft: "auto",
                padding: "10px 26px",
                borderRadius: 999,
                fontSize: 30,
                fontWeight: 600,
                background: `${color(value)}33`,
                color: color(value),
                border: `2px solid ${color(value)}`,
                transform: `scale(${1 + (Math.round(value) <= 4 ? (1 - done) * 0 + done * 0.08 : 0)})`,
              }}
            >
              {severity(value)}
            </div>
          </div>
          <svg viewBox={`-60 -20 ${W + 100} ${H + 70}`} width="100%" style={{ overflow: "visible" }}>
            <defs>
              <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={c.teal} stopOpacity="0.45" />
                <stop offset="1" stopColor={c.teal} stopOpacity="0" />
              </linearGradient>
              <clipPath id="reveal">
                <rect x="0" y="-20" width={W * draw} height={H + 40} />
              </clipPath>
            </defs>
            {[5, 15, 30].map((t) => (
              <g key={t}>
                <line x1="0" x2={W} y1={y(t)} y2={y(t)} stroke={c.white} strokeOpacity="0.18" strokeDasharray="6 10" />
                <text x="-14" y={y(t) + 8} textAnchor="end" fill={c.mint} fontSize="22" opacity="0.8">
                  {t}
                </text>
              </g>
            ))}
            <g clipPath="url(#reveal)">
              <path d={area} fill="url(#fill)" />
              <path d={line} fill="none" stroke={c.teal} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" />
            </g>
            <circle cx={W * draw} cy={y(value)} r="12" fill={color(value)} />
            <circle cx={W * draw} cy={y(value)} r={12 + 22 * (1 - done)} fill="none" stroke={color(value)} strokeOpacity={0.6 * done} />
            <text x="0" y={H + 48} fill={c.mint} fontSize="24" opacity="0.8">
              Week 1
            </text>
            <text x={W} y={H + 48} fill={c.mint} fontSize="24" textAnchor="end" opacity="0.8">
              Week 12
            </text>
          </svg>
          <div style={{ marginTop: 6, fontSize: 22, color: c.mint, opacity: 0.7 }}>Example patient, illustrative data</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
