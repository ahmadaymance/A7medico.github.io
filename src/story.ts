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

// The tile is a screenshot. The live site exists only while its dialog is open:
// three embedded sites halved the scrolling speed of the whole page.
function createPreview(shot: HTMLAnchorElement) {
  const poster = shot.querySelector("img")!;
  const name = shot.closest("article")!.querySelector("h3")!.textContent!;
  const url = new URL(shot.href);
  url.hash = "";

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
  const panel = document.createElement("div");
  panel.className = "preview-panel";
  panel.style.setProperty("--preview-poster", `url("${poster.src}")`);
  const loading = document.createElement("span");
  loading.className = "preview-loading";
  loading.setAttribute("role", "status");
  panel.append(loading);
  dialog.append(toolbar, panel);

  let frame: HTMLIFrameElement | undefined;
  let flight: Animation | undefined;
  let closing = false;
  function load() {
    const site = document.createElement("iframe");
    site.title = name;
    site.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups");
    site.addEventListener("load", () => {
      site.classList.add("loaded");
      loading.textContent = "";
    });
    site.src = url.href;
    panel.append(site);
    frame = site;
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
    frame?.remove();
    frame = undefined;
    dialog.classList.add("closing");
    transition(true).onfinish = () => {
      dialog.close();
      dialog.remove();
      shot.focus({ preventScroll: true });
      dialog.classList.remove("closing");
      flight = undefined;
      closing = false;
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

  shot.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (dialog.open) return;
    const ar = document.documentElement.lang === "ar";
    close.setAttribute("aria-label", ar ? "إغلاق" : "Close preview");
    external.textContent = ar ? "افتح الموقع" : "Open live site";
    document.body.append(dialog);
    dialog.showModal();
    // Screen readers announce a status only when it changes while on screen.
    loading.textContent = ar ? "جارٍ تحميل الموقع" : "Loading live site";
    close.focus({ preventScroll: true });
    // Load after the transition so the site's first layout can't stall the first tap.
    transition(false).onfinish = load;
  });
}

export function createStory() {
  document.querySelectorAll<HTMLAnchorElement>(".shot").forEach(createPreview);
  const projects = el("#projects");
  const strip = el(".track");
  const lines = el(".gallery .traces");
  const chapters = all(".project");
  const details = all(".detail");
  const anchors = all(".chapter-anchor");
  const wide = matchMedia("(min-width: 900px) and (min-aspect-ratio: 11/10) and (min-height: 560px)");
  // Distance from the start of the strip, in reading direction.
  function offset(node: HTMLElement) {
    return document.dir === "rtl"
      ? strip.offsetWidth - node.offsetLeft - node.offsetWidth
      : node.offsetLeft;
  }
  // Keyboard focus can land on a link that is still beyond the edge of the gallery.
  strip.addEventListener("focusin", (event) => {
    const target = event.target as HTMLElement;
    if (!enabled || !wide.matches || !target.matches(":focus-visible")) return;
    const rect = target.getBoundingClientRect();
    if (rect.left >= 0 && rect.right <= innerWidth) return;
    const ahead = rect.left + rect.width / 2 - innerWidth / 2;
    window.scrollBy({ top: document.dir === "rtl" ? -ahead : ahead, behavior: "instant" });
  });
  const cable = createCable();
  const credits = el("#contact");
  const header = el("header");
  const sheets = all(".cover > .sheet");
  const statement = el(".statement");
  let spoken: HTMLElement[] = [];
  // One span per word, so the sentence can light up as it is read.
  function split() {
    if (statement.querySelector(".w")) return;
    spoken = [];
    const texts = document.createTreeWalker(statement, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (texts.nextNode()) nodes.push(texts.currentNode as Text);
    for (const node of nodes) {
      node.replaceWith(
        ...node.data.split(/(\s+)/).filter(Boolean).map((part) => {
          if (!part.trim()) return " ";
          const word = document.createElement("span");
          word.className = "w";
          word.textContent = part;
          spoken.push(word);
          return word;
        }),
      );
    }
  }
  const trip = el("#packet");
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
  // Tabbing backwards can focus a link in a pinned panel that the next one covers.
  // The browser thinks it is in view, so bring it out.
  sheets.forEach((sheet) =>
    sheet.addEventListener("focusin", (event) => {
      const target = event.target as HTMLElement;
      if (!enabled || !target.matches(":focus-visible")) return;
      const next = sheet.parentElement!.nextElementSibling!.getBoundingClientRect().top;
      if (target.getBoundingClientRect().bottom <= next) return;
      window.scrollTo({ top: naturalBox(target).top - innerHeight / 2, behavior: "instant" });
    }),
  );
  let enabled = false;
  let scenes: ((scroll: number) => void)[] = [];
  const reset = new Set<HTMLElement>();

  function layout() {
    split();
    const vh = window.innerHeight;
    const vw = document.documentElement.clientWidth;
    const rtl = document.dir === "rtl" ? -1 : 1;
    // Desktop turns downward scrolling into sideways travel, one pixel for one pixel.
    const across = enabled && wide.matches;
    projects.classList.toggle("across", across);
    const run = across ? strip.scrollWidth - vw : 0;
    projects.style.height = across ? run + vh + "px" : "";
    anchors.forEach((anchor, i) => {
      const chapter = chapters[i]!;
      anchor.style.top = (across
        ? Math.min(run, Math.max(0, offset(chapter) - vw * 0.06))
        : box(chapter).top - box(projects).top) + "px";
    });
    if (!enabled) return;
    // Rotating or narrowing the window can leave the sideways gallery mid-slide.
    if (!across)
      for (const node of [strip, lines, ...details, ...all(".shot")])
        for (const prop of ["transform", "translate", "scale"]) node.style.removeProperty(prop);
    scenes = [];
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

    // Only a change of ground gets a curve. It flattens as the panel arrives,
    // while the page underneath drifts up and dims.
    const curve = (enter: number) => `50% 50% 0 0 / ${9 * enter}vw ${9 * enter}vw 0 0`;
    sheets.forEach((sheet, i) => {
      const origin = box(sheet.parentElement!).top;
      const exit = box(sheet.parentElement!.nextElementSibling as HTMLElement).top;
      reset.add(sheet);
      sheet.style.setProperty("--hold", Math.min(0, vh - sheet.offsetHeight) + "px");
      track(origin - vh, exit, (scroll) => {
        const leave = ease((scroll + vh - exit) / vh);
        sheet.style.translate = "0 " + -7 * leave + "svh";
        sheet.style.setProperty("--shade", String(0.52 * leave));
        // Dim the header with the page it is sitting on, until the next panel reaches it.
        if (!i) header.style.setProperty("--shade", String(leave < 1 ? 0.52 * leave : 0));
        // The first panel shares the gallery's paper, so it simply runs on.
        if (i) sheet.style.borderRadius = curve(1 - ease((scroll + vh - origin) / vh));
      });
    });
    reset.add(credits);
    reset.add(header);

    const sentence = naturalBox(statement);
    track(sentence.top - vh, sentence.top + sentence.height, (scroll) => {
      const read = (scroll + vh * 0.72 - sentence.top) / (sentence.height + vh * 0.12);
      spoken.forEach((word, i) => word.classList.toggle("lit", i < read * spoken.length));
    });

    const start = box(projects).top;
    const middles = details.map((detail) => {
      const chapter = detail.closest<HTMLElement>(".project")!;
      return offset(chapter) + chapter.offsetWidth * 0.8;
    });
    const dawn = across
      ? start + offset(chapters[1]!) - vw * 0.55
      : box(chapters[1]!).top - vh * 0.55;
    const shots = all(".shot");
    const edges = shots.map((shot) => offset(shot.closest<HTMLElement>(".project")!));
    [strip, lines, ...details, ...shots].forEach((node) => reset.add(node));
    let awake = false;
    track(start - vh * 1.5, start + projects.offsetHeight, (scroll) => {
      if (!awake && scroll > start - vh * 1.5) {
        awake = true;
        projects.querySelectorAll("img").forEach((img) => (img.loading = "eager"));
      }
      projects.classList.toggle("light", scroll >= dawn);
      if (!across) return;
      const x = clamp((scroll - start) / Math.max(1, run)) * run;
      strip.style.transform = `translate3d(${-rtl * x}px,0,0)`;
      lines.style.transform = `translate3d(${-rtl * x * 0.18}px,0,0)`;
      // Each site grows to full size as it comes in from the edge.
      shots.forEach((shot, i) => {
        shot.style.scale = String(0.8 + 0.2 * ease((x + vw - edges[i]!) / (vw * 0.8)));
      });
      // The small pictures sit nearer the reader and travel slightly faster.
      details.forEach((detail, i) => {
        detail.style.translate = rtl * (middles[i]! - x - vw / 2) * 0.16 + "px 0";
      });
    });
    // --p counts stops, 0 to 4. The packet waits at each one, then crosses to the next.
    const tripTop = box(trip).top;
    const tripRun = trip.offsetHeight - vh;
    reset.add(trip);
    track(tripTop - vh, tripTop + tripRun, (scroll) => {
      const at = clamp((scroll - tripTop) / tripRun) * 4.7;
      const stop = Math.min(4, Math.floor(at));
      const p = stop === 4 ? 4 : stop + ease((at - stop - 0.45) / 0.55);
      trip.style.setProperty("--p", p.toFixed(4));
    });
    track(foot.top - vh, pageHeight, (scroll) => {
      credits.style.borderRadius = curve(1 - ease((scroll + vh - foot.top) / Math.min(vh, last)));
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
      projects.classList.remove("light");
      for (const node of reset) {
        for (const prop of [
          "translate",
          "transform",
          "--p",
          "scale",
          "--hold",
          "--shade",
          "border-radius",
        ])
          node.style.removeProperty(prop);
      }
      reset.clear();
      scenes = [];
    }
    layout();
  }
  const observer = new ResizeObserver(layout);
  observer.observe(el("main"));
  [strip, ...sheets].forEach((panel) => observer.observe(panel));
  addEventListener("resize", layout);
  document.fonts.ready.then(layout);
  return { draw, enable, layout, dropCable: cable.start };
}
