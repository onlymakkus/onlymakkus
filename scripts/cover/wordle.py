from gem import *
def bau():
    r = random.Random(2)
    neu((-2.6, -11.5, 2.2), (0, 0, .1), 48, blende=1.8, fokus=(-.2, -.6, .3), himmel='#061410', kraft=.45)
    def kachel(b, x, z, y, c, h=.24, dr=(0, 0, 0), gr=1):
        g = stoff(c, rau=.06, durch=.42, ior=1.4, lack=1, glueh=c, kraft=h)
        T = [ding('k', platte(rund(1.12, 1.12, .2), .42), g, fase=.06), rohr([(a, -.21, d) for a, d in rund(1.0, 1.0, .15)], .014, leucht(c, 5), zu=True, weich=False)]
        if b: T.append(text(b, stoff('#ffffff', rau=.15, lack=1, glueh='#ffffff', kraft=.9), 1.08, .15, .006, (0, -.27, -.02)))
        eltern(T, (x, y, z), dr, gr)
    GR = '#5a6478'
    for i, (b, c) in enumerate(zip('SKILL', ['#ffa814', GR, '#ffa814', GR, GR])): kachel(b, (i - 2) * 1.24, .98, .15, c, .2 if c != GR else .06, (r.uniform(-.05, .05), r.uniform(-.03, .03), 0))
    for i, b in enumerate('ISSUE'): kachel(b, (i - 2) * 1.24, -.32 + .1 * math.sin(i * .9), -.55 - .12 * math.sin(i * 1.3), '#0fd884', .3, (-.1, r.uniform(-.05, .05), r.uniform(-.08, .08)), 1.04)
    lg = stoff('#10141f', rau=.1, durch=.3, lack=1)
    for i in range(5): ding('l', platte(rund(1.08, 1.08, .19), .16), lg, ((i - 2) * 1.24, .3, -1.62), fase=.03); rohr([(a, 0, d) for a, d in rund(1.06, 1.06, .18)], .011, leucht('#5a7a90', 1.8), zu=True, weich=False, ort=((i - 2) * 1.24, .21, -1.62))
    for b, x, y, z, c in (('Q', -5.2, 3.4, 2.6, GR), ('Ü', 4.8, 3.8, 2.7, '#0fd884'), ('M', 5.4, 2.6, -.8, '#ffa814'), ('O', -5.6, 2.5, -1.3, '#0fd884'), ('X', .6, 5, 3.4, GR)): kachel(b, x, z, y, c, .16, (r.uniform(-.5, .5), r.uniform(-.5, .5), r.uniform(-.5, .5)), .95)
    ding('bo', quader(60, 26, .1), stoff('#050a0a', rau=.13, spec=.9, lack=1), (0, 0, -2.5)); g = leucht('#0fd884', .5)
    for i in range(-14, 15): rohr([(i, -8, -2.44), (i, 12, -2.44)], .007, g, weich=False); rohr([(-14, i, -2.44), (14, i, -2.44)], .007, g, weich=False)
    schein((-3, 13.5, .5), 10, '#0ac878', .4, 6, spiegeln=True); schein((7, 13.5, 1.5), 8, '#ff9a14', .32, 5, spiegeln=True); schein((0, .6, -.3), 4.6, '#0fd884', .16, 1.8)
    flaeche((-5, -7, 6), (0, 0, 0), '#f4fff8', 750, 2.4); flaeche((6, 1, 5), (0, 0, 0), '#ffb050', 700, 2); flaeche((-6, 3, 3), (0, 0, 0), '#2affa0', 700, 2)
    funken(130, ((-6, 6), (-3, 6), (-2.3, 4)), '#8affc0', 16, (.008, .024)); return dict(bloom=.38)
