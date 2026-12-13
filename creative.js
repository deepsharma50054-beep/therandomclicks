const colors = {
  black: ["Black", "#111217", "#101116", "#fff", "#d6d6df"],
  white: ["White", "#fbfaf7", "#fffefa", "#191923", "#4a4a59"],
  blue: ["Blue", "#2051ab", "#173e85", "#fff", "#e4ecff"],
  green: ["Green", "#397849", "#245936", "#fff", "#e1f3e3"],
  gold: ["Gold", "#e0af36", "#efc95a", "#2b1c08", "#402d13"],
  orange: ["Orange", "#eb8045", "#b94717", "#fff", "#fff2e9"],
  red: ["Red", "#be3642", "#962230", "#fff", "#ffebef"],
  pink: ["Pink", "#e77eab", "#f5accd", "#37162d", "#552a47"],
  purple: ["Purple", "#8553bd", "#57388b", "#fff", "#f1e7ff"],
};

const swatches = document.getElementById("creativeSwatches");
const collage = document.getElementById("creativeCollage");
const status = document.getElementById("creativeStatus");
const heading = document.getElementById("creativeColor");
const more = document.getElementById("creativeMore");
const photos = [...new Map((window.cloudinaryAlbums || []).flatMap((album) =>
  album.photos.map((photo) => [photo.id, { ...photo, album }])
)).values()];
const buttons = new Map();
let matching = [];
let visible = 0;

function showPhotos() {
  const batch = matching.slice(visible, visible + 12);
  for (const photo of batch) {
    const link = document.createElement("a");
    link.className = "print";
    link.href = "collection.html?" + new URLSearchParams({ collection: photo.album.id });
    link.setAttribute("aria-label", "Explore " + photo.album.title + " collection");
    const img = document.createElement("img");
    img.src = photo.thumbnail;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    link.append(img);
    collage.append(link);
  }
  visible += batch.length;
  more.hidden = visible >= matching.length;
  status.textContent = matching.length
    ? "Showing " + visible + " of " + matching.length + " matching photos"
    : "No matching photos for this color yet.";
}

function selectColor(key) {
  const [name, swatch, background, ink, muted] = colors[key];
  const theme = document.documentElement.style;
  theme.setProperty("--paper", background);
  theme.setProperty("--glow", key === "black" ? "#8367c2" : key === "white" ? "#e8b0a0" : swatch);
  theme.setProperty("--frame", key === "white" ? "#242427" : "#fbfaf5");
  theme.setProperty("--frame-light", key === "white" ? "#444448" : "#fff");
  theme.setProperty("--frame-dark", key === "white" ? "#101012" : "#d7d3cb");
  theme.setProperty("--ink", ink);
  theme.setProperty("--muted", muted);
  heading.textContent = name;
  for (const [color, button] of buttons) {
    button.setAttribute("aria-pressed", String(color === key));
  }
  const score = (photo) => photo.palette?.[key] || 0;
  const minimum = key === "black" || key === "white" ? .22 : .12;
  matching = photos.filter((photo) => score(photo) >= minimum).sort((a, b) => score(b) - score(a));
  visible = 0;
  collage.replaceChildren();
  showPhotos();
  if (!photos.some((photo) => Object.keys(photo.palette || {}).length)) {
    status.textContent = "Color matches are currently unavailable.";
  }
}

for (const [key, [name, swatch]] of Object.entries(colors)) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "swatch";
  button.style.setProperty("--swatch", swatch);
  button.setAttribute("aria-label", name);
  button.title = name;
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-pressed") === "true") return;
    selectColor(key);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [index, print] of [...collage.children].entries()) {
      print.animate([{ opacity: .2 }, { opacity: 1 }], {
        delay: Math.min(index, 7) * 28,
        duration: 360,
        easing: "ease-out",
        fill: "backwards",
      });
    }
  });
  buttons.set(key, button);
  swatches.append(button);
}

more.addEventListener("click", () => {
  const firstNew = visible;
  showPhotos();
  collage.children[firstNew]?.focus();
});
selectColor("black");
