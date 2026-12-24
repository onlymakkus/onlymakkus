from gem import *
def bau():
    r = random.Random(12)
    neu((-3.4, -11, 1.9), (.05, 0, .1), 47, blende=2.0, fokus=(-.2, -.6, 0), himmel='#0c0716', kraft=.4)
    F = dict(kreis='#ff2a2a', dreieck='#22c8ff', quadrat='#ffb400', raute='#14e08a', stern='#e03aff', plus='#6a5aff')
    def pin(art, x, z, y=-.2, an=True):
        c = F[art]; n = 40
        P = dict(kreis=[(.27 * math.cos(a), .27 * math.sin(a)) for a in np.linspace(0, 2 * PI, n, endpoint=False)], dreieck=[(-.3, -.23), (.3, -.23), (0, .32)], quadrat=rund(.48, .48, .06), raute=[(0, -.35), (.29, 0), (0, .35), (-.29, 0)], stern=stern(5, .36, .16), plus=[(-.1, -.3), (.1, -.3), (.1, -.1), (.3, -.1), (.3, .1), (.1, .1), (.1, .3), (-.1, .3), (-.1, .1), (-.3, .1), (-.3, -.1), (-.1, -.1)])[art]
        ding('f', zyl(.43, .1, 48), stoff('#04050a', rau=.1, lack=1), (x, y + .08, z), (PI / 2, 0, 0), fase=.02); ring(.44, .016, leucht(c, 4), (x, y + .02, z), (PI / 2, 0, 0))
        ding('p', platte(P, .26), stoff(c, rau=.08, durch=.2, ior=1.4, lack=1, glueh=c, kraft=1.0), (x, y - .1, z), fase=.035)
    ding('br', platte(rund(6.3, 5.1, .4), .4), stoff('#0b0b14', rau=.1, lack=1, metall=.3), (.1, .25, .1), fase=.06); rohr([(x + .1, .03, z + .1) for x, z in rund(6.15, 4.95, .36)], .018, leucht('#9a4dff', 6), zu=True, weich=False)
    Z = [('kreis', 'raute', 'stern', 'plus'), ('dreieck', 'kreis', 'quadrat', 'stern'), ('dreieck', 'stern', 'raute', 'quadrat'), ('dreieck', 'raute', 'stern', 'kreis')]; E = ['ca..', 'caa.', 'ccaa', 'cccc']
    for k, (z, e) in enumerate(zip(Z, E)):
        h = 1.75 - k * 1.1; vor = k == 3
        ding('sch', platte(rund(5.7, .98, .2), .12), stoff('#12101f', rau=.12, lack=1, glueh='#8a3dff', kraft=.05 if not vor else .16), (.1, .02, h), fase=.03)
        if vor: rohr([(x + .1, -.05, q + h) for x, q in rund(5.7, .98, .2)], .016, leucht('#5ae0ff', 6), zu=True, weich=False)
        for i, a in enumerate(z): pin(a, -2.15 + i * 1.02, h, -.08)
        for i, c in enumerate(e):
            x, q = 2.02 + (i % 2) * .4, h + .2 - (i // 2) * .4; f = dict(c='#3ad8ff', a='#ffa020').get(c)
            ding('le', kugel(.13), leucht(f, 4) if f else stoff('#1a1a24', rau=.2, lack=1), (x, -.08, q), gr=(1, .6, 1)); ring(.155, .016, chrom(.15), (x, -.06, q), (PI / 2, 0, 0))
    ding('bo', quader(60, 24, .1), stoff('#07060c', rau=.12, spec=.9, lack=1), (0, 0, -2.6))
    for i in range(26): x = r.uniform(-9, 9); zz = r.uniform(-2, 4); t = text(r.choice(list('0123456789')), leucht(r.choice(['#8a3dff', '#ff2a4a']), 1.2), .5, .01, .001, (x, r.uniform(4, 8), zz))
    schein((-5, 11.5, 1), 9, '#7a2aff', .42, 6, spiegeln=True); schein((6, 11.4, 0), 8, '#ff1a4a', .36, 5, spiegeln=True)
    flaeche((-5, -7, 6), (0, 0, 0), '#f4ecff', 700, 2.2); flaeche((6, -2, 4), (0, 0, 0), '#ff4a6a', 420, 2); flaeche((-6, 2, 4), (0, 0, 0), '#9a5aff', 700, 2)
    funken(110, ((-6, 6), (-3, 5), (-2.4, 4)), '#c09aff', 16, (.007, .022)); return dict(bloom=.4)
