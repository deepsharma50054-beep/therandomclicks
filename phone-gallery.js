(() => {
  const section = document.querySelector(".profile-gallery");
  const albums = (window.cloudinaryAlbums || []).filter((album) => album.photos.length);
  if (!section || !albums.length) return;

  const stage = section.querySelector(".profile-studio");
  const floor = section.querySelector(".profile-floor");
  const photoBox = section.querySelector(".profile-photo-box");
  const flight = section.querySelector(".profile-flight");
  const device = section.querySelector(".profile-device");
  const positioner = section.querySelector(".profile-device-position");
  const display = section.querySelector(".profile-display-scroll");
  const grid = section.querySelector(".profile-photo-grid");
  const hint = section.querySelector(".profile-hint");
  const dialog = section.querySelector(".profile-lightbox");
  const detail = dialog.querySelector(".profile-detail");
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
    const runway = (section.offsetHeight - stage.offsetHeight) * .91;
    const progress = clamp((top - box.top) / Math.max(1, runway));
    const arrival = clamp((progress - .24) / .65);
    const phoneProgress = 1 - (1 - arrival) ** 3;
    device.style.opacity = phoneProgress;
    device.style.transform = `translateY(${(1 - phoneProgress) * 44}px) scale(${.77 + .23 * phoneProgress}) rotateY(${(1 - phoneProgress) * -16}deg)`;
    floor.style.opacity = String(1 - progress * .78);
    photoBox.style.setProperty("--box-opacity", String(1 - clamp((progress - .51) / .35)));
    setDocked(progress >= .955);
    if (docked) return;

    const { width, height, size, targets, tray } = shape;
    items.forEach(({ tile }, i) => {
      const scatter = Math.sin(i * 4.73);
      const startX = tray.x + scatter * size * .075;
      const startY = tray.y + i * size * .012;
      const pose = clamp((progress - .075 - i * .012) / .64);
      const ease = pose * pose * (3 - 2 * pose);
      const arc = Math.sin(Math.PI * pose);
      const target = targets[i];
      const sweep = Math.sin(pose * Math.PI * 2 + i * .34) * arc;
      const x = mix(startX, target.x, ease) + sweep * Math.min(75, width * .09);
      const y = mix(startY, target.y, ease) - arc * Math.min(height * .27, 190);
      const scale = mix(.88, target.size / size, ease);
      tile.style.transform = `translate3d(${x - size / 2}px,${y - size / 2}px,0) scale(${scale}) perspective(530px) rotateX(${mix(36, 0, ease)}deg) rotateZ(${scatter * 10 * (1 - ease) + arc * 22 * scatter}deg)`;
      tile.style.opacity = String(1 - clamp((pose - (target.clipped ? .72 : .92)) / (target.clipped ? .22 : .08)) * (target.clipped ? 1 : clamp((progress - .88) / .075)));
      tile.style.zIndex = String(25 - i + Math.round(arc * 22));
    });

    particles.forEach((particle, i) => {
      const t = clamp((progress - .18 - i * .013) / .50);
      const halo = Math.sin(t * Math.PI);
      const angle = i * 2.39 + t * 7;
      const radius = width * .38 * (1 - t) * (.45 + (i % 4) * .18);
      particle.style.opacity = String(halo * .68);
      particle.style.transform = `translate3d(${mix(tray.x, width / 2, t) + Math.cos(angle) * radius * .5}px,${mix(tray.y, height * .32, t) + Math.sin(angle) * radius * .23}px,0)`;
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
    const trayBounds = photoBox.getBoundingClientRect();
    const size = Math.round(Math.min(trayBounds.width * .71, 168));
    stage.style.setProperty("--tile-size", `${size}px`);
    const previousTransform = device.style.transform;
    const previousScroll = display.scrollTop;
    display.scrollTop = 0;
    device.style.transform = "none";
    const origin = stage.getBoundingClientRect();
    const boundary = display.getBoundingClientRect();
    const tray = {
      x: trayBounds.left + trayBounds.width * .50 - origin.left,
      y: trayBounds.top + trayBounds.height * .33 - origin.top,
    };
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
    shape = { width, height, size, targets, tray };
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
