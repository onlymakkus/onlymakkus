from gem import *
def bau():
    r = random.Random(4)
    neu((0, -10.4, 6.6), (0, .25, 0), 42, blende=2.4, fokus=(0, -1.2, .2), himmel='#04101a', kraft=.4)
    # Radartisch
    ding('t', dreher([(0, -.5), (4.6, -.5), (4.9, -.3), (4.9, -.05), (4.72, .06), (4.5, .06), (4.42, 0), (0, 0)], 128), stoff('#0a1018', rau=.12, lack=1, metall=.3), glatt=False, fase=.02)
    ring(4.62, .035, leucht(CYAN, 9), (0, 0, .07)); ring(4.92, .03, chrom(.1), (0, 0, -.1))
    for i, R in enumerate((1.1, 2.0, 2.9, 3.8)): ring(R, .014, leucht('#1a9ad0', 2.4), (0, 0, .02))
    for i in range(72):
        a = i * PI / 36; L = .3 if i % 9 == 0 else .19 if i % 3 == 0 else .1; ding('s', quader(L, .022 if i % 9 else .04, .02), leucht('#6ae0ff' if i % 9 else '#ffb040', 4 if i % 3 == 0 else 2), (math.cos(a) * (4.36 - L / 2), math.sin(a) * (4.36 - L / 2), .02), (0, 0, a))
    for i in range(12): a = i * PI / 6; rohr([(math.cos(a) * .4, math.sin(a) * .4, .012), (math.cos(a) * 3.95, math.sin(a) * 3.95, .012)], .006, leucht('#1a8ac0', 1.0), weich=False)
    # Winkel
    a0, a1 = .22, 1.36 + .55; w = ding('w', faecher(3.8, a0, a1), sweep('#22c8ff', 1.5, a0 - .7, a1, .8), (0, 0, .05), (PI / 2, 0, 0)); w.rotation_euler = (-PI / 2, 0, 0)
    for a in (a0, a1):
        e = Vector((math.cos(a), math.sin(a), 0)); rohr([Vector((0, 0, .3)), e * 4.3 + Vector((0, 0, .3))], .045, leucht('#9af0ff', 20), weich=False); rohr([Vector((0, 0, .3)), e * 4.3 + Vector((0, 0, .3))], .2, bandlicht(CYAN, 1.3), weich=False)
        ding('e', dreher([(0, -.2), (.2, 0), (0, .3)], 6), glutstein('#ffffff', '#5ae0ff', '#0a4a7a', 3), e * 4.35 + Vector((0, 0, .34)), (0, PI / 2, a) if False else (0, 0, 0)); punkt(e * 2.6 + Vector((0, 0, .7)), CYAN, 40, .3)
    b = [(math.cos(a) * 1.55, math.sin(a) * 1.55, .3) for a in np.linspace(a0 + .06, a1 - .06, 40)]; rohr(b, .032, leucht('#ffb040', 13), weich=False)
    ding('na', dreher([(0, 0), (.5, 0), (.5, .16), (.3, .24), (.3, .44), (0, .5)], 48), chrom(.1), fase=.02); ding('nk', kugel(.19), leucht('#ffc060', 16), (0, 0, .52))
    text('97°', stoff('#ffffff', rau=.2, lack=1, glueh='#ffb040', kraft=2.2), .8, .08, .012, (1.22 * 1.9 * math.cos((a0 + a1) / 2), 1.22 * 1.9 * math.sin((a0 + a1) / 2) - .1, .62), (1.0, 0, 0)) if False else None
    for i in range(14): a, R = r.uniform(0, 6.28), r.uniform(1, 3.9); ding('p', kugel(.05), leucht(r.choice([CYAN, AMBER]), 12), (math.cos(a) * R, math.sin(a) * R, .06))
    ding('bo', quader(60, 34, .1), stoff('#05070c', rau=.16, spec=.8, lack=1), (0, 0, -.6)); schein((0, 16.5, 1), 15, '#1a9aff', .42, 6, spiegeln=True); schein((9, 16.2, 0), 10, '#ff8a2a', .24, 4, spiegeln=True)
    flaeche((-5, -6, 7), (0, 0, 0), '#e8f6ff', 420, 2); flaeche((6, 4, 5), (0, 0, 0), '#ff9a4a', 500, 2, glanz=False); flaeche((-6, 5, 4), (0, 0, 0), CYAN, 700, 2, glanz=False)
    funken(110, ((-6, 6), (-5, 6), (.2, 3.4)), '#8ae4ff', 16, (.007, .02)); return dict(bloom=.4)
