from gem import *
def bau():
    r = random.Random(19)
    neu((0, -8.4, 5.6), (0, .2, .1), 36, blende=2.0, fokus=(.1, -.6, .5), himmel='#0a0c18', kraft=.4)
    ding('sp', quader(16, 20, .2), stoff('#07090f', rau=.1, lack=1, spec=.8), (0, 2, -.1))
    # Linien im Spielfeld
    for R, c in ((2.2, '#3a6aff'), (3.2, '#ff3a2a'), (4.4, '#3a6aff')): ring(R, .014, leucht(c, 1.6), (0, 1.3, .01))
    for i in range(24): a = i * PI / 12; rohr([(math.cos(a) * 3.3, 1.3 + math.sin(a) * 3.3, .01), (math.cos(a) * 4.3, 1.3 + math.sin(a) * 4.3, .01)], .009, leucht('#5a7aff', 1.1), weich=False)
    def einsatz(x, y, c, g=.14, form=None): ding('e', platte(form, .02) if form else zyl(g, .02), leucht(c, 6), (x, y, .012), (PI / 2, 0, 0) if form else (0, 0, 0)); ring(g * 1.35, .014, chrom(.15), (x, y, .015))
    for i in range(7): einsatz(-1.35 + i * .45, -.95 - .22 * (1 - abs(i - 3) / 3), '#ffb030')
    for s in (-1, 1):
        for i in range(3): einsatz(s * (2.75 + i * .1), .1 + i * .5, CYAN if s > 0 else ROT, .12)
    ding('st', platte(stern(5, .42, .19), .02), leucht('#ffd070', 5), (0, -2.05, .012), (PI / 2, 0, 0))
    # Bumper
    def bumper(x, y, c, h, k=1):
        T = [ding('f', dreher([(0, 0), (.86, 0), (.86, .07), (.6, .13), (.5, .62), (0, .62)], 64), stoff('#0c0e16', rau=.15, lack=1), glatt=False), ring(.74, .07, leucht(h, 11), (0, 0, .34)), ring(.78, .035, chrom(.08), (0, 0, .2)), ring(.78, .035, chrom(.08), (0, 0, .48)),
             ding('g', dreher([(0, .62), (.92, .62), (1.0, .72), (.93, .84), (.6, .94), (0, .98)], 72), stoff(c, rau=.05, durch=.3, ior=1.4, lack=1, glueh=c, kraft=.55), glatt=True), ring(1.0, .022, chrom(.05), (0, 0, .72)), ring(.58, .03, leucht(h, 9), (0, 0, .95)), ding('k', dreher([(0, .97), (.34, .97), (.3, 1.04), (0, 1.07)], 48), leucht('#fff0e0', 4), glatt=True)]
        for i in range(6): a = i * PI / 3; T.append(ding('s', platte(stern(2, .13, .05), .03), leucht('#ffffff', 3), (math.cos(a) * .76, math.sin(a) * .76, .905), (PI / 2, 0, a - PI / 2)))
        eltern(T, (x, y, 0), gr=k); punkt((x, y - 1.2 * k, .5), h, 45, .2); punkt((x, y, 1.8), h, 22, .3)
    bumper(-1.75, 1.6, '#ff1a14', '#ff4a30', 1.0); bumper(1.75, 1.75, '#0a9aff', '#3ac8ff', 1.0); bumper(.05, 3.6, '#ffa010', '#ffc050', 1.05)
    # Slingshots
    for s in (-1, 1):
        d = [(s * 2.55, -1.0), (s * 2.6, -2.35), (s * 1.75, -2.75)]; me = netz([(x, y, .05) for x, y in d] + [(x, y, .42) for x, y in d], [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)])
        ding('sl', me, stoff('#1a0a2a', rau=.08, lack=1, glueh='#8a3dff', kraft=.35), fase=.05); rohr([(x, y, .3) for x, y in d], .05, leucht('#a86aff', 8), zu=True, weich=False)
        for x, y in d: ding('po', zyl(.1, .56), chrom(.06), (x, y, .28), fase=.02)
        rohr([(s * 4.0, 7, .4), (s * 3.95, 2, .4), (s * 3.7, -1.2, .4), (s * 3.2, -2.8, .4), (s * 2.0, -3.5, .4)], .055, chrom(.06)); rohr([(s * 4.12, 7, .16), (s * 4.07, 2, .16), (s * 3.8, -1.3, .16), (s * 3.3, -2.9, .16), (s * 2.1, -3.65, .16)], .04, leucht(ROT if s < 0 else CYAN, 8))
    # Flipper
    def flip(s, w):
        n = 20; p = [(.27 * math.cos(a), .27 * math.sin(a)) for a in np.linspace(PI / 2, 3 * PI / 2, n)] + [(1.5 + .13 * math.cos(a), .13 * math.sin(a)) for a in np.linspace(-PI / 2, PI / 2, n)]
        T = [ding('f', platte(p, .3), stoff('#ff2a14', rau=.12, lack=1, glueh='#ff2008', kraft=.16), (0, 0, .28), (PI / 2, 0, 0), fase=.05), ding('g', platte([(x * 1.03, y * 1.28) for x, y in p], .1), stoff('#f4f4f8', rau=.3), (0, 0, .28), (PI / 2, 0, 0), fase=.03), ding('n', zyl(.15, .4), chrom(.05), (0, 0, .3), fase=.03)]
        eltern(T, (s * 1.62, -3.02, .05), (0, 0, w if s < 0 else PI - w))
    flip(-1, .42); flip(1, -.32)
    # Chromkugel
    K = Vector((.35, -.35, .47)); ding('ku', kugel(.47, 96, 64), chrom(.015, '#f2f5ff'), K, glatt=True)
    for i in range(16): t = i / 16; q = K.lerp(Vector((-1.0, .85, .47)), t); ding('sw', kugel(1, 24, 16), bandlicht('#ffd8a0', .12 * (1 - t), 1.0), q, gr=.46 * (1 - t * .55), glatt=True)
    for i in range(38): a = r.uniform(.3, 2.8); d = r.uniform(.2, 1.0); ding('f', quader(1, .16, .16), leucht('#ffd890', 24), (-.88 + math.cos(a) * d, .75 - math.sin(a) * d * .8, .5 + r.uniform(0, .6)), (0, 0, -a), r.uniform(.03, .09))
    schein((0, 9, .5), 9, '#5a3aff', .3, 4)
    flaeche((-3, -6, 6), (0, 0, 0), '#ffe8dc', 260, 1.6); flaeche((4, -3, 6), (0, 0, 0), '#cfe4ff', 260, 1.6); flaeche((0, 8, 5), (0, 0, 0), '#ff9a5a', 420, 3)
    return dict(bloom=.36)
