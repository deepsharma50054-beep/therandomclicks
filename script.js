const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");

if (menuToggle) {
  menuToggle.addEventListener("click", () => {
    navLinks.classList.toggle("show");
  });
}

document.querySelectorAll(".nav-links a").forEach((link) => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("show");
  });
});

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
const sliderPrev = document.getElementById("sliderPrev");
const sliderNext = document.getElementById("sliderNext");

const sliderPause = document.getElementById("sliderPause");

if (imageSlider && filmTrack && sliderPrev && sliderNext && sliderPause && filmTrack.children.length > 1) {
  const originals = [...filmTrack.children];
  const fillTrack = () => {
    while (filmTrack.scrollWidth < imageSlider.clientWidth + frameWidth()) {
      for (const slide of originals) {
        const copy = slide.cloneNode(true);
        copy.tabIndex = -1;
        copy.setAttribute("aria-hidden", "true");
        filmTrack.append(copy);
      }
    }
  };

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reducedMotion.matches;
  let visible = false;
  let hovered = false;
  let offset = 0;
  let previousTime = 0;
  let frameRequest = 0;
  let move = null;
  let entrancePending = !reducedMotion.matches;
  let development = [];

  function finishEntrance() {
    entrancePending = false;
    development.forEach((animation) => animation.cancel());
    development = [];
    schedule();
  }

  function developFilm() {
    if (!entrancePending || development.length) return;
    const frames = originals.slice(0, 3).map((slide) => slide.querySelector("img")).filter(Boolean);
    development = frames.map((photo, index) => photo.animate([
      { filter: "brightness(.32) contrast(.65) sepia(.35) saturate(.2)" },
      { filter: "brightness(.8) contrast(.85) sepia(.18) saturate(.65)", offset: .56 },
      { filter: "saturate(.96) contrast(1.03)" },
    ], {
      duration: 880,
      delay: index * 230,
      fill: "backwards",
      easing: "cubic-bezier(.24,.7,.25,1)",
    }));
    development.push(imageSlider.animate([
      { boxShadow: "0 12px 32px #e9a13c00" },
      { boxShadow: "0 12px 50px #e9a13c6b", offset: .34 },
      { boxShadow: "0 1px 2px #16100c75, 0 24px 42px -16px #16100c85" },
    ], { duration: 1420, easing: "ease-in-out" }));
    Promise.allSettled(development.map((animation) => animation.finished)).then(() => {
      if (entrancePending) finishEntrance();
    });
  }

  const frameWidth = () => filmTrack.firstElementChild.offsetWidth;

  // Recycle a frame only after it passes beyond the visible edge.
  const render = () => {
    const width = frameWidth();
    if (!width) return;
    while (offset >= width) {
      filmTrack.append(filmTrack.firstElementChild);
      offset -= width;
    }
    while (offset < 0) {
      filmTrack.prepend(filmTrack.lastElementChild);
      offset += width;
    }
    filmTrack.style.transform = `translate3d(${-offset}px, 0, 0)`;
  };

  const playing = () => visible && !entrancePending && !paused && !hovered && !document.hidden &&
    !imageSlider.contains(document.activeElement);

  const schedule = () => {
    if (!frameRequest && (move || playing())) {
      previousTime = 0;
      frameRequest = requestAnimationFrame(tick);
    }
  };

  function tick(time) {
    frameRequest = 0;
    const elapsed = previousTime ? Math.min(time - previousTime, 50) : 0;
    previousTime = time;
    if (move) {
      move.elapsed = Math.min(move.elapsed + elapsed, 540);
      const progress = 1 - (1 - move.elapsed / 540) ** 3;
      offset += (progress - move.progress) * move.distance;
      move.progress = progress;
      if (move.elapsed === 540) move = null;
    } else if (playing()) {
      offset += elapsed * 0.042;
    }
    render();
    if (move || playing()) frameRequest = requestAnimationFrame(tick);
  }

  const step = (direction) => {
    if (entrancePending) finishEntrance();
    const distance = frameWidth() * direction - offset;
    if (reducedMotion.matches) {
      offset += distance;
      render();
    } else {
      move = { distance, elapsed: 0, progress: 0 };
      schedule();
    }
  };

  const updatePauseButton = () => {
    sliderPause.textContent = paused ? "Play" : "Pause";
  };
  sliderPause.hidden = false;
  updatePauseButton();
  sliderPause.addEventListener("click", () => {
    paused = !paused;
    updatePauseButton();
    schedule();
  });
  reducedMotion.addEventListener("change", (event) => {
    paused = event.matches;
    if (event.matches && entrancePending) finishEntrance();
    updatePauseButton();
    schedule();
  });
  sliderPrev.addEventListener("click", () => step(-1));
  sliderNext.addEventListener("click", () => step(1));
  imageSlider.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") hovered = true;
  });
  imageSlider.addEventListener("pointerleave", () => {
    hovered = false;
    schedule();
  });
  imageSlider.addEventListener("focusin", (event) => {
    const card = event.target.closest(".slide-card");
    if (!card) return;
    const viewport = imageSlider.getBoundingClientRect();
    const bounds = card.getBoundingClientRect();
    if (bounds.left < viewport.left || bounds.right > viewport.right) {
      move = null;
      offset = card.offsetLeft;
      render();
      imageSlider.scrollLeft = 0;
    }
  });
  imageSlider.addEventListener("focusout", () => queueMicrotask(schedule));
  document.addEventListener("visibilitychange", schedule);
  new ResizeObserver(() => {
    if (!frameWidth()) return;
    fillTrack();
    render();
  }).observe(imageSlider);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && entrancePending) developFilm();
    schedule();
  }).observe(imageSlider);
}
