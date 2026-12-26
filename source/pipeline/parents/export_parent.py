# Join a dressed parent (stage3.blend) into one skinned mesh facing +X (like the kids), JPEG textures, export GLB for mocap/bake.py.
# usage: python export_parent.py -- mum|dad out.glb
import sys, os, math, bpy
WHO, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
WORK = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work', WHO)
bpy.ops.wm.open_mainfile(filepath=WORK + '/stage3.blend')
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and (o.parent == arm or any(m.type == 'ARMATURE' for m in o.modifiers)) and not o.hide_render]
for o in [o for o in bpy.data.objects if o not in meshes and o != arm]: bpy.data.objects.remove(o, do_unlink=True)
print('pieces', [(o.name, len(o.data.vertices), [s.material.name if s.material else None for s in o.material_slots]) for o in meshes])
vl = bpy.context.view_layer
# apply every modifier but the armature, so solidify/subsurf are baked in
for o in meshes:
    vl.objects.active = o
    for m in list(o.modifiers):
        if m.type != 'ARMATURE':
            try: bpy.ops.object.modifier_apply(modifier=m.name)
            except Exception as e: print('skip', o.name, m.name, e)
    if not any(m.type == 'ARMATURE' for m in o.modifiers): o.modifiers.new('Armature', 'ARMATURE').object = arm
    # keep only the UV map the material reads (the baked one is active for rendering)
    uvs = o.data.uv_layers
    keep = uvs.active_index
    for i in reversed(range(len(uvs))):
        if uvs[i].name != uvs[keep].name and len(uvs) > 1 and not uvs[i].active_render: uvs.remove(uvs[i])
# textures as JPEG
for im in bpy.data.images:
    if im.size[0] == 0 or im.type != 'IMAGE': continue
    p = os.path.join(WORK, 'jpg', im.name.replace(':', '_') + '.jpg'); os.makedirs(os.path.dirname(p), exist_ok=True)
    im.filepath_raw = p; im.file_format = 'JPEG'; bpy.context.scene.render.image_settings.quality = 88
    try: im.save()
    except Exception as e: print('img', im.name, e)
# turn to face +X
bpy.ops.object.select_all(action='DESELECT')
arm.rotation_euler.z += math.radians(90)
for o in [arm] + meshes: o.select_set(True)
vl.objects.active = arm
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
# one mesh
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
vl.objects.active = meshes[0]; bpy.ops.object.join()
body = vl.objects.active; body.name = WHO
me = body.data
for ca in list(me.color_attributes): me.color_attributes.remove(ca)
for a in [a.name for a in me.attributes if not a.name.startswith('.') and a.domain in ('POINT', 'CORNER', 'FACE') and a.name not in ('position', 'sharp_face', 'material_index') and a.data_type != 'FLOAT2']:
    me.attributes.remove(me.attributes[a])
for pg in me.polygons: pg.use_smooth = True
# one material per kind: lash.001 -> lash, wood.003 -> wood
for sl in body.material_slots:
    if sl.material and '.' in sl.material.name:
        base = bpy.data.materials.get(sl.material.name.split('.')[0])
        if base: sl.material = base
bpy.ops.object.material_slot_remove_unused()
print('joined', len(body.data.vertices), 'verts', len(body.data.polygons), 'faces', len(body.material_slots), 'materials')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=False, export_skins=True, export_def_bones=False,
                          export_image_format='JPEG', export_image_quality=88, export_yup=True, export_apply=False)
print('exported', OUT, os.path.getsize(OUT))
