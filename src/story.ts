// All scenes scrub in both directions against the same document scroll position.
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => {
  const f = clamp(n);
  return f * f * (3 - 2 * f);
};
const el = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];

// Use layout coordinates so transforms from the previous frame don't feed back into progress.
function box(node: HTMLElement) {
  let left = 0,
    top = 0;
  for (
    let p: HTMLElement | null = node;
    p;
    p = p.offsetParent as HTMLElement | null
  ) {
    top += p.offsetTop;
    left += p.offsetLeft;
  }
  return { top, left, width: node.offsetWidth, height: node.offsetHeight };
}

export function createStory() {
  const statement = el(".statement");
  const gallery = el(".sequence");
  const backdrop = el(".pin");
  const words = all(".pin .display");
  const cards = all(".frames img");
  const shots = all(".shot");
  const destination = shots[0]!;
  const credits = el("#contact");
  const ticker = el(".ticker div");
  const home = el("#home");
  const content = all(
    ".facts p, #projects > .display, .case, .row, .block h2, #skills > p, footer .display, .bottom",
  );
  let tokens: HTMLElement[] = [];
  let enabled = false;
  let scenes: ((scroll: number) => void)[] = [];
  const reset = new Set<HTMLElement>();

  function split() {
    // Keep inline emphasis, original whitespace and Arabic word shaping.
    const walker = document.createTreeWalker(statement, NodeFilter.SHOW_TEXT);
    const runs: Text[] = [];
    while (walker.nextNode()) runs.push(walker.currentNode as Text);
    for (const run of runs) {
      const parts = run.data.split(/(\s+)/u).map((part) => {
        if (!part.trim()) return part;
        const span = document.createElement("span");
        span.textContent = part;
        return span;
      });
      run.replaceWith(...parts);
    }
    tokens = all(".statement span");
  }

  function layout() {
    if (!enabled) return;
    scenes = [];
    const vh = window.innerHeight;
    const vw = document.documentElement.clientWidth;
    const rtl = document.dir === "rtl" ? -1 : 1;
    const height = home.offsetHeight;
    const start = box(statement);
    const stage = box(gallery);
    const pinHeight = backdrop.offsetHeight;
    const end = stage.top + stage.height - pinHeight;
    const landing = box(destination);
    const cardWidth = cards[0]!.offsetWidth;
    const foot = box(credits);
    const pageHeight = document.documentElement.scrollHeight;
    const last = Math.max(1, pageHeight - foot.top);
    // Clamp to scene boundaries so large scroll jumps still resolve the final frame.
    function track(from: number, to: number, render: (y: number) => void) {
      let previous = NaN;
      scenes.push((scroll) => {
        const y = Math.max(from, Math.min(to, scroll));
        if (previous !== y) render(y);
        previous = y;
      });
    }
    reset.add(ticker);
    reset.add(credits);
    reset.add(destination);
    track(0, start.top + start.height, (scroll) => {
      const passage = clamp((scroll + vh - height) / (vh + 90));
      ticker.style.translate = `${-passage * 22}vw 0`;
      const read = clamp(
        (scroll + vh * 0.91 - start.top) / (start.height + vh * 0.33),
      );
      tokens.forEach((token, i) => {
        const f = ease((read * (tokens.length + 5) - i) / 6);
        token.style.opacity = String(0.56 + 0.44 * f);
      });
    });
    track(foot.top - vh, pageHeight, (scroll) => {
      const finish = ease((scroll + vh - foot.top) / last);
      credits.style.clipPath = `inset(0 ${(1 - finish) * 7}% 0 round ${(1 - finish) * 6}vw)`;
    });

    // Hand the front preview to the live project link at exactly the same size and position.
    track(stage.top - vh, landing.top, (scroll) => {
      const arrival = ease((scroll + vh - stage.top) / vh);
      const fan = clamp((scroll - stage.top) / Math.max(1, end - stage.top));
      const handoff = clamp(
        (scroll - end) /
          Math.max(1, Math.min(pinHeight - 82, landing.top - end - vh * 0.34)),
      );
      const dock = ease(handoff / 0.89);
      const pinnedY = Math.min(end, Math.max(stage.top, scroll));
      const travel = arrival * fan;
      gallery.style.setProperty("--edge", String((1 - arrival) * 12) + "%");
      words.forEach((word, i) => {
        const side = i === 0 ? -1 : 1;
        word.style.translate = `${side * ((1 - arrival) * 66 + travel * 37 + dock * 50)}vw 0`;
      });
      cards.forEach((card, i) => {
        const side = i === 1 ? -1 : 1;
        const enter = ease((fan - i * 0.145) / 0.54);
        const front = i === cards.length - 1;
        const away = front ? 0 : ease((fan - 0.78) / 0.22 + dock);
        const spread = front ? 0 : (2 - i) * side * vw * 0.075;
        const dx = front ? landing.left + landing.width / 2 - vw / 2 : 0;
        const dy = front
          ? landing.top + landing.height / 2 - pinnedY - pinHeight / 2
          : 0;
        const tx =
          (1 - enter) * side * vw * 0.86 +
          spread +
          dx * dock +
          side * away * vw * 0.84;
        const ty = (1 - enter) * vh * 0.7 + dy * dock - away * vh * 0.24;
        const angle =
          (1 - enter) * side * 32 + (2 - i) * side * 7 + side * away * 32;
        const scale =
          0.38 +
          enter * 0.62 +
          (front ? dock * (landing.width / cardWidth - 1) : 0);
        card.style.transform = `translate3d(${tx}px,${ty}px,0) rotate(${angle}deg) scale(${scale})`;
        card.style.opacity = String(
          front ? 1 - ease((handoff - 0.9) / 0.1) : 1 - away,
        );
      });
      destination.style.opacity = String(ease((handoff - 0.89) / 0.02));
    });

    for (const [i, shot] of shots.entries()) {
      const image = shot.querySelector("img")!;
      const rect = box(shot);
      reset.add(shot);
      reset.add(image);
      track(rect.top - vh, rect.top + rect.height, (scroll) => {
        const f = clamp((scroll + vh - rect.top) / (vh + rect.height));
        const entering = i === 0 ? 0 : 1 - ease(f / 0.43);
        const leaving = ease((f - 0.67) / 0.33);
        const side = i === 1 ? rtl : -rtl;
        shot.style.translate = `${side * (entering * 20 - leaving * 8)}vw 0`;
        shot.style.rotate = `${side * (entering * 7 - leaving * 4)}deg`;
        shot.style.scale = String(1 - entering * 0.22 - leaving * 0.08);
        const depth = i === 0 ? ease((f - 0.56) / 0.4) : 1;
        image.style.transform = `translateY(${(f - 0.5) * 9 * depth}%) scale(${1 + 0.1 * depth})`;
      });
    }
    for (const node of content) {
      const rect = box(node);
      const heading = node.classList.contains("display");
      const row = node.classList.contains("row");
      if (row) {
        track(
          rect.top - vh * 0.65,
          rect.top + rect.height - vh * 0.65,
          (scroll) => {
            const signal = clamp((scroll + vh * 0.65 - rect.top) / rect.height);
            node.style.setProperty("--packet", signal * 100 + "%");
          },
        );
      }
      const children = row ? ([...node.children] as HTMLElement[]) : [node];
      const side = node.matches(".project:nth-of-type(2) .case") ? -rtl : rtl;
      children.forEach((child) => reset.add(child));
      reset.add(node);
      const available = Math.max(1, pageHeight - rect.top);
      const duration = Math.min(vh * 0.35, available * 0.78);
      track(rect.top - vh, rect.top - vh + duration, (scroll) => {
        const distance = scroll + vh - rect.top;
        const f = clamp(distance / duration);
        if (row) node.style.setProperty("--stroke", String(ease(f)));
        children.forEach((child, i) => {
          const remaining =
            1 - ease(f * (1 + (children.length - 1) * 0.24) - i * 0.24);
          const dx = heading ? -side * 18 : row ? rtl * (i ? 6 : -6) : side * 3;
          child.style.translate = `${dx * remaining}vw ${remaining * (heading ? 30 : 48)}px`;
          child.style.opacity = String(1 - remaining * 0.9);
        });
      });
    }
    draw();
  }
  function draw() {
    if (!enabled) return;
    const scroll = window.scrollY;
    scenes.forEach((scene) => scene(scroll));
  }
  function refreshText() {
    tokens.forEach((token) => token.replaceWith(token.textContent!));
    statement.normalize();
    if (enabled) split();
    layout();
  }
  function enable(value: boolean) {
    enabled = value;
    document.documentElement.classList.toggle("story", value);
    if (!value) {
      for (const node of reset) {
        for (const prop of [
          "translate",
          "transform",
          "opacity",
          "rotate",
          "scale",
          "clip-path",
          "--stroke",
          "--packet",
        ])
          node.style.removeProperty(prop);
      }
      reset.clear();
      scenes = [];
    }
    refreshText();
  }
  const observer = new ResizeObserver(layout);
  observer.observe(el("main"));
  observer.observe(statement);
  addEventListener("resize", layout);
  document.fonts.ready.then(layout);
  return { draw, enable, refreshText };
}
