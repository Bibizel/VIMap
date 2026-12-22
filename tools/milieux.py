"""Étape 4 : les milieux.

Chaque case prend le sol qui domine autour d'elle (moyenne gaussienne, puis vote), les confettis sont
absorbés par leur voisin, et un second passage arrondit ce qui reste. Les limites forêt / campagne /
carrière suivent donc celles que l'auteur du poster a peintes, pas une règle inventée ici.
"""
import time

import cv2
import numpy as np

from commun import *
from frontieres import BRAS_DE_MER, MASSIF, ZONES_MARAIS

t = time.time()
P = dict(np.load(travail('sol.npz')))
dist_a = lambda m: ndi.distance_transform_edt(~m)
eau = P['eau'] >= .5
terre = ~eau

# ---- mer ou eau douce : la mer entre dans les chenaux sur 200 px, au-delà c'est une rivière
large_ = ouvre(cv2.copyMakeBorder(octets(eau), 20, 20, 20, 20, cv2.BORDER_CONSTANT, value=1), 13)[20:-20, 20:-20] & eau
n, cc = cv2.connectedComponents(octets(large_), connectivity=4)
bords = set(np.unique(np.concatenate([cc[0], cc[-1], cc[:, 0], cc[:, -1]]))) - {0}
bords |= {cc[y // CASE, x // CASE] for x, y in BRAS_DE_MER} - {0}
mer = np.isin(cc, list(bords))
for x, y in BRAS_DE_MER:                                     # chenaux étroits, mais bien salés
    mer |= rond(x, y, 40) & eau
croix = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], np.uint8)
front = octets(mer)
for _ in range(34):
    front = cv2.dilate(front, croix) & octets(eau)
mer = front > 0
mer |= petits(eau & ~mer, 90) & gonfle(mer, 3)               # criques coupées par un pont
lac = eau & ~mer

# ---- sols dominants
noms = ['urbain', 'sauvage', 'cultive', 'golf', 'olive', 'sable']
AIRE = dict(urbain=170, sauvage=260, cultive=260, golf=150, olive=400, sable=26)
F = [P[k] for k in noms]
G = np.stack([flou(f, 1.7) for f in F])
sol = plus_proche(G.argmax(0), G.sum(0) > .02)
n, ile, st, _ = cv2.connectedComponentsWithStats(octets(terre), connectivity=4)
for _ in range(3):
    confetti = np.zeros_like(terre)
    for i, k in enumerate(noms):
        confetti |= petits((sol == i) & terre, AIRE[k])
    ok = terre & ~confetti
    abri = np.bincount(ile.ravel(), weights=ok.ravel(), minlength=n) > 0
    sol = np.where(confetti & abri[ile], plus_proche(sol, ok), sol)
for i in np.nonzero(~abri)[0]:                               # îlot minuscule : une seule nature
    if i:
        m = ile == i
        sol[m] = np.bincount(sol[m]).argmax()
G = np.stack([flou((sol == i) & terre, 2.0) * (1.6 if k == 'sable' else 1) for i, k in enumerate(noms)])
sol = np.where(terre, G.argmax(0), -1)
est = {k: sol == i for i, k in enumerate(noms)}

T = np.zeros((LIGNES, COLS), np.uint8)
T[est['urbain']] = T_RESID
T[est['sauvage']] = T_FORET
T[est['cultive'] | est['golf'] | est['olive']] = T_CAMPAGNE
T[est['sable']] = T_PLAGE
T[lac] = T_LAC

# un parc ou un golf cerné par la ville fait partie de la ville
ville = ferme(est['urbain'], 21) & terre & ~est['sable']
for m in (est['golf'], est['cultive']):
    k, cc, st, _ = cv2.connectedComponentsWithStats(octets(m), connectivity=4)
    dedans = np.bincount(cc.ravel(), weights=ville.ravel(), minlength=k)
    choix = (dedans > .6 * st[:, 4]) & (st[:, 4] < 1500)
    choix[0] = False
    T[choix[cc]] = T_RESID

# ---- la montagne : les pentes nues au milieu du massif
m = est['cultive'] & polygone(MASSIF)
m = ouvre(ferme(m, 23), 15) & terre & polygone(MASSIF)
m = flou(m & ~petits(m, 1500), 3) > .5
T[m & (T != T_LAC)] = T_MONTAGNE

# ---- les marais : terre sauvage et eau mêlées, vues d'un seul tenant
marais = np.zeros_like(terre)
for zone, maille, marge in ZONES_MARAIS:
    z = polygone(zone)
    libre = ouvre(eau, 17)                                   # lacs et bras assez larges pour garder leur forme
    libre = (flou(gonfle(libre, 9) & eau, 1.8) > .5) & eau
    mares = ferme(eau & z & ~libre, maille)                  # le lacis de chenaux
    k = ferme(gonfle(mares, marge) & z, maille) & (est['sauvage'] | eau) & ~libre
    k = ouvre(k, 9)
    marais |= flou(k & ~petits(k, 900), 2.2) > .5
marais &= ~est['sable'] & ~est['urbain']
marais &= ~petits(marais, 300)
bosquets = petits(est['sauvage'] & ~marais, 900)              # les bouts de forêt coincés dans le marais en font partie
n, cc = cv2.connectedComponents(octets(bosquets), connectivity=4)
marais |= bosquets & np.isin(cc, np.unique(cc[gonfle(marais, 5) & bosquets]))
T[marais] = T_MARAIS
mer &= ~marais
mer &= ~petits(mer, 2000)                                    # un bras de mer fermé par le marais devient un lac
lac = eau & ~mer & ~marais
T[lac] = T_LAC

# ---- eaux côtières ou haute mer : une ligne à 650 m au large, qui enjambe les baies comme celle des eaux territoriales
cote = dist_a(ferme(terre & ~petits(terre, 60), 121)) < 40
cote = flou(cote, 9) > .5
T[mer & cote] = T_COTE
T[mer & ~cote] = T_LARGE

np.savez_compressed(travail('milieux.npz'), T=T, mer=mer, lac=lac, marais=marais, terre=terre, relief=P['relief'],
                    bati=P['bati'], urbain=P['urbain'])
np.save(travail('T.npy'), T)
print('milieux', round(time.time() - t, 1), 's', np.bincount(T.ravel(), minlength=12))
