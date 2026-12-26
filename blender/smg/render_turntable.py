"""Render a 360-degree turntable GIF of the SMG."""
import bpy, math, os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
FRAMES_DIR = os.path.join(HERE, 'renders', '_tt_frames')
os.makedirs(FRAMES_DIR, exist_ok=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
cp = bpy.context.preferences.addons['cycles'].preferences
cp.compute_device_type = 'METAL'; cp.get_devices()
for d in cp.devices: d.use = True
sc.cycles.device = 'GPU'
sc.cycles.use_denoising = True
sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.03
sc.cycles.samples = int(os.environ.get('SMG_TT_SAMPLES', '30'))
sc.render.resolution_x = 1024
sc.render.resolution_y = 576
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.view_settings.exposure = -0.68

for o in list(bpy.data.objects):
    if o.type in ('LIGHT', 'CAMERA') or o.name.startswith('SMG_Floor'):
        bpy.data.objects.remove(o, do_unlink=True)

def area(name, loc, target, sx, sy, energy, color):
    ld = bpy.data.lights.new(name, 'AREA'); ld.shape = 'RECTANGLE'
    ld.size = sx; ld.size_y = sy; ld.energy = energy; ld.color = color
    o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

center = (0.44, 0, -0.07)
area('key', (center[0] - 0.55, -1.35, 0.85), center, 1.7, 0.95, 100, (1.0, 0.9, 0.78))
area('fill', (center[0] + 0.85, -1.15, 0.15), center, 1.3, 1.0, 22, (0.82, 0.89, 0.98))
area('top', (center[0], -0.02, 1.15), center, 1.7, 0.22, 50, (1.0, 0.96, 0.9))
area('rim', (center[0] + 0.25, 1.15, 0.55), center, 1.1, 0.2, 125, (0.8, 0.89, 1.0))
area('low', (center[0], -1.3, -0.52), center, 1.35, 0.15, 22, (1.0, 0.9, 0.82))

me = bpy.data.meshes.new('FloorMesh')
me.from_pydata([(-7, -7, 0), (7, -7, 0), (7, 7, 0), (-7, 7, 0)], [], [(0, 1, 2, 3)])
me.update()
fo = bpy.data.objects.new('SMG_Floor', me); sc.collection.objects.link(fo); fo.location = (0.44, 0, -0.272)
fm = bpy.data.materials.get('TT_FloorMat') or bpy.data.materials.new('TT_FloorMat')
fm.use_nodes = True
fb = fm.node_tree.nodes.get('Principled BSDF')
fb.inputs['Base Color'].default_value = (0.016, 0.019, 0.025, 1)
fb.inputs['Roughness'].default_value = 0.6
me.materials.append(fm)

# world
w = bpy.data.worlds.get('TT_World') or bpy.data.worlds.new('TT_World')
w.use_nodes = True
nt = w.node_tree; nt.nodes.clear()
out = nt.nodes.new('ShaderNodeOutputWorld')
bg_cam = nt.nodes.new('ShaderNodeBackground'); bg_env = nt.nodes.new('ShaderNodeBackground')
lp = nt.nodes.new('ShaderNodeLightPath'); mix = nt.nodes.new('ShaderNodeMixShader')
nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
nt.links.new(bg_env.outputs['Background'], mix.inputs[1])
nt.links.new(bg_cam.outputs['Background'], mix.inputs[2])
nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
bg_cam.inputs['Color'].default_value = (0.014, 0.017, 0.024, 1); bg_cam.inputs['Strength'].default_value = 1.0
bg_env.inputs['Color'].default_value = (0.03, 0.036, 0.048, 1); bg_env.inputs['Strength'].default_value = 0.32
sc.world = w

cd = bpy.data.cameras.new('TT_Cam'); cam = bpy.data.objects.new('TT_Cam', cd); sc.collection.objects.link(cam)
cd.lens = 62
sc.camera = cam
target = Vector((0.44, 0.0, -0.085))
R = 1.85
N = int(os.environ.get('SMG_TT_FRAMES', '40'))
for i in range(N):
    a = 2 * math.pi * i / N
    loc = Vector((0.44 + R * math.sin(a), -R * math.cos(a), 0.42))
    cam.location = loc
    cam.rotation_euler = (target - loc).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(FRAMES_DIR, f'tt_{i:03d}.png')
    bpy.ops.render.render(write_still=True)
    print('TT', i, flush=True)
print('TT_DONE', flush=True)
