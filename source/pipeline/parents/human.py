# Build a MakeHuman (CC0 base mesh + macro targets) adult in Blender with the Mixamo rig and weights.
# Library module: from human import build_human
import bpy, bmesh, gzip, json, math, os
from mathutils import Vector
D = '/tmp/mpfb2/src/mpfb/data'

def parse_obj():
    vs, vts, faces, groups = [], [], [], {}
    g = None
    for ln in open(D + '/3dobjs/base.obj'):
        if ln.startswith('v '): vs.append([float(x) for x in ln.split()[1:4]])
        elif ln.startswith('vt '): vts.append([float(x) for x in ln.split()[1:3]])
        elif ln.startswith('g '): g = ln.split()[1]
        elif ln.startswith('f '):
            idx = [p.split('/') for p in ln.split()[1:]]
            faces.append(([int(p[0]) - 1 for p in idx], [int(p[1]) - 1 if len(p) > 1 and p[1] else -1 for p in idx], g))
    return vs, vts, faces

def target(path, w, vs):
    if w == 0: return
    with gzip.open(D + '/targets/' + path, 'rt') as f:
        for ln in f:
            p = ln.split()
            if len(p) == 4 and p[0].isdigit():
                i = int(p[0]); vs[i][0] += w * float(p[1]); vs[i][1] += w * float(p[2]); vs[i][2] += w * float(p[3])

def macro(vs, gender, age_years, muscle, weight, african=1.0, height=0.5):
    """MakeHuman macro sliders. gender 0 female..1 male, muscle/weight/height 0..1 (0.5 average)."""
    G = {'female': 1 - gender, 'male': gender}
    a = 0.5 + 0.5 * (age_years - 25) / 65 if age_years >= 25 else 0.1875 + (age_years - 11) / 14 * 0.3125
    A = {'young': 1 - (a - 0.5) * 2, 'old': (a - 0.5) * 2} if a >= 0.5 else {'child': 1 - (a - 0.1875) / 0.3125, 'young': (a - 0.1875) / 0.3125}
    def tri(v):  # min/average/max
        return {'minX': max(0, 1 - v * 2), 'averageX': 1 - abs(v - 0.5) * 2, 'maxX': max(0, v * 2 - 1)}
    M = {k.replace('X', 'muscle'): w for k, w in tri(muscle).items()}
    W = {k.replace('X', 'weight'): w for k, w in tri(weight).items()}
    H = {'minheight': max(0, 1 - height * 2), 'maxheight': max(0, height * 2 - 1)}
    md = 'macrodetails/'
    for g, gw in G.items():
        for ag, aw in A.items():
            target(f'{md}african-{g}-{ag}.target.gz', gw * aw * african, vs)
            target(f'{md}caucasian-{g}-{ag}.target.gz', gw * aw * (1 - african), vs)
            for m, mw in M.items():
                for wt, ww in W.items():
                    target(f'{md}universal-{g}-{ag}-{m}-{wt}.target.gz', gw * aw * mw * ww, vs)
                    for h, hw in H.items():
                        p = f'{md}height/{g}-{ag}-{m}-{wt}-{h}.target.gz'
                        if os.path.exists(D + '/targets/' + p): target(p, gw * aw * mw * ww * hw, vs)

def build_human(name, gender, age, muscle, weight, african=1.0, height=0.5, extra=()):
    vs, vts, faces = parse_obj()
    macro(vs, gender, age, muscle, weight, african, height)
    for path, w in extra: target(path, w, vs)
    # MakeHuman: Y up, decimetres. Blender: Z up, metres, facing -Y (MakeHuman faces +Z)
    P = [Vector((v[0] * 0.1, -v[2] * 0.1, v[1] * 0.1)) for v in vs]
    body_idx = set(i for f in faces if f[2] == 'body' for i in f[0])
    zmin = min(P[i].z for i in body_idx)
    for p in P: p.z -= zmin
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in P], [], [f[0] for f in faces])
    uv = me.uv_layers.new(name='UVMap')
    li = 0
    for fi, f in enumerate(faces):
        for k, t in enumerate(f[1]):
            uv.data[li].uv = vts[t] if t >= 0 else (0, 0); li += 1
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    # face groups as vertex groups (helpers, joints)
    gv = {}
    for f in faces: gv.setdefault(f[2], set()).update(f[0])
    for g, ids in gv.items(): ob.vertex_groups.new(name='g:' + g).add(list(ids), 1.0, 'REPLACE')
    # rig
    rig = json.load(open(D + '/rigs/standard/rig.mixamo.json'))['bones']
    wts = json.load(open(D + '/rigs/standard/weights.mixamo.json'))['weights']
    def pos(spec):
        if spec['strategy'] == 'CUBE':
            ids = gv.get(spec['cube_name'])
            if ids: return sum((P[i] for i in ids), Vector()) / len(ids)
        if spec.get('vertex_indices'):
            ids = spec['vertex_indices']; return sum((P[i] for i in ids), Vector()) / len(ids)
        d = spec['default_position']; return Vector((d[0], d[1], d[2]))
    ad = bpy.data.armatures.new(name + '_rig'); arm = bpy.data.objects.new(name + '_rig', ad)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for bn, b in rig.items():
        eb = ad.edit_bones.new(bn); eb.head = pos(b['head']); eb.tail = pos(b['tail']); eb.roll = b.get('roll', 0)
    for bn, b in rig.items():
        if b.get('parent'): ad.edit_bones[bn].parent = ad.edit_bones[b['parent']]; ad.edit_bones[bn].use_connect = b.get('use_connect', False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for bn, lst in wts.items():
        vg = ob.vertex_groups.new(name=bn)
        for i, w in lst: vg.add([i], w, 'REPLACE')
    ob.parent = arm
    md = ob.modifiers.new('Armature', 'ARMATURE'); md.object = arm
    return ob, arm, P, gv
