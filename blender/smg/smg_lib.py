"""Procedural hard-surface / wood modeling helpers for the steampunk SMG (Blender 5.x)."""
import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

LOD = float(os.environ.get('SMG_LOD', '1.0'))


def lod_n(n, lo=6):
    if LOD >= 0.999:
        return n
    return max(lo, int(round(n * LOD)))


# ---------------------------------------------------------------------------
# Scene / object basics
# ---------------------------------------------------------------------------
def reset_scene():
    """Clear the current scene without touching add-ons/preferences (keeps MCP server alive)."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for c in list(bpy.data.cameras):
        bpy.data.cameras.remove(c)
    for l in list(bpy.data.lights):
        bpy.data.lights.remove(l)
    for cu in list(bpy.data.curves):
        bpy.data.curves.remove(cu)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    for w in list(bpy.data.worlds):
        bpy.data.worlds.remove(w)
    for ng in list(bpy.data.node_groups):
        bpy.data.node_groups.remove(ng)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    return sc


def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m


def obj_from_bm(name, bm, mat=None, sharp_deg=35.0, smooth=True):
    """Convert bmesh to object; smooth faces with sharp edges above sharp_deg."""
    if sharp_deg is not None and sharp_deg < 179:
        rad = math.radians(sharp_deg)
        for e in bm.edges:
            if len(e.link_faces) == 2:
                try:
                    ang = e.calc_face_angle()
                except Exception:
                    ang = 0.0
                e.smooth = ang <= rad
            else:
                e.smooth = False
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    if mat is not None:
        me.materials.append(mat)
    return obj


def bevel_bm(bm, width, segments=2, angle_deg=28.0, profile=0.5):
    if width <= 0:
        return
    if LOD < 0.7:
        segments = 1
    rad = math.radians(angle_deg)
    edges = []
    for e in bm.edges:
        if len(e.link_faces) == 2:
            try:
                if e.calc_face_angle() > rad:
                    edges.append(e)
            except Exception:
                pass
    if edges:
        bmesh.ops.bevel(
            bm, geom=edges, offset=width, segments=segments, profile=profile,
            affect='EDGES', clamp_overlap=True,
        )


# ---------------------------------------------------------------------------
# Primitives
# ---------------------------------------------------------------------------
def _axis_ring(axis, u, r, segs, phase=0.0):
    pts = []
    for i in range(segs):
        a = 2 * math.pi * i / segs + phase
        c, s = math.cos(a) * r, math.sin(a) * r
        if axis == 'X':
            pts.append((u, c, s))
        elif axis == 'Y':
            pts.append((c, u, s))
        else:
            pts.append((c, s, u))
    return pts


def revolve(name, profile, axis, mat, segs=64, closed=False, sharp_deg=38.0,
            caps=False, loc=(0, 0, 0), phase=0.0):
    """Surface of revolution around X/Y/Z. profile = [(u, r), ...]. r=0 => pole."""
    segs = lod_n(segs, 8)
    bm = bmesh.new()
    rings = []
    for (u, r) in profile:
        if r <= 1e-7:
            if axis == 'X':
                rings.append([bm.verts.new((u, 0, 0))])
            elif axis == 'Y':
                rings.append([bm.verts.new((0, u, 0))])
            else:
                rings.append([bm.verts.new((0, 0, u))])
        else:
            rings.append([bm.verts.new(p) for p in _axis_ring(axis, u, r, segs, phase)])

    pairs = list(zip(rings[:-1], rings[1:]))
    if closed:
        pairs.append((rings[-1], rings[0]))

    for ra, rb in pairs:
        if len(ra) == 1 and len(rb) == 1:
            continue
        if len(ra) == 1:
            for i in range(segs):
                try:
                    bm.faces.new((ra[0], rb[i], rb[(i + 1) % segs]))
                except Exception:
                    pass
        elif len(rb) == 1:
            for i in range(segs):
                try:
                    bm.faces.new((ra[i], ra[(i + 1) % segs], rb[0]))
                except Exception:
                    pass
        else:
            for i in range(segs):
                j = (i + 1) % segs
                try:
                    bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
                except Exception:
                    pass

    if caps and not closed:
        for ring, flip in ((rings[0], True), (rings[-1], False)):
            if len(ring) > 2:
                try:
                    f = bm.faces.new(ring if not flip else list(reversed(ring)))
                except Exception:
                    pass

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    obj = obj_from_bm(name, bm, mat, sharp_deg=sharp_deg)
    obj.location = loc
    return obj


def cylinder(name, axis, u0, u1, offset, r, mat, segs=48, bevel=0.001, sharp_deg=38.0):
    """Cylinder along axis centered at offset=(a,b) in the other two coordinates."""
    b = min(bevel, r * 0.4, abs(u1 - u0) * 0.4)
    if axis == 'X':
        prof = [(u0, 0), (u0, max(r - b, 1e-5)), (u0 + b, r), (u1 - b, r), (u1, max(r - b, 1e-5)), (u1, 0)]
    else:
        prof = [(u0, 0), (u0, max(r - b, 1e-5)), (u0 + b, r), (u1 - b, r), (u1, max(r - b, 1e-5)), (u1, 0)]
    obj = revolve(name, prof, axis, mat, segs=segs, sharp_deg=sharp_deg)
    if axis == 'X':
        obj.location = (0, offset[0], offset[1])
    elif axis == 'Y':
        obj.location = (offset[0], 0, offset[1])
    else:
        obj.location = (offset[0], offset[1], 0)
    return obj


def box_bm(bm, x0, x1, y0, y1, z0, z1, bevel=0.0015, segs=2, angle=28.0):
    vs = [
        bm.verts.new((x0, y0, z0)), bm.verts.new((x1, y0, z0)),
        bm.verts.new((x1, y1, z0)), bm.verts.new((x0, y1, z0)),
        bm.verts.new((x0, y0, z1)), bm.verts.new((x1, y0, z1)),
        bm.verts.new((x1, y1, z1)), bm.verts.new((x0, y1, z1)),
    ]
    faces = [
        (0, 3, 2, 1), (4, 5, 6, 7),
        (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
    ]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    bevel_bm(bm, bevel, segs, angle)
    return bm


def box(name, x0, x1, y0, y1, z0, z1, mat, bevel=0.0015, segs=2, sharp_deg=35.0):
    bm = bmesh.new()
    box_bm(bm, x0, x1, y0, y1, z0, z1, bevel, segs)
    return obj_from_bm(name, bm, mat, sharp_deg=sharp_deg)


def prism_y(name, pts_xz, y0, y1, mat, bevel=0.0012, segs=2, sharp_deg=35.0):
    """Extrude a closed 2D polygon in XZ along Y."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y0, z)) for (x, z) in pts_xz]
    try:
        f = bm.faces.new(vs)
    except Exception:
        f = bm.faces.new(list(reversed(vs)))
    res = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [e for e in res['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=(0, y1 - y0, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0:
        # bevel only along the perimeter edges (not the coplanar triangulation)
        bevel_bm(bm, bevel, segs, 28.0)
    return obj_from_bm(name, bm, mat, sharp_deg=sharp_deg)


def prism_x(name, pts_yz, x0, x1, mat, bevel=0.0012, segs=2, sharp_deg=35.0):
    bm = bmesh.new()
    vs = [bm.verts.new((x0, y, z)) for (y, z) in pts_yz]
    try:
        f = bm.faces.new(vs)
    except Exception:
        f = bm.faces.new(list(reversed(vs)))
    res = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [e for e in res['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=(x1 - x0, 0, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0:
        bevel_bm(bm, bevel, segs, 28.0)
    return obj_from_bm(name, bm, mat, sharp_deg=sharp_deg)


def _superellipse_ring(cx, zc, half_y, half_h, n=2.6, samples=28):
    """Rounded rectangle / superellipse cross-section in the YZ plane."""
    pts = []
    for i in range(samples):
        t = 2 * math.pi * i / samples
        c, s = math.cos(t), math.sin(t)
        y = half_y * (abs(c) ** (2.0 / n)) * (1 if c >= 0 else -1)
        z = zc + half_h * (abs(s) ** (2.0 / n)) * (1 if s >= 0 else -1)
        pts.append((y, z))
    return pts


def loft_x(name, sections, mat, n=2.6, samples=28, sharp_deg=55.0, cap=True, end_shrink=0.0):
    """Loft rounded-rect (YZ) sections along X.
    sections: [(x, z_top, z_bot, half_y), ...] sorted by x."""
    samples = lod_n(samples, 8)
    bm = bmesh.new()
    rings = []
    for (x, zt, zb, hy) in sections:
        zc = (zt + zb) * 0.5
        hh = (zt - zb) * 0.5
        pts = _superellipse_ring(x, zc, hy, hh, n=n, samples=samples)
        rings.append([bm.verts.new((x + px * 0.0, py, pz)) if False else bm.verts.new((x, py, pz)) for (py, pz) in pts])
    for ra, rb in zip(rings[:-1], rings[1:]):
        for i in range(samples):
            j = (i + 1) % samples
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
    if cap:
        for ring, flip in ((rings[0], True), (rings[-1], False)):
            vs = list(reversed(ring)) if flip else ring
            bm.faces.new(vs)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return obj_from_bm(name, bm, mat, sharp_deg=sharp_deg)


def loft_z(name, sections, mat, n=2.6, samples=28, sharp_deg=55.0, cap=True):
    """Loft rounded-rect (XY) sections along Z.
    sections: [(z, x_front, x_back, half_y), ...] (x_front < x_back)."""
    samples = lod_n(samples, 8)
    bm = bmesh.new()
    rings = []
    for (z, xf, xb, hy) in sections:
        xc = (xf + xb) * 0.5
        hh = (xb - xf) * 0.5
        ring = []
        for i in range(samples):
            t = 2 * math.pi * i / samples
            c, s = math.cos(t), math.sin(t)
            px = xc + hh * (abs(c) ** (2.0 / n)) * (1 if c >= 0 else -1)
            py = hy * (abs(s) ** (2.0 / n)) * (1 if s >= 0 else -1)
            ring.append(bm.verts.new((px, py, z)))
        rings.append(ring)
    for ra, rb in zip(rings[:-1], rings[1:]):
        for i in range(samples):
            j = (i + 1) % samples
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
    if cap:
        for ring, flip in ((rings[0], True), (rings[-1], False)):
            vs = list(reversed(ring)) if flip else ring
            bm.faces.new(vs)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return obj_from_bm(name, bm, mat, sharp_deg=sharp_deg)


# ---------------------------------------------------------------------------
# Sweeps: pipes and flat bar paths
# ---------------------------------------------------------------------------
def _catmull_rom(points, samples_per_seg=8, closed=False):
    pts = [Vector(p) for p in points]
    if len(pts) < 2:
        return pts
    if closed:
        ext = [pts[-1]] + pts + [pts[0], pts[1]]
        nseg = len(pts)
    else:
        ext = [pts[0] + (pts[0] - pts[1])] + pts + [pts[-1] + (pts[-1] - pts[-2])]
        nseg = len(pts) - 1
    out = []
    for i in range(nseg):
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        for s in range(samples_per_seg):
            t = s / samples_per_seg
            t2, t3 = t * t, t * t * t
            q = 0.5 * (
                (2 * p1)
                + (-p0 + p2) * t
                + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
            )
            out.append(q)
    if not closed:
        out.append(pts[-1])
    return out


def sweep_tube(name, points, radius, mat, segs=14, samples=8, closed=False,
               sharp_deg=60.0, radius_fn=None):
    """Round pipe swept along 3D points (parallel transport frames)."""
    if LOD < 0.999:
        samples = max(2, int(round(samples * LOD)))
        segs = lod_n(segs, 6)
    path = _catmull_rom(points, samples_per_seg=samples, closed=closed)
    n = len(path)
    tangents = []
    for i in range(n):
        if closed:
            t = path[(i + 1) % n] - path[(i - 1) % n]
        elif i == 0:
            t = path[1] - path[0]
        elif i == n - 1:
            t = path[-1] - path[-2]
        else:
            t = path[i + 1] - path[i - 1]
        tangents.append(t.normalized() if t.length > 1e-9 else Vector((1, 0, 0)))
    # initial frame
    up = Vector((0, 0, 1))
    if abs(tangents[0].dot(up)) > 0.95:
        up = Vector((0, 1, 0))
    nrm = (up - tangents[0] * up.dot(tangents[0])).normalized()
    frames = []
    prev_t = tangents[0]
    for i in range(n):
        t = tangents[i]
        axis = prev_t.cross(t)
        if axis.length > 1e-8:
            ang = prev_t.angle(t)
            nrm = (Matrix.Rotation(ang, 3, axis.normalized()) @ nrm).normalized()
        nrm = (nrm - t * nrm.dot(t)).normalized()
        binrm = t.cross(nrm).normalized()
        frames.append((nrm, binrm))
        prev_t = t
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(path):
        nrm, binrm = frames[i]
        rr = radius_fn(i / max(1, n - 1)) if radius_fn else radius
        ring = []
        for j in range(segs):
            a = 2 * math.pi * j / segs
            off = nrm * (math.cos(a) * rr) + binrm * (math.sin(a) * rr)
            ring.append(bm.verts.new(p + off))
        rings.append(ring)
    for ra, rb in zip(rings[:-1], rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
    if closed:
        ra, rb = rings[-1], rings[0]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
    else:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return obj_from_bm(name, bm, mat, sharp_deg=sharp_deg)


def sweep_bar_xz(name, points_xz, half_y, half_n, mat, samples=8, closed=False,
                 offset_y=0.0, corner=1.0, sharp_deg=45.0, n=2.8):
    """Sweep a rounded rectangular bar along a path in the XZ plane (Y = width)."""
    if LOD < 0.999:
        samples = max(2, int(round(samples * LOD)))
    pts3 = [(x, offset_y, z) for (x, z) in points_xz]
    path = _catmull_rom(pts3, samples_per_seg=samples, closed=closed)
    n = len(path)
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(path):
        if closed:
            t = path[(i + 1) % n] - path[(i - 1) % n]
        elif i == 0:
            t = path[1] - path[0]
        elif i == n - 1:
            t = path[-1] - path[-2]
        else:
            t = path[i + 1] - path[i - 1]
        t = t.normalized()
        # normal in XZ plane
        nv = Vector((-t.z, 0, t.x))
        ring_segs = lod_n(16, 6)
        ring = _superellipse_ring(0, 0, half_y, half_n, n=n, samples=ring_segs)
        rv = []
        for (py, pn) in ring:
            rv.append(bm.verts.new((p.x + nv.x * pn, p.y + py, p.z + nv.z * pn)))
        rings.append(rv)
    segs = lod_n(16, 6)
    if LOD < 0.999:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    for ra, rb in zip(rings[:-1], rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
    if closed:
        ra, rb = rings[-1], rings[0]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
    else:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return obj_from_bm(name, bm, mat, sharp_deg=sharp_deg)


# ---------------------------------------------------------------------------
# Knurling
# ---------------------------------------------------------------------------
def knurled_band(name, axis, u0, u1, offset, r, mat, peaks_u=28, peaks_v=3,
                 amp=0.0006, segs=180, rows=10, sharp_deg=65.0):
    """Diamond-knurled cylinder band."""
    if LOD < 0.999:
        segs = lod_n(segs, 24)
        rows = max(2, int(round(rows * max(LOD, 0.5))))
        peaks_u = max(6, int(round(peaks_u * max(LOD, 0.5))))
        peaks_v = max(1, int(round(peaks_v * max(LOD, 0.5))))
    bm = bmesh.new()
    rings = []
    for j in range(rows + 1):
        v = j / rows
        u = u0 + (u1 - u0) * v
        ring = []
        for i in range(segs):
            th = 2 * math.pi * i / segs
            rr = r + amp * 0.5 * (
                math.cos(2 * math.pi * (i / segs * peaks_u + v * peaks_v))
                + math.cos(2 * math.pi * (i / segs * peaks_u - v * peaks_v))
            )
            if axis == 'X':
                p = (u, rr * math.cos(th), rr * math.sin(th))
            elif axis == 'Y':
                p = (rr * math.cos(th), u, rr * math.sin(th))
            else:
                p = (rr * math.cos(th), rr * math.sin(th), u)
            ring.append(bm.verts.new(p))
        rings.append(ring)
    for ra, rb in zip(rings[:-1], rings[1:]):
        for i in range(segs):
            k = (i + 1) % segs
            bm.faces.new((ra[i], ra[k], rb[k], rb[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    if axis == 'X':
        loc = (0, offset[0], offset[1])
    elif axis == 'Y':
        loc = (offset[0], 0, offset[1])
    else:
        loc = (offset[0], offset[1], 0)
    obj = obj_from_bm(name, bm, mat, sharp_deg=sharp_deg)
    obj.location = loc
    return obj


# ---------------------------------------------------------------------------
# Booleans / modifiers
# ---------------------------------------------------------------------------
def boolean_diff(target, cutter, delete_cutter=True):
    mod = target.modifiers.new('bool', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.solver = 'EXACT'
    mod.object = cutter
    with bpy.context.temp_override(object=target, active_object=target, selected_objects=[target]):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if delete_cutter:
        bpy.data.objects.remove(cutter, do_unlink=True)
    return target


def apply_modifier(obj, mod):
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        bpy.ops.object.modifier_apply(modifier=mod.name)


def join_objects(objs, name):
    bm = bmesh.new()
    for o in objs:
        me = o.data
        bm.from_mesh(me)
        # transform verts by world matrix
        mw = o.matrix_world
        for v in bm.verts[-(len(me.vertices)):]:
            v.co = mw @ v.co
    bpy.context.scene.collection.objects.unlink  # noop
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)
    out = bpy.data.meshes.new(name)
    bm.to_mesh(out)
    bm.free()
    return out


def select_only(obj):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
