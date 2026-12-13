const liquidMotion = matchMedia("(prefers-reduced-motion: reduce)");
const pigment = [
  ["#b6fff4", "#3ac6be", "#155c9e"],
  ["#f8d0ff", "#ae6bea", "#562478"],
  ["#ffdfbd", "#f9899a", "#ba365c"],
  ["#fff5be", "#ffc26d", "#ba5c3b"],
];

const clampProgress = (value) => Math.max(0, Math.min(1, value));

function drawDrop(context, x, y, radius, stretch, color, tilt) {
  context.save();
  context.translate(x, y);
  context.rotate(tilt);
  context.scale(radius, radius);

  const fill = context.createRadialGradient(-.38, -.34, .02, .16, .04, 1.28);
  fill.addColorStop(0, color[0]);
  fill.addColorStop(.5, color[1]);
  fill.addColorStop(1, color[2]);
  context.fillStyle = fill;
  context.beginPath();
  context.moveTo(0, -stretch);
  context.bezierCurveTo(.18, -stretch * .58, 1.04, -.52, 1, .16);
  context.bezierCurveTo(.93, 1.24, -.93, 1.24, -1, .16);
  context.bezierCurveTo(-1.04, -.52, -.18, -stretch * .58, 0, -stretch);
  context.fill();

  context.strokeStyle = "#ffffffa6";
  context.lineCap = "round";
  context.lineWidth = .075;
  context.beginPath();
  context.moveTo(-.46, -.35);
  context.quadraticCurveTo(-.76, -.08, -.65, .26);
  context.stroke();
  context.restore();
}

for (const canvas of document.querySelectorAll(".liquid-drops")) {
  const context = canvas.getContext("2d");
  if (!context) continue;
  const hero = canvas.classList.contains("liquid-drops-hero");
  const grid = hero ? null : canvas.parentElement.querySelector(".photo-wall");
  let scheduled = false;
  let visible = false;

  const draw = () => {
    scheduled = false;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!visible || !width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, width, height);

    const top = canvas.getBoundingClientRect().top;
    const viewport = window.innerHeight;
    const progress = liquidMotion.matches ? 0 : clampProgress(hero
      ? (viewport * .24 - top) / (height + viewport * .15)
      : (viewport - top) / (height + viewport * .45));

    if (hero) {
      for (const [index, colors] of pigment.entries()) {
        const radius = Math.min(width * .024, 35) * (1 - index * .13);
        const phase = clampProgress((progress - index * .075) / .78);
        const fall = phase ** 2 * height;
        const x = width * ([.76, .87, .91, .82][index] - phase * .035);
        const y = height * (.13 + index * .072) + fall;
        const stretch = 1.15 + Math.sin(phase * Math.PI) * 2.3;
        drawDrop(context, x, y, radius, stretch, colors, .11);
        if (phase > .2) drawDrop(context, x + radius * .42, y - radius * 3.3, radius * .22, 1.35, colors, .16);
        if (phase > .35) drawDrop(context, x - radius * .28, y - radius * 4.7, radius * .13, 1.25, colors, .08);
      }
      return;
    }

    const gap = parseFloat(getComputedStyle(grid).columnGap) || 12;
    const narrow = width <= 800;
    const lanes = narrow ? [.5, .015, .985] : [.665, .335, .985, .015];
    const radius = Math.max(3, gap * .36);
    const front = (liquidMotion.matches ? .82 : progress * 1.65) * height;

    // Thick beads lead each drip, with smaller droplets breaking away above it.
    lanes.forEach((lane, index) => {
      const y = front - height * index * .13;
      const x = width * lane;
      const color = pigment[index];
      if (y > -radius && y < height + radius * 10) {
        drawDrop(context, x, y, radius, 2.55, color, .09);
        drawDrop(context, x + radius * .22, y - radius * 4.4, radius * .48, 1.75, color, -.1);
        drawDrop(context, x - radius * .26, y - radius * 7.1, radius * .27, 1.3, color, .08);
      }
    });
  };

  const schedule = () => {
    if (visible && !scheduled) {
      scheduled = true;
      requestAnimationFrame(draw);
    }
  };

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(canvas);
  new ResizeObserver(schedule).observe(canvas);
  window.addEventListener("scroll", schedule, { passive: true });
  liquidMotion.addEventListener("change", schedule);
}
