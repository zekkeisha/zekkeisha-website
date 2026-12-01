const intro = document.querySelector("#intro");
const site = document.querySelector("#site");
const skip = intro.querySelector(".intro-skip");
const frame = intro.querySelector(".intro-frame");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const photos = [
  "./assets/intro-photo.jpg",
  "./assets/intro-20a5288.jpg",
  "./assets/intro-bara-fukuraku.jpg",
  "./assets/intro-cf055891.jpg",
  "./assets/intro-46.jpg",
];
const openingDuration = 7000;
const transitionOverlap = 400;
let openingRequest = 0;
let fadeTimer;

startIntro();

window.addEventListener("pageshow", (event) => {
  if (event.persisted) startIntro();
});
window.addEventListener("pagehide", () => {
  openingRequest += 1;
  intro.hidden = true;
});

async function loadPhoto(src) {
  const photo = new Image();
  photo.className = "intro-photo";
  photo.alt = "";
  photo.src = src;
  await photo.decode();
  photo.style.setProperty("--intro-photo-ratio", photo.naturalWidth / photo.naturalHeight);
  photo.classList.toggle("portrait-photo", photo.naturalWidth < photo.naturalHeight);
  return photo;
}

async function startIntro() {
  if (motion.matches) return;
  const request = ++openingRequest;
  const results = await Promise.allSettled(photos.map(loadPhoto));
  if (request !== openingRequest || motion.matches) return;

  const slides = results.filter((result) => result.status === "fulfilled").map((result) => result.value);
  if (!slides.length) return;

  const interval = (openingDuration - transitionOverlap) / slides.length;
  slides.forEach((photo, index) => {
    photo.style.setProperty("--intro-slide-duration", interval + transitionOverlap + "ms");
    photo.style.setProperty("--intro-slide-delay", interval * index + "ms");
  });
  frame.replaceChildren(...slides);
  playIntro();
}

function playIntro() {
  clearTimeout(fadeTimer);
  intro.classList.remove("is-ending");
  intro.inert = false;
  let finished = false;
  const homeTimer = setTimeout(() => finish(false), openingDuration);

  intro.hidden = false;
  site.inert = true;

  skip.addEventListener("click", skipIntro);
  document.addEventListener("keydown", onKey);
  motion.addEventListener("change", onMotionChange);
  window.addEventListener("pagehide", skipIntro, { once: true });

  function skipIntro() {
    finish(true);
  }

  function onKey(event) {
    if (event.key === "Escape") skipIntro();
  }

  function onMotionChange(event) {
    if (event.matches) skipIntro();
  }

  function finish(immediately) {
    if (finished) return;
    finished = true;
    clearTimeout(homeTimer);
    skip.removeEventListener("click", skipIntro);
    document.removeEventListener("keydown", onKey);
    motion.removeEventListener("change", onMotionChange);
    window.removeEventListener("pagehide", skipIntro);
    site.inert = false;
    if (immediately) {
      intro.hidden = true;
      if (document.activeElement === skip || document.activeElement === document.body) {
        document.querySelector("#content").focus({ preventScroll: true });
      }
      return;
    }
    if (document.activeElement === skip) {
      document.querySelector("#content").focus({ preventScroll: true });
    }
    intro.inert = true;
    intro.classList.add("is-ending");
    fadeTimer = setTimeout(() => { intro.hidden = true; }, 900);
  }
}
