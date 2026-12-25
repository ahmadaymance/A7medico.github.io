import { createCable } from "./cable";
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

// The frame stays passive in the tile. Opening the dialog enables the live site's controls.
function createPreview(shot: HTMLAnchorElement) {
  const poster = shot.querySelector("img")!;
  const name = shot.closest("article")!.querySelector("h3")!.textContent!;
  const url = new URL(shot.href);
  url.hash = "";
  const viewport = document.createElement("span");
  viewport.className = "tour ready";
  viewport.setAttribute("aria-hidden", "true");
  viewport.inert = true;

  const frame = document.createElement("iframe");
  frame.title = name;
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups");
  frame.tabIndex = -1;
  frame.addEventListener("load", () => {
    viewport.classList.add("loaded");
    panel.removeAttribute("aria-busy");
  });
  const hint = document.createElement("span");
  hint.className = "tour-hint";
  viewport.append(hint);
  poster.after(viewport);

  const dialog = document.createElement("dialog");
  dialog.className = "preview-dialog";
  dialog.setAttribute("aria-label", name);
  dialog.setAttribute("data-lenis-prevent", "");
  const toolbar = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = name;
  const external = document.createElement("a");
  external.href = shot.href;
  external.target = "_blank";
  external.rel = "noopener noreferrer";
  const close = document.createElement("button");
  close.textContent = "×";
  toolbar.append(title, external, close);
  dialog.append(toolbar);
  const panel = document.createElement("div");
  panel.className = "preview-panel";
  panel.style.setProperty("--preview-poster", `url("${poster.src}")`);
  const loading = document.createElement("span");
  loading.className = "preview-loading";
  panel.append(loading);
  dialog.append(panel);

  let flight: Animation | undefined;
  let closing = false;
  function load() {
    if (frame.hasAttribute("src")) return;
    frame.src = url.href;
    viewport.prepend(frame);
  }
  function fitTile() {
    const width = viewport.clientWidth;
    if (dialog.open || !width) return;
    const layoutWidth = Math.max(width, 960);
    const scale = width / layoutWidth;
    viewport.style.setProperty("--frame-width", layoutWidth + "px");
    viewport.style.setProperty("--frame-height", viewport.clientHeight / scale + "px");
    viewport.style.setProperty("--frame-scale", String(scale));
  }
  new ResizeObserver(fitTile).observe(shot);
  const warmup = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting || !document.documentElement.classList.contains("story")) return;
    warmup.disconnect();
    void poster.decode().catch(() => {});
    load();
  }, { rootMargin: "320px 0px" });
  warmup.observe(shot);
  fitTile();

  function movePreview(parent: HTMLElement, before: ChildNode | null = null) {
    // Atomic moves keep the live page and preserve its scroll position.
    if ("moveBefore" in parent && typeof parent.moveBefore === "function") {
      parent.moveBefore(viewport, before);
    } else {
      // Older mobile browsers reload an iframe when its parent changes.
      viewport.classList.remove("loaded");
      parent.insertBefore(viewport, before);
    }
  }
  function transition(back: boolean) {
    const from = shot.getBoundingClientRect();
    const to = panel.getBoundingClientRect();
    const small = {
      transform: `translate3d(${from.x - to.x}px, ${from.y - to.y}px, 0) scale(${from.width / to.width}, ${from.height / to.height})`,
    };
    const large = { transform: "none" };
    if (back && flight?.playState === "running") {
      flight.reverse();
      return flight;
    }
    flight?.cancel();
    flight = panel.animate(back ? [large, small] : [small, large], {
      duration: back ? 280 : 380,
      easing: "cubic-bezier(.22,1,.36,1)",
    });
    return flight;
  }
  function leavePreview() {
    if (!dialog.open || closing) return;
    closing = true;
    viewport.inert = true;
    dialog.classList.add("closing");
    transition(true).onfinish = () => {
      frame.tabIndex = -1;
      viewport.setAttribute("aria-hidden", "true");
      if (viewport.parentElement !== shot) movePreview(shot, poster.nextSibling);
      dialog.close();
      dialog.remove();
      dialog.classList.remove("closing");
      flight = undefined;
      closing = false;
      fitTile();
    };
  }
  close.onclick = leavePreview;
  dialog.onclick = (event) => {
    if (event.target === dialog) leavePreview();
  };
  dialog.oncancel = (event) => {
    event.preventDefault();
    leavePreview();
  };

  function openPreview(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (dialog.open) return;
    const ar = document.documentElement.lang === "ar";
    close.setAttribute("aria-label", ar ? "إغلاق" : "Close preview");
    external.textContent = ar ? "افتح الموقع" : "Open live site";
    loading.textContent = ar ? "جارٍ تحميل الموقع" : "Loading live site";
    panel.setAttribute("aria-busy", "true");
    document.body.append(dialog);
    dialog.showModal();
    close.focus({ preventScroll: true });
    // Animate the already decoded poster. Resize and enable the live page
    // after the transition so its initial layout can't stall the first tap.
    transition(false).onfinish = () => {
      movePreview(panel);
      load();
      if (viewport.classList.contains("loaded")) panel.removeAttribute("aria-busy");
      viewport.removeAttribute("aria-hidden");
      viewport.inert = false;
      frame.tabIndex = 0;
    };
  }
  shot.addEventListener("click", openPreview);
  function sync(visible: boolean) {
    if (visible) load();
  }
  return { viewport, sync };
}

export function createStory() {
  const gallery = el(".sequence");
  const backdrop = el(".pin");
  const words = all(".pin .display");
  const cards = all(".frames img");
  const shots = [...document.querySelectorAll<HTMLAnchorElement>(".shot")];
  const previews = shots.map(createPreview);
  const destination = shots[0]!;
  const workTitle = el(".work-type");
  const chapters = all(".project");
  const anchors = all(".chapter-anchor");
  // Tab or Shift+Tab may return to a link covered by the next sticky chapter.
  chapters.forEach((chapter, i) => {
    chapter.addEventListener("focusin", (event) => {
      const target = event.target as HTMLElement;
      if (!enabled || !target.matches(":focus-visible")) return;
      const rect = target.getBoundingClientRect();
      if (
        rect.top < 76 ||
        rect.bottom > innerHeight ||
        !target.contains(
          document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          ),
        )
      ) {
        const y =
          box(anchors[i]!).top +
          Math.max(0, box(target).top - box(chapter).top - innerHeight / 2);
        window.scrollTo({ top: y, behavior: "instant" });
      }
    });
  });
  const cable = createCable();
  const credits = el("#contact");
  const sheets = all(".sheet");
  const home = el(".hero-scene");
  const route = el(".route");
  const hops = all(".route li");
  const packet = document.createElement("i");
  packet.className = "packet";
  route.append(packet);
  const specimens = all(".specimen");
  const wires = document.querySelectorAll<SVGPathElement>(".pairs path");
  let featured = -1;
  // Light travels from the jacket to the skill being read, along its own pair.
  function send(index: number) {
    if (!enabled) return;
    wires[index]!.animate(
      [
        { strokeDashoffset: 0.12, opacity: 1 },
        { strokeDashoffset: -0.9, opacity: 1, offset: 0.92 },
        { strokeDashoffset: -1, opacity: 0 },
      ],
      { duration: 700, easing: "cubic-bezier(.4,0,.4,1)" },
    );
  }
  specimens.forEach((skill, i) => {
    skill.onpointerenter = skill.onfocus = () => send(i);
  });
  const historyRows = all("#experience .row");
  // Pinned elements report the current stick position in offsetTop. Measure
  // their descendants against the wrapper so resizing mid-scroll is stable.
  function naturalBox(node: HTMLElement) {
    const rect = box(node);
    const sheet = node.closest<HTMLElement>(".sheet");
    if (sheet) rect.top += box(sheet.parentElement!).top - box(sheet).top;
    return rect;
  }
  let enabled = false;
  let scenes: ((scroll: number) => void)[] = [];
  const reset = new Set<HTMLElement>();

  function layout() {
    if (!enabled) return;
    scenes = [];
    const vh = window.innerHeight;
    const vw = document.documentElement.clientWidth;
    const rtl = document.dir === "rtl" ? -1 : 1;
    const stage = box(gallery);
    const pinHeight = backdrop.offsetHeight;
    const end = stage.top + stage.height - pinHeight;
    const origins = anchors.map((node) => box(node).top);
    const heights = chapters.map((node) => node.offsetHeight);
    const landing = box(destination);
    // Sticky offsetTop changes during a pin. Measure the first preview relative to its chapter.
    landing.top += origins[0]! - box(chapters[0]!).top;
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

    const drawCable = cable.measure(vw, vh, foot.top, pageHeight);
    track(0, pageHeight, drawCable);

    // The same depth curve as the project stack, with a separate entrance for
    // the text so reading and navigation never depend on an elapsed timer.
    for (const sheet of sheets) {
      const origin = box(sheet.parentElement!).top;
      const height = sheet.offsetHeight;
      const exit = box(
        sheet.parentElement!.nextElementSibling as HTMLElement,
      ).top;
      const top = Math.min(0, vh - height);
      reset.add(sheet);
      sheet.style.setProperty("--hold", top + "px");
      track(origin - vh, exit, (scroll) => {
        const enter =
          sheet === home ? 0 : 1 - ease((scroll + vh - origin) / vh);
        const leave = ease((scroll + vh - exit) / vh);
        sheet.style.scale = String(1 - 0.145 * leave - 0.045 * enter);
        sheet.style.translate = "0 " + -7 * leave + "svh";
        sheet.style.borderRadius = 4 * (enter + leave) + "vw";
        sheet.style.setProperty("--shade", String(0.52 * leave));
      });
    }
    reset.add(credits);
    reset.add(destination);
    reset.add(workTitle);
    // The packet crosses SubnetLab's campus network as the page moves.
    const path = naturalBox(route);
    const upright = hops[0]!.offsetTop !== hops.at(-1)!.offsetTop;
    const stops = hops.map((hop) => upright ? hop.offsetTop : hop.offsetLeft);
    reset.add(route);
    track(path.top - vh, path.top + vh, (scroll) => {
      const f = ease((scroll - path.top + vh * 0.85) / (vh * 0.75));
      const at = f * stops.at(-1)!;
      route.style.setProperty("--at", at + "px");
      hops.forEach((hop, i) => hop.classList.toggle("passed", at >= stops[i]! - 1));
    });
    track(foot.top - vh, pageHeight, (scroll) => {
      const remaining = 1 - ease((scroll + vh - foot.top) / Math.min(vh, last));
      credits.style.clipPath = `inset(0 ${remaining * 7}% 0 round ${remaining * 6}vw)`;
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
      workTitle.style.translate =
        rtl * -12 * (1 - ease(handoff / 0.93)) + "vw 0";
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
          (1 - enter) * side * 14 + (2 - i) * side * 5 + side * away * 14;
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

    // Natural scrolling supplies the vertical travel. Pin each chapter only after
    // its last line has cleared the fold, then let the next one cover it.
    chapters.forEach((chapter, i) => {
      const shot = shots[i]!;
      const preview = previews[i]!;
      const start = origins[i]!;
      const next = origins[i + 1] ?? box(el("#experience")).top;
      const side = i % 2 === 0 ? -rtl : rtl;
      const height = heights[i]!;
      const exit = next;
      const stickyTop = Math.min(0, vh - height);
      chapter.style.setProperty("--hold", stickyTop + "px");
      reset.add(chapter);
      reset.add(shot);
      track(start - vh, exit, (scroll) => {
        const enter = i === 0 ? 0 : 1 - ease((scroll + vh - start) / vh);
        const leave = ease((scroll + vh - exit) / vh);
        const depth = enter + leave;
        chapter.style.scale = String(1 - leave * 0.145);
        chapter.style.translate = "0 " + -leave * 7 + "svh";
        chapter.style.borderRadius = depth * 4 + "vw";
        chapter.style.setProperty("--shade", String(0.52 * leave));
        shot.style.translate = side * enter * 9 + "vw 0";
        // Sticky chapters stay intersecting even when the next panel covers them.
        preview.sync(scroll > start - vh * 0.8 && scroll < exit - vh * 0.2);
      });
    });

    const dates = historyRows.map((row) => naturalBox(row).top);
    track(dates[0]! - vh, dates.at(-1)!, (y) => {
      const current = Math.max(0, dates.filter((top) => top <= y + vh * 0.5).length - 1);
      historyRows.forEach((row, i) => row.classList.toggle("current", i === current));
    });
    const positions = specimens.map((link) => naturalBox(link).top);
    track(positions[0]! - vh, positions.at(-1)!, (y) => {
      const next = positions.filter((top) => top <= y + vh * 0.56).length - 1;
      if (next !== featured) {
        featured = next;
        if (next >= 0) send(next);
      }
    });
    draw();
  }
  function draw() {
    if (!enabled) return;
    const scroll = window.scrollY;
    scenes.forEach((scene) => scene(scroll));
  }
  function enable(value: boolean) {
    enabled = value;
    cable.enable(value);
    document.documentElement.classList.toggle("story", value);
    if (!value) {
      historyRows.forEach((row) => row.classList.remove("current"));
      previews.forEach((preview) => preview.sync(false));
      for (const node of reset) {
        for (const prop of [
          "translate",
          "transform",
          "opacity",
          "rotate",
          "scale",
          "clip-path",
          "--at",
          "--hold",
          "--shade",
          "border-radius",
        ])
          node.style.removeProperty(prop);
      }
      reset.clear();
      scenes = [];
      hops.forEach((hop) => hop.classList.add("passed"));
    }
    layout();
  }
  const observer = new ResizeObserver(layout);
  observer.observe(el("main"));
  [...chapters, ...sheets].forEach((panel) => observer.observe(panel));
  addEventListener("resize", layout);
  document.fonts.ready.then(layout);
  return { draw, enable, layout, dropCable: cable.start };
}
