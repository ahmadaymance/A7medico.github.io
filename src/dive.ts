// The way from the hero into the page: through the clear plug, along the inside of the cable,
// and out where About begins. Every frame depends on the scroll position alone.
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
const PAIRS = ["#2f6be0", "#ff7a1a", "#22a052", "#8a5230"];
const SHADES = ["#1f4ba6", "#c9570c", "#157a3b", "#633719"];
const TINTS = ["#7ea6f5", "#ffb27a", "#6fd295", "#c08d6b"];
// Depth of one piece of wire, and how far ahead the wires can be seen.
const PIECE = 0.16;
const FAR = 9;

export function createDive() {
  const home = document.querySelector<HTMLElement>("#home")!;
  const plug = document.querySelector<HTMLElement>(".object")!;
  const rope = document.querySelector<HTMLElement>(".link-line")!;
  const words = [...home.querySelectorAll<HTMLElement>("h1, .pitch, .base")];
  const canvas = document.createElement("canvas");
  canvas.className = "dive";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const ctx = canvas.getContext("2d")!;
  let diving = false;

  // Tabbing back to a hero link from further down would focus it behind the picture.
  home.addEventListener("focusin", (event) => {
    if (diving && scrollY > 0 && (event.target as HTMLElement).matches(":focus-visible"))
      scrollTo({ top: 0, behavior: "instant" });
  });

  function clear() {
    for (const node of [plug, rope, ...words])
      for (const prop of ["translate", "scale", "opacity", "pointer-events"]) node.style.removeProperty(prop);
    canvas.style.visibility = "hidden";
  }

  /** Makes room for the dive. Call before anything below the hero is measured. */
  function enable(active: boolean) {
    diving = active;
    home.classList.toggle("diving", active);
    if (!active) clear();
  }

  function measure(vw: number, vh: number) {
    const ratio = Math.min(devicePixelRatio, 1.5);
    canvas.width = Math.round(vw * ratio);
    canvas.height = Math.round(canvas.offsetHeight * ratio);
    const tall = canvas.height / ratio;
    const style = getComputedStyle(document.documentElement);
    // The canvas gives any colour back as hex, which can then be faded.
    ctx.fillStyle = style.getPropertyValue("--fg");
    const ground = ctx.fillStyle;
    const ink = style.getPropertyValue("--bg").trim();
    const beyond = getComputedStyle(home.nextElementSibling!.firstElementChild!).backgroundColor;
    const rtl = document.dir === "rtl";
    const side = plug.offsetWidth;
    // Where the wires show through the clear plastic.
    const goal = { x: plug.offsetLeft + side * (rtl ? 0.785 : 0.215), y: plug.offsetTop + side * 0.638 };
    const middle = { x: vw / 2, y: vh / 2 };
    const reach = Math.hypot(vw, tall) / 2 + 20;
    const wide = Math.hypot(vw, tall) * 0.3;
    // How long the hero holds still, and where About has all but arrived.
    const hold = home.offsetHeight - home.firstElementChild!.clientHeight;
    const end = hold + vh;
    const entered = hold * 0.72;
    const places = [plug, rope, ...words].map((node) => {
      const x = node === rope ? (rtl ? 0 : vw - node.offsetWidth) : node.offsetLeft;
      // The connector turns about its contacts rather than its middle.
      const [ox, oy] = node === plug ? [rtl ? 0.85577 : 0.14423, 0.79808] : [0.5, 0.5];
      return { node, x: x + node.offsetWidth * ox, y: node.offsetTop + node.offsetHeight * oy };
    });

    function camera(scroll: number) {
      const u = clamp(scroll / entered);
      const zoom = 8 ** (u ** 1.5);
      const pan = ease(u);
      const at = { x: goal.x + (middle.x - goal.x) * pan, y: goal.y + (middle.y - goal.y) * pan };
      const seen = 1 - ease(u / 0.5);
      for (const { node, x, y } of places) {
        node.style.translate = `${at.x - x - zoom * (goal.x - x)}px ${at.y - y - zoom * (goal.y - y)}px`;
        node.style.scale = String(zoom);
        if (node === plug || node === rope) continue;
        node.style.opacity = String(seen);
        node.style.pointerEvents = seen < 0.5 ? "none" : "";
      }
      return at;
    }

    function round(x: number, y: number, r: number, turn: number) {
      ctx.beginPath();
      for (let i = 0; i < 96; i++) {
        const a = (i * Math.PI) / 48;
        const edge = r * (0.97 + 0.03 * Math.sin(3 * a + turn));
        ctx.lineTo(x + edge * Math.cos(a), y + edge * Math.sin(a));
      }
      ctx.closePath();
    }

    // Looking along the cable: the jacket's ribs, then eight wires, far pieces first.
    function tunnel(x: number, y: number, travelled: number, lens: number) {
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, vw, tall);
      const first = Math.ceil((travelled + 0.3) / PIECE);
      const last = Math.floor((travelled + FAR) / PIECE);
      // Middle, sideways direction and half width of every wire at every step.
      const wires = Array.from({ length: 8 }, (_, wire) => {
        const pair = wire >> 1;
        const points: { x: number; y: number; half: number; nx: number; ny: number; front: boolean }[] = [];
        for (let step = first - 1; step <= last + 1; step++) {
          const depth = step * PIECE;
          const size = lens / Math.max(0.12, depth - travelled);
          const twist = depth * 2.5 + pair * 1.3 + (wire & 1) * Math.PI;
          const out = size * (1 + 0.12 * Math.cos(twist));
          const along = pair * (Math.PI / 2) + 0.7 + depth * 0.16 + 0.12 * Math.sin(twist);
          points.push({ x: x + out * Math.cos(along), y: y + out * Math.sin(along), half: size * 0.115, nx: 0, ny: 0, front: Math.cos(twist) < 0 });
        }
        points.forEach((point, i) => {
          const from = points[Math.max(0, i - 1)]!;
          const to = points[Math.min(points.length - 1, i + 1)]!;
          const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
          point.nx = -(to.y - from.y) / length;
          point.ny = (to.x - from.x) / length;
        });
        return points;
      });
      // One piece of a wire, between two shares of its width.
      const strip = (points: (typeof wires)[number], i: number, left: number, right: number, colour: string) => {
        const [a, b] = [points[i]!, points[i + 1]!];
        ctx.beginPath();
        ctx.moveTo(a.x + a.nx * a.half * left, a.y + a.ny * a.half * left);
        ctx.lineTo(b.x + b.nx * b.half * left, b.y + b.ny * b.half * left);
        ctx.lineTo(b.x + b.nx * b.half * right, b.y + b.ny * b.half * right);
        ctx.lineTo(a.x + a.nx * a.half * right, a.y + a.ny * a.half * right);
        ctx.closePath();
        ctx.fillStyle = ctx.strokeStyle = colour;
        ctx.fill();
        // Hides the hairline between neighbouring pieces.
        ctx.stroke();
      };
      for (let step = last; step >= first; step--) {
        const size = lens / (step * PIECE - travelled);
        if (step % 3 === 0) {
          const band = step % 12 === 0;
          ctx.beginPath();
          ctx.arc(x, y, size * 1.6, 0, 2 * Math.PI);
          ctx.globalAlpha = band ? 1 : 0.16;
          ctx.strokeStyle = band ? "#ff7a1a" : ink;
          ctx.lineWidth = size * (band ? 0.07 : 0.02);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      ctx.lineWidth = 0.7;
      // Half of every turn passes behind the other wire of the pair. Those halves go first.
      for (let piece = 2 * (last - first) + 1; piece >= 0; piece--) {
        const front = piece <= last - first;
        const i = piece % (last - first + 1);
        const step = first + i;
        wires.forEach((points, wire) => {
          const { half, front: ahead } = points[i]!;
          if (ahead !== front) return;
          // Wires run outwards, so a piece whose far end is outside the window is all outside.
          const { x: px, y: py } = points[i + 1]!;
          const margin = half * 1.2;
          if (px < -margin || px > vw + margin || py < -margin || py > tall + margin) return;
          const colour = PAIRS[wire >> 1]!;
          // The white wire of each pair carries a band of its partner's colour.
          const white = wire & 1 && step % 7;
          strip(points, i, -1.14, 1.14, "#10110f");
          strip(points, i, -1, 1, white ? "#f7f7f1" : colour);
          if (half < 5) return;
          strip(points, i, 0.45, 1, white ? "#c9cbc1" : SHADES[wire >> 1]!);
          strip(points, i, -0.6, -0.3, white ? "#ffffff" : TINTS[wire >> 1]!);
        });
      }
      const haze = ctx.createRadialGradient(x, y, 0, x, y, lens * 0.3);
      haze.addColorStop(0.35, ground);
      haze.addColorStop(1, ground + "00");
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, vw, tall);
    }

    function render(scroll: number) {
      if (scroll <= 0 || scroll >= end) return clear();
      const at = camera(scroll);
      const open = ease((scroll - hold * 0.22) / (entered - hold * 0.22)) ** 1.6;
      canvas.style.visibility = open ? "visible" : "hidden";
      if (!open) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, vw, tall);
      const turn = (scroll / vh) * 5;
      ctx.save();
      if (open < 1) {
        // The furthest corner, because the way in is still off centre.
        const corner = Math.hypot(Math.max(at.x, vw - at.x), Math.max(at.y, tall - at.y)) * 1.07;
        round(at.x, at.y, corner * open, turn);
        ctx.clip();
      }
      // Small at first, so the wires are already in sight through a small opening.
      tunnel(at.x, at.y, (scroll / vh) * 5, wide * (0.12 + 0.88 * ease(open * 1.6)));
      ctx.restore();
      const out = clamp((scroll - hold - vh * 0.4) / (vh * 0.58)) ** 2;
      if (!out) return;
      round(at.x, at.y, reach * 1.07 * out, turn);
      ctx.globalCompositeOperation = "destination-out";
      ctx.fill();
      // The end of the hero is still above About here. Only About should show.
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = beyond;
      ctx.fillRect(0, 0, vw, end - scroll);
      ctx.globalCompositeOperation = "source-over";
      ctx.lineWidth = 6 + 40 * out;
      ctx.strokeStyle = "#ff7a1a";
      ctx.stroke();
    }
    return { hold, end, entered, render };
  }
  return { enable, measure };
}
