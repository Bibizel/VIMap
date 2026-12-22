"""Des points de passage à une vraie frontière : on suit la route ou la rivière entre eux, puis on lisse."""
import cv2
import numpy as np
from scipy import ndimage as ndi
from skimage.graph import route_through_array

from commun import *

_c = {}


def couts():
    """Prix d'un pas (demi-résolution) pour chaque genre de guide."""
    if _c:
        return _c
    eau = np.load(travail('eau.npy'))
    r = np.load(travail('routes.npz'))
    h, l = (HAUTEUR + 1) // 2, (LARGEUR + 1) // 2

    def demi(m):
        p = np.zeros((h * 2, l * 2), np.float32)
        p[:HAUTEUR, :LARGEUR] = m
        return p.reshape(h, 2, l, 2).mean(axis=(1, 3))
    hw, ru, ea, ma = (demi(m) for m in (r['autoroute'], r['rue'], eau, r['masque']))
    route = np.maximum(hw, ru)
    # au milieu de la chaussée ou du courant plutôt que contre le bord
    axe = lambda m: 1 + 1.6 * np.exp(-cv2.distanceTransform(octets(m > .5), cv2.DIST_L2, 3) / 1.5)
    _c['a'] = np.where(hw > .5, axe(hw), np.where(ma > .5, 3.2, np.where(ru > .5, 5, 16)))
    _c['r'] = np.where(route > .4, axe(route), np.where(ma > .5, 3, 12))
    _c['e'] = np.where(ea > .5, axe(ea), np.where(ma > .5, 4, 16))
    _c['hw'], _c['ru'], _c['ea'] = hw, ru, ea
    return _c


def suivre(genre, points):
    """Chemin le moins cher entre deux points de passage successifs, en pixels du poster."""
    if genre is None:
        return [tuple(map(float, p)) for p in points]
    prix = couts()[genre]
    sortie = []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        m = 70
        gx, gy = max(0, min(x0, x1) // 2 - m), max(0, min(y0, y1) // 2 - m)
        bloc = prix[gy:max(y0, y1) // 2 + m, gx:max(x0, x1) // 2 + m]
        # les points donnés à la main tombent rarement pile sur la route : on accroche au plus près
        def accroche(x, y):
            cx, cy = int(x // 2 - gx), int(y // 2 - gy)
            r = 9
            s = bloc[max(0, cy - r):cy + r + 1, max(0, cx - r):cx + r + 1]
            yy, xx = np.mgrid[:s.shape[0], :s.shape[1]]
            d = np.hypot(yy + max(0, cy - r) - cy, xx + max(0, cx - r) - cx)
            j = np.argmin(s + d * .25)
            return max(0, cy - r) + j // s.shape[1], max(0, cx - r) + j % s.shape[1]
        chemin, _ = route_through_array(bloc, accroche(x0, y0), accroche(x1, y1), fully_connected=True, geometric=True)
        sortie += [((c + gx) * 2 + 1.0, (l + gy) * 2 + 1.0) for l, c in chemin]
    return sortie


def lisser(chemin, sigma=16, pas=3, ferme=False):
    """Rééchantillonne tous les `pas` pixels et arrondit sur `sigma` pixels."""
    p = np.asarray(chemin, np.float64)
    if ferme:
        p = np.vstack([p, p[:1]])
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    garde = np.concatenate([[True], np.diff(d) > 0])
    p, d = p[garde], d[garde]
    n = max(3, int(d[-1] / pas))
    s = np.linspace(0, d[-1], n, endpoint=not ferme)
    q = np.stack([np.interp(s, d, p[:, i]) for i in (0, 1)], 1)
    k = sigma / pas
    if ferme:
        return ndi.gaussian_filter1d(q, k, axis=0, mode='wrap')
    # extrémités tenues : on prolonge par symétrie centrale
    m = min(n - 1, int(4 * k))
    a = 2 * q[0] - q[1:m + 1][::-1]
    b = 2 * q[-1] - q[-m - 1:-1][::-1]
    return ndi.gaussian_filter1d(np.vstack([a, q, b]), k, axis=0)[m:m + n]
