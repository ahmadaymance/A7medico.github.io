// Circuit traces that move behind the page. One WebGL canvas, never in the document, draws
// the window; each section then copies out the part it covers. The lines are the contours
// of a distance field with an octagonal metric, so they only ever turn 45 degrees.
type Host = { node: HTMLElement; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; inks?: number[] };
type Packet = { x: number; y: number; level: number; heading: number; age: number; life: number };

// Where each centre rests in the repeating tile, then half its flat core and its plate, in units.
const centres = [
  [0.1, 0.2, 0.1, 0, 0.17],
  [0.42, 0.66, 0.26, 0, 0.13],
  [0.7, 0.14, 0, 0.12, 0.11],
  [0.9, 0.74, 0.08, 0.05, 0.2],
  [0.6, 0.42, 0.05, 0, 0.04],
] as const;
const packetCount = 3;
const spacing = 18;
const bundle = 13;
const strands = 6;
const corner = 10;
const blend = 16;
const wall = 130;
const reach = 260;
const pull = 44;

const vertex = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0, 1); }`;

// field() further down repeats this arithmetic, to steer the packets.
const fragment = `#version 300 es
precision highp float;
uniform vec2 view, shift, tile, seam;
uniform float ratio;
uniform vec4 centre[${centres.length}];
uniform float plate[${centres.length}];
uniform vec3 pointer;
uniform vec4 packet[${packetCount}];
uniform vec4 plateInk, lineInk, pulseInk;
out vec4 colour;
float join(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * k * .25;
}
float octagon(vec2 p) {
  p = abs(p);
  return -join(-max(p.x, p.y), -(p.x + p.y) * .70711, ${corner}.);
}
float field(vec2 p) {
  float f = 1e4;
  for (int i = 0; i < ${centres.length}; i++) {
    vec2 q = p - centre[i].xy;
    q = abs(q - tile * floor(q / tile + .5));
    f = join(f, octagon(max(q - centre[i].zw, 0.)) - plate[i], ${blend}.);
  }
  float near = max(0., 1. - octagon(p - pointer.xy) / ${reach}.);
  f -= pointer.z * ${pull}. * near * near;
  float y = p.y - shift.y;
  return -join(-f, max(seam.x - y, y - seam.y) - ${wall}., ${corner}.);
}
vec4 over(vec4 ink, float amount, vec4 under) {
  float a = ink.a * amount;
  return vec4(ink.rgb * a, a) + under * (1. - a);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, view.y * ratio - gl_FragCoord.y) / ratio + shift;
  float f = field(p);
  float grade = max(length(vec2(dFdx(f), dFdy(f))) * ratio, .001);
  colour = over(plateInk, clamp(.5 - f / grade * ratio, 0., 1.), vec4(0));
  float level = floor(f / ${spacing}. + .5);
  float off = abs(f - level * ${spacing}.) / grade;
  if (level < 1.) return;
  if (mod(level - 1., ${bundle}.) < ${strands}.)
    colour = over(lineInk, clamp((.5 - off) * ratio + .5, 0., 1.), colour);
  for (int i = 0; i < ${packetCount}; i++)
    if (level == packet[i].z)
      colour = over(pulseInk, clamp((1. - off) * ratio + .5, 0., 1.)
        * clamp((packet[i].w - distance(p, packet[i].xy)) * ratio, 0., 1.), colour);
}`;

function join(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}
function octagon(x: number, y: number) {
  const a = Math.abs(x);
  const b = Math.abs(y);
  return -join(-Math.max(a, b), -(a + b) * 0.70711, corner);
}

export function createGround() {
  const screen = document.createElement("canvas");
  const gl = screen.getContext("webgl2", { antialias: false, depth: false });
  if (!gl) return { still() {} };
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return { still() {} };
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corners = gl.getAttribLocation(program, "at");
  gl.enableVertexAttribArray(corners);
  gl.vertexAttribPointer(corners, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.SCISSOR_TEST);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = {
    view: at("view"), shift: at("shift"), tile: at("tile"), seam: at("seam"), ratio: at("ratio"),
    centre: at("centre"), plate: at("plate"), pointer: at("pointer"), packet: at("packet"),
    inks: [at("plateInk"), at("lineInk"), at("pulseInk")],
  };

  const hosts: Host[] = [...document.querySelectorAll<HTMLElement>(".traces")].map((node) => {
    const canvas = document.createElement("canvas");
    canvas.width = 0;
    node.append(canvas);
    node.classList.add("live");
    return { node, canvas, ctx: canvas.getContext("2d")! };
  });
  const gallery = document.querySelector<HTMLElement>(".gallery .traces")!;
  const scene = document.querySelector("#packet")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const mouse = matchMedia("(hover:hover) and (pointer:fine)");
  const visible = new Set<Host>();
  const packets: Packet[] = [];
  const aim = { x: 0, y: 0, on: 0 };
  const pointer = { x: 0, y: 0, on: 0 };
  let paused = false;
  let lost = false;
  let frame = 0;
  let last = 0;
  let seen = 0;
  let time = 0;
  let width = 0, height = 0, ratio = 1;
  let shiftX = 0, shiftY = 0;
  let tileX = 1, tileY = 1;
  let seamTop = 0, seamEnd = 0;
  const spots = new Float32Array(centres.length * 4);
  const plates = new Float32Array(centres.length);
  const trail = new Float32Array(packetCount * 4);

  function measure() {
    width = innerWidth;
    height = innerHeight;
    ratio = Math.min(devicePixelRatio, 1.5);
    screen.width = Math.ceil(width * ratio);
    screen.height = Math.ceil(height * ratio);
    gl!.viewport(0, 0, screen.width, screen.height);
    // Upright windows need the same number of plates as wide ones, only smaller.
    const unit = Math.sqrt(width * height);
    tileX = Math.max(width, unit) * 1.5;
    tileY = Math.max(height, unit) * 1.5;
    centres.forEach(([, , wide, tall, size], i) => {
      spots[i * 4 + 2] = wide * unit;
      spots[i * 4 + 3] = tall * unit;
      plates[i] = size * unit;
    });
  }
  function field(x: number, y: number) {
    let f = 1e4;
    for (let i = 0; i < centres.length; i++) {
      let dx = x - spots[i * 4]!;
      let dy = y - spots[i * 4 + 1]!;
      dx = Math.abs(dx - tileX * Math.floor(dx / tileX + 0.5));
      dy = Math.abs(dy - tileY * Math.floor(dy / tileY + 0.5));
      f = join(f, octagon(Math.max(dx - spots[i * 4 + 2]!, 0), Math.max(dy - spots[i * 4 + 3]!, 0)) - plates[i]!, blend);
    }
    const near = Math.max(0, 1 - octagon(x - pointer.x, y - pointer.y) / reach);
    f -= pointer.on * pull * near * near;
    // The packet scene has no traces, so lines and plates turn away before they reach it.
    const down = y - shiftY;
    return -join(-f, Math.max(seamTop - down, down - seamEnd) - wall, corner);
  }
  function slope(x: number, y: number) {
    return [(field(x + 1, y) - field(x - 1, y)) / 2, (field(x, y + 1) - field(x, y - 1)) / 2] as const;
  }
  // Slide a packet straight across the lines until it sits on its own.
  function settle(packet: Packet) {
    const [gx, gy] = slope(packet.x, packet.y);
    const steep = Math.max(0.2, gx * gx + gy * gy);
    const miss = Math.max(-20, Math.min(20, packet.level * spacing - field(packet.x, packet.y)));
    packet.x += (miss * gx) / steep;
    packet.y += (miss * gy) / steep;
    return Math.abs(miss);
  }
  function launch(packet: Packet) {
    packet.x = shiftX + Math.random() * width;
    packet.y = shiftY + Math.random() * height;
    const level = Math.max(1, Math.round(field(packet.x, packet.y) / spacing));
    packet.level = level - ((level - 1) % bundle) + Math.floor(Math.random() * strands);
    packet.heading = Math.random() < 0.5 ? -1 : 1;
    packet.life = 5 + Math.random() * 4;
    for (let i = 0; i < 16; i++) settle(packet);
    // Too far from any line of its own: try another place next frame.
    packet.age = settle(packet) > 2 ? packet.life : -Math.random();
  }
  function travel(packet: Packet, step: number) {
    packet.age += step;
    const x = packet.x - shiftX;
    const y = packet.y - shiftY;
    if (packet.age > packet.life || x < -80 || y < -80 || x > width + 80 || y > height + 80) launch(packet);
    const [gx, gy] = slope(packet.x, packet.y);
    const steep = Math.max(0.2, Math.hypot(gx, gy));
    packet.x += (-gy / steep) * packet.heading * step * 240;
    packet.y += (gx / steep) * packet.heading * step * 240;
    settle(packet);
  }

  // Three inks for each ground, kept as hex colours in the stylesheet.
  const known = new Map<string, number[]>();
  function inks(node: HTMLElement) {
    const ground = node.closest<HTMLElement>("[data-ground]")?.dataset.ground ?? "";
    let found = known.get(ground);
    if (!found) {
      const style = getComputedStyle(node);
      found = ["--plate", "--trace", "--pulse"].flatMap((name) => {
        const hex = style.getPropertyValue(name).trim().slice(1).padEnd(8, "f");
        return [0, 2, 4, 6].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      });
      known.set(ground, found);
    }
    return found;
  }

  function draw(step: number, still: boolean) {
    // At rest the pattern keeps to the window, so scrolling moves nothing in it.
    shiftX = still ? 0 : -parseFloat(gallery.style.getPropertyValue("--slide") || "0");
    shiftY = still ? 0 : scrollY * 0.14;
    const rect = scene.getBoundingClientRect();
    seamTop = rect.top;
    seamEnd = rect.bottom;
    centres.forEach(([x, y], i) => {
      spots[i * 4] = x * tileX + 110 * Math.sin(time * 0.13 * (1 + i * 0.13) + i * 2.4);
      spots[i * 4 + 1] = y * tileY + 80 * Math.sin(time * 0.11 * (1.4 - i * 0.11) + i * 1.7);
    });
    const ease = 1 - Math.exp(-step * 5);
    pointer.on = still ? 0 : pointer.on + (aim.on - pointer.on) * ease;
    pointer.x += (aim.x + shiftX - pointer.x) * ease;
    pointer.y += (aim.y + shiftY - pointer.y) * ease;
    trail.fill(-1);
    if (!still)
      for (let i = 0; i < packetCount; i++) {
        const packet = (packets[i] ??= { x: 0, y: 0, level: 0, heading: 1, age: 1, life: 0 });
        travel(packet, step);
        const grown = Math.min(1, packet.age * 3, (packet.life - packet.age) * 3);
        trail.set([packet.x, packet.y, packet.level, 22 * grown], i * 4);
      }

    gl!.uniform2f(uniforms.view, width, screen.height / ratio);
    gl!.uniform1f(uniforms.ratio, ratio);
    gl!.uniform2f(uniforms.shift, shiftX, shiftY);
    gl!.uniform2f(uniforms.tile, tileX, tileY);
    gl!.uniform2f(uniforms.seam, seamTop, seamEnd);
    gl!.uniform4fv(uniforms.centre, spots);
    gl!.uniform1fv(uniforms.plate, plates);
    gl!.uniform3f(uniforms.pointer, pointer.x, pointer.y, pointer.on);
    gl!.uniform4fv(uniforms.packet, trail);
    for (const host of visible) {
      const { canvas, ctx } = host;
      const area = canvas.getBoundingClientRect();
      const left = Math.round(area.left * ratio);
      const top = Math.round(area.top * ratio);
      const w = Math.round(area.width * ratio);
      const h = Math.round(area.height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const x = Math.max(0, left);
      const y = Math.max(0, top);
      const across = Math.min(screen.width, left + w) - x;
      const down = Math.min(screen.height, top + h) - y;
      if (across <= 0 || down <= 0) continue;
      const next = inks(host.node);
      const fade = still ? 1 : 1 - Math.exp(-step * 7);
      const now = (host.inks = host.inks?.map((v, i) => v + (next[i]! - v) * fade) ?? next);
      uniforms.inks.forEach((ink, i) => gl!.uniform4fv(ink, now, i * 4, 4));
      gl!.scissor(x, screen.height - y - down, across, down);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(screen, x, y, across, down, x - left, y - top, across, down);
    }
  }
  function loop(now: number) {
    frame = 0;
    if (lost || !visible.size || document.hidden) return;
    const still = paused || calm.matches;
    // A fast screen gains nothing from more than 60 or so drawings a second between scrolls.
    if (!still && scrollY === seen && now - last < 12) return wake();
    seen = scrollY;
    const step = still ? 0 : Math.min((now - last) / 1000, 0.05);
    last = now;
    time += step;
    draw(step, still);
    if (!still) wake();
  }
  function wake() {
    if (!frame) frame = requestAnimationFrame(loop);
  }

  const watch = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const host = hosts.find(({ node }) => node === entry.target)!;
      if (entry.isIntersecting) visible.add(host);
      else {
        visible.delete(host);
        // Give the memory back until the section returns.
        host.canvas.width = 0;
      }
    }
    wake();
  });
  const resized = new ResizeObserver(wake);
  for (const { node } of hosts) {
    watch.observe(node);
    resized.observe(node);
  }
  measure();
  addEventListener("resize", () => {
    measure();
    wake();
  });
  addEventListener("scroll", wake, { passive: true });
  document.addEventListener("visibilitychange", wake);
  calm.addEventListener("change", wake);
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    known.clear();
    wake();
  });
  addEventListener("pointermove", (event) => {
    if (!mouse.matches) return;
    aim.x = event.clientX;
    aim.y = event.clientY;
    if (aim.on) return;
    // Start where the pointer came in, not where it left.
    aim.on = 1;
    pointer.x = aim.x + shiftX;
    pointer.y = aim.y + shiftY;
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => (aim.on = 0));
  // The drawn traces in the stylesheet take over again.
  screen.addEventListener("webglcontextlost", () => {
    lost = true;
    for (const { node } of hosts) node.classList.remove("live");
  });
  return {
    still(value: boolean) {
      paused = value;
      wake();
    },
  };
}
