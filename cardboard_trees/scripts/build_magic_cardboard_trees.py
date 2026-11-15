"""
Generate magic-tale cardboard stage trees for Unreal.
Front: painted / "normal" fairy-tale tree.
Back + edges + backdrop: cardboard.
"""

from __future__ import annotations

import math
import os
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

ROOT = Path("/workspace/cardboard_trees")
EXPORT_FBX = ROOT / "exports" / "fbx"
EXPORT_GLB = ROOT / "exports" / "glb"
RENDERS = ROOT / "renders"
BLEND = ROOT / "blend"

for p in (EXPORT_FBX, EXPORT_GLB, RENDERS, BLEND):
    p.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene helpers
# ---------------------------------------------------------------------------

def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 32
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 1280
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.55, 0.72, 0.86, 1.0)
    bg.inputs[1].default_value = 0.85


def link_object(obj: bpy.types.Object) -> bpy.types.Object:
    col = bpy.context.collection
    col.objects.link(obj)
    return obj


def new_mesh_object(name: str, mesh: bpy.types.Mesh) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, mesh)
    return link_object(obj)


# ---------------------------------------------------------------------------
# Materials
# ---------------------------------------------------------------------------

def make_paint_material(name: str, base: tuple, roughness: float = 0.55) -> bpy.types.Material:
    """Storybook gouache-style front paint with soft blotches."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (560, 0)
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (280, 0)
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.2
    elif "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = 0.2

    tex = nodes.new("ShaderNodeTexCoord")
    tex.location = (-700, 0)
    noise = nodes.new("ShaderNodeTexNoise")
    noise.location = (-480, 40)
    noise.inputs["Scale"].default_value = 6.5
    noise.inputs["Detail"].default_value = 10.0
    noise.inputs["Roughness"].default_value = 0.55
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-200, 40)
    ramp.color_ramp.elements[0].position = 0.30
    ramp.color_ramp.elements[0].color = (
        max(base[0] * 0.62, 0.0),
        max(base[1] * 0.62, 0.0),
        max(base[2] * 0.62, 0.0),
        1.0,
    )
    mid = ramp.color_ramp.elements.new(0.55)
    mid.color = (*base, 1.0)
    ramp.color_ramp.elements[-1].position = 0.85
    ramp.color_ramp.elements[-1].color = (
        min(base[0] * 1.25 + 0.05, 1.0),
        min(base[1] * 1.25 + 0.05, 1.0),
        min(base[2] * 1.15 + 0.02, 1.0),
        1.0,
    )
    links.new(tex.outputs["Object"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_cardboard_material(name: str = "Cardboard") -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (700, 0)
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (420, 0)
    bsdf.inputs["Roughness"].default_value = 0.92
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.08
    elif "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = 0.08

    tex_coord = nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-700, 0)
    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-500, 0)
    mapping.inputs["Scale"].default_value = (14.0, 1.0, 1.0)

    wave = nodes.new("ShaderNodeTexWave")
    wave.location = (-280, 80)
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.inputs["Scale"].default_value = 18.0
    wave.inputs["Distortion"].default_value = 1.2
    wave.inputs["Detail"].default_value = 3.0

    noise = nodes.new("ShaderNodeTexNoise")
    noise.location = (-280, -140)
    noise.inputs["Scale"].default_value = 25.0
    noise.inputs["Detail"].default_value = 10.0

    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.location = (80, 40)
    mix.inputs["Factor"].default_value = 0.35
    mix.inputs["A"].default_value = (0.72, 0.55, 0.32, 1.0)  # kraft
    mix.inputs["B"].default_value = (0.58, 0.42, 0.24, 1.0)  # flute shadow

    links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], wave.inputs["Vector"])
    links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    links.new(wave.outputs["Fac"], mix.inputs["Factor"])
    links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    links.new(noise.outputs["Fac"], bsdf.inputs["Roughness"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_backdrop_paint(name: str, sky: tuple, ground: tuple) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.78
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.12
    elif "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = 0.12

    tex = nodes.new("ShaderNodeTexCoord")
    sep = nodes.new("ShaderNodeSeparateXYZ")
    # Object Z is ~0..4 for backdrop height — remap
    map_range = nodes.new("ShaderNodeMapRange")
    map_range.inputs["From Min"].default_value = 0.0
    map_range.inputs["From Max"].default_value = 4.0
    map_range.inputs["To Min"].default_value = 0.0
    map_range.inputs["To Max"].default_value = 1.0

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.18
    ramp.color_ramp.elements[0].color = (*ground, 1.0)
    mid = ramp.color_ramp.elements.new(0.42)
    mid.color = (
        min(ground[0] * 0.55 + sky[0] * 0.45, 1.0),
        min(ground[1] * 0.45 + sky[1] * 0.55, 1.0),
        min(ground[2] * 0.35 + sky[2] * 0.65, 1.0),
        1.0,
    )
    ramp.color_ramp.elements[-1].position = 0.78
    ramp.color_ramp.elements[-1].color = (*sky, 1.0)

    # subtle cardboard wash noise over paint
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 4.0
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["Factor"].default_value = 0.18
    mix.inputs["B"].default_value = (0.72, 0.58, 0.38, 1.0)

    links.new(tex.outputs["Object"], sep.inputs["Vector"])
    links.new(sep.outputs["Z"], map_range.inputs["Value"])
    links.new(map_range.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], mix.inputs["A"])
    links.new(noise.outputs["Fac"], mix.inputs["Factor"])
    links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


# ---------------------------------------------------------------------------
# Geometry builders
# ---------------------------------------------------------------------------

def ensure_ccw(outline: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """Ensure counter-clockwise winding in XZ (X right, Z up) so +Y is front."""
    area = 0.0
    for i, (x0, z0) in enumerate(outline):
        x1, z1 = outline[(i + 1) % len(outline)]
        area += x0 * z1 - x1 * z0
    if area < 0:
        return list(reversed(outline))
    return outline


def silhouette_to_cardboard(
    name: str,
    outline: list[tuple[float, float]],
    thickness: float,
    front_mat: bpy.types.Material,
    back_mat: bpy.types.Material,
    edge_mat: bpy.types.Material,
) -> bpy.types.Object:
    """Extrude a 2D outline into a cardboard slab with front/back/edge materials."""
    outline = ensure_ccw(outline)
    bm = bmesh.new()
    verts = [bm.verts.new((x, 0.0, z)) for x, z in outline]
    face = bm.faces.new(verts)
    bm.faces.ensure_lookup_table()
    bm.normal_update()

    # Ensure face points toward +Y (front of stage)
    if face.normal.y < 0:
        face.normal_flip()
        bm.normal_update()

    res = bmesh.ops.extrude_face_region(bm, geom=[face])
    extruded = [e for e in res["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=extruded, vec=Vector((0.0, -thickness, 0.0)))

    bm.faces.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    bm.verts.ensure_lookup_table()
    bm.normal_update()

    # Assign by face-center depth (more reliable than normals after extrude)
    # Front stays near y=0, back near y=-thickness
    for f in bm.faces:
        cy = f.calc_center_median().y
        if cy > -thickness * 0.25:
            f.material_index = 0  # front paint
        elif cy < -thickness * 0.75:
            f.material_index = 1  # cardboard back
        else:
            f.material_index = 2  # cardboard edge

    mesh = bpy.data.meshes.new(name + "_Mesh")
    # Slot order must exist before/with faces — set indices after slots are attached
    mesh.materials.append(front_mat)
    mesh.materials.append(back_mat)
    mesh.materials.append(edge_mat)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

    # Re-apply indices on the Mesh (bmesh indices can be lost around material slot changes)
    for p in mesh.polygons:
        # classify by local Y of face center
        cy = 0.0
        for vi in p.vertices:
            cy += mesh.vertices[vi].co.y
        cy /= max(len(p.vertices), 1)
        if cy > -thickness * 0.25:
            p.material_index = 0
        elif cy < -thickness * 0.75:
            p.material_index = 1
        else:
            p.material_index = 2

    obj = new_mesh_object(name, mesh)
    return obj


def circle_pts(cx: float, cz: float, rx: float, rz: float, n: int = 24, start: float = 0.0, end: float = math.tau) -> list[tuple[float, float]]:
    pts = []
    for i in range(n):
        t = start + (end - start) * (i / n)
        pts.append((cx + math.cos(t) * rx, cz + math.sin(t) * rz))
    return pts


def union_blob_outline(blobs: list[tuple[float, float, float, float]], samples: int = 72) -> list[tuple[float, float]]:
    """Approximate soft canopy silhouette by angular max-radius sampling of ellipses."""
    # blobs: cx, cz, rx, rz
    pts = []
    for i in range(samples):
        ang = (i / samples) * math.tau
        # sample outward from average center
        cx = sum(b[0] for b in blobs) / len(blobs)
        cz = sum(b[1] for b in blobs) / len(blobs)
        # find farthest intersection-ish by testing radii along ray
        best = None
        best_d = -1.0
        for step in range(1, 80):
            d = step * 0.05
            x = cx + math.cos(ang) * d
            z = cz + math.sin(ang) * d
            inside = False
            for bx, bz, rx, rz in blobs:
                if ((x - bx) / max(rx, 1e-6)) ** 2 + ((z - bz) / max(rz, 1e-6)) ** 2 <= 1.0:
                    inside = True
                    break
            if inside and d > best_d:
                best_d = d
                best = (x, z)
            if not inside and best is not None:
                break
        if best is None:
            # fallback on first blob rim
            bx, bz, rx, rz = blobs[0]
            best = (bx + math.cos(ang) * rx, bz + math.sin(ang) * rz)
        pts.append(best)
    return pts


def trunk_poly(bottom_w: float, top_w: float, height: float, lean: float = 0.0, bend: float = 0.0) -> list[tuple[float, float]]:
    """Trapezoid trunk with optional lean/bend, clockwise from bottom-left."""
    h1 = height * 0.45
    h2 = height
    return [
        (-bottom_w * 0.5, 0.0),
        (bottom_w * 0.5, 0.0),
        (top_w * 0.5 + lean * 0.35 + bend, h1),
        (top_w * 0.5 + lean, h2),
        (-top_w * 0.5 + lean, h2),
        (-top_w * 0.5 + lean * 0.35 - bend, h1),
    ]


def merge_trunk_and_canopy(trunk: list[tuple[float, float]], canopy: list[tuple[float, float]], join_z: float) -> list[tuple[float, float]]:
    """
    Build a single outline: left trunk up, around canopy, down right trunk.
    Assumes canopy roughly sits above join_z and overlaps trunk top in X.
    """
    # Sort canopy by angle around its centroid for a clean loop
    cx = sum(p[0] for p in canopy) / len(canopy)
    cz = sum(p[1] for p in canopy) / len(canopy)
    canopy_sorted = sorted(canopy, key=lambda p: math.atan2(p[1] - cz, p[0] - cx))

    # Find left/right attachment near join_z on canopy
    left_idx = min(range(len(canopy_sorted)), key=lambda i: (abs(canopy_sorted[i][1] - join_z), canopy_sorted[i][0]))
    # walk to find leftmost near bottom of canopy
    bottomish = [i for i, p in enumerate(canopy_sorted) if p[1] <= join_z + 0.35]
    if not bottomish:
        bottomish = list(range(len(canopy_sorted)))
    left_i = min(bottomish, key=lambda i: canopy_sorted[i][0])
    right_i = max(bottomish, key=lambda i: canopy_sorted[i][0])

    # trunk points bottom-left -> bottom-right -> up-right, then canopy arc to left, then down-left
    t_bl, t_br = trunk[0], trunk[1]
    # upper trunk points (leaned)
    t_ur = max(trunk[2:], key=lambda p: (p[1], p[0]))
    t_ul = min(trunk[2:], key=lambda p: (p[0] - p[1] * 0.01,))
    # better: use original order
    # trunk_poly order: bl, br, mid_r, ur, ul, mid_l
    bl, br, mr, ur, ul, ml = trunk

    # Canopy arc from right_i going counterclockwise (up and around) to left_i
    arc = []
    n = len(canopy_sorted)
    i = right_i
    for _ in range(n):
        arc.append(canopy_sorted[i])
        if i == left_i and len(arc) > 3:
            break
        i = (i + 1) % n

    outline = [bl, br, mr, ur] + arc + [ul, ml]
    # remove near-duplicates
    cleaned = [outline[0]]
    for p in outline[1:]:
        if (p[0] - cleaned[-1][0]) ** 2 + (p[1] - cleaned[-1][1]) ** 2 > 1e-5:
            cleaned.append(p)
    return cleaned


def make_backdrop(name: str, width: float, height: float, thickness: float, front_mat, back_mat, edge_mat) -> bpy.types.Object:
    # Scalloped storybook cardboard set: CCW BL -> BR -> top right-to-left
    scallops = 5
    outline = [(-width * 0.5, 0.0), (width * 0.5, 0.0)]
    for i in range(scallops + 1):
        t = i / scallops
        x = width * 0.5 - width * t
        bump = 0.18 * abs(math.sin(t * math.pi * scallops))
        outline.append((x, height + bump))
    obj = silhouette_to_cardboard(name, outline, thickness, front_mat, back_mat, edge_mat)
    obj.location.y = -1.15
    return obj


# ---------------------------------------------------------------------------
# Variants
# ---------------------------------------------------------------------------

VARIANTS = []


def define_variants():
    global VARIANTS
    cardboard = None  # filled later per scene

    VARIANTS = [
        {
            "id": "01_storybook_oak",
            "title": "Storybook Oak",
            "blurb": "Classic round canopy, warm greens, sturdy trunk — reliable fairy-tale hero tree.",
            "bark": (0.42, 0.26, 0.14),
            "leaf": (0.28, 0.55, 0.22),
            "sky": (0.55, 0.75, 0.92),
            "ground": (0.55, 0.70, 0.32),
            "thickness": 0.08,
            "build": build_storybook_oak,
        },
        {
            "id": "02_crooked_willow",
            "title": "Crooked Moon Willow",
            "blurb": "Leaning trunk, drooping lobes, cooler teal leaves — slightly spooky magic.",
            "bark": (0.35, 0.28, 0.22),
            "leaf": (0.22, 0.48, 0.42),
            "sky": (0.35, 0.42, 0.62),
            "ground": (0.40, 0.48, 0.30),
            "thickness": 0.07,
            "build": build_crooked_willow,
        },
        {
            "id": "03_candy_heart",
            "title": "Candy Heart Tree",
            "blurb": "Heart-shaped canopy, rosy foliage — confectionary storybook romance.",
            "bark": (0.55, 0.32, 0.22),
            "leaf": (0.78, 0.32, 0.48),
            "sky": (0.92, 0.78, 0.88),
            "ground": (0.72, 0.82, 0.45),
            "thickness": 0.075,
            "build": build_candy_heart,
        },
        {
            "id": "04_tiered_pine",
            "title": "Tiered Enchanted Pine",
            "blurb": "Stacked triangular tiers like a cardboard Christmas pine with deep forest paint.",
            "bark": (0.38, 0.24, 0.14),
            "leaf": (0.16, 0.38, 0.24),
            "sky": (0.45, 0.62, 0.78),
            "ground": (0.45, 0.55, 0.28),
            "thickness": 0.08,
            "build": build_tiered_pine,
        },
        {
            "id": "05_moonlit_birch",
            "title": "Moonlit Birch",
            "blurb": "Tall pale trunk, silver-mint canopy — quiet night-path tree.",
            "bark": (0.82, 0.80, 0.74),
            "leaf": (0.55, 0.72, 0.62),
            "sky": (0.22, 0.28, 0.48),
            "ground": (0.30, 0.38, 0.28),
            "thickness": 0.06,
            "build": build_moonlit_birch,
        },
        {
            "id": "06_mushroom_canopy",
            "title": "Mushroom Canopy Tree",
            "blurb": "Wide toadstool-like crown on a short trunk — whimsical woodland set piece.",
            "bark": (0.48, 0.30, 0.18),
            "leaf": (0.86, 0.42, 0.32),
            "sky": (0.70, 0.85, 0.92),
            "ground": (0.58, 0.72, 0.35),
            "thickness": 0.09,
            "build": build_mushroom_canopy,
        },
        {
            "id": "07_starleaf",
            "title": "Starleaf Wonder",
            "blurb": "Star-shaped foliage mass with golden-green paint — wish-tree energy.",
            "bark": (0.40, 0.25, 0.16),
            "leaf": (0.72, 0.68, 0.22),
            "sky": (0.48, 0.40, 0.70),
            "ground": (0.50, 0.62, 0.30),
            "thickness": 0.07,
            "build": build_starleaf,
        },
        {
            "id": "08_twisted_path",
            "title": "Twisted Path Tree",
            "blurb": "S-curve trunk and lopsided canopy — feels like a trail marker in a magic wood.",
            "bark": (0.45, 0.28, 0.16),
            "leaf": (0.34, 0.58, 0.28),
            "sky": (0.95, 0.82, 0.55),
            "ground": (0.62, 0.58, 0.28),
            "thickness": 0.08,
            "build": build_twisted_path,
        },
    ]


def build_storybook_oak(v, front_leaf, front_bark, cardboard):
    trunk = trunk_poly(0.55, 0.28, 1.35, lean=0.02)
    canopy = union_blob_outline(
        [
            (0.0, 2.35, 1.35, 1.05),
            (-0.75, 2.15, 0.85, 0.75),
            (0.75, 2.15, 0.85, 0.75),
            (0.0, 3.05, 0.9, 0.7),
        ],
        samples=80,
    )
    # Two-part cardboard: trunk slab + canopy slab parented, both with dual materials
    # Use single merged outline for clean cutout
    outline = merge_trunk_and_canopy(trunk, canopy, join_z=1.35)
    # Paint: use leaf for most faces won't split trunk/leaf in one mesh easily —
    # so create two meshes: trunk + canopy overlapping slightly (stage prop style)
    trunk_outline = trunk
    canopy_outline = canopy
    t = silhouette_to_cardboard(f"{v['id']}_Trunk", trunk_outline, v["thickness"], front_bark, cardboard, cardboard)
    c = silhouette_to_cardboard(f"{v['id']}_Canopy", canopy_outline, v["thickness"], front_leaf, cardboard, cardboard)
    return [t, c]


def build_crooked_willow(v, front_leaf, front_bark, cardboard):
    trunk = trunk_poly(0.42, 0.2, 1.55, lean=0.45, bend=0.18)
    canopy = union_blob_outline(
        [
            (0.55, 2.4, 1.2, 0.85),
            (0.05, 2.0, 0.9, 0.7),
            (1.0, 2.05, 0.85, 0.65),
            (0.4, 1.55, 0.7, 0.55),
            (-0.2, 1.7, 0.55, 0.7),
        ],
        samples=84,
    )
    t = silhouette_to_cardboard(f"{v['id']}_Trunk", trunk, v["thickness"], front_bark, cardboard, cardboard)
    c = silhouette_to_cardboard(f"{v['id']}_Canopy", canopy, v["thickness"], front_leaf, cardboard, cardboard)
    return [t, c]


def heart_outline(cx: float, cz: float, s: float, n: int = 48) -> list[tuple[float, float]]:
    pts = []
    for i in range(n):
        t = math.tau * i / n
        # classic parametric heart, scaled/centered
        x = s * 16 * math.sin(t) ** 3
        z = s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
        pts.append((cx + x / 16.0, cz + z / 16.0 + s * 0.2))
    return pts


def build_candy_heart(v, front_leaf, front_bark, cardboard):
    trunk = trunk_poly(0.4, 0.22, 1.2, lean=0.0)
    canopy = heart_outline(0.0, 2.15, 1.35, n=56)
    t = silhouette_to_cardboard(f"{v['id']}_Trunk", trunk, v["thickness"], front_bark, cardboard, cardboard)
    c = silhouette_to_cardboard(f"{v['id']}_Canopy", canopy, v["thickness"], front_leaf, cardboard, cardboard)
    return [t, c]


def build_tiered_pine(v, front_leaf, front_bark, cardboard):
    trunk = trunk_poly(0.35, 0.2, 0.95)
    # three triangles as separate canopy pieces for clear cardboard tiers
    tiers = []
    specs = [
        (1.15, 1.55, 1.1),
        (1.85, 2.25, 0.9),
        (2.5, 3.05, 0.7),
    ]
    for i, (z0, z1, half) in enumerate(specs):
        tri = [(-half, z0), (half, z0), (0.0, z1)]
        tiers.append(silhouette_to_cardboard(f"{v['id']}_Tier{i+1}", tri, v["thickness"], front_leaf, cardboard, cardboard))
    t = silhouette_to_cardboard(f"{v['id']}_Trunk", trunk, v["thickness"], front_bark, cardboard, cardboard)
    return [t] + tiers


def build_moonlit_birch(v, front_leaf, front_bark, cardboard):
    trunk = trunk_poly(0.28, 0.16, 2.1, lean=-0.08, bend=0.05)
    canopy = union_blob_outline(
        [
            (-0.15, 2.85, 0.85, 0.95),
            (0.45, 3.0, 0.7, 0.75),
            (-0.55, 3.15, 0.55, 0.65),
            (0.05, 3.55, 0.65, 0.55),
        ],
        samples=70,
    )
    t = silhouette_to_cardboard(f"{v['id']}_Trunk", trunk, v["thickness"], front_bark, cardboard, cardboard)
    c = silhouette_to_cardboard(f"{v['id']}_Canopy", canopy, v["thickness"], front_leaf, cardboard, cardboard)
    return [t, c]


def build_mushroom_canopy(v, front_leaf, front_bark, cardboard):
    trunk = trunk_poly(0.5, 0.32, 1.1)
    # wide ellipse + slight scallop underside via blob union
    canopy = union_blob_outline(
        [
            (0.0, 1.85, 1.7, 0.55),
            (-1.0, 1.75, 0.7, 0.4),
            (1.0, 1.75, 0.7, 0.4),
            (0.0, 2.15, 1.2, 0.35),
        ],
        samples=80,
    )
    t = silhouette_to_cardboard(f"{v['id']}_Trunk", trunk, v["thickness"], front_bark, cardboard, cardboard)
    c = silhouette_to_cardboard(f"{v['id']}_Canopy", canopy, v["thickness"], front_leaf, cardboard, cardboard)
    return [t, c]


def star_outline(cx: float, cz: float, r_out: float, r_in: float, points: int = 5) -> list[tuple[float, float]]:
    pts = []
    for i in range(points * 2):
        ang = -math.pi / 2 + (i * math.pi / points)
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + math.cos(ang) * r, cz + math.sin(ang) * r))
    return pts


def build_starleaf(v, front_leaf, front_bark, cardboard):
    trunk = trunk_poly(0.38, 0.2, 1.25)
    canopy = star_outline(0.0, 2.35, 1.45, 0.7, points=5)
    t = silhouette_to_cardboard(f"{v['id']}_Trunk", trunk, v["thickness"], front_bark, cardboard, cardboard)
    c = silhouette_to_cardboard(f"{v['id']}_Canopy", canopy, v["thickness"], front_leaf, cardboard, cardboard)
    return [t, c]


def build_twisted_path(v, front_leaf, front_bark, cardboard):
    # Hand-authored S trunk
    trunk = [
        (-0.28, 0.0),
        (0.28, 0.0),
        (0.38, 0.55),
        (0.15, 1.05),
        (-0.25, 1.45),
        (-0.05, 1.85),
        (-0.35, 1.85),
        (-0.55, 1.45),
        (-0.15, 1.05),
        (0.08, 0.55),
    ]
    canopy = union_blob_outline(
        [
            (-0.35, 2.55, 1.1, 0.9),
            (0.55, 2.35, 0.95, 0.75),
            (-0.9, 2.2, 0.7, 0.6),
            (0.1, 3.15, 0.75, 0.55),
        ],
        samples=80,
    )
    t = silhouette_to_cardboard(f"{v['id']}_Trunk", trunk, v["thickness"], front_bark, cardboard, cardboard)
    c = silhouette_to_cardboard(f"{v['id']}_Canopy", canopy, v["thickness"], front_leaf, cardboard, cardboard)
    return [t, c]


# ---------------------------------------------------------------------------
# Export / render
# ---------------------------------------------------------------------------

def setup_camera_and_lights(look_at: Vector, distance: float = 7.5, height: float = 2.0):
    cam_data = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_data)
    link_object(cam)
    bpy.context.scene.camera = cam
    cam.location = (0.0, distance, height)
    # point at target
    direction = look_at - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam_data.lens = 45

    def add_sun(name, loc, energy, color):
        light_data = bpy.data.lights.new(name=name, type="AREA")
        light_data.energy = energy
        light_data.color = color
        light_data.size = 4.0
        light = bpy.data.objects.new(name, light_data)
        link_object(light)
        light.location = loc
        return light

    add_sun("Key", (3.5, 4.0, 5.0), 250, (1.0, 0.96, 0.9))
    add_sun("Fill", (-3.5, 3.0, 3.0), 90, (0.75, 0.85, 1.0))
    add_sun("Rim", (0.0, -4.0, 3.5), 120, (1.0, 0.9, 0.75))


def select_only(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]


def export_objects(objs, stem: str):
    select_only(objs)
    fbx_path = str(EXPORT_FBX / f"{stem}.fbx")
    glb_path = str(EXPORT_GLB / f"{stem}.glb")
    bpy.ops.export_scene.fbx(
        filepath=fbx_path,
        use_selection=True,
        apply_scale_options="FBX_SCALE_UNITS",
        object_types={"MESH"},
        mesh_smooth_type="FACE",
        add_leaf_bones=False,
        path_mode="AUTO",
        embed_textures=False,
        axis_forward="-Y",
        axis_up="Z",
    )
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
    )


def render_views(stem: str, center_z: float = 1.8, backdrop: bpy.types.Object | None = None):
    scene = bpy.context.scene
    cam = scene.camera

    # Front — painted tree + painted cardboard backdrop
    cam.location = (0.0, 7.2, center_z)
    direction = Vector((0.0, 0.0, center_z)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(RENDERS / f"{stem}_front.png")
    bpy.ops.render.render(write_still=True)

    # Back — hide backdrop so kraft cardboard tree back is visible
    if backdrop is not None:
        backdrop.hide_render = True
    cam.location = (0.0, -7.2, center_z)
    direction = Vector((0.0, 0.0, center_z)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(RENDERS / f"{stem}_back.png")
    bpy.ops.render.render(write_still=True)
    if backdrop is not None:
        backdrop.hide_render = False

    # Three-quarter — shows thickness / cardboard edge flute
    cam.location = (4.2, 5.5, center_z + 0.4)
    direction = Vector((0.0, 0.0, center_z)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(RENDERS / f"{stem}_threequarter.png")
    bpy.ops.render.render(write_still=True)


def build_variant(v: dict):
    reset_scene()
    cardboard = make_cardboard_material(f"{v['id']}_Cardboard")
    front_leaf = make_paint_material(f"{v['id']}_LeafPaint", v["leaf"], roughness=0.5)
    front_bark = make_paint_material(f"{v['id']}_BarkPaint", v["bark"], roughness=0.7)
    bg_front = make_backdrop_paint(f"{v['id']}_BackdropPaint", v["sky"], v["ground"])

    tree_parts = v["build"](v, front_leaf, front_bark, cardboard)
    backdrop = make_backdrop(
        f"{v['id']}_Backdrop",
        width=5.2,
        height=4.0,
        thickness=0.06,
        front_mat=bg_front,
        back_mat=cardboard,
        edge_mat=cardboard,
    )

    # Parent under empty for tidy export
    root = bpy.data.objects.new(v["id"], None)
    link_object(root)
    for o in tree_parts + [backdrop]:
        o.parent = root

    # Ground shadow card (optional visual only — exclude from export by not parenting to export set)
    setup_camera_and_lights(Vector((0.0, 0.0, 1.8)))

    # Save blend
    blend_path = str(BLEND / f"{v['id']}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # Exports: full set + tree-only
    export_objects(tree_parts + [backdrop], f"{v['id']}_full")
    export_objects(tree_parts, f"{v['id']}_tree_only")
    export_objects([backdrop], f"{v['id']}_backdrop_only")

    render_views(v["id"], center_z=1.9, backdrop=backdrop)
    return v


def write_catalog(variants: list[dict]):
    lines = [
        "# Magic-Tale Cardboard Trees — pick your favorites",
        "",
        "Each variant is a **stage-prop tree**: painted fairy-tale front, kraft cardboard back/edges,",
        "plus a cardboard backdrop with a simple painted sky/ground wash.",
        "",
        "Exports per variant:",
        "- `exports/fbx/<id>_full.fbx` — tree + backdrop (Unreal-friendly)",
        "- `exports/fbx/<id>_tree_only.fbx`",
        "- `exports/fbx/<id>_backdrop_only.fbx`",
        "- matching `.glb` under `exports/glb/`",
        "- source `.blend` under `blend/`",
        "- previews under `renders/` (`_front`, `_back`, `_threequarter`)",
        "",
        "Scale: ~3–3.5 m tall in Blender meters → import FBX at 100× if Unreal expects centimeters,",
        "or leave unit conversion to Unreal FBX import (usually automatic).",
        "",
    ]
    for v in variants:
        lines += [
            f"## {v['id']} — {v['title']}",
            "",
            v["blurb"],
            "",
            f"![front](renders/{v['id']}_front.png)",
            "",
            f"![back](renders/{v['id']}_back.png)",
            "",
            f"![three-quarter](renders/{v['id']}_threequarter.png)",
            "",
        ]
    (ROOT / "CATALOG.md").write_text("\n".join(lines), encoding="utf-8")


def main():
    define_variants()
    built = []
    for v in VARIANTS:
        print(f"=== Building {v['id']} — {v['title']} ===")
        build_variant(v)
        built.append(v)
    write_catalog(built)
    print("DONE", len(built))


if __name__ == "__main__":
    main()
