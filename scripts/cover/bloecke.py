from gem import *
def stein(zellen, c, ort=(0, 0, 0), dreh=(0, 0, 0), s=1, hell=.16, dick=.9):
    """Glasblöcke in der XZ-Ebene: gegossener Würfel mit Facettenkranz und leuchtendem Kern"""
    g = stoff(c, rau=.07, durch=.42, ior=1.4, lack=1, glueh=c, kraft=hell); k = leucht(c, 3.2); t = []
    kissen = netz([(-.46, .4, -.46), (.46, .4, -.46), (.46, .4, .46), (-.46, .4, .46), (-.46, -.3, -.46), (.46, -.3, -.46), (.46, -.3, .46), (-.46, -.3, .46), (-.3, -.46, -.3), (.3, -.46, -.3), (.3, -.46, .3), (-.3, -.46, .3)],
        [(0, 1, 2, 3), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3), (4, 8, 9, 5), (5, 9, 10, 6), (6, 10, 11, 7), (7, 11, 8, 4), (8, 11, 10, 9)])
    import bmesh
    bm = bmesh.new(); bm.from_mesh(kissen); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(kissen); bm.free()
    for x, z in zellen:
        t.append(ding('st', kissen.copy(), g, (x, 0, z), gr=(1, dick, 1), fase=.035, seg=3))
        r = .335; t.append(rohr([(x - r, -.43 * dick, z - r), (x + r, -.43 * dick, z - r), (x + r, -.43 * dick, z + r), (x - r, -.43 * dick, z + r)], .009, k, zu=True, weich=False))
    return eltern(t, ort, dreh, s)
def wand(c, x0, x1, z0, z1, y=.6, k=.5):
    m = leucht(c, k)
    for x in range(x0, x1 + 1): rohr([(x - .5, y, z0 - .5), (x - .5, y, z1 - .5)], .008, m, weich=False)
    for z in range(z0, z1 + 1): rohr([(x0 - .5, y, z - .5), (x1 - .5, y, z - .5)], .008, m, weich=False)
