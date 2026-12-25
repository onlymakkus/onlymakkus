# Hintergrund für gaming-foto.html: ein heller Raum mit Putzwand, Dielenboden und Fensterlicht.
# Die Wand ist weiß, die Seite färbt sie pro Heftseite ein. Dafür entsteht zusätzlich eine Wandmaske.
#   v/bin/python raum.py            Vorschau 640 px nach out/
#   v/bin/python raum.py final      assets/raum.webp und assets/raum-wand.webp
from gem import *
from gem import _mat

B, H = 1920, 1440
KAMERA_H, ABSTAND = 1.25, 5.2   # Der Automat steht bei y = 0, seine Standlinie liegt bei 76 % der Bildhöhe

def holz(c):
    m, b, t = _mat(); N = t.nodes.new; L = t.links.new
    k = N('ShaderNodeTexCoord'); s = N('ShaderNodeMapping'); s.inputs['Scale'].default_value = (38, 1.6, 38); L(k.outputs['Object'], s.inputs[0])
    n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = 8; n.inputs['Distortion'].default_value = .6; L(s.outputs[0], n.inputs['Vector'])
    f = N('ShaderNodeValToRGB'); e = f.color_ramp.elements; x = farbe(c)
    e[0].position = .35; e[0].color = tuple(v * .62 for v in x[:3]) + (1,); e[1].position = .68; e[1].color = x
    L(n.outputs[0], f.inputs[0]); L(f.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .34; b.inputs['Coat Weight'].default_value = .25
    u = N('ShaderNodeBump'); u.inputs['Strength'].default_value = .12; u.inputs['Distance'].default_value = .02; L(n.outputs[0], u.inputs['Height']); L(u.outputs[0], b.inputs['Normal'])
    return m

def blatt(ort, dreh, l, mat):
    n = 14; v, f = [], []
    for i in range(n + 1):
        t = i / n; w = math.sin(PI * t ** .75) * l * .24
        for j, q in enumerate((-1, -.5, 0, .5, 1)):
            v.append((t * l, q * w, -(t ** 2) * l * .45 + abs(q) * w * .35))
    for i in range(n):
        for j in range(4):
            a = i * 5 + j; f.append((a, a + 1, a + 6, a + 5))
    ding('blatt', netz(v, f), mat, ort, dreh, glatt=True)

def bau():
    s = neu((0, -ABSTAND, KAMERA_H), (0, 0, KAMERA_H), 35, himmel='#dfe8f5', kraft=.55)
    s.camera.data.sensor_width = 36; s.camera.data.sensor_fit = 'HORIZONTAL'; s.camera.data.shift_y = -.04
    putz = fels('#e9e6e0', skala=38, tiefe=.09, rau=.85)
    wand = ding('wand', quader(16, .2, 9), putz, (0, 1.7, 4.5))
    ding('leiste', quader(16, .035, .12), stoff('#f2efe9', rau=.4), (0, 1.58, .06), fase=.006)
    ding('unterboden', quader(16, 14, .1), stoff('#2a1b10', rau=.6), (0, -5, -.08))
    r = random.Random(4); toene = [holz(c) for c in ('#b98a57', '#a97a4a', '#c59863', '#b18252', '#9f7245')]
    x = -7.0
    while x < 7:
        y = -8.0 + r.uniform(0, 1.4)
        while y < 1.6:
            l = r.uniform(1.1, 2.4); ende = min(y + l, 1.6)
            ding('diele', quader(.196, ende - y - .004, .05), r.choice(toene), (x, (y + ende) / 2, -.025), fase=.004, seg=2)
            y += l
        x += .2
    # Zimmerpflanze rechts
    ding('topf', dreher([(0, 0), (.2, 0), (.27, .46), (.29, .48), (.25, .5), (.23, .45), (0, .45)]), stoff('#b4623c', rau=.7), (2.55, .9, 0), glatt=True)
    gruen = [stoff(c, rau=.38, lack=.3) for c in ('#1f5c33', '#2d7040', '#174a2a')]
    for i in range(46):
        a = r.uniform(0, 2 * PI); h = r.uniform(.55, 1.55); weit = r.uniform(.02, .2)
        fuss = (2.55 + math.cos(a) * weit, .9 + math.sin(a) * weit * .7, h)
        rohr([(2.55, .9, .45), ((2.55 + fuss[0]) / 2, (.9 + fuss[1]) / 2, h * .8), fuss], .008, gruen[1])
        blatt(fuss, (0, r.uniform(-.55, .25), a), r.uniform(.24, .42), r.choice(gruen))
    # Hocker mit Heftstapel und Kaffeebecher links
    eiche = holz('#8a5a34')
    ding('sitz', zyl(.3, .05), eiche, (-2.45, .95, .52), fase=.01)
    for i in range(3):
        a = 2 * PI * i / 3 + .4
        rohr([(-2.45 + math.cos(a) * .16, .95 + math.sin(a) * .16, .5), (-2.45 + math.cos(a) * .25, .95 + math.sin(a) * .25, 0)], .022, eiche, weich=False)
    z = .545
    for c in ('#d62f14', '#f4efe2', '#2436c9', '#ffb629', '#f4efe2', '#c8280f'):
        ding('heft', quader(.34, .25, .022), stoff(c, rau=.6), (-2.48 + r.uniform(-.015, .015), .95, z + .011), (0, 0, r.uniform(-.25, .25)), fase=.003)
        z += .023
    ding('becher', dreher([(0, 0), (.055, 0), (.062, .13), (.052, .13), (.048, .015), (0, .015)]), stoff('#f7f5f0', rau=.15, lack=1), (-2.3, .82, .57), glatt=True)
    # Fenster außerhalb des Bildes: Sprossen werfen ein Lichtfeld auf Wand und Boden
    sonne = bpy.data.lights.new('sonne', 'SUN'); sonne.energy = 3.4; sonne.color = farbe('#ffe9c8')[:3]; sonne.angle = math.radians(1.2)
    o = bpy.data.objects.new('sonne', sonne); s.collection.objects.link(o)
    richtung = Vector((.62, .62, -.48)).normalized(); o.rotation_euler = richtung.to_track_quat('-Z', 'Y').to_euler()
    mitte = Vector((-.7, 1.6, 1.75)) - richtung * 9
    quer = richtung.cross(Vector((0, 0, 1))).normalized(); hoch = quer.cross(richtung)
    def gobo(du, dv, bu, bv):
        c = mitte + quer * du + hoch * dv
        v = [c + quer * a * bu / 2 + hoch * b * bv / 2 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        q = ding('gobo', netz(v, [(0, 1, 2, 3)]), stoff('#000000'))
        q.visible_camera = q.visible_diffuse = q.visible_glossy = False
    ww, wh = 2.6, 1.9   # Fensteröffnung in der Blende
    gobo(-(ww / 2 + 6), 0, 12, 30); gobo(ww / 2 + 6, 0, 12, 30); gobo(0, wh / 2 + 6, ww, 12); gobo(0, -(wh / 2 + 6), ww, 12)
    gobo(0, 0, .07, wh); gobo(-ww / 4, 0, .05, wh); gobo(ww / 4, 0, .05, wh); gobo(0, .15, ww, .07)
    flaeche((-4, -3, 3.2), (0, 1, .8), '#dbe7ff', 70, 3)
    flaeche((4, -2, 2.6), (0, 1, .8), '#fff1de', 35, 2)
    return wand

def rechnen(breite, hoehe, proben, entwickeln=('AgX', 'AgX - Medium High Contrast', .25)):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles
    c.device = 'CPU'; c.samples = proben; c.use_denoising = True; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.max_bounces = 6
    s.view_settings.view_transform, s.view_settings.look, s.view_settings.exposure = entwickeln
    s.render.resolution_x, s.render.resolution_y = breite, hoehe
    f = os.path.join(tempfile.mkdtemp(), 'b.png'); s.render.filepath = f; s.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
    return Image.open(f).convert('RGB')

def aufhellen(foto, maske):
    """Die Wand fast weiß ziehen, damit die Heftfarben beim Multiplizieren leuchten. Fensterlicht und Schatten bleiben."""
    a = np.asarray(foto, np.float32)
    m = np.asarray(maske.resize(foto.size), np.float32)[..., None] / 255
    f = 240 / np.percentile(a[m[..., 0] > .99], 70)
    hell = 255 - (255 - np.minimum(a * f, 255)) * .9
    return Image.fromarray((a + (np.minimum(hell, 255) - a) * m + .5).astype(np.uint8))

if __name__ == '__main__':
    final = 'final' in sys.argv
    gross = (B, H) if final else (640, 480)
    wand = bau()
    foto = rechnen(*gross, 96 if final else 24)
    # Maske: Wand weiß, alles andere schwarz, ohne Licht und Schatten
    weiss, schwarz = leucht('#ffffff', 1), leucht('#000000', 0)
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'CURVE') and o.visible_camera:
            o.data.materials.clear(); o.data.materials.append(weiss if o is wand else schwarz)
    maske = rechnen(gross[0] // 2, gross[1] // 2, 8, ('Standard', 'None', 0)).convert('L')
    alpha = Image.new('RGBA', maske.size, (0, 0, 0, 0)); alpha.putalpha(maske)
    ziel = os.path.join(HIER, '..', '..', 'assets') if final else os.path.join(HIER, 'out')
    os.makedirs(ziel, exist_ok=True)
    foto = aufhellen(foto, maske)
    foto.save(os.path.join(ziel, 'raum.webp'), quality=84, method=6)
    alpha.save(os.path.join(ziel, 'raum-wand.webp'), quality=80, method=6)
