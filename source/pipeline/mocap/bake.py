"""Bake the Muse Video 2.0 pose captures onto a kid's Mixamo-style rig in Blender and export a GLB with clips.

usage: /opt/bpyenv/bin/python bake.py -- in.glb out.glb [--rerig]

Every bone is turned from its own rest frame to the frame the captured body segment makes (a primary direction
plus a hinge or side axis), so the same capture works on any of the three kids whatever their proportions.
"""
import sys, os, math
import numpy as np
import bpy
from mathutils import Matrix, Vector, Quaternion
sys.path.insert(0, os.path.dirname(__file__))
import mocap as M

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
RERIG = '--rerig' in argv
HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 48

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
scene.render.fps = FPS
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name.lower().startswith('icosphere'):
        bpy.data.objects.remove(o, do_unlink=True)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
mesh = next(o for o in bpy.data.objects if o.type == 'MESH')
P = 'mixamorig:'
B = {b.name[len(P):]: b for b in arm.data.bones if b.name.startswith(P)}
PB = {k: arm.pose.bones[P + k] for k in B}

# ------------------------------------------------------------------------------------------------ optional re-rig
if RERIG:
    # Fresh skin weights on the same skeleton (bone names kept, so the game and the clips still match).
    # Tripo meshes are open and full of seams, which bone heat can't solve, so heat-weight a closed voxel copy
    # of the body and copy its weights back onto the real mesh, nearest surface point first.
    vl = bpy.context.view_layer
    for o in bpy.data.objects: o.select_set(False)
    proxy = mesh.copy(); proxy.data = mesh.data.copy(); scene.collection.objects.link(proxy)
    for md in list(proxy.modifiers): proxy.modifiers.remove(md)
    for vg in list(proxy.vertex_groups): proxy.vertex_groups.remove(vg)
    proxy.parent = None; proxy.matrix_world = mesh.matrix_world.copy()
    rm = proxy.modifiers.new('vox', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = float(os.environ.get('VOX', '0.006')); rm.adaptivity = 0.0
    vl.objects.active = proxy; proxy.select_set(True)
    bpy.ops.object.modifier_apply(modifier='vox')
    print('proxy verts', len(proxy.data.vertices))
    proxy.select_set(True); arm.select_set(True); vl.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    print('proxy groups', len(proxy.vertex_groups), 'weighted verts', sum(1 for v in proxy.data.vertices if len(v.groups)))
    # copy onto the real mesh
    for vg in list(mesh.vertex_groups): mesh.vertex_groups.remove(vg)
    for g in proxy.vertex_groups: mesh.vertex_groups.new(name=g.name)
    for o in bpy.data.objects: o.select_set(False)
    dt = mesh.modifiers.new('dt', 'DATA_TRANSFER'); dt.object = proxy; dt.use_vert_data = True
    dt.data_types_verts = {'VGROUP_WEIGHTS'}; dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
    # the transfer has to run before the armature
    while mesh.modifiers.find('dt') > 0: 
        vl.objects.active = mesh; bpy.ops.object.modifier_move_up(modifier='dt')
    vl.objects.active = mesh; mesh.select_set(True)
    bpy.ops.object.modifier_apply(modifier='dt')
    bpy.data.objects.remove(proxy, do_unlink=True)
    print('rerig: real mesh weighted verts', sum(1 for v in mesh.data.vertices if len(v.groups)), 'of', len(mesh.data.vertices))

# ------------------------------------------------------------------------------------------------ rest data
AW = arm.matrix_world.copy()  # armature object transform (glTF import may rotate it)


def head(k): return B[k].head_local.copy()


def rest_rot(k): return B[k].matrix_local.to_3x3().normalized()


up = Vector((0, 0, 1))
# the kids face +X in Blender, left is +Y
FWD = Vector((1, 0, 0)); LEFT = Vector((0, 1, 0))


def frame(p, s):
    p = Vector(p).normalized(); z = p.cross(Vector(s)).normalized(); y = z.cross(p)
    return Matrix((p, y, z)).transposed()  # columns


def hingeR(a, b, fallback):
    h = Vector(a).cross(Vector(b))
    return h if h.length > 1e-4 else Vector(fallback)


R = {}  # rest segment frames
hipsW = head('Hips'); chestW = head('Neck')
R['pelvis'] = frame(chestW - hipsW, head('LeftUpLeg') - head('RightUpLeg'))
R['chest'] = frame(chestW - hipsW, head('LeftArm') - head('RightArm'))
_S0 = M.to_body(M.smooth(M.load(os.path.join(HERE, 'sneak.json'))[0], 1.0), 0, 24)
_hf = ((_S0[:, M.NOSE] - (_S0[:, M.LEAR] + _S0[:, M.REAR]) / 2)).mean(0)
R['head'] = frame(Vector((_hf[0], 0, _hf[2])), LEFT)  # a level head looks along the captured nose line
for side, S in (('L', 'Left'), ('R', 'Right')):
    up_a = head(S + 'ForeArm') - head(S + 'Arm'); fo_a = head(S + 'Hand') - head(S + 'ForeArm')
    hA = up_a.cross(FWD).normalized()  # as if the forearm bent forwards
    R[side + 'arm'] = frame(up_a, hA); R[side + 'fore'] = frame(fo_a, hA)
    if S + 'HandMiddle1' in B:
        hd = head(S + 'HandMiddle1') - head(S + 'Hand')
        R[side + 'hand'] = frame(hd, head(S + 'HandIndex1') - head(S + 'HandPinky1'))
    else:  # no finger bones (Higgsfield auto-rig): the hand bone's own line, palm facing the body
        hd = B[S + 'Hand'].tail_local - head(S + 'Hand')
        R[side + 'hand'] = frame(hd, FWD if side == 'L' else -FWD)
    th = head(S + 'Leg') - head(S + 'UpLeg'); sh = head(S + 'Foot') - head(S + 'Leg')
    hL = th.cross(-FWD).normalized()  # as if the shin bent backwards
    R[side + 'thigh'] = frame(th, hL); R[side + 'shin'] = frame(sh, hL)
    R[side + 'foot'] = frame(head(S + 'ToeBase') - head(S + 'Foot'), hL)
REST_HIP_H = hipsW.z - min(head('LeftToeBase').z, head('RightToeBase').z, head('LeftFoot').z)
REST_LEG = (head('LeftUpLeg') - head('LeftLeg')).length + (head('LeftLeg') - head('LeftFoot')).length

BONE_OF = {  # which segment drives which bone; spine bones blend pelvis -> chest
    'Hips': ('pelvis', None), 'Spine': ('pelvis', 'chest', 0.4), 'Spine1': ('pelvis', 'chest', 0.75), 'Spine2': ('chest', None),
    'LeftShoulder': ('chest', None), 'RightShoulder': ('chest', None),
    'Neck': ('chest', 'head', 0.45), 'Head': ('head', None),
    'LeftArm': ('Larm', None), 'LeftForeArm': ('Lfore', None), 'LeftHand': ('Lhand', None),
    'RightArm': ('Rarm', None), 'RightForeArm': ('Rfore', None), 'RightHand': ('Rhand', None),
    'LeftUpLeg': ('Lthigh', None), 'LeftLeg': ('Lshin', None), 'LeftFoot': ('Lfoot', None),
    'RightUpLeg': ('Rthigh', None), 'RightLeg': ('Rshin', None), 'RightFoot': ('Rfoot', None),
}
ORDER = [k for k in B]  # armature order is parent-first
DRIVEN = [k for k in ORDER if k in BONE_OF]


# ------------------------------------------------------------------------------------------------ capture -> frames
def seg_frames(Q, prev):
    """Target segment frames for one captured frame Q (33,3) in body space (+X forward, +Y left, Z up)."""
    v = lambda i: Vector(Q[i])
    mh = (v(M.LHIP) + v(M.RHIP)) / 2; ms = (v(M.LSH) + v(M.RSH)) / 2
    F = {}
    F['pelvis'] = frame(ms - mh, v(M.LHIP) - v(M.RHIP))
    F['chest'] = frame(ms - mh, v(M.LSH) - v(M.RSH))
    me = (v(M.LEAR) + v(M.REAR)) / 2
    hf = v(M.NOSE) - me; hf = hf - hf.project(v(M.LEAR) - v(M.REAR))
    F['head'] = frame(hf, v(M.LEAR) - v(M.REAR))
    chest_fwd = (v(M.LSH) - v(M.RSH)).cross(ms - mh).normalized()
    pel_fwd = (v(M.LHIP) - v(M.RHIP)).cross(ms - mh).normalized()
    for side, (SH, EL, WR, IX, PI, HP, KN, AN, HE, TO) in (
            ('L', (M.LSH, M.LEL, M.LWR, M.LIX, M.LPI, M.LHIP, M.LKN, M.LAN, M.LHEEL, M.LTOE)),
            ('R', (M.RSH, M.REL, M.RWR, M.RIX, M.RPI, M.RHIP, M.RKN, M.RAN, M.RHEEL, M.RTOE))):
        ua = v(EL) - v(SH); fa = v(WR) - v(EL)
        h = ua.cross(fa); w = min(1.0, h.length / (ua.length * fa.length * 0.25 + 1e-9))
        fb = ua.cross(chest_fwd).normalized()
        hA = (h.normalized() * w + fb * (1 - w)) if h.length > 1e-6 else fb
        if prev and hA.dot(prev[side + 'hA']) < -0.3: hA = prev[side + 'hA']
        F[side + 'arm'] = frame(ua, hA); F[side + 'fore'] = frame(fa, hA); F[side + 'hA'] = hA
        F[side + 'hand'] = frame((v(IX) + v(PI)) / 2 - v(WR), v(IX) - v(PI))
        th = v(KN) - v(HP); sh = v(AN) - v(KN)
        h = th.cross(sh); w = min(1.0, h.length / (th.length * sh.length * 0.2 + 1e-9))
        fb = th.cross(-pel_fwd).normalized()
        hL = (h.normalized() * w + fb * (1 - w)) if h.length > 1e-6 else fb
        if hL.dot(fb) < 0: hL = fb  # knees don't bend forwards
        F[side + 'thigh'] = frame(th, hL); F[side + 'shin'] = frame(sh, hL)
        foot = v(TO) - v(HE) * 0.5 - v(AN) * 0.5
        F[side + 'foot'] = frame(foot, hL)
    return F


def delta(F, seg): return F[seg] @ R[seg].transposed()


def slerpM(a, b, t): return a.to_quaternion().slerp(b.to_quaternion(), t).to_matrix()


def pose_frame(F, hip_off):
    """Pose matrices (armature space) for every driven bone, then matrix_basis per bone."""
    Mpose = {}
    out = {}
    for k in ORDER:
        b = B[k]
        if k in BONE_OF:
            spec = BONE_OF[k]
            D = delta(F, spec[0]) if spec[1] is None else slerpM(delta(F, spec[0]), delta(F, spec[1]), spec[2])
            Rw = D @ rest_rot(k)
        else:
            Rw = None
        if b.parent is None:
            T = Matrix.Translation(b.head_local + Vector(hip_off)) @ Rw.to_4x4()
            basis = b.matrix_local.inverted() @ T
        else:
            pm = Mpose[b.parent.name[len(P):]]
            rest_rel = b.parent.matrix_local.inverted() @ b.matrix_local
            if Rw is None:
                basis = Matrix.Identity(4)
            else:
                cur = (pm @ rest_rel).to_3x3()
                basis = (cur.inverted() @ Rw).to_4x4()
            T = pm @ rest_rel @ basis
        Mpose[k] = T
        out[k] = basis
    return out


# ------------------------------------------------------------------------------------------------ clips
def lm(name, sigma=1.1):
    Pp, V, fps = M.load(os.path.join(HERE, name + '.json'))
    return M.smooth(Pp, sigma)


def flatten_legs(Q):
    """Side-on video: depth of the legs and arms is guesswork, keep each leg under its hip and arms by the body."""
    Q = Q.copy()
    for HP, pts in ((M.LHIP, (M.LKN, M.LAN, M.LHEEL, M.LTOE)), (M.RHIP, (M.RKN, M.RAN, M.RHEEL, M.RTOE))):
        for i in pts: Q[:, i, 1] = Q[:, HP, 1] * 1.05
    for SH, pts in ((M.LSH, (M.LEL, M.LWR, M.LIX, M.LPI)), (M.RSH, (M.REL, M.RWR, M.RIX, M.RPI))):
        for i in pts: Q[:, i, 1] = Q[:, SH, 1] * 0.92 + (Q[:, i, 1] - Q[:, SH, 1]) * 0.25
    return Q


def cycle(Pp, cuts, n):
    """Average several gait cycles (each resampled to n samples) into one seamless loop."""
    acc = []
    for a, b in zip(cuts[:-1], cuts[1:]):
        t = np.linspace(a, b, n, endpoint=False)
        i0 = np.floor(t).astype(int); f = (t - i0)[:, None, None]
        acc.append(Pp[i0] * (1 - f) + Pp[np.minimum(i0 + 1, len(Pp) - 1)] * f)
    return np.mean(acc, 0)


def loopfade(Q, k):
    """Blend the last k frames into the first ones so a held loop has no pop."""
    Q = Q.copy(); n = len(Q)
    for j in range(k):
        w = (j + 1) / (k + 1)
        Q[n - k + j] = Q[n - k + j] * (1 - w) + Q[j] * w
    return Q


def hip_height(Q):
    feet = Q[:, [M.LHEEL, M.RHEEL, M.LTOE, M.RTOE, M.LAN, M.RAN], 2]
    mh = (Q[:, M.LHIP, 2] + Q[:, M.RHIP, 2]) / 2
    return mh - feet.min(1)


def plant_root(Q):
    """Horizontal root motion from the planted foot: whichever foot is lowest stays put on the floor."""
    n = len(Q); root = np.zeros((n, 2))
    feet = {0: (M.LAN, M.LHEEL, M.LTOE), 1: (M.RAN, M.RHEEL, M.RTOE)}
    fh = lambda t, s: Q[t, list(feet[s]), 2].min()
    fp = lambda t, s: Q[t, list(feet[s]), :2].mean(0)
    sup = 0 if fh(0, 0) < fh(0, 1) else 1
    anchor = fp(0, sup)
    for t in range(n):
        o = 1 - sup
        if fh(t, o) < fh(t, sup) - 0.025:  # the other foot is now clearly the lower one: it takes the weight
            root[t] = anchor - fp(t, sup) if t == 0 else root[t - 1]
            sup = o; anchor = root[t] + fp(t, sup)
        root[t] = anchor - fp(t, sup)
    root -= root[0]
    # smooth
    k = np.exp(-0.5 * (np.arange(-4, 5) / 2.0) ** 2); k /= k.sum()
    pad = np.concatenate([np.repeat(root[:1], 4, 0), root, np.repeat(root[-1:], 4, 0)])
    return np.stack([np.convolve(pad[:, i], k, 'valid') for i in range(2)], 1)


def bake(name, Q, src_fps, loop=False, roots=None, standing=None):
    """Key one action from body-space frames Q at src_fps."""
    act = bpy.data.actions.new(name)
    arm.animation_data_create(); arm.animation_data.action = act
    leg_lm = np.mean(np.linalg.norm(Q[:, M.LHIP] - Q[:, M.LKN], axis=1) + np.linalg.norm(Q[:, M.LKN] - Q[:, M.LAN], axis=1))
    ratio = REST_LEG / leg_lm
    hh = hip_height(Q)
    stand = standing if standing is not None else float(np.percentile(hh, 90))
    prev = None
    step = FPS / src_fps
    for i in range(len(Q)):
        F = seg_frames(Q[i], prev); prev = F
        dz = (hh[i] - stand) * ratio
        ox, oy = (roots[i] * ratio) if roots is not None else (0.0, 0.0)
        basis = pose_frame(F, (ox, oy, dz))
        f = 1 + i * step
        for k in DRIVEN:
            pb = PB[k]
            pb.rotation_mode = 'QUATERNION'
            q = basis[k].to_quaternion()
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=f, group=k)
            if k == 'Hips':
                pb.location = basis[k].to_translation()
                pb.keyframe_insert('location', frame=f, group=k)
    if loop:  # repeat the first key at the end so the loop closes
        f = 1 + len(Q) * step
        F = seg_frames(Q[0], None)
        dz = (hh[0] - stand) * ratio
        basis = pose_frame(F, (0, 0, dz))
        for k in DRIVEN:
            PB[k].rotation_quaternion = basis[k].to_quaternion(); PB[k].keyframe_insert('rotation_quaternion', frame=f, group=k)
            if k == 'Hips': PB[k].location = basis[k].to_translation(); PB[k].keyframe_insert('location', frame=f, group=k)
    track = arm.animation_data.nla_tracks.new(); track.name = name
    st = track.strips.new(name, 1, act); st.name = name
    arm.animation_data.action = None
    print('baked', name, len(Q), 'frames @', src_fps)
    return act


def fix_signs(act):
    """Quaternion keys flipping hemisphere make the exporter's linear blend spin the long way round."""
    try:
        curves = act.fcurves
    except AttributeError:
        curves = [fc for layer in act.layers for strip in layer.strips for bag in strip.channelbags for fc in bag.fcurves]
    groups = {}
    for fc in curves:
        if fc.data_path.endswith('rotation_quaternion'): groups.setdefault(fc.data_path, [None] * 4)[fc.array_index] = fc
    for path, fcs in groups.items():
        if None in fcs: continue
        n = len(fcs[0].keyframe_points)
        prev = None
        for i in range(n):
            q = np.array([fc.keyframe_points[i].co[1] for fc in fcs])
            if prev is not None and np.dot(q, prev) < 0:
                q = -q
                for j, fc in enumerate(fcs): fc.keyframe_points[i].co[1] = q[j]
            prev = q
        for fc in fcs: fc.update()


# walk / run: averaged cycles from the side-on tracking shot
W = lm('walkrun', 1.0)
Wb = M.to_body(W, 0, len(W))
STAND = float(np.median(hip_height(Wb[0:40])))
walkQ = flatten_legs(cycle(Wb, [95, 122, 148, 174, 199, 226], 52))
runQ = flatten_legs(cycle(Wb, [239, 252, 264, 276, 288, 300, 312, 324, 336, 349, 361, 373], 24))
clips = []
clips.append(('walk', walkQ, 48, True, None, STAND))
clips.append(('run', runQ, 48 * 1.0, True, None, STAND))
# a 12-frame run cycle at 24 fps = 0.51 s: 24 samples at 48 fps keeps that length

F = lm('fight', 0.9)
FS = lambda a, b: M.to_body(F, int(a * 24), int(b * 24))
FIGHT_STAND = float(np.median(hip_height(M.to_body(F, 0, 12))))
guard = FS(1.5, 3.75)
clips.append(('guard', loopfade(guard, 10), 24, True, None, FIGHT_STAND))
for nm, a, b in (('jab', 3.75, 5.0), ('cross', 5.75, 7.0), ('hook', 8.0, 9.25), ('uppercut', 9.75, 11.0),
                 ('kick', 12.0, 13.5), ('block', 13.5, 15.6), ('hit', 16.0, 17.9)):
    Q = FS(a, b)
    clips.append((nm, Q, 24, False, plant_root(Q), FIGHT_STAND))

def upright(Q):
    """Stand a standing clip up straight: the capture leans forward from the ankles (the actor was about to sneak).
    Turn every frame about the mid-ankle so the average ankle-to-shoulder line is vertical."""
    Q = Q.copy()
    an = (Q[:, M.LAN] + Q[:, M.RAN]) / 2; sh = (Q[:, M.LSH] + Q[:, M.RSH]) / 2
    v = (sh - an).mean(0); th = np.arctan2(v[0], v[2])
    c, s = np.cos(-th), np.sin(-th)
    Ry = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    for i in range(len(Q)): Q[i] = (Q[i] - an[i]) @ Ry.T + an[i]
    print('upright: took off %.1f deg of lean' % np.degrees(th))
    return Q


S = lm('sneak', 1.1)
SS = lambda a, b: M.to_body(S, int(a * 24), int(b * 24))
SNEAK_STAND = float(np.median(hip_height(SS(0, 1))))
clips.append(('idle', loopfade(upright(SS(0.5, 4.6)), 16), 24, True, None, SNEAK_STAND))
Sb = M.to_body(S, 150, 260)
sneakQ = cycle(Sb, [177 - 150, 222 - 150], 90)
clips.append(('sneak', sneakQ, 48, True, None, SNEAK_STAND))
clips.append(('pockets', upright(SS(11.0, 12.75)), 24, False, None, SNEAK_STAND))
clips.append(('wave', upright(SS(12.75, 14.9)), 24, False, None, SNEAK_STAND))

for nm, Q, fps, loop, roots, stand in clips:
    act = bake(nm, Q, fps, loop, roots, stand)
    fix_signs(act)

# rest the armature in its bind pose for export
for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = Quaternion(); pb.location = Vector()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS',
                          export_force_sampling=False, export_skins=True, export_def_bones=False,
                          export_optimize_animation_size=True, export_image_format='AUTO', export_yup=True,
                          export_apply=False)
print('exported', OUT)
