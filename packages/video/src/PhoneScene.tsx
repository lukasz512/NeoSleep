import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop } from "./Backdrop";
import { c, fontFamily } from "./theme";

/** Demo rows: example patients, illustrative only. */
const ROWS = [
  { name: "Maria G.", note: "Sleep study uploaded", chip: "Study", tone: c.logoTeal },
  { name: "Carlos R.", note: "CPAP therapy active", chip: "On therapy", tone: "#2F80ED" },
  { name: "Ana L.", note: "Follow-up due Friday", chip: "Follow-up", tone: c.warn },
  { name: "Jorge M.", note: "Device order sent", chip: "Order", tone: "#8E6CEF" },
];

const CALLOUTS = [
  { title: "Sleep studies, tracked", body: "From referral to result, nothing slips." },
  { title: "Orders in one tap", body: "Devices and supplies go straight to the partner." },
  { title: "Adherence in view", body: "See who needs a call before they drop off." },
];

const Phone = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 20, stiffness: 70 } });
  const rotY = interpolate(frame, [0, 200], [-32, 14], { extrapolateRight: "clamp" });
  const float = Math.sin(frame / 22) * 10;
  const toast = spring({ frame: frame - 90, fps, config: { damping: 13, stiffness: 120 } });

  return (
    <div style={{ perspective: 2200, width: 440, height: 900 }}>
      <div
        style={{
          width: 440,
          height: 900,
          borderRadius: 70,
          background: "#0b0f10",
          padding: 14,
          boxShadow: `0 60px 140px #00000099, 0 0 120px ${c.teal}44, inset 0 0 0 3px #2a3436`,
          transform: `translateY(${(1 - enter) * 260 + float}px) rotateY(${rotY}deg) rotateX(6deg) scale(${0.8 + 0.2 * enter})`,
          transformStyle: "preserve-3d",
          opacity: enter,
        }}
      >
        <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 58, background: "#F4F8F7", overflow: "hidden", fontFamily }}>
          <div style={{ padding: "70px 30px 20px", background: c.logoTeal, color: c.white }}>
            <div style={{ fontSize: 40, fontWeight: 800 }}>Patients</div>
            <div style={{ marginTop: 14, height: 52, borderRadius: 16, background: "#ffffff33" }} />
          </div>
          <div style={{ padding: "22px 22px", display: "flex", flexDirection: "column", gap: 16 }}>
            {ROWS.map((r, i) => {
              const p = spring({ frame: frame - 30 - i * 9, fps, config: { damping: 16, stiffness: 110 } });
              return (
                <div
                  key={r.name}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    padding: "18px 18px",
                    borderRadius: 22,
                    background: c.white,
                    boxShadow: "0 8px 24px #0b1f1d14",
                    opacity: p,
                    transform: `translateX(${(1 - p) * 120}px)`,
                  }}
                >
                  <div style={{ width: 60, height: 60, borderRadius: "50%", background: `${r.tone}22`, color: r.tone, display: "grid", placeItems: "center", fontWeight: 800, fontSize: 24 }}>
                    {r.name[0]}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 25, color: c.ink }}>{r.name}</div>
                    <div style={{ fontSize: 19, color: "#5b6e6b" }}>{r.note}</div>
                  </div>
                  <div style={{ padding: "6px 14px", borderRadius: 999, background: `${r.tone}1f`, color: r.tone, fontSize: 17, fontWeight: 600 }}>{r.chip}</div>
                </div>
              );
            })}
          </div>
          <div
            style={{
              position: "absolute",
              left: 22,
              right: 22,
              top: 24 + (1 - toast) * -140,
              padding: "20px 22px",
              borderRadius: 22,
              background: c.bg,
              color: c.white,
              fontSize: 22,
              fontWeight: 600,
              boxShadow: `0 20px 50px #00000066, 0 0 0 2px ${c.teal}`,
              opacity: toast,
            }}
          >
            New sleep study result
            <div style={{ fontWeight: 400, fontSize: 18, color: c.mint, marginTop: 4 }}>Maria G. is ready for review</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PhoneScene = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Backdrop intensity={0.8} />
      <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 150, fontFamily }}>
        <Phone />
        <div style={{ width: 640, display: "flex", flexDirection: "column", gap: 44 }}>
          {CALLOUTS.map((t, i) => {
            const p = spring({ frame: frame - 50 - i * 22, fps, config: { damping: 18, stiffness: 100 } });
            return (
              <div key={t.title} style={{ opacity: p, transform: `translateX(${(1 - p) * 80}px)`, display: "flex", gap: 26, alignItems: "flex-start" }}>
                <div style={{ width: 14, alignSelf: "stretch", borderRadius: 7, background: `linear-gradient(${c.teal}, ${c.mint})`, transform: `scaleY(${p})`, transformOrigin: "top" }} />
                <div>
                  <div style={{ fontSize: 50, fontWeight: 800, color: c.white, letterSpacing: "-0.02em" }}>{t.title}</div>
                  <div style={{ fontSize: 28, color: c.mint, marginTop: 6 }}>{t.body}</div>
                </div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
