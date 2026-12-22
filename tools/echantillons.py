"""Étape 7 : la légende du site. Un vrai bout de carte par milieu, sans étiquette dessus, empilés dans une seule image."""
import cv2
import numpy as np

from commun import *

L, H = 288, 198                     # px du poster, réduits à 128 × 88 (le double de la taille affichée)
OU = {                              # coin haut-gauche, dans l'ordre des milieux du site
    T_CENTRE: (4500, 3708), T_RESID: (3440, 4596), T_INDUS: (2916, 4410), T_PLAGE: (4716, 3708),
    T_CAMPAGNE: (1728, 4302), T_FORET: (2214, 2016), T_MONTAGNE: (2560, 1640), T_MARAIS: (2480, 3230),
    T_LAC: (3230, 2020), T_COTE: (980, 2560), T_LARGE: (4400, 5000),
}
poster = cv2.imread(travail('master.png'))
bande = [cv2.resize(poster[y:y + H, x:x + L], (128, 88), interpolation=cv2.INTER_AREA) for x, y in OU.values()]
cv2.imwrite(f'{SITE}/img/milieux.webp', np.vstack(bande), [cv2.IMWRITE_WEBP_QUALITY, 88])
