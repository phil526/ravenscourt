# look.py -- in.glb out.jpg : front (camera on -Y), side (camera on -X... +X), back, face close-up
import bpy, sys, math
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
if sc.render.engine == 'CYCLES': sc.cycles.samples = 16
sc.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.85, 0.85, 0.87, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
ld = bpy.data.lights.new('k', 'SUN'); ld.energy = 2.5; k = bpy.data.objects.new('k', ld); sc.collection.objects.link(k); k.rotation_euler = (math.radians(50), 0, math.radians(-25))
ms = [o for o in sc.objects if o.type == 'MESH']
zs = [(o.matrix_world @ Vector(c)).z for o in ms for c in o.bound_box]; H = max(zs)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'
from PIL import Image
shots = []
for name, loc, rot, size, cz in (('front', (0, -5, 0), (90, 0, 0), H * 1.1, H / 2), ('side', (5, 0, 0), (90, 0, 90), H * 1.1, H / 2),
                                 ('back', (0, 5, 0), (90, 0, 180), H * 1.1, H / 2), ('face', (0, -5, 0), (90, 0, 0), H * 0.17, H * 0.92)):
    cam.location = (loc[0], loc[1], cz); cam.rotation_euler = [math.radians(r) for r in rot]; cam.data.ortho_scale = size
    sc.render.resolution_x, sc.render.resolution_y = (400, 560) if name != 'face' else (560, 560)
    f = '/tmp/look_%s.png' % name; sc.render.filepath = f; bpy.ops.render.render(write_still=True); shots.append(f)
ims = [Image.open(f).convert('RGB') for f in shots]
S = Image.new('RGB', (sum(i.width for i in ims), 560), 'white'); x = 0
for i in ims: S.paste(i, (x, 0)); x += i.width
S.save(a[1], quality=88)
