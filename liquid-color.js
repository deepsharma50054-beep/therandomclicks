const pigmentCanvas = document.querySelector(".liquid-ribbon");
const pigmentContext = pigmentCanvas?.getContext("2d");

if (pigmentContext) {
  const paintRibbon = () => {
    const { clientWidth: width, clientHeight: height } = pigmentCanvas;
    if (!width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    pigmentCanvas.width = width * density;
    pigmentCanvas.height = height * density;
    pigmentContext.setTransform(density, 0, 0, density, 0, 0);

    const ink = pigmentContext.createLinearGradient(0, 0, width * .35, height);
    ink.addColorStop(0, "#35bdbb");
    ink.addColorStop(.38, "#7562d7");
    ink.addColorStop(.7, "#e582b0");
    ink.addColorStop(1, "#f5a764");

    const route = (shift) => {
      pigmentContext.beginPath();
      pigmentContext.moveTo(width * .89 + shift, -30);
      pigmentContext.bezierCurveTo(width * .91 + shift, height * .14, width * .14 + shift, height * .10, width * .29 + shift, height * .30);
      pigmentContext.bezierCurveTo(width * .42 + shift, height * .48, width * .96 + shift, height * .38, width * .77 + shift, height * .56);
      pigmentContext.bezierCurveTo(width * .59 + shift, height * .74, width * .08 + shift, height * .66, width * .18 + shift, height * .87);
      pigmentContext.bezierCurveTo(width * .26 + shift, height * .98, width * .62 + shift, height * .89, width * .65 + shift, height + 30);
      pigmentContext.stroke();
    };

    pigmentContext.lineCap = "round";
    pigmentContext.strokeStyle = ink;
    pigmentContext.globalAlpha = .45;
    pigmentContext.lineWidth = Math.max(34, width * .095);
    route(0);

    pigmentContext.globalAlpha = .75;
    pigmentContext.lineWidth = Math.max(13, width * .028);
    route(width * .025);

    pigmentContext.strokeStyle = "#fff9";
    pigmentContext.globalAlpha = .7;
    pigmentContext.lineWidth = Math.max(1.5, width * .003);
    route(-width * .023);
  };

  new ResizeObserver(paintRibbon).observe(pigmentCanvas);
}
