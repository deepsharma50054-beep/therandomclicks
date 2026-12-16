(() => {
  // Holga 120S shutter recorded by Doitashimashite (public domain).
  // https://commons.wikimedia.org/wiki/File:Holga_shuttersound.ogg
  const shutter = new Audio("camera-shutter.wav");
  shutter.preload = "auto";
  shutter.volume = .72;
  let lastShot = -Infinity;

  function capture() {
    const now = performance.now();
    if (now - lastShot < 80) return false;
    lastShot = now;
    shutter.currentTime = 0;
    shutter.play().catch(() => {});
    return true;
  }

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest("a[href], button:not(:disabled), summary, [role='button']");
    if (!control || !capture()) return;

    // Give the shutter time to finish for ordinary same-tab page navigation.
    if (!(control instanceof HTMLAnchorElement) || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || control.download ||
        (control.target && control.target !== "_self")) return;
    const url = new URL(control.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
    event.preventDefault();
    setTimeout(() => location.assign(url.href), 160);
  });

  document.addEventListener("change", (event) => {
    if (event.target instanceof Element && event.target.matches("select, input[type='checkbox'], input[type='radio'], input[type='range']")) capture();
  });
})();

(() => {
  const fine = matchMedia("(any-hover:hover) and (any-pointer:fine) and (forced-colors:none)");
  const reduced = matchMedia("(prefers-reduced-motion:reduce)");
  const root = document.documentElement;
  const lens = document.createElement("div");
  lens.id = "glass-lens";
  lens.setAttribute("aria-hidden", "true");
  lens.innerHTML = `<div class="optic"><canvas width="192" height="192"></canvas><div class="iris"></div></div>
    <svg class="reticle" viewBox="0 0 52 52" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
      <path d="M3 15V7Q3 3 7 3H15M37 3H45Q49 3 49 7V15M49 37V45Q49 49 45 49H37M15 49H7Q3 49 3 45V37"/>
    </svg>`;
  const ctx = lens.querySelector("canvas").getContext("2d");
  if (!ctx) return;
  const iris = lens.querySelector(".iris");
  for (let i = 0; i < 6; i++) {
    const blade = document.createElement("i");
    blade.style.setProperty("--angle", i * 60 + "deg");
    iris.append(blade);
  }
  document.body.append(lens);
  let x, y, frame, photo, sample;
  function clearSample() {
    sample = null;
    ctx.clearRect(0, 0, 192, 192);
  }
  function hide() {
    cancelAnimationFrame(frame);
    frame = 0;
    root.classList.remove("lens-on");
    lens.classList.remove("focus");
    photo = null;
    clearSample();
  }

  function render() {
    frame = 0;
    const target = document.elementFromPoint(x, y);
    if (!target || target.closest("input,textarea,select,[contenteditable],dialog:modal") || document.fullscreenElement) return hide();
    const image = target instanceof HTMLImageElement ? target :
      target.closest("a,button,.reel-camera-screen,figure")?.querySelector("img");
    let next = null;
    if (image?.naturalWidth && !/logo|squirrel|reel-camera-front|profile-photo-viewer/i.test(image.currentSrc)) {
      const box = image.getBoundingClientRect();
      if (Math.min(box.width, box.height) >= 70 && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
        const style = getComputedStyle(image);
        const sx = box.width / image.naturalWidth, sy = box.height / image.naturalHeight;
        const fit = style.objectFit;
        const scale = fit === "cover" ? Math.max(sx, sy) : Math.min(sx, sy);
        const w = fit === "fill" ? box.width : image.naturalWidth * scale;
        const h = fit === "fill" ? box.height : image.naturalHeight * scale;
        const [px, py] = style.objectPosition.split(" ").map(v => parseFloat(v) / 100);
        const u = x - box.left - (box.width - w) * px;
        const v = y - box.top - (box.height - h) * py;
        if (u >= 0 && u <= w && v >= 0 && v <= h) {
          // Sample just the area under the pointer at 1.65x, in display pixels.
          const span = 88 / 1.65;
          const dx = image.naturalWidth / w, dy = image.naturalHeight / h;
          if (photo !== image || sample?.src !== image.currentSrc ||
              sample.u !== u || sample.v !== v || sample.w !== w || sample.h !== h) {
            ctx.clearRect(0, 0, 192, 192);
            ctx.drawImage(image, (u - span/2)*dx, (v - span/2)*dy, span*dx, span*dy, 0, 0, 192, 192);
            sample = { src:image.currentSrc, u, v, w, h };
          }
          next = image;
        }
      }
    }
    if (next !== photo) {
      if (!next) clearSample();
      lens.classList.toggle("focus", Boolean(next));
      photo = next;
    }
    lens.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    root.classList.add("lens-on");
    if (photo?.closest(".slide-card,.location-card,.shuffle-print,.reel-camera-screen")) schedule();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  document.addEventListener("pointermove", e => {
    if (!fine.matches || e.pointerType !== "mouse") return hide();
    x = e.clientX;
    y = e.clientY;
    schedule();
  }, { passive:true });
  document.addEventListener("scroll", () => {
    if (root.classList.contains("lens-on")) schedule();
  }, true);
  document.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse") return hide();
    if (e.button || reduced.matches || !root.classList.contains("lens-on")) return;
    for (const blade of iris.children) {
      const angle = blade.style.getPropertyValue("--angle");
      blade.animate(["-55%", "1%", "-55%"].map(offset => ({
        transform:"rotate(" + angle + ") translateY(" + offset + ")"
      })), { duration:190, easing:"ease-in-out" });
    }
  }, true);
  document.documentElement.addEventListener("pointerleave", hide);
  window.addEventListener("blur", hide);
  window.addEventListener("pagehide", hide);
  fine.addEventListener("change", hide);
})();
