# Mum and Dad for Ravenscourt, built in Blender from the CC0 MakeHuman base mesh with the Mixamo skeleton, faces painted
# from the Nano Banana reference sheets (projected and baked), clothes, hair and glasses modelled here.
# usage: python make_parent.py -- mum|dad out.glb [--stage face|all]
import sys, os, math, json, subprocess
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector, Matrix
from human import build_human

args = sys.argv[sys.argv.index('--') + 1:]
WHO, OUT = args[0], args[1]
STAGE = args[args.index('--stage') + 1] if '--stage' in args else 'all'
WORK = '/home/user/boarders/blend/parents/work/' + WHO; os.makedirs(WORK, exist_ok=True)
REF = '/mnt/project-files/boarders/art/blender-refs/%s_face.jpg' % WHO
CFG = {
  'dad': dict(gender=1.0, age=45, muscle=0.55, weight=0.66, height=0.55),
  'mum': dict(gender=0.0, age=41, muscle=0.45, weight=0.52, height=0.5),
}[WHO]

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
scene = bpy.context.scene
body, arm, P, gv = build_human(WHO, CFG['gender'], CFG['age'], CFG['muscle'], CFG['weight'], 1.0, CFG['height'])
vl = bpy.context.view_layer

def sel_only(o):
    for x in bpy.data.objects: x.select_set(False)
    o.select_set(True); vl.objects.active = o

def split_group(src, group, name):
    """Move the faces whose vertices are all in face-group `group` into their own object."""
    sel_only(src)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT')
    bm = bmesh.from_edit_mesh(src.data); gi = src.vertex_groups['g:' + group].index
    dl = bm.verts.layers.deform.active
    for f in bm.faces: f.select = all(gi in v[dl] for v in f.verts)
    bmesh.update_edit_mesh(src.data)
    bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    new = [o for o in bpy.context.selected_objects if o is not src][0]; new.name = name; return new

eyeL = split_group(body, 'helper-l-eye', 'eyeL'); eyeR = split_group(body, 'helper-r-eye', 'eyeR')
lashes = [split_group(body, g, 'lash') for g in ('helper-l-eyelashes-1', 'helper-l-eyelashes-2', 'helper-r-eyelashes-1', 'helper-r-eyelashes-2')]
tights = split_group(body, 'helper-tights', 'tights'); bpy.data.objects.remove(tights)
junk = [split_group(body, g, 'junk') for g in [g.name[2:] for g in body.vertex_groups if g.name.startswith('g:') and g.name[2:] not in ('body',) and not g.name[2:].startswith(('helper-l-eye', 'helper-r-eye', 'helper-tights'))]]
for o in junk: bpy.data.objects.remove(o)
# drop loose verts left in the body
sel_only(body); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.delete_loose(); bpy.ops.object.mode_set(mode='OBJECT')
print('body verts', len(body.data.vertices))
_eL = sum((v.co for v in eyeL.data.vertices), Vector()) / len(eyeL.data.vertices)
NECK_CUT = _eL.z - 0.175
sel_only(body); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT')
_bm = bmesh.from_edit_mesh(body.data)
for f in _bm.faces: f.select = all(v.co.z > NECK_CUT for v in f.verts)
bmesh.update_edit_mesh(body.data); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
head = [o for o in bpy.context.selected_objects if o is not body][0]; head.name = 'head'
print('head verts', len(head.data.vertices))
def head_uv(o, zlo, zhi):
    """Front half of the head: a flat front projection (no folds, so the nose and lips can't overlap the cheeks),
    on the left 70% of the texture. Back half: a cylinder on the right 30% (it's under the hair)."""
    me = o.data; uv = me.uv_layers['UVMap']
    for poly in me.polygons:
        front = poly.center.y < -0.03
        us = []
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            us.append(math.atan2(co.x, co.y) / (2 * math.pi) + 0.5)
        if max(us) - min(us) > 0.5: us = [u + 1 if u < 0.5 else u for u in us]
        for k, li in enumerate(poly.loop_indices):
            co = me.vertices[me.loops[li].vertex_index].co; v = (co.z - zlo) / (zhi - zlo)
            if front: uv.data[li].uv = (0.35 + co.x / 0.26 * 0.66, v)
            else: uv.data[li].uv = (0.71 + 0.28 * min(1, max(0, us[k])), v)
head_uv(head, NECK_CUT - 0.005, max(v.co.z for v in head.data.vertices) + 0.005)
# eyes: a flat front projection of each eyeball fills its own small texture
def front_uv(o):
    me = o.data; uv = me.uv_layers['UVMap']; xs = [v.co.x for v in me.vertices]; zs = [v.co.z for v in me.vertices]
    cx, cz, r = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2, max(max(xs) - min(xs), max(zs) - min(zs)) / 2
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv = (0.5 + (co.x - cx) / (2 * r), 0.5 + (co.z - cz) / (2 * r))
front_uv(eyeL); front_uv(eyeR)

# ------------------------------------------------------------------ landmarks of the mesh face (render + MediaPipe)
def bbox(o):
    ps = [o.matrix_world @ v.co for v in o.data.vertices]
    return Vector((min(p.x for p in ps), min(p.y for p in ps), min(p.z for p in ps))), Vector((max(p.x for p in ps), max(p.y for p in ps), max(p.z for p in ps)))
lo, hi = bbox(body); H = hi.z - lo.z
eyes_c = (sum((v.co for v in eyeL.data.vertices), Vector()) / len(eyeL.data.vertices) + sum((v.co for v in eyeR.data.vertices), Vector()) / len(eyeR.data.vertices)) / 2
print('height', H, 'eyes', eyes_c)

def cam_front(center, size, res=1024):
    cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'; cd.ortho_scale = size
    cam = bpy.data.objects.new('cam', cd); scene.collection.objects.link(cam)
    cam.location = (center.x, center.y - 3, center.z); cam.rotation_euler = (math.pi / 2, 0, 0)
    scene.camera = cam; scene.render.resolution_x = res; scene.render.resolution_y = res
    return cam

FACE_SIZE = 0.30
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'SINGLE'
scene.display.shading.single_color = (0.55, 0.36, 0.25)
cam = cam_front(eyes_c + Vector((0, 0, -0.035)), FACE_SIZE)
for o in lashes: o.hide_render = True
scene.render.filepath = WORK + '/mesh_face.png'; bpy.ops.render.render(write_still=True)
# landmarks in the render and in the reference close-up
lmj = subprocess.run(['python3', os.path.dirname(__file__) + '/landmarks.py', WORK + '/mesh_face.png', REF], capture_output=True, text=True)
L = json.loads(lmj.stdout.strip().splitlines()[-1]); print('landmarks', L)
def px2world(p):  # render pixel -> (x, z) on the camera plane
    return Vector((cam.location.x + (p[0] / 1024 - 0.5) * FACE_SIZE, 0, cam.location.z - (p[1] / 1024 - 0.5) * FACE_SIZE))
mesh_pts = [px2world(p) for p in L['mesh']]       # pupil L, pupil R, mouth
ref_pts = L['ref']                                  # same three, pixels in the reference image
import numpy as np
A = np.array([[m.x, m.z, 1] for m in mesh_pts]); B = np.array(ref_pts, dtype=float)
M = np.linalg.solve(A, B)   # world (x, z, 1) -> ref pixel (u, v)
from PIL import Image
RW, RH = Image.open(REF).size

# projection UVs: every body/eye vertex's reference pixel, normalised
def proj_uv(o, name='proj'):
    me = o.data; uv = me.uv_layers.get(name) or me.uv_layers.new(name=name)
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = o.matrix_world @ me.vertices[me.loops[li].vertex_index].co
            u, v = np.array([co.x, co.z, 1]) @ M
            uv.data[li].uv = (u / RW, 1 - v / RH)
    return uv
for o in (head, eyeL, eyeR): proj_uv(o)
json.dump({'M': M.tolist(), 'skin': L['skin'], 'eyes_c': list(eyes_c), 'mouth': list(mesh_pts[2])}, open(WORK + '/face.json', 'w'))

# ------------------------------------------------------------------ paint: bake the face onto the body's own UVs
skin = Vector(L['skin'])
ec = eyes_c; mo = mesh_pts[2]
fc = Vector((0, ec.y, (ec.z + mo.z) / 2 - 0.01)); ry = (ec.z - mo.z) * 1.55; rx = abs(mesh_pts[1].x - mesh_pts[0].x) * 1.08
OV = np.array(L['oval']); OVW = OV[:, 0].max() - OV[:, 0].min()
def oval_depth(px):     # how far inside the reference's face outline, as a fraction of face width (negative outside)
    x, y = px; inside = False; dmin = 1e9; n = len(OV)
    for i in range(n):
        a, b = OV[i], OV[(i + 1) % n]
        if (a[1] > y) != (b[1] > y) and x < a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]): inside = not inside
        ab = b - a; t = max(0.0, min(1.0, float(np.dot(np.array([x, y]) - a, ab) / max(1e-9, np.dot(ab, ab)))))
        dmin = min(dmin, float(np.linalg.norm(np.array([x, y]) - (a + t * ab))))
    return (dmin if inside else -dmin) / OVW
def face_mask(co, n):
    u, v = np.array([co.x, co.z, 1]) @ M
    dpt = oval_depth((u, v))
    m = max(0.0, min(1.0, (dpt - 0.01) / 0.07))
    if co.z > ec.z + 0.02: m = max(m, max(0.0, min(1.0, (dpt + 0.05) / 0.08)))   # forehead runs on under the hair paint
    # no normal test: lips' insides and nostrils share the cylinder UVs with the outside, so they must match it
    front = 1.0 if co.y < fc.y + 0.125 else 0.0   # mouth and nose insides reach far back; the back of the head doesn't
    if abs(co.x) > 0.058: front *= max(0.0, 1 - (abs(co.x) - 0.058) / 0.006)   # never the ears (the photo has background there)
    return m * front
def set_mask(o, fn):
    me = o.data
    ca = me.color_attributes.get('mask') or me.color_attributes.new('mask', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        m = fn(o.matrix_world @ v.co, (o.matrix_world.to_3x3() @ v.normal).normalized()); ca.data[v.index].color = (m, m, m, 1)
set_mask(head, face_mask)
# hair painted on the scalp too, so the hair shell's edge melts into it
HAIRC = tuple(c ** 2.2 for c in ((0.09, 0.07, 0.06) if WHO == 'dad' else (0.16, 0.1, 0.07)))
def hair_paint(co, n):
    x, y, z = co; ez = eyes_c.z
    if abs(x) > 0.062 and ez - 0.07 < z < ez + 0.03 and -0.07 < y < 0.02: return 0.0
    edge = ez + 0.052 if y < -0.075 else ez + 0.025 if y < -0.02 else (ez - 0.095 if WHO == 'dad' else ez - 0.08)
    return max(0.0, min(1.0, (z - edge) / 0.012))
me = head.data; ca = me.color_attributes.new('hairp', 'FLOAT_COLOR', 'POINT')
for v in me.vertices: h = hair_paint(v.co, None); ca.data[v.index].color = (h, h, h, 1)
set_mask(eyeL, lambda co, n: 1.0); set_mask(eyeR, lambda co, n: 1.0)
# the reference's grey studio background must never land on the head: replace it with the sampled skin
def clean_ref():
    import numpy as np
    from scipy import ndimage
    a = np.asarray(Image.open(REF).convert('RGB')).astype(np.int16)
    mx, mn = a.max(2), a.min(2)
    bg = (mn > 175) & (mx - mn < 18)
    lab, n = ndimage.label(bg)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    m = np.isin(lab, list(edge)); m = ndimage.binary_dilation(m, iterations=6)
    sk = np.array([int(255 * c ** (1 / 2.2)) for c in L['skin']], np.int16)
    out = a.copy(); out[m] = sk
    # soften the seam
    soft = ndimage.gaussian_filter(m.astype(np.float32), 8)[..., None]
    out = (a * (1 - soft) + sk * soft).astype(np.uint8)
    Image.fromarray(out).save(WORK + '/ref_clean.jpg', quality=93)
    return WORK + '/ref_clean.jpg'
refimg = bpy.data.images.load(clean_ref())

def bake_mat(name, base_rgb, use_noise=True):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; Lk = nt.links
    for n in list(N): N.remove(n)
    out = N.new('ShaderNodeOutputMaterial'); em = N.new('ShaderNodeEmission')
    tex = N.new('ShaderNodeTexImage'); tex.image = refimg; tex.extension = 'EXTEND'
    uvp = N.new('ShaderNodeUVMap'); uvp.uv_map = 'proj'; Lk.new(uvp.outputs[0], tex.inputs[0])
    att = N.new('ShaderNodeAttribute'); att.attribute_name = 'mask'
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    base = N.new('ShaderNodeRGB'); base.outputs[0].default_value = (*base_rgb, 1)
    col = base.outputs[0]
    if use_noise:
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 60; nz.inputs['Detail'].default_value = 6
        mm = N.new('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; mm.inputs['Factor'].default_value = 0.12
        Lk.new(base.outputs[0], mm.inputs[6]); Lk.new(nz.outputs['Color'], mm.inputs[7]); col = mm.outputs[2]
    Lk.new(att.outputs['Fac'], mix.inputs['Factor']); Lk.new(col, mix.inputs[6]); Lk.new(tex.outputs['Color'], mix.inputs[7])
    hp = N.new('ShaderNodeAttribute'); hp.attribute_name = 'hairp'
    hc = N.new('ShaderNodeRGB'); hc.outputs[0].default_value = (*HAIRC, 1)
    mix2 = N.new('ShaderNodeMix'); mix2.data_type = 'RGBA'
    Lk.new(hp.outputs['Fac'], mix2.inputs['Factor']); Lk.new(mix.outputs[2], mix2.inputs[6]); Lk.new(hc.outputs[0], mix2.inputs[7])
    Lk.new(mix2.outputs[2], em.inputs['Color']); Lk.new(em.outputs[0], out.inputs[0])
    return m, N

def bake(o, size, name, base_rgb, noise=True):
    m, N = bake_mat(name + '_bake', base_rgb, noise)
    o.data.materials.clear(); o.data.materials.append(m)
    img = bpy.data.images.new(name, size, size); img.colorspace_settings.name = 'sRGB'
    t = N.new('ShaderNodeTexImage'); t.image = img; N.active = t
    o.data.uv_layers.active = o.data.uv_layers['UVMap']
    sel_only(o)
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 1; scene.cycles.device = 'CPU'
    scene.render.bake.margin = 8
    bpy.ops.object.bake(type='EMIT')
    img.filepath_raw = WORK + '/' + name + '.png'; img.file_format = 'PNG'; img.save()
    return img
# the skin sampled on the reference cheek is lit; the base tone is a touch lighter than the shadowed sides
SKIN = tuple((c ** 2.2) for c in skin)   # sampled in sRGB; Blender colours are linear
head_img = bake(head, 1024, 'head', SKIN)
eyeL.data.uv_layers.active = eyeL.data.uv_layers['UVMap']
eyeL_img = bake(eyeL, 256, 'eyeL', (0.92, 0.9, 0.88), False); eyeR_img = bake(eyeR, 256, 'eyeR', (0.92, 0.9, 0.88), False)

def final_mat(name, img=None, rgb=(0.5, 0.5, 0.5), rough=0.6, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Roughness'].default_value = rough; bs.inputs['Metallic'].default_value = metal
    if img:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; m.node_tree.links.new(t.outputs[0], bs.inputs['Base Color'])
    else: bs.inputs['Base Color'].default_value = (*rgb, 1)
    return m
for o, img in ((head, head_img), (eyeL, eyeL_img), (eyeR, eyeR_img)):
    o.data.materials.clear(); o.data.materials.append(final_mat(o.name + '_m', img, rough=0.55 if o is head else 0.15))
body.data.materials.clear(); body.data.materials.append(final_mat('skin_m', None, SKIN, 0.55))
for o in lashes:
    o.data.materials.clear(); o.data.materials.append(final_mat('lash', None, (0.02, 0.015, 0.01), 0.8)); o.hide_render = False
bpy.ops.wm.save_as_mainfile(filepath=WORK + '/stage2.blend')
print('stage2 saved')
if STAGE == 'all':
    from outfit import dress
    dress(WHO, body, head, arm, eyes_c, NECK_CUT, WORK)
    bpy.ops.wm.save_as_mainfile(filepath=WORK + '/stage3.blend')

# ------------------------------------------------------------------ check renders
def render_views(tag, views=('front', 'side', 'back', 'face')):
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 24; scene.cycles.use_denoising = False
    world = scene.world or bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.8, 0.8, 0.82, 1); world.node_tree.nodes['Background'].inputs[1].default_value = 0.55
    scene.view_settings.view_transform = 'Standard'
    if 'key' not in bpy.data.objects:
        ld = bpy.data.lights.new('key', 'SUN'); ld.energy = 2.6; k = bpy.data.objects.new('key', ld); scene.collection.objects.link(k)
        k.rotation_euler = (math.radians(55), 0, math.radians(-30))
    lo, hi = bbox(body); lo2, hi2 = bbox(head); hi = Vector((max(hi.x, hi2.x), max(hi.y, hi2.y), max(hi.z, hi2.z))); c = (lo + hi) / 2
    files = []
    for v in views:
        size = FACE_SIZE if v == 'face' else (hi.z - lo.z) * 1.08
        cen = eyes_c + Vector((0, 0, -0.03)) if v == 'face' else c
        cam = cam_front(cen, size, 512 if v != 'face' else 512)
        if v == 'side': cam.location = (cen.x - 3, cen.y, cen.z); cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
        if v == 'back': cam.location = (cen.x, cen.y + 3, cen.z); cam.rotation_euler = (math.pi / 2, 0, math.pi)
        scene.render.resolution_x = 384 if v != 'face' else 512; scene.render.resolution_y = 512
        if v != 'face': cam.data.ortho_scale = size
        f = WORK + f'/{tag}_{v}.png'; scene.render.filepath = f; bpy.ops.render.render(write_still=True); files.append(f)
    from PIL import Image
    ims = [Image.open(f) for f in files]; W = sum(i.width for i in ims)
    S = Image.new('RGB', (W, 512), 'white'); x = 0
    for i in ims: S.paste(i.convert('RGB'), (x, 0)); x += i.width
    S.save(WORK + f'/{tag}_sheet.jpg', quality=88); print('sheet', WORK + f'/{tag}_sheet.jpg')
if STAGE in ('face', 'all'): render_views(STAGE)
