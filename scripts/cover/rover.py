from gem import *
from mathutils import noise
def bau():
    neu((-1.0, -15, 2.2), (.35, 0, 2.1), 37, blende=2.0, fokus=(-2.6, -3.6, 1), himmel='#0a1226', kraft=.55)
    def h(x, y):
        k = noise.fractal(Vector((x * .16, y * .16, 1)), 1, 2, 5) * 1.3
        return k * (.35 + min(1, max(0, (y + 2) / 12)) * 1.1) - .02 * max(0, abs(x) - 6) - max(0, -7 - y) * .3
    gelaende(70, 50, 260, h, fels('#141826', 2.2, .5, .6), (0, 6, 0))
    # ferne Zacken
    for lage, (y, c, hh) in enumerate(((26, '#1b2140', 5), (36, '#232a52', 8))):
        def g(x, yy, l=lage, hh=hh): return max(-3, noise.fractal(Vector((x * .13 + l * 9, l, 3)), 1, 2, 6) * hh + hh * .3 - abs(yy) * 1.1)
        gelaende(110, 14, 150, g, stoff(c, rau=.9, glueh='#1c2f66', kraft=.05 + lage * .05), (0, y, 0))
    # Leuchtturm
    lx, ly = 4.3, 5.5; lz = h(lx, ly - 6) - .4
    weiss, rotm = stoff('#d8cfc4', rau=.5), stoff('#b5260f', rau=.45, lack=.3)
    for i in range(6):
        a, b = 1.05 - i * .085, 1.05 - (i + 1) * .085
        ding('t', kegel(a, b, 1.0), rotm if i % 2 else weiss, (lx, ly, lz + .5 + i), glatt=False)
    met = stoff('#20242e', metall=.8, rau=.3)
    ding('g', zyl(.95, .14), met, (lx, ly, lz + 6.05)); ring(.92, .025, met, (lx, ly, lz + 6.5)); 
    for i in range(12): ding('p', zyl(.018, .45, 8), met, (lx + .92 * math.cos(i * PI / 6), ly + .92 * math.sin(i * PI / 6), lz + 6.3))
    ding('l', zyl(.3, .7), leucht('#ffd9a0', 45), (lx, ly, lz + 6.55)); 
    for i in range(8): ding('s', zyl(.03, .95, 8), met, (lx + .5 * math.cos(i * PI / 4), ly + .5 * math.sin(i * PI / 4), lz + 6.6))
    ding('d', kegel(.75, .05, .6), rotm, (lx, ly, lz + 7.35)); ding('k', kugel(.1), leucht(ROT, 20), (lx, ly, lz + 7.75))
    for z in (1.2, 3.3): ding('f', quader(.26, .1, .5), leucht('#ffb060', 9), (lx - .25, ly - 1.0 + z * .06, lz + z + .4))
    q = (lx, ly, lz + 6.6)
    strahl(q, (-22, -3, 10.6), .35, 5.2, '#ffc27a', 1.5, .8, 1.6); strahl(q, (-22, -3, 10.6), .22, 2.4, '#ffe2b8', 1.6, 1.2, 1.6); strahl(q, (20, 12, 5.6), .35, 3.2, '#ffb868', 1.1, 1, 1.6)
    schein((lx, ly - .8, lz + 6.6), 3.2, '#ffa850', 1.1); schein((0, 22, 3.6), 24, '#ff8a3a', .22, 6, wolkig=1.8); schein((-3, 10, .8), 15, '#6f8fff', .3, 2.6, wolkig=2.4, samen=2); schein((5, 3, .5), 9, '#ffb070', .3, 1.6, wolkig=2.6, samen=5)
    punkt((lx - 1, ly - 2.5, lz + 6.2), '#ffb060', 900, .4)
    # Rover
    rz = h(-2.6, -9.6) + .02
    haut, orange, gummi = stoff('#e9e4dc', rau=.28, lack=.8), stoff('#ff4d0d', rau=.3, lack=.8), stoff('#0c0e14', rau=.5)
    t = [ding('k', platte(rund(2.5, 1.5, .52), 1.5), haut, (0, 0, 1.45), fase=.1), ding('b', platte(rund(2.56, .52, .2), 1.56), orange, (0, 0, .98), fase=.06),
         ding('s', platte(rund(1.75, .98, .34), .1), stoff('#02040a', rau=.05, lack=1), (0, -.78, 1.56), fase=.04), ding('sr', platte(rund(1.9, 1.12, .4), .06), gummi, (0, -.76, 1.56), fase=.03)]
    for x in (-.34, .34): t.append(ding('a', platte(rund(.24, .42, .118), .05), leucht('#58e4ff', 11), (x, -.85, 1.6)))
    t.append(rohr([(-.16, -.86, 1.26), (0, -.86, 1.2), (.16, -.86, 1.26)], .028, leucht('#58e4ff', 9)))
    for y in (-.62, .62):
        t.append(ding('kt', platte(rund(2.75, .74, .36), .42), gummi, (0, y, .42), fase=.05))
        for i, x in enumerate((-.95, -.32, .32, .95)):
            t.append(ding('r', zyl(.25, .1), stoff('#8f97a8', metall=.9, rau=.25), (x, y - .24, .42), (PI / 2, 0, 0))); t.append(ding('n', zyl(.09, .12), leucht(AMBER, 7), (x, y - .26, .42), (PI / 2, 0, 0)))
        for i in range(17): t.append(ding('p', quader(.07, .46, .05), gummi, (-1.12 + i * .14, y, .81)))
    t += [rohr([(-.8, 0, 2.1), (-.85, 0, 2.6), (-.8, 0, 2.95)], .028, met), ding('an', kugel(.1), leucht('#ffb050', 35), (-.8, 0, 3.0)), ding('sch', zyl(.2, .22), met, (1.3, -.35, 1.05), (0, PI / 2, 0)), ding('sl', zyl(.155, .24), leucht('#d8f6ff', 60), (1.32, -.35, 1.05), (0, PI / 2, 0))]
    eltern(t, (-2.6, -3.6, rz), (0, .03, .24), .92)
    sx, sy, sz = -1.45, -3.65, rz + .98
    strahl((sx, sy, sz), (7.5, -4.6, rz - .3), .12, 1.7, '#58d8ff', 1.5, 1.6, 1.9); spot((sx, sy, sz), (4, -4.6, rz - .1), '#7fe4ff', 2600, 34, .5)
    # Kristalle
    rnd = random.Random(8)
    for cx, cy, c in ((-6.1, -4.6, VIOLETT), (3.6, -5.4, CYAN), (5.9, -2.6, VIOLETT), (-5.2, -.5, CYAN)):
        for i in range(5):
            hh = rnd.uniform(.35, 1.1); x, y = cx + rnd.uniform(-.5, .5), cy + rnd.uniform(-.3, .3)
            m = glutstein('#b89aff' if c == VIOLETT else '#8ae6ff', c, '#120a30', .35); p = dreher([(0, 0), (hh * .2, 0), (hh * .24, hh * .7), (0, hh * 1.15)], 6)
            ding('kr', p, m, (x, y, h(x, y - 6) - .1), (rnd.uniform(-.3, .3), rnd.uniform(-.35, .35), rnd.uniform(0, 3)))
        punkt((cx, cy - .3, h(cx, cy - 6) + .7), c, 60, .3)
    sterne(170, 60, 45, 30, 16); ding('pl', kugel(4.2), stoff('#5a6aa8', rau=.9), (-22, 55, 20))
    flaeche((-34, 40, 34), (-22, 55, 20), '#8fb4ff', 9000, 8)
    flaeche((-9, -12, 8), (-2.6, -3.6, 1), '#c8d8ff', 1100, 4); flaeche((3, 2, 6), (-2.6, -3.6, 1.6), '#ffb070', 500, 1.5)
    return dict(bloom=.55)
