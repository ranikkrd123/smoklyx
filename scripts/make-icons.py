"""Makes every app icon from scripts/logo.png (the logo on a white background).

Run it again only if the logo changes:  python scripts/make-icons.py   (needs Pillow)
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

here = Path(__file__).resolve().parent
out = here.parent / "client" / "public"
(out / "icons").mkdir(parents=True, exist_ok=True)

src = Image.open(here / "logo.png").convert("RGB")
W, H = src.size


def region_from(seed_points, thresh):
    """The pixels reachable from the seeds through near-identical colour, as a white-on-black mask."""
    work = src.copy()
    marker = (255, 0, 255)
    for p in seed_points:
        ImageDraw.floodfill(work, p, marker, thresh=thresh)
    r, g, b = work.split()
    return ImageChops.multiply(ImageChops.multiply(r.point(lambda v: 255 if v == 255 else 0), b.point(lambda v: 255 if v == 255 else 0)), g.point(lambda v: 255 if v == 0 else 0))


# The white around the logo becomes see-through. The edge is pulled in a pixel so no white rim is left.
outside = region_from([(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)], 60)
alpha = ImageChops.invert(outside).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(0.8))
logo = src.copy()
logo.putalpha(alpha)
box = alpha.point(lambda v: 255 if v > 128 else 0).getbbox()
logo = logo.crop(box)
side = max(logo.size)
square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
square.paste(logo, ((side - logo.width) // 2, (side - logo.height) // 2))
logo = square


def plain(size):
    """The logo with see-through corners."""
    return logo.resize((size, size), Image.LANCZOS)


def full(size, scale=1.0):
    """The logo on its own colours right to the edge, for systems that cut the icon to their own shape."""
    inset = int(side * 0.10)
    corners = Image.new("RGB", (2, 2))
    corners.putdata([logo.getpixel(p)[:3] for p in ((inset, inset), (side - inset, inset), (inset, side - inset), (side - inset, side - inset))])
    canvas = corners.resize((size, size), Image.BILINEAR).convert("RGBA")
    inner = int(round(size * scale))
    mark = logo.resize((inner, inner), Image.LANCZOS)
    canvas.alpha_composite(mark, ((size - inner) // 2, (size - inner) // 2))
    return canvas.convert("RGB")


def badge(size):
    """Android's status-bar badge: only the shape matters, so the pale centre in white on nothing."""
    centre = region_from([(W // 2, H // 2)], 40).filter(ImageFilter.GaussianBlur(0.8))
    centre = centre.crop(centre.point(lambda v: 255 if v > 128 else 0).getbbox())
    inner = int(size * 0.8)
    centre.thumbnail((inner, inner), Image.LANCZOS)
    a = Image.new("L", (size, size), 0)
    a.paste(centre, ((size - centre.width) // 2, (size - centre.height) // 2))
    img = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    img.putalpha(a)
    return img


def save(img, name):
    img.save(out / name, optimize=True)


for size in (72, 96, 128, 144, 152, 384):
    save(plain(size), f"icons/icon-{size}.png")
save(plain(192), "icon-192.png")
save(plain(512), "icon-512.png")
save(plain(192), "icons/logo.png")  # the logo shown inside the app
save(plain(32), "icons/favicon-32.png")
save(full(180), "icons/apple-touch-icon.png")  # iOS paints see-through corners black
save(full(192), "icons/maskable-192.png")
save(full(512), "icons/maskable-512.png")
save(badge(96), "icons/badge-96.png")
plain(64).save(out / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
print("icons written")
