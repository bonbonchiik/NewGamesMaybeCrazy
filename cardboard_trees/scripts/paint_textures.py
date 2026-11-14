"""Silhouette-aware storybook texture painting for cardboard trees."""

from __future__ import annotations

import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path("/workspace/cardboard_trees")
sys.path.insert(0, str(ROOT / "scripts"))
from outlines import VARIANTS, shapes  # noqa: E402

TEX = ROOT / "textures"
TEX.mkdir(parents=True, exist_ok=True)

SIZE = 1536
PAD = 0.08


def clamp(x, a=0, b=255):
    return max(a, min(b, int(x)))


def mix(c1, c2, t):
    return tuple(clamp(c1[i] * (1 - t) + c2[i] * t) for i in range(3))


def bounds(polys):
    xs, zs = [], []
    for poly in polys:
        if not poly:
            continue
        for x, z in poly:
            xs.append(x)
            zs.append(z)
    return min(xs), max(xs), min(zs), max(zs)


def world_to_px(x, z, b, size=SIZE, pad=PAD):
    minx, maxx, minz, maxz = b
    dx = max(maxx - minx, 1e-5)
    dz = max(maxz - minz, 1e-5)
    u = (x - minx) / dx
    v = (z - minz) / dz
    px = int((pad + u * (1 - 2 * pad)) * (size - 1))
    py = int((1.0 - (pad + v * (1 - 2 * pad))) * (size - 1))  # z up → image y down
    return px, py


def poly_to_px(poly, b):
    return [world_to_px(x, z, b) for x, z in poly]


def paper(size, base, seed, amp=14):
    rng = random.Random(seed)
    img = Image.new("RGB", (size, size), base)
    px = img.load()
    for y in range(0, size, 2):
        for x in range(0, size, 2):
            n = rng.randint(-int(amp), int(amp))
            c = tuple(clamp(base[i] + n) for i in range(3))
            px[x, y] = c
            if x + 1 < size:
                px[x + 1, y] = c
            if y + 1 < size:
                px[x, y + 1] = c
                if x + 1 < size:
                    px[x + 1, y + 1] = c
    return img.filter(ImageFilter.GaussianBlur(0.8))


def mask_from_poly(poly, b, size=SIZE, expand=0):
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)
    pts = poly_to_px(poly, b)
    if expand:
        # crude expand in pixel space
        cx = sum(p[0] for p in pts) / len(pts)
        cy = sum(p[1] for p in pts) / len(pts)
        pts = [
            (int(cx + (p[0] - cx) * (1 + expand)), int(cy + (p[1] - cy) * (1 + expand)))
            for p in pts
        ]
    d.polygon(pts, fill=255)
    return m.filter(ImageFilter.GaussianBlur(0.6))


def ink_stroke(mask: Image.Image, color=(36, 24, 16), width=7):
    """Dark storybook contour following silhouette."""
    edge = mask.filter(ImageFilter.FIND_EDGES)
    edge = edge.point(lambda v: 255 if v > 20 else 0)
    # MaxFilter requires odd size
    k = width if width % 2 == 1 else width + 1
    edge = edge.filter(ImageFilter.MaxFilter(k))
    edge = edge.filter(ImageFilter.GaussianBlur(0.8))
    stroke = Image.new("RGBA", mask.size, (0, 0, 0, 0))
    stroke.paste((*color, 230), mask=edge)
    return stroke


def paint_leaves(draw: ImageDraw.ImageDraw, cx, cy, r, leaf, light, dark, rng):
    for _ in range(rng.randint(7, 14)):
        ang = rng.uniform(0, math.tau)
        dist = rng.uniform(0, r * 0.85)
        x = cx + math.cos(ang) * dist
        y = cy + math.sin(ang) * dist
        lw = rng.uniform(r * 0.18, r * 0.38)
        lh = lw * rng.uniform(1.3, 2.1)
        a = ang + rng.uniform(-0.4, 0.4)
        # leaf as rotated ellipse approximation via polygon diamond/teardrop
        tip = (x + math.cos(a) * lh, y + math.sin(a) * lh)
        left = (x + math.cos(a + 1.8) * lw * 0.45, y + math.sin(a + 1.8) * lw * 0.45)
        right = (x + math.cos(a - 1.8) * lw * 0.45, y + math.sin(a - 1.8) * lw * 0.45)
        base = (x - math.cos(a) * lw * 0.25, y - math.sin(a) * lw * 0.25)
        col = mix(leaf, light if rng.random() < 0.55 else dark, rng.uniform(0.15, 0.55))
        draw.polygon([base, left, tip, right], fill=(*col, rng.randint(190, 245)))
        # vein
        draw.line([base, tip], fill=(*mix(col, dark, 0.35), 130), width=1)


def mask_points(mask: Image.Image, step: int = 6):
    """Sample opaque pixels inside silhouette for dense painting."""
    pts = []
    px = mask.load()
    w, h = mask.size
    for y in range(0, h, step):
        for x in range(0, w, step):
            if px[x, y] > 180:
                pts.append((x, y))
    return pts


def paint_canopy_illustration(size, leaf, magic, seed, motif, mask):
    rng = random.Random(seed)
    light = mix(leaf, (255, 245, 210), 0.45)
    dark = mix(leaf, (18, 28, 12), 0.52)
    mid = mix(leaf, light, 0.25)
    base = paper(size, mid, seed, 10)

    # dense watercolor washes constrained near silhouette
    wash = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wash)
    seeds = mask_points(mask, step=18)
    for x, y in seeds:
        if rng.random() < 0.55:
            rr = rng.randint(size // 22, size // 8)
            col = mix(leaf, light if rng.random() < 0.5 else dark, rng.random())
            wd.ellipse((x - rr, y - rr, x + rr, y + rr), fill=(*col, rng.randint(50, 110)))
    wash = wash.filter(ImageFilter.GaussianBlur(14))
    img = Image.alpha_composite(base.convert("RGBA"), wash)

    foliage = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    fd = ImageDraw.Draw(foliage)

    # branch hints
    for _ in range(18):
        if not seeds:
            break
        x0, y0 = rng.choice(seeds)
        x1 = x0 + rng.randint(-size // 8, size // 8)
        y1 = y0 + rng.randint(-size // 10, size // 12)
        fd.line((x0, y0, x1, y1), fill=(*mix(dark, (70, 45, 28), 0.35), 100), width=rng.randint(2, 5))

    # very dense leaf clusters across silhouette
    cluster_n = 220 if motif != "pine" else 40
    for _ in range(cluster_n):
        if not seeds:
            break
        cx, cy = rng.choice(seeds)
        paint_leaves(fd, cx, cy, rng.randint(size // 20, size // 11), leaf, light, dark, rng)

    # overlapping soft leaf discs for storybook mass
    for _ in range(160):
        if not seeds:
            break
        cx, cy = rng.choice(seeds)
        rr = rng.randint(size // 40, size // 18)
        col = mix(leaf, light if rng.random() < 0.5 else dark, rng.uniform(0.2, 0.6))
        fd.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=(*col, rng.randint(70, 140)))

    if motif == "pine":
        for row in range(18):
            y = int(size * (0.1 + row * 0.045))
            for col_i in range(16):
                x = int(size * (0.08 + col_i * 0.055 + (row % 2) * 0.025))
                if mask.getpixel((min(x, size - 1), min(y, size - 1))) < 160:
                    continue
                shade = mix(leaf, dark if (col_i + row) % 2 else light, 0.4)
                fd.polygon([(x, y - 28), (x + 18, y + 14), (x - 18, y + 14)], fill=(*shade, 170))

    if motif in ("star", "heart"):
        for i in range(24):
            ang = i * math.tau / 24
            cx = size // 2 + int(math.cos(ang) * size * 0.2)
            cy = size // 2 + int(math.sin(ang) * size * 0.2)
            if mask.getpixel((min(max(cx, 0), size - 1), min(max(cy, 0), size - 1))) > 140:
                paint_leaves(fd, cx, cy, size // 14, mix(leaf, magic, 0.2), light, dark, rng)

    # magic speckles
    for _ in range(120):
        if not seeds:
            break
        x, y = rng.choice(seeds)
        r = rng.randint(1, 5)
        fd.ellipse((x - r, y - r, x + r, y + r), fill=(*magic, rng.randint(100, 210)))

    # soft top-left storybook light
    light_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ld = ImageDraw.Draw(light_layer)
    ld.ellipse((-size * 0.1, -size * 0.15, size * 0.75, size * 0.7), fill=(255, 245, 210, 55))
    light_layer = light_layer.filter(ImageFilter.GaussianBlur(36))

    # cool shadow on lower-right
    shade_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade_layer)
    sd.ellipse((size * 0.25, size * 0.35, size * 1.1, size * 1.05), fill=(*dark, 35))
    shade_layer = shade_layer.filter(ImageFilter.GaussianBlur(40))

    img = Image.alpha_composite(img, foliage)
    img = Image.alpha_composite(img, shade_layer)
    img = Image.alpha_composite(img, light_layer)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, mask=mask)
    out = Image.alpha_composite(out, ink_stroke(mask, width=9))
    rgb = Image.new("RGB", (size, size), mid)
    rgb.paste(out.convert("RGB"), mask=out.split()[-1])
    rgb = ImageEnhance.Color(rgb).enhance(1.28)
    rgb = ImageEnhance.Contrast(rgb).enhance(1.18)
    rgb = ImageEnhance.Sharpness(rgb).enhance(1.25)
    return rgb


def paint_bark_illustration(size, bark, seed, mask):
    rng = random.Random(seed)
    light = mix(bark, (255, 220, 170), 0.3)
    dark = mix(bark, (25, 15, 10), 0.55)
    img = paper(size, bark, seed, 16).convert("RGBA")
    d = ImageDraw.Draw(img)
    # vertical grain
    for _ in range(110):
        x = rng.randint(0, size)
        y0 = rng.randint(0, size // 6)
        y1 = rng.randint(size // 2, size)
        col = mix(bark, dark if rng.random() < 0.6 else light, rng.uniform(0.2, 0.6))
        d.line((x, y0, x + rng.randint(-6, 6), y1), fill=(*col, rng.randint(60, 140)), width=rng.randint(1, 3))
    # moss patches
    for _ in range(12):
        x, y = rng.randint(0, size), rng.randint(0, size)
        r = rng.randint(12, 40)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(70, 110, 55, rng.randint(40, 90)))
    # knothole
    kx, ky = size // 2 + rng.randint(-size // 10, size // 10), size // 2 + rng.randint(-size // 8, size // 8)
    kr = size // 18
    d.ellipse((kx - kr, ky - kr, kx + kr, ky + kr), fill=(*dark, 210))
    d.ellipse((kx - kr // 2, ky - kr // 2, kx + kr // 2, ky + kr // 2), fill=(*mix(bark, light, 0.2), 180))
    # highlight edge
    d.rectangle((int(size * 0.12), 0, int(size * 0.2), size), fill=(255, 230, 180, 28))
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, mask=mask)
    out = Image.alpha_composite(out, ink_stroke(mask, width=6))
    rgb = Image.new("RGB", (size, size), bark)
    rgb.paste(out.convert("RGB"), mask=out.split()[-1])
    return ImageEnhance.Contrast(rgb).enhance(1.1)


def paint_backdrop(size, sky, ground, magic, seed):
    rng = random.Random(seed)
    img = Image.new("RGB", (size, size))
    px = img.load()
    horizon = int(size * 0.6)
    for y in range(size):
        if y < horizon:
            t = y / horizon
            col = mix(mix(sky, (255, 255, 255), 0.12), mix(sky, (255, 200, 150), 0.35), t)
        else:
            t = (y - horizon) / max(size - horizon, 1)
            col = mix(mix(ground, (180, 200, 90), 0.2), mix(ground, (40, 55, 25), 0.4), t)
        for x in range(size):
            px[x, y] = tuple(clamp(col[i] + rng.randint(-8, 8)) for i in range(3))

    d = ImageDraw.Draw(img, "RGBA")
    # layered hills
    for layer in range(4):
        yb = int(horizon - 10 + layer * 18)
        pts = [(0, size), (0, yb)]
        for i in range(0, size + 1, 28):
            h = 35 * math.sin(i * 0.012 + layer + seed * 0.1) + 18 * math.sin(i * 0.04 + layer)
            pts.append((i, int(yb - h - layer * 8)))
        pts += [(size, yb), (size, size)]
        col = mix(ground, sky, 0.15 + layer * 0.12)
        d.polygon(pts, fill=(*col, 70 + layer * 25))

    # clouds
    for _ in range(10):
        cx, cy = rng.randint(0, size), rng.randint(size // 30, horizon // 2)
        for _k in range(5):
            ox, oy = rng.randint(-50, 50), rng.randint(-18, 18)
            rw, rh = rng.randint(40, 100), rng.randint(18, 40)
            d.ellipse((cx + ox - rw, cy + oy - rh, cx + ox + rw, cy + oy + rh), fill=(255, 255, 255, rng.randint(30, 70)))

    # distant tiny tree silhouettes
    for _ in range(16):
        x = rng.randint(0, size)
        h = rng.randint(18, 50)
        y = horizon + rng.randint(5, 40)
        shade = mix(ground, (30, 40, 25), 0.55)
        d.rectangle((x - 3, y - h // 3, x + 3, y), fill=(*shade, 120))
        d.ellipse((x - h // 3, y - h, x + h // 3, y - h // 4), fill=(*shade, 110))

    # sparkles
    for _ in range(50):
        x, y = rng.randint(0, size), rng.randint(0, horizon)
        r = rng.randint(1, 3)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(*magic, rng.randint(70, 160)))

    # kraft cardboard wash + worn border
    wash = paper(size, (205, 172, 118), seed + 3, 7)
    img = Image.blend(img, wash, 0.16)
    border = ImageDraw.Draw(img)
    border.rectangle((8, 8, size - 9, size - 9), outline=(140, 100, 60), width=8)
    border.rectangle((18, 18, size - 19, size - 19), outline=(170, 130, 85), width=2)
    # masking tape corners
    for box in [(30, 30, 160, 70), (size - 160, 40, size - 30, 85), (40, size - 80, 180, size - 35)]:
        border.rectangle(box, fill=(220, 195, 140))
    img = ImageEnhance.Color(img).enhance(1.1)
    return img.filter(ImageFilter.GaussianBlur(0.4))


def cardboard_back(size, seed):
    rng = random.Random(seed)
    base = (198, 154, 98)
    img = paper(size, base, seed, 12)
    d = ImageDraw.Draw(img, "RGBA")
    for _ in range(160):
        x0, y0 = rng.randint(0, size), rng.randint(0, size)
        d.line((x0, y0, x0 + rng.randint(-50, 50), y0 + rng.randint(-6, 6)), fill=(150, 110, 70, rng.randint(15, 40)), width=1)
    # shipping marks
    d.rectangle((int(size * 0.58), int(size * 0.1), int(size * 0.9), int(size * 0.26)), outline=(120, 85, 50, 140), width=4)
    try:
        d.text((int(size * 0.61), int(size * 0.14)), "STAGE PROP", fill=(120, 85, 50, 150))
        d.text((int(size * 0.61), int(size * 0.18)), "HANDLE WITH CARE", fill=(120, 85, 50, 120))
    except Exception:
        pass
    for _ in range(20):
        x, y = rng.randint(0, size), rng.randint(0, size)
        r = rng.randint(10, 36)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(230, 200, 150, rng.randint(18, 40)))
    # soft crease
    d.line((0, int(size * 0.33), size, int(size * 0.38)), fill=(150, 110, 70, 50), width=6)
    return img.filter(ImageFilter.GaussianBlur(0.5))


def cardboard_edge(size=768, seed=3):
    rng = random.Random(seed)
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            wave = 0.5 + 0.5 * math.sin(x * 0.42)
            kraft = 190 + int(30 * wave) + rng.randint(-5, 5)
            # liner / flute / liner sandwich along Y
            band = (y / size) * 6.0
            layer = int(band) % 3
            if layer == 1:
                c = (kraft - 35, kraft - 65, kraft - 100)
            else:
                c = (kraft + 8, kraft - 28, kraft - 70)
            px[x, y] = tuple(clamp(v) for v in c)
    return img


def make_tree_sheet(v):
    """Combined front texture (trunk+canopy) for optional use + separate maps."""
    trunk, canopy, accent = shapes(v["build"])
    polys = [trunk]
    if canopy is not None:
        polys += [canopy, accent]
    else:
        polys += accent
    b = bounds(polys)

    if canopy is not None:
        cmask = mask_from_poly(canopy, b)
        amask = mask_from_poly(accent, b)
        canopy_tex = paint_canopy_illustration(SIZE, v["leaf"], v["magic"], hash(v["id"]) % 10000, "blobs" if v["build"] not in ("heart", "star", "pine") else v["build"] if v["build"] in ("heart", "star") else "blobs", cmask)
        # accent overlay slightly brighter
        accent_tex = paint_canopy_illustration(SIZE, mix(v["leaf"], v["magic"], 0.15), v["magic"], hash(v["id"] + "a") % 10000, "blobs", amask)
        canopy_tex.save(TEX / f"{v['id']}_canopy.png")
        accent_tex.save(TEX / f"{v['id']}_accent.png")
    else:
        # pine tiers share canopy texture
        umask = Image.new("L", (SIZE, SIZE), 0)
        for tri in accent:
            umask = ImageChops_lighter(umask, mask_from_poly(tri, b))
        canopy_tex = paint_canopy_illustration(SIZE, v["leaf"], v["magic"], hash(v["id"]) % 10000, "pine", umask)
        canopy_tex.save(TEX / f"{v['id']}_canopy.png")
        canopy_tex.save(TEX / f"{v['id']}_accent.png")

    tmask = mask_from_poly(trunk, b)
    bark = paint_bark_illustration(SIZE, v["bark"], hash(v["id"] + "bark") % 10000, tmask)
    bark.save(TEX / f"{v['id']}_bark.png")
    paint_backdrop(SIZE, v["sky"], v["ground"], v["magic"], hash(v["id"] + "bg") % 10000).save(TEX / f"{v['id']}_backdrop.png")
    print("textures", v["id"])


def ImageChops_lighter(a, b):
    from PIL import ImageChops

    return ImageChops.lighter(a, b)


def main():
    cardboard_back(SIZE, 99).save(TEX / "_shared_cardboard_back.png")
    cardboard_edge().save(TEX / "_shared_cardboard_edge.png")
    for v in VARIANTS:
        make_tree_sheet(v)
    print("DONE textures")


if __name__ == "__main__":
    main()
