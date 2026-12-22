// The cable uses a narrow viewport mirrored with the page in Arabic.
export function createCable() {
  const socket = document.querySelector<HTMLElement>(".socket")!;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("link-line");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `
    <defs>
      <clipPath id="plug-cut">
        <path d="M0 460V190H130L187 102 272 134 259 233 178 461Z"/>
      </clipPath>
      <clipPath id="port-lip"><rect width="2000" x="-500" y="-1000" height="3000"/></clipPath>
      <path id="wire" fill="none" />
      <pattern id="braid" width="6" height="6" patternUnits="userSpaceOnUse">
        <path d="M0 0L6 6M0 6L6 0" stroke="#edff83" stroke-width="1.5"/>
      </pattern>
    </defs>
    <g fill="none">
      <use href="#wire" stroke="#16190c" stroke-width="9"/>
      <use href="#wire" stroke="#aaca10" stroke-width="7"/>
      <use href="#wire" stroke="url(#braid)" stroke-width="5"/>
      <use href="#wire" stroke="white" stroke-opacity=".45" stroke-width="1.3" transform="translate(-1 0)"/>
    </g>
    <g clip-path="url(#port-lip)">
      <g id="tip">
        <g transform="scale(.15) rotate(-32) translate(-75 -415)">
          <image href="/cable-520.webp" width="520" height="520" clip-path="url(#plug-cut)"/>
        </g>
      </g>
    </g>`;
  document.body.append(svg);
  const wire = svg.querySelector("#wire")!;
  const tip = svg.querySelector("#tip")!;
  const lip = svg.querySelector("#port-lip rect")!;
  const strands = Array.from(svg.querySelectorAll("use"));
  const weights = [9, 7, 5, 1.3];
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

  function measure(width: number, height: number, footer: number, page: number) {
    const w = svg.getBoundingClientRect().width;
    const edge = w - Math.min(21, width * .018);
    const socketWidth = socket.offsetWidth;
    const port = w - parseFloat(getComputedStyle(socket).insetInlineEnd) - socketWidth / 2;
    const destination = footer + socket.offsetTop + socket.offsetHeight * .32;
    const size = Math.min(.94, width / 1270 + .08);
    const last = Math.max(1, page - height);
    const travel = Math.min(last, destination - height * .84);
    let previousScale = 0;
    return (scroll: number) => {
      const approach = ease((scroll - travel + height * .35) / (height * .35));
      const docking = ease((scroll - travel) / Math.max(1, Math.min(last - travel, height * .4)));
      const drop = clamp((scroll - height * .43) / Math.max(1, travel - height * .43));
      const opacity = ease((scroll / height - .42) * 3);
      svg.style.opacity = String(opacity);
      if (!opacity) return;
      const x = edge + (port - edge) * approach;
      const scale = size + (socketWidth / 42 - size) * approach;
      const y = Math.min(height * (.19 + .47 * drop), destination - scroll - 60 * (1 - docking));
      const depth = Math.max(0, Math.min(1, (y - destination + scroll + 10) / 10));
      const neck = y - scale * (48 - depth * 13);
      lip.setAttribute("height", String(1000 + destination - scroll + 2));
      const turn = Math.min(height * .21, Math.max(60, neck * .68));
      const wave = Math.sin(drop * 22) * size * 6;
      const bend = neck - turn;
      wire.setAttribute("d", `M${edge} -12 Q${edge + wave} ${bend / 2} ${edge} ${bend} C${edge} ${bend + turn * .6} ${x} ${neck - turn * .6} ${x} ${neck}`);
      if (scale !== previousScale) {
        strands.forEach((line, i) => line.setAttribute("stroke-width", String(scale * weights[i]!)));
        previousScale = scale;
      }
      tip.setAttribute("transform", `translate(${x} ${y + depth * scale * 13}) scale(${scale})`);
      socket.classList.toggle("connected", docking > .98 && y >= destination - scroll - 2);
    };
  }
  return { measure };
}
