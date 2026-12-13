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
  const frame = byId("frame");
  const arrivingFrame = byId("arrivingFrame");
  const viewer = byId("viewer");
  const previous = byId("previous");
  const next = byId("next");
  const pause = byId("pause");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const dwellTime = 5000;
  const walkTime = 1700;
  let index = 0;
  let walking = false;
  let paused = motion.matches;
  let timer;
  let touchStart;

  const wrap = (position) => (position + photos.length) % photos.length;
  const photoAt = (offset) => photos[wrap(index + offset)];

  function render() {
    const photo = photoAt(0);
    byId("currentPhoto").src = photo.thumbnail;
    byId("wallProjection").src = photo.thumbnail;
    byId("floorReflection").src = photo.thumbnail;
    byId("leftPhoto").src = photoAt(-1).thumbnail;
    byId("rightPhoto").src = photoAt(1).thumbnail;
    byId("position").textContent = `${index + 1} / ${photos.length}`;
    frame.setAttribute("aria-label", `View photo ${index + 1} up close`);
  }

  function schedule() {
    window.clearTimeout(timer);
    if (!paused && !walking && !viewer.open && !document.hidden && photos.length > 1) {
      timer = window.setTimeout(() => step(1), dwellTime);
    }
  }

  async function step(direction) {
    if (photos.length < 2 || viewer.open || walking) return;
    window.clearTimeout(timer);
    if (motion.matches) {
      index = wrap(index + direction);
      render();
      schedule();
      return;
    }

    walking = true;
    room.classList.add("is-walking");
    byId("arrivingPhoto").src = photoAt(direction).thumbnail;
    arrivingFrame.hidden = false;
    const travel = { duration: walkTime, easing: "cubic-bezier(.4,0,.23,1)", fill: "both" };
    const leaving = frame.animate([
      { transform: "translateX(0) scale(1)", opacity: 1 },
      { transform: `translate3d(${direction * -135}%, 9%, 0) scale(1.65)`, opacity: 0, offset: .8 },
      { transform: `translate3d(${direction * -150}%, 10%, 0) scale(1.7)`, opacity: 0 },
    ], travel);
    const arriving = arrivingFrame.animate([
      { transform: `translate3d(${direction * 110}%, -12%, 0) scale(.48)`, opacity: 0 },
      { transform: `translate3d(${direction * 42}%, -5%, 0) scale(.75)`, opacity: .95, offset: .48 },
      { transform: "translateX(0) scale(1)", opacity: 1 },
    ], travel);
    const camera = scene.animate([
      { transform: "scale(1) translateY(0)" },
      { transform: `scale(1.08) translate(${direction * -2}%, -.7%)`, offset: .27 },
      { transform: `scale(1.12) translate(${direction * -3}%, .4%)`, offset: .52 },
      { transform: `scale(1.06) translate(${direction * -1.5}%, -.35%)`, offset: .77 },
      { transform: "scale(1) translateY(0)" },
    ], travel);

    try {
      await arriving.finished;
    } finally {
      index = wrap(index + direction);
      render();
      arrivingFrame.hidden = true;
      leaving.cancel();
      arriving.cancel();
      camera.cancel();
      room.classList.remove("is-walking");
      walking = false;
      schedule();
    }
  }

  function updatePauseButton() {
    pause.textContent = paused ? "Play" : "Pause";
    pause.setAttribute("aria-label", paused ? "Start automatic gallery walk" : "Pause automatic gallery walk");
  }

  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  pause.addEventListener("click", () => {
    paused = !paused;
    updatePauseButton();
    schedule();
  });
  motion.addEventListener("change", () => {
    if (motion.matches) paused = true;
    updatePauseButton();
    schedule();
  });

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

  frame.addEventListener("click", () => {
    if (walking) return;
    byId("fullPhoto").src = photoAt(0).url;
    byId("fullPhoto").alt = `Gallery photo ${index + 1}`;
    viewer.showModal();
    schedule();
  });
  viewer.addEventListener("close", schedule);

  frame.hidden = false;
  byId("controls").hidden = false;
  previous.disabled = photos.length < 2;
  next.disabled = photos.length < 2;
  pause.hidden = photos.length < 2;
  updatePauseButton();
  render();
  schedule();
})();
