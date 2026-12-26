"""Render final views of the steampunk SMG (Cycles Metal GPU)."""
import bpy
import math
import os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('SMG_OUT', os.path.join(HERE, 'renders'))
os.makedirs(ROOT, exist_ok=True)
ONLY = [s.strip() for s in os.environ.get('SMG_ONLY', '').split(',') if s.strip()]
SAMPLES = int(os.environ.get('SMG_SAMPLES', '112'))
SCALE = float(os.environ.get('SMG_SCALE', '1.0'))
PREFIX = os.environ.get('SMG_PREFIX', '')

sc = bpy.context.scene
sc.render.engine = 'CYCLES'
cp = bpy.context.preferences.addons['cycles'].preferences
cp.compute_device_type = 'METAL'
cp.get_devices()
for d in cp.devices:
    d.use = True
sc.cycles.device = 'GPU'
sc.cycles.use_denoising = True
sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.015
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGB'
sc.render.image_settings.compression = 35
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'


# ---------------------------------------------------------------------------
# world / lights / helpers
# ---------------------------------------------------------------------------
def set_world(kind):
    w = bpy.data.worlds.get('SMG_Render_World') or bpy.data.worlds.new('SMG_Render_World')
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg_cam = nt.nodes.new('ShaderNodeBackground')
    bg_env = nt.nodes.new('ShaderNodeBackground')
    lp = nt.nodes.new('ShaderNodeLightPath')
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
    nt.links.new(bg_env.outputs['Background'], mix.inputs[1])
    nt.links.new(bg_cam.outputs['Background'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    if kind == 'purple':
        bg_cam.inputs['Color'].default_value = (0.175, 0.024, 0.34, 1.0)
        bg_cam.inputs['Strength'].default_value = 1.9
        bg_env.inputs['Color'].default_value = (0.035, 0.045, 0.06, 1.0)
        bg_env.inputs['Strength'].default_value = 0.34
    else:
        # studio: dark blue-graphite with vertical gradient for camera rays
        bg_cam.inputs['Color'].default_value = (0.012, 0.016, 0.022, 1.0)
        bg_cam.inputs['Strength'].default_value = 1.0
        bg_env.inputs['Color'].default_value = (0.028, 0.034, 0.045, 1.0)
        bg_env.inputs['Strength'].default_value = 0.32
    sc.world = w


def clear_rig():
    for o in list(bpy.data.objects):
        if o.type in ('LIGHT', 'CAMERA') or o.name.startswith('SMG_Floor'):
            bpy.data.objects.remove(o, do_unlink=True)


def area(name, loc, target, size_x, size_y, energy, color):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.shape = 'RECTANGLE'
    ld.size = size_x
    ld.size_y = size_y
    ld.energy = energy
    ld.color = color
    o = bpy.data.objects.new(name, ld)
    sc.collection.objects.link(o)
    o.location = loc
    d = Vector(target) - Vector(loc)
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return o


def add_camera(name, loc, target, lens=85.0, ortho=None, dof=None):
    cd = bpy.data.cameras.new(name)
    cam = bpy.data.objects.new(name, cd)
    sc.collection.objects.link(cam)
    cam.location = loc
    if ortho is not None:
        cd.type = 'ORTHO'
        cd.ortho_scale = ortho
    else:
        cd.lens = lens
    d = Vector(target) - Vector(loc)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if dof is not None:
        cd.dof.use_dof = True
        cd.dof.focus_distance = dof[0]
        cd.dof.aperture_fstop = dof[1]
    sc.camera = cam
    return cam


def add_floor(z=-0.272, color=(0.013, 0.016, 0.021), rough=0.58):
    bm_size = 6.0
    me = bpy.data.meshes.new('SMG_FloorMesh')
    verts = [(-bm_size, -bm_size, 0), (bm_size, -bm_size, 0), (bm_size, bm_size, 0), (-bm_size, bm_size, 0)]
    me.from_pydata(verts, [], [(0, 1, 2, 3)])
    me.update()
    o = bpy.data.objects.new('SMG_Floor', me)
    sc.collection.objects.link(o)
    o.location = (0.44, 0, z)
    m = bpy.data.materials.get('SMG_FloorMat')
    if m is None:
        m = bpy.data.materials.new('SMG_FloorMat')
        m.use_nodes = True
        b = m.node_tree.nodes.get('Principled BSDF')
        b.inputs['Base Color'].default_value = (*color, 1)
        b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = 0.0
        b.inputs['Coat Weight'].default_value = 0.10
        b.inputs['Coat Roughness'].default_value = 0.35
    me.materials.append(m)
    return o


def rig_purple_side():
    area('key', (0.14, -1.35, 0.78), (0.44, 0, -0.05), 1.5, 0.85, 68, (1.0, 0.89, 0.77))
    area('fill', (0.96, -1.15, 0.10), (0.44, 0, -0.08), 1.2, 1.0, 15, (0.84, 0.89, 0.96))
    area('top_strip', (0.44, -0.04, 1.20), (0.44, 0, -0.05), 1.55, 0.24, 46, (1.0, 0.95, 0.88))
    area('back_rim', (0.60, 1.20, 0.52), (0.44, 0, -0.05), 0.95, 0.24, 95, (0.80, 0.88, 1.0))
    area('front_low', (0.42, -1.35, -0.55), (0.44, 0, -0.12), 1.15, 0.16, 18, (1.0, 0.9, 0.8))


def rig_studio(center=(0.44, 0, -0.07)):
    cx, cy, cz = center
    area('key', (cx - 0.55, -1.35, 0.85), center, 1.65, 0.95, 96, (1.0, 0.89, 0.77))
    area('fill', (cx + 0.85, -1.15, 0.15), center, 1.3, 1.0, 20, (0.80, 0.87, 0.97))
    area('top_strip', (cx, cy - 0.02, 1.15), center, 1.7, 0.22, 48, (1.0, 0.95, 0.89))
    area('back_rim', (cx + 0.20, cy + 1.15, 0.55), center, 1.1, 0.20, 120, (0.78, 0.88, 1.0))
    area('kicker', (cx - 0.85, cy + 0.65, 0.05), center, 0.5, 0.35, 50, (1.0, 0.82, 0.66))
    area('front_low', (cx, cy - 1.30, -0.52), center, 1.35, 0.15, 22, (1.0, 0.9, 0.82))


# ---------------------------------------------------------------------------
# views
# ---------------------------------------------------------------------------
VIEWS = {
    'hero_side': dict(
        res=(2560, 1440), cam=dict(loc=(0.44, -3.0, -0.0775), target=(0.44, 0, -0.0775), ortho=0.985),
        bg='purple', rig='purple_side', exposure=-0.85, floor=None,
    ),
    'hero_3q_front': dict(
        res=(2560, 1440), cam=dict(loc=(-0.82, -1.32, 0.42), target=(0.42, 0, -0.062), lens=84, dof=(1.62, 9.0)),
        bg='studio', rig='studio', exposure=-0.72, floor=-0.27,
    ),
    'hero_3q_rear': dict(
        res=(2560, 1440), cam=dict(loc=(1.68, -1.35, 0.41), target=(0.42, 0, -0.075), lens=84, dof=(1.72, 9.0)),
        bg='studio', rig='studio', exposure=-0.72, floor=-0.27,
    ),
    'hero_top': dict(
        res=(2400, 1350), cam=dict(loc=(0.44, -0.42, 1.92), target=(0.44, 0.0, -0.045), lens=70),
        bg='studio', rig='studio', exposure=-0.72, floor=-0.27,
    ),
    'detail_front': dict(
        res=(2560, 1440), cam=dict(loc=(-0.12, -0.62, 0.13), target=(0.20, 0, -0.012), lens=95, dof=(0.68, 5.6)),
        bg='studio', rig='detail', exposure=-0.65, floor=-0.27,
    ),
    'detail_receiver': dict(
        res=(2560, 1440), cam=dict(loc=(0.40, -0.58, 0.12), target=(0.525, 0, -0.025), lens=100, dof=(0.62, 6.3)),
        bg='studio', rig='detail', exposure=-0.65, floor=-0.27,
    ),
    'detail_drum_grip': dict(
        res=(2560, 1440), cam=dict(loc=(0.22, -0.92, -0.005), target=(0.47, 0, -0.115), lens=78, dof=(0.93, 6.3)),
        bg='studio', rig='detail', exposure=-0.65, floor=-0.27,
    ),
    'detail_stock': dict(
        res=(2560, 1440), cam=dict(loc=(0.86, -0.60, 0.04), target=(0.76, 0, -0.085), lens=88, dof=(0.62, 6.3)),
        bg='studio', rig='detail', exposure=-0.65, floor=-0.27,
    ),
    'detail_sight': dict(
        res=(2560, 1440), cam=dict(loc=(0.26, -0.56, 0.235), target=(0.50, 0, 0.025), lens=98, dof=(0.63, 6.3)),
        bg='studio', rig='detail', exposure=-0.65, floor=-0.27,
    ),
}


def rig_detail(center=(0.50, 0, -0.02)):
    cx, cy, cz = center
    area('key', (cx - 0.35, -0.95, 0.62), center, 1.1, 0.7, 52, (1.0, 0.9, 0.79))
    area('fill', (cx + 0.55, -0.85, 0.12), center, 0.9, 0.8, 11, (0.82, 0.88, 0.97))
    area('top_strip', (cx, -0.05, 0.85), center, 1.1, 0.16, 24, (1.0, 0.96, 0.9))
    area('rim', (cx + 0.15, 0.75, 0.42), center, 0.7, 0.16, 62, (0.8, 0.88, 1.0))
    area('low', (cx, -0.95, -0.50), center, 0.85, 0.12, 15, (1.0, 0.9, 0.82))


for name, spec in VIEWS.items():
    if ONLY and name not in ONLY:
        continue
    clear_rig()
    set_world(spec['bg'])
    # floor
    if spec.get('floor') is not None:
        add_floor(spec['floor'])
    # rig
    rig_kind = spec['rig']
    cam = spec['cam']
    if name.startswith('detail_front'):
        rig_detail((0.20, 0, -0.01))
    elif name.startswith('detail_receiver'):
        rig_detail((0.52, 0, -0.02))
    elif name.startswith('detail_drum'):
        rig_detail((0.45, 0, -0.11))
    elif name.startswith('detail_stock'):
        rig_detail((0.78, 0, -0.08))
    elif name.startswith('detail_sight'):
        rig_detail((0.47, 0, 0.01))
    elif rig_kind == 'studio':
        rig_studio(tuple(cam['target']))
    elif rig_kind == 'purple_side':
        rig_purple_side()
    else:
        rig_detail()
    add_camera('SMG_Cam', cam['loc'], cam['target'], cam.get('lens', 85), cam.get('ortho'), cam.get('dof'))
    sc.view_settings.exposure = spec.get('exposure', -0.7)
    rx, ry = spec['res']
    sc.render.resolution_x = int(round(rx * SCALE))
    sc.render.resolution_y = int(round(ry * SCALE))
    sc.render.resolution_percentage = 100
    sc.cycles.samples = SAMPLES
    sc.render.filepath = os.path.join(ROOT, PREFIX + name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name, flush=True)
print('SMG_RENDER_DONE', flush=True)
