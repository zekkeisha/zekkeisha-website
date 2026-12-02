const root = document.documentElement;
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
if (root.classList.contains("intro-pending")) startIntro(introBootDeadline);

window.addEventListener("pageshow", (event) => {
  if (event.persisted) startIntro();
});

async function loadPhoto(src, index) {
  const photo = new Image();
  photo.className = "intro-photo";
  photo.alt = "";
  if (index === 0) photo.fetchPriority = "high";
  photo.src = src;
  await photo.decode();
  photo.style.setProperty("--intro-photo-ratio", photo.naturalWidth / photo.naturalHeight);
  photo.classList.toggle("portrait-photo", photo.naturalWidth < photo.naturalHeight);
  return photo;
}

async function startIntro(deadline = performance.now() + introPreparationTimeout) {
  if (motion.matches) {
    root.classList.remove("intro-pending");
    return;
  }

  const lifecycle = new AbortController();
  const options = { signal: lifecycle.signal };
  const preparationTimer = setTimeout(close, deadline - performance.now());
  clearTimeout(introBootTimer);
  let fadeTimer;
  let resizeObserver;

  root.classList.add("intro-pending");
  intro.inert = false;
  intro.hidden = false;
  site.inert = true;
  skip.addEventListener("click", dismiss, options);
  document.addEventListener("keydown", onKey, options);
  motion.addEventListener("change", onMotionChange, options);
  window.addEventListener("pagehide", close, options);

  const results = await Promise.allSettled(photos.map(loadPhoto));
  if (lifecycle.signal.aborted) return;
  clearTimeout(preparationTimer);

  const slides = results.filter((result) => result.status === "fulfilled").map((result) => result.value);
  if (!slides.length || motion.matches || performance.now() >= deadline) {
    close();
    return;
  }

  const interval = (openingDuration - transitionOverlap) / slides.length;
  frame.style.setProperty("--intro-duration", openingDuration + "ms");
  frame.style.setProperty("--intro-overlap", transitionOverlap + "ms");
  slides.forEach((photo, index) => {
    photo.style.setProperty("--intro-slide-duration", interval + transitionOverlap + "ms");
    photo.style.setProperty("--intro-slide-delay", interval * index + "ms");
  });
  frame.replaceChildren(...slides);
  frame.addEventListener("animationend", revealHome, options);
  root.classList.remove("intro-pending");

  updatePhotoScale();
  resizeObserver = new ResizeObserver(updatePhotoScale);
  resizeObserver.observe(frame);

  function updatePhotoScale() {
    const viewportRatio = frame.clientWidth / frame.clientHeight;
    for (const photo of slides) {
      const ratio = photo.naturalWidth / photo.naturalHeight;
      // Match the original cover-to-fit zoom without animating layout.
      const scale = 4 * Math.max(viewportRatio / ratio, ratio / viewportRatio);
      photo.style.setProperty("--intro-frame-scale", scale);
    }
  }

  function onKey(event) {
    if (event.key === "Escape") dismiss();
  }

  function onMotionChange(event) {
    if (event.matches) dismiss();
  }

  function revealHome(event) {
    if (event.target !== frame || event.animationName !== "intro-dissolve") return;
    const restoreFocus = document.activeElement === skip;
    site.inert = false;
    intro.inert = true;
    intro.classList.add("is-ending");
    if (restoreFocus) focusContent();
    fadeTimer = setTimeout(close, 900);
  }

  function dismiss() {
    const restoreFocus = site.inert
      && (document.activeElement === skip || document.activeElement === document.body);
    close();
    if (restoreFocus) focusContent();
  }

  function focusContent() {
    document.querySelector("#content").focus({ preventScroll: true });
  }

  function close() {
    lifecycle.abort();
    clearTimeout(preparationTimer);
    clearTimeout(fadeTimer);
    resizeObserver?.disconnect();
    intro.hidden = true;
    intro.classList.remove("is-ending");
    frame.replaceChildren();
    frame.style.removeProperty("--intro-duration");
    site.inert = false;
    root.classList.remove("intro-pending");
  }
}
