function createShuffleScene(grid) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { antialias: true, alpha: true });
  if (!gl) return null;

  const vertex = `
    attribute vec2 aUv;
    uniform vec2 uViewport;
    uniform vec4 uPanel;
    uniform mediump float uReflection;
    varying vec2 vUv;
    void main() {
      float angle = uPanel.x;
      float side = (aUv.x - 0.5) * uPanel.z;
      float x = sin(angle) * uPanel.y + cos(angle) * side;
      float z = (cos(angle) - 1.0) * uPanel.y - sin(angle) * side;
      float y = (aUv.y - 0.5) * uPanel.w - uPanel.w * 0.15;
      if (uReflection > 0.0) y = uPanel.w * 0.76 - y;
      float perspective = 1.0 - z / (uViewport.x * 0.84);
      gl_Position = vec4(2.0 * x / uViewport.x, -2.0 * y / uViewport.y,
                         -z / (uViewport.x * 1.8), perspective);
      vUv = aUv;
    }`;
  const fragment = `
    precision mediump float;
    uniform sampler2D uPhoto;
    uniform float uLight;
    uniform float uReflection;
    varying vec2 vUv;
    void main() {
      float rim = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
      vec3 color = texture2D(uPhoto, vUv).rgb * uLight;
      color = mix(vec3(0.21, 0.20, 0.19), color, smoothstep(0.002, 0.008, rim));
      float alpha = uReflection > 0.0 ? pow(vUv.y, 4.5) * 0.16 : 1.0;
      gl_FragColor = vec4(color * alpha, alpha);
    }`;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const uv = gl.getAttribLocation(program, "aUv");
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
  const viewport = gl.getUniformLocation(program, "uViewport");
  const panel = gl.getUniformLocation(program, "uPanel");
  const light = gl.getUniformLocation(program, "uLight");
  const reflection = gl.getUniformLocation(program, "uReflection");
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const tile = document.createElement("canvas");
  tile.width = 640;
  tile.height = 420;
  const ink = tile.getContext("2d");
  if (!ink) return null;

  const stage = document.createElement("div");
  stage.className = "shuffle-surface";
  stage.setAttribute("aria-hidden", "true");
  stage.append(canvas);
  grid.before(stage);

  let cards = [];
  let textures = [];
  let revision = 0;
  let rotation = 0;
  let target = 0;
  let request = 0;
  let drag = null;
  let suppressClick = false;
  let width = 0;
  let height = 0;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  function loadTexture(src, current) {
    return new Promise((resolve) => {
      const photo = new Image();
      photo.crossOrigin = "anonymous";
      photo.onload = () => {
        if (current !== revision) {
          resolve(null);
          return;
        }
        const scale = Math.min(tile.width / photo.naturalWidth, tile.height / photo.naturalHeight);
        const w = photo.naturalWidth * scale;
        const h = photo.naturalHeight * scale;
        ink.fillStyle = "#171617";
        ink.fillRect(0, 0, tile.width, tile.height);
        ink.drawImage(photo, (tile.width - w) / 2, (tile.height - h) / 2, w, h);
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tile);
        resolve(texture);
      };
      photo.onerror = () => resolve(null);
      photo.src = src;
    });
  }

  function paint() {
    request = 0;
    if (!textures.length || !grid.classList.contains("has-shuffle-scene")) return;
    const box = grid.getBoundingClientRect();
    width = box.width;
    height = box.height;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      gl.viewport(0, 0, pixelWidth, pixelHeight);
    }
    gl.uniform2f(viewport, width, height);
    rotation = motion.matches ? target : rotation + (target - rotation) * .14;
    if (Math.abs(target - rotation) < .001) rotation = target;
    const panelWidth = Math.min(width * (width < 620 ? .67 : .39), 540);
    const panelHeight = panelWidth * .65625;
    const radius = Math.min(width * .35, 465);
    const panels = textures.map((texture, index) => {
      const angle = rotation + index * Math.PI * 2 / textures.length;
      return { angle, texture, index, depth: Math.cos(angle) };
    }).sort((a, b) => a.depth - b.depth);

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.uniform1f(reflection, 1);
    panels.forEach(draw);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1f(reflection, 0);
    panels.forEach(draw);

    panels.forEach(({ angle, index }, depth) => {
      const card = cards[index];
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => {
        const side = (u - .5) * panelWidth;
        const x = Math.sin(angle) * radius + Math.cos(angle) * side;
        const z = (Math.cos(angle) - 1) * radius - Math.sin(angle) * side;
        const y = (v - .65) * panelHeight;
        const perspective = 1 / (1 - z / (width * .84));
        return `${width / 2 + x * perspective}px ${height / 2 + y * perspective}px`;
      });
      card.style.clipPath = `polygon(${corners.join(",")})`;
      card.style.zIndex = depth + 1;
    });
    if (rotation !== target) schedule();

    function draw(item) {
      gl.bindTexture(gl.TEXTURE_2D, item.texture);
      gl.uniform4f(panel, item.angle, radius, panelWidth, panelHeight);
      gl.uniform1f(light, .59 + .41 * Math.max(0, item.depth));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  function schedule() {
    if (!request) request = requestAnimationFrame(paint);
  }

  function reset() {
    grid.classList.remove("has-shuffle-scene");
    cards.forEach((card) => {
      card.style.removeProperty("clip-path");
      card.style.removeProperty("z-index");
    });
  }

  async function show(next, spin) {
    if (!next.length || gl.isContextLost()) return;
    const current = ++revision;
    const loaded = await Promise.all(next.map((card) => loadTexture(card.querySelector("img").src, current)));
    if (current !== revision || loaded.some((texture) => !texture)) {
      loaded.filter(Boolean).forEach((texture) => gl.deleteTexture(texture));
      if (current === revision) reset();
      return;
    }
    textures.forEach((texture) => gl.deleteTexture(texture));
    textures = loaded;
    cards = next;
    grid.classList.add("has-shuffle-scene");
    if (spin && !motion.matches) rotation = target - Math.PI * 1.25;
    schedule();
  }

  grid.addEventListener("pointerdown", (event) => {
    suppressClick = false;
    if (!grid.classList.contains("has-shuffle-scene") || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, start: target };
  });
  grid.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const delta = event.clientX - drag.x;
    if (!suppressClick && Math.abs(delta) < 7) return;
    if (!suppressClick) grid.setPointerCapture(event.pointerId);
    suppressClick = true;
    target = drag.start + delta * .008;
    schedule();
  });
  const release = () => {
    if (drag && suppressClick) {
      const step = Math.PI * 2 / Math.max(1, cards.length);
      target = Math.round(target / step) * step;
      schedule();
    }
    drag = null;
  };
  grid.addEventListener("pointerup", release);
  grid.addEventListener("pointercancel", release);
  grid.addEventListener("pointerleave", () => { if (drag && !suppressClick) release(); });
  grid.addEventListener("dragstart", (event) => {
    if (grid.classList.contains("has-shuffle-scene")) event.preventDefault();
  });
  grid.addEventListener("click", (event) => {
    if (suppressClick && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  grid.addEventListener("keydown", (event) => {
    if (!grid.classList.contains("has-shuffle-scene") || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    target += (event.key === "ArrowRight" ? -1 : 1) * Math.PI * 2 / cards.length;
    schedule();
  });
  grid.addEventListener("focusin", (event) => {
    const index = cards.indexOf(event.target);
    if (index < 0 || !event.target.matches(":focus-visible")) return;
    const angle = -index * Math.PI * 2 / cards.length;
    target = angle + Math.round((target - angle) / (2 * Math.PI)) * 2 * Math.PI;
    schedule();
  });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    reset();
  });
  new ResizeObserver(schedule).observe(grid);
  return { show };
}
