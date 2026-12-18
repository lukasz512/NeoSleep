// The security office (CORE-535): a little 3D diorama for section 04. The client stands in the middle,
// dolls serve them, and the page's own box rolls in through the left door, is checked by the three
// stations (the section's three layers) and is kicked out through the right door.
// Everything that moves is a pure function of the scroll (`p`, 0 to 1), so it scrubs both ways.
// Loaded on demand, like parcel3d.ts: a browser without WebGL never downloads three.
import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  ColorManagement,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  LatheGeometry,
  LinearSRGBColorSpace,
  LineBasicMaterial,
  LineSegments,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Raycaster,
  Scene,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

export type OfficeText = {
  /** what the client says at each of the five steps */
  bubbles: readonly string[];
};

export type OfficeFrame = {
  /** scroll through the office, 0 to 1 */
  p: number;
  /** seconds since the office came into view (the entrance) */
  intro: number;
  /** wall-clock seconds (idle life) */
  clock: number;
  /** the pointer over the stage, -1 to 1 on both axes */
  tilt: { x: number; y: number };
  reduced: boolean;
  /** the page's own parcel is still flying in: the box waits out of sight */
  hideBox?: boolean;
};

export type Office3d = {
  resize(width: number, height: number): void;
  /** draws the frame; returns the step (0 to 4) the scroll is at */
  render(f: OfficeFrame): number;
  /** the key of the object under a point (-1 to 1), or null */
  pick(x: number, y: number): string | null;
  /** hop the object with this key */
  jump(key: string, clock: number): void;
  /** where the box rests at the start of the scroll once the entrance is done, in canvas px, and how wide it looks */
  rest(): { x: number; y: number; size: number };
  dispose(): void;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const out3 = (t: number) => 1 - Math.pow(1 - t, 3);
const back = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** seconds of the timeline for each fifth of the scroll */
const STEP_T: ReadonlyArray<readonly [number, number]> = [
  [0, 1.5],
  [1.5, 3],
  [3, 6],
  [6, 8],
  [8, 10.4],
];
/** x of the box along the belt at each second */
const KEYS: ReadonlyArray<readonly [number, number]> = [
  [0, -8.2],
  [1.5, -5],
  [2, -3.7],
  [3, -3.7],
  [3.9, -1.5],
  [5.7, -1.5],
  [6.4, 0.6],
  [7.7, 0.6],
  [8.4, 3],
  [9, 3],
];
const HIT = 9;
/** y of the box centre while it rides the belt */
const BOX_Y = 0.92;
const FOCUS_X = [-4.6, -3.3, -1.4, 0.8, 4];
const FOCUS_ZOOM = [0.98, 0.9, 0.9, 0.9, 1.1];
const FLOOR = 0.1;
const WALLH = 3.5;
const WALL = 0xf6e4cc;

const parcelX = (t: number) => {
  for (let i = 1; i < KEYS.length; i++) {
    const b = KEYS[i];
    const a = KEYS[i - 1];
    if (a && b && t <= b[0]) return a[1] + (b[1] - a[1]) * ss(a[0], b[0], t);
  }
  return 3;
};
const timeOf = (p: number) => {
  const s = clamp(p, 0, 0.9999) * 5;
  const i = Math.floor(s);
  const seg = STEP_T[i] ?? [0, 1];
  return seg[0] + (seg[1] - seg[0]) * (s - i);
};

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
type Pop = { g: Object3D; y0: number; delay: number; key: string };
type Doll = { root: Group; body: Group; arms: Group[] };
type DollSpec = { shirt: number; pants?: number; skin?: number; hair?: number; bun?: boolean; hat?: "hard" | "head" | "cone"; glasses?: boolean; tie?: number; s?: number };

const SKINS = [0xf3c9a0, 0xd9a273, 0x9a6a45, 0xffdcbc];
const HAIR = [0x2b1d14, 0x6b3f1d, 0xd9a441, 0x1b1410, 0xb5441f];

export function buildOffice(canvas: HTMLCanvasElement, text: OfficeText): Office3d {
  // the same flat colours as the parcel on the page's own canvas
  ColorManagement.enabled = false;
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(0xefe6d0, 1);
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene();
  scene.add(new HemisphereLight(0xfff3df, 0xb89c78, 0.85 * Math.PI));
  scene.add(new AmbientLight(0xffffff, 0.1 * Math.PI));
  const sun = new DirectionalLight(0xfff1d6, 0.75 * Math.PI);
  sun.position.set(6, 13, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 40 });
  sun.shadow.bias = -0.0008;
  sun.shadow.radius = 3;
  scene.add(sun);
  const lampLight = new PointLight(0xffc27a, 0.6 * Math.PI, 9, 1);
  lampLight.position.set(0, 3.4, -0.6);
  scene.add(lampLight);
  const cam = new PerspectiveCamera(35, 1.6, 0.1, 100);
  const world = new Group();
  scene.add(world);

  const disposables: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  const INK = keep(new MeshBasicMaterial({ color: 0x1b1410, side: BackSide }));
  const mat = (c: number) => keep(new MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0 }));
  const basic = (c: number) => keep(new MeshBasicMaterial({ color: c }));
  function M(geo: BufferGeometry, col: number, x: number, y: number, z: number, parent: Object3D, ink = false): Mesh {
    const m: Mesh = new Mesh(geo, mat(col));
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
  const B = (w: number, h: number, l: number, col: number, x: number, y: number, z: number, p: Object3D, ink = false, r = 0.05) => M(rounded(w, h, l, r), col, x, y, z, p, ink);
  const cyl = (rt: number, rb: number, h: number, col: number, x: number, y: number, z: number, p: Object3D, seg = 16) => M(keep(new CylinderGeometry(rt, rb, h, seg)), col, x, y, z, p);
  const sph = (r: number, col: number, x: number, y: number, z: number, p: Object3D, ink = false) => M(keep(new SphereGeometry(r, 16, 12)), col, x, y, z, p, ink);
  function canvasTex(w: number, h: number, draw: Draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (g) draw(g, w, h);
    const t = keep(new CanvasTexture(c));
    t.anisotropy = 4;
    return t;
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

  const pops: Pop[] = [];
  const reg = <T extends Object3D>(g: T, key: string, delay: number, y0?: number) => {
    pops.push({ g, y0: y0 ?? g.position.y, delay, key });
    g.userData["key"] = key;
    world.add(g);
    return g;
  };

  // ---- shell: plate, wood floor, walls with a door on each side ----
  const base = new Group();
  B(17.4, 0.3, 10.8, 0xf1dcc0, 0, -0.05, 0.3, base, false, 0.1);
  reg(base, "", 0, 0);
  const floor = new Group();
  for (let i = 0; i < 16; i++) B(10.6, 0.06, 0.46, i % 2 ? 0xe9c89b : 0xf0d4aa, 0, FLOOR, -3.4 + i * 0.46, floor, false, 0.02);
  reg(floor, "", 0.15, 0);
  const shell = new Group();
  B(10.8, WALLH, 0.25, WALL, 0, FLOOR + WALLH / 2, -3.7, shell, false, 0.03);
  B(10.8, 0.9, 0.12, 0xd8b88c, 0, FLOOR + 0.45, -3.52, shell, false, 0.02);
  B(10.8, 0.08, 0.16, 0xc9a574, 0, FLOOR + 0.92, -3.48, shell, false, 0.02);
  const sideWall = (x: number, lintel: number, doorY: number) => {
    B(0.25, WALLH, 4.9, WALL, x, FLOOR + WALLH / 2, -1.25, shell, false, 0.03);
    B(0.25, lintel, 1.8, WALL, x, FLOOR + WALLH - lintel / 2, 2, shell, false, 0.03);
    B(0.25, WALLH, 0.6, WALL, x, FLOOR + WALLH / 2, 3.4, shell, false, 0.03);
    B(0.32, 0.12, 1.9, 0xff7a3d, x, FLOOR + doorY, 2, shell, false, 0.02);
  };
  sideWall(-5.3, 1.8, 1.7);
  sideWall(5.3, 1.4, 2.1);
  reg(shell, "", 0.35, 0);

  // the brand sign over the back wall
  const sign = new Group();
  B(5.4, 1.3, 0.22, 0x24324a, 0, 0, 0, sign, false, 0.08);
  plane(
    5.2,
    1.3,
    canvasTex(1024, 256, (g) => {
      g.fillStyle = "#24324a";
      g.fillRect(0, 0, 1024, 256);
      g.fillStyle = "#ff7a3d";
      rr(g, 60, 48, 160, 160, 36);
      g.fill();
      g.fillStyle = "#fff";
      g.font = "700 130px 'Space Grotesk',sans-serif";
      g.textAlign = "center";
      g.fillText("n", 140, 170);
      g.textAlign = "left";
      g.font = "700 120px 'Space Grotesk',sans-serif";
      g.fillText("neoCRM", 260, 148);
      g.fillStyle = "#f0b585";
      g.font = "500 38px Inter,sans-serif";
      g.fillText("alfredjan.com/neoCRM", 266, 206);
    }),
    0,
    0,
    0.125,
    sign,
  );
  sign.position.set(0, FLOOR + WALLH + 0.9, -3.7);
  reg(sign, "sign", 2.6);

  // ---- small, warm props ----
  const screenTex = (seed: number) =>
    canvasTex(512, 300, (g) => {
      g.fillStyle = "#1d2a3f";
      g.fillRect(0, 0, 512, 300);
      g.fillStyle = "#2f4263";
      g.fillRect(0, 0, 512, 36);
      for (let i = 0; i < 3; i++) {
        g.fillStyle = ["#ff7a3d", "#f0c14b", "#1f9d8f"][i] ?? "#fff";
        g.beginPath();
        g.arc(24 + i * 26, 18, 8, 0, 7);
        g.fill();
      }
      for (let j = 0; j < 7; j++) {
        const bh = 40 + ((j * 53 + seed * 31) % 130);
        g.fillStyle = j % 2 ? "#1f9d8f" : "#ff7a3d";
        g.fillRect(40 + j * 62, 270 - bh, 40, bh);
      }
      g.strokeStyle = "#f3e7d0";
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(30, 200);
      g.lineTo(150, 150);
      g.lineTo(260, 175);
      g.lineTo(380, 100);
      g.lineTo(490, 120);
      g.stroke();
    });
  const props = new Group();
  for (const [x, seed] of [[-3.3, 1], [3.3, 2]] as const) {
    B(2.5, 1.55, 0.12, 0x1b1410, x, 2.25, -3.48, props, false, 0.05);
    plane(2.28, 1.33, screenTex(seed), x, 2.25, -3.41, props);
  }
  for (const [x, y, c] of [[-0.9, 2.7, 0xf0c14b], [0.1, 2.5, 0xff7a3d], [1.1, 2.75, 0x1f9d8f]] as const) {
    B(0.7, 0.85, 0.06, 0x7a5a3a, x, y, -3.5, props);
    B(0.54, 0.69, 0.02, c, x, y, -3.46, props, false, 0.01);
  }
  const clockG = new Group();
  cyl(0.42, 0.42, 0.08, 0xffffff, 0, 0, 0, clockG, 28).rotation.x = Math.PI / 2;
  const hand1 = new Group();
  const hand2 = new Group();
  B(0.04, 0.3, 0.02, 0x1b1410, 0, 0.12, 0, hand1, false, 0.01);
  B(0.03, 0.2, 0.02, 0xe0392b, 0, 0.08, 0, hand2, false, 0.01);
  hand1.position.z = 0.06;
  hand2.position.z = 0.07;
  clockG.add(hand1, hand2);
  clockG.position.set(-0.1, 1.6, -3.4);
  clockG.userData["key"] = "clock";
  props.add(clockG);
  const plant = (x: number, z: number, s: number) => {
    const g = new Group();
    cyl(0.3, 0.22, 0.4, 0xc9544a, 0, 0.2, 0, g);
    cyl(0.28, 0.28, 0.04, 0x4a3524, 0, 0.4, 0, g);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      const l = sph(0.22, i % 2 ? 0x3f9a58 : 0x58b36e, Math.cos(a) * 0.14, 0.7 + (i % 3) * 0.14, Math.sin(a) * 0.14, g);
      l.scale.set(0.7, 1.4, 0.7);
      l.rotation.z = Math.cos(a) * 0.4;
      l.rotation.x = -Math.sin(a) * 0.4;
    }
    g.position.set(x, FLOOR, z);
    g.scale.setScalar(s);
    g.userData["key"] = "plant";
    props.add(g);
  };
  plant(-4.7, -3, 1.2);
  plant(4.5, 2.6, 1);
  plant(-4.7, 0.7, 0.9);
  for (const x of [-4.2, -3.2]) {
    const g = new Group();
    B(0.9, 1.5, 0.7, 0x8aa0b8, 0, 0.75, 0, g, false, 0.04);
    for (let i = 0; i < 3; i++) {
      B(0.78, 0.38, 0.04, 0x9db3ca, 0, 0.3 + i * 0.46, 0.36, g, false, 0.02);
      B(0.3, 0.05, 0.05, 0x24324a, 0, 0.36 + i * 0.46, 0.4, g, false, 0.02);
    }
    g.position.set(x, FLOOR, -3.1);
    props.add(g);
  }
  const leds: Mesh[] = [];
  const rack = new Group();
  B(0.9, 2.2, 0.8, 0x2b3350, 0, 1.1, 0, rack, false, 0.04);
  for (let ri = 0; ri < 6; ri++) {
    B(0.74, 0.22, 0.05, 0x3a4468, 0, 0.35 + ri * 0.34, 0.4, rack, false, 0.02);
    for (let li = 0; li < 3; li++) {
      const led = new Mesh(keep(new BoxGeometry(0.06, 0.06, 0.03)), basic(0x5ff2a0));
      led.position.set(-0.25 + li * 0.12, 0.35 + ri * 0.34, 0.44);
      rack.add(led);
      leds.push(led);
    }
  }
  rack.position.set(4.4, FLOOR, -3);
  rack.userData["key"] = "rack";
  props.add(rack);
  const desk = new Group();
  B(1.8, 0.08, 0.9, 0x9a6b3f, 0, 0.78, 0, desk, false, 0.03);
  for (const [lx, lz] of [[-0.8, -0.35], [0.8, -0.35], [-0.8, 0.35], [0.8, 0.35]] as const) cyl(0.05, 0.05, 0.75, 0x6b4a2b, lx, 0.38, lz, desk, 8);
  B(0.7, 0.45, 0.05, 0x1b1410, 0, 1.15, -0.15, desk, false, 0.02);
  B(0.1, 0.28, 0.1, 0x1b1410, 0, 0.95, -0.15, desk, false, 0.02);
  cyl(0.1, 0.12, 0.04, 0x24324a, 0.7, 0.84, 0.2, desk, 12);
  cyl(0.02, 0.02, 0.4, 0x24324a, 0.7, 1.05, 0.2, desk, 6);
  sph(0.12, 0xffd27a, 0.7, 1.28, 0.2, desk).material = basic(0xffd27a);
  desk.position.set(2.2, FLOOR, -2.7);
  props.add(desk);
  const coffee = new Group();
  B(1.2, 0.9, 0.7, 0xd8b88c, 0, 0.45, 0, coffee, false, 0.04);
  B(0.45, 0.55, 0.4, 0x24324a, -0.2, 1.15, 0, coffee, false, 0.05);
  cyl(0.07, 0.06, 0.12, 0xffffff, 0.3, 0.96, 0.1, coffee, 10);
  coffee.position.set(-1.9, FLOOR, -3.2);
  props.add(coffee);
  const win = new Group();
  B(0.1, 1.5, 1.9, 0x7a5a3a, 0, 0, 0, win, false, 0.03);
  const sky = plane(
    1.7,
    1.3,
    canvasTex(64, 128, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "#8ed0ff");
      gr.addColorStop(1, "#fff2cf");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }),
    0.07,
    0,
    0,
    win,
  );
  sky.rotation.y = Math.PI / 2;
  B(0.12, 0.06, 1.8, 0x7a5a3a, 0.02, 0, 0, win, false, 0.01);
  B(0.12, 1.4, 0.06, 0x7a5a3a, 0.02, 0, 0, win, false, 0.01);
  win.position.set(-5.12, 2.3, -1.6);
  props.add(win);
  const lamp = new Group();
  cyl(0.015, 0.015, 1.3, 0x1b1410, 0, 0.65, 0, lamp, 4);
  const shade = M(keep(new ConeGeometry(0.6, 0.5, 20, 1, true)), 0xff7a3d, 0, 0, 0, lamp);
  (shade.material as Material).side = DoubleSide;
  sph(0.15, 0xffe3a8, 0, -0.1, 0, lamp).material = basic(0xffe3a8);
  lamp.position.set(0, FLOOR + WALLH - 0.6, -1.4);
  props.add(lamp);
  reg(props, "", 2, 0);

  // ---- belt: runs through both doors ----
  const belt = new Group();
  B(17, 0.4, 1.3, 0x3a3f4d, 0, 0.3, 0, belt, false, 0.05);
  const stripes: Mesh[] = [];
  for (let i = 0; i < 34; i++) stripes.push(B(0.12, 0.02, 1.1, 0x59606f, 0, 0.51, 0, belt, false, 0.005));
  belt.position.set(0, 0, 2);
  reg(belt, "", 0.5, 0);

  // ---- dolls ----
  function doll(o: DollSpec): Doll {
    const root = new Group();
    const d = new Group();
    root.add(d);
    const skin = o.skin ?? SKINS[0] ?? 0xf3c9a0;
    for (const e of [-1, 1]) {
      cyl(0.075, 0.075, 0.34, o.pants ?? 0x2b3350, e * 0.13, 0.22, 0, d, 10);
      B(0.2, 0.1, 0.32, 0x1b1410, e * 0.13, 0.05, 0.05, d, false, 0.04);
    }
    const prof = [[0.001, 0.34], [0.28, 0.36], [0.35, 0.56], [0.3, 0.86], [0.2, 0.99], [0.001, 1.01]].map(([a, b]) => new Vector2(a, b));
    const bodyGeo = keep(new LatheGeometry(prof, 20));
    const body = new Mesh(bodyGeo, mat(o.shirt));
    body.castShadow = true;
    d.add(body);
    const bo = new Mesh(bodyGeo, INK);
    bo.scale.setScalar(1.05);
    body.add(bo);
    if (o.tie) B(0.1, 0.3, 0.03, o.tie, 0, 0.78, 0.31, d, false, 0.01);
    B(0.12, 0.08, 0.02, 0xffffff, 0.15, 0.72, 0.33, d, false, 0.005);
    sph(0.3, skin, 0, 1.28, 0, d, true);
    const hairC = o.hair ?? HAIR[0] ?? 0x2b1d14;
    if (o.hat !== "cone") {
      const hr = sph(0.325, hairC, 0, 1.3, -0.03, d);
      hr.geometry = keep(new SphereGeometry(0.325, 16, 12, 0, Math.PI * 2, 0, Math.PI * (o.bun ? 0.5 : 0.55)));
    }
    if (o.bun) sph(0.12, hairC, 0, 1.6, -0.18, d);
    for (const e of [-1, 1]) {
      const eye = sph(0.045, 0x1b1410, e * 0.105, 1.3, 0.27, d);
      eye.castShadow = false;
      eye.scale.z = 0.6;
      sph(0.016, 0xffffff, e * 0.1 + 0.012, 1.315, 0.305, d).material = basic(0xffffff);
      const ch = sph(0.05, 0xff9a8a, e * 0.18, 1.2, 0.24, d);
      ch.scale.set(1, 0.7, 0.3);
      ch.castShadow = false;
      sph(0.06, skin, e * 0.3, 1.28, 0, d);
    }
    const mo = new Mesh(keep(new TorusGeometry(0.06, 0.013, 6, 12, Math.PI)), basic(0x5a2b1e));
    mo.position.set(0, 1.22, 0.29);
    mo.rotation.z = Math.PI;
    d.add(mo);
    if (o.hat === "hard") {
      sph(0.34, 0xf0c14b, 0, 1.32, 0, d).geometry = keep(new SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2));
      B(0.7, 0.05, 0.22, 0xf0c14b, 0, 1.33, 0.28, d, false, 0.02);
    }
    if (o.hat === "head") {
      const hs = new Mesh(keep(new TorusGeometry(0.33, 0.03, 8, 20, Math.PI)), mat(0x1b1410));
      hs.position.y = 1.32;
      d.add(hs);
      sph(0.07, 0x1b1410, 0.33, 1.28, 0, d);
      sph(0.05, 0x1b1410, 0.22, 1.12, 0.18, d);
    }
    if (o.hat === "cone") {
      M(keep(new ConeGeometry(0.24, 0.4, 14)), 0x1f9d8f, 0, 1.68, 0, d, true);
      sph(0.06, 0xf0c14b, 0, 1.9, 0, d);
    }
    if (o.glasses) {
      for (const e of [-1, 1]) {
        const gt = new Mesh(keep(new TorusGeometry(0.09, 0.012, 6, 16)), mat(0x1b1410));
        gt.position.set(e * 0.105, 1.3, 0.29);
        d.add(gt);
      }
    }
    const arms: Group[] = [];
    for (const e of [-1, 1]) {
      const p = new Group();
      p.position.set(e * 0.37, 0.9, 0);
      d.add(p);
      cyl(0.065, 0.065, 0.42, o.shirt, 0, -0.21, 0, p, 10);
      sph(0.09, skin, 0, -0.46, 0, p);
      arms.push(p);
    }
    root.scale.setScalar((o.s ?? 1) * 0.9);
    return { root, body: d, arms };
  }
  const dolls: Doll[] = [];
  const put = (w: Doll, x: number, z: number, ry: number, key: string, delay: number) => {
    w.root.position.set(x, FLOOR, z);
    w.root.rotation.y = ry;
    dolls.push(w);
    pops.push({ g: w.root, y0: FLOOR, delay, key });
    w.root.userData["key"] = key;
    w.root.userData["base"] = w.root.scale.x;
    world.add(w.root);
    return w;
  };
  const arm = (d: Doll, i: number) => d.arms[i] ?? new Group();

  // the client at the centre: rug, glow ring, orbiting icons, and a speech bubble
  const clientG = new Group();
  cyl(1.6, 1.6, 0.05, 0x1f9d8f, 0, 0.03, 0, clientG, 40);
  cyl(1.25, 1.25, 0.06, 0xf6e4cc, 0, 0.05, 0, clientG, 40);
  cyl(0.9, 0.9, 0.07, 0xff7a3d, 0, 0.06, 0, clientG, 40);
  const client = doll({ shirt: 0xff7a3d, hat: "cone", s: 1.3, skin: SKINS[0], hair: HAIR[1], tie: 0x24324a });
  clientG.add(client.root);
  const ring = new Mesh(keep(new TorusGeometry(1.4, 0.04, 8, 56)), basic(0x5ff2e0));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.15;
  clientG.add(ring);
  const icon = (draw: (g: CanvasRenderingContext2D) => void) =>
    canvasTex(128, 128, (g) => {
      g.fillStyle = "#fffaf0";
      g.strokeStyle = "#1b1410";
      g.lineWidth = 8;
      rr(g, 8, 8, 112, 112, 26);
      g.fill();
      g.stroke();
      draw(g);
    });
  const icons = [
    icon((g) => {
      g.fillStyle = "#24324a";
      g.fillRect(36, 62, 56, 40);
      g.strokeStyle = "#24324a";
      g.lineWidth = 9;
      g.beginPath();
      g.arc(64, 62, 18, Math.PI, 0);
      g.stroke();
    }),
    icon((g) => {
      g.fillStyle = "#1f9d8f";
      g.beginPath();
      g.moveTo(64, 26);
      g.lineTo(98, 40);
      g.lineTo(94, 76);
      g.quadraticCurveTo(86, 98, 64, 106);
      g.quadraticCurveTo(42, 98, 34, 76);
      g.lineTo(30, 40);
      g.closePath();
      g.fill();
    }),
    icon((g) => {
      g.strokeStyle = "#ff7a3d";
      g.lineWidth = 12;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(36, 66);
      g.lineTo(58, 88);
      g.lineTo(94, 42);
      g.stroke();
    }),
    icon((g) => {
      g.fillStyle = "#f0c14b";
      g.beginPath();
      g.arc(64, 64, 30, 0, 7);
      g.fill();
      g.fillStyle = "#1b1410";
      g.fillRect(60, 40, 8, 26);
      g.fillRect(60, 60, 22, 8);
    }),
  ];
  const floaters: Mesh[] = [];
  for (let c = 0; c < 8; c++) {
    const tex = icons[c % 4];
    if (tex) floaters.push(plane(0.5, 0.5, tex, 0, 0, 0, clientG));
  }
  const bubble = (line: string) =>
    canvasTex(512, 160, (g, w) => {
      g.fillStyle = "#fffaf0";
      g.strokeStyle = "#1b1410";
      g.lineWidth = 8;
      rr(g, 8, 8, w - 16, 100, 30);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(230, 106);
      g.lineTo(256, 150);
      g.lineTo(280, 106);
      g.closePath();
      g.fillStyle = "#fffaf0";
      g.fill();
      g.fillStyle = "#1b1410";
      g.font = "700 40px 'Space Grotesk',sans-serif";
      g.textAlign = "center";
      g.fillText(line, w / 2, 74);
    });
  const bubTex = text.bubbles.map(bubble);
  const firstBubble = bubTex[0] ?? icons[0];
  if (!firstBubble) throw new Error("office3d: no textures");
  const bub = plane(2.6, 0.82, firstBubble, 0, 3.2, 0, clientG);
  clientG.position.set(0, FLOOR, -1.4);
  reg(clientG, "client", 1.9, FLOOR);

  const h1 = put(doll({ shirt: 0x24324a, hair: HAIR[2], bun: true, skin: SKINS[1] }), -1.9, -1.2, 0.8, "helpers", 1.6);
  const tab = B(0.36, 0.48, 0.04, 0x1b1410, 0, -0.45, 0.22, arm(h1, 1), true, 0.02);
  tab.rotation.x = -0.6;
  const h2 = put(doll({ shirt: 0x7a5af0, hat: "head", skin: SKINS[2], hair: HAIR[3] }), 1.9, -2.1, -0.7, "helpers", 1.7);
  const dIn = put(doll({ shirt: 0x24324a, hat: "head", glasses: true, hair: HAIR[4], skin: SKINS[3], tie: 0xf0c14b }), -4.4, 0.9, 0.4, "intake", 1.2);
  const dScan = put(doll({ shirt: 0x1f9d8f, hat: "hard", skin: SKINS[1], glasses: true }), -3.7, 0.55, 0, "scan", 1.25);
  const dVault = put(doll({ shirt: 0xf0c14b, hat: "hard", skin: SKINS[0], hair: HAIR[0] }), -1.5, 0.55, 0, "vault", 1.3);
  const dStamp = put(doll({ shirt: 0xc9544a, skin: SKINS[2], hair: HAIR[3], tie: 0xffffff }), 0.7, 0.55, 0, "stamp", 1.35);
  const dGlove = put(doll({ shirt: 0xe0392b, skin: SKINS[3], hair: HAIR[1], bun: true }), 3.8, 0.9, -0.3, "glove", 1.4);
  const dCo = put(doll({ shirt: 0x58b36e, skin: SKINS[0], hair: HAIR[2] }), 4.2, -1.3, -0.5, "glove", 1.5);

  // ---- stations: role and territory (scan arch), own schema (glass vault), access log (stamp), the kick ----
  const scan = new Group();
  for (const e of [-1, 1]) B(0.22, 2.1, 0.22, 0x24324a, 0, 1.05, e * 0.85, scan, false, 0.05);
  B(0.3, 0.32, 2, 0x1f9d8f, 0, 2.2, 0, scan, false, 0.06);
  B(0.1, 0.1, 0.5, 0x5ff2e0, 0, 2.2, 0.45, scan, false, 0.02).material = basic(0x5ff2e0);
  const beam = new Mesh(keep(new BoxGeometry(0.04, 0.05, 1.5)), basic(0x5ff2e0));
  scan.add(beam);
  const bp = new Mesh(keep(new PlaneGeometry(1.5, 1.8)), keep(new MeshBasicMaterial({ color: 0x5ff2e0, transparent: true, opacity: 0.14, side: DoubleSide })));
  bp.rotation.y = Math.PI / 2;
  bp.position.y = 1.3;
  scan.add(bp);
  scan.position.set(-3.7, FLOOR, 2);
  reg(scan, "scan", 0.9, FLOOR);

  const vaultAll = new Group();
  const vframe = new Group();
  for (const e of [-1, 1]) B(0.14, 2.7, 0.14, 0x24324a, -1.5, FLOOR + 1.35, 2 + e * 0.95, vframe, false, 0.04);
  B(0.2, 0.2, 2.1, 0x24324a, -1.5, FLOOR + 2.7, 2, vframe, false, 0.05);
  const glassGeo = keep(new BoxGeometry(1.5, 1.7, 1.7));
  const glass = new Mesh(glassGeo, keep(new MeshStandardMaterial({ color: 0x7fe0d4, transparent: true, opacity: 0.3, roughness: 0.1 })));
  glass.add(new LineSegments(keep(new EdgesGeometry(glassGeo)), keep(new LineBasicMaterial({ color: 0x1b1410 }))));
  plane(
    0.9,
    0.9,
    canvasTex(256, 256, (g) => {
      g.fillStyle = "#24324a";
      g.beginPath();
      g.moveTo(128, 20);
      g.lineTo(226, 56);
      g.lineTo(218, 150);
      g.quadraticCurveTo(200, 210, 128, 240);
      g.quadraticCurveTo(56, 210, 38, 150);
      g.lineTo(30, 56);
      g.closePath();
      g.fill();
      g.strokeStyle = "#f0c14b";
      g.lineWidth = 16;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.beginPath();
      g.moveTo(84, 128);
      g.lineTo(116, 160);
      g.lineTo(176, 92);
      g.stroke();
    }),
    0,
    0.1,
    0.86,
    glass,
  );
  glass.position.set(-1.5, FLOOR + 3, 2);
  vaultAll.add(vframe, glass);
  reg(vaultAll, "vault", 1, 0);

  const stampG = new Group();
  B(0.3, 2.9, 0.3, 0xc9544a, 0, 1.45, -0.9, stampG, false, 0.06);
  B(0.3, 0.3, 1.9, 0xc9544a, 0, 2.7, 0, stampG, false, 0.06);
  const plunger = new Group();
  cyl(0.08, 0.08, 0.9, 0x24324a, 0, 0, 0, plunger, 8);
  B(0.7, 0.28, 0.7, 0xc9544a, 0, -0.55, 0, plunger, false, 0.08);
  plunger.position.y = 2.9;
  stampG.add(plunger);
  stampG.position.set(0.6, FLOOR, 2);
  reg(stampG, "stamp", 1.1, FLOOR);

  // the glove: an arm on a post at the back that swings round and punches along +x, out of the door
  const gloveG = new Group();
  cyl(0.2, 0.26, 1.4, 0x24324a, 2.15, 0.7, -0.6, gloveG, 14);
  cyl(0.3, 0.3, 0.1, 0xe0392b, 2.15, 1.4, -0.6, gloveG, 14);
  const piv = new Group();
  piv.position.set(2.15, 1.05, -0.6);
  gloveG.add(piv);
  B(0.16, 0.16, 2.1, 0x5a6275, 0, 0, 1, piv, false, 0.05);
  B(0.3, 0.3, 0.5, 0x24324a, 0, 0, 0.3, piv, false, 0.06);
  const fist = new Group();
  fist.position.z = 2.6;
  piv.add(fist);
  sph(0.4, 0xe0392b, 0, 0, 0, fist, true);
  sph(0.17, 0xe0392b, 0.2, 0.1, -0.22, fist, true);
  cyl(0.28, 0.28, 0.3, 0xffffff, 0, 0, -0.42, fist, 14).rotation.x = Math.PI / 2;
  gloveG.position.set(0, FLOOR, 0);
  reg(gloveG, "glove", 1.2, FLOOR);

  // ---- the box: a twin of the page's parcel (peach walls, mint tape, teal string and knot, yellow label) ----
  const box = new Group();
  const BH = 0.66;
  const BY = (BH - 0.8) / 2;
  B(0.95, BH, 0.7, 0xffc9a8, 0, BY, 0, box, true, 0.05);
  B(0.99, 0.03, 0.15, 0xbfe6d8, 0, BY + BH / 2 + 0.01, 0, box, false, 0.01);
  B(0.05, BH + 0.02, 0.74, 0x0b6b62, -0.22, BY, 0, box, false, 0.01);
  B(0.05, 0.04, 0.74, 0x0b6b62, -0.22, BY + BH / 2 + 0.02, 0, box, false, 0.01);
  const knot = new Mesh(keep(new SphereGeometry(0.06, 10, 8)), basic(0x0b6b62));
  knot.position.set(-0.22, BY + BH / 2 + 0.06, 0);
  box.add(knot);
  B(0.36, 0.24, 0.015, 0xffe58a, 0.22, BY + 0.02, 0.36, box, false, 0.01);
  for (const ly of [0.06, 0.0, -0.06]) B(0.24, 0.015, 0.012, 0x24324a, 0.22, BY + 0.02 + ly, 0.37, box, false, 0.0);
  const lockM = new Group();
  B(0.26, 0.2, 0.05, 0x24324a, 0, 0, 0, lockM, true, 0.02);
  lockM.position.set(0.28, BY - 0.12, 0.4);
  box.add(lockM);
  const seal = new Mesh(keep(new CircleGeometry(0.17, 24)), basic(0x1f9d8f));
  seal.position.set(0.28, BY - 0.1, 0.4);
  box.add(seal);
  const tickTex = icons[2];
  if (tickTex) plane(0.22, 0.22, tickTex, 0, 0, 0.005, seal);
  world.add(box);

  // ---- frame ----
  const ray = new Raycaster();
  const hopKey = { key: "", at: -9 };
  let width = 1;
  let height = 1;
  let curStep = -1;
  let tiltX = 0;
  let tiltY = 0;
  const look = new Vector3();
  const dir = new Vector3();
  const start = new Vector3(-16, 17, 30);
  const camQ = new Quaternion();

  /** on a phone the camera follows the parcel less, so the office stays in the middle instead of being cut off */
  const aimX = (fx: number) => (width < height ? fx * 0.35 + 0.9 : fx);
  function render(f: OfficeFrame): number {
    const T = f.reduced ? 99 : f.intro;
    const t = timeOf(f.p);
    const sf = clamp(f.p * 5, 0, 5);
    const k = out3(clamp(T / 3.4, 0, 1));
    const xs = clamp(sf - 0.5, 0, 4);
    const i0 = Math.floor(xs);
    const i1 = Math.min(4, i0 + 1);
    const fr = ss(0, 1, xs - i0);
    const fx = aimX((FOCUS_X[i0] ?? 0) + ((FOCUS_X[i1] ?? 0) - (FOCUS_X[i0] ?? 0)) * fr);
    const zm = (FOCUS_ZOOM[i0] ?? 0.6) + ((FOCUS_ZOOM[i1] ?? 0.6) - (FOCUS_ZOOM[i0] ?? 0.6)) * fr;
    const D = 19 * clamp(1.6 / (width / height), 1, 2.9) * zm;
    look.set(fx * 0.9 * k, 3.4 * k, 1.2 * k);
    dir.set(0.1 + fx * 0.02, 0.5, 0.86).normalize();
    cam.position.lerpVectors(start, look.clone().add(dir.multiplyScalar(D)), k);
    cam.lookAt(look);
    // only a slight tilt, never a full turn
    tiltX += (f.tilt.x * 0.18 + Math.sin(f.clock * 0.4) * 0.02 - tiltX) * 0.08;
    tiltY += (f.tilt.y * 0.05 - tiltY) * 0.08;
    world.rotation.y = f.reduced ? 0 : tiltX;
    world.rotation.x = f.reduced ? 0 : tiltY;
    for (const p of pops) {
      const u = clamp((T - p.delay) / 0.7, 0, 1);
      const s = Math.max(0.0001, back(u));
      const base = typeof p.g.userData["base"] === "number" ? p.g.userData["base"] : 1;
      p.g.scale.setScalar(s * base);
      const hop = p.key && p.key === hopKey.key ? Math.max(0, Math.sin((f.clock - hopKey.at) * 9)) * Math.max(0, 1 - (f.clock - hopKey.at)) * 0.5 : 0;
      p.g.position.y = p.y0 + (1 - u) * 2.2 + hop;
    }
    camQ.copy(cam.quaternion);

    // idle life
    const c = f.reduced ? 0 : f.clock;
    dolls.forEach((w, i) => {
      w.body.position.y = Math.abs(Math.sin(c * 2.2 + i)) * 0.03;
    });
    client.body.position.y = Math.abs(Math.sin(c * 1.6)) * 0.05;
    arm(client, 1).rotation.z = -0.4 - Math.sin(c * 2) * 0.25;
    ring.scale.setScalar(1 + Math.sin(c * 2) * 0.03);
    floaters.forEach((m, i) => {
      const a = c * 0.8 + (i * Math.PI * 2) / floaters.length;
      m.position.set(Math.cos(a) * 1.7, 2.1 + Math.sin(c * 1.3 + i) * 0.12, Math.sin(a) * 1.7);
      m.quaternion.copy(camQ);
    });
    bub.position.y = 3.2 + Math.sin(c * 1.5) * 0.05;
    bub.quaternion.copy(camQ);
    arm(h1, 0).rotation.z = Math.sin(c * 1.7) * 0.2;
    arm(h2, 1).rotation.z = -0.5 + Math.sin(c * 2.1) * 0.2;
    arm(dCo, 0).rotation.z = 2.6 + Math.sin(c * 3.6) * 0.5;
    stripes.forEach((s, i) => {
      s.position.x = ((i * 0.5 + c * 0.9) % 17) - 8.5;
    });
    leds.forEach((l, i) => {
      l.visible = Math.sin(c * 3 + i * 1.7) > -0.3;
    });
    const now = new Date();
    hand2.rotation.z = (-now.getSeconds() / 60) * Math.PI * 2;
    hand1.rotation.z = (-now.getMinutes() / 60) * Math.PI * 2;
    lampLight.intensity = (0.6 + Math.sin(c * 2) * 0.03) * Math.PI;

    // the process, a pure function of t
    const scanning = t > 2 && t < 3;
    beam.visible = scanning;
    bp.visible = scanning;
    if (scanning) beam.position.set(0, 0.55 + Math.abs(Math.sin((t - 2) * Math.PI * 2 * 1.125)) * 1.2, 0);
    arm(dIn, 1).rotation.z = -2.4 + (t < 1.6 ? Math.sin(c * 6) * 0.3 : 0);
    arm(dScan, 1).rotation.z = -2.4 + (scanning ? Math.sin(c * 10) * 0.3 : 0);
    glass.position.y = FLOOR + 3 - 2.15 * ss(4, 4.6, t) + 2.15 * ss(5.2, 5.7, t);
    arm(dVault, 0).rotation.z = t > 4 && t < 5.7 ? 2.4 + Math.sin(c * 7) * 0.4 : 0;
    plunger.position.y = 2.9 - 0.92 * ss(6.8, 7, t) + 0.92 * ss(7.2, 7.5, t);
    arm(dStamp, 0).rotation.z = 0.2 + Math.sin(ss(6.7, 7, t) * 3) * 0.9;
    // the glove stays folded away here: the blow came before the factory, on the page
    piv.rotation.y = -1.3;
    arm(dGlove, 0).rotation.z = 0.3;
    client.body.rotation.y = t > 9.1 && !f.reduced ? Math.sin(c * 3) * 0.2 : 0;

    // the box: in by the left door, shut in the vault, stamped, kicked out by the right door
    let x = parcelX(t);
    let y = BOX_Y;
    let gone = 1;
    box.rotation.set(0, 0, 0);
    lockM.visible = t > 5.7;
    seal.visible = t > 7.3;
    if (t > HIT) {
      const u = t - HIT;
      const fl = clamp(u / 1.5, 0, 1);
      x = 3 + 9 * (fl * fl * 0.35 + fl * 0.65) + 0.35 * Math.min(1, u / 0.1);
      if (x > 5.9) {
        const a = clamp((x - 5.9) / 6, 0, 1);
        y = BOX_Y + 1.8 * Math.sin(a * Math.PI) - 0.3 * a;
        box.rotation.z = -a * 9;
      }
      gone = 1 - ss(0.94, 1, fl);
    }
    box.visible = !f.hideBox;
    box.scale.setScalar(Math.max(0.001, gone));
    box.position.set(x, y, 2);

    const st = clamp(Math.floor(sf), 0, 4);
    if (st !== curStep) {
      curStep = st;
      const tex = bubTex[st];
      if (tex) {
        const m = bub.material as MeshBasicMaterial;
        m.map = tex;
        m.needsUpdate = true;
      }
    }
    renderer.render(scene, cam);
    return st;
  }

  return {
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
      const hit = ray.intersectObjects(world.children, true)[0];
      let o: Object3D | null = hit?.object ?? null;
      while (o && typeof o.userData["key"] !== "string") o = o.parent;
      const key = o ? (o.userData["key"] as string) : "";
      return key || null;
    },
    rest() {
      const c = cam.clone();
      const fx = aimX(FOCUS_X[0] ?? 0);
      const D = 19 * clamp(1.6 / (width / height), 1, 2.9) * (FOCUS_ZOOM[0] ?? 0.6);
      const lk = new Vector3(fx * 0.9, 3.4, 1.2);
      const dr = new Vector3(0.1 + fx * 0.02, 0.5, 0.86).normalize();
      c.position.copy(lk).addScaledVector(dr, D);
      c.lookAt(lk);
      c.updateMatrixWorld();
      const wp = new Vector3(parcelX(0), BOX_Y, 2);
      const right = new Vector3().setFromMatrixColumn(c.matrixWorld, 0);
      const a = wp.clone().project(c);
      const b = wp.clone().addScaledVector(right, 0.95).project(c);
      return { x: (a.x * 0.5 + 0.5) * width, y: (-a.y * 0.5 + 0.5) * height, size: Math.abs(b.x - a.x) * 0.5 * width };
    },
    jump(key, clock) {
      hopKey.key = key;
      hopKey.at = clock;
    },
    dispose() {
      for (const d of disposables) d.dispose();
      renderer.dispose();
    },
  };
}
