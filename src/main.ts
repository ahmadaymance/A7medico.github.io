import { topology } from "./network";

const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const progressBar = get("#progress");
let ready = 1;
const advance = () => {
  progressBar.style.transform = "scaleX(" + ++ready / 4 + ")";
  if (ready === 4) progressBar.classList.add("complete");
};
document.fonts.ready.then(advance);
get<HTMLImageElement>(".object img").decode().then(advance, advance);
if (document.readyState === "complete") advance();
else addEventListener("load", advance, { once: true });

const root = document.documentElement;
const hero = get("#home");
const object = get(".object");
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

const nav = get("#nav");
const menu = get("#menu");
function toggleMenu(open: boolean) {
  nav.hidden = !open;
  get("main").inert = open;
  menu.setAttribute("aria-expanded", String(open));
  root.classList.toggle("menu-open", open);
  if (open) get("#nav a").focus({ preventScroll: true });
}
menu.onclick = () => toggleMenu(nav.hidden);
document.addEventListener("click", (event) => {
  if (!nav.hidden && (event.target as Element).closest("a")) toggleMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !nav.hidden) {
    toggleMenu(false);
    menu.focus();
  }
});

// Keep the language and motion settings independent.
const motion = get("#motion");
const preference = matchMedia("(prefers-reduced-motion:reduce)");
const mouse = matchMedia("(hover:hover) and (pointer:fine)");
const cursor = get("#cursor");
const lang = get("#lang");
let arabic = false,
  paused = preference.matches;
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
const animations = new Set<Animation>();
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
const reveal = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      reveal.unobserve(entry.target);
      if (paused) continue;
      const el = entry.target;
      const title = el.classList.contains("display");
      const anim = el.animate(
        [
          {
            opacity: 0.1,
            transform: "translateY(55px)",
            clipPath: title ? "inset(0 0 90%)" : "inset(-25%)",
          },
          { opacity: 1, transform: "none", clipPath: "inset(-25%)" },
        ],
        { duration: 850, easing: "cubic-bezier(.16,.8,.26,1)" },
      );
      animations.add(anim);
      anim.onfinish = () => animations.delete(anim);
      if (el.contains(terminal)) {
        counterStart = performance.now();
        requestAnimationFrame(count);
      }
    }
  },
  { threshold: 0.08 },
);
document.querySelectorAll(".reveal").forEach((el) => reveal.observe(el));

let x = 0,
  y = 0,
  targetX = 0,
  targetY = 0,
  t = 0,
  last = 0,
  frame = 0;
let heroVisible = true;
const narrow = matchMedia("(max-width: 740px)");
const title = get("h1");
const pitch = get(".pitch");
const shots = [...document.querySelectorAll<HTMLElement>(".shot img")];
const clamp = (n: number) => Math.max(0, Math.min(1, n));
function paint() {
  const progress = paused ? 0 : clamp(scrollY / hero.offsetHeight);
  const direction = arabic ? -1 : 1;
  const shift = progress * 100;
  object.style.transform =
    "translate3d(" +
    (x * 13 + shift * 0.08 * direction) +
    "px," +
    (Math.sin(t * 1.25) * 7 + y * 10 + shift * (narrow.matches ? -0.6 : 1.65)) +
    "px,0) rotate(" +
    (x * 1.25 + Math.sin(t * 0.73) * 1.35 + progress * 26) * direction +
    "deg) scale(" +
    (1 - progress * 0.46) +
    ")";
  title.style.transform =
    "translate3d(" + -progress * 13 + "vw," + -shift * 0.3 + "px,0)";
  pitch.style.transform = "translateY(" + -shift * 0.55 + "px)";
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
// The interlude is pinned for one viewport. The three previews land in project order.
const sequence = get(".sequence");
const words = sequence.querySelectorAll<HTMLElement>(".display");
const frames = [...sequence.querySelectorAll("img")];
function transitionScene() {
  if (paused) return;
  const rect = sequence.getBoundingClientRect();
  if (rect.top > innerHeight || rect.bottom < 0) return;
  const distance = Math.max(1, rect.height - get(".pin").offsetHeight);
  const p = clamp(-rect.top / distance);
  const shift = clamp(1 - rect.top / innerHeight);
  const spread = (1 - shift) * 55 + p * 34;
  words[0]!.style.transform = "translateX(" + -spread + "vw)";
  words[1]!.style.transform = "translateX(" + spread + "vw)";
  frames.forEach((frame, i) => {
    const v = clamp((p - i * 0.19) / 0.6);
    const eased = 1 - (1 - v) ** 3;
    const sign = i === 1 ? -1 : 1;
    frame.style.transform =
      "translate3d(" +
      ((1 - eased) * sign * 85 + (2 - i) * sign * 7) +
      "vw," +
      (1 - eased) * 75 +
      "vh,0) rotate(" +
      ((1 - eased) * sign * 35 + (2 - i) * sign * 7) +
      "deg) scale(" +
      (eased * 0.7 + 0.3) +
      ")";
  });
}
let scrolling = false;
function scrollScene() {
  scrolling = false;
  transitionScene();
  root.classList.toggle("past", scrollY > 36);
  for (const shot of shots) {
    const rect = shot.parentElement!.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > innerHeight) continue;
    const ratio = clamp((innerHeight - rect.top) / (innerHeight + rect.height));
    shot.style.transform = paused
      ? "none"
      : "translateY(" + (ratio - 0.5) * 9 + "%) scale(1.1)";
  }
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
  paused = stop;
  root.classList.toggle("paused", paused);
  if (stop) {
    animations.forEach((a) => a.finish());
    targets.forEach((el) => {
      el.style.transform = "";
    });
    cursor.style.opacity = "0";
    x = y = t = 0;
  }
  motionLabel();
  paint();
  scrollScene();
  start();
}
motion.onclick = () => setPaused(!paused);
preference.onchange = (e) => setPaused(e.matches);
setPaused(paused);
if (localStorage.getItem("portfolio-lang") === "ar") language(true);
