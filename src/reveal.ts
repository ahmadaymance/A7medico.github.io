// The pointer opens the hero and shows the same name as it travels on the wire: its ASCII bytes.
const DROPS = 14;
const vertex = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`;
const fragment = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float ratio, time, floorY;
uniform vec3 drops[${DROPS}];
uniform vec4 keep;
uniform sampler2D ink;
out vec4 color;
void main() {
  vec2 p = vec2(gl_FragCoord.x / ratio, size.y - gl_FragCoord.y / ratio);
  vec2 wave = vec2(sin(p.y * .021 + time * 1.3), cos(p.x * .018 + time)) * 10.;
  float field = 0.;
  for (int i = 0; i < ${DROPS}; i++) {
    vec2 d = p + wave - drops[i].xy;
    field += drops[i].z * drops[i].z / (dot(d, d) + 1.);
  }
  // Flow around the introduction and the footer links instead of covering them.
  vec2 outside = max(abs(p - keep.xy) - keep.zw, 0.);
  field *= smoothstep(8., 80., length(outside)) * smoothstep(4., 60., floorY - p.y);
  float edge = fwidth(field) + .001;
  float alpha = smoothstep(1. - edge, 1. + edge, field);
  float rim = 1. - smoothstep(1., 1.7, field);
  color = vec4(texture(ink, (p + wave * rim * 1.6) / size).rgb, 1.) * alpha;
}`;

export function createReveal(hero: HTMLElement) {
  const canvas = hero.querySelector<HTMLCanvasElement>(".reveal")!;
  const pitch = hero.querySelector<HTMLElement>(".pitch")!;
  const base = hero.querySelector<HTMLElement>(".base")!;
  const names = [...hero.querySelectorAll<HTMLElement>("h1 span, h1 strong")];
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true });
  const program = gl?.createProgram();
  if (gl && program) {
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
  }
  // The hero is complete without the effect, so an unsupported GPU just skips it.
  if (!gl || !program || !gl.getProgramParameter(program, gl.LINK_STATUS))
    return { render() {}, resize() {}, clear() {} };

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const at = {
    size: uniform("size"),
    ratio: uniform("ratio"),
    time: uniform("time"),
    floorY: uniform("floorY"),
    drops: uniform("drops"),
    keep: uniform("keep"),
  };

  let w = 0,
    h = 0,
    ratio = 1,
    stale = true,
    energy = 0,
    open = false,
    entering = true,
    touched = matchMedia("(prefers-reduced-motion:reduce)").matches,
    demo = 0;
  let pointer = { x: 0, y: 0 };
  const chain = Array.from({ length: DROPS }, () => ({ x: 0, y: 0 }));
  const data = new Float32Array(DROPS * 3);

  // Convert viewport coordinates to the hero's own, undoing its scroll scale.
  function local(x: number, y: number) {
    const box = canvas.getBoundingClientRect();
    const scale = box.width / w || 1;
    return { x: (x - box.left) / scale, y: (y - box.top) / scale };
  }
  function hex(char: string) {
    return char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0");
  }
  function drawInk() {
    stale = false;
    const sheet = document.createElement("canvas");
    sheet.width = canvas.width;
    sheet.height = canvas.height;
    const ctx = sheet.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.fillStyle = "#ff7a1a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#10110f";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    // Measure letters at rest: scrolling pulls the two names apart.
    const lines = names.map((name) => {
      const shift = name.style.translate;
      name.style.translate = "none";
      const text = name.firstChild as Text;
      const boxes = [...text.data].map((char, i) => {
        const range = document.createRange();
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const box = range.getBoundingClientRect();
        return { char, ...local(box.left + box.width / 2, box.top + box.height / 2) };
      });
      name.style.translate = shift;
      return boxes;
    });
    const large = w * 0.08;
    ctx.font = `700 ${large}px Space, monospace`;
    // Narrow letters such as I need more room for two digits than they occupy.
    for (const letters of lines) {
      let previous = -Infinity;
      for (const { char, x, y } of letters) {
        previous = Math.max(x, previous + large * 1.42);
        ctx.fillText(hex(char), previous, y);
      }
    }

    const message =
      "Ahmad Ayman Ismail / Computer Engineer / Network & Security / Full-Stack Development / Riyadh / ";
    const cell = 34;
    const line = 27;
    ctx.font = "500 13px Space, monospace";
    ctx.globalAlpha = 0.62;
    let i = 0;
    for (let y = line; y < h; y += line) {
      if (lines.some((letters) => Math.abs(y - letters[0]!.y) < large * 0.85)) continue;
      for (let x = cell; x < w; x += cell) ctx.fillText(hex(message[i++ % message.length]!), x, y);
    }
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, sheet);
  }

  function resize() {
    ratio = Math.min(devicePixelRatio, 1.5);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    gl!.viewport(0, 0, canvas.width, canvas.height);
    stale = true;
  }
  function follow(event: PointerEvent) {
    touched = true;
    pointer = local(event.clientX, event.clientY);
    // Start a fresh opening under the pointer, not from wherever it last closed.
    if (energy < 0.02) chain.forEach((drop) => Object.assign(drop, pointer));
    open = true;
  }
  hero.addEventListener("pointermove", follow);
  hero.addEventListener("pointerdown", follow);
  hero.addEventListener("pointerleave", () => { open = false; });
  hero.addEventListener("pointercancel", () => { open = false; });

  function clear() {
    energy = 0;
    open = false;
    gl!.clear(gl!.COLOR_BUFFER_BIT);
  }
  function render(time: number, step: number) {
    // The bytes line up with the letters only once the entrance has settled.
    if (entering) {
      entering =
        document.documentElement.classList.contains("opening") ||
        names.some((name) => name.getAnimations().some((a) => a.playState === "running"));
      if (entering) return;
    }
    // One pass down through both names after the entrance shows that the hero responds.
    if (!touched) {
      demo += step;
      const f = (demo - 0.3) / 2;
      if (f > 0) {
        if (stale) drawInk();
        const first = names[0]!.getBoundingClientRect();
        const last = names[1]!.getBoundingClientRect();
        const travel = f * f * (3 - 2 * f);
        pointer = local(
          first.left + (last.right - first.left) * travel,
          first.top + first.height / 2 + (last.top + last.height / 2 - first.top - first.height / 2) * travel,
        );
        if (!open) chain.forEach((drop) => Object.assign(drop, pointer));
        open = f < 1;
        if (f >= 1) touched = true;
      }
    }
    const rate = 1 - Math.exp(-step * (open ? 7 : 4));
    energy += ((open ? 1 : 0) - energy) * rate;
    if (energy < 0.01) {
      if (energy) clear();
      return;
    }
    if (stale) drawInk();
    const radius = Math.max(62, Math.min(w * 0.1, 170)) * energy;
    let lead = pointer;
    chain.forEach((drop, i) => {
      const pull = 1 - Math.exp(-step * (i ? 30 : 16));
      drop.x += (lead.x - drop.x) * pull;
      drop.y += (lead.y - drop.y) * pull;
      lead = drop;
      data.set([drop.x, drop.y, radius * 0.5 * (1 - i / DROPS)], i * 3);
    });
    const text = pitch.getBoundingClientRect();
    const a = local(text.left, text.top);
    const b = local(text.right, text.bottom);
    gl!.uniform2f(at.size, w, h);
    gl!.uniform1f(at.ratio, ratio);
    gl!.uniform1f(at.time, time);
    gl!.uniform1f(at.floorY, local(0, base.getBoundingClientRect().top).y);
    gl!.uniform3fv(at.drops, data);
    gl!.uniform4f(at.keep, (a.x + b.x) / 2, (a.y + b.y) / 2, (b.x - a.x) / 2, (b.y - a.y) / 2);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }
  resize();
  document.fonts.ready.then(() => { stale = true; });
  return { render, resize, clear };
}
