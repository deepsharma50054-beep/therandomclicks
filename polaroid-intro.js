(() => {
  const key = "polaroid-entrance-seen";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  try {
    if (location.hash || motion.matches || sessionStorage.getItem(key)) return;
  } catch {
    return;
  }

  const intro = document.getElementById("polaroidIntro");
  const site = document.querySelector(".polaroid-site");
  if (!intro || !site || typeof intro.animate !== "function") return;

  const root = document.documentElement;
  const camera = intro.querySelector(".polaroid-camera");
  const lamp = intro.querySelector(".polaroid-camera-flare");
  const slot = intro.querySelector(".polaroid-slot");
  const skip = intro.querySelector(".polaroid-skip");
  const shutter = intro.querySelector(".polaroid-shutter");
  const print = intro.querySelector(".polaroid-print");
  const preview = intro.querySelector(".polaroid-preview");
  const flash = intro.querySelector(".polaroid-flash");
  const listeners = new AbortController();
  const animations = [];
  let audio;
  let audioDeadline;
  let zoom;
  let touchStart;
  let shooting = false;
  let closed = false;

  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, { ...options, signal: listeners.signal });
  }

  function finish() {
    if (closed) return;
    closed = true;
    const restoreFocus = intro.contains(document.activeElement);
    intro.after(site);
    site.inert = false;
    intro.hidden = true;
    root.classList.remove("polaroid-locked");
    listeners.abort();
    zoom?.kill();
    animations.forEach((animation) => animation.cancel());
    clearTimeout(audioDeadline);
    audio?.close().catch(() => {});
    if (restoreFocus) site.querySelector(".brand")?.focus({ preventScroll: true });
  }

  function animate(target, keyframes, options) {
    const animation = target.animate(keyframes, { fill: "forwards", ...options });
    animation.finished.catch(() => {});
    animations.push(animation);
    return animation;
  }

  function shutterSound() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      audio = new Audio();
      audioDeadline = setTimeout(() => audio.close().catch(() => {}), 1450);
      audio.resume().then(() => {
        if (closed || audio.state !== "running") return;
        const time = audio.currentTime;
        const noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * .84), audio.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

        function burst(offset, duration, frequency, peak, motor = false) {
          const start = time + offset;
          const source = audio.createBufferSource();
          source.buffer = noise;
          const filter = audio.createBiquadFilter();
          filter.type = "bandpass";
          filter.frequency.value = frequency;
          filter.Q.value = motor ? 4 : .8;
          const volume = audio.createGain();
          volume.gain.setValueAtTime(.0001, start);
          volume.gain.linearRampToValueAtTime(peak, start + .008);
          if (motor) {
            for (let step = 1; step <= 12; step++) {
              volume.gain.linearRampToValueAtTime(peak * (step % 2 ? .40 : .87), start + step * .042);
            }
          }
          volume.gain.exponentialRampToValueAtTime(.0001, start + duration);
          source.connect(filter).connect(volume).connect(audio.destination);
          source.start(start);
          source.stop(start + duration);
        }

        burst(0, .055, 2350, .68);
        burst(.024, .082, 560, .62);
        burst(.126, .57, 730, .36, true);
        burst(.72, .070, 1460, .33);
      }).catch(() => {});
    } catch {
      // Some browsers require a click or tap before granting audio output.
    }
  }

  async function shoot() {
    if (closed || shooting) return;
    shooting = true;
    shutterSound();
    shutter.disabled = true;
    skip.focus({ preventScroll: true });

    const width = root.clientWidth;
    const height = root.clientHeight;
    const opening = slot.getBoundingClientRect();
    const border = Math.ceil(Math.min(width, height) * .025);
    const bottom = border * 3;
    const paperWidth = width + border * 2;
    const paperHeight = height + border + bottom;
    const scale = Math.min(opening.width / paperWidth * .92, (height - opening.top - 24) / paperHeight);
    const left = opening.left + (opening.width - paperWidth * scale) / 2;
    const start = opening.top - paperHeight * scale + 1;
    const end = opening.top + 4;
    const position = (x, y, amount) => `translate3d(${x}px, ${y}px, 0) scale(${amount})`;
    const trim = `inset(${border}px ${border}px ${bottom}px ${border}px)`;

    Object.assign(print.style, { width: `${paperWidth}px`, height: `${paperHeight}px` });
    Object.assign(preview.style, { left: `${border}px`, top: `${border}px`, width: `${width}px`, height: `${height}px` });
    preview.append(site);
    intro.classList.add("is-shooting");

    try {
      animate(lamp, [{ opacity: 0 }, { opacity: 1, offset: .035 }, { opacity: 0 }], { duration: 265 });
      animate(flash, [
        { opacity: 0 },
        { opacity: .96, offset: .08 },
        { opacity: .30, offset: .36 },
        { opacity: 0 }
      ], { duration: 255, easing: "ease-out" });
      animate(preview, [
        { filter: "brightness(.16) contrast(.6) saturate(0)" },
        { filter: "brightness(1.25) contrast(.72) saturate(.35)", offset: .56 },
        { filter: "none" }
      ], { delay: 120, duration: 930, easing: "ease-out" });
      const movement = [
        { amount: 0, offset: 0 },
        { amount: .36, offset: .32 },
        { amount: .35, offset: .37 },
        { amount: .72, offset: .64 },
        { amount: .71, offset: .69 },
        { amount: 1, offset: 1 }
      ];
      const feed = animate(print, movement.map(({ amount, offset }) => {
        const y = start + (end - start) * amount;
        return { offset, transform: position(left, y, scale),
          clipPath: `inset(${Math.max(0, (opening.top - y) / scale)}px 0 0 0)` };
      }), { delay: 110, fill: "both", duration: 790, easing: "ease-out" });

      await feed.finished;
      if (closed) return;
      const from = position(left, end, scale);
      const to = position(-border, -border, 1);
      animate(camera, [{ opacity: 1 }, { opacity: 0 }], { duration: 540 });
      if (window.gsap) {
        print.style.transform = from;
        print.style.clipPath = "inset(0px 0px 0px 0px)";
        // End the film-feed animation before GSAP takes over the same properties.
        feed.cancel();
        zoom = window.gsap.to(print, {
          transform: to, clipPath: trim, duration: .91, ease: "power3.inOut", onComplete: finish
        });
      } else {
        await animate(print, [
          { transform: from, clipPath: "inset(0px 0px 0px 0px)" },
          { transform: to, clipPath: trim }
        ], { duration: 910, easing: "cubic-bezier(.65,0,.22,1)" }).finished;
        finish();
      }
    } catch {
      finish();
    }
  }

  try {
    sessionStorage.setItem(key, "1");
  } catch {
    return;
  }
  const gsap = document.createElement("script");
  gsap.src = "https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js";
  gsap.async = true;
  document.head.append(gsap);

  site.inert = true;
  root.classList.add("polaroid-locked");
  intro.hidden = false;
  intro.tabIndex = -1;
  intro.focus({ preventScroll: true });

  listen(skip, "click", (event) => { event.stopPropagation(); finish(); });
  listen(shutter, "click", (event) => { event.stopPropagation(); shoot(); });
  listen(intro, "wheel", (event) => {
    event.preventDefault();
    if (event.deltaY && !event.ctrlKey) shoot();
  }, { passive: false });
  listen(intro, "touchstart", (event) => {
    touchStart = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  listen(intro, "touchend", (event) => {
    if (!touchStart || event.touches.length || !event.changedTouches.length) return;
    const touch = event.changedTouches[0];
    const dy = Math.abs(touch.clientY - touchStart.clientY);
    const dx = Math.abs(touch.clientX - touchStart.clientX);
    touchStart = null;
    if (dy > 24 && dy > dx) {
      event.preventDefault();
      shoot();
    }
  }, { passive: false });
  listen(intro, "keydown", (event) => {
    if (event.key === "Escape") finish();
    if (event.key === "Tab") {
      event.preventDefault();
      (shooting || document.activeElement === shutter || (document.activeElement === intro && event.shiftKey)
        ? skip : shutter).focus();
    }
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown"].includes(event.key) ||
        (event.key === " " && event.target === intro)) {
      event.preventDefault();
      shoot();
    }
  });
  listen(motion, "change", () => { if (motion.matches) finish(); });
  listen(window, "resize", () => { if (shooting) finish(); });
})();
