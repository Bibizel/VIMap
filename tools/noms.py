"""Étape 7 : le contour des grands noms et des écussons de route imprimés sur le poster.

Quand la limite d'une zone passe au travers d'un mot, le site l'allume ou l'éteint en entier : personne ne veut
lire « LUMMOX COU ». Il lui faut donc la forme exacte des lettres, liseré sombre compris.

data/noms.txt   le nombre de noms, le nombre de boucles de chacun, puis les boucles, au demi-pixel (comme cote.txt)
"""
import sys
import time

import cv2
import numpy as np
from scipy import ndimage as ndi

from commun import *
from gazetteer import ECUSSONS, GRANDES_ETIQUETTES

t = time.time()
img = cv2.imread(travail('master.png'))
MARGE, LISERE = 24, 11                                       # le liseré des lettres fait 5 px


def decoupe(x0, y0, x1, y1):
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(LARGEUR, x1), min(HAUTEUR, y1)
    lab = cv2.cvtColor(img[y0:y1, x0:x1].astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    return x0, y0, lab[..., 0], np.hypot(lab[..., 1], lab[..., 2]), lab


noms = []
for x0, y0, x1, y1 in GRANDES_ETIQUETTES:
    x0, y0, L, C, _ = decoupe(x0 - MARGE, y0 - MARGE, x1 + MARGE, y1 + MARGE)
    blanc = ouvre((L > 90) & (C < 8), 5)
    sombre = (L < 62) & (C < 18)
    n, cc = cv2.connectedComponents(octets(blanc), connectivity=8)
    lettres = np.zeros_like(blanc)
    for i in range(1, n):                                    # une lettre est cernée de sombre, une route non
        m = cc == i
        bord = gonfle(m, 9) & ~gonfle(m, 3)
        if m.sum() > 60 and sombre[bord].mean() > .6:
            lettres |= m
    noms.append(boucles(gonfle(lettres, LISERE), x0, y0))
for x, y in ECUSSONS:
    x0, y0, L, C, lab = decoupe(x - 80, y - 80, x + 80, y + 80)
    a, b = lab[..., 1], lab[..., 2]
    peint = (L > 88) & (C < 10) | (L < 30) & (C < 12) | (b < -28) & (a > -4) | (a > 25) | (b > 45)
    peint = ouvre(ferme(peint, 5), 41)                       # les routes qui arrivent sur l'écusson sont trop fines
    n, cc = cv2.connectedComponents(octets(peint), connectivity=4)
    noms.append(boucles(ndi.binary_fill_holes(cc == cc[80, 80]), x0, y0))


# ---- les noms plus petits, qu'on lit de près : crème cernés de noir, ou blancs cernés de violet
lab = cv2.cvtColor(img.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
del lab
deja = np.zeros(L.shape, np.uint8)
for traits in noms:
    cv2.fillPoly(deja, [np.round(p / 2).astype(np.int32) for p in traits], 1)
deja = gonfle(deja, 9)
encre = (L < 48) & (np.hypot(a, b) < 18)
creme = ouvre((L > 82) & (b > 5.5) & (a > -17) & (a < 6), 3) & ~deja
n, cc, st, _ = cv2.connectedComponentsWithStats(octets(creme), connectivity=8)
lettres = np.zeros_like(creme)
for i in np.flatnonzero((st[:, 4] > 25) & (st[:, 2] < 90) & (st[:, 3] < 60)):
    x, y, w, h = st[i, :4]
    z = np.s_[max(0, y - 5):y + h + 5, max(0, x - 5):x + w + 5]
    m = cc[z] == i
    if encre[z][gonfle(m, 7) & ~gonfle(m, 3)].mean() > .55:
        lettres[z] |= m
violet = (a > 3) & (b < -9) & (L < 52) & ~deja
plein = ndi.binary_fill_holes(violet)                         # une lettre a du blanc dedans, l'ombre d'un quai non
n, cc, st, _ = cv2.connectedComponentsWithStats(octets(plein), connectivity=8)
blanc = np.bincount(cc[plein & ~violet], minlength=n)
ok = (st[:, 4] > 60) & (blanc > 12) & (blanc > .1 * st[:, 4])
ok[0] = False
mots = gonfle(lettres, 7) | gonfle(ouvre(ok[cc], 7), 3)
del L, a, b, encre, creme, cc
paquets = ferme(mots, 25)
n, cc, st, _ = cv2.connectedComponentsWithStats(octets(paquets), connectivity=8)
for i in range(1, n):
    x, y, w, h = st[i, :4]
    if w < 40 or h < 16:                                     # une tache, pas un mot
        continue
    z = np.s_[y:y + h, x:x + w]
    m = mots[z] & (cc[z] == i)
    if m.sum() > 300:
        noms.append(boucles(cv2.GaussianBlur(m.astype(np.float32), (0, 0), .8), x, y, tolerance=.8))

tout = [p for b in noms for p in b]
combien = np.array([len(noms), *(len(b) for b in noms)], '<u2').tobytes()
print(f"noms {time.time() - t:.1f} s ; {livre('noms.txt', combien + emballe(tout))}, {len(noms)} noms, {len(tout)} boucles, {sum(map(len, tout))} points")

if '--voir' in sys.argv:
    vue = (img * .35).astype(np.uint8)
    for b in noms:
        m = np.zeros(img.shape[:2], np.uint8)
        cv2.fillPoly(m, [np.round(p / 2).astype(np.int32) for p in b], 1)
        vue[m > 0] = img[m > 0]
    cv2.imwrite(travail('noms.jpg'), vue)
