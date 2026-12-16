(() => {
  const navLinks = document.getElementById("navLinks");
  if (!navLinks) return;
  const links = [...navLinks.querySelectorAll("a")];
  const sections = links.filter(link => link.hash && link.pathname === location.pathname && !link.matches('[aria-current="page"]')).map(link => ({
    link, section: link.hash === "#home" ? document.querySelector(".hero") : document.getElementById(link.hash.slice(1))
  })).filter(item => item.section);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let gesture = null, pending = null, releaseTimer, suppressClick = false;
  let position = 0, target = 0, velocity = 0, animation = 0, lastTime = 0;

  function paint() {
    const stretch = Math.min(.24, Math.abs(velocity) * .012);
    navLinks.style.setProperty("--glide", (position * 100) + "%");
    navLinks.style.setProperty("--stretch", 1 + stretch);
  }
  function tick(now) {
    // Damped spring in tab units. Retain momentum when the finger changes direction.
    const dt = Math.min(.04, Math.max(0, now - lastTime) / 1000);
    lastTime = now;
    const steps = Math.ceil(dt * 240);
    for (let i = 0; i < steps; i++) {
      const frequency = gesture?.dragging ? 54 : 22;
      velocity += ((target - position) * frequency ** 2 - 1.68 * frequency * velocity) * dt / steps;
      position += velocity * dt / steps;
    }
    if (Math.abs(position - target) < .001 && Math.abs(velocity) < .02) {
      animation = velocity = 0;
      position = target;
    } else animation = requestAnimationFrame(tick);
    paint();
  }
  function glide(index, immediate = false) {
    target = index;
    if (immediate || reduced.matches) {
      cancelAnimationFrame(animation);
      animation = velocity = 0;
      position = index;
      paint();
    } else if (!animation && position !== target) {
      lastTime = performance.now();
      animation = requestAnimationFrame(tick);
    }
  }
  function selectedIndex() {
    return pending ?? Math.max(0, links.findIndex(link => link.classList.contains("active")));
  }
  function settle() {
    pending = null;
    clearTimeout(releaseTimer);
    updateCurrentSection();
  }
  function waitForScroll() {
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(settle, 180);
  }
  navLinks.addEventListener("click", e => {
    if (suppressClick && e.isTrusted && e.detail) {
      e.preventDefault();
      e.stopPropagation();
      suppressClick = false;
      return;
    }
    const index = links.indexOf(e.target.closest("a"));
    if (index < 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    pending = index;
    glide(index);
    waitForScroll();
  }, true);
  navLinks.addEventListener("dragstart", e => e.preventDefault());
  navLinks.addEventListener("pointerdown", e => {
    const link = e.target.closest("a");
    if (!link || !e.isPrimary || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    suppressClick = false;
    gesture = { id:e.pointerId, x:e.clientX, index:links.indexOf(link), bounds:navLinks.getBoundingClientRect() };
    link.setPointerCapture(e.pointerId);
    navLinks.classList.add("pressed");
    glide(gesture.index);
  });
  navLinks.addEventListener("pointermove", e => {
    if (gesture?.id !== e.pointerId) return;
    const { x, bounds, index } = gesture;
    if (!gesture.dragging && Math.abs(e.clientX - x) < 5) return;
    gesture.dragging = true;
    const offset = (e.clientX - x) * links.length / bounds.width;
    glide(Math.max(0, Math.min(links.length - 1, index + offset)));
  });
  function finish(e) {
    if (gesture?.id !== e.pointerId) return;
    const { dragging, bounds } = gesture;
    gesture = null;
    navLinks.classList.remove("pressed");
    const outside = e.clientY < bounds.top - 24 || e.clientY > bounds.bottom + 24 ||
      e.clientX < bounds.left - 24 || e.clientX > bounds.right + 24;
    if (e.type !== "pointerup" || outside) {
      suppressClick = true;
      glide(selectedIndex());
    } else if (dragging) {
      suppressClick = true;
      links[Math.round(target)].click();
    }
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    navLinks.addEventListener(event, finish);
  }
  function updateCurrentSection() {
    if (gesture || pending !== null) return;
    const current = sections.find(({ section }) => {
      const rect = section.getBoundingClientRect();
      return rect.top <= innerHeight * .35 && rect.bottom > innerHeight * .35;
    });
    for (const { link } of sections) {
      const selected = current ? current.link === link : link.hash === "#gallery";
      if (link.classList.contains("active") === selected && link.hasAttribute("aria-current") === selected) continue;
      link.classList.toggle("active", selected);
      if (selected) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
    glide(selectedIndex(), !navLinks.style.getPropertyValue("--glide"));
  }
  let menuFrame = 0;
  if (!sections.length) {
    glide(selectedIndex(), true);
    return;
  }
  window.addEventListener("scroll", () => {
    if (pending !== null) waitForScroll();
    if (menuFrame) return;
    menuFrame = requestAnimationFrame(() => {
      menuFrame = 0;
      updateCurrentSection();
    });
  }, { passive: true });
  window.addEventListener('resize', updateCurrentSection);
  updateCurrentSection();
})();
