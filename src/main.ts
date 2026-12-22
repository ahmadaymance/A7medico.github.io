import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { createStory } from "./story";
import { topology } from "./network";

const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const progressBar = get("#progress");
const root = document.documentElement;
const intro = get(".intro");
const startTime = performance.now();
const dismiss = () => {
  root.classList.remove("opening", "landing");
  intro.remove();
};
function landLogo() {
  if (!root.classList.contains("opening") || root.classList.contains("landing")) return;
  const mark = get(".intro svg");
  const from = mark.getBoundingClientRect();
  const to = get(".logo svg").getBoundingClientRect();
  const dx = to.left + to.width / 2 - from.left - from.width / 2;
  const dy = to.top + to.height / 2 - from.top - from.height / 2;
  const dot = get(".logo circle").getBoundingClientRect();
  intro.style.setProperty("--dot-x", dot.left + dot.width / 2 + "px");
  intro.style.setProperty("--dot-y", dot.top + dot.height / 2 + "px");
  intro.style.setProperty("--dot-radius", dot.width / 2 + "px");
  const duration = 1220;
  intro.style.setProperty("--merge-time", duration + "ms");
  root.classList.add("landing");
  // Translate both layers in viewport pixels. Their scroll transforms still
  // control the shape of the braid and the angle of the plug independently.
  const lift = Math.min(innerHeight * .26, 230);
  for (const layer of document.querySelectorAll("body > .object, .link-line")) {
    layer.animate([
      { translate: `0 -${lift}px` },
      { translate: "0 5px", offset: .82 },
      { translate: "0 0" },
    ], {
      delay: duration * .32,
      duration: duration * .84,
      easing: "cubic-bezier(.35,0,.18,1)",
      fill: "backwards",
    });
  }
  mark.animate([
    { transform: "none" },
    { transform: `translate3d(${dx}px,${dy}px,0) scale(${to.width / from.width})` },
  ], { duration, easing: "cubic-bezier(.56,0,.2,1)", fill: "forwards" }).onfinish = dismiss;
}
if (root.classList.contains("opening")) {
  setTimeout(landLogo, 1450);
  for (const event of ["pointerdown", "keydown", "wheel", "scroll"]) {
    addEventListener(event, dismiss, { once: true, passive: true });
  }
} else dismiss();
let ready = 1;
const advance = () => {
  progressBar.style.transform = "scaleX(" + ++ready / 4 + ")";
  if (ready === 4) {
    progressBar.classList.add("complete");
    setTimeout(landLogo, Math.max(0, 760 - (performance.now() - startTime)));
  }
};
document.fonts.ready.then(advance);
get<HTMLImageElement>(".object img").decode().then(advance, advance);
if (document.readyState === "complete") advance();
else addEventListener("load", advance, { once: true });

const hero = get(".hero-scene");

const canvas = get<HTMLCanvasElement>("canvas");
const network = topology(canvas);
const clock = get("time");
const time = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Riyadh",
  hour: "numeric",
  minute: "2-digit",
});
const updateClock = () => {
  clock.textContent = time.format(new Date());
};
updateClock();
setInterval(updateClock, 15000);

const story = createStory();
let smooth: Lenis | undefined;
const nav = get("#nav");
const menu = get("#menu");
function toggleMenu(open: boolean) {
  nav.hidden = !open;
  if (open) smooth?.stop();
  else smooth?.start();
  get("main").inert = open;
  menu.setAttribute("aria-expanded", String(open));
  root.classList.toggle("menu-open", open);
  if (open) get("#nav a").focus({ preventScroll: true });
}
menu.onclick = () => toggleMenu(nav.hidden);
document.addEventListener("click", (event) => {
  const link = (event.target as Element).closest("a");
  if (!link) return;
  if (!nav.hidden) toggleMenu(false);
  if (
    !smooth ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    !link.getAttribute("href")?.startsWith("#")
  )
    return;
  const section = document.getElementById(link.hash.slice(1));
  if (!section) return;
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, "", link.hash);
  // Pass focus to the destination without triggering a second native scroll.
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
  // Give the gallery its own beat on the way to the first project.
  // A wheel or touch gesture can interrupt the journey at any point.
  const approach = get(".sequence").getBoundingClientRect().top;
  const distance = section.getBoundingClientRect().top;
  if (link.closest(".milestones")) {
    // Pinned rows no longer report their original page position.
    const origin = get("#experience").getBoundingClientRect().top + scrollY;
    const clearance = get(".milestones").offsetHeight + 94;
    smooth.scrollTo(origin + Math.max(0, section.offsetTop - clearance), {
      duration: 0.8,
      easing: (t) => 1 - (1 - t) ** 3,
    });
    return;
  }
  if (link.hash === "#projects" && approach > 0 && distance > 0) {
    const split = approach / distance;
    const lead = Math.min(1.2, (approach / innerHeight) * 0.55);
    const duration = lead + 2.35;
    smooth.scrollTo(section, {
      duration,
      easing(t) {
        const elapsed = t * duration;
        if (elapsed < lead) return split * (1 - (1 - elapsed / lead) ** 2);
        const u = (elapsed - lead) / 2.35;
        return split + (1 - split) * u * u * (3 - 2 * u);
      },
    });
    return;
  }
  smooth.scrollTo(section, {
    duration: 1.18,
    easing: (t) => 1 - Math.pow(1 - t, 3),
  });
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !nav.hidden) {
    toggleMenu(false);
    menu.focus();
  }
});

// Keep the language and motion settings independent.
const motion = get("#motion");
const mouse = matchMedia("(hover:hover) and (pointer:fine)");
const cursor = get("#cursor");
const lang = get("#lang");
const motionKey = "portfolio-motion";
let arabic = false;
let paused = localStorage.getItem(motionKey) === "pause";
const copy = [...document.querySelectorAll<HTMLElement>("[data-ar]")].map(
  (el) => ({ el, english: el.innerHTML }),
);
function motionLabel() {
  motion.setAttribute("aria-pressed", String(paused));
  get("#motion span").textContent = arabic
    ? paused
      ? "تشغيل الحركة"
      : "إيقاف الحركة"
    : paused
      ? "Play motion"
      : "Pause motion";
}
function language(ar: boolean) {
  arabic = ar;
  root.lang = ar ? "ar" : "en";
  root.dir = ar ? "rtl" : "ltr";
  lang.setAttribute("aria-label", ar ? "EN — English" : "AR — العربية");
  lang.textContent = ar ? "EN" : "AR";
  for (const { el, english } of copy) {
    if (ar) el.textContent = el.dataset.ar!;
    else el.innerHTML = english;
  }
  story.refreshText();
  canvas.style.transform = ar ? "scaleX(-1)" : "none";
  motionLabel();
  paint();
}
lang.onclick = () => {
  language(!arabic);
  localStorage.setItem("portfolio-lang", root.lang);
};

const metricNodes = document.querySelectorAll<HTMLElement>("[data-number]");
const terminal = get("code");
const log = terminal.textContent!;

let counterStart = 0;
function count(now: number) {
  const f = paused ? 1 : Math.min((now - counterStart) / 1250, 1);
  metricNodes.forEach((el) => {
    el.textContent = (Number(el.dataset.number) * (1 - (1 - f) ** 3)).toFixed(
      1,
    );
  });
  terminal.textContent = log.slice(0, Math.ceil(log.length * f));
  if (f < 1) requestAnimationFrame(count);
}
const metricsObserver = new IntersectionObserver((entries) => {
  if (entries.some((entry) => entry.isIntersecting)) {
    metricsObserver.disconnect();
    counterStart = performance.now();
    requestAnimationFrame(count);
  }
});
metricsObserver.observe(get(".metrics"));

let x = 0,
  y = 0,
  targetX = 0,
  targetY = 0,
  t = 0,
  last = 0,
  frame = 0;
let heroVisible = true;
const title = get("h1");
const pitch = get(".pitch");
const nameParts = title.querySelectorAll<HTMLElement>("span,strong");
const clamp = (n: number) => Math.max(0, Math.min(1, n));
function paint() {
  const progress = paused ? 0 : clamp(scrollY / hero.offsetHeight);
  const shift = 1 - (1 - progress) ** 2;
  nameParts.forEach((part, i) => {
    part.style.translate = (i ? 1 : -1) * shift * 38 + "vw 0";
  });
  const clearance = innerWidth <= 740 ? 52 * Math.sin(Math.PI * clamp(scrollY / (innerWidth * 1.2))) : 0;
  pitch.style.translate = `0 ${clearance - shift * 65}px`;
  network.render(t, x, y);
}
function loop(now: number) {
  frame = 0;
  if (!heroVisible || paused || document.hidden) return;
  t += Math.min((now - last) / 1000, 0.04);
  last = now;
  x += (targetX - x) * 0.07;
  y += (targetY - y) * 0.07;
  paint();
  frame = requestAnimationFrame(loop);
}
function start() {
  if (!paused && !frame && heroVisible) frame = requestAnimationFrame(loop);
}
new IntersectionObserver(([entry]) => {
  heroVisible = !!entry?.isIntersecting;
  start();
}).observe(hero);
document.addEventListener("visibilitychange", start);
new ResizeObserver(() => {
  network.resize();
  paint();
}).observe(canvas);
matchMedia("(prefers-color-scheme:light)").onchange = paint;
let scrolling = false;
function scrollScene() {
  scrolling = false;
  root.classList.toggle("past", scrollY > 36);
  story.draw();
}
addEventListener(
  "scroll",
  () => {
    if (!scrolling) {
      scrolling = true;
      requestAnimationFrame(scrollScene);
    }
  },
  { passive: true },
);

document.addEventListener("pointermove", (e) => {
  if (paused || !mouse.matches) return;
  targetX = (e.clientX / innerWidth) * 2 - 1;
  targetY = (e.clientY / innerHeight) * 2 - 1;
  cursor.style.transform =
    "translate3d(" + e.clientX + "px," + e.clientY + "px,0)";
  cursor.style.opacity = (e.target as Element).closest("a,button")
    ? "0"
    : ".65";
});
document.documentElement.onpointerleave = () => {
  cursor.style.opacity = "0";
};
const targets = document.querySelectorAll<HTMLElement>(".action,.shot");
targets.forEach((el) => {
  el.onpointermove = (e) => {
    if (paused || !mouse.matches) return;
    const box = el.getBoundingClientRect();
    const a = (e.clientX - box.left) / box.width - 0.5;
    const b = (e.clientY - box.top) / box.height - 0.5;
    el.style.transform = el.classList.contains("shot")
      ? "perspective(1200px) rotateX(" +
        -b * 9 +
        "deg) rotateY(" +
        a * 10 +
        "deg)"
      : "translate(" + a * 14 + "px," + b * 14 + "px)";
  };
  el.onpointerleave = () => {
    el.style.transform = "";
  };
});
function setPaused(stop: boolean) {
  // Changing motion mode changes sticky track heights. Preserve the reading position.
  const landmarks = [
    ...document.querySelectorAll<HTMLElement>(".scene,.chapter-anchor,footer"),
  ];
  const current = landmarks
    .filter((node) => node.getBoundingClientRect().top <= innerHeight * 0.35)
    .pop();
  const previousTop = current?.getBoundingClientRect().top ?? 0;
  paused = stop;
  root.classList.toggle("paused", paused);
  story.enable(!stop);
  if (stop) {
    smooth?.destroy();
    smooth = undefined;
  } else if (!smooth) {
    smooth = new Lenis({
      autoRaf: true,
      // Keep smooth scrolling in sync with the menu's motion control.
      respectReducedMotion: false,
      smoothWheel: mouse.matches,
      syncTouch: false,
      lerp: 0.12,
      stopInertiaOnNavigate: true,
    });
  }
  if (stop) {
    targets.forEach((el) => {
      el.style.transform = "";
    });
    cursor.style.opacity = "0";
    x = y = t = 0;
  }
  if (current) {
    const delta = current.getBoundingClientRect().top - previousTop;
    if (Math.abs(delta) > 1)
      window.scrollBy({ top: delta, behavior: "instant" });
  }
  motionLabel();
  paint();
  scrollScene();
  start();
}
motion.onclick = () => {
  setPaused(!paused);
  localStorage.setItem(motionKey, paused ? "pause" : "play");
  if (!nav.hidden) {
    toggleMenu(false);
    menu.focus({ preventScroll: true });
  }
};
setPaused(paused);
if (localStorage.getItem("portfolio-lang") === "ar") language(true);
