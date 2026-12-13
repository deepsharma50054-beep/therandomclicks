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

  const grid = document.getElementById("galleryGrid");
  if (grid) {
    const preview = [];
    const seen = new Set();
    const queues = albums.filter((album) => album.photos.length).map((album) => ({
      album,
      photos: album.photos.values(),
    }));

    // Take one photo from each collection before going back for another.
    while (queues.length && preview.length < 12) {
      const queue = queues.shift();
      for (const photo of queue.photos) {
        if (seen.has(photo.id)) continue;
        seen.add(photo.id);
        preview.push({ ...photo, album: queue.album });
        queues.push(queue);
        break;
      }
    }

    grid.replaceChildren(...preview.map((photo) => {
      const card = element("a", "art-card");
      card.href = albumUrl(photo.album);
      const label = element("div", "art-meta");
      label.append(element("p", "", photo.album.title));
      card.append(photoImage(photo), label);
      return card;
    }));
    const empty = document.getElementById("galleryEmptyState");
    if (empty && !photos.length) {
      empty.textContent = "No photos have been published yet.";
      empty.hidden = false;
    }
  }

  const reel = document.getElementById("filmTrack");
  if (reel) {
    const shuffledPhotos = [...new Map(photos.map((photo) => [photo.id, photo])).values()];
    for (let index = shuffledPhotos.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [shuffledPhotos[index], shuffledPhotos[swapIndex]] = [shuffledPhotos[swapIndex], shuffledPhotos[index]];
    }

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
