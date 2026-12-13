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
    let previous = new Set();

    const renderPreview = () => {
      const pool = shuffle([...candidates]);
      const fresh = pool.filter((photo) => !previous.has(photo.id));
      const selection = [...fresh, ...pool.filter((photo) => previous.has(photo.id))].slice(0, 6);
      previous = new Set(selection.map((photo) => photo.id));
      grid.classList.toggle("is-full", selection.length === 6);
      grid.replaceChildren(...selection.map((photo) => {
        const card = element("a", "art-card");
        card.href = albumUrl(photo.album);
        const label = element("div", "art-meta");
        label.append(element("p", "", photo.album.title));
        card.append(photoImage(photo), label);
        return card;
      }));
    };

    renderPreview();
    if (shuffleButton && candidates.length > 1) {
      shuffleButton.hidden = false;
      shuffleButton.addEventListener("click", () => {
        renderPreview();
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        grid.querySelectorAll("img").forEach((image, index) => {
          const card = image.parentElement;
          card.style.setProperty("--print-delay", `${index * 55}ms`);
          card.classList.add("is-new-print");
          card.addEventListener("animationend", (event) => {
            if (event.animationName === "print-color-pass") card.classList.remove("is-new-print");
          });

          image.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 460,
            delay: index * 55,
            easing: "cubic-bezier(.22, .65, .3, 1)",
            fill: "backwards",
          });
        });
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
    if (shuffledPhotos.length < 2) {
      document.getElementById("sliderPrev").hidden = true;
      document.getElementById("sliderNext").hidden = true;
    }
  }
})();
