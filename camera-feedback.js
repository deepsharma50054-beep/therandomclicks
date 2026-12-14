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
