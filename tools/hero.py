# Renders the underground gym picture at the top of the home page. Everything in them is modelled here, no photos are used.
# python hero.py <brick|bunker|tunnel> <phone|wide> <samples> <scale %> <bold font .ttf> <out.png>     (pip install bpy)   The app uses brick.
# Then add the neon glow and save it: python glow.py <out.png> <assets/hero-phone.webp>
import bpy, math, sys, random
from mathutils import Vector
scene_, crop, SPP, PCT, FONT, OUT = sys.argv[1:7]
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; C = S.collection

def hexc(h): return tuple(((int(h[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)) + (1,)
def mat(n, col, rough=.5, metal=0, bump=0, scale=300, emit=0, speck=None, vary=0, aniso=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']
    b.inputs['Base Color'].default_value = hexc(col); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if aniso: b.inputs['Anisotropic'].default_value = aniso
    if emit: b.inputs['Emission Color'].default_value = hexc(col); b.inputs['Emission Strength'].default_value = emit
    if bump or speck or vary:
        tc = N.new('ShaderNodeTexCoord')
        def noise(sc, det=4): t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = sc; t.inputs['Detail'].default_value = det; L.new(tc.outputs['Object'], t.inputs['Vector']); return t.outputs[0]
        if bump: bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .001; L.new(noise(scale), bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
        if vary: r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .35; r.inputs['From Max'].default_value = .65; r.inputs['To Min'].default_value = max(.05, rough - vary); r.inputs['To Max'].default_value = rough + vary; L.new(noise(26, 8), r.inputs['Value']); L.new(r.outputs[0], b.inputs['Roughness'])
        if speck:
            v = N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 90; L.new(tc.outputs['Object'], v.inputs['Vector'])
            k = N.new('ShaderNodeMath'); k.operation = 'LESS_THAN'; k.inputs[1].default_value = .13; L.new(v.outputs['Distance'], k.inputs[0])
            w = N.new('ShaderNodeSeparateColor'); L.new(v.outputs['Color'], w.inputs[0]); k2 = N.new('ShaderNodeMath'); k2.operation = 'LESS_THAN'; k2.inputs[1].default_value = .3; L.new(w.outputs[0], k2.inputs[0])
            a = N.new('ShaderNodeMath'); a.operation = 'MULTIPLY'; L.new(k.outputs[0], a.inputs[0]); L.new(k2.outputs[0], a.inputs[1])
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = hexc(col); mx.inputs[7].default_value = hexc(speck); L.new(a.outputs[0], mx.inputs[0]); L.new(mx.outputs[2], b.inputs['Base Color'])
    return m
RUB = mat('rubber', '#1d2321', .55, bump=.35, scale=420, vary=.1); GRN = mat('green rubber', '#1f6b42', .5, bump=.3, scale=420, vary=.1)
STEEL = mat('steel', '#c9cfcc', .22, 1, vary=.07); KNURL = mat('knurl', '#9ba29f', .34, 1); DARK = mat('powder coat', '#171c1a', .45, .2, bump=.2, scale=500); LIME = mat('lime', '#bfe39d', .5); WHITE = mat('print', '#dcebd2', .6)
FLOOR = mat('floor', '#141a17', .42, bump=.6, scale=160, speck='#5f8f72', vary=.05); WALL = mat('wall', '#12241b', .8, bump=.5, scale=9); GLOW = mat('tube', '#c9f2b4', emit=9); GLOW2 = mat('tube green', '#5fd08a', emit=5)

def add(o, m, parent=None):
    if o.name not in C.objects: C.objects.link(o)
    if m: o.data.materials.append(m)
    o.parent = parent; return o
def lathe(n, prof, m, parent=None, seg=160, bevel=.0016):   # profile of (distance along axis, radius); axis is X
    v, f = [], []; k = len(prof)
    for i in range(seg):
        a = 2 * math.pi * i / seg; v += [(x, r * math.cos(a), r * math.sin(a)) for x, r in prof]
        for j in range(k - 1): q = (i + 1) % seg; f.append((i * k + j, i * k + j + 1, q * k + j + 1, q * k + j))
    me = bpy.data.meshes.new(n); me.from_pydata(v, [], f); me.update(); o = add(bpy.data.objects.new(n, me), m, parent)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'ANGLE'; b.angle_limit = .5
    me.shade_smooth(); w = o.modifiers.new('n', 'WEIGHTED_NORMAL'); return o
def box(n, loc, size, m, parent=None, bev=.006, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.name = n; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False)
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3
    o.data.materials.append(m); o.parent = parent; return o
fnt = bpy.data.fonts.load(FONT)
def ring_text(t, x, r, size, m, parent, mid, step=1.0):     # letters around a circle on the outer (+X) face
    adv = []
    for ch in t:
        c = bpy.data.curves.new('t', 'FONT'); c.body = ch if ch != ' ' else 'n'; c.font = fnt; c.size = size; c.extrude = .0012; c.bevel_depth = .0003; c.align_x = 'CENTER'; o = bpy.data.objects.new('t', c); C.objects.link(o); bpy.context.view_layer.update(); adv.append((o, o.dimensions.x + size * .1))
    tot = sum(a for _, a in adv); s = -tot / 2
    for (o, w), ch in zip(adv, t):
        a = mid - (s + w / 2) / r * step; s += w
        if ch == ' ': bpy.data.objects.remove(o); continue
        o.data.materials.append(m); o.parent = parent; o.location = (x, r * math.cos(a), r * math.sin(a))
        up = Vector((0, math.cos(a), math.sin(a))); out = Vector((1, 0, 0)); right = up.cross(out)
        from mathutils import Matrix
        o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Matrix((right, up, out)).transposed().to_quaternion()

def plate(x, R, w, m, parent, label=None, stripe=False):
    p = bpy.data.objects.new('plate', None); C.objects.link(p); p.parent = parent; p.location = (x, 0, 0); h = w / 2; hub = .062; r1 = R * .86; r2 = R * .50
    half = [(h - .004, .0255), (h - .004, hub), (h - .001, hub + .002), (h - .001, r2), (h - .013, r2 + .012), (h - .013, r1 - .010), (h, r1), (h, R - .006), (h - .006, R)]
    lathe('body', [(-a, b) for a, b in half] + half[::-1], m, p)
    lathe('hub', [(h - .006, .0258), (h + .0015, .0258), (h + .0015, hub - .006), (h - .002, hub)], STEEL, p)
    for i in range(6):
        a = i * math.pi / 3 + .3; b = lathe('bolt', [(h + .004, 0.0001), (h + .004, .0045), (h, .0055)], STEEL, p, 24, .0006); b.location = (0, .044 * math.cos(a), .044 * math.sin(a))
    if stripe: lathe('stripe', [(h + .0003, R * .895), (h + .0008, R * .9), (h + .0008, R * .935), (h + .0003, R * .94)], LIME, p, bevel=.0002)
    if label:
        rr = (r1 + r2) / 2 - .015
        ring_text(label[0], h - .013, rr, .046, WHITE, p, math.pi / 2); ring_text(label[1], h - .013, rr, .046, WHITE, p, -math.pi / 2)
    return p
def barbell(loc, rot):
    e = bpy.data.objects.new('bar', None); C.objects.link(e); e.location = loc; e.rotation_euler = rot
    lathe('shaft', [(-1.9, .0001), (-1.9, .014), (0, .014)], KNURL, e, 64)
    lathe('sleeve', [(0, .014), (0, .038), (.022, .038), (.022, .0249), (.41, .0249), (.413, .022), (.413, .019), (.409, .018), (.409, .0001)], STEEL, e, 96)
    x = .024
    for R, w, m, lab, st in [(.225, .056, RUB, None, 0), (.225, .064, GRN, ('GYM COACH', '25 KG'), 1), (.105, .026, RUB, None, 0)]:
        p = plate(x + w / 2, R, w, m, e, lab, st); p.rotation_euler = (random.uniform(-.1, .1), 0, 0); x += w + .0015
    lathe('collar', [(x, .0252), (x, .044), (x + .004, .047), (x + .032, .047), (x + .036, .044), (x + .036, .0252)], LIME, e, 96); return e
def dumbbell(loc, rot, k=1, kg='24'):
    e = bpy.data.objects.new('db', None); C.objects.link(e); e.location = loc; e.rotation_euler = rot; e.scale = (k,) * 3
    lathe('grip', [(-.075, .013), (-.06, .0150), (0, .0172), (.06, .0150), (.075, .013)], KNURL, e, 64)
    for s in (1, -1):
        h = bpy.data.objects.new('head', None); C.objects.link(h); h.parent = e; h.location = (s * .115, 0, 0); h.rotation_euler = (0, 0, 0 if s > 0 else math.pi)
        lathe('b', [(-.046, .012), (-.046, .052), (-.034, .066), (.034, .066), (.045, .056), (.045, .044), (.040, .042)], RUB, h, 96)
        lathe('ring', [(-.006, .0660), (-.006, .0668), (.006, .0668), (.006, .0660)], GRN if k else LIME, h, 96, .0003)
        lathe('cap', [(.040, .0425), (.0425, .041), (.0425, .0001)], DARK, h, 96, .0005)
        c = bpy.data.curves.new('n', 'FONT'); c.body = kg; c.font = fnt; c.size = .042; c.extrude = .0008; c.align_x = 'CENTER'; c.align_y = 'CENTER'; o = add(bpy.data.objects.new('n', c), WHITE, h); o.location = (.0428, 0, 0); o.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    return e
def area(loc, tgt, size, col, W, sy=None):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = W; l.color = hexc(col)[:3]; l.size = size
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new('a', l); C.objects.link(o); o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o


def concrete(n, a, b, rough, bump=.5, sc=1.4):
    m = bpy.data.materials.new(n); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; tc = N.new('ShaderNodeNewGeometry')
    def no(s, d=10): t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = s; t.inputs['Detail'].default_value = d; t.inputs['Roughness'].default_value = .65; L.new(tc.outputs['Position'], t.inputs['Vector']); return t.outputs[0]
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = hexc(a); mx.inputs[7].default_value = hexc(b); r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .35; r.inputs['From Max'].default_value = .65; L.new(no(sc), r.inputs[0]); L.new(r.outputs[0], mx.inputs[0]); L.new(mx.outputs[2], p.inputs['Base Color'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .02; L.new(no(14), bp.inputs['Height']); L.new(bp.outputs[0], p.inputs['Normal'])
    q = N.new('ShaderNodeMapRange'); q.inputs['From Min'].default_value = .35; q.inputs['From Max'].default_value = .65; q.inputs['To Min'].default_value = rough - .12; q.inputs['To Max'].default_value = rough + .12; L.new(no(2.2), q.inputs[0]); L.new(q.outputs[0], p.inputs['Roughness']); return m
def brick():
    m = bpy.data.materials.new('brick'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; g = N.new('ShaderNodeNewGeometry'); s = N.new('ShaderNodeSeparateXYZ'); c = N.new('ShaderNodeCombineXYZ'); L.new(g.outputs['Position'], s.inputs[0]); ad = N.new('ShaderNodeMath'); L.new(s.outputs[0], ad.inputs[0]); L.new(s.outputs[1], ad.inputs[1]); L.new(ad.outputs[0], c.inputs[0]); L.new(s.outputs[2], c.inputs[1])
    b = N.new('ShaderNodeTexBrick'); L.new(c.outputs[0], b.inputs['Vector']); I = b.inputs; I['Scale'].default_value = 1; I['Brick Width'].default_value = .24; I['Row Height'].default_value = .08; I['Mortar Size'].default_value = .007; I['Mortar Smooth'].default_value = .4; I['Color1'].default_value = hexc('#4d5a52'); I['Color2'].default_value = hexc('#2b3530'); I['Mortar'].default_value = hexc('#161c19')
    L.new(b.outputs['Color'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .62; n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 30; L.new(g.outputs['Position'], n.inputs['Vector']); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY_ADD'; L.new(b.outputs['Fac'], mu.inputs[0]); mu.inputs[1].default_value = -1; L.new(n.outputs[0], mu.inputs[2])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .7; bp.inputs['Distance'].default_value = .012; L.new(mu.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], p.inputs['Normal']); return m
NEON = mat('neon', '#8cffb0', emit=24); NEON2 = mat('neon deep', '#3fe884', emit=13); PALE = mat('neon pale', '#d6ffd9', emit=20)
CON = concrete('concrete', '#4a544e', '#262d29', .7); FL = concrete('rubber floor', '#161b19', '#0c100e', .3, .25, .8); CEIL = concrete('ceiling', '#262d2a', '#141917', .85)
def tube(pts, m, r=.022, closed=False):
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; sp = c.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for q, p in zip(sp.points, pts): q.co = (*p, 1)
    sp.use_cyclic_u = closed; return add(bpy.data.objects.new('tube', c), m)
def rr(cx, cz, w, h, y, r=.1):      # rounded outline facing the camera
    P = []
    for sx, sz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(9): a = math.radians(a0 + k * 11.25); P.append((cx + sx * (w / 2 - r) + r * math.cos(a), y, cz + sz * (h / 2 - r) + r * math.sin(a)))
    return P
def room(W, y0, y1, H, wall, back):
    box('floor', (0, (y0 + y1) / 2, -.05), (W + 1, y1 - y0, .1), FL, bev=0); box('ceil', (0, (y0 + y1) / 2, H + .05), (W + 1, y1 - y0, .1), CEIL, bev=0)
    for s in (1, -1): box('side', (s * (W / 2 + .05), (y0 + y1) / 2, H / 2), (.1, y1 - y0, H), wall, bev=0)
    box('back', (0, y1 + .05, H / 2), (W + 1, .1, H), back, bev=0); box('behind', (0, y0 - .05, H / 2), (W + 1, .1, H), CEIL, bev=0)
    for y in range(math.ceil(y0), math.floor(y1)): box('seam', (0, y, .0015), (W, .006, .003), DARK, bev=0)
    for x in range(-int(W / 2), int(W / 2) + 1): box('seam', (x, (y0 + y1) / 2, .0015), (.006, y1 - y0, .003), DARK, bev=0)
def rack(x, y, load=1):             # power rack with a loaded bar
    for a in (-.6, .6):
        for b in (-.55, .55): box('up', (x + a, y + b, 1.15), (.08, .08, 2.3), DARK)
        box('foot', (x + a, y, .05), (.08, 1.3, .08), DARK); box('top', (x + a, y, 2.26), (.08, 1.18, .08), DARK); box('hook', (x + a, y - .64, 1.3), (.06, .1, .05), DARK)
    for b in (-.55, .55): box('cross', (x, y + b, 2.26), (1.2, .08, .08), DARK)
    if load:
        e = bpy.data.objects.new('b', None); C.objects.link(e); e.location = (x, y - .66, 1.36); lathe('bar', [(-1.08, .0001), (-1.08, .015), (1.08, .015), (1.08, .0001)], STEEL, e, 32)
        for s in (1, -1):
            for k, (R, w, m) in enumerate(((.225, .06, GRN), (.225, .06, RUB), (.16, .04, RUB))): plate(s * (.72 + k * .066), R, w, m, e, None, k == 1)
def bells(x, y0, n, side):          # dumbbell rack along a side wall
    for z in (.42, .82): box('shelf', (x, y0 + n * .1, z - .08), (.3, n * .2 + .1, .03), DARK); [dumbbell((x, y0 + i * .2 + .1, z), (0, 0, 0 if side > 0 else math.pi), 1.1, str(12 + 2 * i)) for i in range(n)]
    for y in (y0, y0 + n * .2): box('leg', (x, y, .45), (.28, .05, .9), DARK)
def bench(x, y, rot=0):
    box('pad', (x, y, .43), (.3, 1.2, .09), RUB, bev=.03, rot=(0, 0, rot)); box('b', (x, y, .2), (.08, .9, .38), DARK, rot=(0, 0, rot)); box('b2', (x, y - .45, .03), (.5, .08, .06), DARK, rot=(0, 0, rot)); box('b3', (x, y + .45, .03), (.5, .08, .06), DARK, rot=(0, 0, rot))
def pipes(xs, y0, y1, z):
    for x, r in xs: o = lathe('pipe', [(y0, .0001), (y0, r), (y1, r), (y1, .0001)], DARK, None, 32); o.rotation_euler = (0, 0, math.pi / 2); o.location = (x, 0, z)
wide = crop == 'wide'
if scene_ == 'bunker':
    W, H = 6.4, 3.3; room(W, -7, 9, H, CON, CON); pipes([(-1.0, .09), (-.72, .05), (1.1, .12)], -7, 9, H - .28)
    for y in (.6, 3.6, 6.6):
        for x in (-2.35, 2.35): box('col', (x, y, H / 2), (.55, .55, H), CON, bev=.02)
        box('beam', (0, y, H - .1), (W, .5, .34), CON, bev=.02)
    for i, x in enumerate((-1.5, -.75, 0, .75, 1.5)): box('n', (x, 8.9, 1.62), (.055, .055, 2.5), PALE if i == 2 else NEON, bev=0)
    for s in (1, -1): tube([(s * 2.04, -1.5, 2.55), (s * 2.04, 8.8, 2.55)], NEON2, .016)
    rack(-1.25, 6.0); rack(1.25, 6.0); bells(-2.85, 1.3, 9, 1); bench(1.75, 2.6, .15)
    area((0, -2, 3.1), (0, 3, .6), 3, '#e9f2ec', 60); area((0, 3.4, 2.9), (0, 6.2, 1), 2, '#f0fff4', 70)
elif scene_ == 'tunnel':
    W, H = 5, 3.1; room(W, -7, 13, H, CEIL, DARK)
    for i, y in enumerate((.4, 2.9, 5.4, 7.9, 10.4)): tube([(-2.2, y, .02), (-2.2, y, 2.5), (-1.8, y, 2.92), (1.8, y, 2.92), (2.2, y, 2.5), (2.2, y, .02)], (NEON, NEON2)[i % 2], .017); box('rib', (-2.42, y + .12, 1.5), (.2, .34, 3), DARK); box('rib', (2.42, y + .12, 1.5), (.2, .34, 3), DARK)
    for y in (1.6, 4.1, 6.6): bench(-1.75, y); 
    for y0 in (1.0, 3.5): bells(2.1, y0, 8, -1)
    rack(0, 11.6); area((0, 9.6, 2.9), (0, 11.4, 1), 1.4, '#d6ffd9', 120); area((0, -2, 3), (0, 3, .4), 2, '#e9f2ec', 26)
else:
    BR = brick(); W, H = 6.4, 3.2; room(W, -7, 6, H, BR, BR); pipes([(-1.9, .1), (-1.6, .05), (2.0, .08)], -7, 6, H - .22); y = 5.86; z = 2.02
    tube([(-1.55, y, z), (1.55, y, z)], NEON, .024)                                     # neon sign in the shape of a loaded barbell
    for s in (1, -1): tube(rr(s * .86, z, .2, 1.05, y - .03), NEON, .024, True); tube(rr(s * 1.16, z, .17, .72, y - .03, .08), NEON2, .022, True)
    tube([(-3.1, y, .05), (3.1, y, .05)], NEON2, .016)
    rack(-2.75, 4.0); bells(2.2, 3.9, 8, -1); bench(.75, 4.1, .5)
    area((0, -2, 3), (0, 3.6, .8), 3, '#e9f2ec', 75); area((0, 3.2, 3.0), (0, 5.9, 1.4), 2.4, '#e6fff0', 40)
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[1].default_value = 0
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); C.objects.link(co); S.camera = co
co.location = ({'bunker': 0, 'tunnel': 0}.get(scene_, 0), -2.9 if scene_ != 'brick' else -2.4, 1.35); co.rotation_euler = (math.pi / 2, 0, 0)
cam.lens = 27 if not wide else 24; cam.shift_y = -.21 if not wide else -.03; cam.dof.use_dof = False
r = S.render; r.engine = 'CYCLES'; c = S.cycles; c.samples = int(SPP); c.use_denoising = True; c.adaptive_threshold = .02; c.max_bounces = 6; c.device = 'CPU'; c.sample_clamp_indirect = 4
r.resolution_x, r.resolution_y = (1170, 1860) if not wide else (1920, 1000); r.resolution_percentage = int(PCT)
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .3
r.filepath = OUT; r.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
