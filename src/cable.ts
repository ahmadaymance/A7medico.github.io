// The cable uses a narrow viewport mirrored with the page in Arabic.
export function createCable() {
  const socket = document.querySelector<HTMLElement>(".socket")!;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("link-line");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `
    <defs>
      <path id="wire" fill="none" />
    </defs>
    <g fill="none">
      <use href="#wire" stroke="#16190c" stroke-width="9"/>
      <use href="#wire" stroke="#aaca10" stroke-width="7"/>
      <use href="#wire" stroke="#e0ff51" stroke-width="5" stroke-dasharray="2 2"/>
      <use href="#wire" stroke="white" stroke-opacity=".45" stroke-width="1.3" transform="translate(-1 0)"/>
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
  const strands = Array.from(svg.querySelectorAll("use"));
  const weights = [9, 7, 5, 1.3];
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
    let previousScale = 0;
    return (scroll: number) => {
      const approach = ease((scroll - travel + height * .35) / (height * .35));
      const docking = ease((scroll - travel) / Math.max(1, Math.min(last - travel, height * .4)));
      const drop = clamp((scroll - height * .43) / Math.max(1, travel - height * .43));
      const unwind = ease(scroll / (height * .76));
      const straighten = ease(scroll / (height * .44));
      const rail = edge + (port - edge) * approach;
      const x = startX + (rail - startX) * ease(scroll / (height * .56));
      const scale = size + (portWidth / 43 - size) * approach;
      const target = Math.min(height * (.24 + .42 * drop), destination - scroll - 60 * (1 - docking));
      const depth = ease((target - destination + scroll + 16) / 16);
      const y = startY + (target - startY) * unwind + depth * scale * 9;
      plug.style.clipPath = depth ? `inset(0 0 ${depth * 15}% 0)` : "";
      const unit = side / 520 * (1 - unwind) + .15 * scale * unwind;
      const angle = -32 * straighten;
      plug.style.transform = `translate3d(${direction * (x - startX)}px,${y - startY}px,0) rotate(${angle * direction}deg) scale(${unit * 520 / side})`;

      // Retract the photographed loop as its tangent becomes the extending wire.
      const blend = ease((scroll / height - .22) / .17);
      const loop = `rgba(0,0,0,${1 - blend})`;
      const axis = rtl ? 238 : 122;
      plug.style.maskImage = blend === 0 ? "none" :
        `linear-gradient(${axis}deg, black 46%, ${loop} 51%), linear-gradient(to top, black 70%, ${loop} 78%)`;
      svg.style.opacity = String(ease((scroll / height - .22) / .12));
      const radians = angle * Math.PI / 180;
      const joint = x + unit * (151 * Math.cos(radians) + 247 * Math.sin(radians));
      const neck = y + unit * (151 * Math.sin(radians) - 247 * Math.cos(radians));
      const turn = Math.min(height * .21, Math.max(60, neck * .68));
      const wave = Math.sin(drop * 22) * size * 6;
      const bend = neck - turn;
      wire.setAttribute("d", `M${edge} -12 Q${edge + wave} ${bend / 2} ${edge} ${bend} C${edge} ${bend + turn * .6} ${joint} ${neck - turn * .6} ${joint} ${neck}`);
      const thickness = unit / .15;
      if (thickness !== previousScale) {
        strands.forEach((line, i) => line.setAttribute("stroke-width", String(thickness * weights[i]!)));
        previousScale = thickness;
      }
      socket.classList.toggle("connected", docking > .98 && y >= destination - scroll - 2);
    };
  }
  return { measure, enable };
}
