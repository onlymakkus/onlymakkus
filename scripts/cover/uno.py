from gem import *
def buehne(c1, c2, c3):
    ding('bo', quader(60, 24, .1), stoff('#08070c', rau=.16, spec=.8, lack=1), (0, 0, -2.35))
    ding('w', quader(60, .1, 30), stoff('#0a080e', rau=.6), (0, 6, 5)) if False else None
    schein((-3.5, 8, 1), 7, c1, .42, 6, spiegeln=True); schein((4, 8, 1), 7, c2, .36, 6, spiegeln=True); schein((0, 7, -2), 9, c3, .3, 2.6, wolkig=2, spiegeln=True)
def bau():
    neu((0, -11.5, .85), (0, 0, .1), 47, blende=1.8, fokus=(0, -.4, .3), himmel='#12080c', kraft=.4)
    buehne('#ff3a1a', '#14c078', MAGENTA)
    w = lambda k=5: leucht('#ffffff', k); dk = stoff('#040509', rau=.12, lack=1)
    def oval(c): 
        o = ding('o', platte([(.62 * math.cos(a), 1.08 * math.sin(a)) for a in np.linspace(0, 2 * PI, 48, endpoint=False)], .06), dk, (0, -.03, 0), (0, .42, 0), fase=.015)
        return [o, rohr([(.62 * math.cos(a), 0, 1.08 * math.sin(a)) for a in np.linspace(0, 2 * PI, 60, endpoint=False)], .014, leucht(c, 5), zu=True, weich=False, ort=(0, -.07, 0), dreh=(0, .42, 0))]
    def zahl(s, g=1.35): return lambda c: oval(c) + [text(s, stoff('#ffffff', rau=.2, lack=1, glueh=c, kraft=1.1), g, .1, .02, (0, -.12, 0)), text(s, w(1.6), .36, .02, .004, (-.66, -.05, 1.1)), text(s, w(1.6), .36, .02, .004, (.66, -.05, -1.1), (PI / 2, PI, 0))]
    def tausch(c):
        t = oval(c)
        for s in (-1, 1): t.append(ding('pf', platte([(-.09, -.5), (.09, -.5), (.09, .12), (.27, .12), (0, .5), (-.27, .12), (-.09, .12)], .1), stoff('#ffffff', rau=.2, lack=1, glueh=c, kraft=1.1), (s * .22, -.12, s * .1), (0, 0 if s > 0 else PI, 0), fase=.02))
        return t
    ks = [(BLAU, zahl('4')), (SMARAGD, tausch), ('#ffb400', zahl('+2', 1.0)), (ROT, zahl('7'))]
    for i, (c, m) in enumerate(ks):
        a = (i - 1.5) * .37; karte(c, m, (math.sin(a) * 4.5, -.3 * i + .3, math.cos(a) * 4.5 - 4.35), (-.12, a, .22 - i * .08), 1.0)
    # Richtungsring
    for v in (0, PI):
        L = leucht('#ffa838', 9); ring(2.62, .05, L, (0, 1.3, .05), (PI / 2 - .12, 0, 0), von=v - .75, bis=v + 1.8, n=70); a = v + 1.86
        e = ding('sp', platte([(-.3, -.05), (.3, -.05), (0, .42)], .1), L); q = Matrix.Translation((0, 1.3, .05)) @ Euler((-.12, 0, 0)).to_matrix().to_4x4() @ Matrix.Translation((2.62 * math.cos(a), 0, 2.62 * math.sin(a))) @ Matrix.Rotation(-a, 4, 'Y'); e.matrix_world = q
    flaeche((-5, -7, 6), (0, 0, 0), '#fff0e4', 700, 2.2); flaeche((6, -3, 4), (0, 0, 0), '#ff7a4a', 420, 2); flaeche((-6, 3, 3), (0, 0, 0), '#4affb0', 400, 2)
    funken(110, ((-6, 6), (-3, 5), (-2, 4)), '#ffb060', 18, (.008, .024))
    return dict(bloom=.4)
