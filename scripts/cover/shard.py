from gem import *
from mathutils import noise
def bau():
    r = random.Random(2)
    neu((-.6, -12, 1.35), (.35, 0, 3.0), 32, blende=2.8, fokus=(-2.4, -4.4, 1.6), himmel='#17050a', kraft=.35)
    ding('bo', quader(90, 41, .1), stoff('#08070b', rau=.12, spec=.9, lack=1), (0, -9, -.05))
    # Boss: Kristall mit Auge
    bx, by, bz = 1.9, 5.5, 4.7
    m = glutstein('#ff5a38', '#c01810', '#240408', .8, blend=.5)
    prof = [(0, -4.6), (1.7, -1.6), (2.35, .3), (1.75, 2.0), (0, 4.6)]
    ding('k', dreher(prof, 7), m, (bx, by, bz), (0, .04, .35)); w = ding('kd', dreher([(a * 1.005, b * 1.005) for a, b in prof], 7), leucht('#ff5a3a', 5), (bx, by, bz), (0, .04, .35)); mo = w.modifiers.new('w', 'WIREFRAME'); mo.thickness = .035
    # Augapfel
    ey = by - 2.12
    lid = [(math.cos(a) * 1.75, math.sin(a) * .82 * (1 - .25 * abs(math.cos(a)))) for a in np.linspace(0, 2 * PI, 48, endpoint=False)]
    ding('hof', platte([(x * 1.16, z * 1.22) for x, z in lid], .25), obsidian(.15), (bx - .1, ey + .06, bz + .15), fase=.05)
    ding('weiss', platte(lid, .2), leucht('#ff6a14', 1.8), (bx - .1, ey - .05, bz + .15), fase=.08)
    for R, c, k in ((.74, '#ffd080', 5), (.62, '#e01a08', 2), (.45, '#ff7a18', 4)): ding('iris', zyl(R, .05, 64), leucht(c, k), (bx - .1, ey - .12 - (.8 - R) * .2, bz + .15), (PI / 2, 0, 0))
    ding('p', platte([(0, .74), (.15, 0), (0, -.74), (-.15, 0)], .06), stoff('#000000', rau=.05, lack=1), (bx - .1, ey - .24, bz + .15), fase=.01)
    for i in range(20):
        a = i * PI / 10; ding('st', platte([(0, 0), (.04, .5), (-.04, .5)], .02), leucht('#ffb050', 5), (bx - .1 + math.cos(a) * .0, ey - .16, bz + .15), (0, a, 0)) if False else None
    schein((bx, ey - .6, bz + .1), 4.2, '#ff5a14', .7); schein((bx, by + 6, bz), 15, '#ff1a10', .42, 11, spiegeln=True); schein((0, 14, 1.5), 26, '#ff3a20', .3, 4, wolkig=2); 
    punkt((bx - .1, ey - 1.4, bz), '#ff4a18', 1500, .8)
    # schwebende Splitter
    for i in range(34):
        a = i * 2.4; R = r.uniform(3.2, 6.5); g = r.uniform(.15, .55)
        q = (bx + math.cos(a) * R, by + r.uniform(-3, 3), bz + math.sin(a) * R * .8)
        if q[2] < .6: continue
        ding('s', dreher([(0, -1), (.38, -.1), (0, 1.2)], 5), glutstein('#ff8a5a', '#c81e14', '#1a0306', .5), q, (r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(0, 3)), g)
    # Säulen
    for s in (-1, 1):
        for i in range(5):
            x = bx * .3 + s * (5.4 + i * 1.5 + r.uniform(0, .6)); y = 1 + i * 4
            ding('sa', dreher([(0, -1), (1.1, -1), (.85, 3), (1.0, 7), (.7, 12), (0, 14)], 6), fels('#1a1016', 1.2, .5, .4), (x, y, 0), (r.uniform(-.06, .06), r.uniform(-.08, .08), r.uniform(0, 2)))
    # Wächter
    gx, gy = -2.5, -4.4
    st = stoff('#07080d', rau=.35, metall=.4, lack=.5); tuch = stoff('#08080d', rau=.7)
    def falten(a, z): return 1 + .07 * math.sin(a * 9 + z * 2) + .05 * math.sin(a * 5 - z)
    v, f = [], []; pr = [(1.02, 0), (.86, .5), (.7, 1.0), (.55, 1.6), (.46, 2.05), (.5, 2.3), (.22, 2.5)]; sg = 72
    for i in range(sg):
        a = 2 * PI * i / sg
        for q, z in pr: k = falten(a, z) if z < 2 else 1; v.append((q * k * math.cos(a) * (1.08 if z < 2 else 1.25) - (2.0 - z) * .16 * (z < 2), q * k * math.sin(a) * .75, z))
    for i in range(sg):
        for j in range(len(pr) - 1): f.append((i * 7 + j, ((i + 1) % sg) * 7 + j, ((i + 1) % sg) * 7 + j + 1, i * 7 + j + 1))
    t = [ding('um', netz(v, f), tuch, glatt=True), ding('ko', kugel(.27), st, (.05, 0, 2.74), gr=(1, 1.05, 1.22)), ding('kap', dreher([(.34, -.3), (.36, 0), (.3, .26), (.12, .42), (0, .47)], 7), st, (.0, .05, 2.76), (0, .12, .2)),
         ding('vis', quader(.05, .3, .06), leucht(CYAN, 25), (.27, -.12, 2.76), (0, 0, -.5))]
    for s in (-1, 1): t.append(ding('sch', dreher([(.0, .22), (.26, .12), (.34, -.12), (0, -.16)], 6), st, (.02 + s * .5, 0, 2.32), (0, s * .5, 0), fase=.02))
    t += [rohr([(.5, -.05, 2.25), (.86, -.2, 1.85), (1.22, -.25, 2.0)], .11, st, radien=[1.1, 1, .8]), rohr([(-.45, -.25, 2.2), (.2, -.52, 1.75), (1.1, -.32, 1.88)], .1, st, radien=[1.1, 1, .8])]
    # Klinge
    a, b2 = Vector((1.08, -.28, 1.78)), Vector((2.95, -.1, 4.35)); d = (b2 - a).normalized()
    t += [rohr([a - d * .38, a + d * .18], .05, st, weich=False), rohr([a + d * .2 + Vector((-.2, 0, .14)), a + d * .2 + Vector((.2, 0, -.14))], .045, st, weich=False), rohr([a + d * .22, b2 - d * .2, b2], .04, leucht('#8aeaff', 16), weich=False, radien=[1, .8, .05]), rohr([a + d * .25, b2], .15, bandlicht(CYAN, 1.2), weich=False, radien=[1, .3])]
    eltern(t, (gx, gy, 0), (0, 0, .1), 1.12)
    for q in (.3, .6, .9): punkt(Vector((gx, gy, 0)) + (a + (b2 - a) * q) * 1.12, CYAN, 60, .15)
    flaeche((-7, -1, 6), (gx, gy, 1.6), '#ff4a30', 700, 2); flaeche((1.5, -1.5, 3), (gx, gy, 1.6), '#ff5a30', 260, 2)
    schein((gx, gy + 2.5, .3), 5, '#ff5a40', .22, 1, wolkig=2.4)
    funken(200, ((-6, 7), (-6, 8), (.1, 8)), '#ff7a30', 26, (.008, .026))
    return dict(bloom=.5)
