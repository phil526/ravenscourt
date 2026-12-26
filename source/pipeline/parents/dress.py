# Clothes, hair, shoes and accessories for the MakeHuman parents. All pieces are skinned: shells are copied from the
# body (they keep its bone weights), rigid bits (glasses, earrings, braids) are weighted to the head or upper body.
import bpy, bmesh, math
from mathutils import Vector

def wsum(o, v, names):
    t = 0.0
    for g in v.groups:
        n = o.vertex_groups[g.group].name
        if any(n.endswith(x) for x in names): t += g.weight
    return t

def shell(src, name, vert_ok, push, face_ok=None):
    """Copy the faces of `src` whose vertices all pass vert_ok into a new object, pushed out along the normals."""
    me = src.data
    ok = [vert_ok(v) for v in me.vertices]
    bm = bmesh.new(); bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    kill = [f for f in bm.faces if not (all(ok[v.index] for v in f.verts) and (face_ok is None or face_ok(f)))]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.normal_update()
    for v in bm.verts: v.co += v.normal * push
    nm = bpy.data.meshes.new(name); bm.to_mesh(nm); bm.free()
    ob = bpy.data.objects.new(name, nm); bpy.context.scene.collection.objects.link(ob)
    ob.parent = src.parent; ob.matrix_world = src.matrix_world.copy()
    for g in src.vertex_groups: ob.vertex_groups.new(name=g.name)
    # vertex groups came across with the mesh data (deform layer), names by index
    md = ob.modifiers.new('Armature', 'ARMATURE'); md.object = src.parent
    return ob

def hide_under(src, covered):
    """Delete the faces of src that sit wholly under clothes (all verts covered), to stop skin poking through."""
    bm = bmesh.new(); bm.from_mesh(src.data); bm.verts.ensure_lookup_table()
    kill = [f for f in bm.faces if all(covered(v.index) for v in f.verts)]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(src.data); bm.free()

def thicken(ob, t):
    s = ob.modifiers.new('solid', 'SOLIDIFY'); s.thickness = t; s.offset = -1; s.use_rim = True
    # put it before the armature
    while ob.modifiers.find('solid') > 0:
        bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_move_up(modifier='solid')
    bpy.context.view_layer.objects.active = ob
    for x in bpy.data.objects: x.select_set(False)
    ob.select_set(True); bpy.ops.object.modifier_apply(modifier='solid')

def smooth(ob, n=1, f=0.5):
    s = ob.modifiers.new('sm', 'SMOOTH'); s.iterations = n; s.factor = f
    while ob.modifiers.find('sm') > 0:
        bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_move_up(modifier='sm')
    for x in bpy.data.objects: x.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='sm')

def rigid(ob, arm, bone):
    ob.parent = arm
    vg = ob.vertex_groups.new(name=bone); vg.add([v.index for v in ob.data.vertices], 1.0, 'REPLACE')
    md = ob.modifiers.new('Armature', 'ARMATURE'); md.object = arm

def tube(name, pts, r, arm=None, bone=None, segs=8):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (p[0], p[1], p[2], 1)
    ob = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(ob)
    for x in bpy.data.objects: x.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.convert(target='MESH')
    ob = bpy.context.view_layer.objects.active
    if arm: rigid(ob, arm, bone)
    return ob

def join(objs, name):
    for x in bpy.data.objects: x.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); objs[0].name = name; return objs[0]

def relax_boundary(ob, iters=12, k=0.6):
    """Straighten the zig-zag edges a shell inherits from the body's quads: each open-edge vertex moves toward the
    middle of its two neighbours along the edge."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table()
    nb = {}
    for e in bm.edges:
        if e.is_boundary:
            a, b = e.verts; nb.setdefault(a.index, []).append(b.index); nb.setdefault(b.index, []).append(a.index)
    for _ in range(iters):
        new = {}
        for i, ns in nb.items():
            if len(ns) != 2: continue
            m = (bm.verts[ns[0]].co + bm.verts[ns[1]].co) / 2
            new[i] = bm.verts[i].co.lerp(m, k)
        for i, c in new.items(): bm.verts[i].co = c
    bm.to_mesh(ob.data); bm.free()
