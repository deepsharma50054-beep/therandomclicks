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
      height / 2 + (point.y - height / 2) * scale, point.z);
  }

  function curve(a, b, c, d, t) {
    const u = 1 - t;
    return vector(...["x", "y", "z"].map((axis) =>
      u ** 3 * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t ** 3 * d[axis]
    ));
  }

  function buildTrack() {
    radius = Math.min(width * .153, height * .15, 160);
    tapeWidth = Math.min(width * .123, height * .125, 112);
    pitch = tapeWidth * 1.46;
    lens = Math.max(width, height) * 1.08;
    const z = Math.min(width, height) * .22;
    topReel = vector(width * .173, height * .188, -z * .15);
    bottomReel = vector(width * .818, height * .807, -z * .51);
    const start = vector(topReel.x + radius * .32, topReel.y - radius * .32, topReel.z);
    const upper = vector(width * .812, height * .281, z * .81);
    const lower = vector(width * .216, height * .719, -z * .66);
    const end = vector(bottomReel.x - radius * .32, bottomReel.y + radius * .13, bottomReel.z);
    const sections = [
      [start, vector(width * .43, height * .136, -z * .26), vector(width * .93, height * .135, z), upper],
      [upper, vector(width * .68, height * .426, z * .60), vector(width * .10, height * .555, -z * .48), lower],
      [lower, vector(width * .32, height * .884, -z * .76), vector(width * .60, height * .853, z * .10), end],
    ];
    points = [{ ...start, distance: 0 }];
    length = 0;
    for (const section of sections) {
      for (let step = 1; step <= 45; step += 1) {
        const next = curve(...section, step / 45);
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
    const twist = .52 * Math.sin(distance / length * tau + .25);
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
    solid(ribbon, "#4c321e");
    solid(region(begin, end, -.44, -.38), "#ae8152");
    solid(region(begin, end, .38, .44), "#ae8152");

    for (let slot = 0; slot < 6; slot += 1) {
      const start = Math.max(begin, frame.origin + pitch * (.035 + slot * .16));
      const finish = Math.min(end, frame.origin + pitch * (.105 + slot * .16));
      if (finish <= start) continue;
      solid(region(start, finish, -.48, -.365), "#14100d");
      solid(region(start, finish, .365, .48), "#14100d");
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
    solid(corners, "#9e632821");
  }

  function disc(center, size, tilt, spin, back) {
    const pivot = project(center);
    const horizontal = project(vector(center.x + size * .84, center.y, center.z + size * tilt));
    const vertical = project(vector(center.x, center.y + size, center.z + size * .16));
    context.save();
    context.transform(horizontal.x - pivot.x, horizontal.y - pivot.y,
      vertical.x - pivot.x, vertical.y - pivot.y, pivot.x, pivot.y);
    const gradient = context.createRadialGradient(-.22, -.25, .07, 0, 0, .97);
    gradient.addColorStop(0, back ? "#4e311c" : "#b38e67");
    gradient.addColorStop(.72, "#4e3426");
    gradient.addColorStop(1, "#b78b58");
    context.beginPath();
    context.arc(0, 0, .93, 0, tau);
    context.fillStyle = gradient;
    context.fill();
    context.lineWidth = .017;
    context.strokeStyle = "#e7c48d";
    context.stroke();

    if (!back) {
      for (let ring = .33; ring < .87; ring += .025) {
        context.beginPath();
        context.arc(0, 0, ring, 0, tau);
        context.strokeStyle = ring % .05 < .025 ? "#23191285" : "#c7955d4d";
        context.lineWidth = .009;
        context.stroke();
      }
    }
    context.rotate(spin);
    if (flange.naturalWidth) {
      context.globalAlpha = back ? .46 : 1;
      context.drawImage(flange, -1, -1, 2, 2);
    } else {
      context.strokeStyle = "#b88e5f";
      context.lineWidth = .075;
      for (let spoke = 0; spoke < 6; spoke += 1) {
        context.rotate(tau / 6);
        context.beginPath();
        context.moveTo(.12, 0);
        context.lineTo(.87, 0);
        context.stroke();
      }
    }
    context.restore();
  }

  function wheel(center, tilt, direction, front) {
    const spin = position / (radius * .73) * direction;
    if (front) {
      disc(center, radius, tilt, spin, false);
      return;
    }
    for (let layer = 4; layer >= 1; layer -= 1) {
      disc(vector(center.x - layer * radius * tilt * .085, center.y + layer * radius * .047,
        center.z + layer * radius * .045), radius, tilt, spin, true);
    }
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    wheel(topReel, -.55, -1, false);
    wheel(bottomReel, .50, 1, false);
    const frames = [];
    const first = Math.floor(position / pitch);
    for (let index = first; ; index += 1) {
      const origin = index * pitch - position;
      if (origin >= length) break;
      const start = Math.max(0, origin);
      const end = Math.min(length, origin + pitch);
      if (end - start > .05) frames.push({ index, origin, start, end, depth: sample((start + end) / 2).center.z });
    }
    frames.sort((a, b) => b.depth - a.depth);
    for (const frame of frames) {
      const pieces = Math.ceil((frame.end - frame.start) / (pitch / 5));
      for (let piece = 0; piece < pieces; piece += 1) {
        filmFrame(frame, mix(frame.start, frame.end, piece / pieces), mix(frame.start, frame.end, (piece + 1) / pieces));
      }
    }
    wheel(topReel, -.55, -1, true);
    wheel(bottomReel, .50, 1, true);
  }

  function running() {
    return visible && !paused && !document.hidden;
  }

  function tick(time) {
    ticket = 0;
    if (!width || !height || !visible) return;
    if (running()) {
      if (lastTime !== undefined) {
        position = wrap(position + Math.min(34, time - lastTime) * Math.min(.072, pitch / 1900), pitch * photos.length);
      }
      lastTime = time;
    } else {
      lastTime = undefined;
    }
    draw();
    if (running()) requestPaint();
  }

  function requestPaint() {
    if (!ticket && visible) ticket = window.requestAnimationFrame(tick);
  }

  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (!width || !height) return;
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
  new ResizeObserver(resize).observe(stage);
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
  flange.src = "reel-brass.png";
  updatePause();
};
