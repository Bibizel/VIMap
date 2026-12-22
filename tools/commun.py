"""Ce que toutes les étapes partagent : chemins, taille de grille, petits outils d'image."""
import os

import cv2
import numpy as np
from scipy import ndimage as ndi

TRAVAIL = os.environ.get('VIMAP_TRAVAIL', '/tmp/work')   # fichiers intermédiaires
SITE = os.environ.get('VIMAP_SITE', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

LARGEUR, HAUTEUR = 5379, 7503      # le poster recadré, en pixels
CASE = 6                           # côté d'une case de zonage, en pixels du poster
COLS, LIGNES = -(-LARGEUR // CASE), -(-HAUTEUR // CASE)

# milieux
(T_RIEN, T_LARGE, T_COTE, T_LAC, T_PLAGE, T_CENTRE, T_RESID, T_INDUS,
 T_FORET, T_CAMPAGNE, T_MARAIS, T_MONTAGNE) = range(12)
TERRE = (T_PLAGE, T_CENTRE, T_RESID, T_INDUS, T_FORET, T_CAMPAGNE, T_MARAIS, T_MONTAGNE)


def travail(nom):
    return os.path.join(TRAVAIL, nom)


def disque(n):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))


def octets(m):
    return m.astype(np.uint8)


def gonfle(m, n):
    return cv2.dilate(octets(m), disque(n)) > 0


def ouvre(m, n):
    return cv2.morphologyEx(octets(m), cv2.MORPH_OPEN, disque(n)) > 0


def ferme(m, n):
    p = n + 2
    m = cv2.copyMakeBorder(octets(m), p, p, p, p, cv2.BORDER_REPLICATE)
    return cv2.morphologyEx(m, cv2.MORPH_CLOSE, disque(n))[p:-p, p:-p] > 0


def flou(x, sigma):
    return cv2.GaussianBlur(x.astype(np.float32), (0, 0), sigma)


def petits(m, aire_min, connexite=4):
    """Les taches de m qui couvrent moins de aire_min pixels."""
    n, cc, st, _ = cv2.connectedComponentsWithStats(octets(m), connectivity=connexite)
    p = st[:, 4] < aire_min
    p[0] = False
    return p[cc]


def plus_proche(valeurs, ok):
    """Chaque pixel prend la valeur du pixel ok le plus proche."""
    idx = ndi.distance_transform_edt(~ok, return_distances=False, return_indices=True)
    return valeurs[tuple(idx)]


def par_case(m, bord=0.0):
    """Moyenne d'un calque pleine résolution sur chaque case."""
    p = np.full((LIGNES * CASE, COLS * CASE), bord, np.float32)
    p[:m.shape[0], :m.shape[1]] = m
    return p.reshape(LIGNES, CASE, COLS, CASE).mean(axis=(1, 3))


def polygone(points, forme=(LIGNES, COLS), echelle=1 / CASE):
    m = np.zeros(forme, np.uint8)
    pts = np.round(np.asarray(points, np.float64) * echelle * 16).astype(np.int32)
    cv2.fillPoly(m, [pts], 1, shift=4)
    return m > 0


def rond(x, y, r, forme=(LIGNES, COLS), echelle=1 / CASE):
    yy, xx = np.ogrid[:forme[0], :forme[1]]
    return ((xx + .5) / echelle - x) ** 2 + ((yy + .5) / echelle - y) ** 2 <= r * r
