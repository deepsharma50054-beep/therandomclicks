"""Package the pinned analog portfolio as a self-contained homepage exhibit."""
import html
import json
import re
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen

from PIL import Image, ImageOps


PHOTO_NAMES = (
    ("film-base.jpg", "Venezia at Dawn"),
    ("subbing-layer.jpg", "Silhouettes in Motion"),
    ("red-light-sensitive-layer.jpg", "The Red Room"),
    ("green-light-sensitive-layer.jpg", "Highlands Mist"),
    ("yellow-filter.jpg", "Golden Hour Mirage"),
    ("blue-light-sensitive-layer.jpg", "Midnight in Kyoto"),
    ("uv-filter.jpg", "Coastal Reverie"),
    ("6.jpg", "Master Fine Art Print"),
)
SOURCE_FILES = ("index.html", "index.js", "index.css", "alpha-map.jpg", "favicon.svg",
                "logo.svg", "film_layers_hover.png")
SOURCE_DIRS = ("_astro", "filmBox1020Glb", "filmRoll512Glb")


def catalog_photos(path):
    source = path.read_text(encoding="utf-8")
    albums = json.loads(source.removeprefix("window.cloudinaryAlbums = ").strip().removesuffix(";"))
    photos = []
    seen = set()
    depth = 0
    while len(photos) < len(PHOTO_NAMES):
        available = [album for album in albums if len(album["photos"]) > depth]
        if not available:
            break
        for album in available:
            photo = album["photos"][depth]
            if photo["id"] in seen:
                continue
            seen.add(photo["id"])
            photos.append((album["title"], photo["thumbnail"], len(album["photos"])))
            if len(photos) == len(PHOTO_NAMES):
                break
        depth += 1
    return photos


def load_photo(entry):
    _, url, _ = entry
    delivery = urlsplit(url)
    if delivery.scheme != "https" or delivery.netloc != "res.cloudinary.com":
        raise ValueError("Analog exhibit requires a Cloudinary delivery URL")
    for attempt in range(2):
        try:
            with urlopen(url, timeout=12) as response:
                data = response.read()
            with Image.open(BytesIO(data)) as image:
                return ImageOps.exif_transpose(image).convert("RGB")
        except OSError:
            if attempt:
                return None


def build(source, target, catalog):
    target.mkdir(parents=True, exist_ok=True)
    for name in SOURCE_FILES:
        shutil.copyfile(source / name, target / name)
    for name in SOURCE_DIRS:
        shutil.copytree(source / name, target / name, dirs_exist_ok=True)

    entries = catalog_photos(catalog)
    with ThreadPoolExecutor(max_workers=8) as pool:
        loaded = [(title, image, total) for (title, _, total), image in zip(entries, pool.map(load_photo, entries))
                  if image is not None]

    # Keep the site publishable when the gallery has no images yet.
    if not loaded:
        (target / "index.html").write_text(
            '<!doctype html><meta charset="utf-8"><title>Analog Studio</title>'
            '<p>Photographs are temporarily unavailable.</p><a href="../#analog">Back to the homepage</a>',
            encoding="utf-8",
        )
        return

    page = (target / "index.html").read_text(encoding="utf-8")
    # Remove the camera sequence and its viewport-sized transition spacer.
    page, camera_sections = re.subn(
        r'<section id="section-camera"[\s\S]*?(?=<section id="section-film")', "", page, count=1
    )
    if camera_sections != 1:
        raise ValueError("The pinned analog camera section could not be located")

    page = page.replace("Julian Vance", "The Random Clicks").replace("JULIAN VANCE", "THE RANDOM CLICKS")
    page = page.replace("Rooted in the tactile discipline of analog photography, my work celebrates", "Inspired by the tactile discipline of analog photography, this exhibit celebrates")
    page = re.sub(r'<meta name="description"[^>]*>', '<meta name="description" content="Analog Studio by The Random Clicks">', page)
    page = re.sub(r'<footer id="footer"[\s\S]*?</footer>',
                  '<footer id="footer" class="h-[100dvh] relative flex flex-col justify-end p-[calc(var(--s)*30)] z-20 pointer-events-auto">'
                  '<h2 class="text-3xl text-white">The Random Clicks</h2>'
                  '<a href="../#analog-end" target="_top" class="text-orange1">Continue on the homepage ↗</a></footer>',
                  page, count=1)
    page = page.replace("https://lab.chakibmzn.com/35mm/", "https://therandomclicks.com/analog/")
    page = page.replace(">Julian</span> <span class=\"block\">Vance</span>",
                        ">The Random</span> <span class=\"block\">Clicks</span>")
    page = re.sub(r"Based between Tokyo and London,[^<\"]+?digital trends\.",
                  "The Random Clicks brings together landscapes, travel photographs, and everyday details.", page)
    page = re.sub(r"Inspired by the tactile discipline of analog photography, this exhibit celebrates[^<\"]+?digital noise\.",
                  "This exhibit looks at the mechanics of film photography through photographs from The Random Clicks.", page)
    page = re.sub(r"Every project dictates its own emulsion\.[^<\"]+?shooting even begins\.",
                  "Film stock shapes color, contrast, and grain. Explore the photographs used in this exhibit below.", page)

    def swap_price_table(match):
        table = match.group()
        table = table.replace("Types of Photography", "Collections").replace(">Cost</p>", ">Photos</p>")
        for i, (label, price) in enumerate(zip(
                ("Editorial Portraits", "Monochrome Street", "Landscape & Fine Art",
                 "Documentary & Travel", "Twilight & Nocturne"),
                ("$450", "$350", "$550", "$750", "$850"))):
            title, _, total = loaded[i % len(loaded)]
            table = table.replace(label, html.escape(title, quote=True), 1).replace(price, str(total), 1)
        return table

    page = re.sub(r"Types of Photography[\s\S]*?\$850", swap_price_table, page, count=1)
    page = page.replace("From the silent canals of Venice to the nocturnal glow of Kyoto, each frame represents an archival dedication to analog mastery.",
                        "From quiet shores to streets after dark, each frame comes from The Random Clicks collection.")

    atlas = Image.new("RGBA", (640, 128))
    for index, (name, old_title) in enumerate(PHOTO_NAMES):
        title, image, _ = loaded[index % len(loaded)]
        page = page.replace(old_title, html.escape(title, quote=True))
        ImageOps.fit(image, (720, 480)).save(target / name, quality=86)
        if index < 5:
            film_frame = ImageOps.fit(image, (124, 128)).convert("RGBA")
            atlas.paste(film_frame, (index * 128 + 2, 0))
    atlas.save(target / "film-texture.png")
    scan = target / "images/1080/6-720.jpg"
    scan.parent.mkdir(parents=True, exist_ok=True)
    ImageOps.fit(loaded[0][1], (720, 480)).save(scan, quality=87)
    (target / "index.html").write_text(page, encoding="utf-8")

    bundle_file = target / "index.js"
    bundle = bundle_file.read_text(encoding="utf-8")
    for path in ("/cannonF1_v2.glb", "/film-texture.png", "/images/1080/6-720.jpg",
                 "/filmBox1020Glb/kodak ultramax.glb", "/filmRoll512Glb/kodak ultramax.glb"):
        bundle = bundle.replace(f'"{path}"', f'".{path}"')
    # Load only the models used by the remaining exhibit.
    for old, new in (
        ('this.createCannonF1(),this.createFilm()', 'this.createFilm()'),
        ('gltfIds=["cannon-f1","film-roll","film-box"]', 'gltfIds=["film-roll","film-box"]'),
        ('"cannon-f1":709,', ''),
        ('e.setupModelForPreloaderAnimation(),', ''),
        ('e.animateInModel(o,.9),', ''),
        (',e.setupScrollTriggers()', ''),
    ):
        if old not in bundle:
            raise ValueError(f"Analog camera hook could not be located: {old}")
        bundle = bundle.replace(old, new, 1)
    bundle_file.write_text(bundle, encoding="utf-8")

    stylesheet = target / "index.css"
    css = stylesheet.read_text(encoding="utf-8").replace("url(/_astro/", "url(./_astro/")
    css = re.sub(r",\s*url\(\./_astro/[^)]+\.woff\)\s*format\([^)]+\)", "", css)
    stylesheet.write_text(css, encoding="utf-8")


if __name__ == "__main__":
    build(*(Path(arg) for arg in sys.argv[1:]))
