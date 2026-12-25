/**
 * Data in an IP packet in an Ethernet frame, as three nested trays: the nearer
 * the pointer, the further each rises out of the tray that carries it. The
 * hit test reads the target pose, which depends only on the pointer, so nothing
 * flickers. A finger is tested against the rest pose, which is what it aimed at.
 */
import { HL } from "./vendor/hairline-kernel.js";
import type { Camera, Front, Point, Project, Rect, Sample } from "./vendor/hairline-kernel.js";

const {
  Cam, clamp, extremes, facing, fit, flatDot, hull, open, place, poly, proj, ringAt, rrect,
  rings, prism, put, run, seg, solid, spring, stepS, disposer, mk, pointer, register,
} = HL;

export type Layer = "ethernet" | "ip" | "data";
type Lifts = [ip: number, data: number];

interface TrayShape {
  out: Rect;
  cav: Rect;
  z: number;
  h: number;
  dots: number;
}

const FLOOR = 3;
const REACH = 28;
const REST: Lifts = [7, 9];
const NEAR = 70;
const FAR = 185;
// outer footprint and its cavity; z is where the tray stands with every lift at 0
const ETHERNET: TrayShape = { out: [-46, -34, 44, 34], cav: [-38, -30, 26, 30], z: 0, h: 18, dots: 2 };
const IP: TrayShape = { out: [-37, -29, 25, 29], cav: [-33, -25, 9, 25], z: FLOOR, h: 14, dots: 3 };
const DATA = { out: [-32, -24, 8, 24] as Rect, z: 2 * FLOOR, top: 2 * FLOOR + 12 };

/** A run of points ordered left to right on screen. */
function leftToRight(points: Point[]): Point[] {
  const first = points[0];
  const last = points.at(-1);
  return first && last && first[0] > last[0] ? points.reverse() : points;
}

/** Whether a polygon holds a point. */
function holds(points: Point[], x: number, y: number): boolean {
  let inside = false;
  let previous = points.at(-1);
  for (const point of points) {
    if (previous) {
      const [ax, ay] = previous;
      const [bx, by] = point;
      if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside;
    }
    previous = point;
  }
  return inside;
}

/** A tray's outlines: `drawFar` is painted before what the tray carries, `drawNear` after. */
function tray(P: Project, C: Camera, front: Front, shape: TrayShape) {
  const { out, cav, z, h } = shape;
  const top = z + h;
  const outer = rrect(...out, 6, 6);
  const inner = rrect(...cav, 4, 6);
  const near = run(outer, front);
  const rim = leftToRight(ringAt(P, near, top));
  const foot = leftToRight(ringAt(P, near, z));
  const lip = leftToRight(ringAt(P, run(inner, front), top));
  const body = hull(ringAt(P, outer, z).concat(ringAt(P, outer, top)));
  const edge = [...rim.slice(0, 1), ...foot, ...rim.slice(-1)];
  const wall = [...lip, ...edge.slice().reverse()];
  return {
    outer,
    body,
    wall,
    drawFar(g: SVGGElement): Element[] {
      const sil = mk("path", { d: poly(body), class: "sil" }, g);
      mk("path", { d: poly(ringAt(P, inner, top)), class: "nf" }, g);
      mk("path", { d: open(ringAt(P, run(inner, (q) => !front(q)), z + FLOOR)), class: "nf lo" }, g);
      return [sil];
    },
    drawNear(g: SVGGElement): { sil: Element; dots: Element[] } {
      mk("path", { d: poly(wall), class: "fo" }, g);
      mk("path", { d: open(rim), class: "nf lo" }, g);
      mk("path", { d: open(lip), class: "nf" }, g);
      const sil = mk("path", { d: open(edge), class: "nf sil" }, g);
      const dots = Array.from({ length: shape.dots }, (_, i) => {
        const dot = flatDot(g, C, 1.7, "dot m");
        place(dot, P((cav[2] + out[2]) / 2, (i - (shape.dots - 1) / 2) * 9, top));
        return dot;
      });
      return { sil, dots };
    },
  };
}

export function mountEncapsulation(host: HTMLElement, label: (layer: Layer) => string): { destroy(): void; relabel(): void } {
  const saved = [...host.childNodes];
  const stage = document.createElement("div");
  stage.className = "encapsulation-stage";
  const svg = mk("svg", { viewBox: "0 0 400 320", "aria-hidden": "true" }, stage);
  const read = document.createElement("p");
  read.className = "encapsulation-read";
  read.setAttribute("aria-hidden", "true");
  host.replaceChildren(stage, read);

  const bag = disposer();
  bag.add(() => host.replaceChildren(...saved));

  // Fitted to a rise of 34, a little past REACH, so nothing leaves the frame in any pose.
  const C = Cam(45, 0.5, 2.1);
  const [x0, y0, x1, y1] = ETHERNET.out;
  const [u0, v0, u1, v1] = DATA.out;
  const peak = DATA.top + 68;
  fit(C, [[x0, y1, 0], [x1, y0, 0], [x1, y1, 0], [u0, v0, peak], [u1, v0, peak], [u0, v1, peak]], 200, 166);
  const P = proj(C);
  const front = facing(C);
  const up = P(0, 0, 0)[1] - P(0, 0, 1)[1];
  const eth = tray(P, C, front, ETHERNET);
  const ip = tray(P, C, front, IP);

  // back to front
  const ethFar = eth.drawFar(mk("g", {}, svg));
  const ethDrops = mk("path", { class: "nf dash" }, svg);
  const ipFarG = mk("g", {}, svg);
  const ipFar = ip.drawFar(ipFarG);
  const ipDrops = mk("path", { class: "nf dash" }, svg);
  const data = solid(svg);
  const [ring, inner] = rings(...DATA.out, 5, 1.8);
  put(data, prism(P, front, ring, inner, DATA.z, DATA.top));
  const lines = [30, 30, 30, 17].map((w, i) => seg(P(u0 + 5, 13.5 - i * 9, DATA.top), P(u0 + 5 + w, 13.5 - i * 9, DATA.top)));
  const text = mk("path", { d: lines.join(""), class: "nf" }, data.g);
  const ipNearG = mk("g", {}, svg);
  const ipNear = ip.drawNear(ipNearG);
  const ethNear = eth.drawNear(mk("g", {}, svg));

  const parts: { layer: Layer; edges: Element[]; dots: Element[] }[] = [
    { layer: "ethernet", edges: [...ethFar, ethNear.sil], dots: ethNear.dots },
    { layer: "ip", edges: [...ipFar, ipNear.sil], dots: ipNear.dots },
    { layer: "data", edges: [data.sil, text], dots: [] },
  ];
  const box = hull(ringAt(P, ring, DATA.z).concat(ringAt(P, ring, DATA.top)));

  /** How far IP and data rise for a pointer at p: all the way near the centre, less further out. */
  function lifts([x, y]: Point): Lifts {
    const d = clamp((FAR - Math.hypot(x - 200, y - 166)) / (FAR - NEAR), 0, 1);
    const share = d * d * (3 - 2 * d);
    return [REST[0] + (REACH - REST[0]) * share, REST[1] + (REACH - REST[1]) * share];
  }

  /** The layer under a point with the trays at these lifts, front to back. */
  function hit([x, y]: Point, [a, b]: Lifts): Layer | null {
    const yi = y + a * up;
    if (holds(eth.wall, x, y)) return "ethernet";
    if (holds(ip.wall, x, yi)) return "ip";
    if (holds(box, x, yi + b * up)) return "data";
    if (holds(ip.body, x, yi)) return "ip";
    return holds(eth.body, x, y) ? "ethernet" : null;
  }

  const drops = (r: Sample[], from: number, to: number): string =>
    extremes(P, r).map((q) => seg(P(q.u, q.v, from), P(q.u, q.v, to))).join("");
  const ipRise = spring(REST[0]);
  const dataRise = spring(REST[1]);
  let drawn = "";
  function draw(): void {
    const a = ipRise.x;
    const b = dataRise.x;
    const pose = `${a} ${b}`;
    if (pose === drawn) return;
    drawn = pose;
    const lift = (z: number): string => `translate(0 ${(-z * up).toFixed(2)})`;
    ipFarG.setAttribute("transform", lift(a));
    ipNearG.setAttribute("transform", lift(a));
    data.g.setAttribute("transform", lift(a + b));
    ethDrops.setAttribute("d", drops(ip.outer, IP.z, IP.z + a));
    ipDrops.setAttribute("d", drops(ring, DATA.z + a, DATA.z + a + b));
  }

  // The kernel's loop ends once tick returns false, and skips a stage that is off screen.
  const board = register(stage, (dt) => {
    const ipMoving = stepS(ipRise, dt);
    const dataMoving = stepS(dataRise, dt);
    draw();
    return ipMoving || dataMoving;
  });
  bag.add(board.unregister);

  let active: Layer = "data";
  const relabel = (): void => {
    read.textContent = label(active);
  };
  function light(layer: Layer): void {
    active = layer;
    for (const part of parts) {
      const on = part.layer === layer;
      for (const el of part.edges) el.classList.toggle("hi", on);
      for (const el of part.dots) el.classList.toggle("m", !on);
    }
    relabel();
  }
  function aim([a, b]: Lifts, layer: Layer): void {
    ipRise.t = a;
    dataRise.t = b;
    if (layer !== active) light(layer);
    board.wake();
  }

  light(active);
  bag.add(
    pointer(stage, {
      move: (point, event) => {
        const to = lifts(point);
        aim(to, hit(point, event.pointerType === "touch" ? REST : to) ?? "data");
      },
      leave: () => aim(REST, "data"),
    }),
  );

  return { destroy: bag.dispose, relabel };
}
