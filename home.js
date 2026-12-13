(() => {
  const id = (name) => document.getElementById(name);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hero = id("heroPhoto");
  let heroTick = 0;

  if ("IntersectionObserver" in window) {
    document.documentElement.classList.add("motion-ready");
    const reveal = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        reveal.unobserve(entry.target);
      }
    }, { threshold: .12 });
    document.querySelectorAll(".reveal").forEach((section) => reveal.observe(section));
  }

  window.addEventListener("scroll", () => {
    if (motion.matches || heroTick || window.scrollY > window.innerHeight) return;
    heroTick = window.requestAnimationFrame(() => {
      hero.style.setProperty("--photo-offset", `${Math.min(64, window.scrollY * .13)}px`);
      heroTick = 0;
    });
  }, { passive: true });

  const albums = window.cloudinaryAlbums;
  if (!Array.isArray(albums)) return;
  const photos = [...new Map(albums.flatMap((album) => album.photos.map((photo) =>
    [photo.id, { ...photo, albumTitle: album.title }]
  ))).values()];
  for (let index = photos.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [photos[index], photos[swap]] = [photos[swap], photos[index]];
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function thumbnail(src) {
    const image = element("img");
    image.src = src;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    return image;
  }

  const albumGrid = id("albumGrid");
  const albumFilter = id("albumFilter");
  const albumCards = document.createDocumentFragment();
  for (const album of albums) {
    albumFilter.add(new Option(album.title, `album:${album.id}`));
    const card = element("a", "album-card");
    card.href = "collection.html?" + new URLSearchParams({ collection: album.id });
    if (album.photos.length) card.append(thumbnail(album.photos[0].thumbnail));
    const meta = element("div", "album-meta");
    const copy = element("div");
    const count = album.photos.length;
    copy.append(element("h3", "", album.title), element("p", "", `${count} photo${count === 1 ? "" : "s"}`));
    const arrow = element("span", "", "↗");
    arrow.setAttribute("aria-hidden", "true");
    meta.append(copy, arrow);
    card.append(meta);
    albumCards.append(card);
  }
  albumGrid.append(albumCards);
  if (!albums.length) albumGrid.append(element("p", "", "There are no published collections yet."));

  if (!photos.length) return;

  const filmBands = [id("firstFilmBand"), id("secondFilmBand")];
  const filmTracks = [id("firstFilmTrack"), id("secondFilmTrack")];
  const filmToggle = id("filmToggle");
  for (const [index, track] of filmTracks.entries()) {
    const lane = photos.filter((_, position) => position % filmTracks.length === index);
    if (!lane.length) continue;
    const copy = element("div", "film-copy");
    const repeats = Math.ceil(12 / lane.length);
    for (let repeat = 0; repeat < repeats; repeat += 1) {
      for (const photo of lane) copy.append(thumbnail(photo.thumbnail));
    }
    track.append(copy, copy.cloneNode(true));
    track.style.setProperty("--film-duration", `${Math.max(36, lane.length * repeats * (index === 0 ? 4 : 3.4))}s`);
    filmBands[index].hidden = false;
  }
  if ("IntersectionObserver" in window) {
    const filmVisibility = new IntersectionObserver((entries) => {
      for (const entry of entries) entry.target.classList.toggle("on-screen", entry.isIntersecting);
    });
    filmBands.forEach((band) => filmVisibility.observe(band));
  } else {
    filmBands.forEach((band) => band.classList.add("on-screen"));
  }

  filmToggle.addEventListener("click", () => {
    const paused = filmToggle.getAttribute("aria-pressed") !== "true";
    filmToggle.setAttribute("aria-pressed", String(paused));
    filmToggle.textContent = paused ? "Resume moving film" : "Pause moving film";
    filmBands.forEach((band) => band.classList.toggle("film-paused", paused));
  });

  const reel = id("photoReel");
  const viewer = id("photoViewer");
  const viewerImage = id("viewerImage");
  const play = id("reelPlay");
  const slides = document.createDocumentFragment();
  let current = 0;
  let autoPlay = false;
  let timer;

  function showPhoto(index) {
    current = (index + photos.length) % photos.length;
    viewerImage.src = photos[current].url;
    viewerImage.alt = `Photo ${current + 1} from ${photos[current].albumTitle}`;
  }

  function stopReel() {
    window.clearInterval(timer);
    timer = undefined;
  }

  function go(direction) {
    const card = reel.firstElementChild;
    const gap = Number.parseFloat(window.getComputedStyle(reel).columnGap) || 0;
    const end = reel.scrollWidth - reel.clientWidth;
    const currentScroll = reel.scrollLeft;
    if (direction > 0 && currentScroll >= end - 2) {
      reel.scrollTo({ left: 0, behavior: "instant" });
    } else if (direction < 0 && currentScroll <= 2) {
      reel.scrollTo({ left: end, behavior: "instant" });
    } else {
      reel.scrollBy({ left: direction * (card.offsetWidth + gap), behavior: motion.matches ? "instant" : "smooth" });
    }
  }

  function updateReel() {
    stopReel();
    if (autoPlay && !document.hidden && !viewer.open) {
      timer = window.setInterval(() => go(1), 3200);
    }
  }

  for (const [index, photo] of photos.entries()) {
    const card = element("button", "reel-card");
    card.type = "button";
    card.setAttribute("aria-label", `View photo ${index + 1} from ${photo.albumTitle}`);
    card.append(thumbnail(photo.thumbnail));
    card.addEventListener("click", () => {
      showPhoto(index);
      viewer.showModal();
      stopReel();
    });
    slides.append(card);
  }
  reel.append(slides);
  reel.hidden = false;
  id("galleryEmpty").hidden = true;
  id("reelControls").hidden = photos.length < 2;

  id("reelPrevious").addEventListener("click", () => { go(-1); updateReel(); });
  id("reelNext").addEventListener("click", () => { go(1); updateReel(); });
  play.addEventListener("click", () => {
    autoPlay = !autoPlay;
    play.textContent = autoPlay ? "Pause" : "Play";
    play.setAttribute("aria-label", autoPlay ? "Pause photo reel" : "Play photo reel");
    updateReel();
  });
  reel.addEventListener("mouseenter", stopReel);
  reel.addEventListener("mouseleave", updateReel);
  reel.addEventListener("focusin", stopReel);
  reel.addEventListener("focusout", (event) => {
    if (!reel.contains(event.relatedTarget)) updateReel();
  });
  document.addEventListener("visibilitychange", updateReel);
  viewer.addEventListener("close", updateReel);
  viewer.addEventListener("click", (event) => { if (event.target === viewer) viewer.close(); });
  viewer.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    showPhoto(current + (event.key === "ArrowRight" ? 1 : -1));
  });
  id("viewerPrevious").addEventListener("click", () => showPhoto(current - 1));
  id("viewerNext").addEventListener("click", () => showPhoto(current + 1));
})();
