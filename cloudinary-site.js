(() => {
  const albums = window.cloudinaryAlbums;
  if (!Array.isArray(albums)) return;

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const photoImage = (photo, album = photo.album) => {
    const image = element("img");
    image.src = photo.thumbnail;
    image.alt = "";
    if (album) {
      image.dataset.squirrelAlbum = album.id;
      image.dataset.squirrelPhoto = photo.id;
    }
    image.loading = "lazy";
    image.decoding = "async";
    return image;
  };

  const albumUrl = (album, from) => {
    const query = new URLSearchParams({ collection: album.id });
    if (from) query.set("from", from);
    return "collection.html?" + query;
  };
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
      if (album.photos.length) card.append(photoImage(album.photos[0], album));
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
    const left = document.getElementById("collageLeft");
    const right = document.getElementById("collageRight");
    const dial = document.getElementById("collageDial");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const section = grid.closest(".shuffle-scroll");
    const sticky = section.querySelector(".shuffle-sticky");
    const viewport = section.querySelector(".shuffle-window");
    let frame = 0;
    let offset = 0;
    let targetOffset = 0;
    let lastFrame = 0;
    let needsUpdate = false;

    function buildCards(selection) {
      return selection.map((photo, index) => {
        const card = element("a", "art-card shuffle-print");
        card.href = albumUrl(photo.album, "photo-strip");
        // Five columns per group, with two differently sized frames per row.
        const group = Math.floor(index / 6);
        const slot = index % 6;
        const row = Math.floor(slot / 2);
        const firstSpan = (group + row) % 2 === 0 ? 3 : 2;
        const right = slot % 2 === 1;
        card.style.setProperty("--photo-column", group * 5 + 1 + (right ? firstSpan : 0));
        card.style.setProperty("--photo-span", right ? 5 - firstSpan : firstSpan);
        card.style.setProperty("--photo-row", row + 1);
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

    function updateTarget() {
      const { start, duration, travel } = metrics();
      const progress = Math.max(0, Math.min(1, (window.scrollY - start) / duration));
      targetOffset = -travel * (1 - progress);
      updateArrows(progress);
    }

    function positionCollage() {
      grid.style.setProperty("--collage-offset", `${offset}px`);
      dial.style.setProperty("--wheel-angle", `${offset * .22}deg`);
    }

    function drawImmediately() {
      updateTarget();
      offset = targetOffset;
      lastFrame = 0;
      positionCollage();
    }

    function paint(time) {
      frame = 0;
      if (!section.classList.contains("is-scroll-collage")) {
        lastFrame = 0;
        return;
      }
      if (needsUpdate) {
        needsUpdate = false;
        updateTarget();
      }
      const elapsed = lastFrame ? Math.min(time - lastFrame, 50) : 16;
      lastFrame = time;
      offset += (targetOffset - offset) * (1 - Math.exp(-elapsed / 88));
      if (Math.abs(targetOffset - offset) < .65) offset = targetOffset;
      positionCollage();
      if (offset !== targetOffset) frame = requestAnimationFrame(paint);
      else lastFrame = 0;
    }

    function schedule() {
      needsUpdate = true;
      if (!frame && section.classList.contains("is-scroll-collage")) frame = requestAnimationFrame(paint);
    }

    function updateArrows(progress) {
      left.setAttribute("aria-disabled", String(progress <= .001));
      right.setAttribute("aria-disabled", String(progress >= .999));
      dial.setAttribute("aria-label", progress >= .999 ? "Move gallery photos back" : "Advance gallery photos");
    }

    function updateManualArrows() {
      if (!section.classList.contains("is-manual-collage")) return;
      const travel = Math.max(1, grid.offsetWidth - viewport.clientWidth);
      updateArrows(1 - viewport.scrollLeft / travel);
    }

    function configure() {
      const full = grid.children.length >= 6;
      section.classList.toggle("is-scroll-collage", full && !motion.matches);
      section.classList.toggle("is-manual-collage", full && motion.matches);
      left.hidden = !full;
      right.hidden = !full;
      dial.hidden = !full;
      if (full && motion.matches) {
        grid.style.removeProperty("--collage-offset");
        viewport.scrollLeft = grid.offsetWidth;
        updateManualArrows();
      } else if (full) {
        viewport.scrollLeft = 0;
        drawImmediately();
      }
    }

    const groups = albums.map((album) => shuffle(album.photos.map((photo) => ({ ...photo, album }))));
    const selection = [];
    const used = new Set();
    let remaining = groups.filter((group) => group.length);
    while (remaining.length) {
      for (const group of shuffle(remaining)) {
        const photo = group.pop();
        if (used.has(photo.id)) continue;
        used.add(photo.id);
        selection.push(photo);
      }
      remaining = remaining.filter((group) => group.length);
    }
    grid.replaceChildren(...buildCards(selection));
    configure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", () => {
      if (section.classList.contains("is-scroll-collage")) drawImmediately();
      updateManualArrows();
    });
    viewport.addEventListener("scroll", updateManualArrows, { passive: true });
    motion.addEventListener("change", configure);

    function move(direction) {
      const step = viewport.clientWidth * .48;
      if (motion.matches) {
        viewport.scrollBy({ left: -direction * step, behavior: "instant" });
        return;
      }
      const { start, duration, travel } = metrics();
      if (!travel) return;
      const current = Math.max(0, Math.min(1, (window.scrollY - start) / duration));
      const next = Math.max(0, Math.min(1, current + direction * step / travel));
      window.scrollTo({ top: start + next * duration, behavior: "smooth" });
    }

    left.addEventListener("click", () => move(-1));
    right.addEventListener("click", () => move(1));
    dial.addEventListener("click", () => move(right.getAttribute("aria-disabled") === "true" ? -1 : 1));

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
      drawImmediately();
    });

  }

  const reel = document.getElementById("filmTrack");
  if (reel) {
    const shuffledPhotos = shuffle([...new Map(photos.map((photo) => [photo.id, photo])).values()]);

    reel.closest(".slider-section").hidden = shuffledPhotos.length === 0;
    const slides = document.createDocumentFragment();
    for (const photo of shuffledPhotos) {
      const card = element("a", "slide-card");
      card.href = albumUrl(photo.album, "reel");
      card.setAttribute("aria-label", `Open ${photo.album.title} album`);
      card.append(photoImage(photo));
      slides.append(card);
    }
    reel.replaceChildren(slides);
  }
})();
