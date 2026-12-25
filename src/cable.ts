import type { Inside } from "./lens";

// The cable uses a narrow viewport mirrored with the page in Arabic.
export function createCable() {
  const socket = document.querySelector<HTMLElement>(".socket")!;
  const contact = socket.closest("footer")!;
  const transit = 540;
  const spread = 920;
  const duration = transit + spread;
  let pulseFrame = 0;
  let position = 0;
  let pulse = 0;
  // One playhead for both directions. Reversing mid-wave or mid-pulse
  // continues from the last visible frame, even while the cable is moving.
  function powerAt(time: number) {
    position = time;
    const previous = pulse;
    pulse = Math.min(1, time / transit);
    if (pulse !== previous) repaint();
    const wave = Math.max(0, (time - transit) / spread);
    contact.style.setProperty("--charge", String(ease(wave)));
    const flash = Math.max(0, 1 - Math.abs(time - transit) / 180);
    socket.style.filter = flash ? `brightness(${1 + flash}) drop-shadow(0 0 ${18 * flash}px #ffe2c4)` : "";
    plug.style.filter = flash ? `brightness(${1 + flash})` : "";
  }
  function connect(active: boolean) {
    if (socket.classList.contains("connected") === active) return;
    socket.classList.toggle("connected", active);
    cancelAnimationFrame(pulseFrame);
    let last = performance.now();
    function advance(now: number) {
      const delta = Math.max(0, now - last);
      last = now;
      // Gather the light before scrolling carries the socket out of view.
      const rate = active ? 1 : position > transit ? -2 : -1;
      powerAt(Math.max(0, Math.min(duration, position + delta * rate)));
      if (socket.classList.contains("connected") === active &&
        position !== (active ? duration : 0)) pulseFrame = requestAnimationFrame(advance);
    }
    pulseFrame = requestAnimationFrame(advance);
  }
  // The same light once more, from the socket up, without touching the charge.
  function surge() {
    if (!socket.classList.contains("connected") || position !== duration) return;
    cancelAnimationFrame(pulseFrame);
    const begun = performance.now();
    function climb(now: number) {
      pulse = 1 - clamp((now - begun) / transit);
      repaint();
      if (pulse > 0) pulseFrame = requestAnimationFrame(climb);
    }
    climb(begun);
  }
  // 1 holds the plug clear of the socket at any scroll position.
  let loose = 0;
  let popFrame = 0;
  function eject(out: boolean) {
    cancelAnimationFrame(popFrame);
    const from = loose;
    const begun = performance.now();
    function pop(now: number) {
      loose = from + (Number(out) - from) * ease((now - begun) / 260);
      render(scrollY);
      if (loose !== Number(out)) popFrame = requestAnimationFrame(pop);
    }
    pop(begun);
  }
  const surface = document.createElement("canvas");
  surface.className = "link-line";
  surface.setAttribute("aria-hidden", "true");
  document.body.append(surface);
  const ctx = surface.getContext("2d")!;
  const plug = document.querySelector<HTMLElement>(".object")!;
  const photo = plug.querySelector("img")!;
  // Straighten the short section directly above the boot. Use the same
  // responsive photo for both halves so lighting and weave match at the seam.
  const braid = document.createElement("canvas");
  braid.width = 88;
  braid.height = 64;
  const sample = braid.getContext("2d")!;
  let repaint = () => {};
  // Where the rope and the connector were last drawn, for the lens.
  let shown: Inside | undefined;
  function sampleBraid() {
    sample.setTransform(2, 0, 0, 2, 44, 32);
    sample.rotate(-34 * Math.PI / 180);
    sample.drawImage(photo, -259, -127, 520, 520);
    repaint();
  }
  photo.addEventListener("load", sampleBraid);
  if (photo.complete && photo.naturalWidth) sampleBraid();
  const anchor = document.createComment("hero cable");
  plug.before(anchor);
  let render: (scroll: number) => void = () => {};
  let frame = 0;
  let elapsed = 2;
  function start(delay: number, riding = false) {
    if ((scrollY > 0 && !riding) || !document.documentElement.classList.contains("story")) return;
    cancelAnimationFrame(frame);
    const release = performance.now() + delay;
    function tick(now: number) {
      elapsed = Math.max(0, (now - release) / 400);
      render(scrollY);
      if (elapsed < 2) frame = requestAnimationFrame(tick);
    }
    tick(performance.now());
  }
  function enable(active: boolean) {
    if (active) document.body.append(plug);
    else {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(popFrame);
      elapsed = 2;
      loose = 0;
      anchor.after(plug);
      plug.removeAttribute("style");
      cancelAnimationFrame(pulseFrame);
      socket.classList.remove("connected");
      powerAt(0);
    }
  }
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

  function measure(width: number, height: number, footer: number, page: number, entered = 0) {
    const rtl = document.dir === "rtl";
    const side = plug.offsetWidth;
    const inset = rtl ? plug.offsetLeft : width - plug.offsetLeft - side;
    const w = Math.min(width, Math.ceil(Math.max(width * .2, inset + side)));
    const ratio = Math.min(devicePixelRatio, 2);
    surface.style.width = w + "px";
    surface.width = Math.round(w * ratio);
    surface.height = Math.round(height * ratio);
    const direction = rtl ? -1 : 1;
    // Centre of the RJ45 contacts in the 520px source.
    const startX = w - inset - side * 445 / 520;
    const startY = plug.offsetTop + side * 415 / 520;
    const portWidth = socket.offsetWidth;
    // Where the rope leaves the window at rest: under the menu button.
    const edge = startX + side * 369 / 520;
    const port = w - parseFloat(getComputedStyle(socket).insetInlineEnd) - socket.offsetWidth / 2;
    const originX = socket.offsetLeft + portWidth / 2;
    const originY = socket.offsetTop + socket.offsetHeight * .57;
    const destination = footer + originY;
    contact.style.setProperty("--source", `${originX}px ${originY}px`);
    const radius = Math.hypot(Math.max(originX, width - originX),
      Math.max(originY, contact.offsetHeight - originY));
    contact.style.setProperty("--reach", Math.ceil(radius + 2) + "px");
    const last = Math.max(1, page - height);
    const travel = Math.min(last, destination - height * .84);
    // Scroll distance over which the loop pulls straight.
    const span = Math.min(height, side * 1.65);
    // The hero takes its cable with it. Another drops in as the socket arrives.
    const arrival = travel - height * .4;
    render = (page: number) => {
      const docked = page >= arrival;
      // While the camera goes into the plug, the cable itself hangs still.
      const scroll = entered && !docked ? 0 : page;
      const approach = ease((scroll - arrival) / (height * .35));
      const docking = ease((scroll - travel) / Math.max(1, Math.min(last - travel, height * .4))) * (1 - loose);
      const tension = docked ? 1 : ease(scroll / (span * .60));
      const pan = ease((scroll - span * .1) / (span * .5));
      // A damped pendulum pivots about the strain relief. Scroll takes
      // progressively more control, even if the visitor interrupts the drop.
      const weight = (1 - ease(scroll / (span * .34))) * (1 - ease((elapsed - 1.55) / .45));
      const swing = weight * 8 * Math.exp(-2.35 * elapsed) * Math.cos(5 * elapsed);
      const lift = Math.min(height * .26, 230) * weight *
        (1 - ease(elapsed / .58) - .03 * Math.sin(Math.PI * ease((elapsed - .5) / .48)));
      const unit = docked ? .15 * portWidth / 43 : side / 520;
      const angle = -32 * tension + swing;
      const pivot = (angle + 33) * Math.PI / 180;
      const rest = (33 - 32 * tension) * Math.PI / 180;
      const x = (docked ? port : startX + (edge - startX) * pan)
        - 300 * unit * (Math.sin(pivot) - Math.sin(rest));
      const lip = destination - scroll;
      const seatedDepth = 196 * unit;
      const target = Math.min(height * .66, lip - 64 + docking * (64 + seatedDepth));
      const pulled = startY - lift + 300 * unit * (Math.cos(pivot) - Math.cos(rest));
      const y = docked ? target * approach - 40 * (1 - approach) : pulled - scroll;
      const gone = !docked && (y < -side * .12 || (entered > 0 && page >= entered));
      surface.style.visibility = plug.style.visibility = gone ? "hidden" : "";
      if (gone) {
        shown = undefined;
        repaint = () => render(scrollY);
        connect(false);
        return;
      }

      // Map the horizontal socket rim into the rotated image plane. The
      // contacts disappear behind the rim before the latch seats.
      if (approach === 1 && lip - y < 110 * unit) {
        const theta = 32 * Math.PI / 180;
        // Percentages outside the box keep the cut aligned with the socket
        // rim across the visible part of the rotated photo.
        const cut = (u: number) => 100 * (415 + (u - 75) * Math.tan(theta)
          + (lip - y) / unit / Math.cos(theta)) / 520;
        plug.style.clipPath = `polygon(0 0,100% 0,100% ${cut(rtl ? 0 : 520)}%,0 ${cut(rtl ? 520 : 0)}%)`;
      } else plug.style.clipPath = "";
      plug.style.transform = `translate3d(${direction * (x - startX)}px,${y - startY}px,0) rotate(${angle * direction}deg) scale(${unit * 520 / side})`;

      // Work in the connector's native coordinates so the braid stays anchored
      // to its boot even while the camera and connector rotate.
      const radians = angle * Math.PI / 180;
      const joint = x + unit * (164 * Math.cos(radians) + 253 * Math.sin(radians));
      const neck = y + unit * (164 * Math.sin(radians) - 253 * Math.cos(radians));
      const draw = () => {
        if (!photo.naturalWidth) return;
        // The far end stays above the viewport. Open the U bend vertically,
        // then ease the straightened cable towards the margin.
        const slack = 1 - tension;
        const top = (-45 - neck) / unit;
        const reach = Math.min((w - joint) / unit - 25, (edge - joint) / unit);
        const anchorX = 205 * slack + reach * tension;
        ctx.resetTransform();
        // The pulse's shadow extends beyond the braid and can remain behind
        // when the connector moves upward unless the whole canvas is cleared.
        ctx.clearRect(0, 0, surface.width, surface.height);
        if (neck < -45) return;
        const factor = ratio * unit;
        const core = new Path2D();
        core.moveTo(0, 0);
        let x0 = 0, y0 = 0, distance = 0;
        const across = (v: number) => rtl ? w - v : width - w + v;
        const spine: Inside["spine"] = [];
        const mark = (u: number, v: number) => spine.push([across(joint + unit * u), neck + unit * v]);
        // Down through the boot first, into the metal.
        for (let i = 12; i >= 0; i--) mark(-5.2 * i, 7 * i);
        shown = { spine, plug: { x: across(x), y, angle, unit, mirror: direction, photo } };

        // Wrap the sampled braid along the curve.
        // Sample by travelled distance so the weave keeps its pitch on bends.
        function segment(x1: number, y1: number) {
          const length = Math.hypot(x1 - x0, y1 - y0);
          if (length < .01) return;
          const dx = (x1 - x0) / length, dy = (y1 - y0) / length;
          const overlap = 1 / factor + 3;
          ctx.setTransform(-dy * factor, dx * factor, -dx * factor, -dy * factor,
            (joint + unit * x0) * ratio, (neck + unit * y0) * ratio);
          const strip = Math.min(length + overlap, 14);
          ctx.drawImage(braid, 0, (32 - distance % 18 - strip) * 2, 88, strip * 2,
            -24, -length - overlap / 2, 48, length + overlap);
          distance += length;
          mark(x1, y1);
          x0 = x1;
          y0 = y1;
        }
        function bend(ax: number, ay: number, bx: number, by: number, cx: number, cy: number) {
          core.bezierCurveTo(ax, ay, bx, by, cx, cy);
          const sx = x0, sy = y0;
          const steps = Math.ceil((Math.hypot(ax-sx, ay-sy) + Math.hypot(bx-ax, by-ay)
            + Math.hypot(cx-bx, cy-by)) / Math.max(4, 5 / unit));
          for (let i = 1; i <= steps; i++) {
            const t = i / steps, u = 1 - t;
            segment(u**3*sx + 3*u*u*t*ax + 3*u*t*t*bx + t**3*cx,
              u**3*sy + 3*u*u*t*ay + 3*u*t*t*by + t**3*cy);
          }
        }
        // Open the folded part into a broad S before pulling it taut.
        const open = Math.sin(Math.PI * tension);
        const px = (v: number, f: number) => {
          const line = v * slack + anchorX * f * tension;
          return line + (Math.min(1, f * 1.65) * anchorX - line) * open;
        };
        const py = (v: number, f: number) => v * slack + top * f * tension;
        bend(82 * slack, -142 * slack + top * .08 * tension, px(195,.1), py(-82,.10), px(128,.17), py(54,.17));
        bend(px(85,.24), py(141,.24), px(10,.32), py(190,.32), px(60,.39), py(242,.39));
        bend(px(125,.48), py(310,.48), px(205,.56), py(215,.56), px(205,.65), py(80,.65));
        bend(px(205,.77), py(-35,.77), anchorX, top * .86, anchorX, top);
        // Fill tiny gaps between texture strips on the outside of tight bends.
        ctx.setTransform(factor, 0, 0, factor, joint * ratio, neck * ratio);
        ctx.globalCompositeOperation = "destination-over";
        ctx.lineWidth = 45;
        ctx.strokeStyle = "#b8540f";
        ctx.stroke(core);
        ctx.globalCompositeOperation = "source-over";
        if (pulse > 0 && pulse < 1) {
          // The path runs from plug to ceiling. Clip the highlight to the
          // braid pixels already drawn in this frame.
          const band = Math.min(distance * .36, 105 / unit);
          const head = distance - pulse * (distance + band);
          ctx.save();
          ctx.globalCompositeOperation = "source-atop";
          ctx.setLineDash([band, distance + band]);
          ctx.lineDashOffset = -head;
          ctx.lineWidth = 42;
          ctx.strokeStyle = "#ffd0a3";
          ctx.shadowColor = "#ff8a2a";
          ctx.shadowBlur = 18 * ratio;
          ctx.stroke(core);
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 16;
          ctx.stroke(core);
          ctx.restore();
        }
      };
      repaint = () => {
        if (scrollY === page) draw();
        else render(scrollY);
      };
      connect(y >= lip + seatedDepth - 8 * unit && docking > .98);
      draw();
    };
    return render;
  }
  return { measure, enable, start, surge, eject, inside: () => shown };
}
