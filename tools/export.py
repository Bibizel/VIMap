"""Étape 6 : écrire ce que le site charge.

data/zones.grid.txt   la grille : 5 couches d'un octet par case (milieu, comté, lieu, lieu précis, drapeaux)
data/cote.txt         le trait de côte au pixel près, pour que les zones s'arrêtent pile au rivage
data/zones.json       les noms, positions et surfaces
"""
import base64
import json
import struct
import time
import zlib

import cv2
import numpy as np
from scipy import ndimage as ndi
from skimage import measure

from commun import *
from frontieres import EN_PLUS
from gazetteer import PLACES

t = time.time()
Z = np.load(travail('lieux.npz'))
M = np.load(travail('milieux.npz'))
T, comte, zone, poi = Z['T'], Z['comte'], Z['zone'], Z['poi']
lieux = list(PLACES) + list(EN_PLUS)
pid = {p[0]: i + 1 for i, p in enumerate(lieux)}

# ---- drapeaux
eau = np.load(travail('eau.npy'))
r = np.load(travail('routes.npz'))
sol = np.load(travail('sol.npz'))
acces = r['autoroute'] | (r['rue'] & ~petits(r['rue'], 160, 8))
acces = octets(acces & ~eau)
d_route = cv2.distanceTransform(1 - acces, cv2.DIST_L2, 5)
bloc = lambda m, f, vide: f(np.pad(m, ((0, LIGNES * CASE - HAUTEUR), (0, COLS * CASE - LARGEUR)), constant_values=vide)
                            .reshape(LIGNES, CASE, COLS, CASE), axis=(1, 3))
d_route = bloc(d_route, np.min, 1e4)
d_mer = ndi.distance_transform_edt(~M['mer']) * CASE
sec = np.isin(T, TERRE)
F_ILE, F_LITTORAL, F_ROUTE, F_PERDU = 1, 2, 4, 8
drapeaux = np.zeros_like(T)
drapeaux[sec & (Z['ile'] != Z['principale']) & ~(M['marais'] & (comte == pid['mariana']))] |= F_ILE
drapeaux[sec & (d_mer <= 165)] |= F_LITTORAL
drapeaux[sec & (flou(d_route <= 15, 1.0) > .5)] |= F_ROUTE      # moins de 40 m d'une route
drapeaux[sec & (flou(d_route >= 58, 1.6) > .5)] |= F_PERDU      # plus de 155 m de toute route

couches = [T, comte, zone, poi, drapeaux]
brut = struct.pack('<4sHHB', b'VIMZ', COLS, LIGNES, len(couches)) + b''.join(c.astype(np.uint8).tobytes() for c in couches)
grille = zlib.compress(brut, 9)
# en base64 dans un .txt : servi partout comme du texte (les .bin sont refusés par certains hébergeurs)
open(f'{SITE}/data/zones.grid.txt', 'w').write(base64.b64encode(grille).decode() + '\n')

# ---- trait de côte : la terre et les marais d'un côté, l'eau de l'autre
m = cv2.resize(octets(M['marais']), (COLS * CASE, LIGNES * CASE), interpolation=cv2.INTER_NEAREST)[:HAUTEUR, :LARGEUR]
m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 7) > .5
rive = (~eau | m).astype(np.float32)
rive = cv2.GaussianBlur(rive, (0, 0), 2.4)[::2, ::2]
rive = np.pad(rive, 1)
traits = []
for q in measure.find_contours(rive, .5):
    p = (q[:, ::-1] - 1) * 2 + .5                               # retour en pixels du poster
    if len(p) < 12:
        continue
    p = measure.approximate_polygon(p, .55)
    p = np.round(p * 2).astype(np.int32)                        # au demi-pixel
    p = p[:-1] if (p[0] == p[-1]).all() else p
    if len(p) >= 4:
        traits.append(p)
flux = [struct.pack('<I', len(traits))]
for p in traits:
    flux.append(struct.pack('<Hii', len(p), *p[0]))
    flux.append(np.clip(np.diff(p, axis=0), -32768, 32767).astype('<i2').tobytes())
cote = zlib.compress(b''.join(flux), 9)
open(f'{SITE}/data/cote.txt', 'w').write(base64.b64encode(cote).decode() + '\n')

# ---- les lieux
enfants = {}
for p in lieux:
    if p[4].get('parent'):
        enfants.setdefault(p[4]['parent'], []).append(p[0])
enfants.setdefault('grassrivers', []).extend(['gulletmarsh', 'pelicanvalley'])
fiches = []
for cle, nom, genre, (x, y), plus in lieux:
    couche = {'county': 'county', 'poi': 'poi'}.get(genre, 'area')
    ids = [pid[cle]] + [pid[c] for c in enfants.get(cle, [])]
    m = np.isin({'county': comte, 'area': zone, 'poi': poi}[couche], ids)
    f = {'key': cle, 'name': nom, 'kind': genre, 'id': pid[cle], 'layer': couche, 'ids': ids, 'x': x, 'y': y, 'cells': int(m.sum())}
    for k in ('parent', 'cat'):
        if plus.get(k):
            f[k] = plus[k]
    if m.any():
        ys, xs = np.nonzero(m)
        f['bbox'] = [int(xs.min() * CASE), int(ys.min() * CASE), int((xs.max() + 1) * CASE), int((ys.max() + 1) * CASE)]
        c = np.bincount(comte[m]).argmax()
        if c:
            f['county'] = lieux[c - 1][0]
    else:
        print('VIDE', cle)
    fiches.append(f)
meta = {
    'version': 2,
    'map': {'width': LARGEUR, 'height': HAUTEUR, 'pxPerMile': 600},
    'grid': {'cell': CASE, 'cols': COLS, 'rows': LIGNES},
    'poster': {'colLines': [589 + 600 * i for i in range(8)], 'rowLines': [448.5 + 600 * i for i in range(12)]},
    'terrainCounts': np.bincount(T.ravel(), minlength=12).tolist(),
    'places': fiches,
}
json.dump(meta, open(f'{SITE}/data/zones.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('export', round(time.time() - t, 1), 's ; grille', len(grille) // 1024, 'Ko ; côte', len(cote) // 1024, 'Ko,',
      len(traits), 'traits,', sum(map(len, traits)), 'points')
print('milieux', meta['terrainCounts'])
print('drapeaux', [int(((drapeaux & b) > 0).sum()) for b in (1, 2, 4, 8)])
