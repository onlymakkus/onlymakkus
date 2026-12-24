from gem import *
def bau():
    r = random.Random(8)
    neu((3.6, -9.0, 5.6), (.95, -.55, .2), 40, blende=1.6, fokus=(1.7, -1.4, .6), himmel='#05120f', kraft=.45)
    fl = [stoff('#071512', rau=.16, lack=1), stoff('#0b221c', rau=.16, lack=1)]
    for x in range(-9, 10):
        for y in range(-7, 9): ding('f', quader(.97, .97, .2), fl[(x + y) % 2], (x, y, -.12), fase=.03, seg=2)
    # Körper: Kurve abgehen, facettierte Glasglieder setzen
    P = [(-4.2, 2.6), (-3.2, 3.1), (-1.6, 2.7), (-1.2, 1.3), (-2.6, .3), (-3.2, -1.1), (-2.0, -2.2), (-.5, -1.7), (-.1, -.2), (.5, 1.1), (1.8, 1.0), (2.2, -.2), (1.85, -1.35)]
    def cr(t):
        i = min(int(t), len(P) - 2); u = t - i; a, b, c, d = (Vector((*P[max(0, min(len(P) - 1, j))], 0)) for j in (i - 1, i, i + 1, i + 2)); return .5 * ((2 * b) + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)
    pts = [cr(t) for t in np.linspace(0, len(P) - 1, 900)]; weg = [0]
    for a, b in zip(pts, pts[1:]): weg.append(weg[-1] + (b - a).length)
    n = 33; m1 = stoff('#12d880', rau=.06, durch=.35, ior=1.42, lack=1, glueh='#0ae080', kraft=.16); m2 = stoff('#078a58', rau=.06, durch=.35, ior=1.42, lack=1, glueh='#0ab070', kraft=.1); kl = leucht('#8affc8', 4)
    for i in range(n):
        s = weg[-1] * i / n; j = next(k for k, w in enumerate(weg) if w >= s); d = (pts[min(j + 3, 899)] - pts[max(j - 3, 0)]).normalized(); g = .2 + .27 * min(1, i / 9)
        q = pts[j] + Vector((0, 0, g * .92)); o = ding('g', dreher([(0, -.62), (.62, -.62), (1, -.18), (1, .18), (.62, .62), (0, .62)], 8), m1 if i % 2 else m2, q, gr=(g, g * .92, g * .92), fase=.03, seg=2); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        if i > 3 and i % 2: k = ding('ra', dreher([(0, -.02), (.5, -.02), (.3, .08), (0, .1)], 4), stoff('#c8ffe6', rau=.05, lack=1, glueh='#5affb0', kraft=1.2), q + Vector((0, 0, g * .88)), (0, 0, math.atan2(d.y, d.x) + 0), g * .8)
    # Kopf
    d = (pts[-1] - pts[-12]).normalized(); w = math.atan2(d.y, d.x); hm = stoff('#18f090', rau=.05, durch=.2, ior=1.42, lack=1, glueh='#0ae080', kraft=.22)
    T = [ding('k', iko(1, 2), hm, (.32, 0, .5), gr=(.78, .6, .46), fase=0), ding('sn', iko(1, 2), hm, (.82, 0, .4), gr=(.42, .44, .3))]
    for s in (-1, 1): T += [ding('au', kugel(.2), stoff('#ffffff', rau=.05, lack=1, glueh='#ffffff', kraft=.25), (.5, s * .36, .82)), ding('pu', kugel(.115), stoff('#020403', rau=.02, lack=1), (.63, s * .42, .87)), ding('br', quader(.34, .16, .06), hm, (.46, s * .4, 1.0), (s * .4, .25, 0), fase=.02), ding('na', kugel(.03), stoff('#02140c'), (1.18, s * .12, .5))]
    zu = stoff('#ff3a5a', rau=.2, lack=1, glueh='#ff2a4a', kraft=1.0); T += [rohr([(1.1, 0, .32), (1.45, 0, .27), (1.72, 0, .36)], .04, zu), rohr([(1.7, 0, .355), (1.86, .05, .42), (1.98, .15, .42)], .028, zu), rohr([(1.7, 0, .355), (1.86, -.05, .42), (1.98, -.15, .42)], .028, zu)]
    eltern(T, pts[-1], (0, 0, w), .98)
    # Apfel aus rotem Glas
    A = Vector((2.35, -3.75, 0)) if False else Vector((3.35, -2.35, 0))
    pr = [(0, .22), (.28, .06), (.55, .1), (.8, .45), (.84, .85), (.62, 1.22), (.3, 1.3), (.1, 1.18), (0, 1.1)]; T = [ding('a', dreher(pr, 9), stoff('#ff1a14', rau=.03, durch=.4, ior=1.45, lack=1, glueh='#ff1208', kraft=.35)), rohr([(0, 0, 1.1), (.03, 0, 1.4), (.12, 0, 1.62)], .045, stoff('#5a3018', rau=.5)), ding('bl', dreher([(0, -.5), (.2, -.1), (.16, .2), (0, .5)], 6), stoff('#2af09a', rau=.08, lack=1, glueh='#1ae080', kraft=.4), (.38, 0, 1.55), (0, 1.15, .2), gr=(.35, 1, .8))]
    eltern(T, A, (0, 0, .4), .72); punkt(A + Vector((-.6, -1, 1.2)), ROT, 60, .2); ring(.95, .018, leucht('#ff3a2a', 2), A + Vector((0, 0, .03)))
    schein((0, 9, 1), 11, '#0ac880', .3, 5); schein((-7, 6, 1), 6, CYAN, .22, 4)
    flaeche((-4, -6, 7), (0, 0, 0), '#f0fff8', 620, 2); flaeche((6, 3, 5), (0, 0, 0), '#4affd0', 600, 2.5, glanz=False); flaeche((-5, 5, 4), (0, 0, 0), CYAN, 420, 2)
    funken(90, ((-6, 6), (-5, 5), (.2, 3)), '#8affc8', 16, (.007, .02)); return dict(bloom=.36)
