# Renders the gym pictures at the top of the home page. Everything in them is modelled here, no photos are used.
# python hero.py <lower|upper> <phone|wide> <samples> <scale %> <bold font .ttf> <out.png>     (pip install bpy)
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

box('floor', (0, 0, -.02), (14, 14, .04), FLOOR, bev=0); box('wall', (0, 4.2, 2), (14, .1, 5), WALL, bev=0)
for i in range(-6, 7): box('seam', (i * 1.0 + .3, 0, .0002), (.004, 14, .001), DARK, bev=0)
for x in (-2.2, -.9, .4, 1.7, 3.0): box('tube', (x, 4.05, 1.55), (.035, .035, 2.6), GLOW if x in (.4, 3.0) else GLOW2, bev=0)
for x in (-1.7, -.5, 1.05, 2.3):                              # racks, far out of focus
    for y in (2.6, 3.3): box('up', (x, y, 1.2), (.075, .075, 2.4), DARK)
    box('top', (x, 2.95, 2.36), (.075, .75, .075), DARK)
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = hexc('#1d3d2c'); S.world.node_tree.nodes['Background'].inputs[1].default_value = .6
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); C.objects.link(co); S.camera = co; cam.dof.use_dof = True
def look(p, t, mm, f, foc, sx=0, sy=0): co.location = p; co.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = mm; cam.dof.aperture_fstop = f; cam.dof.focus_distance = (Vector(foc) - Vector(p)).length; cam.shift_x = sx; cam.shift_y = sy

if scene_ == 'lower':
    barbell((0, 0, .225), (0, 0, math.radians(-62)))
    area((-1.3, -1.3, 1.5), (.1, -.1, .25), .9, '#f3fff0', 38); area((1.6, .9, 1.0), (.1, 0, .25), .5, '#8ff0b0', 40, 1.4); area((0, 3.0, 2.8), (0, 4.2, .8), 5, '#57c987', 60, .5); area((.2, .9, 1.9), (0, 0, .2), 1.4, '#e6ffe0', 34)
    if crop == 'phone': look((-.30, -1.42, .34), (.11, -.1, .235), 72, 2.0, (.08, -.16, .25), -.10, -.13)
    else: look((-.42, -1.42, .36), (.08, -.1, .25), 46, 2.2, (.08, -.16, .25), -.2, 0)
else:
    for z, y in ((.30, -.02), (.66, .12)):
        for dy in (-.09, .09): box('rail', (.6, y + dy, z - .075), (3.6, .035, .02), DARK, rot=(0, 0, 0))
        box('lip', (.6, y - .115, z - .062), (3.6, .012, .05), DARK)
        for i in range(12): dumbbell((-.85 + i * .172, y, z), (random.uniform(-.1, .1), 0, math.pi / 2 * -1), 1 + .02 * (i % 3 == 0), str(12 + 2 * i))
    for x in (-1.12, 2.3): box('leg', (x, .05, .42), (.06, .3, .84), DARK)
    area((-1.4, -1.3, 1.6), (.0, 0, .5), .9, '#f3fff0', 40); area((1.9, -.5, 1.2), (.3, 0, .5), .5, '#8ff0b0', 40, 1.4); area((0, 3.0, 2.8), (0, 4.2, .8), 5, '#57c987', 60, .5); area((.0, .9, 1.9), (0, 0, .4), 1.4, '#e6ffe0', 30)
    if crop == 'phone': look((-1.0, -.86, .80), (-.1, .05, .58), 44, 1.8, (-.42, -.1, .6), 0, -.10)
    else: look((-1.0, -.90, .72), (-.1, .05, .50), 38, 2.0, (-.42, -.1, .5), -.16, 0)
r = S.render; r.engine = 'CYCLES'; c = S.cycles; c.samples = int(SPP); c.use_denoising = True; c.use_adaptive_sampling = True; c.adaptive_threshold = .015; c.max_bounces = 6; c.device = 'CPU'
r.resolution_x, r.resolution_y = (1100, 1200) if crop == 'phone' else (1920, 1000); r.resolution_percentage = int(PCT)
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .6
r.filepath = OUT; r.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
