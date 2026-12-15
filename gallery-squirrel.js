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
  let escape = null;
  let dismissed = false;
  let hoverTimer = 0;
  let heldInsteadOfClicked = false;
  let hoverRest = false;
  let perchSide = 1;
  let audio = null;
  let hold = null;
  let pendingChirp = false;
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

  function measure(element, side = element === target ? perchSide : direction) {
    if (!element?.getClientRects().length) return null;
    const plane = element.closest(".film-layer-motion");
    if (plane && Number(getComputedStyle(plane).opacity) < .55) return null;
    const rect = element.getBoundingClientRect();
    const left = Math.max(0, rect.left);
    const right = Math.min(innerWidth, rect.right);
    const topLimit = Math.max(91, innerHeight * .13, phoneFootClearance);
    if (rect.width < 35 || rect.height < 25 || right - left < 40 ||
        rect.top < topLimit || rect.top > innerHeight - 46) return null;
    const camera = element.matches(".reel-camera-photo");
    const inset = camera ? rect.width * .30 : Math.min(34, rect.width * .25);
    const edge = side > 0 ? rect.right - inset : rect.left + inset;
    const oppositeEdge = side > 0 ? rect.left + inset : rect.right - inset;
    const margin = sprite.offsetWidth * .57;
    const fits = (x) => x >= margin && x <= innerWidth - margin;
    const x = fits(edge) ? edge : oppositeEdge;
    if (!fits(x)) return null;
    return { x, y: rect.top + (camera ? rect.height * .04 : 4) };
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
    sprite.classList.remove("is-resting", "is-perched-idle");
    const start = current || { x: next.point.x - 68, y: next.point.y + 16 };
    const dx = next.point.x - start.x;
    if (Math.abs(dx) > 10) facing = Math.sign(dx);
    const distance = Math.hypot(dx, next.point.y - start.y);
    flight = {
      start, time: now, scroll: window.scrollY, previous: target, previousSide: perchSide,
      duration: clamp(500 + distance * .26, 550, 790),
      lift: clamp(40 + distance * .085, 42, 106),
    };
    target = next.element;
    perchSide = direction;
    scrollDistance = 0;
  }

  function unlockChirp() {
    if (motion.matches) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      audio ||= new Context();
      if (audio.state !== "running") {
        // Start a silent buffer inside the gesture for browsers that defer audio.
        const prime = audio.createBufferSource();
        prime.buffer = audio.createBuffer(1, 1, audio.sampleRate);
        prime.connect(audio.destination);
        prime.start();
      }
      audio.resume().then(() => {
        if (!pendingChirp) return;
        pendingChirp = false;
        chirp(true);
      }).catch(() => {});
    } catch {
      // Visual interactions still work when audio output is unavailable.
    }
  }

  function sayCatchMe(attempt, retry = false) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance ||
        motion.matches || document.hidden) return;
    const line = new SpeechSynthesisUtterance("Catch me!");
    line.lang = "en-US";
    line.rate = 1.13;
    line.pitch = 1.65;
    line.volume = .85;
    line.onerror = () => {
      if (retry) return;
      if (hold === attempt) attempt.retryVoice = true;
      else if (attempt.released && !attempt.retried) {
        attempt.retried = true;
        sayCatchMe(attempt, true);
      }
    };
    speechSynthesis.speak(line);
  }

  function startHold(event) {
    unlockChirp();
    heldInsteadOfClicked = false;
    if (!event.isPrimary || event.button !== 0 || motion.matches ||
        !sprite.classList.contains("is-visible") ||
        event.target.closest("input, textarea, select, [contenteditable]")) return;
    clearTimeout(hold?.timer);
    const attempt = { id: event.pointerId, x: event.clientX, y: event.clientY, fired: false };
    hold = attempt;
    attempt.timer = setTimeout(() => {
      if (hold !== attempt || !sprite.classList.contains("is-visible")) return;
      attempt.fired = true;
      sayCatchMe(attempt);
    }, 460);
  }

  function trackHold(event) {
    if (hold?.id === event.pointerId && !hold.fired &&
        Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 13) cancelHold();
  }

  function cancelHold() {
    clearTimeout(hold?.timer);
    hold = null;
  }

  function releaseHold(event) {
    unlockChirp();
    if (hold?.id !== event.pointerId) return;
    const attempt = hold;
    attempt.released = true;
    heldInsteadOfClicked = attempt.fired;
    cancelHold();
    if (attempt.fired && attempt.retryVoice && !attempt.retried) {
      attempt.retried = true;
      sayCatchMe(attempt, true);
    }
  }

  function chirp(startled = false) {
    if (audio?.state !== "running" || document.hidden || motion.matches) return;
    const start = audio.currentTime;
    (startled ? [0, .085, .17] : [0, .11]).forEach((delay, index) => {
      const tone = audio.createOscillator();
      const level = audio.createGain();
      const time = start + delay;
      tone.type = startled ? "triangle" : "sine";
      tone.frequency.setValueAtTime(710 + index * 130, time);
      tone.frequency.linearRampToValueAtTime(1180 + index * 92, time + .028);
      tone.frequency.exponentialRampToValueAtTime(490, time + .095);
      level.gain.setValueAtTime(.001, time);
      level.gain.linearRampToValueAtTime(startled ? .15 : .037, time + .017);
      level.gain.exponentialRampToValueAtTime(.001, time + .11);
      tone.connect(level).connect(audio.destination);
      tone.start(time);
      tone.stop(time + .115);
    });
  }

  function settleOnPause() {
    idleTimer = 0;
    if (motion.matches || escape || !measure(target)) return;
    if (flight) {
      idleTimer = setTimeout(settleOnPause, 100);
      return;
    }
    idleDistance = 0;
    const perch = measure(target);
    // Leave room for the somersault to travel along the frame's top edge.
    facing = perch.x > target.getBoundingClientRect().left + target.offsetWidth / 2 ? -1 : 1;
    landAt(perch);
    sprite.classList.add("is-resting", "is-perched-idle");
    chirpTimer = setTimeout(chirp, 820);
  }

  function dodgePath(cursor) {
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const perches = [];
    for (const element of nearby) {
      for (const side of [-1, 1]) {
        const point = measure(element, side);
        if (point && distance(point, cursor) > 100) perches.push({ point, element, side });
      }
    }
    const margin = sprite.offsetWidth * .62;
    const away = cursor.x < innerWidth / 2 ? innerWidth - margin : margin;
    const path = [];
    let from = position;
    for (let hop = 0; hop < 2; hop++) {
      const ideal = Math.min(innerWidth * .28, 370);
      const choices = perches.filter(({ point }) => distance(point, from) > 68);
      const score = ({ point }) => Math.abs(distance(point, from) - ideal)
        + Math.max(0, distance(from, cursor) - distance(point, cursor)) * .8;
      const next = choices.reduce((best, candidate) => !best || score(candidate) < score(best) ? candidate : best, null)
        || { point: { x: hop ? away * .72 + innerWidth * .14 : away, y: from.y } };
      path.push(next);
      from = next.point;
    }
    return path;
  }

  function startle(event) {
    if (event.pointerType === "touch") return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      if (!hold) beginEscape(event);
    }, 400);
  }

  function dismissSquirrel(event) {
    clearTimeout(hoverTimer);
    if (!heldInsteadOfClicked) beginEscape(event, true);
  }

  function beginEscape(event, leaveScreen = false) {
    if (!position || escape || dismissed ||
        motion.matches || !sprite.classList.contains("is-visible")) return;
    clearTimeout(idleTimer);
    clearTimeout(lookTimer);
    clearTimeout(chirpTimer);
    const edge = position.x < innerWidth / 2 ? 0 : innerWidth;
    const margin = sprite.offsetWidth + 16;
    const end = { x: edge === 0 ? -margin : innerWidth + margin, y: position.y };
    const path = leaveScreen
      ? [{ point: { x: (position.x + end.x) / 2, y: position.y } }, { point: end }]
      : dodgePath({ x: event.clientX, y: event.clientY });
    escape = { path, leaveScreen, index: 0, from: position, time: performance.now() };
    if (audio?.state === "running") chirp(true);
    else {
      pendingChirp = true;
      if (navigator.userActivation?.hasBeenActive) unlockChirp();
    }
    target = flight = null;
    hoverRest = false;
    idleDistance = 0;
    sprite.classList.remove("is-perched-idle", "is-resting");
    sprite.classList.add("is-fleeing");
    schedule();
  }

  function paintEscape(now) {
    const destination = escape.path[escape.index];
    const end = measure(destination.element, destination.side) || destination.point;
    const t = clamp((now - escape.time) / 330, 0, 1);
    if (Math.abs(end.x - escape.from.x) > 8) facing = Math.sign(end.x - escape.from.x);
    landAt({
      x: escape.from.x + (end.x - escape.from.x) * t,
      y: Math.max(phoneFootClearance, escape.from.y + (end.y - escape.from.y) * t - 144 * t * (1 - t)),
    }, t < .21 ? "push" : t < .59 ? "leap" : t < .91 ? "tuck" : "perch");
    if (t < 1) {
      schedule();
    } else if (escape.index + 1 < escape.path.length) {
      escape.index++;
      escape.from = end;
      escape.time = now;
      schedule();
    } else if (escape.leaveScreen) {
      escape = position = null;
      dismissed = true;
      sprite.classList.remove("is-visible", "is-fleeing");
    } else {
      escape = null;
      hoverRest = true;
      target = destination.element || null;
      perchSide = destination.side || direction;
      sprite.classList.remove("is-fleeing");
      sprite.classList.add("is-resting");
    }
  }

  function paint(now) {
    request = 0;
    if (motion.matches || !engaged) return;
    if (escape) {
      paintEscape(now);
      return;
    }
    if (hoverRest) return;
    const perch = measure(target);
    if (flight && !perch) flight = null;

    if (!flight && (!perch || scrollDistance > Math.max(95, innerHeight * .2))) {
      const next = selectPerch(perch || position);
      if (next) beginHop(next, perch || position, now);
    }

    if (flight) {
      const end = measure(target);
      if (!end) return;
      const start = measure(flight.previous, flight.previousSide) || {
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
    if (!request && engaged && !dismissed && !motion.matches) request = requestAnimationFrame(paint);
  }

  function onScroll() {
    const next = window.scrollY;
    const delta = next - lastScroll;
    lastScroll = next;
    if (!delta || dismissed || motion.matches) return;
    if (escape) return;
    hoverRest = false;
    sprite.classList.remove("is-perched-idle");
    clearTimeout(chirpTimer);
    idleDistance += Math.abs(delta);
    clearTimeout(idleTimer);
    if (idleDistance > 45) idleTimer = setTimeout(settleOnPause, 650);
    direction = Math.sign(delta);
    scrollDistance += Math.abs(delta);
    engaged ||= scrollDistance > 24;
    schedule();
  }

  function configure() {
    clearTimeout(hoverTimer);
    clearTimeout(lookTimer);
    clearTimeout(idleTimer);
    clearTimeout(chirpTimer);
    cancelHold();
    pendingChirp = false;
    escape = null;
    hoverRest = false;
    idleDistance = 0;
    sprite.classList.remove("is-perched-idle", "is-fleeing");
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

  sprite.addEventListener("pointerenter", startle);
  sprite.addEventListener("pointerleave", () => clearTimeout(hoverTimer));
  sprite.addEventListener("click", dismissSquirrel);
  window.addEventListener("pointerdown", startHold, { passive: true });
  window.addEventListener("pointermove", trackHold, { passive: true });
  window.addEventListener("pointerup", releaseHold, { passive: true });
  window.addEventListener("pointercancel", cancelHold, { passive: true });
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
