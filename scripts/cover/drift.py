from gem import *
def bau():
    r = random.Random(6)
    neu((-2.6, -8.6, 2.55), (.9, 5, 1.55), 33, blende=2.4, fokus=(.2, 0, .9), himmel='#120a20', kraft=.4)
    # Strecke: zieht nach rechts oben davon
    def mitte(t):
        y = -10 + t * 95; return Vector((.9 * math.sin(t * 1.2) + 26 * max(0, t - .12) ** 1.9 - .2, y, 3.2 * max(0, t - .2) ** 1.5))
    n = 160; pts = [mitte(i / n) for i in range(n + 1)]; b = 3.6
    v, l, rr = [], [], []
    for i, q in enumerate(pts):
        d = (pts[min(i + 1, n)] - pts[max(i - 1, 0)]).normalized(); s = Vector((d.y, -d.x, 0)).normalized(); nei = Vector((0, 0, .5 * min(1, i / 60)))
        v += [q - s * b + nei, q + s * b - nei]; l.append(q - s * b + nei + Vector((0, 0, .12))); rr.append(q + s * b - nei + Vector((0, 0, .12)))
    ding('str', netz(v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)]), stoff('#08080e', rau=.13, spec=.8, lack=1), glatt=True)
    rohr(l, .055, leucht('#ff2414', 6), weich=False); rohr(rr, .055, leucht('#ff2414', 6), weich=False)
    m = leucht('#ffb060', 2.2)
    for i in range(2, n, 5): rohr([pts[i] + Vector((0, 0, .02)), pts[min(i + 2, n)] + Vector((0, 0, .02))], .022, m, weich=False)
    pf = leucht(CYAN, 6)
    for i in (42, 56):
        d = (pts[i + 1] - pts[i]).normalized(); s = Vector((d.y, -d.x, 0)); q = pts[i] + Vector((0, 0, .1))
        rohr([q - s * 1.5 - d * .9, q + d * .9, q + s * 1.5 - d * .9], .05, pf, weich=False)
    # Stadt
    def fenster(c1):
        m2, bs, t = _fenster(c1); return m2
    haus = [fenster(c) for c in ('#ffb060', '#5ad0ff', '#ff5a6a')]
    for i in range(170):
        y = r.uniform(26, 92); x = r.uniform(-60, 75); px = mitte(min(1, (y + 10) / 95)).x
        if abs(x - px) < 7: continue
        w, hh = r.uniform(2.2, 5), r.uniform(4, 15) * (1.5 if r.random() < .16 else 1)
        o = ding('h', quader(w, w, hh), r.choice(haus), (x, y, hh / 2 - 3)); 
        if r.random() < .45: ding('k', quader(w + .1, w + .1, .1), leucht(r.choice([CYAN, ROT, AMBER, MAGENTA]), 5), (x, y, hh - 3))
    # Sonne hinter der Stadt
    ding('so', zyl(14, .1, 128), leucht('#ff4a14', .9), (17, 100, 13), (PI / 2, 0, 0)); schein((17, 112, 13), 46, '#ff4a1a', .5); schein((10, 108, 2), 80, '#ff6a3a', .5, 14, wolkig=1.8); schein((-20, 40, 1), 34, '#5a5aff', .22, 5, wolkig=2)
    ding('bo', quader(300, 300, .1), stoff('#07070d', rau=.25), (0, 60, -3.4))
    # Gleiter
    lack, dunkel, li = stoff('#e4e9f2', metall=.2, rau=.25, lack=1), stoff('#c8230f', metall=.2, rau=.25, lack=1), leucht(CYAN, 14)
    rumpf = netz([(0, 3.1, .05), (.42, .6, 0), (-.42, .6, 0), (.55, -1.3, 0), (-.55, -1.3, 0), (0, .7, .42), (0, -1.2, .5), (0, .4, -.2), (0, -1.2, -.2)],
                 [(0, 1, 5), (0, 5, 2), (1, 3, 6, 5), (2, 5, 6, 4), (0, 7, 1), (0, 2, 7), (1, 7, 8, 3), (2, 4, 8, 7), (3, 8, 4, 6)])
    t = [ding('r', rumpf, lack, fase=.03), ding('kz', netz([(0, 1.25, .33), (.22, .35, .3), (-.22, .35, .3), (0, .3, .62), (0, -.65, .52), (.2, -.5, .4), (-.2, -.5, .4)], [(0, 1, 3), (0, 3, 2), (1, 5, 4, 3), (2, 3, 4, 6), (0, 2, 6, 4, 5, 1)]), stoff('#04222e', rau=.03, lack=1, glueh='#0a6a90', kraft=.5), fase=.02)]
    for s in (-1, 1):
        fl = netz([(s * .35, .5, .02), (s * 1.95, -1.0, -.12), (s * 2.0, -1.65, -.12), (s * .5, -1.25, .02), (s * .4, .2, .14), (s * .5, -1.2, .16)], [(0, 1, 4), (1, 2, 5, 4), (2, 3, 5), (0, 3, 2, 1), (0, 4, 5, 3)])
        t += [ding('f', fl, dunkel, fase=.02), rohr([(s * .38, .52, .04), (s * 1.95, -1.0, -.1)], .022, li, weich=False),
              ding('sf', platte([(-.75, 0), (.35, 0), (-.35, .75), (-.8, .75)], .06), lack, (s * 1.93, -1.2, -.15), (0, s * .25, PI / 2), fase=.015),
              rohr([(s * 1.9 + s * .18, -1.95, .58), (s * 1.9 + s * .18, -1.5, .58)], .02, li, weich=False),
              ding('d', zyl(.24, 1.3), dunkel, (s * .62, -1.0, .06), (PI / 2, 0, 0), fase=.03), ding('dr', zyl(.2, .05), leucht('#ffb070', 7), (s * .62, -1.67, .06), (PI / 2, 0, 0))]
    e = eltern(t, (.0, .2, 1.05), (.1, -.26, -.2), 1.25)
    bpy.context.view_layer.update()
    for s in (-1, 1):
        a = e.matrix_world @ Vector((s * .62, -1.7, .06)); 
        ps = [a, a + Vector((-.25, -2, -.06)), a + Vector((-1.0, -4.6, -.1)), a + Vector((-2.7, -8.5, -.05))]
        rohr(ps, .16, bandlicht('#ff6a22', 2), radien=[.5, .75, .8, .7]); rohr(ps, .06, leucht('#ffa860', 5), radien=[1, .8, .5, .2])
        punkt(a + Vector((0, -.4, 0)), '#ff7a30', 3)
    flaeche((-5, -4, 5), (0, 0, 1), '#dce8ff', 1500, 4); flaeche((6, 9, 6), (0, 0, 1), '#ff7a3a', 1500, 3); flaeche((0, 1, 7), (0, 0, 1), '#ffffff', 420, 3)
    funken(90, ((-7, 7), (-4, 14), (.1, 4)), '#ffa050', 18, (.008, .02))

def _fenster(c):
    import gem
    m, b, t = gem._mat(); N = t.nodes.new; L = t.links.new
    b.inputs['Base Color'].default_value = farbe('#0a0c16'); b.inputs['Roughness'].default_value = .3
    k = N('ShaderNodeTexCoord'); br = N('ShaderNodeTexBrick'); br.offset = 0; br.inputs['Scale'].default_value = 1; br.inputs['Mortar Size'].default_value = .09; br.inputs['Brick Width'].default_value = .5; br.inputs['Row Height'].default_value = .55
    br.inputs['Color1'].default_value = (0, 0, 0, 1); br.inputs['Color2'].default_value = (1, 1, 1, 1); br.inputs['Mortar'].default_value = (0, 0, 0, 1); br.inputs['Bias'].default_value = -.35
    ma = N('ShaderNodeMapping'); ma.inputs['Rotation'].default_value = (PI / 2, 0, 0); L(k.outputs['Object'], ma.inputs[0]); L(ma.outputs[0], br.inputs['Vector'])
    g = N('ShaderNodeMath'); g.operation = 'MULTIPLY'; g.inputs[1].default_value = 1.6; L(br.outputs['Color'], g.inputs[0]); L(g.outputs[0], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = farbe(c)
    return m, b, t
