"""Render DE_CASTLE preview views from the built Blender scene.

Queue file: blender/de_castle/render_queue.txt (one view per line) or 'all'.
Outputs PNGs into blender/de_castle/renders/.
"""
import bpy
import os
import math
import time

ROOT = "/Users/chrishe/GitRepository/dsh-fps-test1/blender/de_castle"
OUT = os.path.join(ROOT, "renders")
os.makedirs(OUT, exist_ok=True)

try:
    from mathutils import Vector
except Exception:
    Vector = None

# name: (loc, target, lens, ortho, res_x, res_y)
VIEWS = {
    "overview_sw": ((-33, -31, 36), (0, 0, 1.0), 30, False, 1280, 720),
    "overview_ne": ((33, 31, 36), (0, 0, 1.0), 30, False, 1280, 720),
    "overview_nw": ((-34, 32, 30), (0, 0, 1.0), 30, False, 1280, 720),
    "overview_se": ((34, -32, 30), (0, 0, 1.0), 30, False, 1280, 720),
    "topdown": ((0, 0, 70), (0, 0, 0), 50, True, 1200, 1200),
    "ct_approach": ((-22.4, 23.8, 4.8), (-19.4, 13.2, 2.2), 18, False, 1280, 720),
    "ct_bridge": ((-24.0, 12.5, 4.2), (-18.8, 12.6, 2.3), 18, False, 1280, 720),
    "main_gate": ((-27.6, 3.8, 4.6), (-18.8, 5.6, 3.4), 24, False, 1280, 720),
    "gatehouse_south": ((2.2, -32.2, 9.4), (2.0, -18.4, 3.8), 24, False, 1280, 720),
    "b_hall_west": ((-10.1, -13.2, 2.3), (-16.8, -6.4, 2.9), 15, False, 1280, 720),
    "b_hall_rose": ((-12.75, -13.6, 2.1), (-12.75, -0.4, 4.9), 17, False, 1280, 720),
    "heraldry_gate": ((2.2, -32.4, 9.6), (2.0, -18.6, 4.2), 24, False, 1280, 720),
    "ivy_west": ((11.0, 8.0, 3.4), (16.9, 5.2, 2.0), 20, False, 1280, 720),
    "chevaux_south": ((2.0, -25.8, 3.4), (2.0, -20.2, 1.0), 20, False, 1280, 720),
    "trees_north": ((2.0, 22.4, 3.8), (15.6, 22.4, 2.0), 20, False, 1280, 720),
    "tower_ivy": ((-24.6, -16.6, 4.4), (-19.0, -19.4, 3.0), 20, False, 1280, 720),
    "rampart_detail": ((4.6, 17.7, 5.7), (-4.2, 18.0, 5.0), 20, False, 1280, 720),
    "arrow_slits": ((-8.9, -24.9, 3.7), (-9.4, -18.5, 3.2), 20, False, 1280, 720),
    "ruin_sw": ((-22.8, -19.6, 3.6), (-23.3, -22.9, 0.7), 18, False, 1280, 720),
    "ruin_north": ((-8.0, 13.0, 16.0), (-16.2, 22.6, 0.6), 26, False, 1280, 720),
    "ruin_ne": ((5.0, 13.0, 16.0), (14.6, 22.2, 0.6), 26, False, 1280, 720),
    "middle_heraldry": ((-4.0, -4.2, 2.3), (2.2, -13.2, 3.6), 18, False, 1280, 720),
    "wall_closeup": ((-9.2, -20.6, 2.1), (-12.4, -18.5, 2.5), 30, False, 1280, 720),
    "well_courtyard": ((-6.3, 9.0, 5.8), (1.2, 13.4, 1.6), 18, False, 1280, 720),
    "well_from_middle": ((0.5, -6.4, 3.2), (0.5, 8.4, 2.2), 24, False, 1280, 720),
    "a_site": ((16.2, 7.0, 4.8), (11.8, 13.2, 1.0), 18, False, 1280, 720),
    "middle_arch": ((-5.0, -2.0, 2.6), (1.0, 10.0, 3.0), 20, False, 1280, 720),
    "b_hall": ((-9.9, -2.3, 1.8), (-13.6, -11.8, 3.5), 16, False, 1280, 720),
    "b_hall_alt": ((-15.9, -14.6, 1.8), (-11.0, -4.6, 3.2), 16, False, 1280, 720),
    "rampart": ((6.2, 17.7, 6.0), (-1.2, 10.5, -0.5), 20, False, 1280, 720),
    "east_bridge": ((24.2, -2.4, 4.6), (19.0, -0.8, 2.2), 20, False, 1280, 720),
    "crypt_tunnel": ((15.9, 5.4, 2.2), (15.7, -2.2, 1.4), 16, False, 1280, 720),
    "blacksmith": ((20.4, -2.0, 3.0), (23.6, -6.2, 2.2), 22, False, 1280, 720),
    "t_approach": ((22.6, -24.2, 3.6), (21.6, -8.0, 2.6), 22, False, 1280, 720),
    "south_bank": ((-8.0, -23.0, 3.8), (2.0, -18.5, 3.4), 22, False, 1280, 720),
}

scene = bpy.context.scene
cam = bpy.data.objects.get("DE_Cam")
if cam is None:
    cd = bpy.data.cameras.new("DE_Cam")
    cam = bpy.data.objects.new("DE_Cam", cd)
    scene.collection.objects.link(cam)
scene.camera = cam

# queue
qpath = os.path.join(ROOT, "render_queue.txt")
if os.path.exists(qpath):
    names = [ln.strip() for ln in open(qpath).read().splitlines() if ln.strip()]
else:
    names = ["overview_sw"]
if names == ["all"]:
    names = list(VIEWS.keys())

# EEVEE quality
scene.render.engine = "BLENDER_EEVEE"
ev = scene.eevee
for attr, val in (("taa_render_samples", 48), ("use_shadows", True), ("use_raytracing", True),
                  ("use_gtao", True)):
    if hasattr(ev, attr):
        try:
            setattr(ev, attr, val)
        except Exception:
            pass
try:
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass

for name in names:
    if name not in VIEWS:
        print("SKIP unknown view", name, flush=True)
        continue
    loc, tgt, lens, ortho, rx, ry = VIEWS[name]
    scene.render.resolution_x = rx
    scene.render.resolution_y = ry
    scene.render.resolution_percentage = 100
    cam.location = loc
    if ortho:
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = 54
        cam.rotation_euler = (0.0, 0.0, 0.0)
    else:
        cam.data.type = "PERSP"
        cam.data.lens = lens
        direction = Vector(tgt) - Vector(loc)
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(OUT, name + ".png")
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print("RENDERED %s in %.1fs -> %s" % (name, time.time() - t0, scene.render.filepath), flush=True)
print("RENDER_DONE")
