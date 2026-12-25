import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { createStory } from "./story";
import { createReveal } from "./reveal";
import { createGround } from "./ground";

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
  story.dropCable(duration * .32);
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

const reveal = createReveal(hero);
const clock = get("time");
let arabic = false;
const updateClock = () => {
  clock.textContent = new Date().toLocaleTimeString(arabic ? "ar-SA-u-nu-latn" : "en-US", {
    timeZone: "Asia/Riyadh",
    hour: "numeric",
    minute: "2-digit",
  });
};
updateClock();
setInterval(updateClock, 15000);

const story = createStory();
const ground = createGround();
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
// Back to the top: the plug comes out, the page rides up, and the hero's cable drops in again.
const up = get<HTMLAnchorElement>(".up");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
up.onpointerenter = up.onfocus = () => story.surge();
let riding = false;
function ride(section: HTMLElement) {
  if (riding) return;
  const land = () => {
    section.tabIndex = -1;
    section.focus({ preventScroll: true });
  };
  if (calm.matches) {
    smooth!.scrollTo(0, { immediate: true });
    return land();
  }
  const inputs = ["wheel", "touchstart", "keydown"];
  const stop = () => {
    riding = false;
    clearTimeout(departure);
    inputs.forEach((name) => removeEventListener(name, interrupt, true));
    story.eject(false);
  };
  // Lenis would add the wheel to the ride's destination, so hold it where it is first.
  const interrupt = (event: Event) => {
    // The key that started the ride may still be down.
    if ((event as KeyboardEvent).repeat) return;
    stop();
    smooth?.scrollTo(scrollY, { immediate: true });
  };
  riding = true;
  inputs.forEach((name) => addEventListener(name, interrupt, { capture: true, passive: true }));
  story.eject(true);
  const departure = setTimeout(() => {
    story.dropCable(1400, true);
    smooth?.scrollTo(0, {
      duration: 1.6,
      easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2),
      onComplete: () => {
        stop();
        land();
      },
    });
  }, 300);
}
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
  if (link === up) return ride(section);
  // Pass focus to the destination without triggering a second native scroll.
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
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
const lang = get("#lang");
const motionKey = "portfolio-motion";
let paused = localStorage.getItem(motionKey) === "pause";
const copy = [...document.querySelectorAll<HTMLElement>("[data-ar]")].map(
  (el) => ({ el, english: el.innerHTML }),
);
// Names and image descriptions are read aloud, so they follow the language too.
const spokenCopy = (["aria-label", "alt"] as const).flatMap((name) => {
  const source = name === "alt" ? "data-ar-alt" : "data-ar-label";
  return [...document.querySelectorAll(`[${source}]`)].map((el) => ({
    el,
    name,
    english: el.getAttribute(name)!,
    arabic: el.getAttribute(source)!,
  }));
});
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
  lang.lang = ar ? "en" : "ar";
  lang.textContent = ar ? "English" : "العربية";
  for (const { el, english } of copy) {
    if (ar) el.textContent = el.dataset.ar!;
    else el.innerHTML = english;
  }
  for (const text of spokenCopy) text.el.setAttribute(text.name, ar ? text.arabic : text.english);
  updateClock();
  story.layout();
  reveal.resize();
  motionLabel();
  scrollScene();
}
lang.onclick = () => {
  language(!arabic);
  localStorage.setItem("portfolio-lang", root.lang);
};

let t = 0,
  last = 0,
  frame = 0;
let heroVisible = true;
const title = get("h1");
const nameParts = title.querySelectorAll<HTMLElement>("span,strong");
const clamp = (n: number) => Math.max(0, Math.min(1, n));
function paint() {
  const progress = paused ? 0 : clamp(scrollY / hero.offsetHeight);
  const shift = 1 - (1 - progress) ** 2;
  nameParts.forEach((part, i) => {
    // Away from the introduction, which sits on the other side in Arabic.
    part.style.translate = (i ? 1 : -1) * (arabic ? -1 : 1) * shift * 38 + "vw 0";
  });
}
function loop(now: number) {
  frame = 0;
  if (!heroVisible || paused || document.hidden) return;
  const step = Math.min((now - last) / 1000, 0.04);
  t += step;
  last = now;
  reveal.render(t, step);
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
  reveal.resize();
  scrollScene();
}).observe(hero);
// The header takes the ground of whichever section is passing beneath it.
const header = get("header");
const grounds = [...document.querySelectorAll<HTMLElement>("[data-ground]")];
let scrolling = false;
function scrollScene() {
  scrolling = false;
  const below = grounds.filter((node) => node.getBoundingClientRect().top <= 36).pop();
  root.classList.toggle("past", scrollY > 36);
  story.draw();
  // After draw, which decides the ground of the gallery at this position.
  header.dataset.on = below?.dataset.ground ?? "";
  paint();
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

function setPaused(stop: boolean) {
  // Changing motion mode changes sticky track heights. Preserve the reading position.
  const landmarks = [
    ...document.querySelectorAll<HTMLElement>(".scene,#packet,#projects,.chapter-anchor,footer"),
  ];
  const current = landmarks
    .filter((node) => node.getBoundingClientRect().top <= innerHeight * 0.35)
    .pop();
  // The same section can be five screens tall in one mode and one in the other, so
  // keep the share of it already read. A chapter's own anchor has no height.
  const size = () => {
    if (!current?.matches(".chapter-anchor")) return current?.offsetHeight ?? 0;
    const chapter = document.querySelectorAll<HTMLElement>(".project")[Number(current.id.slice(-1)) - 1]!;
    return get("#projects").classList.contains("across") ? chapter.offsetWidth : chapter.offsetHeight;
  };
  const previousTop = current?.getBoundingClientRect().top ?? 0;
  const previousSize = size();
  paused = stop;
  root.classList.toggle("paused", paused);
  story.enable(!stop);
  ground.still(stop);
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
    reveal.clear();
    t = 0;
  }
  if (current) {
    // A section taller than the window is read by the time its lower edge arrives.
    const travel = previousSize - innerHeight;
    let target = previousTop;
    if (previousTop < 0 && travel > 0)
      target =
        Math.max(-1, previousTop / travel) * Math.max(0, size() - innerHeight) +
        Math.min(0, previousTop + travel);
    else if (previousTop < 0 && previousSize) target = (previousTop / previousSize) * size();
    const delta = current.getBoundingClientRect().top - target;
    if (Math.abs(delta) > 1)
      window.scrollBy({ top: delta, behavior: "instant" });
  }
  motionLabel();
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
// The browser jumped to a linked project before the gallery had its real length.
const arrival = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
if (location.hash && arrival?.type === "navigate")
  document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
