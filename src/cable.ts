// The cable uses a narrow viewport mirrored with the page in Arabic.
export function createCable() {
  const socket = document.querySelector<HTMLElement>(".socket")!;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("link-line");
  svg.setAttribute("aria-hidden", "true");
  // Concentric strokes shade the jacket. Short staggered highlights follow its arc.
  const layers = [
    [48, "#3a4604"], [46, "#758708"], [40, "#9db509"], [32, "#c2d914"],
    [22, "#d7ec26"], [38, "#556204", .45], [29, "#f5ff72", .75],
    [14, "#889710", .52], [6, "#faff91", .85],
  ] as const;
  svg.innerHTML = `<defs><path id="wire"/></defs>
    <g fill="none" stroke-linejoin="round">
      ${layers.map(([width, color, opacity]) =>
        `<use href="#wire" stroke="${color}" stroke-width="${width}" opacity="${opacity ?? 1}"/>`
      ).join("")}
    </g>`;
  document.body.append(svg);
  const wire = svg.querySelector("#wire")!;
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
  svg.querySelectorAll("use").forEach((strand, index) => {
    if (index < 5) return;
    strand.setAttribute("stroke-dasharray", index % 2 ? "2 7" : "3 6");
    strand.setAttribute("stroke-dashoffset", String(index * 2));
  });

  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

  function measure(width: number, height: number, footer: number, page: number) {
    const w = svg.getBoundingClientRect().width;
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
    return (scroll: number) => {
      const approach = ease((scroll - travel + height * .35) / (height * .35));
      const docking = ease((scroll - travel) / Math.max(1, Math.min(last - travel, height * .4)));
      const drop = clamp((scroll - height * .43) / Math.max(1, travel - height * .43));
      const tension = ease(scroll / (span * .78));
      const pan = ease((scroll - span * .37) / (span * .62));
      const rail = edge + (port - edge) * approach;
      const x = startX + (rail - startX) * (pan + .22 * tension * (1 - pan));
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
      const joint = x + unit * (151 * Math.cos(radians) + 247 * Math.sin(radians));
      const neck = y + unit * (151 * Math.sin(radians) - 247 * Math.cos(radians));
      const slack = 1 - tension;
      // Feed the bight out through the right edge before the last bend
      // straightens, keeping the two sides from pinching into a knot.
      const feed = 440 * Math.sin(Math.PI * tension) ** 2;
      const reach = (edge - joint) / unit;
      const top = (-60 - neck) / unit;
      const bow = Math.sin(drop * 22) * 22;
      const point = (dx: number, dy: number, fraction: number) =>
        `${dx * slack + feed * ease((fraction - .09) / .29) + (reach * fraction + bow * Math.sin(fraction * Math.PI)) * tension} ${dy * slack + top * fraction * tension}`;
      // A single continuous spline from the boot, over the shoulder, through
      // the return loop and out of frame. Its control polygon opens under load.
      wire.setAttribute("transform", `translate(${joint} ${neck}) scale(${unit})`);
      wire.setAttribute("d", `M0 0
        C${point(90,-155,.06)} ${point(220,-116,.12)} ${point(178,65,.18)}
        C${point(140,229,.24)} ${point(20,315,.31)} ${point(10,221,.38)}
        C${point(0,127,.45)} ${point(280,186,.58)} ${point(330,-70,.72)}
        Q${point(380,-210,.86)} ${point(410,Math.min(-600,top),1)}`);
      socket.classList.toggle("connected", docking > .98 && y >= destination - scroll - 2);
    };
  }
  return { measure, enable };
}
