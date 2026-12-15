(() => {
  const dialog = document.querySelector(".squirrel-print-dialog");
  const albums = window.cloudinaryAlbums;
  if (!dialog || !Array.isArray(albums) || typeof dialog.showModal !== "function") return;

  const image = dialog.querySelector(".squirrel-polaroid-image img");
  const tail = dialog.querySelector(".squirrel-polaroid-tail");
  const caption = dialog.querySelector("figcaption");
  const original = dialog.querySelector(".squirrel-see-original");
  const status = dialog.querySelector(".squirrel-print-status");
  const titles = [
    "The View From Approximately One Acorn High",
    "Self-Portrait, Mostly Tail",
    "An Unscheduled Change of Horizon",
    "Study of a Landscape, Interrupted",
    "In My Defense, I Was Running",
  ];
  let sharedUrl = "";
  let shareTitle = "";
  let printKey = "";

  function openPrint(albumId, photoId) {
    const album = albums.find(({ id }) => id === albumId);
    const photo = album?.photos.find(({ id }) => id === photoId);
    if (!photo || dialog.open) return;
    const signature = [...photo.id].reduce((value, letter) => (Math.imul(value, 31) + letter.codePointAt(0)) >>> 0, 0);
    shareTitle = titles[signature % titles.length];
    image.src = photo.thumbnail || photo.url;
    image.alt = `The squirrel's crooked photograph from ${album.title}`;
    tail.src = "assets/gallery-squirrel-front.png";
    caption.textContent = shareTitle;
    original.href = "collection.html?" + new URLSearchParams({ collection: album.id, photo: photo.id });
    const url = new URL("./", location.href);
    url.search = new URLSearchParams({ squirrel: photo.id, album: album.id });
    url.hash = "gallery";
    sharedUrl = url.href;
    status.textContent = "";
    printKey = photo.id;
    dialog.showModal();
  }

  dialog.querySelector(".squirrel-print-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  dialog.querySelector(".squirrel-share-print").addEventListener("click", async () => {
    const url = sharedUrl;
    const key = printKey;
    status.textContent = "";
    try {
      if (navigator.share) {
        try {
          await navigator.share({ title: shareTitle, text: "I got outshot by a squirrel at The Random Clicks.", url });
          return;
        } catch (error) {
          if (error.name === "AbortError") return;
        }
      }
      await navigator.clipboard.writeText(url);
      if (printKey === key && dialog.open) status.textContent = "Polaroid link copied.";
    } catch {
      if (printKey !== key || !dialog.open) return;
      const link = document.createElement("a");
      link.href = url;
      link.textContent = "Open shareable Polaroid";
      status.replaceChildren(link);
    }
  });

  document.addEventListener("squirrel:catch", ({ detail }) => openPrint(detail.album, detail.photo));
  const query = new URLSearchParams(location.search);
  if (query.has("squirrel") && query.has("album")) openPrint(query.get("album"), query.get("squirrel"));
})();
