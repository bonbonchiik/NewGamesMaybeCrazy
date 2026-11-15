"""Shared silhouette outlines for textures + Blender meshes."""

from __future__ import annotations

import math


def ensure_ccw(outline):
    area = 0.0
    for i, (x0, z0) in enumerate(outline):
        x1, z1 = outline[(i + 1) % len(outline)]
        area += x0 * z1 - x1 * z0
    return outline if area >= 0 else list(reversed(outline))


def smooth_outline(outline, iters=2):
    pts = list(outline)
    for _ in range(iters):
        n = len(pts)
        nxt = []
        for i in range(n):
            p0, p1, p2 = pts[i - 1], pts[i], pts[(i + 1) % n]
            nxt.append(((p0[0] + 2 * p1[0] + p2[0]) / 4.0, (p0[1] + 2 * p1[1] + p2[1]) / 4.0))
        pts = nxt
    return pts


def union_blob_outline(blobs, samples=140):
    cx = sum(b[0] for b in blobs) / len(blobs)
    cz = sum(b[1] for b in blobs) / len(blobs)
    pts = []
    for i in range(samples):
        ang = (i / samples) * math.tau
        best = None
        best_d = -1.0
        for step in range(1, 140):
            d = step * 0.035
            x = cx + math.cos(ang) * d
            z = cz + math.sin(ang) * d
            inside = any(((x - bx) / max(rx, 1e-6)) ** 2 + ((z - bz) / max(rz, 1e-6)) ** 2 <= 1.0 for bx, bz, rx, rz in blobs)
            if inside and d > best_d:
                best_d, best = d, (x, z)
            if not inside and best is not None:
                break
        if best is None:
            bx, bz, rx, rz = blobs[0]
            best = (bx + math.cos(ang) * rx, bz + math.sin(ang) * rz)
        pts.append(best)
    return smooth_outline(pts, 2)


def trunk_poly(bottom_w, top_w, height, lean=0.0, bend=0.0):
    h1 = height * 0.45
    return [
        (-bottom_w * 0.5, 0.0),
        (bottom_w * 0.5, 0.0),
        (top_w * 0.5 + lean * 0.35 + bend, h1),
        (top_w * 0.5 + lean, height),
        (-top_w * 0.5 + lean, height),
        (-top_w * 0.5 + lean * 0.35 - bend, h1),
    ]


def heart_outline(cx, cz, s, n=90):
    pts = []
    for i in range(n):
        t = math.tau * i / n
        x = s * 16 * math.sin(t) ** 3
        z = s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
        pts.append((cx + x / 16.0, cz + z / 16.0 + s * 0.2))
    return smooth_outline(pts, 1)


def star_outline(cx, cz, r_out, r_in, points=5):
    pts = []
    for i in range(points * 2):
        ang = -math.pi / 2 + (i * math.pi / points)
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + math.cos(ang) * r, cz + math.sin(ang) * r))
    return pts


def shapes(build: str):
    if build == "oak":
        trunk = trunk_poly(0.62, 0.3, 1.4, lean=0.03)
        canopy = union_blob_outline(
            [
                (0.0, 2.45, 1.45, 1.15),
                (-0.85, 2.2, 0.95, 0.85),
                (0.85, 2.2, 0.95, 0.85),
                (0.0, 3.25, 1.0, 0.8),
                (-0.35, 2.85, 0.7, 0.55),
                (0.4, 2.9, 0.65, 0.5),
            ]
        )
        accent = union_blob_outline([(0.15, 2.7, 0.7, 0.55), (-0.55, 2.4, 0.55, 0.45)], 90)
        return trunk, canopy, accent
    if build == "willow":
        trunk = trunk_poly(0.45, 0.22, 1.65, lean=0.55, bend=0.22)
        canopy = union_blob_outline(
            [
                (0.65, 2.55, 1.3, 0.95),
                (0.1, 2.1, 1.0, 0.8),
                (1.15, 2.15, 0.95, 0.75),
                (0.45, 1.55, 0.75, 0.65),
                (-0.25, 1.75, 0.6, 0.8),
                (0.9, 1.7, 0.55, 0.7),
            ],
            160,
        )
        accent = union_blob_outline([(0.35, 1.85, 0.55, 0.7), (0.95, 2.0, 0.45, 0.55)], 80)
        return trunk, canopy, accent
    if build == "heart":
        trunk = trunk_poly(0.42, 0.22, 1.25)
        canopy = heart_outline(0.0, 2.25, 1.45, 96)
        accent = heart_outline(0.0, 2.3, 0.85, 70)
        return trunk, canopy, accent
    if build == "pine":
        trunk = trunk_poly(0.38, 0.2, 1.0)
        tiers = [
            [(-1.15, 1.15), (1.15, 1.15), (0.0, 2.05)],
            [(-0.95, 1.85), (0.95, 1.85), (0.0, 2.7)],
            [(-0.72, 2.45), (0.72, 2.45), (0.0, 3.25)],
        ]
        return trunk, None, tiers
    if build == "birch":
        trunk = trunk_poly(0.3, 0.16, 2.2, lean=-0.1, bend=0.06)
        canopy = union_blob_outline(
            [(-0.2, 3.0, 0.95, 1.05), (0.5, 3.15, 0.75, 0.85), (-0.65, 3.3, 0.6, 0.7), (0.05, 3.75, 0.7, 0.6)],
            130,
        )
        accent = union_blob_outline([(0.25, 3.25, 0.45, 0.4)], 60)
        return trunk, canopy, accent
    if build == "mushroom":
        trunk = trunk_poly(0.55, 0.34, 1.15)
        canopy = union_blob_outline(
            [(0.0, 1.95, 1.85, 0.6), (-1.15, 1.8, 0.8, 0.45), (1.15, 1.8, 0.8, 0.45), (0.0, 2.3, 1.35, 0.4)],
            150,
        )
        accent = union_blob_outline([(0.0, 2.05, 1.1, 0.28)], 70)
        return trunk, canopy, accent
    if build == "star":
        trunk = trunk_poly(0.4, 0.2, 1.3)
        canopy = star_outline(0.0, 2.45, 1.55, 0.72, 5)
        accent = star_outline(0.0, 2.45, 0.95, 0.45, 5)
        return trunk, canopy, accent
    trunk = [
        (-0.3, 0.0),
        (0.3, 0.0),
        (0.42, 0.55),
        (0.18, 1.05),
        (-0.28, 1.5),
        (-0.05, 1.95),
        (-0.38, 1.95),
        (-0.6, 1.5),
        (-0.12, 1.05),
        (0.1, 0.55),
    ]
    canopy = union_blob_outline(
        [(-0.4, 2.7, 1.2, 1.0), (0.65, 2.45, 1.05, 0.85), (-1.0, 2.3, 0.75, 0.65), (0.15, 3.35, 0.85, 0.6)],
        150,
    )
    accent = union_blob_outline([(0.35, 2.65, 0.55, 0.45)], 60)
    return trunk, canopy, accent


VARIANTS = [
    dict(id="01_storybook_oak", title="Storybook Oak", build="oak", leaf=(52, 128, 64), bark=(118, 74, 44), sky=(126, 186, 232), ground=(96, 148, 72), magic=(255, 220, 120)),
    dict(id="02_crooked_willow", title="Crooked Moon Willow", build="willow", leaf=(40, 122, 118), bark=(98, 78, 58), sky=(64, 82, 138), ground=(74, 98, 64), magic=(180, 220, 255)),
    dict(id="03_candy_heart", title="Candy Heart Tree", build="heart", leaf=(214, 84, 128), bark=(142, 86, 58), sky=(236, 188, 220), ground=(148, 188, 96), magic=(255, 180, 210)),
    dict(id="04_tiered_pine", title="Tiered Enchanted Pine", build="pine", leaf=(28, 102, 72), bark=(104, 66, 40), sky=(108, 156, 198), ground=(88, 122, 64), magic=(180, 255, 200)),
    dict(id="05_moonlit_birch", title="Moonlit Birch", build="birch", leaf=(132, 186, 158), bark=(228, 222, 208), sky=(42, 52, 102), ground=(58, 74, 54), magic=(220, 230, 255)),
    dict(id="06_mushroom_canopy", title="Mushroom Canopy Tree", build="mushroom", leaf=(224, 108, 78), bark=(128, 82, 52), sky=(158, 204, 232), ground=(112, 156, 74), magic=(255, 230, 160)),
    dict(id="07_starleaf", title="Starleaf Wonder", build="star", leaf=(214, 188, 48), bark=(108, 70, 44), sky=(108, 88, 168), ground=(100, 138, 68), magic=(255, 250, 180)),
    dict(id="08_twisted_path", title="Twisted Path Tree", build="twisted", leaf=(70, 148, 72), bark=(124, 76, 46), sky=(242, 196, 118), ground=(138, 128, 68), magic=(255, 200, 90)),
]
