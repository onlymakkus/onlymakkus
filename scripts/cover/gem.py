"""Gemeinsamer Baukasten für die Spiele-Cover: Szene, Materialien, Formen, Licht, Nachbearbeitung."""
import bpy, math, random, os, sys, tempfile
import numpy as np
from mathutils import Vector, Matrix, Euler
from PIL import Image
from scipy.ndimage import gaussian_filter

HIER = os.path.dirname(os.path.abspath(__file__))
PI = math.pi

def farbe(h, a=1.0):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x / 12.92) if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (a,)

ROT, GLUT, AMBER, GOLD = '#ff2a1e', '#ff5a1c', '#ff9d2e', '#ffc23d'
CYAN, BLAU, MAGENTA, SMARAGD, VIOLETT, WEISS = '#22c8ff', '#3a6bff', '#ff2a8c', '#14e08a', '#8a3dff', '#ffffff'

# ---------- Szene ----------
def neu(kamera, ziel, brennweite=50, blende=None, fokus=None, himmel='#05070d', kraft=.25):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    cam = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', cam); s.collection.objects.link(o)
    o.location = kamera
    o.rotation_euler = (Vector(ziel) - Vector(kamera)).to_track_quat('-Z', 'Y').to_euler()
    cam.lens = brennweite
    s.camera = o
    if blende:
        cam.dof.use_dof = True
        cam.dof.aperture_fstop = blende
        cam.dof.focus_distance = (Vector(fokus or ziel) - Vector(kamera)).length
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    n = w.node_tree.nodes; n.clear()
    bg = n.new('ShaderNodeBackground'); out = n.new('ShaderNodeOutputWorld')
    bg.inputs[0].default_value = farbe(himmel); bg.inputs[1].default_value = kraft
    w.node_tree.links.new(bg.outputs[0], out.inputs[0])
    return s

def ding(name, mesh, mat=None, ort=(0, 0, 0), dreh=(0, 0, 0), gr=1, glatt=False, fase=0, seg=4):
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    o.location = ort; o.rotation_euler = dreh
    o.scale = (gr, gr, gr) if isinstance(gr, (int, float)) else gr
    if mat: 
        mesh.materials.clear(); mesh.materials.append(mat)
    if glatt:
        for p in mesh.polygons: p.use_smooth = True
    if fase:
        m = o.modifiers.new('f', 'BEVEL'); m.width = fase; m.segments = seg; m.limit_method = 'ANGLE'; m.harden_normals = False
        for p in mesh.polygons: p.use_smooth = True
        w = o.modifiers.new('n', 'WEIGHTED_NORMAL')
    return o

# ---------- Materialien ----------
_n = [0]
def _mat():
    _n[0] += 1
    m = bpy.data.materials.new(f'm{_n[0]}'); m.use_nodes = True
    return m, m.node_tree.nodes['Principled BSDF'], m.node_tree

def stoff(c, metall=0, rau=.4, lack=0, glueh=None, kraft=0, durch=0, ior=1.45, spec=.5, film=0):
    m, b, _ = _mat()
    b.inputs['Base Color'].default_value = farbe(c)
    b.inputs['Metallic'].default_value = metall
    b.inputs['Roughness'].default_value = rau
    b.inputs['Coat Weight'].default_value = lack
    b.inputs['Coat Roughness'].default_value = .04
    b.inputs['Transmission Weight'].default_value = durch
    b.inputs['IOR'].default_value = ior
    b.inputs['Specular IOR Level'].default_value = spec
    if film:
        b.inputs['Thin Film Thickness'].default_value = film
        b.inputs['Thin Film IOR'].default_value = 1.6
    if glueh:
        b.inputs['Emission Color'].default_value = farbe(glueh)
        b.inputs['Emission Strength'].default_value = kraft
    return m

def glas(c, rau=.03, glueh=.0, ior=1.45, film=0): return stoff(c, rau=rau, durch=1, ior=ior, glueh=c, kraft=glueh, film=film)
def obsidian(rau=.12, c='#06070c'): return stoff(c, rau=rau, lack=1, spec=.7)
def chrom(rau=.04, c='#dfe4ee'): return stoff(c, metall=1, rau=rau)

def leucht(c, kraft):
    m = bpy.data.materials.new('l'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial')
    e.inputs[0].default_value = farbe(c); e.inputs[1].default_value = kraft
    t.links.new(e.outputs[0], o.inputs[0]); return m

def fels(c='#0b0c12', skala=1.5, tiefe=.6, rau=.55):
    m, b, t = _mat()
    b.inputs['Base Color'].default_value = farbe(c); b.inputs['Roughness'].default_value = rau
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = skala; n.inputs['Detail'].default_value = 9; n.inputs['Roughness'].default_value = .62
    k = t.nodes.new('ShaderNodeTexCoord'); u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = tiefe; u.inputs['Distance'].default_value = .3
    t.links.new(k.outputs['Object'], n.inputs['Vector']); t.links.new(n.outputs[0], u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal'])
    return m

# ---------- Formen ----------
def netz(verts, faces):
    m = bpy.data.meshes.new('m'); m.from_pydata([tuple(v) for v in verts], [], faces); m.validate(); m.update(); return m

def _bm(fn):
    import bmesh
    b = bmesh.new(); fn(bmesh, b); m = bpy.data.meshes.new('m'); b.to_mesh(m); b.free(); return m

def quader(sx, sy, sz):
    x, y, z = sx / 2, sy / 2, sz / 2
    return netz([(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)],
                [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
def kugel(r=1, u=64, v=32): return _bm(lambda bm, b: bm.ops.create_uvsphere(b, u_segments=u, v_segments=v, radius=r))
def iko(r=1, n=1): return _bm(lambda bm, b: bm.ops.create_icosphere(b, subdivisions=n, radius=r))
def kegel(r1, r2, h, seg=64): return _bm(lambda bm, b: bm.ops.create_cone(b, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h))
def zyl(r, h, seg=64): return kegel(r, r, h, seg)

def platte(punkte, d):
    """Vieleck in XZ, Dicke entlang Y"""
    n = len(punkte)
    v = [(x, -d / 2, z) for x, z in punkte] + [(x, d / 2, z) for x, z in punkte]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    m = netz(v, f); 
    import bmesh
    b = bmesh.new(); b.from_mesh(m); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free()
    return m

def dreher(profil, seg=96):
    """Drehkörper um Z aus (r, z)"""
    v, f = [], []; n = len(profil)
    for i in range(seg):
        a = 2 * PI * i / seg
        v += [(r * math.cos(a), r * math.sin(a), z) for r, z in profil]
    for i in range(seg):
        for j in range(n - 1):
            a, b = i * n + j, ((i + 1) % seg) * n + j
            f.append((a, b, b + 1, a + 1))
    return netz(v, f)

def rohr(punkte, r, mat, zu=False, weich=True, radien=None, ort=(0, 0, 0), dreh=(0, 0, 0), aufl=6):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = aufl; c.use_fill_caps = True; c.resolution_u = 24
    if weich:
        s = c.splines.new('NURBS'); s.points.add(len(punkte) - 1); s.order_u = 4; s.use_endpoint_u = not zu
    else:
        s = c.splines.new('POLY'); s.points.add(len(punkte) - 1)
    s.use_cyclic_u = zu
    for i, q in enumerate(punkte):
        s.points[i].co = (*q, 1)
        if radien: s.points[i].radius = radien[i]
    c.materials.append(mat)
    o = bpy.data.objects.new('rohr', c); bpy.context.scene.collection.objects.link(o); o.location = ort; o.rotation_euler = dreh
    return o

def ring(R, r, mat, ort=(0, 0, 0), dreh=(0, 0, 0), von=0, bis=2 * PI, n=96):
    voll = bis - von > 2 * PI - 1e-3
    pts = [(R * math.cos(von + (bis - von) * i / (n if voll else n - 1)), R * math.sin(von + (bis - von) * i / (n if voll else n - 1)), 0) for i in range(n)]
    return rohr(pts, r, mat, zu=voll, weich=False, ort=ort, dreh=dreh)

_font = [None]
def text(s, mat, gr=1, dick=.1, fase=.015, ort=(0, 0, 0), dreh=(PI / 2, 0, 0)):
    if not _font[0] or _font[0] not in bpy.data.fonts.values(): _font[0] = bpy.data.fonts.load(os.path.join(HIER, 'bs.ttf'))
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = _font[0]; c.size = gr; c.extrude = dick / 2; c.bevel_depth = fase; c.bevel_resolution = 3
    c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.materials.append(mat)
    o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); o.location = ort; o.rotation_euler = dreh
    return o

def eltern(teile, ort=(0, 0, 0), dreh=(0, 0, 0), gr=1):
    e = bpy.data.objects.new('e', None); bpy.context.scene.collection.objects.link(e)
    for t in teile: t.parent = e
    e.location = ort; e.rotation_euler = dreh; e.scale = (gr, gr, gr)
    return e

# ---------- Licht ----------
def flaeche(ort, ziel, c, watt, gr=2, gry=None, sichtbar=False, glanz=True):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = watt; l.color = farbe(c)[:3]; l.shape = 'RECTANGLE'; l.size = gr; l.size_y = gry or gr
    o = bpy.data.objects.new('a', l); bpy.context.scene.collection.objects.link(o); o.location = ort
    o.rotation_euler = (Vector(ziel) - Vector(ort)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = sichtbar; o.visible_glossy = glanz
    return o
def punkt(ort, c, watt, r=.1):
    l = bpy.data.lights.new('p', 'POINT'); l.energy = watt; l.color = farbe(c)[:3]; l.shadow_soft_size = r
    o = bpy.data.objects.new('p', l); bpy.context.scene.collection.objects.link(o); o.location = ort; o.visible_camera = o.visible_glossy = False; return o
def spot(ort, ziel, c, watt, winkel=30, rand=.3, r=.05):
    l = bpy.data.lights.new('s', 'SPOT'); l.energy = watt; l.color = farbe(c)[:3]; l.spot_size = math.radians(winkel); l.spot_blend = rand; l.shadow_soft_size = r
    o = bpy.data.objects.new('s', l); bpy.context.scene.collection.objects.link(o); o.location = ort
    o.rotation_euler = (Vector(ziel) - Vector(ort)).to_track_quat('-Z', 'Y').to_euler(); return o

def nebel(dichte=.02, gr=(60, 60, 30), ort=(0, 0, 0), c='#ffffff', wolkig=0, aniso=.2):
    m = bpy.data.materials.new('v'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    s = t.nodes.new('ShaderNodeVolumeScatter'); o = t.nodes.new('ShaderNodeOutputMaterial')
    s.inputs['Color'].default_value = farbe(c); s.inputs['Density'].default_value = dichte; s.inputs['Anisotropy'].default_value = aniso
    if wolkig:
        k = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = wolkig; n.inputs['Detail'].default_value = 3
        r = t.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .38; r.inputs[2].default_value = .72; r.inputs[4].default_value = dichte * 2.4
        t.links.new(k.outputs['Object'], n.inputs['Vector']); t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], s.inputs['Density'])
    t.links.new(s.outputs[0], o.inputs['Volume'])
    return ding('nebel', quader(*gr), m, ort)

def funken(n, box, c, kraft=20, r=(.008, .03), samen=1, meide=None):
    rnd = random.Random(samen); m = leucht(c, kraft); me = iko(1, 1)
    for i in range(n):
        q = [rnd.uniform(*b) for b in box]
        o = ding('f', me, None, q, gr=rnd.uniform(*r))
    me.materials.append(m)

# ---------- Rechnen und Entwickeln ----------
def bild(name, final=False, samples=None, bloom=.5, belichtung=1.0, kontrast=1.0, saett=1.08, vignette=.55, korn=.009, tiefe=8, schwelle=.9, groesse=None):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; c = s.cycles
    c.device = 'CPU'; c.samples = samples or (96 if final else 32); c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
    c.use_adaptive_sampling = True; c.adaptive_threshold = .02 if final else .05
    c.max_bounces = tiefe; c.transmission_bounces = tiefe; c.glossy_bounces = 5; c.diffuse_bounces = 2; c.volume_bounces = 0; c.transparent_max_bounces = 24
    c.sample_clamp_indirect = 6; c.caustics_reflective = False; c.caustics_refractive = False
    s.render.resolution_x, s.render.resolution_y = (groesse or (1120, 700)) if final else (640, 400)
    s.render.resolution_percentage = 100
    if os.environ.get('KERNE'): s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ['KERNE'])
    f = tempfile.mktemp(suffix='.exr'); s.render.filepath = f
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); os.remove(f)
    a = a.reshape(h, w, 4)[::-1, :, :3] * belichtung
    # Leuchten wie in einer echten Linse: helle Stellen strahlen in mehreren Weiten aus
    hell = np.minimum(np.maximum(a - schwelle, 0), 14)
    g = sum(np.stack([gaussian_filter(hell[..., k], w * r) for k in range(3)], -1) * v for r, v in ((.004, .5), (.014, .32), (.045, .22), (.12, .16)))
    a = a + g * bloom
    # Filmkurve: Lichter laufen weich ins Helle statt hart abzuschneiden
    lum = a @ np.array([.2126, .7152, .0722], np.float32); lum = lum[..., None]
    a = np.maximum(lum + (a - lum) * saett, 0)
    ueber = np.maximum(a.max(-1, keepdims=True) - .8, 0); a = a + ueber * np.array([.10, .16, .10], np.float32)  # sehr hell kippt ins Weiße
    x = a * .8
    a = np.clip((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0, 1)
    a = np.where(a <= .0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 1e-6), 1 / 2.4) - .055)
    a = np.clip(.5 + (a - .5) * kontrast, 0, 1)
    yy, xx = np.mgrid[0:h, 0:w]; d = np.hypot((xx / w - .5) * 1.05, (yy / h - .5) * 1.1)
    a *= (1 - vignette * np.clip((d - .28) / .5, 0, 1) ** 1.6)[..., None]
    a += np.random.default_rng(1).normal(0, korn, (h, w, 1)) * (.35 + .65 * (1 - a.mean(-1, keepdims=True)))
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{HIER}/out/{name}.png')

def schein(ort, gr, c, kraft, gry=None, wolkig=0, samen=0, spiegeln=False):
    """Weicher Lichtschleier: Fläche zur Kamera, nur für die Kamera sichtbar. Ersetzt teuren Nebel."""
    m = bpy.data.materials.new('sch'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    k = N('ShaderNodeTexCoord'); g = N('ShaderNodeTexGradient'); g.gradient_type = 'SPHERICAL'; L(k.outputs['Object'], g.inputs[0])
    po = N('ShaderNodeMath'); po.operation = 'POWER'; po.inputs[1].default_value = 2.2; L(g.outputs[1], po.inputs[0]); wert = po.outputs[0]
    if wolkig:
        n = N('ShaderNodeTexNoise'); n.noise_dimensions = '4D'; n.inputs['W'].default_value = samen; n.inputs['Scale'].default_value = wolkig; n.inputs['Detail'].default_value = 5; L(k.outputs['Object'], n.inputs['Vector'])
        r = N('ShaderNodeMapRange'); r.inputs[1].default_value = .36; r.inputs[2].default_value = .72; L(n.outputs[0], r.inputs[0])
        mu = N('ShaderNodeMath'); mu.operation = 'MULTIPLY'; L(wert, mu.inputs[0]); L(r.outputs[0], mu.inputs[1]); wert = mu.outputs[0]
    e = N('ShaderNodeEmission'); e.inputs[0].default_value = farbe(c); mm = N('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = kraft; L(wert, mm.inputs[0]); L(mm.outputs[0], e.inputs[1])
    tr = N('ShaderNodeBsdfTransparent'); ad = N('ShaderNodeAddShader'); L(e.outputs[0], ad.inputs[0]); L(tr.outputs[0], ad.inputs[1]); o = N('ShaderNodeOutputMaterial'); L(ad.outputs[0], o.inputs[0])
    cam = bpy.context.scene.camera; _n[0] += 1; ort = (ort[0], ort[1] + _n[0] % 17 * .013, ort[2])  # nie zwei Flächen genau aufeinander
    q = ding('schein', netz([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [(0, 1, 2, 3)]), m, ort)
    q.rotation_euler = cam.rotation_euler; q.scale = (gr, gry or gr, 1)
    q.visible_shadow = q.visible_diffuse = q.visible_glossy = q.visible_transmission = q.visible_volume_scatter = False
    q.visible_glossy = spiegeln
    return q

def glutstein(innen, mitte, aussen, kraft=6, rau=.08, blend=.5):
    """Leuchtender Edelstein: zur Kamera gerichtete Facetten glühen heiß, die Ränder laufen dunkel aus"""
    m, b, t = _mat(); N = t.nodes.new; L = t.links.new
    f = N('ShaderNodeLayerWeight'); f.inputs[0].default_value = blend; r = N('ShaderNodeValToRGB'); e = r.color_ramp.elements
    e[0].position = .0; e[0].color = farbe(innen); e[1].position = 1; e[1].color = farbe(aussen); x = e.new(.38); x.color = farbe(mitte)
    k = N('ShaderNodeMapRange'); k.inputs[1].default_value = 0; k.inputs[2].default_value = .9; k.inputs[3].default_value = kraft; k.inputs[4].default_value = kraft * .06
    L(f.outputs['Facing'], r.inputs[0]); L(f.outputs['Facing'], k.inputs[0]); L(r.outputs[0], b.inputs['Emission Color']); L(k.outputs[0], b.inputs['Emission Strength'])
    b.inputs['Base Color'].default_value = farbe(aussen); b.inputs['Roughness'].default_value = rau; b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .03
    return m

def gluehrand(c='#08090f', rand=CYAN, kraft=2.5, rau=.2, blend=.25, metall=.3):
    """Dunkler Körper mit leuchtender Kante gegen das Licht"""
    m, b, t = _mat(); f = t.nodes.new('ShaderNodeLayerWeight'); f.inputs[0].default_value = blend
    p = t.nodes.new('ShaderNodeMath'); p.operation = 'POWER'; p.inputs[1].default_value = 3; mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = kraft
    t.links.new(f.outputs['Facing'], p.inputs[0]); t.links.new(p.outputs[0], mu.inputs[0]); t.links.new(mu.outputs[0], b.inputs['Emission Strength'])
    b.inputs['Emission Color'].default_value = farbe(rand); b.inputs['Base Color'].default_value = farbe(c); b.inputs['Roughness'].default_value = rau; b.inputs['Metallic'].default_value = metall; b.inputs['Coat Weight'].default_value = .6
    return m

def zielen(o, richtung, vorn=(0, -1, 0)):
    """Lokale Z-Achse entlang richtung, lokale -Y-Seite möglichst nach vorn"""
    z = Vector(richtung).normalized(); v = Vector(vorn); y = -(v - z * v.dot(z)).normalized(); x = y.cross(z)
    o.rotation_euler = Matrix((x, y, z)).transposed().to_euler()

def strahl(von, nach, r1, r2, c, kraft, abfall=1.3, weich=2.0, seg=48):
    """Lichtkegel im Dunst"""
    d = Vector(nach) - Vector(von); l = d.length
    m = bpy.data.materials.new('st'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    def ma(op, a, b):
        n = N('ShaderNodeMath'); n.operation = op; n.use_clamp = op == 'SUBTRACT'
        for i, x in enumerate((a, b)):
            if isinstance(x, (int, float)): n.inputs[i].default_value = x
            else: L(x, n.inputs[i])
        return n.outputs[0]
    k = N('ShaderNodeTexCoord'); s = N('ShaderNodeSeparateXYZ'); L(k.outputs['Object'], s.inputs[0]); f = N('ShaderNodeLayerWeight'); f.inputs[0].default_value = .5
    w = ma('MULTIPLY', ma('POWER', ma('SUBTRACT', 1.0, ma('DIVIDE', s.outputs[2], l)), abfall), ma('POWER', ma('SUBTRACT', 1.0, f.outputs['Facing']), weich))
    e = N('ShaderNodeEmission'); e.inputs[0].default_value = farbe(c); L(ma('MULTIPLY', w, kraft), e.inputs[1])
    tr = N('ShaderNodeBsdfTransparent'); ad = N('ShaderNodeAddShader'); L(e.outputs[0], ad.inputs[0]); L(tr.outputs[0], ad.inputs[1]); o = N('ShaderNodeOutputMaterial'); L(ad.outputs[0], o.inputs[0])
    v = [(math.cos(2 * PI * i / seg) * r, math.sin(2 * PI * i / seg) * r, z) for r, z in ((r1, 0), (r2, l)) for i in range(seg)]
    q = ding('strahl', netz(v, [(i, (i + 1) % seg, (i + 1) % seg + seg, i + seg) for i in range(seg)]), m, von, glatt=True)
    q.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); q.visible_shadow = q.visible_diffuse = False
    return q

def gelaende(b, t, n, hoehe, mat, ort=(0, 0, 0)):
    """Höhenfeld: hoehe(x, y) → z"""
    v = [(x, y, hoehe(x, y)) for y in np.linspace(-t / 2, t / 2, n) for x in np.linspace(-b / 2, b / 2, n)]
    f = [(j * n + i, j * n + i + 1, j * n + n + i + 1, j * n + n + i) for j in range(n - 1) for i in range(n - 1)]
    return ding('g', netz(v, f), mat, ort, glatt=True)

def rund(w, h, r, seg=10):
    """Rechteck mit runden Ecken als Punktliste"""
    p = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg); p.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return p

def sterne(n=120, y=60, b=45, h=28, z=6, samen=3, c='#cfe0ff'):
    funken(n, ((-b, b), (y, y + 6), (z - h / 2, z + h / 2)), c, 9, (.02, .07), samen)

def bandlicht(c, kraft, weich=2.0):
    """Leuchtröhre mit weichen Rändern, durchscheinend"""
    m = bpy.data.materials.new('b'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    f = N('ShaderNodeLayerWeight'); f.inputs[0].default_value = .5; a = N('ShaderNodeMath'); a.operation = 'SUBTRACT'; a.inputs[0].default_value = 1; L(f.outputs['Facing'], a.inputs[1])
    p = N('ShaderNodeMath'); p.operation = 'POWER'; p.inputs[1].default_value = weich; L(a.outputs[0], p.inputs[0]); q = N('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = kraft; L(p.outputs[0], q.inputs[0])
    e = N('ShaderNodeEmission'); e.inputs[0].default_value = farbe(c); L(q.outputs[0], e.inputs[1]); tr = N('ShaderNodeBsdfTransparent'); ad = N('ShaderNodeAddShader'); L(e.outputs[0], ad.inputs[0]); L(tr.outputs[0], ad.inputs[1])
    o = N('ShaderNodeOutputMaterial'); L(ad.outputs[0], o.inputs[0]); return m

def verlauf_x(c1, c2, kraft, x0, x1, achse=0):
    m = bpy.data.materials.new('vx'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    k = N('ShaderNodeTexCoord'); s = N('ShaderNodeSeparateXYZ'); L(k.outputs['Object'], s.inputs[0]); r = N('ShaderNodeMapRange'); r.inputs[1].default_value = x0; r.inputs[2].default_value = x1; L(s.outputs[achse], r.inputs[0])
    f = N('ShaderNodeValToRGB'); f.color_ramp.elements[0].color = farbe(c1); f.color_ramp.elements[1].color = farbe(c2); L(r.outputs[0], f.inputs[0]); e = N('ShaderNodeEmission'); e.inputs[1].default_value = kraft; L(f.outputs[0], e.inputs[0])
    o = N('ShaderNodeOutputMaterial'); L(e.outputs[0], o.inputs[0]); return m

def faecher(R, a0, a1, n=40):
    v = [(0, 0, 0)] + [(R * math.cos(a0 + (a1 - a0) * i / n), 0, R * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    return netz(v, [(0, i, i + 1) for i in range(1, n + 1)])

def sweep(c, kraft, a0, a1, hoch=2.0):
    """Radarstreif in der XZ-Ebene: hell an a1, läuft nach a0 aus"""
    m = bpy.data.materials.new('sw'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    k = N('ShaderNodeTexCoord'); s = N('ShaderNodeSeparateXYZ'); L(k.outputs['Object'], s.inputs[0]); a = N('ShaderNodeMath'); a.operation = 'ARCTAN2'; L(s.outputs[2], a.inputs[0]); L(s.outputs[0], a.inputs[1])
    r = N('ShaderNodeMapRange'); r.inputs[1].default_value = a0; r.inputs[2].default_value = a1; L(a.outputs[0], r.inputs[0]); p = N('ShaderNodeMath'); p.operation = 'POWER'; p.inputs[1].default_value = hoch; L(r.outputs[0], p.inputs[0])
    q = N('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = kraft; L(p.outputs[0], q.inputs[0]); e = N('ShaderNodeEmission'); e.inputs[0].default_value = farbe(c); L(q.outputs[0], e.inputs[1]); tr = N('ShaderNodeBsdfTransparent'); ad = N('ShaderNodeAddShader')
    L(e.outputs[0], ad.inputs[0]); L(tr.outputs[0], ad.inputs[1]); o = N('ShaderNodeOutputMaterial'); L(ad.outputs[0], o.inputs[0]); return m

def karte(c, motiv, ort, dreh, gr=1, hell=.22):
    """Glänzende Spielkarte, Vorderseite nach -Y. motiv(c) liefert Teile auf y = -0.05"""
    grund = verlauf_lack(c, hell)
    t = [ding('ka', platte(rund(2, 3, .24), .07), grund, fase=.025), ding('ra', platte(rund(1.76, 2.76, .18), .072), stoff('#050609', rau=.18, lack=1)), ding('in', platte(rund(1.72, 2.72, .17), .076), grund)]
    p = rund(2.0, 3.0, .24); t.append(rohr([(x, -.03, z) for x, z in p], .017, leucht(c, 4), zu=True, weich=False))
    return eltern(t + motiv(c), ort, dreh, gr)

def verlauf_lack(c, hell):
    m, b, t = _mat(); N = t.nodes.new; L = t.links.new; k = N('ShaderNodeTexCoord'); s = N('ShaderNodeSeparateXYZ'); L(k.outputs['Object'], s.inputs[0]); r = N('ShaderNodeMapRange'); r.inputs[1].default_value = -1.5; r.inputs[2].default_value = 1.5; L(s.outputs[2], r.inputs[0])
    f = N('ShaderNodeValToRGB'); x = farbe(c); f.color_ramp.elements[0].color = tuple(v * .06 for v in x[:3]) + (1,); f.color_ramp.elements[1].color = tuple(v * .75 for v in x[:3]) + (1,); L(r.outputs[0], f.inputs[0]); L(f.outputs[0], b.inputs['Base Color']); L(f.outputs[0], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = hell; b.inputs['Roughness'].default_value = .3; b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .05; return m
def stern(n, R, r, dreh=0): return [((R if i % 2 == 0 else r) * math.sin(i * PI / n + dreh), (R if i % 2 == 0 else r) * math.cos(i * PI / n + dreh)) for i in range(2 * n)]
