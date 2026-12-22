// The cable uses a narrow viewport mirrored with the page in Arabic.
export function createCable() {
  const socket = document.querySelector<HTMLElement>(".socket")!;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("link-line");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `
    <defs>
      <linearGradient id="boot">
        <stop stop-color="#677706"/><stop offset=".32" stop-color="#f2ff85"/>
        <stop offset=".55" stop-color="#d1fc1c"/><stop offset="1" stop-color="#738808"/>
      </linearGradient>
      <linearGradient id="jack">
        <stop stop-color="#54575c"/><stop offset=".23" stop-color="#e2edff"/>
        <stop offset=".5" stop-color="#737d82"/><stop offset="1" stop-color="#e1e4d9"/>
      </linearGradient>
      <path id="wire" fill="none" />
    </defs>
    <g fill="none">
      <use href="#wire" stroke="#16190c" stroke-width="9"/>
      <use href="#wire" stroke="#aaca10" stroke-width="7"/>
      <use href="#wire" stroke="#e0ff51" stroke-width="5" stroke-dasharray="2 2"/>
      <use href="#wire" stroke="white" stroke-opacity=".45" stroke-width="1.3" transform="translate(-1 0)"/>
    </g>
    <g id="tip" stroke="#1d2012" stroke-width="1.2" stroke-linejoin="round">
      <path d="M-7-56H7L11-36V-26H-11V-36Z" fill="url(#boot)"/>
      <path d="M-7-51H7M-8-47H8M-9-43H9M-10-39H10" stroke-width="2"/>
      <rect x="-12" y="-29" width="24" height="29" rx="2" fill="url(#jack)"/>
      <path d="M-9-18H9V-2H-9Z" fill="#333"/>
      <path d="M-8-9H9" stroke="#ffce6d" stroke-width="13" stroke-dasharray="1.3 1"/>
      <path d="M-8-32H8L5-18H-5Z" fill="url(#boot)"/>
    </g>`;
  document.body.append(svg);
  const wire = svg.querySelector("#wire")!;
  const tip = svg.querySelector("#tip")!;
  const strands = Array.from(svg.querySelectorAll("use"));
  const weights = [9, 7, 5, 1.3];
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

  function measure(width: number, height: number, footer: number, page: number) {
    const w = width * .2;
    const edge = w - Math.min(21, width * .018);
    const port = w - parseFloat(getComputedStyle(socket).insetInlineEnd) - socket.offsetWidth / 2;
    const destination = footer + socket.offsetTop + socket.offsetHeight * .45;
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
      const scale = size + (socket.offsetWidth / 48 - size) * approach;
      const y = Math.min(height * (.19 + .47 * drop), destination - scroll - 60 * (1 - docking));
      const neck = y - scale * 54;
      const turn = Math.min(height * .21, Math.max(60, neck * .68));
      const wave = Math.sin(drop * 22) * size * 6;
      const bend = neck - turn;
      wire.setAttribute("d", `M${edge} -12 Q${edge + wave} ${bend / 2} ${edge} ${bend} C${edge} ${bend + turn * .6} ${x} ${neck - turn * .6} ${x} ${neck}`);
      if (scale !== previousScale) {
        strands.forEach((line, i) => line.setAttribute("stroke-width", String(scale * weights[i]!)));
        previousScale = scale;
      }
      tip.setAttribute("transform", `translate(${x} ${y}) scale(${scale})`);
      socket.classList.toggle("connected", docking > .98 && y >= destination - scroll - 2);
    };
  }
  return { measure };
}
