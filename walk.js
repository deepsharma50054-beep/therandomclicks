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
  const viewer = byId("viewer");
  const passage = byId("passage");
  const previous = byId("previous");
  const next = byId("next");
  const pause = byId("pause");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const landscape = "gallery-landscape.jpg";
  const portrait = "gallery-portrait.jpg";
  const prepared = new Map();
  let active = byId("exhibitA");
  let incoming = byId("exhibitB");
  let index = 0;
  let walking = false;
  let paused = motion.matches;
  let pendingDirection = 0;
  let timer;
  let swipe;
  let suppressClickUntil = 0;
  let wheelDelta = 0;
  let wheelTime = -Infinity;
  let wheelConsumed = false;

  const wrap = (value) => (value + photos.length) % photos.length;

  function preload(src) {
    const image = new Image();
    image.src = src;
    return image;
  }

  preload(landscape);
  preload(portrait);

  function prepare(at) {
    if (prepared.has(at)) return prepared.get(at);
    const photo = photos[at];
    const image = preload(photo.thumbnail);
    const ready = image.decode().catch(() => {}).then(() => ({
      src: image.naturalWidth ? photo.thumbnail : photo.url,
      portrait: image.naturalHeight > image.naturalWidth,
    }));
    prepared.set(at, ready);
    if (prepared.size > 5) prepared.delete(prepared.keys().next().value);
    return ready;
  }

  function display(exhibit, photo, at) {
    exhibit.classList.toggle("is-portrait", photo.portrait);
    exhibit.classList.toggle("is-mirrored", at % 2 === 1);
    exhibit.querySelector(".gallery-backdrop").src = photo.portrait ? portrait : landscape;
    exhibit.querySelector(".artwork img").src = photo.src;
    exhibit.querySelector(".artwork").setAttribute("aria-label", `View photo ${at + 1} up close`);
  }

  function stop() {
    byId("position").textContent = `${index + 1} / ${photos.length}`;
    prepare(wrap(index + 1));
    prepare(wrap(index - 1));
    schedule();
  }

  function schedule() {
    window.clearTimeout(timer);
    if (!paused && !walking && !swipe && !viewer.open && !document.hidden && photos.length > 1) {
      timer = window.setTimeout(() => step(1), 5000);
    }
  }

  async function step(direction) {
    if (photos.length < 2 || viewer.open) return;
    if (walking) {
      pendingDirection = direction;
      return;
    }
    walking = true;
    window.clearTimeout(timer);
    const target = wrap(index + direction);
    const photo = await prepare(target);
    display(incoming, photo, target);
    incoming.hidden = false;
    const restoreFocus = active.contains(document.activeElement);
    room.classList.add("is-walking");

    if (!motion.matches) {
      passage.hidden = false;
      incoming.style.zIndex = 3;
      const travel = {duration: 2250, fill: "both", easing: "cubic-bezier(.35,.05,.3,1)"};
      const delta = direction > 0 ? 1 : -1;
      const outgoing = active.animate([
        {transform: "translate3d(0,0,0) scale(1)", opacity: 1},
        {transform: `translate3d(${-delta * 12}%,1%,0) rotateY(${delta * 7}deg) scale(${1 + delta * .13})`, opacity: 0, offset: .52},
        {opacity: 0},
      ], travel);
      const crossing = passage.animate([
        {transform: `translate3d(${delta * 3}%,0,0) scale(${1.12 - delta * .10})`, opacity: 0},
        {transform: "translate3d(0,-.4%,0) scale(1.12)", opacity: 1, offset: .38},
        {transform: `translate3d(${-delta * 2}%,.25%,0) scale(1.20)`, opacity: 1, offset: .62},
        {transform: `scale(${1.18 + delta * .13})`, opacity: 0},
      ], travel);
      const arrival = incoming.animate([
        {transform: `translate3d(${delta * 11}%,-.5%,0) rotateY(${-delta * 6}deg) scale(1.09)`, opacity: 0},
        {transform: `translate3d(${delta * 6}%,0,0) rotateY(${-delta * 3}deg) scale(1.06)`, opacity: 0, offset: .48},
        {transform: "translate3d(0,0,0) scale(1)", opacity: 1},
      ], travel);
      await arrival.finished.catch(() => {});
      passage.hidden = true;
      active.hidden = true;
      outgoing.cancel();
      crossing.cancel();
      arrival.cancel();
      incoming.style.zIndex = "";
    } else {
      active.hidden = true;
    }

    [active, incoming] = [incoming, active];
    index = target;
    walking = false;
    room.classList.remove("is-walking");
    if (restoreFocus) active.querySelector(".artwork").focus({preventScroll: true});
    stop();
    if (pendingDirection) {
      const direction = pendingDirection;
      pendingDirection = 0;
      step(direction);
    }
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

  for (const exhibit of [active, incoming]) {
    exhibit.querySelector(".artwork").addEventListener("click", () => {
      if (walking) return;
      const fullPhoto = byId("fullPhoto");
      fullPhoto.src = photos[index].url;
      fullPhoto.alt = `Gallery photo ${index + 1}`;
      viewer.showModal();
      schedule();
    });
  }

  prepare(0).then((photo) => {
    display(active, photo, 0);
    active.hidden = false;
    byId("controls").hidden = false;
    previous.disabled = next.disabled = photos.length < 2;
    pause.hidden = photos.length < 2;
    updatePause();
    stop();
  });
})();
