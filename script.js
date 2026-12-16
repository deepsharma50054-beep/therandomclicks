const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");

if (menuToggle && navLinks) {
  const links = [...navLinks.querySelectorAll("a")];
  function setMenu(open) {
    navLinks.classList.toggle("show", open);
    menuToggle.setAttribute("aria-expanded", String(open));
    if (open) links[0].focus({ preventScroll: true });
  }

  menuToggle.addEventListener("click", () => setMenu(!navLinks.classList.contains("show")));
  navLinks.addEventListener("click", () => setMenu(false));
  document.addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".navbar")) setMenu(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && navLinks.classList.contains("show")) {
      setMenu(false);
      menuToggle.focus();
    }
  });
  matchMedia("(max-width: 860px)").addEventListener("change", () => setMenu(false));

  const sections = links.filter(link => link.hash).map(link => ({
    link, section: document.getElementById(link.hash.slice(1))
  })).filter(item => item.section);
  function updateCurrentSection() {
    const current = sections.find(({ section }) => {
      const rect = section.getBoundingClientRect();
      return rect.top <= innerHeight * .35 && rect.bottom > innerHeight * .35;
    });
    for (const { link } of sections) {
      const selected = current ? current.link === link : link.hash === "#gallery";
      if (link.classList.contains("active") === selected && link.hasAttribute("aria-current") === selected) continue;
      link.classList.toggle("active", selected);
      if (selected) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }
  let menuFrame = 0;
  window.addEventListener("scroll", () => {
    if (menuFrame) return;
    menuFrame = requestAnimationFrame(() => {
      menuFrame = 0;
      updateCurrentSection();
    });
  }, { passive: true });
  updateCurrentSection();
}

const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("active");
    }
  });
}, { threshold: 0.12 });

document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

const searchField = document.getElementById("gallerySearchField");
const categorySelect = document.getElementById("galleryCategorySelect");
const collectionSelect = document.getElementById("galleryCollectionSelect");
const searchButton = document.getElementById("gallerySearchButton");
const galleryGrid = document.getElementById("galleryGrid");
const emptyState = document.getElementById("galleryEmptyState");
const filterChips = document.querySelectorAll(".filter-chip");
const galleryCards = Array.from(document.querySelectorAll(".art-card"));

const syncActiveChip = (value) => {
  filterChips.forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.filter === value);
  });
};

const applyHomepageCategoryFilter = (selectedCategory) => {
  let visibleCount = 0;

  galleryCards.forEach((card) => {
    const category = card.dataset.category || "";
    const isVisible = selectedCategory === "all" || category === selectedCategory;

    card.classList.toggle("is-hidden", !isVisible);
    if (isVisible) visibleCount += 1;
  });

  if (galleryGrid) {
    galleryGrid.setAttribute("aria-live", "polite");
  }

  if (emptyState) {
    emptyState.hidden = visibleCount !== 0;
  }
};

const openSearchResultsPage = () => {
  const params = new URLSearchParams();
  const query = searchField?.value.trim() || "";
  const category = categorySelect?.value || "all";
  const collection = collectionSelect?.value || "all";

  if (query) {
    params.set("q", query);
  }
  if (category !== "all") {
    params.set("category", category);
  }
  if (collection !== "all") {
    params.set("collection", collection);
  }

  const target = params.toString() ? `search.html?${params.toString()}` : "search.html";
  window.location.href = target;
};

filterChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const nextFilter = chip.dataset.filter || "all";
    syncActiveChip(nextFilter);
    applyHomepageCategoryFilter(nextFilter);
  });
});

if (searchButton) {
  searchButton.addEventListener("click", openSearchResultsPage);
}

if (searchField) {
  searchField.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      openSearchResultsPage();
    }
  });
}

if (categorySelect) {
  categorySelect.addEventListener("change", () => syncActiveChip(categorySelect.value));
}

applyHomepageCategoryFilter("all");

const imageSlider = document.getElementById("imageSlider");
const filmTrack = document.getElementById("filmTrack");

if (filmTrack?.children.length > 1) {
  const reel = imageSlider.closest(".reel-scroll");
  const sticky = reel.querySelector(".reel-sticky");
  const screenLayers = [...reel.querySelectorAll(".reel-camera-screen img")];
  const photos = [...filmTrack.children];
  const featuredCount = Math.min(24, photos.length);
  const frames = Array.from({ length: featuredCount }, (_, index) =>
    photos[Math.floor(index * photos.length / featuredCount)]);
  const featured = new Set(frames);
  const screenSources = frames.map((frame) => frame.querySelector("img").src);
  const wrapFrames = frames.length >= 18;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const angleStep = .56;
  let position = 0;
  let target = 0;
  let request = 0;
  let lastTime = 0;
  let radius = 0;
  let pitch = 0;
  let stageWidth = 0;
  let stageHeight = 0;
  const canvas = imageSlider.querySelector(".reel-ribbon");
  const drawRibbon = typeof createFilmRibbon === "function"
    ? createFilmRibbon(canvas, screenSources, () => { if (!motion.matches) paint(); })
    : null;

  function projectFilmPoint(distance, edge) {
    const angle = distance * angleStep;
    const slope = radius * angleStep;
    const cross = edge * radius * .43 / Math.hypot(slope, pitch);
    const x = pitch * distance + cross * slope;
    const y = Math.sin(angle) * radius - cross * pitch * Math.cos(angle);
    const z = (Math.cos(angle) - 1) * radius + cross * pitch * Math.sin(angle);
    const scale = 1 / (1 - z / 850);
    return `${stageWidth / 2 + x * scale}px ${stageHeight / 2 + y * scale}px`;
  }

  function paint() {
    const active = Math.round(position);
    const lower = Math.floor(position);
    const upper = Math.min(lower + 1, frames.length - 1);
    const blend = Math.max(0, Math.min(1, (position - lower - .3) / .4));
    // Alternate which image sits on top so a frame stays loaded across its boundary.
    const upperLayer = upper % 2;
    for (const index of [lower, upper]) {
      const layer = screenLayers[index % 2];
      const src = screenSources[index];
      if (layer.src !== src) layer.src = src;
    }
    screenLayers[upperLayer].style.zIndex = 1;
    screenLayers[upperLayer].style.opacity = upper === lower ? 1 : blend;
    screenLayers[1 - upperLayer].style.zIndex = 0;
    screenLayers[1 - upperLayer].style.opacity = 1;
    drawRibbon?.(position, radius, pitch, radius * .86, stageWidth, stageHeight);
    frames.forEach((frame, index) => {
      let offset = index - position;
      if (wrapFrames) {
        offset -= Math.round(offset / frames.length) * frames.length;
      }
      frame.hidden = Math.abs(offset) > 12;
      frame.tabIndex = index === active ? 0 : -1;
      if (frame.hidden) return;

      const angle = offset * angleStep;
      const face = Math.cos(angle);
      if (drawRibbon) {
        const outline = [];
        for (let sample = 0; sample <= 4; sample++) {
          outline.push(projectFilmPoint(offset - .5 + sample / 4, -1));
        }
        for (let sample = 4; sample >= 0; sample--) {
          outline.push(projectFilmPoint(offset - .5 + sample / 4, 1));
        }
        frame.style.clipPath = `polygon(${outline.join(",")})`;
        frame.style.zIndex = Math.round((face + 1) * 100);
        return;
      }

      const x = offset * pitch;
      const y = Math.sin(angle) * radius;
      const z = (face - 1) * radius;
      const tilt = Math.atan2(pitch, radius * angleStep);
      frame.style.transform = `translate3d(${x}px,${y}px,${z}px) translate(-50%,-50%) rotateX(${-angle}rad) rotateZ(${-tilt}rad)`;
      frame.style.setProperty("--film-light", .56 + .44 * Math.max(0, face));
    });
  }

  function bounds() {
    return {
      start: reel.getBoundingClientRect().top + window.scrollY - parseFloat(getComputedStyle(sticky).top),
      distance: Math.max(1, reel.offsetHeight - sticky.offsetHeight),
    };
  }

  function animate(time) {
    request = 0;
    if (motion.matches) return;
    const elapsed = lastTime ? Math.min(50, time - lastTime) : 16;
    lastTime = time;
    position += (target - position) * (1 - Math.exp(-elapsed / 70));
    if (Math.abs(target - position) < .003) position = target;
    paint();
    if (position !== target) request = requestAnimationFrame(animate);
    else lastTime = 0;
  }

  function update() {
    if (motion.matches) return;
    const { start, distance } = bounds();
    const progress = Math.max(0, Math.min(1, (window.scrollY - start) / distance));
    target = progress * (frames.length - 1);
    if (!request && target !== position) request = requestAnimationFrame(animate);
  }

  function resize() {
    if (motion.matches) return;
    stageWidth = imageSlider.clientWidth;
    stageHeight = imageSlider.clientHeight;
    if (!stageWidth || !stageHeight) return;
    radius = Math.min(stageHeight * .45, stageWidth * .48);
    pitch = Math.max(radius * .24, stageWidth * .065);
    imageSlider.style.setProperty("--spiral-frame", `${radius * .86}px`);
    imageSlider.style.setProperty("--spiral-frame-height", `${Math.hypot(radius * angleStep, pitch) * 1.03}px`);
    update();
    paint();
  }

  function configure() {
    reel.classList.toggle("is-scroll-reel", !motion.matches);
    reel.classList.toggle("has-film-mesh", Boolean(drawRibbon) && !motion.matches);
    canvas.hidden = !drawRibbon || motion.matches;
    filmTrack.tabIndex = motion.matches ? 0 : -1;
    photos.forEach((photo) => {
      photo.hidden = !motion.matches && !featured.has(photo);
      if (motion.matches) {
        photo.removeAttribute("tabindex");
        photo.style.removeProperty("transform");
        photo.style.removeProperty("clip-path");
        photo.style.removeProperty("z-index");
      }
    });
    resize();
  }

  motion.addEventListener("change", configure);
  window.addEventListener("scroll", update, { passive: true });
  const header = document.querySelector(".navbar")?.closest("header");
  if (header) {
    const measureHeader = () => {
      sticky.style.setProperty("--reel-header-height", `${header.getBoundingClientRect().height}px`);
      update();
    };
    new ResizeObserver(measureHeader).observe(header);
    measureHeader();
  }
  new ResizeObserver(resize).observe(imageSlider);
  configure();
}
