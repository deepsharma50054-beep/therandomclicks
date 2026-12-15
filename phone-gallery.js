(() => {
  const section = document.querySelector(".profile-gallery");
  const albums = (window.cloudinaryAlbums || []).filter((album) => album.photos.length);
  if (!section || !albums.length) return;

  const stage = section.querySelector(".profile-studio");
  const floor = section.querySelector(".profile-floor");
  const flight = section.querySelector(".profile-flight");
  const device = section.querySelector(".profile-device");
  const positioner = section.querySelector(".profile-device-position");
  const display = section.querySelector(".profile-display-scroll");
  const grid = section.querySelector(".profile-photo-grid");
  const hint = section.querySelector(".profile-hint");
  const dialog = section.querySelector(".profile-lightbox");
  const detail = dialog.querySelector(".profile-detail");
  const message = dialog.querySelector(".profile-message");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const photos = [];
  const seen = new Set();
  for (let depth = 0; photos.length < 18 && albums.some((album) => album.photos.length > depth); depth++) {
    for (const album of albums) {
      const photo = album.photos[depth];
      if (!photo || seen.has(photo.id) || photos.length === 18) continue;
      seen.add(photo.id);
      photos.push({ ...photo, album });
    }
  }

  function showPhoto(photo) {
    message.hidden = true;
    detail.hidden = false;
    const image = detail.querySelector("img");
    image.src = photo.url || photo.thumbnail;
    image.alt = photo.title || photo.album.title;
    detail.querySelector("figcaption").textContent = photo.album.title;
    detail.querySelector("a").href = "collection.html?" + new URLSearchParams({ collection: photo.album.id });
    dialog.showModal();
  }

  function photoImage(photo) {
    const img = new Image();
    img.src = photo.thumbnail || photo.url;
    img.alt = "";
    img.decoding = "async";
    return img;
  }

  const items = photos.map((photo) => {
    const tile = document.createElement("span");
    tile.className = "profile-tile";
    tile.append(photoImage(photo));
    flight.append(tile);

    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", "View " + (photo.title || photo.album.title));
    button.append(photoImage(photo));
    button.addEventListener("click", () => showPhoto(photo));
    grid.append(button);
    return { tile, button };
  });

  const particles = Array.from({ length: 18 }, () => {
    const spark = document.createElement("i");
    spark.className = "profile-spark";
    flight.append(spark);
    return spark;
  });

  const highlights = section.querySelector(".profile-highlights");
  albums.slice(0, 4).forEach((album) => {
    const button = document.createElement("button");
    button.type = "button";
    button.append(photoImage(album.photos[0]), album.title);
    button.addEventListener("click", () => showPhoto({ ...album.photos[0], album }));
    highlights.append(button);
  });
  section.querySelector(".profile-post-count").textContent = photos.length;
  section.querySelector(".profile-album-count").textContent = albums.length;
  const follow = section.querySelector(".profile-follow");
  follow.addEventListener("click", () => {
    const pressed = follow.getAttribute("aria-pressed") === "true";
    follow.setAttribute("aria-pressed", String(!pressed));
    follow.textContent = pressed ? "Follow" : "Following";
  });
  section.querySelector(".profile-message-button").addEventListener("click", () => {
    detail.hidden = true;
    message.hidden = false;
    dialog.showModal();
  });
  message.querySelector("button").addEventListener("click", async () => {
    const input = message.querySelector("textarea");
    try {
      await navigator.clipboard.writeText(input.value);
      message.querySelector("[role=status]").textContent = "Draft copied.";
    } catch {
      input.select();
      message.querySelector("[role=status]").textContent = "Draft selected for copying.";
    }
  });
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });

  const clamp = (n) => Math.min(1, Math.max(0, n));
  const mix = (a, b, n) => a + (b - a) * n;
  let frame = 0;
  let docked = false;
  let shape;

  function setDocked(next) {
    if (next !== docked && !next) display.scrollTop = 0;
    docked = next;
    positioner.classList.toggle("is-docked", next);
    display.inert = !next;
    flight.hidden = next;
    hint.textContent = next ? "" : "Scroll to reveal the photo grid";
  }

  function paint() {
    frame = 0;
    if (!shape || motion.matches) return;
    const box = section.getBoundingClientRect();
    const top = parseFloat(getComputedStyle(stage).top);
    const runway = (section.offsetHeight - stage.offsetHeight) * .63;
    const progress = clamp((top - box.top) / Math.max(1, runway));
    const arrival = clamp((progress - .24) / .65);
    const phoneProgress = 1 - (1 - arrival) ** 3;
    device.style.opacity = phoneProgress;
    device.style.transform = `translateY(${(1 - phoneProgress) * 44}px) scale(${.77 + .23 * phoneProgress}) rotateY(${(1 - phoneProgress) * -16}deg)`;
    floor.style.opacity = String(1 - progress * .78);
    setDocked(progress >= .955);
    if (docked) return;

    const { width, height, size, columns, targets } = shape;
    const rows = Math.ceil(items.length / columns);
    items.forEach(({ tile }, i) => {
      const row = Math.floor(i / columns);
      const column = i % columns;
      const scatter = Math.sin(i * 4.73);
      const front = row / Math.max(1, rows - 1);
      const spread = .63 + .35 * front;
      const startX = width * (.5 + (((column + .5) / columns) - .5) * spread) + scatter * size * .13;
      const startY = height * (.38 + .49 * front) + Math.cos(i * 4.31) * size * .14;
      const pose = clamp((progress - .08 - i * .012) / .655);
      const ease = pose * pose * (3 - 2 * pose);
      const arc = Math.sin(Math.PI * pose);
      const orbit = (width < 650 ? width * .17 : Math.min(280, width * .22)) * arc;
      const spin = pose * Math.PI * 2 + i * .75;
      const target = targets[i];
      const x = mix(startX, target.x, ease) + Math.cos(spin) * orbit;
      const y = mix(startY, target.y, ease) - arc * height * .22 + Math.sin(spin) * orbit * .32;
      const scale = mix(.65 + front * .47, target.size / size, ease);
      tile.style.transform = `translate3d(${x - size / 2}px,${y - size / 2}px,0) scale(${scale}) perspective(530px) rotateX(${mix(55, 0, ease)}deg) rotateZ(${scatter * 21 * (1 - ease) + arc * 82 * scatter}deg)`;
      tile.style.opacity = String(1 - clamp((pose - (target.clipped ? .72 : .92)) / (target.clipped ? .22 : .08)) * (target.clipped ? 1 : clamp((progress - .88) / .075)));
      tile.style.zIndex = String(1 + Math.round(9 * arc + front * 4));
    });

    particles.forEach((particle, i) => {
      const t = clamp((progress - .18 - i * .013) / .50);
      const halo = Math.sin(t * Math.PI);
      const angle = i * 2.39 + t * 7;
      const radius = width * .38 * (1 - t) * (.45 + (i % 4) * .18);
      particle.style.opacity = String(halo * .68);
      particle.style.transform = `translate3d(${width / 2 + Math.cos(angle) * radius}px,${height * (.69 - .48 * t) + Math.sin(angle) * radius * .35}px,0)`;
    });
  }

  function schedule() {
    if (!frame && !motion.matches) frame = requestAnimationFrame(paint);
  }

  function resize() {
    const header = document.querySelector(".navbar")?.closest("header");
    section.style.setProperty("--studio-header", `${header?.offsetHeight || 88}px`);
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const columns = width < 650 ? 4 : 6;
    const size = Math.round(Math.min(width / (columns + .8), height * .21, 154));
    stage.style.setProperty("--tile-size", `${size}px`);
    const previousTransform = device.style.transform;
    const previousScroll = display.scrollTop;
    display.scrollTop = 0;
    device.style.transform = "none";
    const origin = stage.getBoundingClientRect();
    const boundary = display.getBoundingClientRect();
    const targets = items.map(({ button }) => {
      const rect = button.getBoundingClientRect();
      return {
        x: rect.left - origin.left + rect.width / 2,
        y: Math.min(rect.top + rect.height / 2, boundary.bottom - 12) - origin.top,
        size: rect.width,
        clipped: rect.bottom > boundary.bottom,
      };
    });
    device.style.transform = previousTransform;
    display.scrollTop = previousScroll;
    shape = { width, height, size, columns, targets };
    schedule();
  }

  function configure() {
    section.classList.toggle("is-scrubbing", !motion.matches);
    if (motion.matches) {
      setDocked(true);
      device.style.opacity = "1";
      device.style.transform = "none";
    }
    resize();
  }

  section.hidden = false;
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", resize, { passive: true });
  motion.addEventListener("change", configure);
  configure();
  if (location.hash === "#photoTimeline") section.scrollIntoView({ behavior: "instant" });
})();
