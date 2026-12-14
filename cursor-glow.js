(() => {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const glow = document.createElement("span");
  glow.className = "cursor-glow";
  glow.setAttribute("aria-hidden", "true");
  document.body.append(glow);

  let frame = 0;
  let pointer;

  function hide() {
    cancelAnimationFrame(frame);
    frame = 0;
    pointer = undefined;
    glow.classList.remove("is-visible");
  }

  window.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || motion.matches) {
      hide();
      return;
    }
    const dialog = event.target instanceof Element ? event.target.closest("dialog[open]") : null;
    pointer = { x: event.clientX, y: event.clientY, host: dialog || document.body };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (glow.parentNode !== pointer.host) pointer.host.append(glow);
      glow.style.setProperty("--glow-x", pointer.x + "px");
      glow.style.setProperty("--glow-y", pointer.y + "px");
      glow.classList.add("is-visible");
    });
  }, { passive: true });

  document.documentElement.addEventListener("pointerleave", hide);
  window.addEventListener("blur", hide);
  document.addEventListener("close", hide, true);
  motion.addEventListener("change", hide);
})();
