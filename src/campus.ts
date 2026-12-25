/**
 * The network the packet crosses, drawn once in a 2:1 isometric view. The packet
 * stays put and the world slides beneath it, so a frame moves layers and redraws
 * only the small packet drawing.
 */
type Point = [x: number, y: number];

const NS = "http://www.w3.org/2000/svg";
// The route climbs to the router and comes down in the other subnet.
const LEG = 7.4;
const STOPS: Point[] = [
  [0, 2 * LEG],
  [0, LEG],
  [0, 0],
  [LEG, 0],
  [2 * LEG, 0],
];
// How far the packet rises to sit on each device.
const TOPS = [0.5, 0.55, 0.8, 0.55, 0.5];
const VIEW = { x: -20, y: -6, width: 40, height: 20 };

const project = (x: number, y: number, z = 0): Point => [x - y, (x + y) / 2 - z];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const phase = (t: number, from: number, to: number) => {
  const x = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

function add(parent: Element, tag: string, attributes: Record<string, string | number>) {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  parent.append(node);
  return node as SVGElement;
}
const group = (parent: Element, name: string) => add(parent, "g", { class: name });
const face = (parent: Element, name: string, points: Point[]) =>
  add(parent, "polygon", { class: name, points: points.map((p) => p.map((n) => n.toFixed(3)).join()).join(" ") });

/** A box by its ground rectangle and heights, as the three faces that show. */
function box(g: Element, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number) {
  face(g, "left", [project(x0, y1, z0), project(x1, y1, z0), project(x1, y1, z1), project(x0, y1, z1)]);
  face(g, "right", [project(x1, y1, z0), project(x1, y0, z0), project(x1, y0, z1), project(x1, y1, z1)]);
  face(g, "top", [project(x0, y0, z1), project(x1, y0, z1), project(x1, y1, z1), project(x0, y1, z1)]);
}
function line(g: Element, name: string, points: Point[]) {
  add(g, "polyline", { class: name, points: points.map((p) => p.join()).join(" ") });
}

function computer(world: Element, [x, y]: Point, along: "x" | "y", name: string) {
  const g = group(world, name);
  // The screen stands behind the case, so the packet has the case to itself. It
  // turns with the cable, which keeps it off the name on the floor.
  const upright = along === "y";
  if (upright) box(g, x - 1.35, y - 1.0, x + 0.55, y - 0.8, 0.5, 2.1);
  else box(g, x - 1.0, y - 1.35, x - 0.8, y + 0.55, 0.5, 2.1);
  const at = (u: number, v: number) =>
    upright ? project(x - 1.35 + u, y - 0.8, 0.5 + v) : project(x - 0.8, y + 0.55 - u, 0.5 + v);
  face(g, "screen", [at(0.12, 0.14), at(1.78, 0.14), at(1.78, 1.48), at(0.12, 1.48)]);
  for (const [row, width] of [0.9, 1.3, 0.6].entries())
    line(g, "lamp", [at(0.3, 1.22 - row * 0.26), at(0.3 + width, 1.22 - row * 0.26)]);
  if (upright) box(g, x - 0.95, y - 0.75, x + 0.95, y + 0.95, 0, 0.5);
  else box(g, x - 0.75, y - 0.95, x + 0.95, y + 0.95, 0, 0.5);
}
function networkSwitch(world: Element, [x, y]: Point, along: "x" | "y") {
  const g = group(world, "device");
  const [a, b] = along === "x" ? [1.5, 0.9] : [0.9, 1.5];
  box(g, x - a, y - b, x + a, y + b, 0, 0.55);
  // Eight ports on the long side that faces the viewer.
  const at = (u: number, z: number) => (along === "x" ? project(x - a + u, y + b, z) : project(x + a, y + b - u, z));
  for (let i = 0; i < 8; i++) {
    const u = 0.2 + i * 0.335;
    face(g, "port", [at(u, 0.12), at(u + 0.23, 0.12), at(u + 0.23, 0.32), at(u, 0.32)]);
    line(g, "lamp", [at(u, 0.43), at(u + 0.12, 0.43)]);
  }
}
function router(world: Element) {
  const g = group(world, "device");
  const [rx, ry, h] = [2.1, 1.05, 0.8];
  add(g, "path", { class: "left", d: `M${-rx} ${-h}V0A${rx} ${ry} 0 0 0 ${rx} 0V${-h}Z` });
  add(g, "ellipse", { class: "top", cx: 0, cy: -h, rx, ry });
  // The four arrows every network diagram puts on a router: two in, two out.
  for (const [dx, dy, out] of [[1, 0, 1], [-1, 0, 1], [0, 1, 0], [0, -1, 0]] as const) {
    const at = (r: number, side = 0) => project(dx * r + dy * side, dy * r + dx * side, h);
    const [tip, back] = out ? [1.32, 1.1] : [0.86, 1.08];
    line(g, "lamp", [at(0.86), at(1.32)]);
    line(g, "lamp", [at(back, 0.16), at(tip), at(back, -0.16)]);
  }
}

/** An open tray, in two parts: what it carries is painted between them. */
function tray(back: Element, front: Element, r: number, h: number) {
  const i = r - 0.09;
  const ring = (n: number, z: number) => [project(-n, -n, z), project(n, -n, z), project(n, n, z), project(-n, n, z)];
  face(back, "top", ring(r, h));
  face(back, "inside", ring(i, h));
  face(front, "left", [project(-r, r, 0), project(r, r, 0), project(r, r, h), project(-r, r, h)]);
  face(front, "right", [project(r, r, 0), project(r, -r, 0), project(r, -r, h), project(r, r, h)]);
  face(front, "top", [
    project(-r, r, h), project(r, r, h), project(r, -r, h),
    project(i, -i, h), project(i, i, h), project(-i, i, h),
  ]);
}

export function createCampus(host: HTMLElement) {
  const world = document.createElementNS(NS, "svg");
  world.setAttribute("class", "world");
  world.setAttribute("viewBox", `${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`);
  const packet = document.createElementNS(NS, "svg");
  packet.setAttribute("class", "packet");
  packet.setAttribute("viewBox", "-2 -3.4 4 4.4");

  // The two subnets, as floors either side of the router.
  const pad = (name: string, x0: number, y0: number, x1: number, y1: number) =>
    face(world, name, [project(x0, y0), project(x1, y0), project(x1, y1), project(x0, y1)]);
  pad("floor", -4.3, 3.4, 4.6, 2 * LEG + 4.4);
  pad("floor second", 3.4, -4.3, 2 * LEG + 4.4, 4.6);

  const wire = (points: Point[], name: string) => line(world, name, points.map(([x, y]) => project(x, y)));
  wire([[0, LEG], [3.2, LEG], [3.2, 2 * LEG]], "wire");
  wire([[LEG, 0], [LEG, 3.2], [2 * LEG, 3.2]], "wire");
  wire(STOPS, "wire live");

  // Names lie on the floor beside the cable: x runs down to the right, y down to the left.
  // Type is set at 100 units and scaled down: browsers cannot shape letters a few units tall.
  const name = (text: string, x: number, y: number, matrix: string, anchor: string) => {
    const [px, py] = project(x, y);
    add(world, "text", { transform: `matrix(${matrix} ${px} ${py}) scale(.0255)`, "text-anchor": anchor }).textContent = text;
  };
  const climbing = "1 -.5 1 .5";
  const falling = "1 .5 -1 .5";
  name("PC1", -1.7, 2 * LEG + 3.6, climbing, "start");
  name("SW1", -1.7, LEG + 2.6, climbing, "start");
  name("R1", -1.7, 2.1, climbing, "middle");
  name("SW2", LEG - 2.3, -1.7, falling, "start");
  name("PC3", 2 * LEG - 0.9, -1.5, falling, "start");

  router(world);
  networkSwitch(world, STOPS[1]!, "y");
  networkSwitch(world, STOPS[3]!, "x");
  computer(world, STOPS[0]!, "y", "device");
  computer(world, STOPS[4]!, "x", "device");
  computer(world, [3.2, 2 * LEG], "y", "device idle");
  computer(world, [2 * LEG, 3.2], "x", "device idle");

  const shadow = face(packet, "shadow", [project(-0.8, -0.8), project(0.8, -0.8), project(0.8, 0.8), project(-0.8, 0.8)]);
  // Painted back to front: both frames' far sides, the IP packet, then their near sides.
  const body = group(packet, "body");
  const backs = [group(body, "ethernet"), group(body, "ethernet second")];
  const ip = group(body, "ip");
  const fronts = [group(body, "ethernet"), group(body, "ethernet second")];
  backs.forEach((back, i) => tray(back, fronts[i]!, 0.78, 0.5));
  const core = [group(ip, "ip"), group(ip, "data"), group(ip, "ip")] as const;
  tray(core[0], core[2], 0.62, 0.72);
  box(core[1], -0.44, -0.44, 0.44, 0.44, 0.1, 0.92);
  const [tx, ty] = project(0, 0.62, 0.17);
  const ttl = ["64", "63"].map((value) => {
    const text = add(core[2], "text", { transform: `matrix(1 .5 0 1 ${tx} ${ty}) scale(.0056)`, "text-anchor": "middle" });
    text.textContent = value;
    return text;
  });

  host.append(world, packet);
  const move = (node: SVGElement, x: number, y: number) => node.setAttribute("transform", `translate(${x.toFixed(3)} ${y.toFixed(3)})`);
  let unit = 0;
  let anchor: Point = [0, 0];
  let last: [number, number] = [0, 0];

  /** p is the stop reached, 0 to 4; work is how far the router has got, 0 to 1. */
  function render(p: number, work: number) {
    last = [p, work];
    const from = Math.min(3, Math.floor(p));
    const t = p - from;
    const [a, b] = [STOPS[from]!, STOPS[from + 1]!];
    const [x, y] = project(mix(a[0], b[0], t), mix(a[1], b[1], t));
    world.style.transform = `translate3d(${anchor[0] - (x - VIEW.x) * unit}px, ${anchor[1] - (y - VIEW.y) * unit}px, 0)`;
    // Down onto the cable just after one device, up onto the next just before it.
    const z = TOPS[from]! * (1 - phase(t, 0.12, 0.34)) + TOPS[from + 1]! * phase(t, 0.66, 0.88);
    move(body, 0, -z);
    move(shadow, 0, -z);
    const lift = phase(work, 0, 0.25) - phase(work, 0.76, 1);
    move(ip, 0, -0.06 - lift * 1.15);
    const gone = phase(work, 0.26, 0.5);
    const come = phase(work, 0.5, 0.74);
    for (const part of [backs[0]!, fronts[0]!]) {
      move(part, -1.5 * gone, 0.75 * gone);
      part.style.opacity = String(1 - gone);
    }
    for (const part of [backs[1]!, fronts[1]!]) {
      move(part, 1.5 * (1 - come), 0.75 * (1 - come));
      part.style.opacity = String(come);
    }
    // The frame would cut the number in half, so it shows only while the packet is out.
    ttl.forEach((text, i) => (text.style.opacity = work < 0.5 === (i === 0) ? String(lift) : "0"));
  }
  function layout() {
    const { clientWidth: w, clientHeight: h } = host;
    const phone = w <= 740;
    unit = phone ? Math.min(w / 5.6, h / 11.5) : Math.min(w / 14, h / 8.8);
    anchor = [w * (phone ? 0.5 : 0.51), h * (phone ? 0.5 : 0.56)];
    world.style.width = VIEW.width * unit + "px";
    packet.style.width = 4 * unit + "px";
    packet.style.left = anchor[0] - 2 * unit + "px";
    packet.style.top = anchor[1] - 3.4 * unit + "px";
    render(...last);
  }
  return { layout, render };
}
