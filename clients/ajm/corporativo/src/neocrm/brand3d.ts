// The brand studio: a little 3D diorama for section 03 ("your brand, your language").
// A shop front with its sign and awning, a monitor and a phone showing the same app screen, a shelf of three paint cans
// (the brands), a signpost with three arrows (the languages), a painter doll with a roller and a customer doll who greets
// in the chosen language. Picking a can or an arrow repaints everything: the sign, the awning, the rug and both screens.
// Loaded on demand like office3d.ts: a browser without WebGL never downloads three.
import {
  AmbientLight,
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Color,
  ColorManagement,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

export type StudioLang = { code: string; hello: string; action: string };
export type StudioText = {
  /** the three brand names */
  names: readonly string[];
  /** words[brand][lang] = the three menu words that brand uses in that language */
  words: ReadonlyArray<ReadonlyArray<readonly string[]>>;
  langs: readonly StudioLang[];
};
export type StudioFrame = {
  /** seconds since the studio came into view (the entrance) */
  intro: number;
  /** wall-clock seconds (idle life) */
  clock: number;
  /** the pointer over the stage, -1 to 1 on both axes */
  tilt: { x: number; y: number };
  reduced: boolean;
  /** the parcel's walk through the shop: -1 = not here, 0 = at the right edge, 1 = at the left edge */
  go?: number;
};
/** where the parcel waits at one edge of the shop, in canvas px */
export type StudioSpot = { x: number; y: number; size: number };
export type Studio3d = {
  /** the parcel's entry (right) and exit (left) spots, as the camera at rest sees them */
  spots(): { enter: StudioSpot; exit: StudioSpot };
  resize(width: number, height: number): void;
  render(f: StudioFrame): void;
  /** the key of the object under a point (-1 to 1): "brand0".."brand2", "lang0".."lang2", "screen", or null */
  pick(x: number, y: number): string | null;
  /** repaint to this brand and language; `clock` starts the wipe */
  set(brand: number, lang: number, clock: number): void;
  /** hop the object with this key */
  jump(key: string, clock: number): void;
  dispose(): void;
};

type Palette = { p: number; soft: number; accent: number; on: string };
const PALETTES: readonly Palette[] = [
  { p: 0x0b6b62, soft: 0xcfe8e3, accent: 0xf2b84b, on: "#ffffff" },
  { p: 0x24324a, soft: 0xd5dbe8, accent: 0xe5a04a, on: "#ffffff" },
  { p: 0xd9731a, soft: 0xf7dfc0, accent: 0x2b1d14, on: "#1b1410" },
];
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const back = (t: number) => {
  const c1 = 1.70158;
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const WIPE = 1;
const WALL = 0xf6e4cc;

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
type Pop = { g: Object3D; delay: number; s0: number };
type State = { brand: number; lang: number };

export function buildStudio(canvas: HTMLCanvasElement, text: StudioText): Studio3d {
  ColorManagement.enabled = false;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  // clear, so the page's own paper shows through and the studio is part of the page, not a window on it
  renderer.setClearColor(0xefe6d0, 0);
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene();
  scene.add(new HemisphereLight(0xfff3df, 0xb89c78, 0.85 * Math.PI));
  scene.add(new AmbientLight(0xffffff, 0.1 * Math.PI));
  const sun = new DirectionalLight(0xfff1d6, 0.8 * Math.PI);
  sun.position.set(-5, 11, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 1, far: 40 });
  sun.shadow.bias = -0.0008;
  sun.shadow.radius = 3;
  scene.add(sun);
  const glow = new PointLight(0xffc27a, 0.5 * Math.PI, 9, 1);
  glow.position.set(0, 3.6, 0);
  scene.add(glow);
  const cam = new PerspectiveCamera(34, 1.6, 0.1, 100);
  const world = new Group();
  scene.add(world);

  const disposables: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(x: T): T => {
    disposables.push(x);
    return x;
  };
  const INK = keep(new MeshBasicMaterial({ color: 0x1b1410, side: BackSide }));
  /** materials that follow the brand: which palette field they take */
  const painted: Array<{ m: MeshStandardMaterial; field: "p" | "soft" | "accent" }> = [];
  const mat = (c: number) => keep(new MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0 }));
  function M(geo: BufferGeometry, col: number, x: number, y: number, z: number, parent: Object3D, ink = false, field?: "p" | "soft" | "accent"): Mesh {
    const m = new Mesh(geo, mat(col));
    if (field) painted.push({ m: m.material, field });
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    if (ink) {
      const o = new Mesh(geo, INK);
      o.scale.setScalar(1.05);
      m.add(o);
    }
    return m;
  }
  const cache = new Map<string, ExtrudeGeometry>();
  function rounded(w: number, h: number, d: number, r0: number) {
    const k = [w, h, d, r0].join();
    const hit = cache.get(k);
    if (hit) return hit;
    const r = Math.min(r0, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const a = w - 2 * r;
    const b = h - 2 * r;
    const s = new Shape();
    s.moveTo(-a / 2, -b / 2);
    s.lineTo(a / 2, -b / 2);
    s.lineTo(a / 2, b / 2);
    s.lineTo(-a / 2, b / 2);
    s.closePath();
    const g = keep(new ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 2, curveSegments: 2 }));
    g.center();
    cache.set(k, g);
    return g;
  }
  const B = (w: number, h: number, l: number, col: number, x: number, y: number, z: number, p: Object3D, o: { ink?: boolean; r?: number; field?: "p" | "soft" | "accent" } = {}) =>
    M(rounded(w, h, l, o.r ?? 0.05), col, x, y, z, p, o.ink ?? false, o.field);
  const cyl = (rt: number, rb: number, h: number, col: number, x: number, y: number, z: number, p: Object3D, field?: "p" | "soft" | "accent") =>
    M(keep(new CylinderGeometry(rt, rb, h, 18)), col, x, y, z, p, false, field);
  const sph = (r: number, col: number, x: number, y: number, z: number, p: Object3D, ink = false) => M(keep(new SphereGeometry(r, 16, 12)), col, x, y, z, p, ink);

  /** a canvas the scene redraws whenever the brand or language changes */
  function live(w: number, h: number, draw: Draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    const tex = keep(new CanvasTexture(c));
    tex.anisotropy = 4;
    const paint = (fn: Draw = draw) => {
      if (!g) return;
      g.clearRect(0, 0, w, h);
      fn(g, w, h);
      tex.needsUpdate = true;
    };
    return { tex, paint, w, h };
  }
  function plane(w: number, h: number, tex: CanvasTexture, x: number, y: number, z: number, p: Object3D) {
    const m = new Mesh(keep(new PlaneGeometry(w, h)), keep(new MeshBasicMaterial({ map: tex, transparent: true })));
    m.position.set(x, y, z);
    p.add(m);
    return m;
  }
  const rr = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  };
  const FONT = "'Montserrat Variable',Montserrat,'Helvetica Neue',Arial,sans-serif";

  // ---- what each canvas shows, as a pure function of (brand, language) ----
  const mono = (i: number) => (text.names[i] ?? "N").trim().split(/\s+/).pop()?.charAt(0).toUpperCase() ?? "N";
  const pal = (i: number): Palette => PALETTES[i] ?? PALETTES[0]!;
  const lng = (i: number): StudioLang => text.langs[i] ?? text.langs[0] ?? { code: "", hello: "", action: "" };
  const wordsOf = (b: number, l: number): readonly string[] => text.words[b]?.[l] ?? [];

  function paintScreen(g: CanvasRenderingContext2D, w: number, h: number, s: State, portrait: boolean): void {
    const P = pal(s.brand);
    const L = lng(s.lang);
    g.fillStyle = "#fbf7ee";
    g.fillRect(0, 0, w, h);
    const bar = portrait ? h * 0.11 : h * 0.14;
    g.fillStyle = hex(P.p);
    g.fillRect(0, 0, w, bar);
    g.fillStyle = P.on;
    g.beginPath();
    g.arc(bar * 0.75, bar / 2, bar * 0.3, 0, 7);
    g.fill();
    g.fillStyle = hex(P.p);
    g.font = `800 ${bar * 0.36}px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(mono(s.brand), bar * 0.75, bar / 2 + 2);
    g.fillStyle = P.on;
    g.textAlign = "left";
    g.font = `700 ${bar * 0.38}px ${FONT}`;
    g.fillText(text.names[s.brand] ?? "", bar * 1.3, bar / 2 + 2);
    const words = wordsOf(s.brand, s.lang);
    if (portrait) {
      g.fillStyle = "#1b1410";
      g.font = `700 ${w * 0.085}px ${FONT}`;
      g.textBaseline = "alphabetic";
      g.fillText(L.hello, w * 0.07, bar + h * 0.09, w * 0.86);
      words.forEach((word, i) => {
        const y = bar + h * 0.14 + i * h * 0.12;
        g.fillStyle = hex(P.soft);
        rr(g, w * 0.07, y, w * 0.86, h * 0.095, 16);
        g.fill();
        g.fillStyle = hex(P.p);
        g.beginPath();
        g.arc(w * 0.15, y + h * 0.0475, h * 0.022, 0, 7);
        g.fill();
        g.fillStyle = "#1b1410";
        g.font = `600 ${w * 0.075}px ${FONT}`;
        g.fillText(word, w * 0.22, y + h * 0.062, w * 0.65);
      });
      g.fillStyle = hex(P.accent);
      rr(g, w * 0.07, h * 0.86, w * 0.86, h * 0.085, 40);
      g.fill();
      g.fillStyle = P === PALETTES[2] ? "#fff" : "#1b1410";
      g.font = `700 ${w * 0.07}px ${FONT}`;
      g.textAlign = "center";
      g.fillText(L.action, w / 2, h * 0.915);
      g.textAlign = "left";
      return;
    }
    const side = w * 0.26;
    g.fillStyle = hex(P.soft);
    g.fillRect(0, bar, side, h - bar);
    words.forEach((word, i) => {
      const y = bar + h * 0.07 + i * h * 0.12;
      g.fillStyle = i === 0 ? hex(P.p) : "rgba(0,0,0,0.06)";
      rr(g, w * 0.025, y, side - w * 0.05, h * 0.09, 14);
      g.fill();
      g.fillStyle = i === 0 ? P.on : "#1b1410";
      g.font = `600 ${h * 0.05}px ${FONT}`;
      g.textBaseline = "middle";
      g.fillText(word, w * 0.045, y + h * 0.047, side - w * 0.08);
    });
    g.textBaseline = "alphabetic";
    g.fillStyle = "#1b1410";
    g.font = `700 ${h * 0.085}px ${FONT}`;
    g.fillText(L.hello, side + w * 0.04, bar + h * 0.16, w - side - w * 0.08);
    for (let i = 0; i < 3; i++) {
      const y = bar + h * 0.24 + i * h * 0.1;
      g.fillStyle = "#e6ddc9";
      rr(g, side + w * 0.04, y, (w - side - w * 0.08) * (i === 2 ? 0.55 : 1), h * 0.055, 12);
      g.fill();
      g.fillStyle = hex(i === 0 ? P.p : P.accent);
      rr(g, side + w * 0.04, y, w * 0.06, h * 0.055, 12);
      g.fill();
    }
    g.fillStyle = hex(P.p);
    rr(g, side + w * 0.04, h * 0.82, w * 0.22, h * 0.09, 40);
    g.fill();
    g.fillStyle = P.on;
    g.font = `700 ${h * 0.045}px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(L.action, side + w * 0.15, h * 0.865);
    g.textAlign = "left";
  }
  /** the old screen with the new one wiped over it from the left */
  const wipe = (paint: (g: CanvasRenderingContext2D, w: number, h: number, s: State) => void, from: State, to: State, u: number): Draw => (g, w, h) => {
    paint(g, w, h, from);
    if (u <= 0) return;
    g.save();
    g.beginPath();
    g.rect(0, 0, w * u, h);
    g.clip();
    paint(g, w, h, to);
    g.restore();
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.fillRect(w * u - 3, 0, 6, h);
  };

  const monitor = live(1024, 640, () => undefined);
  const phone = live(420, 800, () => undefined);
  const signTex = live(1024, 230, () => undefined);
  const bubble = live(512, 200, () => undefined);
  const arrows = [0, 1, 2].map(() => live(256, 96, () => undefined));

  function paintSign(g: CanvasRenderingContext2D, w: number, h: number, s: State): void {
    const P = pal(s.brand);
    g.fillStyle = hex(P.p);
    rr(g, 0, 0, w, h, 36);
    g.fill();
    g.fillStyle = P.on;
    g.beginPath();
    g.arc(130, h / 2, 76, 0, 7);
    g.fill();
    g.fillStyle = hex(P.p);
    g.font = `800 96px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(mono(s.brand), 130, h / 2 + 6);
    g.fillStyle = P.on;
    g.textAlign = "left";
    g.font = `800 92px ${FONT}`;
    g.fillText(text.names[s.brand] ?? "", 250, h / 2 - 6, w - 290);
  }
  function paintBubble(g: CanvasRenderingContext2D, w: number, h: number, s: State): void {
    g.fillStyle = "#1b1410";
    rr(g, 0, 0, w, h - 34, 40);
    g.fill();
    g.beginPath();
    g.moveTo(70, h - 36);
    g.lineTo(60, h - 2);
    g.lineTo(120, h - 36);
    g.fill();
    g.fillStyle = "#fffdf6";
    rr(g, 6, 6, w - 12, h - 46, 36);
    g.fill();
    g.fillStyle = "#1b1410";
    g.font = `700 50px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(lng(s.lang).hello, w / 2, (h - 34) / 2, w - 50);
  }
  function paintArrow(g: CanvasRenderingContext2D, w: number, h: number, on: boolean, s: State, code: string): void {
    const P = pal(s.brand);
    g.fillStyle = on ? hex(P.p) : "#fffdf6";
    g.beginPath();
    g.moveTo(8, 8);
    g.lineTo(w - 50, 8);
    g.lineTo(w - 8, h / 2);
    g.lineTo(w - 50, h - 8);
    g.lineTo(8, h - 8);
    g.closePath();
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = "#1b1410";
    g.stroke();
    g.fillStyle = on ? P.on : "#1b1410";
    g.font = `800 56px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(code, (w - 40) / 2, h / 2 + 3);
  }

  let cur: State = { brand: 0, lang: 0 };
  let from: State = cur;
  let wipeAt = -10;
  let lastU = -1;
  const redraw = (u: number) => {
    monitor.paint(wipe((g, w, h, s) => paintScreen(g, w, h, s, false), from, cur, u));
    phone.paint(wipe((g, w, h, s) => paintScreen(g, w, h, s, true), from, cur, u));
    signTex.paint(wipe(paintSign, from, cur, u));
    bubble.paint(wipe(paintBubble, from, cur, u));
    arrows.forEach((a, i) => a.paint((g, w, h) => paintArrow(g, w, h, i === cur.lang, cur, lng(i).code)));
  };

  const pops: Pop[] = [];
  const reg = <T extends Object3D>(g: T, key: string | null, delay: number) => {
    if (key) g.userData["key"] = key;
    pops.push({ g, delay, s0: g.scale.x });
    world.add(g);
    return g;
  };

  // ---- shell: plate, boards, back wall, rug ----
  const base = new Group();
  B(11.4, 0.3, 8.2, 0xf1dcc0, 0, -0.15, 0.2, base, { r: 0.1 });
  for (let i = 0; i < 14; i++) B(10.8, 0.06, 0.5, i % 2 ? 0xe9c89b : 0xf0d4aa, 0, 0.02, -3.4 + i * 0.52, base, { r: 0.02 });
  reg(base, null, 0);
  const wall = new Group();
  B(10.8, 4.4, 0.3, WALL, 0, 2.2, -3.7, wall, { r: 0.03 });
  B(10.8, 0.9, 0.14, 0xd8b88c, 0, 0.45, -3.52, wall, { r: 0.02 });
  B(10.8, 0.08, 0.18, 0xc9a574, 0, 0.92, -3.5, wall, { r: 0.02 });
  reg(wall, null, 0.2);
  const rug = new Group();
  B(5.6, 0.07, 3.0, 0xcfe8e3, 0, 0.06, 1.1, rug, { r: 0.02, field: "soft" });
  B(4.7, 0.06, 2.1, 0xfaf3e3, 0, 0.07, 1.1, rug, { r: 0.02 });
  reg(rug, null, 0.4);

  // ---- the sign over the shop, with its awning ----
  const sign = new Group();
  B(6.2, 1.3, 0.22, 0x1b1410, 0, 0, 0, sign, { r: 0.08 });
  plane(5.9, 1.05, signTex.tex, 0, 0, 0.125, sign);
  for (const x of [-2.6, 2.6]) cyl(0.04, 0.04, 0.9, 0x1b1410, x, 1.05, -0.05, sign);
  sign.position.set(0, 4.95, -3.45);
  reg(sign, "screen", 2.4);
  const awning = new Group();
  for (let i = 0; i < 9; i++) B(0.74, 0.1, 1.7, i % 2 ? 0xfffaf0 : 0xd9731a, -2.96 + i * 0.74, 0, 0, awning, { r: 0.04, field: i % 2 ? undefined : "p" });
  for (let i = 0; i < 9; i++) B(0.74, 0.28, 0.08, i % 2 ? 0xfffaf0 : 0xd9731a, -2.96 + i * 0.74, -0.16, 0.86, awning, { r: 0.03, field: i % 2 ? undefined : "p" });
  awning.rotation.x = 0.42;
  awning.position.set(0, 3.55, -2.6);
  reg(awning, "screen", 2.8);

  // ---- desk with the monitor and the phone ----
  const desk = new Group();
  B(5.2, 0.14, 1.5, 0x9a6b3f, 0, 1.0, 0, desk, { r: 0.04 });
  for (const [lx, lz] of [[-2.4, -0.6], [2.4, -0.6], [-2.4, 0.6], [2.4, 0.6]] as const) cyl(0.07, 0.07, 1.0, 0x6b4a2b, lx, 0.5, lz, desk);
  B(2.9, 1.85, 0.16, 0x1b1410, -0.5, 2.15, -0.35, desk, { r: 0.06 });
  plane(2.7, 1.69, monitor.tex, -0.5, 2.15, -0.26, desk);
  B(0.18, 0.3, 0.18, 0x1b1410, -0.5, 1.2, -0.35, desk, { r: 0.04 });
  B(0.8, 0.06, 0.36, 0x1b1410, -0.5, 1.1, -0.35, desk, { r: 0.03 });
  desk.position.set(-0.2, 0, -2.3);
  reg(desk, "screen", 0.8);
  const ph = new Group();
  B(1.0, 1.9, 0.12, 0x1b1410, 0, 0, 0, ph, { r: 0.12 });
  plane(0.88, 1.68, phone.tex, 0, 0, 0.07, ph);
  ph.position.set(2.1, 2.15, -1.55);
  ph.rotation.set(-0.08, -0.4, 0.05);
  reg(ph, "screen", 1.2);

  // ---- the shelf of paint cans: the brands ----
  const shelf = new Group();
  B(2.8, 0.12, 0.8, 0x9a6b3f, 0, 0, 0, shelf, { r: 0.03 });
  for (const x of [-1.2, 1.2]) B(0.1, 0.9, 0.7, 0x6b4a2b, x, -0.5, 0, shelf, { r: 0.02 });
  shelf.position.set(-4.0, 2.0, -3.1);
  reg(shelf, null, 1.6);
  const cans: Group[] = [];
  PALETTES.forEach((P, i) => {
    const can = new Group();
    cyl(0.34, 0.34, 0.56, 0xe9e2d2, 0, 0.28, 0, can);
    cyl(0.36, 0.36, 0.1, 0x9aa3ad, 0, 0.58, 0, can);
    cyl(0.35, 0.35, 0.16, P.p, 0, 0.3, 0, can);
    cyl(0.28, 0.28, 0.06, P.p, 0, 0.64, 0, can);
    can.position.set(-4.9 + i * 0.9, 2.06, -3.05);
    can.userData["key"] = `brand${i}`;
    cans.push(can);
    reg(can, `brand${i}`, 1.8 + i * 0.15);
  });
  const ring = M(keep(new CylinderGeometry(0.5, 0.5, 0.04, 28)), 0xffffff, 0, 2.04, -3.05, world);
  ring.position.x = -4.0 - 0.9;
  ring.material = keep(new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  ring.castShadow = false;
  const bucket = new Group();
  cyl(0.5, 0.42, 0.7, 0xc9c2b0, 0, 0.35, 0, bucket);
  cyl(0.46, 0.46, 0.05, 0xd9731a, 0, 0.69, 0, bucket, "p");
  B(0.05, 0.4, 0.05, 0x1b1410, 0.5, 0.9, 0, bucket, { r: 0.015 });
  bucket.position.set(-4.4, 0.02, -1.6);
  reg(bucket, "brand0", 1.5);

  // ---- the signpost: the languages ----
  const post = new Group();
  cyl(0.09, 0.11, 3.4, 0x6b4a2b, 0, 1.7, 0, post);
  sph(0.16, 0xf2b84b, 0, 3.45, 0, post);
  const arrowMeshes: Mesh[] = [];
  arrows.forEach((a, i) => {
    const g = new Group();
    const board = B(1.55, 0.58, 0.08, 0xfffdf6, 0, 0, 0, g, { r: 0.03 });
    board.visible = false;
    plane(1.55, 0.58, a.tex, 0, 0, 0.05, g);
    g.position.set(0.7, 2.85 - i * 0.7, 0.05);
    g.rotation.y = i % 2 ? -0.18 : 0.12;
    g.userData["key"] = `lang${i}`;
    g.children.forEach((c) => (c.userData["key"] = `lang${i}`));
    post.add(g);
    arrowMeshes.push(board);
  });
  post.position.set(4.6, 0.02, -0.2);
  reg(post, null, 2.0);

  // ---- little dolls ----
  type Doll = { root: Group; armR: Group; armL: Group };
  function doll(shirt: number, skin: number, hair: number, apron?: "p"): Doll {
    const root = new Group();
    for (const x of [-0.14, 0.14]) cyl(0.1, 0.11, 0.5, 0x3a4468, x, 0.28, 0, root);
    B(0.62, 0.74, 0.42, shirt, 0, 0.88, 0, root, { ink: true, r: 0.14 });
    if (apron) B(0.5, 0.5, 0.06, 0xd9731a, 0, 0.8, 0.22, root, { r: 0.04, field: apron });
    sph(0.34, skin, 0, 1.56, 0, root, true);
    const cap = sph(0.35, hair, 0, 1.66, -0.04, root);
    cap.scale.set(1, 0.7, 1);
    for (const x of [-0.12, 0.12]) sph(0.045, 0x1b1410, x, 1.56, 0.31, root);
    const mkArm = (x: number) => {
      const a = new Group();
      cyl(0.075, 0.075, 0.55, skin, 0, -0.25, 0, a);
      a.position.set(x, 1.15, 0);
      root.add(a);
      return a;
    };
    return { root, armR: mkArm(0.4), armL: mkArm(-0.4) };
  }
  const painter = doll(0xfff6e0, 0xd9a273, 0x2b1d14, "p");
  const roller = new Group();
  B(0.06, 0.5, 0.06, 0x6b4a2b, 0, 0.2, 0, roller, { r: 0.02 });
  const rollerHead = cyl(0.12, 0.12, 0.55, 0xd9731a, 0, 0.5, 0, roller, "p");
  rollerHead.rotation.z = Math.PI / 2;
  roller.position.set(0, -0.5, 0.05);
  painter.armR.add(roller);
  painter.root.scale.setScalar(1.35);
  painter.root.position.set(-2.5, 0.05, -0.2);
  painter.root.rotation.y = 0.5;
  reg(painter.root, "painter", 2.2);
  const marta = doll(0x1f9d8f, 0xf3c9a0, 0xb5441f);
  marta.root.scale.setScalar(1.35);
  marta.root.position.set(2.7, 0.05, 0.9);
  marta.root.rotation.y = -0.5;
  reg(marta.root, "marta", 2.4);
  const bub = plane(2.4, 0.94, bubble.tex, 0, 0, 0, world);
  bub.position.set(3.3, 4.1, 1.4);
  const plant = (x: number, z: number, s: number) => {
    const g = new Group();
    cyl(0.3, 0.22, 0.4, 0xc9544a, 0, 0.2, 0, g);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      const l = sph(0.22, i % 2 ? 0x3f9a58 : 0x58b36e, Math.cos(a) * 0.14, 0.7 + (i % 3) * 0.14, Math.sin(a) * 0.14, g);
      l.scale.set(0.7, 1.4, 0.7);
      l.rotation.z = Math.cos(a) * 0.4;
      l.rotation.x = -Math.sin(a) * 0.4;
    }
    g.position.set(x, 0.02, z);
    g.scale.setScalar(s);
    g.userData["key"] = "plant";
    reg(g, "plant", 2.6);
  };
  plant(-4.8, 1.2, 1.2);
  plant(4.7, -2.8, 1.1);

  // ---- state, clock, picking ----
  const ray = new Raycaster();
  const hops = new Map<string, number>();
  let width = 1;
  let height = 1;
  const tmp = new Color();
  const recolor = (u: number) => {
    const a = pal(from.brand);
    const b = pal(cur.brand);
    for (const { m, field } of painted) m.color.copy(tmp.setHex(a[field]).lerp(new Color(b[field]), u));
  };
  recolor(1);
  redraw(1);

  // ---- the parcel: a twin of the page's parcel, it walks in from the right and out by the left ----
  const parcel = new Group();
  const PH = 0.66;
  const PY = PH / 2;
  const KX = 7.2;
  const KY = 0.36;
  const KZ = 3.4;
  const KS = 1.25;
  B(0.95, PH, 0.7, 0xffc9a8, 0, 0, 0, parcel, { ink: true, r: 0.05 });
  B(0.99, 0.03, 0.15, 0xbfe6d8, 0, PY + 0.01, 0, parcel, { r: 0.01 });
  B(0.05, PH + 0.02, 0.74, 0x0b6b62, -0.22, 0, 0, parcel, { r: 0.01 });
  B(0.36, 0.24, 0.015, 0xffe58a, 0.22, 0.02, 0.36, parcel, { r: 0.01 });
  parcel.scale.setScalar(KS);
  parcel.visible = false;
  world.add(parcel);
  const spot = (c: PerspectiveCamera, x: number): StudioSpot => {
    const wp = new Vector3(x, KY, KZ);
    const right = new Vector3().setFromMatrixColumn(c.matrixWorld, 0);
    const a = wp.clone().project(c);
    const b = wp.clone().addScaledVector(right, 0.95 * KS * 0.5).project(c);
    return { x: (a.x * 0.5 + 0.5) * width, y: (-a.y * 0.5 + 0.5) * height, size: Math.abs(b.x - a.x) * 0.5 * width * 2 };
  };
  const aim = (c: PerspectiveCamera, ox: number, oy: number) => {
    const aspect = width / height;
    const D = 14.5 * clamp(1.6 / aspect, 1, 2.3);
    c.position.set(ox, 4.6 + oy, 1.2 + D * 0.97);
    c.lookAt(0, 2.5, -0.4);
    c.updateMatrixWorld();
  };

  function render(f: StudioFrame): void {
    const go = f.go ?? -1;
    parcel.visible = go >= 0 && go <= 1;
    if (parcel.visible) {
      const e = go * go * (3 - 2 * go);
      const bounce = Math.abs(Math.sin(go * Math.PI * 9));
      parcel.position.set(KX - 2 * KX * e, KY + bounce * 0.45, KZ);
      parcel.rotation.set(0, 0, Math.sin(go * Math.PI * 9) * 0.12);
    }
    const u = f.reduced ? 1 : clamp((f.clock - wipeAt) / WIPE);
    const eased = u * u * (3 - 2 * u);
    if (u !== lastU) {
      redraw(eased >= 1 ? 1 : eased);
      recolor(eased);
      lastU = u;
    }
    const swing = u < 1 ? Math.sin(u * Math.PI * 4) : 0;
    const t = f.clock;
    for (const p of pops) {
      const k = f.reduced ? 1 : clamp((f.intro - p.delay) / 0.7);
      const s = k <= 0 ? 0.0001 : Math.max(0.0001, back(k));
      p.g.scale.setScalar(p.s0 * s);
      const hopAt = hops.get(String(p.g.userData["key"] ?? ""));
      if (hopAt !== undefined && t - hopAt < 0.6) p.g.scale.multiplyScalar(1 + Math.sin(((t - hopAt) / 0.6) * Math.PI) * 0.12);
    }
    // idle life: the dolls breathe, the phone floats, the painter rolls while the screen is wiped
    painter.armR.rotation.x = -1.9 + swing * 0.7 + Math.sin(t * 1.4) * 0.05;
    painter.armR.rotation.z = -0.3 + swing * 0.25;
    painter.armL.rotation.x = Math.sin(t * 1.4) * 0.06;
    painter.root.position.y = 0.05 + (u < 1 ? Math.abs(Math.sin(u * Math.PI * 6)) * 0.1 : 0);
    marta.root.position.y = 0.05 + Math.abs(Math.sin(t * 2.2)) * 0.05 + (u < 1 ? Math.abs(Math.sin(u * Math.PI * 3)) * 0.2 : 0);
    marta.armR.rotation.z = 0.2 + Math.sin(t * 3) * 0.06 + (u < 1 ? -1.4 : 0);
    ph.position.y = 2.15 + Math.sin(t * 1.3) * 0.06;
    ph.rotation.y = -0.4 + Math.sin(t * 0.7) * 0.05;
    sign.rotation.z = Math.sin(t * 0.9) * 0.008;
    bub.position.y = 4.1 + Math.sin(t * 1.6) * 0.05;
    bub.scale.setScalar(Math.max(0.0001, f.reduced ? 1 : clamp((f.intro - 3) / 0.5)) * (1 + Math.sin(Math.min(1, u) * Math.PI) * 0.06));
    ring.position.x = -4.9 + cur.brand * 0.9;
    ring.position.z = -3.05;
    ring.rotation.y = t;
    for (let i = 0; i < 3; i++) {
      const can = cans[i];
      if (can) can.position.y = 2.06 + (i === cur.brand ? 0.09 + Math.sin(t * 2.4) * 0.03 : 0);
    }
    arrowMeshes.forEach((m, i) => {
      const g = m.parent;
      if (g) g.scale.setScalar(i === cur.lang ? 1.1 : 1);
    });

    // the camera leans a little toward the pointer; it never turns all the way round
    aim(cam, f.tilt.x * 1.6, f.tilt.y * 0.5);
    renderer.render(scene, cam);
  }

  return {
    spots() {
      const c = cam.clone();
      aim(c, 0, 0);
      return { enter: spot(c, KX), exit: spot(c, -KX) };
    },
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setSize(width, height, false);
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
    },
    render,
    pick(nx, ny) {
      ray.setFromCamera(new Vector2(nx, ny), cam);
      const hit = ray.intersectObjects([...world.children, ...arrowMeshes.map((m) => m.parent as Object3D)], true)[0];
      let o: Object3D | null = hit?.object ?? null;
      while (o && typeof o.userData["key"] !== "string") o = o.parent;
      const key = o ? (o.userData["key"] as string) : "";
      return key || null;
    },
    set(brand, lang, clock) {
      if (brand === cur.brand && lang === cur.lang) return;
      from = cur;
      cur = { brand, lang };
      wipeAt = clock;
      lastU = -1;
    },
    jump(key, clock) {
      hops.set(key, clock);
    },
    dispose() {
      for (const d of disposables) d.dispose();
      renderer.dispose();
    },
  };
}
