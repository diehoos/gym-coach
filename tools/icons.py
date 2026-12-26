# Renders the app icon options. python icons.py <dumbbell|bars|g> <size> <samples> <out.png>     (pip install bpy)
import bpy, math, sys
from mathutils import Vector
W, SIZE, SPP, OUT = sys.argv[1:5]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; C = S.collection
def hx(h): return tuple(((int(h[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)) + (1,)
def mat(col, rough=.2, metal=0, trans=0, emit=0, coat=0):
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; I = b.inputs
    I['Base Color'].default_value = hx(col); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal; I['Transmission Weight'].default_value = trans; I['IOR'].default_value = 1.35; I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = .05
    if emit: I['Emission Color'].default_value = hx(col); I['Emission Strength'].default_value = emit
    return m
def back(a, b, c):    # soft radial background, lit by itself
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, -.9)); o = bpy.context.object; m = bpy.data.materials.new('bg'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear()
    t = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (.1, -.22, 0); g = N.new('ShaderNodeTexGradient'); g.gradient_type = 'SPHERICAL'; r = N.new('ShaderNodeValToRGB'); e = N.new('ShaderNodeEmission'); u = N.new('ShaderNodeOutputMaterial')
    mp.inputs['Scale'].default_value = (.62, .62, .62); L.new(t.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], g.inputs[0]); L.new(g.outputs[0], r.inputs[0]); L.new(r.outputs[0], e.inputs[0]); L.new(e.outputs[0], u.inputs[0])
    r.color_ramp.elements[0].color = hx(a); r.color_ramp.elements[1].color = hx(c); q = r.color_ramp.elements.new(.45); q.color = hx(b); o.data.materials.append(m)
def cyl(loc, r, d, m, rot=(0, 0, 0), bev=.06, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, location=loc, rotation=rot, vertices=160); o = bpy.context.object; b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 10; b.limit_method = 'ANGLE'; o.data.materials.append(m); o.data.shade_smooth(); o.modifiers.new('n', 'WEIGHTED_NORMAL'); o.parent = parent; return o
def slab(loc, size, m, rad, bev=.05, depth=.3):       # rounded rectangle
    w, h = size; pts = []
    for cx, cy, a0 in ((w/2-rad, h/2-rad, 0), (-w/2+rad, h/2-rad, 90), (-w/2+rad, -h/2+rad, 180), (w/2-rad, -h/2+rad, 270)):
        for k in range(17): a = math.radians(a0 + k * 90 / 16); pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
    n = len(pts); v = [(x, y, z) for z in (-depth/2, depth/2) for x, y in pts]; f = [tuple(range(n))[::-1], tuple(range(n, 2*n))] + [(i, (i+1) % n, n + (i+1) % n, n + i) for i in range(n)]
    me = bpy.data.meshes.new('s'); me.from_pydata(v, [], f); o = bpy.data.objects.new('s', me); C.objects.link(o); o.location = loc; b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 10; b.limit_method = 'ANGLE'; b.angle_limit = .7; me.materials.append(m); me.shade_smooth(); o.modifiers.new('n', 'WEIGHTED_NORMAL'); return o
def light(loc, size, W, col='#ffffff', sy=None):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = W; l.size = size; l.color = hx(col)[:3]
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new('a', l); C.objects.link(o); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

light((-1.6, 2.6, 2.6), 1.6, 110); light((2.6, -1.2, 2.2), .7, 40, '#c9ffc0', 3)
if W == 'dumbbell': light((0, 0, 4), 2.4, 40)
def group(rot, k=1, loc=(0, 0, 0)):
    e = bpy.data.objects.new('e', None); C.objects.link(e); e.rotation_euler = [math.radians(a) for a in rot]; e.scale = (k,) * 3; e.location = loc
    for o in C.objects:
        if o.type == 'MESH' and o.name != 'Plane' and not o.parent: o.parent = e
if W == 'dumbbell':
    back('#06120c', '#12402a', '#2f8a57'); e = bpy.data.objects.new('e', None); C.objects.link(e); R = (0, math.pi / 2, 0)
    cyl((0, 0, 0), .115, 1.1, mat('#f2f7ee', .22, .35), R, .02, e); GL = mat('#e9fff0', .06, 0, .92, coat=1); LI = mat('#b9ec8f', .16, 0, .25, .25, 1)
    for s in (1, -1): cyl((s * .43, 0, 0), .56, .25, LI, R, .08, e); cyl((s * .72, 0, 0), .42, .23, GL, R, .08, e); cyl((s * .9, 0, 0), .1, .14, mat('#f2f7ee', .22, .35), R, .03, e)
    e.rotation_euler = (math.radians(24), math.radians(-24), math.radians(38)); e.scale = (1.04,) * 3
elif W == 'bars':
    back('#8fcf86', '#c4eba4', '#f0fbdc')
    for i, (h, c, t) in enumerate(((.6, '#5fc26b', .0), (1.05, '#238a4e', .0), (1.55, '#0c4a2b', .0))): slab(((i - 1) * .56, -.775 + h / 2, 0), (.44, h), mat(c, .22, 0, t, coat=1), .2, .12, .44)
    group((-16, -32, 0), 1.0, (.01, 0, 0))
else:
    back('#020805', '#0a2116', '#17472f'); L = mat('#aee885', .16, 0, .15, .35, 1); GL = mat('#17553a', .38)
    cyl((0, 0, -.16), .95, .24, GL, bev=.09)
    n, r0, r1, z0, z1 = 120, .43, .74, .02, .26; a0, a1 = math.radians(44), math.radians(352); v, f = [], []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        for r, z in ((r0, z0), (r1, z0), (r1, z1), (r0, z1)): v.append((r * math.cos(a), r * math.sin(a), z))
        if i: p, q = 4 * (i - 1), 4 * i; f += [(p + k, q + k, q + (k + 1) % 4, p + (k + 1) % 4) for k in range(4)]
    f += [(3, 2, 1, 0), tuple(4 * n + k for k in range(4))]; me = bpy.data.meshes.new('g'); me.from_pydata(v, [], f); o = bpy.data.objects.new('g', me); C.objects.link(o); bpy.context.view_layer.objects.active = o
    import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); b = o.modifiers.new('b', 'BEVEL'); b.width = .05; b.segments = 8; b.limit_method = 'ANGLE'; b.angle_limit = .7; me.materials.append(L); me.shade_smooth(); o.modifiers.new('n', 'WEIGHTED_NORMAL')
    slab((.345, .0, .145), (.79, .27), L, .05, .045, .27); ST = mat('#f4f8f2', .2, .3)      # the bar of the G is a loaded barbell
    slab((.03, 0, .2), (.12, .54), ST, .05, .04, .3); slab((-.12, 0, .2), (.1, .36), ST, .045, .04, .26); group((-20, -26, 0), .98)
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; bg = S.world.node_tree.nodes['Background']; bg.inputs[0].default_value = hx('#dff5e0' if W == 'bars' else '#3f8a60'); bg.inputs[1].default_value = .6
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); C.objects.link(co); S.camera = co; cam.type = 'ORTHO'; cam.ortho_scale = 2.35; co.location = (0, 0, 5)
r = S.render; r.engine = 'CYCLES'; S.cycles.samples = int(SPP); S.cycles.use_denoising = True; S.cycles.max_bounces = 10; r.resolution_x = r.resolution_y = int(SIZE); S.view_settings.view_transform = 'Standard'
r.filepath = OUT; r.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
