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

// Keep the opening animation attached to the top of the moving page.
function createPreview(shot: HTMLElement) {
  const poster = shot.querySelector("img")!;
  const base = poster.src.replace(/\.webp$/, "");
  const viewport = document.createElement("span");
  viewport.className = "tour";
  viewport.setAttribute("aria-hidden", "true");
  const scroller = document.createElement("span");
  scroller.className = "tour-scroll";
  scroller.setAttribute("data-lenis-prevent-wheel", "");
  scroller.tabIndex = -1;
  const page = document.createElement("span");
  const clip = document.createElement("video");
  clip.muted = clip.loop = clip.playsInline = true;
  clip.onplaying = () => clip.classList.add("playing");
  clip.onerror = () => clip.classList.remove("playing");
  scroller.append(page);
  const hint = document.createElement("span");
  hint.className = "tour-hint";
  viewport.append(scroller, hint);
  poster.after(viewport);

  // SubnetLab uses separate workspaces instead of a long landing page.
  const parts = base.endsWith("/subnetlab") ? ["-0", "-1", "-2", "-3"] : [""];
  let loaded = false;
  let pendingTap = false;
  function cancelPendingTap() {
    pendingTap = false;
    shot.removeAttribute("aria-busy");
    document.removeEventListener("pointerdown", cancelPendingTap, true);
  }
  function load() {
    loaded = true;
    const images = parts.map((part) => {
      const img = new Image();
      img.alt = "";
      img.src = base + "-scroll" + part + ".webp";
      page.append(img);
      return img.decode();
    });
    page.append(clip);
    Promise.all(images).then(
      () => {
        viewport.classList.add("ready");
        if (pendingTap) {
          cancelPendingTap();
          if (inScene) openPreview();
        }
      },
      () => {
        cancelPendingTap();
        loaded = false;
      },
    );
  }

  const dialog = document.createElement("dialog");
  dialog.className = "preview-dialog";
  dialog.setAttribute("data-lenis-prevent", "");
  const toolbar = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = shot.closest("article")!.querySelector("h3")!.textContent;
  dialog.setAttribute("aria-label", title.textContent!);
  const zoom = document.createElement("button");
  const close = document.createElement("button");
  close.textContent = "×";
  toolbar.append(title, zoom, close);
  dialog.append(toolbar);
  const panel = document.createElement("div");
  panel.className = "preview-panel";
  dialog.append(panel);
  let active = false;
  function playback() {
    if (!active || document.hidden || closing || flight?.playState === "running") {
      clip.pause();
      return;
    }
    if (!clip.src) clip.src = base + ".mp4";
    void clip.play().catch(() => {
      if (clip.paused) clip.classList.remove("playing");
    });
  }
  document.addEventListener("visibilitychange", playback);

  let inScene = false;
  // Move the existing preview into the top layer so pinned chapters cannot clip it.
  // Measure only at the endpoints. The animation never changes layout per frame.
  let flight: Animation | undefined;
  let reveal: Animation | undefined;
  let closing = false;
  function movePreview(parent: HTMLElement, before: ChildNode | null = null) {
    // Preserve the video decoder where the browser supports atomic DOM moves.
    if ("moveBefore" in parent && typeof parent.moveBefore === "function") {
      parent.moveBefore(viewport, before);
    } else {
      parent.insertBefore(viewport, before);
    }
  }
  function transition(back: boolean) {
    if (back && flight?.playState === "running") {
      flight.reverse();
      reveal?.reverse();
      return;
    }
    const from = shot.getBoundingClientRect();
    const to = panel.getBoundingClientRect();
    const scale = from.width / to.width;
    const inset = Math.max(0, to.height - from.height / scale);
    // Slide the content down by the same amount the overflow window moves up.
    // The image keeps its aspect ratio throughout, with no animated clip path.
    const small = {
      transform: `translate3d(${from.x - to.x}px, ${from.y - to.y - inset * scale}px, 0) scale(${scale})`,
    };
    const large = { transform: "translate3d(0, 0, 0) scale(1)" };
    const offset = { transform: `translate3d(0, ${inset}px, 0)` };
    flight?.cancel();
    reveal?.cancel();
    const timing = {
      duration: back ? 280 : 380,
      easing: "cubic-bezier(.22,.78,.22,1)",
    };
    flight = panel.animate(back ? [large, small] : [small, large], timing);
    reveal = scroller.animate(back ? [large, offset] : [offset, large], timing);
  }
  function setZoom(expanded: boolean) {
    const previous = scroller.scrollTop / page.offsetWidth;
    panel.classList.toggle("zoomed", expanded);
    zoom.textContent = expanded ? "1×" : "2×";
    scroller.scrollTop = previous * page.offsetWidth;
    scroller.scrollLeft = 0;
  }
  zoom.onclick = () => setZoom(!panel.classList.contains("zoomed"));
  function leavePreview() {
    if (!dialog.open || closing) return;
    closing = true;
    clip.pause();
    if (panel.classList.contains("zoomed")) setZoom(false);
    dialog.classList.add("closing");
    transition(true);
    flight!.onfinish = () => {
      const offset = scroller.scrollTop / page.offsetWidth;
      scroller.tabIndex = -1;
      viewport.setAttribute("aria-hidden", "true");
      movePreview(shot, poster.nextSibling);
      scroller.scrollTop = offset * page.offsetWidth;
      dialog.close();
      dialog.remove();
      dialog.classList.remove("closing");
      flight = undefined;
      reveal = undefined;
      closing = false;
      updateProgress();
      playback();
    };
  }
  close.onclick = leavePreview;
  dialog.onclick = (event) => {
    if (event.target === dialog) leavePreview();
  };
  dialog.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !scroller.contains(event.target as Node)) event.preventDefault();
  }, { passive: false });
  dialog.oncancel = (event) => {
    event.preventDefault();
    leavePreview();
  };
  shot.addEventListener("click", (event) => {
    if (!inScene || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!viewport.classList.contains("ready")) {
      pendingTap = true;
      shot.setAttribute("aria-busy", "true");
      document.addEventListener("pointerdown", cancelPendingTap, true);
      if (!loaded) load();
      return;
    }
    openPreview();
  });
  function openPreview() {
    if (dialog.open) return;
    const ar = document.documentElement.lang === "ar";
    close.setAttribute("aria-label", ar ? "إغلاق" : "Close preview");
    zoom.setAttribute("aria-label", ar ? "تغيير التكبير" : "Toggle zoom");
    zoom.textContent = "2×";
    const offset = scroller.scrollTop / page.offsetWidth;
    // Keep the current frame visible while the panel is in flight.
    clip.pause();
    document.body.append(dialog);
    dialog.showModal();
    movePreview(panel);
    viewport.removeAttribute("aria-hidden");
    scroller.tabIndex = 0;
    scroller.setAttribute("role", "region");
    scroller.setAttribute("aria-label", ar ? "معاينة المشروع" : "Project walkthrough");
    scroller.scrollTop = offset * page.offsetWidth;
    scroller.focus({ preventScroll: true });
    transition(false);
    flight!.onfinish = playback;
  }
  let atHero = true;
  function sync(visible: boolean) {
    if (inScene && !visible) {
      cancelPendingTap();
      leavePreview();
    }
    inScene = visible;
    if (visible && !loaded) load();
    const animate = visible && atHero;
    if (animate === active) return;
    active = animate;
    playback();
  }
  function updateProgress() {
    const range = scroller.scrollHeight - scroller.clientHeight;
    const progress = clamp(scroller.scrollTop / Math.max(1, range));
    viewport.classList.toggle("scrolled", scroller.scrollTop > 2);
    viewport.style.setProperty("--read", String(progress));
    if (!dialog.open) shot.style.setProperty("--read", String(progress));
    atHero = scroller.scrollTop < page.offsetWidth * (820 / 1280);
    sync(inScene);
  }
  scroller.addEventListener("scroll", updateProgress);
  new ResizeObserver(updateProgress).observe(page);
  return { viewport, sync };
}

export function createStory() {
  const statement = el(".statement");
  const route = el(".packet-route");
  const gallery = el(".sequence");
  const backdrop = el(".pin");
  const words = all(".pin .display");
  const cards = all(".frames img");
  const shots = all(".shot");
  const previews = shots.map(createPreview);
  const destination = shots[0]!;
  const workTitle = el(".work-type");
  const chapters = all(".project");
  const anchors = all(".chapter-anchor");
  const details = all(".case");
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
  const ticker = el(".ticker div");
  const sheets = all(".sheet");
  const home = el(".hero-scene");
  const contactLink = el("footer .display");
  const titles = all(".chapter-type");
  const invitation = all(".contact-invite > *");
  const collection = el(".collection");
  const specimens = all(".specimen");
  const diagrams = all(".instrument svg");
  const sample = new Image();
  sample.className = "skill-sample";
  sample.alt = "";
  el(".instrument").append(sample);
  const examples = ["subnetlab", "iotguard-scroll", "aureum", "iotguard-scroll"];
  let featured = 0;
  let hovered = -1;
  function showDiagram() {
    const index = hovered < 0 ? featured : hovered;
    sample.classList.toggle("shown", hovered >= 0);
    if (hovered >= 0) {
      sample.src = "/" + examples[index] + ".webp";
      sample.style.objectPosition = index === 3 ? "50% 30%" : "50% 51%";
    }
    diagrams.forEach((diagram, i) => {
      diagram.classList.toggle("chosen", i === index);
      specimens[i]!.classList.toggle("chosen", i === index);
    });
  }
  specimens.forEach((skill, i) => {
    skill.onpointerenter = (event) => {
      if (event.pointerType === "mouse") { hovered = i; showDiagram(); }
    };
    skill.onfocus = () => { hovered = i; showDiagram(); };
    skill.onpointerleave = skill.onblur = () => { hovered = -1; showDiagram(); };
  });
  showDiagram();
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { hovered = -1; showDiagram(); }
  });
  const milestones = all(".milestones a");
  const historyRows = all("#experience .row");
  new IntersectionObserver(([entry]) => {
    collection.classList.toggle("visible", !!entry?.isIntersecting);
  }).observe(collection);
  // Pinned elements report the current stick position in offsetTop. Measure
  // their descendants against the wrapper so resizing mid-scroll is stable.
  function naturalBox(node: HTMLElement) {
    const rect = box(node);
    const sheet = node.closest<HTMLElement>(".sheet");
    if (sheet) rect.top += box(sheet.parentElement!).top - box(sheet).top;
    return rect;
  }
  const content = all(
    ".facts p, .row, .block h2, #skills .sheet > p:not(.chapter-type), .bottom",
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
    const start = naturalBox(statement);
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
    reset.add(statement);
    const circuit = naturalBox(route);
    reset.add(route);
    track(circuit.top - vh, circuit.top - vh * .4, (y) => {
      const reveal = ease((y + vh - circuit.top) / (vh * .6));
      route.style.setProperty("--trace", String(reveal));
      route.style.opacity = String(.15 + .85 * reveal);
      route.style.scale = String(.85 + .15 * reveal);
    });
    reset.add(contactLink);
    invitation.forEach((item) => reset.add(item));
    reset.add(ticker);
    reset.add(credits);
    reset.add(destination);
    reset.add(workTitle);
    track(0, start.top + start.height, (scroll) => {
      const passage = clamp((scroll + vh - height) / (vh + 90));
      ticker.style.translate = `${-passage * 22}vw 0`;
      const approach = 1 - ease((scroll + vh - start.top) / (vh * 0.7));
      statement.style.translate = rtl * approach * 19 + "vw 0";
      statement.style.scale = String(1 - 0.13 * approach);
      const read = clamp(
        (scroll + vh * 0.91 - start.top) / (start.height + vh * 0.33),
      );
      tokens.forEach((token, i) => {
        const f = ease((read * (tokens.length + 5) - i) / 6);
        token.style.opacity = String(0.56 + 0.44 * f);
      });
    });
    track(foot.top - vh, pageHeight, (scroll) => {
      const finish = ease((scroll + vh - foot.top) / Math.min(vh, last));
      const remaining = 1 - finish;
      invitation.forEach((item, index) => {
        const reveal = ease((finish - index * 0.1) / 0.76);
        item.style.translate = `0 ${(1 - reveal) * 48}px`;
        item.style.opacity = String(reveal);
      });
      contactLink.style.translate =
        rtl * (-25 * remaining) + "vw " + remaining * 7 + "svh";
      contactLink.style.scale = String(1 - 0.27 * remaining);
      contactLink.style.rotate = -6 * rtl * remaining + "deg";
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
      workTitle.style.translate =
        rtl * -32 * (1 - ease(handoff / 0.93)) + "vw 0";
      const pinnedY = Math.min(end, Math.max(stage.top, scroll));
      const travel = arrival * fan;
      gallery.style.setProperty("--edge", String((1 - arrival) * 12) + "%");
      words.forEach((word, i) => {
        const side = i === 0 ? -1 : 1;
        word.style.translate = `${side * ((1 - arrival) * 66 + travel * 37 + dock * 50)}vw 0`;
      });
      cards.forEach((card, i) => {
        const side = i % 2 ? -1 : 1;
        const enter = ease((fan - i * .065) / .38);
        const front = i === cards.length - 1;
        const away = front ? 0 : ease((fan - 0.78) / 0.22 + dock);
        const rank = Math.ceil((cards.length - 1 - i) / 2);
        const spread = rank * side * vw * .14 * ease(fan / .6);
        const dx = front ? landing.left + landing.width / 2 - vw / 2 : 0;
        const dy = front
          ? landing.top + landing.height / 2 - pinnedY - pinHeight / 2
          : 0;
        const tx =
          (1 - enter) * side * vw * 0.86 +
          spread +
          dx * dock +
          side * away * vw * 0.84;
        const ty = (1 - enter) * vh * .56 + dy * dock - away * vh * .24 + rank * vh * .052;
        const angle =
          (1 - enter) * side * 32 + rank * side * 10 + side * away * 32;
        const scale =
          0.38 +
          enter * (0.46 - rank * .06) +
          (front ? dock * (landing.width / cardWidth - .84) : 0);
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
      const image = shot.querySelector("img")!;
      const preview = previews[i]!;
      const copy = [...details[i]!.children] as HTMLElement[];
      const start = origins[i]!;
      const next = origins[i + 1] ?? box(el("#experience")).top;
      const side = i % 2 === 0 ? -rtl : rtl;
      const height = heights[i]!;
      const exit = next;
      const stickyTop = Math.min(0, vh - height);
      chapter.style.setProperty("--hold", stickyTop + "px");
      for (const item of [chapter, shot, image, preview.viewport, ...copy])
        reset.add(item);
      track(start - vh, exit, (scroll) => {
        const enter = i === 0 ? 0 : 1 - ease((scroll + vh - start) / vh);
        const leave = ease((scroll + vh - exit) / vh);
        const release = i === chapters.length - 1 ? leave : 0;
        const depth = enter + leave;
        chapter.style.scale = String(1 - leave * 0.145);
        chapter.style.translate = "0 " + -leave * 7 + "svh";
        chapter.style.borderRadius = depth * 4 + "vw";
        chapter.style.setProperty("--shade", String(0.52 * leave));
        shot.style.translate =
          side * (enter * 32 - leave * 12 - release * 8) +
          "vw " +
          (enter * 8 - release * 7) +
          "svh";
        shot.style.rotate =
          side * (enter * 13 - leave * 7 - release * 4) + "deg";
        shot.style.scale = String(1 + enter * 0.23 - leave * 0.15);
        image.style.transform =
          "scale(" + (1 + enter * 0.2 + leave * 0.15 + release * 0.12) + ")";
        preview.viewport.style.transform = image.style.transform;
        // Sticky chapters stay intersecting even when the next panel covers them.
        preview.sync(scroll > start - vh * 0.8 && scroll < exit - vh * 0.2);
        copy.forEach((node, index) => {
          const stagger = index * 0.045;
          const arriving =
            i === 0
              ? 0
              : 1 - ease(((scroll + vh - start) / vh - stagger) / 0.76);
          const departing = leave + release * 0.45;
          node.style.translate =
            -side * (arriving * 22 + departing * 8) +
            "vw " +
            (arriving * 11 - departing * 5) +
            "svh";
          node.style.opacity = String(1 - arriving * 0.9);
        });
      });
    });

    const dates = historyRows.map((row) => naturalBox(row).top);
    const marker = Math.max(el(".milestones").offsetHeight + 115, vh * 0.41);
    track(dates[0]! - vh, dates.at(-1)!, (y) => {
      const current = Math.max(0, dates.filter((top) => top <= y + marker).length - 1);
      milestones.forEach((link, i) => {
        if (i === current) link.setAttribute("aria-current", "step");
        else link.removeAttribute("aria-current");
        historyRows[i]!.classList.toggle("current", i === current);
      });
    });
    const positions = specimens.map((link) => naturalBox(link).top);
    track(positions[0]! - vh, positions.at(-1)!, (y) => {
      const next = Math.max(0, positions.filter((top) => top <= y + vh * 0.56).length - 1);
      if (next !== featured) {
        featured = next;
        showDiagram();
      }
    });
    specimens.forEach((link, i) => {
      const from = positions[i]! - vh;
      reset.add(link);
      track(from, from + vh * 0.24, (y) => {
        const rest = 1 - ease((y - from) / (vh * 0.24));
        link.style.translate = `${rtl * rest * 7}vw 0`;
        link.style.opacity = String(1 - rest);
      });
    });

    // Trigger from layout positions: a wipe temporarily clips the visible bounds.
    for (const title of [...titles, contactLink]) {
      const rect = naturalBox(title);
      track(rect.top - vh, rect.top + rect.height, (y) => {
        title.classList.toggle("revealing", y > rect.top - vh && y < rect.top + rect.height);
      });
    }
    // Leave the entrance to the text wipe, then drift apart on exit.
    for (const [i, line] of titles.entries()) {
      const rect = naturalBox(line);
      const side = rtl * (i === 0 ? 1 : -1);
      reset.add(line);
      track(rect.top - vh, rect.top + rect.height, (scroll) => {
        const out = ease(
          (scroll - rect.top + rect.height * 0.2) / (rect.height + vh * 0.12),
        );
        line.style.translate = -side * out * 31 + "vw 0";
        line.style.scale = String(1 - out * 0.1);
      });
    }
    for (const node of content) {
      const rect = naturalBox(node);
      const heading = node.classList.contains("display");
      const row = node.classList.contains("row");
      if (row) {
        track(
          rect.top - vh * 0.65,
          rect.top + rect.height - vh * 0.65,
          (scroll) => {
            const signal = clamp((scroll + vh * 0.65 - rect.top) / rect.height);
            node.style.setProperty("--packet", signal * 100 + "%");
            node.style.setProperty(
              "--pulse",
              String(Math.min(1, signal * 12, (1 - signal) * 12)),
            );
          },
        );
      }
      const children = row ? ([...node.children] as HTMLElement[]) : [node];
      const side = rtl;
      children.forEach((child) => reset.add(child));
      reset.add(node);
      const available = Math.max(1, pageHeight - rect.top);
      const duration = Math.min(vh * 0.29, available * 0.78);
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
      milestones.forEach((link) => link.removeAttribute("aria-current"));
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
          "--stroke",
          "--trace",
          "--packet",
          "--pulse",
          "--hold",
          "--shade",
          "border-radius",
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
  [...chapters, ...sheets].forEach((panel) => observer.observe(panel));
  addEventListener("resize", layout);
  document.fonts.ready.then(layout);
  return { draw, enable, refreshText };
}
