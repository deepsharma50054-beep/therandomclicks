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
  const scene = byId("scene");
  const viewer = byId("viewer");
  const previous = byId("previous");
  const next = byId("next");
  const pause = byId("pause");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const spacing = 520;
  const lookAhead = 385;
  const wallX = 360;
  const turn = Math.atan2(wallX, lookAhead) * 180 / Math.PI;
  const frames = new Map();
  const surfaces = new Map();
  let station = 0;
  let activeFrame;
  let walking = false;
  let paused = motion.matches;
  let timer;
  let touchStart;

  const photoIndex = (at) => ((at % photos.length) + photos.length) % photos.length;
  const wallSide = (at) => at % 2 === 0 ? 1 : -1;
  const frameDepth = (at) => -at * spacing - lookAhead;
  const clamp01 = (value) => Math.min(1, Math.max(0, value));
  const ease = (value) => value * value * (3 - 2 * value);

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
        panel.setAttribute("aria-hidden", "true");
        positionPlane(panel, x, y, depth, rotation);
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
        const width = 235 * image.naturalWidth / image.naturalHeight + 20;
        frame.style.width = `${Math.min(440, Math.max(140, width))}px`;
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
      positionPlane(frame, side * (wallX - 2), -35, frameDepth(place), `rotateY(${side * -90}deg)`);
      scene.append(frame);
      frames.set(place, frame);
    }
  }

  function camera(at, yaw, sway = 0, bob = 0) {
    scene.style.transform = `rotateY(${yaw}deg) translate3d(${sway}px, ${bob}px, ${at * spacing}px)`;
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
    camera(station, wallSide(station) * turn);
    schedule();
  }

  function schedule() {
    window.clearTimeout(timer);
    if (!paused && !walking && !viewer.open && !document.hidden && photos.length > 1) {
      timer = window.setTimeout(() => step(1), 5000);
    }
  }

  function step(direction) {
    if (photos.length < 2 || viewer.open || walking) return;
    window.clearTimeout(timer);
    const target = station + direction;
    prepareHall(direction < 0 ? target : station);
    if (motion.matches) {
      station = target;
      stop();
      return;
    }

    walking = true;
    room.classList.add("is-walking");
    const fromYaw = wallSide(station) * turn;
    const toYaw = wallSide(target) * turn;
    let started;
    function animate(now) {
      started ??= now;
      const progress = clamp01((now - started) / 2600);
      const forward = ease(clamp01((progress - .1) / .76));
      const yaw = fromYaw * (1 - ease(clamp01(progress / .30)))
        + toYaw * ease(clamp01((progress - .58) / .42));
      const stride = Math.sin(forward * Math.PI);
      camera(station + direction * forward, yaw,
        Math.sin(forward * 4 * Math.PI) * stride * 7,
        Math.sin(forward * 8 * Math.PI) * stride * 4);
      if (progress < 1) {
        window.requestAnimationFrame(animate);
      } else {
        station = target;
        walking = false;
        room.classList.remove("is-walking");
        prepareHall(station);
        stop();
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
  room.addEventListener("touchstart", (event) => {
    touchStart = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  room.addEventListener("touchend", (event) => {
    if (!touchStart) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStart.clientX;
    const dy = touch.clientY - touchStart.clientY;
    touchStart = null;
    if (Math.abs(dy) > 45 && Math.abs(dy) > Math.abs(dx)) {
      if (event.cancelable) event.preventDefault();
      step(dy < 0 ? 1 : -1);
    }
  });
  room.addEventListener("touchcancel", () => { touchStart = null; });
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
