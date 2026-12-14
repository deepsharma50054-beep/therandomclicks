(() => {
  const section = document.getElementById("photoTimeline");
  const albums = (window.cloudinaryAlbums || []).filter((album) => album.photos.length);
  if (!section || !albums.length) return;

  const stage = section.querySelector(".film-layers-stage");
  const prints = section.querySelector(".film-layers-prints");
  const colors = ["#b58a64", "#997073", "#be6c59", "#729372", "#c3a355", "#688da5", "#807da4", "#6f6962"];
  const count = Math.min(albums.length, colors.length);
  const cards = Array.from({ length: count }, (_, index) => {
    const album = albums[Math.floor(index * albums.length / count)];
    const photo = album.photos[Math.floor(album.photos.length / 2)];
    const card = document.createElement("a");
    card.className = "film-layer";
    card.href = "collection.html?" + new URLSearchParams({ collection: album.id });
    card.style.setProperty("--emulsion", colors[index]);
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

  prints.style.setProperty("--layer-count", count);
  section.hidden = false;
  const animate = matchMedia("(min-width: 880px) and (min-height: 550px) and (prefers-reduced-motion: no-preference)");
  const clamp = (n) => Math.min(1, Math.max(0, n));
  let frame = 0;

  function paint() {
    frame = 0;
    const top = parseFloat(getComputedStyle(stage).top);
    const distance = Math.max(1, section.offsetHeight - stage.offsetHeight);
    const progress = clamp((top - section.getBoundingClientRect().top) / distance);
    cards.forEach((card, index) => {
      const start = index * .5 / Math.max(1, count - 1);
      const exposure = clamp((progress - start) / .32);
      const settle = 1 - (1 - exposure) ** 3;
      card.style.setProperty("--layer-x", `${-100 * (1 - settle)}%`);
      card.style.setProperty("--layer-opacity", exposure);
      card.style.setProperty("--caption-opacity", clamp((progress - start - .17) / .22));
    });
  }

  function queuePaint() {
    if (animate.matches && !frame) frame = requestAnimationFrame(paint);
  }

  function configure() {
    section.classList.toggle("is-layer-scrub", animate.matches);
    queuePaint();
  }

  window.addEventListener("scroll", queuePaint, { passive: true });
  window.addEventListener("resize", queuePaint);
  animate.addEventListener("change", configure);
  configure();
})();
