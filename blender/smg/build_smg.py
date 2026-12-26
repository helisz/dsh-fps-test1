"""Build the steampunk SMG (reference: weapon_submachinegun.jpeg) in Blender.
X: 0 = muzzle tip, 0.88 = buttplate. Z: 0 = bore axis. Y: symmetric; visible side = -Y.
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import smg_lib as L
import smg_materials as SM
import importlib
importlib.reload(L)
importlib.reload(SM)

ROOT = HERE
LOD = getattr(L, 'LOD', 1.0)
LOW = LOD < 0.6

# ---------------------------------------------------------------------------
SCENE = L.reset_scene()
M = SM.build_materials()
ALL = []


def reg(obj):
    ALL.append(obj)
    return obj


# screw / rivet template caches
_SCREW_CACHE = {}
_RIVET_CACHE = {}


def slotted_screw(name, x, y, z, r, mat, facing=-1, angle_deg=0.0):
    key = (round(r, 5), mat.name)
    if key not in _SCREW_CACHE:
        h = r * 0.42
        prof = [(0, 0), (0, r * 0.97), (h * 0.22, r), (h * 0.72, r), (h, r * 0.84), (h, 0)]
        if LOW:
            # Low-LOD fasteners: cheap 8-sided head; slot shading comes from the baked normal/color atlas.
            prof = [(0, r * 0.72), (h * 0.35, r * 0.95), (h, r * 0.86)]
            tmp = L.revolve('tpl_screw', prof, 'Z', mat, segs=8, sharp_deg=40.0, caps=True)
        else:
            tmp = L.revolve('tpl_screw', prof, 'Z', mat, segs=36, sharp_deg=32.0)
            bm = bmesh.new()
            L.box_bm(bm, -r * 1.35, r * 1.35, -r * 0.14, r * 0.14, h - r * 0.34, h + 0.002, bevel=0)
            cut = L.obj_from_bm('slot_cut', bm, None, sharp_deg=None)
            L.boolean_diff(tmp, cut)
        me = tmp.data
        me.name = 'screw_mesh'
        bpy.data.objects.remove(tmp, do_unlink=True)
        _SCREW_CACHE[key] = me
    me = _SCREW_CACHE[key]
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    rx = math.radians(90) * (-facing)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Quaternion((1, 0, 0), rx) @ Quaternion((0, 0, 1), math.radians(angle_deg))
    o.location = (x, y, z)
    return reg(o)


def dome_rivet(name, x, y, z, r, mat, facing=-1):
    key = (round(r, 5), mat.name)
    if key not in _RIVET_CACHE:
        h = r * 0.72
        prof = [(0, 0), (0, r), (h * 0.32, r), (h * 0.68, r * 0.86), (h * 0.92, r * 0.55), (h, 0)]
        tmp = L.revolve('tpl_rivet', prof, 'Z', mat, segs=(8 if LOW else 24), sharp_deg=40.0)
        me = tmp.data
        me.name = 'rivet_mesh'
        bpy.data.objects.remove(tmp, do_unlink=True)
        _RIVET_CACHE[key] = me
    me = _RIVET_CACHE[key]
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    rx = math.radians(90) * (-facing)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Quaternion((1, 0, 0), rx)
    o.location = (x, y, z)
    return reg(o)


def mirror_u(profile, sy):
    return [(u * sy, r) for (u, r) in profile]


def cyl_y_side(name, a, b, x, z, r, mat, sy, segs=48, bevel=0.0008):
    ya, yb = a * sy, b * sy
    return L.cylinder(name, 'Y', min(ya, yb), max(ya, yb), (x, z), r, mat, segs=segs, bevel=bevel)


def rrect_pts(x0, x1, z0, z1, r, n=4):
    pts = []
    corners = [(x1 - r, z1 - r, 0.0), (x0 + r, z1 - r, 90.0),
               (x0 + r, z0 + r, 180.0), (x1 - r, z0 + r, 270.0)]
    for (cx, cz, a0) in corners:
        for k in range(n + 1):
            a = math.radians(a0 + 90.0 * k / n)
            pts.append((cx + math.cos(a) * r, cz + math.sin(a) * r))
    return pts


def resmooth(obj, angle_deg=36.0):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    rad = math.radians(angle_deg)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            try:
                e.smooth = e.calc_face_angle() <= rad
            except Exception:
                e.smooth = True
        else:
            e.smooth = False
    bm.to_mesh(obj.data)
    bm.free()
    for p in obj.data.polygons:
        p.use_smooth = True


# ===========================================================================
# 1. MUZZLE & FRONT BAND / FRONT SIGHT / AUX TUBE
# ===========================================================================
def build_muzzle():
    # hollow flared bell
    prof = [
        (0.002, 0.0205), (0.000, 0.0292), (0.004, 0.0310), (0.012, 0.0313),
        (0.022, 0.0287), (0.030, 0.0260), (0.038, 0.0267), (0.047, 0.0320),
        (0.052, 0.0338), (0.052, 0.0212),
    ]
    reg(L.revolve('muzzle_bell', prof, 'X', M['steel'], segs=72, closed=True, sharp_deg=40.0))
    # dark bore plug deep inside
    reg(L.cylinder('muzzle_bore', 'X', 0.008, 0.03, (0, 0), 0.0208, M['black'], segs=40, bevel=0.0))
    # dark neck collar between bell & brass band
    prof = [
        (0.050, 0.0212), (0.050, 0.0338), (0.0525, 0.0352), (0.058, 0.0352),
        (0.060, 0.0340), (0.0625, 0.0348), (0.0645, 0.0348), (0.0645, 0.0212),
    ]
    reg(L.revolve('muzzle_neck', prof, 'X', M['steel_dark'], segs=72, closed=True, sharp_deg=38.0))
    # brass front band with slightly bulged profile
    prof = [
        (0.0635, 0.0330), (0.0650, 0.0362), (0.0675, 0.0374), (0.0875, 0.0374),
        (0.0900, 0.0362), (0.0915, 0.0330), (0.0915, 0.0225), (0.0635, 0.0225),
    ]
    reg(L.revolve('front_band', prof, 'X', M['brass'], segs=72, closed=True, sharp_deg=36.0))
    # raised rims on band edges
    for xx in (0.0662, 0.0888):
        prof = [(xx - 0.0012, 0.0370), (xx - 0.0006, 0.0379), (xx + 0.0006, 0.0379),
                (xx + 0.0012, 0.0370), (xx + 0.0012, 0.0360), (xx - 0.0012, 0.0360)]
        reg(L.revolve(f'front_band_rim_{xx:.3f}', prof, 'X', M['brass'], segs=72, closed=True, sharp_deg=36.0))

    # side slotted screw on front band (both sides)
    for sy in (-1, 1):
        slotted_screw(f'front_band_screw_{sy}', 0.0775, sy * 0.0373, -0.0030, 0.0066,
                      M['brass'], facing=sy, angle_deg=32)
        # lower lug rivets
        dome_rivet(f'front_lug_rivet_a_{sy}', 0.0690, sy * 0.0152, -0.0435, 0.0030, M['brass'], facing=sy)
        dome_rivet(f'front_lug_rivet_b_{sy}', 0.0850, sy * 0.0152, -0.0435, 0.0030, M['brass'], facing=sy)

    # front sight brass base block
    base_pts = [
        (0.0645, 0.0350), (0.0645, 0.0405), (0.0665, 0.0438), (0.0845, 0.0438),
        (0.0885, 0.0410), (0.0890, 0.0350),
    ]
    reg(L.prism_y('front_sight_base', base_pts, -0.0105, 0.0105, M['brass'],
                  bevel=0.0010, segs=2, sharp_deg=34.0))
    for sy in (-1, 1):
        dome_rivet(f'front_sight_pin_a_{sy}', 0.0695, sy * 0.0105, 0.0403, 0.0027, M['brass'], facing=sy)
        dome_rivet(f'front_sight_pin_b_{sy}', 0.0825, sy * 0.0105, 0.0403, 0.0027, M['brass'], facing=sy)

    # front sight curved blade (dark steel) + rolled top bead
    blade_pts = [
        (0.0660, 0.0425), (0.0660, 0.0560), (0.0668, 0.0612), (0.0688, 0.0646),
        (0.0720, 0.0660), (0.0752, 0.0662), (0.0782, 0.0650), (0.0800, 0.0626),
        (0.0796, 0.0604), (0.0774, 0.0590), (0.0769, 0.0552), (0.0792, 0.0502),
        (0.0840, 0.0456), (0.0878, 0.0432), (0.0882, 0.0425),
    ]
    reg(L.prism_y('front_sight_blade', blade_pts, -0.0028, 0.0028, M['steel'],
                  bevel=0.0007, segs=2, sharp_deg=36.0))
    reg(L.revolve('front_sight_bead', [
        (0.0678, 0.0), (0.0678, 0.0026), (0.0688, 0.0035), (0.0720, 0.0037),
        (0.0768, 0.0037), (0.0792, 0.0033), (0.0802, 0.0022), (0.0802, 0.0),
    ], 'X', M['steel_bare'], segs=32, sharp_deg=36.0, loc=(0, 0, 0.0640)))

    # --- lower auxiliary tube ---
    zt = -0.0527
    # knurled muzzle cap
    reg(L.knurled_band('aux_cap_knurl', 'X', 0.0465, 0.0628, (0, zt), 0.0116, M['steel_dark'],
                       peaks_u=34, peaks_v=2, amp=0.00055, segs=168, rows=8, sharp_deg=62.0))
    reg(L.revolve('aux_cap_front', [(0.0442, 0), (0.0448, 0.0090), (0.0462, 0.0112), (0.0470, 0.0112),
                                    (0.0470, 0)], 'X', M['steel_dark'], segs=48, loc=(0, 0, zt)))
    reg(L.revolve('aux_cap_rear', [(0.0628, 0), (0.0628, 0.0116), (0.0650, 0.0116), (0.0650, 0)],
                  'X', M['steel_dark'], segs=48, loc=(0, 0, zt)))
    # brass sleeve (clamped to front band)
    prof = [(0.0635, 0.0108), (0.0642, 0.0140), (0.0665, 0.0152), (0.0875, 0.0152),
            (0.0900, 0.0140), (0.0908, 0.0108)]
    reg(L.revolve('aux_sleeve', prof, 'X', M['brass'], segs=56, closed=False, caps=True, loc=(0, 0, zt)))
    # connecting web from band to sleeve
    reg(L.box('front_band_lug', 0.0665, 0.0880, -0.0105, 0.0105, -0.0412, -0.0312, M['brass'],
              bevel=0.0012, segs=2))
    # dark steel tube
    reg(L.cylinder('aux_tube', 'X', 0.0905, 0.1425, (0, zt), 0.0104, M['steel'], segs=48, bevel=0.0006))
    # end collar where it meets the wood fore-end
    prof = [(0.1378, 0.0104), (0.1392, 0.0142), (0.1412, 0.0154), (0.1508, 0.0154),
            (0.1528, 0.0142), (0.1540, 0.0104)]
    reg(L.revolve('aux_end_collar', prof, 'X', M['steel_dark'], segs=56, closed=False, caps=True, loc=(0, 0, zt)))


# ===========================================================================
# 2. PERFORATED SHROUD + REAR BAND / COLLAR / KNOB / COPPER PIPE
# ===========================================================================
def build_shroud():
    # hollow shroud tube
    prof = [
        (0.0920, 0.0302), (0.0920, 0.0335), (0.0936, 0.0345), (0.2630, 0.0345),
        (0.2646, 0.0335), (0.2646, 0.0302),
    ]
    shroud = L.revolve('shroud', prof, 'X', M['steel'], segs=96, closed=True, sharp_deg=38.0)

    # hole cutter mesh
    bm = bmesh.new()
    hole_r = 0.0082
    rows = [22, 58, 122, 158, 202, 238, 302, 338]
    segs = 8 if LOW else 20
    for ri, ang_deg in enumerate(rows):
        ang = math.radians(ang_deg)
        dirv = Vector((0, math.cos(ang), math.sin(ang))).normalized()
        rot = Vector((0, 0, 1)).rotation_difference(dirv).to_matrix().to_4x4()
        xoff = 0.0 if ri % 2 == 0 else 0.00975
        for k in range(8):
            xc = 0.1065 + xoff + k * 0.0195
            center = Vector((xc, math.cos(ang) * 0.0332, math.sin(ang) * 0.0332))
            Mtx = Matrix.Translation(center) @ rot
            # build 20-gon prism along local Z length 0.016
            z0, z1 = -0.010, 0.010
            ring0 = []
            ring1 = []
            for s in range(segs):
                a = 2 * math.pi * s / segs
                p = Vector((math.cos(a) * hole_r, math.sin(a) * hole_r, z0))
                q = Vector((math.cos(a) * hole_r, math.sin(a) * hole_r, z1))
                ring0.append(bm.verts.new(Mtx @ p))
                ring1.append(bm.verts.new(Mtx @ q))
            for s in range(segs):
                t = (s + 1) % segs
                bm.faces.new((ring0[s], ring0[t], ring1[t], ring1[s]))
            bm.faces.new(list(reversed(ring0)))
            bm.faces.new(ring1)
    cutter = L.obj_from_bm('shroud_holes', bm, None, sharp_deg=None)
    L.boolean_diff(shroud, cutter)
    resmooth(shroud, 34.0)
    reg(shroud)

    # inner barrel visible through the holes
    reg(L.cylinder('inner_barrel', 'X', 0.03, 0.20, (0, 0), 0.0146, M['steel_dark'], segs=40, bevel=0.0))

    # rear brass band
    prof = [
        (0.2645, 0.0344), (0.2658, 0.0378), (0.2688, 0.0392), (0.2838, 0.0392),
        (0.2868, 0.0378), (0.2880, 0.0344),
    ]
    reg(L.revolve('shroud_rear_band', prof, 'X', M['brass'], segs=80, closed=True, sharp_deg=35.0))
    # slim raised edges on the brass band
    for xx in (0.2672, 0.2854):
        reg(L.revolve(f'shroud_band_rim_{xx:.3f}', [
            (xx - 0.0010, 0.0388), (xx - 0.0005, 0.0399), (xx + 0.0005, 0.0399),
            (xx + 0.0010, 0.0388), (xx + 0.0010, 0.0378), (xx - 0.0010, 0.0378),
        ], 'X', M['brass'], segs=80, closed=True, sharp_deg=35.0))

    # dark steel step sleeve between band and big receiver collar
    prof = [
        (0.2878, 0.0150), (0.2878, 0.0338), (0.2892, 0.0354), (0.3178, 0.0354),
        (0.3192, 0.0338), (0.3192, 0.0150),
    ]
    reg(L.revolve('shroud_rear_sleeve', prof, 'X', M['steel'], segs=80, closed=True, sharp_deg=36.0))

    # big steel collar at receiver front
    prof = [
        (0.3185, 0.0150), (0.3185, 0.0395), (0.3205, 0.0438), (0.3230, 0.0446),
        (0.3382, 0.0446), (0.3407, 0.0438), (0.3427, 0.0395), (0.3427, 0.0150),
    ]
    reg(L.revolve('receiver_front_collar', prof, 'X', M['steel'], segs=96, closed=True, sharp_deg=36.0))
    # raised ring detail on collar
    for xx in (0.325, 0.336):
        prof = [(xx - 0.0015, 0.0444), (xx - 0.0006, 0.0454), (xx + 0.0006, 0.0454),
                (xx + 0.0015, 0.0444), (xx + 0.0015, 0.0438), (xx - 0.0015, 0.0438)]
        reg(L.revolve(f'collar_ring_{xx:.3f}', prof, 'X', M['steel'], segs=96, closed=True, sharp_deg=36.0))

    # --- top knurled brass valve/knob (axis Z) ---
    kx = 0.3020
    # base flange
    reg(L.revolve('knob_base', [
        (0.0338, 0.0100), (0.0338, 0.0160), (0.0352, 0.0170), (0.0368, 0.0166),
        (0.0380, 0.0150), (0.0380, 0.0100),
    ], 'Z', M['brass'], segs=64, closed=True, sharp_deg=35.0, loc=(kx, 0, 0)))
    # step & pedestal
    reg(L.revolve('knob_step', [
        (0.0376, 0), (0.0376, 0.0112), (0.0390, 0.0118), (0.0424, 0.0118),
        (0.0432, 0.0104), (0.0432, 0.0082), (0.0478, 0.0082), (0.0483, 0.0070), (0.0483, 0),
    ], 'Z', M['brass'], segs=48, sharp_deg=36.0, loc=(kx, 0, 0)))
    # knurled wheel
    reg(L.knurled_band('knob_wheel', 'Z', 0.0476, 0.0586, (kx, 0), 0.0150, M['brass'],
                       peaks_u=32, peaks_v=3, amp=0.00065, segs=192, rows=10, sharp_deg=64.0))
    # wheel rims + top cap
    reg(L.revolve('knob_wheel_rim', [
        (0.0468, 0.0128), (0.0468, 0.0153), (0.0478, 0.0157), (0.0488, 0.0157),
        (0.0488, 0.0130),
    ], 'Z', M['brass'], segs=72, closed=True, sharp_deg=35.0, loc=(kx, 0, 0)))
    reg(L.revolve('knob_top_cap', [
        (0.0582, 0), (0.0582, 0.0138), (0.0590, 0.0146), (0.0600, 0.0142),
        (0.0606, 0.0092), (0.0636, 0.0088), (0.0652, 0.0074), (0.0660, 0.0042), (0.0660, 0),
    ], 'Z', M['brass'], segs=64, sharp_deg=36.0, loc=(kx, 0, 0)))

    # side ports & copper pipe along shroud (mirrored both sides)
    for sy in (-1, 1):
        py = sy * 0.0368
        # port flange on the dark steel sleeve
        reg(L.revolve(f'pipe_port_shroud_{sy}', [
            (-0.0378, 0.0048), (-0.0378, 0.0092), (-0.0368, 0.0110), (-0.0338, 0.0110),
            (-0.0328, 0.0092), (-0.0328, 0.0048),
        ], 'Y', M['brass'], segs=40, closed=True, sharp_deg=35.0, loc=(0.2965, 0, 0.0020)))
        # main copper line along the shroud
        reg(L.sweep_tube(f'pipe_shroud_main_{sy}', [
            (0.0985, sy * 0.0350, 0.0018), (0.115, sy * 0.0380, 0.0016),
            (0.160, py, 0.0016), (0.210, py, 0.0016), (0.238, py, 0.0016),
        ], 0.0047, M['copper'], segs=16, samples=6))
        # start collar at front band
        reg(L.revolve(f'pipe_start_collar_{sy}', [
            (0.0922, 0.0042), (0.0922, 0.0074), (0.0936, 0.0082), (0.0996, 0.0082),
            (0.1010, 0.0074), (0.1010, 0.0042),
        ], 'X', M['brass'], segs=32, closed=True, sharp_deg=35.0, loc=(0, sy * 0.0365, 0.0017)))
        # T fitting block
        reg(L.revolve(f'pipe_T_{sy}', [
            (0.2365, 0.0), (0.2365, 0.0092), (0.2380, 0.0104), (0.2410, 0.0104),
            (0.2422, 0.0092), (0.2422, 0.0112), (0.2440, 0.0120), (0.2540, 0.0120),
            (0.2558, 0.0112), (0.2558, 0.0092), (0.2570, 0.0104), (0.2600, 0.0104),
            (0.2615, 0.0092), (0.2615, 0.0),
        ], 'X', M['brass'], segs=40, sharp_deg=36.0, loc=(0, py, 0.0016)))
        # branch boss under T
        reg(L.revolve(f'pipe_T_boss_{sy}', [
            (-0.0088, 0), (-0.0088, 0.0078), (-0.0080, 0.0086), (-0.0040, 0.0086),
            (-0.0040, 0),
        ], 'Z', M['brass'], segs=32, sharp_deg=36.0, loc=(0.2485, py, 0.0016)))
        # short copper segment from T to port
        reg(L.sweep_tube(f'pipe_shroud_rear_{sy}', [
            (0.260, py, 0.0016), (0.268, sy * 0.0372, 0.0018), (0.282, sy * 0.0372, 0.0019),
            (0.294, sy * 0.0368, 0.0020),
        ], 0.0046, M['copper'], segs=16, samples=6))
        dom_rivet(f'pipe_ring_{sy}', 0.2725, sy * 0.0422, 0.0020, 0.0018, M['copper'], facing=sy) if False else None
        reg(L.revolve(f'pipe_ring_collar_{sy}', [
            (0.2708, 0.0046), (0.2708, 0.0012 + 0.0046), (0.2715, 0.0058), (0.2735, 0.0058),
            (0.2742, 0.0046), (0.2742, 0.0046),
        ], 'X', M['copper'], segs=28, closed=False, caps=True, loc=(0, sy * 0.0371, 0.0019)))

        # branch pipe down & back to the receiver coupler
        reg(L.sweep_tube(f'pipe_branch_{sy}', [
            (0.2485, py, -0.0060), (0.2488, sy * 0.0362, -0.0210),
            (0.2505, sy * 0.0328, -0.0340), (0.2555, sy * 0.0304, -0.0408),
            (0.2680, sy * 0.0300, -0.0412), (0.2860, sy * 0.0300, -0.0412),
            (0.3040, sy * 0.0300, -0.0412),
        ], 0.0046, M['copper'], segs=16, samples=8))
        # brass coupler at receiver front
        reg(L.revolve(f'pipe_coupler_{sy}', [
            (0.3000, 0.0), (0.3000, 0.0100), (0.3012, 0.0114), (0.3030, 0.0114),
            (0.3038, 0.0098), (0.3046, 0.0112), (0.3062, 0.0118), (0.3218, 0.0118),
            (0.3234, 0.0112), (0.3242, 0.0098), (0.3250, 0.0114), (0.3268, 0.0114),
            (0.3280, 0.0100), (0.3280, 0.0),
        ], 'X', M['brass'], segs=40, sharp_deg=36.0, loc=(0, sy * 0.0300, -0.0412)))
        reg(L.cylinder(f'pipe_stub_{sy}', 'X', 0.3270, 0.3440, (sy * 0.0300, -0.0412), 0.0072,
                       M['brass'], segs=32, bevel=0.0008))


# ===========================================================================
# 3. WOOD FORE-END
# ===========================================================================
def build_fore_end():
    sections = [
        (0.1455, -0.0478, -0.0605, 0.0075),
        (0.1488, -0.0400, -0.0660, 0.0160),
        (0.1555, -0.0366, -0.0705, 0.0205),
        (0.1740, -0.0358, -0.0738, 0.0216),
        (0.2100, -0.0355, -0.0778, 0.0216),
        (0.2500, -0.0355, -0.0808, 0.0216),
        (0.2900, -0.0358, -0.0838, 0.0216),
        (0.3280, -0.0362, -0.0858, 0.0216),
        (0.3445, -0.0372, -0.0842, 0.0208),
    ]
    reg(L.loft_x('fore_end_wood', sections, M['wood'], n=2.7, samples=36, sharp_deg=56.0))
    for sy in (-1, 1):
        slotted_screw(f'fore_screw_{sy}', 0.1710, sy * 0.0218, -0.0490, 0.0050,
                      M['brass'], facing=sy, angle_deg=-28)


# ===========================================================================
# 4. RECEIVER (upper/lower, side plates, window, action, pipes, gauge, lever)
# ===========================================================================
def build_receiver():
    # ---------- upper housing ----------
    upper = reg(L.box('receiver_upper', 0.3427, 0.6000, -0.0238, 0.0238, -0.0040, 0.0325,
                      M['steel'], bevel=0.0052, segs=3))
    # rear raised top step
    reg(L.box('receiver_upper_rear', 0.4440, 0.6000, -0.0246, 0.0246, 0.0235, 0.0365,
              M['steel'], bevel=0.0030, segs=2))

    # shallow side pocket (both sides) on upper front
    pocket_pts = [
        (0.3610, 0.0115), (0.3625, 0.0075), (0.3665, 0.0055), (0.4415, 0.0055),
        (0.4455, 0.0075), (0.4470, 0.0115), (0.4470, 0.0280), (0.4440, 0.0305),
        (0.3640, 0.0305), (0.3610, 0.0280),
    ]
    for sy in (-1, 1):
        cut = L.prism_y(f'cut_pocket_{sy}', pocket_pts,
                        sy * 0.030, sy * 0.0178, None, bevel=0.0, sharp_deg=None)
        L.boolean_diff(upper, cut)
    # capsule slot through (front) - dark inner backing block
    cap_pts = []
    x0c, x1c, z0c, z1c = 0.3740, 0.4370, 0.0165, 0.0255
    rr = (z1c - z0c) / 2
    zc = (z0c + z1c) / 2
    for i in range(13):
        a = math.pi / 2 + math.pi * i / 12
        cap_pts.append((x0c + rr + math.cos(a) * rr, zc + math.sin(a) * rr))
    for i in range(13):
        a = -math.pi / 2 + math.pi * i / 12
        cap_pts.append((x1c - rr + math.cos(a) * rr, zc + math.sin(a) * rr))
    cut = L.prism_y('cut_slot_front', cap_pts, -0.035, 0.035, None, bevel=0.0, sharp_deg=None)
    L.boolean_diff(upper, cut)

    # long rear charging groove
    cap2 = []
    x0c, x1c, z0c, z1c = 0.4905, 0.5775, 0.0100, 0.0272
    rr = (z1c - z0c) / 2
    zc = (z0c + z1c) / 2
    for i in range(13):
        a = math.pi / 2 + math.pi * i / 12
        cap2.append((x0c + rr + math.cos(a) * rr, zc + math.sin(a) * rr))
    for i in range(13):
        a = -math.pi / 2 + math.pi * i / 12
        cap2.append((x1c - rr + math.cos(a) * rr, zc + math.sin(a) * rr))
    cut2 = L.prism_y('cut_slot_rear', cap2, -0.035, 0.035, None, bevel=0.0, sharp_deg=None)
    L.boolean_diff(upper, cut2)
    resmooth(upper, 34.0)

    # dark inner blocks so slots read as deep recesses
    reg(L.box('slot_front_back', 0.3600, 0.4470, -0.0122, 0.0122, 0.0045, 0.0300, M['black'], bevel=0.001))
    reg(L.box('slot_rear_back', 0.4800, 0.5860, -0.0124, 0.0124, 0.0038, 0.0340, M['black'], bevel=0.001))
    # subtle raised rim around rear groove
    rim_pts = []
    rr_out = (0.0272 - 0.0100) / 2 + 0.0022
    zc = (0.0100 + 0.0272) / 2
    # simple outer capsule outline
    x0r, x1r = 0.4905 - 0.0020, 0.5775 + 0.0020
    for i in range(11):
        a = math.pi / 2 + math.pi * i / 10
        rim_pts.append((x0r + rr_out + math.cos(a) * rr_out, zc + math.sin(a) * rr_out))
    for i in range(11):
        a = -math.pi / 2 + math.pi * i / 10
        rim_pts.append((x1r - rr_out + math.cos(a) * rr_out, zc + math.sin(a) * rr_out))

    # big brass charging knob at front of groove (both sides)
    for sy in (-1, 1):
        slotted_screw(f'charge_knob_{sy}', 0.4870, sy * 0.0242, 0.0228, 0.0108,
                      M['brass'], facing=sy, angle_deg=28)
        # dark steel slotted screw at receiver rear side
        slotted_screw(f'receiver_rear_screw_{sy}', 0.5800, sy * 0.0242, -0.0105, 0.0047,
                      M['steel_bare'], facing=sy, angle_deg=-18)

    # ---------- lower receiver body ----------
    lower_pts = [
        (0.3430, -0.0040), (0.6110, -0.0040), (0.6180, -0.0190), (0.6165, -0.0395),
        (0.6060, -0.0580), (0.5900, -0.0700), (0.5740, -0.0785), (0.5580, -0.0805),
        (0.5500, -0.0772), (0.3430, -0.0765),
    ]
    lower = reg(L.prism_y('receiver_lower', lower_pts, -0.0260, 0.0260, M['steel'],
                          bevel=0.0028, segs=2, sharp_deg=34.0))
    # window cut through for the bolt cylinder
    win_pts = []
    wx0, wx1, wz0, wz1 = 0.3660, 0.4320, -0.0660, -0.0240
    wr = 0.0055
    win_pts += [(wx0 + wr, wz1), (wx1 - wr, wz1), (wx1, wz1 - wr), (wx1, wz0 + wr),
                (wx1 - wr, wz0), (wx0 + wr, wz0), (wx0, wz0 + wr), (wx0, wz1 - wr)]
    cut = L.prism_y('cut_window', win_pts, -0.04, 0.04, None, bevel=0.0, sharp_deg=None)
    L.boolean_diff(lower, cut)
    resmooth(lower, 34.0)

    # bolt carrier cylinder inside the window + brass end ring
    reg(L.cylinder('bolt_cylinder', 'X', 0.3560, 0.4500, (0, -0.0450), 0.0170, M['steel_bare'],
                   segs=56, bevel=0.0012))
    reg(L.revolve('bolt_band', [
        (0.3940, 0.0168), (0.3940, 0.0182), (0.3955, 0.0188), (0.4065, 0.0188),
        (0.4080, 0.0182), (0.4080, 0.0168),
    ], 'X', M['steel_bare'], segs=56, closed=False, caps=True, sharp_deg=34.0, loc=(0, 0, -0.045)))
    reg(L.revolve('bolt_brass_ring', [
        (0.4290, 0.0172), (0.4302, 0.0196), (0.4322, 0.0202), (0.4500, 0.0202),
        (0.4520, 0.0192), (0.4530, 0.0168), (0.4530, 0.0120),
    ], 'X', M['brass'], segs=56, closed=True, sharp_deg=34.0, loc=(0, 0, -0.045)))
    reg(L.revolve('bolt_front_ring', [
        (0.3520, 0.0120), (0.3520, 0.0176), (0.3536, 0.0192), (0.3602, 0.0192),
        (0.3614, 0.0176), (0.3614, 0.0120),
    ], 'X', M['steel_bare'], segs=56, closed=True, sharp_deg=34.0, loc=(0, 0, -0.045)))

    # front side plates (proud)
    plate_pts = [
        (0.3432, -0.0040), (0.4600, -0.0040), (0.4628, -0.0070), (0.4628, -0.0685),
        (0.4600, -0.0715), (0.3432, -0.0715),
    ]
    for sy in (-1, 1):
        y0, y1 = (sy * 0.0258, sy * 0.0288) if sy > 0 else (sy * 0.0288, sy * 0.0258)
        plate = reg(L.prism_y(f'side_plate_{sy}', plate_pts, y0, y1, M['steel'],
                              bevel=0.0012, segs=2, sharp_deg=34.0))
        cut = L.prism_y(f'cut_plate_win_{sy}', win_pts, -0.04, 0.04, None, bevel=0.0, sharp_deg=None)
        L.boolean_diff(plate, cut)
        resmooth(plate, 34.0)
        # plate screws
        for i, (sx, sz, ang) in enumerate([
            (0.3530, -0.0130, 22), (0.3725, -0.0130, -32), (0.4210, -0.0130, 58),
            (0.3530, -0.0590, -12),
        ]):
            slotted_screw(f'plate_screw_{sy}_{i}', sx, sy * 0.0288, sz, 0.0052,
                          M['steel_bare'], facing=sy, angle_deg=ang)
        # brass vertical clamp plate
        clamp_pts = [
            (0.4310, -0.0050), (0.4470, -0.0050), (0.4490, -0.0080), (0.4490, -0.0160),
            (0.4472, -0.0190), (0.4480, -0.0330), (0.4498, -0.0360), (0.4498, -0.0530),
            (0.4480, -0.0560), (0.4472, -0.0690), (0.4490, -0.0720), (0.4490, -0.0760),
            (0.4470, -0.0790), (0.4310, -0.0790), (0.4292, -0.0760), (0.4292, -0.0690),
            (0.4310, -0.0660), (0.4318, -0.0530), (0.4300, -0.0500), (0.4300, -0.0360),
            (0.4318, -0.0330), (0.4310, -0.0160), (0.4292, -0.0130), (0.4292, -0.0080),
        ]
        y0, y1 = (sy * 0.0272, sy * 0.0328) if sy > 0 else (sy * 0.0328, sy * 0.0272)
        reg(L.prism_y(f'brass_clamp_{sy}', clamp_pts, y0, y1, M['brass'],
                      bevel=0.0012, segs=2, sharp_deg=34.0))
        slotted_screw(f'clamp_screw_top_{sy}', 0.4398, sy * 0.0328, -0.0135, 0.0047,
                      M['brass'], facing=sy, angle_deg=-40)
        slotted_screw(f'clamp_screw_bot_{sy}', 0.4398, sy * 0.0328, -0.0600, 0.0047,
                      M['brass'], facing=sy, angle_deg=15)

    # ---------- side action assembly / pipes / gauge / lever (both sides) ----------
    for sy in (-1, 1):
        build_action_side(sy)


def build_action_side(sy):
    yc = sy * 0.0255
    zc = -0.0375
    brass, steel, copper = M['brass'], M['steel'], M['copper']

    # brass bushing (from clamp)
    reg(L.revolve(f'act_bushing_{sy}', [
        (0.4460, 0.0), (0.4460, 0.0112), (0.4474, 0.0142), (0.4500, 0.0148),
        (0.4520, 0.0142), (0.4528, 0.0130), (0.4600, 0.0130), (0.4608, 0.0142),
        (0.4626, 0.0142), (0.4640, 0.0130), (0.4640, 0.0),
    ], 'X', brass, segs=56, sharp_deg=35.0, loc=(0, yc, zc)))
    # thin steel rod
    reg(L.cylinder(f'act_rod_{sy}', 'X', 0.4635, 0.4730, (yc, zc), 0.0066, M['steel_bare'],
                   segs=36, bevel=0.0004))
    # brass collar A
    reg(L.revolve(f'act_collar_a_{sy}', [
        (0.4715, 0.0068), (0.4715, 0.0138), (0.4728, 0.0176), (0.4758, 0.0184),
        (0.4782, 0.0178), (0.4792, 0.0162), (0.4802, 0.0178), (0.4828, 0.0184),
        (0.4872, 0.0184), (0.4898, 0.0178), (0.4910, 0.0158), (0.4910, 0.0068),
    ], 'X', brass, segs=56, closed=True, sharp_deg=35.0, loc=(0, yc, zc)))
    # main steel cylinder
    reg(L.revolve(f'act_cylinder_{sy}', [
        (0.4900, 0.0), (0.4900, 0.0122), (0.4920, 0.0136), (0.5030, 0.0142),
        (0.5140, 0.0138), (0.5170, 0.0122), (0.5170, 0.0),
    ], 'X', steel, segs=64, sharp_deg=34.0, loc=(0, yc, zc)))
    # brass collar B
    reg(L.revolve(f'act_collar_b_{sy}', [
        (0.5160, 0.0), (0.5160, 0.0148), (0.5172, 0.0180), (0.5200, 0.0188),
        (0.5230, 0.0182), (0.5242, 0.0164), (0.5252, 0.0182), (0.5288, 0.0188),
        (0.5288, 0.0),
    ], 'X', brass, segs=56, sharp_deg=35.0, loc=(0, yc, zc)))
    # brass collar C / reducer
    reg(L.revolve(f'act_collar_c_{sy}', [
        (0.5280, 0.0), (0.5280, 0.0166), (0.5292, 0.0190), (0.5330, 0.0192),
        (0.5352, 0.0172), (0.5368, 0.0128), (0.5380, 0.0118), (0.5380, 0.0),
    ], 'X', brass, segs=56, sharp_deg=35.0, loc=(0, yc, zc)))
    # brass stub
    reg(L.revolve(f'act_stub_{sy}', [
        (0.5370, 0.0), (0.5370, 0.0064), (0.5382, 0.0074), (0.5400, 0.0074),
        (0.5410, 0.0062), (0.5470, 0.0062), (0.5480, 0.0070), (0.5490, 0.0080),
        (0.5490, 0.0),
    ], 'X', brass, segs=40, sharp_deg=35.0, loc=(0, yc, zc)))

    # fitting on top of steel cylinder (copper enters)
    reg(L.revolve(f'act_top_fit_{sy}', [
        (0.0, 0.0), (0.0, 0.0092), (0.0018, 0.0106), (0.0052, 0.0106),
        (0.0064, 0.0090), (0.0064, 0.0078), (0.0108, 0.0078), (0.0122, 0.0092),
        (0.0150, 0.0092), (0.0162, 0.0080), (0.0162, 0.0),
    ], 'Z', brass, segs=40, sharp_deg=35.0, loc=(0.4965, yc, zc + 0.0120)))
    # fitting under steel cylinder
    reg(L.revolve(f'act_bot_fit_{sy}', [
        (0.0, 0.0), (0.0, 0.0092), (0.0018, 0.0106), (0.0052, 0.0106),
        (0.0064, 0.0090), (0.0064, 0.0078), (0.0108, 0.0078), (0.0122, 0.0092),
        (0.0150, 0.0092), (0.0162, 0.0080), (0.0162, 0.0),
    ], 'Z', brass, segs=40, sharp_deg=35.0, loc=(0.4965, yc, zc - 0.0120 + 0.0002)))

    # port flanges on receiver side
    for (px, pz) in ((0.4680, -0.0080), (0.5660, -0.0080)):
        prof_port = mirror_u([
            (0.0242, 0.0042), (0.0242, 0.0092), (0.0252, 0.0112), (0.0282, 0.0112),
            (0.0292, 0.0092), (0.0292, 0.0042),
        ], sy)
        reg(L.revolve(f'act_port_{sy}_{px:.3f}', prof_port, 'Y', brass, segs=40,
                      closed=True, sharp_deg=35.0, loc=(px, 0, pz)))

    # left upper copper pipe: port (0.468,-0.008) -> elbow down into top fitting at 0.4965
    reg(L.sweep_tube(f'act_pipe_left_{sy}', [
        (0.4670, sy * 0.0272, -0.0080), (0.4740, sy * 0.0314, -0.0080),
        (0.4820, sy * 0.0328, -0.0080), (0.4890, sy * 0.0323, -0.0092),
        (0.4942, sy * 0.0303, -0.0138), (0.4965, sy * 0.0276, -0.0192),
        (0.4965, sy * 0.0258, -0.0238),
    ], 0.0046, copper, segs=16, samples=9))
    # brass olive/ring on left pipe
    reg(L.revolve(f'act_pipe_left_ring_{sy}', [
        (0.4768, 0.0044), (0.4768, 0.0064), (0.4776, 0.0072), (0.4800, 0.0072),
        (0.4808, 0.0064), (0.4808, 0.0044),
    ], 'X', brass, segs=28, closed=True, sharp_deg=35.0, loc=(0, sy * 0.0322, -0.0080)))

    # right copper pipe: port (0.566,-0.008) curving down-left to stub end
    reg(L.sweep_tube(f'act_pipe_right_{sy}', [
        (0.5660, sy * 0.0272, -0.0080), (0.5618, sy * 0.0304, -0.0098),
        (0.5572, sy * 0.0308, -0.0146), (0.5530, sy * 0.0290, -0.0222),
        (0.5506, sy * 0.0268, -0.0296), (0.5492, sy * 0.0258, -0.0348),
        (0.5482, sy * 0.0256, -0.0370),
    ], 0.0046, copper, segs=16, samples=9))

    # lower copper pipe: from clamp-bottom nut to bottom fitting
    reg(L.sweep_tube(f'act_pipe_low_{sy}', [
        (0.4530, sy * 0.0300, -0.0609), (0.4640, sy * 0.0318, -0.0611),
        (0.4780, sy * 0.0320, -0.0610), (0.4878, sy * 0.0312, -0.0603),
        (0.4932, sy * 0.0292, -0.0576), (0.4960, sy * 0.0268, -0.0540),
        (0.4965, sy * 0.0258, -0.0520),
    ], 0.0046, copper, segs=16, samples=9))
    # ribbed brass nut at pipe start (against clamp plate)
    reg(L.revolve(f'act_pipe_low_nut_{sy}', [
        (0.4440, 0.0), (0.4440, 0.0092), (0.4452, 0.0102), (0.4462, 0.0094),
        (0.4472, 0.0108), (0.4492, 0.0108), (0.4502, 0.0094), (0.4512, 0.0106),
        (0.4532, 0.0106), (0.4542, 0.0096), (0.4552, 0.0104), (0.4572, 0.0104),
        (0.4580, 0.0086), (0.4580, 0.0),
    ], 'X', brass, segs=40, sharp_deg=35.0, loc=(0, sy * 0.0268, -0.0609)))

    # ---------- pressure gauge ----------
    gx, gz = 0.5640, -0.0475
    # bezel ring (proud on receiver side)
    bez_prof = mirror_u([
        (0.0256, 0.0170), (0.0256, 0.0204), (0.0266, 0.0216), (0.0308, 0.0216),
        (0.0320, 0.0206), (0.0324, 0.0186), (0.0318, 0.0172), (0.0282, 0.0168),
    ], sy)
    reg(L.revolve(f'gauge_bezel_{sy}', bez_prof, 'Y', brass, segs=64, closed=True,
                  sharp_deg=34.0, loc=(gx, 0, gz)))
    # dial face
    reg(cyl_y_side(f'gauge_face_{sy}', 0.0270, 0.0282, gx, gz, 0.0168, M['dial'], sy, segs=64, bevel=0.0))
    # rim shadow ring
    ring_prof = mirror_u([
        (0.0264, 0.0164), (0.0264, 0.0170), (0.0280, 0.0170), (0.0284, 0.0164),
        (0.0284, 0.0158), (0.0264, 0.0158),
    ], sy)
    reg(L.revolve(f'gauge_inner_ring_{sy}', ring_prof, 'Y', M['steel_dark'], segs=64,
                  closed=True, sharp_deg=35.0, loc=(gx, 0, gz)))
    # dial ticks & red sector & needle (on face at y = sy*0.0284)
    yf = sy * 0.02842
    n_ticks = 40
    for i in range(n_ticks):
        if LOW and i % 4 != 0:
            continue
        a = math.pi * 0.25 + (math.pi * 1.5) * i / (n_ticks - 1)
        major = (i % 4 == 0)
        r1 = 0.0114 if major else 0.0128
        r2 = 0.0152
        cx = gx + math.cos(a) * (r1 + r2) * 0.5
        cz = gz + math.sin(a) * (r1 + r2) * 0.5
        ln = (r2 - r1)
        wd = 0.0010 if major else 0.00058
        bm = bmesh.new()
        L.box_bm(bm, -ln * 0.5, ln * 0.5, -0.00012, 0.00012, -wd * 0.5, wd * 0.5, bevel=0)
        o = L.obj_from_bm(f'gauge_tick_{sy}_{i}', bm,
                          M['red'] if (i <= 5) else M['ink'], sharp_deg=None)
        o.rotation_euler = (0, -(a), 0)
        o.location = (cx, yf, cz)
        reg(o)
    # needle (pointing ~ 2 o'clock) + hub
    na = math.radians(52)
    pts = [(-0.0034, 0.0), (-0.0018, 0.0012), (0.0122, 0.00060), (0.0146, 0.0),
           (0.0122, -0.00060), (-0.0018, -0.0012)]
    bm = bmesh.new()
    vs0 = [bm.verts.new((px, -0.00045, pz)) for (px, pz) in pts]
    vs1 = [bm.verts.new((px, 0.00045, pz)) for (px, pz) in pts]
    bm.faces.new(vs0)
    bm.faces.new(list(reversed(vs1)))
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vs0[j], vs0[i], vs1[i], vs1[j]))
    needle = L.obj_from_bm(f'gauge_needle_{sy}', bm, M['ink'], sharp_deg=35.0)
    needle.rotation_euler = (0, -na, 0)
    needle.location = (gx, yf + sy * 0.00055, gz)
    reg(needle)
    # hub
    reg(cyl_y_side(f'gauge_hub_{sy}', 0.0282, 0.0302, gx, gz, 0.0024, M['brass_dark'], sy, segs=24, bevel=0.0004))
    # glass slightly recessed inside bezel
    if not LOW:
        reg(cyl_y_side(f'gauge_glass_{sy}', 0.0296, 0.0300, gx, gz, 0.0164, M['glass'], sy, segs=64, bevel=0.0))

    # ---------- selector lever & backing plate ----------
    back_pts = [
        (0.5130, -0.0685), (0.5142, -0.0640), (0.5190, -0.0592), (0.5300, -0.0568),
        (0.5480, -0.0562), (0.5552, -0.0572), (0.5572, -0.0620), (0.5552, -0.0670),
        (0.5490, -0.0712), (0.5360, -0.0742), (0.5220, -0.0745), (0.5158, -0.0724),
    ]
    y0, y1 = (sy * 0.0262, sy * 0.0300) if sy > 0 else (sy * 0.0300, sy * 0.0262)
    reg(L.prism_y(f'lever_backplate_{sy}', back_pts, y0, y1, M['steel'],
                  bevel=0.0010, segs=2, sharp_deg=34.0))
    slotted_screw(f'lever_small_screw_{sy}', 0.5232, sy * 0.0300, -0.0666, 0.0040,
                  brass, facing=sy, angle_deg=-10)
    # lever arm (steel/brass blade)
    lever_pts = [
        (0.5290, -0.0628), (0.5410, -0.0606), (0.5490, -0.0626), (0.5550, -0.0708),
        (0.5580, -0.0792), (0.5564, -0.0832), (0.5536, -0.0834), (0.5508, -0.0782),
        (0.5460, -0.0722), (0.5382, -0.0722), (0.5322, -0.0712),
    ]
    y0, y1 = (sy * 0.0300, sy * 0.0334) if sy > 0 else (sy * 0.0334, sy * 0.0300)
    reg(L.prism_y(f'lever_arm_{sy}', lever_pts, y0, y1, M['steel_bare'],
                  bevel=0.0008, segs=2, sharp_deg=34.0))
    slotted_screw(f'lever_pivot_screw_{sy}', 0.5400, sy * 0.0334, -0.0666, 0.0070,
                  brass, facing=sy, angle_deg=-52)

    # ---------- trigger guard & triggers (shared, built once) ----------
    if sy < 0:
      reg(L.sweep_bar_xz('trigger_guard', [
          (0.4930, -0.0710), (0.4912, -0.0960), (0.4948, -0.1190), (0.5070, -0.1325),
          (0.5250, -0.1358), (0.5425, -0.1325), (0.5540, -0.1210), (0.5600, -0.1040),
          (0.5630, -0.0860), (0.5650, -0.0740),
      ], half_y=0.0082, half_n=0.0058, mat=M['steel_bare'], samples=10, offset_y=0.0, sharp_deg=42.0, n=4.2))
      # trigger blades
      trig1 = [
          (0.5280, -0.0740), (0.5366, -0.0740), (0.5376, -0.0838), (0.5364, -0.0936),
          (0.5328, -0.1036), (0.5276, -0.1128), (0.5240, -0.1160), (0.5222, -0.1144),
          (0.5228, -0.1086), (0.5258, -0.0976), (0.5280, -0.0848),
      ]
      reg(L.prism_y('trigger_front', trig1, -0.0028, 0.0028, M['steel_bare'],
                    bevel=0.0007, segs=2, sharp_deg=36.0))
      trig2 = [
          (0.5420, -0.0740), (0.5508, -0.0740), (0.5518, -0.0840), (0.5504, -0.0942),
          (0.5464, -0.1044), (0.5408, -0.1138), (0.5370, -0.1170), (0.5352, -0.1154),
          (0.5358, -0.1094), (0.5394, -0.0982), (0.5420, -0.0850),
      ]
      reg(L.prism_y('trigger_rear', trig2, -0.0028, 0.0028, M['steel_bare'],
                    bevel=0.0007, segs=2, sharp_deg=36.0))
      # tiny pivot pins above triggers
      for i, px in enumerate((0.5350, 0.5490)):
          for sy in (-1, 1):
              dome_rivet(f'trig_pin_{i}_{sy}', px, sy * 0.0262, -0.0725, 0.0022, M['steel_bare'], facing=sy)


# ===========================================================================
# 5. REAR SIGHT & REAR CAP
# ===========================================================================
def build_rear_sight():
    # base plate on receiver top
    reg(L.prism_y('rear_sight_base', [
        (0.4678, 0.0362), (0.4678, 0.0412), (0.4702, 0.0434), (0.5608, 0.0434),
        (0.5632, 0.0412), (0.5632, 0.0362),
    ], -0.0155, 0.0155, M['steel'], bevel=0.0009, segs=2, sharp_deg=34.0))
    # leaf body profile
    leaf = [
        (0.4772, 0.0432), (0.4772, 0.0468), (0.4798, 0.0492), (0.5000, 0.0492),
        (0.5260, 0.0478), (0.5400, 0.0462), (0.5480, 0.0458), (0.5580, 0.0458),
        (0.5608, 0.0432),
    ]
    reg(L.prism_y('rear_sight_leaf', leaf, -0.0122, 0.0122, M['steel'],
                  bevel=0.0010, segs=2, sharp_deg=34.0))
    # inset lightening groove
    reg(L.prism_y('rear_sight_groove', [
        (0.4890, 0.0452), (0.4905, 0.0436), (0.5230, 0.0436), (0.5340, 0.0450),
        (0.5340, 0.0470), (0.5240, 0.0452), (0.4910, 0.0452),
    ], -0.0128, -0.0118, M['steel_dark'], bevel=0.0003, segs=1, sharp_deg=34.0))
    reg(L.prism_y('rear_sight_groove_r', [
        (0.4890, 0.0452), (0.4905, 0.0436), (0.5230, 0.0436), (0.5340, 0.0450),
        (0.5340, 0.0470), (0.5240, 0.0452), (0.4910, 0.0452),
    ], 0.0118, 0.0128, M['steel_dark'], bevel=0.0003, segs=1, sharp_deg=34.0))
    # front rivet
    for sy in (-1, 1):
        dome_rivet(f'rear_sight_rivet_{sy}', 0.4850, sy * 0.0122, 0.0457, 0.0027, M['steel_bare'], facing=sy)
    # pivot boss (rounded hump around pivot)
    reg(L.revolve('rear_sight_boss', [
        (-0.0148, 0.0080), (-0.0148, 0.0116), (-0.0132, 0.0128), (0.0132, 0.0128),
        (0.0148, 0.0116), (0.0148, 0.0080),
    ], 'Y', M['steel'], segs=48, closed=True, sharp_deg=35.0, loc=(0.5480, 0, 0.0500)))
    for sy in (-1, 1):
        slotted_screw(f'rear_sight_pivot_{sy}', 0.5480, sy * 0.0132, 0.0500, 0.0086,
                      M['steel_bare'], facing=sy, angle_deg=-48)
    # upright aperture blade
    up_pts = [
        (0.5412, 0.0498), (0.5414, 0.0622), (0.5424, 0.0652), (0.5446, 0.0668),
        (0.5472, 0.0672), (0.5496, 0.0664), (0.5514, 0.0640), (0.5518, 0.0610),
        (0.5520, 0.0498),
    ]
    reg(L.prism_y('rear_sight_blade', up_pts, -0.0032, 0.0032, M['steel_bare'],
                  bevel=0.0007, segs=2, sharp_deg=36.0))
    # small aperture notch at top
    reg(L.prism_y('rear_sight_blade_slot', [
        (0.5452, 0.0624), (0.5452, 0.0646), (0.5466, 0.0654), (0.5480, 0.0646),
        (0.5480, 0.0624), (0.5466, 0.0618),
    ], -0.0038, 0.0038, M['black'], bevel=0.0, segs=1, sharp_deg=None))

    # rear end cap stack
    reg(L.revolve('receiver_rear_ring', [
        (0.5848, 0.0150), (0.5848, 0.0392), (0.5866, 0.0412), (0.5980, 0.0412),
        (0.6000, 0.0396), (0.6000, 0.0150),
    ], 'X', M['steel'], segs=88, closed=True, sharp_deg=36.0))
    reg(L.revolve('receiver_rear_cap', [
        (0.5992, 0.0150), (0.5992, 0.0330), (0.6010, 0.0362), (0.6040, 0.0368),
        (0.6250, 0.0368), (0.6292, 0.0348), (0.6310, 0.0300), (0.6310, 0.0150),
    ], 'X', M['brass'], segs=88, closed=True, sharp_deg=36.0))
    reg(L.revolve('receiver_rear_step', [
        (0.6305, 0.0), (0.6305, 0.0212), (0.6320, 0.0240), (0.6340, 0.0246),
        (0.6390, 0.0246), (0.6408, 0.0228), (0.6412, 0.0192),
    ], 'X', M['brass'], segs=64, sharp_deg=36.0))
    reg(L.revolve('receiver_rear_knob', [
        (0.6408, 0.0), (0.6408, 0.0172), (0.6422, 0.0196), (0.6462, 0.0202),
        (0.6496, 0.0190), (0.6516, 0.0160), (0.6528, 0.0100), (0.6534, 0.0048), (0.6540, 0.0),
    ], 'X', M['brass'], segs=64, sharp_deg=36.0))


# ===========================================================================
# 6. DRUM MAGAZINE
# ===========================================================================
def build_drum():
    dcx, dcz = 0.3850, -0.1480
    r_body = 0.0730
    x0, x1 = 0.3400, 0.4300
    # main body (with beveled edges) around X axis at z=dcz
    prof = [
        (x0 + 0.004, 0.0), (x0 + 0.001, 0.0660), (x0 + 0.003, 0.0712),
        (x0 + 0.008, 0.0728), (x1 - 0.008, 0.0728), (x1 - 0.003, 0.0712),
        (x1 - 0.001, 0.0660), (x1 - 0.004, 0.0),
    ]
    reg(L.revolve('drum_body', prof, 'X', M['brass'], segs=96, sharp_deg=40.0, loc=(0, 0, dcz)))
    # raised circumferential bands near ends
    for xx in (0.3525, 0.4175):
        prof = [
            (xx - 0.0060, 0.0718), (xx - 0.0040, 0.0748), (xx + 0.0040, 0.0748),
            (xx + 0.0060, 0.0718),
        ]
        reg(L.revolve(f'drum_band_{xx:.3f}', prof, 'X', M['brass'], segs=96, closed=False,
                      caps=True, sharp_deg=40.0, loc=(0, 0, dcz)))
    # left end cap & hub (muzzle side)
    reg(L.revolve('drum_cap_left', [
        (0.3330, 0.0), (0.3330, 0.0100), (0.3352, 0.0152), (0.3392, 0.0160),
        (0.3412, 0.0540), (0.3424, 0.0608), (0.3400, 0.0628), (0.3384, 0.0612),
    ], 'X', M['brass'], segs=80, sharp_deg=40.0, loc=(0, 0, dcz)))
    # raised concentric ring on the left cap face
    reg(L.revolve('drum_cap_left_ring', [
        (0.3372, 0.0408), (0.3372, 0.0438), (0.3380, 0.0448), (0.3390, 0.0438),
        (0.3390, 0.0408),
    ], 'X', M['brass'], segs=72, closed=True, sharp_deg=40.0, loc=(0, 0, dcz)))
    # right end cap, raised plate & winding knob
    reg(L.revolve('drum_cap_right', [
        (0.4362, 0.0), (0.4362, 0.0560), (0.4340, 0.0604), (0.4302, 0.0616),
        (0.4278, 0.0604), (0.4278, 0.0520),
    ], 'X', M['brass'], segs=80, sharp_deg=40.0, loc=(0, 0, dcz)))
    reg(L.revolve('drum_knob_right', [
        (0.4370, 0.0), (0.4370, 0.0170), (0.4388, 0.0202), (0.4420, 0.0208),
        (0.4452, 0.0198), (0.4476, 0.0160), (0.4492, 0.0100), (0.4500, 0.0048), (0.4506, 0.0),
    ], 'X', M['brass'], segs=56, sharp_deg=38.0, loc=(0, 0, dcz)))
    # left small hub pin
    reg(L.revolve('drum_pin_left', [
        (0.3238, 0.0), (0.3238, 0.0070), (0.3252, 0.0088), (0.3340, 0.0088),
        (0.3360, 0.0072), (0.3360, 0.0),
    ], 'X', M['steel'], segs=40, sharp_deg=36.0, loc=(0, 0, dcz)))
    # slotted screw in left hub center
    for sy in (-1, 1):
        dome_rivet(f'drum_left_pin_{sy}', 0.3245, sy * 0.0, dcz, 0.0, M['brass']) if False else None
    # raised concentric ring on the right cap face
    reg(L.revolve('drum_cap_right_ring', [
        (0.4356, 0.0398), (0.4356, 0.0432), (0.4366, 0.0444), (0.4380, 0.0432),
        (0.4380, 0.0398),
    ], 'X', M['brass'], segs=72, closed=True, sharp_deg=40.0, loc=(0, 0, dcz)))
    # small rivets around both end caps (left face at x~0.3384, right face at x=0.4362)
    for i in range(6):
        a = 2 * math.pi * i / 6 + math.pi / 6
        py = math.cos(a) * 0.0512
        pz = dcz + math.sin(a) * 0.0512
        # left rivet (faces -X)
        prof_l = [(0.3372, 0.0), (0.3372, 0.0036), (0.3380, 0.0046),
                  (0.3394, 0.0042), (0.3402, 0.0028), (0.3402, 0.0)]
        reg(L.revolve(f'drum_rivet_l_{i}', prof_l, 'X', M['brass'], segs=20,
                      sharp_deg=40.0, loc=(0, py, pz)))
        # right rivet (faces +X, proud of the cap face 0.4362)
        prof_r = [(0.4358, 0.0), (0.4358, 0.0036), (0.4370, 0.0048),
                  (0.4384, 0.0044), (0.4394, 0.0028), (0.4394, 0.0)]
        reg(L.revolve(f'drum_rivet_r_{i}', prof_r, 'X', M['brass'], segs=20,
                      sharp_deg=40.0, loc=(0, py, pz)))
    # small inner rivets around hubs
    for i in range(4):
        a = 2 * math.pi * i / 4 + math.pi / 4
        py = math.cos(a) * 0.0300
        pz = dcz + math.sin(a) * 0.0300
        reg(L.revolve(f'drum_rivet_r2_{i}', [
            (0.4358, 0.0), (0.4358, 0.0032), (0.4368, 0.0042), (0.4380, 0.0038),
            (0.4388, 0.0024), (0.4388, 0.0),
        ], 'X', M['brass'], segs=18, sharp_deg=40.0, loc=(0, py, pz)))

    # subtle seam line ring at center
    prof = [
        (0.3825, 0.0728), (0.3832, 0.0736), (0.3868, 0.0736), (0.3875, 0.0728),
    ]
    reg(L.revolve('drum_seam', prof, 'X', M['brass_dark'], segs=96, closed=False,
                  caps=True, sharp_deg=40.0, loc=(0, 0, dcz)))

    # --- brass drum hanger: curved top strap + side hanger plates with screws ---
    # curved clamp strap over the drum top (annular sector around X)
    segs = 16 if LOW else 56
    a0, a1 = math.radians(15.0), math.radians(165.0)
    r_in, r_out = 0.0738, 0.0804
    xs0, xs1 = 0.3560, 0.4140
    bm = bmesh.new()
    rings = []
    for xi, xx in enumerate((xs0, xs1)):
        ring_in, ring_out = [], []
        for k in range(segs + 1):
            a = a0 + (a1 - a0) * k / segs
            cy, sz = math.cos(a), math.sin(a)
            ring_in.append(bm.verts.new((xx, cy * r_in, dcz + sz * r_in)))
            ring_out.append(bm.verts.new((xx, cy * r_out, dcz + sz * r_out)))
        rings.append((ring_in, ring_out))
    (in0, out0), (in1, out1) = rings
    for k in range(segs):
        bm.faces.new((out0[k], out0[k + 1], out1[k + 1], out1[k]))      # outer
        bm.faces.new((in1[k], in1[k + 1], in0[k + 1], in0[k]))          # inner
    for k in range(segs):
        if k == 0 or k == segs - 1:
            pass
    for k in (0, segs):
        bm.faces.new((in0[k], out0[k], out1[k], in1[k]))
    bm.faces.new(list(reversed(in0 + out0)))
    bm.faces.new(out1 + in1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    strap = L.obj_from_bm('drum_clamp_strap', bm, M['brass'], sharp_deg=38.0)
    reg(strap)
    # top clamp block bridging receiver bottom & strap
    reg(L.box('drum_mount_block', 0.3520, 0.4160, -0.0320, 0.0320, -0.0785, -0.0680,
              M['brass'], bevel=0.0020, segs=2))
    # side hanger plates (with two slotted screws each)
    for sy in (-1, 1):
        plate_pts = rrect_pts(0.3535, 0.4150, -0.1125, -0.0615, 0.0100, n=5)
        y0, y1 = (sy * 0.0792, sy * 0.0862) if sy > 0 else (sy * 0.0862, sy * 0.0792)
        reg(L.prism_y(f'drum_hanger_plate_{sy}', plate_pts, y0, y1, M['brass'],
                      bevel=0.0016, segs=2, sharp_deg=34.0))
        slotted_screw(f'drum_hanger_screw_a_{sy}', 0.3690, sy * 0.0862, -0.0945, 0.0049,
                      M['brass'], facing=sy, angle_deg=22)
        slotted_screw(f'drum_hanger_screw_b_{sy}', 0.4010, sy * 0.0862, -0.0945, 0.0049,
                      M['brass'], facing=sy, angle_deg=-36)
    # hinge pin & lugs at receiver bottom
    reg(L.cylinder('drum_hinge_pin', 'X', 0.3490, 0.4210, (0, -0.0735), 0.0082,
                   M['steel_bare'], segs=36, bevel=0.0008))
    for xx in (0.3580, 0.4120):
        reg(L.box(f'drum_hinge_lug_{xx:.3f}', xx - 0.0040, xx + 0.0040, -0.0310, 0.0310,
                  -0.0775, -0.0645, M['steel'], bevel=0.0012, segs=2))


# ===========================================================================
# 7. GRIP, TRIGGER AREA WOOD & STOCK
# ===========================================================================
def build_grip_stock():
    # ---------- pistol grip wood ----------
    grip_sections = [
        (-0.0700, 0.5710, 0.6460, 0.0150),
        (-0.0740, 0.5670, 0.6490, 0.0180),
        (-0.0820, 0.5660, 0.6510, 0.0188),
        (-0.0960, 0.5690, 0.6540, 0.0192),
        (-0.1120, 0.5735, 0.6590, 0.0196),
        (-0.1300, 0.5785, 0.6645, 0.0198),
        (-0.1500, 0.5845, 0.6695, 0.0196),
        (-0.1700, 0.5905, 0.6745, 0.0192),
        (-0.1880, 0.5948, 0.6780, 0.0188),
        (-0.1985, 0.5970, 0.6785, 0.0178),
    ]
    reg(L.loft_z('grip_wood', grip_sections, M['wood_grip'], n=2.45, samples=36, sharp_deg=56.0))
    for sy in (-1, 1):
        slotted_screw(f'grip_screw_top_{sy}', 0.6115, sy * 0.0200, -0.1260, 0.0052,
                      M['brass'], facing=sy, angle_deg=38)
        slotted_screw(f'grip_screw_bot_{sy}', 0.6335, sy * 0.0195, -0.1790, 0.0052,
                      M['brass'], facing=sy, angle_deg=-25)

    # brass grip butt cap
    cap_pts = [
        (0.5935, -0.1945), (0.5958, -0.2050), (0.6030, -0.2130), (0.6160, -0.2158),
        (0.6650, -0.2158), (0.6770, -0.2115), (0.6848, -0.2020), (0.6852, -0.1920),
        (0.6800, -0.1888), (0.6750, -0.1960), (0.6680, -0.2030), (0.6170, -0.2030),
        (0.6060, -0.1975), (0.6008, -0.1900),
    ]
    reg(L.prism_y('grip_cap', cap_pts, -0.0204, 0.0204, M['brass'],
                  bevel=0.0018, segs=2, sharp_deg=36.0))
    for sy in (-1, 1):
        dome_rivet(f'grip_cap_pin_{sy}', 0.6400, sy * 0.0204, -0.2040, 0.0026, M['brass'], facing=sy)

    # ---------- stock wood ----------
    stock_sections = [
        (0.5980, -0.0280, -0.0710, 0.0180),
        (0.6120, -0.0268, -0.0690, 0.0212),
        (0.6320, -0.0264, -0.0710, 0.0224),
        (0.6560, -0.0276, -0.0750, 0.0228),
        (0.6760, -0.0320, -0.0800, 0.0230),
        (0.6880, -0.0358, -0.0835, 0.0231),
        (0.7020, -0.0318, -0.0900, 0.0232),
        (0.7180, -0.0262, -0.0975, 0.0232),
        (0.7340, -0.0238, -0.1045, 0.0233),
        (0.7520, -0.0238, -0.1115, 0.0233),
        (0.7800, -0.0248, -0.1245, 0.0233),
        (0.8080, -0.0260, -0.1385, 0.0232),
        (0.8280, -0.0270, -0.1502, 0.0231),
        (0.8460, -0.0278, -0.1584, 0.0227),
        (0.8600, -0.0282, -0.1626, 0.0224),
        (0.8658, -0.0286, -0.1640, 0.0220),
    ]
    reg(L.loft_x('stock_wood', stock_sections, M['wood'], n=2.65, samples=40, sharp_deg=56.0))

    # buttplate (brass) - solid wrapped cap + rounded screw ears
    plate_pts = [
        (0.8598, -0.0292), (0.8680, -0.0246), (0.8780, -0.0250), (0.8842, -0.0468),
        (0.8868, -0.0880), (0.8862, -0.1280), (0.8802, -0.1552), (0.8680, -0.1692),
        (0.8598, -0.1650),
    ]
    reg(L.prism_y('butt_plate', plate_pts, -0.0240, 0.0240, M['brass'],
                  bevel=0.0018, segs=2, sharp_deg=36.0))
    for sy in (-1, 1):
        ear1_pts = rrect_pts(0.8225, 0.8550, -0.0808, -0.0508, 0.0095, n=5)
        ear2_pts = rrect_pts(0.8225, 0.8550, -0.1424, -0.1124, 0.0095, n=5)
        y0, y1 = (sy * 0.0214, sy * 0.0274) if sy > 0 else (sy * 0.0274, sy * 0.0214)
        reg(L.prism_y(f'butt_ear_top_{sy}', ear1_pts, y0, y1, M['brass'],
                      bevel=0.0014, segs=2, sharp_deg=34.0))
        reg(L.prism_y(f'butt_ear_bot_{sy}', ear2_pts, y0, y1, M['brass'],
                      bevel=0.0014, segs=2, sharp_deg=34.0))
        slotted_screw(f'butt_screw_top_{sy}', 0.8388, sy * 0.0274, -0.0654, 0.0064,
                      M['brass'], facing=sy, angle_deg=25)
        slotted_screw(f'butt_screw_bot_{sy}', 0.8388, sy * 0.0274, -0.1264, 0.0064,
                      M['brass'], facing=sy, angle_deg=-30)

    # ---------- stock sling loop & brass side plate ----------
    for sy in (-1, 1):
        sp_pts = [
            (0.6130, -0.0400), (0.6560, -0.0440), (0.6940, -0.0490), (0.7070, -0.0530),
            (0.7120, -0.0580), (0.7100, -0.0628), (0.7000, -0.0660), (0.6680, -0.0684),
            (0.6320, -0.0642), (0.6130, -0.0570),
        ]
        y0, y1 = (sy * 0.0202, sy * 0.0256) if sy > 0 else (sy * 0.0256, sy * 0.0202)
        reg(L.prism_y(f'stock_plate_{sy}', sp_pts, y0, y1, M['brass'],
                      bevel=0.0014, segs=2, sharp_deg=34.0))
        slotted_screw(f'stock_plate_screw_a_{sy}', 0.6530, sy * 0.0256, -0.0558, 0.0054,
                      M['brass'], facing=sy, angle_deg=18)
        slotted_screw(f'stock_plate_screw_b_{sy}', 0.6950, sy * 0.0256, -0.0602, 0.0054,
                      M['brass'], facing=sy, angle_deg=-30)
        # rectangular sling loop (bail) standing proud of the plate
        loop_pts = [
            (0.6070, -0.0390), (0.6062, -0.0570), (0.6100, -0.0660), (0.6200, -0.0688),
            (0.6340, -0.0688), (0.6420, -0.0630), (0.6450, -0.0500), (0.6430, -0.0390),
            (0.6360, -0.0340), (0.6160, -0.0338), (0.6100, -0.0352),
        ]
        reg(L.sweep_bar_xz(f'sling_loop_{sy}', [(x, z) for (x, z) in loop_pts],
                           half_y=0.0034, half_n=0.0034, mat=M['brass'], samples=6,
                           closed=True, offset_y=sy * 0.0244, sharp_deg=42.0))
        # hinge boss cylinder + pin on the stock side
        reg(L.revolve(f'sling_hinge_{sy}', [
            (0.6320, 0.0), (0.6320, 0.0042), (0.6332, 0.0058), (0.6352, 0.0062),
            (0.6468, 0.0062), (0.6490, 0.0058), (0.6502, 0.0042), (0.6502, 0.0),
        ], 'X', M['brass'], segs=36, sharp_deg=36.0, loc=(0, sy * 0.0258, -0.0375)))
        ya, yb = 0.0200 * sy, 0.0332 * sy
        reg(L.cylinder(f'sling_pin_{sy}', 'Y', min(ya, yb), max(ya, yb),
                       (0.6412, -0.0375), 0.0030, M['steel_bare'], segs=24, bevel=0.0005))

    # small brass tang plate on stock wrist top
    reg(L.prism_y('stock_top_tang', [
        (0.6480, -0.0290), (0.6520, -0.0268), (0.6840, -0.0292), (0.6920, -0.0340),
        (0.6900, -0.0362), (0.6640, -0.0332), (0.6490, -0.0318),
    ], -0.0112, 0.0112, M['brass'], bevel=0.0008, segs=2, sharp_deg=34.0))
    for sy in (-1, 1):
        dome_rivet(f'stock_tang_pin_{sy}', 0.6710, sy * 0.0112, -0.0322, 0.0022, M['brass'], facing=sy)


# ===========================================================================
# BUILD
# ===========================================================================
build_muzzle()
build_shroud()
build_fore_end()
build_receiver()
build_rear_sight()
build_drum()
build_grip_stock()

# Low-LOD cleanup: drop tiny fastener / dial-tick geometry; these details are baked
# into the normal/color atlas from the high-poly source instead of rendered as polys.
if LOW:
    import fnmatch
    skip_pats = [
        '*screw*', '*rivet*', '*pin*', 'gauge_tick*', 'gauge_hub*', 'gauge_glass*',
        'gauge_inner_ring*', 'rear_sight_blade_slot*', 'rear_sight_groove*',
        'front_band_rim*', 'shroud_band_rim*', 'collar_ring*', 'drum_seam',
        'pipe_start_collar*', 'pipe_ring_collar*', 'bolt_band', '*inlay*',
    ]
    keep_floor = lambda n: n.startswith('SMG_Floor') or n.startswith('TT_')
    removed = 0
    for o in list(ALL):
        nm = o.name
        dnm = o.data.name if o.data else ''
        if dnm.startswith('screw_mesh') or dnm.startswith('rivet_mesh') or any(fnmatch.fnmatch(nm, pat) for pat in skip_pats):
            try:
                bpy.data.objects.remove(o, do_unlink=True)
                removed += 1
            except Exception:
                pass
    print('LOW_PRUNED', removed)

# save
out_blend = os.environ.get('SMG_BLEND') or os.path.join(ROOT, 'smg.blend')
bpy.ops.wm.save_as_mainfile(filepath=out_blend)
tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print('SMG_BUILD_OK objects=%d tris=%d mats=%d' % (
    len([o for o in bpy.data.objects if o.type == 'MESH']), tris, len(bpy.data.materials)))
