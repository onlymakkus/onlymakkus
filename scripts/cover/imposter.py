from gem import *
def bau():
    r = random.Random(5)
    neu((0, -10.5, .9), (0, 0, 1.0), 47, blende=2.2, fokus=(0, -1.1, 1.3), himmel='#14060c', kraft=.25)
    H = Vector((0, 0, 1.3)); tuch = stoff('#15131b', rau=.55, metall=.1)
    # Kapuze: Schale mit offener Vorderseite, oben spitz nach vorn gezogen
    v, f = [], []; nu, nv = 90, 40
    for i in range(nu + 1):
        a = .62 + (2 * PI - 1.24) * i / nu
        for j in range(nv + 1):
            z = -1 + 2 * j / nv; w = math.sqrt(max(0, 1 - max(z, -.25) ** 2)); fr = max(0, math.cos(a)) ; oben_ = max(0, z)
            R = 1.3 * (1 + .035 * math.sin(a * 11 + z * 3) * (1 - oben_)); x = math.sin(a) * w * R * (1 - .1 * oben_); y = -math.cos(a) * w * R * 1.05 - fr * .3 * w - oben_ ** 2 * .25
            v.append((x, y, z * 1.5 + oben_ ** 3 * .12))
    for i in range(nu):
        for j in range(nv): f.append((i * (nv + 1) + j, (i + 1) * (nv + 1) + j, (i + 1) * (nv + 1) + j + 1, i * (nv + 1) + j + 1))
    k = ding('kap', netz(v, f), tuch, H, glatt=True); m = k.modifiers.new('s', 'SOLIDIFY'); m.thickness = .09
    ding('innen', kugel(1.0), stoff('#020203', rau=1), H + Vector((0, .35, 0)), gr=(1.05, .9, 1.35))
    # Maske: Facetten mit Mittelgrat
    st = stoff('#3a3c4c', rau=.28, metall=.6, lack=1); y0 = -.62
    P = {'st': (0, -.22, .98), 'gr': (0, -.42, .3), 'na': (0, -.55, -.08), 'ki': (0, -.36, -1.02)}
    q = [P['st'], P['gr'], P['na'], P['ki']]
    for sx in (-1, 1): q += [(sx * .52, -.02, .88), (sx * .78, .12, .3), (sx * .72, .1, -.22), (sx * .42, -.05, -.72), (sx * .4, -.3, .34), (sx * .36, -.3, -.2)]
    F = []
    for o in (4, 10): a, b, c, d, e, g = range(o, o + 6); F += [(0, 1, e, a), (a, e, b), (1, 2, g, e), (e, g, c, b), (2, 3, d, g), (g, d, c)]
    me = netz([(x, y + y0, z) for x, y, z in q], F)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    k = ding('maske', me, st, H); m = k.modifiers.new('s', 'SOLIDIFY'); m.thickness = .08; m = k.modifiers.new('b', 'BEVEL'); m.width = .012; m.segments = 2
    # Visierschlitze: links glüht, rechts schläft
    for sx, mat in ((-1, verlauf_x('#ff1a08', '#ff6a3a', 7, -.7, 0)), (1, stoff('#14060a', rau=.05, lack=1, glueh='#ff2010', kraft=.08))):
        a = [(.06, -.50, .1), (.4, -.36, .25), (.75, .02, .3), (.7, .02, .06), (.38, -.36, .0)]; me = netz([(sx * x, y + y0 - .035, z) for x, y, z in a], [(0, 1, 2, 3, 4)]); ding('vi', me, mat, H)
        rohr([Vector((sx * x, y + y0 - .04, z)) + H for x, y, z in a], .011, leucht('#ff7a5a' if sx < 0 else '#5a1410', 5 if sx < 0 else 1), zu=True, weich=False)
    flaeche((-1.6, -6, 3.4), H + Vector((0, -.8, 0)), '#ff8a7a', 420, 1.6); flaeche((2.2, -5, 1.0), H + Vector((0, -.8, -.2)), '#ff5ab0', 200, 1.0)
    punkt(H + Vector((-.45, -1.6, .2)), '#ff2a14', 35, .15); schein(H + Vector((-.42, -1.2, .16)), 1.0, '#ff2a14', .7, .6)
    for k_ in range(3): 
        for sx in (-1, 1): rohr([Vector((sx * .06, -.5 + k_ * .03 + y0 - .02, -.45 - k_ * .11)) + H, Vector((sx * .26, -.33 + k_ * .02 + y0 - .02, -.42 - k_ * .1)) + H], .012, stoff('#000000'), weich=False)
    # Schultern, Kragen
    ding('kr', dreher([(.8, .3), (1.25, .2), (1.45, -.1), (1.3, -.4)], 64), tuch, (0, .1, -.05), glatt=True)
    pr = [(0, .35), (.7, .28), (1.35, .05), (1.95, -.38), (2.25, -1.1), (2.3, -2.6)]
    o = ding('sch', dreher(pr, 96), tuch, (0, .15, -.1), glatt=True); o.scale = (1.12, .62, 1)
    for s in (-1, 1): rohr([(s * .5, -.68, .02), (s * .95, -.72, -.5), (s * 1.1, -.82, -1.5)], .02, leucht(ROT if s < 0 else MAGENTA, 3))
    # Radar dahinter
    c = (0, 3.2, 1.3); dr = (PI / 2, 0, 0)
    for i, R in enumerate((1.75, 2.65, 3.6, 4.6)): ring(R, .013, leucht(ROT if i % 2 else MAGENTA, 2.0 - i * .25), c, dr)
    for i in range(72): a = i * PI / 36; L = .2 if i % 6 == 0 else .09; ding('t', quader(L, .01, .014), leucht('#ff6a5a', 1.6), (c[0] + math.cos(a) * (3.6 + L / 2), c[1], c[2] + math.sin(a) * (3.6 + L / 2)), (0, -a, 0))
    ding('sw', faecher(4.6, .12, .95), sweep('#ff2a20', 1.3, .12, .95), c); rohr([c, (4.6 * math.cos(.95), c[1], c[2] + 4.6 * math.sin(.95))], .022, leucht('#ff6a50', 9), weich=False)
    for i in range(11):
        a = i * .5712 + .45; R = 2.65 if i % 3 else 3.6; b = i == 1; ding('p', kugel(.085 if not b else .12), leucht(SMARAGD if not b else ROT, 14), (math.cos(a) * R, c[1] - .05, c[2] + math.sin(a) * R))
    schein((0, 4, 1.4), 6.5, '#ff1a28', .32, 4.6); schein((3, 5, 0), 6, MAGENTA, .26, 4); schein((0, 1.4, -1), 5, '#ff3a50', .22, 1.6, wolkig=2.2)
    flaeche((-4.6, 1.2, 2.6), (0, 0, 1.2), '#ff2014', 1100, .7, 4); flaeche((4.6, 1.4, 2.2), (0, 0, 1.2), '#ff2a9a', 900, 1.2, 4); flaeche((-1, -4, 6.5), (0, 0, 1.5), '#8aa4ff', 200, 2.5, glanz=False); flaeche((0, 2.5, 5), (0, 0, 2), '#ffb090', 260, 2)
    funken(90, ((-4.5, 4.5), (-2, 3), (-1.5, 4)), '#ff7a4a', 20, (.006, .018))
