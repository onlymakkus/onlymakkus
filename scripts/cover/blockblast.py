from bloecke import *
def bau():
    r = random.Random(3)
    neu((3.4, -13.4, 5.4), (.1, 0, 2.55), 38, blende=2.0, fokus=(0, -1, 3), himmel='#08101e', kraft=.5)
    ding('bo', quader(60, 24, .1), stoff('#06080e', rau=.12, spec=.9, lack=1), (0, 0, -.56)); wand('#4ab0ff', -4, 5, 0, 8)
    # Reihe zündet
    for x in range(-4, 5): stein([(x, 0)], ['#ff4a2a', '#ff4a2a', '#ffb400', '#ffb400', CYAN, CYAN, VIOLETT, VIOLETT, ROT][x + 4], hell=.7)
    rohr([(-7.5, -.5, 0), (7.5, -.5, 0)], .035, leucht('#ffd8a0', 14), weich=False); rohr([(-9, -.5, 0), (9, -.5, 0)], .4, bandlicht('#ffa040', .45), weich=False); punkt((0, -2.2, .4), '#ffb060', 200, 1)
    stein([(-4, 1), (-3, 1), (-4, 2)], VIOLETT); stein([(-2, 1), (-1, 1), (-2, 2), (-1, 2)], '#ffb400'); stein([(1, 1), (1, 2), (1, 3)], CYAN); stein([(3, 1), (4, 1), (4, 2)], ROT); stein([(-3, 2)], SMARAGD); stein([(2, 1)], SMARAGD)
    stein([(-1, 1), (0, 1), (1, 1), (-1, 0), (-1, -1)], '#8a3dff', (-.5, -2.0, 4.6), (.12, .2, -.28), 1.08, hell=.35); punkt((-1, -4.4, 5), '#a06aff', 160, .3)
    for i in range(110): c = r.choice(['#ffb040', '#ff5a2a', '#5ad0ff', '#a86aff', '#ffffff']); a = r.uniform(.05, PI - .05); R = r.uniform(.6, 4.6); g = r.uniform(.03, .12); ding('sp', quader(1, 1, 1), stoff(c, rau=.1, lack=1, glueh=c, kraft=2.2), (math.cos(a) * R * 1.4, r.uniform(-3.4, -.8), math.sin(a) * R * .8), (r.random() * 6, r.random() * 6, 0), g)
    schein((0, 9, 5), 11, '#2a6aff', .36, 7, spiegeln=True); schein((-7, 9, 0), 7, '#ff3a1a', .32, 4, spiegeln=True); schein((8, 9, 0), 7, '#ffa020', .28, 4, spiegeln=True); schein((0, -1.2, .1), 6.5, '#ffb050', .14, 1.1)
    flaeche((7, -8, 9), (0, 0, 2), '#f4f8ff', 1100, 3); flaeche((-8, -3, 6), (0, 0, 2), '#5ab0ff', 600, 2); flaeche((0, 5, 9), (0, 0, 2), '#4a8aff', 900, 4)
    return dict(bloom=.42)
