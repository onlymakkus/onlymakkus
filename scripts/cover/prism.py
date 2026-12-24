from gem import *
def bau():
    r = random.Random(6)
    neu((0, -11, .9), (0, 0, .35), 45, blende=2.0, fokus=(0, -.6, .5), himmel='#0c0a16', kraft=.35)
    ding('bo', quader(60, 24, .1), stoff('#07070c', rau=.1, spec=.9, lack=1), (0, 0, -2.0))
    # Hex-Diamant aus Glas mit Regenbogenkern
    F = ['#ff2a1e', '#ff8a14', '#ffd414', '#1ee07a', '#1ab8ff', '#6a4aff', '#e03aff']
    d = [(0, -1.75), (1.45, .35), (1.45, .5), (.86, 1.12), (0, 1.12)]; gl = glas('#f4f8ff', rau=.0, ior=1.5, film=420)
    D = [ding('d', dreher(d, 6), gl)]; w = ding('dk', dreher(d, 6), leucht('#ffffff', 3)); m = w.modifiers.new('w', 'WIREFRAME'); m.thickness = .022; D.append(w)
    for i in range(6):
        a = i * PI / 3 + PI / 6; q = ding('k', dreher([(0, -1.2), (.42, .15), (.3, .7), (0, .72)], 4), stoff(F[i], rau=.1, lack=1, glueh=F[i], kraft=2.0)); q.location = (math.cos(a) * .52, math.sin(a) * .52, .05); D.append(q)
    eltern(D, (0, 0, .55), (.16, .06, .2), 1.28)
    # weißer Strahl hinein, Spektrum hinaus
    rohr([(-9, .1, 1.6), (-1.35, 0, .72)], .035, leucht('#ffffff', 22), weich=False); rohr([(-9, .1, 1.6), (-1.35, 0, .72)], .16, bandlicht('#dfe8ff', .9), weich=False)
    for i, c in enumerate(F):
        a = .30 - i * .115; z = .95 - i * .1; e = Vector((1.25, -.05 + i * .01, z)); f = e + Vector((math.cos(a), .12, math.sin(a))) * 9
        rohr([e, f], .06, leucht(c, 5), weich=False, radien=[.5, 3.2]); rohr([e, f], .2, bandlicht(c, .8), weich=False, radien=[.4, 3]); 
    # schwebende Farbsplitter
    for i in range(46):
        a = r.uniform(0, 6.28); R = r.uniform(2.3, 5.5); c = r.choice(F); q = (math.cos(a) * R * 1.15, r.uniform(-2.4, 4), .5 + math.sin(a) * R * .62)
        if q[2] < -1.7: continue
        ding('s', dreher([(0, -1), (.42, -.1), (0, 1.1)], 5), stoff(c, rau=.05, durch=.5, ior=1.45, lack=1, glueh=c, kraft=.5), q, (r.uniform(-2, 2), r.uniform(-2, 2), 0), r.uniform(.07, .26))
    ring(2.75, .016, leucht('#ffb454', 4), (0, .5, .5), (PI / 2 - .25, .2, 0)); ring(3.3, .01, leucht('#a86aff', 3), (0, .7, .5), (PI / 2 + .2, -.15, 0))
    schein((-4, 11.5, 1), 9, '#ff7a2a', .34, 6, spiegeln=True); schein((5, 11.5, 1), 9, '#5a3aff', .4, 6, spiegeln=True); schein((0, 11.4, -1.5), 9, '#1ab88a', .2, 3, spiegeln=True)
    flaeche((-5, -7, 6), (0, 0, .5), '#ffffff', 700, 2.4); flaeche((6, 2, 5), (0, 0, .5), '#8a6aff', 800, 2); flaeche((-6, 3, 1), (0, 0, .5), '#ff9a4a', 700, 2); flaeche((0, 5, 6), (0, 0, .5), '#5affd0', 500, 2)
    funken(110, ((-6, 6), (-3, 5), (-1.8, 4)), '#ffe0c0', 16, (.007, .02)); return dict(bloom=.4)
