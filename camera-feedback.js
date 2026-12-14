(() => {
  let context;
  let noise;
  let lastShot = -Infinity;

  function capture() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    const now = performance.now();
    if (!Audio || now - lastShot < 80) return false;

    try {
      context ||= new Audio();
      if (!noise) {
        noise = context.createBuffer(1, Math.ceil(context.sampleRate * .032), context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let index = 0; index < samples.length; index++) {
          samples[index] = (Math.random() * 2 - 1) * (1 - index / samples.length) ** 2;
        }
      }
      lastShot = now;

      const play = () => {
        const time = context.currentTime;
        for (const [delay, frequency, volume] of [[0, 1550, .22], [.044, 960, .13]]) {
          const sound = context.createBufferSource();
          const filter = context.createBiquadFilter();
          const gain = context.createGain();
          sound.buffer = noise;
          filter.type = "bandpass";
          filter.frequency.value = frequency;
          filter.Q.value = .7;
          gain.gain.value = volume;
          sound.connect(filter).connect(gain).connect(context.destination);
          sound.start(time + delay);
          sound.onended = () => {
            sound.disconnect();
            filter.disconnect();
            gain.disconnect();
          };
        }
      };
      if (context.state === "suspended") context.resume().then(play).catch(() => {});
      else play();
      return true;
    } catch {
      return false;
    }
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
    setTimeout(() => location.assign(url.href), 100);
  });

  document.addEventListener("change", (event) => {
    if (event.target instanceof Element && event.target.matches("select, input[type='checkbox'], input[type='radio'], input[type='range']")) capture();
  });
})();
