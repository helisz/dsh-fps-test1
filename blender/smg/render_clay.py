"""Clay / wireframe geometry showcase renders."""
import bpy, math, os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('SMG_OUT', os.path.join(HERE, 'renders'))
os.makedirs(OUT, exist_ok=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
cp = bpy.context.preferences.addons['cycles'].preferences
cp.compute_device_type = 'METAL'; cp.get_devices()
for d in cp.devices: d.use = True
sc.cycles.device = 'GPU'
sc.cycles.use_denoising = True
sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.view_settings.exposure = -0.1

# clay material with optional dark wireframe overlay
def clay_mat(with_wire=True):
    m = bpy.data.materials.get('SMG_Clay') or bpy.data.materials.new('SMG_Clay')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.32, 0.315, 0.30, 1)
    bsdf.inputs['Roughness'].default_value = 0.52
    bsdf.inputs['Metallic'].default_value = 0.0
    if with_wire:
        wf = nt.nodes.new('ShaderNodeWireframe')
        wf.use_pixel_size = True
        wf.inputs['Size'].default_value = 0.55
        em = nt.nodes.new('ShaderNodeEmission')
        em.inputs['Color'].default_value = (0.006, 0.007, 0.009, 1)
        em.inputs['Strength'].default_value = 1.0
        mix = nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(wf.outputs['Fac'], mix.inputs['Fac'])
        nt.links.new(bsdf.outputs['BSDF'], mix.inputs[1])
        nt.links.new(em.outputs['Emission'], mix.inputs[2])
        nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    else:
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return m

def set_world_studio():
    w = bpy.data.worlds.get('SMG_Render_World') or bpy.data.worlds.new('SMG_Render_World')
    w.use_nodes = True
    nt = w.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg_cam = nt.nodes.new('ShaderNodeBackground')
    bg_env = nt.nodes.new('ShaderNodeBackground')
    lp = nt.nodes.new('ShaderNodeLightPath')
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
    nt.links.new(bg_env.outputs['Background'], mix.inputs[1])
    nt.links.new(bg_cam.outputs['Background'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    bg_cam.inputs['Color'].default_value = (0.014, 0.017, 0.023, 1)
    bg_cam.inputs['Strength'].default_value = 1.0
    bg_env.inputs['Color'].default_value = (0.030, 0.036, 0.048, 1)
    bg_env.inputs['Strength'].default_value = 0.35
    sc.world = w

def clear_rig():
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA') or o.name.startswith('SMG_Floor'):
            bpy.data.objects.remove(o, do_unlink=True)

def area(name, loc, target, sx, sy, energy, color):
    ld = bpy.data.lights.new(name, 'AREA'); ld.shape = 'RECTANGLE'
    ld.size = sx; ld.size_y = sy; ld.energy = energy; ld.color = color
    o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

def cam(name, loc, target, lens=84, ortho=None):
    cd = bpy.data.cameras.new(name); c = bpy.data.objects.new(name, cd); sc.collection.objects.link(c)
    c.location = loc
    if ortho is not None:
        cd.type = 'ORTHO'; cd.ortho_scale = ortho
    else:
        cd.lens = lens
    c.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = c

def floor():
    me = bpy.data.meshes.new('SMG_FloorMesh')
    me.from_pydata([(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [], [(0, 1, 2, 3)])
    me.update()
    o = bpy.data.objects.new('SMG_Floor', me); sc.collection.objects.link(o); o.location = (0.44, 0, -0.272)
    m = bpy.data.materials.get('SMG_ClayFloor') or bpy.data.materials.new('SMG_ClayFloor')
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (0.04, 0.044, 0.05, 1)
    b.inputs['Roughness'].default_value = 0.65
    me.materials.append(m)

# views: (name, cam kwargs, wire)
views = [
    ('clay_3q', dict(loc=(-0.82, -1.32, 0.42), target=(0.42, 0, -0.062), lens=84), False),
    ('clay_side', dict(loc=(0.44, -3.0, -0.0775), target=(0.44, 0, -0.0775), ortho=0.985), False),
    ('wire_3q', dict(loc=(-0.82, -1.32, 0.42), target=(0.42, 0, -0.062), lens=84), True),
]
sc.render.resolution_x = 1920
sc.render.resolution_y = 1080
sc.render.resolution_percentage = 100
sc.cycles.samples = int(os.environ.get('SMG_CLAY_SAMPLES', '48'))
for name, ck, wire in views:
    if os.environ.get('SMG_ONLY') and name not in os.environ['SMG_ONLY'].split(','):
        continue
    clear_rig()
    set_world_studio()
    floor()
    if name == 'clay_side':
        # flat studio world like side hero for silhouette clarity
        w = sc.world.node_tree
        for n in w.nodes:
            if n.bl_idname == 'ShaderNodeBackground':
                pass
        area('key', (0.14, -1.35, 0.78), (0.44, 0, -0.05), 1.5, 0.85, 75, (1, 0.94, 0.86))
        area('fill', (0.96, -1.15, 0.10), (0.44, 0, -0.08), 1.2, 1.0, 20, (0.85, 0.9, 0.98))
        area('top', (0.44, -0.04, 1.20), (0.44, 0, -0.05), 1.55, 0.24, 45, (1, 0.97, 0.92))
        area('rim', (0.60, 1.20, 0.52), (0.44, 0, -0.05), 0.95, 0.24, 95, (0.82, 0.9, 1.0))
    else:
        area('key', (-0.38, -1.35, 0.85), (0.42, 0, -0.06), 1.65, 0.95, 100, (1.0, 0.93, 0.85))
        area('fill', (1.27, -1.15, 0.15), (0.42, 0, -0.06), 1.3, 1.0, 22, (0.82, 0.9, 1.0))
        area('top', (0.42, -0.02, 1.15), (0.42, 0, -0.06), 1.7, 0.22, 52, (1.0, 0.97, 0.92))
        area('rim', (0.62, 1.15, 0.55), (0.42, 0, -0.06), 1.1, 0.20, 110, (0.8, 0.9, 1.0))
    clay = clay_mat(with_wire=wire)
    for o in bpy.data.objects:
        if o.type == 'MESH' and not o.name.startswith('SMG_Floor'):
            o.data.materials.clear()
            o.data.materials.append(clay)
    cam('Cam', **ck)
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name, flush=True)
print('CLAY_DONE', flush=True)
