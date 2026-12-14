(() => {
  const albums = (window.cloudinaryAlbums || []).filter((album) => album.photos.length);
  if (!albums.length) return;

  const section = document.getElementById("photoTimeline");
  const track = document.getElementById("timelineTrack");
  const ruler = document.getElementById("timelinePosition");
  const previous = document.getElementById("timelinePrev");
  const next = document.getElementById("timelineNext");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let active = 0;
  let scrollFrame = 0;

  const cards = albums.map((album) => {
    const photo = album.photos[1] || album.photos[0];
    const link = document.createElement("a");
    link.className = "timeline-print";
    link.href = "collection.html?" + new URLSearchParams({ collection: album.id });
    const image = document.createElement("img");
    image.src = photo.thumbnail;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    const label = document.createElement("span");
    label.textContent = album.title;
    link.append(image, label);
    track.append(link);
    return link;
  });

  function highlight(index) {
    active = index;
    cards.forEach((card, position) => {
      card.classList.toggle("is-active", position === index);
      card.style.setProperty("--angle", position < index ? "34deg" : "-34deg");
    });
    ruler.value = index;
    ruler.setAttribute("aria-valuetext", albums[index].title);
    previous.disabled = index === 0;
    next.disabled = index === cards.length - 1;
  }

  function center(index, smooth) {
    const destination = Math.max(0, Math.min(cards.length - 1, index));
    const card = cards[destination];
    const trackBounds = track.getBoundingClientRect();
    const cardBounds = card.getBoundingClientRect();
    track.scrollTo({
      left: track.scrollLeft + cardBounds.left - trackBounds.left
        + (cardBounds.width - trackBounds.width) / 2,
      behavior: smooth && !reducedMotion.matches ? "smooth" : "instant",
    });
    highlight(destination);
  }

  track.addEventListener("scroll", () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      const bounds = track.getBoundingClientRect();
      const midpoint = (bounds.left + bounds.right) / 2;
      let nearest = active;
      let smallest = Infinity;
      cards.forEach((card, index) => {
        const rect = card.getBoundingClientRect();
        const distance = Math.abs((rect.left + rect.right) / 2 - midpoint);
        if (distance < smallest) {
          smallest = distance;
          nearest = index;
        }
      });
      if (nearest !== active) highlight(nearest);
    });
  }, { passive: true });

  ruler.max = cards.length - 1;
  ruler.disabled = cards.length === 1;
  ruler.addEventListener("input", () => center(Number(ruler.value), false));
  previous.addEventListener("click", () => center(active - 1, true));
  next.addEventListener("click", () => center(active + 1, true));
  track.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    center(active + (event.key === "ArrowRight" ? 1 : -1), true);
  });

  section.hidden = false;
  center(Math.min(2, cards.length - 1), false);
})();
