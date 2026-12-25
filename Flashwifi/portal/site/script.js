(() => {
  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) return;

  const revealTargets = [
    ".trust-item",
    ".section-heading",
    ".audience-card",
    ".equipment-heading",
    ".equipment-card",
    ".equipment-disclaimer",
    ".step",
    ".contact-copy",
    ".contact-panel"
  ];

  const elements = document.querySelectorAll(revealTargets.join(","));
  if (!elements.length) return;

  document.documentElement.classList.add("motion-ready");

  elements.forEach((element, index) => {
    element.setAttribute("data-reveal", "");
    if (element.matches(".trust-item, .audience-card, .equipment-card, .step")) {
      element.style.setProperty("--reveal-delay", `${(index % 4) * 85}ms`);
    }
  });

  if (!("IntersectionObserver" in window)) {
    elements.forEach(element => element.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      currentObserver.unobserve(entry.target);
    });
  }, {
    threshold: 0.12,
    rootMargin: "0px 0px -45px 0px"
  });

  elements.forEach(element => observer.observe(element));
})();
