# The family car (racing-green estate, no badges) built from the Nano Banana reference sheet.
# Everything is laid out in the GAME's car space (three.js: +Z forward, +Y up, X across, metres) and converted to
# Blender axes on the way in, so the GLB drops straight into src/world/car.ts.
# usage: python make_car.py -- out.glb [--render]
import sys, os, math
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]; RENDER = '--render' in args
HERE = os.path.dirname(os.path.abspath(__file__)); WORK = HERE + '/work'; os.makedirs(WORK, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; C = scene.collection

def B(x, y, z): return Vector((x, -z, y))          # game (x, y, z) -> Blender
def G(v): return (v.x, v.z, -v.y)                    # Blender -> game

# ------------------------------------------------------------------ dimensions shared with car.ts
L2 = 2.43; W = 1.82; HW = W / 2
ZWS = 1.1; ZBOOT = -1.78; DOOR_F = -0.1; DOOR_R = -1.02; DOOR_FF = 0.95
ARCH_R = 0.44; ARCH_Y = 0.34; WHEEL_Z = 1.42

def interp(pts, z):
    pts = sorted(pts)
    if z <= pts[0][0]: return pts[0][1]
    for (a, ya), (b, yb) in zip(pts, pts[1:]):
        if z <= b: t = (z - a) / (b - a); return ya + (yb - ya) * t
    return pts[-1][1]

YBOT = [(-2.43, 0.5), (-2.40, 0.36), (-2.33, 0.27), (-2.22, 0.235), (2.26, 0.235), (2.37, 0.28), (2.425, 0.36), (2.43, 0.42)]
YTOP = [(-2.43, 0.72), (-2.40, 0.88), (-2.36, 0.97), (-2.31, 1.0), (-2.0, 1.0), (-1.5, 1.0), (-0.5, 0.995), (0.5, 0.99), (ZWS, 0.975),
        (1.25, 0.955), (1.5, 0.925), (1.9, 0.865), (2.15, 0.82), (2.3, 0.785), (2.38, 0.755), (2.415, 0.71), (2.43, 0.62)]
def hwz(z):
    n = 8.0 if z > 0 else 11.0
    t = min(0.99999, abs(z) / L2)
    return HW * (1 - t ** n) ** (1 / n)

# ------------------------------------------------------------------ helpers
def new_obj(name, bm, mats):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); C.objects.link(o)
    for m in mats: o.data.materials.append(MAT[m])
    return o

def mat(name, col, rough=0.5, metal=0.0, emit=None, clear=0.0, alpha=1.0, trans=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*col, 1); bs.inputs['Roughness'].default_value = rough; bs.inputs['Metallic'].default_value = metal
    if clear: bs.inputs['Coat Weight'].default_value = clear; bs.inputs['Coat Roughness'].default_value = 0.04
    if emit: bs.inputs['Emission Color'].default_value = (*emit, 1); bs.inputs['Emission Strength'].default_value = 0.6
    if trans: bs.inputs['Transmission Weight'].default_value = trans
    if alpha < 1: bs.inputs['Alpha'].default_value = alpha
    return m
lin = lambda c: tuple(x ** 2.2 for x in c)
MAT = {
    'paint': mat('paint', lin((0.11, 0.3, 0.19)), 0.32, 0.35, clear=1.0),
    'plastic': mat('plastic', lin((0.2, 0.2, 0.21)), 0.62),
    'black': mat('black', lin((0.06, 0.06, 0.07)), 0.55),
    'trim': mat('trim', lin((0.23, 0.2, 0.18)), 0.8),
    'chrome': mat('chrome', (0.9, 0.9, 0.92), 0.08, 1.0),
    'glass': mat('glass', lin((0.12, 0.16, 0.17)), 0.02, 0.0, alpha=0.45, trans=0.0),
    'lens': mat('lens', lin((0.93, 0.93, 0.9)), 0.05, 0.2, emit=lin((1.0, 0.95, 0.82))),
    'tail': mat('tail', lin((0.7, 0.05, 0.06)), 0.12, emit=lin((0.5, 0.03, 0.04))),
    'amber': mat('amber', lin((0.95, 0.55, 0.1)), 0.15, emit=lin((0.6, 0.3, 0.02))),
    'rubber': mat('rubber', lin((0.07, 0.07, 0.075)), 0.9),
    'alloy': mat('alloy', lin((0.75, 0.76, 0.78)), 0.28, 0.9),
    'disc': mat('disc', lin((0.35, 0.34, 0.33)), 0.45, 0.8),
    'mirror': mat('mirror', (0.8, 0.85, 0.9), 0.03, 1.0),
    'plate_f': mat('plate_f', lin((0.96, 0.95, 0.9)), 0.4),
    'plate_r': mat('plate_r', lin((0.95, 0.78, 0.2)), 0.4),
}
try: MAT['glass'].surface_render_method = 'BLENDED'
except Exception: pass

def apply_bool(o, cutter, op='DIFFERENCE'):
    md = o.modifiers.new('b', 'BOOLEAN'); md.object = cutter; md.operation = op; md.solver = 'EXACT'
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='b')

def box(name, x0, x1, y0, y1, z0, z1):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        x = x0 if v.co.x < 0 else x1; y = y0 if v.co.z < 0 else y1; z = z0 if -v.co.y < 0 else z1
        v.co = B(x, y, z)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); C.objects.link(o); return o

def cyl_x(name, x0, x1, y, z, r, seg=64):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=abs(x1 - x0))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=B((x0 + x1) / 2, y, z))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); C.objects.link(o); return o

def kill(*os_):
    for o in os_: bpy.data.objects.remove(o, do_unlink=True)

def tube(name, pts, r, m, seg=8, closed=False):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts): p.co = (*B(*q), 1)
    sp.use_cyclic_u = closed
    o = bpy.data.objects.new(name, cu); C.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH')
    o = bpy.context.view_layer.objects.active; o.select_set(False); o.name = name
    o.data.materials.append(MAT[m]); return o

# ------------------------------------------------------------------ lower body: a loft of cross-sections along the car
RING = [(0.0, 0.0, 0), (0.6, 0.0, 0), (0.88, 0.0, 0), (0.94, 0.05, 0), (0.975, 0.14, 0), (0.993, 0.3, 0), (1.0, 0.5, 0), (0.998, 0.66, 0),
        (0.99, 0.8, 0), (0.975, 0.9, 0), (0.95, 0.965, 0), (0.9, 0.99, 1), (0.8, 1.0, 1), (0.6, 1.0, 1), (0.35, 1.0, 1), (0.0, 1.0, 1)]
def stations(n=150):
    out = []
    for i in range(n + 1):
        u = -1 + 2 * i / n
        out.append(L2 * math.sin(u * math.pi / 2) * 0.99995)
    return out
def body_ring(z):
    yb, yt = interp(YBOT, z), interp(YTOP, z); w = hwz(z)
    crown = 0.025 if z > ZWS else (0.012 if z < -2.3 else 0.0)
    half = []
    for fx, fy, top in RING:
        y = yb + fy * (yt - yb) + (crown * (1 - fx ** 2) if top else 0)
        # the shoulder: a crisp line just under the beltline, as on the reference
        half.append((fx * w, y))
    pts = [(-x, y) for x, y in reversed(half[1:])] + half[:-1] + [(x, y) for x, y in []]
    # full ring: bottom centre -> right side (x>0) -> top centre -> left side -> back to the start
    ring = [(x, y) for x, y in half] + [(-x, y) for x, y in reversed(half[1:-1])]
    return ring

zs = stations()
bm = bmesh.new(); rows = []
for z in zs:
    rows.append([bm.verts.new(B(x, y, z)) for x, y in body_ring(z)])
n = len(rows[0])
for a, b in zip(rows, rows[1:]):
    for k in range(n):
        bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
for row, flip in ((rows[0], True), (rows[-1], False)):
    c = bm.verts.new(sum((v.co for v in row), Vector()) / len(row))
    for k in range(n):
        f = (row[k], row[(k + 1) % n], c); bm.faces.new(f[::-1] if not flip else f)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
body = new_obj('body', bm, ['paint'])

# wheel arches
for z in (WHEEL_Z, -WHEEL_Z):
    for s in (1, -1):
        cu = cyl_x('arch', s * (HW - 0.34), s * (HW + 0.3), ARCH_Y, z, ARCH_R); apply_bool(body, cu); kill(cu)
# hollow cabin (side skins 5 cm, floor at 0.27)
cab = box('cab', -HW + 0.05, HW - 0.05, 0.27, 1.4, ZBOOT, ZWS); apply_bool(body, cab); kill(cab)
# shut lines: 4 mm grooves, 1.5 cm deep
for s in (1, -1):
    for zc in (DOOR_FF, DOOR_F, DOOR_R):
        g = box('g', s * (HW - 0.015) if s > 0 else -HW - 0.2, HW + 0.2 if s > 0 else -(HW - 0.015), 0.3, 1.02, zc - 0.002, zc + 0.002); apply_bool(body, g); kill(g)
    g = box('g', s * (HW - 0.015) if s > 0 else -HW - 0.2, HW + 0.2 if s > 0 else -(HW - 0.015), 0.33, 0.334, DOOR_R, DOOR_FF); apply_bool(body, g); kill(g)
    # bonnet edge along the wing tops
    g = box('g', s * (HW - 0.075) - 0.002, s * (HW - 0.075) + 0.002, 0.7, 1.1, ZWS - 0.02, 2.3); apply_bool(body, g); kill(g)
g = box('g', -HW, HW, 0.9, 1.1, ZWS - 0.024, ZWS - 0.02); apply_bool(body, g); kill(g)
g = box('g', -HW + 0.08, HW - 0.08, 0.74, 0.745, 2.0, 2.6); apply_bool(body, g); kill(g)      # bonnet's front edge over the grille
# tailgate: down both sides of the rear and across above the bumper
for s in (1, -1):
    g = box('g', s * 0.66 - 0.002, s * 0.66 + 0.002, 0.47, 1.05, -2.6, -2.1); apply_bool(body, g); kill(g)
g = box('g', -0.66, 0.66, 0.468, 0.472, -2.6, -2.2); apply_bool(body, g); kill(g)

# the rear right door: cut out, with a 4 mm gap all round
door_cut = box('dc', -HW - 0.3, -HW + 0.07, 0.334, 1.02, DOOR_R, DOOR_F)
door = body.copy(); door.data = body.data.copy(); C.objects.link(door); door.name = 'door_rr'
apply_bool(door, door_cut, 'INTERSECT')
gap = box('gap', -HW - 0.3, -HW + 0.07, 0.33, 1.03, DOOR_R - 0.002, DOOR_F + 0.002); apply_bool(body, gap); kill(gap, door_cut)

# ------------------------------------------------------------------ materials by place: sills/bumper bottoms in grey cladding, arch flares, inner skins
def classify(o, flare=True):
    me = o.data
    names = [m.name if m else 'paint' for m in me.materials]
    for i, m in enumerate(me.materials):
        if m is None: me.materials[i] = MAT['paint']
    for k in ('plastic', 'black', 'trim'):
        if k not in names: me.materials.append(MAT[k]); names.append(k)
    I = {k: names.index(k) for k in names}
    for pg in me.polygons:
        c = Vector(G(pg.center)); x, y, z = c
        nrm = Vector(G(pg.normal))
        d_arch = min(math.hypot(z - zc, y - ARCH_Y) for zc in (WHEEL_Z, -WHEEL_Z))
        if abs(x) < HW - 0.035 and d_arch < ARCH_R + 0.01 and y > 0.2: pg.material_index = I['black']; continue     # arch liner
        if abs(x) < HW - 0.045 and ZBOOT < z < ZWS and 0.27 < y < 1.2: pg.material_index = I['trim']; continue     # inside the cabin
        if y < 0.37:
            pg.material_index = I['plastic']
for o in (body, door):
    bm_ = bmesh.new(); bm_.from_mesh(o.data)
    bmesh.ops.bisect_plane(bm_, geom=bm_.verts[:] + bm_.edges[:] + bm_.faces[:], dist=1e-5, plane_co=B(0, 0.37, 0), plane_no=Vector((0, 0, 1)))
    bm_.to_mesh(o.data); bm_.free()
    classify(o)
# arch flares: grey plastic bands round each arch, standing proud of the body
def flare(zc, sgn):
    bm_ = bmesh.new(); rows_ = []
    A0, A1 = math.radians(-8), math.radians(188)
    for i in range(41):
        a = A0 + (A1 - A0) * i / 40
        c, sn = math.cos(a), math.sin(a)
        prof = [(ARCH_R - 0.004, HW - 0.03), (ARCH_R - 0.002, HW + 0.012), (ARCH_R + 0.03, HW + 0.02), (ARCH_R + 0.065, HW + 0.008), (ARCH_R + 0.072, HW - 0.01)]
        row = []
        for r, x in prof:
            z = zc + r * c; y = ARCH_Y + r * sn
            xx = min(x, hwz(z) + (x - HW))
            row.append(bm_.verts.new(B(sgn * xx, y, z)))
        rows_.append(row)
    for a_, b_ in zip(rows_, rows_[1:]):
        for k in range(4):
            f = (a_[k], b_[k], b_[k + 1], a_[k + 1]); bm_.faces.new(f if sgn > 0 else f[::-1])
    bm_.normal_update()
    for f in bm_.faces:
        c = f.calc_center_median(); x, y, z = G(c)
        out = B(x, y, z) - B(0, ARCH_Y, zc)        # away from the axle, and outwards
        if f.normal.dot(out) < 0: f.normal_flip()
    return new_obj('flare', bm_, ['plastic'])
flares = [flare(zc, sg) for zc in (WHEEL_Z, -WHEEL_Z) for sg in (1, -1)]

# ------------------------------------------------------------------ glasshouse: belt to roof, windscreen and tailgate glass, as one loft
GLASS = [(ZWS, 0.975), (0.9, 1.1), (0.62, 1.32), (0.3, 1.5), (0.1, 1.545), (-1.0, 1.56), (-1.95, 1.555), (-2.12, 1.52), (-2.22, 1.42), (-2.31, 1.0)]
def gring(z):
    yb = interp(YTOP, z) - 0.004; yt = max(yb, interp(GLASS, z)); h = yt - yb
    wb = hwz(z) - 0.035; wr = wb - 0.15 * min(1.0, h / 0.5); crown = 0.035 * min(1.0, h / 0.4)
    half = [(wb, yb), (wb - 0.035 * h / 0.55, yb + 0.35 * h), (wr + 0.045, yt - 0.09 * min(1, h / .3)), (wr + 0.012, yt - 0.03 * min(1, h / .3)),
            (wr - 0.02, yt), (wr * 0.7, yt + crown * 0.55), (wr * 0.35, yt + crown * 0.9), (0.0, yt + crown)]
    return half
SIDE = (0, 1, 2)   # ring segments 0-1, 1-2 are the side window; 2-3, 3-4 the roof edge; beyond: roof / screen
gz = [ZWS - (ZWS + 2.31) * (i / 120) for i in range(121)]
bm = bmesh.new(); rows = []
for z in gz:
    half = gring(z)
    ring = [(-x, y) for x, y in reversed(half[1:])] + half      # left belt ... top centre ... right belt
    rows.append([bm.verts.new(B(x, y, z)) for x, y in ring])
nr = len(rows[0]); nh = len(gring(0))
for a, b in zip(rows, rows[1:]):
    for k in range(nr - 1): bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
bm.normal_update()
for f in bm.faces:      # outward: away from the car's long axis at roof height
    c = f.calc_center_median(); x, y, z = G(c)
    if f.normal.dot(c - B(0, 1.0, z)) < 0: f.normal_flip()
gh = new_obj('glasshouse', bm, ['paint', 'glass', 'black'])
# which part of the ring each face is: k counts from the left belt
for pg in gh.data.polygons:
    c = Vector(G(pg.center)); x, y, z = c
    vs = [Vector(G(gh.data.vertices[i].co)) for i in pg.vertices]
    k = None
    # index along the ring from the polygon's vertex order
    pg.material_index = 0
    side_band = abs(x) > hwz(z) - 0.2 and y < interp(GLASS, z) - 0.035
    if side_band:
        in_win = (DOOR_F + 0.045 < z < 0.98) or (DOOR_R + 0.045 < z < DOOR_F - 0.045) or (-1.93 < z < DOOR_R - 0.045)
        if abs(z - DOOR_F) < 0.045 or abs(z - DOOR_R) < 0.045: pg.material_index = 2
        elif in_win and y > interp(YTOP, z) + 0.025: pg.material_index = 1
        elif in_win: pg.material_index = 2
    else:
        if (z > 0.27 or z < -2.13) and abs(x) < hwz(z) - 0.2: pg.material_index = 1     # windscreen, tailgate glass
gh.data.update()
# the door's window goes with the door
bpy.context.view_layer.objects.active = gh; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
for pg in gh.data.polygons:
    x, y, z = G(pg.center); pg.select = x < -0.3 and DOOR_R + 0.04 < z < DOOR_F - 0.04 and y < interp(GLASS, z) - 0.035
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
dwin = [o for o in bpy.context.selected_objects if o != gh][0]; dwin.name = 'door_win'

# ------------------------------------------------------------------ BVH of the shell, for laying lamps and trim onto its surface
def bvh_of(objs):
    bm = bmesh.new()
    for o in objs:
        t = bmesh.new(); t.from_mesh(o.data); t.transform(o.matrix_world); me = bpy.data.meshes.new('t'); t.to_mesh(me); t.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    return BVHTree.FromBMesh(bm)
SH = bvh_of([body, gh, door, dwin])

def decal(name, outline, m, axis, lift=0.004, res=0.012, thick=0.0, depth=None):
    depth = depth or (1.75 if axis[1] == 'z' else 2.3)
    """A flat shape (in the plane across `axis`) dropped onto the shell along that axis, then lifted off it."""
    # fill the outline with a grid so it bends with the surface
    bm = bmesh.new()
    vs = [bm.verts.new((p[0], p[1], 0)) for p in outline]
    bm.faces.new(vs)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(4):
        long = [e for e in bm.edges if e.calc_length() > res]
        if not long: break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    for v in bm.verts:
        a, b = v.co.x, v.co.y
        if axis == '+z': o_, d = B(a, b, 4.0), B(0, 0, -1)
        elif axis == '-z': o_, d = B(a, b, -4.0), B(0, 0, 1)
        elif axis == '+x': o_, d = B(3.0, b, a), B(-1, 0, 0)
        else: o_, d = B(-3.0, b, a), B(1, 0, 0)
        hit, nrm, _, _ = SH.ray_cast(o_, d)
        if hit is None or (hit - o_).length > depth:
            q = o_ + d * depth; hit, nrm, _, _ = SH.find_nearest(q)
            if hit is None: v.co = q; continue
        v.co = hit + nrm * lift
    bm.normal_update()
    for f in bm.faces:
        if f.normal.dot(-d) < 0: f.normal_flip()
    o = new_obj(name, bm, [m])
    if thick:
        sd = o.modifiers.new('s', 'SOLIDIFY'); sd.thickness = thick; sd.offset = 1
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s')
    return o

def rrect(cx, cy, w, h, r, n=6):
    pts = []
    for (sx, sy, a0) in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        ox, oy = cx + sx * (w / 2 - r), cy + sy * (h / 2 - r)
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); pts.append((ox + r * math.cos(a), oy + r * math.sin(a)))
    return pts
def ring_outline(pts, inset):
    c = Vector((sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)))
    return [tuple(c + (Vector(p) - c) * inset) for p in pts]
parts = []
# ---- front: grille, headlamps with an amber strip, lower intake, fog lamps, plate
gr = rrect(0, 0.628, 0.6, 0.235, 0.05)
parts.append(decal('grille', gr, 'black', '+z', 0.003))
gf = decal('gfr', gr, 'black', '+z', 0.012)    # only its outline is used: a chrome tube round the grille
gpts = [G(v.co) for v in gf.data.vertices][:len(gr)]
kill(gf)
parts.append(tube('grille_frame', [tuple(p) for p in gpts], 0.013, 'chrome', closed=True))
# egg-crate: thin dark-chrome bars both ways inside the frame
for i in range(5):
    y = 0.545 + i * 0.041
    parts.append(decal('gbar', rrect(0, y, 0.55, 0.007, 0.003, 2), 'plastic', '+z', 0.007, res=0.02))
for i in range(9):
    x = -0.24 + i * 0.06
    parts.append(decal('gvbar', rrect(x, 0.628, 0.007, 0.2, 0.003, 2), 'plastic', '+z', 0.007, res=0.02))
for s_ in (1, -1):
    hl = [(s_ * 0.335, 0.735), (s_ * 0.6, 0.752), (s_ * 0.79, 0.735), (s_ * 0.885, 0.69), (s_ * 0.89, 0.63), (s_ * 0.8, 0.6), (s_ * 0.55, 0.585), (s_ * 0.35, 0.605), (s_ * 0.32, 0.67)]
    parts.append(decal('lamp', hl, 'chrome', '+z', 0.005))
    hp = decal('lampr', hl, 'black', '+z', 0.012); lp = [tuple(G(v.co)) for v in hp.data.vertices][:len(hl)]; kill(hp)
    parts.append(tube('lamp_rim', lp, 0.006, 'black', closed=True))
    for cx, cy, rr in ((0.47, 0.665, 0.058), (0.66, 0.67, 0.04)):
        circ = lambda r_: [(s_ * cx + r_ * math.cos(a * math.pi / 10), cy + r_ * math.sin(a * math.pi / 10)) for a in range(20)]
        parts.append(decal('projb', circ(rr), 'chrome', '+z', 0.009, res=0.01))
        parts.append(decal('projl', circ(rr * 0.62), 'black', '+z', 0.011, res=0.01))
        parts.append(decal('projc', circ(rr * 0.4), 'lens', '+z', 0.0125, res=0.01))
    am = [(s_ * 0.79, 0.715), (s_ * 0.87, 0.685), (s_ * 0.875, 0.645), (s_ * 0.8, 0.665)]
    parts.append(decal('amber', am, 'amber', '+z', 0.01, res=0.01))
    fog = [(s_ * 0.66 + 0.05 * math.cos(a * math.pi / 8), 0.36 + 0.035 * math.sin(a * math.pi / 8)) for a in range(16)]
    parts.append(decal('fogr', ring_outline(fog, 1.3), 'black', '+z', 0.004))
    parts.append(decal('fog', fog, 'lens', '+z', 0.007))
parts.append(decal('intake', rrect(0, 0.33, 0.95, 0.09, 0.03), 'black', '+z', 0.004))
for i in range(3): parts.append(decal('ibar', rrect(0, 0.305 + i * 0.025, 0.9, 0.008, 0.003, 2), 'plastic', '+z', 0.006, res=0.02))
pf = decal('plate_f', rrect(0, 0.43, 0.52, 0.11, 0.01, 2), 'plate_f', '+z', 0.008, res=0.03); parts.append(pf)
# ---- rear: tall lamps up the corners, reversing lamps, plate, handle, bumper strip, exhaust
for s in (1, -1):
    tl = [(s * 0.68, 0.6), (s * 0.68, 0.98), (s * 0.66, 1.3), (s * 0.7, 1.38), (s * 0.76, 1.33), (s * 0.82, 1.0), (s * 0.86, 0.62)]
    parts.append(decal('tail', tl, 'tail', '-z', 0.006))
    rv = [(s * 0.7, 0.66), (s * 0.7, 0.75), (s * 0.84, 0.75), (s * 0.85, 0.66)]
    parts.append(decal('rev', rv, 'lens', '-z', 0.008, res=0.01))
    am = [(s * 0.7, 0.79), (s * 0.7, 0.86), (s * 0.83, 0.86), (s * 0.835, 0.79)]
    parts.append(decal('ramb', am, 'amber', '-z', 0.008, res=0.01))
pr = decal('plate_r', rrect(0, 0.62, 0.52, 0.11, 0.01, 2)[::-1], 'plate_r', '-z', 0.008, res=0.03); parts.append(pr)
parts.append(decal('prec', rrect(0, 0.62, 0.6, 0.17, 0.03)[::-1], 'black', '-z', 0.004))
parts.append(decal('rhandle', rrect(0, 0.71, 0.36, 0.03, 0.012)[::-1], 'chrome', '-z', 0.008, res=0.02))
parts.append(decal('rstrip', rrect(0, 0.4, 1.5, 0.03, 0.012)[::-1], 'black', '-z', 0.006, res=0.03))
parts.append(tube('exhaust', [(0.55, 0.25, -2.25), (0.55, 0.25, -2.47)], 0.035, 'chrome'))
# ---- sides: chrome window line, door handles, repeaters, fuel cap, rubbing strip
for s in (1, -1):
    xb = lambda z: s * (hwz(z) - 0.03)
    belt = [(xb(z), interp(YTOP, z) + 0.006, z) for z in [0.98 - i * 0.04 for i in range(int((0.98 + 1.93) / 0.04) + 1)]]
    parts.append(tube('beltchrome', belt, 0.007, 'chrome'))
    topl = []
    for z in [0.95 - i * 0.04 for i in range(int((0.95 + 1.92) / 0.04) + 1)]:
        half = gring(z); topl.append((s * (half[2][0] + 0.004), half[2][1] + 0.012, z))
    parts.append(tube('topchrome', topl, 0.006, 'chrome'))
    for zc in (DOOR_FF - 0.32, DOOR_F - 0.3):
        hd = [(zc - 0.075, 0.855), (zc + 0.075, 0.855), (zc + 0.075, 0.885), (zc - 0.075, 0.885)]
        ax = '+x' if s > 0 else '-x'
        o = decal('handle', [(z, y) for z, y in (hd if s < 0 else hd[::-1])], 'paint', ax, 0.0, res=0.02, thick=0.022)
        if s < 0 and zc < 0: o.name = 'door_handle'
        parts.append(o)
    rp = [(1.86, 0.8), (1.92, 0.8), (1.92, 0.82), (1.86, 0.82)]
    parts.append(decal('rep', rp if s < 0 else rp[::-1], 'amber', '+x' if s > 0 else '-x', 0.005, res=0.01))
fc = [(-1.95 + 0.07 * math.cos(a * math.pi / 10), 0.82 + 0.07 * math.sin(a * math.pi / 10)) for a in range(20)]
parts.append(decal('fuel', fc[::-1], 'black', '+x', 0.002))
parts.append(decal('fuelc', ring_outline(fc, 0.92)[::-1], 'paint', '+x', 0.004))
# ---- mirrors: a cap on a black foot
for s in (1, -1):
    bmm = bmesh.new(); bmesh.ops.create_uvsphere(bmm, u_segments=24, v_segments=12, radius=1)
    for v in bmm.verts:
        x, y, z = v.co.x, v.co.z, -v.co.y      # unit sphere in game axes
        z = z * 0.06 + (0.035 if z > 0 else 0.01 * z)
        x = x * 0.115; y = y * 0.07
        if z < 0: z *= 0.6
        v.co = B(s * (HW + 0.13) + x, 1.05 + y, 0.84 + z)
    mo = new_obj('mirror', bmm, ['paint'])
    parts.append(mo)
    parts.append(box('mfoot', s * HW - 0.02 if s > 0 else -HW - 0.06, s * HW + 0.06 if s > 0 else -HW + 0.02, 0.99, 1.03, 0.82, 0.92))
    parts[-1].data.materials.append(MAT['black'])
    gl = box('mglass', s * (HW + 0.03) if s > 0 else -(HW + 0.23), s * (HW + 0.23) if s > 0 else -(HW + 0.03), 1.0, 1.1, 0.79, 0.795)
    gl.data.materials.append(MAT['mirror']); parts.append(gl)
# ---- roof rails, wipers, aerial
for s in (1, -1):
    xr = s * 0.6
    rail = [(xr, 1.585 + 0.035 * math.sin(math.pi * i / 20) + 0.02, 0.15 - 2.2 * i / 20) for i in range(21)]
    parts.append(tube('rail', rail, 0.017, 'black'))
    for z in (0.12, -2.03): parts.append(box('foot', xr - 0.025, xr + 0.025, 1.55, 1.61, z - 0.06, z + 0.06)); parts[-1].data.materials.append(MAT['black'])
for x0 in (-0.5, 0.18):
    parts.append(tube('wiper', [(x0, 0.995, ZWS - 0.06), (x0 + 0.46, 1.06, ZWS - 0.2)], 0.008, 'black'))
parts.append(tube('rwiper', [(0.0, 1.06, -2.29), (0.38, 1.18, -2.26)], 0.007, 'black'))
parts.append(tube('aerial', [(0.0, 1.57, -1.9), (0.0, 1.66, -2.0)], 0.006, 'black'))
# ---- scuttle panel
parts.append(decal('scuttle', rrect(0, 0, 1.6, 0.1, 0.02), 'plastic', '+z', 0.003) if False else box('scuttle', -0.8, 0.8, 0.975, 0.99, ZWS - 0.12, ZWS - 0.02))
parts[-1].data.materials.append(MAT['plastic'])

# ------------------------------------------------------------------ wheel: tyre with sidewall bulge and tread, split five-spoke alloy, brake
def make_wheel():
    objs = []
    # tyre: lathe around X
    prof = [(0.215, -0.1), (0.23, -0.112), (0.29, -0.118), (0.325, -0.108), (0.338, -0.088), (0.342, -0.06), (0.343, 0.0), (0.342, 0.06), (0.338, 0.088), (0.325, 0.108), (0.29, 0.118), (0.23, 0.112), (0.215, 0.1)]
    bmw = bmesh.new(); SEG = 96; rows = []
    for i in range(SEG):
        a = 2 * math.pi * i / SEG; row = []
        for j, (r, xx) in enumerate(prof):
            rr = r
            if 4 <= j <= 8:   # tread: blocks and three grooves
                blk = 0.0035 if (i % 3 == 0) else 0.0
                grv = 0.004 if j in (5, 7) else 0.0
                rr = r - blk - grv
            row.append(bmw.verts.new(B(xx, rr * math.cos(a), rr * math.sin(a))))
        rows.append(row)
    for i in range(SEG):
        a, b = rows[i], rows[(i + 1) % SEG]
        for j in range(len(prof) - 1): bmw.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    bmesh.ops.recalc_face_normals(bmw, faces=bmw.faces)
    t = new_obj('tyre', bmw, ['rubber']); objs.append(t)
    # rim barrel and lip
    bmw = bmesh.new(); rows = []
    rp = [(0.205, 0.105), (0.218, 0.1), (0.218, 0.085), (0.2, 0.07), (0.195, -0.09), (0.215, -0.1)]
    for i in range(64):
        a = 2 * math.pi * i / 64; rows.append([bmw.verts.new(B(xx, r * math.cos(a), r * math.sin(a))) for r, xx in rp])
    for i in range(64):
        a, b = rows[i], rows[(i + 1) % 64]
        for j in range(len(rp) - 1): bmw.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    objs.append(new_obj('rim', bmw, ['alloy']))
    # face: dished disc with five split spokes cut out as windows
    bmw = bmesh.new()
    face_r = 0.2
    holes = []
    for k in range(5):
        a0 = 2 * math.pi * k / 5
        for half in (-1, 1):   # each spoke is split down the middle; windows between spoke pairs
            pass
    # build as spokes instead: hub + 10 tapered bars + outer ring
    def spoke(a, w0, w1):
        r0, r1 = 0.055, 0.198
        pts = [(r0, -w0), (r1, -w1), (r1, w1), (r0, w0)]
        vs = []
        for r, w in pts:
            y = r * math.cos(a) - w * math.sin(a); z = r * math.sin(a) + w * math.cos(a)
            dish = 0.085 - 0.03 * (r - r0) / (r1 - r0)
            vs.append((dish, y, z))
        return vs
    for k in range(5):
        a = 2 * math.pi * k / 5 + math.pi / 2
        for d in (-0.075, 0.075):
            q = spoke(a + d, 0.014, 0.02)
            top = [bmw.verts.new(B(x, y, z)) for x, y, z in q]
            bot = [bmw.verts.new(B(x - 0.022, y, z)) for x, y, z in q]
            bmw.faces.new(top); bmw.faces.new(bot[::-1])
            for i in range(4): bmw.faces.new((top[i], bot[i], bot[(i + 1) % 4], top[(i + 1) % 4]))
    sp = new_obj('spokes', bmw, ['alloy']); objs.append(sp)
    bv = sp.modifiers.new('bv', 'BEVEL'); bv.width = 0.004; bv.segments = 2
    bpy.context.view_layer.objects.active = sp; bpy.ops.object.modifier_apply(modifier='bv')
    hub = cyl_x('hub', 0.05, 0.095, 0, 0, 0.062, 32); hub.data.materials.append(MAT['alloy']); objs.append(hub)
    cap = cyl_x('cap', 0.09, 0.1, 0, 0, 0.032, 24); cap.data.materials.append(MAT['black']); objs.append(cap)
    for k in range(5):
        a = 2 * math.pi * k / 5 + math.pi / 2 + math.pi / 5
        nt = cyl_x('nut', 0.09, 0.102, 0.045 * math.cos(a), 0.045 * math.sin(a), 0.009, 6); nt.data.materials.append(MAT['chrome']); objs.append(nt)
    lip = bmesh.new(); bmesh.ops.create_circle(lip, segments=64, radius=0.2)
    o = new_obj('lipring', lip, ['alloy']); o.rotation_euler = (0, math.pi / 2, 0); o.location = B(0.085, 0, 0)
    sd = o.modifiers.new('sk', 'SKIN')
    kill(o)
    ring = tube('lip', [(0.07, 0.2 * math.cos(2 * math.pi * i / 64), 0.2 * math.sin(2 * math.pi * i / 64)) for i in range(64)], 0.009, 'alloy', closed=True)
    # tube() maps (x, y, z) game -> Blender, our wheel points are (x, y, z) in game space already
    objs.append(ring)
    disc = cyl_x('disc', -0.02, 0.0, 0, 0, 0.165, 40); disc.data.materials.append(MAT['disc']); objs.append(disc)
    cal = box('caliper', -0.03, 0.03, 0.06, 0.16, -0.06, 0.06); cal.data.materials.append(MAT['plastic']); objs.append(cal)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); w = bpy.context.view_layer.objects.active; w.name = 'wheel'
    bpy.ops.object.select_all(action='DESELECT')
    return w
wheel = make_wheel()   # built at the origin, outer face towards +X (the car's left); car.ts mirrors it for the right

# ------------------------------------------------------------------ assemble: static shell, the door, the wheel
def join(name, objs):
    ok = []
    for o in objs:
        try: o.name; ok.append(o)
        except ReferenceError: print('gone part')
    objs = ok
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name
    bpy.ops.object.select_all(action='DESELECT'); return o
dh = [p for p in parts if p.name.startswith('door_handle')]
others = [p for p in parts if p not in dh]
shell = join('car_body', [body, gh] + flares + others)
doorj = join('car_door', [door, dwin] + dh)
for o in (shell, doorj, wheel):
    for pg in o.data.polygons: pg.use_smooth = True
    if hasattr(o.data, 'set_sharp_from_angle'): o.data.set_sharp_from_angle(angle=math.radians(40))
# merge duplicate materials (from the per-part material lists)
for o in (shell, doorj, wheel):
    for sl in o.material_slots:
        if sl.material and '.' in sl.material.name and bpy.data.materials.get(sl.material.name.split('.')[0]): sl.material = bpy.data.materials[sl.material.name.split('.')[0]]
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.material_slot_remove_unused(); o.select_set(False)
print('car', len(shell.data.vertices), 'door', len(doorj.data.vertices), 'wheel', len(wheel.data.vertices))
bpy.ops.wm.save_as_mainfile(filepath=WORK + '/car.blend')

bpy.ops.object.select_all(action='DESELECT')
for o in (shell, doorj, wheel): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_materials='EXPORT')
print('exported', OUT, os.path.getsize(OUT))

# ------------------------------------------------------------------ render a sheet like the reference (3/4 front, side, rear, front)
if RENDER:
    for z in (WHEEL_Z, -WHEEL_Z):
        for s in (1, -1):
            w2 = wheel.copy(); C.objects.link(w2); w2.location = B(s * (HW - 0.13), 0.34, z)
            if s < 0: w2.scale.x = -1
    wheel.hide_render = True
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 48; scene.cycles.device = 'CPU'
    scene.view_settings.view_transform = 'Standard'
    wd = bpy.data.worlds.new('w'); scene.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (0.85, 0.87, 0.9, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    fl = bpy.data.meshes.new('floor'); bmf = bmesh.new(); bmesh.ops.create_grid(bmf, x_segments=1, y_segments=1, size=30); bmf.to_mesh(fl); fo = bpy.data.objects.new('floor', fl); C.objects.link(fo)
    fm = mat('floor', (0.82, 0.83, 0.85), 0.8); fl.materials.append(fm)
    for loc, e in (((4, -6, 7), 3.0), ((-6, 4, 5), 1.2)):
        ld = bpy.data.lights.new('l', 'SUN'); ld.energy = e; ld.angle = 0.3; lo = bpy.data.objects.new('l', ld); C.objects.link(lo)
        lo.rotation_euler = (Vector(loc).to_track_quat('Z', 'Y')).to_euler()
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); C.objects.link(cam); scene.camera = cam; cam.data.lens = 50
    scene.render.resolution_x, scene.render.resolution_y = 672, 378
    views = {'q': B(5.2, 1.6, 6.4), 'side': B(-9.6, 0.9, 0.0), 'rear': B(0, 1.2, -8.2), 'front': B(0, 1.2, 8.2)}
    from PIL import Image
    shots = []
    for k, p in views.items():
        cam.location = p; tgt = B(0, 0.75, 0)
        cam.rotation_euler = (tgt - p).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = WORK + '/r_%s.png' % k; bpy.ops.render.render(write_still=True); shots.append(scene.render.filepath)
    sheet = Image.new('RGB', (1344, 756))
    for i, f in enumerate(shots): sheet.paste(Image.open(f).convert('RGB'), ((i % 2) * 672, (i // 2) * 378))
    sheet.save(WORK + '/sheet.jpg', quality=88); print('sheet', WORK + '/sheet.jpg')
