(() => {
  const albums = window.cloudinaryAlbums || [];
  const photos = [...new Map(albums.flatMap((album) =>
    album.photos.map((photo) => [photo.id, photo])
  )).values()];
  const byId = (id) => document.getElementById(id);
  const frame = byId("frame");
  const controls = byId("controls");
  if (!photos.length) {
    byId("empty").hidden = false;
    return;
  }

  const room = byId("room");
  const scene = byId("scene");
  const viewer = byId("viewer");
  const fullPhoto = byId("fullPhoto");
  const previous = byId("previous");
  const next = byId("next");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let index = 0;
  let animation;
  let touchStart;

  const photoAt = (offset) => photos[(index + offset + photos.length) % photos.length];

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

  function step(direction) {
    if (photos.length < 2 || viewer.open) return;
    index = (index + direction + photos.length) % photos.length;
    render();
    animation?.cancel();
    if (motion.matches) return;
    animation = scene.animate([
      { transform: `perspective(1000px) translateX(${direction * 9}%) rotateY(${direction * -8}deg) scale(1.1)`, opacity: .65 },
      { transform: "perspective(1000px) translateX(0) rotateY(0) scale(1)", opacity: 1 },
    ], { duration: 570, easing: "cubic-bezier(.17,.72,.25,1)" });
  }

  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  document.addEventListener("keydown", (event) => {
    if (viewer.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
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
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      if (event.cancelable) event.preventDefault();
      step(dx < 0 ? 1 : -1);
    }
  });
  room.addEventListener("touchcancel", () => { touchStart = null; });
  frame.addEventListener("click", () => {
    fullPhoto.src = photoAt(0).url;
    fullPhoto.alt = `Gallery photo ${index + 1}`;
    viewer.showModal();
  });

  frame.hidden = false;
  controls.hidden = false;
  previous.disabled = photos.length < 2;
  next.disabled = photos.length < 2;
  render();
})();
