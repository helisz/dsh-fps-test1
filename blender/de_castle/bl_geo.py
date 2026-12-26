"""Geometry / material / lighting helpers for the DE_CASTLE Blender build.

Coordinate convention (Blender): X = east, Y = north, Z = up.
Map footprint is 50m x 50m centred on origin (x,y in [-25, 25]).
Game coordinates later: x_game = x, z_game = -y.
"""
import bpy
import math
import os
import random
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
TEX = os.environ.get("DE_CASTLE_TEXDIR", os.path.join(ROOT, "textures"))
COLL_NAME = "DE_CASTLE"
# Mobile geometry LOD: lighter foliage/ivy tessellation (env DE_CASTLE_GEO=mobile)
MOBILE_GEO = os.environ.get("DE_CASTLE_GEO") == "mobile"

# Collision registry (game-space boxes: x_game=x, y_game=z, z_game=-y).
# mode: 'solid' -> player blocking + bullet ray; 'ray' -> bullet ray only; 'boundary' -> debug/bounds only.
COLLIDERS = []
# Round tower footprints for circle collision (game space: x, z=-y, r, minY, maxY).
CIRCLES = []


def col_add_game(minX, maxX, minY, maxY, minZ, maxZ, kind="wall", mode="solid", name=""):
    COLLIDERS.append({
        "minX": round(min(minX, maxX), 3), "maxX": round(max(minX, maxX), 3),
        "minY": round(min(minY, maxY), 3), "maxY": round(max(minY, maxY), 3),
        "minZ": round(min(minZ, maxZ), 3), "maxZ": round(max(minZ, maxZ), 3),
        "kind": kind, "mode": mode, "name": name,
    })


def col_bl(x0, x1, y0, y1, z0, z1, kind="wall", mode="solid", name=""):
    """Record a collision box from Blender-space bounds (x east, y north, z up)."""
    xa, xb = min(x0, x1), max(x0, x1)
    ya, yb = min(y0, y1), max(y0, y1)
    za, zb = min(z0, z1), max(z0, z1)
    col_add_game(xa, xb, za, zb, -yb, -ya, kind, mode, name)

# ---------------------------------------------------------------------------
# Materials
# ---------------------------------------------------------------------------
MAT_TILES = {
    "ground_cobble": 2.2,
    "dirt": 3.4,
    "grass": 3.2,
    "stone_wall": 2.7,
    "stone_dark": 2.7,
    "stone_trim": 2.2,
    "wood_planks": 1.5,
    "wood_crate": 1.15,
    "roof_shingles": 1.8,
    "iron": 1.0,
    "bark": 1.2,
    "stained_glass": 1.0,
    "rose_window": 1.0,
    "foliage": 1.1,
    "foliage_light": 1.1,
    "foliage_dark": 1.1,
}

MAT_SPECS = {
    "ground_cobble": dict(tex="cobble", normal="cobble", rough=0.86),
    "dirt": dict(tex="dirt", normal="dirt", rough=0.95),
    "grass": dict(tex="grass", normal="grass", rough=0.95),
    "stone_wall": dict(tex="stone_wall", normal="stone_wall", rough=0.9),
    "stone_dark": dict(tex="stone_dark", normal="stone_dark", rough=0.92),
    "stone_trim": dict(tex="stone_trim", normal="stone_trim", rough=0.85),
    "wood_planks": dict(tex="wood_planks", normal="wood_planks", rough=0.82),
    "wood_crate": dict(tex="wood_crate", normal="wood_crate", rough=0.85),
    "roof_shingles": dict(tex="roof_shingles", normal="roof_shingles", rough=0.9),
    "iron": dict(tex="iron", normal="iron", rough=0.55, metallic=0.65),
    "foliage": dict(tex="foliage", normal="foliage", rough=0.95),
    "foliage_light": dict(tex="foliage_light", normal="foliage_light", rough=0.95),
    "foliage_dark": dict(tex="foliage_dark", normal="foliage_dark", rough=0.95),
    "bark": dict(color=(0.15, 0.11, 0.075, 1.0), normal="wood_planks", rough=0.95),
    "cloth_blue": dict(color=(0.085, 0.155, 0.33, 1.0), rough=0.88),
    "cloth_red": dict(color=(0.36, 0.075, 0.06, 1.0), rough=0.88),
    "cloth_cream": dict(color=(0.72, 0.67, 0.54, 1.0), rough=0.9),
    "cloth_dark": dict(color=(0.07, 0.065, 0.055, 1.0), rough=0.95),
    "gold": dict(color=(0.62, 0.47, 0.17, 1.0), rough=0.36, metallic=0.75),
    "straw": dict(color=(0.52, 0.42, 0.20, 1.0), rough=0.95),
    "stained_glass": dict(tex="stained_glass", rough=0.30, metallic=0.0,
                          emission_from_tex=True, emission_strength=2.8),
    "rose_window": dict(tex="rose_window", rough=0.30, metallic=0.0,
                        emission_from_tex=True, emission_strength=3.2),
    "water_dark": dict(color=(0.04, 0.08, 0.09, 1.0), rough=0.12),
    "window_glow": dict(color=(1.0, 0.68, 0.35, 1.0), rough=0.4,
                        emission=(1.0, 0.52, 0.20), emission_strength=3.6),
    "flame": dict(color=(1.0, 0.38, 0.08, 1.0), rough=0.5,
                  emission=(1.0, 0.26, 0.04), emission_strength=3.4),
    "forge_glow": dict(color=(1.0, 0.3, 0.06, 1.0), rough=0.5,
                       emission=(1.0, 0.22, 0.03), emission_strength=5.0),
    "coal": dict(color=(0.03, 0.03, 0.03, 1.0), rough=0.95),
}


def make_materials():
    mats = {}
    for name, spec in MAT_SPECS.items():
        m = bpy.data.materials.new("DE_" + name)
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        if bsdf is None:
            bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
            out = nt.nodes.get("Material Output") or nt.nodes.new("ShaderNodeOutputMaterial")
            nt.links.new(bsdf.outputs[0], out.inputs[0])
        bsdf.inputs["Roughness"].default_value = spec.get("rough", 0.85)
        bsdf.inputs["Metallic"].default_value = spec.get("metallic", 0.0)
        if spec.get("tex"):
            img = bpy.data.images.load(os.path.join(TEX, spec["tex"] + "_base.png"), check_existing=True)
            img.reload()
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = img
            tex.interpolation = "Linear"
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
            if spec.get("emission_from_tex"):
                if "Emission Color" in bsdf.inputs:
                    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
                    bsdf.inputs["Emission Strength"].default_value = spec.get("emission_strength", 2.5)
        else:
            bsdf.inputs["Base Color"].default_value = spec.get("color", (0.5, 0.5, 0.5, 1.0))
        if spec.get("normal"):
            nimg = bpy.data.images.load(os.path.join(TEX, spec["normal"] + "_normal.png"), check_existing=True)
            nimg.reload()
            nimg.colorspace_settings.name = "Non-Color"
            ntex = nt.nodes.new("ShaderNodeTexImage")
            ntex.image = nimg
            nmap = nt.nodes.new("ShaderNodeNormalMap")
            nmap.inputs["Strength"].default_value = 1.0
            nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
            nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
        if spec.get("emission"):
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = (*spec["emission"], 1.0)
                bsdf.inputs["Emission Strength"].default_value = spec.get("emission_strength", 5.0)
        mats[name] = m
    return mats


# ---------------------------------------------------------------------------
# Mesh accumulator
# ---------------------------------------------------------------------------
class Acc:
    def __init__(self, mat):
        self.mat = mat
        self.verts = []
        self.faces = []
        self.uvs = []
        self.smooth = []


ACCS = {}


def emit(mat, pts, uv=None, smooth=False, outward=None):
    acc = ACCS.get(mat)
    if acc is None:
        acc = Acc(mat)
        ACCS[mat] = acc
    pts = [(float(p[0]), float(p[1]), float(p[2])) for p in pts]
    n = len(pts)
    nx = ny = nz = 0.0
    for i in range(n):
        x1, y1, z1 = pts[i]
        x2, y2, z2 = pts[(i + 1) % n]
        nx += (y1 - y2) * (z1 + z2)
        ny += (z1 - z2) * (x1 + x2)
        nz += (x1 - x2) * (y1 + y2)
    if nx * nx + ny * ny + nz * nz < 1e-12:
        return
    if outward is not None and (nx * outward[0] + ny * outward[1] + nz * outward[2]) < 0:
        pts = pts[::-1]
        if uv is not None:
            uv = uv[::-1]
        nx, ny, nz = -nx, -ny, -nz
    if uv is None:
        tile = MAT_TILES.get(mat, 2.0)
        ax, ay, az = abs(nx), abs(ny), abs(nz)
        if az >= ax and az >= ay:
            uv = [(p[0] / tile, p[1] / tile) for p in pts]
        elif ay >= ax:
            uv = [(p[0] / tile, p[2] / tile) for p in pts]
        else:
            uv = [(p[1] / tile, p[2] / tile) for p in pts]
    base = len(acc.verts)
    acc.verts.extend(pts)
    acc.faces.append(tuple(range(base, base + n)))
    acc.uvs.extend(uv)
    acc.smooth.append(bool(smooth))


def _rot2(vx, vy, a):
    c, s = math.cos(a), math.sin(a)
    return (vx * c - vy * s, vx * s + vy * c, 0.0)


def box(center, size, mat, rotz=0.0, smooth=False):
    cx, cy, cz = center
    sx, sy, sz = size
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    co, si = math.cos(rotz), math.sin(rotz)
    corners = []
    for dz in (-hz, hz):
        for dy in (-hy, hy):
            for dx in (-hx, hx):
                x = dx * co - dy * si + cx
                y = dx * si + dy * co + cy
                corners.append((x, y, cz + dz))

    def P(ix, iy, iz):
        return corners[ix + 2 * iy + 4 * iz]

    def O(ox, oy, oz):
        rx, ry, _ = _rot2(ox, oy, rotz)
        return (rx, ry, oz)

    emit(mat, [P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0)], outward=O(0, 0, -1), smooth=smooth)
    emit(mat, [P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)], outward=O(0, 0, 1), smooth=smooth)
    emit(mat, [P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1)], outward=O(0, -1, 0), smooth=smooth)
    emit(mat, [P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1)], outward=O(0, 1, 0), smooth=smooth)
    emit(mat, [P(0, 0, 0), P(0, 1, 0), P(0, 1, 1), P(0, 0, 1)], outward=O(-1, 0, 0), smooth=smooth)
    emit(mat, [P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1)], outward=O(1, 0, 0), smooth=smooth)


def box_b(x0, x1, y0, y1, z0, z1, mat, smooth=False):
    xa, xb = min(x0, x1), max(x0, x1)
    ya, yb = min(y0, y1), max(y0, y1)
    za, zb = min(z0, z1), max(z0, z1)
    box(((xa + xb) * 0.5, (ya + yb) * 0.5, (za + zb) * 0.5),
        (xb - xa, yb - ya, zb - za), mat, smooth=smooth)


def cyl(cx, cy, z0, r0, r1, h, mat, segs=20, smooth=True, top=True, bottom=False):
    tile = MAT_TILES.get(mat, 2.0)
    r_avg = (r0 + r1) * 0.5
    circ = 2 * math.pi * r_avg
    for i in range(segs):
        a0 = 2 * math.pi * i / segs
        a1 = 2 * math.pi * (i + 1) / segs
        p00 = (cx + r0 * math.cos(a0), cy + r0 * math.sin(a0), z0)
        p10 = (cx + r0 * math.cos(a1), cy + r0 * math.sin(a1), z0)
        p01 = (cx + r1 * math.cos(a0), cy + r1 * math.sin(a0), z0 + h)
        p11 = (cx + r1 * math.cos(a1), cy + r1 * math.sin(a1), z0 + h)
        am = (a0 + a1) * 0.5
        out = (math.cos(am), math.sin(am), 0.0)
        uv = [(i / segs * circ / tile, z0 / tile), ((i + 1) / segs * circ / tile, z0 / tile),
              ((i + 1) / segs * circ / tile, (z0 + h) / tile), (i / segs * circ / tile, (z0 + h) / tile)]
        emit(mat, [p00, p10, p11, p01], uv=uv, outward=out, smooth=smooth)
    if top:
        pts = [(cx + r1 * math.cos(2 * math.pi * i / segs), cy + r1 * math.sin(2 * math.pi * i / segs), z0 + h)
               for i in range(segs)]
        emit(mat, pts, outward=(0, 0, 1))
    if bottom:
        pts = [(cx + r0 * math.cos(2 * math.pi * i / segs), cy + r0 * math.sin(2 * math.pi * i / segs), z0)
               for i in range(segs)]
        emit(mat, pts, outward=(0, 0, -1))


def cyl_axis(center, r, length, axis, mat, segs=16, smooth=True, caps=True):
    cx, cy, cz = center
    if axis == "x":
        u, v, w = (0, 1, 0), (0, 0, 1), (1, 0, 0)
    elif axis == "y":
        u, v, w = (0, 0, 1), (1, 0, 0), (0, 1, 0)
    else:
        u, v, w = (1, 0, 0), (0, 1, 0), (0, 0, 1)
    half = length * 0.5
    tile = MAT_TILES.get(mat, 2.0)
    circ = 2 * math.pi * r

    def pt(a, side):
        ca, sa = math.cos(a), math.sin(a)
        return (cx + r * ca * u[0] + r * sa * v[0] + w[0] * half * side,
                cy + r * ca * u[1] + r * sa * v[1] + w[1] * half * side,
                cz + r * ca * u[2] + r * sa * v[2] + w[2] * half * side)

    for i in range(segs):
        a0 = 2 * math.pi * i / segs
        a1 = 2 * math.pi * (i + 1) / segs
        p00, p01 = pt(a0, -1), pt(a0, 1)
        p10, p11 = pt(a1, -1), pt(a1, 1)
        am = (a0 + a1) * 0.5
        o = (math.cos(am) * u[0] + math.sin(am) * v[0],
             math.cos(am) * u[1] + math.sin(am) * v[1],
             math.cos(am) * u[2] + math.sin(am) * v[2])
        uv = [(i / segs * circ / tile, -half / tile), ((i + 1) / segs * circ / tile, -half / tile),
              ((i + 1) / segs * circ / tile, half / tile), (i / segs * circ / tile, half / tile)]
        emit(mat, [p00, p10, p11, p01], uv=uv, outward=o, smooth=smooth)
    if caps:
        for side, hint in ((-1, (-w[0], -w[1], -w[2])), (1, w)):
            pts = [pt(2 * math.pi * i / segs, side) for i in range(segs)]
            emit(mat, pts, outward=hint)


def uv_sphere(cx, cy, cz, rx, ry, rz, mat, segs=14, rings=8, smooth=True, jitter=0.0, seed=0.0):
    tile = MAT_TILES.get(mat, 2.0)
    for j in range(rings):
        t0 = math.pi * j / rings
        t1 = math.pi * (j + 1) / rings
        for i in range(segs):
            a0 = 2 * math.pi * i / segs
            a1 = 2 * math.pi * (i + 1) / segs
            def P(t, a):
                lx = math.sin(t) * math.cos(a)
                ly = math.sin(t) * math.sin(a)
                lz = math.cos(t)
                if jitter:
                    f = 1.0 + jitter * (
                        math.sin(lx * 7.3 + seed) * math.sin(ly * 9.1 + seed * 1.7) * math.sin(lz * 8.7 + seed * 2.3)
                        + 0.5 * math.sin(lx * 15.1 + ly * 13.3 + lz * 14.7 + seed * 3.1)) / 1.2
                else:
                    f = 1.0
                return (cx + rx * lx * f, cy + ry * ly * f, cz + rz * lz * f)
            p00, p10 = P(t0, a0), P(t0, a1)
            p01, p11 = P(t1, a0), P(t1, a1)
            am, tm = (a0 + a1) * 0.5, (t0 + t1) * 0.5
            out = (math.sin(tm) * math.cos(am), math.sin(tm) * math.sin(am), math.cos(tm))
            uv = [(a0 / (2 * math.pi) * 2 * rx / tile, t0 / math.pi * 2 * rz / tile),
                  (a1 / (2 * math.pi) * 2 * rx / tile, t0 / math.pi * 2 * rz / tile),
                  (a1 / (2 * math.pi) * 2 * rx / tile, t1 / math.pi * 2 * rz / tile),
                  (a0 / (2 * math.pi) * 2 * rx / tile, t1 / math.pi * 2 * rz / tile)]
            if j == 0:
                emit(mat, [p00, p01, p11], uv=[uv[0], uv[2], uv[3]], outward=out, smooth=smooth)
            elif j == rings - 1:
                emit(mat, [p00, p10, p01], uv=[uv[0], uv[1], uv[2]], outward=out, smooth=smooth)
            else:
                emit(mat, [p00, p10, p11, p01], uv=uv, outward=out, smooth=smooth)


def slab(pts, thickness, mat, smooth=False):
    pts = [(float(p[0]), float(p[1]), float(p[2])) for p in pts]
    nx = ny = nz = 0.0
    for i in range(len(pts)):
        x1, y1, z1 = pts[i]
        x2, y2, z2 = pts[(i + 1) % len(pts)]
        nx += (y1 - y2) * (z1 + z2)
        ny += (z1 - z2) * (x1 + x2)
        nz += (x1 - x2) * (y1 + y2)
    ln = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
    nx, ny, nz = nx / ln, ny / ln, nz / ln
    if nz < 0:
        pts = pts[::-1]
        nx, ny, nz = -nx, -ny, -nz
    bottom = [(p[0] - nx * thickness, p[1] - ny * thickness, p[2] - nz * thickness) for p in pts]
    emit(mat, pts, outward=(nx, ny, nz), smooth=smooth)
    emit(mat, bottom, outward=(-nx, -ny, -nz), smooth=smooth)
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        ex = pts[j][0] - pts[i][0]
        ey = pts[j][1] - pts[i][1]
        ez = pts[j][2] - pts[i][2]
        ox = ey * nz - ez * ny
        oy = ez * nx - ex * nz
        oz = ex * ny - ey * nx
        emit(mat, [pts[i], pts[j], bottom[j], bottom[i]], outward=(ox, oy, oz), smooth=smooth)


def _area(pts):
    a = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        a += x1 * y2 - x2 * y1
    return a * 0.5


def prism_xz(pts, y0, y1, mat):
    if _area(pts) < 0:
        pts = pts[::-1]
    n = len(pts)
    emit(mat, [(p[0], y0, p[1]) for p in pts], outward=(0, -1, 0))
    emit(mat, [(p[0], y1, p[1]) for p in pts], outward=(0, 1, 0))
    for i in range(n):
        p = pts[i]
        q = pts[(i + 1) % n]
        dx, dz = q[0] - p[0], q[1] - p[1]
        emit(mat, [(p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], y1, q[1]), (p[0], y1, p[1])],
             outward=(dz, 0, -dx))


def prism_yz(pts, x0, x1, mat):
    if _area(pts) < 0:
        pts = pts[::-1]
    n = len(pts)
    emit(mat, [(x0, p[0], p[1]) for p in pts], outward=(-1, 0, 0))
    emit(mat, [(x1, p[0], p[1]) for p in pts], outward=(1, 0, 0))
    for i in range(n):
        p = pts[i]
        q = pts[(i + 1) % n]
        dy, dz = q[0] - p[0], q[1] - p[1]
        emit(mat, [(x0, p[0], p[1]), (x0, q[0], q[1]), (x1, q[0], q[1]), (x1, p[0], p[1])],
             outward=(0, dz, -dy))


def arch_wall_x(x0, x1, yc, t, mat, *, cx, ow, oh, z0=0.0, H=4.6, ring_mat=None,
                ring_t=0.30, segs=10, floor=None):
    """Wall running along X (thickness t along Y) with a round arch opening.
    z0 = bottom of wall solid (may extend below floor, e.g. moat wall),
    floor = ground reference for the opening; H = height above floor."""
    if x1 < x0:
        x0, x1 = x1, x0
    floor = z0 if floor is None else floor
    y0, y1 = yc - t * 0.5, yc + t * 0.5
    r = ow * 0.5
    R = r + ring_t
    s = max(0.0, oh - r)
    top = max(floor + H, floor + s + R + 0.06)
    ring_mat = ring_mat or mat
    spring = floor + s
    # outer strips run full height
    box_b(x0, cx - R, y0, y1, z0, top, mat)
    box_b(cx + R, x1, y0, y1, z0, top, mat)
    # piers up to spring line
    box_b(cx - R, cx - r, y0, y1, z0, spring, mat)
    box_b(cx + r, cx + R, y0, y1, z0, spring, mat)
    # spandrels
    arcL = []
    arcR = []
    for i in range(segs + 1):
        a = math.pi - math.pi * 0.5 * (i / segs)  # left: pi -> pi/2
        arcL.append((cx + R * math.cos(a), spring + R * math.sin(a)))
        b = math.pi * 0.5 * (1 - i / segs)  # right: pi/2 -> 0
        arcR.append((cx + R * math.cos(b), spring + R * math.sin(b)))
    ptsL = arcL + [(cx, top), (cx - R, top)]
    ptsR = arcR + [(cx + R, top), (cx, top)]
    prism_xz(ptsL, y0, y1, mat)
    prism_xz(ptsR, y0, y1, mat)
    # voussoir ring
    for i in range(segs):
        a0 = math.pi * i / segs
        a1 = math.pi * (i + 1) / segs
        am = (a0 + a1) * 0.5
        o0 = (cx + R * math.cos(a0), spring + R * math.sin(a0))
        o1 = (cx + R * math.cos(a1), spring + R * math.sin(a1))
        i0 = (cx + r * math.cos(a0), spring + r * math.sin(a0))
        i1 = (cx + r * math.cos(a1), spring + r * math.sin(a1))
        emit(ring_mat, [(o0[0], y0, o0[1]), (o1[0], y0, o1[1]), (i1[0], y0, i1[1]), (i0[0], y0, i0[1])],
             outward=(0, -1, 0))
        emit(ring_mat, [(o0[0], y1, o0[1]), (o1[0], y1, o1[1]), (i1[0], y1, i1[1]), (i0[0], y1, i0[1])],
             outward=(0, 1, 0))
        out_rad = (math.cos(am), 0, math.sin(am))
        emit(ring_mat, [(o0[0], y0, o0[1]), (o1[0], y0, o1[1]), (o1[0], y1, o1[1]), (o0[0], y1, o0[1])],
             outward=out_rad)
        emit(ring_mat, [(i0[0], y0, i0[1]), (i1[0], y0, i1[1]), (i1[0], y1, i1[1]), (i0[0], y1, i0[1])],
             outward=(-out_rad[0], 0, -out_rad[2]))
    return top


def arch_wall_y(xc, y0, y1, t, mat, *, cy, ow, oh, z0=0.0, H=4.6, ring_mat=None,
                ring_t=0.30, segs=10, floor=None):
    """Wall running along Y (thickness t along X) with a round arch opening.
    z0 = bottom of wall solid (may extend below floor, e.g. moat wall),
    floor = ground reference for the opening; H = height above floor."""
    if y1 < y0:
        y0, y1 = y1, y0
    floor = z0 if floor is None else floor
    x0, x1 = xc - t * 0.5, xc + t * 0.5
    r = ow * 0.5
    R = r + ring_t
    s = max(0.0, oh - r)
    top = max(floor + H, floor + s + R + 0.06)
    ring_mat = ring_mat or mat
    spring = floor + s
    box_b(x0, x1, y0, cy - R, z0, top, mat)
    box_b(x0, x1, cy + R, y1, z0, top, mat)
    box_b(x0, x1, cy - R, cy - r, z0, spring, mat)
    box_b(x0, x1, cy + r, cy + R, z0, spring, mat)
    arcL = []
    arcR = []
    for i in range(segs + 1):
        a = math.pi - math.pi * 0.5 * (i / segs)
        arcL.append((cy + R * math.cos(a), spring + R * math.sin(a)))
        b = math.pi * 0.5 * (1 - i / segs)
        arcR.append((cy + R * math.cos(b), spring + R * math.sin(b)))
    ptsL = arcL + [(cy, top), (cy - R, top)]
    ptsR = arcR + [(cy + R, top), (cy, top)]
    prism_yz(ptsL, x0, x1, mat)
    prism_yz(ptsR, x0, x1, mat)
    for i in range(segs):
        a0 = math.pi * i / segs
        a1 = math.pi * (i + 1) / segs
        am = (a0 + a1) * 0.5
        o0 = (cy + R * math.cos(a0), spring + R * math.sin(a0))
        o1 = (cy + R * math.cos(a1), spring + R * math.sin(a1))
        i0 = (cy + r * math.cos(a0), spring + r * math.sin(a0))
        i1 = (cy + r * math.cos(a1), spring + r * math.sin(a1))
        emit(ring_mat, [(x0, o0[0], o0[1]), (x0, o1[0], o1[1]), (x0, i1[0], i1[1]), (x0, i0[0], i0[1])],
             outward=(-1, 0, 0))
        emit(ring_mat, [(x1, o0[0], o0[1]), (x1, o1[0], o1[1]), (x1, i1[0], i1[1]), (x1, i0[0], i0[1])],
             outward=(1, 0, 0))
        out_rad = (0, math.cos(am), math.sin(am))
        emit(ring_mat, [(x0, o0[0], o0[1]), (x0, o1[0], o1[1]), (x1, o1[0], o1[1]), (x1, o0[0], o0[1])],
             outward=out_rad)
        emit(ring_mat, [(x0, i0[0], i0[1]), (x0, i1[0], i1[1]), (x1, i1[0], i1[1]), (x1, i0[0], i0[1])],
             outward=(-out_rad[0], -out_rad[1], -out_rad[2]))
    return top


def merlons_x(x0, x1, yc, t, z0, mat, h=1.15, w=0.85, gap=0.58, damage=0.0, seed=0):
    length = x1 - x0
    n = max(1, int((length + gap) / (w + gap)))
    total = n * w + (n - 1) * gap
    start = x0 + (length - total) * 0.5
    rnd = random.Random(seed * 131 + 7)
    for i in range(n):
        xa = start + i * (w + gap)
        hh = h
        if damage > 0:
            r = rnd.random()
            if r < damage * 0.32:
                continue  # completely missing merlon
            if r < damage * 1.05:
                hh = h * (1.0 - damage * rnd.random() * 0.62)
        box_b(xa, xa + w, yc - t * 0.5, yc + t * 0.5, z0, z0 + hh, mat)
        col_bl(xa, xa + w, yc - t * 0.5, yc + t * 0.5, z0, z0 + hh, "wall", "solid", "merlon")
        if damage > 0 and hh < h * 0.72 and rnd.random() < 0.5:
            # jagged chipped top block
            cw = w * (0.35 + 0.3 * rnd.random())
            cx0 = xa + (w - cw) * rnd.random()
            box_b(cx0, cx0 + cw, yc - t * 0.5, yc + t * 0.5, z0 + hh, z0 + hh + 0.14, mat)


def merlons_y(y0, y1, xc, t, z0, mat, h=1.15, w=0.85, gap=0.58, damage=0.0, seed=0):
    length = y1 - y0
    n = max(1, int((length + gap) / (w + gap)))
    total = n * w + (n - 1) * gap
    start = y0 + (length - total) * 0.5
    rnd = random.Random(seed * 131 + 11)
    for i in range(n):
        ya = start + i * (w + gap)
        hh = h
        if damage > 0:
            r = rnd.random()
            if r < damage * 0.32:
                continue
            if r < damage * 1.05:
                hh = h * (1.0 - damage * rnd.random() * 0.62)
        box_b(xc - t * 0.5, xc + t * 0.5, ya, ya + w, z0, z0 + hh, mat)
        col_bl(xc - t * 0.5, xc + t * 0.5, ya, ya + w, z0, z0 + hh, "wall", "solid", "merlon")
        if damage > 0 and hh < h * 0.72 and rnd.random() < 0.5:
            cw = w * (0.35 + 0.3 * rnd.random())
            cy0 = ya + (w - cw) * rnd.random()
            box_b(xc - t * 0.5, xc + t * 0.5, cy0, cy0 + cw, z0 + hh, z0 + hh + 0.14, mat)


def round_tower(cx, cy, r, z0, ztop, mat="stone_wall", base_mat="stone_dark",
                merlon_h=1.05, merlon_n=14, segs=24, merlon_w=None, merlon_t=0.44):
    # plinth
    cyl(cx, cy, z0, r + 0.42, r + 0.42, 1.3, base_mat, segs=segs, bottom=False)
    # shaft (slight taper)
    cyl(cx, cy, z0 + 1.3, r, r * 0.97, ztop - z0 - 1.3, mat, segs=segs, smooth=True, top=False)
    # corbelled crown
    cyl(cx, cy, ztop - 0.32, r * 0.97, r + 0.30, 0.34, base_mat, segs=segs, smooth=True, top=False)
    # fighting platform
    cyl(cx, cy, ztop, r + 0.28, r + 0.28, 0.10, mat, segs=segs, smooth=True, top=True)
    rr = r + 0.10
    if merlon_w is None:
        merlon_w = (2 * math.pi * rr / merlon_n) * 0.56
    for i in range(merlon_n):
        ang = 2 * math.pi * i / merlon_n
        px = cx + rr * math.cos(ang)
        py = cy + rr * math.sin(ang)
        box((px, py, ztop + 0.10 + merlon_h * 0.5), (merlon_w, merlon_t, merlon_h), mat, rotz=ang + math.pi * 0.5)
    # Round towers: bullets use a conservative box (ray-only); players/nav use the exact circle below.
    hw = r * 0.98
    col_bl(cx - hw, cx + hw, cy - hw, cy + hw, z0, ztop + merlon_h * 0.85, "wall", "ray", "tower")
    CIRCLES.append({
        "x": round(cx, 3), "z": round(-cy, 3), "r": round(r + 0.03, 3),
        "minY": round(z0, 3), "maxY": round(ztop + merlon_h * 0.85, 3), "name": "tower",
    })


def stairs_y(x0, x1, y_low, y_high, z_low, z_high, steps, mat, z_solid=0.0):
    for i in range(steps):
        t0, t1 = i / steps, (i + 1) / steps
        ya = y_low + (y_high - y_low) * t0
        yb = y_low + (y_high - y_low) * t1
        top = z_low + (z_high - z_low) * t1
        box_b(x0, x1, ya, yb, min(z_solid, top), top, mat)


def stairs_x(y0, y1, x_low, x_high, z_low, z_high, steps, mat, z_solid=0.0):
    for i in range(steps):
        t0, t1 = i / steps, (i + 1) / steps
        xa = x_low + (x_high - x_low) * t0
        xb = x_low + (x_high - x_low) * t1
        top = z_low + (z_high - z_low) * t1
        box_b(xa, xb, y0, y1, min(z_solid, top), top, mat)


# ---------------------------------------------------------------------------
# Props
# ---------------------------------------------------------------------------
LIGHTS = []


def torch(x, y, z, ox=0.0, oy=0.0, energy=110.0, color=(1.0, 0.5, 0.22)):
    """Wall/column torch anchored at (x,y,z); (ox,oy) points into the room."""
    ln = math.hypot(ox, oy) or 1.0
    ox, oy = ox / ln, oy / ln
    bx, by = x + ox * 0.16, y + oy * 0.16
    box((bx, by, z), (0.34 if abs(ox) > abs(oy) else 0.09,
                      0.34 if abs(oy) >= abs(ox) else 0.09, 0.08), "iron")
    hx, hy = x + ox * 0.36, y + oy * 0.36
    hz = z + 0.02
    cyl(hx, hy, hz, 0.05, 0.06, 0.46, "wood_planks", segs=8, smooth=True)
    fz = hz + 0.44
    cyl(hx, hy, fz, 0.095, 0.012, 0.24, "flame", segs=9, smooth=True, top=True)
    uv_sphere(hx, hy, fz + 0.04, 0.065, 0.065, 0.10, "flame", segs=8, rings=5)
    LIGHTS.append({"loc": (hx + ox * 0.16, hy + oy * 0.16, fz + 0.18), "energy": energy, "color": color})


def crate(cx, cy, z0=0.0, s=0.95, rotz=0.0):
    c, sn = math.cos(rotz), math.sin(rotz)

    def W(lx, ly):
        return (cx + lx * c - ly * sn, cy + lx * sn + ly * c)

    box((cx, cy, z0 + s * 0.5), (s, s, s), "wood_crate", rotz=rotz)
    f = 0.085
    for dx in (-1, 1):
        for dy in (-1, 1):
            wx, wy = W(dx * (s * 0.5 - f * 0.5 + 0.012), dy * (s * 0.5 - f * 0.5 + 0.012))
            box((wx, wy, z0 + s * 0.5), (f, f, s + 0.03), "wood_planks", rotz=rotz)
    for zz in (z0 + 0.07, z0 + s - 0.07):
        for side in range(4):
            ang = rotz + side * math.pi * 0.5
            # strip along local X on the ±Y faces and along local Y on the ±X faces
            if side < 2:
                ox, oy = 0, (1 if side == 0 else -1) * (s * 0.5 + 0.008)
                wx, wy = W(ox, oy)
                box((wx, wy, zz), (s + 0.05, 0.045, 0.13), "wood_planks", rotz=rotz)
            else:
                ox, oy = (1 if side == 2 else -1) * (s * 0.5 + 0.008), 0
                wx, wy = W(ox, oy)
                box((wx, wy, zz), (0.045, s + 0.05, 0.13), "wood_planks", rotz=rotz)
    hw = s * 0.5 + 0.03
    xs = [W(-hw, -hw)[0], W(hw, -hw)[0], W(hw, hw)[0], W(-hw, hw)[0]]
    ys = [W(-hw, -hw)[1], W(hw, -hw)[1], W(hw, hw)[1], W(-hw, hw)[1]]
    col_bl(min(xs), max(xs), min(ys), max(ys), z0, z0 + s, "crate", "solid", "crate")


def barrel(cx, cy, z0=0.0, r=0.32, h=0.86):
    cyl(cx, cy, z0, r * 0.88, r, h * 0.5, "wood_crate", segs=14, smooth=True, top=False, bottom=True)
    cyl(cx, cy, z0 + h * 0.5, r, r * 0.88, h * 0.5, "wood_crate", segs=14, smooth=True, top=True)
    for f in (0.16, 0.5, 0.84):
        rr = r * (0.88 + 0.12 * (1 - abs(f - 0.5) * 2))
        cyl(cx, cy, z0 + h * f - 0.035, rr + 0.012, rr + 0.012, 0.07, "iron", segs=14, smooth=True, top=False)
    col_bl(cx - r, cx + r, cy - r, cy + r, z0, z0 + h, "crate", "solid", "barrel")


def cart(cx, cy, rotz=0.0):
    c, sn = math.cos(rotz), math.sin(rotz)

    def W(lx, ly, z):
        return (cx + lx * c - ly * sn, cy + lx * sn + ly * c, z)

    box(W(0, 0, 0.72), (2.1, 1.15, 0.16), "wood_planks", rotz=rotz)
    for side in (-1, 1):
        box(W(0, side * 0.54, 0.98), (2.0, 0.08, 0.42), "wood_planks", rotz=rotz)
    for end in (-1, 1):
        box(W(end * 1.0, 0, 0.98), (0.08, 1.05, 0.42), "wood_planks", rotz=rotz)
    # handles
    for side in (-1, 1):
        box(W(1.45, side * 0.42, 0.78), (1.0, 0.07, 0.07), "wood_planks", rotz=rotz)
    # wheels (axis local Y -> rotate positions)
    for end in (-1, 1):
        for side in (-1, 1):
            wx, wy, wz = W(end * 0.62, side * 0.66, 0.48)
            if abs(sn) < 0.01:
                cyl_axis((wx, wy, wz), 0.46, 0.10, "y", "wood_planks", segs=16)
                cyl_axis((wx, wy, wz), 0.10, 0.14, "y", "iron", segs=8)
            else:
                cyl_axis((wx, wy, wz), 0.46, 0.10, "x", "wood_planks", segs=16)
                cyl_axis((wx, wy, wz), 0.10, 0.14, "x", "iron", segs=8)
    corners = [W(-1.08, -0.62, 0), W(1.08, -0.62, 0), W(1.08, 0.62, 0), W(-1.08, 0.62, 0)]
    col_bl(min(c[0] for c in corners), max(c[0] for c in corners),
           min(c[1] for c in corners), max(c[1] for c in corners), 0.0, 1.2, "crate", "solid", "cart")


def scaffold(x0, x1, y0, y1, z0, height, levels=2, mat="wood_planks"):
    """Rustic timber scaffolding tower."""
    posts = [(x0, y0), (x1, y0), (x0, y1), (x1, y1)]
    for px, py in posts:
        box((px, py, z0 + height * 0.5), (0.14, 0.14, height), mat)
        col_bl(px - 0.09, px + 0.09, py - 0.09, py + 0.09, z0, z0 + height, "crate", "solid", "scaffold_post")
    for lv in range(levels):
        zl = z0 + height * (lv + 1) / levels - 0.16
        box_b(x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1, zl, zl + 0.09, mat)
        box_b(x0, x1, y0 - 0.02, y0 + 0.12, zl + 0.55, zl + 0.63, mat)
        box_b(x0, x1, y1 - 0.12, y1 + 0.02, zl + 0.55, zl + 0.63, mat)
    # diagonal brace
    dx, dz = x1 - x0, height * 0.5
    ln = math.hypot(dx, dz)
    ang = math.atan2(dz, dx)
    # approximate brace with a rotated box around Y not supported; use thin stepped brace boxes
    n = 6
    for i in range(n):
        t0 = i / n
        t1 = (i + 1) / n
        bx = x0 + dx * (t0 + t1) * 0.5
        bz = z0 + dz * (t0 + t1) * 0.5
        box((bx, y0 + 0.02, bz), (ln / n * 1.15, 0.07, 0.09), mat)


def banner(x, y, z, w=0.9, h=2.0, face="x", mat="cloth_red"):
    """Thin hanging cloth banner flat against a wall.
    face='x' -> cloth plane parallel to YZ (wall running along Y / facing ±X).
    face='y' -> cloth plane parallel to XZ."""
    if face == "x":
        box((x, y, z), (0.05, w, h), mat)
        box((x, y, z + h * 0.5), (0.09, w + 0.12, 0.10), "wood_planks")
        box((x, y, z - h * 0.5), (0.09, w + 0.12, 0.10), "wood_planks")
    else:
        box((x, y, z), (w, 0.05, h), mat)
        box((x, y, z + h * 0.5), (w + 0.12, 0.09, 0.10), "wood_planks")
        box((x, y, z - h * 0.5), (w + 0.12, 0.09, 0.10), "wood_planks")


def window_wall(x, y, z, w=0.9, h=2.4, face="x", glow=True, mat="stone_trim"):
    """Faux window with stone frame + glowing pane on a wall interior face."""
    # face='x': wall running along Y, window plane parallel YZ
    if face == "x":
        pane_mat = "window_glow" if glow else "iron"
        box((x, y, z), (0.06, w, h), pane_mat)
        box((x, y - w * 0.5 - 0.09, z), (0.16, 0.18, h + 0.3), mat)
        box((x, y + w * 0.5 + 0.09, z), (0.16, 0.18, h + 0.3), mat)
        box((x, y, z + h * 0.5 + 0.09), (0.16, w + 0.36, 0.18), mat)
        box((x, y, z - h * 0.5 - 0.09), (0.2, w + 0.36, 0.2), mat)
        box((x, y, z), (0.10, 0.05, h), "iron")
    else:
        pane_mat = "window_glow" if glow else "iron"
        box((x, y, z), (w, 0.06, h), pane_mat)
        box((x - w * 0.5 - 0.09, y, z), (0.18, 0.16, h + 0.3), mat)
        box((x + w * 0.5 + 0.09, y, z), (0.18, 0.16, h + 0.3), mat)
        box((x, y, z + h * 0.5 + 0.09), (w + 0.36, 0.16, 0.18), mat)
        box((x, y, z - h * 0.5 - 0.09), (w + 0.36, 0.2, 0.2), mat)
        box((x, y, z), (0.05, 0.10, h), "iron")


def portcullis(x, y, z0, z_top, width, face="x", bars=7, mat="iron"):
    """Iron grid filling an arch/opening. face='x' means grid plane parallel YZ."""
    if face == "x":
        for i in range(bars):
            yy = y - width * 0.5 + width * (i + 0.5) / bars
            box((x, yy, (z0 + z_top) * 0.5), (0.09, 0.09, z_top - z0), mat)
        for zz in (z0 + (z_top - z0) * 0.25, z0 + (z_top - z0) * 0.5, z0 + (z_top - z0) * 0.75):
            box((x, y, zz), (0.11, width, 0.10), mat)
    else:
        for i in range(bars):
            xx = x - width * 0.5 + width * (i + 0.5) / bars
            box((xx, y, (z0 + z_top) * 0.5), (0.09, 0.09, z_top - z0), mat)
        for zz in (z0 + (z_top - z0) * 0.25, z0 + (z_top - z0) * 0.5, z0 + (z_top - z0) * 0.75):
            box((x, y, zz), (width, 0.11, 0.10), mat)


def tree(cx, cy, z0=0.0, scale=1.0, seed=0):
    tr = 0.26 * scale
    th = 2.5 * scale
    cyl(cx, cy, z0, tr, tr * 0.75, th, "wood_planks", segs=10, smooth=True, top=False)
    r = math.sin(seed * 12.9898) * 0.5 + 0.5
    uv_sphere(cx, cy, z0 + th + 0.9 * scale, 1.55 * scale, 1.45 * scale, 1.25 * scale,
              "foliage", segs=12, rings=7)
    uv_sphere(cx + (0.8 + 0.4 * r) * scale, cy + 0.4 * scale, z0 + th + 0.45 * scale,
              1.05 * scale, 1.0 * scale, 0.9 * scale, "foliage_light", segs=10, rings=6)
    uv_sphere(cx - (0.8 - 0.3 * r) * scale, cy - 0.5 * scale, z0 + th + 0.55 * scale,
              1.1 * scale, 1.0 * scale, 0.95 * scale, "foliage", segs=10, rings=6)


def bush(cx, cy, z0=0.0, s=1.0, mat="foliage"):
    uv_sphere(cx, cy, z0 + 0.5 * s, 0.85 * s, 0.8 * s, 0.62 * s, mat, segs=10, rings=6)
    uv_sphere(cx + 0.5 * s, cy + 0.15 * s, z0 + 0.36 * s, 0.6 * s, 0.6 * s, 0.46 * s, "foliage_light", segs=9, rings=5)


# ---------------------------------------------------------------------------
# Art-detail helpers: beams, heraldry, stained glass, arrow slits, ivy, etc.
# ---------------------------------------------------------------------------
def _normal(face):
    return {"px": (1, 0, 0), "nx": (-1, 0, 0), "py": (0, 1, 0), "ny": (0, -1, 0)}[face]


def plane_pt(face, x, y, u, z, off=0.0):
    """World point on a wall face plane. (u = lateral offset, z = height)."""
    if face == "px":
        return (x + off, y + u, z)
    if face == "nx":
        return (x - off, y + u, z)
    if face == "py":
        return (x + u, y + off, z)
    return (x + u, y - off, z)


def wall_box(face, x, y, u, z, w_u, h, thick, mat, off=0.0):
    cx, cy, cz = plane_pt(face, x, y, u, z, off)
    if face in ("px", "nx"):
        box((cx, cy, cz), (thick, w_u, h), mat)
    else:
        box((cx, cy, cz), (w_u, thick, h), mat)


def beam(p0, p1, w, h, mat, smooth=False):
    """Box-shaped beam between two arbitrary 3D points (w = thickness, h = other)."""
    x0, y0, z0 = p0
    x1, y1, z1 = p1
    dx, dy, dz = x1 - x0, y1 - y0, z1 - z0
    L = math.sqrt(dx * dx + dy * dy + dz * dz)
    if L < 1e-6:
        return
    dx, dy, dz = dx / L, dy / L, dz / L
    if abs(dz) > 0.92:
        rx, ry, rz = 0.0, 1.0, 0.0
    else:
        rx, ry, rz = 0.0, 0.0, 1.0
    sx = dy * rz - dz * ry
    sy = dz * rx - dx * rz
    sz = dx * ry - dy * rx
    sl = math.sqrt(sx * sx + sy * sy + sz * sz) or 1.0
    sx, sy, sz = sx / sl, sy / sl, sz / sl
    ux = sy * dz - sz * dy
    uy = sz * dx - sx * dz
    uz = sx * dy - sy * dx
    hw, hh = w * 0.5, h * 0.5

    def corner(p, ss, uu):
        return (p[0] + sx * ss * hw + ux * uu * hh,
                p[1] + sy * ss * hw + uy * uu * hh,
                p[2] + sz * ss * hw + uz * uu * hh)

    c = {}
    for e, p in enumerate((p0, p1)):
        for si in (-1, 1):
            for ui in (-1, 1):
                c[(e, si, ui)] = corner(p, si, ui)
    emit(mat, [c[(0, -1, -1)], c[(0, 1, -1)], c[(0, 1, 1)], c[(0, -1, 1)]], outward=(-dx, -dy, -dz), smooth=smooth)
    emit(mat, [c[(1, -1, -1)], c[(1, 1, -1)], c[(1, 1, 1)], c[(1, -1, 1)]], outward=(dx, dy, dz), smooth=smooth)
    emit(mat, [c[(0, 1, -1)], c[(0, 1, 1)], c[(1, 1, 1)], c[(1, 1, -1)]], outward=(sx, sy, sz), smooth=smooth)
    emit(mat, [c[(0, -1, -1)], c[(0, -1, 1)], c[(1, -1, 1)], c[(1, -1, -1)]], outward=(-sx, -sy, -sz), smooth=smooth)
    emit(mat, [c[(0, -1, 1)], c[(0, 1, 1)], c[(1, 1, 1)], c[(1, -1, 1)]], outward=(ux, uy, uz), smooth=smooth)
    emit(mat, [c[(0, -1, -1)], c[(0, 1, -1)], c[(1, 1, -1)], c[(1, -1, -1)]], outward=(-ux, -uy, -uz), smooth=smooth)


# ---- arrow slits ----------------------------------------------------------
def arrow_slit(face, x, y, z, h=1.45, w=0.15, cross_len=0.55):
    off = 0.03
    wall_box(face, x, y, 0.0, z, w, h, 0.10, "coal", off=off)
    wall_box(face, x, y, 0.0, z + h * 0.16, cross_len, 0.15, 0.10, "coal", off=off + 0.01)
    # stone surround
    for su in (-1, 1):
        wall_box(face, x, y, su * (w * 0.5 + 0.08), z, 0.15, h + 0.28, 0.13, "stone_trim", off=0.06)
    wall_box(face, x, y, 0.0, z - h * 0.5 - 0.11, w + 0.46, 0.17, 0.20, "stone_trim", off=0.09)
    wall_box(face, x, y, 0.0, z + h * 0.5 + 0.10, w + 0.34, 0.14, 0.15, "stone_trim", off=0.07)


def tower_slit(cx, cy, r, angle, z, h=1.3, w=0.15):
    ca, sa = math.cos(angle), math.sin(angle)
    rr = r * 0.99
    # dark slot
    box((cx + ca * (rr + 0.03), cy + sa * (rr + 0.03), z), (0.12, w, h), "coal", rotz=angle)
    box((cx + ca * (rr + 0.04), cy + sa * (rr + 0.04), z + h * 0.16), (0.12, 0.5, 0.15), "coal", rotz=angle)
    # stone frame: jambs (tangential offset), sill, lintel
    tx, ty = -sa, ca
    for su in (-1, 1):
        jr = rr + 0.06
        box((cx + ca * jr + tx * su * (w * 0.5 + 0.08), cy + sa * jr + ty * su * (w * 0.5 + 0.08), z),
            (0.14, 0.15, h + 0.28), "stone_trim", rotz=angle)
    box((cx + ca * (rr + 0.09), cy + sa * (rr + 0.09), z - h * 0.5 - 0.10),
        (0.20, w + 0.44, 0.16), "stone_trim", rotz=angle)
    box((cx + ca * (rr + 0.07), cy + sa * (rr + 0.07), z + h * 0.5 + 0.10),
        (0.15, w + 0.32, 0.13), "stone_trim", rotz=angle)


# ---- heraldic banners, flags, shields -------------------------------------
def heraldic_banner(x, y, z_top, w=1.0, h=2.4, face="px", cloth="cloth_blue",
                    emblem="gold", trim="cloth_cream", style="chevron", rod=True):
    off = 0.075
    if face in ("px", "nx"):
        x0 = x + off if face == "px" else x - off - 0.045
        poly = [(-w * 0.5, z_top), (w * 0.5, z_top), (w * 0.34, z_top - h * 0.93),
                (0.0, z_top - h * 0.72), (-w * 0.34, z_top - h * 0.93)]
        prism_yz([(y + p[0], p[1]) for p in poly], x0, x0 + 0.045, cloth)
    else:
        y0 = y + off if face == "py" else y - off - 0.045
        poly = [(-w * 0.5, z_top), (w * 0.5, z_top), (w * 0.34, z_top - h * 0.93),
                (0.0, z_top - h * 0.72), (-w * 0.34, z_top - h * 0.93)]
        prism_xz([(x + p[0], p[1]) for p in poly], y0, y0 + 0.045, cloth)
    if rod:
        if face in ("px", "nx"):
            rx = x + (off + 0.04 if face == "px" else -(off + 0.04))
            cyl_axis((rx, y, z_top + 0.02), 0.045, w + 0.36, "y", "wood_planks", segs=8)
            for du in (-(w * 0.5 + 0.18), w * 0.5 + 0.18):
                uv_sphere(rx, y + du, z_top + 0.02, 0.075, 0.075, 0.075, "gold", segs=8, rings=5)
        else:
            ry = y + (off + 0.04 if face == "py" else -(off + 0.04))
            cyl_axis((x, ry, z_top + 0.02), 0.045, w + 0.36, "x", "wood_planks", segs=8)
            for du in (-(w * 0.5 + 0.18), w * 0.5 + 0.18):
                uv_sphere(x + du, ry, z_top + 0.02, 0.075, 0.075, 0.075, "gold", segs=8, rings=5)
    eoff = off + 0.055
    # border trims
    wall_box(face, x, y, 0.0, z_top - 0.075, w + 0.05, 0.11, 0.035, trim, off=eoff)
    for su in (-1, 1):
        wall_box(face, x, y, su * (w * 0.5 - 0.065), z_top - h * 0.45, 0.10, h * 0.72, 0.035, trim, off=eoff)
    # emblem
    zc = z_top - h * 0.42
    eoff2 = off + 0.085
    def P(u, z):
        return plane_pt(face, x, y, u, z, eoff2)
    if style == "cross":
        wall_box(face, x, y, 0.0, zc, w * 0.14, h * 0.36, 0.035, emblem, off=eoff2)
        wall_box(face, x, y, 0.0, zc + h * 0.045, w * 0.44, h * 0.095, 0.035, emblem, off=eoff2)
    elif style == "chevron":
        beam(P(-w * 0.27, zc - h * 0.07), P(0.0, zc + h * 0.085), 0.035, 0.115, emblem)
        beam(P(0.0, zc + h * 0.085), P(w * 0.27, zc - h * 0.07), 0.035, 0.115, emblem)
        wall_box(face, x, y, 0.0, zc + h * 0.145, w * 0.11, h * 0.075, 0.035, emblem, off=eoff2)
    elif style == "tower":
        wall_box(face, x, y, 0.0, zc - h * 0.01, w * 0.36, h * 0.27, 0.035, emblem, off=eoff2)
        for du in (-w * 0.18, 0.0, w * 0.18):
            wall_box(face, x, y, du, zc + h * 0.155, w * 0.10, h * 0.11, 0.035, emblem, off=eoff2)
        wall_box(face, x, y, 0.0, zc - h * 0.07, w * 0.10, h * 0.13, 0.04, "cloth_dark", off=eoff2 + 0.01)
    elif style == "saltire":
        beam(P(-w * 0.23, zc - h * 0.115), P(w * 0.23, zc + h * 0.115), 0.035, 0.10, emblem)
        beam(P(w * 0.23, zc - h * 0.115), P(-w * 0.23, zc + h * 0.115), 0.035, 0.10, emblem)
    elif style == "stripes":
        for k in (-1, 0, 1):
            wall_box(face, x, y, 0.0, zc + k * h * 0.085, w * 0.5, h * 0.055, 0.035, emblem, off=eoff2)


def shield_plaque(x, y, z, w=0.62, h=0.82, face="ny", cloth="cloth_red",
                  emblem="gold", trim="gold", style="tower"):
    off = 0.055
    def shield_poly(sw, sh):
        return [(-sw * 0.5, sh * 0.5), (sw * 0.5, sh * 0.5), (sw * 0.5, 0.05 * sh),
                (0.0, -sh * 0.5), (-sw * 0.5, 0.05 * sh)]
    # gold border backing, then cloth field
    if face in ("px", "nx"):
        xb = x + off if face == "px" else x - off - 0.05
        prism_yz([(y + p[0], z + p[1]) for p in shield_poly(w + 0.14, h + 0.14)], xb, xb + 0.05, trim)
        xf = x + off + 0.05 if face == "px" else x - off - 0.085
        prism_yz([(y + p[0], z + p[1]) for p in shield_poly(w, h)], xf, xf + 0.035, cloth)
    else:
        yb = y + off if face == "py" else y - off - 0.05
        prism_xz([(x + p[0], z + p[1]) for p in shield_poly(w + 0.14, h + 0.14)], yb, yb + 0.05, trim)
        yf = y + off + 0.05 if face == "py" else y - off - 0.085
        prism_xz([(x + p[0], z + p[1]) for p in shield_poly(w, h)], yf, yf + 0.035, cloth)
    eoff = off + 0.105
    def P(u, zz):
        return plane_pt(face, x, y, u, zz, eoff)
    if style == "tower":
        wall_box(face, x, y, 0.0, z - 0.02, w * 0.34, h * 0.26, 0.03, emblem, off=eoff)
        for du in (-w * 0.17, 0.0, w * 0.17):
            wall_box(face, x, y, du, z + h * 0.14, w * 0.10, h * 0.10, 0.03, emblem, off=eoff)
        wall_box(face, x, y, 0.0, z - 0.06, w * 0.10, h * 0.12, 0.035, "cloth_dark", off=eoff + 0.01)
    elif style == "chevron":
        beam(P(-w * 0.26, z - 0.06), P(0.0, z + 0.10), 0.03, 0.10, emblem)
        beam(P(0.0, z + 0.10), P(w * 0.26, z - 0.06), 0.03, 0.10, emblem)
    elif style == "cross":
        wall_box(face, x, y, 0.0, z + 0.02, w * 0.13, h * 0.36, 0.03, emblem, off=eoff)
        wall_box(face, x, y, 0.0, z + 0.08, w * 0.44, h * 0.10, 0.03, emblem, off=eoff)


def pennant(x, y, z_base, pole_h=2.6, length=1.6, height=0.82, cloth="cloth_blue",
            axis="x", direction=1.0, emblem=None):
    cyl(x, y, z_base, 0.06, 0.038, pole_h, "wood_planks", segs=8, top=False)
    uv_sphere(x, y, z_base + pole_h + 0.02, 0.075, 0.075, 0.085, "gold", segs=8, rings=5)
    zt = z_base + pole_h - 0.04
    L = length * direction
    poly = [(0.0, zt), (L, zt - height * 0.24), (L * 0.62, zt - height * 0.55),
            (L, zt - height * 0.90), (0.0, zt - height)]
    if axis == "x":
        prism_xz([(x + p[0], p[1]) for p in poly], y - 0.025, y + 0.025, cloth)
        if emblem:
            box((x + L * 0.18, y, zt - height * 0.48), (abs(L) * 0.18, 0.06, height * 0.12), emblem)
    else:
        prism_yz([(y + p[0], p[1]) for p in poly], x - 0.025, x + 0.025, cloth)
        if emblem:
            box((x, y + L * 0.18, zt - height * 0.48), (0.06, abs(L) * 0.18, height * 0.12), emblem)


# ---- stained glass --------------------------------------------------------
def stained_window(x, y, z, w=1.0, h=2.0, face="px", tex="stained_glass", frame="stone_trim"):
    n = _normal(face)
    bl = plane_pt(face, x, y, -w * 0.5, z - h * 0.5, 0.055)
    br = plane_pt(face, x, y, w * 0.5, z - h * 0.5, 0.055)
    tr = plane_pt(face, x, y, w * 0.5, z + h * 0.5, 0.055)
    tl = plane_pt(face, x, y, -w * 0.5, z + h * 0.5, 0.055)
    emit(tex, [bl, br, tr, tl], uv=[(0, 0), (1, 0), (1, 1), (0, 1)], outward=n)
    # jambs + sill + hood
    for su in (-1, 1):
        wall_box(face, x, y, su * (w * 0.5 + 0.095), z, 0.19, h + 0.34, 0.17, frame, off=0.075)
    wall_box(face, x, y, 0.0, z - h * 0.5 - 0.12, w + 0.46, 0.21, 0.24, frame, off=0.11)
    wall_box(face, x, y, 0.0, z + h * 0.5 + 0.10, w + 0.34, 0.13, 0.17, frame, off=0.08)
    # pointed gothic hood (two angled stone beams) + gold boss
    top = z + h * 0.5 + 0.12
    apex = plane_pt(face, x, y, 0.0, top + 0.52, 0.14)
    for su in (-1, 1):
        start = plane_pt(face, x, y, su * (w * 0.5 + 0.22), top - 0.02, 0.14)
        beam(start, apex, 0.17, 0.19, frame)
    uv_sphere(apex[0], apex[1], apex[2], 0.12, 0.12, 0.12, "gold", segs=8, rings=5)
    # iron mullion + transom
    wall_box(face, x, y, 0.0, z, 0.055, h, 0.07, "iron", off=0.095)
    wall_box(face, x, y, 0.0, z - h * 0.12, w * 0.96, 0.055, 0.07, "iron", off=0.095)


def rose_window_glass(x, y, z, r=0.92, face="ny", tex="rose_window", frame="stone_trim"):
    n = _normal(face)
    segs = 20
    # glass fan with circular UV mapping
    center = plane_pt(face, x, y, 0.0, z, 0.055)
    ring = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        ring.append((plane_pt(face, x, y, r * math.cos(a), z + r * math.sin(a), 0.055),
                     (0.5 + 0.5 * math.cos(a), 0.5 + 0.5 * math.sin(a))))
    for i in range(segs):
        p1, uv1 = ring[i]
        p2, uv2 = ring[(i + 1) % segs]
        emit(tex, [center, p1, p2], uv=[(0.5, 0.5), uv1, uv2], outward=n)
    # stone ring frame using beams
    rr = r + 0.07
    pts = [plane_pt(face, x, y, rr * math.cos(2 * math.pi * i / 18), z + rr * math.sin(2 * math.pi * i / 18), 0.11)
           for i in range(18)]
    for i in range(18):
        beam(pts[i], pts[(i + 1) % 18], 0.22, 0.19, frame)
    # tracery spokes + boss
    for k in range(4):
        a = math.pi * k / 4
        p_in = plane_pt(face, x, y, 0.16 * math.cos(a), z + 0.16 * math.sin(a), 0.11)
        p_out = plane_pt(face, x, y, (r - 0.03) * math.cos(a), z + (r - 0.03) * math.sin(a), 0.11)
        beam(p_in, p_out, 0.10, 0.10, frame)
    axis = "x" if face in ("px", "nx") else "y"
    if axis == "x":
        c = plane_pt(face, x, y, 0.0, z, 0.14)
        cyl_axis(c, 0.17, 0.16, "x", frame, segs=10)
    else:
        c = plane_pt(face, x, y, 0.0, z, 0.14)
        cyl_axis(c, 0.17, 0.16, "y", frame, segs=10)


# ---- ivy ------------------------------------------------------------------
def ivy_patch(face, x, y, z0, height, width, seed=1, density=1.0):
    rnd = random.Random(seed * 97 + 13)
    if MOBILE_GEO:
        density *= 0.62
    n_blobs = max(12, int(width * height * 21 * density))
    ivy_segs, ivy_rings = (4, 3) if MOBILE_GEO else (5, 3)
    mats = ["foliage_dark", "foliage", "foliage_light"]
    weights = [0.44, 0.40, 0.16]
    for k in range(n_blobs):
        t = rnd.random() ** 0.85
        taper = 1.0 - 0.55 * t
        u = (rnd.random() - 0.5) * width * taper + 0.12 * width * math.sin(t * 4.4 + seed)
        z = z0 + t * height
        size = (0.065 + 0.105 * rnd.random()) * (1.0 - 0.20 * t)
        mat = rnd.choices(mats, weights=weights)[0]
        off = 0.025 + size * 0.35
        p = plane_pt(face, x, y, u, z, off)
        if face in ("px", "nx"):
            uv_sphere(p[0], p[1], p[2], size * 0.42, size, size * 1.15, mat, segs=ivy_segs, rings=ivy_rings)
        else:
            uv_sphere(p[0], p[1], p[2], size, size * 0.42, size * 1.15, mat, segs=ivy_segs, rings=ivy_rings)
    # stems
    for k in range(max(2, int(width * 1.5))):
        u0 = (rnd.random() - 0.5) * width * 0.8
        top_t = 0.5 + rnd.random() * 0.42
        p0 = plane_pt(face, x, y, u0, z0, 0.035)
        p1 = plane_pt(face, x, y, u0 + (rnd.random() - 0.5) * width * 0.55, z0 + height * top_t, 0.035)
        beam(p0, p1, 0.035, 0.035, "bark")


def ivy_tower(cx, cy, r, a_start, a_end, z0, z1, seed=1, count=42):
    rnd = random.Random(seed * 61 + 5)
    if MOBILE_GEO:
        count = max(8, int(count * 0.62))
    ivy_segs, ivy_rings = (4, 3) if MOBILE_GEO else (5, 3)
    mats = ["foliage_dark", "foliage", "foliage_light"]
    weights = [0.46, 0.38, 0.16]
    for k in range(count):
        t = rnd.random() ** 0.9
        a = a_start + (a_end - a_start) * rnd.random()
        z = z0 + t * (z1 - z0)
        size = (0.07 + 0.11 * rnd.random()) * (1.0 - 0.2 * t)
        mat = rnd.choices(mats, weights=weights)[0]
        rad = r + 0.025 + size * 0.35
        uv_sphere(cx + rad * math.cos(a), cy + rad * math.sin(a), z, size, size, size * 1.15, mat, segs=ivy_segs, rings=ivy_rings)
    # climbing stems
    for k in range(4):
        a = a_start + (a_end - a_start) * rnd.random()
        top_t = 0.55 + rnd.random() * 0.4
        p0 = (cx + (r + 0.03) * math.cos(a), cy + (r + 0.03) * math.sin(a), z0)
        p1 = (cx + (r + 0.03) * math.cos(a + (rnd.random() - 0.5) * 0.25),
              cy + (r + 0.03) * math.sin(a + (rnd.random() - 0.5) * 0.25), z0 + top_t * (z1 - z0))
        beam(p0, p1, 0.035, 0.035, "bark")


# ---- fences, chevaux-de-frise, ladders, braziers --------------------------
def fence_row(x0, y0, x1, y1, z0=0.0, h=1.05, mat="wood_planks", spacing=1.15, seed=0):
    L = math.hypot(x1 - x0, y1 - y0)
    if L < 0.2:
        return
    n = max(2, int(round(L / spacing)) + 1)
    rnd = random.Random(seed * 43 + 3)
    for i in range(n):
        t = i / (n - 1)
        px = x0 + (x1 - x0) * t
        py = y0 + (y1 - y0) * t
        hh = h * (0.94 + 0.1 * rnd.random())
        box((px, py, z0 + hh * 0.5), (0.12, 0.12, hh), mat)
        box((px, py, z0 + hh + 0.025), (0.16, 0.16, 0.05), mat)
    for zz, th in ((h * 0.42, 0.11), (h * 0.80, 0.10)):
        beam((x0, y0, z0 + zz), (x1, y1, z0 + zz), 0.07, th, mat)
    col_bl(min(x0, x1) - 0.12, max(x0, x1) + 0.12, min(y0, y1) - 0.12, max(y0, y1) + 0.12,
           z0, z0 + h + 0.1, "crate", "solid", "fence")


def cheval_de_frise(cx, cy, yaw=0.0, length=2.2, z0=0.0, height=1.15, seed=0):
    dirx, diry = math.cos(yaw), math.sin(yaw)
    perpx, perpy = -diry, dirx
    def P(t, off, z):
        return (cx + dirx * t + perpx * off, cy + diry * t + perpy * off, z)
    L = length
    beam(P(-L / 2, 0, z0 + height * 0.48), P(L / 2, 0, z0 + height * 0.48), 0.15, 0.15, "wood_planks")
    for t in (-L / 2 + 0.12, L / 2 - 0.12):
        beam(P(t, -0.46, z0), P(t, 0.28, z0 + height * 0.66), 0.11, 0.11, "wood_planks")
        beam(P(t, 0.46, z0), P(t, -0.28, z0 + height * 0.66), 0.11, 0.11, "wood_planks")
    n = max(2, int(L / 0.55))
    for i in range(n):
        t = -L / 2 + 0.36 + (L - 0.72) * i / max(1, n - 1)
        beam(P(t - 0.40, 0, z0 + 0.06), P(t + 0.16, 0, z0 + height), 0.085, 0.085, "wood_crate")
        beam(P(t + 0.40, 0, z0 + 0.06), P(t - 0.16, 0, z0 + height), 0.085, 0.085, "wood_crate")
    corners = [P(-L / 2 - 0.15, -0.48, 0), P(L / 2 + 0.15, -0.48, 0),
               P(L / 2 + 0.15, 0.48, 0), P(-L / 2 - 0.15, 0.48, 0)]
    col_bl(min(c[0] for c in corners), max(c[0] for c in corners),
           min(c[1] for c in corners), max(c[1] for c in corners), z0, z0 + height, "crate", "solid", "cheval")


def ladder(p0, p1, width=0.52, rungs=8, mat="wood_planks"):
    x0, y0, z0 = p0
    x1, y1, z1 = p1
    hx, hy = x1 - x0, y1 - y0
    hl = math.hypot(hx, hy) or 1.0
    lx, ly = -hy / hl, hx / hl
    for su in (-1, 1):
        beam((x0 + lx * su * width * 0.5, y0 + ly * su * width * 0.5, z0),
             (x1 + lx * su * width * 0.5, y1 + ly * su * width * 0.5, z1), 0.07, 0.10, mat)
    for i in range(1, rungs + 1):
        t = i / (rungs + 1)
        px = x0 + (x1 - x0) * t
        py = y0 + (y1 - y0) * t
        pz = z0 + (z1 - z0) * t
        beam((px - lx * width * 0.5, py - ly * width * 0.5, pz),
             (px + lx * width * 0.5, py + ly * width * 0.5, pz), 0.06, 0.065, "wood_crate")


def brazier(cx, cy, z0=0.0, energy=68.0):
    cyl(cx, cy, z0, 0.20, 0.14, 0.70, "stone_dark", segs=10)
    cyl(cx, cy, z0 + 0.70, 0.24, 0.44, 0.26, "iron", segs=12, smooth=True, top=False)
    cyl(cx, cy, z0 + 0.88, 0.36, 0.32, 0.10, "forge_glow", segs=10, top=True)
    uv_sphere(cx, cy, z0 + 1.07, 0.105, 0.105, 0.16, "flame", segs=8, rings=5)
    cyl(cx, cy, z0 + 0.97, 0.08, 0.008, 0.24, "flame", segs=8, smooth=True)
    LIGHTS.append({"loc": (cx, cy, z0 + 1.45), "energy": energy, "color": (1.0, 0.5, 0.22)})
    col_bl(cx - 0.42, cx + 0.42, cy - 0.42, cy + 0.42, z0, z0 + 1.0, "crate", "solid", "brazier")


def rock(cx, cy, z0=0.0, s=1.0, seed=0, mat="stone_dark"):
    rnd = random.Random(seed * 37 + 9)
    for k in range(3):
        rx = (0.30 + 0.36 * rnd.random()) * s
        rz = (0.22 + 0.26 * rnd.random()) * s
        ox = (rnd.random() - 0.5) * 0.75 * s
        oy = (rnd.random() - 0.5) * 0.75 * s
        uv_sphere(cx + ox, cy + oy, z0 + rz * 0.55, rx, rx * (0.7 + 0.4 * rnd.random()), rz, mat, segs=9, rings=5)
    col_bl(cx - 0.62 * s, cx + 0.62 * s, cy - 0.62 * s, cy + 0.62 * s, z0, z0 + 0.75 * s, "wall", "solid", "rock")


def rubble_pile(cx, cy, z0=0.0, s=1.0, seed=0, n=14):
    rnd = random.Random(seed * 71 + 17)
    for i in range(n):
        a = rnd.random() * 2 * math.pi
        rr = (rnd.random() ** 0.6) * 1.15 * s
        px = cx + math.cos(a) * rr
        py = cy + math.sin(a) * rr
        sz = (0.16 + 0.34 * rnd.random()) * s
        pz = z0 + rnd.random() * (0.5 * s) + sz * 0.32
        mat = rnd.choice(["stone_dark", "stone_wall", "stone_dark", "stone_trim"])
        box((px, py, pz), (sz * (1.0 + 0.7 * rnd.random()), sz * (1.0 + 0.5 * rnd.random()), sz * 0.72),
            mat, rotz=rnd.random() * math.pi)


def ruined_wall(x0, x1, y, z0=0.0, thickness=0.7, max_h=2.5, seed=0, mat="stone_dark"):
    rnd = random.Random(seed * 89 + 1)
    # build jagged top profile: taller at the middle-left, crumbling at ends
    segs = max(4, int(abs(x1 - x0) / 0.42))
    pts_top = []
    for i in range(segs + 1):
        t = i / segs
        x = x0 + (x1 - x0) * t
        envelope = math.sin(math.pi * (0.12 + 0.8 * t)) ** 0.8
        h = max_h * envelope * (0.62 + 0.42 * rnd.random())
        if rnd.random() < 0.12:
            h *= 0.45
        pts_top.append((x, z0 + max(0.22, h)))
    pts = [(x0, z0)] + [(x1, z0)] + list(reversed(pts_top))
    # polygon in XZ needs CCW; prism_xz handles orientation
    prism_xz(pts, y - thickness * 0.5, y + thickness * 0.5, mat)
    col_bl(x0, x1, y - thickness * 0.5, y + thickness * 0.5, z0, z0 + max_h * 0.75, "wall", "solid", "ruin")


# ---- upgraded vegetation --------------------------------------------------
def tree(cx, cy, z0=0.0, scale=1.0, seed=0, style="oak"):
    rnd = random.Random(seed * 7919 + 13)
    if abs(cx) < 24.9 and abs(cy) < 24.9:
        tr = 0.30 * scale
        col_bl(cx - tr, cx + tr, cy - tr, cy + tr, z0, z0 + 2.4 * scale, "crate", "solid", "tree")
    if style == "cypress":
        cyl(cx, cy, z0, 0.20 * scale, 0.12 * scale, 1.5 * scale, "bark", segs=8, smooth=True, top=False)
        tiers = 8
        for i in range(tiers):
            t = i / (tiers - 1)
            cz = z0 + (1.15 + 4.55 * t) * scale
            rr = (0.92 * (1 - t) ** 0.72 + 0.16) * scale
            mat = "foliage_dark" if t < 0.34 else ("foliage" if t < 0.72 else "foliage_light")
            uv_sphere(cx + (rnd.random() - 0.5) * 0.16 * scale,
                      cy + (rnd.random() - 0.5) * 0.16 * scale, cz,
                      rr, rr * rnd.uniform(0.82, 1.0), (0.80 + 0.20 * (1 - t)) * scale * 0.95,
                      mat, segs=8 if MOBILE_GEO else 11, rings=4 if MOBILE_GEO else 6,
                      jitter=0.13, seed=seed + i * 1.31)
        return
    # broadleaf oak / elder
    cyl(cx, cy, z0, 0.38 * scale, 0.26 * scale, 0.55 * scale, "bark", segs=10, smooth=True, top=False)
    cyl(cx, cy, z0 + 0.4 * scale, 0.26 * scale, 0.17 * scale, 2.5 * scale, "bark", segs=10, smooth=True, top=False)
    top_z = z0 + 2.55 * scale
    branches = []
    nb = 5
    for i in range(nb):
        a = 2 * math.pi * i / nb + (rnd.random() - 0.5) * 0.7
        r = (1.0 + 0.65 * rnd.random()) * scale
        ez = top_z + (0.75 + 0.55 * rnd.random()) * scale
        end = (cx + math.cos(a) * r, cy + math.sin(a) * r, ez)
        branches.append(end)
        start = (cx + math.cos(a) * 0.07 * scale, cy + math.sin(a) * 0.07 * scale, top_z - 0.5 * scale)
        beam(start, end, 0.11 * scale, 0.11 * scale, "bark")
    clumps = []
    for (ex, ey, ez) in branches:
        clumps.append((ex, ey, ez + 0.28 * scale, (0.80 + 0.35 * rnd.random()) * scale))
    clumps.append((cx, cy, top_z + 1.45 * scale, (1.25 + 0.25 * rnd.random()) * scale))
    for i in range(4):
        a = rnd.random() * 2 * math.pi
        r = rnd.random() * 1.15 * scale
        clumps.append((cx + math.cos(a) * r, cy + math.sin(a) * r,
                       top_z + (0.55 + 0.65 * rnd.random()) * scale, (0.78 + 0.3 * rnd.random()) * scale))
    for (fx, fy, fz, fr) in clumps:
        h_norm = (fz - top_z) / (2.6 * scale)
        if h_norm > 0.46:
            mat = "foliage_light"
        elif h_norm > 0.12:
            mat = "foliage"
        else:
            mat = "foliage_dark"
        uv_sphere(fx, fy, fz, fr, fr * rnd.uniform(0.86, 1.0), fr * rnd.uniform(0.68, 0.82),
                  mat, segs=9 if MOBILE_GEO else 14, rings=5 if MOBILE_GEO else 8,
                  jitter=0.15, seed=seed * 1.37 + fx * 0.91 + fz * 1.73)
    for i in range(2):
        a = rnd.random() * 2 * math.pi
        uv_sphere(cx + math.cos(a) * 1.45 * scale, cy + math.sin(a) * 1.45 * scale,
                  top_z + 0.18 * scale, 0.62 * scale, 0.58 * scale, 0.42 * scale,
                  "foliage_dark", segs=8 if MOBILE_GEO else 11, rings=4 if MOBILE_GEO else 6,
                  jitter=0.17, seed=seed + a * 1.3)


def bush(cx, cy, z0=0.0, s=1.0, mat=None, seed=0):
    rnd = random.Random(seed * 53 + 3)
    parts = [(0.0, 0.0, 0.52, 0.74, "foliage"),
             (0.45, 0.15, 0.40, 0.56, "foliage_light"),
             (-0.40, -0.20, 0.42, 0.60, "foliage_dark"),
             (0.10, -0.50, 0.34, 0.50, "foliage_dark"),
             (0.25, 0.42, 0.60, 0.50, "foliage")]
    for (ox, oy, oz, r, m) in parts:
        uv_sphere(cx + ox * s * rnd.uniform(0.8, 1.2), cy + oy * s * rnd.uniform(0.8, 1.2),
                  z0 + oz * s, r * s, r * s * 0.9, r * s * 0.72, mat or m,
                  segs=7 if MOBILE_GEO else 9, rings=4 if MOBILE_GEO else 5,
                  jitter=0.16, seed=seed + ox * 2.1 + oy * 1.7)



# ---------------------------------------------------------------------------
# Scene build-out
# ---------------------------------------------------------------------------
def build_objects(mats):
    coll = bpy.data.collections.new(COLL_NAME)
    bpy.context.scene.collection.children.link(coll)
    objs = []
    total_tris = 0
    for name, acc in ACCS.items():
        if not acc.faces:
            continue
        mesh = bpy.data.meshes.new("DE_" + name)
        mesh.from_pydata(acc.verts, [], acc.faces)
        mesh.update()
        uv_layer = mesh.uv_layers.new(name="UVMap")
        for i, uvc in enumerate(acc.uvs):
            uv_layer.data[i].uv = uvc
        for i, poly in enumerate(mesh.polygons):
            poly.use_smooth = acc.smooth[i]
        # weld duplicate vertices so smooth-shaded spheres/cylinders interpolate normals
        import bmesh as _bmesh
        bm = _bmesh.new()
        bm.from_mesh(mesh)
        _bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        mesh.materials.append(mats[name])
        obj = bpy.data.objects.new("DE_" + name, mesh)
        coll.objects.link(obj)
        objs.append(obj)
        for p in mesh.polygons:
            total_tris += max(1, len(p.vertices) - 2)
    return coll, objs, total_tris


def add_lights(coll):
    light_objs = []
    for i, spec in enumerate(LIGHTS):
        ld = bpy.data.lights.new("DE_Light_%02d" % i, "POINT")
        ld.energy = spec["energy"]
        ld.color = spec["color"]
        ld.shadow_soft_size = 0.28
        lo = bpy.data.objects.new("DE_Light_%02d" % i, ld)
        lo.location = spec["loc"]
        coll.objects.link(lo)
        light_objs.append(lo)
    return light_objs


def setup_world_and_sun(sun_energy=4.3):
    scene = bpy.context.scene
    # world: HDRI sky
    world = bpy.data.worlds.get("DE_World") or bpy.data.worlds.new("DE_World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    env = nt.nodes.new("ShaderNodeTexEnvironment")
    hdri = "/Users/chrishe/GitRepository/dsh-fps-test1/public/hdri/qwantani_afternoon_puresky_1k.hdr"
    if os.path.exists(hdri):
        env.image = bpy.data.images.load(hdri, check_existing=True)
    mapping = nt.nodes.new("ShaderNodeMapping")
    texc = nt.nodes.new("ShaderNodeTexCoord")
    mapping.inputs["Rotation"].default_value = (0.0, 0.0, math.radians(115))
    nt.links.new(texc.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], env.inputs["Vector"])
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 1.05
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    # sun
    sd = bpy.data.lights.new("DE_Sun", "SUN")
    sd.energy = sun_energy
    sd.color = (1.0, 0.93, 0.82)
    sd.angle = math.radians(3.0)
    so = bpy.data.objects.new("DE_Sun", sd)
    scene.collection.objects.link(so)
    so.rotation_euler = (math.radians(44), 0.0, math.radians(-16))
    return so


def render_setup(samples=32):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    ev = scene.eevee
    for attr, val in (("taa_render_samples", samples), ("use_shadows", True),
                      ("use_raytracing", True), ("use_gtao", True),
                      ("use_bloom", False), ("use_volumetric_shadows", False)):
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
    scene.view_settings.exposure = 0.0
