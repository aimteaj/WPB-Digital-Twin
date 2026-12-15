"""Small streaming triangle writer in local camera space, with local facade UVs."""

import numpy as np
import math
from pathlib import Path
import mapbox_earcut

ROOT = Path(__file__).resolve().parents[1]


class Writer:
    def __init__(self, path):
        self.file = path.open("wb")
        self.vertices = []
        self.count = 0

    def flush(self):
        if self.vertices:
            self.count += len(self.vertices) // 3
            np.asarray(self.vertices, dtype="<f4").tofile(self.file)
            self.vertices = []

    def dump(self, verts):
        self.flush()
        self.count += verts.size // 48
        verts.astype("<f4", copy=False).tofile(self.file)

    def quad(self, a, b, c, d, normal, col, mat=0, u=1, v=1, param=0, aux=0):
        tail = (*col, aux)
        info = (mat, *normal, param)
        va = (*a, *info, 0, 0, 0, 0, *tail)
        vb = (*b, *info, u, 0, 0, 0, *tail)
        vc = (*c, *info, u, v, 0, 0, *tail)
        vd = (*d, *info, 0, v, 0, 0, *tail)
        self.vertices.extend((va, vb, vc, va, vc, vd))
        if len(self.vertices) > 120000:
            self.flush()

    def faces(self, ring, floor, top, col, mat=0, param=0, aux=0):
        for (x, z), (X, Z) in zip(ring, ring[1:]):
            dx, dz = X - x, Z - z
            w = math.hypot(dx, dz)
            if w < 0.02:
                continue
            self.quad(
                (x, floor, z),
                (X, floor, Z),
                (X, top, Z),
                (x, top, z),
                (dz / w, 0, -dx / w),
                col,
                mat,
                w,
                top - floor,
                param,
                aux,
            )

    def roof(self, poly, y, col, mat=4):
        rings = [list(r.coords)[:-1] for r in (poly.exterior, *poly.interiors)]
        points = [p for ring in rings for p in ring]
        if len(points) < 3:
            return
        if len(points) == 4 and poly.equals(poly.convex_hull):
            inds = (0, 1, 2, 0, 2, 3)
        else:
            inds = mapbox_earcut.triangulate_float64(
                np.asarray(points, dtype=float), np.cumsum([len(r) for r in rings], dtype=np.uint32)
            )
        for i in inds:
            x, z = points[i]
            self.vertices.append((x, y, z, mat, 0, 1, 0, 0, x, z, 0, 0, *col, 0))
        if len(self.vertices) > 120000:
            self.flush()

    def box(self, x, z, y, sx, sz, h, col, mat=0, angle=0):
        cs, ss = math.cos(angle), math.sin(angle)
        ring = [
            (x + dx * cs - dz * ss, z + dx * ss + dz * cs)
            for dx, dz in [(-sx / 2, -sz / 2), (sx / 2, -sz / 2), (sx / 2, sz / 2), (-sx / 2, sz / 2)]
        ]
        ring.append(ring[0])
        self.faces(ring, y, y + h, col, mat, 3.4, 1.5)
        self.quad(*[(X, y + h, Z) for X, Z in ring[:4]], (0, 1, 0), col, mat, sx, sz)

    def finish(self):
        self.flush()
        self.file.close()
        return self.count


