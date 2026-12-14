(() => {
  const sprite = document.querySelector(".gallery-squirrel");
  const images = [...sprite.querySelectorAll("img")];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const perchSelector = ".reel-camera-photo, .shuffle-print, .film-layer-plane, .location-card img";
  const nearby = new Set();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) nearby.add(target);
      else nearby.delete(target);
    });
    schedule();
  }, { rootMargin: "65px" });

  let request = 0;
  let lastScroll = window.scrollY;
  let scrollDistance = 0;
  let direction = 1;
  let engaged = false;
  let facing = 1;
  let target = null;
  let flight = null;
  let position = null;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function measure(element) {
    if (!element?.getClientRects().length) return null;
    const plane = element.closest(".film-layer-motion");
    if (plane && Number(getComputedStyle(plane).opacity) < .55) return null;
    const rect = element.getBoundingClientRect();
    const left = Math.max(0, rect.left);
    const right = Math.min(innerWidth, rect.right);
    const topLimit = Math.max(91, innerHeight * .13);
    if (rect.width < 35 || rect.height < 25 || right - left < 40 ||
        rect.top < topLimit || rect.top > innerHeight - 46) return null;
    return { x: clamp((left + right) / 2, 48, innerWidth - 48), y: rect.top + 4 };
  }

  function selectPerch(current) {
    const options = [];
    for (const element of nearby) {
      const point = measure(element);
      if (point && element !== target) options.push({ element, point });
    }
    if (!options.length) return null;
    const guide = innerHeight * (direction > 0 ? .53 : .32);
    const score = ({ point }) => {
      const distance = current ? Math.hypot(point.x - current.x, point.y - current.y) : 0;
      const wrongWay = current && (point.y - current.y) * direction < -70 ? 115 : 0;
      return Math.abs(point.y - guide) + distance * .21 + wrongWay;
    };
    return options.reduce((best, option) => score(option) < score(best) ? option : best);
  }

  function landAt(point, airborne, tilt = 0, stretch = 1) {
    position = point;
    sprite.style.transform = `translate3d(${point.x}px,${point.y}px,0) translate(-50%,-100%)`;
    sprite.style.setProperty("--squirrel-facing", facing);
    sprite.style.setProperty("--squirrel-tilt", `${tilt}deg`);
    sprite.style.setProperty("--squirrel-stretch", stretch);
    sprite.classList.toggle("is-hopping", airborne);
    sprite.classList.toggle("is-resting", !flight);
    sprite.classList.add("is-visible");
  }

  function beginHop(next, current, now) {
    const start = current || { x: next.point.x - 68, y: next.point.y + 16 };
    const dx = next.point.x - start.x;
    if (Math.abs(dx) > 10) facing = Math.sign(dx);
    const distance = Math.hypot(dx, next.point.y - start.y);
    flight = {
      start, time: now, scroll: window.scrollY, previous: target,
      duration: clamp(365 + distance * .36, 420, 720),
      lift: clamp(36 + distance * .15, 50, 135),
    };
    target = next.element;
    scrollDistance = 0;
  }

  function paint(now) {
    request = 0;
    if (motion.matches || !engaged) return;
    const perch = measure(target);
    if (flight && !perch) flight = null;

    if (!flight && (!perch || scrollDistance > Math.max(95, innerHeight * .2))) {
      const next = selectPerch(perch || position);
      if (next) beginHop(next, perch || position, now);
    }

    if (flight) {
      const end = measure(target);
      if (!end) return;
      const start = measure(flight.previous) || {
        x: flight.start.x,
        y: clamp(flight.start.y - (window.scrollY - flight.scroll), 92, innerHeight - 45),
      };
      const progress = Math.min(1, (now - flight.time) / flight.duration);
      const arc = 4 * progress * (1 - progress);
      const x = start.x + (end.x - start.x) * progress;
      const y = Math.max(72, start.y + (end.y - start.y) * progress - flight.lift * arc);
      landAt({ x, y }, progress > .06 && progress < .95,
        (progress - .5) * 31 * facing, 1 + arc * .09);
      if (progress < 1) schedule();
      else {
        flight = null;
        landAt(end, false);
      }
    } else if (perch) {
      landAt(perch, false);
    } else {
      sprite.classList.remove("is-visible", "is-resting");
      position = null;
      target = null;
    }
  }

  function schedule() {
    if (!request && engaged && !motion.matches) request = requestAnimationFrame(paint);
  }

  function onScroll() {
    const next = window.scrollY;
    const delta = next - lastScroll;
    lastScroll = next;
    if (!delta || motion.matches) return;
    direction = Math.sign(delta);
    scrollDistance += Math.abs(delta);
    engaged ||= scrollDistance > 24;
    schedule();
  }

  function configure() {
    observer.disconnect();
    nearby.clear();
    target = flight = position = null;
    scrollDistance = 0;
    lastScroll = window.scrollY;
    sprite.classList.remove("is-visible", "is-hopping", "is-resting");
    if (motion.matches) return;
    images.forEach((image) => { if (!image.hasAttribute("src")) image.src = image.dataset.src; });
    document.querySelectorAll(perchSelector).forEach((element) => observer.observe(element));
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  motion.addEventListener("change", configure);
  configure();
})();
