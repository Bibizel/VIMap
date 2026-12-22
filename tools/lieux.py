"""Étape 5 : comtés, villes, quartiers, îles, baies et lieux précis.

Aucune frontière n'est un cercle ou un trait tiré à la règle. Les comtés et les parcs suivent les points de
passage de frontieres.py ; les quartiers se partagent la ville au plus court à pied, où traverser une avenue
coûte un peu et une autoroute beaucoup : les limites tombent d'elles-mêmes sur les grands axes et les canaux.
"""
import time

import cv2
import numpy as np
from scipy import ndimage as ndi
from skimage.graph import MCP_Geometric

from commun import *
from frontieres import *
from gazetteer import PLACES
from trace import lisser, suivre

t = time.time()
M = dict(np.load(travail('milieux.npz')))
P = dict(np.load(travail('sol.npz')))
T, mer, lac, marais, terre = M['T'].copy(), M['mer'], M['lac'], M['marais'], M['terre']
solide = ~mer & ~lac                                         # terre ferme et marais
lieux = list(PLACES) + list(EN_PLUS)
pid = {p[0]: i + 1 for i, p in enumerate(lieux)}
info = {p[0]: p for p in lieux}

# ---- îles : taches de terre d'un seul tenant (lacs compris ; ni les ponts ni les chenaux des marais ne relient)
n_iles, ile = cv2.connectedComponents(octets(terre | lac), connectivity=4)
taille = np.bincount(ile.ravel())
taille[0] = 0
principale = taille.argmax()

# ---- le terrain à pied, au tiers de résolution
D = 3
r = np.load(travail('routes.npz'))
h, l = LIGNES * CASE // D, COLS * CASE // D


def tiers(m):
    p = np.zeros((h * D, l * D), np.float32)
    p[:HAUTEUR, :LARGEUR] = m
    return p.reshape(h, D, l, D).mean(axis=(1, 3))


hw = cv2.morphologyEx(tiers(r['autoroute']), cv2.MORPH_CLOSE, np.ones((3, 3)))
ru, ea = tiers(r['rue']), tiers(np.load(travail('eau.npy')))
del r
prix = 1 + 7 * ru + 45 * hw + 80 * (ea > .5)


def a_pied(x, y, rayon, fenetre, prix=prix):
    """Distance (px du poster) depuis un petit disque autour de (x, y), dans une fenêtre du tiers de résolution."""
    m, cx, cy = int(fenetre / D) + 4, int(x / D), int(y / D)
    x0, y0 = max(0, cx - m), max(0, cy - m)
    b = prix[y0:cy + m, x0:cx + m]
    k = max(1, int(rayon / D))
    yy, xx = np.mgrid[:b.shape[0], :b.shape[1]]
    d = np.hypot(yy + y0 - cy, xx + x0 - cx)
    grains = np.argwhere((d <= k) & (ea[y0:cy + m, x0:cx + m] < .5))
    if not len(grains):                                      # étiquette posée sur l'eau : la rive la plus proche
        d2 = np.where(ea[y0:cy + m, x0:cx + m] < .5, d, 1e9)
        grains = [np.unravel_index(d2.argmin(), d2.shape)]
    c, _ = MCP_Geometric(b).find_costs([tuple(g) for g in grains])
    return c * D, x0, y0


def vers_cases(z, x0, y0):
    """Un masque local au tiers de résolution, reporté sur la grille (majorité 2 x 2)."""
    p = np.zeros((h, l), np.float32)
    p[y0:y0 + z.shape[0], x0:x0 + z.shape[1]] = z
    return p.reshape(LIGNES, 2, COLS, 2).mean(axis=(1, 3)) > .49


def autour(x, y, rayon, dans=None):
    c, x0, y0 = a_pied(x, y, .3 * rayon, 1.7 * rayon)
    z = ndi.binary_fill_holes(ouvre(ferme(c <= .95 * rayon, 9), 9))
    z = flou(vers_cases(z, x0, y0), 1.6) > .5
    if dans is not None:
        z = flou(ferme(z & dans, 5), 1.4) > .5
    n, cc = cv2.connectedComponents(octets(z), connectivity=4)
    return cc == np.bincount(cc.ravel())[1:].argmax() + 1 if n > 2 else z


def boucle(troncons, sigma=14):
    q = []
    for g, p in troncons:
        q += suivre(g, p)
    return ouvre(polygone(lisser(q, sigma, ferme=True)), 7)


# ---------------------------------------------------------------- comtés
E = 2
murs = np.zeros((LIGNES * CASE // E, COLS * CASE // E), np.uint8)
for g, p in COMTES:                                          # les bouts sont communs à deux ou trois frontières
    q = lisser([p[0], *suivre(g, p), p[-1]]) if g else np.asarray(p, float)
    cv2.polylines(murs, [np.round(q / E * 16).astype(np.int32)], False, 1, 1, cv2.LINE_4, 4)
_, cc = cv2.connectedComponents(1 - murs, connectivity=4)
comte = np.zeros_like(murs)
for k, (x, y) in GRAINES_COMTES.items():
    comte[cc == cc[y // E, x // E]] = pid[k]
assert len({cc[y // E, x // E] for x, y in GRAINES_COMTES.values()}) == 5, 'une frontière de comté fuit'
comte = plus_proche(comte, comte > 0)[E // 2 + 1::CASE // E, E // 2 + 1::CASE // E]
envel = np.zeros((LIGNES, COLS), np.uint8)
for k, poly in ENVELOPPES_COMTES.items():
    envel[polygone(poly)] = pid[k]
envel = plus_proche(envel, envel > 0)
ile_ou = plus_proche(ile, ile > 0)                           # l'eau des marais va avec la terre voisine
votes = np.stack([np.bincount(ile.ravel(), weights=((envel == pid[k])).ravel(), minlength=n_iles) for k in ENVELOPPES_COMTES])
elu = np.array([pid[k] for k in ENVELOPPES_COMTES])[votes.argmax(0)]
comte = np.where((ile_ou == principale) | marais, comte, elu[ile_ou]).astype(np.uint8)
# en mer : le comté de la côte la plus proche, jusqu'à la ligne des eaux côtières
d, idx = ndi.distance_transform_edt(mer, return_indices=True)
proche = comte[tuple(idx)]
v = [k for k in range(1, 7)]
G = np.stack([flou((proche == k) & mer, 9) for k in v])
comte = np.where(mer, np.where(T == T_COTE, np.array(v)[G.argmax(0)], 0), comte).astype(np.uint8)

# ---------------------------------------------------------------- lieux
zone = np.zeros((LIGNES, COLS), np.uint8)
urbain = np.isin(T, [T_RESID]) & solide

# (a) hameaux
for k, rayon in HAMEAUX.items():
    x, y = ANCRES.get(k, info[k][3])
    z = autour(x, y, rayon) & solide & ((ile == principale) | marais)
    if k != 'moreau':
        z = flou(z & (comte == comte[y // CASE, x // CASE]), 1.4) > .5
    zone[z] = pid[k]

# (b) parcs, marais, sites naturels
for k, troncons in PARCS.items():
    z = boucle(troncons) & ~mer & (ile == principale)
    zone[z & ~urbain] = pid[k]
n, cc, st, _ = cv2.connectedComponentsWithStats(octets(marais), connectivity=4)
taches = {}
for k, (x, y) in {'buckskin': (2577, 3480), 'grassrivers': (2300, 4950)}.items():
    m = cc == cc[y // CASE, x // CASE]
    assert m.sum() < 60000 and marais[y // CASE, x // CASE], k
    taches[k] = m
taches['grassrivers'] |= marais & (comte == pid['mariana'])
for k, m in taches.items():
    zone[m] = pid[k]
# deux noms à l'intérieur des marais de Grassrivers : l'un se parcourt en barque, l'autre à pied
barque = np.where(ea > .5, 1.0, 3.5)
for k, (x, y, rayon, cout) in {'gulletmarsh': (2600, 5420, 330, barque), 'pelicanvalley': (2850, 5610, 330, prix)}.items():
    c, x0, y0 = a_pied(x, y, 40, 1.6 * rayon, cout)
    z = vers_cases(ndi.binary_fill_holes(ferme(c < rayon, 25)), x0, y0)
    z = (flou(ouvre(z, 11) & taches['grassrivers'], 4) > .5) & taches['grassrivers']
    zone[z & ~petits(z, z.sum() // 3)] = pid[k]

# (c) villes et quartiers de l'île principale
genres = ('town', 'district', 'island')
def chez(x, y):
    gx, gy = int(x // CASE), int(y // CASE)
    d2 = np.where(terre, (np.arange(COLS)[None] - gx) ** 2 + (np.arange(LIGNES)[:, None] - gy) ** 2, 10 ** 9)
    j = d2.argmin()
    return ile.flat[j]
maisons = {p[0]: chez(*p[3]) for p in lieux if p[2] in genres and p[0] not in ('vicecity', 'grassrivers', 'pelicanvalley')}
aeroport = boucle(LIEUX['vcia'][1])
citadins = [k for k, i in maisons.items() if i == principale and k not in HAMEAUX]
meilleur = np.full((h, l), 1e9, np.float32)
qui = np.zeros((h, l), np.uint8)
permis = cv2.resize(octets(gonfle(urbain, 3) & ~aeroport), (l, h), interpolation=cv2.INTER_NEAREST)
prix_ville = prix + 40 * (permis == 0)
for k in citadins:
    x, y = info[k][3]
    c, x0, y0 = a_pied(x, y, 45, 900, prix_ville)
    s = np.s_[y0:y0 + c.shape[0], x0:x0 + c.shape[1]]
    m = c < meilleur[s]
    meilleur[s][m] = c[m]
    qui[s][m] = pid[k]
qui = qui[1::2, 1::2]
dans = urbain & (ile == principale) & ~aeroport
ids = [pid[k] for k in citadins]
G = np.stack([flou((qui == i) & dans, 2.6) for i in ids])
elu = np.array(ids)[G.argmax(0)]
# pas de ville à rallonge : au-delà de 1,6 km de marche le bourg n'a pas de nom
loin = cv2.resize(meilleur, (COLS, LIGNES), interpolation=cv2.INTER_AREA) > 2600
zone[dans & ~loin] = elu[dans & ~loin]

# (d) îles : une seule zone par île, sauf si le poster y met plusieurs noms
par_ile = {}
for k, i in maisons.items():
    if i != principale:
        par_ile.setdefault(i, []).append(k)
yy, xx = np.mgrid[:LIGNES, :COLS]
cx, cy = (xx + .5) * CASE, (yy + .5) * CASE
for i, noms in par_ile.items():
    m = (ile == i) & solide & ~(taches['grassrivers'] & ('bobcatkey' not in noms))
    if len(noms) == 1:
        zone[m] = pid[noms[0]]
        continue
    d = np.full(m.shape, 1e9, np.float32)
    q = np.zeros(m.shape, np.uint8)
    for k in noms:
        x, y = info[k][3]
        c, x0, y0 = a_pied(x, y, 30, 700)
        c = cv2.resize(c.astype(np.float32), (c.shape[1] // 2, c.shape[0] // 2), interpolation=cv2.INTER_AREA)
        gx, gy = int(np.ceil(x0 / 2)), int(np.ceil(y0 / 2))
        c = c[:LIGNES - gy, :COLS - gx]
        s = np.s_[gy:gy + c.shape[0], gx:gx + c.shape[1]]
        b = c < d[s]
        d[s][b] = c[b]
        q[s][b] = pid[k]
    G = np.stack([flou((q == pid[k]) & m, 2.6) for k in noms])
    zone[m] = np.array([pid[k] for k in noms])[G.argmax(0)][m]
iliens = [p for p in lieux if p[2] == 'island']
boites = ndi.find_objects(ile)
for i in range(1, n_iles):
    if i == principale or i in par_ile or boites[i - 1] is None:
        continue
    s = boites[i - 1]
    m = (ile[s] == i) & solide[s] & ~marais[s]
    if m.any():
        d = [np.hypot(cx[s][m] - p[3][0], cy[s][m] - p[3][1]).min() for p in iliens]
        if min(d) <= 450:
            zone[s][m] = pid[iliens[int(np.argmin(d))][0]]

# (e) baies : la mer entre les caps, puis le nom le plus proche en bateau
eau_libre = mer & (T == T_COTE)
d = np.full((LIGNES, COLS), 1e9, np.float32)
q = np.zeros((LIGNES, COLS), np.uint8)
nage = np.where(mer, 1.0, 60.0)
vraie_mer = mer & ~petits(mer, 2000)
for p in lieux:
    if p[2] != 'water' or p[0] not in BAIES_RAYON:
        continue
    R = BAIES_RAYON[p[0]] / CASE
    gx, gy, m = int(p[3][0] // CASE), int(p[3][1] // CASE), int(R * 1.3)
    x0, y0 = max(0, gx - m), max(0, gy - m)
    b = nage[y0:gy + m, x0:gx + m]
    k = np.argwhere(vraie_mer[y0:gy + m, x0:gx + m])
    k = k[np.argmin((k[:, 0] + y0 - gy) ** 2 + (k[:, 1] + x0 - gx) ** 2)]
    c, _ = MCP_Geometric(b).find_costs([tuple(k)])
    s = np.s_[y0:y0 + b.shape[0], x0:x0 + b.shape[1]]
    c = c / R
    w = (c < 1) & (c < d[s])
    d[s][w] = c[w]
    q[s][w] = pid[p[0]]
cotes = ~mer & ~petits(~mer, 150)                            # un îlot perdu ne fait pas une baie
abri = ndi.binary_fill_holes(ferme(cotes, 151)) & mer         # là où un disque de 900 px ne passe pas entre deux caps
abri = (abri | (ndi.distance_transform_edt(~cotes) < 14)) & (q > 0)
ids = [pid[k] for k in BAIES_RAYON]
G = np.stack([flou((q == i) & abri, 3.5) for i in ids])
s_ = flou(abri & mer, 3.5) / np.maximum(flou(mer, 3.5), 1e-3)
baie = mer & (s_ > .5)
nom_baie = np.where(baie, np.array(ids)[G.argmax(0)], 0)
for i in ids:                                                # une baie est d'un seul tenant
    m = nom_baie == i
    n, cc, st, _ = cv2.connectedComponentsWithStats(octets(m), connectivity=4)
    if n > 2:
        nom_baie[m & (cc != st[1:, 4].argmax() + 1)] = 0
zone[nom_baie > 0] = nom_baie[nom_baie > 0]
# le large : trois secteurs
a = np.degrees(np.arctan2(cy - 3700, cx - 2900))
secteur = np.where((a > 55) & (a < 125), pid['straits'], np.where(cx > 2900, pid['atlantic'], pid['gulf']))
reste = mer & (zone == 0)
zone[reste] = secteur[reste]

# (f) lacs et rivières : le nom le plus proche au fil de l'eau
d = np.full((LIGNES, COLS), 1e9, np.float32)
q = np.zeros((LIGNES, COLS), np.uint8)
nage = np.where(lac | marais, 1.0, 40.0)
for p in lieux:
    if p[2] != 'water_in':
        continue
    R = (700 if p[0] in ('lakeleonida', 'nehrling') else 480) / CASE
    gx, gy, m = int(p[3][0] // CASE), int(p[3][1] // CASE), int(R)
    x0, y0 = max(0, gx - m), max(0, gy - m)
    c, _ = MCP_Geometric(nage[y0:gy + m, x0:gx + m]).find_costs([(gy - y0, gx - x0)])
    s = np.s_[y0:y0 + c.shape[0], x0:x0 + c.shape[1]]
    w = (c < R * 1.4) & (c < d[s])
    d[s][w] = c[w]
    q[s][w] = pid[p[0]]
zone[lac] = q[lac]

# ---------------------------------------------------------------- lieux précis
matiere = {k: flou(P[k], 1.6) for k in ('urbain', 'sauvage', 'cultive', 'golf', 'olive', 'sable')}
pile = np.stack(list(matiere.values()))
domine = {k: (pile.argmax(0) == i) & terre for i, k in enumerate(matiere)}
domine['urbain'] = domine['urbain'] | urbain
poi = np.zeros((LIGNES, COLS), np.uint8)
formes = {}
for k, f in LIEUX.items():
    if f[0] == 'sol':
        m = ferme(domine[f[1]], 9) & solide
        n, cc = cv2.connectedComponents(octets(m), connectivity=4)
        gx, gy = f[2] // CASE, f[3] // CASE
        if not cc[gy, gx]:
            w = np.argwhere(cc[gy - 25:gy + 26, gx - 25:gx + 26])
            j = w[np.argmin(((w - 25) ** 2).sum(1))]
            gy, gx = gy - 25 + j[0], gx - 25 + j[1]
        z = ndi.binary_fill_holes(cc == cc[gy, gx])
        z = flou(ouvre(z, 7), 1.8) > .5
        if k == 'milezero':                                  # la base s'arrête au chenal de Southwind
            z &= zone != pid['southwind']
    elif f[0] == 'boucle':
        z = boucle(f[1])
    elif f[0] == 'ile':
        z = ile == chez(f[1], f[2])
    else:
        z = autour(*f[1:4], dans=domine[f[4]] if len(f) > 4 else None)
    formes[k] = z & solide
for k in sorted(formes, key=lambda k: -formes[k].sum()):
    poi[formes[k]] = pid[k]

# ---------------------------------------------------------------- milieux, suite : industrie et centres-villes
def tache(matiere_, x, y):
    m = ferme(domine[matiere_], 9) & solide
    n, cc = cv2.connectedComponents(octets(m), connectivity=4)
    return cc == cc[y // CASE, x // CASE]


for k in CENTRES:
    T[(zone == pid[k]) & urbain] = T_CENTRE
foule = flou(P['bati'], 7)
for k, rayon in BOURGS.items():
    m = (zone == pid[k]) & urbain
    c = np.where(m & (ndi.distance_transform_edt(m) > 9), foule, 0)
    gy, gx = np.unravel_index(c.argmax(), c.shape)
    T[autour(gx * CASE + 3, gy * CASE + 3, rayon) & m] = T_CENTRE
for _, m_, x, y in ACTIVITE:
    T[tache(m_, x, y) & urbain] = T_INDUS
for k, z in formes.items():
    if info[k][4]['cat'] in ('air', 'industry'):
        garde = {'quarry': [T_PLAGE], 'henryedwards': [T_PLAGE, T_LAC]}.get(k, [T_PLAGE, T_FORET, T_MARAIS, T_LAC])
        T[z & ~np.isin(T, garde)] = T_INDUS
np.savez_compressed(travail('lieux.npz'), T=T, comte=comte, zone=zone, poi=poi, ile=ile, principale=principale, urbain=urbain)
print('lieux', round(time.time() - t, 1), 's')
for k, i in pid.items():
    n = ((comte == i) | (zone == i) | (poi == i)).sum()
    if n < 40:
        print('presque vide :', k, n)
