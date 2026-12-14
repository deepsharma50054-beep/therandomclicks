function createFilmRibbon(canvas, sources, repaint) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) return null;

  const vertex = `
    attribute vec3 aFilm;
    uniform vec2 uViewport;
    uniform vec4 uShape;
    uniform float uLoop;
    varying vec2 vUv;
    varying float vFrame;
    varying float vLight;
    void main() {
      float offset = aFilm.z - uShape.x;
      if (uLoop > 0.0) offset -= floor(offset / uLoop + 0.5) * uLoop;
      float s = offset + aFilm.x - 0.5;
      float angle = s * 0.56;
      float sine = sin(angle);
      float cosine = cos(angle);
      float radius = uShape.y;
      float pitch = uShape.z;
      vec3 across = normalize(vec3(radius * 0.56, -pitch * cosine, pitch * sine));
      vec3 p = vec3(pitch * s, radius * sine, radius * (cosine - 1.0));
      p += across * (aFilm.y - 0.5) * uShape.w;
      gl_Position = vec4(2.0 * p.x / uViewport.x, -2.0 * p.y / uViewport.y,
                         -p.z / 1400.0, 1.0 - p.z / 850.0);
      vUv = aFilm.xy;
      vFrame = aFilm.z;
      vLight = 0.68 + 0.30 * abs(cosine) + 0.05 * sine;
    }`;
  const fragment = `
    precision mediump float;
    uniform sampler2D uAtlas;
    varying vec2 vUv;
    varying float vFrame;
    varying float vLight;
    void main() {
      float rail = min(vUv.y, 1.0 - vUv.y);
      vec2 hole = abs(vec2(fract(vUv.x * 8.0) - 0.5, rail - 0.065));
      vec2 corner = max(hole - vec2(0.22, 0.018), 0.0);
      float opening = length(corner * vec2(0.14, 1.0));
      if (opening < 0.009) discard;
      vec3 color = vec3(0.075, 0.068, 0.063) * vLight;
      color += 0.065 * (1.0 - smoothstep(0.0, 0.011, rail));
      color += 0.14 * (1.0 - smoothstep(0.009, 0.016, opening));
      if (rail > 0.123 && vUv.x > 0.024 && vUv.x < 0.976) {
        vec2 uv = (vUv - vec2(0.024, 0.123)) / vec2(0.952, 0.754);
        vec2 tile = vec2(mod(vFrame, 6.0), floor(vFrame / 6.0));
        color = texture2D(uAtlas, (tile + (uv * 0.988 + 0.006)) / vec2(6.0, 4.0)).rgb;
        color *= vLight;
        color += 0.045 * pow(max(0.0, 1.0 - abs(vLight - 0.89) * 22.0), 3.0);
      }
      gl_FragColor = vec4(color, 1.0);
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

  const mesh = [];
  const subdivisions = 16;
  for (let i = 0; i < sources.length; i++) {
    for (let j = 0; j < subdivisions; j++) {
      const start = j / subdivisions;
      const end = (j + 1) / subdivisions;
      mesh.push(start, 0, i, end, 0, i, start, 1, i,
                start, 1, i, end, 0, i, end, 1, i);
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
  const film = gl.getAttribLocation(program, "aFilm");
  gl.enableVertexAttribArray(film);
  gl.vertexAttribPointer(film, 3, gl.FLOAT, false, 0, 0);
  const viewport = gl.getUniformLocation(program, "uViewport");
  const shape = gl.getUniformLocation(program, "uShape");
  gl.uniform1f(gl.getUniformLocation(program, "uLoop"), sources.length >= 18 ? sources.length : 0);

  const atlas = document.createElement("canvas");
  atlas.width = 1920;
  atlas.height = 960;
  const tiles = atlas.getContext("2d");
  if (!tiles) return null;
  tiles.fillStyle = "#24201e";
  tiles.fillRect(0, 0, atlas.width, atlas.height);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.enable(gl.DEPTH_TEST);

  let dirty = true;
  let drawRequest = 0;
  sources.forEach((src, i) => {
    const photo = new Image();
    photo.onload = () => {
      const scale = Math.max(320 / photo.naturalWidth, 240 / photo.naturalHeight);
      const w = 320 / scale;
      const h = 240 / scale;
      tiles.drawImage(photo, (photo.naturalWidth - w) / 2, (photo.naturalHeight - h) / 2,
                      w, h, (i % 6) * 320, Math.floor(i / 6) * 240, 320, 240);
      dirty = true;
      if (!drawRequest) drawRequest = requestAnimationFrame(() => {
        drawRequest = 0;
        repaint();
      });
    };
    photo.crossOrigin = "anonymous";
    photo.src = src;
  });

  return (position, radius, pitch, filmWidth, width, height) => {
    if (!width || !height) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const physicalWidth = Math.round(width * pixelRatio);
    const physicalHeight = Math.round(height * pixelRatio);
    if (canvas.width !== physicalWidth || canvas.height !== physicalHeight) {
      canvas.width = physicalWidth;
      canvas.height = physicalHeight;
      gl.viewport(0, 0, physicalWidth, physicalHeight);
    }
    if (dirty) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
      dirty = false;
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(viewport, width, height);
    gl.uniform4f(shape, position, radius, pitch, filmWidth);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 3);
  };
}
