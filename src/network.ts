// The topology is illustrative. One shared clock drives packet positions and the connector.
export function topology(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const mobile = matchMedia("(max-width:740px)");
  const light = matchMedia("(prefers-color-scheme:light)");
  let w = 0,
    h = 0;
  function resize() {
    const ratio = Math.min(devicePixelRatio, 1.5);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  resize();
  const points = [
    [0, 0.65],
    [0.16, 0.57],
    [0.3, 0.82],
    [0.49, 0.6],
    [0.62, 0.83],
    [0.86, 0.72],
    [1, 0.79],
    [0.76, 0.4],
    [0.55, 0.3],
    [0.38, 0.43],
    [0.1, 0.29],
    [0.95, 0.16],
  ] as const;
  const links = [
    [0, 1],
    [1, 2],
    [2, 3],
    [1, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [3, 7],
    [7, 5],
    [8, 7],
    [8, 9],
    [9, 3],
    [1, 9],
    [10, 1],
    [10, 9],
    [7, 11],
    [11, 5],
  ] as const;
  function render(t: number, x: number, y: number) {
    ctx.clearRect(0, 0, w, h);
    const size = mobile.matches ? Math.min(w * 0.92, h * 0.53) : w * 0.6;
    const top = mobile.matches ? 65 : h * 0.14;
    const height = mobile.matches ? size : h * 0.82;
    const nodes = points.map(([a, b], i) => {
      const offset = Math.sin(t * 0.55 + i);
      return {
        x: w - size + a * size + offset * 7 + x * 12,
        y: top + b * height + Math.cos(t * 0.44 + i) * 10 + y * 10,
      };
    });
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = light.matches ? "#39490038" : "#d9ebaf38";
    ctx.fillStyle = light.matches ? "#445504" : "#d1fc1c";
    for (const [i, j] of links) {
      const a = nodes[i]!,
        b = nodes[j]!;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      const f = (t * 0.24 + j * 0.74 + i * 0.335) % 1;
      if (f < 0.6) {
        ctx.globalAlpha = Math.sin((f / 0.6) * Math.PI) * 0.9;
        ctx.beginPath();
        ctx.arc(
          a.x + ((b.x - a.x) * f) / 0.6,
          a.y + ((b.y - a.y) * f) / 0.6,
          1.8,
          0,
          2 * Math.PI,
        );
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    nodes.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6 + 3 * Math.sin(i + t * 1.8), 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    });
  }
  return { render, resize };
}
