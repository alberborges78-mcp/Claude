(async () => {
  const region = document.querySelector("#portal-carousel");
  const media = region.querySelector("[data-media]");
  let slides;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch("/portal-carousel", { signal: controller.signal });
      if (!response.ok) return;
      ({ slides } = await response.json());
    } finally {
      clearTimeout(timeout);
    }
    if (!slides.length) return;
  } catch { return; }
  let index = 0;
  let timer;
  const paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let player;
  function schedule() {
    clearTimeout(timer);
    if (!paused && slides.length > 1) timer = setTimeout(() => step(1), slides[index].seconds * 1000);
  }
  function render() {
    player?.pause();
    player = undefined;
    const slide = slides[index];
    const url = "/portal-carousel/" + slide.id;
    const cover = document.createElement("img");
    cover.alt = slide.alt;
    cover.style.cssText = "width:100%;height:100%;object-fit:contain";
    cover.src = url + (slide.type === "video/mp4" ? "/cover" : "");
    cover.onload = () => { if (media.contains(cover)) region.hidden = false; };
    cover.onerror = () => { if (media.contains(cover)) region.hidden = true; };
    media.replaceChildren(cover);
    if (slide.type === "video/mp4" && !paused) {
      const video = document.createElement("video");
      video.muted = true;
      video.style.cssText = "width:100%;height:100%;object-fit:contain";
      video.playsInline = true;
      video.preload = "none";
      video.setAttribute("aria-label", slide.alt);
      video.src = url;
      player = video;
      video.addEventListener("playing", () => {
        if (player === video) { media.replaceChildren(video); region.hidden = false; }
      });
      video.addEventListener("error", () => {
        if (player === video) media.replaceChildren(cover);
      });
      video.play().catch(() => {});
    }
    schedule();
  }
  function step(delta) { index = (index + delta + slides.length) % slides.length; render(); }
  render();
})();