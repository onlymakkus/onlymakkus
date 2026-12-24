from gem import *
def bau():
    r = random.Random(9)
    neu((0, -11, .6), (.25, 0, .35), 45, blende=2.2, fokus=(-.6, -1.6, .7), himmel='#12060f', kraft=.35)
    ding('bo', quader(60, 30, .1), stoff('#0a070d', rau=.1, spec=.9, lack=1), (0, 0, -2.3))
    # Kugel aus echten Spiegelplättchen
    R = 1.75; C = (-.75, 0, .85); sp = [chrom(.03), chrom(.07, '#ffd8c8'), chrom(.05, '#d8e4ff')]
    ding('kern', kugel(R * .97), stoff('#050508', rau=.6), C); 
    for i in range(20):
        th = PI * (i + .5) / 20; n = max(4, round(2 * PI * math.sin(th) / (PI / 20))); s = R * PI / 20 * .9
        me = quader(s, s, .05)
        for j in range(n):
            ph = 2 * PI * j / n + i * .05; nv = Vector((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)))
            if nv.y > .35: continue
            o = ding('sp', me.copy(), sp[r.randrange(3)], Vector(C) + nv * R); o.rotation_euler = (nv + Vector([r.uniform(-.05, .05) for _ in range(3)])).to_track_quat('Z', 'Y').to_euler()
    ding('h', zyl(.24, .28), chrom(.15), (C[0], C[1], C[2] + R + .1)); ding('st', zyl(.035, 4), chrom(.2), (C[0], C[1], C[2] + R + 2))
    # Platte
    P = Vector((2.35, .6, -.15)); e = []
    pv = stoff('#07070b', rau=.22, lack=1, spec=.9)
    prof = [(0, .03)] + [(.7 + k * .035, .03 + (.008 if k % 2 else 0)) for k in range(37)] + [(2.02, 0), (1.98, -.04), (0, -.04)]
    e += [ding('v', dreher(prof, 160), pv), ding('la', zyl(.68, .075, 96), verlauf_x('#ff7a1c', '#ff1a8a', 1.3, -.7, .7)), ding('lo', zyl(.07, .1), stoff('#000000')), ring(.68, .015, leucht('#ffc0a0', 4), (0, 0, .04)), ring(2.0, .014, leucht(MAGENTA, 6), (0, 0, 0))]
    eltern(e, P, (PI / 2 - .3, .0, -.35), .98)
    # Strahlen
    c0 = Vector(C)
    for d, c, k in (((-8, 3, 6), GLUT, 1.6), ((-7.5, 2, -2.6), MAGENTA, 1.6), ((2.4, 4, 8), AMBER, 1.3), ((9, 4, 5), SMARAGD, 1.4), ((9, 3, .6), CYAN, 1.0), ((-3.4, 4, 8), VIOLETT, 1.5), ((-1.6, 2, -7), '#ff3a6a', 1.0)): strahl(c0, c0 + Vector(d), .15, 1.05, c, k, 1.0, 1.8)
    # Klangwellen als Säulen
    for i in range(44):
        h = .16 + abs(math.sin(i * .75) * math.cos(i * .31)) * 1.5; x = -7 + i * .325
        ding('b', quader(.17, .17, h), verlauf_x('#ff1a8a', '#ffb040', 3.2, -.75, .75, 2), (x, 2.6, -2.25 + h / 2))
    # Lichtpunkte auf der Tanzfläche
    for i in range(80): ding('lp', zyl(1, .01, 6), leucht(r.choice([GLUT, MAGENTA, AMBER, SMARAGD, CYAN]), 1.4), (r.uniform(-7, 7), r.uniform(-4, 5), -2.24), gr=(r.uniform(.05, .13), r.uniform(.05, .1), 1))
    schein((0, 8, 1), 10, MAGENTA, .36, 6, spiegeln=True); schein((-5, 7.5, 2), 6, GLUT, .34, spiegeln=True); schein((6, 7.5, 0), 6, SMARAGD, .25, spiegeln=True)
    for q, c, w in (((-5, -5, 4), GLUT, 900), ((4, -6, 5), MAGENTA, 900), ((-1, -8, -1.5), AMBER, 300), ((-6, -1, 0), VIOLETT, 700), ((5, -3, 1), SMARAGD, 500), ((0, -7, 6), '#ffffff', 500)): flaeche(q, C, c, w, 1.3)
    for i in range(30):
        a, b = r.uniform(PI, 2 * PI), r.uniform(-.9, 1.1); q = Vector((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b))) * 7
        flaeche(Vector(C) + q, C, r.choice([GLUT, MAGENTA, AMBER, SMARAGD, CYAN, VIOLETT, '#ffffff', '#ff6a9a']), 105, r.uniform(1.2, 2.6))
    for q, g in (((-1.35, -1.75, 1.75), .55), ((.1, -1.7, .35), .32), ((-1.7, -1.6, .2), .22)): ding('gl', platte(stern(4, 1, .07), .01), leucht('#ffffff', 20), q, (0, .2, 0), g)
    funken(120, ((-6, 6), (-3, 5), (-2, 4)), '#ff9ad0', 18, (.008, .024))
    return dict(bloom=.42)
