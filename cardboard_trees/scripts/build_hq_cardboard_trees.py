"""HQ magic-tale cardboard trees using painted silhouette textures."""

from __future__ import annotations

import math
import subprocess
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

ROOT = Path("/workspace/cardboard_trees")
sys.path.insert(0, str(ROOT / "scripts"))
from outlines import VARIANTS, ensure_ccw, shapes  # noqa: E402

EXPORT_FBX = ROOT / "exports" / "fbx"
EXPORT_GLB = ROOT / "exports" / "glb"
RENDERS = ROOT / "renders"
BLEND = ROOT / "blend"
TEX = ROOT / "textures"

for p in (EXPORT_FBX, EXPORT_GLB, RENDERS, BLEND, TEX):
    p.mkdir(parents=True, exist_ok=True)


def expand_outline(outline, amount: float):
    cx = sum(p[0] for p in outline) / len(outline)
    cz = sum(p[1] for p in outline) / len(outline)
    out = []
    for x, z in outline:
        dx, dz = x - cx, z - cz
        L = math.hypot(dx, dz) or 1.0
        out.append((x + dx / L * amount, z + dz / L * amount))
    return out


def ensure_textures():
    subprocess.check_call([sys.executable, str(ROOT / "scripts" / "paint_textures.py")])


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 64
    scene.eevee.use_gtao = True
    scene.eevee.gtao_distance = 1.2
    if hasattr(scene.eevee, "use_bloom"):
        scene.eevee.use_bloom = True
        scene.eevee.bloom_intensity = 0.04
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 1750
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.look = "Medium High Contrast"
    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    nodes = world.node_tree.nodes
    links = world.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputWorld")
    bg = nodes.new("ShaderNodeBackground")
    tex = nodes.new("ShaderNodeTexGradient")
    tex.gradient_type = "QUADRATIC"
    mapn = nodes.new("ShaderNodeMapping")
    mapn.inputs["Rotation"].default_value[0] = math.radians(90)
    coord = nodes.new("ShaderNodeTexCoord")
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (0.55, 0.62, 0.72, 1)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.78, 0.86, 0.95, 1)
    links.new(coord.outputs["Generated"], mapn.inputs["Vector"])
    links.new(mapn.outputs["Vector"], tex.inputs["Vector"])
    links.new(tex.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.7
    links.new(bg.outputs["Background"], out.inputs["Surface"])


def link_object(obj):
    bpy.context.collection.objects.link(obj)
    return obj


def load_image(path: Path):
    img = bpy.data.images.load(str(path))
    img.colorspace_settings.name = "sRGB"
    return img


def make_textured_material(name, image, roughness=0.7, specular=0.14):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Cubic"
    uv = nodes.new("ShaderNodeUVMap")
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    elif "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = specular
    links.new(uv.outputs["UV"], tex.inputs["Vector"])
    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_flat(name, color, roughness=0.95):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def project_uvs(mesh, thickness, world_bounds=None):
    if world_bounds is None:
        xs = [v.co.x for v in mesh.vertices]
        zs = [v.co.z for v in mesh.vertices]
        minx, maxx, minz, maxz = min(xs), max(xs), min(zs), max(zs)
    else:
        minx, maxx, minz, maxz = world_bounds
    dx = max(maxx - minx, 1e-5)
    dz = max(maxz - minz, 1e-5)
    mesh.uv_layers.new(name="UVMap")
    uv = mesh.uv_layers.active.data
    pad = 0.08
    for poly in mesh.polygons:
        cy = sum(mesh.vertices[i].co.y for i in poly.vertices) / len(poly.vertices)
        for li, vi in zip(poly.loop_indices, poly.vertices):
            co = mesh.vertices[vi].co
            u = pad + ((co.x - minx) / dx) * (1 - 2 * pad)
            v = pad + ((co.z - minz) / dz) * (1 - 2 * pad)
            if cy > -thickness * 0.25 or cy < -thickness * 0.75:
                uv[li].uv = (u, v)
            else:
                # Map across cardboard thickness so flute sandwich is visible
                uu = ((co.z - minz) / dz) * 3.5 + ((co.x - minx) / dx) * 1.5
                vv = (-co.y) / max(thickness, 1e-5)
                uv[li].uv = (uu, vv)


def silhouette_to_cardboard(name, outline, thickness, front_mat, back_mat, edge_mat, y_offset=0.0, world_bounds=None):
    outline = ensure_ccw(outline)
    bm = bmesh.new()
    verts = [bm.verts.new((x, 0.0, z)) for x, z in outline]
    face = bm.faces.new(verts)
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    if face.normal.y < 0:
        face.normal_flip()
        bm.normal_update()
    res = bmesh.ops.extrude_face_region(bm, geom=[face])
    extruded = [e for e in res["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=extruded, vec=Vector((0.0, -thickness, 0.0)))
    bm.normal_update()

    mesh = bpy.data.meshes.new(name + "_Mesh")
    mesh.materials.append(front_mat)
    mesh.materials.append(back_mat)
    mesh.materials.append(edge_mat)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    for p in mesh.polygons:
        cy = sum(mesh.vertices[i].co.y for i in p.vertices) / len(p.vertices)
        if cy > -thickness * 0.25:
            p.material_index = 0
        elif cy < -thickness * 0.75:
            p.material_index = 1
        else:
            p.material_index = 2
    project_uvs(mesh, thickness, world_bounds=world_bounds)
    obj = bpy.data.objects.new(name, mesh)
    link_object(obj)
    obj.location.y = y_offset
    return obj


def make_backdrop(name, width, height, thickness, front_mat, back_mat, edge_mat):
    scallops = 7
    outline = [(-width * 0.5, 0.0), (width * 0.5, 0.0)]
    for i in range(scallops + 1):
        t = i / scallops
        x = width * 0.5 - width * t
        bump = 0.2 * abs(math.sin(t * math.pi * scallops))
        outline.append((x, height + bump))
    return silhouette_to_cardboard(name, outline, thickness, front_mat, back_mat, edge_mat, y_offset=-1.4)


def setup_lights(center_z=2.05):
    def area(name, loc, energy, color, size=3.5):
        data = bpy.data.lights.new(name=name, type="AREA")
        data.energy = energy
        data.color = color
        data.size = size
        obj = bpy.data.objects.new(name, data)
        link_object(obj)
        obj.location = loc
        return obj

    area("Key", (3.5, 5.2, 5.4), 520, (1.0, 0.96, 0.9), 5.0)
    area("Fill", (-4.2, 3.8, 3.4), 160, (0.78, 0.86, 1.0), 5.5)
    area("Rim", (0.8, -4.8, 4.0), 240, (1.0, 0.92, 0.8), 3.2)
    area("Ground", (0.0, 2.2, 0.4), 70, (0.92, 0.88, 0.75), 7.0)

    cam_data = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_data)
    link_object(cam)
    bpy.context.scene.camera = cam
    cam_data.lens = 52
    cam.location = (0.0, 8.0, center_z)
    cam.rotation_euler = (Vector((0.0, 0.0, center_z)) - cam.location).to_track_quat("-Z", "Y").to_euler()


def select_only(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]


def export_objects(objs, stem):
    select_only(objs)
    bpy.ops.export_scene.fbx(
        filepath=str(EXPORT_FBX / f"{stem}.fbx"),
        use_selection=True,
        apply_scale_options="FBX_SCALE_UNITS",
        object_types={"MESH"},
        mesh_smooth_type="FACE",
        add_leaf_bones=False,
        path_mode="AUTO",
        embed_textures=True,
        axis_forward="-Y",
        axis_up="Z",
    )
    bpy.ops.export_scene.gltf(
        filepath=str(EXPORT_GLB / f"{stem}.glb"),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
    )


def render_views(stem, center_z, backdrop):
    scene = bpy.context.scene
    cam = scene.camera
    cam.location = (0.0, 8.0, center_z)
    cam.rotation_euler = (Vector((0.0, 0.0, center_z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(RENDERS / f"{stem}_front.png")
    bpy.ops.render.render(write_still=True)

    backdrop.hide_render = True
    cam.location = (0.0, -8.0, center_z)
    cam.rotation_euler = (Vector((0.0, 0.0, center_z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(RENDERS / f"{stem}_back.png")
    bpy.ops.render.render(write_still=True)
    backdrop.hide_render = False

    cam.location = (4.8, 6.0, center_z + 0.3)
    cam.rotation_euler = (Vector((0.0, 0.0, center_z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(RENDERS / f"{stem}_threequarter.png")
    bpy.ops.render.render(write_still=True)


def build_variant(v):
    reset_scene()
    th = 0.12 if v["build"] != "birch" else 0.1

    leaf_mat = make_textured_material(f"{v['id']}_LeafPaint", load_image(TEX / f"{v['id']}_canopy.png"), 0.58, 0.16)
    accent_mat = make_textured_material(f"{v['id']}_AccentPaint", load_image(TEX / f"{v['id']}_accent.png"), 0.55, 0.18)
    bark_mat = make_textured_material(f"{v['id']}_BarkPaint", load_image(TEX / f"{v['id']}_bark.png"), 0.8, 0.1)
    back_mat = make_textured_material(f"{v['id']}_CardboardBack", load_image(TEX / "_shared_cardboard_back.png"), 0.93, 0.04)
    edge_img = load_image(TEX / "_shared_cardboard_edge.png")
    edge_mat = make_textured_material(f"{v['id']}_CardboardEdge", edge_img, 0.9, 0.04)
    # Prefer crisp flute sampling on edges
    for node in edge_mat.node_tree.nodes:
        if node.type == "TEX_IMAGE":
            node.interpolation = "Closest"
    bg_mat = make_textured_material(f"{v['id']}_BackdropPaint", load_image(TEX / f"{v['id']}_backdrop.png"), 0.78, 0.08)

    trunk, canopy, accent = shapes(v["build"])
    polys = [trunk]
    if canopy is not None:
        polys += [canopy, accent]
    else:
        polys += accent
    xs = [p[0] for poly in polys for p in poly]
    zs = [p[1] for poly in polys for p in poly]
    world_bounds = (min(xs), max(xs), min(zs), max(zs))
    parts = []

    parts.append(
        silhouette_to_cardboard(f"{v['id']}_Trunk", trunk, th, bark_mat, back_mat, edge_mat, 0.0, world_bounds)
    )

    if canopy is not None:
        parts.append(
            silhouette_to_cardboard(f"{v['id']}_Canopy", canopy, th, leaf_mat, back_mat, edge_mat, 0.03, world_bounds)
        )
        parts.append(
            silhouette_to_cardboard(
                f"{v['id']}_Accent", accent, th * 0.85, accent_mat, back_mat, edge_mat, 0.1, world_bounds
            )
        )
    else:
        for i, tri in enumerate(accent):
            parts.append(
                silhouette_to_cardboard(
                    f"{v['id']}_Tier{i+1}", tri, th, leaf_mat, back_mat, edge_mat, 0.03 + i * 0.04, world_bounds
                )
            )

    backdrop = make_backdrop(f"{v['id']}_Backdrop", 5.8, 4.3, 0.09, bg_mat, back_mat, edge_mat)

    # soft ground shadow disc
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, radius=1.25, segments=48)
    for vert in bm.verts:
        vert.co = Vector((vert.co.x * 1.15, vert.co.y * 0.55, 0.003))
    shadow = bpy.data.meshes.new(f"{v['id']}_Shadow")
    bm.to_mesh(shadow)
    bm.free()
    shadow.materials.append(make_flat(f"{v['id']}_Shadow", (0.06, 0.045, 0.03), 1.0))
    sh = bpy.data.objects.new(f"{v['id']}_Shadow", shadow)
    link_object(sh)

    root = bpy.data.objects.new(v["id"], None)
    link_object(root)
    for o in parts + [backdrop, sh]:
        o.parent = root

    setup_lights(2.05)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND / f"{v['id']}.blend"))
    export_objects(parts + [backdrop], f"{v['id']}_full")
    export_objects(parts, f"{v['id']}_tree_only")
    export_objects([backdrop], f"{v['id']}_backdrop_only")
    render_views(v["id"], 2.05, backdrop)
    return v


def write_catalog(variants):
    lines = ["# Magic-Tale Cardboard Trees (HQ)", ""]
    for v in variants:
        lines += [
            f"## {v['id']} — {v['title']}",
            "",
            f"![](renders/{v['id']}_front.png)",
            "",
            f"![](renders/{v['id']}_threequarter.png)",
            "",
            f"![](renders/{v['id']}_back.png)",
            "",
        ]
    (ROOT / "CATALOG.md").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    ensure_textures()
    built = []
    for v in VARIANTS:
        print(f"=== HQ {v['id']} ===")
        built.append(build_variant(v))
    write_catalog(built)
    print("DONE HQ", len(built))
