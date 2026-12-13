window.mountFilmInstallation = function mountFilmInstallation(photos) {
  const stage = document.getElementById("filmInstallation");
  const canvas = document.getElementById("filmCanvas");
  const toggle = document.getElementById("filmToggle");
  const context = canvas.getContext("2d");
  if (!context || !photos.length) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const flange = new Image();
  const photoImages = new Map();
  let width = 0;
  let height = 0;
  let pageHeight = 0;
  let pageOffset = 0;
  let scrollTop = 0;
  let radius = 0;
  let tapeWidth = 0;
  let pitch = 0;
  let lens = 0;
  let topReel;
  let bottomReel;
  let points = [];
  let length = 0;
  let position = 0;
  let visible = true;
  let paused = reducedMotion.matches;
  let ticket = 0;
  let lastTime;

  const tau = Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t;
  const vector = (x, y, z = 0) => ({ x, y, z });
  const wrap = (value, count) => ((value % count) + count) % count;

  function project(point) {
    const scale = lens / (lens + point.z);
    return vector(width / 2 + (point.x - width / 2) * scale,
      height / 2 + (point.y - scrollTop - height / 2) * scale, point.z);
  }

  function curve(a, b, c, d, t) {
    const u = 1 - t;
    return vector(...["x", "y", "z"].map((axis) =>
      u ** 3 * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t ** 3 * d[axis]
    ));
  }

  function buildTrack() {
    const mobile = width < 650;
    radius = Math.min(width * (mobile ? .24 : .123), 205);
    tapeWidth = Math.min(width * (mobile ? .132 : .067), 110);
    pitch = tapeWidth * 1.5;
    lens = Math.max(width, height) * 1.9;
    const z = Math.min(width, height) * .15;
    const galleryTop = document.getElementById("gallery").offsetTop;
    const collectionsTop = document.getElementById("locations").offsetTop;
    const walkTop = document.getElementById("archive").offsetTop;
    const galleryExit = mix(galleryTop, collectionsTop, .73);
    const collectionExit = mix(collectionsTop, walkTop, .77);
    topReel = vector(width * .835, mobile ? 142 : 208, -z * .05);
    bottomReel = vector(width * (mobile ? .30 : .24), pageHeight - radius * 1.10, -z * .41);
    const start = vector(topReel.x + radius * .15, topReel.y + radius * .54, topReel.z);
    const upper = vector(width * .13, galleryExit, z * .55);
    const lower = vector(width * .88, collectionExit, z * .25);
    const end = vector(bottomReel.x + radius * .29, bottomReel.y - radius * .485, bottomReel.z);
    const sections = [
      [start, vector(width * .96, galleryTop * .94, -z * .22),
        vector(width * .14, mix(galleryTop, galleryExit, .12), z * .77), upper],
      [upper, vector(width * .11, mix(galleryExit, collectionExit, .28), z * .4),
        vector(width * .875, mix(galleryExit, collectionExit, .64), z * .82), lower],
      [lower, vector(width * .88, mix(collectionExit, end.y, .46), z * .22),
        vector(width * .31, end.y - radius * .58, -z * .31), end],
    ];
    points = [{ ...start, distance: 0 }];
    length = 0;
    for (const section of sections) {
      for (let step = 1; step <= 80; step += 1) {
        const next = curve(...section, step / 80);
        const last = points.at(-1);
        length += Math.hypot(next.x - last.x, next.y - last.y, next.z - last.z);
        points.push({ ...next, distance: length });
      }
    }
  }

  function sample(distance) {
    let lo = 0;
    let hi = points.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (points[mid].distance < distance) lo = mid;
      else hi = mid;
    }
    const a = points[lo];
    const b = points[hi];
    const t = (distance - a.distance) / (b.distance - a.distance);
    const span = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const twist = .39 * Math.sin(distance / length * tau * 1.5 + .25);
    return {
      center: vector(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t)),
      across: vector((a.y - b.y) / span * Math.cos(twist),
        (b.x - a.x) / span * Math.cos(twist), Math.sin(twist)),
    };
  }

  function edge(distance, fraction) {
    const { center, across } = sample(distance);
    const offset = fraction * tapeWidth;
    return project(vector(center.x + across.x * offset,
      center.y + across.y * offset, center.z + across.z * offset));
  }

  function trace(corners) {
    context.beginPath();
    context.moveTo(corners[0].x, corners[0].y);
    for (let index = 1; index < corners.length; index += 1) {
      context.lineTo(corners[index].x, corners[index].y);
    }
    context.closePath();
  }

  function solid(corners, color) {
    trace(corners);
    context.fillStyle = color;
    context.fill();
  }

  function region(start, end, left, right) {
    return [edge(start, left), edge(end, left), edge(end, right), edge(start, right)];
  }

  function textureTriangle(image, uv, destination) {
    const [a, b, c] = uv;
    const [p, q, r] = destination;
    const det = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (Math.abs(det) < .001) return;
    const dx = ((q.x - p.x) * (c.y - a.y) - (r.x - p.x) * (b.y - a.y)) / det;
    const dy = ((q.y - p.y) * (c.y - a.y) - (r.y - p.y) * (b.y - a.y)) / det;
    const ex = ((r.x - p.x) * (b.x - a.x) - (q.x - p.x) * (c.x - a.x)) / det;
    const ey = ((r.y - p.y) * (b.x - a.x) - (q.y - p.y) * (c.x - a.x)) / det;
    context.save();
    trace(destination);
    context.clip();
    context.transform(dx, dy, ex, ey, p.x - dx * a.x - ex * a.y, p.y - dy * a.x - ey * a.y);
    context.drawImage(image, 0, 0);
    context.restore();
  }

  function photoAt(index) {
    const key = wrap(index, photos.length);
    if (!photoImages.has(key)) {
      const image = new Image();
      image.decoding = "async";
      image.addEventListener("load", requestPaint, { once: true });
      image.src = photos[key].thumbnail;
      photoImages.set(key, image);
      if (photoImages.size > 48) photoImages.delete(photoImages.keys().next().value);
    }
    return photoImages.get(key);
  }

  function filmFrame(frame, begin, end) {
    const ribbon = region(begin, end, -.5, .5);
    solid(ribbon, "#35251b");
    solid(region(begin, end, -.5, -.47), "#cca26d");
    solid(region(begin, end, .47, .5), "#896243");
    solid(region(begin, end, -.44, -.38), "#9b714d");
    solid(region(begin, end, .38, .44), "#9b714d");

    for (let slot = 0; slot < 6; slot += 1) {
      const start = Math.max(begin, frame.origin + pitch * (.035 + slot * .16));
      const finish = Math.min(end, frame.origin + pitch * (.105 + slot * .16));
      if (finish <= start) continue;
      solid(region(start, finish, -.48, -.365), "#171311");
      solid(region(start, finish, .365, .48), "#171311");
    }

    const start = Math.max(begin, frame.origin + pitch * .045);
    const finish = Math.min(end, frame.origin + pitch * .955);
    if (finish - start < .1) return;
    const image = photoAt(frame.index);
    if (!image.naturalWidth) {
      solid(region(start, finish, -.355, .355), "#916441");
      return;
    }

    const ratio = pitch * .91 / (tapeWidth * .71);
    const cropW = Math.min(image.naturalWidth, image.naturalHeight * ratio);
    const cropH = cropW / ratio;
    const imageLeft = (image.naturalWidth - cropW) / 2;
    const imageTop = (image.naturalHeight - cropH) / 2;
    const sourceX = (distance) => imageLeft + cropW * ((distance - frame.origin) / pitch - .045) / .91;
    const corners = region(start, finish, -.355, .355);
    const a = vector(sourceX(start), imageTop);
    const b = vector(sourceX(finish), imageTop);
    const c = vector(sourceX(finish), imageTop + cropH);
    const d = vector(sourceX(start), imageTop + cropH);
    textureTriangle(image, [a, b, c], corners.slice(0, 3));
    textureTriangle(image, [a, c, d], [corners[0], corners[2], corners[3]]);
    solid(corners, "#a1603426");
  }

  function wheel(center, mirror) {
    if (!flange.naturalWidth || Math.abs(center.y - scrollTop - height / 2) > height / 2 + radius * 1.2) return;
    const point = project(center);
    const scale = lens / (lens + center.z);
    const size = radius * scale;
    context.save();
    context.translate(point.x, point.y);
    if (mirror) context.scale(-1, 1);
    context.shadowColor = "#070604b0";
    context.shadowBlur = size * .18;
    context.shadowOffsetY = size * .085;
    context.drawImage(flange, -size, -size, size * 2, size * 2);
    context.restore();
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    const frames = [];
    const first = Math.floor(-position / pitch);
    for (let index = first; ; index += 1) {
      const origin = index * pitch + position;
      if (origin >= length) break;
      const start = Math.max(0, origin);
      const end = Math.min(length, origin + pitch);
      if (end - start <= .05) continue;
      const center = sample((start + end) / 2).center;
      if (center.y < scrollTop - tapeWidth * 2) continue;
      if (center.y > scrollTop + height + tapeWidth * 2) break;
      frames.push({ index, origin, start, end, depth: center.z });
    }
    frames.sort((a, b) => b.depth - a.depth);
    for (const frame of frames) {
      const pieces = Math.ceil((frame.end - frame.start) / (pitch / 5));
      for (let piece = 0; piece < pieces; piece += 1) {
        filmFrame(frame, mix(frame.start, frame.end, piece / pieces), mix(frame.start, frame.end, (piece + 1) / pieces));
      }
    }
    wheel(topReel, false);
    wheel(bottomReel, true);
  }

  function running() {
    return visible && !paused && !document.hidden;
  }

  function tick(time) {
    ticket = 0;
    if (!width || !height || !visible) return;
    if (running()) {
      if (lastTime !== undefined) {
        position += Math.min(34, time - lastTime) * Math.min(.072, pitch / 1900);
      }
      lastTime = time;
    } else {
      lastTime = undefined;
    }
    scrollTop = window.scrollY - pageOffset;
    draw();
    if (running()) requestPaint();
  }

  function requestPaint() {
    if (!ticket && visible) ticket = window.requestAnimationFrame(tick);
  }

  function resize() {
    width = stage.clientWidth;
    height = canvas.clientHeight;
    pageHeight = stage.clientHeight;
    pageOffset = stage.getBoundingClientRect().top + window.scrollY;
    if (!width || !height || !pageHeight) return;
    const scale = Math.min(window.devicePixelRatio || 1, 1.65);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    buildTrack();
    requestPaint();
  }

  function updatePause() {
    toggle.textContent = paused ? "Play film" : "Pause film";
    toggle.setAttribute("aria-pressed", String(paused));
    if (paused) lastTime = undefined;
    requestPaint();
  }

  stage.hidden = false;
  resize();
  const dimensions = new ResizeObserver(resize);
  dimensions.observe(stage);
  dimensions.observe(canvas);
  window.addEventListener("scroll", requestPaint, { passive: true });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) lastTime = undefined;
    requestPaint();
  }).observe(stage);
  toggle.addEventListener("click", () => { paused = !paused; updatePause(); });
  reducedMotion.addEventListener("change", () => { paused = reducedMotion.matches; updatePause(); });
  document.addEventListener("visibilitychange", () => {
    lastTime = undefined;
    requestPaint();
  });
  flange.addEventListener("load", requestPaint, { once: true });
  flange.src = "reel-studio.png";
  updatePause();
};
