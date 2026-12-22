// The cable uses a narrow viewport mirrored with the page in Arabic.
export function createCable() {
  const socket = document.querySelector<HTMLElement>(".socket")!;
  const surface = document.createElement("canvas");
  surface.className = "link-line";
  surface.setAttribute("aria-hidden", "true");
  document.body.append(surface);
  const ctx = surface.getContext("2d")!;
  // Use a fixed source: srcset reports density-adjusted natural dimensions.
  const photo = new Image();
  photo.src = "/cable-520.webp";
  let repaint = () => {};
  photo.addEventListener("load", () => repaint());
  // Keep the original hero image outside the shrinking, clipped scene while in motion.
  const plug = document.querySelector<HTMLElement>(".object")!;
  const anchor = document.createComment("hero cable");
  plug.before(anchor);
  function enable(active: boolean) {
    if (active) document.body.append(plug);
    else {
      anchor.after(plug);
      plug.removeAttribute("style");
      socket.classList.remove("connected");
    }
  }
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

  function measure(width: number, height: number, footer: number, page: number) {
    const w = Math.min(width, Math.ceil(Math.max(width * .2, plug.offsetWidth)));
    const ratio = Math.min(devicePixelRatio, 2);
    surface.style.width = w + "px";
    surface.width = Math.round(w * ratio);
    surface.height = Math.round(height * ratio);
    const rtl = document.dir === "rtl";
    const direction = rtl ? -1 : 1;
    const side = plug.offsetWidth;
    const inset = rtl ? plug.offsetLeft : width - plug.offsetLeft - side;
    // Centre of the RJ45 contacts in the 520px source.
    const startX = w - inset - side * 445 / 520;
    const startY = plug.offsetTop + side * 415 / 520;
    const portWidth = socket.offsetWidth;
    const edge = w - Math.min(21, width * .018);
    const port = w - parseFloat(getComputedStyle(socket).insetInlineEnd) - socket.offsetWidth / 2;
    const destination = footer + socket.offsetTop + socket.offsetHeight * .32;
    const size = Math.min(.94, width / 1270 + .08);
    const last = Math.max(1, page - height);
    const travel = Math.min(last, destination - height * .84);
    // The plug takes up the slack before the camera pulls back.
    const span = Math.min(height, side * 1.65);
    const mobile = width <= 740;
    const pull = Math.min(height * .14, (height - startY) * .48, side * (mobile ? .11 : .22));
    let previousBottom = height;
    return (scroll: number) => {
      const approach = ease((scroll - travel + height * .35) / (height * .35));
      const docking = ease((scroll - travel) / Math.max(1, Math.min(last - travel, height * .4)));
      const drop = clamp((scroll - height * .43) / Math.max(1, travel - height * .43));
      const tension = ease(scroll / (span * .60));
      const pan = ease((scroll - span * .36) / (span * .58));
      const rail = edge + (port - edge) * approach;
      const x = startX + (rail - startX) * pan;
      const scale = size + (portWidth / 43 - size) * approach;
      const target = Math.min(height * (.38 + .28 * drop), destination - scroll - 60 * (1 - docking));
      const depth = ease((target - destination + scroll + 16) / 16);
      const pulled = startY + pull * tension;
      const y = pulled + (target - pulled) * pan + depth * scale * 9;
      plug.style.clipPath = depth ? `inset(0 0 ${depth * 15}% 0)` : "";
      const unit = side / 520 * (1 - pan) + .15 * scale * pan;
      const angle = -32 * tension;
      plug.style.transform = `translate3d(${direction * (x - startX)}px,${y - startY}px,0) rotate(${angle * direction}deg) scale(${unit * 520 / side})`;

      // Work in the connector's native coordinates so the braid stays anchored
      // to its boot even while the camera and connector rotate.
      const radians = angle * Math.PI / 180;
      const joint = x + unit * (166 * Math.cos(radians) + 269 * Math.sin(radians));
      const neck = y + unit * (166 * Math.sin(radians) - 269 * Math.cos(radians));
      const draw = () => {
        if (!photo.naturalWidth) return;
        // The far end stays above the viewport. Open the U bend vertically,
        // then ease the straightened cable towards the margin.
        const slack = 1 - tension;
        const top = (-45 - neck) / unit;
        const reach = Math.min((w - joint) / unit - 25, (edge - joint) / unit);
        const anchorX = 205 * slack + reach * tension;
        const bottom = Math.min(height, neck + unit * (330 * slack + 28));
        ctx.resetTransform();
        ctx.clearRect(0, 0, surface.width, Math.ceil(Math.max(previousBottom, bottom) * ratio));
        previousBottom = bottom;
        const factor = ratio * unit;
        const texel = photo.naturalWidth / 520;
        let x0 = 0, y0 = 0, distance = 0;

        // Wrap the upright length of the photographed braid along the curve.
        // Sample by travelled distance so the weave keeps its pitch on bends.
        function segment(x1: number, y1: number) {
          const length = Math.hypot(x1 - x0, y1 - y0);
          if (length < .01) return;
          const dx = (x1 - x0) / length, dy = (y1 - y0) / length;
          const overlap = 1 / factor + 3;
          ctx.setTransform(-dy * factor, dx * factor, -dx * factor, -dy * factor,
            (joint + unit * x0) * ratio, (neck + unit * y0) * ratio);
          ctx.drawImage(photo, 400 * texel, (154 - distance % 20 - Math.min(length, 10)) * texel,
            42 * texel, Math.min(length + overlap, 17) * texel,
            -23, -length - overlap / 2, 46, length + overlap);
          distance += length;
          x0 = x1;
          y0 = y1;
        }
        function bend(ax: number, ay: number, bx: number, by: number, cx: number, cy: number) {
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
      };
      repaint = draw;
      draw();
      socket.classList.toggle("connected", docking > .98 && y >= destination - scroll - 2);
    };
  }
  return { measure, enable };
}
