# Dress Mum or Dad: called from make_parent.py with its objects. Builds the shells and accessories, bakes their
# fabric (procedural pattern + ambient occlusion) into small textures, and joins everything into one skinned mesh.
import bpy, bmesh, math, random, os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from dress import wsum, shell, hide_under, thicken, smooth, rigid, tube, join, relax_boundary

def has(o, v, keys):
    """Share of the vertex's bone weight on bones whose names contain any of keys (MakeHuman weights aren't normalised)."""
    t = tot = 0.0
    for g in v.groups:
        n = o.vertex_groups[g.group].name
        if n.startswith('g:'): continue
        tot += g.weight
        if any(k in n for k in keys): t += g.weight
    return t / tot if tot > 0 else 0.0

# ------------------------------------------------------------------------------------------------ fabric bake
def node_tree_for(mat):
    mat.use_nodes = True; nt = mat.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    return nt, nt.nodes, nt.links

def fabric(ob, kind, base, extra=None):
    """Emission material that draws the fabric pattern (in object space, so it's seamless)."""
    m = bpy.data.materials.new(ob.name + '_fab'); nt, N, L = node_tree_for(m)
    out = N.new('ShaderNodeOutputMaterial'); em = N.new('ShaderNodeEmission'); L.new(em.outputs[0], out.inputs[0])
    tc = N.new('ShaderNodeTexCoord'); co = tc.outputs['Object']
    rgb = N.new('ShaderNodeRGB'); rgb.outputs[0].default_value = (*[c ** 2.2 for c in base], 1)   # base given in sRGB
    def mul(a, b, f):
        mm = N.new('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; mm.inputs['Factor'].default_value = f
        L.new(a, mm.inputs[6]); L.new(b, mm.inputs[7]); return mm.outputs[2]
    def mixc(a, b, fac):
        mm = N.new('ShaderNodeMix'); mm.data_type = 'RGBA'
        if isinstance(fac, float): mm.inputs['Factor'].default_value = fac
        else: L.new(fac, mm.inputs['Factor'])
        L.new(a, mm.inputs[6]); L.new(b, mm.inputs[7]); return mm.outputs[2]
    def noise(scale, detail=4):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; L.new(co, n.inputs['Vector']); return n
    def wave(scale, axis='X', distortion=0.0, profile='SIN', bands=True):
        w = N.new('ShaderNodeTexWave'); w.wave_type = 'BANDS' if bands else 'RINGS'; w.bands_direction = axis; w.wave_profile = profile
        w.inputs['Scale'].default_value = scale; w.inputs['Distortion'].default_value = distortion; L.new(co, w.inputs['Vector']); return w
    def ramp(inp, a, b):
        r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = 0; r.inputs['From Max'].default_value = 1
        r.inputs['To Min'].default_value = a; r.inputs['To Max'].default_value = b; L.new(inp, r.inputs['Value']); return r.outputs[0]
    def gray(v):
        c = N.new('ShaderNodeCombineColor'); L.new(v, c.inputs[0]); L.new(v, c.inputs[1]); L.new(v, c.inputs[2]); return c.outputs[0]
    col = rgb.outputs[0]
    att = lambda name: (lambda a: (setattr(a, 'attribute_name', name), a)[1])(N.new('ShaderNodeAttribute')).outputs['Fac']
    if kind == 'knit':          # fine stockinette: little vertical ribs plus fluff
        col = mul(col, gray(ramp(wave(260, 'X').outputs['Fac'], 0.82, 1.0)), 1.0)
        col = mul(col, gray(ramp(noise(140, 8).outputs['Fac'], 0.75, 1.15)), 1.0)
        rib = gray(ramp(wave(170, 'X').outputs['Fac'], 0.62, 1.0))
        col = mixc(col, mul(col, rib, 1.0), att('rib'))
    elif kind == 'cable':       # chunky cream cable knit: braided columns between purl gutters, ribbed bands
        def rot_wave(scale, ang):
            mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, ang, 0); L.new(co, mp.inputs['Vector'])
            w = N.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'X'; w.inputs['Scale'].default_value = scale
            L.new(mp.outputs[0], w.inputs['Vector']); return w.outputs['Fac']
        colmask = ramp(wave(11, 'X').outputs['Fac'], 0.0, 1.0)
        cm = N.new('ShaderNodeMath'); cm.operation = 'GREATER_THAN'; cm.inputs[1].default_value = 0.35; L.new(colmask, cm.inputs[0])
        d1 = rot_wave(55, math.radians(45)); d2 = rot_wave(55, math.radians(-45))
        mx = N.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'; L.new(d1, mx.inputs[0]); L.new(d2, mx.inputs[1])
        braid = gray(ramp(mx.outputs[0], 0.7, 1.08))
        gut = gray(ramp(noise(300, 6).outputs['Fac'], 0.72, 0.92))
        col = mul(col, mixc(gut, braid, cm.outputs[0]), 1.0)
        col = mul(col, gray(ramp(noise(160, 8).outputs['Fac'], 0.85, 1.08)), 1.0)
        rib = gray(ramp(wave(150, 'X').outputs['Fac'], 0.66, 1.0))
        col = mixc(col, mul(rgb.outputs[0], rib, 1.0), att('rib'))
        col = mixc(col, mul(col, gray(ramp(att('pocket'), 1.0, 0.62)), 1.0), att('pocketedge'))
    elif kind == 'denim':
        col = mul(col, gray(ramp(wave(420, 'Z', distortion=0.0).outputs['Fac'], 0.85, 1.05)), 1.0)
        col = mul(col, gray(ramp(noise(90, 10).outputs['Fac'], 0.7, 1.3)), 1.0)
        col = mixc(col, mul(rgb.outputs[0], gray(ramp(noise(6, 2).outputs['Fac'], 1.1, 1.6)), 1.0), att('fade'))
        col = mixc(col, mul(col, gray(ramp(att('seam'), 1.0, 0.55)), 1.0), att('seam'))
    elif kind == 'wool':        # trouser wool with a pressed crease
        col = mul(col, gray(ramp(noise(220, 10).outputs['Fac'], 0.85, 1.12)), 1.0)
        col = mixc(col, mul(col, gray(ramp(att('crease'), 1.0, 1.35)), 1.0), att('crease'))
    elif kind == 'leather':
        col = mul(col, gray(ramp(noise(60, 6).outputs['Fac'], 0.75, 1.15)), 1.0)
        col = mixc(col, rgb.outputs[0] if False else mul(col, gray(ramp(att('sole'), 1.0, 0.25)), 1.0), att('sole'))
    elif kind == 'hair':
        col = mul(col, gray(ramp(noise(320, 12).outputs['Fac'], 0.3, 1.9)), 1.0)
        col = mul(col, gray(ramp(noise(900, 4).outputs['Fac'], 0.5, 1.5)), 1.0)
    elif kind == 'cornrow':     # braids pulled back: grooves running front to back
        g = wave(48, 'X', distortion=0.8, profile='SIN')
        col = mul(col, gray(ramp(g.outputs['Fac'], 0.25, 1.35)), 1.0)
        col = mul(col, gray(ramp(wave(380, 'Y', distortion=3.0).outputs['Fac'], 0.75, 1.15)), 1.0)
    elif kind == 'braid':
        col = mul(col, gray(ramp(wave(300, 'Z', distortion=4.0).outputs['Fac'], 0.45, 1.3)), 1.0)
    elif kind == 'cotton':
        col = mul(col, gray(ramp(noise(200, 6).outputs['Fac'], 0.93, 1.03)), 1.0)
    elif kind == 'tie':
        st = wave(110, 'X', distortion=0.0); col = mul(col, gray(ramp(st.outputs['Fac'], 0.8, 1.1)), 1.0)
    L.new(col, em.inputs['Color'])
    return m

def bake_piece(ob, kind, base, size, rough=0.8, ao=0.85, scene=None, out_dir='/tmp'):
    scene = scene or bpy.context.scene
    for x in bpy.data.objects: x.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    if not ob.data.uv_layers: ob.data.uv_layers.new(name='UVMap')
    while len(ob.data.uv_layers) > 1: ob.data.uv_layers.remove(ob.data.uv_layers[-1])
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.006)
    bpy.ops.object.mode_set(mode='OBJECT')
    m = fabric(ob, kind, base); ob.data.materials.clear(); ob.data.materials.append(m)
    N = m.node_tree.nodes
    col = bpy.data.images.new(ob.name + '_col', size, size); t = N.new('ShaderNodeTexImage'); t.image = col; N.active = t
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 1; scene.render.bake.margin = 4
    bpy.ops.object.bake(type='EMIT')
    a = np.array(col.pixels[:]).reshape(size, size, 4)
    if ao > 0:
        aoi = bpy.data.images.new(ob.name + '_ao', size, size); t.image = aoi
        scene.cycles.samples = 24; bpy.ops.object.bake(type='AO')
        o = np.array(aoi.pixels[:]).reshape(size, size, 4)[..., :1]
        a[..., :3] *= (1 - ao) + ao * o
    col.pixels[:] = a.ravel(); col.filepath_raw = out_dir + '/' + ob.name + '.png'; col.file_format = 'PNG'; col.save()
    fm = bpy.data.materials.new(ob.name + '_m'); fm.use_nodes = True; bs = fm.node_tree.nodes['Principled BSDF']
    tx = fm.node_tree.nodes.new('ShaderNodeTexImage'); tx.image = col; fm.node_tree.links.new(tx.outputs[0], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = rough
    ob.data.materials.clear(); ob.data.materials.append(fm)

def set_attr(ob, name, fn):
    ca = ob.data.color_attributes.get(name) or ob.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    for v in ob.data.vertices:
        f = fn(v); ca.data[v.index].color = (f, f, f, 1)

# ------------------------------------------------------------------------------------------------ dressing
def dress(WHO, body, head, arm, eyes_c, NECK_CUT, work):
    B = lambda n: arm.data.bones['mixamorig:' + n].head_local
    hipsZ, neckZ, ankleZ = B('Hips').z, B('Neck').z, (B('LeftFoot').z + B('RightFoot').z) / 2
    wristX = abs(B('LeftHand').x)
    print('hips', hipsZ, 'neck', neckZ, 'ankle', ankleZ)
    ez = eyes_c.z
    bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    def front_y(x, z):
        hit = bvh.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
        return hit[0].y if hit[0] else -0.12
    pieces = []
    dad = WHO == 'dad'
    HANDS = ('Hand',); NECK = ('Neck', 'Head'); LEGS = ('UpLeg', 'Leg', 'Foot', 'Toe')
    # ---- top
    hem = hipsZ + (0.035 if dad else -0.015)
    vdepth, vw = (0.25, 0.09) if dad else (0.26, 0.1)
    def top_v(v):
        return v.co.z > hem and has(body, v, NECK) < 0.3 and has(body, v, HANDS) < 0.25 and has(body, v, LEGS) < 0.5
    def top_face(f):
        c = f.calc_center_median()
        if c.y < 0 and c.z > neckZ - vdepth * (1 - min(1, abs(c.x) / vw)): return False
        if not dad and c.y < 0 and abs(c.x) < 0.022 and c.z < neckZ - 0.05: return False   # open cardigan
        return True
    top = shell(body, 'top', top_v, 0.016 if not dad else 0.012, top_face); smooth(top, 2, 0.5)
    # knitwear drapes: fill the hollows of the waist and small of the back so it hangs from the chest
    for v in top.data.vertices:
        if has(top, v, ('Arm', 'Hand')) > 0.4: continue
        if v.co.z < hipsZ + 0.3:
            d = Vector((v.co.x, v.co.y - 0.0, 0)); r = d.length
            want = (0.17 if dad else 0.155) * (1 if v.co.y < 0 else 0.92)
            k = min(1, (hipsZ + 0.3 - v.co.z) / 0.15)
            if r > 1e-4 and abs(v.co.x) < 0.2 and r < want: v.co += d.normalized() * (want - r) * k * 0.6
    set_attr(top, 'rib', lambda v: 1.0 if (v.co.z < hem + 0.055 or has(top, v, ('ForeArm',)) > 0.5 and abs(v.co.x) > wristX - 0.07
                                          or (not dad and v.co.y < 0 and abs(v.co.x) < 0.05 and v.co.z < neckZ) ) else 0.0)
    if not dad:
        def pk(v):
            ax = abs(v.co.x); return 1.0 if (v.co.y < 0 and hipsZ + 0.02 < v.co.z < hipsZ + 0.15 and 0.06 < ax < 0.15) else 0.0
        def pke(v):
            ax = abs(v.co.x); z = v.co.z
            inside = v.co.y < 0 and hipsZ + 0.02 < z < hipsZ + 0.15 and 0.06 < ax < 0.15
            edge = inside and (min(z - hipsZ - 0.02, hipsZ + 0.15 - z, ax - 0.06, 0.15 - ax) < 0.008 or z > hipsZ + 0.13)
            return 1.0 if edge else 0.0
        set_attr(top, 'pocket', pk); set_attr(top, 'pocketedge', pke)
    relax_boundary(top, 14); thicken(top, 0.006)
    pieces.append((top, 'knit' if dad else 'cable', (0.5, 0.33, 0.2) if dad else (0.87, 0.81, 0.69), 1024, 0.95))
    # ---- under layer: Dad's shirt in the V and collar, Mum's white t-shirt
    if dad:
        def sh_v(v): return v.co.z > neckZ - vdepth - 0.02 and v.co.y < 0.03 and has(body, v, HANDS) < 0.1 and has(body, v, ('Arm',)) < 0.3 and (v.co.z < NECK_CUT + 0.001)
        shirt = shell(body, 'shirt', sh_v, 0.008)
        # collar: lift the top edge into a stand
        for v in shirt.data.vertices:
            if v.co.z > neckZ - 0.02:
                d = Vector((v.co.x, v.co.y - (-0.02), 0)); d.z = 0
                if d.length > 0: v.co += d.normalized() * 0.006
        relax_boundary(shirt, 10); thicken(shirt, 0.003)
        pieces.append((shirt, 'cotton', (0.93, 0.92, 0.89), 512, 0.7))
        # collar: a stand round the neck and two points folding down at the front
        def neck_ring(z):
            vs = [v.co for v in body.data.vertices if abs(v.co.z - z) < 0.008 and has(body, v, ('Neck', 'Head')) > 0.55]
            if len(vs) < 6: vs = [v.co for v in head.data.vertices if abs(v.co.z - z - 0.03) < 0.008]
            c = sum(vs, Vector()) / len(vs); c.z = z
            ds = sorted((p - c).to_2d().length for p in vs); return c, ds[len(ds) // 2]
        bm = bmesh.new(); NS = 28; rows = []
        nb = (B('LeftArm').z + neckZ) / 2 + 0.015      # where the neck meets the shoulders
        z0, z1 = nb - 0.006, neckZ - 0.004
        zN = NECK_CUT + 0.012
        vsN = [v.co for v in head.data.vertices if abs(v.co.z - zN) < 0.006]
        cN = sum(vsN, Vector()) / len(vsN); dN = sorted((p - cN).to_2d().length for p in vsN); rN = dN[len(dN) // 2]
        print('collar neck ring', zN, rN, len(vsN))
        for j, z in enumerate((z0, (z0 + z1) / 2, z1)):
            c = cN.copy(); c.z = z; c.y += 0.004 * (1 - j); r = rN + 0.008 + 0.0015 * (2 - j)
            row = []
            for k in range(NS + 1):
                a = math.radians(-160 + 320 * k / NS)      # 0 = front; leave a gap at the front
                row.append(bm.verts.new(c + Vector((math.sin(a) * r, -math.cos(a) * r * 1.05, 0))))
            rows.append(row)
        for j in range(2):
            for k in range(NS): bm.faces.new((rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]))
        # points: from the front ends of the top row, down and out over the jumper
        for s_, end in ((1, rows[2][NS]), (-1, rows[2][0])):
            low = rows[0][NS] if s_ > 0 else rows[0][0]
            p1 = bm.verts.new(Vector((s_ * 0.05, front_y(s_ * 0.05, nb - 0.055) - 0.016, nb - 0.06)))
            p2 = bm.verts.new(Vector((s_ * 0.012, front_y(0.0, nb - 0.035) - 0.02, nb - 0.045)))
            bm.faces.new((end, low, p2, p1) if s_ > 0 else (low, end, p1, p2))
        me = bpy.data.meshes.new('collar'); bm.to_mesh(me); bm.free()
        col = bpy.data.objects.new('collar', me); bpy.context.scene.collection.objects.link(col); col.parent = arm
        gn = col.vertex_groups.new(name='mixamorig:Neck'); gs = col.vertex_groups.new(name='mixamorig:Spine2')
        for v in col.data.vertices:
            w = max(0.0, min(1.0, (v.co.z - nb + 0.02) / 0.05)); gn.add([v.index], 0.35 + 0.65 * w, 'REPLACE'); gs.add([v.index], 0.65 * (1 - w), 'REPLACE')
        col.modifiers.new('Armature', 'ARMATURE').object = arm
        thicken(col, 0.003)
        pieces.append((col, 'cotton', (0.93, 0.92, 0.89), 256, 0.7))
        # tie: a ribbon down the middle from the knot to under the jumper
        zs = [neckZ - 0.01 - i * 0.02 for i in range(int((vdepth - 0.005) / 0.02))]
        pts = [(0, front_y(0, z) - 0.013 - (0.004 if i == 0 else 0), z) for i, z in enumerate(zs)]
        tie = tube('tie', pts, 0.016, arm, 'mixamorig:Spine2'); tie.scale = (1, 1, 1)
        for v in tie.data.vertices:     # flatten front-to-back and taper
            v.co.y = pts[0][1] + (v.co.y - pts[0][1]) * 0.25 if False else v.co.y
        bm = bmesh.new(); bm.from_mesh(tie.data)
        for v in bm.verts:
            z = v.co.z; cy = front_y(0, z) - 0.013
            v.co.y = cy + (v.co.y - cy) * 0.22
            w = 0.6 + 0.4 * min(1, (neckZ - z) / 0.08)
            v.co.x *= w
        bm.to_mesh(tie.data); bm.free()
        pieces.append((tie, 'tie', (0.5, 0.12, 0.18), 256, 0.6))
    else:
        def tee_v(v):
            return hipsZ + 0.03 < v.co.z < neckZ - 0.035 and has(body, v, ('Arm', 'Hand')) < 0.3 and has(body, v, NECK) < 0.2
        tee = shell(body, 'tee', tee_v, 0.006); relax_boundary(tee, 10); thicken(tee, 0.002)
        pieces.append((tee, 'cotton', (0.94, 0.93, 0.9), 512, 0.8))
        # wooden buttons down the left front edge
        bz0, bz1 = neckZ - vdepth - 0.01, hem + 0.05
        for i in range(5):
            z = bz0 + (bz1 - bz0) * i / 4; y = front_y(0.034, z) - 0.024
            bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.0085, depth=0.005, location=(0.034, y, z), rotation=(math.pi / 2, 0, 0))
            b = bpy.context.active_object; b.name = 'button'; rigid(b, arm, 'mixamorig:Spine1' if z > hipsZ + 0.18 else 'mixamorig:Spine')
            mt = bpy.data.materials.new('wood'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.32, 0.18, 0.08, 1)
            b.data.materials.append(mt); pieces.append((b, None, None, 0, 0))
    # ---- trousers / jeans from the body's legs
    waist = hipsZ + (0.11 if dad else 0.085)
    low = ankleZ + (0.035 if dad else 0.09)
    def leg_v(v): return low < v.co.z < waist and has(body, v, ('Hand', 'Arm')) < 0.05 and has(body, v, LEGS + ('Hips', 'Spine')) > 0.5
    pants = shell(body, 'pants', leg_v, 0.011 if dad else 0.005); smooth(pants, 1, 0.4)
    # trouser legs hang straight from the seat: push each leg out to a minimum radius round its bone line
    for side in ('Left', 'Right'):
        a, k, f = B(side + 'UpLeg'), B(side + 'Leg'), B(side + 'Foot')
        for v in pants.data.vertices:
            if (v.co.x > 0) != (a.x > 0) or v.co.z > a.z - 0.06: continue
            z = v.co.z
            t = (a.z - z) / (a.z - k.z) if z > k.z else 1 + (k.z - z) / (k.z - f.z)
            c = a.lerp(k, min(1, t)) if t <= 1 else k.lerp(f, min(1, t - 1))
            d = Vector((v.co.x - c.x, v.co.y - c.y, 0)); r = d.length
            want = (0.072 - 0.008 * max(0, t - 1)) if dad else (0.062 - 0.02 * min(1, max(0, t - 0.6)))
            blend = min(1, (a.z - 0.06 - z) / 0.12)
            if r > 1e-4 and r < want: v.co += d.normalized() * (want - r) * blend
    if dad:
        def crease(v):
            lx = abs(B('LeftUpLeg').x); d = abs(abs(v.co.x) - lx * 0.95)
            return max(0.0, 1 - d / 0.006) if v.co.y < -0.02 and v.co.z < hipsZ - 0.1 else 0.0
        set_attr(pants, 'crease', crease)
    else:
        set_attr(pants, 'fade', lambda v: max(0.0, min(1.0, (-v.co.y - 0.03) / 0.04)) * (1.0 if hipsZ - 0.45 < v.co.z < hipsZ - 0.05 else 0.3))
        set_attr(pants, 'seam', lambda v: 1.0 if (abs(v.co.y) < 0.004 and abs(v.co.x) > 0.05) or (v.co.z > waist - 0.03) else 0.0)
    relax_boundary(pants, 12); thicken(pants, 0.003)
    pieces.append((pants, 'wool' if dad else 'denim', (0.45, 0.45, 0.45) if dad else (0.33, 0.47, 0.66), 1024, 0.9))
    # ---- shoes: lofted round each foot from heel to toe (a shell of the bare foot shows the toes)
    top_shoe = ankleZ + (0.045 if dad else 0.12)
    def shoe(side):
        foot, toe = B(side + 'Foot'), B(side + 'ToeBase')
        tip = arm.data.bones['mixamorig:' + side + 'ToeBase'].tail_local
        fwd = Vector((toe.x - foot.x, toe.y - foot.y, 0)).normalized(); rt = Vector((-fwd.y, fwd.x, 0))
        if (rt.x > 0) != (foot.x > 0): rt = -rt          # outward
        heel = foot - fwd * 0.055; L = (Vector((tip.x, tip.y, 0)) - Vector((heel.x, heel.y, 0))).length + 0.02
        # sections: t along the foot 0 heel .. 1 toe tip; half width, height of the upper
        prof = [(0.0, 0.032, top_shoe), (0.12, 0.04, top_shoe), (0.3, 0.043, top_shoe - (0.0 if not dad else 0.005)),
                (0.5, 0.047, 0.085 if dad else 0.09), (0.7, 0.05, 0.068), (0.86, 0.045, 0.052), (0.96, 0.034, 0.04), (1.0, 0.02, 0.03)]
        bm = bmesh.new(); rings = []; NS = 16
        for t, hw, ht in prof:
            c = Vector((heel.x, heel.y, 0)) + fwd * (t * L)
            ring = []
            for k in range(NS):
                a = k / NS * 2 * math.pi; ca, sa = math.cos(a), math.sin(a)
                # rounded box section, flat sole
                x = hw * (abs(ca) ** 0.6) * (1 if ca >= 0 else -1)
                z = (ht / 2) + (ht / 2) * (abs(sa) ** 0.5) * (1 if sa >= 0 else -1)
                z = max(0.0, z)
                p = c + rt * x + Vector((0, 0, z))
                ring.append(bm.verts.new(p))
            rings.append(ring)
        for i in range(len(rings) - 1):
            for k in range(NS):
                bm.faces.new((rings[i][k], rings[i][(k + 1) % NS], rings[i + 1][(k + 1) % NS], rings[i + 1][k]))
        bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
        # ankle opening: delete the top cap faces of the first two rings near the top (the leg goes in)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('shoe'); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('shoe' + side, me); bpy.context.scene.collection.objects.link(ob)
        ob.parent = arm
        gf = ob.vertex_groups.new(name='mixamorig:' + side + 'Foot'); gt = ob.vertex_groups.new(name='mixamorig:' + side + 'ToeBase')
        for v in ob.data.vertices:
            t = (v.co - heel).dot(fwd) / L; wt = max(0.0, min(1.0, (t - 0.62) / 0.14))
            gf.add([v.index], 1 - wt, 'REPLACE'); gt.add([v.index], wt, 'REPLACE')
        md = ob.modifiers.new('Armature', 'ARMATURE'); md.object = arm
        sm = ob.modifiers.new('sub', 'SUBSURF'); sm.levels = 1
        while ob.modifiers.find('sub') > 0:
            bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_move_up(modifier='sub')
        for x in bpy.data.objects: x.select_set(False)
        ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='sub')
        bpy.ops.object.shade_smooth()
        return ob
    shoes = join([shoe('Left'), shoe('Right')], 'shoes')
    set_attr(shoes, 'sole', lambda v: 1.0 if v.co.z < (0.02 if dad else 0.028) else 0.0)
    pieces.append((shoes, 'leather', (0.55, 0.3, 0.15) if dad else (0.7, 0.54, 0.38), 512, 0.35 if dad else 0.9))
    # ---- hair
    def hair_v(v):
        x, y, z = v.co
        ear = abs(x) > 0.062 and ez - 0.07 < z < ez + 0.03 and -0.07 < y < 0.02
        if ear: return False
        if y < -0.075: return z > ez + (0.07 if dad else 0.062)
        if y < -0.02: return z > ez + 0.035
        return z > (ez - 0.085 if dad else ez - 0.07)
    hair = shell(head, 'hair', hair_v, 0.0045 if dad else 0.0065); smooth(hair, 1, 0.5)
    # taper the hairline: edge vertices sink back onto the skin, the next ring half way
    bm = bmesh.new(); bm.from_mesh(hair.data); bm.verts.ensure_lookup_table(); bm.normal_update()
    edge = set(v.index for v in bm.verts if v.is_boundary); ring = set(n.index for i in edge for e in bm.verts[i].link_edges for n in [e.other_vert(bm.verts[i])]) - edge
    push = 0.0045 if dad else 0.0065
    for v in bm.verts:
        if v.index in edge: v.co -= v.normal * push * 0.9
        elif v.index in ring: v.co -= v.normal * push * 0.45
    bm.to_mesh(hair.data); bm.free()
    relax_boundary(hair, 14); thicken(hair, 0.003)
    pieces.append((hair, 'hair' if dad else 'cornrow', (0.09, 0.07, 0.06) if dad else (0.2, 0.13, 0.09), 512, 0.9))
    if dad:   # glasses
        ey = min(v.co.y for v in bpy.data.objects['eyeL'].data.vertices) - 0.011
        def rim(cx):
            pts = []; w, h, r = 0.0225, 0.0145, 0.0055
            for k in range(40):
                a = k / 40 * 2 * math.pi; x, z = math.cos(a), math.sin(a)
                px = cx + (w - r) * (1 if x > 0 else -1) * min(1, abs(x) * 3) + r * x
                pz = ez + 0.001 + (h - r) * (1 if z > 0 else -1) * min(1, abs(z) * 3) + r * z
                pts.append((px, ey + 0.004 * (abs(px) / 0.06) ** 2, pz))
            pts.append(pts[0]); return pts
        lx = 0.03
        parts = [tube('rimL', rim(lx), 0.0024), tube('rimR', rim(-lx), 0.0024)]
        parts.append(tube('bridge', [(-0.0075, ey + 0.001, ez + 0.006), (0, ey - 0.002, ez + 0.009), (0.0075, ey + 0.001, ez + 0.006)], 0.0018))
        for s in (1, -1):
            earx = max(abs(v.co.x) for v in head.data.vertices if ez - 0.03 < v.co.z < ez + 0.03 and -0.06 < v.co.y < 0.0) + 0.002
            parts.append(tube('arm', [(s * (lx + 0.0225), ey + 0.002, ez + 0.009), (s * earx, ey + 0.03, ez + 0.008), (s * earx, -0.035, ez + 0.002), (s * earx, -0.012, ez - 0.012), (s * (earx - 0.004), -0.004, ez - 0.03)], 0.0016))
        gl = join(parts, 'glasses'); rigid(gl, arm, 'mixamorig:Head')
        mt = bpy.data.materials.new('frames'); mt.use_nodes = True; bs = mt.node_tree.nodes['Principled BSDF']
        bs.inputs['Base Color'].default_value = (0.03, 0.025, 0.025, 1); bs.inputs['Roughness'].default_value = 0.35
        gl.data.materials.append(mt)
    else:     # braids gathered at the back, earrings
        back = max(v.co.y for v in head.data.vertices if abs(v.co.x) < 0.02 and abs(v.co.z - ez - 0.03) < 0.01)
        gx, gy, gz = 0.0, back + 0.012, ez + 0.03
        rnd = random.Random(4); strands = []
        spine_y = lambda z: max(v.co.y for v in body.data.vertices if abs(v.co.x) < 0.03 and abs(v.co.z - z) < 0.01) if z < NECK_CUT else back
        for i in range(40):
            a = rnd.uniform(-1, 1); b = rnd.uniform(0, 1)
            ox, oy = a * 0.034, b * 0.022
            L = rnd.uniform(0.3, 0.38)
            pts = []
            for k in range(10):
                t = k / 9; z = gz - t * L
                yb = (spine_y(z) if z < NECK_CUT else back) + 0.022 + oy
                y = gy + oy if t == 0 else max(yb, gy + oy - 0.02 * t)
                pts.append((gx + ox * (0.5 + 1.4 * t) + 0.01 * math.sin(i + t * 3), y + 0.01 * math.sin(t * 2), z))
            st = tube('braid', pts, 0.0066); strands.append(st)
        br = join(strands, 'braids'); br.parent = arm
        hb = br.vertex_groups.new(name='mixamorig:Head'); nb = br.vertex_groups.new(name='mixamorig:Neck'); sb = br.vertex_groups.new(name='mixamorig:Spine2')
        for v in br.data.vertices:
            z = v.co.z; wh = max(0.0, min(1.0, (z - (ez - 0.12)) / 0.1)); ws = max(0.0, min(1.0, ((ez - 0.2) - z) / 0.12))
            hb.add([v.index], wh, 'REPLACE'); sb.add([v.index], ws * (1 - wh), 'REPLACE'); nb.add([v.index], max(0.0, 1 - wh - ws), 'REPLACE')
        md = br.modifiers.new('Armature', 'ARMATURE'); md.object = arm
        pieces.append((br, 'braid', (0.22, 0.14, 0.09), 512, 0.85))
        rings = []
        for s in (1, -1):
            lobe = min((v for v in head.data.vertices if s * v.co.x > 0.055 and -0.05 < v.co.y < 0.01), key=lambda v: v.co.z if v.co.z > ez - 0.075 else 9)
            bpy.ops.mesh.primitive_torus_add(major_radius=0.0085, minor_radius=0.0013, major_segments=20, minor_segments=6,
                                             location=(lobe.co.x + s * 0.002, lobe.co.y, lobe.co.z - 0.009), rotation=(0, math.pi / 2, 0))
            rings.append(bpy.context.active_object)
        er = join(rings, 'earrings'); rigid(er, arm, 'mixamorig:Head')
        mt = bpy.data.materials.new('gold'); mt.use_nodes = True; bs = mt.node_tree.nodes['Principled BSDF']
        bs.inputs['Base Color'].default_value = (0.85, 0.62, 0.25, 1); bs.inputs['Metallic'].default_value = 1; bs.inputs['Roughness'].default_value = 0.3
        er.data.materials.append(mt)
    # ---- hide the skin under the clothes (faces fully covered)
    hipcover = lambda v: low + 0.02 < v.co.z < waist - 0.01 and has(body, v, ('Hand', 'Arm')) < 0.05 and has(body, v, LEGS + ('Hips', 'Spine')) > 0.5
    topcover = lambda v: v.co.z > hem + 0.02 and has(body, v, NECK) < 0.15 and has(body, v, HANDS) < 0.1 and has(body, v, LEGS) < 0.3 and not (v.co.y < 0 and v.co.z > neckZ - vdepth - 0.03 and abs(v.co.x) < vw + 0.02) and not (not dad and v.co.y < 0 and abs(v.co.x) < 0.05)
    footcover = lambda v: v.co.z < top_shoe - 0.015 and has(body, v, ('Foot', 'Toe', 'Leg')) > 0.5
    vs = body.data.vertices
    cov = [hipcover(v) or topcover(v) or footcover(v) for v in vs]
    hide_under(body, lambda i: cov[i])
    print('body verts left', len(body.data.vertices))
    hcov = [hair_v(v) and v.co.y > -0.06 and v.co.z > ez + 0.07 for v in head.data.vertices]
    hide_under(head, lambda i: hcov[i])
    # ---- bake fabrics
    for ob, kind, base, size, rough in pieces:
        if kind: bake_piece(ob, kind, base, size, rough, out_dir=work)
    return [p[0] for p in pieces]
