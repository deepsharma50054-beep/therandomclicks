(() => {
  const albums = window.cloudinaryAlbums;
  if (!Array.isArray(albums)) return;

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const photoImage = (photo) => {
    const image = element("img");
    image.src = photo.thumbnail;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    return image;
  };

  const albumUrl = (album) => "collection.html?" + new URLSearchParams({ collection: album.id });
  const filterValue = (id) => "album:" + id;
  const photos = albums.flatMap((album) => album.photos.map((photo) => ({ ...photo, album })));

  const photoCount = document.getElementById("homePhotoCount");
  const albumCount = document.getElementById("homeAlbumCount");
  if (photoCount && albumCount) {
    photoCount.textContent = new Set(photos.map((photo) => photo.id)).size.toLocaleString();
    albumCount.textContent = albums.length.toLocaleString();
    photoCount.closest(".hero-stats").hidden = false;
  }

  window.galleryItems = photos.map((photo) => ({
    title: photo.title,
    hideTitle: true,
    meta: photo.album.title,
    keywords: [photo.album.id, ...(photo.album.aliases || [])].join(" "),
    collection: filterValue(photo.album.id),
    category: "photo",
    image: photo.thumbnail,
    fullImage: photo.url,
  }));

  for (const id of ["galleryCollectionSelect", "searchPageCollection"]) {
    const select = document.getElementById(id);
    if (!select) continue;
    select.replaceChildren(new Option("All Collections", "all"));
    for (const album of albums) select.add(new Option(album.title, filterValue(album.id)));
  }

  for (const id of ["galleryCategorySelect", "searchPageCategory"]) {
    document.getElementById(id)?.remove();
  }
  document.querySelector(".gallery-filters")?.remove();

  const locations = document.querySelector(".location-grid");
  if (locations) {
    locations.replaceChildren(...albums.map((album) => {
      const card = element("a", "location-card");
      if (!album.photos.length) card.style.background = "#252525";
      card.href = albumUrl(album);
      if (album.photos.length) card.append(photoImage(album.photos[0]));
      const overlay = element("div", "location-overlay");
      const label = element("div");
      const count = album.photos.length;
      label.append(element("h3", "", album.title), element("p", "", `${count} photo${count === 1 ? "" : "s"}`));
      overlay.append(label);
      card.append(overlay);
      return card;
    }));
    if (!albums.length) locations.append(element("p", "", "No albums have been published yet."));
  }

  const shuffle = (items) => {
    for (let index = items.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
    }
    return items;
  };

  const grid = document.getElementById("galleryGrid");
  if (grid) {
    const covers = new Set(albums.map((album) => album.photos[0]?.id));
    const candidates = [...new Map(photos.filter((photo) => !covers.has(photo.id))
      .map((photo) => [photo.id, photo])).values()];
    const shuffleButton = document.getElementById("shuffleGallery");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const section = grid.closest(".shuffle-scroll");
    const sticky = section.querySelector(".shuffle-sticky");
    const viewport = section.querySelector(".shuffle-window");
    let previous = new Set();
    let frame = 0;
    let shuffling = false;
    let offset = 0;

    function selectPhotos() {
      const pool = shuffle([...(candidates.length ? candidates : photos)]);
      const fresh = pool.filter((photo) => !previous.has(photo.id));
      return [...fresh, ...pool.filter((photo) => previous.has(photo.id))].slice(0, 6);
    }

    function buildCards(selection) {
      return selection.map((photo) => {
        const card = element("a", "art-card shuffle-print");
        card.href = albumUrl(photo.album);
        const label = element("span", "art-meta");
        label.append(element("p", "", photo.album.title));
        card.append(photoImage(photo), label);
        return card;
      });
    }

    function metrics() {
      const top = parseFloat(getComputedStyle(sticky).top);
      return {
        start: section.getBoundingClientRect().top + window.scrollY - top,
        duration: Math.max(1, section.offsetHeight - sticky.offsetHeight),
        travel: Math.max(0, grid.offsetWidth - viewport.clientWidth),
      };
    }

    function paint() {
      frame = 0;
      const { start, duration, travel } = metrics();
      const progress = Math.max(0, Math.min(1, (window.scrollY - start) / duration));
      offset = -travel * (1 - progress);
      grid.style.setProperty("--collage-offset", `${offset}px`);
    }

    function schedule() {
      if (!frame && section.classList.contains("is-scroll-collage")) frame = requestAnimationFrame(paint);
    }

    function configure() {
      const enabled = !motion.matches && grid.children.length === 6;
      section.classList.toggle("is-scroll-collage", enabled);
      if (enabled) paint();
      else grid.style.removeProperty("--collage-offset");
    }

    function renderPreview(selection, cards) {
      previous = new Set(selection.map((photo) => photo.id));
      grid.replaceChildren(...cards);
      configure();
    }

    const selection = selectPhotos();
    renderPreview(selection, buildCards(selection));
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", configure);

    grid.addEventListener("focusin", (event) => {
      if (!section.classList.contains("is-scroll-collage") || !event.target.matches(":focus-visible")) return;
      const item = event.target.getBoundingClientRect();
      const windowBox = viewport.getBoundingClientRect();
      if (item.left >= windowBox.left && item.right <= windowBox.right) return;
      const { start, duration, travel } = metrics();
      if (!travel) return;
      const center = item.left + item.width / 2 - offset;
      const desired = windowBox.left + windowBox.width / 2 - center;
      const progress = Math.max(0, Math.min(1, 1 + desired / travel));
      window.scrollTo({ top: start + progress * duration, behavior: "instant" });
      paint();
    });

    if (shuffleButton && (candidates.length || photos.length) > 1) {
      shuffleButton.hidden = false;
      shuffleButton.addEventListener("click", async () => {
        if (shuffling) return;
        shuffling = true;
        shuffleButton.setAttribute("aria-disabled", "true");
        const next = selectPhotos();
        const cards = buildCards(next);
        try {
          if (!motion.matches) {
            const loaded = Promise.allSettled(cards.map((card) => {
              const image = card.querySelector("img");
              image.loading = "eager";
              return image.decode();
            }));
            await Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, 500))]);
            await grid.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: "forwards" }).finished;
          }
          grid.getAnimations().forEach((animation) => animation.cancel());
          renderPreview(next, cards);
          if (!motion.matches) await grid.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 340 }).finished;
        } finally {
          shuffleButton.removeAttribute("aria-disabled");
          shuffling = false;
        }
      });
    }
  }

  const reel = document.getElementById("filmTrack");
  if (reel) {
    const shuffledPhotos = shuffle([...new Map(photos.map((photo) => [photo.id, photo])).values()]);

    reel.closest(".slider-section").hidden = shuffledPhotos.length === 0;
    const slides = document.createDocumentFragment();
    for (const photo of shuffledPhotos) {
      const card = element("a", "slide-card");
      card.href = albumUrl(photo.album);
      card.setAttribute("aria-label", `Open ${photo.album.title} album`);
      card.append(photoImage(photo));
      slides.append(card);
    }
    reel.replaceChildren(slides);
  }
})();
