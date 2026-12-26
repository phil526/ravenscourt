# tomixamo.py -- in.glb out.glb : Higgsfield auto-rig -> mixamorig bone names, character turned to face +X (like the Tripo kids)
import bpy, sys, math
from mathutils import Matrix
a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = a[0], a[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
MAP = {'Hips': 'Hips', 'Spine02': 'Spine', 'Spine01': 'Spine1', 'Spine': 'Spine2', 'neck': 'Neck', 'Head': 'Head', 'head_end': 'HeadTop_End', 'headfront': 'HeadFront'}
for s in ('Left', 'Right'):
    for b in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'): MAP[s + b] = s + b
arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
for o in bpy.context.scene.objects: o.animation_data_clear()
for act in list(bpy.data.actions): bpy.data.actions.remove(act)
names = {}
for b in arm.data.bones:
    if b.name in MAP: names[b.name] = 'mixamorig:' + MAP[b.name]
for old, new in names.items():
    arm.data.bones[old].name = new
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        for vg in o.vertex_groups:
            if vg.name in names: vg.name = names[vg.name]
print('renamed', len(names), 'bones:', sorted(b.name for b in arm.data.bones))
# turn: front was -Y (glTF +Z) -> +X
root = arm
while root.parent: root = root.parent
root.rotation_mode = 'XYZ'
root.matrix_world = Matrix.Rotation(math.radians(90), 4, 'Z') @ root.matrix_world
for o in bpy.context.scene.objects: o.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, export_animations=False)
