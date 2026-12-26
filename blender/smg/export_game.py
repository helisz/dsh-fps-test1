"""Split magazine, canonicalize to game space, create baked material and export optimized GLB."""
import bpy, bmesh, os, math, traceback
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, 'game')
OUT = os.path.join(HERE, '..', '..', 'src', 'assets', 'models', 'weapons', 'smg_castle.glb')
LOG = open('/tmp/smg_export.log', 'w')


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


try:
    bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, 'smg_bake.blend'))
    scene = bpy.context.scene
    vl = bpy.context.view_layer
    low = bpy.data.objects.get('LowAll')
    if low is None:
        raise RuntimeError('LowAll missing in smg_bake.blend')
    log('low tris', sum(len(p.vertices) - 2 for p in low.data.polygons),
        'verts', len(low.data.vertices), 'vgroups', [g.name for g in low.vertex_groups])
    gidx = low.vertex_groups['MAG'].index

    def split_part(name, want_mag):
        o = low.copy()
        o.data = low.data.copy()
        o.name = name
        o.data.name = name
        scene.collection.objects.link(o)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        dl = bm.verts.layers.deform.active
        dead = []
        for f in bm.faces:
            is_mag = all(v[dl].get(gidx, 0.0) > 0.5 for v in f.verts)
            if is_mag != want_mag:
                dead.append(f)
        if dead:
            bmesh.ops.delete(bm, geom=dead, context='FACES')
        bm.to_mesh(o.data)
        bm.free()
        return o

    body = split_part('smg_castle', False)
    mag = split_part('smg_magazine', True)
    bpy.data.objects.remove(low, do_unlink=True)
    log('split body tris', sum(len(p.vertices) - 2 for p in body.data.polygons),
        'mag tris', sum(len(p.vertices) - 2 for p in mag.data.polygons),
        'body verts', len(body.data.vertices), 'mag verts', len(mag.data.vertices))

    # canonical transform: Blender (x,y,z) -> (y, 0.44-x, z)  (glTF Y-up -> (y, z, x-0.44))
    M = Matrix.Translation((0.0, 0.44, 0.0)) @ Matrix.Rotation(math.radians(-90.0), 4, 'Z')
    R = M.to_3x3().to_4x4()
    body.data.transform(M)
    body.matrix_world = Matrix.Identity(4)
    origin_old = Vector((0.385, 0.0, -0.075))
    origin_c = M @ origin_old
    mag.data.transform(R @ Matrix.Translation(-origin_old))
    mag.matrix_world = Matrix.Translation(origin_c)
    log('canonical body loc', tuple(round(v, 4) for v in body.location),
        'mag loc', tuple(round(v, 4) for v in mag.location),
        'mag rot', tuple(round(v, 4) for v in mag.rotation_euler))

    # final baked material
    base = bpy.data.images.load(os.path.join(GAME, 'bake_base.png'), check_existing=False)
    base.name = 'SMG_Castle_BaseColor'
    base.colorspace_settings.name = 'sRGB'
    nrm = bpy.data.images.load(os.path.join(GAME, 'bake_normal.png'), check_existing=False)
    nrm.name = 'SMG_Castle_Normal'
    nrm.colorspace_settings.name = 'Non-Color'
    orm = bpy.data.images.load(os.path.join(GAME, 'bake_orm.png'), check_existing=False)
    orm.name = 'SMG_Castle_ORM'
    orm.colorspace_settings.name = 'Non-Color'

    mat = bpy.data.materials.new('SMG_Castle')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    tb = nt.nodes.new('ShaderNodeTexImage'); tb.image = base; tb.interpolation = 'Linear'
    nt.links.new(tb.outputs['Color'], bsdf.inputs['Base Color'])
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = nrm; tn.interpolation = 'Linear'
    nmap = nt.nodes.new('ShaderNodeNormalMap')
    nmap.inputs['Strength'].default_value = 1.0
    nt.links.new(tn.outputs['Color'], nmap.inputs['Color'])
    nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    to = nt.nodes.new('ShaderNodeTexImage'); to.image = orm; to.interpolation = 'Linear'
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(to.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    bsdf.inputs['IOR'].default_value = 1.5

    for o in (body, mag):
        o.data.materials.clear()
        o.data.materials.append(mat)
    for m in list(bpy.data.materials):
        if m is not mat:
            bpy.data.materials.remove(m)
    for im in list(bpy.data.images):
        if im.name.startswith('bake_') and im.name not in ('bake_base', 'bake_normal', 'bake_orm'):
            bpy.data.images.remove(im)

    # select via data API, export with an explicit context override
    for o in list(scene.objects):
        o.select_set(o is body or o is mag)
    vl.objects.active = body
    out_path = os.path.abspath(OUT)
    kwargs = dict(
        filepath=out_path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=86,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_extras=False,
        export_normals=True,
        export_texcoords=True,
        export_tangents=False,
    )
    wm = bpy.context.window_manager
    win = wm.windows[0] if wm.windows else None
    log('windows', len(wm.windows), 'window', win)
    override_kwargs = dict(active_object=body, object=body, selected_objects=[body, mag],
                           selected_editable_objects=[body, mag], scene=scene, view_layer=vl)
    if win is not None:
        override_kwargs['window'] = win
        override_kwargs['screen'] = win.screen
        if win.screen.areas:
            override_kwargs['area'] = win.screen.areas[0]
    with bpy.context.temp_override(**override_kwargs):
        try:
            bpy.ops.export_scene.gltf(**kwargs)
        except TypeError:
            for k in ('export_extras', 'export_animations', 'export_lights', 'export_cameras', 'export_tangents', 'export_normals', 'export_texcoords'):
                kwargs.pop(k, None)
            bpy.ops.export_scene.gltf(**kwargs)
    log('EXPORT_OK', out_path, os.path.getsize(out_path))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'smg_game.blend'))
    log('GAME_BLEND_SAVED')
except Exception:
    log(traceback.format_exc())
    print(traceback.format_exc())
