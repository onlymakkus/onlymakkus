from gem import *
def bau():
    r = random.Random(4)
    neu((0, -13, 3.0), (0, 0, .15), 34, blende=1.0, fokus=(0, -1.2, .4), himmel='#160609', kraft=.35)
    ding('k', iko(1.62, 2), glutstein('#ffd890', '#ff5a14', '#7a0c06', 2.6, blend=.42), dreh=(.3, .2, .4))
    kn = ding('kn', iko(1.645, 2), leucht('#ffb050', 3), dreh=(.3, .2, .4)); w = kn.modifiers.new('w', 'WIREFRAME'); w.thickness = .022
    punkt((0, 0, 0), '#ff5a20', 5200, 1.7); punkt((0, -4.5, 1), '#ff7a40', 260, .5)
    schein((0, 1.7, 0), 4.6, '#ff3a10', .55); schein((0, 14, 2), 22, '#ff2a14', .3, 13, wolkig=2.6)
    sch = obsidian(.14)
    for i in range(46):
        a = i * 2.39996; z = 1 - 2 * (i + .5) / 46; q = math.sqrt(1 - z * z); R = r.uniform(2.0, 2.75)
        n = Vector((math.cos(a) * q, math.sin(a) * q, z))
        if n.y < -.35 and abs(n.z) < .75: continue
        o = ding('s', iko(1, 1), sch, n * R); g = r.uniform(.3, .62); o.scale = (g * 1.15, g, .16); o.rotation_euler = n.to_track_quat('Z', 'Y').to_euler()
    for R, d, k, t in ((3.5, .03, 5, 0), (4.7, .02, 3, .05), (6.2, .016, 2, -.05), (8.2, .014, 1.3, .03)):
        ring(R, d, leucht(GLUT if R < 5 else ROT, k), dreh=(.2 + t, t, 0))
    koerper = glutstein('#ff7a4a', '#a81c10', '#22060a', .42); auge = leucht('#ffb060', 14); kante = leucht('#ff4a20', 2.2)
    me = netz([(0, 0, 1.5), (.5, 0, -.7), (-.5, 0, -.7), (0, .4, -.4), (0, -.4, -.4)], [(0, 1, 3), (0, 3, 2), (0, 4, 1), (0, 2, 4), (1, 4, 3), (2, 3, 4)])
    def jaeger(ort, g):
        ri = -Vector(ort).normalized(); t = [ding('j', me, koerper)]
        for s in (-1, 1):
            t.append(ding('f', netz([(s * .3, 0, .1), (s * 1.5, 0, -1.4), (s * .5, .16, -.4), (s * .5, -.16, -.4)], [(0, 1, 2), (0, 3, 1), (1, 3, 2), (0, 2, 3)]), koerper))
            t.append(rohr([(s * .3, 0, .12), (s * 1.5, 0, -1.4)],   .018, kante, weich=False))
            t.append(ding('a', kugel(.085, 12, 8), auge, (s * .16, -.3, .1)))
        e = eltern(t, ort, gr=g); zielen(e, ri, (r.uniform(-.4, .4), -1, .5))
    for i in range(46):
        a = i * 2.39996 + .5; R = 3.7 + math.sqrt(i) * .85
        o = (math.cos(a) * R * 1.1, r.uniform(-2.5, 4), math.sin(a) * R * .62 + .5)
        if o[2] > -2.5: jaeger(o, r.uniform(.5, .82))
    jaeger((-4.0, -7.5, 1.0), .42); jaeger((3.9, -8, 3.6), .42); jaeger((3.7, -6.6, .1), .36)
    funken(260, ((-8, 8), (-6, 5), (-3, 5)), '#ff9030', 25, (.006, .017))
    flaeche((-7, -5, 7), (0, 0, 0), '#ff3a2a', 350, 3); flaeche((9, 4, 5), (0, 0, 0), CYAN, 900, 3); flaeche((0, -11, 8), (0, 0, 0), '#ff9a80', 1500, 6)
