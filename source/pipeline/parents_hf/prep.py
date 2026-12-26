# prep.py -- in.glb out.glb height_m faces : join, scale to height, feet on the floor, centred, decimated, front = glTF +Z
import bpy, sys, math
a = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, H, F = a[0], a[1], float(a[2]), int(a[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects: o.select_set(o in ms)
bpy.context.view_layer.objects.active = ms[0]
if len(ms) > 1: bpy.ops.object.join()
ob = bpy.context.active_object
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.context.scene.objects):
    if o is not ob: bpy.data.objects.remove(o)
vs = [v.co for v in ob.data.vertices]
zs = [v.z for v in vs]; h = max(zs) - min(zs); s = H / h
cx = (max(v.x for v in vs) + min(v.x for v in vs)) / 2; cy = (max(v.y for v in vs) + min(v.y for v in vs)) / 2; z0 = min(zs)
for v in ob.data.vertices: v.co.x = (v.co.x - cx) * s; v.co.y = (v.co.y - cy) * s; v.co.z = (v.co.z - z0) * s
print('faces before', len(ob.data.polygons), 'height was', h)
r = F / max(1, len(ob.data.polygons))
if r < 1:
    md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = r; md.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
bpy.ops.object.shade_smooth()
print('faces after', len(ob.data.polygons))
# report extents to judge facing: arms spread along X in an A-pose
xs = [v.co.x for v in ob.data.vertices]; ys = [v.co.y for v in ob.data.vertices]
print('extent x %.3f y %.3f' % (max(xs) - min(xs), max(ys) - min(ys)))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88, export_yup=True)
