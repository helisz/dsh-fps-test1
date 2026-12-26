"""Export the DE_CASTLE map meshes as a self-contained GLB."""
import bpy
import os
import json

ROOT = "/Users/chrishe/GitRepository/dsh-fps-test1/blender/de_castle"
out = os.environ.get("DE_GLB_OUT") or os.path.join(ROOT, "de_castle.glb")
fmt = os.environ.get("DE_GLB_FMT", "PNG")
quality = int(os.environ.get("DE_GLB_QUALITY", "85"))

# select only DE_ mesh objects (skip lights/camera)
bpy.ops.object.select_all(action="DESELECT")
meshes = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("DE_")]
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]

kwargs = dict(
    filepath=out,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_materials="EXPORT",
    export_image_format=fmt,
    export_image_quality=quality,
    export_cameras=False,
    export_lights=False,
    export_animations=False,
    export_extras=False,
)
try:
    bpy.ops.export_scene.gltf(**kwargs)
    print("GLB_EXPORT_OK", os.path.getsize(out))
except TypeError as e:
    # fall back without unsupported kwargs
    for k in ("export_extras", "export_animations", "export_lights", "export_cameras"):
        kwargs.pop(k, None)
    bpy.ops.export_scene.gltf(**kwargs)
    print("GLB_EXPORT_OK_FALLBACK", os.path.getsize(out), str(e))
