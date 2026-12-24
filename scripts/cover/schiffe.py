from gem import *
def bau():
    r = random.Random(4)
    neu((-6.6, -10.5, 4.6), (.5, 0, .75), 39, blende=3.2, fokus=(-.8, -1, .8), himmel='#04140f', kraft=.4)
    # Meer
    m, b, t = __import__('gem')._mat(); b.inputs['Base Color'].default_value = farbe('#02100e'); b.inputs['Roughness'].default_value = .09; b.inputs['Coat Weight'].default_value = 1
    k = t.nodes.new('ShaderNodeTexCoord'); ma = t.nodes.new('ShaderNodeMapping'); ma.inputs['Scale'].default_value = (1, 1.8, 1); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.5; n.inputs['Detail'].default_value = 7; u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .55; u.inputs['Distance'].default_value = .35
    for a, c in ((k.outputs['Object'], ma.inputs[0]), (ma.outputs[0], n.inputs['Vector']), (n.outputs[0], u.inputs['Height']), (u.outputs[0], b.inputs['Normal'])): t.links.new(a, c)
    ding('meer', netz([(-60, -30, 0), (60, -30, 0), (60, 40, 0), (-60, 40, 0)], [(0, 1, 2, 3)]), m)
    # Radarraster auf dem Wasser
    g = leucht('#1affa0', .9); g2 = leucht('#5affc0', 5)
    for i in range(-9, 10): rohr([(i * 1.5, -13, .03), (i * 1.5, 14, .03)], .008, g, weich=False); rohr([(-13, i * 1.5, .03), (13, i * 1.5, .03)], .008, g, weich=False)
    for R in (3.6, 6.2, 9): ring(R, .02, leucht('#1affa0', 3), (0, 0, .05))
    ding('sw', faecher(9, .35, 1.35), sweep('#1affa0', .7, .35, 1.35), (0, 0, .07), (-PI / 2, 0, 0)); rohr([(0, 0, .09), (9 * math.cos(1.35), 9 * math.sin(1.35), .09)], .025, g2, weich=False)
    # Schiff
    grau, dkl, deck = stoff('#7f8b9c', metall=.4, rau=.35, lack=.4), stoff('#272d38', metall=.5, rau=.35, lack=.3), stoff('#434b59', rau=.5, metall=.3)
    def rumpf(z0, z1, k0, k1):
        L = [(-3.6, .5), (-3.3, .72), (-1, .82), (1.4, .76), (2.8, .42), (3.9, .02)]; q = L + [(x, -y) for x, y in L[::-1]]; n = len(q)
        v = [(x * (k0 + (.03 if x > 0 else 0)), y * k0, z0) for x, y in q] + [(x * k1, y * k1, z1) for x, y in q]
        return netz(v, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)])
    T = [ding('ru', rumpf(-.3, .55, .9, 1.02), grau, fase=.03), ding('wl', rumpf(-.1, .1, .945, .96), stoff('#b5200f', rau=.4), fase=0), ding('de', rumpf(.55, .6, .98, .97), deck)]
    def kasten(x, y, z, a, b2, c, m=grau, f=.04): T.append(ding('k', quader(a, b2, c), m, (x, y, z), fase=f))
    kasten(-.35, 0, .85, 2.1, .95, .5); kasten(-.05, 0, 1.25, 1.15, .75, .4); kasten(.15, 0, 1.62, .62, .62, .4); kasten(.2, 0, 1.68, .66, .66, .1, leucht('#ffcf80', 3), 0); kasten(-.95, 0, 1.35, .42, .5, .75, dkl)
    T += [ding('sc', zyl(.2, .5), dkl, (-.95, 0, 1.85), (0, -.12, 0), fase=.02), rohr([(.0, 0, 1.8), (-.05, 0, 3.1)], .035, dkl), rohr([(-.05, -.5, 2.6), (-.05, .5, 2.6)], .022, dkl), ding('rad', platte([(-.42, -.12), (.42, -.12), (.36, .14), (-.36, .14)], .04), dkl, (.1, 0, 2.35), (.0, 0, .9)), ding('li', kugel(.05), leucht(ROT, 60), (-.05, 0, 3.14))]
    for x, s, z in ((1.95, 1, .62), (1.1, 1, .86), (-2.15, -1, .62), (-2.95, -1, .62)):
        T += [ding('ba', zyl(.36, z - .5), grau, (x, 0, (z + .6) / 2)), ding('tu', platte([(-.4, 0), (.3, 0), (.42, .12), (.3, .32), (-.34, .32)], .62), grau, (x, 0, z), (0, 0, 0 if s > 0 else PI), fase=.03)]
        for y in (-.15, .15): T.append(rohr([(x + s * .3, y, z + .18), (x + s * 1.15, y, z + .34)], .045, dkl, weich=False)); T.append(ding('mü', zyl(.05, .04), stoff('#000000'), (x + s * 1.16, y, z + .34), (0, PI / 2, 0)))
    for i in range(9): T.append(ding('fe', kugel(.035), leucht('#ffd890', 14), (-1.2 + i * .22, -.49, .9)))
    eltern(T, (-.35, -.3, .1), (.0, -.015, .2), 1.08)
    # Bugwelle und Kielwasser
    ga = stoff('#c8fff0', rau=.8, glueh='#8affda', kraft=.35)
    for i in range(320):
        t_ = r.random(); s = r.choice((-1, 1)); x = 3.7 - t_ * 7.5; y = s * (.12 + .95 * min(1, t_ * 2.6) + t_ * 1.1 + r.uniform(-.1, .12) * (1 + t_)); c, si = math.cos(.2), math.sin(.2)
        ding('gi', iko(1, 1), ga, (x * c - y * si - .35, x * si + y * c - .3, .03 + r.random() * .12 * (1 - t_)), gr=r.uniform(.015, .06))
    # Treffer und Wassersäulen
    def saeule(x, y, h):
        for i in range(140): a = r.uniform(0, 6.28); q = r.random(); R = (.1 + .4 * (1 - q)) * r.random(); ding('w', iko(1, 1), ga, (x + math.cos(a) * R, y + math.sin(a) * R, q * h), gr=r.uniform(.02, .075))
        for R in (.55, .85): ring(R, .02, leucht('#a8ffe0', 4), (x, y, .06))
        punkt((x, y - .3, .6), SMARAGD, 60, .2)
    saeule(3.6, -3.1, 2.1); saeule(-4.5, 3.4, 1.7)
    ex = (4.6, 3.4, .5)
    ding('ex', iko(.5, 2), leucht('#ffd890', 12), ex); schein((4.4, 3.0, .9), 1.7, '#ff8a28', 2.2); schein((4.4, 2.8, 1.5), 2.9, '#ff4a14', .8, wolkig=2.6)
    for i in range(130): d = Vector((r.gauss(0, 1), r.gauss(0, 1), abs(r.gauss(.5, 1)))).normalized(); ding('sp', iko(1, 0), leucht(r.choice(['#ffb040', '#ff5a1c']), 26), Vector(ex) + d * r.uniform(.4, 2.3), gr=r.uniform(.015, .05))
    punkt((4.2, 2.4, 1.6), '#ff7a28', 900, .4)
    schein((6, 30, 5), 26, '#14c890', .3, 9); schein((9, 24, 1), 22, '#ff6a2a', .2, 4, wolkig=2)
    flaeche((-6, -7, 7), (0, 0, .5), '#d8fff0', 900, 3); flaeche((2, 8, 5), (0, 0, 1), '#3affb8', 700, 3); flaeche((9, -1, 4), (0, 0, 1), '#ff7a3a', 500, 2, glanz=False)
    return dict(bloom=.42)
