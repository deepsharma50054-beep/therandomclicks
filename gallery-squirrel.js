(() => {
  const sprite = document.querySelector(".gallery-squirrel");
  const images = [...sprite.querySelectorAll("img")];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const phone = matchMedia("(max-width: 767px)");
  const header = document.querySelector(".navbar")?.closest("header");
  let phoneFootClearance = 0;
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
  let lookTimer = 0;
  let idleTimer = 0;
  let chirpTimer = 0;
  let center = null;
  let audio = null;
  let idleDistance = 0;
  let target = null;
  let flight = null;
  let position = null;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function measurePhoneClearance() {
    phoneFootClearance = phone.matches
      ? (header?.getBoundingClientRect().height || 0) + sprite.offsetHeight * 1.16 + 6
      : 0;
    schedule();
  }

  function measure(element) {
    if (!element?.getClientRects().length) return null;
    const plane = element.closest(".film-layer-motion");
    if (plane && Number(getComputedStyle(plane).opacity) < .55) return null;
    const rect = element.getBoundingClientRect();
    const left = Math.max(0, rect.left);
    const right = Math.min(innerWidth, rect.right);
    const topLimit = Math.max(91, innerHeight * .13, phoneFootClearance);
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

  function landAt(point, pose = "perch", tilt = 0, stretch = 1, compression = 1) {
    position = point;
    sprite.style.transform = `translate3d(${point.x}px,${point.y}px,0) translate(-50%,-100%)`;
    sprite.style.setProperty("--squirrel-facing", facing);
    sprite.style.setProperty("--squirrel-tilt", `${tilt}deg`);
    sprite.style.setProperty("--squirrel-stretch", stretch);
    sprite.style.setProperty("--squirrel-compression", compression);
    sprite.dataset.pose = pose;
    sprite.classList.add("is-visible");
  }

  function queueLook() {
    clearTimeout(lookTimer);
    lookTimer = setTimeout(() => {
      if (!flight && target && sprite.classList.contains("is-visible") && !motion.matches) {
        sprite.classList.add("is-resting");
      }
    }, 110);
  }

  function beginHop(next, current, now) {
    clearTimeout(lookTimer);
    sprite.classList.remove("is-resting");
    const start = current || { x: next.point.x - 68, y: next.point.y + 16 };
    const dx = next.point.x - start.x;
    if (Math.abs(dx) > 10) facing = Math.sign(dx);
    const distance = Math.hypot(dx, next.point.y - start.y);
    flight = {
      start, time: now, scroll: window.scrollY, previous: target,
      duration: clamp(500 + distance * .26, 550, 790),
      lift: clamp(40 + distance * .085, 42, 106),
    };
    target = next.element;
    scrollDistance = 0;
  }

  function unlockChirp() {
    if (motion.matches) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audio ||= new Context();
    if (audio.state === "suspended") audio.resume().catch(() => {});
  }

  function chirp() {
    if (!center || audio?.state !== "running" || document.hidden || motion.matches) return;
    const start = audio.currentTime;
    [0, .11].forEach((delay, index) => {
      const tone = audio.createOscillator();
      const level = audio.createGain();
      const time = start + delay;
      tone.type = "sine";
      tone.frequency.setValueAtTime(710 + index * 130, time);
      tone.frequency.linearRampToValueAtTime(1180 + index * 92, time + .028);
      tone.frequency.exponentialRampToValueAtTime(490, time + .095);
      level.gain.setValueAtTime(.001, time);
      level.gain.linearRampToValueAtTime(.037, time + .017);
      level.gain.exponentialRampToValueAtTime(.001, time + .11);
      tone.connect(level).connect(audio.destination);
      tone.start(time);
      tone.stop(time + .115);
    });
  }

  function centerOnPause() {
    idleTimer = 0;
    if (motion.matches || !position || !sprite.classList.contains("is-visible")) return;
    if (flight) {
      idleTimer = setTimeout(centerOnPause, 100);
      return;
    }
    idleDistance = 0;
    clearTimeout(lookTimer);
    sprite.classList.remove("is-resting");
    const x = innerWidth / 2;
    const y = Math.max(innerHeight * .57, phoneFootClearance + 16);
    if (Math.abs(x - position.x) > 10) facing = Math.sign(x - position.x);
    center = { start: position, end: { x, y }, time: performance.now() };
    schedule();
  }

  function paintCenter(now) {
    const t = clamp((now - center.time) / 490, 0, 1);
    const arc = 4 * t * (1 - t);
    landAt({
      x: center.start.x + (center.end.x - center.start.x) * t,
      y: Math.max(phoneFootClearance, center.start.y + (center.end.y - center.start.y) * t - 54 * arc),
    }, t < .12 || t > .94 ? "perch" : t < .32 ? "push" : t < .66 ? "leap" : "tuck");
    if (t < 1) schedule();
    else if (!sprite.classList.contains("is-center-idle")) {
      sprite.classList.add("is-resting", "is-center-idle");
      chirpTimer = setTimeout(chirp, 820);
    }
  }

  function paint(now) {
    request = 0;
    if (motion.matches || !engaged) return;
    if (center) {
      paintCenter(now);
      return;
    }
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
      const airborne = clamp((progress - .12) / .72, 0, 1);
      const arc = 4 * airborne * (1 - airborne);
      const lift = Math.min(flight.lift, Math.max(12, (start.y + end.y) / 2 - 70));
      const x = start.x + (end.x - start.x) * airborne;
      const y = Math.max(phoneFootClearance, start.y + (end.y - start.y) * airborne - lift * arc);
      const pose = progress < .12 || progress >= .84 ? "perch"
        : airborne < .30 ? "push" : airborne < .65 ? "leap" : "tuck";
      const impact = progress >= .84 ? Math.sin(Math.PI * (progress - .84) / .16) : 0;
      const coil = progress < .12 ? Math.sin(Math.PI * progress / .12) : 0;
      const compression = 1 - .1 * coil - .19 * impact;
      const stretch = 1 + .09 * impact + (pose === "leap" ? .05 : 0);
      landAt({ x, y }, pose, pose === "leap" ? (airborne - .5) * 20 * facing : 0,
        stretch, compression);
      if (progress < 1) schedule();
      else {
        flight = null;
        landAt(end);
        queueLook();
      }
    } else if (perch) {
      landAt(perch);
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
    if (center) {
      center = target = null;
      sprite.classList.remove("is-center-idle", "is-resting");
      clearTimeout(chirpTimer);
    }
    idleDistance += Math.abs(delta);
    clearTimeout(idleTimer);
    if (idleDistance > 45) idleTimer = setTimeout(centerOnPause, 650);
    direction = Math.sign(delta);
    scrollDistance += Math.abs(delta);
    engaged ||= scrollDistance > 24;
    schedule();
  }

  function configure() {
    clearTimeout(lookTimer);
    clearTimeout(idleTimer);
    clearTimeout(chirpTimer);
    center = null;
    idleDistance = 0;
    sprite.classList.remove("is-center-idle");
    observer.disconnect();
    nearby.clear();
    target = flight = position = null;
    scrollDistance = 0;
    lastScroll = window.scrollY;
    sprite.classList.remove("is-visible", "is-resting");
    if (motion.matches) return;
    images.forEach((image) => { if (!image.hasAttribute("src")) image.src = image.dataset.src; });
    document.querySelectorAll(perchSelector).forEach((element) => observer.observe(element));
  }

  window.addEventListener("pointerdown", unlockChirp, { passive: true });
  window.addEventListener("touchend", unlockChirp, { passive: true });
  window.addEventListener("keydown", unlockChirp);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", measurePhoneClearance, { passive: true });
  if (header) new ResizeObserver(measurePhoneClearance).observe(header);
  new ResizeObserver(measurePhoneClearance).observe(sprite);
  measurePhoneClearance();
  motion.addEventListener("change", configure);
  configure();
})();
