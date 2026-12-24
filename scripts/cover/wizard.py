from gem import *
from uno import buehne
def bau():
    r = random.Random(7)
    neu((0, -11.5, .8), (0, 0, .25), 46, blende=1.8, fokus=(0, -.9, .4), himmel='#100818', kraft=.4)
    buehne('#8a2aff', '#ff5a2a', '#5a1aff')
    def z(s):
        def f(c):
            m = stoff('#ffffff', rau=.2, lack=1, glueh=c, kraft=1.1)
            return [text(s, leucht('#ffffff', 2.2), .5, .03, .006, (-.52, -.05, 1.02)), ding('st', platte(stern(6, .62, .33), .14), m, (0, -.08, -.1), fase=.03), ding('s2', platte(stern(6, .26, .14), .1), stoff(c, rau=.1, lack=1), (0, -.17, -.1), fase=.02)]
        return f
    def zauberer(c):
        g = glutstein('#fff0c0', '#ffa828', '#a03a00', 2.4)
        return [ding('so', platte(stern(8, .82, .32), .12), g, (0, -.08, .05), fase=.03), ding('s2', platte(stern(8, .5, .24, PI / 8), .16), g, (0, -.09, .05), fase=.03), ding('k', kugel(.17), stoff('#3a0a8a', rau=.05, lack=1, glueh='#8a3aff', kraft=1), (0, -.16, .05)),
                ring(.98, .016, leucht('#ffc060', 6), (0, -.05, .05), (PI / 2, 0, 0)), text('Z', leucht('#ffe0a0', 2.5), .4, .03, .006, (-.68, -.05, 1.16)), text('Z', leucht('#ffe0a0', 2.5), .4, .03, .006, (.68, -.05, -1.16), (PI / 2, PI, 0))]
    for a, y, c, m in ((-.74, .5, BLAU, z('13')), (.74, .55, ROT, z('9')), (-.38, .1, SMARAGD, z('7')), (.38, .15, '#ffb400', z('11'))): karte(c, m, (math.sin(a) * 4.4, y, math.cos(a) * 4.4 - 4.1), (-.1, a, -a * .22), .95)
    karte('#8a3dff', zauberer, (0, -1.0, .42), (-.08, 0, .04), 1.08)
    # magischer Kreis
    c = (0, 2.4, .5); dr = (PI / 2, 0, 0)
    for R, d, k in ((3.5, .022, 5), (3.25, .01, 3), (2.75, .012, 3)): ring(R, d, leucht('#a86aff', k), c, dr)
    p = [(c[0] + 3.25 * math.sin(i * 3 * 2 * PI / 7), c[1], c[2] + 3.25 * math.cos(i * 3 * 2 * PI / 7)) for i in range(7)]; rohr(p, .01, leucht('#a86aff', 2.6), zu=True, weich=False)
    for i in range(28): a = i * PI / 14; ding('ru', platte(stern(2 + i % 3, .1, .04), .02), leucht('#ffb868', 4), (c[0] + 3.0 * math.cos(a), c[1], c[2] + 3.0 * math.sin(a)), (0, a, 0))
    for i in range(22):
        q = (r.uniform(-5, 5), r.uniform(-3, 2), r.uniform(-1.8, 3.6)); ding('fs', platte(stern(4, 1, .22), .1), leucht(r.choice(['#ffd890', '#c89aff']), 12), q, (0, r.random(), 0), r.uniform(.03, .13))
    schein((0, -.2, .3), 2.6, '#ffa040', .22); punkt((0, -2.4, .5), '#ffa850', 40, .4)
    flaeche((-5, -7, 6), (0, 0, 0), '#f0e8ff', 650, 2.2); flaeche((6, 1, 4), (0, 0, 0), '#ff6a3a', 600, 2); flaeche((-6, 2, 4), (0, 0, 0), '#8a4aff', 700, 2)
    funken(130, ((-6, 6), (-3, 5), (-2, 4)), '#d0a0ff', 18, (.008, .022))
    return dict(bloom=.4)
