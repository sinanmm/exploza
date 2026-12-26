"""Cabin window for the opening. Models the wall, bezel, reveal and shade, and renders each layer with Cycles.
Run: python render-cabin.py OUT WIDTH SAMPLES layer...   layers: open closed shade"""
import bpy, math, sys
from mathutils import Vector
out, W, S, layers = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
A, B, N = .1176, .168, 2.75                      # half size of the clear opening, metres, and its squareness
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene

def outline(o, n=360):
    """The opening's edge pushed outwards by o."""
    p = []
    for i in range(n):
        t = 2*math.pi*i/n; c, s = math.cos(t), math.sin(t)
        x, y = A*math.copysign(abs(c)**(2/N), c), B*math.copysign(abs(s)**(2/N), s)
        g = Vector((abs(x/A)**(N-1)/A*math.copysign(1, x), abs(y/B)**(N-1)/B*math.copysign(1, y))).normalized() if abs(x)+abs(y) else Vector((1, 0))
        p.append((x+g.x*o, y+g.y*o))
    return p
def rings(name, prof, mat, n=360, bend=0):
    v, f = [], []
    for o, z in prof:
        for x, y in outline(o, n): v.append((x, y, z-bend*y*y))
    for r in range(len(prof)-1):
        for i in range(n): a, b = r*n+i, r*n+(i+1) % n; f.append((a, b, b+n, a+n))
    return mesh(name, v, f, mat)
def mesh(name, v, f, mat):
    m = bpy.data.meshes.new(name); m.from_pydata(v, [], f); m.update(); m.polygons.foreach_set('use_smooth', [True]*len(m.polygons)); m.materials.append(mat)
    o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); return o
def smooth(pts, k=9):
    """Catmull-Rom through the profile, so every edge is a soft moulded radius."""
    q = []
    for i in range(len(pts)-1):
        a, b, c, d = pts[max(i-1, 0)], pts[i], pts[i+1], pts[min(i+2, len(pts)-1)]
        for j in range(k):
            t = j/k; q.append(tuple(.5*((2*b[m])+(-a[m]+c[m])*t+(2*a[m]-5*b[m]+4*c[m]-d[m])*t*t+(-a[m]+3*b[m]-3*c[m]+d[m])*t**3) for m in (0, 1)))
    return q+[pts[-1]]
def plastic(name, col, rough, grain=0, scale=900, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = .42; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .3
    if grain:
        co, no, bu = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeTexVoronoi'), nt.nodes.new('ShaderNodeBump'); no.inputs['Scale'].default_value = scale; bu.inputs['Strength'].default_value = grain; bu.inputs['Distance'].default_value = .0004
        nt.links.new(co.outputs['Object'], no.inputs['Vector']); nt.links.new(no.outputs['Distance'], bu.inputs['Height']); nt.links.new(bu.outputs['Normal'], b.inputs['Normal'])
    return m
def glow(name, col, power):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = power; return m

wallm, bez, rev, rub, shd = plastic('wall', (.60, .60, .585), .62, .5, 700), plastic('bezel', (.78, .765, .735), .34, .10, 1400, .25), plastic('reveal', (.70, .69, .66), .42, .1, 1400), plastic('rubber', (.02, .022, .022), .5), plastic('shade', (.60, .555, .49), .46, .22, 1100)
# Side wall: rises gently towards the bezel, then curves away with the fuselage.
wall = rings('wall', smooth([(.0475, -.006), (.0500, -.0045), (.0530, -.0012), (.0580, 0), (.0700, .0004)])+[(.09, 0), (.13, 0), (.2, 0), (.35, 0), (.6, 0), (1.2, 0)], wallm, bend=.10)
rings('bezel', smooth([(.0125, -.0200), (.0135, -.0095), (.0150, -.0020), (.0178, .0022), (.0215, .0030), (.0236, .0016), (.0246, .0000), (.0258, .0016), (.0285, .0060), (.0340, .0086), (.0410, .0084), (.0462, .0060), (.0490, .0022), (.0492, -.0004), (.0474, -.0022)]), bez)
rings('strip', [(.0458, -.0034), (.0474, -.0046)], glow('led', (1, .74, .48), 34))
rings('reveal', smooth([(.0150, -.0210), (.0132, -.0235), (.0118, -.0290), (.0092, -.0420), (.0078, -.0475), (.0064, -.0490), (.0056, -.0480), (.0046, -.0500), (.0034, -.0580), (.0030, -.0600)]), rev)
rings('seal', smooth([(.0034, -.0590), (.0022, -.0585), (.0010, -.0600), (0, -.0640)]), rub)
# The shade: a sheet cut to the window's own curve, a pressed rim along its foot and a finger pull.
def shade():
    nx, ny, v, f = 120, 200, [], []; half = outline(.0148, 720); edge = sorted([p for p in half if p[1] <= 0], key=lambda p: p[0]); xs = [p[0] for p in edge]
    import bisect
    def foot(x):
        i = min(max(bisect.bisect(xs, x), 1), len(xs)-1); (x0, y0), (x1, y1) = edge[i-1], edge[i]; return y0+(y1-y0)*((x-x0)/(x1-x0) if x1 != x0 else 0)
    w = max(xs)-1e-5
    for j in range(ny+1):
        for i in range(nx+1):
            x = -w*math.cos(math.pi*i/nx); y0 = foot(x); y = y0+(.30-y0)*(j/ny)**1.5; d = min(y-y0, .05) if abs(x) < w else 0; e = min(d, (w-abs(x))*1.2)
            z = -.0195+.0016*math.exp(-((e-.0045)/.0022)**2)-.0022*math.exp(-(e/.0012)**2)+.0025*(1-(x/w)**2)
            v.append((x, y, z))
    for j in range(ny):
        for i in range(nx): a = j*(nx+1)+i; f.append((a, a+1, a+nx+2, a+nx+1))
    return mesh('shade', v, f, shd)
sh = [shade()]
def pull():
    v, f, n, m = [], [], 40, 16; cy = -B+.0175
    for i in range(n+1):                          # a slim lip that catches light on top and shades the slot below
        u = i/n*2-1; w = .0048*(1-abs(u)**6)**.5+.0002; x = u*.050; dip = .0016*(1-u*u)
        for j in range(m+1): t = math.pi*j/m; v.append((x, cy-dip+w*math.cos(t), -.0172+.0098*math.sin(t)*(1-abs(u)**8)))
    for i in range(n):
        for j in range(m): a = i*(m+1)+j; f.append((a, a+1, a+m+2, a+m+1))
    return mesh('pull', v, f, shd)
sh.append(pull())

def area(name, loc, to, size, col, power, sy=None):
    l = bpy.data.lights.new(name, 'AREA'); l.energy, l.color, l.size = power, col, size
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new(name, l); o.location = loc; o.rotation_euler = (Vector(to)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; sc.collection.objects.link(o); return o
warm = area('warm', (.85, .62, .55), (.30, .12, 0), .30, (1, .40, .16), 7)
cool = area('cool', (-1.1, .25, .9), (-.25, 0, 0), .9, (.25, .55, .66), 5.5)
top = area('top', (0, 1.1, .9), (0, 0, 0), .8, (1, .84, .70), 1.5, .25)
sky = area('sky', (0, .25, -.55), (0, 0, 0), .9, (.72, .88, 1), 0)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.color = (1, .72, .42); sun.data.angle = .02; sun.data.energy = 0; sun.rotation_euler = Vector((.60, -.20, .62)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(sun)
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.05, .09, .095, 1); sc.world.node_tree.nodes['Background'].inputs[1].default_value = .6

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (0, 0, 1.15); cam.data.sensor_width = 36
VH = 2*B*2.6; cam.data.lens = 18/((VH*1.5/2)/(1.15+.06))        # the clear opening is 1/2.6 of the picture's height
r = sc.render; r.resolution_x, r.resolution_y = W, round(W/1.5); r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'
r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = S; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 8; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .55
frame = [o for o in sc.objects if o.type == 'MESH' and o not in sh]
for l in layers:
    for o in frame: o.visible_camera = l != 'shade'
    for o in sh: o.visible_camera = l in ('shade', 'test'); o.hide_render = l == 'open'
    op = l == 'open'; sky.data.energy = 7 if op else .0; sun.data.energy = 7 if op else 0; warm.data.energy = 9 if op else 7; warm.data.color = (1, .50, .22) if op else (1, .38, .17)
    r.filepath = f'{out}_{l}.png'; bpy.ops.render.render(write_still=True)
