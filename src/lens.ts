// A lens over the hero. Under it the ground turns over, the jacket comes off the cable and
// the name is laid out in circuit traces.
export type Inside = {
  /** Middle of the rope from the boot upwards, in window pixels. */
  spine: [number, number][];
  /** The connector: where its contacts are, how far it is turned, and pixels per photo unit. */
  plug: { x: number; y: number; angle: number; unit: number; mirror: number; photo: HTMLImageElement };
};
type Point = { x: number; y: number };
const PAIRS = ["#2f6be0", "#ff7a1a", "#22a052", "#8a5230"];
const LINKS = 12;

export function createLens(hero: HTMLElement, inside: () => Inside | undefined) {
  const canvas = document.createElement("canvas");
  canvas.className = "lens";
  canvas.setAttribute("aria-hidden", "true");
  const heading = hero.querySelector("h1")!;
  heading.after(canvas);
  const ctx = canvas.getContext("2d")!;
  const lines = [...heading.children] as HTMLElement[];
  const kept = [...hero.querySelectorAll<HTMLElement>(".pitch > *, .base")];
  const fine = matchMedia("(hover:hover) and (pointer:fine)");
  const name = document.createElement("canvas");

  // The hero can hold still while the page scrolls, so ask how far it has really moved.
  const sunk = () => -hero.getBoundingClientRect().top;
  const moved = () => heading.style.scale !== "";

  let on = false;
  let stale = false;
  let frame = 0;
  let last = 0;
  let ratio = 1;
  let radius = 0;
  let grown = 0;
  let paper = "";
  let board: CanvasPattern;
  let ink = "";
  let safe: DOMRect[] = [];
  let tour: Point[] = [];
  let begun = -1;
  let held = false;
  let target: Point = { x: 0, y: 0 };
  let chain: Point[] = [];
  let dirty = [0, 0, 0, 0];

  // Rings inside each letter, like traces that run side by side round a board.
  function etch() {
    const pen = name.getContext("2d")!;
    const scrap = document.createElement("canvas");
    scrap.width = name.width = canvas.width;
    scrap.height = name.height = canvas.height;
    const draft = scrap.getContext("2d")!;
    for (const line of lines) {
      const style = getComputedStyle(line);
      const size = parseFloat(style.fontSize);
      const gap = Math.max(3.2, size * 0.023);
      const text = line.firstChild!;
      draft.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
      const metrics = draft.measureText("d");
      for (let i = 0; i < text.textContent!.length; i++) {
        const range = document.createRange();
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const box = range.getBoundingClientRect();
        const letter = text.textContent![i]!.toLowerCase();
        const x = box.left;
        const middle = box.top + sunk() + box.height / 2;
        const y = middle + (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
        draft.setTransform(1, 0, 0, 1, 0, 0);
        draft.globalCompositeOperation = "source-over";
        draft.clearRect(0, 0, scrap.width, scrap.height);
        draft.setTransform(ratio, 0, 0, ratio, 0, 0);
        draft.lineJoin = "bevel";
        const weight = Math.max(1, gap * 0.3);
        for (let ring = 5; ring >= 0; ring--) {
          draft.lineWidth = 2 * (ring * gap + weight);
          draft.strokeStyle = ring === 1 ? "#e85f00" : ink;
          draft.strokeText(letter, x, y);
          if (!ring) break;
          draft.lineWidth = 2 * ring * gap;
          draft.strokeStyle = paper;
          draft.strokeText(letter, x, y);
        }
        draft.globalCompositeOperation = "destination-in";
        draft.fillText(letter, x, y);
        pen.drawImage(scrap, 0, 0);
      }
    }
  }

  function layout() {
    if (!on) return;
    // The dive moves the words, so places taken now would be wrong.
    stale = moved();
    ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(hero.clientWidth * ratio);
    canvas.height = Math.round(hero.offsetHeight * ratio);
    const style = getComputedStyle(document.documentElement);
    paper = style.getPropertyValue("--fg");
    ink = style.getPropertyValue("--bg");
    radius = Math.min(innerWidth * 0.2, innerHeight * 0.2, 210);
    const place = (node: Element | Range) => {
      const box = node.getBoundingClientRect();
      return new DOMRect(box.x, box.y + sunk(), box.width, box.height);
    };
    safe = kept.map(place);
    const [first, second] = lines.map((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      return place(range);
    });
    const rope = inside();
    const high = rope?.spine[Math.floor(rope.spine.length * 0.75)];
    const low = rope?.plug;
    const at = (box: DOMRect, share: number) => ({ x: box.x + box.width * share, y: box.y + box.height * 0.56 });
    tour = [
      at(first!, 0.1),
      at(first!, 0.9),
      ...(high ? [{ x: high[0], y: high[1] + sunk() }] : []),
      ...(low ? [{ x: low.x + low.mirror * low.unit * 110, y: low.y - low.unit * 170 + sunk() }] : []),
      at(second!, 0.9),
      at(second!, 0.1),
    ];
    // The board everything is laid out on: a pad every 24px.
    const pad = document.createElement("canvas");
    pad.width = pad.height = Math.round(24 * ratio);
    const dot = pad.getContext("2d")!;
    dot.scale(ratio, ratio);
    dot.globalAlpha = 0.22;
    dot.strokeStyle = ink;
    dot.arc(12, 12, 2.2, 0, 2 * Math.PI);
    dot.stroke();
    board = ctx.createPattern(pad, "repeat")!;
    board.setTransform(new DOMMatrix().scale(24 / pad.width));
    etch();
  }

  // As wide as it can be without touching anything there is to read or press.
  function room({ x, y }: Point) {
    let free = y - 76;
    for (const box of safe)
      free = Math.min(free, Math.hypot(
        Math.max(box.left - x, 0, x - box.right),
        Math.max(box.top - y, 0, y - box.bottom),
      ) - 8);
    return Math.max(0, free);
  }

  function outline(time: number) {
    const path = new Path2D();
    const blobs = chain.map((point, i) => ({
      ...point,
      r: Math.min(room(point), grown * radius * (i ? 0.9 - (0.62 * i) / LINKS : 1) * (1 + 0.05 * Math.sin(time / 420 + i * 0.9))),
    })).filter((blob) => blob.r > 0.5);
    let [left, top, right, bottom] = [Infinity, Infinity, 0, 0];
    blobs.forEach((a, i) => {
      // Only the leading drop is seen whole, so only it is less than round.
      if (i) {
        path.moveTo(a.x + a.r, a.y);
        path.arc(a.x, a.y, a.r, 0, 2 * Math.PI);
      } else {
        for (let step = 0; step <= 72; step++) {
          const turn = (step * Math.PI) / 36;
          const r = a.r * (0.955 + 0.03 * Math.sin(3 * turn + time / 700) + 0.015 * Math.sin(5 * turn - time / 520));
          path.lineTo(a.x + r * Math.cos(turn), a.y + r * Math.sin(turn));
        }
        path.closePath();
      }
      left = Math.min(left, a.x - a.r);
      top = Math.min(top, a.y - a.r);
      right = Math.max(right, a.x + a.r);
      bottom = Math.max(bottom, a.y + a.r);
      const b = blobs[i + 1];
      const apart = b && Math.hypot(b.x - a.x, b.y - a.y);
      if (!b || !apart || apart <= Math.abs(a.r - b.r)) return;
      // Never bridge across something the drops themselves keep clear of.
      for (const t of [0.2, 0.4, 0.6, 0.8])
        if (room({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) < a.r + (b.r - a.r) * t) return;
      // The two outer tangents join neighbouring drops into one body.
      const turn = Math.atan2(b.y - a.y, b.x - a.x);
      const open = Math.acos((a.r - b.r) / apart);
      path.moveTo(a.x + a.r * Math.cos(turn - open), a.y + a.r * Math.sin(turn - open));
      path.lineTo(b.x + b.r * Math.cos(turn - open), b.y + b.r * Math.sin(turn - open));
      path.lineTo(b.x + b.r * Math.cos(turn + open), b.y + b.r * Math.sin(turn + open));
      path.lineTo(a.x + a.r * Math.cos(turn + open), a.y + a.r * Math.sin(turn + open));
      path.closePath();
    });
    return { path, box: [left - 2, top - 2, right + 2, bottom + 2] };
  }

  // Four pairs, each two wires turning about each other, drawn far side first.
  function wires({ spine, plug }: Inside, box: number[]) {
    const { unit } = plug;
    const wide = 6.2 * unit;
    const reach = 40 * unit;
    let along = 0;
    const rows = spine.map(([x, y], i) => {
      const [ax, ay] = spine[Math.max(0, i - 1)]!;
      const [bx, by] = spine[Math.min(spine.length - 1, i + 1)]!;
      const length = Math.hypot(bx - ax, by - ay) || 1;
      along += i ? Math.hypot(x - ax, y - ay) / unit : 0;
      return { x, y: y + sunk(), nx: -(by - ay) / length, ny: (bx - ax) / length, along };
    }).filter((row) => row.x > box[0]! - reach && row.x < box[2]! + reach && row.y > box[1]! - reach && row.y < box[3]! + reach);
    if (rows.length < 2) return;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Where the jacket was.
    for (const side of [-22, 22]) {
      ctx.beginPath();
      rows.forEach((row, i) => {
        const broken = !i || row.along - rows[i - 1]!.along > 40;
        ctx[broken ? "moveTo" : "lineTo"](row.x + row.nx * side * unit, row.y + row.ny * side * unit);
      });
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = ink;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    type Run = { path: Path2D; colour: string; striped: boolean };
    const layers: [Run[], Run[]] = [[], []];
    PAIRS.forEach((colour, pair) => {
      for (const strand of [0, 1]) {
        let run: Run | undefined;
        let front: boolean | undefined;
        rows.forEach((row, i) => {
          const phase = row.along / (15 + pair * 1.6) + pair * 1.7 + strand * Math.PI;
          const off = ((pair - 1.5) * 10.4 + 3.6 * Math.sin(phase)) * unit;
          const x = row.x + row.nx * off;
          const y = row.y + row.ny * off;
          const near = Math.cos(phase) > 0;
          const broken = !i || row.along - rows[i - 1]!.along > 40;
          if (!broken) run!.path.lineTo(x, y);
          if (broken || near !== front) {
            front = near;
            run = { path: new Path2D(), colour, striped: strand === 1 };
            run.path.moveTo(x, y);
            layers[near ? 1 : 0].push(run);
          }
        });
      }
    });
    for (const [depth, layer] of layers.entries())
      for (const { path, colour, striped } of layer) {
        ctx.lineCap = "round";
        ctx.lineWidth = wide + 1.6;
        ctx.strokeStyle = "#10110f";
        ctx.stroke(path);
        ctx.lineWidth = wide;
        ctx.strokeStyle = striped ? "#fbfbf6" : colour;
        ctx.stroke(path);
        ctx.lineCap = "butt";
        if (striped) {
          ctx.setLineDash([3.4 * unit, 13 * unit]);
          ctx.strokeStyle = colour;
          ctx.stroke(path);
          ctx.setLineDash([]);
        }
        ctx.lineWidth = wide * 0.24;
        ctx.strokeStyle = depth ? "#ffffff8c" : "#00000040";
        ctx.stroke(path);
      }
  }

  function connector({ plug }: Inside) {
    ctx.save();
    ctx.translate(plug.x, plug.y + sunk());
    ctx.scale(plug.mirror * plug.unit, plug.unit);
    ctx.rotate((plug.angle * Math.PI) / 180);
    ctx.translate(-75, -415);
    // The metal and the clear plastic. The rubber boot above them is left off.
    ctx.beginPath();
    for (const [x, y] of [[126, 207], [142, 206], [186, 216], [218, 231], [239, 250], [239, 284], [210, 334], [190, 372], [140, 460], [0, 460], [0, 350], [76, 246], [100, 212]])
      ctx.lineTo(x!, y!);
    ctx.clip();
    ctx.drawImage(plug.photo, 0, 0, 520, 520);
    ctx.restore();
  }

  function draw(now: number) {
    const [x, y, right, bottom] = dirty as [number, number, number, number];
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(x, y, right - x, bottom - y);
    const { path, box } = outline(now);
    if (box[0] === Infinity) return void (dirty = [0, 0, 0, 0]);
    dirty = box;
    ctx.save();
    ctx.clip(path);
    ctx.fillStyle = paper;
    ctx.fill(path);
    ctx.fillStyle = board;
    ctx.fill(path);
    const [l, t, r, b] = [Math.max(0, box[0]!), Math.max(0, box[1]!), Math.min(hero.clientWidth, box[2]!), Math.min(hero.offsetHeight, box[3]!)];
    if (r > l && b > t)
      ctx.drawImage(name, l * ratio, t * ratio, (r - l) * ratio, (b - t) * ratio, l, t, r - l, b - t);
    const rope = inside();
    if (rope) {
      wires(rope, box);
      connector(rope);
    }
    ctx.restore();
  }

  function tick(now: number) {
    frame = 0;
    if (stale && !moved()) layout();
    const step = Math.min(50, now - last);
    last = now;
    // Left alone it takes itself round the hero: once for a mouse, twice there and back on a touch screen.
    const legs = tour.length - 1;
    const leg = begun < 0 ? -1 : Math.max(0, now - begun) / 1100;
    const lap = legs * 2;
    const touring = !held && leg >= 0 && leg < (fine.matches ? legs : lap * 2);
    if (touring) {
      const place = leg % lap;
      const spot = place > legs ? lap - place : place;
      const from = Math.min(legs - 1, Math.floor(spot));
      const part = spot - from;
      const eased = part * part * (3 - 2 * part);
      const [a, b] = [tour[from]!, tour[from + 1]!];
      target = { x: a.x + (b.x - a.x) * eased, y: a.y + (b.y - a.y) * eased };
    }
    if (!chain.length || grown < 0.01) chain = Array.from({ length: LINKS }, () => ({ ...target }));
    // Out of the way before the page moves on.
    const want = (held || touring) && scrollY < 40 ? 1 : 0;
    grown += (want - grown) * (1 - Math.exp(-step / (scrollY < 40 ? 130 : 45)));
    chain.forEach((point, i) => {
      const ahead = i ? chain[i - 1]! : target;
      const pull = 1 - Math.exp(-step / (i ? 26 : 60));
      point.x += (ahead.x - point.x) * pull;
      point.y += (ahead.y - point.y) * pull;
    });
    if (!want && grown < 0.01) grown = 0;
    draw(now);
    if (grown || want) wake();
  }
  function wake() {
    if (!on || frame || document.hidden || scrollY > hero.offsetHeight) return;
    if (performance.now() - last > 100) last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  hero.addEventListener("pointermove", (event) => {
    held = true;
    target = { x: event.clientX, y: event.clientY + sunk() };
    wake();
  });
  const release = () => {
    held = false;
    begun = fine.matches ? -1 : performance.now();
    wake();
  };
  hero.addEventListener("pointerleave", release);
  hero.addEventListener("pointercancel", release);
  addEventListener("scroll", wake, { passive: true });
  document.addEventListener("visibilitychange", wake);

  return {
    layout,
    enable(active: boolean) {
      on = active;
      cancelAnimationFrame(frame);
      frame = 0;
      grown = 0;
      held = false;
      begun = -1;
      canvas.hidden = !active;
      layout();
    },
    /** Take the tour, once the cable has settled. */
    start() {
      layout();
      begun = performance.now();
      wake();
    },
  };
}
