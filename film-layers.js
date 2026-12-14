(() => {
  const section = document.getElementById("photoTimeline");
  const albums = (window.cloudinaryAlbums || []).filter((album) => album.photos.length);
  if (!section || !albums.length) return;

  const stage = section.querySelector(".film-layers-stage");
  const prints = section.querySelector(".film-layers-prints");
  const count = Math.min(albums.length, 8);
  const firstColumn = 1 + Math.floor((12 - count) / 2);
  const cards = Array.from({ length: count }, (_, index) => {
    const album = albums[Math.floor(index * albums.length / count)];
    const photo = album.photos[Math.floor(album.photos.length / 2)];
    const card = document.createElement("a");
    card.className = "film-layer";
    card.href = "collection.html?" + new URLSearchParams({ collection: album.id });
    card.style.setProperty("--layer-column", firstColumn + index);
    const motion = document.createElement("span");
    motion.className = "film-layer-motion";
    const plane = document.createElement("span");
    plane.className = "film-layer-plane";
    const image = new Image();
    image.src = photo.thumbnail;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    const caption = document.createElement("span");
    caption.className = "film-layer-caption";
    caption.textContent = album.title;
    plane.append(image);
    motion.append(plane);
    card.append(motion, caption);
    prints.append(card);
    return card;
  });

  section.hidden = false;
  const animate = matchMedia("(min-height: 430px) and (prefers-reduced-motion: no-preference)");
  const clamp = (n) => Math.min(1, Math.max(0, n));
  let frame = 0;

  function paint() {
    frame = 0;
    const top = parseFloat(getComputedStyle(stage).top);
    const distance = Math.max(1, section.offsetHeight - stage.offsetHeight);
    const progress = clamp((top - section.getBoundingClientRect().top) / distance);
    // Reference timeline: two units per image, then one per caption, each staggered by one.
    const imageDuration = count + 1;
    const time = progress * (imageDuration + count);
    section.classList.toggle("layers-all-shown", progress >= .82);
    cards.forEach((card, index) => {
      const exposure = 1 - (1 - clamp((time - index) / 2)) ** 2;
      const caption = 1 - (1 - clamp(time - imageDuration - index)) ** 2;
      card.style.setProperty("--layer-x", `${-100 * (1 - exposure)}%`);
      card.style.setProperty("--layer-opacity", exposure);
      card.style.setProperty("--caption-opacity", caption);
    });
  }

  function queuePaint() {
    if (animate.matches && !frame) frame = requestAnimationFrame(paint);
  }

  function configure() {
    const nav = document.querySelector(".navbar");
    section.style.setProperty("--film-layer-top", `${Math.round(nav?.getBoundingClientRect().height || 0)}px`);
    section.classList.toggle("is-layer-scrub", animate.matches);
    if (!animate.matches) {
      section.classList.add("layers-all-shown");
      cards.forEach((card) => {
        card.style.removeProperty("--layer-x");
        card.style.removeProperty("--layer-opacity");
        card.style.removeProperty("--caption-opacity");
      });
    }
    queuePaint();
  }

  window.addEventListener("scroll", queuePaint, { passive: true });
  window.addEventListener("resize", configure);
  animate.addEventListener("change", configure);
  configure();
  if (location.hash === "#photoTimeline") section.scrollIntoView({ behavior: "instant" });
})();
