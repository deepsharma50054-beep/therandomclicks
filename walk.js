(() => {
  const albums = window.cloudinaryAlbums || [];
  const photos = [...new Map(albums.flatMap((album) =>
    album.photos.map((photo) => [photo.id, photo])
  )).values()];
  const byId = (id) => document.getElementById(id);
  if (!photos.length) {
    byId("empty").hidden = false;
    return;
  }

  const room = byId("room");
  const walk = room.closest(".walk");
  const scene = byId("scene");
  const viewer = byId("viewer");
  const previous = byId("previous");
  const next = byId("next");
  const pause = byId("pause");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const spacing = 520;
  const viewingOffset = 76;
  const turn = 90;
  let focalLength = Number.parseFloat(getComputedStyle(room).perspective);
  const wallX = 360;
  const frames = new Map();
  const surfaces = new Map();
  let station = 0;
  let activeFrame;
  let walking = false;
  let paused = motion.matches;
  let timer;
  let swipe;
  let suppressClickUntil = 0;
  let wheelDelta = 0;
  let wheelTime = -Infinity;
  let wheelConsumed = false;
  let pendingDirection = 0;

  const photoIndex = (at) => ((at % photos.length) + photos.length) % photos.length;
  const wallSide = (at) => at % 2 === 0 ? 1 : -1;
  const frameDepth = (at) => -at * spacing;
  const clamp01 = (value) => Math.min(1, Math.max(0, value));
  const ease = (value) => value ** 3 * (10 + value * (-15 + 6 * value));

  function walkingDistance(progress) {
    const ramp = .20;
    const length = 1 - ramp;
    if (progress < ramp) {
      return (progress - ramp * Math.sin(Math.PI * progress / ramp) / Math.PI) / (2 * length);
    }
    if (progress > 1 - ramp) return 1 - walkingDistance(1 - progress);
    return (progress - ramp / 2) / length;
  }

  function positionPlane(element, x, y, z, rotation) {
    element.style.transform = `translate3d(${x}px, ${y}px, ${z}px) ${rotation} translate(-50%, -50%)`;
  }

  function prepareHall(at) {
    for (const [place, panels] of surfaces) {
      if (place < at - 3 || place > at + 10) {
        panels.forEach((panel) => panel.remove());
        surfaces.delete(place);
      }
    }
    for (let place = at - 3; place <= at + 10; place += 1) {
      if (surfaces.has(place)) continue;
      const depth = frameDepth(place);
      const panels = [
        ["wall", -wallX, -45, "rotateY(90deg)"],
        ["wall", wallX, -45, "rotateY(-90deg)"],
        ["floor", 0, 190, "rotateX(90deg)"],
        ["ceiling", 0, -280, "rotateX(-90deg)"],
      ].map(([name, x, y, rotation]) => {
        const panel = document.createElement("div");
        panel.className = `plane ${name}`;
        if (name !== "wall") panel.setAttribute("aria-hidden", "true");
        positionPlane(panel, x, y, depth, rotation);
        if (name === "floor" && place % 2) panel.classList.add("is-reversed");
        scene.append(panel);
        return panel;
      });
      surfaces.set(place, panels);
    }

    for (const [place, frame] of frames) {
      if (place < at - 2 || place > at + 7) {
        frame.remove();
        frames.delete(place);
      }
    }
    for (let place = at - 2; place <= at + 7; place += 1) {
      if (frames.has(place) || (photos.length === 1 && place !== 0)) continue;
      const side = wallSide(place);
      const photo = photos[photoIndex(place)];
      const frame = document.createElement("button");
      frame.type = "button";
      frame.className = "frame";
      frame.tabIndex = -1;
      frame.setAttribute("aria-hidden", "true");
      frame.setAttribute("aria-label", `View photo ${photoIndex(place) + 1} up close`);
      const image = document.createElement("img");
      image.alt = "";
      image.decoding = "async";
      image.addEventListener("load", () => {
        const scale = Math.min(412 / image.naturalWidth, 305 / image.naturalHeight);
        frame.style.width = `${image.naturalWidth * scale + 14}px`;
        frame.style.height = `${image.naturalHeight * scale + 14}px`;
        frame.classList.add("is-ready");
      }, { once: true });
      image.src = photo.thumbnail;
      frame.append(image);
      frame.addEventListener("click", () => {
        if (walking || viewer.open || place !== station) return;
        const fullPhoto = byId("fullPhoto");
        fullPhoto.src = photo.url;
        fullPhoto.alt = `Gallery photo ${photoIndex(place) + 1}`;
        viewer.showModal();
        schedule();
      });
      surfaces.get(place)[side < 0 ? 0 : 1].append(frame);
      frames.set(place, frame);
    }
  }

  function camera(at, yaw, sway = 0, bob = 0, roll = 0) {
    scene.style.transform = `translateZ(${focalLength}px) rotateZ(${roll}deg) rotateY(${yaw}deg) translate3d(${sway}px, ${bob}px, ${at * spacing}px)`;
  }

  function stop() {
    const restoreFocus = document.activeElement === activeFrame && activeFrame;
    if (activeFrame) {
      activeFrame.tabIndex = -1;
      activeFrame.setAttribute("aria-hidden", "true");
    }
    activeFrame = frames.get(station);
    activeFrame.tabIndex = 0;
    activeFrame.removeAttribute("aria-hidden");
    if (restoreFocus) activeFrame.focus({ preventScroll: true });
    byId("position").textContent = `${photoIndex(station) + 1} / ${photos.length}`;
    camera(station, wallSide(station) * turn, -wallSide(station) * viewingOffset);
    schedule();
  }

  function schedule() {
    window.clearTimeout(timer);
    if (!paused && !walking && !swipe && !viewer.open && !document.hidden && photos.length > 1) {
      timer = window.setTimeout(() => step(1), 5000);
    }
  }

  function step(direction) {
    if (photos.length < 2 || viewer.open) return;
    if (walking) {
      pendingDirection = direction;
      return;
    }
    window.clearTimeout(timer);
    const target = station + direction;
    if (motion.matches) {
      station = target;
      prepareHall(station);
      stop();
      return;
    }

    walking = true;
    room.classList.add("is-walking");
    const start = station;
    const fromYaw = wallSide(start) * turn;
    const toYaw = wallSide(target) * turn;
    const fromX = -wallSide(start) * viewingOffset;
    const toX = -wallSide(target) * viewingOffset;
    let started;
    function animate(now) {
      started ??= now;
      const progress = clamp01((now - started) / 3200);
      const distance = walkingDistance(clamp01((progress - .12) / .78));
      const departureTurn = ease(clamp01(progress / .37));
      const arrivalTurn = ease(clamp01((progress - .61) / .39));
      const yaw = fromYaw * (1 - departureTurn) + toYaw * arrivalTurn;
      const drift = fromX * (1 - ease(clamp01(progress / .43)))
        + toX * ease(clamp01((progress - .64) / .36));
      const stride = Math.sin(distance * Math.PI);
      const footfall = distance * 6 * Math.PI;
      camera(start + direction * distance, yaw,
        drift + Math.sin(footfall / 2) * stride * 3.6,
        Math.sin(footfall) * stride * 2.1,
        Math.sin(footfall / 2) * stride * .24);
      if (progress < 1) {
        window.requestAnimationFrame(animate);
      } else {
        station = target;
        walking = false;
        room.classList.remove("is-walking");
        prepareHall(station);
        stop();
        if (pendingDirection) {
          const followingDirection = pendingDirection;
          pendingDirection = 0;
          step(followingDirection);
        }
      }
    }
    window.requestAnimationFrame(animate);
  }

  function updatePause() {
    pause.textContent = paused ? "Play" : "Pause";
    pause.setAttribute("aria-label", paused ? "Start automatic gallery walk" : "Pause automatic gallery walk");
  }

  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  pause.addEventListener("click", () => {
    paused = !paused;
    updatePause();
    schedule();
  });
  motion.addEventListener("change", () => {
    if (motion.matches) paused = true;
    updatePause();
    schedule();
  });
  viewer.addEventListener("close", schedule);
  document.addEventListener("visibilitychange", schedule);
  document.addEventListener("keydown", (event) => {
    if (viewer.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      step(event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : -1);
    }
  });
  walk.addEventListener("pointerdown", (event) => {
    if (viewer.open || !event.isPrimary || event.pointerType === "mouse") return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, consumed: false };
    window.clearTimeout(timer);
  });

  function moveSwipe(event) {
    if (!swipe || event.pointerId !== swipe.id || swipe.consumed) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    if (Math.abs(dy) < 28 || Math.abs(dy) < Math.abs(dx) * 1.15) return;
    swipe.consumed = true;
    step(dy < 0 ? 1 : -1);
  }

  function finishSwipe(event) {
    if (!swipe || swipe.id !== event.pointerId) return;
    if (event.type === "pointerup") moveSwipe(event);
    if (swipe.consumed) suppressClickUntil = performance.now() + 350;
    swipe = null;
    schedule();
  }

  window.addEventListener("resize", () => {
    focalLength = Number.parseFloat(getComputedStyle(room).perspective);
    if (!walking) camera(station, wallSide(station) * turn, -wallSide(station) * viewingOffset);
  });
  window.addEventListener("pointermove", moveSwipe, { passive: true });
  window.addEventListener("pointerup", finishSwipe);
  window.addEventListener("pointercancel", finishSwipe);
  walk.addEventListener("click", (event) => {
    if (event.detail && performance.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  walk.addEventListener("wheel", (event) => {
    if (viewer.open || event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    // A trackpad sends a burst of wheel events, including momentum after release.
    if (event.timeStamp - wheelTime > 180) {
      wheelDelta = 0;
      wheelConsumed = false;
    }
    wheelTime = event.timeStamp;
    if (wheelConsumed) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? room.clientHeight : 1;
    wheelDelta += event.deltaY * unit;
    if (Math.abs(wheelDelta) < 32) return;
    wheelConsumed = true;
    step(wheelDelta > 0 ? 1 : -1);
  }, { passive: false });

  room.addEventListener("click", (event) => {
    if (walking || viewer.open || event.target.closest(".frame")) return;
    const bounds = activeFrame.getBoundingClientRect();
    if (event.clientX >= bounds.left && event.clientX <= bounds.right
      && event.clientY >= bounds.top && event.clientY <= bounds.bottom) {
      activeFrame.click();
    }
  });

  byId("controls").hidden = false;
  previous.disabled = next.disabled = photos.length < 2;
  pause.hidden = photos.length < 2;
  updatePause();
  prepareHall(station);
  stop();
})();
