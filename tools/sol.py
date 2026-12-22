"""Étape 3 : lire le poster pixel par pixel.

Le poster est mieux rangé qu'il n'en a l'air : l'eau, l'urbain, le sable et trois verts différents
(sauvage, cultivé, golf et parcs) y ont chacun leur teinte. On les sépare en Lab, en laissant de côté
les étiquettes, les écussons de route et le quadrillage, puis on bouche ces trous avec ce qui les entoure.

Sorties : eau.npy (masque d'eau, pleine résolution), sol.npz (part de chaque sol par case), routes.npz.
"""
import time

import cv2
import numpy as np

from commun import *
from gazetteer import ECUSSONS, GRANDES_ETIQUETTES, PLACES

t = time.time()
img = cv2.imread(travail('master.png'))
assert img.shape[:2] == (HAUTEUR, LARGEUR), img.shape
lab = cv2.cvtColor(img.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
C = np.hypot(a, b)

# ---- ce qui est imprimé par-dessus la carte
creme = (L > 82) & (b > 5.5) & (a > -17) & (a < 6)
creme &= gonfle(ouvre(creme, 3), 3)
encre = (L < 48) & (C < 18)
masque = creme | (encre & gonfle(creme, 19))
violet = (a > 3) & (b < -9) & (L < 52)                       # légendes des lieux précis
masque |= violet | ((L > 80) & gonfle(violet, 9))
for x0, y0, x1, y1 in GRANDES_ETIQUETTES:                    # comtés et villes : lettres blanches ombrées
    z = np.s_[max(0, y0 - 16):y1 + 16, max(0, x0 - 16):x1 + 16]
    lettres = ouvre((L[z] > 90) & (C[z] < 8), 5)
    masque[z] |= lettres | ((L[z] < 62) & (C[z] < 18) & gonfle(lettres, 27))
for x, y in ECUSSONS:
    masque[y - 70:y + 70, x - 68:x + 68] = True
masque = gonfle(masque, 5)
for i in range(9):
    x = 589 + 600 * i
    masque[:, x - 2:x + 3] = True
for i in range(12):
    y = 448 + 600 * i
    masque[y - 2:y + 4, :] = True

# ---- teintes
eau_ = (b < -9) & (a < -12) & (L > 40)
vert = (a <= -14) & (b >= -9) & (L > 22) & (L < 80)
sable = (b > 12) & (a > -6) & (L > 55) & (L < 86)
gris = (C < 10) & (L > 45) & (L <= 76) & (b >= -9)
bati = (b < -9) & (a > -12) & (L > 45) & (L < 76)
autoroute = (L > 92) & (C < 5.5) & ~masque
rue = (L > 76) & (L <= 92) & (C < 11) & (a > -5) & ~masque
sols = vert | sable | gris | bati
connu = (eau_ | sols) & ~masque                              # les routes restent inconnues : un pont n'est pas une île

poids, part = connu.astype(np.float32), (eau_ & connu).astype(np.float32)
eau = connu & eau_
reste = ~connu
for s in (2.5, 6, 14, 36):                                   # on bouche au plus près d'abord
    d, n = flou(poids, s), flou(part, s)
    ok = reste & (d > .06)
    eau[ok] = n[ok] > .5 * d[ok]
    reste &= ~ok
if reste.any():
    eau[reste] = plus_proche(eau_ & connu, connu)[reste]

# ---- pontons, rambardes, italiques des lacs : du trait, pas de la terre
terre = ~eau
epais = gonfle(ouvre(terre, 9), 9) & terre
n, cc, st, _ = cv2.connectedComponentsWithStats(octets(terre & ~epais), connectivity=8)
naturel = np.bincount(cc.ravel(), weights=((vert | sable) & ~masque).ravel().astype(np.float64), minlength=n)
trait = (naturel < .5 * st[:, 4]) | (st[:, 4] < 60)
trait[0] = False
eau |= trait[cc] & terre & ~epais
for _, nom, genre, (x, y), _ in PLACES:
    if genre in ('water', 'water_in') or nom == 'Gullet Marsh':
        z = np.s_[max(0, y - 60):y + 60, max(0, x - 40 - 9 * len(nom)):x + 40 + 9 * len(nom)]
        tz = ~eau[z]
        eau[z] = ~(gonfle(ouvre(tz, 15), 13) & tz)
eau |= petits(~eau, 220)
eau &= ~petits(eau, 700)
np.save(travail('eau.npy'), eau)

# ---- parts par case ; les verts se distinguent par leur rapport b/a, que l'ombrage du relief ne change pas
sec = ~eau & ~masque
olive = vert & (b > -.46 * a)
sauvage = vert & ~olive & (b >= -.2 * a)
golf = vert & ~olive & ~sauvage & (a < -31.5)
cultive = vert & ~olive & ~sauvage & ~golf
P = {
    'eau': par_case(eau, 1),
    'urbain': par_case((gris | bati) & sec), 'bati': par_case(bati & sec),
    'sauvage': par_case(sauvage & sec), 'cultive': par_case(cultive & sec),
    'golf': par_case(golf & sec), 'olive': par_case(olive & sec), 'sable': par_case(sable & sec),
}
v = vert & sec
n = flou(par_case(v), 7)
m1, m2 = flou(par_case(np.where(v, L, 0)), 7), flou(par_case(np.where(v, L * L, 0)), 7)
n = np.maximum(n, 1e-3)
P['relief'] = np.sqrt(np.maximum(m2 / n - (m1 / n) ** 2, 0))  # contraste de l'ombrage
np.savez(travail('sol.npz'), **P)
np.savez_compressed(travail('routes.npz'), autoroute=autoroute, rue=rue, masque=masque)
print('sol', round(time.time() - t, 1), 's ; terres', cv2.connectedComponents(octets(~eau), connectivity=4)[0] - 1,
      '; plans d’eau', cv2.connectedComponents(octets(eau), connectivity=4)[0] - 1)
