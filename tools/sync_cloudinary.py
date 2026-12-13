"""Build the public album catalog from Cloudinary dynamic asset folders."""
import base64
import colorsys
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
import os
from pathlib import Path
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from PIL import Image

ROOT = "therandomclicks"


def paginated(get, endpoint, field, **params):
    cursor = None
    seen = set()
    while True:
        query = dict(params, max_results=500)
        if cursor:
            query["next_cursor"] = cursor
        result = get(endpoint, query)
        yield from result[field]
        cursor = result.get("next_cursor")
        if not cursor:
            return
        if cursor in seen:
            raise ValueError("Cloudinary repeated a pagination cursor")
        seen.add(cursor)


def build_catalog(get, cloud):
    albums = []
    pending = [ROOT]
    while pending:
        parent = pending.pop()
        endpoint = "folders/" + quote(parent, safe="/")
        for folder in paginated(get, endpoint, "folders"):
            path = folder["path"]
            prefix = parent + "/"
            if not path.startswith(prefix) or "/" in path[len(prefix):]:
                continue
            if path[len(ROOT) + 1:].split("/")[0].casefold() == "logo":
                continue
            pending.append(path)
            photos = []
            for item in paginated(get, "resources/by_asset_folder", "resources", asset_folder=path):
                if item.get("resource_type") != "image" or item.get("type") != "upload":
                    continue
                if item.get("access_control") or item.get("access_mode") == "authenticated":
                    continue
                if item.get("format") in {"svg", "pdf"}:
                    continue
                url = urlsplit(item.get("secure_url", ""))
                delivery = f"/{cloud}/image/upload/"
                if url.scheme != "https" or url.netloc != "res.cloudinary.com" or not url.path.startswith(delivery):
                    continue
                title = item.get("display_name") or item["public_id"].rsplit("/", 1)[-1]
                photos.append({
                    "id": item["asset_id"],
                    "title": title,
                    "url": url.geturl(),
                    "thumbnail": "https://res.cloudinary.com" + delivery + "f_auto,q_auto,w_800/" + url.path[len(delivery):],
                })
            albums.append({
                "id": path[len(ROOT) + 1:],
                "title": folder["name"],
                "photos": photos,
            })
    return combine_albums(albums)


def combine_albums(albums):
    groups = {}
    # Use the shortest existing path as the public album ID.
    for album in sorted(albums, key=lambda a: (a["id"].count("/"), a["id"].casefold(), a["id"])):
        name = album["title"].strip().casefold()
        if name == "verticle":
            name = "vertical"
        groups.setdefault(name, []).append(album)

    combined = []
    for name, group in groups.items():
        primary = group[0]
        photos = {}
        for album in group:
            for photo in album["photos"]:
                photos.setdefault(photo["id"], photo)
        combined.append({
            **primary,
            "title": "Random" if name == "vertical" else primary["title"],
            "aliases": [album["id"] for album in group[1:]],
            "photos": list(photos.values()),
        })
    return sorted(combined, key=lambda album: album["id"].casefold())


COLOR_NAMES = ("black", "white", "blue", "green", "gold", "orange", "red", "pink", "purple")


def pixel_color(red, green, blue):
    hue, light, saturation = colorsys.rgb_to_hls(red / 255, green / 255, blue / 255)
    if light < .22:
        return "black"
    if light > .79 and (saturation < .36 or light > .90):
        return "white"
    if saturation < .19:
        return None
    degrees = hue * 360
    if degrees < 14 or degrees >= 345:
        return "pink" if light > .55 else "red"
    if degrees < 41:
        return "orange"
    if degrees < 67:
        return "gold"
    if degrees < 164:
        return "green"
    if degrees < 254:
        return "blue"
    if degrees < 294:
        return "purple"
    return "pink"


def measure_palette(url):
    sample = url.replace("/image/upload/", "/image/upload/c_limit,w_48,h_48,f_png/", 1)
    try:
        with urlopen(sample, timeout=8) as response:
            data = response.read(65536)
        with Image.open(BytesIO(data)) as image:
            pixels = list(image.convert("RGBA").getdata())
    except (OSError, URLError, ValueError):
        return {}
    counts = dict.fromkeys(COLOR_NAMES, 0)
    visible = 0
    for red, green, blue, alpha in pixels:
        if alpha < 128:
            continue
        visible += 1
        color = pixel_color(red, green, blue)
        if color:
            counts[color] += 1
    if not visible:
        return {}
    return {color: round(count / visible, 3) for color, count in counts.items() if count / visible >= .025}


def add_palettes(albums):
    photos = [photo for album in albums for photo in album["photos"]]
    urls = dict.fromkeys(photo["url"] for photo in photos)
    with ThreadPoolExecutor(max_workers=12) as pool:
        palettes = dict(zip(urls, pool.map(measure_palette, urls)))
    for photo in photos:
        photo["palette"] = palettes[photo["url"]]


def main():
    cloud = os.environ.get("CLOUDINARY_CLOUD_NAME", "dfoirz0ps")
    key = os.environ.get("CLOUDINARY_API_KEY")
    secret = os.environ.get("CLOUDINARY_API_SECRET")
    if not key or not secret:
        raise SystemExit("Configure CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in GitHub Actions.")
    if not cloud or any(ch not in "abcdefghijklmnopqrstuvwxyz0123456789-_" for ch in cloud):
        raise SystemExit("Invalid Cloudinary cloud name.")
    auth = base64.b64encode(f"{key}:{secret}".encode()).decode()

    def get(endpoint, query):
        url = f"https://api.cloudinary.com/v1_1/{cloud}/{endpoint}?{urlencode(query)}"
        request = Request(url, headers={"Authorization": f"Basic {auth}"})
        try:
            with urlopen(request, timeout=30) as response:
                return json.load(response)
        except HTTPError as error:
            raise SystemExit(f"Cloudinary request for {endpoint.split('/')[0]} failed (HTTP {error.code}).") from None

    albums = build_catalog(get, cloud)
    add_palettes(albums)
    payload = json.dumps(albums, ensure_ascii=True, separators=(",", ":"))
    target = Path(__file__).resolve().parents[1] / "cloudinary-catalog.js"
    target.write_text(f"window.cloudinaryAlbums = {payload};\n", encoding="utf-8")
    print(f"Catalog generated with {len(albums)} albums and {sum(len(a['photos']) for a in albums)} photos.")


if __name__ == "__main__":
    main()
