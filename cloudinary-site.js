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
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let previous = new Set();
    let shuffling = false;
    const scene = typeof createShuffleScene === "function" ? createShuffleScene(grid) : null;

    function selectPhotos() {
      const pool = shuffle([...(candidates.length ? candidates : photos)]);
      const fresh = pool.filter((photo) => !previous.has(photo.id));
      return [...fresh, ...pool.filter((photo) => previous.has(photo.id))].slice(0, 6);
    }

    function buildCards(selection) {
      return selection.map((photo, index) => {
        const card = element("a", "art-card");
        card.href = albumUrl(photo.album);
        card.style.setProperty("--print-delay", `${index * 48}ms`);
        const print = element("span", "shuffle-print");
        const label = element("div", "art-meta");
        label.append(element("p", "", photo.album.title));
        print.append(photoImage(photo), label);
        card.append(print);
        return card;
      });
    }

    function renderPreview(selection, cards) {
      previous = new Set(selection.map((photo) => photo.id));
      grid.classList.toggle("is-full", cards.length === 6);
      grid.replaceChildren(...cards);
    }

    function animatePrints(cards, entering) {
      return Promise.allSettled(cards.map((card, index) => {
        const offset = index === 0 ? 0 : (index % 2 ? -1 : 1);
        const settled = { opacity: 1, transform: "none" };
        const displaced = {
          opacity: 0,
          transform: `translate3d(${offset * 58}px,${entering ? 28 : -16}px,-120px) rotateZ(${offset * 5}deg)`,
        };
        return card.animate(entering ? [displaced, settled] : [settled, displaced], {
          duration: entering ? 760 : 200,
          delay: index * (entering ? 48 : 15),
          easing: entering ? "cubic-bezier(.18,.78,.24,1)" : "ease-in",
          fill: entering ? "backwards" : "forwards",
        }).finished;
      }));
    }

    const selection = selectPhotos();
    const initialCards = buildCards(selection);
    renderPreview(selection, initialCards);
    scene?.show(initialCards, false);

    if (!reducedMotion.matches && selection.length) {
      const firstView = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        firstView.disconnect();
        if (!shuffling && !reducedMotion.matches && !grid.classList.contains("has-shuffle-scene")) {
          animatePrints([...grid.children], true);
        }
      }, { threshold: .15 });
      firstView.observe(grid);
    }

    grid.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || reducedMotion.matches || grid.classList.contains("has-shuffle-scene")) return;
      const card = event.target.closest(".art-card");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--print-tilt-x", `${(0.5 - (event.clientY - rect.top) / rect.height) * 11}deg`);
      card.style.setProperty("--print-tilt-y", `${((event.clientX - rect.left) / rect.width - 0.5) * 14}deg`);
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
          if (scene && grid.classList.contains("has-shuffle-scene")) {
            await scene.show(cards, true);
            renderPreview(next, cards);
            return;
          }
          if (reducedMotion.matches) {
            renderPreview(next, cards);
            return;
          }
          const loaded = Promise.allSettled(cards.map((card) => {
            const image = card.querySelector("img");
            image.loading = "eager";
            return image.decode();
          }));
          await Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, 550))]);
          await animatePrints([...grid.children], false);
          renderPreview(next, cards);
          grid.classList.add("is-developing");
          await animatePrints(cards, true);
        } finally {
          grid.classList.remove("is-developing");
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
