"""Rig the static knight armor (armor_source.glb) onto a ValveBiped-compatible
skeleton fitted to its A-pose, skin it with armor-aware weights and export the
castle character GLB (armor_body + armor_fp_arms + ArmorRig)."""
import bpy, bmesh, os, math, traceback
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'armor_source.glb')
GAME = os.path.join(HERE, 'game')
OUT = os.path.abspath(os.path.join(HERE, '..', '..', 'src', 'assets', 'models', 'armor_castle.glb'))
LOG = open('/tmp/armor_rig.log', 'w')


def log(*a):
    s = ' '.join(str(x) for x in a)
    print(s)
    LOG.write(s + '\n')
    LOG.flush()


# Bone names copied from the existing Exigent ValveBiped asset so the game's
# token-based bone lookup (Bip01_Head1_, Bip01_Pelvis_, ...) works unchanged.
PELVIS = 'ValveBiped.Bip01_Pelvis_55_13'
SPINE = 'ValveBiped.Bip01_Spine_44_14'
SPINE1 = 'ValveBiped.Bip01_Spine1_43_15'
SPINE2 = 'ValveBiped.Bip01_Spine2_42_16'
SPINE4 = 'ValveBiped.Bip01_Spine4_41_17'
NECK = 'ValveBiped.Bip01_Neck1_1_18'
HEAD = 'ValveBiped.Bip01_Head1_0_19'
CLAV_R = 'ValveBiped.Bip01_R_Clavicle_21_20'
UPPER_R = 'ValveBiped.Bip01_R_UpperArm_20_21'
FORE_R = 'ValveBiped.Bip01_R_Forearm_19_22'
HAND_R = 'ValveBiped.Bip01_R_Hand_18_23'
CLAV_L = 'ValveBiped.Bip01_L_Clavicle_40_40'
UPPER_L = 'ValveBiped.Bip01_L_UpperArm_39_41'
FORE_L = 'ValveBiped.Bip01_L_Forearm_38_42'
HAND_L = 'ValveBiped.Bip01_L_Hand_37_43'
THIGH_R = 'ValveBiped.Bip01_R_Thigh_50_59'
CALF_R = 'ValveBiped.Bip01_R_Calf_47_60'
FOOT_R = 'ValveBiped.Bip01_R_Foot_46_61'
THIGH_L = 'ValveBiped.Bip01_L_Thigh_54_65'
CALF_L = 'ValveBiped.Bip01_L_Calf_53_66'
FOOT_L = 'ValveBiped.Bip01_L_Foot_52_67'

# Rest-pose joints fitted to armor_source geometry (Blender Z-up, faces -Y).
# Left side = +X (character left), right side = -X.
J = {
    'pelvis': ((0.0, 0.030, 0.500), (0.0, 0.030, 0.580)),
    'spine': ((0.0, 0.032, 0.580), (0.0, 0.036, 0.660)),
    'spine1': ((0.0, 0.036, 0.660), (0.0, 0.038, 0.740)),
    'spine2': ((0.0, 0.038, 0.740), (0.0, 0.035, 0.820)),
    'spine4': ((0.0, 0.035, 0.820), (0.0, 0.028, 0.905)),
    'neck': ((0.0, 0.028, 0.905), (0.0, 0.018, 0.955)),
    'head': ((0.0, 0.018, 0.955), (0.0, 0.018, 1.085)),
    'clavL': ((0.040, 0.028, 0.862), (0.150, 0.022, 0.842)),
    'upperL': ((0.155, 0.022, 0.838), (0.265, 0.015, 0.708)),
    'foreL': ((0.265, 0.015, 0.708), (0.352, 0.010, 0.600)),
    'handL': ((0.352, 0.010, 0.600), (0.404, 0.004, 0.548)),
    'thighL': ((0.090, 0.030, 0.500), (0.090, 0.022, 0.288)),
    'calfL': ((0.090, 0.022, 0.288), (0.092, 0.035, 0.088)),
    'footL': ((0.092, 0.035, 0.088), (0.096, -0.070, 0.020)),
}
# mirror x for right side
for k in ['clav', 'upper', 'fore', 'hand', 'thigh', 'calf', 'foot']:
    (a, b) = J[k + 'L']
    J[k + 'R'] = ((-a[0], a[1], a[2]), (-b[0], b[1], b[2]))

BONES = [
    # name, key, parent key
    (PELVIS, 'pelvis', None),
    (SPINE, 'spine', 'pelvis'),
    (SPINE1, 'spine1', 'spine'),
    (SPINE2, 'spine2', 'spine1'),
    (SPINE4, 'spine4', 'spine2'),
    (NECK, 'neck', 'spine4'),
    (HEAD, 'head', 'neck'),
    (CLAV_L, 'clavL', 'spine4'),
    (UPPER_L, 'upperL', 'clavL'),
    (FORE_L, 'foreL', 'upperL'),
    (HAND_L, 'handL', 'foreL'),
    (CLAV_R, 'clavR', 'spine4'),
    (UPPER_R, 'upperR', 'clavR'),
    (FORE_R, 'foreR', 'upperR'),
    (HAND_R, 'handR', 'foreR'),
    (THIGH_L, 'thighL', 'pelvis'),
    (CALF_L, 'calfL', 'thighL'),
    (FOOT_L, 'footL', 'calfL'),
    (THIGH_R, 'thighR', 'pelvis'),
    (CALF_R, 'calfR', 'thighR'),
    (FOOT_R, 'footR', 'calfR'),
]
KEY_TO_NAME = {key: name for (name, key, parent) in BONES}
ARM_KEYS = ('upperL', 'foreL', 'handL', 'upperR', 'foreR', 'handR')
ARM_NAMES = {KEY_TO_NAME[k] for k in ARM_KEYS}


def clamp01(x):
    return max(0.0, min(1.0, x))


def smoothstep(a, b, x):
    if abs(b - a) < 1e-9:
        return 0.0 if x < a else 1.0
    t = clamp01((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def closest_on_seg(p, a, b):
    ab = b - a
    denom = ab.length_squared
    if denom < 1e-12:
        return 0.0, a.copy()
    t = clamp01((p - a).dot(ab) / denom)
    return t, a + ab * t


def chain_param(p, pts):
    """Return (arc length s of closest point, total length) along polyline pts."""
    best_d = 1e9
    best_s = 0.0
    acc = 0.0
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        t, q = closest_on_seg(p, a, b)
        d = (p - q).length_squared
        seg_len = (b - a).length
        if d < best_d:
            best_d = d
            best_s = acc + t * seg_len
        acc += seg_len
    return best_s, acc


# Smooth torso spine weights by height z.
TORSO_STOPS = [
    (0.500, 'pelvis'),
    (0.580, 'spine'),
    (0.660, 'spine1'),
    (0.740, 'spine2'),
    (0.820, 'spine4'),
    (0.905, 'neck'),
    (0.955, 'head'),
]


def torso_weights_z(z, allow_head=True):
    stops = TORSO_STOPS if allow_head else TORSO_STOPS[:6]
    if z <= stops[0][0]:
        return {stops[0][1]: 1.0}
    if z >= stops[-1][0]:
        return {stops[-1][1]: 1.0}
    for i in range(len(stops) - 1):
        z0, k0 = stops[i]
        z1, k1 = stops[i + 1]
        if z0 <= z <= z1:
            t = smoothstep(z0, z1, z)
            return {k0: 1 - t, k1: t}
    return {'spine4': 1.0}


def arm_side_weights(p, side, wrist_at=0.0):
    pts = [Vector(J['upper' + side][0]), Vector(J['upper' + side][1]),
           Vector(J['fore' + side][1]), Vector(J['hand' + side][1])]
    s, total = chain_param(p, pts)
    l1 = (pts[1] - pts[0]).length
    l2 = (pts[2] - pts[1]).length
    w = 0.042
    a = smoothstep(l1 - w, l1 + w, s)
    b = smoothstep(l1 + l2 - w, l1 + l2 + w, s)
    out = {'upper' + side: (1 - a), 'fore' + side: a * (1 - b), 'hand' + side: b}
    # Soft shoulder anchor into the torso for inner chainmail vertices.
    ax = abs(p.x)
    if ax < 0.185:
        t = clamp01((0.185 - ax) / 0.07) * 0.55
        for k in list(out.keys()):
            out[k] *= (1 - t)
        out['spine4'] = out.get('spine4', 0.0) + t
    return out


def leg_side_weights(p, side):
    pts = [Vector(J['thigh' + side][0]), Vector(J['thigh' + side][1]),
           Vector(J['calf' + side][1]), Vector(J['foot' + side][1])]
    s, total = chain_param(p, pts)
    l1 = (pts[1] - pts[0]).length
    l2 = (pts[2] - pts[1]).length
    w1 = 0.05
    w2 = 0.036
    a = smoothstep(l1 - w1, l1 + w1, s)
    b = smoothstep(l1 + l2 - w2, l1 + l2 + w2, s)
    out = {'thigh' + side: (1 - a), 'calf' + side: a * (1 - b), 'foot' + side: b}
    # Blend top of cuisse into pelvis to avoid gaps at the hip.
    if p.z > 0.455:
        t = clamp01((p.z - 0.455) / 0.06) * 0.35
        for k in list(out.keys()):
            out[k] *= (1 - t)
        out['pelvis'] = out.get('pelvis', 0.0) + t
    return out


def side_from_x(x, blend=0.06):
    l = clamp01(0.5 + x / (2 * blend))
    return l  # 1 = left, 0 = right


def cloth_lower_weights(p):
    """Tabard / tassets / side cloth: torso on top, follow thighs below."""
    sideL = side_from_x(p.x, 0.07)
    t_thigh = smoothstep(0.58, 0.36, p.z) * 0.85
    base = torso_weights_z(p.z, allow_head=False)
    out = {k: v * (1 - t_thigh) for k, v in base.items()}
    if t_thigh > 1e-4:
        out['thighL'] = out.get('thighL', 0.0) + t_thigh * sideL
        out['thighR'] = out.get('thighR', 0.0) + t_thigh * (1 - sideL)
    return out


def cape_weights(p):
    """Cape: follows spine chain, lower edge gets slight thigh follow."""
    sideL = side_from_x(p.x, 0.09)
    t_thigh = smoothstep(0.54, 0.14, p.z) * 0.30
    base = torso_weights_z(p.z, allow_head=False)
    out = {k: v * (1 - t_thigh) for k, v in base.items()}
    if t_thigh > 1e-4:
        out['thighL'] = out.get('thighL', 0.0) + t_thigh * sideL
        out['thighR'] = out.get('thighR', 0.0) + t_thigh * (1 - sideL)
    return out


def normalize(w, cap=4):
    items = [(k, v) for k, v in w.items() if v > 1e-5]
    items.sort(key=lambda kv: -kv[1])
    items = items[:cap]
    tot = sum(v for _, v in items)
    if tot < 1e-9:
        return {'pelvis': 1.0}
    return {k: v / tot for k, v in items}


def main():
    # 1) import source armor
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.import_scene.gltf(filepath=SRC)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    if len(meshes) != 1:
        raise RuntimeError(f'expected 1 mesh, got {len(meshes)}')
    body = meshes[0]
    body.name = 'armor_body'
    body.data.name = 'armor_body'
    # bake object transform into mesh
    body.data.transform(body.matrix_world)
    body.matrix_world = Matrix.Identity(4)
    mesh = body.data
    log('source verts', len(mesh.vertices), 'polys', len(mesh.polygons))

    # 2) optimized material
    def load_img(path, colorspace, name):
        img = bpy.data.images.load(path, check_existing=False)
        img.name = name
        img.colorspace_settings.name = colorspace
        return img

    base_img = load_img(os.path.join(GAME, 'armor_base.png'), 'sRGB', 'Armor_BaseColor')
    nrm_img = load_img(os.path.join(GAME, 'armor_normal.png'), 'Non-Color', 'Armor_Normal')
    orm_img = load_img(os.path.join(GAME, 'armor_orm.png'), 'Non-Color', 'Armor_ORM')
    mat = bpy.data.materials.new('armor_knight')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    outn = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['IOR'].default_value = 1.5
    nt.links.new(bsdf.outputs['BSDF'], outn.inputs['Surface'])
    tb = nt.nodes.new('ShaderNodeTexImage'); tb.image = base_img; tb.interpolation = 'Linear'
    nt.links.new(tb.outputs['Color'], bsdf.inputs['Base Color'])
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = nrm_img; tn.interpolation = 'Linear'
    nmap = nt.nodes.new('ShaderNodeNormalMap'); nmap.inputs['Strength'].default_value = 1.0
    nt.links.new(tn.outputs['Color'], nmap.inputs['Color'])
    nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    to = nt.nodes.new('ShaderNodeTexImage'); to.image = orm_img; to.interpolation = 'Linear'
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(to.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    mesh.materials.clear()
    mesh.materials.append(mat)

    # 3) build armature
    arm_data = bpy.data.armatures.new('ArmorRigData')
    arm_obj = bpy.data.objects.new('ArmorRig', arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')
    ebones = {}
    for name, key, parent in BONES:
        eb = arm_data.edit_bones.new(name)
        h, t = J[key]
        eb.head = Vector(h)
        eb.tail = Vector(t)
        eb.use_connect = False
        ebones[key] = eb
    for name, key, parent in BONES:
        if parent:
            ebones[key].parent = ebones[parent]
            ebones[key].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    log('armature bones', len(arm_data.bones))

    # 4) analyse connected components
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    seen = set()
    comps = []
    for v in bm.verts:
        if v.index in seen:
            continue
        st = [v]; seen.add(v.index); vids = []
        while st:
            cur = st.pop(); vids.append(cur.index)
            for e in cur.link_edges:
                ov = e.other_vert(cur)
                if ov.index not in seen:
                    seen.add(ov.index); st.append(ov)
        comps.append(vids)
    bm.free()
    V = [v.co.copy() for v in mesh.vertices]

    comp_info = []
    for vids in comps:
        xs = [V[i].x for i in vids]; ys = [V[i].y for i in vids]; zs = [V[i].z for i in vids]
        mn = Vector((min(xs), min(ys), min(zs)))
        mx = Vector((max(xs), max(ys), max(zs)))
        ctr = Vector((sum(xs) / len(xs), sum(ys) / len(ys), sum(zs) / len(zs)))
        diag = (mx - mn).length
        comp_info.append({'vids': vids, 'mn': mn, 'mx': mx, 'ctr': ctr, 'diag': diag, 'n': len(vids)})

    def arm_chain_dist(p):
        side = 'L' if p.x > 0 else 'R'
        pts = [Vector(J['upper' + side][0]), Vector(J['upper' + side][1]),
               Vector(J['fore' + side][1]), Vector(J['hand' + side][1])]
        best = 1e9
        for k in range(len(pts) - 1):
            _, q = closest_on_seg(p, pts[k], pts[k + 1])
            d = (p - q).length
            if d < best:
                best = d
        return best

    def is_arm_vert(p):
        return (
            abs(p.x) > 0.12
            and 0.47 < p.z < 0.94
            and -0.12 < p.y < 0.07
            and arm_chain_dist(p) < 0.115
        )

    def arm_frac(c):
        cnt = 0
        for i in c['vids']:
            if is_arm_vert(V[i]):
                cnt += 1
        return cnt / c['n']

    # classify components
    for c in comp_info:
        ctr, mn, mx = c['ctr'], c['mn'], c['mx']
        dx, dy, dz = mx.x - mn.x, mx.y - mn.y, mx.z - mn.z
        kind = 'torso'
        # Order matters: arms first so chainmail sleeves / vambraces are never
        # misclassified as cape/tabard cloth (which would tear them off the arm).
        if ctr.z > 0.925 and abs(ctr.x) < 0.13:
            kind = 'head'
        elif arm_frac(c) > 0.50 and 0.48 < ctr.z < 0.92:
            kind = 'arm'
        elif ctr.y > 0.04 and dz > 0.22 and mx.z > 0.60 and (dx > 0.16 or dz > 0.32):
            kind = 'cape'
        elif dz > 0.16 and mx.z > 0.58 and ctr.z < 0.76 and c['diag'] > 0.20:
            kind = 'cloth'
        elif ctr.z < 0.50 and abs(ctr.x) > 0.015 and dx < 0.30 and not (abs(ctr.x) < 0.025 and ctr.z > 0.42):
            kind = 'leg'
        else:
            kind = 'torso'
        c['kind'] = kind

    counts = {}
    for c in comp_info:
        counts[c['kind']] = counts.get(c['kind'], 0) + 1
    log('component kinds', counts)
    log('arm components:')
    for c in comp_info:
        if c['kind'] == 'arm':
            log('  n', c['n'], 'ctr', tuple(round(v, 3) for v in c['ctr']), 'min', tuple(round(v, 3) for v in c['mn']), 'max', tuple(round(v, 3) for v in c['mx']))
    log('cloth/cape components:')
    for c in comp_info:
        if c['kind'] in ('cape', 'cloth'):
            log(' ', c['kind'], 'n', c['n'], 'ctr', tuple(round(v, 3) for v in c['ctr']), 'min', tuple(round(v, 3) for v in c['mn']), 'max', tuple(round(v, 3) for v in c['mx']))

    # 5) compute weights per vertex
    weights = [None] * len(V)
    for c in comp_info:
        vids = c['vids']; ctr = c['ctr']; kind = c['kind']
        rigid = c['diag'] < 0.20 and kind not in ('cape', 'cloth')
        if rigid:
            # evaluate a representative weight at centroid
            if kind == 'head':
                wc = {'head': 1.0}
            elif kind == 'arm':
                side = 'L' if ctr.x > 0 else 'R'
                wc = arm_side_weights(ctr, side)
            elif kind == 'leg':
                side = 'L' if ctr.x > 0 else 'R'
                if ctr.z >= 0.47:
                    wc = {'pelvis': 1.0} if abs(ctr.x) < 0.045 else {'thigh' + side: 1.0}
                elif ctr.z <= 0.075:
                    wc = {'foot' + side: 1.0}
                else:
                    wc = leg_side_weights(ctr, side)
            else:
                # torso rigid plate: choose dominant spine bone at centroid height
                if abs(ctr.x) > 0.13 and ctr.z < 0.60:
                    side = 'L' if ctr.x > 0 else 'R'
                    wc = {'pelvis': 0.5, 'thigh' + side: 0.5}
                else:
                    wc = torso_weights_z(ctr.z, allow_head=True)
            dom = max(wc.items(), key=lambda kv: kv[1])[0]
            wc = {dom: 1.0}
            for i in vids:
                weights[i] = wc
        else:
            for i in vids:
                p = V[i]
                if kind == 'head':
                    if abs(p.x) < 0.13 and p.z > 0.925:
                        # rigid helmet/plume follows head; lower gorget blends neck
                        if p.z > 0.945:
                            w = {'head': 1.0}
                        else:
                            t = smoothstep(0.905, 0.955, p.z)
                            w = {'neck': 1 - t, 'head': t}
                    else:
                        w = torso_weights_z(p.z, allow_head=True)
                elif kind == 'cape':
                    w = cape_weights(p)
                elif kind == 'cloth':
                    w = cloth_lower_weights(p)
                elif kind == 'arm':
                    side = 'L' if p.x > 0 else 'R'
                    w = arm_side_weights(p, side)
                elif kind == 'leg':
                    side = 'L' if p.x > 0 else 'R'
                    w = leg_side_weights(p, side)
                else:
                    w = torso_weights_z(p.z, allow_head=True)
                weights[i] = normalize(w)

    # ensure everything normalized & max 4
    for i in range(len(weights)):
        weights[i] = normalize(weights[i])

    # 6) apply vertex groups
    for g in list(body.vertex_groups):
        body.vertex_groups.remove(g)
    vgs = {}
    for name, key, parent in BONES:
        vgs[name] = body.vertex_groups.new(name=name)
    for i, w in enumerate(weights):
        for bkey, val in w.items():
            bname = KEY_TO_NAME.get(bkey, bkey)
            if bname not in vgs:
                raise KeyError(f'unknown weight bone {bkey} -> {bname}')
            vgs[bname].add([i], val, 'REPLACE')

    # log weight stats
    used = {}
    for w in weights:
        for k in w:
            full = KEY_TO_NAME.get(k, k)
            used[full] = used.get(full, 0) + 1
    log('weight usage', {k.split('Bip01_')[-1]: v for k, v in used.items()})

    # 7) armature modifier + parent
    mod = body.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm_obj
    body.parent = arm_obj
    body.matrix_parent_inverse = arm_obj.matrix_world.inverted()

    # 8) build arm-only FP mesh from faces whose vertices are arm-dominated
    fp = body.copy()
    fp.data = body.data.copy()
    fp.name = 'armor_fp_arms'
    fp.data.name = 'armor_fp_arms'
    bpy.context.scene.collection.objects.link(fp)
    bm = bmesh.new()
    bm.from_mesh(fp.data)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    deform = bm.verts.layers.deform.active
    arm_group_ids = {fp.vertex_groups[name].index for name in ARM_NAMES if name in fp.vertex_groups}
    dead = []
    for f in bm.faces:
        arm_w = []
        for v in f.verts:
            d = v[deform]
            aw = sum(d.get(gid, 0.0) for gid in arm_group_ids)
            arm_w.append(aw)
        if min(arm_w) < 0.45:
            dead.append(f)
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    bm.to_mesh(fp.data)
    bm.free()
    log('fp arms tris', sum(len(p.vertices) - 2 for p in fp.data.polygons), 'verts', len(fp.data.vertices))

    # 9) export GLB
    for o in list(bpy.context.scene.objects):
        o.select_set(o in (arm_obj, body, fp))
    bpy.context.view_layer.objects.active = arm_obj
    out_path = OUT
    kwargs = dict(
        filepath=out_path,
        export_format='GLB',
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=86,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_extras=False,
        export_skins=True,
        export_normals=True,
        export_texcoords=True,
        export_tangents=False,
    )
    wm = bpy.context.window_manager
    win = wm.windows[0] if wm.windows else None
    okw = dict(active_object=arm_obj, object=arm_obj, selected_objects=[arm_obj, body, fp],
               selected_editable_objects=[arm_obj, body, fp], scene=bpy.context.scene, view_layer=bpy.context.view_layer)
    if win is not None:
        okw['window'] = win; okw['screen'] = win.screen
        if win.screen.areas:
            okw['area'] = win.screen.areas[0]
    with bpy.context.temp_override(**okw):
        try:
            bpy.ops.export_scene.gltf(**kwargs)
        except TypeError as e:
            log('export TypeError', e)
            for k in ('export_skins', 'export_normals', 'export_texcoords', 'export_tangents', 'export_extras', 'export_animations', 'export_lights', 'export_cameras'):
                kwargs.pop(k, None)
            bpy.ops.export_scene.gltf(**kwargs)
    log('EXPORT_OK', out_path, os.path.getsize(out_path))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'armor_rigged.blend'))
    log('ARMOR_RIG_OK')


try:
    main()
except Exception:
    log(traceback.format_exc())
    print(traceback.format_exc())
