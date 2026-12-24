from gem import *
from drift import _fenster
def bau():
    r = random.Random(23)
    neu((-1.6, -12, 1.5), (.15, 0, 1.35), 43, blende=1.7, fokus=(0, -1.2, 1.5), himmel='#0c1838', kraft=.6)
    H = [_fenster(c)[0] for c in ('#ffb060', '#6ad0ff', '#ffd090')]
    for i in range(120):
        w, hh, y = r.uniform(1.6, 3.6), r.uniform(4, 13), r.uniform(20, 46); ding('h', quader(w, w, hh), r.choice(H), (r.uniform(-34, 34), y, hh / 2 - 9))
    # Mond
    mo = stoff('#fff0cc', rau=.9, glueh='#ffdca0', kraft=1.25); ding('mo', kugel(3.4), mo, (11, 50, 12)); schein((11, 53, 12), 14, '#ffb050', .55); sterne(150, 58, 40, 26, 14)
    schein((0, 48, -4), 40, '#ff5a3a', .5, 9, wolkig=1.8); schein((-14, 44, 4), 22, '#4a6aff', .28, 10)
    for i in range(9): schein((r.uniform(-16, 16), 16 + i, r.uniform(-4, 5)), r.uniform(4, 7), '#8a9aff', .12, 1.3, wolkig=1.8, samen=i)
    # Glasrohre
    gl = stoff('#ff5a14', rau=.06, durch=.35, ior=1.35, lack=1, glueh='#ff4a0a', kraft=.12); ra = stoff('#ff7a2a', rau=.08, durch=.2, ior=1.35, lack=1, glueh='#ff5a14', kraft=.3); L = leucht('#ffb070', 5)
    def rohr2(x, z, oben, y=0):
        s = 1 if oben else -1; ding('r', zyl(.86, 8, 80), gl, (x, y, z + s * 4.3), glatt=False).data.polygons.foreach_set('use_smooth', [len(p.vertices) == 4 for p in bpy.data.objects[-1].data.polygons]) if False else ding('r', dreher([(0, -4), (.86, -4), (.86, 4), (0, 4)], 14), gl, (x, y, z + s * 4.3), (0, 0, .2), fase=.03)
        ding('k', dreher([(0, -.38), (1.1, -.38), (1.1, .38), (0, .38)], 14), ra, (x, y, z + s * .38), (0, 0, .2), fase=.06)
        for q in (.02, .74): ring(1.11, .018, L, (x, y, z + s * q))
        ding('kern', zyl(.13, 8), leucht('#ff7a2a', 2.6), (x, y, z + s * 4.3)); punkt((x, y - 1.8, z + s * .8), '#ff7a30', 30, .2)
    rohr2(-3.3, 3.2, True); rohr2(-3.3, -.35, False); rohr2(3.5, 3.55, True, .4); rohr2(3.5, -.1, False, .4)
    # Vogel
    g = stoff('#ffb400', rau=.12, lack=1, glueh='#ff9a00', kraft=.22); hell = stoff('#ffe9b0', rau=.15, lack=1, glueh='#ffc040', kraft=.2); sn = stoff('#ff4a14', rau=.15, lack=1, glueh='#ff3a08', kraft=.25)
    T = [ding('k', iko(1, 3), g, gr=(1.06, .95, .96)), ding('ba', iko(.86, 3), hell, (.16, -.14, -.22), gr=(1, .95, .85)),
         ding('au', kugel(.33), stoff('#ffffff', rau=.04, lack=1, glueh='#ffffff', kraft=.25), (.56, -.62, .34)), ding('pu', kugel(.18), stoff('#030305', rau=.02, lack=1), (.7, -.86, .37)), ding('gl', kugel(.05), leucht('#ffffff', 8), (.72, -1.02, .47)), ding('au2', kugel(.3), stoff('#ffffff', rau=.04, lack=1), (.72, .5, .34)),
         ding('s1', dreher([(0, 0), (.34, 0), (.22, .35), (0, .78)], 6), sn, (.88, -.12, .02), (0, PI / 2 + .1, 0), gr=(.62, 1, 1), fase=.02), ding('s2', dreher([(0, 0), (.26, 0), (.15, .28), (0, .5)], 6), sn, (.84, -.12, -.18), (0, PI / 2 + .3, 0), gr=(.5, 1, 1), fase=.02), ding('br', quader(.42, .1, .09), stoff('#8a3a08', rau=.3), (.6, -.8, .74), (0, .3, 0), fase=.03)]
    for i in range(4): T.append(ding('fl', dreher([(0, -.2), (.2, 0), (.24, .5), (0, 1.0)], 6), hell if i % 2 else g, (-.05 - i * .1, -.86 - i * .015, .12 - i * .1), (0, -1.9 - i * .24, 0), gr=(1, .35, 1.1 - i * .13), fase=.02))
    for i in range(3): T.append(ding('sw', dreher([(0, 0), (.17, .3), (.14, .7), (0, .9)], 6), g, (-.85, 0, .05), (0, -1.35 - i * .3, 0), gr=(1, .4, .95), fase=.02))
    for i in range(3): T.append(ding('sf', dreher([(0, 0), (.09, .2), (0, .55)], 6), hell, (-.05 - i * .1, 0, .88), (0, -.3 - i * .3, 0), gr=(1, .5, 1)))
    eltern(T, (.05, -1.2, 1.55), (0, -.2, .12), .92)
    for i in range(15): t = i / 14; ding('p', kugel(1, 12, 8), leucht('#ffe0a0', 7 * (.2 + t)), (-1.15 - (1 - t) * 3.6, -1.2, 1.5 + math.sin(t * 2.6) * 1.0 - 1.0 * math.sin(2.6) - (1 - t) * 1.0), gr=.03 + .045 * t)
    flaeche((-4, -8, 6), (0, -1, 1.5), '#fff2dc', 900, 2.5); flaeche((5, 3, 6), (0, -1, 1.5), '#ffb050', 900, 2); flaeche((-5, 4, 2), (0, -1, 1.5), '#5a8aff', 600, 2)
    funken(60, ((-6, 6), (-4, 4), (-2, 5)), '#ffd080', 16, (.008, .024)); return dict(bloom=.4)
