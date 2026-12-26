"""Build low-poly SMG, UV-unwrap, and bake PBR textures from the high-poly source.
Run inside Blender (MCP exec). Saves blender/smg/smg_bake.blend + raw baked PNGs.
"""
import bpy, bmesh, os, math, sys, traceback, importlib
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = HERE
GAME = os.path.join(HERE, 'game')
os.makedirs(GAME, exist_ok=True)
LOG = open('/tmp/smg_bake.log', 'w')


def log(*a):
    s = ' '.join(str(x) for x in a)
    print(s)
    LOG.write(s + '\n')
    LOG.flush()


def sel_only(objs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or (objs[0] if objs else None)


def apply_transforms(objs):
    if not objs:
        return
    sel_only(objs, objs[0])
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def join_objs(objs, name):
    if not objs:
        raise RuntimeError('join_objs: empty ' + name)
    sel_only(objs, objs[0])
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    obj.data.name = name
    apply_transforms([obj])
    return obj


def main():
    # ------------------------------------------------------------------
    # 1) Build the low-poly model in the current scene
    # ------------------------------------------------------------------
    os.environ['SMG_LOD'] = '0.18'
    os.environ['SMG_BLEND'] = os.path.join(HERE, 'smg_low.blend')
    p = os.path.join(HERE, 'build_smg.py')
    g = {'__file__': p, '__name__': '__main__'}
    exec(compile(open(p).read(), p, 'exec'), g)
    log('low built')

    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    mag_names_prefix = ('drum_body', 'drum_band_', 'drum_cap_left', 'drum_cap_right', 'drum_knob_right')
    mag_objs = [o for o in meshes if o.name.startswith(mag_names_prefix)]
    body_objs = [o for o in meshes if o not in mag_objs]
    log('low objs', len(meshes), 'mag', len(mag_objs), 'body', len(body_objs))

    mag = join_objs(mag_objs, 'LowMag')
    body = join_objs(body_objs, 'LowBody')
    vg = mag.vertex_groups.new(name='MAG')
    vg.add([v.index for v in mag.data.vertices], 1.0, 'REPLACE')
    low = join_objs([body, mag], 'LowAll')
    log('low joined tris', sum(len(p.vertices) - 2 for p in low.data.polygons), 'verts', len(low.data.vertices))

    # ------------------------------------------------------------------
    # 2) Append high-poly objects from smg.blend (without gauge glass)
    # ------------------------------------------------------------------
    hl_path = os.path.join(HERE, 'smg.blend')
    with bpy.data.libraries.load(hl_path, link=False) as (df, dt):
        dt.objects = [n for n in df.objects if not n.startswith('gauge_glass') and not n.startswith('SMG_Floor') and not n.startswith('TT_')]
    high_objs = []
    for o in dt.objects:
        if o and o.type == 'MESH':
            bpy.context.scene.collection.objects.link(o)
            high_objs.append(o)
    high = join_objs(high_objs, 'HighAll')
    log('high joined objs', len(high_objs), 'tris', sum(len(p.vertices) - 2 for p in high.data.polygons),
        'mats', len(high.data.materials))

    # ------------------------------------------------------------------
    # 3) UV unwrap low mesh (single object -> magazine split later by vertex group)
    # ------------------------------------------------------------------
    sel_only([low], low)
    if not low.data.uv_layers:
        low.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    try:
        bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.0025,
                                 area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    except Exception as e:
        log('smart_project err', e)
        bpy.ops.uv.smart_project()
    try:
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(rotate=True, margin=0.002)
    except Exception as e:
        log('pack err', e)
    bpy.ops.object.mode_set(mode='OBJECT')
    log('uv done', len(low.data.uv_layers), low.data.uv_layers[0].name)

    # ------------------------------------------------------------------
    # 4) Bake setup
    # ------------------------------------------------------------------
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    cp = bpy.context.preferences.addons['cycles'].preferences
    cp.compute_device_type = 'METAL'
    cp.get_devices()
    for d in cp.devices:
        d.use = True
    sc.cycles.device = 'GPU'
    sc.cycles.samples = 6
    sc.cycles.use_denoising = False
    sc.render.bake.use_selected_to_active = True
    sc.render.bake.cage_extrusion = 0.0030
    sc.render.bake.max_ray_distance = 0.015
    sc.render.bake.margin = 12
    sc.render.bake.use_clear = True
    sc.render.bake.normal_space = 'TANGENT'
    sc.render.bake.normal_r = 'POS_X'
    sc.render.bake.normal_g = 'POS_Y'
    sc.render.bake.normal_b = 'POS_Z'

    SIZE = 1024

    def new_img(name, colorspace='sRGB'):
        img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=False)
        img.colorspace_settings.name = colorspace
        return img

    imgs = {
        'base': new_img('bake_base', 'sRGB'),
        'normal': new_img('bake_normal', 'Non-Color'),
        'rough': new_img('bake_rough', 'Non-Color'),
        'metal': new_img('bake_metal', 'Non-Color'),
    }
    # clear all to known values
    for key, img in imgs.items():
        px = [0.5, 0.5, 0.5, 1.0] * (SIZE * SIZE) if key == 'normal' else [0.0, 0.0, 0.0, 1.0] * (SIZE * SIZE)
        img.pixels.foreach_set(px)

    bm = bpy.data.materials.new('SMG_BakeTmp')
    bm.use_nodes = True
    nt = bm.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    tex_nodes = {}
    for key, img in imgs.items():
        tn = nt.nodes.new('ShaderNodeTexImage')
        tn.image = img
        tn.interpolation = 'Linear'
        tex_nodes[key] = tn
    low.data.materials.clear()
    low.data.materials.append(bm)

    sel_only([high, low], low)
    bpy.context.view_layer.objects.active = low
    high.select_set(True)
    low.select_set(True)

    def bake_to(key, bake_type, **bake_opts):
        nt.nodes.active = tex_nodes[key]
        for kk, vv in bake_opts.items():
            sc.render.bake.__setattr__(kk, vv)
        bpy.ops.object.bake(type=bake_type)
        log('baked', key, bake_type)

    # 4a) tangent normal map
    sc.render.bake.use_selected_to_active = True
    bake_to('normal', 'NORMAL', use_clear=True)
    # 4b) roughness
    bake_to('rough', 'ROUGHNESS', use_clear=True)

    # 4c) base color + metallic via temporary emission wiring on high materials
    high_mats = [m for m in high.data.materials if m is not None]
    patched = []
    for mat in high_mats:
        if not mat.use_nodes:
            continue
        mnt = mat.node_tree
        mout = next((n for n in mnt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        mbsdf = next((n for n in mnt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not mout or not mbsdf:
            continue
        surf = mout.inputs['Surface']
        orig_src = surf.links[0].from_socket if surf.is_linked else None
        em = mnt.nodes.new('ShaderNodeEmission')
        em.inputs['Strength'].default_value = 1.0
        base_in = mbsdf.inputs['Base Color']
        color_src = base_in.links[0].from_socket if base_in.is_linked else None
        color_const = tuple(base_in.default_value)
        metal_in = mbsdf.inputs['Metallic']
        metal_val = float(metal_in.default_value) if not metal_in.is_linked else 1.0
        patched.append((mat, mnt, mout, surf, orig_src, em, color_src, color_const, metal_val))

    def set_emit_color(entry, mode):
        mat, mnt, mout, surf, orig_src, em, color_src, color_const, metal_val = entry
        # clear existing links into emission Color
        for l in list(em.inputs['Color'].links):
            mnt.links.remove(l)
        if mode == 'base' and color_src is not None:
            mnt.links.new(color_src, em.inputs['Color'])
        elif mode == 'base':
            em.inputs['Color'].default_value = color_const
        else:
            v = metal_val
            em.inputs['Color'].default_value = (v, v, v, 1.0)
        mnt.links.new(em.outputs['Emission'], surf)

    for e in patched:
        set_emit_color(e, 'base')
    bake_to('base', 'EMIT', use_clear=True)
    for e in patched:
        set_emit_color(e, 'metal')
    bake_to('metal', 'EMIT', use_clear=True)

    # 5) save raw baked PNGs
    for key, img in imgs.items():
        path = os.path.join(GAME, f'bake_{key}.png')
        img.filepath_raw = path
        img.file_format = 'PNG'
        img.save()
        log('saved', path)

    # save intermediate blend WITHOUT high poly
    bpy.data.objects.remove(high, do_unlink=True)
    for mat in high_mats:
        try:
            bpy.data.materials.remove(mat)
        except Exception:
            pass
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'smg_bake.blend'))
    log('BAKE_OK')


try:
    main()
except Exception:
    err = traceback.format_exc()
    log(err)
    print(err)
